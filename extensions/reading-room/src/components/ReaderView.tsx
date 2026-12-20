import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpenCheck,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  Highlighter,
  Image as ImageIcon,
  ListTree,
  Maximize2,
  Minimize2,
  Pause,
  PenTool,
  Save,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  BookBookmark,
  BookHighlight,
  BookRecord,
  HighlightColor,
  HighlightRect,
  InkStroke,
  ParsedEpubDocument,
  ReaderSettings,
} from '../types/reading';
import { loadBookBinary } from '../storage/readingDb';
import { parseEpubBuffer } from '../utils/bookParsers';
import { parseDocxBuffer, parsePptxBuffer, type OfficeFixedPage } from '../utils/officeParsers';
import {
  closePdfInMupdf,
  getPdfPageTextWithMupdf,
  openPdfInMupdf,
  renderPdfPageWithMupdf,
  searchPdfWithMupdf,
  type PdfPageSize,
  type PdfTextSpan,
} from '../utils/mupdfClient';
import {
  applyBionicTransformToHtml,
  exportQuoteCardPng,
  lookupWordDefinition,
} from '../utils/quoteCard';
import { ReaderAppearancePopover } from './ReaderAppearancePopover';
import { PdfOutlineItem, ReaderDrawer, SearchHit } from './ReaderDrawer';
import { StPageFlipBook, type StPageFlipBookHandle, type ZoomAnchor } from './StPageFlipBook';
import { InkOverlay } from './InkOverlay';

interface ReaderViewProps {
  book: BookRecord;
  settings: ReaderSettings;
  isActive?: boolean;
  isVisible?: boolean;
  isDirty?: boolean;
  zenBarsRevealed?: boolean;
  onZenBarEnter?: () => void;
  onZenBarLeave?: () => void;
  saveToast?: boolean;
  onBack: () => void;
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void;
  onUpdateBook: (bookId: string, updater: (prev: BookRecord) => BookRecord) => void;
  onUpdateDocument?: (updater: (prev: BookRecord) => BookRecord) => void;
  onSaveDocument?: () => void;
}

const PEN_PRIMARY_COLORS: { hex: string; label: string }[] = [
  { hex: '#ef4444', label: 'Red' },
  { hex: '#2563eb', label: 'Blue' },
  { hex: '#16a34a', label: 'Green' },
  { hex: '#eab308', label: 'Yellow' },
  { hex: '#18181b', label: 'Black' },
];

const HIGHLIGHT_COLORS: { id: HighlightColor; hex: string; label: string }[] = [
  { id: 'amber', hex: '#f59e0b', label: 'Amber' },
  { id: 'mint', hex: '#10b981', label: 'Mint' },
  { id: 'sky', hex: '#38bdf8', label: 'Sky' },
  { id: 'rose', hex: '#fb7185', label: 'Rose' },
  { id: 'lavender', hex: '#a78bfa', label: 'Lavender' },
];

function injectHighlightsIntoHtml(html: string, highlights: BookHighlight[]): string {
  if (!highlights.length) return html;
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return html;

  for (const hl of highlights) {
    const needle = hl.text.trim();
    if (needle.length < 3) continue;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode() as Text | null;
    while (node) {
      if (!node.parentElement?.closest('mark.rr-inline-hl')) {
        const val = node.nodeValue || '';
        const idx = val.indexOf(needle);
        if (idx !== -1) {
          const before = val.slice(0, idx);
          const after = val.slice(idx + needle.length);
          const frag = doc.createDocumentFragment();
          if (before) frag.appendChild(doc.createTextNode(before));
          const mark = doc.createElement('mark');
          mark.className = `rr-inline-hl is-${hl.color}`;
          mark.dataset.hlId = hl.id;
          if (hl.note) mark.title = hl.note;
          mark.textContent = needle;
          frag.appendChild(mark);
          if (after) frag.appendChild(doc.createTextNode(after));
          node.replaceWith(frag);
          break;
        }
      }
      node = walker.nextNode() as Text | null;
    }
  }
  return root.innerHTML;
}

function normalizeSpreadPage(page: number, total: number, showCover: boolean): number {
  const safe = Math.max(1, Math.min(Math.max(1, total), page));
  if (showCover) {
    if (safe <= 1) return 1;
    return safe % 2 === 0 ? safe : safe - 1;
  }
  return safe % 2 === 1 ? safe : Math.max(1, safe - 1);
}

interface PdfPageCanvasProps {
  docId: string;
  pageNumber: number;
  pageSize: PdfPageSize;
  zoom: number;
  visible?: boolean;
  showPageBadge?: boolean;
  highlights: BookHighlight[];
  strokes: InkStroke[];
  penActive: boolean;
  penTool: 'draw' | 'eraser';
  penColor: string;
  penThickness: number;
  onAddStroke: (stroke: InkStroke) => void;
  onDeleteStroke: (strokeId: string) => void;
  onSnapshot?: (pageNumber: number, dataUrl: string) => void;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = React.memo(
  ({
    docId,
    pageNumber,
    pageSize,
    zoom,
    visible = true,
    showPageBadge = true,
    highlights,
    strokes,
    penActive,
    penTool,
    penColor,
    penThickness,
    onAddStroke,
    onDeleteStroke,
    onSnapshot,
  }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [spans, setSpans] = useState<PdfTextSpan[]>([]);

    const cssWidth = Math.max(1, Math.round(pageSize.width * zoom));
    const cssHeight = Math.max(1, Math.round(pageSize.height * zoom));

    useEffect(() => {
      if (!docId || !visible) return;
      let cancelled = false;
      const timer = window.setTimeout(() => {
        void (async () => {
          try {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const rendered = await renderPdfPageWithMupdf(docId, pageNumber, zoom * dpr);
            if (cancelled) return;

            const canvas = canvasRef.current;
            if (canvas) {
              const ctx = canvas.getContext('2d');
              if (ctx) {
                canvas.width = rendered.width;
                canvas.height = rendered.height;
                const imgData = new ImageData(
                  new Uint8ClampedArray(rendered.rgbaBuffer),
                  rendered.width,
                  rendered.height
                );
                ctx.putImageData(imgData, 0, 0);
                if (onSnapshot) {
                  try {
                    onSnapshot(pageNumber, canvas.toDataURL('image/webp', 0.9));
                  } catch {
                    // ignore snapshot failure
                  }
                }
              }
            }
            setSpans(rendered.spans);
          } catch {
            // cancelled render or worker disposal
          }
        })();
      }, 85);

      return () => {
        cancelled = true;
        window.clearTimeout(timer);
      };
    }, [docId, pageNumber, zoom, visible, onSnapshot]);

    const pageHighlights = useMemo(
      () => highlights.filter((h) => h.pageNumber === pageNumber),
      [highlights, pageNumber]
    );

    const renderedHighlightRects = useMemo(() => {
      const items: { id: string; hlId: string; color: HighlightColor; note?: string; text: string; rect: HighlightRect }[] = [];
      for (const hl of pageHighlights) {
        if (hl.rects && hl.rects.length > 0) {
          hl.rects.forEach((r, idx) => {
            items.push({
              id: `${hl.id}-${idx}`,
              hlId: hl.id,
              color: hl.color,
              note: hl.note,
              text: hl.text,
              rect: r,
            });
          });
        } else if (spans.length > 0) {
          const needle = hl.text.trim().toLowerCase();
          spans.forEach((sp, idx) => {
            const sLower = sp.text.trim().toLowerCase();
            if (sLower.length > 2 && (needle.includes(sLower) || sLower.includes(needle))) {
              items.push({
                id: `${hl.id}-sp-${idx}`,
                hlId: hl.id,
                color: hl.color,
                note: hl.note,
                text: hl.text,
                rect: { x: sp.x, y: sp.y, w: sp.w, h: sp.h },
              });
            }
          });
        }
      }
      return items;
    }, [pageHighlights, spans]);

    return (
      <div
        className="rr-pdf-page-box"
        data-page-number={pageNumber}
        data-zoom={zoom}
        style={{ width: cssWidth, height: cssHeight }}
      >
        <canvas ref={canvasRef} />
        <div className="rr-pdf-highlight-layer" aria-hidden="true">
          {renderedHighlightRects.map((item) => (
            <div
              key={item.id}
              data-hl-id={item.hlId}
              className={`rr-pdf-hl-rect is-${item.color}`}
              title={item.note || item.text}
              style={{
                left: item.rect.x * zoom,
                top: item.rect.y * zoom,
                width: item.rect.w * zoom,
                height: item.rect.h * zoom,
              }}
            />
          ))}
        </div>
        <div className="rr-mupdf-text-layer" style={penActive ? { pointerEvents: 'none' } : undefined}>
          {spans.map((sp, i) => (
            <span
              key={i}
              style={{
                left: sp.x * zoom,
                top: sp.y * zoom,
                width: sp.w * zoom,
                height: sp.h * zoom,
                fontSize: Math.max(6, sp.fontSize * zoom),
              }}
            >
              {sp.text}
            </span>
          ))}
        </div>
        <InkOverlay
          strokes={strokes.filter((s) => s.pageNumber === pageNumber)}
          coordWidth={pageSize.width}
          coordHeight={pageSize.height}
          active={penActive}
          tool={penTool}
          color={penColor}
          thickness={penThickness}
          pageNumber={pageNumber}
          onAddStroke={onAddStroke}
          onDeleteStroke={onDeleteStroke}
        />
        {showPageBadge && <span className="rr-pdf-page-badge">p. {pageNumber}</span>}
      </div>
    );
  }
);

interface OfficePageCanvasProps {
  page: OfficeFixedPage;
  zoom: number;
  showPageBadge?: boolean;
  highlights: BookHighlight[];
  strokes: InkStroke[];
  penActive: boolean;
  penTool: 'draw' | 'eraser';
  penColor: string;
  penThickness: number;
  onAddStroke: (stroke: InkStroke) => void;
  onDeleteStroke: (strokeId: string) => void;
}

const OfficePageCanvas: React.FC<OfficePageCanvasProps> = React.memo(
  ({
    page,
    zoom,
    showPageBadge = true,
    highlights,
    strokes,
    penActive,
    penTool,
    penColor,
    penThickness,
    onAddStroke,
    onDeleteStroke,
  }) => {
    const cssWidth = Math.max(1, Math.round(page.width * zoom));
    const cssHeight = Math.max(1, Math.round(page.height * zoom));
    const pageHighlights = useMemo(
      () => highlights.filter((h) => h.pageNumber === page.pageNumber),
      [highlights, page.pageNumber]
    );

    return (
      <div
        className="rr-pdf-page-box rr-office-page-box"
        data-page-number={page.pageNumber}
        data-zoom={zoom}
        style={{ width: cssWidth, height: cssHeight }}
      >
        <div
          className="rr-office-page-scaler"
          style={{
            width: page.width,
            height: page.height,
            transform: `scale(${zoom})`,
            transformOrigin: 'top left',
            pointerEvents: penActive ? 'none' : 'auto',
          }}
          dangerouslySetInnerHTML={{ __html: page.html }}
        />
        <div className="rr-pdf-highlight-layer" aria-hidden="true">
          {pageHighlights.map((hl) =>
            (hl.rects || []).map((r, idx) => (
              <div
                key={`${hl.id}-${idx}`}
                data-hl-id={hl.id}
                className={`rr-pdf-hl-rect is-${hl.color}`}
                title={hl.note || hl.text}
                style={{
                  left: r.x * zoom,
                  top: r.y * zoom,
                  width: r.w * zoom,
                  height: r.h * zoom,
                }}
              />
            ))
          )}
        </div>
        <InkOverlay
          strokes={strokes.filter((s) => s.pageNumber === page.pageNumber)}
          coordWidth={page.width}
          coordHeight={page.height}
          active={penActive}
          tool={penTool}
          color={penColor}
          thickness={penThickness}
          pageNumber={page.pageNumber}
          onAddStroke={onAddStroke}
          onDeleteStroke={onDeleteStroke}
        />
        {showPageBadge && <span className="rr-pdf-page-badge">p. {page.pageNumber}</span>}
      </div>
    );
  }
);

interface LoadedPdfMeta {
  numPages: number;
  pageSizes: PdfPageSize[];
}

export const ReaderView: React.FC<ReaderViewProps> = ({
  book,
  settings,
  isActive = true,
  isVisible,
  isDirty = false,
  zenBarsRevealed = false,
  onZenBarEnter,
  onZenBarLeave,
  saveToast = false,
  onBack,
  onUpdateSettings,
  onUpdateBook,
  onUpdateDocument,
  onSaveDocument,
}) => {
  const applyDocEdit = useCallback(
    (updater: (prev: BookRecord) => BookRecord) => {
      if (onUpdateDocument) onUpdateDocument(updater);
      else onUpdateBook(book.id, updater);
    },
    [onUpdateDocument, onUpdateBook, book.id]
  );

  // Double-click delete popover for EPUB & PDF highlights
  const [hlDeletePop, setHlDeletePop] = useState<{
    hlId: string;
    x: number;
    y: number;
  } | null>(null);

  // Pen annotation state (per reader tab)
  const [penActive, setPenActive] = useState(false);
  const [penTool, setPenTool] = useState<'draw' | 'eraser'>('draw');
  const [penColor, setPenColor] = useState('#ef4444');
  const [penThickness, setPenThickness] = useState(3);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [epubDoc, setEpubDoc] = useState<ParsedEpubDocument | null>(null);
  const [officePages, setOfficePages] = useState<OfficeFixedPage[]>([]);
  const [pdfDoc, setPdfDoc] = useState<LoadedPdfMeta | null>(null);
  const [pdfOutline, setPdfOutline] = useState<PdfOutlineItem[]>([]);
  const [visiblePdfPages, setVisiblePdfPages] = useState<Set<number>>(new Set([1, 2, 3]));

  const [chapterIndex, setChapterIndex] = useState(book.currentChapterIndex || 0);
  const [pdfPage, setPdfPage] = useState(Math.max(1, book.currentPage || 1));
  const [epubSubPage, setEpubSubPage] = useState(0);
  const [epubSubPageCount, setEpubSubPageCount] = useState(1);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'toc' | 'highlights' | 'bookmarks' | 'search'>('toc');
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  const [rulerY, setRulerY] = useState(260);
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pageInputDraft, setPageInputDraft] = useState('');
  const [editingPageInput, setEditingPageInput] = useState(false);
  const [epubBookMeta, setEpubBookMeta] = useState<{ current: number; total: number }>({
    current: 0,
    total: 1,
  });
  const [hairlineHover, setHairlineHover] = useState<{ pct: number; targetPage: number } | null>(
    null
  );

