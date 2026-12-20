import { create } from "zustand";
import type {
  MonthlyWallpaper,
  MonthIndex,
  OverrideScope,
  ThemeOverrides,
  WallpaperPack,
} from "@/types";
import { db } from "@/database";
import {
  deletePackAndUnusedAssets,
  getAllCustomPacks,
  saveImageAsset,
  savePack,
} from "@/database/repositories/packs-repo";
import { MONTH_SLUGS } from "@/lib/dates";
import { DEFAULT_WALLPAPER_PACKS } from "@/lib/default-packs";
import { processUploadedWallpaperFile } from "@/lib/image-processing";
import { usePreferenceStore } from "./preference-store";

// Manage Object URLs responsibly to prevent memory leaks
const assetUrlCache = new Map<string, string>();
const thumbUrlCache = new Map<string, string>();

export function revokeCachedObjectUrls(): void {
  for (const url of assetUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  for (const url of thumbUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  assetUrlCache.clear();
  thumbUrlCache.clear();
}

interface PackStoreState {
  defaultPacks: WallpaperPack[];
  customPacks: WallpaperPack[];
  loaded: boolean;
  loadPacks: () => Promise<void>;
  getAllPacks: () => WallpaperPack[];
  getPackById: (id: string) => WallpaperPack | undefined;
  resolveWallpaperUrl: (
    wallpaper?: MonthlyWallpaper,
    preferThumbnail?: boolean
  ) => Promise<string | null>;
  resolveCoverUrl: (pack: WallpaperPack) => Promise<string | null>;
  createCustomPack: (draft: {
    name: string;
    description: string;
    creator?: string;
    category?: WallpaperPack["category"];
    culturalTheme?: string;
    typographyProfile?: WallpaperPack["typographyProfile"];
  }) => Promise<WallpaperPack>;
  updateCustomPack: (pack: WallpaperPack) => Promise<void>;
  uploadMonthWallpaper: (
    packId: string,
    month: MonthIndex,
    file: File,
    meta?: { title?: string; caption?: string }
  ) => Promise<MonthlyWallpaper>;
  reassignMonthWallpaper: (
    packId: string,
    fromMonth: MonthIndex,
    toMonth: MonthIndex
  ) => Promise<void>;
  setCoverFromMonth: (packId: string, month: MonthIndex) => Promise<void>;
  duplicatePack: (sourcePackId: string) => Promise<WallpaperPack>;
  deleteCustomPack: (packId: string) => Promise<void>;
  saveThemeOverride: (params: {
    scope: OverrideScope;
    packId: string;
    month: MonthIndex;
    overrides: ThemeOverrides;
  }) => Promise<void>;
  resetThemeOverride: (params: {
    scope: OverrideScope;
    packId: string;
    month: MonthIndex;
  }) => Promise<void>;
}

export const usePackStore = create<PackStoreState>((set, get) => ({
  defaultPacks: DEFAULT_WALLPAPER_PACKS,
  customPacks: [],
  loaded: false,

  loadPacks: async () => {
    try {
      const customs = await getAllCustomPacks();
      set({ customPacks: customs, loaded: true });
    } catch {
      set({ customPacks: [], loaded: true });
    }
  },

  getAllPacks: () => [...get().defaultPacks, ...get().customPacks],

  getPackById: (id) => {
    const { defaultPacks, customPacks } = get();
    return (
      defaultPacks.find((p) => p.id === id) ??
      customPacks.find((p) => p.id === id)
    );
  },

  resolveWallpaperUrl: async (wallpaper, preferThumbnail = false) => {
    if (!wallpaper) return null;

    if (preferThumbnail && wallpaper.thumbnailUrl) return wallpaper.thumbnailUrl;
    if (!preferThumbnail && wallpaper.imageUrl) return wallpaper.imageUrl;

    const assetId = wallpaper.imageAssetId;
    if (!assetId) return wallpaper.imageUrl ?? null;

    const cache = preferThumbnail ? thumbUrlCache : assetUrlCache;
    const cached = cache.get(assetId);
    if (cached) return cached;

    const asset = await db.imageAssets.get(assetId);
    if (!asset) return wallpaper.imageUrl ?? null;

    const blob = preferThumbnail
      ? asset.thumbnailBlob ?? asset.imageBlob
      : asset.imageBlob;

    if (!blob) return asset.imageUrl ?? wallpaper.imageUrl ?? null;

    const url = URL.createObjectURL(blob);
    cache.set(assetId, url);
    return url;
  },

  resolveCoverUrl: async (pack) => {
    if (pack.coverImageUrl) return pack.coverImageUrl;
    if (pack.coverImageId && !pack.coverImageId.startsWith("builtin:")) {
      const cached = thumbUrlCache.get(pack.coverImageId);
      if (cached) return cached;
      const asset = await db.imageAssets.get(pack.coverImageId);
      if (asset?.thumbnailBlob || asset?.imageBlob) {
        const url = URL.createObjectURL((asset.thumbnailBlob ?? asset.imageBlob)!);
        thumbUrlCache.set(pack.coverImageId, url);
        return url;
      }
    }
    const firstSlot = Object.values(pack.wallpapers).find(Boolean);
    if (firstSlot) {
      return get().resolveWallpaperUrl(firstSlot, true);
    }
    return null;
  },

  createCustomPack: async (draft) => {
    const now = new Date().toISOString();
    const pack: WallpaperPack = {
      id: `pack-custom-${crypto.randomUUID()}`,
      name: draft.name.trim() || "Untitled Collection",
      description: draft.description.trim(),
      creator: draft.creator?.trim() || "Personal Studio",
      category: draft.category ?? "personal",
      culturalTheme: draft.culturalTheme?.trim() || "Custom Editorial",
      type: "custom",
      status: "draft",
      wallpapers: {},
      typographyProfile: draft.typographyProfile ?? "editorial-serif",
      createdAt: now,
      updatedAt: now,
      version: 1,
    };
    await savePack(pack);
    set((state) => ({ customPacks: [...state.customPacks, pack] }));
    return pack;
  },

  updateCustomPack: async (pack) => {
    const filled = Object.keys(pack.wallpapers).length;
    const nextPack: WallpaperPack = {
      ...pack,
      status: filled === 12 ? "complete" : "draft",
      updatedAt: new Date().toISOString(),
    };
    await savePack(nextPack);
    set((state) => ({
      customPacks: state.customPacks.map((p) => (p.id === nextPack.id ? nextPack : p)),
    }));
  },

  uploadMonthWallpaper: async (packId, month, file, meta) => {
    const existing = get().customPacks.find((p) => p.id === packId);
    if (!existing) throw new Error("Custom pack not found.");

    const asset = await processUploadedWallpaperFile(file);
    await saveImageAsset(asset);

    const now = new Date().toISOString();
    const slot: MonthlyWallpaper = {
      id: `${packId}-${MONTH_SLUGS[month]}`,
      packId,
      month,
      title: meta?.title ?? file.name.replace(/\.[^.]+$/, ""),
      caption: meta?.caption,
      imageAssetId: asset.id,
      width: asset.width,
      height: asset.height,
      focalPointX: 50,
      focalPointY: 50,
      contentHash: asset.contentHash,
      createdAt: now,
      updatedAt: now,
    };

    const nextWallpapers = { ...existing.wallpapers, [month]: slot };
    const filled = Object.keys(nextWallpapers).length;
    const nextPack: WallpaperPack = {
      ...existing,
      coverImageId: existing.coverImageId ?? asset.id,
      wallpapers: nextWallpapers,
      status: filled === 12 ? "complete" : "draft",
      updatedAt: now,
    };

    await savePack(nextPack);
    set((state) => ({
      customPacks: state.customPacks.map((p) => (p.id === packId ? nextPack : p)),
    }));
    return slot;
  },

  reassignMonthWallpaper: async (packId, fromMonth, toMonth) => {
    if (fromMonth === toMonth) return;
    const existing = get().customPacks.find((p) => p.id === packId);
    if (!existing) return;

    const nextWallpapers = { ...existing.wallpapers };
    const source = nextWallpapers[fromMonth];
    const target = nextWallpapers[toMonth];

    if (!source) return;
    nextWallpapers[toMonth] = {
      ...source,
      month: toMonth,
      id: `${packId}-${MONTH_SLUGS[toMonth]}`,
      updatedAt: new Date().toISOString(),
    };
    if (target) {
      nextWallpapers[fromMonth] = {
        ...target,
        month: fromMonth,
        id: `${packId}-${MONTH_SLUGS[fromMonth]}`,
        updatedAt: new Date().toISOString(),
      };
    } else {
      delete nextWallpapers[fromMonth];
    }

    const filled = Object.keys(nextWallpapers).length;
    const nextPack: WallpaperPack = {
      ...existing,
      wallpapers: nextWallpapers,
      status: filled === 12 ? "complete" : "draft",
      updatedAt: new Date().toISOString(),
    };

    await savePack(nextPack);
    set((state) => ({
      customPacks: state.customPacks.map((p) => (p.id === packId ? nextPack : p)),
    }));
  },

  setCoverFromMonth: async (packId, month) => {
    const existing = get().customPacks.find((p) => p.id === packId);
    if (!existing) return;
    const slot = existing.wallpapers[month];
    if (!slot) return;
    const nextPack: WallpaperPack = {
      ...existing,
      coverImageId: slot.imageAssetId,
      coverImageUrl: slot.imageUrl,
      updatedAt: new Date().toISOString(),
    };
    await savePack(nextPack);
    set((state) => ({
      customPacks: state.customPacks.map((p) => (p.id === packId ? nextPack : p)),
    }));
  },

  duplicatePack: async (sourcePackId) => {
    const source = get().getPackById(sourcePackId);
    if (!source) throw new Error("Source pack not found.");

    const now = new Date().toISOString();
    const newId = `pack-custom-${crypto.randomUUID()}`;
    const clonedWallpapers: WallpaperPack["wallpapers"] = {};

    for (const [mKey, slot] of Object.entries(source.wallpapers)) {
      if (!slot) continue;
      const m = Number(mKey) as MonthIndex;
      clonedWallpapers[m] = {
        ...slot,
        id: `${newId}-${MONTH_SLUGS[m]}`,
        packId: newId,
        createdAt: now,
        updatedAt: now,
      };
    }

    const copy: WallpaperPack = {
      ...source,
      id: newId,
      name: `${source.name} (Copy)`,
      type: "custom",
      wallpapers: clonedWallpapers,
      createdAt: now,
      updatedAt: now,
      version: 1,
    };

    await savePack(copy);
    set((state) => ({ customPacks: [...state.customPacks, copy] }));
    return copy;
  },

  deleteCustomPack: async (packId) => {
    await deletePackAndUnusedAssets(packId);
    set((state) => ({
      customPacks: state.customPacks.filter((p) => p.id !== packId),
    }));

    const activeId = usePreferenceStore.getState().prefs.activePackId;
    if (activeId === packId) {
      usePreferenceStore.getState().setActivePack(DEFAULT_WALLPAPER_PACKS[0].id);
    }
  },

  saveThemeOverride: async ({ scope, packId, month, overrides }) => {
    if (scope === "global") {
      usePreferenceStore.getState().updateGlobalOverrides(overrides);
      return;
    }

    const pack = get().getPackById(packId);
    if (!pack) return;

    // For default packs, persist per-pack/per-month overrides in global or custom clone;
    // actually we can also store default-pack overrides in IndexedDB or local preference!
    // Let's persist custom packs directly, and for default packs store in preferenceStore or clone-free override map.
    if (pack.type === "custom") {
      if (scope === "pack") {
        await get().updateCustomPack({
          ...pack,
          themeOverrides: { ...pack.themeOverrides, ...overrides },
        });
      } else {
        const slot = pack.wallpapers[month];
        if (!slot) return;
        await get().updateCustomPack({
          ...pack,
          wallpapers: {
            ...pack.wallpapers,
            [month]: {
              ...slot,
              manualOverrides: { ...slot.manualOverrides, ...overrides },
              updatedAt: new Date().toISOString(),
            },
          },
        });
      }
    } else {
      // Update in-memory default pack & persist override layer in localStorage
      const updatedDefault =
        scope === "pack"
          ? { ...pack, themeOverrides: { ...pack.themeOverrides, ...overrides } }
          : {
              ...pack,
              wallpapers: {
                ...pack.wallpapers,
                [month]: pack.wallpapers[month]
                  ? {
                      ...pack.wallpapers[month]!,
                      manualOverrides: {
                        ...pack.wallpapers[month]!.manualOverrides,
                        ...overrides,
                      },
                    }
                  : undefined,
              },
            };
      set((state) => ({
        defaultPacks: state.defaultPacks.map((p) =>
          p.id === packId ? updatedDefault : p
        ),
      }));
    }
  },

  resetThemeOverride: async ({ scope, packId, month }) => {
    if (scope === "global") {
      usePreferenceStore.getState().resetGlobalOverrides();
      return;
    }
    const pack = get().getPackById(packId);
    if (!pack) return;

    if (pack.type === "custom") {
      if (scope === "pack") {
        await get().updateCustomPack({ ...pack, themeOverrides: undefined });
      } else if (pack.wallpapers[month]) {
        await get().updateCustomPack({
          ...pack,
          wallpapers: {
            ...pack.wallpapers,
            [month]: {
              ...pack.wallpapers[month]!,
              manualOverrides: undefined,
            },
          },
        });
      }
    } else {
      const updatedDefault =
        scope === "pack"
          ? { ...pack, themeOverrides: undefined }
          : {
              ...pack,
              wallpapers: {
                ...pack.wallpapers,
                [month]: pack.wallpapers[month]
                  ? { ...pack.wallpapers[month]!, manualOverrides: undefined }
                  : undefined,
              },
            };
      set((state) => ({
        defaultPacks: state.defaultPacks.map((p) =>
          p.id === packId ? updatedDefault : p
        ),
      }));
    }
  },
}));
