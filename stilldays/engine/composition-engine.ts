import type { LayoutPosition, ViewportCategory } from "@/types";
import { type RGB, clamp, getContrastRatio } from "./color-space";
import type { SpatialCell, SpatialGridAnalysis } from "./spatial-analysis";

export interface PlacementCandidate {
  layout: LayoutPosition;
  /** Normalized bounding box in grid coordinates (0..1) */
  box: { x0: number; y0: number; x1: number; y1: number };
  textAlignment: "left" | "center" | "right";
  score: number;
  negativeSpaceScore: number;
  contrastScore: number;
  compositionScore: number;
  simplicityScore: number;
  responsiveScore: number;
  subjectOverlapPenalty: number;
  regionAverageRgb: RGB;
  regionLuminance: number;
}

export interface PlacementWeights {
  negativeSpace: number;
  contrast: number;
  composition: number;
  simplicity: number;
  responsive: number;
}

export const DEFAULT_PLACEMENT_WEIGHTS: PlacementWeights = {
  negativeSpace: 0.30,
  contrast: 0.25,
  composition: 0.20,
  simplicity: 0.15,
  responsive: 0.10,
};

const CANDIDATE_DEFINITIONS: Array<{
  layout: LayoutPosition;
  box: { x0: number; y0: number; x1: number; y1: number };
  textAlignment: "left" | "center" | "right";
  compositionWeight: number;
}> = [
  {
    layout: "left",
    box: { x0: 0.06, y0: 0.22, x1: 0.44, y1: 0.78 },
    textAlignment: "left",
    compositionWeight: 0.96,
  },
  {
    layout: "right",
    box: { x0: 0.56, y0: 0.22, x1: 0.94, y1: 0.78 },
    textAlignment: "left",
    compositionWeight: 0.96,
  },
  {
    layout: "upper-left",
    box: { x0: 0.06, y0: 0.1, x1: 0.44, y1: 0.52 },
    textAlignment: "left",
    compositionWeight: 0.88,
  },
  {
    layout: "upper-right",
    box: { x0: 0.56, y0: 0.1, x1: 0.94, y1: 0.52 },
    textAlignment: "left",
    compositionWeight: 0.88,
  },
  {
    layout: "bottom-left",
    box: { x0: 0.06, y0: 0.46, x1: 0.44, y1: 0.88 },
    textAlignment: "left",
    compositionWeight: 0.90,
  },
  {
    layout: "bottom-right",
    box: { x0: 0.56, y0: 0.46, x1: 0.94, y1: 0.88 },
    textAlignment: "left",
    compositionWeight: 0.90,
  },
  {
    layout: "center",
    box: { x0: 0.28, y0: 0.24, x1: 0.72, y1: 0.76 },
    textAlignment: "center",
    compositionWeight: 0.78,
  },
  {
    layout: "bottom-horizontal",
    box: { x0: 0.1, y0: 0.62, x1: 0.9, y1: 0.9 },
    textAlignment: "center",
    compositionWeight: 0.82,
  },
  {
    layout: "split",
    box: { x0: 0.08, y0: 0.18, x1: 0.92, y1: 0.82 },
    textAlignment: "left",
    compositionWeight: 0.84,
  },
  {
    layout: "compact-portrait",
    box: { x0: 0.08, y0: 0.48, x1: 0.92, y1: 0.89 },
    textAlignment: "center",
    compositionWeight: 0.92,
  },
];

function getViewportScore(layout: LayoutPosition, viewport: ViewportCategory): number {
  if (viewport === "mobile") {
    if (layout === "compact-portrait") return 1.0;
    if (layout === "bottom-horizontal") return 0.92;
    if (layout === "center") return 0.72;
    return 0.18; // narrow half-width side layouts don't fit portrait mobile cleanly
  }
  if (viewport === "tablet") {
    if (layout === "left" || layout === "right" || layout === "bottom-left" || layout === "bottom-right") {
      return 0.92;
    }
    if (layout === "compact-portrait") return 0.55;
    return 0.82;
  }
  if (viewport === "ultrawide") {
    if (layout === "left" || layout === "right" || layout === "split") return 0.98;
    if (layout === "compact-portrait") return 0.25;
    return 0.82;
  }
  // desktop
  if (layout === "compact-portrait") return 0.25;
  if (layout === "left" || layout === "right") return 1.0;
  return 0.88;
}

