import type { CameraState, CanvasObject, Space, SpaceSlide } from '../types/anywhere';

export function getActiveSlide(space: Space): SpaceSlide | null {
  if (space.canvasType !== 'slides' || !space.slides || space.slides.length === 0) return null;
  const idx = Math.max(0, Math.min(space.slides.length - 1, space.activeSlideIndex ?? 0));
  return space.slides[idx] ?? space.slides[0];
}

export function getSpaceObjects(space: Space): CanvasObject[] {
  const slide = getActiveSlide(space);
  return slide ? slide.objects : space.objects;
}

export function getAllSpaceObjects(space: Space): CanvasObject[] {
  if (space.canvasType === 'slides' && space.slides && space.slides.length > 0) {
    return space.slides.flatMap((sl) => sl.objects);
  }
  return space.objects;
}

export function snapValue(val: number, snap: boolean, gridSize = 24): number {
  if (!snap || gridSize <= 0) return Math.round(val);
  return Math.round(val / gridSize) * gridSize;
}

export function normalizeZIndices(objects: CanvasObject[]): CanvasObject[] {
  const sorted = [...objects].sort((a, b) => a.zIndex - b.zIndex);
  const rankMap = new Map<string, number>();
  sorted.forEach((obj, idx) => rankMap.set(obj.id, idx + 1));
  return objects.map((obj) => ({ ...obj, zIndex: rankMap.get(obj.id) ?? obj.zIndex }));
}

export function bringForwardOneLayer(objects: CanvasObject[], targetId: string): CanvasObject[] {
  const normalized = normalizeZIndices(objects);
  const sorted = [...normalized].sort((a, b) => a.zIndex - b.zIndex);
  const idx = sorted.findIndex((o) => o.id === targetId);
  if (idx === -1 || idx >= sorted.length - 1) return normalized;

  const current = sorted[idx];
  const above = sorted[idx + 1];
  return normalized.map((o) => {
    if (o.id === current.id) return { ...o, zIndex: above.zIndex };
    if (o.id === above.id) return { ...o, zIndex: current.zIndex };
    return o;
  });
}

export function sendBackwardOneLayer(objects: CanvasObject[], targetId: string): CanvasObject[] {
  const normalized = normalizeZIndices(objects);
  const sorted = [...normalized].sort((a, b) => a.zIndex - b.zIndex);
  const idx = sorted.findIndex((o) => o.id === targetId);
  if (idx <= 0) return normalized;

  const current = sorted[idx];
  const below = sorted[idx - 1];
  return normalized.map((o) => {
    if (o.id === current.id) return { ...o, zIndex: below.zIndex };
    if (o.id === below.id) return { ...o, zIndex: current.zIndex };
    return o;
  });
}

export function getNextZIndex(objects: CanvasObject[]): number {
  if (objects.length === 0) return 1;
  return Math.max(...objects.map((o) => o.zIndex || 0)) + 1;
}

