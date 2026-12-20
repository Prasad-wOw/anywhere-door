import type { LayoutPosition } from "@/types";
import {
  type RGB,
  clamp,
  getContrastRatio,
  getRelativeLuminance,
  mixRgb,
  oklchToRgb,
  rgbToHex,
  rgbToOklch,
} from "./color-space";
import { generateAdaptiveDiffusion } from "./diffusion-engine";

export interface ContrastResolution {
  foregroundRgb: RGB;
  mutedRgb: RGB;
  contrastScore: number;
  diffusionIntensity: number;
  gradientCSS: string;
  shadowCSS: string;
  recommendedWeightBump: number;
  isDarkForeground: boolean;
}

/**
 * Ensures WCAG AA readability (>= 4.5:1 for normal date text against the
 * composited wallpaper + diffusion layer) using the minimum diffusion needed.
 */
export function resolveAccessibleThemeContrast(params: {
  layout: LayoutPosition;
  regionRgb: RGB;
  shadowRgb: RGB;
  highlightRgb: RGB;
  accentRgb: RGB;
  initialDiffusion?: number;
  vignetteStrength?: number;
}): ContrastResolution {
  const regionLum = getRelativeLuminance(params.regionRgb);
  // Choose dark ink only on genuinely bright areas; crisp warm alabaster on dark/mid
  const prefersDarkText = regionLum > 0.44;

  const baseLightFg: RGB = mixRgb({ r: 249, g: 248, b: 244 }, params.highlightRgb, 0.14);
  const baseDarkFg: RGB = mixRgb({ r: 18, g: 21, b: 26 }, params.shadowRgb, 0.25);

  let fgRgb = prefersDarkText ? baseDarkFg : baseLightFg;
  let diffusion = clamp(params.initialDiffusion ?? 0.22, 0.08, 0.92);

  let diffResult = generateAdaptiveDiffusion({
    layout: params.layout,
    regionRgb: params.regionRgb,
    shadowRgb: params.shadowRgb,
    highlightRgb: params.highlightRgb,
    isDarkForeground: prefersDarkText,
    intensity: diffusion,
    vignetteStrength: params.vignetteStrength,
  });

  let contrast = getContrastRatio(fgRgb, diffResult.effectiveBackgroundRgb);

  // Step 1: Adjust foreground luminance slightly in OKLCH if needed
  if (contrast < 4.8) {
    const oklch = rgbToOklch(fgRgb);
    fgRgb = oklchToRgb({
      l: prefersDarkText ? Math.max(0.08, oklch.l - 0.12) : Math.min(0.985, oklch.l + 0.06),
      c: Math.min(oklch.c, 0.02),
      h: oklch.h,
    });
    contrast = getContrastRatio(fgRgb, diffResult.effectiveBackgroundRgb);
  }

  // Step 2: Incrementally increase localized diffusion until >= 4.6:1 contrast
  let step = 0;
  while (contrast < 4.6 && step < 8) {
    diffusion = clamp(diffusion + 0.09, 0.08, 0.92);
    diffResult = generateAdaptiveDiffusion({
      layout: params.layout,
      regionRgb: params.regionRgb,
      shadowRgb: params.shadowRgb,
      highlightRgb: params.highlightRgb,
      isDarkForeground: prefersDarkText,
      intensity: diffusion,
      vignetteStrength: params.vignetteStrength,
    });
    contrast = getContrastRatio(fgRgb, diffResult.effectiveBackgroundRgb);
    step++;
  }

  // Step 3: Fallback high-legibility white/charcoal if edge case still < 4.5
  let weightBump = 0;
  if (contrast < 4.5) {
    fgRgb = prefersDarkText ? { r: 12, g: 14, b: 18 } : { r: 255, g: 255, b: 255 };
    contrast = getContrastRatio(fgRgb, diffResult.effectiveBackgroundRgb);
    weightBump = 100;
  }

  const mutedRgb = mixRgb(fgRgb, diffResult.effectiveBackgroundRgb, 0.34);

  return {
    foregroundRgb: fgRgb,
    mutedRgb,
    contrastScore: Number(contrast.toFixed(2)),
    diffusionIntensity: Number(diffusion.toFixed(2)),
    gradientCSS: diffResult.gradientCSS,
    shadowCSS: diffResult.shadowCSS,
    recommendedWeightBump: weightBump,
    isDarkForeground: prefersDarkText,
  };
}

export function formatThemePaletteDebug(res: ContrastResolution) {
  return {
    fg: rgbToHex(res.foregroundRgb),
    muted: rgbToHex(res.mutedRgb),
    contrast: res.contrastScore,
  };
}
