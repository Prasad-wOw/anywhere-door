import { create } from "zustand";
import type { MonthIndex } from "@/types";
import { addMonths, getTodayLocalISO, parseDateISO } from "@/lib/dates";
import { usePreferenceStore } from "./preference-store";

export interface AnchorPoint {
  x: number;
  y: number;
}

interface CalendarStoreState {
  selectedDate: string | null;
  editingDate: string | null;
  editorAnchor: AnchorPoint | null;
  customizeDrawerOpen: boolean;
  monthJumpOpen: boolean;
  selectDate: (dateStr: string | null) => void;
  openTaskEditor: (dateStr: string, anchor?: AnchorPoint) => void;
  closeTaskEditor: () => void;
  setCustomizeDrawerOpen: (open: boolean) => void;
  setMonthJumpOpen: (open: boolean) => void;
  navigateMonth: (delta: number) => void;
  navigateYear: (delta: number) => void;
  goToMonthYear: (month: MonthIndex, year: number) => void;
  goToToday: () => void;
}

export const useCalendarStore = create<CalendarStoreState>((set) => ({
  selectedDate: null,
  editingDate: null,
  editorAnchor: null,
  customizeDrawerOpen: false,
  monthJumpOpen: false,

  selectDate: (dateStr) => set({ selectedDate: dateStr }),

  openTaskEditor: (dateStr, anchor) => {
    try {
      const { year, month } = parseDateISO(dateStr);
      const { selectedMonth, selectedYear } = usePreferenceStore.getState().prefs;
      if (year !== selectedYear || month !== selectedMonth) {
        usePreferenceStore.getState().setSelectedMonthYear(month, year);
      }
    } catch {
      // Ignore malformed date
    }
    set({
      selectedDate: dateStr,
      editingDate: dateStr,
      editorAnchor: anchor ?? null,
    });
  },

  closeTaskEditor: () => set({ editingDate: null, editorAnchor: null }),

  setCustomizeDrawerOpen: (open) => set({ customizeDrawerOpen: open }),

  setMonthJumpOpen: (open) => set({ monthJumpOpen: open }),

  navigateMonth: (delta) => {
    const { selectedMonth, selectedYear } = usePreferenceStore.getState().prefs;
    const next = addMonths(selectedYear, selectedMonth, delta);
    usePreferenceStore.getState().setSelectedMonthYear(next.month, next.year);
  },

  navigateYear: (delta) => {
    const { selectedMonth, selectedYear } = usePreferenceStore.getState().prefs;
    const clampedYear = Math.max(1900, Math.min(2200, selectedYear + delta));
    usePreferenceStore.getState().setSelectedMonthYear(selectedMonth, clampedYear);
  },

  goToMonthYear: (month, year) => {
    usePreferenceStore.getState().setSelectedMonthYear(month, year);
  },

  goToToday: () => {
    const today = getTodayLocalISO();
    const { year, month } = parseDateISO(today);
    usePreferenceStore.getState().setSelectedMonthYear(month, year);
    set({ selectedDate: today });
  },
}));