export function computeFitToContentCamera(
  objects: CanvasObject[],
  viewportWidth: number,
  viewportHeight: number,
  padding = 64
): CameraState {
  if (objects.length === 0 || viewportWidth <= 0 || viewportHeight <= 0) {
    return { x: 0, y: 0, zoom: 1 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const obj of objects) {
    const w = obj.width * (obj.scale || 1);
    const h = obj.height * (obj.scale || 1);
    minX = Math.min(minX, obj.x);
    minY = Math.min(minY, obj.y);
    maxX = Math.max(maxX, obj.x + w);
    maxY = Math.max(maxY, obj.y + h);
  }

  const contentW = Math.max(100, maxX - minX);
  const contentH = Math.max(100, maxY - minY);
  const availW = Math.max(100, viewportWidth - padding * 2);
  const availH = Math.max(100, viewportHeight - padding * 2);

  const zoom = Math.min(1.35, Math.max(0.25, Math.min(availW / contentW, availH / contentH)));
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  return {
    zoom,
    x: viewportWidth / 2 - centerX * zoom,
    y: viewportHeight / 2 - centerY * zoom,
  };
}

export function buildSearchUrl(templateOrSite: string, query: string): string {
  const encoded = encodeURIComponent(query.trim());
  const raw = templateOrSite.trim();
  if (!raw) return '';
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  if (withProto.includes('{query}')) {
    return withProto.replace(/\{query\}/g, encoded);
  }
  if (withProto.includes('%s')) {
    return withProto.replace(/%s/g, encoded);
  }
  if (/[?&][a-zA-Z0-9_]+=$/.test(withProto)) {
    return `${withProto}${encoded}`;
  }
  try {
    const u = new URL(withProto);
    if (!u.search) {
      return `${u.origin}${u.pathname === '/' ? '' : u.pathname}?q=${encoded}`;
    }
    return `${withProto}&q=${encoded}`;
  } catch {
    return `https://www.google.com/search?q=${encoded}`;
  }
}

export interface CanvasPoint {
  x: number;
  y: number;
}

export interface AlignRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AlignGuide {
  axis: 'x' | 'y';
  coord: number;
  start: number;
  end: number;
}

/** True when two axis-aligned world rectangles intersect (used for arrow marquee selection). */
export function doesRectsIntersect(a: AlignRect, b: AlignRect): boolean {
  const ax2 = a.x + a.width;
  const ay2 = a.y + a.height;
  const bx2 = b.x + b.width;
  const by2 = b.y + b.height;
  return a.x <= bx2 && ax2 >= b.x && a.y <= by2 && ay2 >= b.y;
}

/**
 * Computes Figma/Excalidraw-style alignment snap & crisp guide lines for edge/center alignment
 * against sibling elements (plus optional reference rects like slide centerlines).
 */
export function computeAlignmentSnap(
  moving: AlignRect,
  targets: AlignRect[],
  threshold = 7
): { x: number; y: number; guides: AlignGuide[] } {
  if (targets.length === 0 || threshold <= 0) {
    return { x: moving.x, y: moving.y, guides: [] };
  }

  const mX = [
    { val: moving.x, offset: 0 },
    { val: moving.x + moving.width / 2, offset: moving.width / 2 },
    { val: moving.x + moving.width, offset: moving.width },
  ];
  const mY = [
    { val: moving.y, offset: 0 },
    { val: moving.y + moving.height / 2, offset: moving.height / 2 },
    { val: moving.y + moving.height, offset: moving.height },
  ];

  let bestXDist = threshold + 0.0001;
  let bestXSnapCoord: number | null = null;
  let bestXOffset = 0;

  let bestYDist = threshold + 0.0001;
  let bestYSnapCoord: number | null = null;
  let bestYOffset = 0;

  for (const t of targets) {
    const tXs = [t.x, t.x + t.width / 2, t.x + t.width];
    for (const ma of mX) {
      for (const tx of tXs) {
        const d = Math.abs(tx - ma.val);
        if (d < bestXDist) {
          bestXDist = d;
          bestXSnapCoord = tx;
          bestXOffset = ma.offset;
        }
      }
    }

    const tYs = [t.y, t.y + t.height / 2, t.y + t.height];
    for (const ma of mY) {
      for (const ty of tYs) {
        const d = Math.abs(ty - ma.val);
        if (d < bestYDist) {
          bestYDist = d;
          bestYSnapCoord = ty;
          bestYOffset = ma.offset;
        }
      }
    }
  }

  const snappedX = bestXSnapCoord !== null ? bestXSnapCoord - bestXOffset : moving.x;
  const snappedY = bestYSnapCoord !== null ? bestYSnapCoord - bestYOffset : moving.y;
  const guides: AlignGuide[] = [];
  const tol = 0.75;

  if (bestXSnapCoord !== null) {
    let minStart = snappedY;
    let maxEnd = snappedY + moving.height;
    for (const t of targets) {
      const tXs = [t.x, t.x + t.width / 2, t.x + t.width];
      if (tXs.some((tx) => Math.abs(tx - bestXSnapCoord!) <= tol)) {
        minStart = Math.min(minStart, t.y);
        maxEnd = Math.max(maxEnd, t.y + t.height);
      }
    }
    guides.push({
      axis: 'x',
      coord: bestXSnapCoord,
      start: minStart - 16,
      end: maxEnd + 16,
    });
  }

  if (bestYSnapCoord !== null) {
    let minStart = snappedX;
    let maxEnd = snappedX + moving.width;
    for (const t of targets) {
      const tYs = [t.y, t.y + t.height / 2, t.y + t.height];
      if (tYs.some((ty) => Math.abs(ty - bestYSnapCoord!) <= tol)) {
        minStart = Math.min(minStart, t.x);
        maxEnd = Math.max(maxEnd, t.x + t.width);
      }
    }
    guides.push({
      axis: 'y',
      coord: bestYSnapCoord,
      start: minStart - 16,
      end: maxEnd + 16,
    });
  }

  return {
    x: snappedX,
    y: snappedY,
    guides,
  };
}

export function excalSceneToViewport(
  scene: { sceneX: number; sceneY: number },
  appState: { zoom: { value: number }; offsetLeft?: number; offsetTop?: number; scrollX?: number; scrollY?: number }
): { x: number; y: number } {
  const z = appState.zoom?.value || 1;
  return {
    x: (scene.sceneX + (appState.scrollX || 0)) * z + (appState.offsetLeft || 0),
    y: (scene.sceneY + (appState.scrollY || 0)) * z + (appState.offsetTop || 0),
  };
}

export function excalViewportToScene(
  client: { clientX: number; clientY: number },
  appState: { zoom: { value: number }; offsetLeft?: number; offsetTop?: number; scrollX?: number; scrollY?: number }
): { x: number; y: number } {
  const z = appState.zoom?.value || 1;
  return {
    x: (client.clientX - (appState.offsetLeft || 0)) / z - (appState.scrollX || 0),
    y: (client.clientY - (appState.offsetTop || 0)) / z - (appState.scrollY || 0),
  };
}

export function computeSelectionBounds(
  objects: CanvasObject[]
): { x: number; y: number; width: number; height: number } | null {
  if (objects.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const obj of objects) {
    const w = obj.width * (obj.scale || 1);
    const h = obj.height * (obj.scale || 1);
    minX = Math.min(minX, obj.x);
    minY = Math.min(minY, obj.y);
    maxX = Math.max(maxX, obj.x + w);
    maxY = Math.max(maxY, obj.y + h);
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(24, maxX - minX),
    height: Math.max(24, maxY - minY),
  };
}

export interface ViewportAnchor {
  vpW: number;
  vpH: number;
  camera: CameraState;
}

/**
 * Computes the union bounding box of canvas objects (plus optional Excalidraw elements)
 * in world/scene coordinates.
 */
export function computeCanvasContentBounds(
  objects: CanvasObject[],
  excalidrawElements: readonly any[] = []
): { x: number; y: number; width: number; height: number } | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const obj of objects) {
    const s = obj.scale || 1;
    const w = obj.width * s;
    const h = obj.height * s;
    if (obj.rotation) {
      const cx = obj.x + w / 2;
      const cy = obj.y + h / 2;
      const rad = (obj.rotation * Math.PI) / 180;
      const cos = Math.abs(Math.cos(rad));
      const sin = Math.abs(Math.sin(rad));
      const rw = w * cos + h * sin;
      const rh = w * sin + h * cos;
      minX = Math.min(minX, cx - rw / 2);
      minY = Math.min(minY, cy - rh / 2);
      maxX = Math.max(maxX, cx + rw / 2);
      maxY = Math.max(maxY, cy + rh / 2);
    } else {
      minX = Math.min(minX, obj.x);
      minY = Math.min(minY, obj.y);
      maxX = Math.max(maxX, obj.x + w);
      maxY = Math.max(maxY, obj.y + h);
    }
  }

  for (const el of excalidrawElements) {
    if (!el || el.isDeleted) continue;
    const ex1 = Math.min(el.x, el.x + (el.width || 0));
    const ex2 = Math.max(el.x, el.x + (el.width || 0));
    const ey1 = Math.min(el.y, el.y + (el.height || 0));
    const ey2 = Math.max(el.y, el.y + (el.height || 0));
    minX = Math.min(minX, ex1);
    minY = Math.min(minY, ey1);
    maxX = Math.max(maxX, ex2);
    maxY = Math.max(maxY, ey2);
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;
  return {
    x: minX,
    y: minY,
    width: Math.max(24, maxX - minX),
    height: Math.max(24, maxY - minY),
  };
}

