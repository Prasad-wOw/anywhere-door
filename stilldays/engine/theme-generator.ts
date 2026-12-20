import type {
  AdaptiveTheme,
  LayoutPosition,
  ThemeOverrides,
  TypographyProfileId,
  ViewportCategory,
} from "@/types";
import { extractColorPalette } from "./color-extraction";
import { hexToRgb, rgbToHex } from "./color-space";
import { evaluatePlacementCandidates, getCandidateDefinition } from "./composition-engine";
import { resolveAccessibleThemeContrast } from "./contrast-analysis";
import { generateAdaptiveDiffusion } from "./diffusion-engine";
import { analyzeSpatialGrid } from "./spatial-analysis";
import { selectAdaptiveTypography } from "./typography-engine";

export const ANALYSIS_VERSION = "1.2.0";

export interface ThemeGenerationInput {
  imageData: Uint8ClampedArray;
  width: number;
  height: number;
  viewportCategory: ViewportCategory;
  typographyProfile?: TypographyProfileId;
  preferredLayout?: LayoutPosition;
  focalPoint?: { x: number; y: number };
}

/**
 * Pure deterministic analysis pipeline that runs identically inside a Web Worker
 * or on the main thread when analyzing an image buffer.
 */
export function generateAdaptiveThemeFromPixels(
  input: ThemeGenerationInput
): AdaptiveTheme {
  const {
    imageData,
    width,
    height,
    viewportCategory,
    typographyProfile = "editorial-serif",
    preferredLayout,
    focalPoint = { x: 50, y: 50 },
  } = input;

  // Stage 2: Color extraction
  const palette = extractColorPalette(imageData, width, height);

  // Stage 3: Spatial grid analysis
  const grid = analyzeSpatialGrid(imageData, width, height, palette.dominant, 12, 8);

  // Stage 4: Intelligent calendar positioning
  const candidates = evaluatePlacementCandidates(
    grid,
    viewportCategory,
    preferredLayout
  );
  const chosen = candidates[0];

  // Stage 5: Adaptive typography
  const isDarkBg = chosen.regionLuminance <= 0.44;
  const typo = selectAdaptiveTypography({
    profile: typographyProfile,
    layout: chosen.layout,
    textAlignment: chosen.textAlignment,
    averageEdgeDensity: grid.averageEdgeDensity,
    isDarkBackground: isDarkBg,
  });

  // Stage 6 & 7: Diffusion & WCAG contrast verification
  const contrast = resolveAccessibleThemeContrast({
    layout: chosen.layout,
    regionRgb: chosen.regionAverageRgb,
    shadowRgb: palette.shadow,
    highlightRgb: palette.highlight,
    accentRgb: palette.accent,
    initialDiffusion: chosen.simplicityScore < 0.55 ? 0.36 : 0.2,
    vignetteStrength: 0.18,
  });

  const finalWeight = Math.min(700, typo.fontWeight + contrast.recommendedWeightBump);

  return {
    dominantColor: rgbToHex(palette.dominant),
    secondaryColor: rgbToHex(palette.secondary),
    accentColor: rgbToHex(palette.accent),
    backgroundColor: rgbToHex(palette.shadow),
    foregroundColor: rgbToHex(contrast.foregroundRgb),
    mutedTextColor: rgbToHex(contrast.mutedRgb),
    highlightColor: rgbToHex(palette.highlight),
    shadowColor: rgbToHex(palette.shadow),
    monthFont: typo.monthFont,
    dateFont: typo.dateFont,
    fontWeight: finalWeight,
    fontScale: typo.fontScale,
    letterSpacing: typo.letterSpacing,
    layoutPosition: chosen.layout,
    textAlignment: typo.textAlignment,
    gradientCSS: contrast.gradientCSS,
    diffusionIntensity: contrast.diffusionIntensity,
    diffusionTreatment:
      chosen.layout === "center" || chosen.layout === "split"
        ? "radial-wash"
        : "directional-gradient",
    shadowCSS: contrast.shadowCSS,
    wallpaperFocalPoint: {
      x: focalPoint.x ?? grid.detectedSubjectCenter.x,
      y: focalPoint.y ?? grid.detectedSubjectCenter.y,
    },
    contrastScore: contrast.contrastScore,
    isDarkBackground: !contrast.isDarkForeground,
    temperature: palette.temperature,
    averageLuminance: Number(palette.averageLuminance.toFixed(3)),
    analysisVersion: ANALYSIS_VERSION,
  };
}

/**
 * Merges base adaptive theme with layered overrides (global -> pack -> wallpaper).
 */
