import React, { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Feather,
  Grid3x3,
  LayoutGrid,
  Lock,
  Maximize2,
  Menu,
  Minus,
  MousePointer,
  Move,
  Palette,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Share2,
  Smile,
  Trash2,
  Type,
  Undo2,
  Unlock,
  X,
} from 'lucide-react';
import type { CanvasObject } from '../types/anywhere';
import { useAppState } from '../state/AppStateContext';
import { getPresetById } from '../data/themes';
import { getMonthlyWallpaper } from '../data/monthlyWallpapers';
import {
  computeAlignmentSnap,
  computeCanvasContentBounds,
  computeFitToContentCamera,
  computeResponsiveCameraForViewport,
  computeSelectionBounds,
  doesRectsIntersect,
  excalSceneToViewport,
  excalViewportToScene,
  getActiveSlide,
  getSpaceObjects,
  snapValue,
  type AlignGuide,
  type AlignRect,
  type ViewportAnchor,
} from '../utils/canvasMath';
import {
  preloadLocalFileWithProgress,
  preloadRemoteMediaWithProgress,
} from '../utils/webStorage';
import { captureSpaceThumbnailJpeg, saveSpaceThumbnail } from '../utils/spaceThumbnails';
import { useResolvedMediaUrl } from '../hooks/useResolvedMediaUrl';
import { SmartIcon } from './SmartIcon';
import { SearchBarCore } from './SearchBarCore';
import {
  FileLauncherWidget,
  FolderPaletteWidget,
  WebLauncherWidget,
} from './widgets/LauncherWidgets';
import { BrowserBookmarksWidget } from './widgets/BrowserBookmarksWidget';
import {
  AnalogClockWidget,
  CalendarWidget,
  CountdownWidget,
  DigitalTimerWidget,
  LandscapeClockWidget,
  PomodoroWidget,
  StreakTrackerWidget,
  WeatherWidget,
} from './widgets/TimeWeatherWidgets';
import { NoteWidget, TextCanvasObject } from './widgets/NoteTextTodoWidgets';
import { ImageSlideshowWidget } from './widgets/ImageSlideshowWidget';
import {
  EmojiCanvasObject,
  GifCanvasObject,
  MusicCanvasObject,
  MusicWidget,
  PhotoCanvasObject,
  PhotoWidget,
  VideoCanvasObject,
  VideoWidget,
  WebEmbedWidget,
} from './widgets/MediaCanvasObjects';
import { RadialContextMenu, type RadialMenuAction } from './RadialContextMenu';

const ExcalidrawLayer = lazy(() => import('./ExcalidrawLayer'));
const ObjectInspectorPanel = lazy(() =>
  import('./ObjectInspectorPanel').then((m) => ({ default: m.ObjectInspectorPanel }))
);
const AddWidgetsModal = lazy(() =>
  import('./AddWidgetsModal').then((m) => ({ default: m.AddWidgetsModal }))
);
const EmojiGifPickerModal = lazy(() =>
  import('./EmojiGifPickerModal').then((m) => ({ default: m.EmojiGifPickerModal }))
);
const SpaceSettingsModal = lazy(() =>
  import('./SpaceSettingsModal').then((m) => ({ default: m.SpaceSettingsModal }))
);
const SpaceShareModal = lazy(() =>
  import('./SpaceShareModal').then((m) => ({ default: m.SpaceShareModal }))
);

function normalizeExternalLink(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function hitTestExcalidrawElement(el: any, sx: number, sy: number): boolean {
  const x1 = Math.min(el.x, el.x + (el.width || 0));
  const x2 = Math.max(el.x, el.x + (el.width || 0));
  const y1 = Math.min(el.y, el.y + (el.height || 0));
  const y2 = Math.max(el.y, el.y + (el.height || 0));
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  let lx = sx;
  let ly = sy;
  if (el.angle) {
    const cos = Math.cos(-el.angle);
    const sin = Math.sin(-el.angle);
    const dx = sx - cx;
    const dy = sy - cy;
    lx = cx + dx * cos - dy * sin;
    ly = cy + dx * sin + dy * cos;
  }
  // Hit element box OR top-right Excalidraw link badge area
  const inBox = lx >= x1 - 6 && lx <= x2 + 6 && ly >= y1 - 6 && ly <= y2 + 6;
  const inLinkBadge = lx >= x2 - 18 && lx <= x2 + 28 && ly >= y1 - 24 && ly <= y1 + 18;
  return inBox || inLinkBadge;
}

/** Coalesces high-frequency pointermove updates to 1 per animation frame, with sync flush on release. */
function createRafBatcher<T>(apply: (val: T) => void) {
  let rafId = 0;
  let pending: T | null = null;
  let hasPending = false;
  return {
    push(val: T) {
      pending = val;
      hasPending = true;
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          if (hasPending) {
            hasPending = false;
            apply(pending as T);
          }
        });
      }
    },
    flush() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (hasPending) {
        hasPending = false;
        apply(pending as T);
      }
    },
  };
}

