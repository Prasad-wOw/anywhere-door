"use client";

import type { AdaptiveTheme } from "@/types";

interface WallpaperDiffusionProps {
  theme: AdaptiveTheme;
  pureWallpaperMode?: boolean;
}

export function WallpaperDiffusion({
  theme,
  pureWallpaperMode = false,
}: WallpaperDiffusionProps) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${
        pureWallpaperMode ? "opacity-0" : "opacity-100"
      }`}
      style={{
        background: theme.gradientCSS,
      }}
    />
  );
}