/**
 * Proportionally scales the canvas camera when the viewport width changes (e.g. toggling the sidebar)
 * so items resize smoothly to fit the available space instead of getting pushed off to the side.
 */
export function scaleCameraForViewportResize(
  camera: CameraState,
  prevWidth: number,
  nextWidth: number,
  minZoom = 0.25,
  maxZoom = 2.5
): CameraState {
  if (prevWidth <= 0 || nextWidth <= 0 || Math.abs(nextWidth - prevWidth) < 0.5) {
    return camera;
  }
  const ratio = nextWidth / prevWidth;
  const currentZoom = camera.zoom || 1;
  const nextZoom = Math.min(maxZoom, Math.max(minZoom, currentZoom * ratio));
  const appliedRatio = nextZoom / currentZoom;
  return {
    x: camera.x * appliedRatio,
    y: camera.y * appliedRatio,
    zoom: nextZoom,
  };
}

/**
 * Computes a responsive camera/stage transform from an anchor viewport snapshot so that toggling
 * the sidebar resizes items proportionally while keeping all layout items strictly inside the
 * visible viewport bounds (preventing right-edge or bottom-edge overflow).
 */
export function computeResponsiveCameraForViewport(
  anchor: ViewportAnchor,
  nextWidth: number,
  nextHeight: number,
  bounds: { x: number; y: number; width: number; height: number } | null,
  options: { alwaysContain?: boolean; minZoom?: number; maxZoom?: number } = {}
): CameraState {
  const { alwaysContain = false, minZoom = 0.25, maxZoom = 2.5 } = options;
  if (anchor.vpW <= 0 || nextWidth <= 0 || nextHeight <= 0) {
    return anchor.camera;
  }

  const baseZoom = anchor.camera.zoom || 1;
  const ratio = nextWidth / anchor.vpW;
  const idealZoom = Math.min(maxZoom, Math.max(minZoom, baseZoom * ratio));

  if (!bounds) {
    const applied = idealZoom / baseZoom;
    return {
      x: anchor.camera.x * applied,
      y: anchor.camera.y * applied,
      zoom: idealZoom,
    };
  }

  const padX = Math.min(24, Math.max(10, Math.round(nextWidth * 0.02)));
  const padTop = 20;
  const padBottom = 24;
  const availW = Math.max(120, nextWidth - padX * 2);
  const availH = Math.max(120, nextHeight - padTop - padBottom);

  const anchorAvailW = Math.max(120, anchor.vpW - padX * 2);
  const anchorAvailH = Math.max(120, (anchor.vpH || nextHeight) - padTop - padBottom);
  const anchorFitZoom = Math.min(anchorAvailW / bounds.width, anchorAvailH / bounds.height);

  // Only constrain bounds when viewing the layout as a whole (or in Slots mode), not when user zoomed deep in
  const shouldContain = alwaysContain || baseZoom <= Math.max(1, anchorFitZoom * 1.28);
  if (!shouldContain) {
    const applied = idealZoom / baseZoom;
    return {
      x: anchor.camera.x * applied,
      y: anchor.camera.y * applied,
      zoom: idealZoom,
    };
  }

  const nextFitZoom = Math.min(availW / bounds.width, availH / bounds.height);
  const nextZoom = Math.min(idealZoom, Math.max(minZoom, nextFitZoom));
  const applied = nextZoom / baseZoom;

  let nextX = anchor.camera.x * applied;
  let nextY = anchor.camera.y * applied;

  const scaledW = bounds.width * nextZoom;
  const scaledH = bounds.height * nextZoom;

  const screenMinX = nextX + bounds.x * nextZoom;
  const screenMaxX = screenMinX + scaledW;
  if (scaledW <= availW) {
    if (screenMinX < padX) {
      nextX += padX - screenMinX;
    } else if (screenMaxX > nextWidth - padX) {
      nextX -= screenMaxX - (nextWidth - padX);
    }
  } else {
    nextX = padX - bounds.x * nextZoom;
  }

  const screenMinY = nextY + bounds.y * nextZoom;
  const screenMaxY = screenMinY + scaledH;
  if (scaledH <= availH) {
    if (screenMinY < padTop) {
      nextY += padTop - screenMinY;
    } else if (screenMaxY > nextHeight - padBottom) {
      nextY -= screenMaxY - (nextHeight - padBottom);
    }
  } else {
    nextY = padTop - bounds.y * nextZoom;
  }

  return {
    x: nextX,
    y: nextY,
    zoom: nextZoom,
  };
}
