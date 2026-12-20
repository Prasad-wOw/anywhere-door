import type { AdaptiveTheme, LayoutPosition, TypographyProfileId, ViewportCategory } from "@/types";
import { generateAdaptiveThemeFromPixels } from "@/engine/theme-generator";

interface WorkerInput {
  requestId: string;
  imageData: Uint8ClampedArray;
  width: number;
  height: number;
  viewportCategory: ViewportCategory;
  typographyProfile: TypographyProfileId;
  preferredLayout?: LayoutPosition;
  focalPoint: { x: number; y: number };
}

self.onmessage = (event: MessageEvent<WorkerInput>) => {
  const { requestId, ...input } = event.data;
  try {
    const theme: AdaptiveTheme = generateAdaptiveThemeFromPixels(input);
    self.postMessage({ requestId, theme });
  } catch (err) {
    self.postMessage({
      requestId,
      error: err instanceof Error ? err.message : "Unknown analysis error",
    });
  }
};