export function applyThemeOverrides(
  baseTheme: AdaptiveTheme,
  ...layers: Array<ThemeOverrides | undefined>
): AdaptiveTheme {
  const merged: ThemeOverrides = {};
  for (const layer of layers) {
    if (!layer) continue;
    for (const [k, v] of Object.entries(layer)) {
      if (v !== undefined) {
        (merged as Record<string, unknown>)[k] = v;
      }
    }
  }

  const nextLayout =
    merged.layoutPosition && merged.layoutPosition !== "auto"
      ? merged.layoutPosition
      : baseTheme.layoutPosition;

  const candidateDef = getCandidateDefinition(nextLayout);
  const nextFg = merged.foregroundColor ?? baseTheme.foregroundColor;
  const nextAccent = merged.accentColor ?? baseTheme.accentColor;

  const diffusionIntensity =
    merged.diffusionIntensity ??
    merged.gradientIntensity ??
    baseTheme.diffusionIntensity;

  const fgRgb = hexToRgb(nextFg);
  const isDarkForeground = fgRgb.r + fgRgb.g + fgRgb.b < 380;

  let gradientCSS = baseTheme.gradientCSS;
  let shadowCSS = baseTheme.shadowCSS;

  if (
    merged.diffusionIntensity !== undefined ||
    merged.gradientIntensity !== undefined ||
    merged.vignetteStrength !== undefined ||
    nextLayout !== baseTheme.layoutPosition
  ) {
    const diff = generateAdaptiveDiffusion({
      layout: nextLayout,
      regionRgb: hexToRgb(baseTheme.dominantColor),
      shadowRgb: hexToRgb(baseTheme.shadowColor),
      highlightRgb: hexToRgb(baseTheme.highlightColor),
      isDarkForeground,
      intensity: diffusionIntensity,
      vignetteStrength: merged.vignetteStrength ?? 0.18,
    });
    gradientCSS = diff.gradientCSS;
    shadowCSS = diff.shadowCSS;
  }

  if (merged.textShadowEnabled === false) {
    shadowCSS = "none";
  }

  return {
    ...baseTheme,
    layoutPosition: nextLayout,
    textAlignment: candidateDef.textAlignment,
    monthFont:
      merged.monthFont && merged.monthFont !== "auto"
        ? merged.monthFont
        : baseTheme.monthFont,
    dateFont:
      merged.dateFont && merged.dateFont !== "auto"
        ? merged.dateFont
        : baseTheme.dateFont,
    fontWeight: merged.fontWeight ?? baseTheme.fontWeight,
    fontScale:
      (merged.fontSizeScale ?? 1) * (merged.calendarScale ?? 1) * baseTheme.fontScale,
    foregroundColor: nextFg,
    accentColor: nextAccent,
    diffusionIntensity,
    gradientCSS,
    shadowCSS,
    wallpaperFocalPoint: {
      x: merged.focalPointX ?? baseTheme.wallpaperFocalPoint.x,
      y: merged.focalPointY ?? baseTheme.wallpaperFocalPoint.y,
    },
  };
}

export function getDefaultFallbackTheme(isDark = true): AdaptiveTheme {
  return {
    dominantColor: isDark ? "#1f242c" : "#e9e4da",
    secondaryColor: isDark ? "#3b424c" : "#c8bfb0",
    accentColor: isDark ? "#e5b869" : "#8c5b2b",
    backgroundColor: isDark ? "#12151a" : "#f5f2eb",
    foregroundColor: isDark ? "#f6f3ec" : "#181a1f",
    mutedTextColor: isDark ? "#b8b4aa" : "#565a62",
    highlightColor: "#f8f5ee",
    shadowColor: "#14171d",
    monthFont: "cormorant",
    dateFont: "manrope",
    fontWeight: 400,
    fontScale: 1,
    letterSpacing: "0.03em",
    layoutPosition: "left",
    textAlignment: "left",
    gradientCSS: isDark
      ? "linear-gradient(90deg, rgba(16,19,24,0.52) 0%, rgba(16,19,24,0.22) 42%, rgba(16,19,24,0) 80%)"
      : "linear-gradient(90deg, rgba(246,243,236,0.52) 0%, rgba(246,243,236,0.22) 42%, rgba(246,243,236,0) 80%)",
    diffusionIntensity: 0.28,
    diffusionTreatment: "directional-gradient",
    shadowCSS: isDark
      ? "0 2px 18px rgba(10,12,16,0.45)"
      : "0 1px 12px rgba(255,255,255,0.4)",
    wallpaperFocalPoint: { x: 65, y: 50 },
    contrastScore: 9.2,
    isDarkBackground: isDark,
    temperature: "warm",
    averageLuminance: isDark ? 0.14 : 0.72,
    analysisVersion: ANALYSIS_VERSION,
  };
}
