import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CanvasMode,
  CanvasObject,
  DetectedRoomExtension,
  GoogleIntegrationState,
  NavDestination,
  PersistedState,
  RoomPluginPreference,
  RoomPreferences,
  RoomType,
  SavedSpaceTemplate,
  SavedWebsite,
  SearchEngine,
  Space,
  SpaceCanvasType,
  SpaceSlide,
  SpaceTemplateData,
  StoredFileMeta,
  SystemShortcutItem,
  TodoTask,
  WebCategory,
} from '../types/anywhere';
import { BUILTIN_WEB_CATEGORIES, createDefaultState, DEFAULT_SAVED_WEBSITES } from '../data/defaultState';
import {
  detectInstalledRoomExtensions,
  normalizeChromeExtId,
  subscribeExtensionChanges,
} from '../data/roomPlugins';
import { getPresetById } from '../data/themes';
import {
  bringForwardOneLayer,
  getAllSpaceObjects,
  getNextZIndex,
  getSpaceObjects,
  sendBackwardOneLayer,
} from '../utils/canvasMath';
import { uid } from '../utils/fileUrl';
import {
  buildAdtTemplatePayload,
  cloneObjectsWithFreshIds,
  cloneSlidesWithFreshIds,
  downloadAdtTemplate,
  parseAdtTemplateText,
  sanitizeFileStem,
} from '../utils/spaceExport';
import { prefetchWebsiteIcons } from '../utils/iconResolver';
import {
  deleteBrowserFile,
  idbLoadState,
  idbSaveState,
  resolveWebFileUrl,
  saveBrowserFile,
} from '../utils/webStorage';

function classifyRoomFromExt(ext: string): RoomType | undefined {
  const e = ext.toLowerCase();
  if (['.pdf', '.epub', '.txt', '.md', '.markdown', '.docx', '.rtf'].includes(e)) return 'reading';
  if (['.mp3', '.flac', '.wav', '.m4a', '.ogg', '.aac', '.opus'].includes(e)) return 'music';
  if (['.mp4', '.webm', '.mkv', '.mov', '.avi', '.m4v'].includes(e)) return 'video';
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.avif'].includes(e)) return 'photo';
  return undefined;
}

export interface SpaceLoadingTask {
  id: string;
  label: string;
  progress: number;
  indeterminate?: boolean;
}

interface AppContextValue {
  state: PersistedState;
  loaded: boolean;
  activeSpace: Space;
  canvasMode: CanvasMode;
  setCanvasMode: (mode: CanvasMode) => void;
  loadingAssets: SpaceLoadingTask[];
  runWithSpaceLoadingBar: (
    label: string,
    runner: (updateProgress: (pct: number, indeterminate?: boolean) => void) => Promise<void>
  ) => Promise<void>;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  highlightedObjectId: string | null;
  launchTarget: (target: string) => Promise<void>;

  // Navigation & UI
  setDestination: (dest: NavDestination) => void;
  setActiveRoom: (room: RoomType) => void;
  setThemeMode: (mode: 'light' | 'dark') => void;
  toggleSidebar: () => void;
  toggleTopbar: () => void;

