import {
  type RGB,
  type OKLCH,
  clamp,
  estimateTemperature,
  getRelativeLuminance,
  oklchToRgb,
  rgbColorDistance,
  rgbToHex,
  rgbToOklch,
} from "./color-space";

export interface ExtractedPalette {
  dominant: RGB;
  secondary: RGB;
  accent: RGB;
  highlight: RGB;
  shadow: RGB;
  averageLuminance: number;
  averageSaturation: number;
  temperature: "warm" | "cool" | "neutral";
  contrastDistribution: number; // 0..1 std-dev of luminance
  swatches: Array<{ rgb: RGB; weight: number; oklch: OKLCH }>;
}

interface ColorBucket {
  pixels: RGB[];
}

function getMedianCutPalette(pixels: RGB[], targetBuckets = 16): Array<{ rgb: RGB; weight: number }> {
  if (pixels.length === 0) {
    return [{ rgb: { r: 34, g: 36, b: 42 }, weight: 1 }];
  }

  let buckets: ColorBucket[] = [{ pixels }];

  while (buckets.length < targetBuckets) {
    // Pick bucket with widest channel range and >= 2 pixels
    let splitIdx = -1;
    let maxRange = -1;
    let splitChannel: "r" | "g" | "b" = "r";

    for (let i = 0; i < buckets.length; i++) {
      const list = buckets[i].pixels;
      if (list.length < 4) continue;

      let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
      for (let j = 0; j < list.length; j++) {
        const p = list[j];
        if (p.r < minR) minR = p.r;
        if (p.r > maxR) maxR = p.r;
        if (p.g < minG) minG = p.g;
        if (p.g > maxG) maxG = p.g;
        if (p.b < minB) minB = p.b;
        if (p.b > maxB) maxB = p.b;
      }

      const rangeR = maxR - minR;
      const rangeG = maxG - minG;
      const rangeB = maxB - minB;
      const widest = Math.max(rangeR, rangeG, rangeB);

      if (widest > maxRange) {
        maxRange = widest;
        splitIdx = i;
        splitChannel = widest === rangeR ? "r" : widest === rangeG ? "g" : "b";
      }
    }

    if (splitIdx === -1 || maxRange < 8) break;

    const target = buckets[splitIdx].pixels;
    target.sort((a, b) => a[splitChannel] - b[splitChannel]);
    const mid = Math.floor(target.length / 2);
    const left = target.slice(0, mid);
    const right = target.slice(mid);
    buckets.splice(splitIdx, 1, { pixels: left }, { pixels: right });
  }

  const total = pixels.length;
  return buckets
    .filter((b) => b.pixels.length > 0)
    .map((b) => {
      let sr = 0, sg = 0, sb = 0;
      for (const p of b.pixels) {
        sr += p.r;
        sg += p.g;
        sb += p.b;
      }
      const len = b.pixels.length;
      return {
        rgb: {
          r: Math.round(sr / len),
          g: Math.round(sg / len),
          b: Math.round(sb / len),
        },
        weight: len / total,
      };
    })
    .sort((a, b) => b.weight - a.weight);
}

/**
 * Harmonizes an extracted accent color in OKLCH so it never appears muddy or neon.
 */
function refineAccentColor(candidate: RGB, isDarkBg: boolean): RGB {
  const oklch = rgbToOklch(candidate);
  const refined: OKLCH = {
    l: isDarkBg ? clamp(oklch.l, 0.66, 0.86) : clamp(oklch.l, 0.34, 0.56),
    c: clamp(oklch.c, 0.08, 0.19),
    h: oklch.h,
  };
  return oklchToRgb(refined);
}