export function getRegionCells(
  grid: SpatialGridAnalysis,
  box: { x0: number; y0: number; x1: number; y1: number }
): SpatialCell[] {
  const c0 = Math.max(0, Math.floor(box.x0 * grid.cols));
  const c1 = Math.min(grid.cols - 1, Math.ceil(box.x1 * grid.cols) - 1);
  const r0 = Math.max(0, Math.floor(box.y0 * grid.rows));
  const r1 = Math.min(grid.rows - 1, Math.ceil(box.y1 * grid.rows) - 1);

  return grid.cells.filter(
    (cell) => cell.col >= c0 && cell.col <= c1 && cell.row >= r0 && cell.row <= r1
  );
}

export function evaluatePlacementCandidates(
  grid: SpatialGridAnalysis,
  viewport: ViewportCategory,
  preferredLayout?: LayoutPosition,
  weights: PlacementWeights = DEFAULT_PLACEMENT_WEIGHTS
): PlacementCandidate[] {
  const white: RGB = { r: 248, g: 247, b: 243 };
  const ink: RGB = { r: 22, g: 24, b: 28 };

  const results: PlacementCandidate[] = CANDIDATE_DEFINITIONS.map((def) => {
    const cells = getRegionCells(grid, def.box);
    const count = cells.length || 1;

    let negSum = 0;
    let edgeSum = 0;
    let salSum = 0;
    let lumSum = 0;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let lumVarSum = 0;

    for (const c of cells) {
      negSum += c.negativeSpaceScore;
      edgeSum += c.edgeDensity;
      salSum += c.saliency;
      lumSum += c.luminance;
      lumVarSum += c.luminanceVariance;
      rSum += c.averageRgb.r;
      gSum += c.averageRgb.g;
      bSum += c.averageRgb.b;
    }

    const negativeSpaceScore = clamp(negSum / count, 0, 1);
    const avgEdge = edgeSum / count;
    const avgSaliency = salSum / count;
    const avgLum = lumSum / count;
    const avgLumVar = lumVarSum / count;

    const regionAverageRgb: RGB = {
      r: Math.round(rSum / count),
      g: Math.round(gSum / count),
      b: Math.round(bSum / count),
    };

    const bestContrast = Math.max(
      getContrastRatio(white, regionAverageRgb),
      getContrastRatio(ink, regionAverageRgb)
    );
    // Normalize contrast score: >= 7:1 -> 1.0, 4.5:1 -> ~0.72, < 2 -> low
    const contrastScore = clamp((bestContrast - 1.2) / 7.5, 0, 1);

    const simplicityScore = clamp(1 - (avgEdge * 0.65 + avgLumVar * 1.4), 0, 1);
    const responsiveScore = getViewportScore(def.layout, viewport);

    // Subject overlap penalty based on distance to detected salient center & region saliency
    // Only apply center-proximity penalty when the image actually has meaningful saliency
    const boxCenterX = ((def.box.x0 + def.box.x1) / 2) * 100;
    const boxCenterY = ((def.box.y0 + def.box.y1) / 2) * 100;
    const distToSubject = Math.hypot(
      boxCenterX - grid.detectedSubjectCenter.x,
      boxCenterY - grid.detectedSubjectCenter.y
    );
    const saliencyGate = clamp(grid.averageSaliency * 3.5, 0, 1);
    const proximityPenalty =
      distToSubject < 24 ? ((24 - distToSubject) / 60) * saliencyGate : 0;
    const subjectOverlapPenalty = clamp(avgSaliency * 0.42 + proximityPenalty, 0, 0.75);

    const preferenceBoost = preferredLayout && preferredLayout === def.layout ? 0.08 : 0;
    const compositionScore = clamp(def.compositionWeight + preferenceBoost, 0, 1);

    const score =
      negativeSpaceScore * weights.negativeSpace +
      contrastScore * weights.contrast +
      compositionScore * weights.composition +
      simplicityScore * weights.simplicity +
      responsiveScore * weights.responsive -
      subjectOverlapPenalty;

    return {
      layout: def.layout,
      box: def.box,
      textAlignment: def.textAlignment,
      score,
      negativeSpaceScore,
      contrastScore,
      compositionScore,
      simplicityScore,
      responsiveScore,
      subjectOverlapPenalty,
      regionAverageRgb,
      regionLuminance: avgLum,
    };
  });

  return results.sort((a, b) => b.score - a.score);
}

export function getCandidateDefinition(layout: LayoutPosition) {
  return (
    CANDIDATE_DEFINITIONS.find((c) => c.layout === layout) ??
    CANDIDATE_DEFINITIONS[0]
  );
}
