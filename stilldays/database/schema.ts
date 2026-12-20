import Dexie, { type EntityTable } from "dexie";
import type {
  AnalysisCacheEntry,
  CustomHoliday,
  ImageAsset,
  Task,
  UserPreferences,
  WallpaperPack,
} from "@/types";

export interface SyncQueueItem {
  id: string;
  entityType: "task" | "pack" | "preference" | "holiday";
  entityId: string;
  operation: "upsert" | "delete";
  payload?: unknown;
  createdAt: string;
}

export class StilldaysDatabase extends Dexie {
  packs!: EntityTable<WallpaperPack, "id">;
  imageAssets!: EntityTable<ImageAsset, "id">;
  tasks!: EntityTable<Task, "id">;
  customHolidays!: EntityTable<CustomHoliday, "id">;
  preferences!: EntityTable<UserPreferences, "id">;
  analysisCache!: EntityTable<AnalysisCacheEntry, "cacheKey">;
  syncQueue!: EntityTable<SyncQueueItem, "id">;

  constructor() {
    super("stilldays-db");

    this.version(1).stores({
      packs: "id, type, status, category, updatedAt",
      imageAssets: "id, contentHash, createdAt",
      tasks: "id, date, completed, recurringSeriesId, sortOrder",
      customHolidays: "id, date, annual, type",
      preferences: "id",
      analysisCache: "cacheKey, contentHash, analysisVersion, createdAt",
      syncQueue: "id, entityType, entityId, createdAt",
    });
  }
}
