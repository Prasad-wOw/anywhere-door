import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  Columns2,
  Copy,
  Library,
  Plus,
  Save,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  BookRecord,
  ReaderSettings,
  ReadingRoomLibraryState,
  ShelfViewSettings,
  ShelfWoodStyle,
} from './types/reading';
import {
  DEFAULT_READER_SETTINGS,
  DEFAULT_SHELF_ID,
  createDefaultLibraryState,
  deleteBookBinary,
  loadLibraryState,
  saveLibraryState,
  storeBookBinary,
} from './storage/readingDb';
import {
  detectBookFormat,
  parseEpubBuffer,
  parsePdfMetadataAndCover,
  pickCoverPalette,
} from './utils/bookParsers';
import { parseDocxBuffer, parsePptxBuffer } from './utils/officeParsers';
import { buildSampleEpubBuffers } from './utils/sampleLibrary';
import { ShelvesLibrary } from './components/ShelvesLibrary';
import { ReaderView } from './components/ReaderView';

interface WorkspaceTab {
  id: string;
  type: 'library' | 'book';
  bookId?: string;
  readerSettings?: ReaderSettings;
}

interface TabContextMenuState {
  tabId: string;
  x: number;
  y: number;
}

function makeTabId(): string {
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export const App: React.FC = () => {
  const [state, setState] = useState<ReadingRoomLibraryState>(createDefaultLibraryState);
  const [hydrated, setHydrated] = useState(false);
  const [tabs, setTabs] = useState<WorkspaceTab[]>(() => [
    { id: 'tab-home', type: 'library' },
  ]);
  const [activeTabId, setActiveTabId] = useState<string>('tab-home');
  const [splitTabId, setSplitTabId] = useState<string | null>(null);
  const [splitRatio, setSplitRatio] = useState<number>(0.5);
  const [importing, setImporting] = useState<string | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [tabMenu, setTabMenu] = useState<TabContextMenuState | null>(null);
  const [dragTabId, setDragTabId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ tabId: string; side: 'before' | 'after' } | null>(null);

  // Per-tab unsaved working copies (document edits: strokes, highlights, bookmarks)
  const [draftBooks, setDraftBooks] = useState<Record<string, BookRecord>>({});
  const [dirtyTabs, setDirtyTabs] = useState<Record<string, boolean>>({});
  const [savedToastTabId, setSavedToastTabId] = useState<string | null>(null);
  const [pendingCloseTabId, setPendingCloseTabId] = useState<string | null>(null);

  // Zen mode hover reveal for top tab bar + reader topbar
  const [zenBarsRevealed, setZenBarsRevealed] = useState(false);
  const zenHideTimerRef = useRef<number | null>(null);
  const panelsWrapRef = useRef<HTMLDivElement>(null);
  const tabStripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hydrated) return;
    const el = tabStripRef.current?.querySelector<HTMLElement>('.rr-app-tab.active');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }
  }, [hydrated, activeTabId, tabs.length]);

  const showNotice = useCallback((msg: string) => {
    setNoticeBanner(msg);
    window.setTimeout(() => setNoticeBanner((curr) => (curr === msg ? null : curr)), 5000);
  }, []);

  const revealZenBars = useCallback(() => {
    if (zenHideTimerRef.current !== null) {
      window.clearTimeout(zenHideTimerRef.current);
      zenHideTimerRef.current = null;
    }
    setZenBarsRevealed(true);
  }, []);

  const scheduleHideZenBars = useCallback(() => {
    if (zenHideTimerRef.current !== null) {
      window.clearTimeout(zenHideTimerRef.current);
    }
    zenHideTimerRef.current = window.setTimeout(() => {
      setZenBarsRevealed(false);
      zenHideTimerRef.current = null;
    }, 240);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const loaded = await loadLibraryState();
      if (!active) return;
      setState(loaded);

      const validBookIds = new Set(loaded.books.map((b) => b.id));
      const restoredTabs: WorkspaceTab[] = (loaded.openTabs || [])
        .filter((t) => t.type === 'library' || (t.type === 'book' && t.bookId && validBookIds.has(t.bookId)))
        .map((t) => ({
          id: t.id,
          type: t.type,
          bookId: t.bookId,
          readerSettings: t.readerSettings
            ? { ...DEFAULT_READER_SETTINGS, ...t.readerSettings }
            : undefined,
        }));

      if (restoredTabs.length > 0) {
        setTabs(restoredTabs);
        const restoredActive =
          loaded.activeTabId && restoredTabs.some((t) => t.id === loaded.activeTabId)
            ? loaded.activeTabId
            : restoredTabs[0].id;
        setActiveTabId(restoredActive);
        if (
          loaded.splitTabId &&
          loaded.splitTabId !== restoredActive &&
          restoredTabs.some((t) => t.id === loaded.splitTabId)
        ) {
          setSplitTabId(loaded.splitTabId);
        }
      }
      if (typeof loaded.splitRatio === 'number') {
        setSplitRatio(Math.max(0.25, Math.min(0.75, loaded.splitRatio)));
      }

      setHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      void saveLibraryState({
        ...state,
        openTabs: tabs,
        activeTabId,
        splitTabId: splitTabId || undefined,
        splitRatio,
      });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [state, tabs, activeTabId, splitTabId, splitRatio, hydrated]);

  // Flush open tabs + state synchronously to localStorage before unload
  useEffect(() => {
    if (!hydrated) return;
    const onBeforeUnload = () => {
      try {
        localStorage.setItem(
          'anywhere_door_reading_room_state_v1',
          JSON.stringify({
            ...stateRef.current,
            openTabs: tabs,
            activeTabId,
            splitTabId: splitTabId || undefined,
            splitRatio,
          })
        );
      } catch {
        // ignore quota error
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [tabs, activeTabId, splitTabId, splitRatio, hydrated]);

  // Close tab context menu on any outside click / Escape
  useEffect(() => {
    if (!tabMenu) return;
    const close = () => setTabMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTabMenu(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [tabMenu]);

  const stateRef = useRef(state);
  stateRef.current = state;

  const importBuffers = useCallback(
    async (entries: { fileName: string; buffer: ArrayBuffer; mimeType?: string }[]) => {
      const createdBooks: BookRecord[] = [];
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const format = detectBookFormat(entry.fileName, entry.mimeType);
        if (!format) continue;

        setImporting(`Importing (${i + 1}/${entries.length})...`);
        const id = `book-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

        try {
          await storeBookBinary(id, entry.buffer.slice(0));

          if (format === 'epub') {
            const parsed = await parseEpubBuffer(entry.buffer, entry.fileName, {
              resolveImages: false,
            });
            createdBooks.push({
              id,
              title: parsed.title,
              author: parsed.author,
              publisher: parsed.publisher,
              year: parsed.year,
              language: parsed.language,
              description: parsed.description,
              format: 'epub',
              fileName: entry.fileName,
              fileSize: entry.buffer.byteLength,
              coverDataUrl: parsed.coverDataUrl,
              coverGradient: pickCoverPalette(parsed.title + entry.fileName),
              shelfIds:
                state.activeShelfId !== DEFAULT_SHELF_ID ? [state.activeShelfId] : [],
              tags: [],
              totalPages: Math.max(1, parsed.chapters.length),
              totalWords: parsed.totalWords,
              currentPage: 1,
              currentChapterIndex: 0,
              chapterScrollRatio: 0,
              progress: 0,
              totalReadSeconds: 0,
              sessionsCount: 0,
              estimatedWpm: 215,
              addedAt: Date.now(),
              bookmarks: [],
              highlights: [],
              strokes: [],
            });
          } else if (format === 'docx') {
            const parsed = await parseDocxBuffer(entry.buffer, entry.fileName);
            createdBooks.push({
              id,
              title: parsed.title,
              author: parsed.author,
              year: parsed.year,
              description: parsed.description,
              format: 'docx',
              fileName: entry.fileName,
              fileSize: entry.buffer.byteLength,
              coverGradient: ['#1e3a8a', '#2563eb'],
              shelfIds:
                state.activeShelfId !== DEFAULT_SHELF_ID ? [state.activeShelfId] : [],
              tags: [],
              totalPages: Math.max(1, parsed.chapters.length),
              totalWords: parsed.totalWords,
              currentPage: 1,
              currentChapterIndex: 0,
              chapterScrollRatio: 0,
              progress: 0,
              totalReadSeconds: 0,
              sessionsCount: 0,
              estimatedWpm: 220,
              addedAt: Date.now(),
              bookmarks: [],
              highlights: [],
              strokes: [],
            });
          } else if (format === 'pptx') {
            const parsed = await parsePptxBuffer(entry.buffer, entry.fileName);
            createdBooks.push({
              id,
              title: parsed.title,
              author: parsed.author,
              year: parsed.year,
              description: parsed.description,
              format: 'pptx',
              fileName: entry.fileName,
              fileSize: entry.buffer.byteLength,
              coverDataUrl: parsed.coverDataUrl,
              coverGradient: ['#9a3412', '#f97316'],
              shelfIds:
                state.activeShelfId !== DEFAULT_SHELF_ID ? [state.activeShelfId] : [],
              tags: [],
              totalPages: Math.max(1, parsed.chapters.length),
              totalWords: parsed.totalWords,
              currentPage: 1,
              currentChapterIndex: 0,
              chapterScrollRatio: 0,
              progress: 0,
              totalReadSeconds: 0,
              sessionsCount: 0,
              estimatedWpm: 200,
              addedAt: Date.now(),
              bookmarks: [],
              highlights: [],
              strokes: [],
            });
          } else {
            const meta = await parsePdfMetadataAndCover(entry.buffer, entry.fileName);
            createdBooks.push({
              id,
              title: meta.title,
              author: meta.author,
              publisher: meta.publisher,
              year: meta.year,
              format: 'pdf',
              fileName: entry.fileName,
              fileSize: entry.buffer.byteLength,
              coverDataUrl: meta.coverDataUrl,
              coverGradient: pickCoverPalette(meta.title + entry.fileName),
              shelfIds:
                state.activeShelfId !== DEFAULT_SHELF_ID ? [state.activeShelfId] : [],
              tags: [],
              totalPages: Math.max(1, meta.totalPages),
              totalWords: meta.totalWords,
              currentPage: 1,
              currentChapterIndex: 0,
              chapterScrollRatio: 0,
              progress: 0,
              totalReadSeconds: 0,
              sessionsCount: 0,
              estimatedWpm: 205,
              addedAt: Date.now(),
              bookmarks: [],
              highlights: [],
              strokes: [],
            });
          }
        } catch (err) {
          console.error('Failed to import file:', entry.fileName, err);
          showNotice(`Could not open "${entry.fileName}". Please verify it is a valid file.`);
        }
      }

      if (createdBooks.length > 0) {
        setState((prev) => ({
          ...prev,
          books: [...createdBooks, ...prev.books],
        }));
      }
      setImporting(null);
      return createdBooks;
    },
    [state.activeShelfId, showNotice]
  );

  const handleImportFiles = useCallback(
    async (files: FileList | File[]) => {
      const arr = Array.from(files);
      const buffers: { fileName: string; buffer: ArrayBuffer; mimeType?: string }[] = [];
      let skippedLegacyPpt = false;
      for (const file of arr) {
        if (file.name.toLowerCase().endsWith('.ppt')) {
          skippedLegacyPpt = true;
          continue;
        }
        if (!detectBookFormat(file.name, file.type)) continue;
        const buf = await file.arrayBuffer();
        buffers.push({ fileName: file.name, buffer: buf, mimeType: file.type });
      }
      if (skippedLegacyPpt) {
        showNotice('Legacy binary .ppt files are not supported directly — please save or convert to .pptx in PowerPoint/LibreOffice.');
      }
      if (buffers.length > 0) {
        await importBuffers(buffers);
      }
    },
    [importBuffers, showNotice]
  );

  const handleLoadSamples = useCallback(async () => {
    setImporting('Preparing classics...');
    try {
      const samples = await buildSampleEpubBuffers();
      const nonDupes = samples.filter(
        (s) => !state.books.some((b) => b.fileName === s.fileName)
      );
      if (nonDupes.length > 0) {
        await importBuffers(nonDupes);
      }
    } finally {
      setImporting(null);
    }
  }, [importBuffers, state.books]);

  const handleOpenBookInTab = useCallback(
    (bookId: string, sourceTabId?: string) => {
      setState((prev) => ({
        ...prev,
        books: prev.books.map((b) =>
          b.id === bookId
            ? {
                ...b,
                lastOpenedAt: Date.now(),
                sessionsCount: (b.sessionsCount || 0) + 1,
              }
            : b
        ),
      }));

      setTabs((prevTabs) => {
        const targetId = sourceTabId || activeTabId;
        const targetTab = prevTabs.find((t) => t.id === targetId);
        // Only focus an existing tab if the user isn't explicitly opening inside a split/new library tab
        if (!sourceTabId) {
          const existing = prevTabs.find((t) => t.type === 'book' && t.bookId === bookId);
          if (existing) {
            setActiveTabId(existing.id);
            return prevTabs;
          }
        }
        const initialSettings: ReaderSettings = {
          ...DEFAULT_READER_SETTINGS,
          ...stateRef.current.reader,
        };
        if (targetTab && targetTab.type === 'library') {
          setActiveTabId(targetTab.id);
          return prevTabs.map((t) =>
            t.id === targetTab.id
              ? { ...t, type: 'book', bookId, readerSettings: initialSettings }
              : t
          );
        }
        const newTab: WorkspaceTab = {
          id: makeTabId(),
          type: 'book',
          bookId,
          readerSettings: initialSettings,
        };
        setActiveTabId(newTab.id);
        return [...prevTabs, newTab];
      });
    },
    [activeTabId]
  );

  const handledFileParamRef = useRef(false);

  // Open a local file:// PDF redirected from Chrome's tab watcher (?file=...)
  useEffect(() => {
    if (!hydrated || handledFileParamRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const fileUrl = params.get('file');
    if (!fileUrl) return;
    handledFileParamRef.current = true;

    // Remove ?file= immediately so a page reload doesn't re-import the same PDF
    window.history.replaceState({}, '', window.location.pathname + window.location.hash);

    if (!/^file:\/\//i.test(fileUrl)) {
      showNotice('Only local file:// PDF links can be opened directly.');
      return;
    }

    let fileName = 'document.pdf';
    try {
      const parsed = new URL(fileUrl);
      const rawName = parsed.pathname.split('/').pop() || 'document.pdf';
      fileName = decodeURIComponent(rawName);
      if (!fileName.toLowerCase().endsWith('.pdf')) {
        showNotice('Direct file:// opening currently supports PDF documents only.');
        return;
      }
    } catch {
      showNotice('Could not parse the local PDF path.');
      return;
    }

    void (async () => {
      setImporting(`Opening ${fileName}...`);
      try {
        const res = await fetch(fileUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buffer = await res.arrayBuffer();
        const existing = stateRef.current.books.find(
          (b) => b.format === 'pdf' && b.fileName === fileName && b.fileSize === buffer.byteLength
        );
        if (existing) {
          setImporting(null);
          handleOpenBookInTab(existing.id);
          return;
        }
        const created = await importBuffers([
          { fileName, buffer, mimeType: 'application/pdf' },
        ]);
        if (created.length > 0) {
          handleOpenBookInTab(created[0].id);
        }
      } catch (err) {
        console.error('Failed to load local file:// PDF:', fileUrl, err);
        setImporting(null);
        showNotice(
          `Could not open "${fileName}". Enable "Allow access to file URLs" for Reading Room in chrome://extensions.`
        );
      }
    })();
  }, [hydrated, importBuffers, handleOpenBookInTab, showNotice]);

  // Tauri desktop app: open files passed via CLI args / OS "Open with Reading Room"
  useEffect(() => {
    if (!hydrated || !('__TAURI_INTERNALS__' in window)) return;
    let active = true;
    let unlisten: (() => void) | null = null;

    const openPaths = async (paths: string[]) => {
      if (!active || paths.length === 0) return;
      const { invoke } = await import('@tauri-apps/api/core');
      for (const filePath of paths) {
        if (!active) return;
        try {
          setImporting('Opening file...');
          const payload = await invoke<{
            file_name: string;
            mime_type: string;
            bytes: number[];
          }>('read_local_file', { path: filePath });
          const buffer = new Uint8Array(payload.bytes).buffer;
          const existing = stateRef.current.books.find(
            (b) => b.fileName === payload.file_name && b.fileSize === buffer.byteLength
          );
          if (existing) {
            setImporting(null);
            handleOpenBookInTab(existing.id);
            continue;
          }
          const created = await importBuffers([
            { fileName: payload.file_name, buffer, mimeType: payload.mime_type },
          ]);
          if (created.length > 0) {
            handleOpenBookInTab(created[0].id);
          }
        } catch (err) {
          console.error('Failed to open local file via Tauri:', filePath, err);
          setImporting(null);
          showNotice(`Could not open "${filePath}".`);
        }
      }
    };

    void (async () => {
      const { invoke } = await import('@tauri-apps/api/core');
      const { listen } = await import('@tauri-apps/api/event');
      const pending = await invoke<string[]>('take_pending_files');
      if (pending.length > 0) await openPaths(pending);
      unlisten = await listen<string[]>('open-files', (event) => {
        void openPaths(event.payload || []);
      });
    })();

    return () => {
      active = false;
      if (unlisten) unlisten();
    };
  }, [hydrated, importBuffers, handleOpenBookInTab, showNotice]);

  const handleNewLibraryTab = useCallback((insertAfterId?: string) => {
    const newTab: WorkspaceTab = { id: makeTabId(), type: 'library' };
    setTabs((prev) => {
      if (!insertAfterId) return [...prev, newTab];
      const idx = prev.findIndex((t) => t.id === insertAfterId);
      if (idx === -1) return [...prev, newTab];
      const next = [...prev];
      next.splice(idx + 1, 0, newTab);
      return next;
    });
    setActiveTabId(newTab.id);
  }, []);

  const handleDuplicateTab = useCallback((tabId: string) => {
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === tabId);
      if (idx === -1) return prev;
      const src = prev[idx];
      const copy: WorkspaceTab = {
        id: makeTabId(),
        type: src.type,
        bookId: src.bookId,
        readerSettings: src.readerSettings ? { ...src.readerSettings } : undefined,
      };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      setActiveTabId(copy.id);
      return next;
    });
  }, []);

  const handleSplitTab = useCallback(
    (tabId: string) => {
      if (splitTabId === tabId || (splitTabId && activeTabId === tabId)) {
        setSplitTabId(null);
        return;
      }
      setTabs((prev) => {
        const other = prev.find((t) => t.id !== tabId);
        if (other) {
          setActiveTabId(tabId);
          setSplitTabId(other.id);
          return prev;
        }
        // Only 1 tab open -> open a new Library tab on the right side for instant split browsing
        const newLib: WorkspaceTab = { id: makeTabId(), type: 'library' };
        setActiveTabId(tabId);
        setSplitTabId(newLib.id);
        return [...prev, newLib];
      });
    },
    [splitTabId, activeTabId]
  );

  const handleSwapSplitPanes = useCallback(() => {
    if (!splitTabId) return;
    const prevActive = activeTabId;
    setActiveTabId(splitTabId);
    setSplitTabId(prevActive);
  }, [activeTabId, splitTabId]);

  const handleMoveTab = useCallback((tabId: string, dir: -1 | 1) => {
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === tabId);
      const nextIdx = idx + dir;
      if (idx === -1 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(nextIdx, 0, moved);
      return next;
    });
  }, []);

  const handleShowLibrary = useCallback(() => {
    setTabs((prev) => {
      const existingLib = prev.find((t) => t.type === 'library');
      if (existingLib) {
        setActiveTabId(existingLib.id);
        return prev;
      }
      const newTab: WorkspaceTab = { id: makeTabId(), type: 'library' };
      setActiveTabId(newTab.id);
      return [...prev, newTab];
    });
  }, []);

  const forceCloseTab = useCallback(
    (tabId: string) => {
      setDraftBooks((prev) => {
        if (!(tabId in prev)) return prev;
        const next = { ...prev };
        delete next[tabId];
        return next;
      });
      setDirtyTabs((prev) => {
        if (!(tabId in prev)) return prev;
        const next = { ...prev };
        delete next[tabId];
        return next;
      });
      if (splitTabId === tabId) setSplitTabId(null);
      setTabs((prev) => {
        if (prev.length <= 1) {
          const fallback: WorkspaceTab = { id: makeTabId(), type: 'library' };
          setActiveTabId(fallback.id);
          return [fallback];
        }
        const idx = prev.findIndex((t) => t.id === tabId);
        if (idx === -1) return prev;
        const next = prev.filter((t) => t.id !== tabId);
        if (activeTabId === tabId) {
          const nextActive = next[Math.min(idx, next.length - 1)];
          if (nextActive) {
            setActiveTabId(nextActive.id);
            if (splitTabId === nextActive.id) setSplitTabId(null);
          }
        }
        return next;
      });
    },
    [activeTabId, splitTabId]
  );

  const requestCloseTab = useCallback(
    (tabId: string) => {
      if (dirtyTabs[tabId]) {
        setPendingCloseTabId(tabId);
        return;
      }
      forceCloseTab(tabId);
    },
    [dirtyTabs, forceCloseTab]
  );

  const handleCloseOtherTabs = useCallback(
    (keepTabId: string) => {
      const toClose = tabs.filter((t) => t.id !== keepTabId);
      const dirtyOne = toClose.find((t) => dirtyTabs[t.id]);
      if (dirtyOne) {
        setPendingCloseTabId(dirtyOne.id);
        return;
      }
      setSplitTabId(null);
      setTabs((prev) => prev.filter((t) => t.id === keepTabId));
      setActiveTabId(keepTabId);
    },
    [tabs, dirtyTabs]
  );

  const handleCloseTabsToRight = useCallback(
    (tabId: string) => {
      const idx = tabs.findIndex((t) => t.id === tabId);
      if (idx === -1) return;
      const toClose = tabs.slice(idx + 1);
      const dirtyOne = toClose.find((t) => dirtyTabs[t.id]);
      if (dirtyOne) {
        setPendingCloseTabId(dirtyOne.id);
        return;
      }
      const keepIds = new Set(tabs.slice(0, idx + 1).map((t) => t.id));
      if (splitTabId && !keepIds.has(splitTabId)) setSplitTabId(null);
      setTabs((prev) => prev.slice(0, idx + 1));
      if (!keepIds.has(activeTabId)) setActiveTabId(tabId);
    },
    [tabs, dirtyTabs, activeTabId, splitTabId]
  );

  // Passive reading metadata updates (page/progress) — does NOT mark tab dirty
  const handleUpdateBook = useCallback(
    (bookId: string, updater: (prev: BookRecord) => BookRecord) => {
      setState((prev) => ({
        ...prev,
        books: prev.books.map((b) => (b.id === bookId ? updater(b) : b)),
      }));
      setDraftBooks((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const [tid, draft] of Object.entries(prev)) {
          if (draft.id === bookId) {
            next[tid] = updater(draft);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    },
    []
  );

  const handleUpdateTabDocument = useCallback(
    (tabId: string, bookId: string, updater: (prev: BookRecord) => BookRecord) => {
      setDraftBooks((prev) => {
        const base =
          prev[tabId] || stateRef.current.books.find((b) => b.id === bookId);
        if (!base) return prev;
        return { ...prev, [tabId]: updater(base) };
      });
      setDirtyTabs((prev) => (prev[tabId] ? prev : { ...prev, [tabId]: true }));
    },
    []
  );

  const handleSaveTabDocument = useCallback(
    (tabId: string) => {
      const draft = draftBooks[tabId];
      if (!draft) {
        setSavedToastTabId(tabId);
        window.setTimeout(() => setSavedToastTabId((c) => (c === tabId ? null : c)), 1200);
        return;
      }

      const nextState: ReadingRoomLibraryState = {
        ...stateRef.current,
        books: stateRef.current.books.map((b) => (b.id === draft.id ? draft : b)),
        openTabs: tabs,
        activeTabId,
        splitTabId: splitTabId || undefined,
        splitRatio,
      };
      setState(nextState);
      void saveLibraryState(nextState);

      setDraftBooks((prev) => {
        const next = { ...prev };
        delete next[tabId];
        return next;
      });
      setDirtyTabs((prev) => {
        const next = { ...prev };
        delete next[tabId];
        return next;
      });
      setSavedToastTabId(tabId);
      window.setTimeout(() => setSavedToastTabId((c) => (c === tabId ? null : c)), 1400);
    },
    [draftBooks, tabs, activeTabId, splitTabId, splitRatio]
  );

  const handleDeleteBook = useCallback(
    (bookId: string) => {
      void deleteBookBinary(bookId);
      setState((prev) => ({
        ...prev,
        books: prev.books.filter((b) => b.id !== bookId),
      }));
      setTabs((prev) => {
        const filtered = prev.filter((t) => t.bookId !== bookId);
        if (filtered.length === 0) {
          const fallback: WorkspaceTab = { id: makeTabId(), type: 'library' };
          setActiveTabId(fallback.id);
          setSplitTabId(null);
          return [fallback];
        }
        if (!filtered.some((t) => t.id === activeTabId)) {
          setActiveTabId(filtered[0].id);
        }
        if (splitTabId && !filtered.some((t) => t.id === splitTabId)) {
          setSplitTabId(null);
        }
        return filtered;
      });
    },
    [activeTabId, splitTabId]
  );

  const handleSaveShelf = useCallback(
    (data: {
      id?: string;
      name: string;
      description: string;
      woodStyle: ShelfWoodStyle;
      accent: string;
    }) => {
      setState((prev) => {
        if (data.id) {
          return {
            ...prev,
            shelves: prev.shelves.map((s) =>
              s.id === data.id
                ? {
                    ...s,
                    name: data.name,
                    description: data.description,
                    woodStyle: data.woodStyle,
                    accent: data.accent,
                  }
                : s
            ),
          };
        }
        const newId = `shelf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        return {
          ...prev,
          activeShelfId: newId,
          shelves: [
            ...prev.shelves,
            {
              id: newId,
              name: data.name,
              description: data.description,
              woodStyle: data.woodStyle,
              accent: data.accent,
              createdAt: Date.now(),
              order: prev.shelves.length,
            },
          ],
        };
      });
    },
    []
  );

  const handleDeleteShelf = useCallback((shelfId: string) => {
    if (shelfId === DEFAULT_SHELF_ID) return;
    setState((prev) => ({
      ...prev,
      activeShelfId:
        prev.activeShelfId === shelfId ? DEFAULT_SHELF_ID : prev.activeShelfId,
      shelves: prev.shelves.filter((s) => s.id !== shelfId),
      books: prev.books.map((b) => ({
        ...b,
        shelfIds: b.shelfIds.filter((id) => id !== shelfId),
      })),
    }));
  }, []);

  const handleUpdateShelfView = useCallback((patch: Partial<ShelfViewSettings>) => {
    setState((prev) => ({
      ...prev,
      shelfView: { ...prev.shelfView, ...patch },
    }));
  }, []);

  const handleUpdateTabReaderSettings = useCallback(
    (tabId: string, patch: Partial<ReaderSettings>) => {
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== tabId) return t;
          const current: ReaderSettings = t.readerSettings || {
            ...DEFAULT_READER_SETTINGS,
            ...stateRef.current.reader,
          };
          return { ...t, readerSettings: { ...current, ...patch } };
        })
      );
      if ('zenMode' in patch && !patch.zenMode) {
        setZenBarsRevealed(false);
      }
    },
    []
  );

  const handleReorderTab = useCallback(
    (sourceId: string, targetId: string, side: 'before' | 'after') => {
      if (sourceId === targetId) return;
      setTabs((prev) => {
        const srcIdx = prev.findIndex((t) => t.id === sourceId);
        const tgtIdx = prev.findIndex((t) => t.id === targetId);
        if (srcIdx === -1 || tgtIdx === -1) return prev;
        const next = [...prev];
        const [moved] = next.splice(srcIdx, 1);
        const newTgtIdx = next.findIndex((t) => t.id === targetId);
        const insertAt = side === 'before' ? newTgtIdx : newTgtIdx + 1;
        next.splice(insertAt, 0, moved);
        return next;
      });
    },
    []
  );

  // Drag handler for Split View resizer
  const startSplitResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const wrap = panelsWrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const onMove = (ev: MouseEvent) => {
      const ratio = (ev.clientX - rect.left) / Math.max(1, rect.width);
      setSplitRatio(Math.max(0.25, Math.min(0.75, ratio)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  if (!hydrated) {
    return (
      <div className="rr-boot-screen">
        <span>Opening Reading Room...</span>
      </div>
    );
  }

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activeTabTheme =
    activeTab?.type === 'book'
      ? activeTab.readerSettings?.theme || state.reader.theme
      : 'library';
  const splitTab =
    splitTabId && splitTabId !== activeTab?.id
      ? tabs.find((t) => t.id === splitTabId) || null
      : null;
  const isSplitActive = Boolean(splitTab);

  const activeTabSettings = activeTab?.readerSettings || state.reader;
  const isZenBookActive =
    !isSplitActive && activeTab?.type === 'book' && Boolean(activeTabSettings.zenMode);

  const pendingCloseTab = pendingCloseTabId
    ? tabs.find((t) => t.id === pendingCloseTabId) || null
    : null;
  const pendingCloseBook = pendingCloseTab?.bookId
    ? state.books.find((b) => b.id === pendingCloseTab.bookId) || null
    : null;

  const menuTab = tabMenu ? tabs.find((t) => t.id === tabMenu.tabId) || null : null;
  const menuTabIdx = menuTab ? tabs.findIndex((t) => t.id === menuTab.id) : -1;

  const renderTabPaneContent = (tab: WorkspaceTab, isFocused: boolean, isVisible: boolean) => {
    if (tab.type === 'book' && tab.bookId) {
      const savedBook = state.books.find((b) => b.id === tab.bookId);
      if (!savedBook) return null;
      const effectiveBook = draftBooks[tab.id] || savedBook;
      const tabSettings = tab.readerSettings || state.reader;

      return (
        <ReaderView
          book={effectiveBook}
          settings={tabSettings}
          isActive={isFocused}
          isVisible={isVisible}
          isDirty={Boolean(dirtyTabs[tab.id])}
          zenBarsRevealed={isZenBookActive && zenBarsRevealed}
          onZenBarEnter={revealZenBars}
          onZenBarLeave={scheduleHideZenBars}
          saveToast={savedToastTabId === tab.id}
          onBack={handleShowLibrary}
          onUpdateSettings={(patch) => handleUpdateTabReaderSettings(tab.id, patch)}
          onUpdateDocument={(updater) =>
            handleUpdateTabDocument(tab.id, savedBook.id, updater)
          }
          onUpdateBook={handleUpdateBook}
          onSaveDocument={() => handleSaveTabDocument(tab.id)}
        />
      );
    }

    return (
      <ShelvesLibrary
        state={state}
        importing={importing}
        onImportFiles={handleImportFiles}
        onLoadSamples={handleLoadSamples}
        onOpenBook={(bookId) => handleOpenBookInTab(bookId, tab.id)}
        onSelectShelf={(id) =>
          setState((prev) => ({ ...prev, activeShelfId: id }))
        }
        onSaveShelf={handleSaveShelf}
        onDeleteShelf={handleDeleteShelf}
        onUpdateShelfView={handleUpdateShelfView}
        onUpdateBook={handleUpdateBook}
        onDeleteBook={handleDeleteBook}
      />
    );
  };

  return (
    <div
      data-tab-theme={activeTabTheme}
      className={`rr-app-shell ${isZenBookActive ? 'is-zen' : ''} ${
        isZenBookActive && zenBarsRevealed ? 'is-zen-revealed' : ''
      }`}
    >
      {isZenBookActive && (
        <div
          className="rr-zen-top-hover-zone"
          onMouseEnter={revealZenBars}
          aria-hidden="true"
        />
      )}

      {/* Browser-Style Multi-Book Tab Strip */}
      <nav
        className="rr-tabs-bar"
        aria-label="Open tabs"
        onMouseEnter={isZenBookActive ? revealZenBars : undefined}
        onMouseLeave={isZenBookActive ? scheduleHideZenBars : undefined}
      >
        <div
          ref={tabStripRef}
          className="rr-tabs-strip"
          role="tablist"
          onWheel={(e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
              e.currentTarget.scrollLeft += e.deltaY;
            }
          }}
        >
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab?.id;
            const isSplitPane = splitTab?.id === tab.id;
            const isDirty = Boolean(dirtyTabs[tab.id]);
            const book =
              tab.type === 'book' && tab.bookId
                ? state.books.find((b) => b.id === tab.bookId) || null
                : null;
            const label = book ? book.title : 'Library';

            return (
              <div
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                draggable
                className={`rr-app-tab ${isActive ? 'active' : ''} ${
                  isSplitPane ? 'is-split-mate' : ''
                } ${dragTabId === tab.id ? 'is-dragging' : ''} ${
                  dropTarget?.tabId === tab.id ? `is-drop-${dropTarget.side}` : ''
                }`}
                title={
                  isDirty
                    ? `${label} (unsaved changes) — Drag to reorder · Right-click for options`
                    : `${label} — Drag to reorder · Right-click for options`
                }
                onDragStart={(e) => {
                  setDragTabId(tab.id);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', tab.id);
                }}
                onDragOver={(e) => {
                  if (!dragTabId || dragTabId === tab.id) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  const rect = e.currentTarget.getBoundingClientRect();
                  const side = e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
                  setDropTarget((prev) =>
                    prev?.tabId === tab.id && prev.side === side ? prev : { tabId: tab.id, side }
                  );
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setDropTarget((prev) => (prev?.tabId === tab.id ? null : prev));
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const sourceId = dragTabId || e.dataTransfer.getData('text/plain');
                  if (sourceId && sourceId !== tab.id) {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const side = e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
                    handleReorderTab(sourceId, tab.id, side);
                  }
                  setDragTabId(null);
                  setDropTarget(null);
                }}
                onDragEnd={() => {
                  setDragTabId(null);
                  setDropTarget(null);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const menuW = 216;
                  const menuH = 310;
                  const x = Math.min(window.innerWidth - menuW - 8, Math.max(8, e.clientX));
                  const y = Math.min(window.innerHeight - menuH - 8, Math.max(8, e.clientY));
                  setTabMenu({ tabId: tab.id, x, y });
                }}
                onMouseDown={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    requestCloseTab(tab.id);
                  }
                }}
              >
                <button
                  type="button"
                  className="rr-app-tab-main"
                  onClick={() => setActiveTabId(tab.id)}
                >
                  {book ? (
                    <BookOpen
                      size={13}
                      className={`rr-app-tab-icon is-book is-${book.format}`}
                    />
                  ) : (
                    <img
                      src="./icons/icon-32.png"
                      alt=""
                      width={14}
                      height={14}
                      className="rr-app-tab-icon rr-app-brand-img"
                    />
                  )}
                  <span className="rr-app-tab-title">{label}</span>
                  {isDirty && (
                    <span className="rr-dirty-star" aria-label="Unsaved changes">
                      *
                    </span>
                  )}
                  {isSplitPane && (
                    <Columns2 size={10} className="rr-app-tab-split-dot" />
                  )}
                </button>
                <button
                  type="button"
                  className="rr-app-tab-close"
                  aria-label={`Close ${label}`}
                  title="Close tab"
                  onClick={(e) => {
                    e.stopPropagation();
                    requestCloseTab(tab.id);
                  }}
                >
                  <X size={11} />
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          className="rr-new-tab-btn"
          onClick={() => handleNewLibraryTab()}
          title="New Tab — Open another book"
          aria-label="New tab"
        >
          <Plus size={14} />
        </button>
      </nav>

      {noticeBanner && (
        <div className="rr-notice-banner" role="status">
          <span>{noticeBanner}</span>
          <button type="button" onClick={() => setNoticeBanner(null)} aria-label="Dismiss">
            <X size={13} />
          </button>
        </div>
      )}

      {/* Mount only visible tab panes (1 normally, 2 in Split View) to keep RAM usage low */}
      <div
        ref={panelsWrapRef}
        className={`rr-app-tab-panels ${isSplitActive ? 'is-split' : ''}`}
      >
        {tabs.map((tab) => {
          const isPrimary = tab.id === activeTab?.id;
          const isSecondary = tab.id === splitTab?.id;
          const isVisible = isPrimary || isSecondary;
          if (!isVisible) return null;
          const orderStyle: React.CSSProperties = isSplitActive
            ? {
                order: isPrimary ? 0 : 2,
                flexBasis: `${Math.round((isPrimary ? splitRatio : 1 - splitRatio) * 1000) / 10}%`,
                flexGrow: 0,
                flexShrink: 0,
              }
            : {};

          return (
            <div
              key={tab.id}
              className={`rr-app-tab-pane ${
                isSplitActive && isPrimary ? 'is-split-focused' : ''
              }`}
              style={orderStyle}
              onMouseDown={() => {
                if (isSplitActive && isSecondary) {
                  // Clicking secondary pane focuses it while keeping split intact
                  setSplitTabId(activeTab.id);
                  setActiveTabId(tab.id);
                }
              }}
            >
              {renderTabPaneContent(tab, isPrimary, isVisible)}
            </div>
          );
        })}

        {isSplitActive && (
          <div
            className="rr-split-resizer"
            style={{ order: 1 }}
            onMouseDown={startSplitResize}
            onDoubleClick={() => setSplitRatio(0.5)}
            title="Drag to resize split view (double-click to reset 50/50)"
          >
            <button
              type="button"
              className="rr-split-swap-btn"
              title="Swap panes"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={handleSwapSplitPanes}
            >
              <ArrowLeftRight size={11} />
            </button>
            <button
              type="button"
              className="rr-split-close-btn"
              title="Close split view"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => setSplitTabId(null)}
            >
              <X size={11} />
            </button>
          </div>
        )}
      </div>

      {/* Right-Click Tab Context Menu */}
      {menuTab && tabMenu && (
        <div
          className="rr-tab-ctx-menu"
          role="menu"
          style={{ left: tabMenu.x, top: tabMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              handleNewLibraryTab(menuTab.id);
              setTabMenu(null);
            }}
          >
            <Plus size={13} />
            <span>New Tab to the Right</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              handleDuplicateTab(menuTab.id);
              setTabMenu(null);
            }}
          >
            <Copy size={13} />
            <span>Duplicate Tab</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              handleSplitTab(menuTab.id);
              setTabMenu(null);
            }}
          >
            <Columns2 size={13} />
            <span>
              {isSplitActive && (splitTab?.id === menuTab.id || activeTab?.id === menuTab.id)
                ? 'Unsplit View'
                : 'Split View'}
            </span>
          </button>
          {isSplitActive && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                handleSwapSplitPanes();
                setTabMenu(null);
              }}
            >
              <ArrowLeftRight size={13} />
              <span>Swap Split Panes</span>
            </button>
          )}

          <div className="rr-tab-ctx-sep" />

          <button
            type="button"
            role="menuitem"
            disabled={menuTabIdx <= 0}
            onClick={() => {
              handleMoveTab(menuTab.id, -1);
              setTabMenu(null);
            }}
          >
            <ArrowLeft size={13} />
            <span>Move Left</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={menuTabIdx === -1 || menuTabIdx >= tabs.length - 1}
            onClick={() => {
              handleMoveTab(menuTab.id, 1);
              setTabMenu(null);
            }}
          >
            <ArrowRight size={13} />
            <span>Move Right</span>
          </button>

          {dirtyTabs[menuTab.id] && (
            <>
              <div className="rr-tab-ctx-sep" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  handleSaveTabDocument(menuTab.id);
                  setTabMenu(null);
                }}
              >
                <Save size={13} />
                <span>Save Changes (Ctrl+S)</span>
              </button>
            </>
          )}

          <div className="rr-tab-ctx-sep" />

          <button
            type="button"
            role="menuitem"
            className="is-danger"
            onClick={() => {
              requestCloseTab(menuTab.id);
              setTabMenu(null);
            }}
          >
            <X size={13} />
            <span>Close Tab</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={tabs.length <= 1}
            onClick={() => {
              handleCloseOtherTabs(menuTab.id);
              setTabMenu(null);
            }}
          >
            <XCircle size={13} />
            <span>Close Other Tabs</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={menuTabIdx === -1 || menuTabIdx >= tabs.length - 1}
            onClick={() => {
              handleCloseTabsToRight(menuTab.id);
              setTabMenu(null);
            }}
          >
            <ArrowRight size={13} />
            <span>Close Tabs to the Right</span>
          </button>
        </div>
      )}

      {/* Unsaved Changes Confirmation Modal */}
      {pendingCloseTab && (
        <div
          className="rr-unsaved-backdrop"
          onClick={() => setPendingCloseTabId(null)}
        >
          <div
            className="rr-unsaved-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rr-unsaved-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="rr-unsaved-title">Unsaved changes</h3>
            <p>
              You have unsaved edits in{' '}
              <strong>{pendingCloseBook?.title || 'this document'}</strong>. Would you
              like to save them before closing the tab?
            </p>
            <div className="rr-unsaved-actions">
              <button
                type="button"
                className="rr-btn-ghost"
                onClick={() => setPendingCloseTabId(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="rr-btn-danger-sm"
                onClick={() => {
                  const id = pendingCloseTab.id;
                  setPendingCloseTabId(null);
                  forceCloseTab(id);
                }}
              >
                <Trash2 size={13} />
                <span>Discard</span>
              </button>
              <button
                type="button"
                className="rr-btn-primary"
                onClick={() => {
                  const id = pendingCloseTab.id;
                  handleSaveTabDocument(id);
                  setPendingCloseTabId(null);
                  forceCloseTab(id);
                }}
              >
                <Save size={13} />
                <span>Save Changes</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
