import { type RGB, clamp, getRelativeLuminance, rgbColorDistance } from "./color-space";

export interface SpatialCell {
  col: number;
  row: number;
  luminance: number;
  luminanceVariance: number;
  edgeDensity: number;
  colorVariance: number;
  textureComplexity: number;
  saliency: number;
  negativeSpaceScore: number;
  averageRgb: RGB;
}

export interface SpatialGridAnalysis {
  cols: number;
  rows: number;
  cells: SpatialCell[];
  averageEdgeDensity: number;
  averageSaliency: number;
  detectedSubjectCenter: { x: number; y: number }; // 0..100 in visible crop
}

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Computes the visible source crop rectangle when an image is rendered with
 * CSS `object-fit: cover` and `object-position: focalX% focalY%` plus optional zoom.
 */
export function computeVisibleCropRect(
  imageWidth: number,
  imageHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  focalPointX: number = 50,
  focalPointY: number = 50,
  zoom: number = 1
): CropRect {
  const safeImgW = Math.max(1, imageWidth);
  const safeImgH = Math.max(1, imageHeight);
  const safeVpW = Math.max(1, viewportWidth);
  const safeVpH = Math.max(1, viewportHeight);
  const safeZoom = clamp(zoom, 1, 2.5);

  const imgAspect = safeImgW / safeImgH;
  const vpAspect = safeVpW / safeVpH;

  let cropW: number;
  let cropH: number;

  if (imgAspect > vpAspect) {
    // Image is wider than viewport: full height, cropped width
    cropH = safeImgH / safeZoom;
    cropW = (safeImgH * vpAspect) / safeZoom;
  } else {
    // Image is taller or narrower: full width, cropped height
    cropW = safeImgW / safeZoom;
    cropH = (safeImgW / vpAspect) / safeZoom;
  }

  cropW = clamp(cropW, 1, safeImgW);
  cropH = clamp(cropH, 1, safeImgH);

  const fx = clamp(focalPointX, 0, 100) / 100;
  const fy = clamp(focalPointY, 0, 100) / 100;

  const maxOffsetX = safeImgW - cropW;
  const maxOffsetY = safeImgH - cropH;

  return {
    sx: Math.round(maxOffsetX * fx),
    sy: Math.round(maxOffsetY * fy),
    sw: Math.round(cropW),
    sh: Math.round(cropH),
  };
}

/**
 * Performs spatial grid analysis over the visible crop pixel buffer.
 * Estimates brightness, luminance variance, Sobel edge density, color variance,
 * texture complexity, saliency, and negative space suitability per grid cell.
 */
