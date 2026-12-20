import JSZip from "jszip";
import type { MonthIndex, MonthSlug, PackManifest, WallpaperPack } from "@/types";
import { db } from "@/database";
import { MONTH_SLUGS } from "./dates";

async function resolveAssetBlob(params: {
  assetId?: string;
  fallbackUrl?: string;
}): Promise<Blob | null> {
  if (params.assetId && !params.assetId.startsWith("builtin:")) {
    const asset = await db.imageAssets.get(params.assetId);
    if (asset?.imageBlob) return asset.imageBlob;
  }
  if (params.fallbackUrl) {
    try {
      const resp = await fetch(params.fallbackUrl);
      if (resp.ok) return await resp.blob();
    } catch {
      return null;
    }
  }
  return null;
}

function extensionFromMime(mime: string): string {
  if (mime.includes("png")) return "png";
  if (mime.includes("jpeg") || mime.includes("jpg")) return "jpg";
  if (mime.includes("avif")) return "avif";
  return "webp";
}

/**
 * Exports a wallpaper pack into a portable, privacy-safe `.zip` archive
 * containing `manifest.json`, `cover`, and the 12 monthly wallpapers.
 * Never exports personal tasks or account data.
 */
export async function exportWallpaperPackZip(pack: WallpaperPack): Promise<Blob> {
  const zip = new JSZip();
  const rootSlug = pack.name
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-|-$/g, "") || "stilldays-pack";

  const folder = zip.folder(rootSlug);
  if (!folder) {
    throw new Error("Could not initialize ZIP archive folder.");
  }

  const monthsManifest = {} as PackManifest["months"];

  for (let m = 0; m < 12; m++) {
    const month = m as MonthIndex;
    const slug: MonthSlug = MONTH_SLUGS[month];
    const slot = pack.wallpapers[month];
    if (!slot) continue;

    const blob = await resolveAssetBlob({
      assetId: slot.imageAssetId,
      fallbackUrl: slot.imageUrl,
    });
    if (!blob) continue;

    const ext = extensionFromMime(blob.type);
    const relativePath = `wallpapers/${slug}.${ext}`;
    folder.file(relativePath, blob);

    let portraitPath: string | undefined;
    if (slot.portraitImageAssetId || slot.portraitImageUrl) {
      const pBlob = await resolveAssetBlob({
        assetId: slot.portraitImageAssetId,
        fallbackUrl: slot.portraitImageUrl,
      });
      if (pBlob) {
        portraitPath = `wallpapers/${slug}-portrait.${extensionFromMime(pBlob.type)}`;
        folder.file(portraitPath, pBlob);
      }
    }

    monthsManifest[slug] = {
      path: relativePath,
      portraitPath,
      title: slot.title,
      caption: slot.caption,
      focalPointX: slot.focalPointX,
      focalPointY: slot.focalPointY,
      preferredLayout: slot.preferredLayout,
      ambientEffect: slot.ambientEffect,
      manualOverrides: slot.manualOverrides,
    };
  }

  let coverPath: string | undefined;
  const coverBlob = await resolveAssetBlob({
    assetId: pack.coverImageId,
    fallbackUrl: pack.coverImageUrl ?? pack.wallpapers[0]?.imageUrl,
  });
  if (coverBlob) {
    coverPath = `cover.${extensionFromMime(coverBlob.type)}`;
    folder.file(coverPath, coverBlob);
  }

  const manifest: PackManifest = {
    schemaVersion: 1,
    id: pack.id,
    name: pack.name,
    description: pack.description,
    creator: pack.creator,
    category: pack.category,
    culturalTheme: pack.culturalTheme,
    typographyProfile: pack.typographyProfile,
    preferredHolidayRegion: pack.preferredHolidayRegion,
    coverPath,
    themeOverrides: pack.themeOverrides,
    createdAt: pack.createdAt,
    updatedAt: pack.updatedAt,
    version: pack.version,
    months: monthsManifest,
  };

  folder.file("manifest.json", JSON.stringify(manifest, null, 2));

  return zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}
