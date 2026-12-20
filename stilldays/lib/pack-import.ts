import JSZip from "jszip";
import type {
  ImageAsset,
  MonthlyWallpaper,
  MonthIndex,
  PackManifest,
  WallpaperPack,
} from "@/types";
import { db } from "@/database";
import { getMonthIndexFromSlug, MONTH_SLUGS } from "./dates";
import { computeBlobContentHash } from "./image-processing";

const MAX_ARCHIVE_BYTES = 120 * 1024 * 1024; // 120 MB uncompressed guard
const MAX_SINGLE_ENTRY_BYTES = 30 * 1024 * 1024;
const ALLOWED_IMAGE_EXTENSIONS = /\.(webp|png|jpe?g|avif)$/i;

function isSafeArchivePath(filePath: string): boolean {
  if (!filePath || filePath.startsWith("/") || filePath.startsWith("\\")) return false;
  if (filePath.includes("..") || filePath.includes("\0")) return false;
  return /^[a-zA-Z0-9_\-./]+$/.test(filePath);
}

function guessMimeFromPath(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".avif")) return "image/avif";
  return "image/webp";
}

async function readImageDimensions(blob: Blob): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => reject(new Error("Invalid or corrupted image inside archive."));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function createThumbnail(blob: Blob): Promise<Blob> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Thumbnail decode failed"));
      el.src = url;
    });
    const scale = Math.min(1, 480 / Math.max(1, img.naturalWidth));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
    const thumb = await new Promise<Blob | null>((r) =>
      canvas.toBlob(r, "image/webp", 0.78)
    );
    return thumb ?? blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function validateManifest(raw: unknown): asserts raw is PackManifest {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid manifest.json: expected a JSON object.");
  }
  const m = raw as Partial<PackManifest>;
  if (m.schemaVersion !== 1) {
    throw new Error(`Unsupported pack manifest schemaVersion: ${String(m.schemaVersion)}`);
  }
  if (!m.name || typeof m.name !== "string" || m.name.trim().length === 0) {
    throw new Error("Manifest missing required pack name.");
  }
  if (!m.months || typeof m.months !== "object") {
    throw new Error("Manifest missing months mapping.");
  }
}

