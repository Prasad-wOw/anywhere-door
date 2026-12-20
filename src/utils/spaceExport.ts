import { jsPDF } from 'jspdf';
import PptxGenJS from 'pptxgenjs';
import { toPng } from 'html-to-image';
import type {
  AnywhereDoorTemplateFile,
  CanvasObject,
  Space,
  SpaceSlide,
  SpaceTemplateData,
} from '../types/anywhere';
import { uid } from './fileUrl';

export interface CapturedFrame {
  title: string;
  dataUrl: string;
  width: number;
  height: number;
}

const TRANSPARENT_SVG_PLACEHOLDER =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>');

const EXPORT_EXCLUDE_SELECTORS = [
  '.ad-corner-top-left',
  '.ad-corner-top-right',
  '.ad-draw-ham-btn',
  '.ad-slot-dots-bar',
  '.ad-dock-stage-layer',
  '.ad-toolbox-toggle',
  '.ad-inspector-anchor',
  '.ad-marquee-box',
  '.ad-space-loading-stack',
  '.ad-modal-backdrop',
  '.ad-context-radial',
  '.ad-align-guides-layer',
  '.ad-draw-link-tooltip',
];

export function sanitizeFileStem(raw: string, fallback = 'anywhere-door-space'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '')
    .replace(/\s+/g, '-');
  return cleaned || fallback;
}

function deepCloneJson<T>(val: T): T {
  try {
    return JSON.parse(JSON.stringify(val));
  } catch {
    return val;
  }
}

export function cloneObjectsWithFreshIds(objects: CanvasObject[]): CanvasObject[] {
  return (objects || []).map((obj) => ({
    ...deepCloneJson(obj),
    id: uid('obj'),
  }));
}

export function cloneSlidesWithFreshIds(slides?: SpaceSlide[]): SpaceSlide[] | undefined {
  if (!slides || slides.length === 0) return undefined;
  return slides.map((sl) => ({
    id: uid('slide'),
    title: sl.title,
    objects: cloneObjectsWithFreshIds(sl.objects || []),
    excalidrawElements: sl.excalidrawElements ? deepCloneJson(sl.excalidrawElements) : [],
    excalidrawFiles: sl.excalidrawFiles ? deepCloneJson(sl.excalidrawFiles) : {},
  }));
}

export function buildTemplateDataFromSpace(
  space: Space,
  options?: { name?: string; slideIndex?: number }
): SpaceTemplateData {
  const isSlides = space.canvasType === 'slides' && (space.slides?.length || 0) > 0;
  const targetSlideIdx =
    isSlides && typeof options?.slideIndex === 'number'
      ? Math.max(0, Math.min((space.slides?.length || 1) - 1, options.slideIndex))
      : null;

  if (targetSlideIdx !== null && space.slides) {
    const sl = space.slides[targetSlideIdx];
    return {
      name: (options?.name || '').trim() || `${space.name} - ${sl.title}`,
      icon: space.icon || '✨',
      canvasType: 'slides',
      background: deepCloneJson(space.background),
      showDots: Boolean(space.showDots),
      snapToGrid: Boolean(space.snapToGrid),
      gridSize: space.gridSize || 24,
      objects: [],
      excalidrawElements: [],
      excalidrawFiles: {},
      slides: [
        {
          id: uid('slide'),
          title: sl.title,
          objects: cloneObjectsWithFreshIds(sl.objects || []),
          excalidrawElements: sl.excalidrawElements ? deepCloneJson(sl.excalidrawElements) : [],
          excalidrawFiles: sl.excalidrawFiles ? deepCloneJson(sl.excalidrawFiles) : {},
        },
      ],
    };
  }

  return {
    name: (options?.name || '').trim() || space.name,
    icon: space.icon || '✨',
    canvasType: space.canvasType === 'slides' ? 'slides' : 'infinite',
    background: deepCloneJson(space.background),
    showDots: Boolean(space.showDots),
    snapToGrid: Boolean(space.snapToGrid),
    gridSize: space.gridSize || 24,
    objects: cloneObjectsWithFreshIds(space.objects || []),
    excalidrawElements: space.excalidrawElements ? deepCloneJson(space.excalidrawElements) : [],
    excalidrawFiles: space.excalidrawFiles ? deepCloneJson(space.excalidrawFiles) : {},
    ...(isSlides ? { slides: cloneSlidesWithFreshIds(space.slides) } : {}),
  };
}

