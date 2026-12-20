import type {
  ReadingRoomLibraryState,
  Shelf,
  ShelfViewSettings,
  ReaderSettings,
} from '../types/reading';

const DB_NAME = 'AnywhereDoorReadingRoomDB';
const DB_VERSION = 1;
const STORE_FILES = 'book_files';
const STORE_META = 'library_state';
const STATE_KEY = 'reading_room_state_v1';

export const DEFAULT_SHELF_ID = 'all-in-one';
export const RECENTS_SHELF_ID = 'opened-previously';

export const DEFAULT_SHELVES: Shelf[] = [
  {
    id: DEFAULT_SHELF_ID,
    name: 'All books',
    description: 'Every PDF, EPUB, DOCX, and PPTX in your personal library',
    woodStyle: 'oak',
    accent: '#7bc6de',
    isDefault: true,
    createdAt: 1,
    order: 0,
  },
  {
    id: RECENTS_SHELF_ID,
    name: 'Opened Previously',
    description: 'Books and documents you have opened recently',
    woodStyle: 'oak',
    accent: '#7bc6de',
    isDefault: true,
    createdAt: 2,
    order: 1,
  },
];

export const DEFAULT_SHELF_VIEW: ShelfViewSettings = {
  viewMode: 'shelves',
  bookScale: 162,
  showTitles: true,
  showAuthors: false,
  showProgress: true,
  showFormatBadge: true,
  showShelfWood: true,
  showAnalyticsBar: false,
  sortBy: 'recent',
  sortDir: 'desc',
};

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: 'slate',
  font: 'serif',
  fontSize: 18,
  lineHeight: 1.68,
  pageWidth: 740,
  paragraphSpacing: 0.9,
  textAlign: 'left',
  layout: 'scroll',
  bookShowCover: false,
  pdfZoom: 1.2,
  pdfFilter: 'original',
  bionicReading: false,
  readingRuler: false,
  ttsRate: 1.0,
  zenMode: false,
  dailyGoalMinutes: 25,
};

export function createDefaultLibraryState(): ReadingRoomLibraryState {
  return {
    shelves: DEFAULT_SHELVES,
    activeShelfId: DEFAULT_SHELF_ID,
    shelfView: { ...DEFAULT_SHELF_VIEW },
    reader: { ...DEFAULT_READER_SETTINGS },
    books: [],
    dailyReadSeconds: {},
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        db.createObjectStore(STORE_FILES);
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB failed'));
  });
}

export async function loadLibraryState(): Promise<ReadingRoomLibraryState> {
  const fallback = createDefaultLibraryState();
  try {
    const db = await openDb();
    const loaded = await new Promise<Partial<ReadingRoomLibraryState> | undefined>(
      (resolve, reject) => {
        const tx = db.transaction(STORE_META, 'readonly');
        const store = tx.objectStore(STORE_META);
        const req = store.get(STATE_KEY);
        req.onsuccess = () => resolve(req.result as Partial<ReadingRoomLibraryState> | undefined);
        req.onerror = () => reject(req.error);
      }
    );
    if (!loaded) {
      const lsRaw = localStorage.getItem(STATE_KEY);
      if (lsRaw) {
        return mergeLibraryState(JSON.parse(lsRaw));
      }
      return fallback;
    }
    return mergeLibraryState(loaded);
  } catch {
    try {
      const lsRaw = localStorage.getItem(STATE_KEY);
      if (lsRaw) return mergeLibraryState(JSON.parse(lsRaw));
    } catch {
      // ignore
    }
    return fallback;
  }
}

function mergeLibraryState(
  raw: Partial<ReadingRoomLibraryState> | undefined
): ReadingRoomLibraryState {
  const base = createDefaultLibraryState();
  if (!raw || typeof raw !== 'object') return base;
  const shelves =
    Array.isArray(raw.shelves) && raw.shelves.length > 0
      ? raw.shelves.map((s, idx) => ({
          ...s,
          woodStyle: s.woodStyle || 'walnut',
          accent: s.accent || '#d97706',
          order: typeof s.order === 'number' ? s.order : idx,
        }))
      : [...base.shelves];

  if (!shelves.some((s) => s.id === DEFAULT_SHELF_ID)) {
    shelves.unshift({ ...DEFAULT_SHELVES[0] });
  } else {
    const def = shelves.find((s) => s.id === DEFAULT_SHELF_ID);
    if (def && (!def.name || def.name === 'All in One')) {
      def.name = 'All books';
    }
  }

  if (!shelves.some((s) => s.id === RECENTS_SHELF_ID)) {
    shelves.splice(1, 0, { ...DEFAULT_SHELVES[1] });
  }

  let applyV2Defaults = false;
  try {
    if (!localStorage.getItem('reading_room_defaults_v2')) {
      applyV2Defaults = true;
      localStorage.setItem('reading_room_defaults_v2', '1');
    }
  } catch {
    // ignore storage errors
  }

  const migratedReader: ReaderSettings = {
    ...DEFAULT_READER_SETTINGS,
    ...(raw.reader || {}),
    ...(applyV2Defaults ? { theme: 'slate', layout: 'scroll' } : {}),
  };

  return {
    shelves,
    activeShelfId:
      typeof raw.activeShelfId === 'string' && shelves.some((s) => s.id === raw.activeShelfId)
        ? raw.activeShelfId
        : DEFAULT_SHELF_ID,
    shelfView: { ...DEFAULT_SHELF_VIEW, ...(raw.shelfView || {}) },
    reader: migratedReader,
    books: Array.isArray(raw.books) ? raw.books : [],
    dailyReadSeconds:
      raw.dailyReadSeconds && typeof raw.dailyReadSeconds === 'object'
        ? raw.dailyReadSeconds
        : {},
    openTabs: Array.isArray(raw.openTabs)
      ? raw.openTabs
          .filter((t) => t && typeof t.id === 'string' && (t.type === 'library' || t.type === 'book'))
          .map((t) => ({
            id: t.id,
            type: t.type,
            bookId: t.type === 'book' && typeof t.bookId === 'string' ? t.bookId : undefined,
            readerSettings: t.readerSettings
              ? {
                  ...DEFAULT_READER_SETTINGS,
                  ...t.readerSettings,
                  ...(applyV2Defaults ? { theme: 'slate', layout: 'scroll' } : {}),
                }
              : undefined,
          }))
      : undefined,
    activeTabId: typeof raw.activeTabId === 'string' ? raw.activeTabId : undefined,
    splitTabId: typeof raw.splitTabId === 'string' ? raw.splitTabId : undefined,
    splitRatio:
      typeof raw.splitRatio === 'number' && raw.splitRatio >= 0.25 && raw.splitRatio <= 0.75
        ? raw.splitRatio
        : 0.5,
  };
}

export async function saveLibraryState(state: ReadingRoomLibraryState): Promise<void> {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // quota fallback cleanly uses IndexedDB
  }
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    const store = tx.objectStore(STORE_META);
    store.put(state, STATE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function storeBookBinary(bookId: string, data: ArrayBuffer): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readwrite');
    tx.objectStore(STORE_FILES).put(data, bookId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadBookBinary(bookId: string): Promise<ArrayBuffer | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readonly');
    const req = tx.objectStore(STORE_FILES).get(bookId);
    req.onsuccess = () => resolve((req.result as ArrayBuffer | undefined) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteBookBinary(bookId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readwrite');
    tx.objectStore(STORE_FILES).delete(bookId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
