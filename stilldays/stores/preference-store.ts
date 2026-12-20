import { create } from "zustand";
import type {
  MonthIndex,
  TaskPriority,
  ThemeOverrides,
  UserPreferences,
} from "@/types";
import { loadPreferences, persistPreferences } from "@/database/repositories/preferences-repo";

function getInitialPreferences(): UserPreferences {
  const now = new Date();
  return {
    id: "default",
    activePackId: "pack-indian-heritage",
    recentPackIds: ["pack-indian-heritage"],
    selectedMonth: now.getMonth() as MonthIndex,
    selectedYear: now.getFullYear(),
    locale: typeof navigator !== "undefined" ? navigator.language || "en-US" : "en-US",
    firstDayOfWeek: 1,
    holidayRegions: ["IN"],
    showHolidays: true,
    showWeekNumbers: false,
    dateFormat: "dmy",
    calendarScale: 1,
    adaptiveThemeEnabled: true,
    animationEnabled: true,
    animationSpeed: "calm",
    reducedMotion: false,
    ambientEffectsEnabled: false,
    immersiveMode: false,
    pureWallpaperMode: false,
    taskIndicatorStyle: "dot",
    showCompletedTasks: true,
    defaultTaskPriority: "medium",
    wallpaperQuality: "high",
    themeOverrides: {},
    updatedAt: new Date().toISOString(),
  };
}

interface PreferenceStoreState {
  prefs: UserPreferences;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  updatePrefs: (partial: Partial<UserPreferences>) => void;
  setActivePack: (packId: string) => void;
  setSelectedMonthYear: (month: MonthIndex, year: number) => void;
  updateGlobalOverrides: (overrides: ThemeOverrides) => void;
  resetGlobalOverrides: () => void;
  toggleImmersiveMode: (force?: boolean) => void;
  togglePureWallpaperMode: (force?: boolean) => void;
  resetAllPreferences: () => void;
}

export const usePreferenceStore = create<PreferenceStoreState>((set, get) => ({
  prefs: getInitialPreferences(),
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    const saved = await loadPreferences();
    const systemReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (saved) {
      set({
        prefs: {
          ...getInitialPreferences(),
          ...saved,
          immersiveMode: false,
          pureWallpaperMode: false,
          reducedMotion: saved.reducedMotion || systemReducedMotion,
        },
        hydrated: true,
      });
    } else {
      set((state) => ({
        prefs: {
          ...state.prefs,
          reducedMotion: systemReducedMotion,
        },
        hydrated: true,
      }));
    }
  },

  updatePrefs: (partial) => {
    set((state) => {
      const next: UserPreferences = {
        ...state.prefs,
        ...partial,
        updatedAt: new Date().toISOString(),
      };
      void persistPreferences(next);
      return { prefs: next };
    });
  },

  setActivePack: (packId) => {
    set((state) => {
      const recent = [
        packId,
        ...state.prefs.recentPackIds.filter((id) => id !== packId),
      ].slice(0, 6);
      const next: UserPreferences = {
        ...state.prefs,
        activePackId: packId,
        recentPackIds: recent,
        updatedAt: new Date().toISOString(),
      };
      void persistPreferences(next);
      return { prefs: next };
    });
  },

  setSelectedMonthYear: (month, year) => {
    set((state) => {
      const next: UserPreferences = {
        ...state.prefs,
        selectedMonth: month,
        selectedYear: year,
        updatedAt: new Date().toISOString(),
      };
      void persistPreferences(next);
      return { prefs: next };
    });
  },

  updateGlobalOverrides: (overrides) => {
    set((state) => {
      const next: UserPreferences = {
        ...state.prefs,
        themeOverrides: {
          ...state.prefs.themeOverrides,
          ...overrides,
        },
        updatedAt: new Date().toISOString(),
      };
      void persistPreferences(next);
      return { prefs: next };
    });
  },

  resetGlobalOverrides: () => {
    set((state) => {
      const next: UserPreferences = {
        ...state.prefs,
        themeOverrides: {},
        updatedAt: new Date().toISOString(),
      };
      void persistPreferences(next);
      return { prefs: next };
    });
  },

  toggleImmersiveMode: (force) => {
    set((state) => {
      const nextMode = force ?? !state.prefs.immersiveMode;
      return {
        prefs: {
          ...state.prefs,
          immersiveMode: nextMode,
          pureWallpaperMode: nextMode ? state.prefs.pureWallpaperMode : false,
        },
      };
    });
  },

  togglePureWallpaperMode: (force) => {
    set((state) => ({
      prefs: {
        ...state.prefs,
        pureWallpaperMode: force ?? !state.prefs.pureWallpaperMode,
      },
    }));
  },

  resetAllPreferences: () => {
    const fresh = getInitialPreferences();
    void persistPreferences(fresh);
    set({ prefs: fresh });
  },
}));

export type { TaskPriority };