export function buildAdtTemplatePayload(
  space: Space,
  options?: { name?: string; slideIndex?: number }
): AnywhereDoorTemplateFile {
  const scope: 'space' | 'slide' =
    space.canvasType === 'slides' && typeof options?.slideIndex === 'number' ? 'slide' : 'space';
  const spaceData = buildTemplateDataFromSpace(space, options);
  return {
    format: 'anywhere-door-template',
    version: 1,
    exportedAt: Date.now(),
    scope,
    templateName: spaceData.name,
    space: spaceData,
  };
}

export function parseAdtTemplateText(rawText: string, fallbackName = 'Imported Template'): AnywhereDoorTemplateFile {
  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid .adt file (not valid JSON).');
  }

  // Support both full AnywhereDoorTemplateFile wrapper and bare SpaceTemplateData/Space JSON
  const candidateSpace =
    parsed?.format === 'anywhere-door-template' && parsed?.space
      ? parsed.space
      : parsed?.objects || parsed?.slides
      ? parsed
      : null;

  if (!candidateSpace || typeof candidateSpace !== 'object') {
    throw new Error('This file does not appear to be an Anywhere Door (.adt) template.');
  }

  const canvasType = candidateSpace.canvasType === 'slides' ? 'slides' : 'infinite';
  const slides: SpaceSlide[] | undefined =
    canvasType === 'slides'
      ? Array.isArray(candidateSpace.slides) && candidateSpace.slides.length > 0
        ? candidateSpace.slides.map((sl: any, i: number) => ({
            id: uid('slide'),
            title: String(sl?.title || `Slot ${i + 1}`),
            objects: cloneObjectsWithFreshIds(Array.isArray(sl?.objects) ? sl.objects : []),
            excalidrawElements: Array.isArray(sl?.excalidrawElements)
              ? deepCloneJson(sl.excalidrawElements)
              : [],
            excalidrawFiles:
              sl?.excalidrawFiles && typeof sl.excalidrawFiles === 'object'
                ? deepCloneJson(sl.excalidrawFiles)
                : {},
          }))
        : [
            {
              id: uid('slide'),
              title: 'Slot 1',
              objects: cloneObjectsWithFreshIds(
                Array.isArray(candidateSpace.objects) ? candidateSpace.objects : []
              ),
              excalidrawElements: Array.isArray(candidateSpace.excalidrawElements)
                ? deepCloneJson(candidateSpace.excalidrawElements)
                : [],
              excalidrawFiles:
                candidateSpace.excalidrawFiles && typeof candidateSpace.excalidrawFiles === 'object'
                  ? deepCloneJson(candidateSpace.excalidrawFiles)
                  : {},
            },
          ]
      : undefined;

  const templateName = String(
    parsed?.templateName || candidateSpace.name || fallbackName
  ).trim() || fallbackName;

  return {
    format: 'anywhere-door-template',
    version: 1,
    exportedAt: Number(parsed?.exportedAt) || Date.now(),
    scope: parsed?.scope === 'slide' ? 'slide' : 'space',
    templateName,
    space: {
      name: templateName,
      icon: String(candidateSpace.icon || '✨'),
      canvasType,
      background: candidateSpace.background || {
        mode: 'light',
        presetId: 'light-default',
        wallpaperType: 'none',
      },
      showDots: candidateSpace.showDots !== false,
      snapToGrid: Boolean(candidateSpace.snapToGrid),
      gridSize: Number(candidateSpace.gridSize) || 24,
      objects:
        canvasType === 'infinite'
          ? cloneObjectsWithFreshIds(
              Array.isArray(candidateSpace.objects) ? candidateSpace.objects : []
            )
          : [],
      excalidrawElements:
        canvasType === 'infinite' && Array.isArray(candidateSpace.excalidrawElements)
          ? deepCloneJson(candidateSpace.excalidrawElements)
          : [],
      excalidrawFiles:
        canvasType === 'infinite' &&
        candidateSpace.excalidrawFiles &&
        typeof candidateSpace.excalidrawFiles === 'object'
          ? deepCloneJson(candidateSpace.excalidrawFiles)
          : {},
      ...(slides ? { slides } : {}),
    },
  };
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