  // Spaces & Canvas Objects
  setActiveSpace: (spaceId: string) => void;
  createSpace: (
    name: string,
    icon?: string,
    canvasType?: SpaceCanvasType,
    initialSlideCount?: number
  ) => Space;
  createSpaceFromTemplate: (
    data: SpaceTemplateData,
    overrideName?: string,
    overrideIcon?: string
  ) => Space;
  saveSpaceAsTemplate: (
    spaceId: string,
    options?: { name?: string; slideIndex?: number; downloadFile?: boolean }
  ) => SavedSpaceTemplate | null;
  importTemplateFile: (
    file: File,
    options?: { createSpaceImmediately?: boolean; customName?: string }
  ) => Promise<{ template: SavedSpaceTemplate; space?: Space }>;
  deleteSavedTemplate: (templateId: string) => void;
  updateSpace: (spaceId: string, updater: (space: Space) => Space) => void;
  togglePinSpace: (spaceId: string) => void;
  deleteSpace: (spaceId: string) => void;
  setActiveSlideIndex: (spaceId: string, index: number) => void;
  addSlide: (spaceId: string, title?: string) => void;
  duplicateSlide: (spaceId: string, index: number) => void;
  renameSlide: (spaceId: string, index: number, title: string) => void;
  deleteSlide: (spaceId: string, index: number) => void;
  addObjectToActiveSpace: (partial: Omit<CanvasObject, 'id' | 'zIndex'> & { zIndex?: number }) => CanvasObject;
  updateObject: (spaceId: string, objectId: string, patch: Partial<CanvasObject>) => void;
  updateObjectsBatch: (
    spaceId: string,
    updates: Array<{ id: string; patch: Partial<CanvasObject> }>
  ) => void;
  deleteObject: (spaceId: string, objectId: string) => void;
  deleteObjects: (spaceId: string, objectIds: string[]) => void;
  duplicateObject: (spaceId: string, objectId: string) => CanvasObject | null;
  duplicateObjects: (spaceId: string, objectIds: string[]) => CanvasObject[];
  copyObject: (spaceId: string, objectId: string) => boolean;
  copyObjects: (spaceId: string, objectIds: string[]) => boolean;
  cutObject: (spaceId: string, objectId: string) => boolean;
  cutObjects: (spaceId: string, objectIds: string[]) => boolean;
  pasteObject: (options?: { maxWidth?: number; maxHeight?: number }) => CanvasObject | null;
  pasteObjects: (options?: { maxWidth?: number; maxHeight?: number }) => CanvasObject[];
  canPaste: boolean;
  bringForward: (spaceId: string, objectId: string) => void;
  sendBackward: (spaceId: string, objectId: string) => void;
  bringForwardMany: (spaceId: string, objectIds: string[]) => void;
  sendBackwardMany: (spaceId: string, objectIds: string[]) => void;
  locateWidget: (spaceId: string, objectId: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  captureUndoCheckpoint: () => { spaces: Space[]; activeSpaceId: string };
  commitUndoCheckpoint: (snapshot: { spaces: Space[]; activeSpaceId: string }) => void;
  recordUndoSnapshot: () => void;
  undoCanvasAction: () => void;
  redoCanvasAction: () => void;

  // Web Launcher & Categories
  addWebsite: (site: Omit<SavedWebsite, 'id'>) => void;
  updateWebsite: (id: string, patch: Partial<SavedWebsite>) => void;
  removeWebsite: (id: string) => void;
  reorderWebsites: (orderedIds: string[]) => void;
  addWebCategory: (name: string) => void;
  toggleWebsiteCategory: (siteId: string, categoryId: string) => void;

  // System Shortcuts
  addSystemShortcut: (item: Omit<SystemShortcutItem, 'id'>) => SystemShortcutItem;
  removeSystemShortcut: (id: string) => void;

  // Browser Library Files
  importBrowserFiles: (files: File[], opts?: { room?: RoomType; folderName?: string }) => Promise<StoredFileMeta[]>;
  removeLibraryFile: (id: string) => void;

  // Search Engines
  setActiveSearchEngine: (id: string) => void;
  addCustomEngine: (engine: Omit<SearchEngine, 'id' | 'kind'>) => SearchEngine;
  removeSearchEngine: (id: string) => void;

  // Calendar Tasks & Google Calendar
  setDateTasks: (dateKey: string, tasks: TodoTask[]) => void;
  mergeCalendarTasks: (byDate: Record<string, TodoTask[]>) => void;
  updateGoogleCalendar: (patch: Partial<GoogleIntegrationState>) => void;

  // Rooms & Room Plugins
  updateRoomPrefs: (room: RoomType, patch: Partial<RoomPreferences>) => void;
  detectedRoomExtensions: Record<string, DetectedRoomExtension>;
  refreshRoomExtensions: () => Promise<void>;
  setRoomPluginShowInRooms: (pluginId: string, showInRooms: boolean) => void;
  setRoomPluginCustomExtensionId: (pluginId: string, extId: string) => void;
}

const AppStateContext = createContext<AppContextValue | null>(null);
const LOCAL_STORAGE_KEY = 'anywhere_door_web_state_v2';
const BOOT_THEME_KEY = 'anywhere_door_boot_v1';

interface SavedWithStamp extends PersistedState {
  __savedAt?: number;
}

function hydrateSavedState(saved: any): PersistedState | null {
  if (!saved || !Array.isArray(saved.spaces) || saved.spaces.length === 0) return null;
  const def = createDefaultState();
  const validDests: NavDestination[] = ['spaces', 'spaces-dashboard', 'rooms', 'settings', 'plugins'];
  const safeDest =
    validDests.includes(saved.activeDestination) &&
    !(saved.activeDestination === 'rooms' && !String(saved.activeRoom || '').startsWith('room-'))
      ? saved.activeDestination
      : 'spaces';

  const rawCats: WebCategory[] =
    Array.isArray(saved.webCategories) && saved.webCategories.length > 0
      ? saved.webCategories
      : BUILTIN_WEB_CATEGORIES;

  const rawSites: SavedWebsite[] =
    Array.isArray(saved.savedWebsites) && saved.savedWebsites.length > 0
      ? saved.savedWebsites.map((w: any) => ({
          ...w,
          categories: Array.isArray(w.categories)
            ? w.categories
            : w.category
            ? [w.category]
            : [],
        }))
      : DEFAULT_SAVED_WEBSITES;

  const needsV3Migration = !saved.schemaVersion || saved.schemaVersion < 3;
  let finalCats = rawCats;
  let finalSites = rawSites;
  let finalSpaces: Space[] = saved.spaces;

  if (needsV3Migration) {
    const customCats = rawCats.filter(
      (c) => !['Google', 'Microsoft', 'Adobe', 'AI', 'Popular'].includes(c.id)
    );
    finalCats = [...BUILTIN_WEB_CATEGORIES, ...customCats];

    const defaultsById = new Map(DEFAULT_SAVED_WEBSITES.map((s) => [s.id, s]));
    const keptCustom = rawSites
      .filter((s) => !s.id.startsWith('web-ad-') && !defaultsById.has(s.id))
      .map((s) => ({
        ...s,
        categories: s.categories.filter((c) => c !== 'Adobe' && c !== 'AI'),
      }));

    const existingDefaults = rawSites
      .filter((s) => defaultsById.has(s.id))
      .map((s) => {
        const d = defaultsById.get(s.id)!;
        const userCustomCats = s.categories.filter(
          (c) => !['Google', 'Microsoft', 'Adobe', 'AI', 'Popular'].includes(c)
        );
        return {
          ...d,
          title: s.title,
          url: s.url,
          customIconUrl: s.customIconUrl ?? d.customIconUrl,
          categories: Array.from(new Set([...d.categories, ...userCustomCats])),
        };
      });

    const existingIds = new Set(existingDefaults.map((s) => s.id));
    const missingDefaults = DEFAULT_SAVED_WEBSITES.filter((d) => !existingIds.has(d.id));
    finalSites = [...existingDefaults, ...missingDefaults, ...keptCustom];

    const migrateObj = (o: CanvasObject): CanvasObject =>
      o.widgetKind === 'note'
        ? {
            ...o,
            title: o.title === 'Apple Notes' ? 'Notes' : o.title,
            widgetConfig: { ...(o.widgetConfig || {}), paperStyle: 'dark' },
          }
        : o;

    finalSpaces = saved.spaces.map((sp: Space) => ({
      ...sp,
      objects: (sp.objects || [])
        .filter((o) => o.widgetKind !== 'system-shortcut')
        .map(migrateObj),
      slides: sp.slides?.map((sl) => ({
        ...sl,
        objects: (sl.objects || [])
          .filter((o) => o.widgetKind !== 'system-shortcut')
          .map(migrateObj),
      })),
    }));
  }

  const sanitizeAppObject = (o: CanvasObject): CanvasObject =>
    o.widgetKind === 'web-launcher' && o.title === 'Web Launcher'
      ? { ...o, title: 'App Library' }
      : o;

  const sanitizedSpaces = finalSpaces.map((sp: Space) => ({
    ...sp,
    objects: (sp.objects || [])
      .filter((o) => o.widgetKind !== 'system-shortcut')
      .map(sanitizeAppObject),
    slides: sp.slides?.map((sl) => ({
      ...sl,
      objects: (sl.objects || [])
        .filter((o) => o.widgetKind !== 'system-shortcut')
        .map(sanitizeAppObject),
    })),
  }));

  return {
    ...def,
    ...saved,
    schemaVersion: Math.max(3, Number(saved.schemaVersion) || 3),
    activeDestination: safeDest,
    spaces: sanitizedSpaces,
    webCategories: finalCats,
    savedWebsites: finalSites,
    googleCalendar: { ...def.googleCalendar, ...(saved.googleCalendar || {}) },
    roomPrefs: { ...def.roomPrefs, ...(saved.roomPrefs || {}) },
    roomPluginPrefs: saved.roomPluginPrefs && typeof saved.roomPluginPrefs === 'object' ? saved.roomPluginPrefs : {},
    searchEngines:
      Array.isArray(saved.searchEngines) && saved.searchEngines.length > 0
        ? saved.searchEngines
        : def.searchEngines,
    savedTemplates: Array.isArray(saved.savedTemplates) ? saved.savedTemplates : [],
  };
}

function buildCompactSyncSnapshot(state: PersistedState, stamp = Date.now()): SavedWithStamp {
  return {
    ...state,
    __savedAt: stamp,
    spaces: state.spaces.map((sp) => ({
      ...sp,
      excalidrawFiles: undefined,
      slides: sp.slides?.map((sl) => ({
        ...sl,
        excalidrawFiles: undefined,
      })),
    })),
    savedTemplates: (state.savedTemplates || []).map((tpl) => ({
      ...tpl,
      data: {
        ...tpl.data,
        excalidrawFiles: undefined,
        slides: tpl.data.slides?.map((sl) => ({
          ...sl,
          excalidrawFiles: undefined,
        })),
      },
    })),
  };
}

function writeBootThemeCache(state: PersistedState): void {
  try {
    const active = state.spaces.find((s) => s.id === state.activeSpaceId) ?? state.spaces[0];
    const preset = getPresetById(active?.background?.presetId || `${state.themeMode}-default`);
    localStorage.setItem(
      BOOT_THEME_KEY,
      JSON.stringify({
        themeMode: state.themeMode,
        canvasBg: preset.canvasBg,
        accent: preset.accent,
        accentSoft: preset.accentSoft,
        accentDarker: preset.accentDarker,
      })
    );
  } catch {
    // ignore storage failures
  }
}

function writeSyncLocalSnapshot(state: PersistedState, stamp = Date.now()): void {
  writeBootThemeCache(state);
  try {
    const compact = buildCompactSyncSnapshot(state, stamp);
    const json = JSON.stringify(compact);
    if (json.length < 1_800_000) {
      localStorage.setItem(LOCAL_STORAGE_KEY, json);
    } else {
      // Remove stale sync snapshot so newer IndexedDB/extension state always wins on reload
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    }
  } catch {
    // Quota limits reached: drop stale snapshot so IndexedDB + chrome.storage stay authoritative
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

function loadSyncLocalSnapshot(): { state: PersistedState; savedAt: number } | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const hydrated = hydrateSavedState(parsed);
    if (!hydrated) return null;
    return {
      state: hydrated,
      savedAt: Number(parsed?.__savedAt || 0),
    };
  } catch {
    return null;
  }
}

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialSyncRef = useRef<{ state: PersistedState; savedAt: number } | null>(null);
  if (initialSyncRef.current === null) {
    initialSyncRef.current = loadSyncLocalSnapshot() || undefined as any;
  }
  const hasSyncInitial = Boolean(initialSyncRef.current?.state);

