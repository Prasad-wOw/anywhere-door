import { describe, expect, it } from "vitest";
import { getContrastRatio, hexToRgb } from "@/engine/color-space";
import {
  applyThemeOverrides,
  generateAdaptiveThemeFromPixels,
} from "@/engine/theme-generator";
import { computeVisibleCropRect } from "@/engine/spatial-analysis";

function createSyntheticBuffer(
  width: number,
  height: number,
  painter: (x: number, y: number) => [number, number, number, number]
): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const [r, g, b, a] = painter(x, y);
      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = a;
    }
  }
  return buf;
}

describe("Adaptive Canvas Engine", () => {
  it("selects light readable text on dark artwork and meets WCAG AA contrast", () => {
    const buf = createSyntheticBuffer(120, 68, () => [18, 22, 30, 255]);
    const theme = generateAdaptiveThemeFromPixels({
      imageData: buf,
      width: 120,
      height: 68,
      viewportCategory: "desktop",
      typographyProfile: "editorial-serif",
    });

    expect(theme.isDarkBackground).toBe(true);
    expect(theme.contrastScore).toBeGreaterThanOrEqual(4.5);
    const ratio = getContrastRatio(
      hexToRgb(theme.foregroundColor),
      hexToRgb(theme.backgroundColor)
    );
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  it("selects dark readable text on bright snowy artwork", () => {
    const buf = createSyntheticBuffer(120, 68, () => [236, 240, 244, 255]);
    const theme = generateAdaptiveThemeFromPixels({
      imageData: buf,
      width: 120,
      height: 68,
      viewportCategory: "desktop",
      typographyProfile: "classic-serif",
    });

    expect(theme.isDarkBackground).toBe(false);
    expect(theme.contrastScore).toBeGreaterThanOrEqual(4.5);
  });

  it("places the calendar in the calm negative space opposite noisy artwork", () => {
    // Left half is calm dark teal; right half has high-frequency bright checkerboard detail
    const buf = createSyntheticBuffer(120, 68, (x, y) => {
      if (x < 60) return [16, 42, 48, 255];
      return (x + y) % 2 === 0 ? [250, 210, 90, 255] : [35, 18, 12, 255];
    });

    const theme = generateAdaptiveThemeFromPixels({
      imageData: buf,
      width: 120,
      height: 68,
      viewportCategory: "desktop",
    });

    expect(theme.layoutPosition.includes("left")).toBe(true);
  });

  it("adapts placement to compact portrait on mobile viewports", () => {
    const buf = createSyntheticBuffer(96, 170, () => [24, 28, 36, 255]);
    const theme = generateAdaptiveThemeFromPixels({
      imageData: buf,
      width: 96,
      height: 170,
      viewportCategory: "mobile",
    });

    expect(theme.layoutPosition).toBe("compact-portrait");
  });

  it("respects manual theme overrides over automatic choices", () => {
    const buf = createSyntheticBuffer(120, 68, () => [20, 24, 32, 255]);
    const base = generateAdaptiveThemeFromPixels({
      imageData: buf,
      width: 120,
      height: 68,
      viewportCategory: "desktop",
    });

    const overridden = applyThemeOverrides(base, {
      layoutPosition: "bottom-right",
      monthFont: "space",
      foregroundColor: "#ffeedd",
    });

    expect(overridden.layoutPosition).toBe("bottom-right");
    expect(overridden.monthFont).toBe("space");
    expect(overridden.foregroundColor).toBe("#ffeedd");
  });

  it("computes accurate cover crop rectangles for portrait and ultrawide screens", () => {
    const mobileCrop = computeVisibleCropRect(1920, 1080, 390, 844, 75, 50, 1);
    expect(mobileCrop.sh).toBe(1080);
    expect(mobileCrop.sw).toBeLessThan(1920);
    expect(mobileCrop.sx).toBeGreaterThan(0);

    const ultrawideCrop = computeVisibleCropRect(1920, 1080, 3440, 1440, 50, 20, 1);
    expect(ultrawideCrop.sw).toBe(1920);
    expect(ultrawideCrop.sh).toBeLessThan(1080);
  });
});
