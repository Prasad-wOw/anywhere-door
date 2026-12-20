import Holidays from "date-holidays";
import type { CustomHoliday, HolidayEntry, MonthIndex } from "@/types";
import { formatDateISO } from "./dates";

export interface HolidayRegionOption {
  code: string;
  label: string;
  group: "Asia" | "Americas" | "Europe";
}

export const SUPPORTED_HOLIDAY_REGIONS: HolidayRegionOption[] = [
  { code: "IN", label: "India", group: "Asia" },
  { code: "CN", label: "China", group: "Asia" },
  { code: "US", label: "United States", group: "Americas" },
  { code: "GB", label: "United Kingdom", group: "Europe" },
  { code: "FR", label: "France", group: "Europe" },
  { code: "DE", label: "Germany", group: "Europe" },
  { code: "IT", label: "Italy", group: "Europe" },
  { code: "ES", label: "Spain", group: "Europe" },
  { code: "NL", label: "Netherlands", group: "Europe" },
  { code: "GR", label: "Greece", group: "Europe" },
];

const holidayInstances = new Map<string, Holidays>();
const yearCache = new Map<string, HolidayEntry[]>();

function getHolidayEngine(regionCode: string): Holidays | null {
  if (!holidayInstances.has(regionCode)) {
    try {
      const hd = new Holidays(regionCode);
      holidayInstances.set(regionCode, hd);
    } catch {
      return null;
    }
  }
  return holidayInstances.get(regionCode) ?? null;
}

/**
 * Returns verified year-specific holidays for the requested regions.
 * Never fabricates or hardcodes unverified dates.
 */
export function getHolidaysForYear(
  year: number,
  regionCodes: string[],
  customHolidays: CustomHoliday[] = []
): HolidayEntry[] {
  const entries: HolidayEntry[] = [];

  for (const region of regionCodes) {
    if (!region) continue;
    const cacheKey = `${region}:${year}`;
    let regionalList = yearCache.get(cacheKey);

    if (!regionalList) {
      regionalList = [];
      const engine = getHolidayEngine(region);
      if (engine) {
        try {
          const raw = engine.getHolidays(year);
          for (const item of raw) {
            // `item.date` from date-holidays starts with YYYY-MM-DD
            const dateMatch = /^(\d{4}-\d{2}-\d{2})/.exec(item.date);
            if (!dateMatch) continue;
            regionalList.push({
              date: dateMatch[1],
              name: item.name,
              region,
              type:
                item.type === "public"
                  ? "public"
                  : item.type === "observance"
                    ? "observance"
                    : "cultural",
            });
          }
        } catch {
          // If a specific region/year fails, return empty rather than unverified dates
        }
      }
      yearCache.set(cacheKey, regionalList);
    }

    entries.push(...regionalList);
  }

  for (const custom of customHolidays) {
    if (custom.annual) {
      const mmdd = custom.date.length === 5 ? custom.date : custom.date.slice(5, 10);
      const [mmStr, ddStr] = mmdd.split("-");
      const mm = Number(mmStr) - 1;
      const dd = Number(ddStr);
      if (!Number.isNaN(mm) && !Number.isNaN(dd) && mm >= 0 && mm <= 11 && dd >= 1 && dd <= 31) {
        entries.push({
          date: formatDateISO(year, mm as MonthIndex, dd),
          name: custom.name,
          region: "Personal",
          type: "custom",
        });
      }
    } else if (custom.date.startsWith(`${year}-`)) {
      entries.push({
        date: custom.date,
        name: custom.name,
        region: "Personal",
        type: "custom",
      });
    }
  }

  return entries;
}

export function getHolidaysForMonth(
  year: number,
  month: MonthIndex,
  regionCodes: string[],
  customHolidays: CustomHoliday[] = []
): Map<string, HolidayEntry[]> {
  const prefix = `${year}-${String(month + 1).padStart(2, "0")}-`;
  const all = getHolidaysForYear(year, regionCodes, customHolidays);
  const map = new Map<string, HolidayEntry[]>();

  for (const h of all) {
    if (!h.date.startsWith(prefix)) continue;
    const list = map.get(h.date) ?? [];
    // Deduplicate identical names on the same date
    if (!list.some((existing) => existing.name === h.name)) {
      list.push(h);
      map.set(h.date, list);
    }
  }

  return map;
}
