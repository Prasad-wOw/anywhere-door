export interface StoredBrowserFile {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  lastModified: number;
  room?: string;
  folderName?: string;
  blob: Blob;
}

interface CachedRemoteAssetRecord {
  url: string;
  blob: Blob;
  contentType: string;
  size: number;
  lastAccessed: number;
}

interface DerivedMetaRecord {
  key: string;
  value: unknown;
  updatedAt: number;
}

export interface AssetCacheStats {
  remoteAssetCount: number;
  remoteAssetBytes: number;
  memoryObjectUrls: number;
  localFileCount: number;
}

const DB_NAME = 'anywhere-door-web-v1';
const DB_VERSION = 2;
const STORE_STATE = 'app_state';
const STORE_FILES = 'local_files';
const STORE_ASSET_CACHE = 'asset_cache';
const STORE_DERIVED_META = 'derived_meta';

const MAX_MEMORY_OBJECT_URLS = 220;
const MAX_REMOTE_CACHE_ENTRIES = 600;
const MAX_REMOTE_CACHE_BYTES = 80 * 1024 * 1024; // 80 MB
const MAX_SINGLE_CACHED_ASSET_BYTES = 12 * 1024 * 1024; // 12 MB per remote asset
const IDB_ACCESS_TOUCH_INTERVAL_MS = 60_000;

interface MemUrlEntry {
  url: string;
  refs: number;
  lastUsed: number;
}

/**
 * Ref-counted LRU pool for blob: URLs so active images/media never break
 * while unused entries revoke cleanly under memory pressure.
 */
const memUrlPool = new Map<string, MemUrlEntry>();
const inFlightResolutions = new Map<string, Promise<string>>();
const corsBlockedUrls = new Set<string>();
const lastTouchMap = new Map<string, number>();

let dbPromise: Promise<IDBDatabase> | null = null;
let pruneTimer: number | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE);
      }
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        db.createObjectStore(STORE_FILES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ASSET_CACHE)) {
        const store = db.createObjectStore(STORE_ASSET_CACHE, { keyPath: 'url' });
        store.createIndex('by_lastAccessed', 'lastAccessed', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_DERIVED_META)) {
        db.createObjectStore(STORE_DERIVED_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

function evictUnusedMemUrls(): void {
  if (memUrlPool.size <= MAX_MEMORY_OBJECT_URLS) return;
  for (const [key, entry] of memUrlPool) {
    if (memUrlPool.size <= MAX_MEMORY_OBJECT_URLS) break;
    if (entry.refs <= 0) {
      memUrlPool.delete(key);
      try {
        URL.revokeObjectURL(entry.url);
      } catch {
        // ignore invalid URL
      }
    }
  }
}

function storeMemObjectUrl(key: string, blob: Blob): string {
  const existing = memUrlPool.get(key);
  if (existing) {
    memUrlPool.delete(key);
    existing.lastUsed = Date.now();
    memUrlPool.set(key, existing);
    return existing.url;
  }
  const objectUrl = URL.createObjectURL(blob);
  memUrlPool.set(key, { url: objectUrl, refs: 0, lastUsed: Date.now() });
  evictUnusedMemUrls();
  return objectUrl;
}

export function acquireObjectUrlRef(key?: string): void {
  if (!key) return;
  const entry = memUrlPool.get(key);
  if (!entry) return;
  entry.refs += 1;
  entry.lastUsed = Date.now();
  memUrlPool.delete(key);
  memUrlPool.set(key, entry);
}

export function releaseObjectUrlRef(key?: string): void {
  if (!key) return;
  const entry = memUrlPool.get(key);
  if (!entry) return;
  entry.refs = Math.max(0, entry.refs - 1);
  if (entry.refs === 0 && memUrlPool.size > MAX_MEMORY_OBJECT_URLS) {
    memUrlPool.delete(key);
    try {
      URL.revokeObjectURL(entry.url);
    } catch {
      // ignore
    }
  }
}

/** Synchronous O(1) lookup for already-cached blob: URL or CORS-opaque direct URL. */
export function peekCachedUrlSync(key?: string): string {
  if (!key) return '';
  const mem = memUrlPool.get(key);
  if (mem) {
    mem.lastUsed = Date.now();
    memUrlPool.delete(key);
    memUrlPool.set(key, mem);
    return mem.url;
  }
  if (corsBlockedUrls.has(key)) return key;
  return '';
}

export async function idbLoadState<T>(): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, 'readonly');
      const req = tx.objectStore(STORE_STATE).get('root');
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function idbSaveState<T>(state: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, 'readwrite');
      tx.objectStore(STORE_STATE).put(state, 'root');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore storage quota edge cases
  }
}

