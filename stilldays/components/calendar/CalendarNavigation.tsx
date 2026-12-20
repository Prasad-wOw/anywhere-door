"use client";

import {
  CalendarCheck2,
  Download,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
} from "lucide-react";
import type { AdaptiveTheme, WallpaperPack } from "@/types";
import { PackSelector } from "@/components/packs/PackSelector";

interface CalendarNavigationProps {
  visible: boolean;
  immersiveMode: boolean;
  pureWallpaperMode: boolean;
  activePack: WallpaperPack;
  packs: WallpaperPack[];
  theme: AdaptiveTheme;
  onSelectPack: (packId: string) => void;
  onToday: () => void;
  onToggleImmersive: () => void;
  onTogglePureWallpaper: () => void;
  onOpenCustomize: () => void;
  onOpenExport: () => void;
}

export function CalendarNavigation({
  visible,
  immersiveMode,
  pureWallpaperMode,
  activePack,
  packs,
  theme,
  onSelectPack,
  onToday,
  onToggleImmersive,
  onTogglePureWallpaper,
  onOpenCustomize,
  onOpenExport,
}: CalendarNavigationProps) {
  return (
    <div
      className={`fixed bottom-4 right-4 z-30 flex items-center gap-1.5 transition-all duration-500 sm:bottom-auto sm:right-4 sm:top-4 ${
        visible
          ? "translate-y-0 opacity-100"
          : "pointer-events-none translate-y-3 opacity-0 sm:-translate-y-3"
      }`}
    >
      <PackSelector
        packs={packs}
        activePack={activePack}
        theme={theme}
        onSelect={onSelectPack}
      />

      <button
        type="button"
        onClick={onToday}
        title="Jump to Today"
        aria-label="Jump to Today"
        className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/25 px-3 py-1.5 text-xs font-medium text-white/85 backdrop-blur-md transition hover:bg-black/45 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-accent)]"
      >
        <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden md:inline">Today</span>
      </button>

      <button
        type="button"
        onClick={onOpenCustomize}
        title="Customize adaptive canvas"
        aria-label="Customize adaptive canvas"
        className="rounded-full border border-white/10 bg-black/25 p-2 text-white/80 backdrop-blur-md transition hover:bg-black/45 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-accent)]"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onOpenExport}
        title="Wallpaper Studio — Export calendar wallpaper"
        aria-label="Export calendar wallpaper"
        className="rounded-full border border-white/10 bg-black/25 p-2 text-white/80 backdrop-blur-md transition hover:bg-black/45 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-accent)]"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {immersiveMode && (
        <button
          type="button"
          onClick={onTogglePureWallpaper}
          title={pureWallpaperMode ? "Show calendar overlay" : "Pure wallpaper mode (hide calendar)"}
          aria-label={pureWallpaperMode ? "Show calendar overlay" : "Pure wallpaper mode"}
          className="rounded-full border border-white/10 bg-black/25 p-2 text-white/80 backdrop-blur-md transition hover:bg-black/45 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-accent)]"
        >
          {pureWallpaperMode ? (
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      )}

      <button
        type="button"
        onClick={onToggleImmersive}
        title={immersiveMode ? "Exit immersive mode (Esc)" : "Enter immersive fullscreen mode"}
        aria-label={immersiveMode ? "Exit immersive mode" : "Enter immersive mode"}
        className="rounded-full border border-white/10 bg-black/25 p-2 text-white/80 backdrop-blur-md transition hover:bg-black/45 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-accent)]"
      >
        {immersiveMode ? (
          <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
