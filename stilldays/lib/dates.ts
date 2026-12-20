import type { MonthIndex, MonthSlug } from "@/types";

export const MONTH_SLUGS: readonly MonthSlug[] = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
] as const;

export const MONTH_NAMES: readonly string[] = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export interface CalendarCell {
  /** YYYY-MM-DD in local calendar coordinates */
  dateStr: string;
  year: number;
  month: MonthIndex;
  day: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
  /** ISO 8601 week number (1..53) */
  weekNumber: number;
}

export interface CalendarMatrix {
  year: number;
  month: MonthIndex;
  weeks: CalendarCell[][];
  rowCount: 4 | 5 | 6;
}

/**
 * Formats year, 0-based month, and 1-based day into a local YYYY-MM-DD string
 * without any UTC conversion.
 */
export function formatDateISO(year: number, month: MonthIndex, day: number): string {
  const y = String(year).padStart(4, "0");
  const m = String(month + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Parses a YYYY-MM-DD string strictly as local calendar components.
 */
export function parseDateISO(dateStr: string): { year: number; month: MonthIndex; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid ISO date string: "${dateStr}"`);
  }
  const year = Number(match[1]);
  const month = (Number(match[2]) - 1) as MonthIndex;
  const day = Number(match[3]);
  if (month < 0 || month > 11 || day < 1 || day > getDaysInMonth(year, month)) {
    throw new Error(`Out-of-range ISO date: "${dateStr}"`);
  }
  return { year, month, day };
}

export function getTodayLocalISO(now: Date = new Date()): string {
  return formatDateISO(now.getFullYear(), now.getMonth() as MonthIndex, now.getDate());
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonth(year: number, month: MonthIndex): number {
  switch (month) {
    case 1:
      return isLeapYear(year) ? 29 : 28;
    case 3:
    case 5:
    case 8:
    case 10:
      return 30;
    default:
      return 31;
  }
}

/**
 * Returns day of week: 0 = Sunday .. 6 = Saturday.
 */
export function getWeekdayOfDate(year: number, month: MonthIndex, day: number): number {
  return new Date(year, month, day, 12, 0, 0, 0).getDay();
}

/**
 * Computes the ISO-8601 week number (Monday-based week, week 1 contains Jan 4).
 */
export function getISOWeekNumber(year: number, month: MonthIndex, day: number): number {
  const target = new Date(Date.UTC(year, month, day));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/**
 * Builds the calendar matrix for a given year and 0-based month.
 * Only renders as many rows (4, 5, or 6) as the month actually spans.
 */
export function buildCalendarMatrix(
  year: number,
  month: MonthIndex,
  firstDayOfWeek: 0 | 1 = 1,
  todayISO: string = getTodayLocalISO()
): CalendarMatrix {
  const daysInMonth = getDaysInMonth(year, month);
  const firstWeekday = getWeekdayOfDate(year, month, 1); // 0..6
  const leadingEmptyDays = (firstWeekday - firstDayOfWeek + 7) % 7;
  const totalSlots = leadingEmptyDays + daysInMonth;
  const rowCount = Math.ceil(totalSlots / 7) as 4 | 5 | 6;
  const totalCells = rowCount * 7;

  const prevMonth = ((month + 11) % 12) as MonthIndex;
  const prevYear = month === 0 ? year - 1 : year;
  const daysInPrevMonth = getDaysInMonth(prevYear, prevMonth);

  const nextMonth = ((month + 1) % 12) as MonthIndex;
  const nextYear = month === 11 ? year + 1 : year;

  const cells: CalendarCell[] = [];

  for (let idx = 0; idx < totalCells; idx++) {
    let cellYear = year;
    let cellMonth = month;
    let cellDay: number;
    let isCurrentMonth = true;

    if (idx < leadingEmptyDays) {
      isCurrentMonth = false;
      cellYear = prevYear;
      cellMonth = prevMonth;
      cellDay = daysInPrevMonth - leadingEmptyDays + idx + 1;
    } else if (idx >= leadingEmptyDays + daysInMonth) {
      isCurrentMonth = false;
      cellYear = nextYear;
      cellMonth = nextMonth;
      cellDay = idx - (leadingEmptyDays + daysInMonth) + 1;
    } else {
      cellDay = idx - leadingEmptyDays + 1;
    }

    const weekday = getWeekdayOfDate(cellYear, cellMonth, cellDay);
    const dateStr = formatDateISO(cellYear, cellMonth, cellDay);

    cells.push({
      dateStr,
      year: cellYear,
      month: cellMonth,
      day: cellDay,
      isCurrentMonth,
      isToday: dateStr === todayISO,
      isWeekend: weekday === 0 || weekday === 6,
      weekNumber: getISOWeekNumber(cellYear, cellMonth, cellDay),
    });
  }

  const weeks: CalendarCell[][] = [];
  for (let r = 0; r < rowCount; r++) {
    weeks.push(cells.slice(r * 7, r * 7 + 7));
  }

  return { year, month, weeks, rowCount };
}

/**
 * Returns locale-specific uppercase short weekday labels ordered by firstDayOfWeek.
 */
export function getWeekdayLabels(
  locale: string = "en-US",
  firstDayOfWeek: 0 | 1 = 1,
  style: "short" | "narrow" | "long" = "short"
): string[] {
  // 2024-01-07 is a Sunday; 2024-01-08 is a Monday
  const baseSunday = new Date(2024, 0, 7, 12, 0, 0);
  const formatter = new Intl.DateTimeFormat(locale, { weekday: style });
  const labels: string[] = [];

  for (let i = 0; i < 7; i++) {
    const offset = (firstDayOfWeek + i) % 7;
    const d = new Date(baseSunday);
    d.setDate(baseSunday.getDate() + offset);
    labels.push(formatter.format(d));
  }
  return labels;
}

export function getMonthDisplayName(
  month: MonthIndex,
  locale: string = "en-US",
  format: "long" | "short" = "long"
): string {
  try {
    return new Intl.DateTimeFormat(locale, { month: format }).format(
      new Date(2024, month, 15, 12, 0, 0)
    );
  } catch {
    return MONTH_NAMES[month];
  }
}

export function addMonths(
  year: number,
  month: MonthIndex,
  delta: number
): { year: number; month: MonthIndex } {
  const totalMonths = year * 12 + month + delta;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (((totalMonths % 12) + 12) % 12) as MonthIndex;
  return { year: nextYear, month: nextMonth };
}

export function shiftDateISO(dateStr: string, daysDelta: number): string {
  const { year, month, day } = parseDateISO(dateStr);
  const d = new Date(year, month, day + daysDelta, 12, 0, 0, 0);
  return formatDateISO(d.getFullYear(), d.getMonth() as MonthIndex, d.getDate());
}

export function formatHumanDate(
  dateStr: string,
  locale: string = "en-US",
  includeWeekday: boolean = true
): string {
  const { year, month, day } = parseDateISO(dateStr);
  const d = new Date(year, month, day, 12, 0, 0, 0);
  return new Intl.DateTimeFormat(locale, {
    weekday: includeWeekday ? "long" : undefined,
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(d);
}

export function getMonthSlug(month: MonthIndex): MonthSlug {
  return MONTH_SLUGS[month];
}

export function getMonthIndexFromSlug(slug: string): MonthIndex | null {
  const normalized = slug.trim().toLowerCase() as MonthSlug;
  const idx = MONTH_SLUGS.indexOf(normalized);
  return idx >= 0 ? (idx as MonthIndex) : null;
}
