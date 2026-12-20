"use client";

import { useState } from "react";
import { RotateCcw, X } from "lucide-react";
import type {
  AdaptiveTheme,
  FontFamilyKey,
  LayoutPosition,
  MonthIndex,
  OverrideScope,
  ThemeOverrides,
  WallpaperPack,
} from "@/types";
import { FONT_DISPLAY_NAMES } from "@/engine/typography-engine";

interface CustomizeDrawerProps {
  open: boolean;
  pack: WallpaperPack;
  month: MonthIndex;
  theme: AdaptiveTheme;
  onClose: () => void;
  onSaveOverride: (scope: OverrideScope, overrides: ThemeOverrides) => Promise<void>;
  onResetOverride: (scope: OverrideScope) => Promise<void>;
}

const LAYOUT_OPTIONS: Array<{ value: LayoutPosition | "auto"; label: string }> = [
  { value: "auto", label: "Automatic (Adaptive)" },
  { value: "left", label: "Left Aligned" },
  { value: "right", label: "Right Aligned" },
  { value: "center", label: "Center Aligned" },
  { value: "upper-left", label: "Upper Left" },
  { value: "upper-right", label: "Upper Right" },
  { value: "bottom-left", label: "Bottom Left" },
  { value: "bottom-right", label: "Bottom Right" },
  { value: "bottom-horizontal", label: "Bottom Horizontal" },
  { value: "split", label: "Split Composition" },
  { value: "compact-portrait", label: "Compact Portrait" },
];

