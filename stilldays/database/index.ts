import { StilldaysDatabase } from "./schema";

let instance: StilldaysDatabase | null = null;

export function getDb(): StilldaysDatabase {
  if (!instance) {
    instance = new StilldaysDatabase();
  }
  return instance;
}

export const db = new Proxy({} as StilldaysDatabase, {
  get(_target, prop) {
    const database = getDb();
    const value = (database as unknown as Record<string | symbol, unknown>)[prop];
    return typeof value === "function" ? value.bind(database) : value;
  },
});

export async function getStorageEstimate(): Promise<{
  usedBytes: number;
  quotaBytes: number;
  percentUsed: number;
}> {
  if (typeof navigator !== "undefined" && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      const used = est.usage ?? 0;
      const quota = est.quota ?? 0;
      return {
        usedBytes: used,
        quotaBytes: quota,
        percentUsed: quota > 0 ? Math.round((used / quota) * 100) : 0,
      };
    } catch {
      // Fallback below
    }
  }
  return { usedBytes: 0, quotaBytes: 0, percentUsed: 0 };
}