export async function importWallpaperPackZip(file: File): Promise<WallpaperPack> {
  if (file.size > MAX_ARCHIVE_BYTES) {
    throw new Error("Archive file exceeds maximum allowed size (120 MB).");
  }

  const zip = await JSZip.loadAsync(file);

  // Locate manifest.json either at root or inside one top-level folder
  const manifestEntry = Object.values(zip.files).find(
    (entry) =>
      !entry.dir &&
      (entry.name === "manifest.json" || /^[^/]+\/manifest\.json$/.test(entry.name))
  );

  if (!manifestEntry) {
    throw new Error("Archive does not contain a valid manifest.json.");
  }

  const rootPrefix = manifestEntry.name.includes("/")
    ? manifestEntry.name.slice(0, manifestEntry.name.indexOf("/") + 1)
    : "";

  const manifestText = await manifestEntry.async("string");
  let manifestRaw: unknown;
  try {
    manifestRaw = JSON.parse(manifestText);
  } catch {
    throw new Error("manifest.json contains invalid JSON.");
  }
  validateManifest(manifestRaw);

  let cumulativeBytes = 0;
  const now = new Date().toISOString();
  const newPackId = `pack-custom-${crypto.randomUUID()}`;
  const wallpapers: WallpaperPack["wallpapers"] = {};
  const assetsToSave: ImageAsset[] = [];

  for (const [slug, meta] of Object.entries(manifestRaw.months)) {
    const monthIndex = getMonthIndexFromSlug(slug);
    if (monthIndex === null || !meta || typeof meta.path !== "string") continue;

    if (!isSafeArchivePath(meta.path) || !ALLOWED_IMAGE_EXTENSIONS.test(meta.path)) {
      throw new Error(`Unsafe or unsupported image path in manifest: ${meta.path}`);
    }

    const zipEntry = zip.file(`${rootPrefix}${meta.path}`);
    if (!zipEntry || zipEntry.dir) {
      throw new Error(`Missing wallpaper file referenced by manifest: ${meta.path}`);
    }

    const rawBytes = await zipEntry.async("uint8array");
    if (rawBytes.byteLength > MAX_SINGLE_ENTRY_BYTES) {
      throw new Error(`Image "${meta.path}" exceeds per-file decompression limit.`);
    }
    cumulativeBytes += rawBytes.byteLength;
    if (cumulativeBytes > MAX_ARCHIVE_BYTES) {
      throw new Error("Decompressed archive exceeds total safety limit (120 MB).");
    }

    const mimeType = guessMimeFromPath(meta.path);
    const blob = new Blob([rawBytes.buffer as ArrayBuffer], { type: mimeType });
    const dims = await readImageDimensions(blob);
    const thumbnailBlob = await createThumbnail(blob);
    const contentHash = await computeBlobContentHash(blob);
    const assetId = `asset-${crypto.randomUUID()}`;

    assetsToSave.push({
      id: assetId,
      originalFilename: meta.path.split("/").pop() ?? `${slug}.webp`,
      mimeType,
      imageBlob: blob,
      thumbnailBlob,
      width: dims.width,
      height: dims.height,
      size: blob.size,
      contentHash,
      createdAt: now,
    });

    const slot: MonthlyWallpaper = {
      id: `${newPackId}-${MONTH_SLUGS[monthIndex]}`,
      packId: newPackId,
      month: monthIndex as MonthIndex,
      title: typeof meta.title === "string" ? meta.title.slice(0, 120) : undefined,
      caption: typeof meta.caption === "string" ? meta.caption.slice(0, 280) : undefined,
      imageAssetId: assetId,
      width: dims.width,
      height: dims.height,
      focalPointX: typeof meta.focalPointX === "number" ? meta.focalPointX : 50,
      focalPointY: typeof meta.focalPointY === "number" ? meta.focalPointY : 50,
      preferredLayout: meta.preferredLayout,
      ambientEffect: meta.ambientEffect,
      manualOverrides: meta.manualOverrides,
      contentHash,
      createdAt: now,
      updatedAt: now,
    };
    wallpapers[monthIndex] = slot;
  }

  let coverImageId: string | undefined;
  if (manifestRaw.coverPath && isSafeArchivePath(manifestRaw.coverPath)) {
    const coverEntry = zip.file(`${rootPrefix}${manifestRaw.coverPath}`);
    if (coverEntry && !coverEntry.dir && ALLOWED_IMAGE_EXTENSIONS.test(manifestRaw.coverPath)) {
      const bytes = await coverEntry.async("uint8array");
      if (bytes.byteLength <= MAX_SINGLE_ENTRY_BYTES) {
        const mime = guessMimeFromPath(manifestRaw.coverPath);
        const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mime });
        const dims = await readImageDimensions(blob);
        const thumb = await createThumbnail(blob);
        coverImageId = `asset-${crypto.randomUUID()}`;
        assetsToSave.push({
          id: coverImageId,
          originalFilename: "cover.webp",
          mimeType: mime,
          imageBlob: blob,
          thumbnailBlob: thumb,
          width: dims.width,
          height: dims.height,
          size: blob.size,
          contentHash: await computeBlobContentHash(blob),
          createdAt: now,
        });
      }
    }
  }

  if (!coverImageId) {
    const firstSlot = Object.values(wallpapers).find(Boolean);
    coverImageId = firstSlot?.imageAssetId;
  }

  const filledCount = Object.keys(wallpapers).length;
  const importedPack: WallpaperPack = {
    id: newPackId,
    name: manifestRaw.name.trim().slice(0, 80),
    description: (manifestRaw.description ?? "").slice(0, 400),
    creator: (manifestRaw.creator ?? "Imported Pack").slice(0, 80),
    coverImageId,
    category: manifestRaw.category ?? "personal",
    culturalTheme: manifestRaw.culturalTheme ?? "Custom Collection",
    type: "custom",
    status: filledCount === 12 ? "complete" : "draft",
    wallpapers,
    typographyProfile: manifestRaw.typographyProfile ?? "editorial-serif",
    themeOverrides: manifestRaw.themeOverrides,
    preferredHolidayRegion: manifestRaw.preferredHolidayRegion,
    createdAt: now,
    updatedAt: now,
    version: 1,
  };

  if (assetsToSave.length > 0) {
    await db.imageAssets.bulkPut(assetsToSave);
  }
  await db.packs.put(importedPack);

  return importedPack;
}
