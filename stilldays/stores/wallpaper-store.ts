import { create } from "zustand";
import type { AdaptiveTheme, MonthlyWallpaper, MonthIndex } from "@/types";
import { adaptiveCanvas } from "@/engine/adaptive-canvas";
import {
  applyThemeOverrides,
  getDefaultFallbackTheme,
} from "@/engine/theme-generator";
import { usePackStore } from "./pack-store";
import { usePreferenceStore } from "./preference-store";

interface WallpaperStoreState {
  activeImageUrl: string | null;
  activeWallpaper: MonthlyWallpaper | null;
  activeTheme: AdaptiveTheme;
  isAnalyzing: boolean;
  isTransitioning: boolean;
  loadError: string | null;
  requestEpoch: number;
  refreshActiveWallpaper: (viewportW: number, viewportH: number) => Promise<void>;
}

let activeController: AbortController | null = null;
const preloadedUrls = new Set<string>();

function preloadUrl(url: string) {
  if (typeof window === "undefined" || preloadedUrls.has(url)) return;
  preloadedUrls.add(url);
  const img = new Image();
  img.decoding = "async";
  img.src = url;
}

export function injectThemeCssProperties(theme: AdaptiveTheme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement.style;
  root.setProperty("--sd-dominant", theme.dominantColor);
  root.setProperty("--sd-secondary", theme.secondaryColor);
  root.setProperty("--sd-accent", theme.accentColor);
  root.setProperty("--sd-bg", theme.backgroundColor);
  root.setProperty("--sd-fg", theme.foregroundColor);
  root.setProperty("--sd-muted", theme.mutedTextColor);
  root.setProperty("--sd-highlight", theme.highlightColor);
  root.setProperty("--sd-shadow-tone", theme.shadowColor);
  root.setProperty("--sd-gradient", theme.gradientCSS);
  root.setProperty("--sd-text-shadow", theme.shadowCSS);
  root.setProperty(
    "--sd-surface",
    theme.isDarkBackground ? "rgba(18, 21, 27, 0.84)" : "rgba(250, 248, 243, 0.90)"
  );
  root.setProperty(
    "--sd-surface-border",
    theme.isDarkBackground ? "rgba(255, 255, 255, 0.14)" : "rgba(20, 24, 30, 0.14)"
  );
}

export const useWallpaperStore = create<WallpaperStoreState>((set, get) => ({
  activeImageUrl: null,
  activeWallpaper: null,
  activeTheme: getDefaultFallbackTheme(true),
  isAnalyzing: false,
  isTransitioning: false,
  loadError: null,
  requestEpoch: 0,

  refreshActiveWallpaper: async (viewportW, viewportH) => {
    const epoch = get().requestEpoch + 1;
    set({ requestEpoch: epoch, isAnalyzing: true, loadError: null });

    if (activeController) {
      activeController.abort();
    }
    const controller = new AbortController();
    activeController = controller;

    const { prefs } = usePreferenceStore.getState();
    const packStore = usePackStore.getState();

    const pack =
      packStore.getPackById(prefs.activePackId) ?? packStore.defaultPacks[0];

    const slot =
      pack?.wallpapers[prefs.selectedMonth] ??
      Object.values(pack?.wallpapers ?? {}).find(Boolean) ??
      null;

    if (!slot) {
      const fallback = getDefaultFallbackTheme(true);
      injectThemeCssProperties(fallback);
      set({
        activeWallpaper: null,
        activeImageUrl: null,
        activeTheme: fallback,
        isAnalyzing: false,
      });
      return;
    }

    try {
      const url = await packStore.resolveWallpaperUrl(slot, false);
      if (controller.signal.aborted || get().requestEpoch !== epoch) return;

      if (!url) {
        throw new Error("Wallpaper asset URL unavailable.");
      }

      // Immediately show resolved image URL while adaptive analysis runs
      set({ activeWallpaper: slot, activeImageUrl: url });

      // Preload adjacent months gently in background
      const prevMonth = ((prefs.selectedMonth + 11) % 12) as MonthIndex;
      const nextMonth = ((prefs.selectedMonth + 1) % 12) as MonthIndex;
      void packStore
        .resolveWallpaperUrl(pack.wallpapers[prevMonth], false)
        .then((u) => u && preloadUrl(u));
      void packStore
        .resolveWallpaperUrl(pack.wallpapers[nextMonth], false)
        .then((u) => u && preloadUrl(u));

      let baseTheme: AdaptiveTheme;
      if (prefs.adaptiveThemeEnabled) {
        baseTheme = await adaptiveCanvas.analyzeWallpaper({
          imageSrc: url,
          contentHash: slot.contentHash,
          viewportWidth: viewportW,
          viewportHeight: viewportH,
          focalPointX:
            slot.manualOverrides?.focalPointX ??
            pack.themeOverrides?.focalPointX ??
            prefs.themeOverrides?.focalPointX ??
            slot.focalPointX,
          focalPointY:
            slot.manualOverrides?.focalPointY ??
            pack.themeOverrides?.focalPointY ??
            prefs.themeOverrides?.focalPointY ??
            slot.focalPointY,
          zoom:
            slot.manualOverrides?.wallpaperZoom ??
            pack.themeOverrides?.wallpaperZoom ??
            prefs.themeOverrides?.wallpaperZoom ??
            1,
          typographyProfile: pack.typographyProfile,
          preferredLayout: slot.preferredLayout,
          signal: controller.signal,
        });
      } else {
        baseTheme = getDefaultFallbackTheme(true);
      }

      if (controller.signal.aborted || get().requestEpoch !== epoch) return;

      const finalTheme = applyThemeOverrides(
        baseTheme,
        { calendarScale: prefs.calendarScale },
        prefs.themeOverrides,
        pack.themeOverrides,
        slot.manualOverrides
      );

      injectThemeCssProperties(finalTheme);
      set({
        activeTheme: finalTheme,
        isAnalyzing: false,
        loadError: null,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      const fallback = getDefaultFallbackTheme(true);
      injectThemeCssProperties(fallback);
      set({
        activeTheme: fallback,
        isAnalyzing: false,
        loadError: err instanceof Error ? err.message : "Failed to load wallpaper",
      });
    }
  },
}));
