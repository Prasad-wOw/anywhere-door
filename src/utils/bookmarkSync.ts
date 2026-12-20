import type { BookmarkNode } from '../types/anywhere';
import { parseBookmarksContent } from './bookmarkParser';
import { uid } from './fileUrl';
import { getCachedDerivedMeta, setCachedDerivedMeta } from './webStorage';

export const BOOKMARK_SYNC_CHANNEL = 'anywhere-door-bookmarks';
const HANDLE_META_KEY = 'live_bookmark_handle_v1';

function safeBookmarkUrl(raw?: string): string {
  const s = (raw || '').trim();
  if (!s) return '';
  if (/^(https?|file|ftp|mailto):/i.test(s)) return s;
  if (/^javascript:/i.test(s)) return '';
  return `https://${s}`;
}

/**
 * Convert a `chrome.bookmarks.getTree()` array into `BookmarkNode[]`
 * using deterministic Chrome node IDs so open folders stay selected on live sync.
 */
export function convertChromeBookmarkTree(tree: any[]): BookmarkNode[] {
  if (!Array.isArray(tree) || tree.length === 0) return [];

  const mapNode = (n: any): BookmarkNode | null => {
    if (!n || typeof n !== 'object') return null;
    if (n.url) {
      const url = safeBookmarkUrl(String(n.url));
      if (!url) return null;
      return {
        id: n.id != null ? `bm-${String(n.id)}` : uid('bm'),
        type: 'url',
        title: String(n.title || url).trim() || url,
        url,
        addedAt: Number(n.dateAdded) || Date.now(),
      };
    }
    const children = Array.isArray(n.children)
      ? (n.children.map(mapNode).filter(Boolean) as BookmarkNode[])
      : [];
    return {
      id: n.id != null ? `bmf-${String(n.id)}` : uid('bmf'),
      type: 'folder',
      title: String(n.title || 'Bookmarks').trim() || 'Bookmarks',
      children,
      addedAt: Number(n.dateAdded) || Date.now(),
    };
  };

  // Chromium's getTree() returns a single unnamed root [0] wrapping Bookmarks bar / Other bookmarks
  const rootChildren =
    tree.length === 1 && !tree[0]?.url && !tree[0]?.title && Array.isArray(tree[0]?.children)
      ? tree[0].children
      : tree;

  return rootChildren
    .map(mapNode)
    .filter((n: BookmarkNode | null): n is BookmarkNode => {
      if (!n) return false;
      // Omit completely empty secondary buckets (e.g. empty Mobile Bookmarks)
      if (n.type === 'folder' && (!n.children || n.children.length === 0) && /^(mobile bookmarks|synced bookmarks)$/i.test(n.title)) {
        return false;
      }
      return true;
    });
}

export function hasDirectChromeBookmarksApi(): boolean {
  return typeof (globalThis as any).chrome?.bookmarks?.getTree === 'function';
}

export function extractChromeBookmarkId(nodeId?: string | null): string | null {
  if (!nodeId) return null;
  if (nodeId.startsWith('bmf-')) return nodeId.slice(4);
  if (nodeId.startsWith('bm-')) return nodeId.slice(3);
  return null;
}

function isProtectedChromeRootId(rawId: string): boolean {
  return rawId === '0' || rawId === '1' || rawId === '2';
}

async function resolveDefaultChromeParentId(): Promise<string> {
  const ch = (globalThis as any).chrome;
  if (!ch?.bookmarks?.getTree) return '1';
  try {
    const tree = await new Promise<any[]>((resolve) => ch.bookmarks.getTree(resolve));
    const rootChildren = tree?.[0]?.children;
    if (Array.isArray(rootChildren) && rootChildren.length > 0 && rootChildren[0]?.id != null) {
      return String(rootChildren[0].id);
    }
  } catch {
    // ignore
  }
  return '1';
}

