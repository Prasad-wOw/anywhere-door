import type {
  AdaptiveTheme,
  HolidayEntry,
  MonthIndex,
  Task,
  UserPreferences,
} from "@/types";
import { computeVisibleCropRect } from "@/engine/spatial-analysis";
import { buildCalendarMatrix, getMonthDisplayName, getWeekdayLabels } from "./dates";
import { FONT_DISPLAY_NAMES } from "@/engine/typography-engine";

export type ExportFormat = "image/png" | "image/jpeg" | "image/webp" | "application/pdf";

export interface WallpaperExportOptions {
  width: number;
  height: number;
  format: ExportFormat;
  quality?: number;
  year: number;
  month: MonthIndex;
  imageSrc: string;
  theme: AdaptiveTheme;
  prefs: UserPreferences;
  showYear: boolean;
  showHolidays: boolean;
  showTaskIndicators: boolean;
  includeBranding: boolean;
  fontScaleMultiplier?: number;
  holidaysMap?: Map<string, HolidayEntry[]>;
  tasksByDate?: Map<string, Task[]>;
}

function getCanvasFontFamily(key: AdaptiveTheme["monthFont"]): string {
  const display = FONT_DISPLAY_NAMES[key] ?? "Georgia";
  if (key === "manrope" || key === "inter" || key === "space") {
    return `"${display}", system-ui, sans-serif`;
  }
  return `"${display}", Georgia, serif`;
}

/**
 * Renders a complete Stilldays calendar wallpaper onto an offscreen canvas
 * at the exact target resolution, waiting for fonts and image decoding.
 */
