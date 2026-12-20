import JSZip from 'jszip';
import type {
  BookFormat,
  EpubChapter,
  EpubTocItem,
  ParsedEpubDocument,
} from '../types/reading';
import { inspectPdfWithMupdf } from './mupdfClient';

const COVER_PALETTES: [string, string][] = [
  ['#7c2d12', '#c2410c'],
  ['#1e3a5f', '#2563eb'],
  ['#14532d', '#16a34a'],
  ['#4c1d95', '#7c3aed'],
  ['#831843', '#db2777'],
  ['#374151', '#6b7280'],
  ['#78350f', '#d97706'],
  ['#134e4a', '#0d9488'],
];

export function pickCoverPalette(seed: string): [string, string] {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return COVER_PALETTES[hash % COVER_PALETTES.length];
}

export function detectBookFormat(fileName: string, mimeType?: string): BookFormat | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') return 'pdf';
  if (lower.endsWith('.epub') || mimeType === 'application/epub+zip') return 'epub';
  if (
    lower.endsWith('.docx') ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'docx';
  }
  if (
    lower.endsWith('.pptx') ||
    mimeType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ) {
    return 'pptx';
  }
  return null;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, exp);
  return `${val >= 10 || exp === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[exp]}`;
}

export function formatReadDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const mins = Math.floor(s / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export function cleanBookTitle(fileName: string): string {
  return fileName
    .replace(/\.(pdf|epub|docx|pptx|ppt)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveZipPath(baseFilePath: string, relativePath: string): string {
  const cleanRel = relativePath.split('#')[0].split('?')[0].trim();
  if (!cleanRel) return baseFilePath;
  if (cleanRel.startsWith('/')) return cleanRel.slice(1);
  const parts = baseFilePath.split('/').slice(0, -1);
  for (const seg of cleanRel.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(decodeURIComponent(seg));
  }
  return parts.join('/');
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read cover blob'));
    reader.readAsDataURL(blob);
  });
}

function stripDangerousTags(doc: Document): void {
  doc.querySelectorAll('script, iframe, object, embed, form').forEach((el) => el.remove());
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of [...el.attributes]) {
      if (attr.name.toLowerCase().startsWith('on')) {
        el.removeAttribute(attr.name);
      }
      if (
        (attr.name === 'href' || attr.name === 'src' || attr.name === 'xlink:href') &&
        attr.value.trim().toLowerCase().startsWith('javascript:')
      ) {
        el.removeAttribute(attr.name);
      }
    }
  });
}

