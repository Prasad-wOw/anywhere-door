import { toJpeg } from 'html-to-image';

const THUMBS_STORAGE_KEY = 'anywhere_door_space_thumbs_v1';

const TRANSPARENT_SVG =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>');

const EXCLUDE_SELECTORS = [
  '.ad-corner-top-left',
  '.ad-corner-top-right',
  '.ad-draw-ham-btn',
  '.ad-slot-dots-bar',
  '.ad-dock-stage-layer',
  '.ad-toolbox-toggle',
  '.ad-inspector-anchor',
  '.ad-marquee-box',
  '.ad-space-loading-stack',
  '.ad-modal-backdrop',
  '.ad-context-radial',
  '.ad-align-guides-layer',
  '.ad-draw-link-tooltip',
];

let cache: Record<string, { dataUrl: string; updatedAt: number }> = (() => {
  try {
    const raw = localStorage.getItem(THUMBS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return {};
})();

const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore subscriber errors
    }
  });
}

function persistCache() {
  try {
    // Keep at most 24 most recent thumbnails to stay comfortably inside localStorage quota
    const entries = Object.entries(cache).sort((a, b) => b[1].updatedAt - a[1].updatedAt);
    const trimmed = Object.fromEntries(entries.slice(0, 24));
    cache = trimmed;
    localStorage.setItem(THUMBS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore quota errors
  }
}

export function getSpaceThumbnail(spaceId: string): string | null {
  return cache[spaceId]?.dataUrl || null;
}

export function saveSpaceThumbnail(spaceId: string, dataUrl: string): void {
  if (!spaceId || !dataUrl) return;
  cache = {
    ...cache,
    [spaceId]: { dataUrl, updatedAt: Date.now() },
  };
  persistCache();
  notify();
}

export function subscribeSpaceThumbnails(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function shouldIncludeNode(node: HTMLElement): boolean {
  if (!node || typeof node.matches !== 'function') return true;
  for (const sel of EXCLUDE_SELECTORS) {
    if (node.matches(sel)) return false;
  }
  return true;
}

export async function captureSpaceThumbnailJpeg(
  viewportEl: HTMLElement,
  backgroundColor: string
): Promise<string | null> {
  const rect = viewportEl.getBoundingClientRect();
  if (rect.width < 120 || rect.height < 80) return null;
  const width = Math.round(rect.width);
  const height = Math.round(rect.height);

  try {
    const opts = {
      width,
      height,
      pixelRatio: Math.min(0.6, 520 / Math.max(width, 1)),
      quality: 0.78,
      backgroundColor,
      imagePlaceholder: TRANSPARENT_SVG,
      filter: shouldIncludeNode,
      cacheBust: false,
      skipFonts: true,
    };
    return await toJpeg(viewportEl, opts);
  } catch {
    return null;
  }
}