  const [state, setState] = useState<PersistedState>(
    () => initialSyncRef.current?.state || createDefaultState()
  );
  const [loaded, setLoaded] = useState(hasSyncInitial);
  const [canvasMode, setCanvasMode] = useState<CanvasMode>('interact');
  const [loadingAssets, setLoadingAssets] = useState<SpaceLoadingTask[]>([]);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [highlightedObjectId, setHighlightedObjectId] = useState<string | null>(null);
  const [detectedRoomExtensions, setDetectedRoomExtensions] = useState<
    Record<string, DetectedRoomExtension>
  >({});

  const runWithSpaceLoadingBar = useCallback(
    async (
      label: string,
      runner: (updateProgress: (pct: number, indeterminate?: boolean) => void) => Promise<void>
    ) => {
      const id = uid('load');
      setLoadingAssets((prev) => [...prev, { id, label, progress: 6, indeterminate: true }]);
      const updateProgress = (pct: number, indeterminate = false) => {
        setLoadingAssets((prev) =>
          prev.map((item) =>
            item.id === id
              ? { ...item, progress: Math.max(0, Math.min(100, Math.round(pct))), indeterminate }
              : item
          )
        );
      };
      try {
        await runner(updateProgress);
        updateProgress(100, false);
        await new Promise((r) => window.setTimeout(r, 120));
      } finally {
        setLoadingAssets((prev) => prev.filter((item) => item.id !== id));
      }
    },
    []
  );

  const saveTimerRef = useRef<number | null>(null);
  const latestStateRef = useRef<PersistedState>(state);
  const dirtySaveRef = useRef(false);
  const isFirstRenderRef = useRef(true);
  const latestSavedAtRef = useRef<number>(initialSyncRef.current?.savedAt || 0);
  latestStateRef.current = state;