export function downloadAdtTemplate(payload: AnywhereDoorTemplateFile, stem?: string): string {
  const safeStem = sanitizeFileStem(stem || payload.templateName || payload.space.name, 'space-template');
  const fileName = safeStem.toLowerCase().endsWith('.adt') ? safeStem : `${safeStem}.adt`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerBlobDownload(blob, fileName);
  return fileName;
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

function shouldIncludeCaptureNode(node: HTMLElement): boolean {
  if (!node || typeof node.matches !== 'function') return true;
  for (const sel of EXPORT_EXCLUDE_SELECTORS) {
    if (node.matches(sel)) return false;
  }
  return true;
}

export async function captureElementSnapshotPng(
  viewportEl: HTMLElement,
  backgroundColor: string
): Promise<{ dataUrl: string; width: number; height: number }> {
  const rect = viewportEl.getBoundingClientRect();
  const width = Math.max(320, Math.round(rect.width || 1280));
  const height = Math.max(200, Math.round(rect.height || 720));

  viewportEl.classList.add('is-exporting');
  try {
    const baseOpts = {
      width,
      height,
      pixelRatio: 2,
      backgroundColor,
      imagePlaceholder: TRANSPARENT_SVG_PLACEHOLDER,
      filter: shouldIncludeCaptureNode,
      cacheBust: false,
    };
    try {
      const dataUrl = await toPng(viewportEl, baseOpts);
      return { dataUrl, width, height };
    } catch {
      // Retry without font embedding if a remote stylesheet blocks CSS rules
      const dataUrl = await toPng(viewportEl, { ...baseOpts, skipFonts: true });
      return { dataUrl, width, height };
    }
  } finally {
    viewportEl.classList.remove('is-exporting');
  }
}

export async function exportFramesToPdf(frames: CapturedFrame[], fileStem: string): Promise<string> {
  if (frames.length === 0) throw new Error('Nothing to export to PDF.');
  const first = frames[0];
  const doc = new jsPDF({
    orientation: first.width >= first.height ? 'landscape' : 'portrait',
    unit: 'px',
    format: [first.width, first.height],
    compress: true,
  });

  frames.forEach((frame, idx) => {
    if (idx > 0) {
      doc.addPage([frame.width, frame.height], frame.width >= frame.height ? 'landscape' : 'portrait');
    }
    doc.addImage(frame.dataUrl, 'PNG', 0, 0, frame.width, frame.height, undefined, 'FAST');
  });

  const fileName = `${sanitizeFileStem(fileStem)}.pdf`;
  doc.save(fileName);
  return fileName;
}

export async function exportFramesToPptx(
  frames: CapturedFrame[],
  presentationTitle: string,
  fileStem: string,
  bgColor = '#ffffff'
): Promise<string> {
  if (frames.length === 0) throw new Error('Nothing to export to PowerPoint.');
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = presentationTitle || fileStem;
  pptx.subject = 'Exported from Anywhere Door';

  const cleanBgHex = /^#[0-9a-f]{6}$/i.test(bgColor.trim()) ? bgColor.trim().slice(1) : 'FFFFFF';
  const slideW = 13.333;
  const slideH = 7.5;

  for (const frame of frames) {
    const slide = pptx.addSlide();
    slide.background = { color: cleanBgHex };
    const ratio = frame.width / Math.max(1, frame.height);
    let drawW = slideW;
    let drawH = drawW / ratio;
    if (drawH > slideH) {
      drawH = slideH;
      drawW = drawH * ratio;
    }
    const offsetX = (slideW - drawW) / 2;
    const offsetY = (slideH - drawH) / 2;
    slide.addImage({
      data: frame.dataUrl,
      x: offsetX,
      y: offsetY,
      w: drawW,
      h: drawH,
    });
  }

  const fileName = `${sanitizeFileStem(fileStem)}.pptx`;
  await pptx.writeFile({ fileName });
  return fileName;
}

export async function shareOrDownloadPng(
  dataUrl: string,
  fileStem: string,
  title: string
): Promise<'shared' | 'downloaded'> {
  const fileName = `${sanitizeFileStem(fileStem)}.png`;
  const blob = await dataUrlToBlob(dataUrl);
  const file = new File([blob], fileName, { type: 'image/png' });

  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
    share?: (data?: ShareData) => Promise<void>;
  };

  if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({ title, files: [file] });
      return 'shared';
    } catch (err: any) {
      if (err?.name === 'AbortError') return 'shared';
      // Fall through to direct download when native share declines
    }
  }

  triggerBlobDownload(blob, fileName);
  return 'downloaded';
}

export async function copyPngToClipboard(dataUrl: string): Promise<boolean> {
  if (!navigator.clipboard || typeof ClipboardItem === 'undefined') return false;
  try {
    const blob = await dataUrlToBlob(dataUrl);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}
