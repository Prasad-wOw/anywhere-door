"use client";

import { useRef, useState } from "react";
import { ArrowLeftRight, Crosshair, Eye, ImagePlus, Loader2, Sparkles } from "lucide-react";
import type { MonthlyWallpaper, MonthIndex } from "@/types";
import { MONTH_NAMES } from "@/lib/dates";

interface MonthUploadSlotProps {
  month: MonthIndex;
  slot?: MonthlyWallpaper;
  thumbUrl?: string;
  isCover: boolean;
  uploading: boolean;
  onUploadFile: (month: MonthIndex, file: File) => Promise<void>;
  onReassignMonth: (fromMonth: MonthIndex, toMonth: MonthIndex) => void;
  onSetAsCover: (month: MonthIndex) => void;
  onInspectSlot: (month: MonthIndex) => void;
}

export function MonthUploadSlot({
  month,
  slot,
  thumbUrl,
  isCover,
  uploading,
  onUploadFile,
  onReassignMonth,
  onSetAsCover,
  onInspectSlot,
}: MonthUploadSlotProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const monthName = MONTH_NAMES[month];

  return (
    <div
      draggable={Boolean(slot)}
      onDragStart={(e) => {
        if (!slot) return;
        e.dataTransfer.setData("application/x-stilldays-month", String(month));
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const sourceMonthRaw = e.dataTransfer.getData("application/x-stilldays-month");
        if (sourceMonthRaw !== "") {
          const from = Number(sourceMonthRaw) as MonthIndex;
          if (!Number.isNaN(from) && from !== month) {
            onReassignMonth(from, month);
          }
          return;
        }
        const file = e.dataTransfer.files?.[0];
        if (file) void onUploadFile(month, file);
      }}
      className={`group flex flex-col overflow-hidden rounded-2xl border transition ${
        dragOver
          ? "border-amber-300 bg-amber-300/10"
          : "border-white/10 bg-[#161922] hover:border-white/25"
      }`}
    >
      <div className="relative aspect-video bg-black/40">
        {thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumbUrl}
            alt={slot?.title ?? monthName}
            className="h-full w-full object-cover"
            style={{
              objectPosition: `${slot?.focalPointX ?? 50}% ${slot?.focalPointY ?? 50}%`,
            }}
          />
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-xs text-white/50 transition hover:bg-white/5 hover:text-white/80"
          >
            <ImagePlus className="h-5 w-5" />
            <span>Drop or upload</span>
          </button>
        )}

        {uploading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/65 backdrop-blur-sm">
            <Loader2 className="h-5 w-5 animate-spin text-amber-300" />
          </div>
        )}

        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
          <span className="rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-md">
            {monthName}
          </span>
          {isCover && (
            <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-semibold text-[#101216]">
              Cover
            </span>
          )}
        </div>

        {slot && (
          <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition group-hover:opacity-100">
            <button
              type="button"
              onClick={() => onInspectSlot(month)}
              title="Preview adaptive composition & focal point"
              aria-label={`Preview ${monthName} composition`}
              className="rounded-full bg-black/65 p-1.5 text-white hover:bg-black/85"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              title="Replace image"
              aria-label={`Replace ${monthName} image`}
              className="rounded-full bg-black/65 p-1.5 text-white hover:bg-black/85"
            >
              <ImagePlus className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onUploadFile(month, file);
          e.target.value = "";
        }}
      />

      <div className="flex items-center justify-between gap-2 px-3 py-2 text-[11px]">
        <div className="min-w-0">
          <div className="truncate font-medium text-white/90">
            {slot ? slot.title || "Untitled" : "Empty slot"}
          </div>
          {slot && (
            <div className="text-[10px] text-white/45">
              {slot.width}×{slot.height} · Focal {Math.round(slot.focalPointX)}%,{Math.round(slot.focalPointY)}%
            </div>
          )}
        </div>

        {slot && (
          <div className="flex shrink-0 items-center gap-1">
            {!isCover && (
              <button
                type="button"
                onClick={() => onSetAsCover(month)}
                title="Use as pack cover"
                className="rounded-md border border-white/10 px-1.5 py-0.5 text-[10px] text-white/70 hover:bg-white/10"
              >
                <Sparkles className="inline h-2.5 w-2.5 mr-0.5" />
                Cover
              </button>
            )}
            <button
              type="button"
              onClick={() => onInspectSlot(month)}
              title="Edit focal point & preview"
              className="rounded-md border border-white/10 p-1 text-white/70 hover:bg-white/10"
            >
              <Crosshair className="h-3 w-3" />
            </button>
            <label className="inline-flex items-center" title="Move or swap with month">
              <ArrowLeftRight className="mr-0.5 h-3 w-3 text-white/45" />
              <select
                value={month}
                aria-label={`Reassign ${monthName} wallpaper to another month`}
                onChange={(e) => onReassignMonth(month, Number(e.target.value) as MonthIndex)}
                className="rounded border border-white/10 bg-black/40 px-1 py-0.5 text-[10px] text-white/80"
              >
                {MONTH_NAMES.map((mName, mIdx) => (
                  <option key={mName} value={mIdx}>
                    {mName.slice(0, 3)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