function countWordsInText(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export async function parseEpubBuffer(
  buffer: ArrayBuffer,
  fallbackName: string,
  options?: { resolveImages?: boolean }
): Promise<ParsedEpubDocument> {
  const zip = await JSZip.loadAsync(buffer);
  const resolveImages = options?.resolveImages ?? false;

  const findZipFile = (path: string) => {
    const exact = zip.file(path);
    if (exact) return exact;
    const lower = path.toLowerCase();
    const matchKey = Object.keys(zip.files).find((k) => k.toLowerCase() === lower);
    return matchKey ? zip.file(matchKey) : null;
  };

  // Locate OPF via META-INF/container.xml
  let opfPath = '';
  const containerEntry = findZipFile('META-INF/container.xml');
  if (containerEntry) {
    const containerXml = await containerEntry.async('text');
    const cDoc = new DOMParser().parseFromString(containerXml, 'application/xml');
    opfPath = cDoc.querySelector('rootfile')?.getAttribute('full-path') || '';
  }
  if (!opfPath) {
    opfPath =
      Object.keys(zip.files).find((k) => k.toLowerCase().endsWith('.opf')) || '';
  }

  let title = cleanBookTitle(fallbackName);
  let author = 'Unknown Author';
  let publisher: string | undefined;
  let year: string | undefined;
  let language: string | undefined;
  let description: string | undefined;
  let coverDataUrl: string | undefined;

  const manifestMap = new Map<
    string,
    { id: string; href: string; mediaType: string; properties: string }
  >();
  const spineIds: string[] = [];
  let ncxPath = '';
  let navPath = '';
  let coverHref = '';

  if (opfPath) {
    const opfEntry = findZipFile(opfPath);
    if (opfEntry) {
      const opfText = await opfEntry.async('text');
      const opfDoc = new DOMParser().parseFromString(opfText, 'application/xml');

      const getMetaText = (selectors: string[]) => {
        for (const sel of selectors) {
          const el = opfDoc.querySelector(sel);
          const txt = el?.textContent?.trim();
          if (txt) return txt;
        }
        return '';
      };

      title = getMetaText(['metadata > title', 'dc\\:title', 'title']) || title;
      author = getMetaText(['metadata > creator', 'dc\\:creator', 'creator']) || author;
      publisher = getMetaText(['metadata > publisher', 'dc\\:publisher', 'publisher']) || undefined;
      const rawDate = getMetaText(['metadata > date', 'dc\\:date', 'date']);
      const yearMatch = rawDate.match(/\d{4}/);
      year = yearMatch ? yearMatch[0] : rawDate || undefined;
      language = getMetaText(['metadata > language', 'dc\\:language', 'language']) || undefined;
      description =
        getMetaText(['metadata > description', 'dc\\:description', 'description']) || undefined;

      const coverMetaId =
        opfDoc.querySelector('meta[name="cover"]')?.getAttribute('content') || '';

      opfDoc.querySelectorAll('manifest > item').forEach((item) => {
        const id = item.getAttribute('id') || '';
        const href = item.getAttribute('href') || '';
        const mediaType = item.getAttribute('media-type') || '';
        const properties = item.getAttribute('properties') || '';
        if (id && href) {
          manifestMap.set(id, { id, href, mediaType, properties });
          if (properties.split(/\s+/).includes('nav')) {
            navPath = resolveZipPath(opfPath, href);
          }
          if (
            properties.split(/\s+/).includes('cover-image') ||
            (coverMetaId && id === coverMetaId)
          ) {
            coverHref = resolveZipPath(opfPath, href);
          }
        }
      });

      const spineEl = opfDoc.querySelector('spine');
      const tocId = spineEl?.getAttribute('toc') || '';
      if (tocId && manifestMap.has(tocId)) {
        ncxPath = resolveZipPath(opfPath, manifestMap.get(tocId)!.href);
      }

      opfDoc.querySelectorAll('spine > itemref').forEach((ref) => {
        const idref = ref.getAttribute('idref');
        if (idref && manifestMap.has(idref)) spineIds.push(idref);
      });
    }
  }

  // Fallback cover image search
  if (!coverHref) {
    const candidate = [...manifestMap.values()].find(
      (m) =>
        m.mediaType.startsWith('image/') &&
        (m.id.toLowerCase().includes('cover') || m.href.toLowerCase().includes('cover'))
    );
    if (candidate) coverHref = resolveZipPath(opfPath, candidate.href);
  }
  if (coverHref) {
    const coverEntry = findZipFile(coverHref);
    if (coverEntry) {
      const ext = coverHref.split('.').pop()?.toLowerCase() || 'jpeg';
      const mime =
        ext === 'png'
          ? 'image/png'
          : ext === 'webp'
          ? 'image/webp'
          : ext === 'svg'
          ? 'image/svg+xml'
          : 'image/jpeg';
      const ab = await coverEntry.async('arraybuffer');
      coverDataUrl = await blobToDataUrl(new Blob([ab], { type: mime }));
    }
  }

  // Image cache for inline chapter images
  const imageCache = new Map<string, string>();
  const getImageDataUrl = async (zipFilePath: string): Promise<string> => {
    if (imageCache.has(zipFilePath)) return imageCache.get(zipFilePath)!;
    const entry = findZipFile(zipFilePath);
    if (!entry) return '';
    const ext = zipFilePath.split('.').pop()?.toLowerCase() || 'png';
    const mime =
      ext === 'jpg' || ext === 'jpeg'
        ? 'image/jpeg'
        : ext === 'webp'
        ? 'image/webp'
        : ext === 'gif'
        ? 'image/gif'
        : ext === 'svg'
        ? 'image/svg+xml'
        : 'image/png';
    const ab = await entry.async('arraybuffer');
    const url = await blobToDataUrl(new Blob([ab], { type: mime }));
    imageCache.set(zipFilePath, url);
    return url;
  };

  // Fallback spine if OPF missing spine entries
  const spineEntries =
    spineIds.length > 0
      ? spineIds.map((id) => manifestMap.get(id)!).filter(Boolean)
      : Object.keys(zip.files)
          .filter((k) => /\.(xhtml|html|htm)$/i.test(k))
          .sort()
          .map((href, idx) => ({
            id: `ch-${idx}`,
            href,
            mediaType: 'application/xhtml+xml',
            properties: '',
          }));

  const chapters: EpubChapter[] = [];
  const hrefToChapterIdx = new Map<string, number>();
  let totalWords = 0;

  for (let i = 0; i < spineEntries.length; i++) {
    const item = spineEntries[i];
    const chapterPath = opfPath ? resolveZipPath(opfPath, item.href) : item.href;
    const entry = findZipFile(chapterPath);
    if (!entry) continue;
    const rawHtml = await entry.async('text');
    const parsed = new DOMParser().parseFromString(rawHtml, 'text/html');
    stripDangerousTags(parsed);

    if (resolveImages) {
      const imgs = [...parsed.querySelectorAll('img, image')];
      for (const img of imgs) {
        const srcAttr = img.getAttribute('src') || img.getAttribute('xlink:href') || img.getAttribute('href');
        if (!srcAttr || srcAttr.startsWith('data:') || srcAttr.startsWith('http')) continue;
        const resolved = resolveZipPath(chapterPath, srcAttr);
        const dataUrl = await getImageDataUrl(resolved);
        if (dataUrl) {
          if (img.tagName.toLowerCase() === 'img') {
            img.setAttribute('src', dataUrl);
          } else {
            img.setAttribute('href', dataUrl);
          }
        }
      }
    }

    const body = parsed.body;
    const headingText =
      parsed.querySelector('h1, h2, h3, title')?.textContent?.trim() ||
      `Section ${chapters.length + 1}`;
    const wordCount = countWordsInText(body?.textContent || '');
    totalWords += wordCount;

    const chapterIdx = chapters.length;
    hrefToChapterIdx.set(chapterPath.toLowerCase(), chapterIdx);
    hrefToChapterIdx.set(item.href.split('#')[0].toLowerCase(), chapterIdx);

    chapters.push({
      index: chapterIdx,
      href: chapterPath,
      title: headingText,
      html: body ? body.innerHTML : rawHtml,
      wordCount,
    });
  }

  // Parse TOC (EPUB 3 nav.xhtml first, then NCX)
  const toc: EpubTocItem[] = [];
  if (navPath) {
    const navEntry = findZipFile(navPath);
    if (navEntry) {
      const navText = await navEntry.async('text');
      const navDoc = new DOMParser().parseFromString(navText, 'text/html');
      const tocNav =
        navDoc.querySelector('nav[epub\\:type="toc"], nav[role="doc-toc"], nav') || navDoc;
      const walkList = (ol: Element | null, level: number) => {
        if (!ol) return;
        for (const li of [...ol.children]) {
          if (li.tagName.toLowerCase() !== 'li') continue;
          const a = li.querySelector(':scope > a, :scope > span > a');
          if (a) {
            const href = a.getAttribute('href') || '';
            const target = resolveZipPath(navPath, href);
            const chIdx =
              hrefToChapterIdx.get(target.toLowerCase()) ??
              hrefToChapterIdx.get(href.split('#')[0].toLowerCase()) ??
              0;
            const label = a.textContent?.trim() || `Section ${chIdx + 1}`;
            toc.push({
              id: `toc-${toc.length}`,
              title: label,
              href: target,
              chapterIndex: chIdx,
              level,
            });
            if (chapters[chIdx] && label) {
              chapters[chIdx].title = label;
            }
          }
          walkList(li.querySelector(':scope > ol, :scope > ul'), level + 1);
        }
      };
      walkList(tocNav.querySelector('ol, ul'), 0);
    }
  }

  if (toc.length === 0 && ncxPath) {
    const ncxEntry = findZipFile(ncxPath);
    if (ncxEntry) {
      const ncxText = await ncxEntry.async('text');
      const ncxDoc = new DOMParser().parseFromString(ncxText, 'application/xml');
      const walkPoints = (parent: Element, level: number) => {
        for (const np of [...parent.children].filter((el) => el.tagName === 'navPoint')) {
          const label =
            np.querySelector(':scope > navLabel > text')?.textContent?.trim() || 'Chapter';
          const src = np.querySelector(':scope > content')?.getAttribute('src') || '';
          const target = resolveZipPath(ncxPath, src);
          const chIdx =
            hrefToChapterIdx.get(target.toLowerCase()) ??
            hrefToChapterIdx.get(src.split('#')[0].toLowerCase()) ??
            0;
          toc.push({
            id: `toc-${toc.length}`,
            title: label,
            href: target,
            chapterIndex: chIdx,
            level,
          });
          if (chapters[chIdx] && label) {
            chapters[chIdx].title = label;
          }
          walkPoints(np, level + 1);
        }
      };
      const navMap = ncxDoc.querySelector('navMap');
      if (navMap) walkPoints(navMap, 0);
    }
  }

  if (toc.length === 0) {
    chapters.forEach((ch, idx) => {
      toc.push({
        id: `toc-${idx}`,
        title: ch.title || `Section ${idx + 1}`,
        href: ch.href,
        chapterIndex: idx,
        level: 0,
      });
    });
  }

  return {
    title,
    author,
    publisher,
    year,
    language,
    description,
    coverDataUrl,
    chapters,
    toc,
    totalWords,
  };
}

export async function parsePdfMetadataAndCover(
  buffer: ArrayBuffer,
  fallbackName: string
): Promise<{
  title: string;
  author: string;
  publisher?: string;
  year?: string;
  totalPages: number;
  totalWords: number;
  coverDataUrl?: string;
}> {
  const inspected = await inspectPdfWithMupdf(buffer);
  let coverDataUrl: string | undefined;
  if (inspected.coverJpeg && inspected.coverJpeg.byteLength > 0) {
    coverDataUrl = await blobToDataUrl(
      new Blob([new Uint8Array(inspected.coverJpeg)], { type: 'image/jpeg' })
    );
  }
  return {
    title: inspected.title || cleanBookTitle(fallbackName),
    author: inspected.author || 'Unknown Author',
    publisher: inspected.publisher,
    year: inspected.year,
    totalPages: inspected.totalPages,
    totalWords: inspected.totalWords,
    coverDataUrl,
  };
}