export function analyzeSpatialGrid(
  imageData: Uint8ClampedArray,
  width: number,
  height: number,
  globalMeanRgb: RGB,
  cols: number = 12,
  rows: number = 8
): SpatialGridAnalysis {
  const totalPixels = width * height;
  const lumMap = new Float32Array(totalPixels);

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    if (imageData[idx + 3] < 64) {
      lumMap[i] = 0.2;
      continue;
    }
    lumMap[i] = getRelativeLuminance({
      r: imageData[idx],
      g: imageData[idx + 1],
      b: imageData[idx + 2],
    });
  }

  // Compute Sobel gradient magnitude per pixel
  const edgeMap = new Float32Array(totalPixels);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const tl = lumMap[(y - 1) * width + (x - 1)];
      const t = lumMap[(y - 1) * width + x];
      const tr = lumMap[(y - 1) * width + (x + 1)];
      const l = lumMap[y * width + (x - 1)];
      const r = lumMap[y * width + (x + 1)];
      const bl = lumMap[(y + 1) * width + (x - 1)];
      const b = lumMap[(y + 1) * width + x];
      const br = lumMap[(y + 1) * width + (x + 1)];

      const gx = -tl - 2 * l - bl + tr + 2 * r + br;
      const gy = -tl - 2 * t - tr + bl + 2 * b + br;
      edgeMap[y * width + x] = Math.min(1, Math.sqrt(gx * gx + gy * gy) * 1.4);
    }
  }

  const cells: SpatialCell[] = [];
  const cellW = width / cols;
  const cellH = height / rows;

  let totalEdgeDensity = 0;
  let totalSaliency = 0;
  let weightedX = 0;
  let weightedY = 0;
  let saliencySumForCenter = 0;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x0 = Math.floor(col * cellW);
      const y0 = Math.floor(row * cellH);
      const x1 = Math.min(width, Math.ceil((col + 1) * cellW));
      const y1 = Math.min(height, Math.ceil((row + 1) * cellH));

      let sumLum = 0;
      let sumEdge = 0;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let n = 0;

      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const pIdx = y * width + x;
          const dIdx = pIdx * 4;
          if (imageData[dIdx + 3] < 64) continue;

          sumLum += lumMap[pIdx];
          sumEdge += edgeMap[pIdx];
          sumR += imageData[dIdx];
          sumG += imageData[dIdx + 1];
          sumB += imageData[dIdx + 2];
          n++;
        }
      }

      if (n === 0) {
        cells.push({
          col,
          row,
          luminance: 0.2,
          luminanceVariance: 0,
          edgeDensity: 0,
          colorVariance: 0,
          textureComplexity: 0,
          saliency: 0,
          negativeSpaceScore: 1,
          averageRgb: { r: 30, g: 32, b: 36 },
        });
        continue;
      }

      const avgLum = sumLum / n;
      const avgEdge = sumEdge / n;
      const averageRgb: RGB = {
        r: Math.round(sumR / n),
        g: Math.round(sumG / n),
        b: Math.round(sumB / n),
      };

      let lumVarSum = 0;
      let colorVarSum = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const pIdx = y * width + x;
          const dIdx = pIdx * 4;
          if (imageData[dIdx + 3] < 64) continue;

          const dl = lumMap[pIdx] - avgLum;
          lumVarSum += dl * dl;

          const dr = (imageData[dIdx] - averageRgb.r) / 255;
          const dg = (imageData[dIdx + 1] - averageRgb.g) / 255;
          const db = (imageData[dIdx + 2] - averageRgb.b) / 255;
          colorVarSum += (dr * dr + dg * dg + db * db) / 3;
        }
      }

      const luminanceVariance = Math.sqrt(lumVarSum / n);
      const colorVariance = Math.sqrt(colorVarSum / n);
      const textureComplexity = clamp(avgEdge * 0.6 + luminanceVariance * 1.4, 0, 1);

      // Saliency combines edge detail, color uniqueness vs global mean, and texture
      const uniqueness = clamp(rgbColorDistance(averageRgb, globalMeanRgb) / 180, 0, 1);
      const saliency = clamp(avgEdge * 0.45 + uniqueness * 0.35 + luminanceVariance * 0.65, 0, 1);

      // Negative space favors low edge density, low luminance variance, low saliency
      const negativeSpaceScore = clamp(
        1 - (avgEdge * 0.5 + luminanceVariance * 1.3 + colorVariance * 0.7 + saliency * 0.3),
        0,
        1
      );

      cells.push({
        col,
        row,
        luminance: avgLum,
        luminanceVariance,
        edgeDensity: avgEdge,
        colorVariance,
        textureComplexity,
        saliency,
        negativeSpaceScore,
        averageRgb,
      });

      totalEdgeDensity += avgEdge;
      totalSaliency += saliency;

      const centerX = ((col + 0.5) / cols) * 100;
      const centerY = ((row + 0.5) / rows) * 100;
      const weight = saliency * saliency;
      weightedX += centerX * weight;
      weightedY += centerY * weight;
      saliencySumForCenter += weight;
    }
  }

  const cellCount = cells.length || 1;
  return {
    cols,
    rows,
    cells,
    averageEdgeDensity: totalEdgeDensity / cellCount,
    averageSaliency: totalSaliency / cellCount,
    detectedSubjectCenter:
      saliencySumForCenter > 0.01
        ? {
            x: Math.round(clamp(weightedX / saliencySumForCenter, 5, 95)),
            y: Math.round(clamp(weightedY / saliencySumForCenter, 5, 95)),
          }
        : { x: 50, y: 50 },
  };
}
