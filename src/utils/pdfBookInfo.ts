import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  getCachedDerivedMeta,
  readWebFileBytes,
  readWebTextExcerpt,
  setCachedDerivedMeta,
} from './webStorage';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface BookInspectInfo {
  title?: string;
  author?: string;
  pageCount?: number;
  toc: string[];
  coverDataUrl?: string;
  excerpt?: string;
}

const MAX_BOOK_MEM_CACHE = 80;
const bookCache = new Map<string, BookInspectInfo>();
const inFlightBooks = new Map<string, Promise<BookInspectInfo>>();

function setMemBookCache(key: string, value: BookInspectInfo): void {
  if (bookCache.has(key)) bookCache.delete(key);
  bookCache.set(key, value);
  if (bookCache.size > MAX_BOOK_MEM_CACHE) {
    const oldest = bookCache.keys().next().value;
    if (oldest) bookCache.delete(oldest);
  }
}

export function peekBookCacheSync(fileUri: string): BookInspectInfo | undefined {
  const hit = bookCache.get(fileUri);
  if (hit) {
    bookCache.delete(fileUri);
    bookCache.set(fileUri, hit);
  }
  return hit;
}

export async function inspectBookFile(fileUri: string, ext: string): Promise<BookInspectInfo> {
  const memHit = peekBookCacheSync(fileUri);
  if (memHit) return memHit;

  const pending = inFlightBooks.get(fileUri);
  if (pending) return pending;

  const task = (async (): Promise<BookInspectInfo> => {
    const idbKey = `book:${fileUri}`;
    const persisted = await getCachedDerivedMeta<BookInspectInfo>(idbKey);
    if (persisted) {
      setMemBookCache(fileUri, persisted);
      return persisted;
    }

    const lower = ext.toLowerCase();

    if (lower === '.pdf') {
      let doc: any = null;
      let canvas: HTMLCanvasElement | null = null;
      try {
        const bytes = await readWebFileBytes(fileUri);
        if (bytes) {
          doc = await pdfjsLib.getDocument({ data: bytes }).promise;
          const pageCount = doc.numPages;

          let title: string | undefined;
          let author: string | undefined;
          try {
            const meta = await doc.getMetadata();
            const info: any = meta?.info || {};
            if (info.Title) title = String(info.Title);
            if (info.Author) author = String(info.Author);
          } catch {
            // ignore
          }

          const toc: string[] = [];
          try {
            const outline = await doc.getOutline();
            if (Array.isArray(outline)) {
              for (const item of outline.slice(0, 20)) {
                if (item?.title) toc.push(String(item.title));
              }
            }
          } catch {
            // ignore
          }

          let coverDataUrl: string | undefined;
          let excerpt = '';
          try {
            const page1 = await doc.getPage(1);
            const viewport = page1.getViewport({ scale: 0.65 });
            canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(viewport.width));
            canvas.height = Math.max(1, Math.round(viewport.height));
            const ctx = canvas.getContext('2d');
            if (ctx) {
              await page1.render({ canvasContext: ctx, viewport }).promise;
              coverDataUrl = canvas.toDataURL('image/jpeg', 0.8);
            }
            const textContent = await page1.getTextContent();
            excerpt = textContent.items
              .map((it: any) => it.str || '')
              .join(' ')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 500);
            page1.cleanup?.();
          } catch {
            // ignore
          }

          const result: BookInspectInfo = { title, author, pageCount, toc, coverDataUrl, excerpt };
          setMemBookCache(fileUri, result);
          void setCachedDerivedMeta(idbKey, result);
          return result;
        }
      } catch {
        // fallback
      } finally {
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
        }
        try {
          await doc?.destroy?.();
        } catch {
          // ignore
        }
      }
    }

    if (['.txt', '.md', '.markdown', '.rtf'].includes(lower)) {
      try {
        const text = await readWebTextExcerpt(fileUri, 1600);
        const headings = text
          .split(/\r?\n/)
          .filter((l: string) => /^#{1,3}\s+/.test(l))
          .map((l: string) => l.replace(/^#+\s+/, '').trim())
          .slice(0, 16);
        const result: BookInspectInfo = {
          toc: headings,
          excerpt: text.slice(0, 600),
        };
        setMemBookCache(fileUri, result);
        void setCachedDerivedMeta(idbKey, result);
        return result;
      } catch {
        // ignore
      }
    }

    return { toc: [] };
  })().finally(() => {
    inFlightBooks.delete(fileUri);
  });

  inFlightBooks.set(fileUri, task);
  return task;
}
