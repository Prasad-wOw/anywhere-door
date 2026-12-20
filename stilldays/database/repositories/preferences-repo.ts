import { db } from "@/database";
import type { UserPreferences } from "@/types";

const PREFS_KEY = "stilldays:preferences:v1";

export async function loadPreferences(): Promise<UserPreferences | null> {
  if (typeof window !== "undefined") {
    try {
      const fromDb = await db.preferences.get("default");
      if (fromDb) return fromDb;
    } catch {
      // Fallback to localStorage
    }
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      if (raw) {
        return JSON.parse(raw) as UserPreferences;
      }
    } catch {
      // Ignore parse failures
    }
  }
  return null;
}

export async function persistPreferences(prefs: UserPreferences): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors on lightweight preference mirror
  }
  try {
    await db.preferences.put(prefs);
  } catch {
    // Ignore IndexedDB error if unavailable
  }
}