export async function createChromeBookmarkNode(
  parentNodeId: string | null,
  opts: { title: string; url?: string }
): Promise<BookmarkNode | null> {
  const ch = (globalThis as any).chrome;
  if (!ch?.bookmarks?.create) return null;
  try {
    const rawParent = extractChromeBookmarkId(parentNodeId);
    const parentId =
      rawParent && rawParent !== '0' ? rawParent : await resolveDefaultChromeParentId();
    const payload: Record<string, string> = {
      parentId,
      title: opts.title.trim(),
    };
    if (opts.url) payload.url = opts.url;
    const created: any = await ch.bookmarks.create(payload);
    if (!created || created.id == null) return null;
    if (created.url) {
      return {
        id: `bm-${String(created.id)}`,
        type: 'url',
        title: String(created.title || opts.title),
        url: String(created.url),
        addedAt: Number(created.dateAdded) || Date.now(),
      };
    }
    return {
      id: `bmf-${String(created.id)}`,
      type: 'folder',
      title: String(created.title || opts.title),
      children: [],
      addedAt: Number(created.dateAdded) || Date.now(),
    };
  } catch (err) {
    console.warn('Chrome bookmarks.create failed:', err);
    return null;
  }
}

export async function updateChromeBookmarkNode(
  nodeId: string,
  patch: { title?: string; url?: string }
): Promise<boolean> {
  const ch = (globalThis as any).chrome;
  if (!ch?.bookmarks?.update) return false;
  const rawId = extractChromeBookmarkId(nodeId);
  if (!rawId || isProtectedChromeRootId(rawId)) return false;
  try {
    const cleanPatch: Record<string, string> = {};
    if (patch.title !== undefined) cleanPatch.title = patch.title;
    if (patch.url !== undefined) cleanPatch.url = patch.url;
    await ch.bookmarks.update(rawId, cleanPatch);
    return true;
  } catch (err) {
    console.warn('Chrome bookmarks.update failed:', err);
    return false;
  }
}

export async function deleteChromeBookmarkNode(
  nodeId: string,
  isFolder: boolean
): Promise<boolean> {
  const ch = (globalThis as any).chrome;
  if (!ch?.bookmarks) return false;
  const rawId = extractChromeBookmarkId(nodeId);
  if (!rawId || isProtectedChromeRootId(rawId)) return false;
  try {
    if (isFolder && typeof ch.bookmarks.removeTree === 'function') {
      await ch.bookmarks.removeTree(rawId);
    } else if (typeof ch.bookmarks.remove === 'function') {
      await ch.bookmarks.remove(rawId);
    }
    return true;
  } catch (err) {
    console.warn('Chrome bookmarks delete failed:', err);
    return false;
  }
}

export function isExtensionBridgeDetected(): boolean {
  return (
    hasDirectChromeBookmarksApi() ||
    (typeof document !== 'undefined' &&
      document.documentElement.dataset.anywhereDoorBookmarksExt === '1')
  );
}

export function requestExtensionBookmarks(): void {
  const ch = (globalThis as any).chrome;
  if (ch?.bookmarks?.getTree) {
    try {
      ch.bookmarks.getTree((tree: any[]) => {
        if (Array.isArray(tree) && typeof window !== 'undefined') {
          window.postMessage(
            {
              channel: BOOKMARK_SYNC_CHANNEL,
              type: 'ANYWHERE_DOOR_BOOKMARKS_SYNC',
              tree,
              syncedAt: Date.now(),
            },
            window.location.origin
          );
        }
      });
    } catch {
      // ignore
    }
    return;
  }
  if (typeof window === 'undefined') return;
  window.postMessage(
    { channel: BOOKMARK_SYNC_CHANNEL, type: 'ANYWHERE_DOOR_REQUEST_BOOKMARKS' },
    window.location.origin
  );
}