export const SpaceCanvas: React.FC = () => {
  const {
    state,
    activeSpace,
    canvasMode,
    setCanvasMode,
    highlightedObjectId,
    updateSpace,
    updateObject,
    updateObjectsBatch,
    deleteObject,
    deleteObjects,
    duplicateObject,
    duplicateObjects,
    copyObjects,
    cutObjects,
    pasteObjects,
    bringForward,
    sendBackward,
    bringForwardMany,
    sendBackwardMany,
    addObjectToActiveSpace,
    importBrowserFiles,
    loadingAssets,
    runWithSpaceLoadingBar,
    launchTarget,
    setActiveSpace,
    setActiveSlideIndex,
    addSlide,
    deleteSlide,
    canUndo,
    canRedo,
    captureUndoCheckpoint,
    commitUndoCheckpoint,
    recordUndoSnapshot,
    undoCanvasAction,
    redoCanvasAction,
  } = useAppState();

  const viewportRef = useRef<HTMLDivElement>(null);
  const excalidrawApiRef = useRef<any>(null);
  const excalidrawSaveTimerRef = useRef<number | null>(null);

  const [spaceMenuOpen, setSpaceMenuOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [emojiModalOpen, setEmojiModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedId = selectedIds.length === 1 ? selectedIds[0] : null;
  const setSelectedId = useCallback((id: string | null) => {
    setSelectedIds(id ? [id] : []);
  }, []);
  const [marqueeRect, setMarqueeRect] = useState<AlignRect | null>(null);
  const [alignGuides, setAlignGuides] = useState<AlignGuide[]>([]);
  const [focusedWidgetId, setFocusedWidgetId] = useState<string | null>(null);
  const [quickArrangeId, setQuickArrangeId] = useState<string | null>(null);
  const [inspectorId, setInspectorId] = useState<string | null>(null);
  const [radialMenu, setRadialMenu] = useState<
    | { kind: 'object'; obj: CanvasObject; x: number; y: number }
    | { kind: 'canvas'; x: number; y: number }
    | null
  >(null);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const ctrlHeldRef = useRef(false);
  const [confirmDeleteSlotIdx, setConfirmDeleteSlotIdx] = useState<number | null>(null);
  const [toolboxOpen, setToolboxOpen] = useState(false);
  const [drawPanelOpen, setDrawPanelOpen] = useState(false);
  const inspectorAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (canvasMode !== 'draw') {
      setDrawPanelOpen(false);
    }
  }, [canvasMode]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || addModalOpen || emojiModalOpen || settingsModalOpen || shareModalOpen) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled || !viewportRef.current) return;
      const presetForThumb = getPresetById(activeSpace.background.presetId);
      const dataUrl = await captureSpaceThumbnailJpeg(viewportRef.current, presetForThumb.canvasBg);
      if (!cancelled && dataUrl) {
        saveSpaceThumbnail(activeSpace.id, dataUrl);
      }
    }, 800);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeSpace.id,
    activeSpace.updatedAt,
    activeSpace.background.presetId,
    activeSpace.background.wallpaperType,
    activeSpace.background.wallpaperValue,
    activeSpace.showDots,
    activeSpace.activeSlideIndex,
    addModalOpen,
    emojiModalOpen,
    settingsModalOpen,
    shareModalOpen,
  ]);
  const [inspectorCoords, setInspectorCoords] = useState<{
    left: number;
    top: number;
    maxHeight: number;
  }>({ left: 16, top: 16, maxHeight: 440 });

  const isSlidesSpace = activeSpace.canvasType === 'slides';
  const slidesList = isSlidesSpace ? activeSpace.slides || [] : [];
  const activeSlideIndex = isSlidesSpace
    ? Math.max(0, Math.min(slidesList.length - 1, activeSpace.activeSlideIndex ?? 0))
    : 0;
  const activeSlide = isSlidesSpace ? getActiveSlide(activeSpace) : null;
  const activeObjects = useMemo(() => getSpaceObjects(activeSpace), [activeSpace]);
  const activeExcalidrawElements = useMemo(
    () => (isSlidesSpace ? activeSlide?.excalidrawElements : activeSpace.excalidrawElements) || [],
    [isSlidesSpace, activeSlide?.excalidrawElements, activeSpace.excalidrawElements]
  );
  const activeObjectsRef = useRef<CanvasObject[]>(activeObjects);
  activeObjectsRef.current = activeObjects;
  const activeExcalidrawElementsRef = useRef<readonly any[]>(activeExcalidrawElements);
  activeExcalidrawElementsRef.current = activeExcalidrawElements;
  const selectedObjects = useMemo(() => {
    if (selectedIds.length === 0) return [];
    const idSet = new Set(selectedIds);
    return activeObjects.filter((o) => idSet.has(o.id));
  }, [activeObjects, selectedIds]);
  const selectionGroupBox = useMemo(
    () => (selectedObjects.length > 1 ? computeSelectionBounds(selectedObjects) : null),
    [selectedObjects]
  );
  const prevSlotNavRef = useRef<{ spaceId: string; index: number }>({
    spaceId: activeSpace.id,
    index: activeSlideIndex,
  });
  const [slotSlideDir, setSlotSlideDir] = useState<'forward' | 'backward' | null>(null);

  useLayoutEffect(() => {
    if (prevSlotNavRef.current.spaceId !== activeSpace.id) {
      prevSlotNavRef.current = { spaceId: activeSpace.id, index: activeSlideIndex };
      setSlotSlideDir(null);
      return;
    }
    if (isSlidesSpace && prevSlotNavRef.current.index !== activeSlideIndex) {
      const dir = activeSlideIndex > prevSlotNavRef.current.index ? 'forward' : 'backward';
      prevSlotNavRef.current = { spaceId: activeSpace.id, index: activeSlideIndex };
      setSlotSlideDir(dir);
    }
  }, [activeSpace.id, activeSlideIndex, isSlidesSpace]);
  const lastTapRef = useRef<{ id: string; downTime: number; upTime: number; x: number; y: number } | null>(null);
  const suppressClickObjectRef = useRef<string | null>(null);
  const arrowBurstRef = useRef<{ id: string; timer: number } | null>(null);
  const [hoveredExcalidrawLink, setHoveredExcalidrawLink] = useState<{
    link: string;
    x: number;
    y: number;
  } | null>(null);

  const cam = activeSpace.camera || { x: 0, y: 0, zoom: 1 };
  const [stageTransform, setStageTransform] = useState<{ x: number; y: number; zoom: number }>({
    x: cam.x,
    y: cam.y,
    zoom: cam.zoom || 1,
  });
  const stageTransformRef = useRef<{ x: number; y: number; zoom: number }>(stageTransform);
  const [slideTransform, setSlideTransform] = useState<{ x: number; y: number; zoom: number }>({
    x: 0,
    y: 0,
    zoom: 1,
  });
  const slideTransformRef = useRef<{ x: number; y: number; zoom: number }>(slideTransform);
  const prevViewportWidthRef = useRef<number>(0);
  const [isDrawCompact, setIsDrawCompact] = useState(false);
  const resizeAnchorRef = useRef<ViewportAnchor | null>(null);
  const sidebarAnchorRef = useRef<{
    collapsed: boolean;
    vpW: number;
    vpH: number;
    camera: { x: number; y: number; zoom: number };
  } | null>(null);
  const suppressExcalidrawCameraUntilRef = useRef<number>(0);
  const canonicalCameraRef = useRef<{ x: number; y: number; zoom: number }>({
    x: cam.x,
    y: cam.y,
    zoom: cam.zoom || 1,
  });
  canonicalCameraRef.current = { x: cam.x, y: cam.y, zoom: cam.zoom || 1 };

  const applyStageTransform = useCallback(
    (next: { x: number; y: number; zoom: number }) => {
      stageTransformRef.current = next;
      setStageTransform(next);
    },
    []
  );

  const applySlideTransform = useCallback(
    (next: { x: number; y: number; zoom: number }) => {
      slideTransformRef.current = next;
      setSlideTransform(next);
    },
    []
  );

  const inspectorObj = useMemo(
    () => (inspectorId ? activeObjects.find((o) => o.id === inspectorId) || null : null),
    [activeObjects, inspectorId]
  );

  useLayoutEffect(() => {
    if (!inspectorObj) return;

    const updateInspectorPosition = () => {
      const vp = viewportRef.current;
      if (!vp) return;
      const vpRect = vp.getBoundingClientRect();
      const vpW = vp.clientWidth || vpRect.width;
      const vpH = vp.clientHeight || vpRect.height;
      const MARGIN = 12;
      const GAP = 14;
      const panelEl = inspectorAnchorRef.current;
      const panelW = Math.min(Math.max(180, vpW - MARGIN * 2), panelEl?.offsetWidth || 268);
      const maxHeight = Math.max(180, Math.min(440, vpH - MARGIN * 2));
      const measuredH = panelEl?.offsetHeight || 360;
      const effectiveH = Math.min(measuredH, maxHeight);

      const objEl = vp.querySelector(
        `[data-object-id="${CSS.escape(inspectorObj.id)}"]`
      ) as HTMLElement | null;

      let objLeft: number;
      let objTop: number;
      let objRight: number;
      if (objEl) {
        const r = objEl.getBoundingClientRect();
        objLeft = r.left - vpRect.left;
        objTop = r.top - vpRect.top;
        objRight = r.right - vpRect.left;
      } else {
        const z = isSlidesSpace ? slideTransform.zoom : stageTransform.zoom || 1;
        const ox = isSlidesSpace ? slideTransform.x : stageTransform.x;
        const oy = isSlidesSpace ? slideTransform.y : stageTransform.y;
        objLeft = ox + inspectorObj.x * z;
        objTop = oy + inspectorObj.y * z;
        objRight = objLeft + inspectorObj.width * (inspectorObj.scale || 1) * z;
      }

      let left: number;
      if (objRight + GAP + panelW <= vpW - MARGIN) {
        left = objRight + GAP;
      } else if (objLeft - GAP - panelW >= MARGIN) {
        left = objLeft - GAP - panelW;
      } else {
        const spaceRight = vpW - objRight;
        const spaceLeft = objLeft;
        left = spaceRight >= spaceLeft ? vpW - panelW - MARGIN : MARGIN;
      }
      left = Math.round(Math.max(MARGIN, Math.min(Math.max(MARGIN, vpW - panelW - MARGIN), left)));

      let top = objTop;
      if (top + effectiveH > vpH - MARGIN) {
        top = Math.min(top, vpH - effectiveH - MARGIN);
      }
      top = Math.round(Math.max(MARGIN, Math.min(Math.max(MARGIN, vpH - effectiveH - MARGIN), top)));

      setInspectorCoords((prev) =>
        prev.left === left && prev.top === top && prev.maxHeight === maxHeight
          ? prev
          : { left, top, maxHeight }
      );
    };

    updateInspectorPosition();
    window.addEventListener('resize', updateInspectorPosition);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateInspectorPosition);
      if (viewportRef.current) ro.observe(viewportRef.current);
      if (inspectorAnchorRef.current) ro.observe(inspectorAnchorRef.current);
    }

    return () => {
      window.removeEventListener('resize', updateInspectorPosition);
      ro?.disconnect();
    };
  }, [inspectorObj, stageTransform, slideTransform, isSlidesSpace]);

  const preset = getPresetById(activeSpace.background.presetId, activeSpace.background.mode);
  const layoutLocked = Boolean(activeSpace.layoutLocked);

  const toggleLayoutLock = () => {
    const nextLocked = !layoutLocked;
    updateSpace(activeSpace.id, (s) => ({ ...s, layoutLocked: nextLocked }));
    if (nextLocked) {
      setQuickArrangeId(null);
      setSelectedId(null);
      lastTapRef.current = null;
      if (canvasMode === 'arrange') setCanvasMode('interact');
    }
  };
  const resolvedLocalWp = useResolvedMediaUrl(
    activeSpace.background.wallpaperType === 'local' ? activeSpace.background.wallpaperValue : ''
  );

  const wallpaperUrl = useMemo(() => {
    const bg = activeSpace.background;
    if (bg.wallpaperType === 'monthly') return getMonthlyWallpaper(bg.wallpaperValue).dataUrl;
    if (bg.wallpaperType === 'local') return resolvedLocalWp;
    if (bg.wallpaperType === 'url' && bg.wallpaperValue) return bg.wallpaperValue;
    return '';
  }, [activeSpace.background, resolvedLocalWp]);

  useEffect(() => {
    setSelectedIds([]);
    setMarqueeRect(null);
    setAlignGuides([]);
    setQuickArrangeId(null);
    setInspectorId(null);
    setRadialMenu(null);
    setConfirmDeleteSlotIdx(null);
    if (activeSpace.layoutLocked && canvasMode === 'arrange') {
      setCanvasMode('interact');
    }
  }, [activeSpace.id, activeSpace.layoutLocked, isSlidesSpace, activeSlideIndex]);

  useLayoutEffect(() => {
    const vpW = viewportRef.current?.clientWidth || 0;
    const vpH = viewportRef.current?.clientHeight || 0;
    prevViewportWidthRef.current = vpW;
    if (vpW > 0) setIsDrawCompact(vpW < 960);
    const defaultSlideCam = { x: 0, y: 0, zoom: 1 };
    applySlideTransform(defaultSlideCam);
    const nextCam = isSlidesSpace
      ? defaultSlideCam
      : {
          x: activeSpace.camera?.x || 0,
          y: activeSpace.camera?.y || 0,
          zoom: activeSpace.camera?.zoom || 1,
        };
    applyStageTransform(nextCam);
    resizeAnchorRef.current = vpW > 0 ? { vpW, vpH, camera: nextCam } : null;
    sidebarAnchorRef.current =
      vpW > 0
        ? {
            collapsed: Boolean(state.sidebarCollapsed),
            vpW,
            vpH,
            camera: nextCam,
          }
        : null;
  }, [activeSpace.id, isSlidesSpace, isSlidesSpace ? activeSlideIndex : 0, applyStageTransform, applySlideTransform]);

  // Capture base viewport width before sidebar collapse/expand animation changes viewport width
  useLayoutEffect(() => {
    const vp = viewportRef.current;
    if (!vp || vp.clientWidth <= 0) return;
    const prev = sidebarAnchorRef.current;
    if (prev && prev.collapsed !== Boolean(state.sidebarCollapsed)) {
      sidebarAnchorRef.current = {
        ...prev,
        collapsed: Boolean(state.sidebarCollapsed),
      };
    } else if (!prev) {
      sidebarAnchorRef.current = {
        collapsed: Boolean(state.sidebarCollapsed),
        vpW: vp.clientWidth,
        vpH: vp.clientHeight,
        camera: isSlidesSpace ? slideTransformRef.current : canonicalCameraRef.current,
      };
    }
  }, [state.sidebarCollapsed, isSlidesSpace]);

  // Keep infinite-Space camera synchronized cleanly if externally changed (e.g. Fit / Reset / Undo)
  useEffect(() => {
    if (isSlidesSpace) return;
    const next = {
      x: activeSpace.camera?.x || 0,
      y: activeSpace.camera?.y || 0,
      zoom: activeSpace.camera?.zoom || 1,
    };
    const curr = stageTransformRef.current;
    if (
      Math.abs(curr.x - next.x) > 0.25 ||
      Math.abs(curr.y - next.y) > 0.25 ||
      Math.abs(curr.zoom - next.zoom) > 0.001
    ) {
      applyStageTransform(next);
      const vp = viewportRef.current;
      if (vp && vp.clientWidth > 0) {
        sidebarAnchorRef.current = {
          collapsed: Boolean(state.sidebarCollapsed),
          vpW: vp.clientWidth,
          vpH: vp.clientHeight,
          camera: next,
        };
      }
    }
  }, [
    isSlidesSpace,
    activeSpace.camera?.x,
    activeSpace.camera?.y,
    activeSpace.camera?.zoom,
    applyStageTransform,
    state.sidebarCollapsed,
  ]);

  // Apply purely transient responsive fit on sidebar toggle / slot viewport shrink without mutating saved camera!
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || typeof ResizeObserver === 'undefined') return;

    const handleResize = () => {
      const nextW = vp.clientWidth;
      const nextH = vp.clientHeight;
      if (nextW <= 0 || nextH <= 0) return;
      setIsDrawCompact(nextW < 960);
      const prevW = prevViewportWidthRef.current;
      if (!prevW) {
        prevViewportWidthRef.current = nextW;
        const initCam = isSlidesSpace ? slideTransformRef.current : canonicalCameraRef.current;
        resizeAnchorRef.current = { vpW: nextW, vpH: nextH, camera: initCam };
        sidebarAnchorRef.current = {
          collapsed: Boolean(state.sidebarCollapsed),
          vpW: nextW,
          vpH: nextH,
          camera: initCam,
        };
        return;
      }
      if (Math.abs(nextW - prevW) < 0.5) return;

      prevViewportWidthRef.current = nextW;
      suppressExcalidrawCameraUntilRef.current = performance.now() + 260;

      const liveExcalEls =
        excalidrawApiRef.current?.getSceneElements?.() ?? activeExcalidrawElementsRef.current;
      const bounds = computeCanvasContentBounds(activeObjectsRef.current, liveExcalEls);

      if (isSlidesSpace) {
        const anchor = resizeAnchorRef.current || {
          vpW: prevW,
          vpH: nextH,
          camera: slideTransformRef.current,
        };
        if (!resizeAnchorRef.current) resizeAnchorRef.current = anchor;
        const nextCam = computeResponsiveCameraForViewport(anchor, nextW, nextH, bounds, {
          alwaysContain: true,
        });
        applySlideTransform(nextCam);
        const z = nextCam.zoom || 1;
        excalidrawApiRef.current?.updateScene?.({
          appState: {
            scrollX: nextCam.x / z,
            scrollY: nextCam.y / z,
            zoom: { value: z as any },
          },
        });
        return;
      }

      // Free Spaces: adjust transiently relative to canonical camera during sidebar/window resize
      // without ever mutating/corrupting activeSpace.camera zoom on persistence.
      const baseAnchor = sidebarAnchorRef.current;
      const canonical = canonicalCameraRef.current;
      let nextCam = canonical;
      if (baseAnchor && baseAnchor.vpW > 0 && Math.abs(nextW - baseAnchor.vpW) >= 2) {
        nextCam = computeResponsiveCameraForViewport(
          { vpW: baseAnchor.vpW, vpH: baseAnchor.vpH, camera: canonical },
          nextW,
          nextH,
          bounds,
          { alwaysContain: false }
        );
      }
      applyStageTransform(nextCam);

      const api = excalidrawApiRef.current;
      if (api) {
        const z = nextCam.zoom || 1;
        api.updateScene({
          appState: {
            scrollX: nextCam.x / z,
            scrollY: nextCam.y / z,
            zoom: { value: z as any },
          },
        });
      }
    };

    const ro = new ResizeObserver(handleResize);
    ro.observe(vp);
    return () => {
      ro.disconnect();
    };
  }, [activeSpace.id, isSlidesSpace, state.sidebarCollapsed, applyStageTransform, applySlideTransform]);

  // Hold Spacebar for temporary hand pan (infinite canvas only) + prevent browser zoom on Ctrl+=/-/0 + arrow slide nav
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Control' || e.key === 'Meta') {
        ctrlHeldRef.current = true;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+' || e.key === '-' || e.key === '0')) {
        e.preventDefault();
        if (isSlidesSpace) return;
        if (e.key === '0') {
          syncCamera({ x: 0, y: 0, zoom: 1 });
        } else if (e.key === '-' ) {
          zoomAroundCenter(0.88);
        } else {
          zoomAroundCenter(1.14);
        }
        return;
      }
      const el = e.target as HTMLElement | null;
      const isEditable =
        !el || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable;
      const modalOpen = Boolean(document.querySelector('.ad-modal-backdrop'));

      if (canvasMode !== 'draw' && !isEditable && !modalOpen) {
        const keyLower = e.key.toLowerCase();

        // Undo (Ctrl/Cmd+Z) and Redo (Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z)
        if ((e.ctrlKey || e.metaKey) && keyLower === 'z' && !e.shiftKey) {
          e.preventDefault();
          if (arrowBurstRef.current) {
            window.clearTimeout(arrowBurstRef.current.timer);
            arrowBurstRef.current = null;
          }
          undoCanvasAction();
          return;
        }
        if (
          ((e.ctrlKey || e.metaKey) && keyLower === 'y') ||
          ((e.ctrlKey || e.metaKey) && e.shiftKey && keyLower === 'z')
        ) {
          e.preventDefault();
          redoCanvasAction();
          return;
        }

        const effectiveIds =
          quickArrangeId
            ? [quickArrangeId]
            : selectedIds.length > 0
            ? selectedIds
            : [];
        const effectiveObjs =
          effectiveIds.length > 0
            ? activeObjects.filter((o) => effectiveIds.includes(o.id))
            : [];
        const hasTextSelection = Boolean(window.getSelection()?.toString().trim());

        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
          if (keyLower === 'a' && activeObjects.length > 0) {
            e.preventDefault();
            setQuickArrangeId(null);
            setInspectorId(null);
            setRadialMenu(null);
            setSelectedIds(activeObjects.map((o) => o.id));
            return;
          }
          if (keyLower === 'c' && effectiveIds.length > 0 && !hasTextSelection) {
            e.preventDefault();
            copyObjects(activeSpace.id, effectiveIds);
            return;
          }
          if (keyLower === 'x' && effectiveIds.length > 0 && !layoutLocked) {
            e.preventDefault();
            if (arrowBurstRef.current) {
              window.clearTimeout(arrowBurstRef.current.timer);
              arrowBurstRef.current = null;
            }
            if (cutObjects(activeSpace.id, effectiveIds)) {
              setSelectedIds([]);
              setQuickArrangeId(null);
              setInspectorId(null);
              setRadialMenu(null);
            }
            return;
          }
          if (keyLower === 'v' && !layoutLocked) {
            const slideZoom = slideTransformRef.current.zoom || 1;
            const pastedList = pasteObjects(
              isSlidesSpace && viewportRef.current
                ? {
                    maxWidth: viewportRef.current.clientWidth / slideZoom,
                    maxHeight: viewportRef.current.clientHeight / slideZoom,
                  }
                : undefined
            );
            if (pastedList.length > 0) {
              e.preventDefault();
              setSelectedIds(pastedList.map((p) => p.id));
              setQuickArrangeId(null);
              setInspectorId(null);
              setRadialMenu(null);
            }
            return;
          }
        }

        if (e.key === 'Escape') {
          setSelectedIds([]);
          setQuickArrangeId(null);
          setInspectorId(null);
          setRadialMenu(null);
          return;
        }

        // Element keyboard shortcuts when one or more elements are selected and layout is unlocked
        if (effectiveObjs.length > 0 && !layoutLocked) {
          if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            deleteObjects(activeSpace.id, effectiveIds);
            setSelectedIds([]);
            setQuickArrangeId(null);
            setInspectorId(null);
            return;
          }

          if ((e.ctrlKey || e.metaKey) && keyLower === 'd') {
            e.preventDefault();
            const created = duplicateObjects(activeSpace.id, effectiveIds);
            if (created.length > 0) setSelectedIds(created.map((c) => c.id));
            return;
          }

          if ((e.ctrlKey || e.metaKey) && e.key === ']') {
            e.preventDefault();
            bringForwardMany(activeSpace.id, effectiveIds);
            return;
          }
          if ((e.ctrlKey || e.metaKey) && e.key === '[') {
            e.preventDefault();
            sendBackwardMany(activeSpace.id, effectiveIds);
            return;
          }

          if (
            e.key === 'ArrowUp' ||
            e.key === 'ArrowDown' ||
            e.key === 'ArrowLeft' ||
            e.key === 'ArrowRight'
          ) {
            e.preventDefault();
            const burstKey = effectiveIds.slice().sort().join(',');
            if (!arrowBurstRef.current || arrowBurstRef.current.id !== burstKey) {
              if (arrowBurstRef.current) window.clearTimeout(arrowBurstRef.current.timer);
              recordUndoSnapshot();
            } else {
              window.clearTimeout(arrowBurstRef.current.timer);
            }
            const burstTimer = window.setTimeout(() => {
              arrowBurstRef.current = null;
            }, 600);
            arrowBurstRef.current = { id: burstKey, timer: burstTimer };

            const step = activeSpace.snapToGrid
              ? activeSpace.gridSize || 24
              : e.shiftKey
              ? 24
              : e.altKey
              ? 1
              : 8;
            const rawDx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
            const rawDy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;

            const box = computeSelectionBounds(effectiveObjs);
            if (box) {
              const targetBoxX = snapValue(box.x + rawDx, activeSpace.snapToGrid, activeSpace.gridSize);
              const targetBoxY = snapValue(box.y + rawDy, activeSpace.snapToGrid, activeSpace.gridSize);
              let appliedDx = targetBoxX - box.x;
              let appliedDy = targetBoxY - box.y;
              if (isSlidesSpace) {
                const vpRect = viewportRef.current?.getBoundingClientRect();
                const st = slideTransformRef.current;
                const slideZoom = st.zoom || 1;
                if (vpRect) {
                  const minStageX = Math.round((8 - st.x) / slideZoom);
                  const maxStageX = Math.max(
                    minStageX,
                    Math.round((vpRect.width - 8 - st.x) / slideZoom - box.width)
                  );
                  const minStageY = Math.round((8 - st.y) / slideZoom);
                  const maxStageY = Math.max(
                    minStageY,
                    Math.round((vpRect.height - 8 - st.y) / slideZoom - box.height)
                  );
                  appliedDx = Math.max(minStageX - box.x, Math.min(maxStageX - box.x, appliedDx));
                  appliedDy = Math.max(minStageY - box.y, Math.min(maxStageY - box.y, appliedDy));
                }
              }
              updateObjectsBatch(
                activeSpace.id,
                effectiveObjs.map((o) => ({
                  id: o.id,
                  patch: { x: Math.round(o.x + appliedDx), y: Math.round(o.y + appliedDy) },
                }))
              );
            }
            return;
          }
        }
      }

      if (
        isSlidesSpace &&
        canvasMode !== 'draw' &&
        !isEditable &&
        !modalOpen &&
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'PageUp' || e.key === 'PageDown')
      ) {
        if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
          if (activeSlideIndex > 0) setActiveSlideIndex(activeSpace.id, activeSlideIndex - 1);
        } else if (activeSlideIndex < slidesList.length - 1) {
          setActiveSlideIndex(activeSpace.id, activeSlideIndex + 1);
        }
        return;
      }
      if (!isSlidesSpace && e.code === 'Space' && !isEditable) {
        setSpaceHeld(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Control' || e.key === 'Meta') {
        ctrlHeldRef.current = false;
      }
      if (e.code === 'Space') setSpaceHeld(false);
    };
    const onBlur = () => {
      ctrlHeldRef.current = false;
      setSpaceHeld(false);
    };
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    stageTransform,
    isSlidesSpace,
    canvasMode,
    activeSlideIndex,
    slidesList.length,
    activeSpace.id,
    activeSpace.snapToGrid,
    activeSpace.gridSize,
    activeObjects,
    quickArrangeId,
    selectedIds,
    inspectorId,
    radialMenu,
    layoutLocked,
    setCanvasMode,
    setActiveSlideIndex,
    undoCanvasAction,
    redoCanvasAction,
    deleteObjects,
    duplicateObjects,
    copyObjects,
    cutObjects,
    pasteObjects,
    bringForwardMany,
    sendBackwardMany,
    recordUndoSnapshot,
    updateObjectsBatch,
  ]);

  // Sync Excalidraw scene camera whenever camera updates from our dock, wheel, or locateWidget
  const syncCamera = useCallback(
    (next: { x: number; y: number; zoom: number }) => {
      if (isSlidesSpace) {
        applyStageTransform({ x: 0, y: 0, zoom: 1 });
        return;
      }
      suppressExcalidrawCameraUntilRef.current = performance.now() + 220;
      applyStageTransform(next);
      if (viewportRef.current && viewportRef.current.clientWidth > 0) {
        const anchor = {
          vpW: viewportRef.current.clientWidth,
          vpH: viewportRef.current.clientHeight,
          camera: next,
        };
        resizeAnchorRef.current = anchor;
        sidebarAnchorRef.current = {
          collapsed: Boolean(state.sidebarCollapsed),
          vpW: anchor.vpW,
          vpH: anchor.vpH,
          camera: next,
        };
      }
      updateSpace(activeSpace.id, (s) => ({ ...s, camera: next }));
      const api = excalidrawApiRef.current;
      if (api) {
        const z = next.zoom || 1;
        api.updateScene({
          appState: {
            scrollX: next.x / z,
            scrollY: next.y / z,
            zoom: { value: z },
          },
        });
      }
    },
    [activeSpace.id, updateSpace, isSlidesSpace, applyStageTransform, state.sidebarCollapsed]
  );

  // Sync Excalidraw theme when light/dark mode toggles
  useEffect(() => {
    const api = excalidrawApiRef.current;
    if (!api) return;
    api.updateScene({
      appState: {
        theme: activeSpace.background.mode,
        viewBackgroundColor: 'transparent',
      },
    });
  }, [activeSpace.background.mode]);

  // Sync Excalidraw tool when switching to pan vs draw
  useEffect(() => {
    const api = excalidrawApiRef.current;
    if (!api) return;
    if (!isSlidesSpace && (canvasMode === 'pan' || spaceHeld)) {
      api.setActiveTool?.({ type: 'hand' });
    } else if (canvasMode === 'draw') {
      const curr = api.getAppState?.()?.activeTool?.type;
      if (curr === 'hand') api.setActiveTool?.({ type: 'selection' });
    }
  }, [canvasMode, spaceHeld, isSlidesSpace]);

  const findExcalidrawLinkAt = useCallback((clientX: number, clientY: number): string | null => {
    const api = excalidrawApiRef.current;
    if (!api) return null;
    const appState = api.getAppState?.();
    const elements = api.getSceneElements?.() || [];
    if (!appState || elements.length === 0) return null;

    const scenePt = excalViewportToScene(
      { clientX, clientY },
      {
        zoom: appState.zoom,
        offsetLeft: appState.offsetLeft || 0,
        offsetTop: appState.offsetTop || 0,
        scrollX: appState.scrollX || 0,
        scrollY: appState.scrollY || 0,
      }
    );

    for (let i = elements.length - 1; i >= 0; i--) {
      const el = elements[i];
      if (!el || el.isDeleted || !el.link) continue;
      if (hitTestExcalidrawElement(el, scenePt.x, scenePt.y)) {
        return String(el.link);
      }
    }
    return null;
  }, []);

  const handleFitToContent = () => {
    if (isSlidesSpace) return;
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const fit = computeFitToContentCamera(activeObjects, rect.width, rect.height, 72);
    syncCamera(fit);
  };

  const zoomAroundCenter = (deltaFactor: number) => {
    if (isSlidesSpace) return;
    const rect = viewportRef.current?.getBoundingClientRect();
    const cx = rect ? rect.width / 2 : 500;
    const cy = rect ? rect.height / 2 : 350;
    const oldZoom = stageTransform.zoom || 1;
    const nextZoom = Math.min(2.5, Math.max(0.25, Number((oldZoom * deltaFactor).toFixed(3))));
    const worldX = (cx - stageTransform.x) / oldZoom;
    const worldY = (cy - stageTransform.y) / oldZoom;
    syncCamera({
      zoom: nextZoom,
      x: cx - worldX * nextZoom,
      y: cy - worldY * nextZoom,
    });
  };

  const handleExcalidrawChange = useCallback(
    (elements: readonly any[], appState: any, files: Record<string, any>) => {
      if (isSlidesSpace) {
        const st = slideTransformRef.current;
        const targetZoom = st.zoom || 1;
        const targetScrollX = st.x / targetZoom;
        const targetScrollY = st.y / targetZoom;
        // Keep Excalidraw locked to responsive slot transform on Slides Canvas
        if (
          appState &&
          (Math.abs((appState.scrollX || 0) - targetScrollX) > 0.5 ||
            Math.abs((appState.scrollY || 0) - targetScrollY) > 0.5 ||
            Math.abs((appState.zoom?.value || 1) - targetZoom) > 0.001)
        ) {
          excalidrawApiRef.current?.updateScene?.({
            appState: {
              scrollX: targetScrollX,
              scrollY: targetScrollY,
              zoom: { value: targetZoom as any },
            },
          });
        }
      } else if (
        canvasMode === 'draw' &&
        performance.now() > suppressExcalidrawCameraUntilRef.current &&
        appState?.zoom?.value
      ) {
        // Lock widget overlay stage to Excalidraw's camera when user pans/zooms inside Draw mode
        const origin = excalSceneToViewport(
          { sceneX: 0, sceneY: 0 },
          {
            zoom: appState.zoom,
            offsetLeft: appState.offsetLeft || 0,
            offsetTop: appState.offsetTop || 0,
            scrollX: appState.scrollX || 0,
            scrollY: appState.scrollY || 0,
          }
        );
        const nx = origin.x - (appState.offsetLeft || 0);
        const ny = origin.y - (appState.offsetTop || 0);
        const nz = appState.zoom.value;
        const prev = stageTransformRef.current;
        if (
          Math.abs(prev.x - nx) >= 0.25 ||
          Math.abs(prev.y - ny) >= 0.25 ||
          Math.abs(prev.zoom - nz) >= 0.001
        ) {
          const nextCam = { x: nx, y: ny, zoom: nz };
          applyStageTransform(nextCam);
          if (viewportRef.current && viewportRef.current.clientWidth > 0) {
            resizeAnchorRef.current = {
              vpW: viewportRef.current.clientWidth,
              vpH: viewportRef.current.clientHeight,
              camera: nextCam,
            };
          }
        }
      }

      if (excalidrawSaveTimerRef.current) window.clearTimeout(excalidrawSaveTimerRef.current);
      const slideIdxSnapshot = activeSlideIndex;
      excalidrawSaveTimerRef.current = window.setTimeout(() => {
        updateSpace(activeSpace.id, (s) => {
          if (s.canvasType === 'slides' && s.slides && s.slides.length > 0) {
            const safeIdx = Math.max(0, Math.min(s.slides.length - 1, slideIdxSnapshot));
            return {
              ...s,
              slides: s.slides.map((sl, i) =>
                i === safeIdx
                  ? { ...sl, excalidrawElements: [...elements], excalidrawFiles: files }
                  : sl
              ),
            };
          }
          return {
            ...s,
            excalidrawElements: [...elements],
            excalidrawFiles: files,
            camera: stageTransformRef.current,
          };
        });
      }, 350);
    },
    [activeSpace.id, updateSpace, isSlidesSpace, activeSlideIndex, canvasMode, applyStageTransform]
  );

  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    const isEmptyBg =
      target === viewportRef.current ||
      target.classList.contains('ad-canvas-stage') ||
      target.classList.contains('ad-slide-slot-motion');

    // Interactive mode left-drag on empty unlocked canvas is handled by startMarqueeSelection
    if (canvasMode === 'interact' && !layoutLocked && e.button === 0 && !spaceHeld && isEmptyBg) {
      return;
    }

    if (isEmptyBg) {
      setSelectedId(null);
      setFocusedWidgetId(null);
      setQuickArrangeId(null);
      setInspectorId(null);
      setRadialMenu(null);
      setSpaceMenuOpen(false);
    }

    if (canvasMode === 'draw') return;

    if (isSlidesSpace) {
      if (isEmptyBg && e.button === 0 && canvasMode === 'interact') {
        const hitLink = findExcalidrawLinkAt(e.clientX, e.clientY);
        if (hitLink) {
          launchTarget(normalizeExternalLink(hitLink));
        }
      }
      return;
    }

    const shouldPan =
      canvasMode === 'pan' ||
      spaceHeld ||
      e.button === 1 ||
      (layoutLocked && isEmptyBg && e.button === 0);
    if (!shouldPan) return;

    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = stageTransform.x;
    const origY = stageTransform.y;
    const zoom = stageTransform.zoom || 1;
    let moved = false;
    const batch = createRafBatcher<{ x: number; y: number; zoom: number }>((cam) => syncCamera(cam));

    const onMove = (ev: MouseEvent) => {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 4) {
        moved = true;
      }
      batch.push({
        x: origX + (ev.clientX - startX),
        y: origY + (ev.clientY - startY),
        zoom,
      });
    };
    const onUp = (ev: MouseEvent) => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      batch.flush();
      if (!moved && e.button === 0 && canvasMode === 'interact' && !spaceHeld) {
        const hitLink = findExcalidrawLinkAt(ev.clientX, ev.clientY);
        if (hitLink) {
          launchTarget(normalizeExternalLink(hitLink));
        }
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleWheelRef = useRef<(e: WheelEvent) => void>(() => {});
  handleWheelRef.current = (e: WheelEvent) => {
    const isZoomGesture = e.ctrlKey || e.metaKey || ctrlHeldRef.current;
    if (isZoomGesture) {
      e.preventDefault();
      e.stopPropagation();
      if (isSlidesSpace) return;
      const rect = viewportRef.current?.getBoundingClientRect();
      const mx = rect ? e.clientX - rect.left : e.clientX;
      const my = rect ? e.clientY - rect.top : e.clientY;
      const oldZoom = stageTransform.zoom || 1;
      const factor = e.deltaY < 0 ? 1.09 : 0.91;
      const nextZoom = Math.min(2.5, Math.max(0.25, Number((oldZoom * factor).toFixed(3))));
      const worldX = (mx - stageTransform.x) / oldZoom;
      const worldY = (my - stageTransform.y) / oldZoom;
      syncCamera({
        zoom: nextZoom,
        x: mx - worldX * nextZoom,
        y: my - worldY * nextZoom,
      });
      return;
    }

    if (canvasMode === 'draw' || isSlidesSpace) return;

    let el = e.target as HTMLElement | null;
    while (el && el !== viewportRef.current) {
      const style = window.getComputedStyle(el);
      const canScrollY =
        (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        el.scrollHeight > el.clientHeight;
      if (canScrollY) return;
      el = el.parentElement;
    }
    e.preventDefault();
    syncCamera({
      x: stageTransform.x - e.deltaX,
      y: stageTransform.y - e.deltaY,
      zoom: stageTransform.zoom || 1,
    });
  };

  // Global non-passive capture wheel listener prevents Chromium browser app zoom on Ctrl+wheel / pinch
  useEffect(() => {
    const onGlobalWheel = (ev: WheelEvent) => {
      if (ev.ctrlKey || ev.metaKey || ctrlHeldRef.current) {
        ev.preventDefault();
      }
      if (viewportRef.current?.contains(ev.target as Node)) {
        handleWheelRef.current(ev);
      }
    };
    window.addEventListener('wheel', onGlobalWheel, { passive: false, capture: true });
    return () => window.removeEventListener('wheel', onGlobalWheel, { capture: true } as any);
  }, []);

  const handleCanvasDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const zoom = isSlidesSpace ? slideTransform.zoom : stageTransform.zoom || 1;
    const stageX = isSlidesSpace ? slideTransform.x : stageTransform.x;
    const stageY = isSlidesSpace ? slideTransform.y : stageTransform.y;
    const worldX = snapValue(
      (e.clientX - rect.left - stageX) / zoom - 56,
      activeSpace.snapToGrid,
      activeSpace.gridSize
    );
    const worldY = snapValue(
      (e.clientY - rect.top - stageY) / zoom - 56,
      activeSpace.snapToGrid,
      activeSpace.gridSize
    );

    const json = e.dataTransfer.getData('application/x-anywhere-item');
    if (json) {
      try {
        const parsed = JSON.parse(json);
        if (parsed?.target) {
          const placeItem = () =>
            addObjectToActiveSpace({
              kind: parsed.kind || 'file',
              x: worldX,
              y: worldY,
              width: 112,
              height: 112,
              scale: 1,
              rotation: 0,
              opacity: 1,
              title: parsed.title || parsed.target,
              target: parsed.target,
              customIconUrl: parsed.customIconUrl,
              brandColor: parsed.brandColor,
            });
          if (
            String(parsed.target).startsWith('webfile://') ||
            parsed.kind === 'photo' ||
            parsed.kind === 'gif'
          ) {
            await runWithSpaceLoadingBar(`Loading "${parsed.title || 'file'}"...`, async (setP) => {
              await preloadRemoteMediaWithProgress(String(parsed.target), setP);
              placeItem();
            });
          } else {
            placeItem();
          }
        }
      } catch {
        // ignore
      }
      return;
    }

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const files = Array.from(e.dataTransfer.files);
      const label = files.length === 1 ? `Loading "${files[0].name}"...` : `Loading ${files.length} files...`;
      await runWithSpaceLoadingBar(label, async (setProgress) => {
        setProgress(5, false);
        await importBrowserFiles(files);
        const prepared: Array<{
          kind: 'gif' | 'photo' | 'video' | 'music' | 'file';
          name: string;
          uri: string;
          isImg: boolean;
          isGif: boolean;
          isVid: boolean;
          isAud: boolean;
        }> = [];
        for (let i = 0; i < files.length; i++) {
          const f = files[i];
          const saved = await preloadLocalFileWithProgress(f, (pct) => {
            const overall = Math.round(((i + pct / 100) / files.length) * 95);
            setProgress(Math.max(8, overall), false);
          });
          const ext = f.name.split('.').pop()?.toLowerCase() || '';
          const isImg = ['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext);
          const isGif = ext === 'gif';
          const isVid = ['mp4', 'webm', 'mkv', 'mov'].includes(ext);
          const isAud = ['mp3', 'wav', 'flac', 'm4a', 'ogg'].includes(ext);
          prepared.push({
            kind: isGif ? 'gif' : isImg ? 'photo' : isVid ? 'video' : isAud ? 'music' : 'file',
            name: f.name,
            uri: saved.uri,
            isImg,
            isGif,
            isVid,
            isAud,
          });
        }
        setProgress(100, false);
        for (let i = 0; i < prepared.length; i++) {
          const p = prepared[i];
          addObjectToActiveSpace({
            kind: p.kind,
            x: worldX + i * 24,
            y: worldY + i * 24,
            width: p.isImg || p.isGif ? 200 : p.isVid ? 320 : p.isAud ? 300 : 112,
            height: p.isImg || p.isGif ? 160 : p.isVid ? 210 : p.isAud ? 104 : 112,
            scale: 1,
            rotation: 0,
            opacity: 1,
            title: p.name,
            target: p.uri,
            mediaSource: 'local',
            mediaUrl: p.uri,
          });
        }
      });
    }
  };

  const getAlignmentTargets = (excludeIds: Set<string>, vpRect: DOMRect | null, tr: { x: number; y: number; zoom: number }): AlignRect[] => {
    const targets: AlignRect[] = activeObjectsRef.current
      .filter((o) => !excludeIds.has(o.id))
      .map((o) => ({
        x: o.x,
        y: o.y,
        width: o.width * (o.scale || 1),
        height: o.height * (o.scale || 1),
      }));
    if (isSlidesSpace && vpRect) {
      const z = tr.zoom || 1;
      const worldCenterX = (vpRect.width / 2 - tr.x) / z;
      const worldCenterY = (vpRect.height / 2 - tr.y) / z;
      targets.push({ x: worldCenterX, y: worldCenterY, width: 0, height: 0 });
    }
    return targets;
  };

  const startMoveObject = (e: React.PointerEvent, obj: CanvasObject, preventNativeDrag = false) => {
    if (layoutLocked) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (preventNativeDrag) e.preventDefault();
    e.stopPropagation();
    setSelectedId(obj.id);

    const checkpoint = captureUndoCheckpoint();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = obj.x;
    const origY = obj.y;
    const tr = isSlidesSpace ? slideTransformRef.current : stageTransformRef.current;
    const zoom = tr.zoom || 1;
    const vpRect = viewportRef.current?.getBoundingClientRect() || null;
    const scaledW = obj.width * (obj.scale || 1);
    const scaledH = obj.height * (obj.scale || 1);
    const alignTargets = getAlignmentTargets(new Set([obj.id]), vpRect, tr);
    let moved = false;
    const batch = createRafBatcher<{ x: number; y: number }>((pos) =>
      updateObject(activeSpace.id, obj.id, pos)
    );

    const onMove = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (dist > 4) moved = true;
      const dx = (ev.clientX - startX) / zoom;
      const dy = (ev.clientY - startY) / zoom;
      let nextX = snapValue(origX + dx, activeSpace.snapToGrid, activeSpace.gridSize);
      let nextY = snapValue(origY + dy, activeSpace.snapToGrid, activeSpace.gridSize);

      if (!ev.altKey && alignTargets.length > 0 && moved) {
        const snapped = computeAlignmentSnap(
          { x: nextX, y: nextY, width: scaledW, height: scaledH },
          alignTargets,
          7 / zoom
        );
        nextX = Math.round(snapped.x);
        nextY = Math.round(snapped.y);
        setAlignGuides(snapped.guides);
      } else {
        setAlignGuides([]);
      }

      if (isSlidesSpace && vpRect) {
        const minX = Math.round((8 - tr.x) / zoom);
        const maxX = Math.max(minX, Math.round((vpRect.width - 8 - tr.x) / zoom - scaledW));
        const minY = Math.round((8 - tr.y) / zoom);
        const maxY = Math.max(minY, Math.round((vpRect.height - 8 - tr.y) / zoom - scaledH));
        nextX = Math.max(minX, Math.min(maxX, nextX));
        nextY = Math.max(minY, Math.min(maxY, nextY));
      }
      batch.push({ x: nextX, y: nextY });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      batch.flush();
      setAlignGuides([]);
      if (moved) {
        commitUndoCheckpoint(checkpoint);
        suppressClickObjectRef.current = obj.id;
        window.setTimeout(() => {
          if (suppressClickObjectRef.current === obj.id) {
            suppressClickObjectRef.current = null;
          }
        }, 120);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Corner drag scales the WHOLE object uniformly using signed diagonal projection
  const startScaleCorner = (
    e: React.PointerEvent,
    obj: CanvasObject,
    corner: 'nw' | 'ne' | 'sw' | 'se'
  ) => {
    if (layoutLocked) return;
    e.stopPropagation();
    e.preventDefault();
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const tr = isSlidesSpace ? slideTransformRef.current : stageTransformRef.current;
    const zoom = tr.zoom || 1;
    const stageX = tr.x;
    const stageY = tr.y;
    const initScale = obj.scale || 1;
    const w0 = obj.width * initScale;
    const h0 = obj.height * initScale;

    const anchorX = corner === 'nw' || corner === 'sw' ? obj.x + w0 : obj.x;
    const anchorY = corner === 'nw' || corner === 'ne' ? obj.y + h0 : obj.y;
    const dirX = corner === 'nw' || corner === 'sw' ? -obj.width : obj.width;
    const dirY = corner === 'nw' || corner === 'ne' ? -obj.height : obj.height;
    const baseDiag = Math.max(1, Math.hypot(obj.width, obj.height));
    const checkpoint = captureUndoCheckpoint();
    let changed = false;
    const batch = createRafBatcher<{ scale: number; x: number; y: number }>((patch) =>
      updateObject(activeSpace.id, obj.id, patch)
    );

    const onMove = (ev: PointerEvent) => {
      changed = true;
      const worldX = (ev.clientX - rect.left - stageX) / zoom;
      const worldY = (ev.clientY - rect.top - stageY) / zoom;
      const proj = ((worldX - anchorX) * dirX + (worldY - anchorY) * dirY) / baseDiag;
      const nextScale = Math.min(3.5, Math.max(0.35, Number((proj / baseDiag).toFixed(3))));
      const nextW = obj.width * nextScale;
      const nextH = obj.height * nextScale;
      const nextX = corner === 'nw' || corner === 'sw' ? anchorX - nextW : anchorX;
      const nextY = corner === 'nw' || corner === 'ne' ? anchorY - nextH : anchorY;

      batch.push({
        scale: nextScale,
        x: Math.round(nextX),
        y: Math.round(nextY),
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      batch.flush();
      if (changed) commitUndoCheckpoint(checkpoint);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Edge handles expand/shrink INNER widget layout dimensions (width / height) without zoom distortion!
  const startExpandEdge = (
    e: React.PointerEvent,
    obj: CanvasObject,
    edge: 'right' | 'bottom'
  ) => {
    if (layoutLocked) return;
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = obj.width;
    const origH = obj.height;
    const tr = isSlidesSpace ? slideTransformRef.current : stageTransformRef.current;
    const scaleFactor = (tr.zoom || 1) * (obj.scale || 1);
    const checkpoint = captureUndoCheckpoint();
    let changed = false;
    const batch = createRafBatcher<Partial<CanvasObject>>((patch) =>
      updateObject(activeSpace.id, obj.id, patch)
    );

    const onMove = (ev: PointerEvent) => {
      changed = true;
      if (edge === 'right') {
        const dx = (ev.clientX - startX) / scaleFactor;
        batch.push({ width: Math.max(120, Math.round(origW + dx)) });
      } else {
        const dy = (ev.clientY - startY) / scaleFactor;
        batch.push({ height: Math.max(54, Math.round(origH + dy)) });
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      batch.flush();
      if (changed) commitUndoCheckpoint(checkpoint);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startRotateObject = (e: React.PointerEvent, obj: CanvasObject) => {
    if (layoutLocked) return;
    e.stopPropagation();
    e.preventDefault();
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const tr = isSlidesSpace ? slideTransformRef.current : stageTransformRef.current;
    const zoom = tr.zoom || 1;
    const stageX = tr.x;
    const stageY = tr.y;
    const centerX = obj.x + (obj.width * (obj.scale || 1)) / 2;
    const centerY = obj.y + (obj.height * (obj.scale || 1)) / 2;
    const checkpoint = captureUndoCheckpoint();
    let changed = false;
    const batch = createRafBatcher<number>((deg) =>
      updateObject(activeSpace.id, obj.id, { rotation: deg })
    );

    const onMove = (ev: PointerEvent) => {
      changed = true;
      const worldX = (ev.clientX - rect.left - stageX) / zoom;
      const worldY = (ev.clientY - rect.top - stageY) / zoom;
      const rad = Math.atan2(worldY - centerY, worldX - centerX);
      let deg = Math.round((rad * 180) / Math.PI + 90);
      if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
      batch.push(deg);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      batch.flush();
      if (changed) commitUndoCheckpoint(checkpoint);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startMoveGroup = (e: React.PointerEvent) => {
    if (layoutLocked || selectedObjects.length === 0 || !selectionGroupBox) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();

    const checkpoint = captureUndoCheckpoint();
    const startX = e.clientX;
    const startY = e.clientY;
    const tr = isSlidesSpace ? slideTransformRef.current : stageTransformRef.current;
    const zoom = tr.zoom || 1;
    const vpRect = viewportRef.current?.getBoundingClientRect() || null;
    const origBox = { ...selectionGroupBox };
    const origItems = selectedObjects.map((o) => ({ id: o.id, x: o.x, y: o.y }));
    const alignTargets = getAlignmentTargets(
      new Set(selectedObjects.map((o) => o.id)),
      vpRect,
      tr
    );
    let moved = false;

    const batch = createRafBatcher<Array<{ id: string; patch: Partial<CanvasObject> }>>((updates) =>
      updateObjectsBatch(activeSpace.id, updates)
    );

    const onMove = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 4) moved = true;
      const rawDx = (ev.clientX - startX) / zoom;
      const rawDy = (ev.clientY - startY) / zoom;
      let targetX = snapValue(origBox.x + rawDx, activeSpace.snapToGrid, activeSpace.gridSize);
      let targetY = snapValue(origBox.y + rawDy, activeSpace.snapToGrid, activeSpace.gridSize);

      if (!ev.altKey && alignTargets.length > 0 && moved) {
        const snapped = computeAlignmentSnap(
          { x: targetX, y: targetY, width: origBox.width, height: origBox.height },
          alignTargets,
          7 / zoom
        );
        targetX = Math.round(snapped.x);
        targetY = Math.round(snapped.y);
        setAlignGuides(snapped.guides);
      } else {
        setAlignGuides([]);
      }

      let appliedDx = targetX - origBox.x;
      let appliedDy = targetY - origBox.y;

      if (isSlidesSpace && vpRect) {
        const minDx = Math.round((8 - tr.x) / zoom) - origBox.x;
        const maxDx =
          Math.max(
            minDx,
            Math.round((vpRect.width - 8 - tr.x) / zoom - origBox.width) - origBox.x
          );
        const minDy = Math.round((8 - tr.y) / zoom) - origBox.y;
        const maxDy =
          Math.max(
            minDy,
            Math.round((vpRect.height - 8 - tr.y) / zoom - origBox.height) - origBox.y
          );
        appliedDx = Math.max(minDx, Math.min(maxDx, appliedDx));
        appliedDy = Math.max(minDy, Math.min(maxDy, appliedDy));
      }

      batch.push(
        origItems.map((it) => ({
          id: it.id,
          patch: { x: Math.round(it.x + appliedDx), y: Math.round(it.y + appliedDy) },
        }))
      );
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      batch.flush();
      setAlignGuides([]);
      if (moved) commitUndoCheckpoint(checkpoint);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startScaleGroupCorner = (
    e: React.PointerEvent,
    corner: 'nw' | 'ne' | 'sw' | 'se'
  ) => {
    if (layoutLocked || selectedObjects.length === 0 || !selectionGroupBox) return;
    e.stopPropagation();
    e.preventDefault();
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const tr = isSlidesSpace ? slideTransformRef.current : stageTransformRef.current;
    const zoom = tr.zoom || 1;
    const stageX = tr.x;
    const stageY = tr.y;

    const anchorX =
      corner === 'nw' || corner === 'sw'
        ? selectionGroupBox.x + selectionGroupBox.width
        : selectionGroupBox.x;
    const anchorY =
      corner === 'nw' || corner === 'ne'
        ? selectionGroupBox.y + selectionGroupBox.height
        : selectionGroupBox.y;
    const dirX = corner === 'nw' || corner === 'sw' ? -selectionGroupBox.width : selectionGroupBox.width;
    const dirY = corner === 'nw' || corner === 'ne' ? -selectionGroupBox.height : selectionGroupBox.height;
    const baseDiag = Math.max(24, Math.hypot(selectionGroupBox.width, selectionGroupBox.height));

    const origItems = selectedObjects.map((o) => ({
      id: o.id,
      x: o.x,
      y: o.y,
      scale: o.scale || 1,
    }));
    const minRatio = Math.max(0.25, ...origItems.map((it) => 0.35 / it.scale));
    const maxRatio = Math.min(3.5, ...origItems.map((it) => 3.5 / it.scale));

    const checkpoint = captureUndoCheckpoint();
    let changed = false;
    const batch = createRafBatcher<Array<{ id: string; patch: Partial<CanvasObject> }>>((updates) =>
      updateObjectsBatch(activeSpace.id, updates)
    );

    const onMove = (ev: PointerEvent) => {
      changed = true;
      const worldX = (ev.clientX - rect.left - stageX) / zoom;
      const worldY = (ev.clientY - rect.top - stageY) / zoom;
      const proj = ((worldX - anchorX) * dirX + (worldY - anchorY) * dirY) / baseDiag;
      const ratio = Math.max(minRatio, Math.min(maxRatio, proj / baseDiag));

      batch.push(
        origItems.map((it) => ({
          id: it.id,
          patch: {
            scale: Number((it.scale * ratio).toFixed(3)),
            x: Math.round(anchorX + (it.x - anchorX) * ratio),
            y: Math.round(anchorY + (it.y - anchorY) * ratio),
          },
        }))
      );
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      batch.flush();
      if (changed) commitUndoCheckpoint(checkpoint);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Interactive (arrow) mode marquee area selection; paused automatically when layout is locked
  const startMarqueeSelection = (e: React.PointerEvent) => {
    if (canvasMode !== 'interact' || layoutLocked || spaceHeld) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement;
    const isEmptyBg =
      target === viewportRef.current ||
      target.classList.contains('ad-canvas-stage') ||
      target.classList.contains('ad-slide-slot-motion');
    if (!isEmptyBg) return;

    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.preventDefault();
    e.stopPropagation();

    setQuickArrangeId(null);
    setInspectorId(null);
    setRadialMenu(null);
    setSpaceMenuOpen(false);
    setFocusedWidgetId(null);

    const additive = e.shiftKey;
    const baseSelection = additive ? [...selectedIds] : [];
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const sx = startClientX - rect.left;
    const sy = startClientY - rect.top;
    let moved = false;

    const tr = isSlidesSpace ? slideTransformRef.current : stageTransformRef.current;
    const zoom = tr.zoom || 1;

    const computeMatchedIds = (box: AlignRect) => {
      const worldBox: AlignRect = {
        x: (box.x - tr.x) / zoom,
        y: (box.y - tr.y) / zoom,
        width: box.width / zoom,
        height: box.height / zoom,
      };
      return activeObjectsRef.current
        .filter((o) =>
          doesRectsIntersect(
            {
              x: o.x,
              y: o.y,
              width: o.width * (o.scale || 1),
              height: o.height * (o.scale || 1),
            },
            worldBox
          )
        )
        .map((o) => o.id);
    };

    const onMove = (ev: PointerEvent) => {
      const cx = ev.clientX - rect.left;
      const cy = ev.clientY - rect.top;
      if (!moved && Math.hypot(cx - sx, cy - sy) < 5) return;
      moved = true;
      const box: AlignRect = {
        x: Math.min(sx, cx),
        y: Math.min(sy, cy),
        width: Math.abs(cx - sx),
        height: Math.abs(cy - sy),
      };
      setMarqueeRect(box);
      const matched = computeMatchedIds(box);
      setSelectedIds(additive ? Array.from(new Set([...baseSelection, ...matched])) : matched);
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setMarqueeRect(null);

      if (!moved) {
        if (!additive) setSelectedIds([]);
        const hitLink = findExcalidrawLinkAt(ev.clientX, ev.clientY);
        if (hitLink) {
          launchTarget(normalizeExternalLink(hitLink));
        }
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const renderObjectBody = (obj: CanvasObject) => {
    const isInteractive = canvasMode === 'interact' && quickArrangeId !== obj.id;

    if (obj.kind === 'widget') {
      switch (obj.widgetKind) {
        case 'search':
          return (
            <SearchBarCore
              initialEngineId={obj.widgetConfig?.engineId}
              onEngineChange={(engineId) =>
                updateObject(activeSpace.id, obj.id, {
                  widgetConfig: { ...obj.widgetConfig, engineId },
                })
              }
            />
          );
        case 'landscape-clock':
          return <LandscapeClockWidget obj={obj} interactive={isInteractive} />;
        case 'analog-clock':
          return <AnalogClockWidget obj={obj} />;
        case 'digital-timer':
          return <DigitalTimerWidget obj={obj} />;
        case 'pomodoro':
          return <PomodoroWidget obj={obj} />;
        case 'countdown':
          return <CountdownWidget obj={obj} />;
        case 'calendar':
          return <CalendarWidget />;
        case 'streak-tracker':
          return <StreakTrackerWidget obj={obj} />;
        case 'weather':
          return <WeatherWidget obj={obj} />;
        case 'note':
          return <NoteWidget obj={obj} />;
        case 'image-slideshow':
          return <ImageSlideshowWidget obj={obj} />;
        case 'photo-widget':
          return <PhotoWidget obj={obj} />;
        case 'video-widget':
          return <VideoWidget obj={obj} />;
        case 'music-widget':
          return <MusicWidget obj={obj} />;
        case 'web-embed':
          return <WebEmbedWidget obj={obj} />;
        case 'web-launcher':
          return <WebLauncherWidget obj={obj} />;
        case 'browser-bookmarks':
          return <BrowserBookmarksWidget obj={obj} />;
        case 'file-launcher':
          return <FileLauncherWidget obj={obj} />;
        case 'folder-palette':
          return <FolderPaletteWidget obj={obj} />;
        default:
          return <div className="ad-widget-card">{obj.title || 'Widget'}</div>;
      }
    }

    if (obj.kind === 'text') return <TextCanvasObject obj={obj} interactive={isInteractive} />;
    if (obj.kind === 'photo') return <PhotoCanvasObject obj={obj} />;
    if (obj.kind === 'gif') return <GifCanvasObject obj={obj} />;
    if (obj.kind === 'emoji') return <EmojiCanvasObject obj={obj} />;
    if (obj.kind === 'video') return <VideoCanvasObject obj={obj} />;
    if (obj.kind === 'music') return <MusicCanvasObject obj={obj} />;

    // Shortcut tile: link, file, folder, system-shortcut
    return (
      <button
        type="button"
        className="ad-canvas-shortcut-tile"
        onClick={() => {
          if (isInteractive && obj.target) launchTarget(obj.target);
        }}
        title={obj.target || obj.title}
      >
        <div className="ad-canvas-shortcut-icon">
          <SmartIcon
            kind={obj.kind}
            title={obj.title}
            target={obj.target}
            customIconUrl={obj.customIconUrl}
            size={44}
          />
        </div>
        <span className="ad-canvas-shortcut-label">{obj.title || obj.kind}</span>
      </button>
    );
  };

  const dotStep = Math.max(
    12,
    (activeSpace.gridSize || 24) * (isSlidesSpace ? slideTransform.zoom : stageTransform.zoom || 1)
  );

  return (
    <div
      ref={viewportRef}
      className={`ad-space-viewport mode-${spaceHeld ? 'pan' : canvasMode} theme-${activeSpace.background.mode} ${
        hoveredExcalidrawLink ? 'is-hovering-link' : ''
      }`}
      style={{
        backgroundColor: preset.canvasBg,
        color: preset.textColor,
        backgroundImage: wallpaperUrl ? `url("${wallpaperUrl}")` : undefined,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
      onMouseDown={handleCanvasMouseDown}
      onPointerDown={startMarqueeSelection}
      onMouseMove={(e) => {
        if (canvasMode !== 'interact' || spaceHeld) {
          if (hoveredExcalidrawLink) setHoveredExcalidrawLink(null);
          return;
        }
        const target = e.target as HTMLElement;
        if (
          target.closest('.ad-canvas-object') ||
          target.closest('.ad-canvas-dock') ||
          target.closest('.ad-toolbox-toggle') ||
          target.closest('.ad-inspector-anchor')
        ) {
          if (hoveredExcalidrawLink) setHoveredExcalidrawLink(null);
          return;
        }
        const hit = findExcalidrawLinkAt(e.clientX, e.clientY);
        if (hit) {
          setHoveredExcalidrawLink({ link: hit, x: e.clientX, y: e.clientY });
        } else if (hoveredExcalidrawLink) {
          setHoveredExcalidrawLink(null);
        }
      }}
      onContextMenu={(e) => {
        // Prioritize Excalidraw's native context menu when Draw mode is active
        if (canvasMode === 'draw') return;
        const target = e.target as HTMLElement;
        if (target.closest('.ad-canvas-object')) return;
        e.preventDefault();
        e.stopPropagation();
        setSelectedId(null);
        setRadialMenu({ kind: 'canvas', x: e.clientX, y: e.clientY });
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleCanvasDrop}
    >
      {/* Independent Canvas Dots Layer */}
      {activeSpace.showDots && (
        <div
          className="ad-canvas-dots"
          style={{
            backgroundImage: `radial-gradient(${preset.dotColor} 1.35px, transparent 1.35px)`,
            backgroundSize: `${dotStep}px ${dotStep}px`,
            backgroundPosition: isSlidesSpace
              ? `${slideTransform.x}px ${slideTransform.y}px`
              : `${stageTransform.x}px ${stageTransform.y}px`,
          }}
        />
      )}

      {/* Full Excalidraw Drawing & Diagramming Layer (lazy-loaded on demand or when Space has drawings) */}
      {(canvasMode === 'draw' || activeExcalidrawElements.some((el) => el && !el.isDeleted)) && (
        <div
          key={`excal-wrap-${isSlidesSpace ? `${activeSpace.id}-${activeSlide?.id || activeSlideIndex}` : 'inf'}`}
          className={`ad-excalidraw-layer ${canvasMode === 'draw' ? 'is-draw-active' : 'is-draw-passive'} ${
            drawPanelOpen ? 'is-draw-panel-open' : ''
          } ${isSlidesSpace ? 'is-static-slides' : ''} ${toolboxOpen ? 'is-toolbox-open' : ''} ${
            isDrawCompact ? 'is-draw-compact' : ''
          } ${isSlidesSpace && slotSlideDir ? `ad-slot-enter-${slotSlideDir}` : ''}`}
        >
          <Suspense fallback={null}>
            <ExcalidrawLayer
              instanceKey={`${activeSpace.id}-${activeSlide?.id || 'inf'}`}
              onApi={(api) => {
                excalidrawApiRef.current = api;
              }}
              theme={activeSpace.background.mode}
              viewModeEnabled={canvasMode !== 'draw'}
              gridModeEnabled={activeSpace.snapToGrid}
              initialElements={
                (isSlidesSpace ? activeSlide?.excalidrawElements : activeSpace.excalidrawElements) || []
              }
              initialFiles={
                (isSlidesSpace ? activeSlide?.excalidrawFiles : activeSpace.excalidrawFiles) || {}
              }
              scrollX={
                isSlidesSpace
                  ? slideTransformRef.current.x / (slideTransformRef.current.zoom || 1)
                  : (activeSpace.camera?.x || 0) / (activeSpace.camera?.zoom || 1)
              }
              scrollY={
                isSlidesSpace
                  ? slideTransformRef.current.y / (slideTransformRef.current.zoom || 1)
                  : (activeSpace.camera?.y || 0) / (activeSpace.camera?.zoom || 1)
              }
              zoom={
                isSlidesSpace ? slideTransformRef.current.zoom : activeSpace.camera?.zoom || 1
              }
              onChange={handleExcalidrawChange}
            />
          </Suspense>
        </div>
      )}

      {/* Top-left: small workspace name, Space switcher & Toolbox beside canvas name */}
      <div className="ad-corner-top-left" onMouseDown={(e) => e.stopPropagation()}>
        <div className="ad-corner-top-left-row">
          <button
            type="button"
            className="ad-space-name-pill"
            onClick={() => {
              setSpaceMenuOpen((v) => !v);
              setToolboxOpen(false);
            }}
            title="Switch Space"
          >
            <span>{activeSpace.icon}</span>
            <span>{activeSpace.name}</span>
            {isSlidesSpace && (
              <span className="ad-slide-pill-badge">
                Slot {activeSlideIndex + 1}/{slidesList.length}
              </span>
            )}
          </button>
          <button
            type="button"
            className={`ad-toolbox-toggle ${toolboxOpen ? 'active' : ''}`}
            onClick={() => {
              setToolboxOpen((v) => !v);
              setSpaceMenuOpen(false);
            }}
            onMouseDown={(e) => e.stopPropagation()}
            data-tooltip={toolboxOpen ? 'Close toolbox' : 'Toolbox'}
            aria-label={toolboxOpen ? 'Close toolbox' : 'Open toolbox'}
            aria-expanded={toolboxOpen}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
              <rect x="2" y="6" width="20" height="14" rx="2" />
              <path d="M2 12h20" />
              <path d="M10 12v2h4v-2" />
            </svg>
          </button>
        </div>

        {/* Collapsible Horizontal Icon Dock anchored under Space Name & Toolbox */}
        <div className="ad-dock-stage-layer" onMouseDown={(e) => e.stopPropagation()}>
          <div
            className={`ad-canvas-dock is-horizontal-icons ${toolboxOpen ? 'is-open' : ''}`}
            aria-hidden={!toolboxOpen}
          >
            <div className="ad-dock-group">
              <button
                type="button"
                className={`ad-dock-btn is-icon ${canvasMode === 'interact' ? 'active' : ''}`}
                onClick={() => {
                  setCanvasMode('interact');
                  setQuickArrangeId(null);
                }}
                data-tooltip="Interact"
                aria-label="Interact"
              >
                <MousePointer size={15} />
              </button>
              <button
                type="button"
                className={`ad-dock-btn is-icon ${canvasMode === 'arrange' && !layoutLocked ? 'active' : ''}`}
                disabled={layoutLocked}
                onClick={() => {
                  if (layoutLocked) return;
                  setCanvasMode('arrange');
                }}
                data-tooltip={layoutLocked ? 'Arrange (locked)' : 'Arrange'}
                aria-label="Arrange"
              >
                <Move size={15} />
              </button>
              <button
                type="button"
                className={`ad-dock-btn is-icon ${layoutLocked ? 'active is-lock-active' : ''}`}
                onClick={toggleLayoutLock}
                data-tooltip={layoutLocked ? 'Unlock drag & arrange' : 'Lock drag & arrange'}
                aria-label={layoutLocked ? 'Unlock drag and arrange' : 'Lock drag and arrange'}
                aria-pressed={layoutLocked}
              >
                {layoutLocked ? <Lock size={15} /> : <Unlock size={15} />}
              </button>
              <button
                type="button"
                className="ad-dock-icon-btn"
                disabled={!canUndo}
                onClick={undoCanvasAction}
                data-tooltip="Undo (Ctrl+Z)"
                aria-label="Undo"
              >
                <Undo2 size={14} />
              </button>
              <button
                type="button"
                className="ad-dock-icon-btn"
                disabled={!canRedo}
                onClick={redoCanvasAction}
                data-tooltip="Redo (Ctrl+Y)"
                aria-label="Redo"
              >
                <Redo2 size={14} />
              </button>
            </div>

            <div className="ad-dock-divider" />

            {isSlidesSpace ? (
              <div className="ad-dock-group">
                <button
                  type="button"
                  className="ad-dock-icon-btn"
                  disabled={activeSlideIndex <= 0}
                  onClick={() => setActiveSlideIndex(activeSpace.id, activeSlideIndex - 1)}
                  data-tooltip="Previous slot"
                  aria-label="Previous slot"
                >
                  <ChevronLeft size={15} />
                </button>
                <span className="ad-dock-zoom-readout" style={{ cursor: 'default' }}>
                  {activeSlideIndex + 1} / {slidesList.length}
                </span>
                <button
                  type="button"
                  className="ad-dock-icon-btn"
                  disabled={activeSlideIndex >= slidesList.length - 1}
                  onClick={() => setActiveSlideIndex(activeSpace.id, activeSlideIndex + 1)}
                  data-tooltip="Next slot"
                  aria-label="Next slot"
                >
                  <ChevronRight size={15} />
                </button>
                <button
                  type="button"
                  className="ad-dock-icon-btn"
                  onClick={() => addSlide(activeSpace.id)}
                  data-tooltip="New slot"
                  aria-label="New slot"
                >
                  <Plus size={14} />
                </button>
                <button
                  type="button"
                  className="ad-dock-icon-btn"
                  disabled={slidesList.length <= 1}
                  onClick={() => setConfirmDeleteSlotIdx(activeSlideIndex)}
                  data-tooltip="Delete slot"
                  aria-label="Delete slot"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ) : (
              <div className="ad-dock-group">
                <button
                  type="button"
                  className="ad-dock-icon-btn"
                  onClick={() => zoomAroundCenter(0.88)}
                  data-tooltip="Zoom out"
                  aria-label="Zoom out"
                >
                  <Minus size={14} />
                </button>
                <button
                  type="button"
                  className="ad-dock-zoom-readout"
                  onClick={() => syncCamera({ x: 0, y: 0, zoom: 1 })}
                  data-tooltip="Reset 100%"
                  aria-label="Reset zoom"
                >
                  {Math.round((stageTransform.zoom || 1) * 100)}%
                </button>
                <button
                  type="button"
                  className="ad-dock-icon-btn"
                  onClick={() => zoomAroundCenter(1.14)}
                  data-tooltip="Zoom in"
                  aria-label="Zoom in"
                >
                  <Plus size={14} />
                </button>
                <button
                  type="button"
                  className="ad-dock-icon-btn"
                  onClick={handleFitToContent}
                  data-tooltip="Fit to content"
                  aria-label="Fit to content"
                >
                  <Maximize2 size={14} />
                </button>
              </div>
            )}
          </div>
        </div>

        {spaceMenuOpen && (
          <div className="ad-space-quick-menu">
            {state.spaces.map((sp) => (
              <button
                key={sp.id}
                type="button"
                className={sp.id === activeSpace.id ? 'active' : ''}
                onClick={() => {
                  setActiveSpace(sp.id);
                  setSpaceMenuOpen(false);
                }}
              >
                <span>{sp.icon}</span>
                <span>{sp.name}</span>
                {sp.canvasType === 'slides' && (
                  <span className="ad-space-type-mini">{sp.slides?.length || 1}s</span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Top-right: Emojis & GIFs, Draw, Widgets, Theme (clean outline icons) */}
      <div className="ad-corner-top-right" onMouseDown={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="ad-corner-icon-btn"
          onClick={() => setEmojiModalOpen(true)}
          title="Emojis & GIFs"
          aria-label="Emojis & GIFs"
        >
          <Smile size={16} />
        </button>
        <button
          type="button"
          className={`ad-corner-icon-btn ${canvasMode === 'draw' ? 'active' : ''}`}
          onClick={() => {
            if (canvasMode === 'draw') {
              setCanvasMode('interact');
            } else {
              setCanvasMode('draw');
              setQuickArrangeId(null);
              setInspectorId(null);
            }
          }}
          title={canvasMode === 'draw' ? 'Exit Draw mode' : 'Draw'}
          aria-label="Draw"
          aria-pressed={canvasMode === 'draw'}
        >
          <Feather size={15} />
        </button>
        <button
          type="button"
          className="ad-corner-icon-btn"
          onClick={() => setAddModalOpen(true)}
          title="Add Widgets"
          aria-label="Add Widgets"
        >
          <LayoutGrid size={16} />
        </button>
        <button
          type="button"
          className="ad-corner-icon-btn"
          onClick={() => setSettingsModalOpen(true)}
          title="Theme & Background"
          aria-label="Theme & Background"
        >
          <Palette size={16} />
        </button>
        <button
          type="button"
          className="ad-corner-icon-btn"
          onClick={() => setShareModalOpen(true)}
          title="Share & Export Space"
          aria-label="Share or export Space"
        >
          <Share2 size={16} />
        </button>
      </div>

      {/* Draw-mode Stroke/Style Properties Hamburger Toggle */}
      {canvasMode === 'draw' && (
        <button
          type="button"
          className={`ad-corner-icon-btn ad-draw-ham-btn ${drawPanelOpen ? 'active' : ''}`}
          onClick={() => setDrawPanelOpen((v) => !v)}
          onMouseDown={(e) => e.stopPropagation()}
          title={drawPanelOpen ? 'Hide stroke & style panel' : 'Show stroke & style panel'}
          aria-label="Draw styles menu"
          aria-pressed={drawPanelOpen}
        >
          <Menu size={16} />
        </button>
      )}

      {/* Transformed Infinite Canvas Widgets Layer (scales responsively with viewport on both Canvas & Slides) */}
      <div
        key={`stage-${isSlidesSpace ? `${activeSpace.id}-${activeSlide?.id || activeSlideIndex}` : 'inf'}`}
        className={`ad-canvas-stage ${canvasMode === 'draw' ? 'is-draw-passthrough' : ''} ${
          isSlidesSpace ? 'is-static-slide-stage' : ''
        }`}
        style={
          isSlidesSpace
            ? slideTransform.x !== 0 || slideTransform.y !== 0 || slideTransform.zoom !== 1
              ? {
                  transform: `translate(${slideTransform.x}px, ${slideTransform.y}px) scale(${slideTransform.zoom})`,
                  transformOrigin: '0 0',
                  width: `${100 / slideTransform.zoom}%`,
                  height: `${100 / slideTransform.zoom}%`,
                }
              : undefined
            : {
                transform: `translate(${stageTransform.x}px, ${stageTransform.y}px) scale(${stageTransform.zoom || 1})`,
                transformOrigin: '0 0',
              }
        }
      >
        <div
          className={
            isSlidesSpace && slotSlideDir
              ? `ad-slide-slot-motion ad-slot-enter-${slotSlideDir}`
              : 'ad-slide-slot-motion'
          }
          onAnimationEnd={() => {
            if (slotSlideDir) setSlotSlideDir(null);
          }}
        >
        {activeObjects.map((obj) => {
          const scale = obj.scale || 1;
          const scaledW = obj.width * scale;
          const scaledH = obj.height * scale;
          const isSelectedMember = selectedIds.includes(obj.id);
          const isArrangingThis =
            !layoutLocked &&
            (quickArrangeId === obj.id ||
              inspectorId === obj.id ||
              (selectedIds.length === 1 && isSelectedMember && canvasMode === 'arrange'));
          const isHighlighted = highlightedObjectId === obj.id;

          return (
            <div
              key={obj.id}
              data-object-id={obj.id}
              className={`ad-canvas-object ${isArrangingThis ? 'is-selected' : ''} ${
                isSelectedMember && selectedIds.length > 1 ? 'is-lasso-member' : ''
              } ${isHighlighted ? 'is-highlighted' : ''}`}
              style={{
                left: obj.x,
                top: obj.y,
                width: scaledW,
                height: scaledH,
                transform: `rotate(${obj.rotation || 0}deg)`,
                transformOrigin: 'center center',
                opacity: obj.opacity ?? 1,
                zIndex:
                  inspectorId === obj.id || focusedWidgetId === obj.id
                    ? Math.max(500, obj.zIndex || 1)
                    : obj.zIndex || 1,
                touchAction: isArrangingThis ? 'none' : undefined,
              }}
              onPointerDownCapture={() => setFocusedWidgetId(obj.id)}
              onPointerDown={(e) => {
                if (canvasMode === 'draw') return;
                if (e.pointerType === 'mouse' && e.button !== 0) return;

                const el = e.target as HTMLElement;
                if (
                  el.closest('.ad-inspector-anchor') ||
                  el.closest('.ad-rotate-handle') ||
                  el.closest('.ad-corner-handle') ||
                  el.closest('.ad-edge-handle')
                ) {
                  return;
                }

                if (layoutLocked) {
                  lastTapRef.current = null;
                  e.stopPropagation();
                  return;
                }

                if (canvasMode === 'arrange' || quickArrangeId === obj.id) {
                  startMoveObject(e, obj, true);
                  return;
                }

                if (
                  ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A', 'LABEL'].includes(el.tagName) ||
                  el.isContentEditable ||
                  Boolean(el.closest('button, a, label, [role="button"], .ProseMirror, [data-dblclick-action="true"]'))
                ) {
                  lastTapRef.current = null;
                  e.stopPropagation();
                  return;
                }

                const now = performance.now();
                const prev = lastTapRef.current;
                if (
                  prev &&
                  prev.id === obj.id &&
                  prev.upTime > 0 &&
                  now - prev.upTime < 450 &&
                  Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 36
                ) {
                  // Double-tap-and-hold: activate arrange handles and drag immediately
                  lastTapRef.current = null;
                  setSelectedId(obj.id);
                  setQuickArrangeId(obj.id);
                  startMoveObject(e, obj, true);
                  return;
                }

                setSelectedId(obj.id);
                e.stopPropagation();
                const startX = e.clientX;
                const startY = e.clientY;
                lastTapRef.current = { id: obj.id, downTime: now, upTime: 0, x: startX, y: startY };

                const handleTapUp = (upEv: PointerEvent) => {
                  window.removeEventListener('pointerup', handleTapUp);
                  window.removeEventListener('pointercancel', handleTapUp);
                  if (
                    lastTapRef.current &&
                    lastTapRef.current.id === obj.id &&
                    Math.hypot(upEv.clientX - startX, upEv.clientY - startY) < 16
                  ) {
                    lastTapRef.current = {
                      ...lastTapRef.current,
                      upTime: performance.now(),
                    };
                  } else if (lastTapRef.current?.id === obj.id) {
                    lastTapRef.current = null;
                  }
                };
                window.addEventListener('pointerup', handleTapUp);
                window.addEventListener('pointercancel', handleTapUp);
              }}
              onMouseDown={(e) => {
                if (canvasMode === 'draw') return;
                if (e.button === 0) e.stopPropagation();
              }}
              onClickCapture={(e) => {
                if (suppressClickObjectRef.current === obj.id) {
                  suppressClickObjectRef.current = null;
                  e.preventDefault();
                  e.stopPropagation();
                }
              }}
              onDragStart={(e) => {
                if (canvasMode === 'arrange' || quickArrangeId === obj.id) {
                  e.preventDefault();
                }
              }}
              onContextMenu={(e) => {
                if (canvasMode === 'draw') return;
                e.preventDefault();
                e.stopPropagation();
                setSelectedId(obj.id);
                setRadialMenu({ kind: 'object', obj, x: e.clientX, y: e.clientY });
              }}
            >
              {/* Scaled inner content */}
              <div
                className={`ad-object-inner ${
                  canvasMode === 'arrange' || quickArrangeId === obj.id ? 'is-arrange-shield' : ''
                }`}
                style={{
                  width: obj.width,
                  height: obj.height,
                  transform: `scale(${scale})`,
                  transformOrigin: 'top left',
                }}
              >
                {renderObjectBody(obj)}
              </div>

              {/* Arrangement & Edit Handles (Corners scale whole object; Right & Bottom edges expand inner space; Top handle rotates) */}
              {isArrangingThis && (
                <>
                  <div className="ad-rotate-stem" onPointerDown={(e) => startRotateObject(e, obj)} />
                  <button
                    type="button"
                    className="ad-rotate-handle"
                    onPointerDown={(e) => startRotateObject(e, obj)}
                    title="Drag to rotate around center (Shift snaps 15°)"
                  >
                    <RotateCw size={12} />
                  </button>
                  {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                    <div
                      key={corner}
                      className={`ad-corner-handle corner-${corner}`}
                      onPointerDown={(e) => startScaleCorner(e, obj, corner)}
                      title="Drag corner to scale whole object"
                    />
                  ))}
                  {/* Inner Space Expand Handles */}
                  <div
                    className="ad-edge-handle edge-right"
                    onPointerDown={(e) => startExpandEdge(e, obj, 'right')}
                    title="Drag edge to expand inner width"
                  />
                  <div
                    className="ad-edge-handle edge-bottom"
                    onPointerDown={(e) => startExpandEdge(e, obj, 'bottom')}
                    title="Drag edge to expand inner height"
                  />
                </>
              )}
            </div>
          );
        })}

        {/* Multi-Selection Group Bounding Box & Corner Resize + Actions Bar */}
        {selectionGroupBox && selectedObjects.length > 1 && (
          <div
            className={`ad-lasso-group-box ${layoutLocked ? 'is-locked' : ''}`}
            style={{
              left: selectionGroupBox.x,
              top: selectionGroupBox.y,
              width: selectionGroupBox.width,
              height: selectionGroupBox.height,
            }}
            onPointerDown={(e) => {
              if (!layoutLocked) startMoveGroup(e);
              else e.stopPropagation();
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div
              className="ad-lasso-group-bar"
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <span className="ad-lasso-count">{selectedObjects.length} selected</span>
              {!layoutLocked && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const created = duplicateObjects(activeSpace.id, selectedIds);
                      if (created.length > 0) setSelectedIds(created.map((c) => c.id));
                    }}
                    title="Duplicate selected (Ctrl+D)"
                    aria-label="Duplicate selected"
                  >
                    <Copy size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => bringForwardMany(activeSpace.id, selectedIds)}
                    title="Bring forward (Ctrl+])"
                    aria-label="Bring selected forward"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => sendBackwardMany(activeSpace.id, selectedIds)}
                    title="Send backward (Ctrl+[)"
                    aria-label="Send selected backward"
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => {
                      deleteObjects(activeSpace.id, selectedIds);
                      setSelectedIds([]);
                    }}
                    title="Delete selected (Del)"
                    aria-label="Delete selected"
                  >
                    <Trash2 size={13} />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                title="Clear selection (Esc)"
                aria-label="Clear selection"
              >
                <X size={13} />
              </button>
            </div>

            {!layoutLocked && (
              <>
                <div
                  className="ad-corner-handle corner-nw"
                  onPointerDown={(e) => startScaleGroupCorner(e, 'nw')}
                  title="Drag to resize group"
                />
                <div
                  className="ad-corner-handle corner-ne"
                  onPointerDown={(e) => startScaleGroupCorner(e, 'ne')}
                  title="Drag to resize group"
                />
                <div
                  className="ad-corner-handle corner-sw"
                  onPointerDown={(e) => startScaleGroupCorner(e, 'sw')}
                  title="Drag to resize group"
                />
                <div
                  className="ad-corner-handle corner-se"
                  onPointerDown={(e) => startScaleGroupCorner(e, 'se')}
                  title="Drag to resize group"
                />
              </>
            )}
          </div>
        )}
        {/* Smart Alignment Snap Guide Lines */}
        {alignGuides.length > 0 && (
          <div className="ad-align-guides-layer" aria-hidden="true">
            {alignGuides.map((g, idx) =>
              g.axis === 'x' ? (
                <div
                  key={`gx-${idx}-${g.coord}`}
                  className="ad-align-guide is-vertical"
                  style={{
                    left: g.coord,
                    top: g.start,
                    height: Math.max(24, g.end - g.start),
                  }}
                />
              ) : (
                <div
                  key={`gy-${idx}-${g.coord}`}
                  className="ad-align-guide is-horizontal"
                  style={{
                    top: g.coord,
                    left: g.start,
                    width: Math.max(24, g.end - g.start),
                  }}
                />
              )
            )}
          </div>
        )}
        </div>
      </div>

      {/* Live Arrow Marquee Area Selection Box */}
      {marqueeRect && marqueeRect.width > 1 && marqueeRect.height > 1 && (
        <div
          className="ad-marquee-box"
          style={{
            left: marqueeRect.x,
            top: marqueeRect.y,
            width: marqueeRect.width,
            height: marqueeRect.height,
          }}
          aria-hidden="true"
        />
      )}

      {/* Viewport-aware Edit Controls Popover (clamped cleanly inside screen edges) */}
      {inspectorObj && (
        <div
          ref={inspectorAnchorRef}
          className="ad-inspector-anchor"
          style={
            {
              left: inspectorCoords.left,
              top: inspectorCoords.top,
              '--ad-inspector-max-h': `${inspectorCoords.maxHeight}px`,
            } as React.CSSProperties
          }
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <Suspense fallback={null}>
            <ObjectInspectorPanel
              obj={inspectorObj}
              onClose={() => setInspectorId(null)}
            />
          </Suspense>
        </div>
      )}

      {/* Floating link badge when hovering an Excalidraw link in Interact mode */}
      {hoveredExcalidrawLink && (
        <div
          className="ad-draw-link-tooltip"
          style={{
            left: hoveredExcalidrawLink.x + 14,
            top: hoveredExcalidrawLink.y + 14,
          }}
        >
          <ExternalLink size={12} />
          <span>{hoveredExcalidrawLink.link}</span>
        </div>
      )}

      {/* Pagination Dots Indicator (Slots Canvas only) */}
      {isSlidesSpace && (
        <div
          className="ad-slot-dots-bar"
          onMouseDown={(e) => e.stopPropagation()}
          role="tablist"
          aria-label="Workspace slots"
        >
          <span
            className="ad-slot-dot-slider"
            style={{ transform: `translate(${activeSlideIndex * 15}px, -50%)` }}
            aria-hidden="true"
          />
          {slidesList.map((sl, idx) => {
            const active = idx === activeSlideIndex;
            return (
              <button
                key={sl.id}
                type="button"
                className={`ad-slot-dot ${active ? 'active' : ''}`}
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSlideIndex(activeSpace.id, idx)}
                title={`${sl.title} (${sl.objects.length} items)`}
                aria-label={`Slot ${idx + 1}: ${sl.title}`}
              />
            );
          })}
        </div>
      )}

      {/* Toolbox and horizontal dock moved next to Space name pill */}

      {/* Right-click Radial Menu (Object or Empty Canvas) */}
      {radialMenu && (
        <RadialContextMenu
          x={radialMenu.x}
          y={radialMenu.y}
          title={
            radialMenu.kind === 'object'
              ? radialMenu.obj.title || radialMenu.obj.widgetKind || radialMenu.obj.kind
              : activeSpace.name
          }
          actions={
            radialMenu.kind === 'object'
              ? ([
                  {
                    id: 'edit',
                    label: 'Edit options',
                    Icon: Pencil,
                    onSelect: () => {
                      setSelectedId(radialMenu.obj.id);
                      setInspectorId(radialMenu.obj.id);
                    },
                  },
                  layoutLocked
                    ? {
                        id: 'unlock-layout',
                        label: 'Unlock drag & arrange',
                        Icon: Unlock,
                        onSelect: toggleLayoutLock,
                      }
                    : {
                        id: 'arrange',
                        label: 'Drag & resize',
                        Icon: Move,
                        onSelect: () => {
                          setSelectedId(radialMenu.obj.id);
                          setQuickArrangeId(radialMenu.obj.id);
                        },
                      },
                  {
                    id: 'forward',
                    label: 'Bring forward',
                    Icon: ArrowUp,
                    onSelect: () => bringForward(activeSpace.id, radialMenu.obj.id),
                  },
                  {
                    id: 'duplicate',
                    label: 'Duplicate',
                    Icon: Copy,
                    onSelect: () => {
                      const dup = duplicateObject(activeSpace.id, radialMenu.obj.id);
                      if (dup) setSelectedId(dup.id);
                    },
                  },
                  {
                    id: 'delete',
                    label: 'Delete',
                    Icon: Trash2,
                    danger: true,
                    onSelect: () => deleteObject(activeSpace.id, radialMenu.obj.id),
                  },
                  {
                    id: 'backward',
                    label: 'Send backward',
                    Icon: ArrowDown,
                    onSelect: () => sendBackward(activeSpace.id, radialMenu.obj.id),
                  },
                  radialMenu.obj.target
                    ? {
                        id: 'open',
                        label: 'Open shortcut',
                        Icon: ExternalLink,
                        onSelect: () => launchTarget(radialMenu.obj.target!),
                      }
                    : {
                        id: 'reset',
                        label: 'Reset zoom & angle',
                        Icon: RotateCcw,
                        onSelect: () =>
                          updateObject(activeSpace.id, radialMenu.obj.id, {
                            rotation: 0,
                            scale: 1,
                          }),
                      },
                ] satisfies RadialMenuAction[])
              : ([
                  {
                    id: 'add-widget',
                    label: 'Add widget',
                    Icon: LayoutGrid,
                    onSelect: () => setAddModalOpen(true),
                  },
                  {
                    id: 'draw',
                    label: canvasMode === 'draw' ? 'Interact mode' : 'Draw on Space',
                    Icon: canvasMode === 'draw' ? MousePointer : Feather,
                    active: canvasMode === 'draw',
                    onSelect: () =>
                      setCanvasMode(canvasMode === 'draw' ? 'interact' : 'draw'),
                  },
                  {
                    id: 'add-text',
                    label: 'Add text',
                    Icon: Type,
                    onSelect: () => {
                      const rect = viewportRef.current?.getBoundingClientRect();
                      const wx = rect
                        ? Math.round((radialMenu.x - rect.left - stageTransform.x) / (stageTransform.zoom || 1))
                        : 240;
                      const wy = rect
                        ? Math.round((radialMenu.y - rect.top - stageTransform.y) / (stageTransform.zoom || 1))
                        : 200;
                      addObjectToActiveSpace({
                        kind: 'text',
                        x: wx,
                        y: wy,
                        width: 240,
                        height: 100,
                        scale: 1,
                        rotation: 0,
                        opacity: 1,
                        title: 'Text',
                        textStyle: {
                          variant: 'plain',
                          fontFamily: 'DM Sans',
                          color: activeSpace.background.mode === 'dark' ? '#f3f4f6' : '#1f1d1b',
                          fontSize: 22,
                          align: 'left',
                          content: 'Write something...',
                        },
                      });
                    },
                  },
                  {
                    id: 'emoji',
                    label: 'Emoji & GIFs',
                    Icon: Smile,
                    onSelect: () => setEmojiModalOpen(true),
                  },
                  isSlidesSpace
                    ? {
                        id: 'new-slide',
                        label: 'Add new slot',
                        Icon: Plus,
                        onSelect: () => addSlide(activeSpace.id),
                      }
                    : {
                        id: 'fit',
                        label: 'Fit to content',
                        Icon: Maximize2,
                        onSelect: handleFitToContent,
                      },
                  {
                    id: 'dots',
                    label: activeSpace.showDots ? 'Hide grid dots' : 'Show grid dots',
                    Icon: Grid3x3,
                    active: activeSpace.showDots,
                    onSelect: () =>
                      updateSpace(activeSpace.id, (s) => ({ ...s, showDots: !s.showDots })),
                  },
                  {
                    id: 'settings',
                    label: 'Theme & background',
                    Icon: Palette,
                    onSelect: () => setSettingsModalOpen(true),
                  },
                  {
                    id: 'share-export',
                    label: 'Share & export',
                    Icon: Share2,
                    onSelect: () => setShareModalOpen(true),
                  },
                ] satisfies RadialMenuAction[])
          }
          onClose={() => setRadialMenu(null)}
        />
      )}

      {addModalOpen && (
        <Suspense fallback={null}>
          <AddWidgetsModal
            open={addModalOpen}
            onClose={() => setAddModalOpen(false)}
          />
        </Suspense>
      )}
      {emojiModalOpen && (
        <Suspense fallback={null}>
          <EmojiGifPickerModal open={emojiModalOpen} onClose={() => setEmojiModalOpen(false)} />
        </Suspense>
      )}
      {settingsModalOpen && (
        <Suspense fallback={null}>
          <SpaceSettingsModal open={settingsModalOpen} onClose={() => setSettingsModalOpen(false)} />
        </Suspense>
      )}
      {shareModalOpen && (
        <Suspense fallback={null}>
          <SpaceShareModal
            open={shareModalOpen}
            onClose={() => setShareModalOpen(false)}
            getViewportEl={() => viewportRef.current}
          />
        </Suspense>
      )}

      {/* Preload progress bar shown until GIFs / animated emojis / files finish loading */}
      {loadingAssets.length > 0 && (
        <div className="ad-space-loading-stack" role="status" aria-live="polite">
          {loadingAssets.map((task) => (
            <div key={task.id} className="ad-space-loading-card">
              <div className="ad-space-loading-meta">
                <span className="ad-truncate">{task.label}</span>
                <span className="ad-space-loading-pct">{task.progress}%</span>
              </div>
              <div className="ad-space-loading-track">
                <div
                  className={`ad-space-loading-fill ${task.indeterminate ? 'is-indeterminate' : ''}`}
                  style={{ width: `${Math.max(8, task.progress)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Delete Slot Warning Confirmation Dialog */}
      {isSlidesSpace && confirmDeleteSlotIdx !== null && slidesList[confirmDeleteSlotIdx] && (
        <div
          className="ad-modal-backdrop"
          onMouseDown={() => setConfirmDeleteSlotIdx(null)}
        >
          <div
            className="ad-modal-panel ad-confirm-slot-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="ad-delete-slot-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="ad-modal-header">
              <div className="ad-confirm-slot-head">
                <span className="ad-confirm-warn-icon">
                  <AlertTriangle size={18} />
                </span>
                <div>
                  <h3 id="ad-delete-slot-title">
                    Delete Slot {confirmDeleteSlotIdx + 1}?
                  </h3>
                  <p className="ad-modal-sub">
                    &ldquo;{slidesList[confirmDeleteSlotIdx].title}&rdquo; has{' '}
                    {slidesList[confirmDeleteSlotIdx].objects.length} widget
                    {slidesList[confirmDeleteSlotIdx].objects.length === 1 ? '' : 's'}. Deleting
                    this slot permanently removes all items and drawings inside it.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="ad-icon-ghost-btn"
                onClick={() => setConfirmDeleteSlotIdx(null)}
                aria-label="Close warning"
              >
                <X size={16} />
              </button>
            </div>
            <div className="ad-confirm-slot-actions">
              <button
                type="button"
                className="ad-btn-ghost"
                onClick={() => setConfirmDeleteSlotIdx(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ad-btn-danger"
                onClick={() => {
                  deleteSlide(activeSpace.id, confirmDeleteSlotIdx);
                  setConfirmDeleteSlotIdx(null);
                }}
              >
                Delete Slot
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
