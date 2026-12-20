"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { AdaptiveTheme, MonthIndex } from "@/types";
import { FONT_CSS_MAP } from "@/engine/typography-engine";
import { getMonthDisplayName, MONTH_NAMES } from "@/lib/dates";

interface MonthHeadingProps {
  month: MonthIndex;
  year: number;
  locale: string;
  theme: AdaptiveTheme;
  onSelectMonthYear: (month: MonthIndex, year: number) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  hideNavigation?: boolean;
}

export function MonthHeading({
  month,
  year,
  locale,
  theme,
  onSelectMonthYear,
  onPrevMonth,
  onNextMonth,
  hideNavigation = false,
}: MonthHeadingProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [draftYear, setDraftYear] = useState(year);

  const monthName = getMonthDisplayName(month, locale, "long");
  const titleFont = FONT_CSS_MAP[theme.monthFont];
  const dateFont = FONT_CSS_MAP[theme.dateFont];

  return (
    <div
      className={`relative mb-5 flex flex-col ${
        theme.textAlignment === "center"
          ? "items-center text-center"
          : theme.textAlignment === "right"
            ? "items-end text-right"
            : "items-center text-center sm:items-center"
      }`}
    >
      <div className="flex items-center gap-3">
        {!hideNavigation && (
          <button
            type="button"
            onClick={onPrevMonth}
            aria-label="Previous month"
            title="Previous month"
            className="rounded-full p-1.5 opacity-55 transition hover:bg-white/10 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-accent)]"
            style={{ color: theme.foregroundColor }}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setDraftYear(year);
            setPickerOpen((o) => !o);
          }}
          aria-expanded={pickerOpen}
          aria-label={`${monthName} ${year}. Click to jump to another month or year`}
          className="group flex flex-col items-center rounded-lg px-2 py-0.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-accent)]"
        >
          <h1
            className="leading-[1.05] transition-all duration-500"
            style={{
              fontFamily: titleFont,
              fontWeight: theme.fontWeight,
              letterSpacing: theme.letterSpacing,
              color: theme.foregroundColor,
              textShadow: theme.shadowCSS,
              fontSize: `calc(clamp(2.1rem, 3.8vw, 3.6rem) * ${theme.fontScale})`,
            }}
          >
            {monthName}
          </h1>
          <span
            className="mt-1 text-xs font-medium tracking-[0.28em] opacity-80 transition group-hover:opacity-100"
            style={{
              fontFamily: dateFont,
              color: theme.mutedTextColor,
              textShadow: theme.shadowCSS,
            }}
          >
            {year}
          </span>
        </button>

        {!hideNavigation && (
          <button
            type="button"
            onClick={onNextMonth}
            aria-label="Next month"
            title="Next month"
            className="rounded-full p-1.5 opacity-55 transition hover:bg-white/10 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-accent)]"
            style={{ color: theme.foregroundColor }}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </div>

      {pickerOpen && (
        <div
          role="dialog"
          aria-label="Month and year selector"
          className="absolute top-full z-40 mt-2 w-72 rounded-2xl border p-4 shadow-2xl backdrop-blur-xl"
          style={{
            backgroundColor: "var(--sd-surface)",
            borderColor: "var(--sd-surface-border)",
            color: theme.isDarkBackground ? "#f6f3ec" : "#181a1f",
          }}
        >
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setDraftYear((y) => Math.max(1900, y - 1))}
              aria-label="Previous year"
              className="rounded-full p-1.5 hover:bg-white/10"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="number"
              min={1900}
              max={2200}
              value={draftYear}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (!Number.isNaN(val)) setDraftYear(val);
              }}
              aria-label="Year"
              className="w-20 rounded-md bg-transparent text-center text-sm font-semibold focus:outline-none focus:ring-1 focus:ring-[var(--sd-accent)]"
            />
            <button
              type="button"
              onClick={() => setDraftYear((y) => Math.min(2200, y + 1))}
              aria-label="Next year"
              className="rounded-full p-1.5 hover:bg-white/10"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {MONTH_NAMES.map((name, idx) => {
              const isSelected = idx === month && draftYear === year;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    const safeYear = Math.max(1900, Math.min(2200, draftYear || year));
                    onSelectMonthYear(idx as MonthIndex, safeYear);
                    setPickerOpen(false);
                  }}
                  className={`rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                    isSelected
                      ? "bg-[var(--sd-accent)] text-[#101216]"
                      : "hover:bg-white/10"
                  }`}
                >
                  {name.slice(0, 3)}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