  const stPageFlipRef = useRef<StPageFlipBookHandle>(null);
  const zoomAnchorRef = useRef<ZoomAnchor | null>(null);

  const [selectionBar, setSelectionBar] = useState<{
    text: string;
    x: number;
    y: number;
    pageNumber?: number;
    rects?: HighlightRect[];
    noteMode: boolean;
    noteDraft: string;
    dictResult: {
      word: string;
      phonetic?: string;
      partOfSpeech?: string;
      definition: string;
    } | null;
    dictLoading: boolean;
    copied: boolean;
  } | null>(null);

  const contentViewportRef = useRef<HTMLDivElement>(null);
  const epubPaginatedRef = useRef<HTMLDivElement>(null);
  const pdfZoomRef = useRef(settings.pdfZoom);
  pdfZoomRef.current = settings.pdfZoom;
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({
    w: 960,
    h: 720,
  });

  useEffect(() => {
    const el = contentViewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 100 && h > 100) {
        setViewportSize((prev) =>
          Math.abs(prev.w - w) < 2 && Math.abs(prev.h - h) < 2 ? prev : { w, h }
        );
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isActive]);

  const getAdaptivePageZoom = useCallback(
    (pageSize: { width: number; height: number }, mode: 'scroll' | 'page' | 'spread') => {
      const pw = Math.max(1, pageSize.width);
      const ph = Math.max(1, pageSize.height);
      const userScale = Math.max(0.35, settings.pdfZoom / 1.2);
      const availW = Math.max(260, viewportSize.w - (mode === 'spread' ? 96 : 84));
      const availH = Math.max(260, viewportSize.h - 48);

      let baseFit = availW / pw;
      if (mode === 'scroll') {
        // Fit comfortably inside width while capping overly tall tiny-width pages
        const maxScrollWidth = Math.min(availW, 920);
        baseFit = maxScrollWidth / pw;
      } else if (mode === 'page') {
        baseFit = Math.min(availW / pw, availH / ph);
      } else {
        // Two-page spread
        baseFit = Math.min((availW / 2 - 4) / pw, availH / ph);
      }

      // Clamp extremes so tiny or huge documents remain readable
      const clampedBase = Math.max(0.15, Math.min(3.5, baseFit));
      return Math.round(clampedBase * userScale * 1000) / 1000;
    },
    [viewportSize.w, viewportSize.h, settings.pdfZoom]
  );

  const handleFitToPage = useCallback(() => {
    onUpdateSettings({ pdfZoom: 1.2 });
    const el = contentViewportRef.current;
    if (el) {
      el.scrollTo({ left: 0, behavior: 'smooth' });
    }
  }, [onUpdateSettings]);

  // DOCX & PPTX behave identically to fixed-page PDFs (slides = pages, docx pages = pages)
  const isPagedDoc = book.format === 'pdf' || book.format === 'docx' || book.format === 'pptx';
  const isFlowDoc = book.format === 'epub';
  const sectionLabel = 'Sec';

