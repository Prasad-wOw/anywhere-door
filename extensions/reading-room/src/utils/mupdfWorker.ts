export interface PdfPageSize {
  width: number;
  height: number;
}

export interface PdfWorkerOutlineItem {
  id: string;
  title: string;
  pageNumber: number;
  level: number;
}

export interface PdfTextSpan {
  x: number;
  y: number;
  w: number;
  h: number;
  fontSize: number;
  text: string;
}

export interface PdfRenderResult {
  pageNumber: number;
  width: number;
  height: number;
  rgbaBuffer: ArrayBuffer;
  spans: PdfTextSpan[];
}

export interface PdfInspectResult {
  title?: string;
  author?: string;
  publisher?: string;
  year?: string;
  totalPages: number;
  totalWords: number;
  coverJpeg?: Uint8Array;
}

type MupdfModule = typeof import('mupdf');

let mupdfPromise: Promise<MupdfModule> | null = null;
let configuredWasmUrl = '';
const openDocs = new Map<string, any>();
const isLikelyMobile =
  typeof self !== 'undefined' &&
  /Android|iPhone|iPad|iPod|Mobile/i.test((self as any).navigator?.userAgent || '');
const MAX_OPEN_DOCS = isLikelyMobile ? 2 : 3;
const MAX_PIXMAP_PIXELS = isLikelyMobile ? 2_200_000 : 4_000_000;

function evictOldDocsIfNeeded(mupdf: MupdfModule): void {
  while (openDocs.size >= MAX_OPEN_DOCS) {
    const oldestKey = openDocs.keys().next().value;
    if (!oldestKey) break;
    const oldestDoc = openDocs.get(oldestKey);
    openDocs.delete(oldestKey);
    try { oldestDoc?.destroy(); } catch {}
    try { mupdf.shrinkStore(0); } catch {}
  }
}

