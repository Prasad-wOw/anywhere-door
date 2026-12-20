import type { ImageAsset } from "@/types";

export const SUPPORTED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

export const MAX_IMAGE_FILE_BYTES = 35 * 1024 * 1024; // 35 MB safety limit
export const MAX_OPTIMIZED_WIDTH = 3840;
export const MAX_OPTIMIZED_HEIGHT = 2160;
export const THUMBNAIL_MAX_WIDTH = 480;

export function isSupportedImageType(mimeType: string): boolean {
  return SUPPORTED_IMAGE_MIME_TYPES.has(mimeType.toLowerCase());
}

export async function computeBlobContentHash(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
    const bytes = new Uint8Array(hashBuffer);
    return Array.from(bytes.slice(0, 16))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Deterministic fallback FNV-1a
  const bytes = new Uint8Array(buffer);
  let hash = 2166136261;
  for (let i = 0; i < bytes.length; i += Math.max(1, Math.floor(bytes.length / 4096))) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 16777619);
  }
  return `fnv-${(hash >>> 0).toString(16)}`;
}

async function decodeImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("The selected image appears corrupted or unreadable."));
      el.src = url;
    });
    if (!img.naturalWidth || !img.naturalHeight) {
      throw new Error("Image has invalid zero dimensions.");
    }
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function canvasToWebpOrPng(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<{ blob: Blob; mimeType: string }> {
  const webpBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", quality)
  );
  if (webpBlob && webpBlob.type === "image/webp") {
    return { blob: webpBlob, mimeType: "image/webp" };
  }
  const pngBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png")
  );
  if (!pngBlob) {
    throw new Error("Failed to encode image.");
  }
  return { blob: pngBlob, mimeType: "image/png" };
}

export async function processUploadedWallpaperFile(file: File): Promise<ImageAsset> {
  if (!isSupportedImageType(file.type)) {
    throw new Error(
      `Unsupported image format (${file.type || "unknown"}). Please use JPEG, PNG, WebP, or AVIF.`
    );
  }
  if (file.size === 0) {
    throw new Error("The selected file is empty.");
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error("Image exceeds the 35 MB file limit.");
  }

  const img = await decodeImageFromBlob(file);
  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;

  // Scale down only if exceeding 4K bounds
  const scale = Math.min(1, MAX_OPTIMIZED_WIDTH / srcW, MAX_OPTIMIZED_HEIGHT / srcH);
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  const mainCanvas = document.createElement("canvas");
  mainCanvas.width = outW;
  mainCanvas.height = outH;
  const mainCtx = mainCanvas.getContext("2d");
  if (!mainCtx) {
    throw new Error("Canvas 2D context is unavailable.");
  }
  mainCtx.drawImage(img, 0, 0, outW, outH);

  // Keep original blob if already reasonable WebP/JPEG within bounds; otherwise optimize
  let finalBlob: Blob = file;
  let finalMime = file.type;
  if (scale < 1 || file.size > 3.5 * 1024 * 1024 || file.type === "image/png") {
    const encoded = await canvasToWebpOrPng(mainCanvas, 0.9);
    finalBlob = encoded.blob;
    finalMime = encoded.mimeType;
  }

  // Generate thumbnail (max 480px width)
  const thumbScale = Math.min(1, THUMBNAIL_MAX_WIDTH / outW);
  const thumbW = Math.max(1, Math.round(outW * thumbScale));
  const thumbH = Math.max(1, Math.round(outH * thumbScale));
  const thumbCanvas = document.createElement("canvas");
  thumbCanvas.width = thumbW;
  thumbCanvas.height = thumbH;
  const thumbCtx = thumbCanvas.getContext("2d");
  thumbCtx?.drawImage(mainCanvas, 0, 0, thumbW, thumbH);
  const { blob: thumbnailBlob } = await canvasToWebpOrPng(thumbCanvas, 0.78);

  const contentHash = await computeBlobContentHash(finalBlob);
  const id = `asset-${crypto.randomUUID()}`;

  return {
    id,
    originalFilename: file.name,
    mimeType: finalMime,
    imageBlob: finalBlob,
    thumbnailBlob,
    width: outW,
    height: outH,
    size: finalBlob.size,
    contentHash,
    createdAt: new Date().toISOString(),
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