export async function saveBrowserFile(
  file: File,
  meta?: { room?: string; folderName?: string }
): Promise<{ uri: string; id: string; name: string; size: number; mimeType: string; lastModified: number }> {
  const id = `f-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const record: StoredBrowserFile = {
    id,
    name: file.name,
    size: file.size,
    mimeType: file.type || '',
    lastModified: file.lastModified || Date.now(),
    room: meta?.room,
    folderName: meta?.folderName,
    blob: file,
  };
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readwrite');
    tx.objectStore(STORE_FILES).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  const uri = `webfile://${id}`;
  storeMemObjectUrl(uri, file);
  return {
    uri,
    id,
    name: record.name,
    size: record.size,
    mimeType: record.mimeType,
    lastModified: record.lastModified,
  };
}

export async function deleteBrowserFile(uriOrId: string): Promise<void> {
  const uri = uriOrId.startsWith('webfile://') ? uriOrId : `webfile://${uriOrId}`;
  const id = uri.slice('webfile://'.length);
  const mem = memUrlPool.get(uri);
  if (mem) {
    memUrlPool.delete(uri);
    try {
      URL.revokeObjectURL(mem.url);
    } catch {
      // ignore
    }
  }
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction([STORE_FILES, STORE_DERIVED_META], 'readwrite');
      tx.objectStore(STORE_FILES).delete(id);
      tx.objectStore(STORE_DERIVED_META).delete(`book:${uri}`);
      tx.objectStore(STORE_DERIVED_META).delete(`audio:${uri}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore cleanup failures
  }
}

export async function getBrowserFileRecord(uriOrId: string): Promise<StoredBrowserFile | null> {
  const id = uriOrId.startsWith('webfile://') ? uriOrId.slice('webfile://'.length) : uriOrId;
  try {
    const db = await openDb();
    return await new Promise<StoredBrowserFile | null>((resolve, reject) => {
      const tx = db.transaction(STORE_FILES, 'readonly');
      const req = tx.objectStore(STORE_FILES).get(id);
      req.onsuccess = () => resolve((req.result as StoredBrowserFile) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function resolveWebFileUrl(uriOrUrl?: string): Promise<string> {
  if (!uriOrUrl) return '';
  if (!uriOrUrl.startsWith('webfile://')) return uriOrUrl;
  const cached = peekCachedUrlSync(uriOrUrl);
  if (cached) return cached;

  const existing = inFlightResolutions.get(uriOrUrl);
  if (existing) return existing;

  const task = (async () => {
    const rec = await getBrowserFileRecord(uriOrUrl);
    if (!rec?.blob) return '';
    return storeMemObjectUrl(uriOrUrl, rec.blob);
  })().finally(() => {
    inFlightResolutions.delete(uriOrUrl);
  });

  inFlightResolutions.set(uriOrUrl, task);
  return task;
}

async function getIdbRemoteAsset(url: string): Promise<CachedRemoteAssetRecord | null> {
  try {
    const db = await openDb();
    return await new Promise<CachedRemoteAssetRecord | null>((resolve) => {
      const tx = db.transaction(STORE_ASSET_CACHE, 'readonly');
      const req = tx.objectStore(STORE_ASSET_CACHE).get(url);
      req.onsuccess = () => resolve((req.result as CachedRemoteAssetRecord) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

function scheduleRemoteCachePrune(): void {
  if (pruneTimer !== null) return;
  pruneTimer = window.setTimeout(async () => {
    pruneTimer = null;
    try {
      const db = await openDb();
      const all = await new Promise<CachedRemoteAssetRecord[]>((resolve) => {
        const tx = db.transaction(STORE_ASSET_CACHE, 'readonly');
        const req = tx.objectStore(STORE_ASSET_CACHE).getAll();
        req.onsuccess = () => resolve((req.result as CachedRemoteAssetRecord[]) || []);
        req.onerror = () => resolve([]);
      });
      let totalBytes = all.reduce((sum, item) => sum + (item.size || item.blob?.size || 0), 0);
      if (all.length <= MAX_REMOTE_CACHE_ENTRIES && totalBytes <= MAX_REMOTE_CACHE_BYTES) {
        return;
      }
      all.sort((a, b) => a.lastAccessed - b.lastAccessed);
      const toDelete: string[] = [];
      let remaining = all.length;
      for (const rec of all) {
        if (remaining <= MAX_REMOTE_CACHE_ENTRIES && totalBytes <= MAX_REMOTE_CACHE_BYTES) break;
        toDelete.push(rec.url);
        totalBytes -= rec.size || rec.blob?.size || 0;
        remaining -= 1;
      }
      if (toDelete.length > 0) {
        await new Promise<void>((resolve) => {
          const tx = db.transaction(STORE_ASSET_CACHE, 'readwrite');
          const store = tx.objectStore(STORE_ASSET_CACHE);
          for (const key of toDelete) store.delete(key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      }
    } catch {
      // ignore prune issues
    }
  }, 4000);
}

async function putIdbRemoteAsset(url: string, blob: Blob, contentType: string): Promise<void> {
  if (blob.size > MAX_SINGLE_CACHED_ASSET_BYTES) return;
  try {
    const db = await openDb();
    const record: CachedRemoteAssetRecord = {
      url,
      blob,
      contentType,
      size: blob.size,
      lastAccessed: Date.now(),
    };
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_ASSET_CACHE, 'readwrite');
      tx.objectStore(STORE_ASSET_CACHE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    lastTouchMap.set(url, record.lastAccessed);
    scheduleRemoteCachePrune();
  } catch {
    // ignore storage quota edge cases
  }
}

function touchIdbRemoteAsset(url: string, rec: CachedRemoteAssetRecord): void {
  const now = Date.now();
  const prevTouch = lastTouchMap.get(url) || rec.lastAccessed || 0;
  if (now - prevTouch < IDB_ACCESS_TOUCH_INTERVAL_MS) return;
  lastTouchMap.set(url, now);
  void openDb().then((db) => {
    const tx = db.transaction(STORE_ASSET_CACHE, 'readwrite');
    tx.objectStore(STORE_ASSET_CACHE).put({ ...rec, lastAccessed: now });
  });
}

/**
 * Loads a remote icon/image/GIF through:
 *   1. In-memory LRU blob: URL pool (0ms)
 *   2. Persistent IndexedDB `asset_cache` (~1ms, works offline across reloads)
 *   3. Deduplicated CORS fetch -> stored into IDB + returned as blob: URL
 * Returns `''` on HTTP 404 / invalid image, or the original URL if host disallows CORS
 * (so `<img src={url}>` can still display cross-origin images/favicons cleanly).
 */
export async function loadCachedRemoteAssetUrl(url: string): Promise<string> {
  if (!url) return '';
  if (url.startsWith('webfile://')) return resolveWebFileUrl(url);
  if (!/^https?:\/\//i.test(url)) return url;

  const memHit = peekCachedUrlSync(url);
  if (memHit) return memHit;

  const inFlight = inFlightResolutions.get(url);
  if (inFlight) return inFlight;

  const task = (async () => {
    // 1. Check IndexedDB persistent cache
    const idbHit = await getIdbRemoteAsset(url);
    if (idbHit?.blob && idbHit.blob.size > 0) {
      touchIdbRemoteAsset(url, idbHit);
      return storeMemObjectUrl(url, idbHit.blob);
    }

    // 2. Fetch over network (once) & persist in IndexedDB
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) return '';
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) return '';
      const rawBlob = await res.blob();
      if (!rawBlob || rawBlob.size === 0) return '';

      // Ensure SVG blobs have image/svg+xml mime type so Chromium <img> always renders them
      const normalizedBlob =
        !rawBlob.type && (ct.includes('svg') || /\.svg(?:$|\?)/i.test(url))
          ? new Blob([rawBlob], { type: 'image/svg+xml' })
          : rawBlob;

      void putIdbRemoteAsset(url, normalizedBlob, ct || normalizedBlob.type);
      return storeMemObjectUrl(url, normalizedBlob);
    } catch {
      // Cross-origin host without CORS headers (e.g. Google/DDG favicon services):
      // remember so caller renders via <img src={url}> without retrying CORS fetch.
      corsBlockedUrls.add(url);
      return url;
    }
  })().finally(() => {
    inFlightResolutions.delete(url);
  });

  inFlightResolutions.set(url, task);
  return task;
}

/** Prefetch a batch of remote URLs during idle time with bounded concurrency. */
export async function prefetchRemoteAssets(urls: string[], concurrency = 4): Promise<void> {
  const unique = Array.from(new Set(urls.filter((u) => /^https?:\/\//i.test(u))));
  if (unique.length === 0) return;

  let cursor = 0;
  const worker = async () => {
    while (cursor < unique.length) {
      const next = unique[cursor++];
      if (peekCachedUrlSync(next)) continue;
      await loadCachedRemoteAssetUrl(next);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, unique.length) }, () => worker()));
}

function preloadImageElement(src: string, timeoutMs = 15000): Promise<boolean> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(false);
      return;
    }
    const img = new Image();
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(ok);
    };
    const timer = window.setTimeout(() => done(false), timeoutMs);
    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') await img.decode();
      } catch {
        // Animated GIFs or certain codecs may skip decode(); onload already finished download
      }
      done(true);
    };
    img.onerror = () => done(false);
    img.src = src;
  });
}

/**
 * Fully downloads and caches a remote GIF/animated-emoji/image with chunk progress
 * callbacks BEFORE returning so callers only reveal the object on Space once ready.
 */
export async function preloadRemoteMediaWithProgress(
  url: string,
  onProgress: (pct: number, indeterminate?: boolean) => void
): Promise<string> {
  if (!url) return '';
  if (url.startsWith('webfile://')) {
    onProgress(40, true);
    const resolved = await resolveWebFileUrl(url);
    if (resolved) await preloadImageElement(resolved);
    onProgress(100, false);
    return resolved;
  }
  if (!/^https?:\/\//i.test(url)) {
    onProgress(50, true);
    await preloadImageElement(url);
    onProgress(100, false);
    return url;
  }

  const memHit = peekCachedUrlSync(url);
  if (memHit && memHit.startsWith('blob:')) {
    onProgress(90, false);
    await preloadImageElement(memHit);
    onProgress(100, false);
    return memHit;
  }

  const idbHit = await getIdbRemoteAsset(url);
  if (idbHit?.blob && idbHit.blob.size > 0) {
    onProgress(85, false);
    touchIdbRemoteAsset(url, idbHit);
    const blobUrl = storeMemObjectUrl(url, idbHit.blob);
    await preloadImageElement(blobUrl);
    onProgress(100, false);
    return blobUrl;
  }

  onProgress(8, true);
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return '';
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) return '';

    const contentLength = Number(res.headers.get('content-length') || '0');
    let rawBlob: Blob;

    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks: BlobPart[] = [];
      let received = 0;
      let pulse = 15;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          if (contentLength > 0) {
            onProgress(Math.min(92, Math.max(10, Math.round((received / contentLength) * 92))), false);
          } else {
            pulse = Math.min(88, pulse + 12);
            onProgress(pulse, true);
          }
        }
      }
      rawBlob = new Blob(chunks, { type: ct || undefined });
    } else {
      rawBlob = await res.blob();
    }

    if (!rawBlob || rawBlob.size === 0) return '';
    const normalizedBlob =
      !rawBlob.type && (ct.includes('svg') || /\.svg(?:$|\?)/i.test(url))
        ? new Blob([rawBlob], { type: 'image/svg+xml' })
        : rawBlob;

    onProgress(95, false);
    await putIdbRemoteAsset(url, normalizedBlob, ct || normalizedBlob.type);
    const blobUrl = storeMemObjectUrl(url, normalizedBlob);
    if (
      ct.startsWith('image/') ||
      /\.(gif|webp|png|jpe?g|svg|avif)(?:$|\?)/i.test(url)
    ) {
      await preloadImageElement(blobUrl);
    }
    onProgress(100, false);
    return blobUrl;
  } catch {
    // CORS-restricted host: preload directly through Image() so complete asset arrives before display
    corsBlockedUrls.add(url);
    onProgress(45, true);
    const ok = await preloadImageElement(url);
    onProgress(100, false);
    return ok ? url : '';
  }
}

/**
 * Reads and persists a local file into IndexedDB, warms its memory blob URL
 * (and decodes image assets), reporting progress before placing on Space.
 */
export async function preloadLocalFileWithProgress(
  file: File,
  onProgress: (pct: number) => void,
  meta?: { room?: string; folderName?: string }
): Promise<{ uri: string; id: string; name: string; size: number; mimeType: string; lastModified: number }> {
  onProgress(18);
  const saved = await saveBrowserFile(file, meta);
  onProgress(72);
  const blobUrl = await resolveWebFileUrl(saved.uri);
  if (blobUrl && (file.type.startsWith('image/') || /\.(gif|webp|png|jpe?g|svg|avif)$/i.test(file.name))) {
    await preloadImageElement(blobUrl);
  }
  onProgress(100);
  return saved;
}

export async function getCachedDerivedMeta<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(STORE_DERIVED_META, 'readonly');
      const req = tx.objectStore(STORE_DERIVED_META).get(key);
      req.onsuccess = () => {
        const rec = req.result as DerivedMetaRecord | undefined;
        resolve(rec ? (rec.value as T) : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function setCachedDerivedMeta<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    const record: DerivedMetaRecord = { key, value, updatedAt: Date.now() };
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_DERIVED_META, 'readwrite');
      tx.objectStore(STORE_DERIVED_META).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore storage edge cases
  }
}

export async function getAssetCacheStats(): Promise<AssetCacheStats> {
  try {
    const db = await openDb();
    const [assets, localCount] = await Promise.all([
      new Promise<CachedRemoteAssetRecord[]>((resolve) => {
        const tx = db.transaction(STORE_ASSET_CACHE, 'readonly');
        const req = tx.objectStore(STORE_ASSET_CACHE).getAll();
        req.onsuccess = () => resolve((req.result as CachedRemoteAssetRecord[]) || []);
        req.onerror = () => resolve([]);
      }),
      new Promise<number>((resolve) => {
        const tx = db.transaction(STORE_FILES, 'readonly');
        const req = tx.objectStore(STORE_FILES).count();
        req.onsuccess = () => resolve(Number(req.result) || 0);
        req.onerror = () => resolve(0);
      }),
    ]);
    return {
      remoteAssetCount: assets.length,
      remoteAssetBytes: assets.reduce((s, r) => s + (r.size || r.blob?.size || 0), 0),
      memoryObjectUrls: memUrlPool.size,
      localFileCount: localCount,
    };
  } catch {
    return {
      remoteAssetCount: 0,
      remoteAssetBytes: 0,
      memoryObjectUrls: memUrlPool.size,
      localFileCount: 0,
    };
  }
}

export async function clearRemoteAssetCache(): Promise<void> {
  for (const [key, entry] of Array.from(memUrlPool.entries())) {
    if (!key.startsWith('webfile://') && entry.refs <= 0) {
      memUrlPool.delete(key);
      try {
        URL.revokeObjectURL(entry.url);
      } catch {
        // ignore
      }
    }
  }
  corsBlockedUrls.clear();
  lastTouchMap.clear();
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_ASSET_CACHE, 'readwrite');
      tx.objectStore(STORE_ASSET_CACHE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export async function readWebFileBytes(uriOrUrl: string): Promise<Uint8Array | null> {
  try {
    if (uriOrUrl.startsWith('webfile://')) {
      const rec = await getBrowserFileRecord(uriOrUrl);
      if (!rec?.blob) return null;
      return new Uint8Array(await rec.blob.arrayBuffer());
    }
    if (/^https?:\/\//i.test(uriOrUrl) || uriOrUrl.startsWith('blob:') || uriOrUrl.startsWith('data:')) {
      const res = await fetch(uriOrUrl);
      if (!res.ok) return null;
      return new Uint8Array(await res.arrayBuffer());
    }
    return null;
  } catch {
    return null;
  }
}

export async function readWebTextExcerpt(uriOrUrl: string, maxChars = 2500): Promise<string> {
  try {
    if (uriOrUrl.startsWith('webfile://')) {
      const rec = await getBrowserFileRecord(uriOrUrl);
      if (!rec?.blob) return '';
      const text = await rec.blob.slice(0, maxChars * 2).text();
      return text.slice(0, maxChars);
    }
    return '';
  } catch {
    return '';
  }
}

export function pickBrowserFiles(options?: {
  accept?: string;
  multiple?: boolean;
  directory?: boolean;
}): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    if (options?.accept) input.accept = options.accept;
    if (options?.multiple) input.multiple = true;
    if (options?.directory) {
      (input as any).webkitdirectory = true;
    }
    input.style.display = 'none';
    document.body.appendChild(input);

    let settled = false;
    const cleanup = () => {
      window.removeEventListener('focus', onFocus);
      if (input.parentNode) input.parentNode.removeChild(input);
    };
    const onFocus = () => {
      window.setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanup();
          resolve([]);
        }
      }, 450);
    };

    input.onchange = () => {
      if (settled) return;
      settled = true;
      const list = input.files ? Array.from(input.files) : [];
      cleanup();
      resolve(list);
    };

    window.addEventListener('focus', onFocus);
    input.click();
  });
}
