"use client";

import { useMemo, useRef } from "react";
import type { AdaptiveTheme, HolidayEntry, MonthIndex, Task } from "@/types";
import { FONT_CSS_MAP } from "@/engine/typography-engine";
import {
  buildCalendarMatrix,
  getTodayLocalISO,
  getWeekdayLabels,
  shiftDateISO,
} from "@/lib/dates";
import type { AnchorPoint } from "@/stores/calendar-store";
import { CalendarDate } from "./CalendarDate";

interface CalendarGridProps {
  year: number;
  month: MonthIndex;
  locale: string;
  firstDayOfWeek: 0 | 1;
  theme: AdaptiveTheme;
  selectedDate: string | null;
  tasksByDate: Map<string, Task[]>;
  holidaysMap: Map<string, HolidayEntry[]>;
  showWeekdays: boolean;
  showWeekNumbers: boolean;
  showHolidays: boolean;
  showTaskIndicators: boolean;
  taskIndicatorStyle: "dot" | "ring" | "bar";
  showCompletedTasks: boolean;
  dateSpacing?: number;
  onSelectDate: (dateStr: string) => void;
  onOpenTasks: (dateStr: string, anchor: AnchorPoint) => void;
}

export function CalendarGrid({
  year,
  month,
  locale,
  firstDayOfWeek,
  theme,
  selectedDate,
  tasksByDate,
  holidaysMap,
  showWeekdays,
  showWeekNumbers,
  showHolidays,
  showTaskIndicators,
  taskIndicatorStyle,
  showCompletedTasks,
  dateSpacing = 1,
  onSelectDate,
  onOpenTasks,
}: CalendarGridProps) {
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const todayISO = getTodayLocalISO();

  const matrix = useMemo(
    () => buildCalendarMatrix(year, month, firstDayOfWeek, todayISO),
    [year, month, firstDayOfWeek, todayISO]
  );

  const weekdayLabels = useMemo(
    () => getWeekdayLabels(locale, firstDayOfWeek, "short"),
    [locale, firstDayOfWeek]
  );

  const dateFont = FONT_CSS_MAP[theme.dateFont];

  const handleKeyNavigate = (dateStr: string, key: string) => {
    const delta =
      key === "ArrowLeft"
        ? -1
        : key === "ArrowRight"
          ? 1
          : key === "ArrowUp"
            ? -7
            : 7;
    const targetDate = shiftDateISO(dateStr, delta);
    onSelectDate(targetDate);
    requestAnimationFrame(() => {
      const btn = buttonRefs.current.get(targetDate);
      btn?.focus();
    });
  };

  const colsClass = showWeekNumbers ? "grid-cols-8" : "grid-cols-7";
  const rowGapPx = Math.round(4 * dateSpacing);

  return (
    <div
      role="grid"
      aria-label={`Calendar for ${month + 1}/${year}`}
      style={{ fontFamily: dateFont }}
      className="w-full max-w-[370px] sm:max-w-[400px]"
    >
      {showWeekdays && (
        <div role="row" className={`mb-2.5 grid ${colsClass} items-center text-center`}>
          {showWeekNumbers && (
            <div
              role="columnheader"
              className="text-[10px] font-medium uppercase tracking-[0.16em] opacity-55"
              style={{ color: theme.mutedTextColor }}
            >
              Wk
            </div>
          )}
          {weekdayLabels.map((label, idx) => (
            <div
              key={`${label}-${idx}`}
              role="columnheader"
              className="text-[10px] font-medium uppercase tracking-[0.18em] sm:text-[11px]"
              style={{
                color: theme.mutedTextColor,
                textShadow: theme.shadowCSS,
              }}
            >
              {label}
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col" style={{ gap: `${rowGapPx}px` }}>
        {matrix.weeks.map((week, wIdx) => (
          <div key={wIdx} role="row" className={`grid ${colsClass} items-center`}>
            {showWeekNumbers && (
              <div
                aria-label={`Week ${week[0].weekNumber}`}
                className="text-center text-[10px] tabular-nums opacity-45"
                style={{ color: theme.mutedTextColor }}
              >
                {week[0].weekNumber}
              </div>
            )}
            {week.map((cell) => (
              <CalendarDate
                key={cell.dateStr}
                cell={cell}
                theme={theme}
                isSelected={selectedDate === cell.dateStr}
                tasks={tasksByDate.get(cell.dateStr) ?? []}
                holidays={holidaysMap.get(cell.dateStr) ?? []}
                showHolidays={showHolidays}
                showTaskIndicators={showTaskIndicators}
                taskIndicatorStyle={taskIndicatorStyle}
                showCompletedTasks={showCompletedTasks}
                onSelect={onSelectDate}
                onOpenTasks={onOpenTasks}
                onKeyNavigate={handleKeyNavigate}
                buttonRef={(el) => {
                  if (el) buttonRefs.current.set(cell.dateStr, el);
                  else buttonRefs.current.delete(cell.dateStr);
                }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