export async function renderCalendarExportCanvas(
  opts: WallpaperExportOptions
): Promise<HTMLCanvasElement> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Could not load wallpaper image for export."));
    el.src = opts.imageSrc;
  });

  const canvas = document.createElement("canvas");
  canvas.width = opts.width;
  canvas.height = opts.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable for export.");

  // 1. Draw cropped wallpaper preserving aspect ratio
  const crop = computeVisibleCropRect(
    img.naturalWidth || 1920,
    img.naturalHeight || 1080,
    opts.width,
    opts.height,
    opts.theme.wallpaperFocalPoint.x,
    opts.theme.wallpaperFocalPoint.y,
    1
  );
  ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, opts.width, opts.height);

  // 2. Draw subtle adaptive diffusion wash matching the layout region
  const isRight = opts.theme.layoutPosition.includes("right");
  const isBottom =
    opts.theme.layoutPosition === "bottom-horizontal" ||
    opts.theme.layoutPosition === "compact-portrait" ||
    opts.theme.layoutPosition.includes("bottom");
  const isCenter = opts.theme.layoutPosition === "center";
  const isPortrait = opts.height > opts.width;

  const tone = opts.theme.isDarkBackground ? opts.theme.shadowColor : opts.theme.highlightColor;
  const alpha = Math.min(0.65, 0.16 + opts.theme.diffusionIntensity * 0.52);

  ctx.save();
  if (isCenter) {
    const grad = ctx.createRadialGradient(
      opts.width * 0.5,
      opts.height * 0.5,
      opts.width * 0.05,
      opts.width * 0.5,
      opts.height * 0.5,
      Math.max(opts.width, opts.height) * 0.55
    );
    grad.addColorStop(0, hexWithAlpha(tone, alpha));
    grad.addColorStop(1, hexWithAlpha(tone, 0));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, opts.width, opts.height);
  } else if (isPortrait || opts.theme.layoutPosition === "bottom-horizontal") {
    const grad = ctx.createLinearGradient(0, opts.height, 0, opts.height * 0.25);
    grad.addColorStop(0, hexWithAlpha(tone, alpha));
    grad.addColorStop(0.55, hexWithAlpha(tone, alpha * 0.45));
    grad.addColorStop(1, hexWithAlpha(tone, 0));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, opts.width, opts.height);
  } else {
    const startX = isRight ? opts.width : 0;
    const endX = isRight ? opts.width * 0.28 : opts.width * 0.72;
    const grad = ctx.createLinearGradient(startX, 0, endX, 0);
    grad.addColorStop(0, hexWithAlpha(tone, alpha));
    grad.addColorStop(0.55, hexWithAlpha(tone, alpha * 0.42));
    grad.addColorStop(1, hexWithAlpha(tone, 0));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, opts.width, opts.height);
  }
  ctx.restore();

  // 3. Calendar typography layout coordinates
  const minDim = Math.min(opts.width, opts.height);
  const scaleMul = (opts.fontScaleMultiplier ?? 1) * opts.theme.fontScale;
  const blockW = isPortrait ? opts.width * 0.84 : opts.width * 0.36;
  const startX = isCenter || isPortrait || opts.theme.layoutPosition === "bottom-horizontal"
    ? (opts.width - blockW) / 2
    : isRight
      ? opts.width * 0.57
      : opts.width * 0.07;

  const baseTop = isPortrait
    ? opts.height * 0.52
    : opts.theme.layoutPosition.includes("upper")
      ? opts.height * 0.14
      : isBottom
        ? opts.height * 0.44
        : opts.height * 0.25;

  const monthName = getMonthDisplayName(opts.month, opts.prefs.locale, "long");
  const titleSize = Math.round(minDim * 0.056 * scaleMul);
  const weekdaySize = Math.round(minDim * 0.014 * scaleMul);
  const dateSize = Math.round(minDim * 0.022 * scaleMul);

  ctx.save();
  ctx.fillStyle = opts.theme.foregroundColor;
  ctx.shadowColor = opts.theme.isDarkBackground ? "rgba(0,0,0,0.45)" : "rgba(255,255,255,0.4)";
  ctx.shadowBlur = Math.round(minDim * 0.015);
  ctx.shadowOffsetY = Math.round(minDim * 0.002);

  // Month title + optional year
  ctx.font = `${opts.theme.fontWeight} ${titleSize}px ${getCanvasFontFamily(opts.theme.monthFont)}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const headerCenterX = startX + blockW / 2;
  ctx.fillText(monthName, headerCenterX, baseTop);

  if (opts.showYear) {
    ctx.font = `400 ${Math.round(weekdaySize * 1.15)}px ${getCanvasFontFamily(opts.theme.dateFont)}`;
    ctx.fillStyle = opts.theme.mutedTextColor;
    ctx.fillText(String(opts.year), headerCenterX, baseTop + titleSize * 0.44);
  }

  // Weekday headers
  const matrix = buildCalendarMatrix(opts.year, opts.month, opts.prefs.firstDayOfWeek);
  const weekdays = getWeekdayLabels(opts.prefs.locale, opts.prefs.firstDayOfWeek, "short");
  const colW = blockW / 7;
  const gridTop = baseTop + titleSize * (opts.showYear ? 0.95 : 0.7);
  const rowH = Math.round(dateSize * 2.15);

  ctx.font = `500 ${weekdaySize}px ${getCanvasFontFamily(opts.theme.dateFont)}`;
  ctx.fillStyle = opts.theme.mutedTextColor;
  weekdays.forEach((wd, i) => {
    ctx.fillText(wd.toUpperCase(), startX + colW * (i + 0.5), gridTop);
  });

  // Dates
  const todayISO = new Date().toISOString().slice(0, 10);
  matrix.weeks.forEach((week, rIdx) => {
    const cy = gridTop + weekdaySize * 1.8 + rIdx * rowH;
    week.forEach((cell, cIdx) => {
      const cx = startX + colW * (cIdx + 0.5);
      if (!cell.isCurrentMonth) {
        ctx.globalAlpha = 0.28;
      } else {
        ctx.globalAlpha = 1;
      }

      ctx.font = `${cell.dateStr === todayISO ? 600 : 400} ${dateSize}px ${getCanvasFontFamily(opts.theme.dateFont)}`;
      ctx.fillStyle = opts.theme.foregroundColor;
      ctx.fillText(String(cell.day), cx, cy);

      if (cell.isCurrentMonth) {
        const holidays = opts.showHolidays ? opts.holidaysMap?.get(cell.dateStr) : undefined;
        const tasks = opts.showTaskIndicators ? opts.tasksByDate?.get(cell.dateStr) : undefined;

        if (holidays && holidays.length > 0) {
          ctx.save();
          ctx.strokeStyle = opts.theme.accentColor;
          ctx.lineWidth = Math.max(1.5, minDim * 0.0018);
          ctx.beginPath();
          ctx.arc(cx, cy - dateSize * 0.34, dateSize * 0.78, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        if (tasks && tasks.length > 0) {
          const hasIncomplete = tasks.some((t) => !t.completed);
          ctx.save();
          ctx.fillStyle = hasIncomplete ? opts.theme.accentColor : opts.theme.mutedTextColor;
          ctx.beginPath();
          ctx.arc(cx, cy + dateSize * 0.45, Math.max(2, dateSize * 0.13), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    });
  });

  ctx.globalAlpha = 1;

  if (opts.includeBranding) {
    ctx.font = `400 ${Math.round(minDim * 0.013)}px ${getCanvasFontFamily("manrope")}`;
    ctx.fillStyle = opts.theme.mutedTextColor;
    ctx.textAlign = "right";
    ctx.fillText("STILLDAYS · THE ART OF TIME", opts.width - minDim * 0.04, opts.height - minDim * 0.035);
  }

  ctx.restore();
  return canvas;
}

function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) || 20;
  const g = parseInt(clean.slice(2, 4), 16) || 20;
  const b = parseInt(clean.slice(4, 6), 16) || 24;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

/**
 * Wraps a JPEG canvas image into a clean, single-page, self-contained PDF blob
 * (no external PDF library required).
 */
export async function exportCanvasAsPdfBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.94);
  const base64 = jpegDataUrl.split(",")[1];
  const binary = atob(base64);
  const imgBytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    imgBytes[i] = binary.charCodeAt(i);
  }

  const pageW = 842; // A4 landscape pts
  const pageH = Math.round((842 * canvas.height) / canvas.width);

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    length += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    length += b.length;
  };

  pushStr("%PDF-1.4\n");

  offsets.push(length);
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  offsets.push(length);
  pushStr("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  offsets.push(length);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  offsets.push(length);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgBytes.length} >>\nstream\n`
  );
  pushBytes(imgBytes);
  pushStr("\nendstream\nendobj\n");

  const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  offsets.push(length);
  pushStr(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  const xrefOffset = length;
  pushStr(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  for (const off of offsets) {
    pushStr(`${String(off).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  return new Blob(chunks as BlobPart[], { type: "application/pdf" });
}

export async function exportCalendarAsset(opts: WallpaperExportOptions): Promise<Blob> {
  const canvas = await renderCalendarExportCanvas(opts);
  if (opts.format === "application/pdf") {
    return exportCanvasAsPdfBlob(canvas);
  }
  const mime = opts.format;
  const quality = opts.quality ?? 0.94;
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error("Export encoding failed."));
        else resolve(blob);
      },
      mime,
      quality
    );
  });
}