async function getMupdf(wasmUrl?: string): Promise<MupdfModule> {
  if (wasmUrl && !configuredWasmUrl) {
    configuredWasmUrl = wasmUrl;
  }
  if (!mupdfPromise) {
    const resolvedWasm =
      configuredWasmUrl || new URL('/mupdf-wasm.wasm', self.location.origin).href;
    (globalThis as { $libmupdf_wasm_Module?: any }).$libmupdf_wasm_Module = {
      locateFile: (file: string) => (file.endsWith('.wasm') ? resolvedWasm : file),
    };
    mupdfPromise = import('mupdf');
  }
  return mupdfPromise;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function rgbToRgbaBuffer(rgb: Uint8Array | Uint8ClampedArray, pixelCount: number): ArrayBuffer {
  const rgba = new Uint8ClampedArray(pixelCount * 4);
  for (let i = 0, j = 0; i < pixelCount; i++, j += 3) {
    const k = i * 4;
    rgba[k] = rgb[j];
    rgba[k + 1] = rgb[j + 1];
    rgba[k + 2] = rgb[j + 2];
    rgba[k + 3] = 255;
  }
  return rgba.buffer;
}

function flattenOutline(doc: any, items: any[] | null, level = 0, out: PdfWorkerOutlineItem[] = []): PdfWorkerOutlineItem[] {
  if (!Array.isArray(items)) return out;
  for (const item of items) {
    let pageNum = 1;
    if (typeof item.page === 'number' && item.page >= 0) {
      pageNum = item.page + 1;
    } else if (item.uri) {
      try {
        const resolved = doc.resolveLink(item.uri);
        if (typeof resolved === 'number' && resolved >= 0) {
          pageNum = resolved + 1;
        }
      } catch {
        // fallback 1
      }
    }
    out.push({
      id: `mupdf-toc-${out.length}`,
      title: (item.title || `Section ${out.length + 1}`).trim(),
      pageNumber: Math.max(1, pageNum),
      level,
    });
    if (Array.isArray(item.down) && item.down.length > 0) {
      flattenOutline(doc, item.down, level + 1, out);
    }
  }
  return out;
}

function extractSpansFromStextJson(jsonStr: string): PdfTextSpan[] {
  try {
    const parsed = JSON.parse(jsonStr);
    const spans: PdfTextSpan[] = [];
    for (const block of parsed?.blocks || []) {
      if (block?.type !== 'text' || !Array.isArray(block.lines)) continue;
      for (const line of block.lines) {
        const text = String(line?.text || '');
        if (!text.trim()) continue;
        const bbox = line?.bbox || {};
        spans.push({
          x: Number(bbox.x || 0),
          y: Number(bbox.y || 0),
          w: Math.max(1, Number(bbox.w || 1)),
          h: Math.max(1, Number(bbox.h || 1)),
          fontSize: Math.max(6, Number(line?.font?.size || bbox.h || 12)),
          text,
        });
      }
    }
    return spans;
  } catch {
    return [];
  }
}

self.onmessage = async (event: MessageEvent) => {
  const { id, action, payload, wasmUrl } = event.data || {};
  try {
    const mupdf = await getMupdf(wasmUrl);

    if (action === 'inspectPdf') {
      const data = new Uint8Array(payload.buffer);
      const doc = mupdf.Document.openDocument(data, 'application/pdf');
      try {
        const totalPages = Math.max(1, doc.countPages());
        const title = doc.getMetaData(mupdf.Document.META_INFO_TITLE)?.trim() || undefined;
        const author = doc.getMetaData(mupdf.Document.META_INFO_AUTHOR)?.trim() || undefined;
        const publisher = doc.getMetaData(mupdf.Document.META_INFO_CREATOR)?.trim() || undefined;
        const rawDate = doc.getMetaData(mupdf.Document.META_INFO_CREATIONDATE) || '';
        const yearMatch = rawDate.match(/(?:D:)?(\d{4})/);
        const year = yearMatch ? yearMatch[1] : undefined;

        let coverJpeg: Uint8Array | undefined;
        try {
          const page0 = doc.loadPage(0);
          const bounds = page0.getBounds();
          const pageW = Math.max(1, bounds[2] - bounds[0]);
          const scale = Math.min(2, 340 / pageW);
          const pix = page0.toPixmap(
            mupdf.Matrix.scale(scale, scale),
            mupdf.ColorSpace.DeviceRGB,
            false,
            true
          );
          coverJpeg = new Uint8Array(pix.asJPEG(86));
          pix.destroy();
          page0.destroy();
        } catch {
          // ignore cover fallback
        }

        let sampledWords = 0;
        const samplePages = Math.min(totalPages, 3);
        for (let i = 0; i < samplePages; i++) {
          try {
            const p = doc.loadPage(i);
            const st = p.toStructuredText('preserve-whitespace');
            sampledWords += countWords(st.asText());
            st.destroy();
            p.destroy();
          } catch {
            // ignore page word sample error
          }
        }
        const avgWords =
          samplePages > 0 ? Math.max(160, Math.round(sampledWords / samplePages)) : 280;

        const result: PdfInspectResult = {
          title,
          author,
          publisher,
          year,
          totalPages,
          totalWords: avgWords * totalPages,
          coverJpeg,
        };
        const transfer = coverJpeg ? [coverJpeg.buffer] : [];
        (self as any).postMessage({ id, ok: true, result }, transfer);
      } finally {
        doc.destroy();
      }
      return;
    }

    if (action === 'openDoc') {
      const { docId, buffer } = payload;
      const existing = openDocs.get(docId);
      if (existing) {
        try { existing.destroy(); } catch {}
        openDocs.delete(docId);
      }
      evictOldDocsIfNeeded(mupdf);
      const doc = mupdf.Document.openDocument(new Uint8Array(buffer), 'application/pdf');
      openDocs.set(docId, doc);

      const numPages = Math.max(1, doc.countPages());
      const pageSizes: PdfPageSize[] = [];
      for (let i = 0; i < numPages; i++) {
        const page = doc.loadPage(i);
        const b = page.getBounds();
        pageSizes.push({
          width: Math.max(1, Math.round(b[2] - b[0])),
          height: Math.max(1, Math.round(b[3] - b[1])),
        });
        page.destroy();
      }

      let outline: PdfWorkerOutlineItem[] = [];
      try {
        outline = flattenOutline(doc, doc.loadOutline());
      } catch {
        outline = [];
      }

      (self as any).postMessage({
        id,
        ok: true,
        result: { numPages, pageSizes, outline },
      });
      return;
    }

    if (action === 'renderPage') {
      const { docId, pageNumber, scale } = payload;
      const doc = openDocs.get(docId);
      if (!doc) throw new Error('PDF document not opened in worker');
      const pageIdx = Math.max(0, Math.min(doc.countPages() - 1, pageNumber - 1));
      const page = doc.loadPage(pageIdx);
      try {
        // Refresh LRU order
        openDocs.delete(docId);
        openDocs.set(docId, doc);
        const bounds = page.getBounds();
        const pageW = Math.max(1, bounds[2] - bounds[0]);
        const pageH = Math.max(1, bounds[3] - bounds[1]);
        const rawPixels = pageW * scale * pageH * scale;
        const safeScale =
          rawPixels > MAX_PIXMAP_PIXELS
            ? scale * Math.sqrt(MAX_PIXMAP_PIXELS / rawPixels)
            : scale;
        const pix = page.toPixmap(
          mupdf.Matrix.scale(safeScale, safeScale),
          mupdf.ColorSpace.DeviceRGB,
          false,
          true
        );
        const width = pix.getWidth();
        const height = pix.getHeight();
        const rgb = pix.getPixels();
        const rgbaBuffer = rgbToRgbaBuffer(rgb, width * height);
        pix.destroy();

        const st = page.toStructuredText('preserve-whitespace');
        const spans = extractSpansFromStextJson(st.asJSON(1));
        st.destroy();

        const result: PdfRenderResult = {
          pageNumber,
          width,
          height,
          rgbaBuffer,
          spans,
        };
        (self as any).postMessage({ id, ok: true, result }, [rgbaBuffer]);
      } finally {
        page.destroy();
      }
      return;
    }

    if (action === 'getPageText') {
      const { docId, pageNumber } = payload;
      const doc = openDocs.get(docId);
      if (!doc) throw new Error('PDF document not opened');
      const pageIdx = Math.max(0, Math.min(doc.countPages() - 1, pageNumber - 1));
      const page = doc.loadPage(pageIdx);
      try {
        const st = page.toStructuredText('preserve-whitespace');
        const text = st.asText();
        st.destroy();
        (self as any).postMessage({ id, ok: true, result: text });
      } finally {
        page.destroy();
      }
      return;
    }

    if (action === 'searchDoc') {
      const { docId, query } = payload;
      const doc = openDocs.get(docId);
      if (!doc) {
        (self as any).postMessage({ id, ok: true, result: [] });
        return;
      }
      const q = String(query || '').trim().toLowerCase();
      const hits: { id: string; label: string; snippet: string; pageNumber: number }[] = [];
      if (q.length >= 2) {
        const total = doc.countPages();
        for (let i = 0; i < total; i++) {
          const page = doc.loadPage(i);
          const st = page.toStructuredText('preserve-whitespace');
          const text = st.asText();
          st.destroy();
          page.destroy();
          const idx = text.toLowerCase().indexOf(q);
          if (idx !== -1) {
            const start = Math.max(0, idx - 36);
            const end = Math.min(text.length, idx + q.length + 64);
            hits.push({
              id: `pdf-hit-${i + 1}`,
              label: `Page ${i + 1}`,
              snippet: `${start > 0 ? '...' : ''}${text.slice(start, end).trim()}${end < text.length ? '...' : ''}`,
              pageNumber: i + 1,
            });
            if (hits.length >= 40) break;
          }
        }
      }
      (self as any).postMessage({ id, ok: true, result: hits });
      return;
    }

    if (action === 'closeDoc') {
      const doc = openDocs.get(payload.docId);
      if (doc) {
        try { doc.destroy(); } catch {}
        openDocs.delete(payload.docId);
      }
      mupdf.shrinkStore(0);
      (self as any).postMessage({ id, ok: true, result: true });
      return;
    }

    throw new Error(`Unknown worker action: ${action}`);
  } catch (err: any) {
    (self as any).postMessage({
      id,
      ok: false,
      error: err?.message || String(err),
    });
  }
};