  type HistorySnapshot = { spaces: Space[]; activeSpaceId: string };
  const MAX_UNDO_HISTORY = 40;
  const historyRef = useRef<{ past: HistorySnapshot[]; future: HistorySnapshot[] }>({
    past: [],
    future: [],
  });
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });

  const syncHistoryMeta = useCallback(() => {
    setHistoryMeta({
      canUndo: historyRef.current.past.length > 0,
      canRedo: historyRef.current.future.length > 0,
    });
  }, []);

  const captureUndoCheckpoint = useCallback((): HistorySnapshot => {
    return {
      spaces: latestStateRef.current.spaces,
      activeSpaceId: latestStateRef.current.activeSpaceId,
    };
  }, []);

  const commitUndoCheckpoint = useCallback(
    (snapshot: HistorySnapshot) => {
      const nextPast = [...historyRef.current.past, snapshot];
      if (nextPast.length > MAX_UNDO_HISTORY) nextPast.shift();
      historyRef.current = { past: nextPast, future: [] };
      syncHistoryMeta();
    },
    [syncHistoryMeta]
  );

  const recordUndoSnapshot = useCallback(() => {
    commitUndoCheckpoint(captureUndoCheckpoint());
  }, [captureUndoCheckpoint, commitUndoCheckpoint]);

  const undoCanvasAction = useCallback(() => {
    const past = historyRef.current.past;
    if (past.length === 0) return;
    const prevSnap = past[past.length - 1];
    const currentSnap: HistorySnapshot = {
      spaces: latestStateRef.current.spaces,
      activeSpaceId: latestStateRef.current.activeSpaceId,
    };
    historyRef.current = {
      past: past.slice(0, -1),
      future: [...historyRef.current.future, currentSnap].slice(-MAX_UNDO_HISTORY),
    };
    syncHistoryMeta();
    setState((curr) => ({
      ...curr,
      activeDestination: 'spaces',
      activeSpaceId: prevSnap.activeSpaceId,
      spaces: prevSnap.spaces,
    }));
  }, [syncHistoryMeta]);

  const redoCanvasAction = useCallback(() => {
    const future = historyRef.current.future;
    if (future.length === 0) return;
    const nextSnap = future[future.length - 1];
    const currentSnap: HistorySnapshot = {
      spaces: latestStateRef.current.spaces,
      activeSpaceId: latestStateRef.current.activeSpaceId,
    };
    historyRef.current = {
      past: [...historyRef.current.past, currentSnap].slice(-MAX_UNDO_HISTORY),
      future: future.slice(0, -1),
    };
    syncHistoryMeta();
    setState((curr) => ({
      ...curr,
      activeDestination: 'spaces',
      activeSpaceId: nextSnap.activeSpaceId,
      spaces: nextSnap.spaces,
    }));
  }, [syncHistoryMeta]);

  useEffect(() => {
    try {
      void navigator.storage?.persist?.();
    } catch {
      // ignore unsupported browsers
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        let saved: any = await idbLoadState<SavedWithStamp>();
        if (!saved) {
          const cr = (globalThis as { chrome?: { storage?: { local?: { get?: (k: string) => Promise<Record<string, any>> } } } }).chrome;
          if (cr?.storage?.local?.get) {
            try {
              const bag = await cr.storage.local.get('anywhere_door_compact_v1');
              if (bag?.anywhere_door_compact_v1) saved = bag.anywhere_door_compact_v1;
            } catch {
              // ignore chrome.storage errors
            }
          }
        }
        if (!saved) {
          const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
          if (raw) saved = JSON.parse(raw);
        }
        if (!mounted || !saved) return;

        const hydrated = hydrateSavedState(saved);
        if (!hydrated) return;

        const idbStamp = Number(saved.__savedAt || 0);
        if (!hasSyncInitial || idbStamp > latestSavedAtRef.current) {
          latestSavedAtRef.current = idbStamp || Date.now();
          setState(hydrated);
          writeSyncLocalSnapshot(hydrated, latestSavedAtRef.current);
        } else {
          // Restore full excalidrawFiles blobs from IndexedDB without disturbing newer sync state
          const fileMapBySpace = new Map<string, any>();
          for (const sp of hydrated.spaces) {
            fileMapBySpace.set(sp.id, {
              files: sp.excalidrawFiles,
              slides: new Map((sp.slides || []).map((sl) => [sl.id, sl.excalidrawFiles])),
            });
          }
          setState((curr) => ({
            ...curr,
            spaces: curr.spaces.map((sp) => {
              const entry = fileMapBySpace.get(sp.id);
              if (!entry) return sp;
              return {
                ...sp,
                excalidrawFiles: sp.excalidrawFiles ?? entry.files,
                slides: sp.slides?.map((sl) => ({
                  ...sl,
                  excalidrawFiles: sl.excalidrawFiles ?? entry.slides.get(sl.id),
                })),
              };
            }),
          }));
        }
      } catch (err) {
        console.error('Error loading persisted web state:', err);
      } finally {
        if (mounted) setLoaded(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [hasSyncInitial]);

  const persistSnapshotNow = useCallback((snapshot: PersistedState) => {
    const stamp = Date.now();
    latestSavedAtRef.current = stamp;
    dirtySaveRef.current = false;
    writeSyncLocalSnapshot(snapshot, stamp);
    void idbSaveState({ ...snapshot, __savedAt: stamp });
    const cr = (globalThis as { chrome?: { storage?: { local?: { set?: (obj: Record<string, any>) => void } } } }).chrome;
    if (cr?.storage?.local?.set) {
      try {
        cr.storage.local.set({ anywhere_door_compact_v1: buildCompactSyncSnapshot(snapshot, stamp) });
      } catch {
        // ignore quota errors
      }
    }
  }, []);

  useEffect(() => {
    if (!loaded) return;
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      writeBootThemeCache(state);
      return;
    }
    dirtySaveRef.current = true;
    const stamp = Date.now();
    latestSavedAtRef.current = stamp;
    writeSyncLocalSnapshot(state, stamp);
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      persistSnapshotNow(latestStateRef.current);
    }, 150);
  }, [state, loaded, persistSnapshotNow]);

  // Flush unsaved changes cleanly if user closes or backgrounds tab
  useEffect(() => {
    const flushNow = () => {
      if (!dirtySaveRef.current) return;
      persistSnapshotNow(latestStateRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('beforeunload', flushNow);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [persistSnapshotNow]);

  // Warm Web Launcher & search icons into persistent IndexedDB cache during idle time
  useEffect(() => {
    if (!loaded || state.savedWebsites.length === 0) return;
    const w = window as any;
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(() => {
        void prefetchWebsiteIcons(latestStateRef.current.savedWebsites);
      });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => {
      void prefetchWebsiteIcons(latestStateRef.current.savedWebsites);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [loaded, state.savedWebsites.length]);

  const activeSpace = useMemo(() => {
    return state.spaces.find((s) => s.id === state.activeSpaceId) ?? state.spaces[0];
  }, [state.spaces, state.activeSpaceId]);

  useEffect(() => {
    document.documentElement.dataset.theme = state.themeMode;
    document.documentElement.style.colorScheme = state.themeMode;
  }, [state.themeMode]);

  useEffect(() => {
    const preset = getPresetById(activeSpace?.background?.presetId || `${state.themeMode}-default`);
    const root = document.documentElement.style;
    root.backgroundColor = preset.canvasBg;
    root.setProperty('--accent', preset.accent);
    root.setProperty('--accent-soft', preset.accentSoft);
    root.setProperty('--accent-darker', preset.accentDarker);
    root.setProperty('--accent-darkest', preset.accentDarkest);
    root.setProperty('--accent-hover', preset.accentHover);
    writeBootThemeCache(state);
  }, [activeSpace?.background?.presetId, state.themeMode]);

  const launchTarget = useCallback(async (target: string) => {
    if (!target) return;
    if (target.startsWith('webfile://')) {
      const resolved = await resolveWebFileUrl(target);
      if (resolved) window.open(resolved, '_blank', 'noopener,noreferrer');
      return;
    }
    if (/^https?:\/\//i.test(target)) {
      window.open(target, '_blank', 'noopener,noreferrer');
      return;
    }
    // Protocol URI or system shortcut (e.g. ms-settings:, vscode://, spotify:)
    const a = document.createElement('a');
    a.href = target;
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, []);

  const setDestination = useCallback((dest: NavDestination) => {
    setState((prev) => ({ ...prev, activeDestination: dest }));
  }, []);

  const setActiveRoom = useCallback((room: RoomType) => {
    setState((prev) => ({ ...prev, activeDestination: 'rooms', activeRoom: room }));
  }, []);

  const setThemeMode = useCallback((mode: 'light' | 'dark') => {
    setState((prev) => ({
      ...prev,
      themeMode: mode,
      spaces: prev.spaces.map((s) => {
        const oldPreset = s.background?.presetId || `${s.background?.mode || 'light'}-default`;
        const suffix = oldPreset.replace(/^(light|dark)-/, '');
        const mappedPreset = `${mode}-${suffix || 'default'}`;
        return {
          ...s,
          background: {
            ...s.background,
            mode,
            presetId: mappedPreset,
          },
        };
      }),
    }));
  }, []);

  const toggleSidebar = useCallback(() => {
    setState((prev) => ({ ...prev, sidebarCollapsed: !prev.sidebarCollapsed }));
  }, []);

  const toggleTopbar = useCallback(() => {
    setState((prev) => ({ ...prev, topbarCollapsed: !prev.topbarCollapsed }));
  }, []);

  const setActiveSpace = useCallback((spaceId: string) => {
    setState((prev) => ({ ...prev, activeSpaceId: spaceId, activeDestination: 'spaces' }));
  }, []);

  const createSpace = useCallback(
    (
      name: string,
      icon = '✨',
      canvasType: SpaceCanvasType = 'infinite',
      initialSlideCount = 3
    ) => {
      const now = Date.now();
      const count = Math.max(1, Math.min(20, Math.round(initialSlideCount || 1)));
      const slides: SpaceSlide[] | undefined =
        canvasType === 'slides'
          ? Array.from({ length: count }, (_, i) => ({
              id: uid('slide'),
              title: `Slot ${i + 1}`,
              objects: [],
              excalidrawElements: [],
              excalidrawFiles: {},
            }))
          : undefined;

      const newSpace: Space = {
        id: uid('space'),
        name: name.trim() || 'Untitled Space',
        icon,
        canvasType,
        ...(slides ? { slides, activeSlideIndex: 0 } : {}),
        background: {
          mode: 'light',
          presetId: 'light-default',
          wallpaperType: 'none',
        },
        showDots: true,
        snapToGrid: false,
        gridSize: 24,
        camera: { x: 0, y: 0, zoom: 1 },
        objects: [],
        excalidrawElements: [],
        excalidrawFiles: {},
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        activeDestination: 'spaces',
        activeSpaceId: newSpace.id,
        spaces: [
          ...prev.spaces,
          {
            ...newSpace,
            background: {
              ...newSpace.background,
              mode: prev.themeMode,
              presetId: prev.themeMode === 'dark' ? 'dark-default' : 'light-default',
            },
          },
        ],
      }));
      return newSpace;
    },
    []
  );

  const createSpaceFromTemplate = useCallback(
    (data: SpaceTemplateData, overrideName?: string, overrideIcon?: string): Space => {
      const now = Date.now();
      const isSlides = data.canvasType === 'slides';
      const clonedSlides = isSlides
        ? cloneSlidesWithFreshIds(data.slides) || [
            {
              id: uid('slide'),
              title: 'Slot 1',
              objects: cloneObjectsWithFreshIds(data.objects || []),
              excalidrawElements: data.excalidrawElements ? [...data.excalidrawElements] : [],
              excalidrawFiles: data.excalidrawFiles ? { ...data.excalidrawFiles } : {},
            },
          ]
        : undefined;

      const newSpace: Space = {
        id: uid('space'),
        name: (overrideName || '').trim() || data.name || 'Template Space',
        icon: (overrideIcon || '').trim() || data.icon || '✨',
        canvasType: isSlides ? 'slides' : 'infinite',
        ...(clonedSlides ? { slides: clonedSlides, activeSlideIndex: 0 } : {}),
        background: data.background
          ? { ...data.background }
          : {
              mode: latestStateRef.current.themeMode,
              presetId:
                latestStateRef.current.themeMode === 'dark' ? 'dark-default' : 'light-default',
              wallpaperType: 'none',
            },
        showDots: data.showDots !== false,
        snapToGrid: Boolean(data.snapToGrid),
        gridSize: data.gridSize || 24,
        camera: { x: 0, y: 0, zoom: 1 },
        objects: isSlides ? [] : cloneObjectsWithFreshIds(data.objects || []),
        excalidrawElements:
          isSlides || !Array.isArray(data.excalidrawElements)
            ? []
            : [...data.excalidrawElements],
        excalidrawFiles:
          isSlides || !data.excalidrawFiles ? {} : { ...data.excalidrawFiles },
        createdAt: now,
        updatedAt: now,
      };

      setState((prev) => ({
        ...prev,
        activeDestination: 'spaces',
        activeSpaceId: newSpace.id,
        spaces: [...prev.spaces, newSpace],
      }));
      return newSpace;
    },
    []
  );

  const saveSpaceAsTemplate = useCallback(
    (
      spaceId: string,
      options?: { name?: string; slideIndex?: number; downloadFile?: boolean }
    ): SavedSpaceTemplate | null => {
      const target = latestStateRef.current.spaces.find((s) => s.id === spaceId);
      if (!target) return null;
      const payload = buildAdtTemplatePayload(target, {
        name: options?.name,
        slideIndex: options?.slideIndex,
      });
      const safeStem = sanitizeFileStem(payload.templateName, 'space-template');
      const fileName = `${safeStem}.adt`;
      if (options?.downloadFile !== false) {
        downloadAdtTemplate(payload, safeStem);
      }
      const entry: SavedSpaceTemplate = {
        id: uid('tpl'),
        name: payload.templateName,
        icon: payload.space.icon || target.icon || '✨',
        canvasType: payload.space.canvasType,
        createdAt: Date.now(),
        fileName,
        data: payload.space,
      };
      setState((prev) => ({
        ...prev,
        savedTemplates: [entry, ...(prev.savedTemplates || [])],
      }));
      return entry;
    },
    []
  );

  const importTemplateFile = useCallback(
    async (
      file: File,
      options?: { createSpaceImmediately?: boolean; customName?: string }
    ): Promise<{ template: SavedSpaceTemplate; space?: Space }> => {
      const text = await file.text();
      const baseName = file.name.replace(/\.(adt|json)$/i, '') || 'Imported Template';
      const parsed = parseAdtTemplateText(text, baseName);
      const finalName = (options?.customName || '').trim() || parsed.templateName;
      const entry: SavedSpaceTemplate = {
        id: uid('tpl'),
        name: finalName,
        icon: parsed.space.icon || '✨',
        canvasType: parsed.space.canvasType,
        createdAt: Date.now(),
        fileName: `${sanitizeFileStem(finalName, 'template')}.adt`,
        data: { ...parsed.space, name: finalName },
      };

      setState((prev) => ({
        ...prev,
        savedTemplates: [entry, ...(prev.savedTemplates || [])],
      }));

      if (options?.createSpaceImmediately) {
        const space = createSpaceFromTemplate(entry.data, finalName, entry.icon);
        return { template: entry, space };
      }
      return { template: entry };
    },
    [createSpaceFromTemplate]
  );

  const deleteSavedTemplate = useCallback((templateId: string) => {
    setState((prev) => ({
      ...prev,
      savedTemplates: (prev.savedTemplates || []).filter((t) => t.id !== templateId),
    }));
  }, []);

  const mapActiveSpaceObjects = (space: Space, fn: (objs: CanvasObject[]) => CanvasObject[]): Space => {
    if (space.canvasType === 'slides' && space.slides && space.slides.length > 0) {
      const idx = Math.max(0, Math.min(space.slides.length - 1, space.activeSlideIndex ?? 0));
      return {
        ...space,
        updatedAt: Date.now(),
        slides: space.slides.map((sl, i) => (i === idx ? { ...sl, objects: fn(sl.objects) } : sl)),
      };
    }
    return {
      ...space,
      updatedAt: Date.now(),
      objects: fn(space.objects),
    };
  };

  const setActiveSlideIndex = useCallback((spaceId: string, index: number) => {
    setState((prev) => ({
      ...prev,
      spaces: prev.spaces.map((s) => {
        if (s.id !== spaceId || !s.slides || s.slides.length === 0) return s;
        const clamped = Math.max(0, Math.min(s.slides.length - 1, index));
        return { ...s, activeSlideIndex: clamped, camera: { x: 0, y: 0, zoom: 1 } };
      }),
    }));
  }, []);

  const addSlide = useCallback((spaceId: string, title?: string) => {
    setState((prev) => ({
      ...prev,
      spaces: prev.spaces.map((s) => {
        if (s.id !== spaceId) return s;
        const currentSlides = s.slides || [];
        const newSlide: SpaceSlide = {
          id: uid('slide'),
          title: (title || '').trim() || `Slot ${currentSlides.length + 1}`,
          objects: [],
          excalidrawElements: [],
          excalidrawFiles: {},
        };
        const nextSlides = [...currentSlides, newSlide];
        return {
          ...s,
          canvasType: 'slides',
          slides: nextSlides,
          activeSlideIndex: nextSlides.length - 1,
          updatedAt: Date.now(),
        };
      }),
    }));
  }, []);

  const duplicateSlide = useCallback((spaceId: string, index: number) => {
    setState((prev) => ({
      ...prev,
      spaces: prev.spaces.map((s) => {
        if (s.id !== spaceId || !s.slides || s.slides.length === 0) return s;
        const srcIdx = Math.max(0, Math.min(s.slides.length - 1, index));
        const src = s.slides[srcIdx];
        const copy: SpaceSlide = {
          id: uid('slide'),
          title: `${src.title} copy`,
          objects: src.objects.map((o) => ({ ...o, id: uid('obj') })),
          excalidrawElements: src.excalidrawElements ? [...src.excalidrawElements] : [],
          excalidrawFiles: src.excalidrawFiles ? { ...src.excalidrawFiles } : {},
        };
        const nextSlides = [
          ...s.slides.slice(0, srcIdx + 1),
          copy,
          ...s.slides.slice(srcIdx + 1),
        ];
        return {
          ...s,
          slides: nextSlides,
          activeSlideIndex: srcIdx + 1,
          updatedAt: Date.now(),
        };
      }),
    }));
  }, []);

  const renameSlide = useCallback((spaceId: string, index: number, title: string) => {
    const clean = title.trim();
    if (!clean) return;
    setState((prev) => ({
      ...prev,
      spaces: prev.spaces.map((s) => {
        if (s.id !== spaceId || !s.slides) return s;
        return {
          ...s,
          slides: s.slides.map((sl, i) => (i === index ? { ...sl, title: clean } : sl)),
          updatedAt: Date.now(),
        };
      }),
    }));
  }, []);

  const deleteSlide = useCallback((spaceId: string, index: number) => {
    setState((prev) => ({
      ...prev,
      spaces: prev.spaces.map((s) => {
        if (s.id !== spaceId || !s.slides || s.slides.length <= 1) return s;
        const nextSlides = s.slides.filter((_, i) => i !== index);
        const curIdx = s.activeSlideIndex ?? 0;
        const nextIdx =
          curIdx >= nextSlides.length
            ? nextSlides.length - 1
            : index < curIdx
            ? curIdx - 1
            : curIdx;
        return {
          ...s,
          slides: nextSlides,
          activeSlideIndex: Math.max(0, nextIdx),
          updatedAt: Date.now(),
        };
      }),
    }));
  }, []);

  const updateSpace = useCallback((spaceId: string, updater: (space: Space) => Space) => {
    setState((prev) => ({
      ...prev,
      spaces: prev.spaces.map((s) => (s.id === spaceId ? { ...updater(s), updatedAt: Date.now() } : s)),
    }));
  }, []);

  const togglePinSpace = useCallback((spaceId: string) => {
    setState((prev) => {
      const updated = prev.spaces.map((s) =>
        s.id === spaceId
          ? {
              ...s,
              pinned: !s.pinned,
              pinnedAt: !s.pinned ? Date.now() : undefined,
            }
          : s
      );
      const pinned = updated.filter((s) => s.pinned);
      const unpinned = updated.filter((s) => !s.pinned);
      return { ...prev, spaces: [...pinned, ...unpinned] };
    });
  }, []);

  const deleteSpace = useCallback((spaceId: string) => {
    setState((prev) => {
      if (prev.spaces.length <= 1) return prev;
      const remaining = prev.spaces.filter((s) => s.id !== spaceId);
      const nextActive = prev.activeSpaceId === spaceId ? remaining[0].id : prev.activeSpaceId;
      return { ...prev, spaces: remaining, activeSpaceId: nextActive };
    });
  }, []);

  const addObjectToActiveSpace = useCallback(
    (partial: Omit<CanvasObject, 'id' | 'zIndex'> & { zIndex?: number }): CanvasObject => {
      recordUndoSnapshot();
      const id = uid('obj');
      let createdObj: CanvasObject = { ...partial, id, zIndex: partial.zIndex ?? 99 };
      setState((prev) => {
        const targetSpaceId = prev.activeSpaceId || prev.spaces[0]?.id;
        return {
          ...prev,
          spaces: prev.spaces.map((space) => {
            if (space.id !== targetSpaceId) return space;
            const currentObjs = getSpaceObjects(space);
            const z = partial.zIndex ?? getNextZIndex(currentObjs);
            createdObj = { ...partial, id, zIndex: z };
            return mapActiveSpaceObjects(space, (objs) => [...objs, createdObj]);
          }),
        };
      });
      return createdObj;
    },
    [recordUndoSnapshot]
  );

  const updateObject = useCallback((spaceId: string, objectId: string, patch: Partial<CanvasObject>) => {
    setState((prev) => ({
      ...prev,
      spaces: prev.spaces.map((space) =>
        space.id === spaceId
          ? mapActiveSpaceObjects(space, (objs) =>
              objs.map((o) => (o.id === objectId ? { ...o, ...patch } : o))
            )
          : space
      ),
    }));
  }, []);

  const updateObjectsBatch = useCallback(
    (spaceId: string, updates: Array<{ id: string; patch: Partial<CanvasObject> }>) => {
      if (updates.length === 0) return;
      const patchMap = new Map(updates.map((u) => [u.id, u.patch]));
      setState((prev) => ({
        ...prev,
        spaces: prev.spaces.map((space) =>
          space.id === spaceId
            ? mapActiveSpaceObjects(space, (objs) =>
                objs.map((o) => {
                  const p = patchMap.get(o.id);
                  return p ? { ...o, ...p } : o;
                })
              )
            : space
        ),
      }));
    },
    []
  );

  const deleteObjects = useCallback(
    (spaceId: string, objectIds: string[]) => {
      if (objectIds.length === 0) return;
      const idSet = new Set(objectIds);
      recordUndoSnapshot();
      setState((prev) => ({
        ...prev,
        spaces: prev.spaces.map((space) =>
          space.id === spaceId
            ? mapActiveSpaceObjects(space, (objs) => objs.filter((o) => !idSet.has(o.id)))
            : space
        ),
      }));
    },
    [recordUndoSnapshot]
  );

  const deleteObject = useCallback(
    (spaceId: string, objectId: string) => {
      deleteObjects(spaceId, [objectId]);
    },
    [deleteObjects]
  );

  const duplicateObjects = useCallback(
    (spaceId: string, objectIds: string[]): CanvasObject[] => {
      if (objectIds.length === 0) return [];
      const targetSpace = latestStateRef.current.spaces.find((s) => s.id === spaceId);
      if (!targetSpace) return [];
      const existingObjs = getSpaceObjects(targetSpace);
      const idSet = new Set(objectIds);
      const sources = existingObjs.filter((o) => idSet.has(o.id));
      if (sources.length === 0) return [];
      recordUndoSnapshot();
      let nextZ = getNextZIndex(existingObjs);
      const createdList: CanvasObject[] = sources.map((src) => {
        const { id: _oldId, zIndex: _oldZ, ...rest } = src;
        return {
          ...cloneObjectPayload(rest),
          id: uid('obj'),
          x: src.x + 24,
          y: src.y + 24,
          zIndex: nextZ++,
        };
      });
      setState((prev) => ({
        ...prev,
        spaces: prev.spaces.map((space) =>
          space.id === spaceId ? mapActiveSpaceObjects(space, (objs) => [...objs, ...createdList]) : space
        ),
      }));
      return createdList;
    },
    [recordUndoSnapshot]
  );

  const duplicateObject = useCallback(
    (spaceId: string, objectId: string): CanvasObject | null => {
      return duplicateObjects(spaceId, [objectId])[0] ?? null;
    },
    [duplicateObjects]
  );

  const clipboardObjectsRef = useRef<Array<Omit<CanvasObject, 'id' | 'zIndex'>>>([]);
  const [canPaste, setCanPaste] = useState(false);

  const cloneObjectPayload = (
    payload: Omit<CanvasObject, 'id' | 'zIndex'>
  ): Omit<CanvasObject, 'id' | 'zIndex'> => {
    if (typeof structuredClone === 'function') {
      return structuredClone(payload);
    }
    return JSON.parse(JSON.stringify(payload)) as Omit<CanvasObject, 'id' | 'zIndex'>;
  };

  const copyObjects = useCallback((spaceId: string, objectIds: string[]): boolean => {
    if (objectIds.length === 0) return false;
    const targetSpace = latestStateRef.current.spaces.find((s) => s.id === spaceId);
    if (!targetSpace) return false;
    const idSet = new Set(objectIds);
    const matches = getSpaceObjects(targetSpace).filter((o) => idSet.has(o.id));
    if (matches.length === 0) return false;
    clipboardObjectsRef.current = matches.map((src) => {
      const { id: _oldId, zIndex: _oldZ, ...rest } = src;
      return cloneObjectPayload(rest);
    });
    setCanPaste(true);
    return true;
  }, []);

  const copyObject = useCallback(
    (spaceId: string, objectId: string): boolean => copyObjects(spaceId, [objectId]),
    [copyObjects]
  );

  const cutObjects = useCallback(
    (spaceId: string, objectIds: string[]): boolean => {
      if (!copyObjects(spaceId, objectIds)) return false;
      deleteObjects(spaceId, objectIds);
      return true;
    },
    [copyObjects, deleteObjects]
  );

  const cutObject = useCallback(
    (spaceId: string, objectId: string): boolean => cutObjects(spaceId, [objectId]),
    [cutObjects]
  );

  const pasteObjects = useCallback(
    (options?: { maxWidth?: number; maxHeight?: number }): CanvasObject[] => {
      const payloads = clipboardObjectsRef.current;
      if (!payloads || payloads.length === 0) return [];
      const targetSpace =
        latestStateRef.current.spaces.find((s) => s.id === latestStateRef.current.activeSpaceId) ||
        latestStateRef.current.spaces[0];
      if (!targetSpace) return [];
      const existingObjs = getSpaceObjects(targetSpace);
      const first = payloads[0];
      let deltaX = 0;
      let deltaY = 0;
      let step = 0;
      while (
        step < 24 &&
        existingObjs.some(
          (o) => Math.abs(o.x - (first.x + deltaX)) < 8 && Math.abs(o.y - (first.y + deltaY)) < 8
        )
      ) {
        deltaX += 24;
        deltaY += 24;
        step += 1;
      }

      recordUndoSnapshot();
      let nextZ = getNextZIndex(existingObjs);
      const createdList: CanvasObject[] = payloads.map((payload) => {
        const cloned = cloneObjectPayload(payload);
        let nx = cloned.x + deltaX;
        let ny = cloned.y + deltaY;
        if (typeof options?.maxWidth === 'number') {
          nx = Math.max(12, Math.min(Math.max(12, options.maxWidth - 40), nx));
        }
        if (typeof options?.maxHeight === 'number') {
          ny = Math.max(12, Math.min(Math.max(12, options.maxHeight - 40), ny));
        }
        return {
          ...cloned,
          id: uid('obj'),
          x: nx,
          y: ny,
          zIndex: nextZ++,
        };
      });

      setState((prev) => ({
        ...prev,
        spaces: prev.spaces.map((space) =>
          space.id === targetSpace.id
            ? mapActiveSpaceObjects(space, (objs) => [...objs, ...createdList])
            : space
        ),
      }));
      return createdList;
    },
    [recordUndoSnapshot]
  );

  const pasteObject = useCallback(
    (options?: { maxWidth?: number; maxHeight?: number }): CanvasObject | null =>
      pasteObjects(options)[0] ?? null,
    [pasteObjects]
  );

  const bringForwardMany = useCallback(
    (spaceId: string, objectIds: string[]) => {
      if (objectIds.length === 0) return;
      recordUndoSnapshot();
      setState((prev) => ({
        ...prev,
        spaces: prev.spaces.map((space) => {
          if (space.id !== spaceId) return space;
          return mapActiveSpaceObjects(space, (objs) => {
            const idSet = new Set(objectIds);
            const orderedIds = [...objs]
              .filter((o) => idSet.has(o.id))
              .sort((a, b) => b.zIndex - a.zIndex)
              .map((o) => o.id);
            let next = objs;
            for (const id of orderedIds) {
              next = bringForwardOneLayer(next, id);
            }
            return next;
          });
        }),
      }));
    },
    [recordUndoSnapshot]
  );

  const sendBackwardMany = useCallback(
    (spaceId: string, objectIds: string[]) => {
      if (objectIds.length === 0) return;
      recordUndoSnapshot();
      setState((prev) => ({
        ...prev,
        spaces: prev.spaces.map((space) => {
          if (space.id !== spaceId) return space;
          return mapActiveSpaceObjects(space, (objs) => {
            const idSet = new Set(objectIds);
            const orderedIds = [...objs]
              .filter((o) => idSet.has(o.id))
              .sort((a, b) => a.zIndex - b.zIndex)
              .map((o) => o.id);
            let next = objs;
            for (const id of orderedIds) {
              next = sendBackwardOneLayer(next, id);
            }
            return next;
          });
        }),
      }));
    },
    [recordUndoSnapshot]
  );

  const bringForward = useCallback(
    (spaceId: string, objectId: string) => bringForwardMany(spaceId, [objectId]),
    [bringForwardMany]
  );

  const sendBackward = useCallback(
    (spaceId: string, objectId: string) => sendBackwardMany(spaceId, [objectId]),
    [sendBackwardMany]
  );

  const locateWidget = useCallback((spaceId: string, objectId: string) => {
    setState((prev) => {
      const space = prev.spaces.find((s) => s.id === spaceId);
      if (!space) return prev;

      if (space.canvasType === 'slides' && space.slides) {
        const slideIdx = space.slides.findIndex((sl) => sl.objects.some((o) => o.id === objectId));
        if (slideIdx === -1) return prev;
        return {
          ...prev,
          activeDestination: 'spaces',
          activeSpaceId: spaceId,
          spaces: prev.spaces.map((s) =>
            s.id === spaceId ? { ...s, activeSlideIndex: slideIdx } : s
          ),
        };
      }

      const obj = space.objects.find((o) => o.id === objectId);
      if (!obj) return prev;
      const vw = Math.max(800, window.innerWidth - (prev.sidebarCollapsed ? 64 : 230));
      const vh = Math.max(500, window.innerHeight - 60);
      const zoom = Math.max(0.85, Math.min(1.2, space.camera.zoom || 1));
      const cx = obj.x + (obj.width * (obj.scale || 1)) / 2;
      const cy = obj.y + (obj.height * (obj.scale || 1)) / 2;
      return {
        ...prev,
        activeDestination: 'spaces',
        activeSpaceId: spaceId,
        spaces: prev.spaces.map((s) =>
          s.id === spaceId
            ? { ...s, camera: { x: vw / 2 - cx * zoom, y: vh / 2 - cy * zoom, zoom } }
            : s
        ),
      };
    });
    setHighlightedObjectId(objectId);
    window.setTimeout(() => setHighlightedObjectId(null), 2200);
  }, []);

  const addWebsite = useCallback((site: Omit<SavedWebsite, 'id'>) => {
    setState((prev) => {
      const cleanUrl = site.url.trim().replace(/\/+$/, '').toLowerCase();
      const existing = prev.savedWebsites.find(
        (w) => w.url.trim().replace(/\/+$/, '').toLowerCase() === cleanUrl
      );
      if (existing) {
        const mergedCats = Array.from(new Set([...existing.categories, ...site.categories]));
        return {
          ...prev,
          savedWebsites: prev.savedWebsites.map((w) =>
            w.id === existing.id ? { ...w, categories: mergedCats } : w
          ),
        };
      }
      return {
        ...prev,
        savedWebsites: [{ ...site, id: uid('web') }, ...prev.savedWebsites],
      };
    });
  }, []);

  const updateWebsite = useCallback((id: string, patch: Partial<SavedWebsite>) => {
    setState((prev) => ({
      ...prev,
      savedWebsites: prev.savedWebsites.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    }));
  }, []);

  const removeWebsite = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      savedWebsites: prev.savedWebsites.filter((w) => w.id !== id),
    }));
  }, []);

  const reorderWebsites = useCallback((orderedIds: string[]) => {
    setState((prev) => {
      const byId = new Map(prev.savedWebsites.map((w) => [w.id, w]));
      const reordered: SavedWebsite[] = [];
      for (const id of orderedIds) {
        const w = byId.get(id);
        if (w) {
          reordered.push(w);
          byId.delete(id);
        }
      }
      for (const w of byId.values()) reordered.push(w);
      return { ...prev, savedWebsites: reordered };
    });
  }, []);

  const addWebCategory = useCallback((name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setState((prev) => {
      if (prev.webCategories.some((c) => c.name.toLowerCase() === clean.toLowerCase())) return prev;
      return {
        ...prev,
        webCategories: [...prev.webCategories, { id: clean, name: clean, builtin: false }],
      };
    });
  }, []);

  const toggleWebsiteCategory = useCallback((siteId: string, categoryId: string) => {
    setState((prev) => ({
      ...prev,
      savedWebsites: prev.savedWebsites.map((w) => {
        if (w.id !== siteId) return w;
        const has = w.categories.includes(categoryId);
        return {
          ...w,
          categories: has ? w.categories.filter((c) => c !== categoryId) : [...w.categories, categoryId],
        };
      }),
    }));
  }, []);

  const addSystemShortcut = useCallback((item: Omit<SystemShortcutItem, 'id'>) => {
    const created: SystemShortcutItem = { ...item, id: uid('sys') };
    setState((prev) => ({
      ...prev,
      systemShortcuts: [...prev.systemShortcuts, created],
    }));
    return created;
  }, []);

  const removeSystemShortcut = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      systemShortcuts: prev.systemShortcuts.filter((s) => s.id !== id),
    }));
  }, []);

  const importBrowserFiles = useCallback(
    async (files: File[], opts?: { room?: RoomType; folderName?: string }) => {
      const added: StoredFileMeta[] = [];
      for (const f of files) {
        const ext = f.name.includes('.') ? `.${f.name.split('.').pop()!.toLowerCase()}` : '';
        const room = opts?.room ?? classifyRoomFromExt(ext);
        const relFolder =
          opts?.folderName ||
          ((f as any).webkitRelativePath
            ? String((f as any).webkitRelativePath).split('/')[0]
            : undefined);
        const saved = await saveBrowserFile(f, { room, folderName: relFolder });
        added.push({
          id: saved.id,
          name: saved.name,
          uri: saved.uri,
          ext,
          size: saved.size,
          mimeType: saved.mimeType,
          mtimeMs: saved.lastModified,
          room,
          folderName: relFolder,
        });
      }
      if (added.length > 0) {
        setState((prev) => ({
          ...prev,
          libraryFiles: [...added, ...prev.libraryFiles],
        }));
      }
      return added;
    },
    []
  );

  const removeLibraryFile = useCallback((id: string) => {
    setState((prev) => {
      const targetFile = prev.libraryFiles.find((f) => f.id === id);
      if (targetFile?.uri) {
        const stillReferenced = prev.spaces.some((sp) =>
          getAllSpaceObjects(sp).some((o) => o.target === targetFile.uri || o.mediaUrl === targetFile.uri)
        );
        if (!stillReferenced) {
          void deleteBrowserFile(targetFile.uri);
        }
      }
      return {
        ...prev,
        libraryFiles: prev.libraryFiles.filter((f) => f.id !== id),
      };
    });
  }, []);

  const setActiveSearchEngine = useCallback((id: string) => {
    setState((prev) => ({ ...prev, activeSearchEngineId: id }));
  }, []);

  const addCustomEngine = useCallback((engine: Omit<SearchEngine, 'id' | 'kind'>) => {
    const created: SearchEngine = { ...engine, id: uid('eng'), kind: 'custom' };
    setState((prev) => ({
      ...prev,
      searchEngines: [...prev.searchEngines, created],
    }));
    return created;
  }, []);

  const removeSearchEngine = useCallback((id: string) => {
    setState((prev) => {
      const next = prev.searchEngines.filter((e) => e.id !== id || e.kind !== 'custom');
      const nextActive =
        prev.activeSearchEngineId === id ? next[0]?.id ?? 'engine-anywhere' : prev.activeSearchEngineId;
      return { ...prev, searchEngines: next, activeSearchEngineId: nextActive };
    });
  }, []);

  const setDateTasks = useCallback((dateKey: string, tasks: TodoTask[]) => {
    setState((prev) => ({
      ...prev,
      calendarTasks: { ...prev.calendarTasks, [dateKey]: tasks },
    }));
  }, []);

  const mergeCalendarTasks = useCallback((byDate: Record<string, TodoTask[]>) => {
    setState((prev) => {
      const next = { ...prev.calendarTasks };
      for (const [k, incoming] of Object.entries(byDate)) {
        const existing = next[k] || [];
        const existingGIds = new Set(existing.map((t) => t.googleTaskId).filter(Boolean));
        const merged = [...existing];
        for (const t of incoming) {
          if (!t.googleTaskId || !existingGIds.has(t.googleTaskId)) {
            merged.push(t);
          }
        }
        next[k] = merged;
      }
      return { ...prev, calendarTasks: next };
    });
  }, []);

  const updateGoogleCalendar = useCallback((patch: Partial<GoogleIntegrationState>) => {
    setState((prev) => ({
      ...prev,
      googleCalendar: { ...prev.googleCalendar, ...patch },
    }));
  }, []);

  const updateRoomPrefs = useCallback((room: RoomType, patch: Partial<RoomPreferences>) => {
    setState((prev) => ({
      ...prev,
      roomPrefs: {
        ...prev.roomPrefs,
        [room]: { ...prev.roomPrefs[room], ...patch },
      },
    }));
  }, []);

  const refreshRoomExtensions = useCallback(async () => {
    const prefs = latestStateRef.current.roomPluginPrefs || {};
    const found = await detectInstalledRoomExtensions(prefs);
    setDetectedRoomExtensions(found);
  }, []);

  useEffect(() => {
    void refreshRoomExtensions();
    const unsub = subscribeExtensionChanges(() => {
      void refreshRoomExtensions();
    });
    return unsub;
  }, [refreshRoomExtensions, state.roomPluginPrefs]);

  const setRoomPluginShowInRooms = useCallback((pluginId: string, showInRooms: boolean) => {
    setState((prev) => {
      const existing: RoomPluginPreference = prev.roomPluginPrefs?.[pluginId] || {
        pluginId,
        showInRooms: true,
      };
      const nextPrefs = {
        ...(prev.roomPluginPrefs || {}),
        [pluginId]: { ...existing, pluginId, showInRooms },
      };
      const shouldFallback =
        !showInRooms && prev.activeDestination === 'rooms' && prev.activeRoom === pluginId;
      return {
        ...prev,
        ...(shouldFallback ? { activeDestination: 'spaces' as NavDestination, activeRoom: '' } : {}),
        roomPluginPrefs: nextPrefs,
      };
    });
  }, []);

  const setRoomPluginCustomExtensionId = useCallback((pluginId: string, extId: string) => {
    const cleaned = normalizeChromeExtId(extId);
    setState((prev) => {
      const existing: RoomPluginPreference = prev.roomPluginPrefs?.[pluginId] || {
        pluginId,
        showInRooms: true,
      };
      return {
        ...prev,
        roomPluginPrefs: {
          ...(prev.roomPluginPrefs || {}),
          [pluginId]: {
            ...existing,
            pluginId,
            customExtensionId: cleaned || undefined,
          },
        },
      };
    });
  }, []);

  const value: AppContextValue = {
    state,
    loaded,
    activeSpace,
    canvasMode,
    setCanvasMode,
    loadingAssets,
    runWithSpaceLoadingBar,
    commandPaletteOpen,
    setCommandPaletteOpen,
    highlightedObjectId,
    launchTarget,
    setDestination,
    setActiveRoom,
    setThemeMode,
    toggleSidebar,
    toggleTopbar,
    setActiveSpace,
    createSpace,
    createSpaceFromTemplate,
    saveSpaceAsTemplate,
    importTemplateFile,
    deleteSavedTemplate,
    updateSpace,
    togglePinSpace,
    deleteSpace,
    setActiveSlideIndex,
    addSlide,
    duplicateSlide,
    renameSlide,
    deleteSlide,
    addObjectToActiveSpace,
    updateObject,
    updateObjectsBatch,
    deleteObject,
    deleteObjects,
    duplicateObject,
    duplicateObjects,
    copyObject,
    copyObjects,
    cutObject,
    cutObjects,
    pasteObject,
    pasteObjects,
    canPaste,
    bringForward,
    sendBackward,
    bringForwardMany,
    sendBackwardMany,
    locateWidget,
    canUndo: historyMeta.canUndo,
    canRedo: historyMeta.canRedo,
    captureUndoCheckpoint,
    commitUndoCheckpoint,
    recordUndoSnapshot,
    undoCanvasAction,
    redoCanvasAction,
    addWebsite,
    updateWebsite,
    removeWebsite,
    reorderWebsites,
    addWebCategory,
    toggleWebsiteCategory,
    addSystemShortcut,
    removeSystemShortcut,
    importBrowserFiles,
    removeLibraryFile,
    setActiveSearchEngine,
    addCustomEngine,
    removeSearchEngine,
    setDateTasks,
    mergeCalendarTasks,
    updateGoogleCalendar,
    updateRoomPrefs,
    detectedRoomExtensions,
    refreshRoomExtensions,
    setRoomPluginShowInRooms,
    setRoomPluginCustomExtensionId,
  };

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
};

export function useAppState(): AppContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
}
