"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Download, Eye, Loader2, X } from "lucide-react";
import type { MonthIndex, WallpaperPack } from "@/types";
import {
  buildCalendarMatrix,
  getMonthDisplayName,
  getTodayLocalISO,
  getWeekdayLabels,
} from "@/lib/dates";
import { usePackStore } from "@/stores/pack-store";
import { usePreferenceStore } from "@/stores/preference-store";
import { useTaskStore } from "@/stores/task-store";

export function YearGalleryView() {
  const router = useRouter();
  const prefs = usePreferenceStore((s) => s.prefs);
  const setActivePack = usePreferenceStore((s) => s.setActivePack);
  const setSelectedMonthYear = usePreferenceStore((s) => s.setSelectedMonthYear);

  const defaultPacks = usePackStore((s) => s.defaultPacks);
  const customPacks = usePackStore((s) => s.customPacks);
  const resolveWallpaperUrl = usePackStore((s) => s.resolveWallpaperUrl);

  const tasks = useTaskStore((s) => s.tasks);

  const [galleryYear, setGalleryYear] = useState(prefs.selectedYear);
  const [previewPackId, setPreviewPackId] = useState(prefs.activePackId);
  const [thumbUrls, setThumbUrls] = useState<Partial<Record<MonthIndex, string>>>({});
  const [lightboxMonth, setLightboxMonth] = useState<MonthIndex | null>(null);
  const [exportingAnnual, setExportingAnnual] = useState(false);

  const selectablePacks = useMemo(
    () => [...defaultPacks, ...customPacks].filter((p) => p.status === "complete" || Object.keys(p.wallpapers).length > 0),
    [defaultPacks, customPacks]
  );

  const activePack: WallpaperPack = useMemo(
    () =>
      selectablePacks.find((p) => p.id === previewPackId) ??
      defaultPacks[0],
    [selectablePacks, previewPackId, defaultPacks]
  );

  useEffect(() => {
    setPreviewPackId(prefs.activePackId);
  }, [prefs.activePackId]);

  useEffect(() => {
    let cancelled = false;
    async function resolveAll() {
      const next: Partial<Record<MonthIndex, string>> = {};
      for (let m = 0; m < 12; m++) {
        const month = m as MonthIndex;
        const url = await resolveWallpaperUrl(activePack.wallpapers[month], true);
        if (url) next[month] = url;
      }
      if (!cancelled) setThumbUrls(next);
    }
    void resolveAll();
    return () => {
      cancelled = true;
    };
  }, [activePack, resolveWallpaperUrl]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tasks) {
      map.set(t.date, (map.get(t.date) ?? 0) + 1);
    }
    return map;
  }, [tasks]);

  const todayISO = getTodayLocalISO();
  const weekdays = useMemo(
    () => getWeekdayLabels(prefs.locale, prefs.firstDayOfWeek, "narrow"),
    [prefs.locale, prefs.firstDayOfWeek]
  );

  const handleOpenMonth = (month: MonthIndex) => {
    if (activePack.status === "complete" && activePack.id !== prefs.activePackId) {
      setActivePack(activePack.id);
    }
    setSelectedMonthYear(month, galleryYear);
    router.push("/");
  };

  const handleExportAnnualPoster = async () => {
    setExportingAnnual(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 2400;
      canvas.height = 1800;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.fillStyle = "#111318";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "#f4f1ea";
      ctx.font = "400 52px Georgia, serif";
      ctx.fillText(`${activePack.name} — ${galleryYear}`, 80, 96);

      ctx.fillStyle = "rgba(244,241,234,0.55)";
      ctx.font = "400 22px system-ui, sans-serif";
      ctx.fillText("STILLDAYS · ANNUAL EXHIBITION", 80, 134);

      const cols = 4;
      const cardW = 520;
      const cardH = 340;
      const gapX = 48;
      const gapY = 120;

      for (let m = 0; m < 12; m++) {
        const month = m as MonthIndex;
        const col = m % cols;
        const row = Math.floor(m / cols);
        const x = 80 + col * (cardW + gapX);
        const y = 190 + row * (cardH + gapY);

        const url = thumbUrls[month];
        if (url) {
          try {
            const img = await new Promise<HTMLImageElement>((res, rej) => {
              const el = new Image();
              el.crossOrigin = "anonymous";
              el.onload = () => res(el);
              el.onerror = rej;
              el.src = url;
            });
            ctx.drawImage(img, x, y, cardW, cardH);
          } catch {
            ctx.fillStyle = "#1d2129";
            ctx.fillRect(x, y, cardW, cardH);
          }
        }

        ctx.fillStyle = "#f4f1ea";
        ctx.font = "500 26px Georgia, serif";
        ctx.fillText(getMonthDisplayName(month, prefs.locale), x, y + cardH + 38);
      }

      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
      if (blob) {
        const dlUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = dlUrl;
        a.download = `stilldays-year-gallery-${galleryYear}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 4000);
      }
    } finally {
      setExportingAnnual(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0f1116] px-5 pb-20 pt-24 text-[#f5f2eb] sm:px-10">
      <div className="mx-auto max-w-7xl">
        <header className="mb-10 flex flex-col justify-between gap-6 border-b border-white/10 pb-8 md:flex-row md:items-end">
          <div>
            <p className="text-xs uppercase tracking-[0.24em] text-white/50">
              Annual Exhibition
            </p>
            <h1 className="mt-1 font-cormorant text-4xl font-normal tracking-wide sm:text-5xl">
              Year Gallery
            </h1>
            <p className="mt-2 max-w-xl text-sm text-white/60">
              Twelve monthly posters from <span className="text-white/90">{activePack.name}</span>.
              Select any month to enter its full canvas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2 py-1">
              <button
                type="button"
                onClick={() => setGalleryYear((y) => y - 1)}
                aria-label="Previous year"
                className="rounded-full p-1.5 hover:bg-white/10"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[56px] text-center text-sm font-medium tabular-nums">
                {galleryYear}
              </span>
              <button
                type="button"
                onClick={() => setGalleryYear((y) => y + 1)}
                aria-label="Next year"
                className="rounded-full p-1.5 hover:bg-white/10"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <select
              value={activePack.id}
              onChange={(e) => setPreviewPackId(e.target.value)}
              aria-label="Preview wallpaper collection"
              className="rounded-full border border-white/15 bg-[#171a22] px-4 py-2 text-xs font-medium text-white focus:outline-none"
            >
              {selectablePacks.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.status === "draft" ? "(Draft)" : ""}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={exportingAnnual}
              onClick={() => void handleExportAnnualPoster()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-medium transition hover:bg-white/20 disabled:opacity-50"
            >
              {exportingAnnual ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              Export Annual Sheet
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 12 }, (_, idx) => {
            const month = idx as MonthIndex;
            const slot = activePack.wallpapers[month];
            const thumb = thumbUrls[month];
            const matrix = buildCalendarMatrix(
              galleryYear,
              month,
              prefs.firstDayOfWeek,
              todayISO
            );
            const isLeftCal = slot?.preferredLayout !== "right";

            return (
              <article
                key={month}
                className="group relative overflow-hidden rounded-xl border border-white/10 bg-[#171a22] transition duration-300 hover:-translate-y-1 hover:border-white/25"
              >
                <div
                  onClick={() => handleOpenMonth(month)}
                  className="relative aspect-[16/10] cursor-pointer overflow-hidden"
                >
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumb}
                      alt={slot?.title ?? getMonthDisplayName(month)}
                      className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                      style={{
                        objectPosition: `${slot?.focalPointX ?? 50}% ${slot?.focalPointY ?? 50}%`,
                      }}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-white/5 text-xs text-white/40">
                      Empty slot
                    </div>
                  )}

                  {/* Subtle gradient overlay for miniature poster calendar */}
                  <div
                    className="absolute inset-0"
                    style={{
                      background: isLeftCal
                        ? "linear-gradient(90deg, rgba(14,16,21,0.68) 0%, rgba(14,16,21,0.28) 50%, rgba(14,16,21,0) 85%)"
                        : "linear-gradient(270deg, rgba(14,16,21,0.68) 0%, rgba(14,16,21,0.28) 50%, rgba(14,16,21,0) 85%)",
                    }}
                  />

                  {/* Miniature poster calendar overlay */}
                  <div
                    className={`absolute inset-y-0 flex w-[54%] flex-col justify-center px-3.5 text-white ${
                      isLeftCal ? "left-0" : "right-0"
                    }`}
                  >
                    <div className="font-cormorant text-lg font-medium leading-none tracking-wide drop-shadow">
                      {getMonthDisplayName(month, prefs.locale)}
                    </div>
                    <div className="mt-1.5 grid grid-cols-7 gap-y-0.5 text-center text-[7px] uppercase tracking-wider text-white/60">
                      {weekdays.map((w, wi) => (
                        <span key={wi}>{w}</span>
                      ))}
                    </div>
                    <div className="mt-0.5 space-y-0.5">
                      {matrix.weeks.map((week, wi) => (
                        <div
                          key={wi}
                          className="grid grid-cols-7 text-center text-[8px] tabular-nums"
                        >
                          {week.map((cell) => {
                            const hasTask = (tasksByDate.get(cell.dateStr) ?? 0) > 0;
                            return (
                              <span
                                key={cell.dateStr}
                                className={`relative leading-tight ${
                                  !cell.isCurrentMonth
                                    ? "opacity-25"
                                    : cell.isToday
                                      ? "font-bold text-amber-300"
                                      : "text-white/90"
                                }`}
                              >
                                {cell.day}
                                {hasTask && cell.isCurrentMonth && (
                                  <span className="mx-auto block h-0.5 w-0.5 rounded-full bg-amber-300" />
                                )}
                              </span>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Artwork lightbox button */}
                  {thumb && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLightboxMonth(month);
                      }}
                      aria-label={`Inspect ${getMonthDisplayName(month)} artwork`}
                      className="absolute right-2.5 top-2.5 rounded-full bg-black/50 p-1.5 text-white/75 opacity-0 backdrop-blur-md transition hover:bg-black/80 hover:text-white group-hover:opacity-100"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between px-4 py-3">
                  <div>
                    <div className="text-sm font-medium">
                      {getMonthDisplayName(month, prefs.locale)} {galleryYear}
                    </div>
                    <div className="text-[11px] text-white/50">
                      {slot?.title ?? "Unassigned"}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenMonth(month)}
                    className="rounded-full border border-white/10 px-3 py-1 text-[11px] text-white/75 transition hover:border-white/30 hover:text-white"
                  >
                    Open
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Artwork inspection lightbox */}
      {lightboxMonth !== null && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6 backdrop-blur-lg"
          onClick={() => setLightboxMonth(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-5xl overflow-hidden rounded-2xl border border-white/15 bg-[#12151c]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxMonth(null)}
              aria-label="Close artwork preview"
              className="absolute right-3 top-3 z-10 rounded-full bg-black/60 p-2 text-white hover:bg-black/85"
            >
              <X className="h-4 w-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activePack.wallpapers[lightboxMonth]?.imageUrl ?? thumbUrls[lightboxMonth] ?? ""}
              alt={activePack.wallpapers[lightboxMonth]?.title ?? ""}
              className="max-h-[78vh] w-auto object-contain"
            />
            <div className="flex items-center justify-between px-5 py-3 text-sm">
              <div>
                <div className="font-medium">
                  {getMonthDisplayName(lightboxMonth)} — {activePack.wallpapers[lightboxMonth]?.title}
                </div>
                <div className="text-xs text-white/60">
                  {activePack.wallpapers[lightboxMonth]?.caption}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleOpenMonth(lightboxMonth)}
                className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[#101216]"
              >
                Use in Calendar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
