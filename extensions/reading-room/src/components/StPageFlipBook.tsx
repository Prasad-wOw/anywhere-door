import React, { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { PageFlip } from 'page-flip';
import type { BookFormat, BookHighlight, InkPoint, InkStroke } from '../types/reading';
import { renderPdfPageWithMupdf, type PdfPageSize, type PdfTextSpan } from '../utils/mupdfClient';
import type { OfficeFixedPage } from '../utils/officeParsers';

export interface StPageFlipBookHandle {
  flipNext: () => void;
  flipPrev: () => void;
  flipToPage: (zeroBasedIndex: number) => void;
}

export interface ZoomAnchor {
  fx: number;
  fy: number;
  clientX: number;
  clientY: number;
}

interface StPageFlipBookProps {
  format: BookFormat;
  docId: string;
  isActive?: boolean;
  // PDF & fixed-page office props
  pdfNumPages?: number;
  pdfPageSizes?: PdfPageSize[];
  officePages?: OfficeFixedPage[];
  currentPdfPage?: number;
  pdfZoom?: number;
  showCover?: boolean;
  zoomAnchorRef?: React.MutableRefObject<ZoomAnchor | null>;
  // Shared annotation props (live in-place sync without rebuilding PageFlip)
  highlights?: BookHighlight[];
  strokes?: InkStroke[];
  penActive?: boolean;
  penTool?: 'draw' | 'eraser';
  penColor?: string;
  penThickness?: number;
  onAddStroke?: (stroke: InkStroke) => void;
  onDeleteStroke?: (strokeId: string) => void;
  // EPUB props
  chapterHtml?: string;
  chapterTitle?: string;
  bookTitle?: string;
  fontSize?: number;
  lineHeight?: number;
  textAlign?: 'left' | 'justify';
  onPageChange?: (zeroBasedPageIndex: number) => void;
  onEpubPageMeta?: (current: number, total: number) => void;
}

interface CachedLeaf {
  url: string;
  width: number;
}

const MAX_CACHE_ENTRIES = 48;
const SVG_NS = 'http://www.w3.org/2000/svg';

function hasSoloBackCover(pageCount: number, showCover: boolean): boolean {
  if (pageCount <= 1) return false;
  return showCover ? pageCount % 2 === 0 : pageCount % 2 === 1;
}

function getCoverSide(
  pageIndex: number,
  pageCount: number,
  showCover: boolean
): 'front' | 'back' | null {
  if (pageCount <= 1) return 'front';
  if (showCover && pageIndex === 0) return 'front';
  if (pageIndex === pageCount - 1 && hasSoloBackCover(pageCount, showCover)) return 'back';
  return null;
}

function pointsToSvgPath(points: InkPoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x.toFixed(2)} ${p.y.toFixed(2)} L ${(p.x + 0.1).toFixed(2)} ${p.y.toFixed(2)}`;
  }
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x.toFixed(2)} ${points[i].y.toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;
  return d;
}

function renderPdfHighlightLayer(
  layer: HTMLElement,
  pageNumber: number,
  pageSize: PdfPageSize,
  highlights: BookHighlight[],
  spans: PdfTextSpan[]
): void {
  layer.innerHTML = '';
  const pw = Math.max(1, pageSize.width);
  const ph = Math.max(1, pageSize.height);
  const pageHls = highlights.filter((h) => h.pageNumber === pageNumber);

  for (const hl of pageHls) {
    if (hl.rects && hl.rects.length > 0) {
      for (const r of hl.rects) {
        const div = document.createElement('div');
        div.className = `rr-pdf-hl-rect is-${hl.color}`;
        div.dataset.hlId = hl.id;
        div.title = hl.note || hl.text;
        div.style.left = `${(r.x / pw) * 100}%`;
        div.style.top = `${(r.y / ph) * 100}%`;
        div.style.width = `${(r.w / pw) * 100}%`;
        div.style.height = `${(r.h / ph) * 100}%`;
        layer.appendChild(div);
      }
    } else if (spans.length > 0) {
      const needle = hl.text.trim().toLowerCase();
      for (const sp of spans) {
        const sLower = sp.text.trim().toLowerCase();
        if (sLower.length > 2 && (needle.includes(sLower) || sLower.includes(needle))) {
          const div = document.createElement('div');
          div.className = `rr-pdf-hl-rect is-${hl.color}`;
          div.dataset.hlId = hl.id;
          div.title = hl.note || hl.text;
          div.style.left = `${(sp.x / pw) * 100}%`;
          div.style.top = `${(sp.y / ph) * 100}%`;
          div.style.width = `${(sp.w / pw) * 100}%`;
          div.style.height = `${(sp.h / ph) * 100}%`;
          layer.appendChild(div);
        }
      }
    }
  }
}

function renderPdfTextLayer(
  layer: HTMLElement,
  spans: PdfTextSpan[],
  pageSize: PdfPageSize,
  leafW: number
): void {
  layer.innerHTML = '';
  const pw = Math.max(1, pageSize.width);
  const ph = Math.max(1, pageSize.height);
  const scale = leafW / pw;

  const frag = document.createDocumentFragment();
  for (const sp of spans) {
    const span = document.createElement('span');
    span.textContent = sp.text;
    span.style.left = `${(sp.x / pw) * 100}%`;
    span.style.top = `${(sp.y / ph) * 100}%`;
    span.style.width = `${(sp.w / pw) * 100}%`;
    span.style.height = `${(sp.h / ph) * 100}%`;
    span.style.fontSize = `${Math.max(5, sp.fontSize * scale)}px`;
    frag.appendChild(span);
  }
  layer.appendChild(frag);
}

function renderPdfInkSvg(
  svg: SVGSVGElement,
  pageNumber: number,
  strokes: InkStroke[],
  penActive: boolean,
  penTool: 'draw' | 'eraser'
): void {
  svg.classList.toggle('is-active', penActive);
  svg.classList.toggle('is-draw', penActive && penTool === 'draw');
  svg.classList.toggle('is-eraser', penActive && penTool === 'eraser');

  while (svg.firstChild) svg.removeChild(svg.firstChild);

  const pageStrokes = strokes.filter((s) => s.pageNumber === pageNumber);
  for (const stk of pageStrokes) {
    const d = pointsToSvgPath(stk.points);
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', stk.color);
    path.setAttribute('stroke-width', String(stk.thickness));
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('vector-effect', 'non-scaling-stroke');
    path.style.pointerEvents = 'none';
    svg.appendChild(path);

    if (penActive && penTool === 'eraser') {
      const hit = document.createElementNS(SVG_NS, 'path');
      hit.setAttribute('d', d);
      hit.setAttribute('fill', 'none');
      hit.setAttribute('stroke', 'transparent');
      hit.setAttribute('stroke-width', String(Math.max(14, stk.thickness + 12)));
      hit.setAttribute('stroke-linecap', 'round');
      hit.setAttribute('stroke-linejoin', 'round');
      hit.setAttribute('vector-effect', 'non-scaling-stroke');
      hit.dataset.strokeId = stk.id;
      hit.style.pointerEvents = 'stroke';
      hit.style.cursor = 'cell';
      svg.appendChild(hit);
    }
  }
}

/** Split sanitized EPUB chapter HTML into fixed-height page fragments matching the physical book leaf. */
function paginateHtmlIntoLeafNodes(
  html: string,
  leafWidth: number,
  leafHeight: number,
  fontSize: number,
  lineHeight: number,
  textAlign: 'left' | 'justify',
  bookTitle: string,
  chapterTitle: string
): HTMLElement[] {
  const padX = 32;
  const padTop = 34;
  const padBottom = 26;
  const headerReserve = 38;
  const innerWidth = Math.max(180, leafWidth - padX * 2);
  const innerMaxH = Math.max(140, leafHeight - padTop - padBottom - headerReserve);

  const sandbox = document.createElement('div');
  sandbox.style.cssText = `
    position: fixed;
    left: -99999px;
    top: 0;
    width: ${innerWidth}px;
    visibility: hidden;
    pointer-events: none;
    font-size: ${fontSize}px;
    line-height: ${lineHeight};
    text-align: ${textAlign};
  `;
  sandbox.className = 'rr-epub-prose';
  document.body.appendChild(sandbox);

  const parsed = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const sourceRoot = parsed.body.firstElementChild;
  const blocks = sourceRoot ? Array.from(sourceRoot.children) : [];
  if (blocks.length === 0 && sourceRoot?.textContent?.trim()) {
    const p = document.createElement('p');
    p.textContent = sourceRoot.textContent;
    blocks.push(p);
  }

  const pageBuckets: HTMLElement[][] = [];
  let currentBucket: HTMLElement[] = [];

  for (const rawBlock of blocks) {
    const clone = rawBlock.cloneNode(true) as HTMLElement;
    sandbox.appendChild(clone);
    if (sandbox.scrollHeight > innerMaxH && currentBucket.length > 0) {
      pageBuckets.push(currentBucket);
      currentBucket = [];
      sandbox.innerHTML = '';
      const freshClone = rawBlock.cloneNode(true) as HTMLElement;
      sandbox.appendChild(freshClone);
      currentBucket.push(freshClone.cloneNode(true) as HTMLElement);
    } else {
      currentBucket.push(clone.cloneNode(true) as HTMLElement);
    }
  }
  if (currentBucket.length > 0 || pageBuckets.length === 0) {
    pageBuckets.push(currentBucket);
  }

  sandbox.remove();

  return pageBuckets.map((bucket, idx) => {
    const pageEl = document.createElement('div');
    pageEl.className = 'rr-stf-page is-epub';

    const header = document.createElement('div');
    header.className = 'rr-stf-epub-header';
    header.textContent = idx % 2 === 0 ? bookTitle : chapterTitle;
    pageEl.appendChild(header);

    const body = document.createElement('div');
    body.className = 'rr-epub-prose rr-stf-epub-body';
    body.style.fontSize = `${fontSize}px`;
    body.style.lineHeight = String(lineHeight);
    body.style.textAlign = textAlign;
    // Let users select/highlight text and double-click highlights without triggering PageFlip drag
    body.addEventListener('mousedown', (e) => e.stopPropagation());
    body.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    for (const node of bucket) body.appendChild(node);
    pageEl.appendChild(body);
    return pageEl;
  });
}

export const StPageFlipBook = React.forwardRef<StPageFlipBookHandle, StPageFlipBookProps>(
  (
    {
      format,
      docId,
      isActive = true,
      pdfNumPages = 1,
      pdfPageSizes = [],
      officePages = [],
      currentPdfPage = 1,
      pdfZoom = 1.2,
      showCover = false,
      zoomAnchorRef,
      highlights = [],
      strokes = [],
      penActive = false,
      penTool = 'draw',
      penColor = '#ef4444',
      penThickness = 3,
      onAddStroke,
      onDeleteStroke,
      chapterHtml = '',
      chapterTitle = '',
      bookTitle = '',
      fontSize = 18,
      lineHeight = 1.68,
      textAlign = 'left',
      onPageChange,
      onEpubPageMeta,
    },
    ref
  ) => {
    const stageRef = useRef<HTMLDivElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const pageFlipRef = useRef<PageFlip | null>(null);
    const baseFitRef = useRef<{ w: number; h: number }>({ w: 420, h: 580 });
    const latestPdfPageRef = useRef(currentPdfPage);
    latestPdfPageRef.current = currentPdfPage;

    // Live refs for annotation state so toggling pen color/thickness never rebuilds PageFlip
    const highlightsRef = useRef(highlights);
    highlightsRef.current = highlights;
    const strokesRef = useRef(strokes);
    strokesRef.current = strokes;
    const penStateRef = useRef({ penActive, penTool, penColor, penThickness });
    penStateRef.current = { penActive, penTool, penColor, penThickness };
    const onAddStrokeRef = useRef(onAddStroke);
    onAddStrokeRef.current = onAddStroke;
    const onDeleteStrokeRef = useRef(onDeleteStroke);
    onDeleteStrokeRef.current = onDeleteStroke;
    const isOfficePaged = (format === 'docx' || format === 'pptx') && officePages.length > 0;
    const isAnyPaged = format === 'pdf' || isOfficePaged;
    const effectiveNumPages = isOfficePaged ? officePages.length : pdfNumPages;
    const effectivePageSizes: PdfPageSize[] = isOfficePaged
      ? officePages.map((p) => ({ width: p.width, height: p.height }))
      : pdfPageSizes;

    const pdfPageSizesRef = useRef(effectivePageSizes);
    pdfPageSizesRef.current = effectivePageSizes;
    const officePagesRef = useRef(officePages);
    officePagesRef.current = officePages;

    // Per-leaf DOM element refs for instant in-place highlight/text/ink updates
    const pdfHlLayersRef = useRef<Map<number, HTMLElement>>(new Map());
    const pdfTextLayersRef = useRef<Map<number, HTMLElement>>(new Map());
    const pdfInkLayersRef = useRef<Map<number, SVGSVGElement>>(new Map());
    const pdfLeafSpansRef = useRef<Map<number, PdfTextSpan[]>>(new Map());

    // Keep EPUB proportional progress across font/size/cover/highlight re-pagination
    const epubProgressRef = useRef<number>(0);
    const lastChapterKeyRef = useRef<string>('');

    // Bounded LRU cache of rendered PDF leaf images so zoom rebuilds never flash white
    const pdfLeafCacheRef = useRef<Map<string, CachedLeaf>>(new Map());
    const lastDocIdRef = useRef<string>(docId);
    if (lastDocIdRef.current !== docId) {
      pdfLeafCacheRef.current.clear();
      pdfLeafSpansRef.current.clear();
      lastDocIdRef.current = docId;
    }

    const [settledZoom, setSettledZoom] = useState(pdfZoom);
    const [leafMetrics, setLeafMetrics] = useState<{ pageW: number; pageH: number }>({
      pageW: 420,
      pageH: 580,
    });
    const [coverSide, setCoverSide] = useState<'front' | 'back' | null>(null);
    const [viewportEpoch, setViewportEpoch] = useState(0);
    const lastViewportSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });

    const onPageChangeRef = useRef(onPageChange);
    onPageChangeRef.current = onPageChange;
    const onEpubPageMetaRef = useRef(onEpubPageMeta);
    onEpubPageMetaRef.current = onEpubPageMeta;

    useEffect(() => {
      if (Math.abs(settledZoom - pdfZoom) < 0.001) return;
      const id = window.setTimeout(() => setSettledZoom(pdfZoom), 60);
      return () => window.clearTimeout(id);
    }, [pdfZoom, settledZoom]);

    // Sync PDF & office-page highlight overlays in-place without destroying PageFlip
    useEffect(() => {
      if (!isAnyPaged) return;
      for (const [pageNum, layer] of pdfHlLayersRef.current.entries()) {
        const pSize = pdfPageSizesRef.current[pageNum - 1] || { width: 612, height: 792 };
        const spans = pdfLeafSpansRef.current.get(pageNum) || [];
        renderPdfHighlightLayer(layer, pageNum, pSize, highlights, spans);
      }
    }, [isAnyPaged, highlights]);

    // Sync PDF & office-page ink SVG overlays & text-layer pointer events in-place without destroying PageFlip
    useEffect(() => {
      if (!isAnyPaged) return;
      for (const [pageNum, svg] of pdfInkLayersRef.current.entries()) {
        renderPdfInkSvg(svg, pageNum, strokes, penActive, penTool);
      }
      for (const textLayer of pdfTextLayersRef.current.values()) {
        textLayer.style.pointerEvents = penActive ? 'none' : '';
      }
    }, [isAnyPaged, strokes, penActive, penTool]);

    // Refit Book View when viewport genuinely resizes (ignoring hidden 0x0 tabs & scrollbar jitter)
    useEffect(() => {
      const stageEl = stageRef.current;
      const viewportEl = stageEl?.closest('.rr-reader-canvas-host') as HTMLElement | null;
      if (!viewportEl || typeof ResizeObserver === 'undefined') return;

      const ro = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const w = Math.round(entry.contentRect.width);
        const h = Math.round(entry.contentRect.height);
        if (w < 100 || h < 100) return;
        const prev = lastViewportSizeRef.current;
        if (prev.w === 0 && prev.h === 0) {
          lastViewportSizeRef.current = { w, h };
          return;
        }
        if (Math.abs(w - prev.w) > 32 || Math.abs(h - prev.h) > 32) {
          lastViewportSizeRef.current = { w, h };
          setViewportEpoch((n) => n + 1);
        }
      });
      ro.observe(viewportEl);
      return () => ro.disconnect();
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        flipNext: () => {
          pageFlipRef.current?.flipNext('bottom');
        },
        flipPrev: () => {
          pageFlipRef.current?.flipPrev('bottom');
        },
        flipToPage: (idx: number) => {
          const pf = pageFlipRef.current;
          if (!pf) return;
          const safe = Math.max(0, Math.min(pf.getPageCount() - 1, idx));
          if (Math.abs(pf.getCurrentPageIndex() - safe) > 0) {
            pf.flip(safe);
          }
        },
      }),
      []
    );

    useLayoutEffect(() => {
      if (!isActive) return;
      const host = containerRef.current;
      const stageEl = stageRef.current;
      if (!host || !stageEl) return;
      const vpCheck = stageEl.closest('.rr-reader-canvas-host') as HTMLElement | null;
      if (vpCheck && (vpCheck.offsetWidth < 100 || vpCheck.offsetHeight < 100)) return;
      let cancelled = false;

      if (pageFlipRef.current) {
        try {
          pageFlipRef.current.destroy();
        } catch {
          // ignore
        }
        pageFlipRef.current = null;
      }
      host.innerHTML = '';
      pdfHlLayersRef.current.clear();
      pdfTextLayersRef.current.clear();
      pdfInkLayersRef.current.clear();

      const bookEl = document.createElement('div');
      bookEl.className = 'rr-stf-book-root';
      host.appendChild(bookEl);

      const viewportEl = stageEl.closest('.rr-reader-canvas-host') as HTMLElement | null;
      const rawW = viewportEl?.offsetWidth || window.innerWidth;
      const rawH = viewportEl?.offsetHeight || window.innerHeight - 60;
      const isNarrow = rawW < 700;
      const availW = Math.max(260, rawW - (isNarrow ? 24 : 120));
      const availH = Math.max(240, rawH - (isNarrow ? 32 : 48));

      let pageW = 420;
      let pageH = 580;

      if (isAnyPaged) {
        const refSize = pdfPageSizesRef.current[0] || { width: 612, height: 792 };
        const aspect = refSize.width / Math.max(1, refSize.height);
        const targetCols = isNarrow ? 1 : 2;
        let fitW = Math.min(Math.floor(availW / targetCols), Math.round(availH * aspect));
        fitW = Math.max(180, fitW);
        const fitH = Math.round(fitW / aspect);
        baseFitRef.current = { w: fitW, h: fitH };

        const zoomRatio = Math.max(0.35, settledZoom / 1.2);
        pageW = Math.max(150, Math.round(fitW * zoomRatio));
        pageH = Math.max(200, Math.round(fitH * zoomRatio));
      } else {
        const epubFitW = isNarrow
          ? Math.max(260, availW)
          : Math.max(220, Math.min(520, Math.floor(availW / 2)));
        const epubFitH = Math.max(240, Math.min(720, availH));
        baseFitRef.current = { w: epubFitW, h: epubFitH };
        pageW = epubFitW;
        pageH = epubFitH;
      }

      setLeafMetrics((prev) =>
        prev.pageW === pageW && prev.pageH === pageH ? prev : { pageW, pageH }
      );

      const spreadWidth = isNarrow ? pageW : pageW * 2;
      host.style.width = `${spreadWidth}px`;
      host.style.height = `${pageH}px`;
      bookEl.style.width = `${spreadWidth}px`;
      bookEl.style.height = `${pageH}px`;

      let pageNodes: HTMLElement[] = [];
      const pdfImgs = new Map<number, HTMLImageElement>();
      const sharpPdfPages = new Set<number>();
      const renderingPdfPages = new Set<number>();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetPxW = Math.round(pageW * dpr);

      if (isAnyPaged) {
        const count = Math.max(1, effectiveNumPages);
        for (let i = 1; i <= count; i++) {
          const pSize = pdfPageSizesRef.current[i - 1] || { width: 612, height: 792 };
          const scale = pageW / Math.max(1, pSize.width);
          const el = document.createElement('div');
          el.className = 'rr-stf-page is-pdf';
          el.dataset.pageNumber = String(i);
          el.dataset.zoom = String(scale);

          if (isOfficePaged) {
            const officePage = officePagesRef.current[i - 1];
            const scaler = document.createElement('div');
            scaler.className = 'rr-office-page-scaler';
            scaler.style.width = `${pSize.width}px`;
            scaler.style.height = `${pSize.height}px`;
            scaler.style.transform = `scale(${scale})`;
            scaler.style.transformOrigin = 'top left';
            scaler.innerHTML = officePage?.html || '';
            scaler.addEventListener('mousedown', (e) => {
              // Allow text selection/highlighting directly inside DOCX/PPTX pages while corners flip!
              const target = e.target as HTMLElement | null;
              if (target && target.closest('p, h1, h2, h3, h4, li, td, th, span, div.rr-pptx-p')) {
                e.stopPropagation();
              }
            });
            el.appendChild(scaler);
          } else {
            const img = document.createElement('img');
            img.alt = '';
            img.draggable = false;
            const cached = pdfLeafCacheRef.current.get(`${docId}:${i}`);
            if (cached) {
              img.src = cached.url;
              if (cached.width >= targetPxW * 0.9 && cached.width <= targetPxW * 1.45) {
                sharpPdfPages.add(i);
              }
            }
            el.appendChild(img);
            pdfImgs.set(i, img);
          }

          // Highlight overlay layer (multiplies directly onto leaf image/page!)
          const hlLayer = document.createElement('div');
          hlLayer.className = 'rr-pdf-highlight-layer';
          hlLayer.setAttribute('aria-hidden', 'true');
          const cachedSpans = pdfLeafSpansRef.current.get(i) || [];
          renderPdfHighlightLayer(hlLayer, i, pSize, highlightsRef.current, cachedSpans);
          el.appendChild(hlLayer);
          pdfHlLayersRef.current.set(i, hlLayer);

          if (!isOfficePaged) {
            // MuPDF text selection layer (select/highlight without blocking corner page curls)
            const textLayer = document.createElement('div');
            textLayer.className = 'rr-mupdf-text-layer';
            if (penStateRef.current.penActive) textLayer.style.pointerEvents = 'none';
            if (cachedSpans.length > 0) {
              renderPdfTextLayer(textLayer, cachedSpans, pSize, pageW);
            }
            textLayer.addEventListener('mousedown', (e) => {
              if ((e.target as HTMLElement)?.tagName === 'SPAN') {
                e.stopPropagation();
              }
            });
            el.appendChild(textLayer);
            pdfTextLayersRef.current.set(i, textLayer);
          }

          // Vector SVG ink layer for Pen & Eraser directly inside Book View
          const inkSvg = document.createElementNS(SVG_NS, 'svg');
          inkSvg.setAttribute('class', 'rr-ink-layer');
          inkSvg.setAttribute('viewBox', `0 0 ${pSize.width} ${pSize.height}`);
          inkSvg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
          renderPdfInkSvg(
            inkSvg,
            i,
            strokesRef.current,
            penStateRef.current.penActive,
            penStateRef.current.penTool
          );

          let draftPts: InkPoint[] | null = null;
          let draftPathEl: SVGPathElement | null = null;
          let isErasing = false;

          const toPdfPt = (ev: PointerEvent): InkPoint => {
            const rect = inkSvg.getBoundingClientRect();
            return {
              x: ((ev.clientX - rect.left) / Math.max(1, rect.width)) * pSize.width,
              y: ((ev.clientY - rect.top) / Math.max(1, rect.height)) * pSize.height,
            };
          };

          inkSvg.addEventListener('mousedown', (ev) => {
            if (penStateRef.current.penActive) ev.stopPropagation();
          });
          inkSvg.addEventListener('pointerdown', (ev) => {
            const st = penStateRef.current;
            if (!st.penActive || ev.button !== 0) return;
            ev.preventDefault();
            ev.stopPropagation();

            if (st.penTool === 'eraser') {
              isErasing = true;
              const sid = (ev.target as SVGElement | null)?.dataset?.strokeId;
              if (sid) onDeleteStrokeRef.current?.(sid);
              return;
            }
            inkSvg.setPointerCapture(ev.pointerId);
            draftPts = [toPdfPt(ev)];
            draftPathEl = document.createElementNS(SVG_NS, 'path');
            draftPathEl.setAttribute('fill', 'none');
            draftPathEl.setAttribute('stroke', st.penColor);
            draftPathEl.setAttribute('stroke-width', String(st.penThickness));
            draftPathEl.setAttribute('stroke-linecap', 'round');
            draftPathEl.setAttribute('stroke-linejoin', 'round');
            draftPathEl.setAttribute('vector-effect', 'non-scaling-stroke');
            draftPathEl.setAttribute('d', pointsToSvgPath(draftPts));
            inkSvg.appendChild(draftPathEl);
          });
          inkSvg.addEventListener('pointermove', (ev) => {
            const st = penStateRef.current;
            if (!st.penActive) return;
            if (st.penTool === 'eraser') {
              if (isErasing) {
                const hit = document.elementFromPoint(ev.clientX, ev.clientY) as SVGElement | null;
                const sid = hit?.dataset?.strokeId;
                if (sid) onDeleteStrokeRef.current?.(sid);
              }
              return;
            }
            if (!draftPts || !draftPathEl) return;
            ev.preventDefault();
            ev.stopPropagation();
            const pt = toPdfPt(ev);
            const last = draftPts[draftPts.length - 1];
            if (Math.hypot(pt.x - last.x, pt.y - last.y) >= 0.8) {
              draftPts.push(pt);
              draftPathEl.setAttribute('d', pointsToSvgPath(draftPts));
            }
          });
          const endDraw = (ev: PointerEvent) => {
            if (isErasing) {
              isErasing = false;
              return;
            }
            if (!draftPts) return;
            ev.preventDefault();
            ev.stopPropagation();
            const st = penStateRef.current;
            const pts = draftPts;
            draftPts = null;
            if (draftPathEl) {
              draftPathEl.remove();
              draftPathEl = null;
            }
            if (pts.length > 0) {
              onAddStrokeRef.current?.({
                id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                color: st.penColor,
                thickness: st.penThickness,
                pageNumber: i,
                points: pts,
                createdAt: Date.now(),
              });
            }
          };
          inkSvg.addEventListener('pointerup', endDraw);
          inkSvg.addEventListener('pointercancel', endDraw);

          el.appendChild(inkSvg);
          pdfInkLayersRef.current.set(i, inkSvg);

          pageNodes.push(el);
        }
      } else {
        const chKey = `${docId}:${chapterTitle}`;
        if (lastChapterKeyRef.current !== chKey) {
          epubProgressRef.current = 0;
          lastChapterKeyRef.current = chKey;
        }
        pageNodes = paginateHtmlIntoLeafNodes(
          chapterHtml,
          pageW,
          pageH,
          fontSize,
          lineHeight,
          textAlign,
          bookTitle,
          chapterTitle
        );
      }

      const startIdx =
        isAnyPaged
          ? Math.max(0, Math.min(pageNodes.length - 1, latestPdfPageRef.current - 1))
          : Math.max(
              0,
              Math.min(
                pageNodes.length - 1,
                Math.round(epubProgressRef.current * Math.max(0, pageNodes.length - 1))
              )
            );

      if (!isAnyPaged) {
        onEpubPageMetaRef.current?.(startIdx, pageNodes.length);
      }

      const initialCover = getCoverSide(startIdx, pageNodes.length, Boolean(showCover));
      setCoverSide(initialCover);
      if (initialCover) {
        bookEl.dataset.coverSide = initialCover;
      } else {
        delete bookEl.dataset.coverSide;
      }

      const pf = new PageFlip(bookEl, {
        width: pageW,
        height: pageH,
        size: 'fixed',
        minWidth: 140,
        maxWidth: 3200,
        minHeight: 180,
        maxHeight: 3600,
        drawShadow: true,
        maxShadowOpacity: 0.45,
        flippingTime: 620,
        usePortrait: isNarrow,
        showCover: isNarrow ? false : Boolean(showCover),
        autoSize: false,
        showPageCorners: true,
        useMouseEvents: true,
        startPage: startIdx,
      });

      pf.loadFromHTML(pageNodes);
      pageFlipRef.current = pf;

      const anchor = zoomAnchorRef?.current;
      if (anchor && viewportEl) {
        const prevStageTransform = stageEl.style.transform;
        stageEl.style.transform = '';
        const newRect = bookEl.getBoundingClientRect();
        viewportEl.scrollLeft += newRect.left + anchor.fx * newRect.width - anchor.clientX;
        viewportEl.scrollTop += newRect.top + anchor.fy * newRect.height - anchor.clientY;
        stageEl.style.transform = prevStageTransform;
        zoomAnchorRef.current = null;
      }

      const cacheSet = (key: string, val: CachedLeaf) => {
        const cache = pdfLeafCacheRef.current;
        if (cache.has(key)) cache.delete(key);
        cache.set(key, val);
        if (cache.size > MAX_CACHE_ENTRIES) {
          const oldest = cache.keys().next().value;
          if (oldest !== undefined) cache.delete(oldest);
        }
      };

      const renderPdfIndex = async (pageOneBased: number) => {
        if (
          cancelled ||
          format !== 'pdf' ||
          pageOneBased < 1 ||
          pageOneBased > pdfNumPages ||
          sharpPdfPages.has(pageOneBased) ||
          renderingPdfPages.has(pageOneBased)
        ) {
          return;
        }
        renderingPdfPages.add(pageOneBased);
        try {
          const pSize = pdfPageSizesRef.current[pageOneBased - 1] || { width: 612, height: 792 };
          const rawScale = (pageW / Math.max(1, pSize.width)) * dpr;
          const maxScale = 2200 / Math.max(1, pSize.width);
          const scale = Math.min(rawScale, maxScale);
          const res = await renderPdfPageWithMupdf(docId, pageOneBased, scale);
          if (cancelled) return;

          const canvas = document.createElement('canvas');
          canvas.width = res.width;
          canvas.height = res.height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.putImageData(
              new ImageData(new Uint8ClampedArray(res.rgbaBuffer), res.width, res.height),
              0,
              0
            );
            const url = canvas.toDataURL('image/webp', 0.9);
            cacheSet(`${docId}:${pageOneBased}`, { url, width: res.width });
            const img = pdfImgs.get(pageOneBased);
            if (img) {
              img.src = url;
              sharpPdfPages.add(pageOneBased);
            }
          }

          // Cache & populate MuPDF text layer + fallback highlights for Book View
          if (res.spans) {
            pdfLeafSpansRef.current.set(pageOneBased, res.spans);
            const textLayer = pdfTextLayersRef.current.get(pageOneBased);
            if (textLayer) {
              renderPdfTextLayer(textLayer, res.spans, pSize, pageW);
            }
            const hlLayer = pdfHlLayersRef.current.get(pageOneBased);
            if (hlLayer) {
              renderPdfHighlightLayer(
                hlLayer,
                pageOneBased,
                pSize,
                highlightsRef.current,
                res.spans
              );
            }
          }
        } catch {
          // ignore worker cancel
        } finally {
          renderingPdfPages.delete(pageOneBased);
        }
      };

      const warmNearbyPdfPages = async (centerIdx: number) => {
        if (format !== 'pdf') return;
        const centerOneBased = centerIdx + 1;
        const order = [
          centerOneBased,
          centerOneBased - 1,
          centerOneBased + 1,
          centerOneBased - 2,
          centerOneBased + 2,
          centerOneBased + 3,
        ];
        for (const p of order) {
          if (cancelled) return;
          await renderPdfIndex(p);
        }
      };

      if (format === 'pdf') {
        void warmNearbyPdfPages(startIdx);
      }

      pf.on('changeState', (ev) => {
        const flipping = ev.data === 'flipping' || ev.data === 'user_fold';
        bookEl.classList.toggle('is-flipping', flipping);
      });

      pf.on('flip', (e) => {
        const idx = typeof e.data === 'number' ? e.data : pf.getCurrentPageIndex();
        const total = pf.getPageCount();
        const side = getCoverSide(idx, total, Boolean(showCover));
        setCoverSide(side);
        if (side) {
          bookEl.dataset.coverSide = side;
        } else {
          delete bookEl.dataset.coverSide;
        }

        onPageChangeRef.current?.(idx);
        if (!isAnyPaged) {
          epubProgressRef.current = total > 1 ? idx / (total - 1) : 0;
          onEpubPageMetaRef.current?.(idx, total);
        } else if (format === 'pdf') {
          void warmNearbyPdfPages(idx);
        }
      });

      return () => {
        cancelled = true;
        try {
          pf.destroy();
        } catch {
          // ignore
        }
        pageFlipRef.current = null;
      };
    }, [
      isActive,
      isAnyPaged,
      isOfficePaged,
      effectiveNumPages,
      format,
      docId,
      pdfNumPages,
      settledZoom,
      showCover,
      viewportEpoch,
      chapterHtml,
      fontSize,
      lineHeight,
      textAlign,
      bookTitle,
      chapterTitle,
    ]);

    const liveVisualScale =
      isAnyPaged && settledZoom > 0 ? pdfZoom / settledZoom : 1;
    const isLiveZooming = Math.abs(liveVisualScale - 1) > 0.005;

    const isNarrowView =
      (stageRef.current?.closest('.rr-reader-canvas-host') as HTMLElement | null)?.offsetWidth !==
        undefined &&
      ((stageRef.current?.closest('.rr-reader-canvas-host') as HTMLElement | null)?.offsetWidth ||
        1000) < 700;

    const coverShiftX = isNarrowView
      ? 0
      : coverSide === 'front'
      ? -Math.round(leafMetrics.pageW / 2)
      : coverSide === 'back'
      ? Math.round(leafMetrics.pageW / 2)
      : 0;

    return (
      <div
        ref={stageRef}
        className={`rr-stf-stage ${coverSide ? `is-cover-${coverSide}` : ''}`}
        style={
          isLiveZooming
            ? { transform: `scale(${liveVisualScale})`, transformOrigin: 'center center', transition: 'none' }
            : undefined
        }
      >
        <div
          ref={containerRef}
          className="rr-stf-mount"
          data-zoom={pdfZoom}
          data-cover-side={coverSide || 'spread'}
          style={
            coverShiftX !== 0
              ? { transform: `translateX(${coverShiftX}px)` }
              : undefined
          }
        />
      </div>
    );
  }
);
