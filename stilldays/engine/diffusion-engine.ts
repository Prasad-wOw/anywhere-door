import type { DiffusionTreatment, LayoutPosition } from "@/types";
import { type RGB, clamp, mixRgb, rgbToRgbaString } from "./color-space";

export interface DiffusionResult {
  gradientCSS: string;
  treatment: DiffusionTreatment;
  effectiveBackgroundRgb: RGB;
  shadowCSS: string;
}

/**
 * Computes a seamless, artwork-harmonious color diffusion layer behind the
 * calendar region. Samples nearby wallpaper colors rather than muddy pure black.
 */
export function generateAdaptiveDiffusion(params: {
  layout: LayoutPosition;
  regionRgb: RGB;
  shadowRgb: RGB;
  highlightRgb: RGB;
  isDarkForeground: boolean;
  intensity: number; // 0..1
  vignetteStrength?: number; // 0..1
  treatment?: DiffusionTreatment;
}): DiffusionResult {
  const intensity = clamp(params.intensity, 0, 1);
  const vignette = clamp(params.vignetteStrength ?? 0.2, 0, 1);

  // Target backing color: dark atmospheric tone sampled from wallpaper shadow
  // for light text, or soft luminous wash sampled from highlight for dark text.
  const baseTone = params.isDarkForeground
    ? mixRgb(params.regionRgb, params.highlightRgb, 0.55)
    : mixRgb(params.regionRgb, params.shadowRgb, 0.72);

  // Determine natural gradient direction aligned with calendar placement
  let treatment: DiffusionTreatment = params.treatment ?? "directional-gradient";
  if (!params.treatment) {
    if (params.layout === "center" || params.layout === "split") {
      treatment = "radial-wash";
    } else if (
      params.layout === "upper-left" ||
      params.layout === "upper-right" ||
      params.layout === "bottom-left" ||
      params.layout === "bottom-right"
    ) {
      treatment = "ambient-wash";
    }
  }

  const alphaStrong = clamp(0.14 + intensity * 0.58, 0, 0.78);
  const alphaMid = clamp(alphaStrong * 0.56, 0, 0.5);
  const alphaSoft = clamp(alphaStrong * 0.18, 0, 0.22);

  const layers: string[] = [];

  if (treatment === "radial-wash") {
    const cx =
      params.layout.includes("left")
        ? "24%"
        : params.layout.includes("right")
          ? "76%"
          : "50%";
    const cy =
      params.layout.includes("upper")
        ? "28%"
        : params.layout.includes("bottom")
          ? "72%"
          : "50%";
    layers.push(
      `radial-gradient(ellipse 68% 72% at ${cx} ${cy}, ${rgbToRgbaString(baseTone, alphaStrong)} 0%, ${rgbToRgbaString(baseTone, alphaMid)} 46%, ${rgbToRgbaString(baseTone, 0)} 100%)`
    );
  } else if (treatment === "ambient-wash") {
    const cx = params.layout.includes("left") ? "18%" : "82%";
    const cy = params.layout.includes("upper") ? "22%" : "78%";
    layers.push(
      `radial-gradient(circle at ${cx} ${cy}, ${rgbToRgbaString(baseTone, alphaStrong)} 0%, ${rgbToRgbaString(baseTone, alphaMid)} 40%, ${rgbToRgbaString(baseTone, 0)} 78%)`
    );
  } else {
    // Directional feathered wash
    let angle = "90deg";
    if (params.layout === "right" || params.layout === "upper-right" || params.layout === "bottom-right") {
      angle = "270deg";
    } else if (params.layout === "bottom-horizontal" || params.layout === "compact-portrait") {
      angle = "0deg";
    }
    layers.push(
      `linear-gradient(${angle}, ${rgbToRgbaString(baseTone, alphaStrong)} 0%, ${rgbToRgbaString(baseTone, alphaMid)} 34%, ${rgbToRgbaString(baseTone, alphaSoft)} 58%, ${rgbToRgbaString(baseTone, 0)} 82%)`
    );
  }

  if (vignette > 0.04) {
    const vigTone = params.isDarkForeground ? params.highlightRgb : params.shadowRgb;
    layers.push(
      `radial-gradient(ellipse 100% 100% at 50% 50%, ${rgbToRgbaString(vigTone, 0)} 56%, ${rgbToRgbaString(vigTone, vignette * 0.36)} 100%)`
    );
  }

  // Approximate the composited background color directly behind the calendar text
  const effectiveBackgroundRgb = mixRgb(params.regionRgb, baseTone, alphaStrong * 0.85);

  const shadowCSS = params.isDarkForeground
    ? `0 1px 12px ${rgbToRgbaString(params.highlightRgb, 0.35)}`
    : `0 2px 18px ${rgbToRgbaString(params.shadowRgb, 0.48)}, 0 1px 3px rgba(0,0,0,0.28)`;

  return {
    gradientCSS: layers.join(", "),
    treatment,
    effectiveBackgroundRgb,
    shadowCSS,
  };
}