  // Load book binary and initialize parser
  useEffect(() => {
    let active = true;
    let openedPdfInWorker = false;
    setLoading(true);
    setError(null);
    setOfficePages([]);

    void (async () => {
      try {
        const buffer = await loadBookBinary(book.id);
        if (!buffer) {
          if (active) setError('Book file was not found in local IndexedDB storage.');
          return;
        }
        if (book.format === 'epub') {
          const parsed = await parseEpubBuffer(buffer, book.fileName, { resolveImages: true });
          if (!active) return;
          setEpubDoc(parsed);
          const safeChapter = Math.min(
            Math.max(0, book.currentChapterIndex || 0),
            Math.max(0, parsed.chapters.length - 1)
          );
          setChapterIndex(safeChapter);
          if (parsed.totalWords && parsed.totalWords !== book.totalWords) {
            onUpdateBook(book.id, (prev) => ({
              ...prev,
              totalPages: Math.max(1, parsed.chapters.length),
              totalWords: parsed.totalWords,
            }));
          }
        } else if (book.format === 'docx' || book.format === 'pptx') {
          const parsed =
            book.format === 'docx'
              ? await parseDocxBuffer(buffer, book.fileName)
              : await parsePptxBuffer(buffer, book.fileName);
          if (!active) return;
          setOfficePages(parsed.pages);
          setPdfDoc({
            numPages: parsed.pages.length,
            pageSizes: parsed.pages.map((p) => ({ width: p.width, height: p.height })),
          });
          setPdfOutline(
            parsed.pages.map((p, idx) => ({
              id: `off-out-${idx}`,
              title: p.title || `Page ${p.pageNumber}`,
              pageNumber: p.pageNumber,
              level: 0,
            }))
          );
          const safePage = Math.min(Math.max(1, book.currentPage || 1), Math.max(1, parsed.pages.length));
          setPdfPage(safePage);
          setVisiblePdfPages(
            new Set([safePage, Math.max(1, safePage - 1), Math.min(parsed.pages.length, safePage + 1)])
          );
          if (parsed.totalWords && parsed.totalWords !== book.totalWords) {
            onUpdateBook(book.id, (prev) => ({
              ...prev,
              totalPages: Math.max(1, parsed.pages.length),
              totalWords: parsed.totalWords,
            }));
          }
        } else {
          const opened = await openPdfInMupdf(book.id, buffer);
          openedPdfInWorker = true;
          if (!active) {
            void closePdfInMupdf(book.id);
            return;
          }
          setPdfDoc({ numPages: opened.numPages, pageSizes: opened.pageSizes });
          setPdfOutline(opened.outline);
          const safePage = Math.min(Math.max(1, book.currentPage || 1), opened.numPages);
          setPdfPage(safePage);
          setVisiblePdfPages(
            new Set([safePage, Math.max(1, safePage - 1), Math.min(opened.numPages, safePage + 1)])
          );
        }
      } catch (err: any) {
        if (active) setError(err?.message || 'Failed to open book');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      window.speechSynthesis?.cancel();
      if (openedPdfInWorker) {
        void closePdfInMupdf(book.id);
      }
    };
  }, [book.id]);

  // Persist reading progress cleanly whenever chapterIndex / pdfPage / epubSubPage changes
  useEffect(() => {
    if (loading || error) return;
    if (isFlowDoc && epubDoc) {
      const totalCh = Math.max(1, epubDoc.chapters.length);
      const frac =
        settings.layout === 'scroll'
          ? (chapterIndex + 0.5) / totalCh
          : (chapterIndex + (epubSubPage + 1) / Math.max(1, epubSubPageCount)) / totalCh;
      const pct = totalCh === 1 && settings.layout === 'scroll'
        ? 100
        : Math.min(100, Math.max(1, Math.round(frac * 100)));
      onUpdateBook(book.id, (prev) => ({
        ...prev,
        currentChapterIndex: chapterIndex,
        currentPage: chapterIndex + 1,
        totalPages: totalCh,
        progress: pct,
        completedAt: pct >= 99 ? prev.completedAt || Date.now() : prev.completedAt,
      }));
    } else if (isPagedDoc && pdfDoc) {
      const total = Math.max(1, pdfDoc.numPages);
      const pct = Math.min(100, Math.max(1, Math.round((pdfPage / total) * 100)));
      onUpdateBook(book.id, (prev) => ({
        ...prev,
        currentPage: pdfPage,
        totalPages: total,
        progress: pct,
        completedAt: pct >= 99 ? prev.completedAt || Date.now() : prev.completedAt,
      }));
    }
  }, [
    book.id,
    book.format,
    chapterIndex,
    pdfPage,
    epubSubPage,
    epubSubPageCount,
    settings.layout,
    epubDoc,
    pdfDoc,
    loading,
    error,
  ]);

  // Recalculate paginated EPUB column count when in 'page' or 'spread' mode
  useEffect(() => {
    if (!isFlowDoc || settings.layout === 'scroll') {
      setEpubSubPageCount(1);
      setEpubSubPage(0);
      return;
    }
    const timer = window.setTimeout(() => {
      const el = epubPaginatedRef.current;
      if (!el || el.clientWidth <= 0) return;
      const stride = el.clientWidth + 48;
      const pages = Math.max(1, Math.ceil((el.scrollWidth - 8) / stride));
      setEpubSubPageCount(pages);
      setEpubSubPage((curr) => Math.min(curr, pages - 1));
    }, 60);
    return () => window.clearTimeout(timer);
  }, [
    book.format,
    chapterIndex,
    settings.layout,
    settings.fontSize,
    settings.lineHeight,
    settings.pageWidth,
    settings.font,
    settings.bionicReading,
    drawerOpen,
    epubDoc,
  ]);

  // Intersection observer for PDF scroll mode lazy rendering + active page tracking
  useEffect(() => {
    if (!isPagedDoc || !pdfDoc || settings.layout !== 'scroll') return;
    const root = contentViewportRef.current;
    if (!root) return;
    const boxes = [...root.querySelectorAll<HTMLElement>('.rr-pdf-page-box')];
    if (!boxes.length) return;

    const io = new IntersectionObserver(
      (entries) => {
        let topVisible: { page: number; ratio: number } | null = null;
        setVisiblePdfPages((prev) => {
          const next = new Set(prev);
          for (const entry of entries) {
            const p = Number((entry.target as HTMLElement).dataset.pageNumber || 1);
            if (entry.isIntersecting) {
              next.add(p);
              if (p > 1) next.add(p - 1);
              if (p < pdfDoc.numPages) next.add(p + 1);
              if (!topVisible || entry.intersectionRatio > topVisible.ratio) {
                topVisible = { page: p, ratio: entry.intersectionRatio };
              }
            }
          }
          return next;
        });
        if (topVisible && (topVisible as { page: number }).page !== pdfPage) {
          setPdfPage((topVisible as { page: number }).page);
        }
      },
      { root, rootMargin: '260px 0px', threshold: [0.15, 0.5] }
    );

    boxes.forEach((b) => io.observe(b));
    return () => io.disconnect();
  }, [isPagedDoc, pdfDoc, settings.layout, settings.pdfZoom]);

  const activeChapter = epubDoc?.chapters[chapterIndex];

  const processedChapterHtml = useMemo(() => {
    if (!activeChapter) return '';
    const chHighlights = book.highlights.filter(
      (h) => h.chapterIndex === chapterIndex || typeof h.chapterIndex !== 'number'
    );
    let html = injectHighlightsIntoHtml(activeChapter.html, chHighlights);
    if (settings.bionicReading) {
      html = applyBionicTransformToHtml(html);
    }
    return html;
  }, [activeChapter, settings.bionicReading, book.highlights, chapterIndex]);

  const goNext = useCallback(() => {
    if (settings.layout === 'book') {
      if (isFlowDoc && epubDoc) {
        if (epubBookMeta.current < Math.max(0, epubBookMeta.total - 2)) {
          stPageFlipRef.current?.flipNext();
        } else if (chapterIndex < epubDoc.chapters.length - 1) {
          setChapterIndex((c) => c + 1);
          setEpubSubPage(0);
        }
      } else {
        stPageFlipRef.current?.flipNext();
      }
      return;
    }

    if (isFlowDoc && epubDoc) {
      if (settings.layout !== 'scroll' && epubSubPage < epubSubPageCount - 1) {
        setEpubSubPage((p) => p + 1);
      } else if (chapterIndex < epubDoc.chapters.length - 1) {
        setChapterIndex((c) => c + 1);
        setEpubSubPage(0);
        contentViewportRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else if (isPagedDoc && pdfDoc) {
      let target: number;
      if (settings.layout === 'spread') {
        const showCover = Boolean(settings.bookShowCover);
        const aligned = normalizeSpreadPage(pdfPage, pdfDoc.numPages, showCover);
        target =
          showCover && aligned === 1
            ? Math.min(pdfDoc.numPages, 2)
            : Math.min(pdfDoc.numPages, aligned + 2);
      } else {
        target = Math.min(pdfDoc.numPages, pdfPage + 1);
      }
      setPdfPage(target);
      if (settings.layout === 'scroll') {
        contentViewportRef.current
          ?.querySelector(`[data-page-number="${target}"]`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [
    settings.layout,
    settings.bookShowCover,
    book.format,
    epubDoc,
    pdfDoc,
    epubBookMeta,
    epubSubPage,
    epubSubPageCount,
    chapterIndex,
    pdfPage,
  ]);

  const goPrev = useCallback(() => {
    if (settings.layout === 'book') {
      if (isFlowDoc && epubDoc) {
        if (epubBookMeta.current > 0) {
          stPageFlipRef.current?.flipPrev();
        } else if (chapterIndex > 0) {
          setChapterIndex((c) => c - 1);
          setEpubSubPage(0);
        }
      } else {
        stPageFlipRef.current?.flipPrev();
      }
      return;
    }

    if (isFlowDoc && epubDoc) {
      if (settings.layout !== 'scroll' && epubSubPage > 0) {
        setEpubSubPage((p) => p - 1);
      } else if (chapterIndex > 0) {
        setChapterIndex((c) => c - 1);
        setEpubSubPage(0);
        contentViewportRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else if (isPagedDoc && pdfDoc) {
      let target: number;
      if (settings.layout === 'spread') {
        const showCover = Boolean(settings.bookShowCover);
        const aligned = normalizeSpreadPage(pdfPage, pdfDoc.numPages, showCover);
        if (showCover) {
          target = aligned <= 2 ? 1 : aligned - 2;
        } else {
          target = Math.max(1, aligned - 2);
        }
      } else {
        target = Math.max(1, pdfPage - 1);
      }
      setPdfPage(target);
      if (settings.layout === 'scroll') {
        contentViewportRef.current
          ?.querySelector(`[data-page-number="${target}"]`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [
    settings.layout,
    settings.bookShowCover,
    book.format,
    epubDoc,
    pdfDoc,
    epubBookMeta,
    epubSubPage,
    chapterIndex,
    pdfPage,
  ]);

  // Sync browser fullscreen state
  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
    };
  }, []);

  const toggleFullscreen = async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const currentFs = Boolean(
      document.fullscreenElement ||
        doc.webkitFullscreenElement ||
        window.matchMedia?.('(display-mode: fullscreen)').matches
    );

    const chromeWin = (
      globalThis as {
        chrome?: {
          windows?: {
            getCurrent?: (cb: (win: { id?: number; state?: string }) => void) => void;
            update?: (id: number, info: { state: string }, cb?: () => void) => void;
          };
        };
      }
    ).chrome?.windows;

    try {
      if (!currentFs) {
        if (root.requestFullscreen) {
          await root.requestFullscreen({ navigationUI: 'hide' });
          setIsFullscreen(true);
          return;
        }
        if (root.webkitRequestFullscreen) {
          await root.webkitRequestFullscreen();
          setIsFullscreen(true);
          return;
        }
      } else {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
          setIsFullscreen(false);
          return;
        }
        if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
          setIsFullscreen(false);
          return;
        }
      }
    } catch {
      // Fall through to Chrome windows API if DOM fullscreen is blocked
    }

    if (chromeWin?.getCurrent && chromeWin?.update) {
      chromeWin.getCurrent((win) => {
        if (!win?.id) return;
        const nextState = win.state === 'fullscreen' ? 'normal' : 'fullscreen';
        chromeWin.update?.(win.id, { state: nextState }, () => {
          setIsFullscreen(nextState === 'fullscreen');
        });
      });
    }
  };

  // Unified cursor/pinch-anchored zoom: Ctrl+Wheel, Windows/Linux touchpad pinch, macOS gesturechange, & 2-finger touch pinch
  const epubFontRef = useRef(settings.fontSize);
  epubFontRef.current = settings.fontSize;
  const onUpdateSettingsRef = useRef(onUpdateSettings);
  onUpdateSettingsRef.current = onUpdateSettings;
  const epubWheelAccumRef = useRef(0);

  useEffect(() => {
    if (!isActive) return;

    const applyZoomFactor = (factor: number, clientX: number, clientY: number) => {
      const el = contentViewportRef.current;
      if (!el || !Number.isFinite(factor) || factor <= 0 || Math.abs(factor - 1) < 0.0005) return;

      if (isFlowDoc) {
        const scaled = epubFontRef.current * factor;
        const nextFs = Math.min(34, Math.max(12, Math.round(scaled)));
        if (nextFs !== epubFontRef.current) {
          epubFontRef.current = nextFs;
          onUpdateSettingsRef.current({ fontSize: nextFs });
        }
        return;
      }

      const safeFactor = Math.max(0.7, Math.min(1.45, factor));
      const oldZoom = pdfZoomRef.current;
      const rawNext = Math.min(3.5, Math.max(0.4, oldZoom * safeFactor));
      if (Math.abs(rawNext - oldZoom) < 0.0005) return;
      pdfZoomRef.current = rawNext;
      const nextZoom = Math.round(rawNext * 1000) / 1000;

      const targetBox =
        el.querySelector<HTMLElement>('.rr-stf-book-root') ||
        el.querySelector<HTMLElement>('.rr-pdf-spread-pair') ||
        el.querySelector<HTMLElement>('.rr-pdf-stage');

      if (targetBox) {
        const boxRect = targetBox.getBoundingClientRect();
        const fx = (clientX - boxRect.left) / Math.max(1, boxRect.width);
        const fy = (clientY - boxRect.top) / Math.max(1, boxRect.height);
        zoomAnchorRef.current = { fx, fy, clientX, clientY };
      }

      onUpdateSettingsRef.current({ pdfZoom: nextZoom });

      if (settings.layout !== 'book' && targetBox) {
        requestAnimationFrame(() => {
          const anchor = zoomAnchorRef.current;
          if (!anchor) return;
          const liveBox =
            el.querySelector<HTMLElement>('.rr-pdf-spread-pair') ||
            el.querySelector<HTMLElement>('.rr-pdf-stage');
          if (!liveBox) return;
          const newRect = liveBox.getBoundingClientRect();
          el.scrollLeft += newRect.left + anchor.fx * newRect.width - anchor.clientX;
          el.scrollTop += newRect.top + anchor.fy * newRect.height - anchor.clientY;
          zoomAnchorRef.current = null;
        });
      }
    };

    // 1. Ctrl+Wheel (mouse) and Precision Touchpad pinch (Windows/Linux/Chrome/WebView2)
    const handleWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      e.stopPropagation();

      const rawDelta =
        e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      if (!Number.isFinite(rawDelta) || rawDelta === 0) return;

      if (isFlowDoc) {
        epubWheelAccumRef.current += rawDelta;
        if (Math.abs(epubWheelAccumRef.current) < 40) return;
        const step = epubWheelAccumRef.current < 0 ? 1 : -1;
        epubWheelAccumRef.current = 0;
        const oldFs = epubFontRef.current;
        const nextFs = Math.min(34, Math.max(12, oldFs + step));
        if (nextFs !== oldFs) onUpdateSettingsRef.current({ fontSize: nextFs });
        return;
      }

      const factor = Math.exp(-rawDelta * 0.006);
      applyZoomFactor(factor, e.clientX, e.clientY);
    };

    // 2. macOS Safari / WKWebView native trackpad pinch (gesture* events)
    let lastGestureScale = 1;
    const handleGestureStart = (e: Event) => {
      e.preventDefault();
      lastGestureScale = Number((e as any).scale) || 1;
    };
    const handleGestureChange = (e: Event) => {
      e.preventDefault();
      const scale = Number((e as any).scale) || 1;
      const ratio = scale / Math.max(0.01, lastGestureScale);
      lastGestureScale = scale;
      const cx = Number((e as any).clientX) || window.innerWidth / 2;
      const cy = Number((e as any).clientY) || window.innerHeight / 2;
      applyZoomFactor(ratio, cx, cy);
    };

    // 3. Touchscreen 2-finger pinch (Windows tablets, Linux touch, phones, touch laptops)
    let lastTouchDist = 0;
    const getTouchPair = (touches: TouchList) => {
      const a = touches[0];
      const b = touches[1];
      return {
        dist: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY),
        cx: (a.clientX + b.clientX) / 2,
        cy: (a.clientY + b.clientY) / 2,
      };
    };
    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        lastTouchDist = getTouchPair(e.touches).dist;
      }
    };
    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      const { dist, cx, cy } = getTouchPair(e.touches);
      if (lastTouchDist > 10 && dist > 10) {
        e.preventDefault();
        e.stopPropagation();
        applyZoomFactor(dist / lastTouchDist, cx, cy);
      }
      lastTouchDist = dist;
    };
    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) lastTouchDist = 0;
    };

    // 4. Pointer-based 2-finger pinch fallback (Windows WebView2 touchscreens)
    const activeTouchPointers = new Map<number, { x: number; y: number }>();
    let lastPointerDist = 0;
    const getPointerPair = () => {
      const vals = Array.from(activeTouchPointers.values());
      const a = vals[0];
      const b = vals[1];
      return {
        dist: Math.hypot(b.x - a.x, b.y - a.y),
        cx: (a.x + b.x) / 2,
        cy: (a.y + b.y) / 2,
      };
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchPointers.size === 2) {
        lastPointerDist = getPointerPair().dist;
      }
    };
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || !activeTouchPointers.has(e.pointerId)) return;
      activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchPointers.size === 2) {
        const { dist, cx, cy } = getPointerPair();
        if (lastPointerDist > 10 && dist > 10) {
          applyZoomFactor(dist / lastPointerDist, cx, cy);
        }
        lastPointerDist = dist;
      }
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      activeTouchPointers.delete(e.pointerId);
      if (activeTouchPointers.size < 2) lastPointerDist = 0;
    };

    window.addEventListener('wheel', handleWheel, { passive: false, capture: true });
    window.addEventListener('gesturestart', handleGestureStart, { passive: false });
    window.addEventListener('gesturechange', handleGestureChange, { passive: false });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    window.addEventListener('pointercancel', handlePointerUp, { passive: true });

    return () => {
      window.removeEventListener('wheel', handleWheel, { capture: true });
      window.removeEventListener('gesturestart', handleGestureStart);
      window.removeEventListener('gesturechange', handleGestureChange);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isActive, isFlowDoc, settings.layout]);

  // Keyboard navigation + capture Ctrl +/-/0 PDF zoom
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        e.stopPropagation();
        onSaveDocument?.();
        return;
      }

      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if ((e.ctrlKey || e.metaKey) && isPagedDoc) {
        if (e.key === '+' || e.key === '=') {
          e.preventDefault();
          onUpdateSettings({
            pdfZoom: Math.min(2.8, Math.round(pdfZoomRef.current * 1.12 * 100) / 100),
          });
          return;
        }
        if (e.key === '-' || e.key === '_') {
          e.preventDefault();
          onUpdateSettings({
            pdfZoom: Math.max(0.5, Math.round(pdfZoomRef.current * 0.89 * 100) / 100),
          });
          return;
        }
        if (e.key === '0') {
          e.preventDefault();
          onUpdateSettings({ pdfZoom: 1.2 });
          return;
        }
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'Escape') {
        setSelectionBar(null);
        setAppearanceOpen(false);
        if (settings.zenMode) onUpdateSettings({ zenMode: false });
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [isActive, goNext, goPrev, book.format, settings.zenMode, onUpdateSettings, onSaveDocument]);

  // Full-book Search across EPUB chapters or PDF pages
  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) {
      setSearchHits([]);
      return;
    }
    let cancelled = false;
    setSearching(true);

    const timer = window.setTimeout(async () => {
      const hits: SearchHit[] = [];
      if (isFlowDoc && epubDoc) {
        const dp = new DOMParser();
        for (const ch of epubDoc.chapters) {
          const text = dp.parseFromString(ch.html, 'text/html').body.textContent || '';
          const idx = text.toLowerCase().indexOf(q);
          if (idx !== -1) {
            const start = Math.max(0, idx - 36);
            const end = Math.min(text.length, idx + q.length + 64);
            hits.push({
              id: `hit-${ch.index}`,
              label: ch.title,
              snippet: `${start > 0 ? '...' : ''}${text.slice(start, end).trim()}${end < text.length ? '...' : ''}`,
              chapterIndex: ch.index,
            });
          }
          if (hits.length >= 40) break;
        }
      } else if (book.format === 'pdf' && pdfDoc) {
        const pdfHits = await searchPdfWithMupdf(book.id, q);
        if (cancelled) return;
        hits.push(...pdfHits);
      } else if (isPagedDoc && officePages.length > 0) {
        for (const pg of officePages) {
          const text = pg.plainText || '';
          const idx = text.toLowerCase().indexOf(q);
          if (idx !== -1) {
            const start = Math.max(0, idx - 36);
            const end = Math.min(text.length, idx + q.length + 64);
            hits.push({
              id: `off-hit-${pg.pageNumber}`,
              label: pg.title || `Page ${pg.pageNumber}`,
              snippet: `${start > 0 ? '...' : ''}${text.slice(start, end).trim()}${end < text.length ? '...' : ''}`,
              pageNumber: pg.pageNumber,
            });
          }
          if (hits.length >= 40) break;
        }
      }
      if (!cancelled) {
        setSearchHits(hits);
        setSearching(false);
      }
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, book.format, epubDoc, pdfDoc]);

  // Text selection popover inside reader
  const handleReaderMouseUp = () => {
    const sel = window.getSelection();
    const raw = sel?.toString().trim() || '';
    if (raw.length < 2 || !sel || sel.rangeCount === 0) {
      setSelectionBar(null);
      return;
    }
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (!rect.width && !rect.height) return;

    let selPageNum: number | undefined;
    let selRects: HighlightRect[] | undefined;

    if (isPagedDoc) {
      const startEl =
        range.startContainer instanceof Element
          ? range.startContainer
          : range.startContainer.parentElement;
      const pageBox = startEl?.closest('.rr-pdf-page-box, .rr-stf-page.is-pdf') as HTMLElement | null;
      if (pageBox) {
        selPageNum = Number(pageBox.dataset.pageNumber || pdfPage);
        const boxZoom = Math.max(0.1, Number(pageBox.dataset.zoom || pdfZoomRef.current));
        const boxRect = pageBox.getBoundingClientRect();
        const rects: HighlightRect[] = [];
        for (const cr of Array.from(range.getClientRects())) {
          if (cr.width < 2 || cr.height < 2) continue;
          if (cr.bottom < boxRect.top - 4 || cr.top > boxRect.bottom + 4) continue;
          rects.push({
            x: (cr.left - boxRect.left) / boxZoom,
            y: (cr.top - boxRect.top) / boxZoom,
            w: cr.width / boxZoom,
            h: cr.height / boxZoom,
          });
        }
        if (rects.length > 0) selRects = rects;
      }
    }

    const x = Math.min(window.innerWidth - 190, Math.max(190, rect.left + rect.width / 2));
    const y = Math.max(66, rect.top - 10);
    setSelectionBar({
      text: raw.slice(0, 1200),
      x,
      y,
      pageNumber: selPageNum,
      rects: selRects,
      noteMode: false,
      noteDraft: '',
      dictResult: null,
      dictLoading: false,
      copied: false,
    });
  };

  const commitHighlight = (color: HighlightColor, note?: string) => {
    if (!selectionBar) return;
    const newHl: BookHighlight = {
      id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: selectionBar.text,
      note: note?.trim() || undefined,
      color,
      chapterIndex: isFlowDoc ? chapterIndex : undefined,
      chapterTitle: isFlowDoc ? activeChapter?.title : undefined,
      pageNumber: isPagedDoc ? selectionBar.pageNumber ?? pdfPage : undefined,
      rects: isPagedDoc ? selectionBar.rects : undefined,
      createdAt: Date.now(),
    };
    applyDocEdit((prev) => ({
      ...prev,
      highlights: [newHl, ...prev.highlights],
    }));
    window.getSelection()?.removeAllRanges();
    setSelectionBar(null);
  };

  const handleAddStroke = useCallback(
    (stroke: InkStroke) => {
      applyDocEdit((prev) => ({
        ...prev,
        strokes: [...(prev.strokes || []), stroke],
      }));
    },
    [applyDocEdit]
  );

  const handleDeleteStroke = useCallback(
    (strokeId: string) => {
      applyDocEdit((prev) => ({
        ...prev,
        strokes: (prev.strokes || []).filter((s) => s.id !== strokeId),
      }));
    },
    [applyDocEdit]
  );

  const handleUndoStroke = () => {
    const strokes = book.strokes || [];
    if (strokes.length === 0) return;
    let removeIdx = -1;
    for (let i = strokes.length - 1; i >= 0; i--) {
      const s = strokes[i];
      if (isPagedDoc ? s.pageNumber === pdfPage : s.chapterIndex === chapterIndex) {
        removeIdx = i;
        break;
      }
    }
    if (removeIdx === -1) return;
    const removeId = strokes[removeIdx].id;
    handleDeleteStroke(removeId);
  };

  const handleClearCurrentInk = () => {
    applyDocEdit((prev) => ({
      ...prev,
      strokes: (prev.strokes || []).filter((s) =>
        isPagedDoc ? s.pageNumber !== pdfPage : s.chapterIndex !== chapterIndex
      ),
    }));
  };

  const isCurrentBookmarked = book.bookmarks.some((bm) =>
    isFlowDoc ? bm.chapterIndex === chapterIndex : bm.pageNumber === pdfPage
  );

  const toggleCurrentBookmark = () => {
    if (isCurrentBookmarked) {
      applyDocEdit((prev) => ({
        ...prev,
        bookmarks: prev.bookmarks.filter((bm) =>
          isFlowDoc ? bm.chapterIndex !== chapterIndex : bm.pageNumber !== pdfPage
        ),
      }));
    } else {
      const bm: BookBookmark = {
        id: `bm-${Date.now()}`,
        label:
          isFlowDoc
            ? activeChapter?.title || `${sectionLabel} ${chapterIndex + 1}`
            : `Page ${pdfPage}`,
        locationLabel:
          isFlowDoc
            ? `${sectionLabel} ${chapterIndex + 1} of ${Math.max(1, epubDoc?.chapters.length || 1)}`
            : `Page ${pdfPage} of ${Math.max(1, pdfDoc?.numPages || book.totalPages)}`,
        chapterIndex: isFlowDoc ? chapterIndex : undefined,
        pageNumber: isPagedDoc ? pdfPage : undefined,
        createdAt: Date.now(),
      };
      applyDocEdit((prev) => ({
        ...prev,
        bookmarks: [bm, ...prev.bookmarks],
      }));
    }
  };

  const toggleTts = async () => {
    if (ttsPlaying) {
      window.speechSynthesis?.cancel();
      setTtsPlaying(false);
      return;
    }
    if (!window.speechSynthesis) return;
    let textToRead = '';
    if (isFlowDoc && activeChapter) {
      textToRead =
        new DOMParser().parseFromString(activeChapter.html, 'text/html').body.textContent || '';
    } else if (book.format === 'pdf' && pdfDoc) {
      try {
        textToRead = await getPdfPageTextWithMupdf(book.id, pdfPage);
      } catch {
        textToRead = '';
      }
    } else if (isPagedDoc && officePages.length > 0) {
      textToRead = officePages[pdfPage - 1]?.plainText || '';
    }
    if (!textToRead.trim()) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(textToRead.slice(0, 8000));
    utter.rate = settings.ttsRate;
    utter.onend = () => setTtsPlaying(false);
    utter.onerror = () => setTtsPlaying(false);
    setTtsPlaying(true);
    window.speechSynthesis.speak(utter);
  };

  const handleJumpChapter = (idx: number) => {
    setChapterIndex(idx);
    setEpubSubPage(0);
    contentViewportRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleJumpPage = (pageNum: number) => {
    const safe = Math.min(Math.max(1, pageNum), Math.max(1, pdfDoc?.numPages || book.totalPages));
    setPdfPage(safe);
    setVisiblePdfPages((prev) => new Set([...prev, safe, Math.max(1, safe - 1), safe + 1]));
    if (settings.layout === 'book') {
      stPageFlipRef.current?.flipToPage(safe - 1);
    } else if (settings.layout === 'scroll') {
      window.setTimeout(() => {
        contentViewportRef.current
          ?.querySelector(`[data-page-number="${safe}"]`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  };

  const totalCount =
    isFlowDoc
      ? Math.max(1, epubDoc?.chapters.length || 1)
      : Math.max(1, pdfDoc?.numPages || book.totalPages);
  const currentNum = isFlowDoc ? chapterIndex + 1 : pdfPage;

  const commitPageInput = () => {
    const num = Math.max(1, Math.min(totalCount, parseInt(pageInputDraft, 10) || currentNum));
    if (isFlowDoc) handleJumpChapter(num - 1);
    else handleJumpPage(num);
    setEditingPageInput(false);
  };

  const pageLabelCompact =
    isFlowDoc
      ? settings.layout === 'scroll'
        ? `${sectionLabel} ${chapterIndex + 1}/${totalCount}`
        : settings.layout === 'book'
        ? `${sectionLabel} ${chapterIndex + 1}/${totalCount} · p.${epubBookMeta.current + 1}/${Math.max(1, epubBookMeta.total)}`
        : `${sectionLabel} ${chapterIndex + 1}/${totalCount} · p.${epubSubPage + 1}/${epubSubPageCount}`
      : `Page ${pdfPage} / ${totalCount}`;

  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLElement>) => {
    // EPUB inline <mark> highlight
    const mark = (e.target as HTMLElement | null)?.closest('mark.rr-inline-hl') as HTMLElement | null;
    if (mark?.dataset.hlId) {
      e.preventDefault();
      e.stopPropagation();
      setSelectionBar(null);
      setHlDeletePop({
        hlId: mark.dataset.hlId,
        x: Math.min(window.innerWidth - 90, Math.max(90, e.clientX)),
        y: Math.max(54, e.clientY - 12),
      });
      return;
    }

    // PDF overlay highlight rect hit-test
    const host = contentViewportRef.current;
    if (host && isPagedDoc) {
      const rects = host.querySelectorAll<HTMLElement>('.rr-pdf-hl-rect[data-hl-id]');
      for (const el of rects) {
        const r = el.getBoundingClientRect();
        if (
          e.clientX >= r.left - 3 &&
          e.clientX <= r.right + 3 &&
          e.clientY >= r.top - 3 &&
          e.clientY <= r.bottom + 3
        ) {
          const hlId = el.dataset.hlId;
          if (hlId) {
            e.preventDefault();
            e.stopPropagation();
            setSelectionBar(null);
            setHlDeletePop({
              hlId,
              x: Math.min(window.innerWidth - 90, Math.max(90, e.clientX)),
              y: Math.max(54, e.clientY - 12),
            });
            return;
          }
        }
      }
    }
    setHlDeletePop(null);
  };

  return (
    <div
      className={`rr-reader-root theme-${settings.theme} font-${settings.font} ${
        settings.zenMode ? 'is-zen' : ''
      } ${settings.zenMode && zenBarsRevealed ? 'is-zen-revealed' : ''}`}
      onClick={() => {
        setAppearanceOpen(false);
        setHlDeletePop(null);
      }}
    >
      {/* Top Reader HUD with Integrated Page Navigation */}
      <header
        className="rr-reader-topbar"
        onMouseEnter={settings.zenMode ? onZenBarEnter : undefined}
        onMouseLeave={settings.zenMode ? onZenBarLeave : undefined}
      >
        <div className="rr-reader-top-left">
          <button type="button" className="rr-hud-btn" onClick={onBack} title="Back to Shelves">
            <ArrowLeft size={15} />
            <span>Shelves</span>
          </button>

          <button
            type="button"
            className={`rr-hud-btn ${drawerOpen && drawerTab === 'toc' ? 'active' : ''}`}
            onClick={() => {
              if (drawerOpen && drawerTab === 'toc') setDrawerOpen(false);
              else {
                setDrawerTab('toc');
                setDrawerOpen(true);
              }
            }}
            title="Contents & Navigation"
          >
            <ListTree size={15} />
          </button>

          <button
            type="button"
            className={`rr-hud-btn ${drawerOpen && drawerTab === 'highlights' ? 'active' : ''}`}
            onClick={() => {
              if (drawerOpen && drawerTab === 'highlights') setDrawerOpen(false);
              else {
                setDrawerTab('highlights');
                setDrawerOpen(true);
              }
            }}
            title="Highlights & Notes"
          >
            <Highlighter size={15} />
            {book.highlights.length > 0 && <small>{book.highlights.length}</small>}
          </button>

          <button
            type="button"
            className={`rr-hud-btn ${drawerOpen && drawerTab === 'search' ? 'active' : ''}`}
            onClick={() => {
              if (drawerOpen && drawerTab === 'search') setDrawerOpen(false);
              else {
                setDrawerTab('search');
                setDrawerOpen(true);
              }
            }}
            title="Search Inside Book"
          >
            <Search size={15} />
          </button>

          <button
            type="button"
            className={`rr-hud-btn ${penActive ? 'active' : ''}`}
            onClick={() => setPenActive((v) => !v)}
            title="Pen Tool — Draw & Annotate"
            aria-label="Pen Tool"
          >
            <PenTool size={15} />
          </button>
        </div>

        <div className="rr-reader-title-center">
          <strong title={book.title}>
            {book.title}
            {isDirty && (
              <span className="rr-dirty-star" title="Unsaved changes (Ctrl+S to save)">
                *
              </span>
            )}
          </strong>
          <div className="rr-top-page-nav">
            <button type="button" className="rr-hud-btn rr-nav-step" onClick={goPrev} title="Previous Page">
              <ChevronLeft size={13} />
            </button>

            {editingPageInput ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  commitPageInput();
                }}
              >
                <input
                  type="number"
                  min={1}
                  max={totalCount}
                  className="rr-top-page-input"
                  value={pageInputDraft}
                  onChange={(e) => setPageInputDraft(e.target.value)}
                  onBlur={commitPageInput}
                  autoFocus
                />
              </form>
            ) : (
              <button
                type="button"
                className="rr-top-page-pill"
                onClick={() => {
                  setPageInputDraft(String(currentNum));
                  setEditingPageInput(true);
                }}
                title="Click to jump to page/section"
              >
                <span>{pageLabelCompact}</span>
                <span className="rr-top-pct">· {Math.round(book.progress)}%</span>
              </button>
            )}

            <button type="button" className="rr-hud-btn rr-nav-step" onClick={goNext} title="Next Page">
              <ChevronRight size={13} />
            </button>
          </div>
        </div>

        <div className="rr-reader-top-right">
          {isFlowDoc && (
            <button
              type="button"
              className={`rr-hud-btn ${settings.bionicReading ? 'active' : ''}`}
              onClick={() => onUpdateSettings({ bionicReading: !settings.bionicReading })}
              title="Toggle Bionic Reading Focus"
            >
              <Sparkles size={14} />
            </button>
          )}

          <button
            type="button"
            className={`rr-hud-btn ${ttsPlaying ? 'active' : ''}`}
            onClick={() => void toggleTts()}
            title={ttsPlaying ? 'Pause Read Aloud' : 'Read Aloud (TTS)'}
          >
            {ttsPlaying ? <Pause size={14} /> : <Volume2 size={14} />}
          </button>

          <button
            type="button"
            className={`rr-hud-btn ${isDirty ? 'is-save-ready' : ''}`}
            onClick={() => onSaveDocument?.()}
            title="Save changes (Ctrl+S)"
            aria-label="Save changes"
          >
            {saveToast ? <Check size={14} /> : <Save size={14} />}
          </button>

          <button
            type="button"
            className={`rr-hud-btn ${isCurrentBookmarked ? 'active' : ''}`}
            onClick={toggleCurrentBookmark}
            title={isCurrentBookmarked ? 'Remove bookmark' : 'Bookmark location'}
          >
            {isCurrentBookmarked ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
          </button>

          <div className="rr-appearance-anchor" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className={`rr-hud-btn ${appearanceOpen ? 'active' : ''}`}
              onClick={() => setAppearanceOpen((v) => !v)}
              title="Typography, Themes & Layout"
            >
              <Type size={15} />
              <span>Aa</span>
            </button>

            {appearanceOpen && (
              <ReaderAppearancePopover
                format={book.format}
                settings={settings}
                onChange={onUpdateSettings}
              />
            )}
          </div>

          <button
            type="button"
            className={`rr-hud-btn ${settings.zenMode ? 'active' : ''}`}
            onClick={() => onUpdateSettings({ zenMode: !settings.zenMode })}
            title="Zen Mode (Hide all bars)"
            aria-label="Zen Mode"
          >
            <EyeOff size={14} />
          </button>

          <button
            type="button"
            className={`rr-hud-btn ${isFullscreen ? 'active' : ''}`}
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>

        <div
          className="rr-topbar-progress-hairline"
          role="slider"
          aria-label="Reading progress bar"
          aria-valuemin={1}
          aria-valuemax={totalCount}
          aria-valuenow={currentNum}
          tabIndex={0}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            const target = Math.max(1, Math.min(totalCount, Math.round(ratio * (totalCount - 1)) + 1));
            setHairlineHover({ pct: ratio * 100, targetPage: target });
          }}
          onMouseLeave={() => setHairlineHover(null)}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            const target = Math.max(1, Math.min(totalCount, Math.round(ratio * (totalCount - 1)) + 1));
            if (isFlowDoc) handleJumpChapter(target - 1);
            else handleJumpPage(target);
          }}
        >
          <div className="rr-topbar-progress-fill" style={{ width: `${Math.min(100, book.progress)}%` }} />
          {hairlineHover && (
            <span
              className="rr-hairline-tooltip"
              style={{ left: `${hairlineHover.pct}%` }}
            >
              {isFlowDoc ? `${sectionLabel} ${hairlineHover.targetPage}` : `Page ${hairlineHover.targetPage}`}
            </span>
          )}
        </div>
      </header>

      {/* Floating Pen Annotation Toolbar */}
      {penActive && (
        <div
          className="rr-pen-toolbar"
          role="toolbar"
          aria-label="Pen drawing tools"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="rr-pen-colors">
            {PEN_PRIMARY_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                className={`rr-pen-swatch ${penTool === 'draw' && penColor === c.hex ? 'active' : ''}`}
                style={{ background: c.hex }}
                title={c.label}
                aria-label={`Color ${c.label}`}
                onClick={() => {
                  setPenTool('draw');
                  setPenColor(c.hex);
                }}
              />
            ))}
            <label className="rr-pen-custom-color" title="Choose custom color">
              <input
                type="color"
                value={penColor}
                onChange={(e) => {
                  setPenTool('draw');
                  setPenColor(e.target.value);
                }}
              />
              <span
                className="rr-pen-custom-dot"
                style={{ background: penColor }}
              />
            </label>
          </div>

          <div className="rr-pen-sep" />

          <label className="rr-pen-thickness" title="Pen thickness">
            <span
              className="rr-pen-dot-preview"
              style={{
                width: Math.max(4, Math.min(18, penThickness)),
                height: Math.max(4, Math.min(18, penThickness)),
                background: penColor,
              }}
            />
            <input
              type="range"
              min={1}
              max={18}
              step={1}
              value={penThickness}
              onChange={(e) => setPenThickness(Number(e.target.value))}
            />
            <small>{penThickness}px</small>
          </label>

          <div className="rr-pen-sep" />

          <button
            type="button"
            className={`rr-pen-action ${penTool === 'eraser' ? 'active' : ''}`}
            onClick={() => setPenTool((t) => (t === 'eraser' ? 'draw' : 'eraser'))}
            title="Eraser (click or drag over strokes)"
            aria-label="Eraser"
          >
            <Eraser size={14} />
          </button>
          <button
            type="button"
            className="rr-pen-action"
            onClick={handleUndoStroke}
            title="Undo last stroke"
            aria-label="Undo stroke"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            className="rr-pen-action"
            onClick={handleClearCurrentInk}
            title="Clear ink on current page"
            aria-label="Clear ink"
          >
            <Trash2 size={14} />
          </button>
          <button
            type="button"
            className="rr-pen-action"
            onClick={() => setPenActive(false)}
            title="Close pen toolbar"
            aria-label="Close pen toolbar"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Main Reader Area */}
      <div className="rr-reader-workspace">
        <ReaderDrawer
          open={drawerOpen}
          tab={drawerTab}
          onTabChange={setDrawerTab}
          onClose={() => setDrawerOpen(false)}
          book={book}
          epubToc={epubDoc?.toc || []}
          pdfOutline={pdfOutline}
          activeChapterIndex={chapterIndex}
          activePageNumber={pdfPage}
          searchQuery={searchQuery}
          searchHits={searchHits}
          searching={searching}
          onSearchChange={setSearchQuery}
          onJumpToChapter={handleJumpChapter}
          onJumpToPage={handleJumpPage}
          onDeleteHighlight={(hlId) =>
            applyDocEdit((prev) => ({
              ...prev,
              highlights: prev.highlights.filter((h) => h.id !== hlId),
            }))
          }
          onUpdateHighlightNote={(hlId, note) =>
            applyDocEdit((prev) => ({
              ...prev,
              highlights: prev.highlights.map((h) =>
                h.id === hlId ? { ...h, note: note || undefined } : h
              ),
            }))
          }
          onDeleteBookmark={(bmId) =>
            applyDocEdit((prev) => ({
              ...prev,
              bookmarks: prev.bookmarks.filter((b) => b.id !== bmId),
            }))
          }
        />

        <div className="rr-reader-canvas-wrap">
          <main
            ref={contentViewportRef}
            className={`rr-reader-canvas-host layout-${settings.layout}`}
            onMouseUp={handleReaderMouseUp}
            onDoubleClick={handleCanvasDoubleClick}
            onMouseMove={(e) => {
              if (settings.readingRuler) {
                setRulerY(e.clientY);
              }
            }}
          >
          {settings.readingRuler && (
            <div
              className="rr-reading-ruler"
              style={{ top: rulerY - 18 }}
              aria-hidden="true"
            />
          )}

          {loading ? (
            <div className="rr-reader-status-box">
              <BookOpenCheck size={28} />
              <span>Opening {book.title}...</span>
            </div>
          ) : error ? (
            <div className="rr-reader-status-box is-error">
              <strong>Could not render book</strong>
              <span>{error}</span>
            </div>
          ) : isFlowDoc && activeChapter ? (
            settings.layout === 'scroll' ? (
              <article
                className={`rr-epub-scroll-article ${book.format === 'pptx' ? 'is-pptx' : ''}`}
                style={{
                  maxWidth: book.format === 'pptx' ? Math.max(920, settings.pageWidth) : settings.pageWidth,
                  fontSize: settings.fontSize,
                  lineHeight: settings.lineHeight,
                  textAlign: settings.textAlign,
                  position: 'relative',
                }}
              >
                <div className="rr-epub-chapter-kicker">
                  Section {chapterIndex + 1} of {epubDoc?.chapters.length || 1}
                </div>
                <div
                  className="rr-epub-prose"
                  dangerouslySetInnerHTML={{ __html: processedChapterHtml }}
                />
                <InkOverlay
                  strokes={(book.strokes || []).filter((s) => s.chapterIndex === chapterIndex)}
                  coordWidth={1000}
                  coordHeight={1000}
                  preserveAspect="none"
                  active={penActive}
                  tool={penTool}
                  color={penColor}
                  thickness={penThickness}
                  chapterIndex={chapterIndex}
                  onAddStroke={handleAddStroke}
                  onDeleteStroke={handleDeleteStroke}
                />
                <div className="rr-epub-chapter-nav-foot">
                  <button
                    type="button"
                    className="rr-btn-ghost"
                    disabled={chapterIndex === 0}
                    onClick={() => handleJumpChapter(chapterIndex - 1)}
                  >
                    <ChevronLeft size={14} />
                    <span>Previous Section</span>
                  </button>
                  <button
                    type="button"
                    className="rr-btn-primary"
                    disabled={chapterIndex >= (epubDoc?.chapters.length || 1) - 1}
                    onClick={() => handleJumpChapter(chapterIndex + 1)}
                  >
                    <span>Next Section</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              </article>
            ) : settings.layout === 'book' ? (
              <StPageFlipBook
                ref={stPageFlipRef}
                format="epub"
                docId={book.id}
                isActive={isVisible ?? isActive}
                showCover={Boolean(settings.bookShowCover)}
                highlights={book.highlights}
                strokes={book.strokes || []}
                penActive={penActive}
                penTool={penTool}
                penColor={penColor}
                penThickness={penThickness}
                onAddStroke={handleAddStroke}
                onDeleteStroke={handleDeleteStroke}
                chapterHtml={processedChapterHtml}
                chapterTitle={activeChapter.title}
                bookTitle={book.title}
                fontSize={settings.fontSize}
                lineHeight={settings.lineHeight}
                textAlign={settings.textAlign}
                onEpubPageMeta={(curr, total) => setEpubBookMeta({ current: curr, total })}
              />
            ) : (
              <div className="rr-epub-paginated-shell">
                <div
                  className="rr-epub-paginated-viewport"
                  style={{ maxWidth: settings.layout === 'spread' ? 1120 : settings.pageWidth + 80 }}
                >
                  <div
                    ref={epubPaginatedRef}
                    className={`rr-epub-paginated-columns ${
                      settings.layout === 'spread' ? 'is-spread' : 'is-single'
                    }`}
                    style={{
                      fontSize: settings.fontSize,
                      lineHeight: settings.lineHeight,
                      textAlign: settings.textAlign,
                      transform: `translateX(calc(-${epubSubPage} * (100% + 48px)))`,
                    }}
                  >
                    <div
                      className="rr-epub-prose"
                      dangerouslySetInnerHTML={{ __html: processedChapterHtml }}
                    />
                  </div>
                </div>
                {settings.layout === 'spread' && <div className="rr-book-gutter-shadow" />}
              </div>
            )
          ) : isPagedDoc && pdfDoc ? (
            <div className={`rr-pdf-stage pdf-filter-${settings.pdfFilter}`}>
              {settings.layout === 'scroll' ? (
                <div className="rr-pdf-scroll-stack">
                  {Array.from({ length: pdfDoc.numPages }, (_, idx) => idx + 1).map((p) =>
                    book.format === 'pdf' ? (
                      <PdfPageCanvas
                        key={p}
                        docId={book.id}
                        pageNumber={p}
                        pageSize={pdfDoc.pageSizes[p - 1] || { width: 612, height: 792 }}
                        zoom={getAdaptivePageZoom(pdfDoc.pageSizes[p - 1] || { width: 612, height: 792 }, 'scroll')}
                        visible={visiblePdfPages.has(p) || p <= 3}
                        showPageBadge={true}
                        highlights={book.highlights}
                        strokes={book.strokes || []}
                        penActive={penActive}
                        penTool={penTool}
                        penColor={penColor}
                        penThickness={penThickness}
                        onAddStroke={handleAddStroke}
                        onDeleteStroke={handleDeleteStroke}
                      />
                    ) : (
                      <OfficePageCanvas
                        key={p}
                        page={officePages[p - 1]}
                        zoom={getAdaptivePageZoom(officePages[p - 1], 'scroll')}
                        showPageBadge={true}
                        highlights={book.highlights}
                        strokes={book.strokes || []}
                        penActive={penActive}
                        penTool={penTool}
                        penColor={penColor}
                        penThickness={penThickness}
                        onAddStroke={handleAddStroke}
                        onDeleteStroke={handleDeleteStroke}
                      />
                    )
                  )}
                </div>
              ) : settings.layout === 'book' ? (
                <StPageFlipBook
                  ref={stPageFlipRef}
                  format={book.format}
                  docId={book.id}
                  isActive={isVisible ?? isActive}
                  pdfNumPages={pdfDoc.numPages}
                  pdfPageSizes={pdfDoc.pageSizes}
                  officePages={book.format !== 'pdf' ? officePages : undefined}
                  currentPdfPage={pdfPage}
                  pdfZoom={settings.pdfZoom}
                  showCover={Boolean(settings.bookShowCover)}
                  zoomAnchorRef={zoomAnchorRef}
                  highlights={book.highlights}
                  strokes={book.strokes || []}
                  penActive={penActive}
                  penTool={penTool}
                  penColor={penColor}
                  penThickness={penThickness}
                  onAddStroke={handleAddStroke}
                  onDeleteStroke={handleDeleteStroke}
                  onPageChange={(idx) => setPdfPage(idx + 1)}
                />
              ) : settings.layout === 'spread' ? (
                (() => {
                  const showCover = Boolean(settings.bookShowCover);
                  const leftNum = normalizeSpreadPage(pdfPage, pdfDoc.numPages, showCover);
                  const isSoloCover = showCover && leftNum === 1;
                  const rightNum = !isSoloCover && leftNum + 1 <= pdfDoc.numPages ? leftNum + 1 : null;
                  const renderOne = (num: number) =>
                    book.format === 'pdf' ? (
                      <PdfPageCanvas
                        docId={book.id}
                        pageNumber={num}
                        pageSize={pdfDoc.pageSizes[num - 1] || { width: 612, height: 792 }}
                        zoom={getAdaptivePageZoom(pdfDoc.pageSizes[num - 1] || { width: 612, height: 792 }, 'spread')}
                        showPageBadge={false}
                        highlights={book.highlights}
                        strokes={book.strokes || []}
                        penActive={penActive}
                        penTool={penTool}
                        penColor={penColor}
                        penThickness={penThickness}
                        onAddStroke={handleAddStroke}
                        onDeleteStroke={handleDeleteStroke}
                      />
                    ) : (
                      <OfficePageCanvas
                        page={officePages[num - 1]}
                        zoom={getAdaptivePageZoom(officePages[num - 1], 'spread')}
                        showPageBadge={false}
                        highlights={book.highlights}
                        strokes={book.strokes || []}
                        penActive={penActive}
                        penTool={penTool}
                        penColor={penColor}
                        penThickness={penThickness}
                        onAddStroke={handleAddStroke}
                        onDeleteStroke={handleDeleteStroke}
                      />
                    );
                  return (
                    <div className={`rr-pdf-spread-pair ${isSoloCover ? 'is-cover' : ''}`}>
                      {renderOne(leftNum)}
                      {rightNum !== null && renderOne(rightNum)}
                    </div>
                  );
                })()
              ) : book.format === 'pdf' ? (
                <PdfPageCanvas
                  docId={book.id}
                  pageNumber={pdfPage}
                  pageSize={pdfDoc.pageSizes[pdfPage - 1] || { width: 612, height: 792 }}
                  zoom={getAdaptivePageZoom(pdfDoc.pageSizes[pdfPage - 1] || { width: 612, height: 792 }, 'page')}
                  showPageBadge={true}
                  highlights={book.highlights}
                  strokes={book.strokes || []}
                  penActive={penActive}
                  penTool={penTool}
                  penColor={penColor}
                  penThickness={penThickness}
                  onAddStroke={handleAddStroke}
                  onDeleteStroke={handleDeleteStroke}
                />
              ) : (
                <OfficePageCanvas
                  page={officePages[pdfPage - 1] || officePages[0]}
                  zoom={getAdaptivePageZoom(officePages[pdfPage - 1] || officePages[0], 'page')}
                  showPageBadge={true}
                  highlights={book.highlights}
                  strokes={book.strokes || []}
                  penActive={penActive}
                  penTool={penTool}
                  penColor={penColor}
                  penThickness={penThickness}
                  onAddStroke={handleAddStroke}
                  onDeleteStroke={handleDeleteStroke}
                />
              )}
            </div>
          ) : null}

          </main>

          {/* Bottom-left Fit-to-Page button when zoomed in/out past natural fit */}
          {isPagedDoc && pdfDoc && Math.abs(settings.pdfZoom - 1.2) > 0.08 && (
            <button
              type="button"
              className="rr-fit-page-btn"
              onClick={handleFitToPage}
              title="Fit to page (Ctrl+0)"
              aria-label="Fit to page"
            >
              <Minimize2 size={14} />
              <span>{Math.round((settings.pdfZoom / 1.2) * 100)}% · Fit</span>
            </button>
          )}

          {/* Side Page-Flip Floating Arrows — pinned outside scrolling viewport so zoom never moves them */}
          {settings.layout !== 'scroll' && !loading && !error && (
            <>
              <button
                type="button"
                className="rr-side-flip left"
                onClick={goPrev}
                aria-label="Previous Page"
              >
                <ChevronLeft size={20} />
              </button>
              <button
                type="button"
                className="rr-side-flip right"
                onClick={goNext}
                aria-label="Next Page"
              >
                <ChevronRight size={20} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Double-Click Floating Highlight Delete Pill */}
      {hlDeletePop && (
        <div
          className="rr-hl-delete-pop"
          style={{ left: hlDeletePop.x, top: hlDeletePop.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="rr-hl-delete-btn"
            onClick={() => {
              const id = hlDeletePop.hlId;
              applyDocEdit((prev) => ({
                ...prev,
                highlights: prev.highlights.filter((h) => h.id !== id),
              }));
              setHlDeletePop(null);
            }}
          >
            <Trash2 size={13} />
            <span>Delete highlight</span>
          </button>
        </div>
      )}

      {/* Zen Mode Minimal Corner Page Badge + Semi-Transparent Exit Button */}
      {settings.zenMode && (
        <>
          <div className="rr-zen-page-pill" aria-live="polite">
            {pageLabelCompact}
          </div>
          <button
            type="button"
            className="rr-zen-exit-btn"
            onClick={() => onUpdateSettings({ zenMode: false })}
            title="Exit Zen Mode (Esc)"
            aria-label="Exit Zen Mode"
          >
            <Eye size={15} />
          </button>
        </>
      )}

      {/* Floating Selection Highlighter, Marginalia & Dictionary Popover */}
      {selectionBar && (
        <div
          className="rr-selection-popover"
          style={{ left: selectionBar.x, top: selectionBar.y }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="rr-sel-main-row">
            <div className="rr-sel-colors">
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="rr-sel-swatch"
                  style={{ background: c.hex }}
                  title={`Highlight ${c.label}`}
                  onClick={() => commitHighlight(c.id)}
                />
              ))}
            </div>

            <button
              type="button"
              className={`rr-sel-action ${selectionBar.noteMode ? 'active' : ''}`}
              onClick={() =>
                setSelectionBar((prev) => (prev ? { ...prev, noteMode: !prev.noteMode } : null))
              }
              title="Highlight with Note"
            >
              <StickyNote size={13} />
              <span>Note</span>
            </button>

            <button
              type="button"
              className="rr-sel-action"
              onClick={async () => {
                const firstWord = selectionBar.text.split(/\s+/)[0];
                setSelectionBar((p) => (p ? { ...p, dictLoading: true } : null));
                const def = await lookupWordDefinition(firstWord);
                setSelectionBar((p) =>
                  p
                    ? {
                        ...p,
                        dictLoading: false,
                        dictResult: def || {
                          word: firstWord,
                          definition: 'No dictionary entry found locally/online for this term.',
                        },
                      }
                    : null
                );
              }}
              title="Dictionary Lookup"
            >
              <BookOpenCheck size={13} />
              <span>Define</span>
            </button>

            <button
              type="button"
              className="rr-sel-action"
              onClick={() => {
                const fakeHl: BookHighlight = {
                  id: 'preview',
                  text: selectionBar.text,
                  color: 'amber',
                  chapterTitle: isFlowDoc ? activeChapter?.title : undefined,
                  pageNumber: isPagedDoc ? pdfPage : undefined,
                  createdAt: Date.now(),
                };
                exportQuoteCardPng(book, fakeHl);
              }}
              title="Export Quote Card PNG"
            >
              <ImageIcon size={13} />
            </button>

            <button
              type="button"
              className="rr-sel-action"
              onClick={() => {
                void navigator.clipboard?.writeText(
                  `“${selectionBar.text}” — ${book.title} (${book.author})`
                );
                setSelectionBar((p) => (p ? { ...p, copied: true } : null));
              }}
              title="Copy Citation"
            >
              <Copy size={13} />
              {selectionBar.copied && <span>Copied</span>}
            </button>

            <button
              type="button"
              className="rr-sel-close"
              onClick={() => setSelectionBar(null)}
            >
              <X size={12} />
            </button>
          </div>

          {selectionBar.noteMode && (
            <div className="rr-sel-note-box">
              <textarea
                rows={2}
                value={selectionBar.noteDraft}
                onChange={(e) =>
                  setSelectionBar((p) => (p ? { ...p, noteDraft: e.target.value } : null))
                }
                placeholder="Write marginalia note for this passage..."
                autoFocus
              />
              <button
                type="button"
                className="rr-btn-primary"
                onClick={() => commitHighlight('amber', selectionBar.noteDraft)}
              >
                Save Highlight &amp; Note
              </button>
            </div>
          )}

          {(selectionBar.dictLoading || selectionBar.dictResult) && (
            <div className="rr-sel-dict-box">
              {selectionBar.dictLoading ? (
                <span>Looking up definition...</span>
              ) : (
                selectionBar.dictResult && (
                  <>
                    <div className="rr-dict-head">
                      <strong>{selectionBar.dictResult.word}</strong>
                      {selectionBar.dictResult.phonetic && (
                        <span>{selectionBar.dictResult.phonetic}</span>
                      )}
                      {selectionBar.dictResult.partOfSpeech && (
                        <em>{selectionBar.dictResult.partOfSpeech}</em>
                      )}
                    </div>
                    <p>{selectionBar.dictResult.definition}</p>
                  </>
                )
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
