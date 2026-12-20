import { db } from "@/database";
import type { ImageAsset, WallpaperPack } from "@/types";

export async function getAllCustomPacks(): Promise<WallpaperPack[]> {
  return db.packs.where("type").equals("custom").toArray();
}

export async function getCustomPackById(id: string): Promise<WallpaperPack | undefined> {
  return db.packs.get(id);
}

export async function savePack(pack: WallpaperPack): Promise<void> {
  await db.packs.put(pack);
}

export async function deletePackAndUnusedAssets(packId: string): Promise<void> {
  const pack = await db.packs.get(packId);
  if (!pack) return;

  const assetIds = new Set<string>();
  if (pack.coverImageId) assetIds.add(pack.coverImageId);
  for (const w of Object.values(pack.wallpapers)) {
    if (w?.imageAssetId) assetIds.add(w.imageAssetId);
    if (w?.portraitImageAssetId) assetIds.add(w.portraitImageAssetId);
  }

  await db.packs.delete(packId);

  // Only delete assets not referenced by any remaining pack
  const remainingPacks = await db.packs.toArray();
  const stillReferenced = new Set<string>();
  for (const p of remainingPacks) {
    if (p.coverImageId) stillReferenced.add(p.coverImageId);
    for (const w of Object.values(p.wallpapers)) {
      if (w?.imageAssetId) stillReferenced.add(w.imageAssetId);
      if (w?.portraitImageAssetId) stillReferenced.add(w.portraitImageAssetId);
    }
  }

  for (const assetId of assetIds) {
    if (!stillReferenced.has(assetId)) {
      await db.imageAssets.delete(assetId);
    }
  }
}

export async function saveImageAsset(asset: ImageAsset): Promise<void> {
  await db.imageAssets.put(asset);
}

export async function getImageAsset(id: string): Promise<ImageAsset | undefined> {
  return db.imageAssets.get(id);
}
