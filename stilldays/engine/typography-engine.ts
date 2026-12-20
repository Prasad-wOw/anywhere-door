import type {
  FontFamilyKey,
  LayoutPosition,
  TypographyProfileId,
} from "@/types";

export interface TypographySelection {
  monthFont: FontFamilyKey;
  dateFont: FontFamilyKey;
  fontWeight: number;
  fontScale: number;
  letterSpacing: string;
  textAlignment: "left" | "center" | "right";
}

interface ProfilePreset {
  monthFont: FontFamilyKey;
  dateFont: FontFamilyKey;
  baseWeight: number;
  letterSpacing: string;
  scaleFactor: number;
}

const TYPOGRAPHY_PROFILES: Record<TypographyProfileId, ProfilePreset> = {
  "editorial-serif": {
    monthFont: "cormorant",
    dateFont: "manrope",
    baseWeight: 400,
    letterSpacing: "0.04em",
    scaleFactor: 1.06,
  },
  "classic-serif": {
    monthFont: "playfair",
    dateFont: "inter",
    baseWeight: 500,
    letterSpacing: "0.02em",
    scaleFactor: 1.02,
  },
  "contemporary-sans": {
    monthFont: "manrope",
    dateFont: "manrope",
    baseWeight: 400,
    letterSpacing: "0.01em",
    scaleFactor: 0.98,
  },
  "minimal-geometric": {
    monthFont: "space",
    dateFont: "inter",
    baseWeight: 400,
    letterSpacing: "0.02em",
    scaleFactor: 0.96,
  },
  "humanist-sans": {
    monthFont: "inter",
    dateFont: "inter",
    baseWeight: 400,
    letterSpacing: "0.015em",
    scaleFactor: 0.98,
  },
  "expressive-display": {
    monthFont: "dmserif",
    dateFont: "manrope",
    baseWeight: 400,
    letterSpacing: "0.03em",
    scaleFactor: 1.04,
  },
};

export const FONT_CSS_MAP: Record<FontFamilyKey, string> = {
  cormorant: "'Cormorant Garamond', Georgia, serif",
  playfair: "'Playfair Display', Georgia, serif",
  dmserif: "'DM Serif Display', Georgia, serif",
  baskerville: "'Libre Baskerville', Georgia, serif",
  manrope: "'Manrope', system-ui, sans-serif",
  inter: "'Inter', system-ui, sans-serif",
  space: "'Space Grotesk', system-ui, sans-serif",
  notoserif: "'Noto Serif', Georgia, serif",
};

export const FONT_DISPLAY_NAMES: Record<FontFamilyKey, string> = {
  cormorant: "Cormorant Garamond",
  playfair: "Playfair Display",
  dmserif: "DM Serif Display",
  baskerville: "Libre Baskerville",
  manrope: "Manrope",
  inter: "Inter",
  space: "Space Grotesk",
  notoserif: "Noto Serif",
};

export function selectAdaptiveTypography(params: {
  profile: TypographyProfileId;
  layout: LayoutPosition;
  textAlignment: "left" | "center" | "right";
  averageEdgeDensity: number;
  isDarkBackground: boolean;
}): TypographySelection {
  const preset = TYPOGRAPHY_PROFILES[params.profile] ?? TYPOGRAPHY_PROFILES["editorial-serif"];

  // Slightly increase weight on textured or bright backgrounds for crisp legibility
  let weight = preset.baseWeight;
  if (params.averageEdgeDensity > 0.24) {
    weight = Math.min(600, weight + 100);
  }
  if (!params.isDarkBackground && weight < 500) {
    weight = 500;
  }

  return {
    monthFont: preset.monthFont,
    dateFont: preset.dateFont,
    fontWeight: weight,
    fontScale: preset.scaleFactor,
    letterSpacing: preset.letterSpacing,
    textAlignment: params.textAlignment,
  };
}
