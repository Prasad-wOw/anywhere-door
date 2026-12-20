import { describe, expect, it } from "vitest";
import {
  addMonths,
  buildCalendarMatrix,
  formatDateISO,
  getDaysInMonth,
  getISOWeekNumber,
  getWeekdayLabels,
  isLeapYear,
  parseDateISO,
  shiftDateISO,
} from "@/lib/dates";
import { getHolidaysForMonth } from "@/lib/holidays";

describe("Calendar date calculations", () => {
  it("handles leap years and non-leap years accurately", () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2026)).toBe(false);

    expect(getDaysInMonth(2024, 1)).toBe(29);
    expect(getDaysInMonth(2026, 1)).toBe(28);
    expect(getDaysInMonth(2100, 1)).toBe(28);
  });

  it("computes all twelve month lengths correctly", () => {
    const expected2026 = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    expected2026.forEach((days, m) => {
      expect(getDaysInMonth(2026, m as 0)).toBe(days);
    });
  });

  it("supports 4-row, 5-row, and 6-row month matrices", () => {
    // Feb 2021 started on Monday and had 28 days -> exact 4 rows when Monday-first
    const feb2021 = buildCalendarMatrix(2021, 1, 1);
    expect(feb2021.rowCount).toBe(4);
    expect(feb2021.weeks[0][0].day).toBe(1);
    expect(feb2021.weeks[3][6].day).toBe(28);

    // Aug 2026 starts on Saturday (31 days) -> 6 rows when Monday-first
    const aug2026 = buildCalendarMatrix(2026, 7, 1);
    expect(aug2026.rowCount).toBe(6);

    // March 2026 starts on Sunday -> 5 rows when Sunday-first
    const mar2026Sun = buildCalendarMatrix(2026, 2, 0);
    expect(mar2026Sun.rowCount).toBe(5);
    expect(mar2026Sun.weeks[0][0].day).toBe(1);
  });

  it("navigates across year boundaries cleanly", () => {
    expect(addMonths(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(addMonths(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
    expect(addMonths(2026, 5, 12)).toEqual({ year: 2027, month: 5 });
  });

  it("handles local YYYY-MM-DD strings without UTC drift", () => {
    const parsed = parseDateISO("2026-12-05");
    expect(parsed).toEqual({ year: 2026, month: 11, day: 5 });
    expect(formatDateISO(2026, 11, 5)).toBe("2026-12-05");
    expect(shiftDateISO("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDateISO("2024-02-28", 1)).toBe("2024-02-29");
    expect(shiftDateISO("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("orders weekday labels by Monday-first vs Sunday-first", () => {
    const mon = getWeekdayLabels("en-US", 1, "short");
    const sun = getWeekdayLabels("en-US", 0, "short");
    expect(mon[0].toLowerCase()).toContain("mon");
    expect(sun[0].toLowerCase()).toContain("sun");
  });

  it("calculates ISO week numbers accurately", () => {
    expect(getISOWeekNumber(2026, 0, 1)).toBe(1);
    expect(getISOWeekNumber(2024, 0, 1)).toBe(1);
  });

  it("loads verified regional holidays independently of packs", () => {
    const usJan = getHolidaysForMonth(2026, 0, ["US"]);
    expect(usJan.get("2026-01-01")?.some((h) => h.name.toLowerCase().includes("new year"))).toBe(
      true
    );
  });
});
