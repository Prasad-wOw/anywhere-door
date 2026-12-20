"use client";

import { useState } from "react";
import { Download, Loader2, X } from "lucide-react";
import type {
  AdaptiveTheme,
  HolidayEntry,
  MonthIndex,
  Task,
  UserPreferences,
} from "@/types";
import { MONTH_SLUGS } from "@/lib/dates";
import { exportCalendarAsset, type ExportFormat } from "@/lib/export-wallpaper";

interface WallpaperExportModalProps {
  open: boolean;
  onClose: () => void;
  imageSrc: string | null;
  year: number;
  month: MonthIndex;
  theme: AdaptiveTheme;
  prefs: UserPreferences;
  holidaysMap: Map<string, HolidayEntry[]>;
  tasksByDate: Map<string, Task[]>;
}

const PRESETS = [
  { id: "1080p", label: "Desktop HD (1920 × 1080)", w: 1920, h: 1080 },
  { id: "1440p", label: "Desktop QHD (2560 × 1440)", w: 2560, h: 1440 },
  { id: "4k", label: "Desktop 4K UHD (3840 × 2160)", w: 3840, h: 2160 },
  { id: "mobile-hd", label: "Mobile Portrait (1080 × 1920)", w: 1080, h: 1920 },
  { id: "mobile-qhd", label: "Mobile QHD (1440 × 2560)", w: 1440, h: 2560 },
  { id: "tablet", label: "Tablet Landscape (2388 × 1668)", w: 2388, h: 1668 },
  { id: "square", label: "Square Print (2048 × 2048)", w: 2048, h: 2048 },
];

export function WallpaperExportModal({
  open,
  onClose,
  imageSrc,
  year,
  month,
  theme,
  prefs,
  holidaysMap,
  tasksByDate,
}: WallpaperExportModalProps) {
  const [presetId, setPresetId] = useState("1080p");
  const [customW, setCustomW] = useState(1920);
  const [customH, setCustomH] = useState(1080);
  const [format, setFormat] = useState<ExportFormat>("image/png");
  const [showYear, setShowYear] = useState(true);
  const [showHolidays, setShowHolidays] = useState(prefs.showHolidays);
  const [includeTasks, setIncludeTasks] = useState(false); // Privacy-first default
  const [includeBranding, setIncludeBranding] = useState(true);
  const [fontScaleMul, setFontScaleMul] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const activePreset = PRESETS.find((p) => p.id === presetId);
  const width = presetId === "custom" ? customW : activePreset?.w ?? 1920;
  const height = presetId === "custom" ? customH : activePreset?.h ?? 1080;

  const handleExport = async () => {
    if (!imageSrc) {
      setError("No active wallpaper loaded to export.");
      return;
    }
    setExporting(true);
    setError(null);
    try {
      const blob = await exportCalendarAsset({
        width: Math.max(400, Math.min(4096, width)),
        height: Math.max(400, Math.min(4096, height)),
        format,
        year,
        month,
        imageSrc,
        theme,
        prefs,
        showYear,
        showHolidays,
        showTaskIndicators: includeTasks,
        includeBranding,
        fontScaleMultiplier: fontScaleMul,
        holidaysMap,
        tasksByDate,
      });

      const ext =
        format === "application/pdf"
          ? "pdf"
          : format === "image/jpeg"
            ? "jpg"
            : format === "image/webp"
              ? "webp"
              : "png";

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `stilldays-${MONTH_SLUGS[month]}-${year}-${width}x${height}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Wallpaper Studio Export"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#14171e] p-6 text-[#f5f2eb] shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-medium">Wallpaper Studio</h2>
            <p className="mt-0.5 text-xs text-white/60">
              Render a collectible high-resolution calendar poster or device wallpaper.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded-full p-1.5 text-white/65 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-white/70">Resolution Preset</span>
              <select
                value={presetId}
                onChange={(e) => setPresetId(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2"
              >
                {PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
                <option value="custom">Custom Dimensions</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-white/70">Format</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as ExportFormat)}
                className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2"
              >
                <option value="image/png">PNG (Lossless)</option>
                <option value="image/webp">WebP (Compact)</option>
                <option value="image/jpeg">JPEG (High Quality)</option>
                <option value="application/pdf">Printable PDF</option>
              </select>
            </label>
          </div>

          {presetId === "custom" && (
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-white/70">Width (px)</span>
                <input
                  type="number"
                  min={400}
                  max={4096}
                  value={customW}
                  onChange={(e) => setCustomW(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="text-white/70">Height (px)</span>
                <input
                  type="number"
                  min={400}
                  max={4096}
                  value={customH}
                  onChange={(e) => setCustomH(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2"
                />
              </label>
            </div>
          )}

          <label className="block space-y-1">
            <div className="flex justify-between text-white/70">
              <span>Typography Scale</span>
              <span>{fontScaleMul.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.35}
              step={0.05}
              value={fontScaleMul}
              onChange={(e) => setFontScaleMul(Number(e.target.value))}
              className="w-full accent-[var(--sd-accent)]"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={showYear}
                onChange={(e) => setShowYear(e.target.checked)}
                className="accent-[var(--sd-accent)]"
              />
              <span>Show year</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={showHolidays}
                onChange={(e) => setShowHolidays(e.target.checked)}
                className="accent-[var(--sd-accent)]"
              />
              <span>Show holidays</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeBranding}
                onChange={(e) => setIncludeBranding(e.target.checked)}
                className="accent-[var(--sd-accent)]"
              />
              <span>Stilldays signature</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeTasks}
                onChange={(e) => setIncludeTasks(e.target.checked)}
                className="accent-[var(--sd-accent)]"
              />
              <span>Include task dots</span>
            </label>
          </div>

          {error && (
            <p className="rounded-lg border border-red-400/30 bg-red-500/15 px-3 py-2 text-red-200">
              {error}
            </p>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-xs font-medium text-white/75 hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-[#101216] transition hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: theme.accentColor }}
          >
            {exporting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Rendering...
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                Export {width}×{height}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