export function subscribeExtensionBookmarks(
  onSync: (nodes: BookmarkNode[], syncedAt: number) => void,
  onReady?: () => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const onMessage = (event: MessageEvent) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.channel !== BOOKMARK_SYNC_CHANNEL) return;
    if (data.type === 'ANYWHERE_DOOR_EXTENSION_READY') {
      document.documentElement.dataset.anywhereDoorBookmarksExt = '1';
      onReady?.();
      return;
    }
    if (data.type === 'ANYWHERE_DOOR_BOOKMARKS_SYNC' && Array.isArray(data.tree)) {
      document.documentElement.dataset.anywhereDoorBookmarksExt = '1';
      onReady?.();
      const nodes = convertChromeBookmarkTree(data.tree);
      onSync(nodes, Number(data.syncedAt) || Date.now());
    }
  };

  window.addEventListener('message', onMessage);

  // Also subscribe directly if running inside an extension page with chrome.bookmarks access
  const ch = (globalThis as any).chrome;
  const pullDirect = () => {
    if (!ch?.bookmarks?.getTree) return;
    try {
      ch.bookmarks.getTree((tree: any[]) => {
        if (Array.isArray(tree)) {
          onReady?.();
          onSync(convertChromeBookmarkTree(tree), Date.now());
        }
      });
    } catch {
      // ignore
    }
  };
  if (ch?.bookmarks?.getTree) {
    pullDirect();
    ch.bookmarks.onCreated?.addListener?.(pullDirect);
    ch.bookmarks.onRemoved?.addListener?.(pullDirect);
    ch.bookmarks.onChanged?.addListener?.(pullDirect);
    ch.bookmarks.onMoved?.addListener?.(pullDirect);
    ch.bookmarks.onChildrenReordered?.addListener?.(pullDirect);
    ch.bookmarks.onImportEnded?.addListener?.(pullDirect);
  }

  return () => {
    window.removeEventListener('message', onMessage);
    if (ch?.bookmarks) {
      ch.bookmarks.onCreated?.removeListener?.(pullDirect);
      ch.bookmarks.onRemoved?.removeListener?.(pullDirect);
      ch.bookmarks.onChanged?.removeListener?.(pullDirect);
      ch.bookmarks.onMoved?.removeListener?.(pullDirect);
      ch.bookmarks.onChildrenReordered?.removeListener?.(pullDirect);
      ch.bookmarks.onImportEnded?.removeListener?.(pullDirect);
    }
  };
}

/* ---------------- PERSISTENT FILE SYSTEM HANDLE SYNC ---------------- */
export function supportsLiveFileHandleSync(): boolean {
  return typeof window !== 'undefined' && typeof (window as any).showOpenFilePicker === 'function';
}

export async function pickAndLinkLiveBookmarkFile(): Promise<{
  handleName: string;
  nodes: BookmarkNode[];
  lastModified: number;
} | null> {
  const picker = (window as any).showOpenFilePicker;
  if (typeof picker !== 'function') return null;

  try {
    const [handle] = await picker({
      multiple: false,
      types: [
        {
          description: 'Browser Bookmarks (HTML / JSON / Bookmarks)',
          accept: {
            'text/html': ['.html', '.htm'],
            'application/json': ['.json'],
            'text/plain': ['.url'],
          },
        },
      ],
      excludeAcceptAllOption: false,
    });
    if (!handle) return null;
    await setCachedDerivedMeta(HANDLE_META_KEY, handle);
    const file = await handle.getFile();
    const text = await file.text();
    const nodes = parseBookmarksContent(text, file.name);
    return { handleName: file.name, nodes, lastModified: file.lastModified };
  } catch {
    return null;
  }
}

export async function readLinkedLiveBookmarkFile(
  prevLastModified?: number,
  promptPermissionIfNeeded = false
): Promise<
  | { status: 'synced'; changed: boolean; handleName: string; nodes?: BookmarkNode[]; lastModified: number }
  | { status: 'needs-permission'; handleName: string }
  | { status: 'none' }
> {
  try {
    const handle: any = await getCachedDerivedMeta(HANDLE_META_KEY);
    if (!handle || typeof handle.getFile !== 'function') return { status: 'none' };

    let perm = await handle.queryPermission?.({ mode: 'read' });
    if (perm !== 'granted') {
      if (promptPermissionIfNeeded && typeof handle.requestPermission === 'function') {
        perm = await handle.requestPermission({ mode: 'read' });
      }
      if (perm !== 'granted') {
        return { status: 'needs-permission', handleName: String(handle.name || 'Bookmarks') };
      }
    }

    const file: File = await handle.getFile();
    if (prevLastModified && file.lastModified === prevLastModified) {
      return { status: 'synced', changed: false, handleName: file.name, lastModified: file.lastModified };
    }
    const text = await file.text();
    const nodes = parseBookmarksContent(text, file.name);
    return {
      status: 'synced',
      changed: true,
      handleName: file.name,
      nodes,
      lastModified: file.lastModified,
    };
  } catch {
    return { status: 'none' };
  }
}

export async function unlinkLiveBookmarkFile(): Promise<void> {
  await setCachedDerivedMeta(HANDLE_META_KEY, null);
}