export function extractColorPalette(
  imageData: Uint8ClampedArray,
  width: number,
  height: number
): ExtractedPalette {
  const totalPixels = width * height;
  const stride = Math.max(1, Math.floor(totalPixels / 8000));

  const sampled: RGB[] = [];
  const luminances: number[] = [];
  let sumLum = 0;
  let sumSat = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;

  for (let i = 0; i < totalPixels; i += stride) {
    const idx = i * 4;
    const alpha = imageData[idx + 3];
    if (alpha < 128) continue; // Ignore transparent pixels

    const rgb: RGB = {
      r: imageData[idx],
      g: imageData[idx + 1],
      b: imageData[idx + 2],
    };
    sampled.push(rgb);

    const lum = getRelativeLuminance(rgb);
    luminances.push(lum);
    sumLum += lum;
    sumR += rgb.r;
    sumG += rgb.g;
    sumB += rgb.b;

    const maxC = Math.max(rgb.r, rgb.g, rgb.b) / 255;
    const minC = Math.min(rgb.r, rgb.g, rgb.b) / 255;
    const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
    sumSat += sat;
  }

  if (sampled.length === 0) {
    return {
      dominant: { r: 28, g: 32, b: 38 },
      secondary: { r: 58, g: 64, b: 74 },
      accent: { r: 224, g: 185, b: 120 },
      highlight: { r: 245, g: 242, b: 235 },
      shadow: { r: 16, g: 18, b: 22 },
      averageLuminance: 0.12,
      averageSaturation: 0.15,
      temperature: "neutral",
      contrastDistribution: 0.1,
      swatches: [],
    };
  }

  const count = sampled.length;
  const averageLuminance = sumLum / count;
  const averageSaturation = sumSat / count;

  let varianceSum = 0;
  for (const lum of luminances) {
    const diff = lum - averageLuminance;
    varianceSum += diff * diff;
  }
  const contrastDistribution = Math.sqrt(varianceSum / count);

  const avgRgb: RGB = {
    r: Math.round(sumR / count),
    g: Math.round(sumG / count),
    b: Math.round(sumB / count),
  };

  const rawSwatches = getMedianCutPalette(sampled, 16);
  const swatches = rawSwatches.map((s) => ({
    ...s,
    oklch: rgbToOklch(s.rgb),
  }));

  const dominant = swatches[0]?.rgb ?? avgRgb;

  // Secondary: visually distinct from dominant with solid weight
  const secondary =
    swatches.find((s) => rgbColorDistance(s.rgb, dominant) > 48)?.rgb ??
    swatches[1]?.rgb ??
    dominant;

  // Highlight & shadow by luminance
  const sortedByLum = [...swatches].sort(
    (a, b) => getRelativeLuminance(a.rgb) - getRelativeLuminance(b.rgb)
  );
  const shadow = sortedByLum[0]?.rgb ?? { r: 16, g: 18, b: 24 };
  const highlight = sortedByLum[sortedByLum.length - 1]?.rgb ?? {
    r: 246,
    g: 244,
    b: 238,
  };

  // Accent: highest perceptual chroma * slight separation from dominant
  const isDarkBg = averageLuminance < 0.42;
  const accentCandidate =
    [...swatches]
      .sort((a, b) => {
        const scoreA =
          a.oklch.c * 3.0 +
          (rgbColorDistance(a.rgb, dominant) > 35 ? 0.25 : 0) +
          a.weight * 0.4;
        const scoreB =
          b.oklch.c * 3.0 +
          (rgbColorDistance(b.rgb, dominant) > 35 ? 0.25 : 0) +
          b.weight * 0.4;
        return scoreB - scoreA;
      })[0]?.rgb ?? highlight;

  const accent = refineAccentColor(accentCandidate, isDarkBg);

  return {
    dominant,
    secondary,
    accent,
    highlight,
    shadow,
    averageLuminance,
    averageSaturation,
    temperature: estimateTemperature(avgRgb),
    contrastDistribution,
    swatches,
  };
}

export function paletteToHexSummary(palette: ExtractedPalette) {
  return {
    dominant: rgbToHex(palette.dominant),
    secondary: rgbToHex(palette.secondary),
    accent: rgbToHex(palette.accent),
    highlight: rgbToHex(palette.highlight),
    shadow: rgbToHex(palette.shadow),
  };
}