export function CustomizeDrawer({
  open,
  pack,
  month,
  theme,
  onClose,
  onSaveOverride,
  onResetOverride,
}: CustomizeDrawerProps) {
  const [scope, setScope] = useState<OverrideScope>("wallpaper");

  if (!open) return null;

  const slotOverrides = pack.wallpapers[month]?.manualOverrides;
  const activeOverrides: ThemeOverrides =
    scope === "wallpaper"
      ? slotOverrides ?? {}
      : scope === "pack"
        ? pack.themeOverrides ?? {}
        : {};

  const apply = (patch: ThemeOverrides) => {
    void onSaveOverride(scope, patch);
  };

  return (
    <aside
      role="dialog"
      aria-label="Adaptive canvas customization"
      className="fixed bottom-4 right-4 top-16 z-40 flex w-80 max-w-[92vw] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#12151c]/90 text-[#f5f2eb] shadow-2xl backdrop-blur-2xl"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold">Canvas Composition</h2>
          <p className="text-[11px] text-white/55">
            Contrast {theme.contrastScore}:1 · {theme.temperature} palette
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close customization drawer"
          className="rounded-full p-1.5 text-white/65 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scope selector */}
      <div className="border-b border-white/10 px-4 py-2.5">
        <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/55">
          Apply changes to
        </div>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-white/5 p-1 text-[11px]">
          {(
            [
              { id: "wallpaper", label: "This Month" },
              { id: "pack", label: "Whole Pack" },
              { id: "global", label: "All Views" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setScope(item.id)}
              className={`rounded-lg py-1 font-medium transition ${
                scope === item.id ? "bg-white/15 text-white" : "text-white/60 hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3 text-xs">
        <label className="block space-y-1">
          <span className="text-white/70">Calendar Placement</span>
          <select
            value={activeOverrides.layoutPosition ?? "auto"}
            onChange={(e) =>
              apply({ layoutPosition: e.target.value as LayoutPosition | "auto" })
            }
            className="w-full rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5"
          >
            {LAYOUT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-white/70">Title Font</span>
            <select
              value={activeOverrides.monthFont ?? "auto"}
              onChange={(e) =>
                apply({ monthFont: e.target.value as FontFamilyKey | "auto" })
              }
              className="w-full rounded-lg border border-white/15 bg-black/40 px-2 py-1.5"
            >
              <option value="auto">Auto</option>
              {Object.entries(FONT_DISPLAY_NAMES).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-white/70">Date Font</span>
            <select
              value={activeOverrides.dateFont ?? "auto"}
              onChange={(e) =>
                apply({ dateFont: e.target.value as FontFamilyKey | "auto" })
              }
              className="w-full rounded-lg border border-white/15 bg-black/40 px-2 py-1.5"
            >
              <option value="auto">Auto</option>
              {Object.entries(FONT_DISPLAY_NAMES).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-white/70">Text Color</span>
            <input
              type="color"
              value={activeOverrides.foregroundColor ?? theme.foregroundColor}
              onChange={(e) => apply({ foregroundColor: e.target.value })}
              className="h-8 w-full cursor-pointer rounded-lg border border-white/15 bg-transparent"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-white/70">Accent Color</span>
            <input
              type="color"
              value={activeOverrides.accentColor ?? theme.accentColor}
              onChange={(e) => apply({ accentColor: e.target.value })}
              className="h-8 w-full cursor-pointer rounded-lg border border-white/15 bg-transparent"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <div className="flex justify-between text-white/70">
            <span>Color Diffusion</span>
            <span>{Math.round((activeOverrides.diffusionIntensity ?? theme.diffusionIntensity) * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={activeOverrides.diffusionIntensity ?? theme.diffusionIntensity}
            onChange={(e) => apply({ diffusionIntensity: Number(e.target.value) })}
            className="w-full accent-[var(--sd-accent)]"
          />
        </label>

        <label className="block space-y-1">
          <div className="flex justify-between text-white/70">
            <span>Vignette Strength</span>
            <span>{Math.round((activeOverrides.vignetteStrength ?? 0.18) * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={activeOverrides.vignetteStrength ?? 0.18}
            onChange={(e) => apply({ vignetteStrength: Number(e.target.value) })}
            className="w-full accent-[var(--sd-accent)]"
          />
        </label>

        <label className="block space-y-1">
          <div className="flex justify-between text-white/70">
            <span>Calendar Scale</span>
            <span>{(activeOverrides.calendarScale ?? 1).toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={0.75}
            max={1.3}
            step={0.05}
            value={activeOverrides.calendarScale ?? 1}
            onChange={(e) => apply({ calendarScale: Number(e.target.value) })}
            className="w-full accent-[var(--sd-accent)]"
          />
        </label>

        <label className="block space-y-1">
          <div className="flex justify-between text-white/70">
            <span>Date Spacing</span>
            <span>{(activeOverrides.dateSpacing ?? 1).toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={2.2}
            step={0.1}
            value={activeOverrides.dateSpacing ?? 1}
            onChange={(e) => apply({ dateSpacing: Number(e.target.value) })}
            className="w-full accent-[var(--sd-accent)]"
          />
        </label>

        <label className="block space-y-1">
          <div className="flex justify-between text-white/70">
            <span>Wallpaper Zoom</span>
            <span>{(activeOverrides.wallpaperZoom ?? 1).toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={1}
            max={1.6}
            step={0.05}
            value={activeOverrides.wallpaperZoom ?? 1}
            onChange={(e) => apply({ wallpaperZoom: Number(e.target.value) })}
            className="w-full accent-[var(--sd-accent)]"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-white/70">Focal X ({Math.round(activeOverrides.focalPointX ?? theme.wallpaperFocalPoint.x)}%)</span>
            <input
              type="range"
              min={0}
              max={100}
              value={activeOverrides.focalPointX ?? theme.wallpaperFocalPoint.x}
              onChange={(e) => apply({ focalPointX: Number(e.target.value) })}
              className="w-full accent-[var(--sd-accent)]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-white/70">Focal Y ({Math.round(activeOverrides.focalPointY ?? theme.wallpaperFocalPoint.y)}%)</span>
            <input
              type="range"
              min={0}
              max={100}
              value={activeOverrides.focalPointY ?? theme.wallpaperFocalPoint.y}
              onChange={(e) => apply({ focalPointY: Number(e.target.value) })}
              className="w-full accent-[var(--sd-accent)]"
            />
          </label>
        </div>

        <div className="space-y-2 border-t border-white/10 pt-3">
          <label className="flex items-center justify-between">
            <span className="text-white/80">Text shadows</span>
            <input
              type="checkbox"
              checked={activeOverrides.textShadowEnabled ?? true}
              onChange={(e) => apply({ textShadowEnabled: e.target.checked })}
              className="accent-[var(--sd-accent)]"
            />
          </label>
          <label className="flex items-center justify-between">
            <span className="text-white/80">Weekday labels</span>
            <input
              type="checkbox"
              checked={activeOverrides.showWeekdays ?? true}
              onChange={(e) => apply({ showWeekdays: e.target.checked })}
              className="accent-[var(--sd-accent)]"
            />
          </label>
          <label className="flex items-center justify-between">
            <span className="text-white/80">Holiday indicators</span>
            <input
              type="checkbox"
              checked={activeOverrides.showHolidays ?? true}
              onChange={(e) => apply({ showHolidays: e.target.checked })}
              className="accent-[var(--sd-accent)]"
            />
          </label>
          <label className="flex items-center justify-between">
            <span className="text-white/80">Task indicators</span>
            <input
              type="checkbox"
              checked={activeOverrides.showTaskIndicators ?? true}
              onChange={(e) => apply({ showTaskIndicators: e.target.checked })}
              className="accent-[var(--sd-accent)]"
            />
          </label>
        </div>
      </div>

      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={() => void onResetOverride(scope)}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2 text-xs font-medium text-white/85 transition hover:bg-white/10"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset to Automatic
        </button>
      </div>
    </aside>
  );
}
