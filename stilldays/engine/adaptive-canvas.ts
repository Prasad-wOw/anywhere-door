import type {
  AdaptiveTheme,
  LayoutPosition,
  TypographyProfileId,
  ViewportCategory,
} from "@/types";
import { computeVisibleCropRect } from "./spatial-analysis";
import {
  ANALYSIS_VERSION,
  generateAdaptiveThemeFromPixels,
  getDefaultFallbackTheme,
} from "./theme-generator";
import {
  buildThemeCacheKey,
  getMemoryCachedTheme,
  setMemoryCachedTheme,
} from "./theme-cache";
import { db } from "@/database";

export interface AnalyzeWallpaperOptions {
  imageSrc: string;
  contentHash: string;
  viewportWidth: number;
  viewportHeight: number;
  focalPointX?: number;
  focalPointY?: number;
  zoom?: number;
  typographyProfile?: TypographyProfileId;
  preferredLayout?: LayoutPosition;
  signal?: AbortSignal;
}

export function classifyViewport(width: number, height: number): ViewportCategory {
  if (width < 640) return "mobile";
  if (width < 1024) return "tablet";
  if (width / Math.max(1, height) >= 2.05 || width >= 2200) return "ultrawide";
  return "desktop";
}

interface WorkerRequest {
  requestId: string;
  imageData: Uint8ClampedArray;
  width: number;
  height: number;
  viewportCategory: ViewportCategory;
  typographyProfile: TypographyProfileId;
  preferredLayout?: LayoutPosition;
  focalPoint: { x: number; y: number };
}

interface WorkerResponse {
  requestId: string;
  theme?: AdaptiveTheme;
  error?: string;
}

class AdaptiveCanvasOrchestrator {
  private worker: Worker | null = null;
  private pending = new Map<
    string,
    { resolve: (theme: AdaptiveTheme) => void; reject: (err: Error) => void }
  >();
  private counter = 0;

  private getWorker(): Worker | null {
    if (typeof window === "undefined" || typeof Worker === "undefined") {
      return null;
    }
    if (!this.worker) {
      try {
        this.worker = new Worker(
          new URL("../workers/wallpaper-analysis.worker.ts", import.meta.url),
          { type: "module" }
        );
        this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
          const { requestId, theme, error } = event.data;
          const entry = this.pending.get(requestId);
          if (!entry) return;
          this.pending.delete(requestId);
          if (error || !theme) {
            entry.reject(new Error(error ?? "Worker failed"));
          } else {
            entry.resolve(theme);
          }
        };
        this.worker.onerror = () => {
          // Gracefully degrade to main-thread analysis
          this.worker?.terminate();
          this.worker = null;
        };
      } catch {
        this.worker = null;
      }
    }
    return this.worker;
  }

  private async runInWorkerOrMain(req: Omit<WorkerRequest, "requestId">): Promise<AdaptiveTheme> {
    const worker = this.getWorker();
    if (!worker) {
      return generateAdaptiveThemeFromPixels(req);
    }

    const requestId = `req-${++this.counter}`;
    return new Promise<AdaptiveTheme>((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject });
      try {
        const bufferCopy = new Uint8ClampedArray(req.imageData);
        worker.postMessage(
          {
            ...req,
            requestId,
            imageData: bufferCopy,
          },
          [bufferCopy.buffer]
        );
      } catch {
        this.pending.delete(requestId);
        resolve(generateAdaptiveThemeFromPixels(req));
      }
    });
  }

  async loadImageElement(src: string, signal?: AbortSignal): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException("Aborted", "AbortError"));
        return;
      }
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";

      const onAbort = () => {
        img.src = "";
        reject(new DOMException("Aborted", "AbortError"));
      };
      signal?.addEventListener("abort", onAbort, { once: true });

      img.onload = async () => {
        signal?.removeEventListener("abort", onAbort);
        try {
          if (typeof img.decode === "function") {
            await img.decode();
          }
        } catch {
          // decode may reject on SVGs or already-decoded images; safe to continue
        }
        resolve(img);
      };
      img.onerror = () => {
        signal?.removeEventListener("abort", onAbort);
        reject(new Error(`Failed to load wallpaper image: ${src}`));
      };
      img.src = src;
    });
  }

  async analyzeWallpaper(options: AnalyzeWallpaperOptions): Promise<AdaptiveTheme> {
    const {
      imageSrc,
      contentHash,
      viewportWidth,
      viewportHeight,
      focalPointX = 50,
      focalPointY = 50,
      zoom = 1,
      typographyProfile = "editorial-serif",
      preferredLayout,
      signal,
    } = options;

    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    const viewportCategory = classifyViewport(viewportWidth, viewportHeight);
    const cacheKey = buildThemeCacheKey({
      contentHash: `${contentHash}:${typographyProfile}:${preferredLayout ?? "auto"}`,
      viewportCategory,
      focalPointX,
      focalPointY,
      zoom,
    });

    // 1. Check fast memory LRU cache
    const memHit = getMemoryCachedTheme(cacheKey);
    if (memHit) return memHit;

    // 2. Check persistent IndexedDB cache
    if (typeof window !== "undefined") {
      try {
        const dbHit = await db.analysisCache.get(cacheKey);
        if (dbHit && dbHit.analysisVersion === ANALYSIS_VERSION) {
          setMemoryCachedTheme(cacheKey, dbHit.theme);
          return dbHit.theme;
        }
      } catch {
        // IndexedDB may be unavailable in restricted contexts
      }
    }

    // 3. Load and sample visible crop onto compact 192x108 analysis canvas
    const img = await this.loadImageElement(imageSrc, signal);
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    const crop = computeVisibleCropRect(
      img.naturalWidth || 1920,
      img.naturalHeight || 1080,
      viewportWidth,
      viewportHeight,
      focalPointX,
      focalPointY,
      zoom
    );

    const targetW = 192;
    const targetH = Math.max(
      96,
      Math.round((targetW * Math.max(1, viewportHeight)) / Math.max(1, viewportWidth))
    );
    const clampedH = Math.min(240, targetH);

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = clampedH;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    if (!ctx) {
      return getDefaultFallbackTheme(true);
    }

    ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, targetW, clampedH);
    const pixelBuffer = ctx.getImageData(0, 0, targetW, clampedH).data;

    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    // 4. Analyze in Web Worker (with transparent main-thread fallback)
    const theme = await this.runInWorkerOrMain({
      imageData: pixelBuffer,
      width: targetW,
      height: clampedH,
      viewportCategory,
      typographyProfile,
      preferredLayout,
      focalPoint: { x: focalPointX, y: focalPointY },
    });

    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    // 5. Cache results
    setMemoryCachedTheme(cacheKey, theme);
    if (typeof window !== "undefined") {
      try {
        await db.analysisCache.put({
          cacheKey,
          contentHash,
          analysisVersion: ANALYSIS_VERSION,
          viewportCategory,
          theme,
          createdAt: new Date().toISOString(),
        });
      } catch {
        // Ignore quota errors on cache writes
      }
    }

    return theme;
  }
}

export const adaptiveCanvas = new AdaptiveCanvasOrchestrator();
