import type { AdaptiveTheme, ViewportCategory } from "@/types";
import { ANALYSIS_VERSION } from "./theme-generator";

const memoryCache = new Map<string, AdaptiveTheme>();
const MAX_MEMORY_ENTRIES = 120;

export function buildThemeCacheKey(params: {
  contentHash: string;
  viewportCategory: ViewportCategory;
  focalPointX: number;
  focalPointY: number;
  zoom?: number;
}): string {
  const fx = Math.round(params.focalPointX);
  const fy = Math.round(params.focalPointY);
  const zm = (params.zoom ?? 1).toFixed(2);
  return `${params.contentHash}:${ANALYSIS_VERSION}:${params.viewportCategory}:${fx}:${fy}:${zm}`;
}

export function getMemoryCachedTheme(key: string): AdaptiveTheme | undefined {
  const hit = memoryCache.get(key);
  if (hit) {
    // Refresh LRU order
    memoryCache.delete(key);
    memoryCache.set(key, hit);
  }
  return hit;
}

export function setMemoryCachedTheme(key: string, theme: AdaptiveTheme): void {
  if (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, theme);
}

export function clearMemoryThemeCache(): void {
  memoryCache.clear();
}
