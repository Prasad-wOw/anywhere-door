"use client";

import { useRef } from "react";
import type { AdaptiveTheme, HolidayEntry, Task } from "@/types";
import type { CalendarCell } from "@/lib/dates";
import type { AnchorPoint } from "@/stores/calendar-store";

interface CalendarDateProps {
  cell: CalendarCell;
  theme: AdaptiveTheme;
  isSelected: boolean;
  tasks: Task[];
  holidays: HolidayEntry[];
  showHolidays: boolean;
  showTaskIndicators: boolean;
  taskIndicatorStyle: "dot" | "ring" | "bar";
  showCompletedTasks: boolean;
  onSelect: (dateStr: string) => void;
  onOpenTasks: (dateStr: string, anchor: AnchorPoint) => void;
  onKeyNavigate: (dateStr: string, key: string) => void;
  buttonRef?: (el: HTMLButtonElement | null) => void;
}

export function CalendarDate({
  cell,
  theme,
  isSelected,
  tasks,
  holidays,
  showHolidays,
  showTaskIndicators,
  taskIndicatorStyle,
  showCompletedTasks,
  onSelect,
  onOpenTasks,
  onKeyNavigate,
  buttonRef,
}: CalendarDateProps) {
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapRef = useRef<number>(0);

  const visibleTasks = showCompletedTasks
    ? tasks
    : tasks.filter((t) => !t.completed);
  const incompleteCount = tasks.filter((t) => !t.completed).length;
  const completedCount = tasks.filter((t) => t.completed).length;
  const hasVisibleTasks = showTaskIndicators && visibleTasks.length > 0;
  const hasHoliday = showHolidays && holidays.length > 0;

  const getAnchorFromEl = (el: HTMLElement): AnchorPoint => {
    const rect = el.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLButtonElement>) => {
    const target = e.currentTarget;
    longPressTimer.current = setTimeout(() => {
      onOpenTasks(cell.dateStr, getAnchorFromEl(target));
    }, 520);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLButtonElement>) => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    const now = Date.now();
    if (now - lastTapRef.current < 320) {
      e.preventDefault();
      onOpenTasks(cell.dateStr, getAnchorFromEl(e.currentTarget));
      lastTapRef.current = 0;
    } else {
      lastTapRef.current = now;
    }
  };

  const handleTouchCancel = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const ariaParts = [cell.dateStr];
  if (cell.isToday) ariaParts.push("Today");
  if (hasHoliday) ariaParts.push(`Holidays: ${holidays.map((h) => h.name).join(", ")}`);
  if (incompleteCount > 0) ariaParts.push(`${incompleteCount} open tasks`);
  if (completedCount > 0) ariaParts.push(`${completedCount} completed tasks`);

  return (
    <div role="gridcell" aria-selected={isSelected} className="flex items-center justify-center">
      <button
        ref={buttonRef}
        type="button"
        data-date={cell.dateStr}
        aria-label={ariaParts.join(" · ")}
        title={
          hasHoliday
            ? `${holidays.map((h) => h.name).join(" • ")} — Double-click for tasks`
            : "Click to select · Double-click for tasks"
        }
        onClick={() => onSelect(cell.dateStr)}
        onDoubleClick={(e) => onOpenTasks(cell.dateStr, getAnchorFromEl(e.currentTarget))}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenTasks(cell.dateStr, getAnchorFromEl(e.currentTarget));
          } else if (
            e.key === "ArrowLeft" ||
            e.key === "ArrowRight" ||
            e.key === "ArrowUp" ||
            e.key === "ArrowDown"
          ) {
            e.preventDefault();
            onKeyNavigate(cell.dateStr, e.key);
          }
        }}
        className={`calendar-date-button relative flex h-10 w-10 flex-col items-center justify-center rounded-full text-sm tabular-nums transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-accent)] sm:h-11 sm:w-11 ${
          !cell.isCurrentMonth ? "opacity-30 hover:opacity-55" : "opacity-100"
        }`}
        style={{
          color: cell.isToday ? theme.accentColor : theme.foregroundColor,
          fontWeight: cell.isToday || isSelected ? 600 : 400,
          textShadow: theme.shadowCSS,
          backgroundColor: isSelected
            ? theme.isDarkBackground
              ? "rgba(255,255,255,0.14)"
              : "rgba(18,22,28,0.11)"
            : "transparent",
        }}
      >
        {/* Subtle circular indicator for Today or Holiday (reference-inspired thin ring) */}
        {(cell.isToday || hasHoliday) && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-1 rounded-full border transition-colors"
            style={{
              borderColor: cell.isToday
                ? theme.accentColor
                : theme.foregroundColor,
              opacity: cell.isToday ? 0.92 : 0.45,
            }}
          />
        )}

        <span className="relative z-10 leading-none">{cell.day}</span>

        {/* Task indicator dot/bar/ring below date */}
        {hasVisibleTasks && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 flex items-center justify-center gap-0.5"
          >
            {taskIndicatorStyle === "bar" ? (
              <span
                className="h-0.5 w-3 rounded-full"
                style={{
                  backgroundColor:
                    incompleteCount > 0 ? theme.accentColor : theme.mutedTextColor,
                }}
              />
            ) : taskIndicatorStyle === "ring" ? (
              <span
                className="h-1.5 w-1.5 rounded-full border"
                style={{
                  borderColor:
                    incompleteCount > 0 ? theme.accentColor : theme.mutedTextColor,
                }}
              />
            ) : (
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{
                  backgroundColor:
                    incompleteCount > 0 ? theme.accentColor : theme.mutedTextColor,
                }}
              />
            )}
          </span>
        )}
      </button>
    </div>
  );
}
