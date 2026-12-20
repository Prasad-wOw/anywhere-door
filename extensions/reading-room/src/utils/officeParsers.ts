import JSZip from 'jszip';
import mammoth from 'mammoth';
import type { EpubChapter, EpubTocItem, ParsedEpubDocument } from '../types/reading';
import { cleanBookTitle } from './bookParsers';

export interface OfficeFixedPage {
  pageNumber: number;
  title: string;
  width: number;
  height: number;
  html: string;
  plainText: string;
}

export interface ParsedOfficeDocument extends ParsedEpubDocument {
  pages: OfficeFixedPage[];
}

function countWords(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripDangerousTags(doc: Document): void {
  doc.querySelectorAll('script, iframe, object, embed, form').forEach((el) => el.remove());
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of [...el.attributes]) {
      if (attr.name.toLowerCase().startsWith('on')) {
        el.removeAttribute(attr.name);
      }
      if (
        (attr.name === 'href' || attr.name === 'src') &&
        attr.value.trim().toLowerCase().startsWith('javascript:')
      ) {
        el.removeAttribute(attr.name);
      }
    }
  });
}

function findZipEntry(zip: JSZip, path: string): JSZip.JSZipObject | null {
  const normalized = path.replace(/^\/+/, '');
  const exact = zip.file(normalized);
  if (exact) return exact;
  const lower = normalized.toLowerCase();
  const key = Object.keys(zip.files).find((k) => k.toLowerCase() === lower);
  return key ? zip.file(key) : null;
}

function resolveZipRel(baseDir: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = baseDir.split('/').filter(Boolean);
  for (const seg of target.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return parts.join('/');
}

async function readCoreProps(
  zip: JSZip
): Promise<{ title?: string; author?: string; description?: string; year?: string }> {
  const coreEntry = findZipEntry(zip, 'docProps/core.xml');
  if (!coreEntry) return {};
  try {
    const xml = await coreEntry.async('text');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const pick = (localName: string): string | undefined => {
      const els = doc.getElementsByTagName('*');
      for (const el of Array.from(els)) {
        if (el.localName === localName && el.textContent?.trim()) {
          return el.textContent.trim();
        }
      }
      return undefined;
    };
    const created = pick('created') || pick('modified');
    const yearMatch = created?.match(/(\d{4})/);
    return {
      title: pick('title'),
      author: pick('creator'),
      description: pick('description'),
      year: yearMatch ? yearMatch[1] : undefined,
    };
  } catch {
    return {};
  }
}

function guessMimeFromExt(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return 'application/octet-stream';
}

/* =========================================================
   DOCX PARSER (via mammoth + offscreen US-Letter pagination)
   ========================================================= */
const DOCX_PAGE_W = 612;
const DOCX_PAGE_H = 792;
const DOCX_PAD_X = 52;
const DOCX_PAD_TOP = 50;
const DOCX_PAD_BOTTOM = 48;

function paginateDocxNodesToFixedPages(
  nodes: Element[],
  fallbackTitle: string
): OfficeFixedPage[] {
  const innerW = DOCX_PAGE_W - DOCX_PAD_X * 2;
  const innerMaxH = DOCX_PAGE_H - DOCX_PAD_TOP - DOCX_PAD_BOTTOM;

  // Measure real block heights offscreen at exact Letter page inner width
  const sandbox = document.createElement('div');
  sandbox.className = 'rr-office-docx-body';
  sandbox.style.cssText = `
    position: fixed;
    left: -99999px;
    top: 0;
    width: ${innerW}px;
    visibility: hidden;
    pointer-events: none;
    box-sizing: border-box;
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 11.5px;
    line-height: 1.55;
    color: #18181b;
  `;
  document.body.appendChild(sandbox);

  const buckets: { htmlParts: string[]; textParts: string[]; title: string }[] = [];
  let curHtml: string[] = [];
  let curText: string[] = [];
  let curTitle = fallbackTitle;

  for (const rawNode of nodes) {
    const clone = rawNode.cloneNode(true) as Element;
    sandbox.appendChild(clone);

    const overflowed = sandbox.scrollHeight > innerMaxH && curHtml.length > 0;
    if (overflowed) {
      buckets.push({ htmlParts: curHtml, textParts: curText, title: curTitle });
      curHtml = [];
      curText = [];
      sandbox.innerHTML = '';
      const fresh = rawNode.cloneNode(true) as Element;
      sandbox.appendChild(fresh);
      const t = fresh.textContent?.trim() || '';
      if ((fresh.tagName === 'H1' || fresh.tagName === 'H2') && t) {
        curTitle = t.slice(0, 64);
      }
      curHtml.push(fresh.outerHTML);
      if (t) curText.push(t);
    } else {
      const t = clone.textContent?.trim() || '';
      if (curHtml.length === 0 && (clone.tagName === 'H1' || clone.tagName === 'H2') && t) {
        curTitle = t.slice(0, 64);
      }
      curHtml.push(clone.outerHTML);
      if (t) curText.push(t);
    }
  }

  if (curHtml.length > 0 || buckets.length === 0) {
    buckets.push({
      htmlParts: curHtml.length > 0 ? curHtml : ['<p></p>'],
      textParts: curText,
      title: curTitle,
    });
  }

  sandbox.remove();

  return buckets.map((b, idx) => ({
    pageNumber: idx + 1,
    title: b.title || `Page ${idx + 1}`,
    width: DOCX_PAGE_W,
    height: DOCX_PAGE_H,
    html: `<div class="rr-office-docx-page" style="padding:${DOCX_PAD_TOP}px ${DOCX_PAD_X}px ${DOCX_PAD_BOTTOM}px;"><div class="rr-office-docx-body">${b.htmlParts.join('\n')}</div></div>`,
    plainText: b.textParts.join('\n'),
  }));
}

export async function parseDocxBuffer(
  buffer: ArrayBuffer,
  fallbackName: string
): Promise<ParsedOfficeDocument> {
  const zip = await JSZip.loadAsync(buffer);
  const core = await readCoreProps(zip);

  const result = await mammoth.convertToHtml(
    { arrayBuffer: buffer.slice(0) },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        const b64 = await image.read('base64');
        const mime = image.contentType || 'image/png';
        return { src: `data:${mime};base64,${b64}` };
      }),
    }
  );

  const parsed = new DOMParser().parseFromString(`<div>${result.value || ''}</div>`, 'text/html');
  stripDangerousTags(parsed);
  const root = parsed.body.firstElementChild;
  root?.querySelectorAll('table').forEach((tbl) => tbl.classList.add('rr-docx-table'));

  const children = root ? Array.from(root.children) : [];
  const docTitle = core.title || cleanBookTitle(fallbackName) || 'Document';
  const pages = paginateDocxNodesToFixedPages(children, docTitle);
  const totalWords = pages.reduce((sum, p) => sum + countWords(p.plainText), 0);

  const chapters: EpubChapter[] = pages.map((p, idx) => ({
    index: idx,
    href: `page-${p.pageNumber}`,
    title: `Page ${p.pageNumber}`,
    html: p.html,
    wordCount: countWords(p.plainText),
  }));
  const toc: EpubTocItem[] = pages.map((p, idx) => ({
    id: `docx-p-${p.pageNumber}`,
    title: `Page ${p.pageNumber}${p.title && p.title !== docTitle ? ` · ${p.title}` : ''}`,
    href: `page-${p.pageNumber}`,
    chapterIndex: idx,
    level: 0,
  }));

  return {
    title: docTitle,
    author: core.author || 'Unknown Author',
    description: core.description,
    year: core.year,
    chapters,
    toc,
    totalWords,
    pages,
  };
}

/* =========================================================
   PPTX SLIDE PARSER (pure JSZip + DOMParser OOXML engine)
   ========================================================= */
function firstByLocalName(parent: Element | Document, localName: string): Element | null {
  const els = parent.getElementsByTagName('*');
  for (const el of Array.from(els)) {
    if (el.localName === localName) return el;
  }
  return null;
}

function directChildrenByLocalName(parent: Element, localName: string): Element[] {
  return Array.from(parent.children).filter((c) => c.localName === localName);
}

function readColorFromEl(parent: Element | null): string | null {
  if (!parent) return null;
  const srgb = firstByLocalName(parent, 'srgbClr');
  if (srgb) {
    const val = srgb.getAttribute('val');
    if (val && /^[0-9a-fA-F]{6}$/.test(val)) return `#${val}`;
  }
  const scheme = firstByLocalName(parent, 'schemeClr');
  if (scheme) {
    const val = scheme.getAttribute('val');
    switch (val) {
      case 'bg1':
      case 'lt1':
        return '#ffffff';
      case 'bg2':
      case 'lt2':
        return '#f1f5f9';
      case 'tx1':
      case 'dk1':
        return '#1e293b';
      case 'tx2':
      case 'dk2':
        return '#334155';
      case 'accent1':
        return '#2563eb';
      case 'accent2':
        return '#ea580c';
      case 'accent3':
        return '#64748b';
      case 'accent4':
        return '#eab308';
      case 'accent5':
        return '#0ea5e9';
      case 'accent6':
        return '#16a34a';
      default:
        return null;
    }
  }
  return null;
}

function readTransform(
  el: Element,
  slideW: number,
  slideH: number
): { left: number; top: number; width: number; height: number } | null {
  const xfrm = firstByLocalName(el, 'xfrm');
  if (!xfrm) return null;
  const off = firstByLocalName(xfrm, 'off');
  const ext = firstByLocalName(xfrm, 'ext');
  if (!off || !ext) return null;
  const x = Number(off.getAttribute('x') || 0);
  const y = Number(off.getAttribute('y') || 0);
  const cx = Number(ext.getAttribute('cx') || 0);
  const cy = Number(ext.getAttribute('cy') || 0);
  if (cx <= 0 || cy <= 0) return null;
  return {
    left: (x / slideW) * 100,
    top: (y / slideH) * 100,
    width: (cx / slideW) * 100,
    height: (cy / slideH) * 100,
  };
}

async function parseRelsMap(zip: JSZip, relsPath: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const entry = findZipEntry(zip, relsPath);
  if (!entry) return map;
  const xml = await entry.async('text');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  for (const el of Array.from(doc.getElementsByTagName('*'))) {
    if (el.localName === 'Relationship') {
      const id = el.getAttribute('Id');
      const target = el.getAttribute('Target');
      if (id && target) map.set(id, target);
    }
  }
  return map;
}

function renderPptxTextBody(txBody: Element): { html: string; plainText: string } {
  const paras = directChildrenByLocalName(txBody, 'p');
  const parts: string[] = [];
  const plainParts: string[] = [];

  for (const p of paras) {
    const pPr = directChildrenByLocalName(p, 'pPr')[0] || null;
    const algn = pPr?.getAttribute('algn') || 'l';
    const alignCss =
      algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : algn === 'just' ? 'justify' : 'left';
    const hasBullet =
      Boolean(pPr && (firstByLocalName(pPr, 'buChar') || firstByLocalName(pPr, 'buAutoNum'))) &&
      !Boolean(pPr && firstByLocalName(pPr, 'buNone'));

    const runHtmls: string[] = [];
    const runTexts: string[] = [];

    for (const child of Array.from(p.children)) {
      if (child.localName === 'br') {
        runHtmls.push('<br/>');
        continue;
      }
      if (child.localName !== 'r' && child.localName !== 'fld') continue;
      const tEl = directChildrenByLocalName(child, 't')[0];
      const text = tEl?.textContent || '';
      if (!text) continue;
      runTexts.push(text);

      const rPr = directChildrenByLocalName(child, 'rPr')[0] || null;
      const styles: string[] = [];
      if (rPr) {
        const szAttr = Number(rPr.getAttribute('sz') || 0);
        if (szAttr > 0) {
          // PPTX font sizes are in hundredths of a point; scale cleanly to container width
          const pt = szAttr / 100;
          styles.push(`font-size:${Math.max(10, Math.min(54, pt * 0.92)).toFixed(1)}px`);
        }
        if (rPr.getAttribute('b') === '1' || rPr.getAttribute('b') === 'true') {
          styles.push('font-weight:700');
        }
        if (rPr.getAttribute('i') === '1' || rPr.getAttribute('i') === 'true') {
          styles.push('font-style:italic');
        }
        const u = rPr.getAttribute('u');
        if (u && u !== 'none') {
          styles.push('text-decoration:underline');
        }
        const fill = directChildrenByLocalName(rPr, 'solidFill')[0] || null;
        const color = readColorFromEl(fill);
        if (color) styles.push(`color:${color}`);
      }
      const styleAttr = styles.length > 0 ? ` style="${styles.join(';')}"` : '';
      runHtmls.push(`<span${styleAttr}>${escapeHtml(text)}</span>`);
    }

    const lineText = runTexts.join('');
    if (!lineText.trim() && runHtmls.length === 0) continue;
    plainParts.push(lineText);
    const bulletPrefix = hasBullet ? '<span class="rr-pptx-bullet">•</span>' : '';
    parts.push(
      `<div class="rr-pptx-p" style="text-align:${alignCss}">${bulletPrefix}${runHtmls.join('')}</div>`
    );
  }

  return { html: parts.join(''), plainText: plainParts.join('\n') };
}

function buildPptxCoverSvg(title: string, slideCount: number, bgColor: string): string {
  const safeTitle = title
    .slice(0, 46)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const isLight = bgColor.toLowerCase() === '#ffffff' || bgColor.toLowerCase() === '#f8fafc' || bgColor.toLowerCase() === '#f1f5f9';
  const fg = isLight ? '#1e293b' : '#ffffff';
  const muted = isLight ? '#64748b' : 'rgba(255,255,255,0.75)';
  const accent = '#f97316';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="600" viewBox="0 0 420 600">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bgColor}"/><stop offset="100%" stop-color="${isLight ? '#e2e8f0' : '#0f172a'}"/></linearGradient></defs>
    <rect width="420" height="600" fill="url(#g)"/>
    <rect x="28" y="130" width="364" height="220" rx="14" fill="${isLight ? '#ffffff' : 'rgba(255,255,255,0.08)'}" stroke="${accent}" stroke-opacity="0.55" stroke-width="2"/>
    <rect x="52" y="160" width="62" height="6" rx="3" fill="${accent}"/>
    <foreignObject x="52" y="182" width="316" height="120">
      <div xmlns="http://www.w3.org/1999/xhtml" style="font-family:system-ui,sans-serif;font-weight:700;font-size:22px;line-height:1.25;color:${fg};word-wrap:break-word;">${safeTitle}</div>
    </foreignObject>
    <text x="52" y="324" font-family="system-ui,sans-serif" font-size="13" fill="${muted}">${slideCount} slide${slideCount === 1 ? '' : 's'} · PowerPoint</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export async function parsePptxBuffer(
  buffer: ArrayBuffer,
  fallbackName: string
): Promise<ParsedOfficeDocument> {
  const zip = await JSZip.loadAsync(buffer);
  const core = await readCoreProps(zip);

  // Read presentation.xml for slide dimensions & slide order
  const presEntry = findZipEntry(zip, 'ppt/presentation.xml');
  if (!presEntry) throw new Error('Invalid PPTX file (missing ppt/presentation.xml).');
  const presXml = await presEntry.async('text');
  const presDoc = new DOMParser().parseFromString(presXml, 'application/xml');

  const sldSz = firstByLocalName(presDoc, 'sldSz');
  const slideW = Number(sldSz?.getAttribute('cx') || 12192000); // default 16:9 EMU
  const slideH = Number(sldSz?.getAttribute('cy') || 6858000);
  const aspectRatio = Math.max(0.6, Math.min(2.6, slideW / Math.max(1, slideH)));

  const presRels = await parseRelsMap(zip, 'ppt/_rels/presentation.xml.rels');
  const slidePaths: string[] = [];

  const sldIdLst = firstByLocalName(presDoc, 'sldIdLst');
  if (sldIdLst) {
    for (const sldId of directChildrenByLocalName(sldIdLst, 'sldId')) {
      const rId = sldId.getAttribute('r:id') || sldId.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      if (rId && presRels.has(rId)) {
        slidePaths.push(resolveZipRel('ppt', presRels.get(rId)!));
      }
    }
  }

  // Fallback: sort ppt/slides/slide*.xml numerically
  if (slidePaths.length === 0) {
    const keys = Object.keys(zip.files)
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => {
        const na = Number(a.match(/(\d+)/)?.[1] || 0);
        const nb = Number(b.match(/(\d+)/)?.[1] || 0);
        return na - nb;
      });
    slidePaths.push(...keys);
  }

  const chapters: EpubChapter[] = [];
  const toc: EpubTocItem[] = [];
  const fixedPages: OfficeFixedPage[] = [];
  const normW = 960;
  const normH = Math.round(normW / aspectRatio);
  let totalWords = 0;
  let firstSlideBg = '#ffffff';
  let firstSlideTitle = core.title || cleanBookTitle(fallbackName);

  const mediaCache = new Map<string, string>();
  const loadMediaDataUrl = async (mediaPath: string): Promise<string | null> => {
    if (mediaCache.has(mediaPath)) return mediaCache.get(mediaPath)!;
    const f = findZipEntry(zip, mediaPath);
    if (!f) return null;
    const b64 = await f.async('base64');
    const url = `data:${guessMimeFromExt(mediaPath)};base64,${b64}`;
    mediaCache.set(mediaPath, url);
    return url;
  };

  for (let i = 0; i < slidePaths.length; i++) {
    const slidePath = slidePaths[i];
    const entry = findZipEntry(zip, slidePath);
    if (!entry) continue;
    const xml = await entry.async('text');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');

    const lastSlash = slidePath.lastIndexOf('/');
    const slideDir = lastSlash >= 0 ? slidePath.slice(0, lastSlash) : 'ppt/slides';
    const slideFile = lastSlash >= 0 ? slidePath.slice(lastSlash + 1) : slidePath;
    const rels = await parseRelsMap(zip, `${slideDir}/_rels/${slideFile}.rels`);

    // Background color or image
    let bgColor = '#ffffff';
    let bgImgUrl: string | null = null;
    const bgEl = firstByLocalName(doc, 'bg');
    if (bgEl) {
      const solid = firstByLocalName(bgEl, 'solidFill');
      const col = readColorFromEl(solid);
      if (col) bgColor = col;
      const blip = firstByLocalName(bgEl, 'blip');
      const embedId = blip?.getAttribute('r:embed') || blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
      if (embedId && rels.has(embedId)) {
        bgImgUrl = await loadMediaDataUrl(resolveZipRel(slideDir, rels.get(embedId)!));
      }
    }
    if (i === 0) firstSlideBg = bgColor;

    const elementsHtml: string[] = [];
    const slideTextParts: string[] = [];
    let slideTitle = '';

    const spTree = firstByLocalName(doc, 'spTree');
    const nodes = spTree ? Array.from(spTree.children) : [];

    for (const node of nodes) {
      const ln = node.localName;
      if (ln === 'sp') {
        const box = readTransform(node, slideW, slideH);
        const spPr = directChildrenByLocalName(node, 'spPr')[0] || null;
        const fillCol = spPr && !firstByLocalName(spPr, 'noFill')
          ? readColorFromEl(directChildrenByLocalName(spPr, 'solidFill')[0] || null)
          : null;
        const lnEl = spPr ? directChildrenByLocalName(spPr, 'ln')[0] || null : null;
        const borderCol =
          lnEl && !firstByLocalName(lnEl, 'noFill')
            ? readColorFromEl(directChildrenByLocalName(lnEl, 'solidFill')[0] || null)
            : null;
        const txBody = directChildrenByLocalName(node, 'txBody')[0] || null;
        const { html: textHtml, plainText } = txBody
          ? renderPptxTextBody(txBody)
          : { html: '', plainText: '' };

        if (plainText.trim()) {
          slideTextParts.push(plainText);
          if (!slideTitle) {
            const firstLine = plainText.split('\n').find((s) => s.trim());
            if (firstLine) slideTitle = firstLine.trim().slice(0, 68);
          }
        }

        if (!textHtml && !fillCol && !borderCol) continue;

        const styleParts: string[] = [];
        if (box) {
          styleParts.push(
            `left:${box.left.toFixed(2)}%`,
            `top:${box.top.toFixed(2)}%`,
            `width:${box.width.toFixed(2)}%`,
            `height:${box.height.toFixed(2)}%`
          );
        }
        if (fillCol) styleParts.push(`background:${fillCol}`);
        if (borderCol) styleParts.push(`border:1.5px solid ${borderCol}`);
        elementsHtml.push(
          `<div class="rr-pptx-shape" style="${styleParts.join(';')}">${textHtml}</div>`
        );
      } else if (ln === 'pic') {
        const box = readTransform(node, slideW, slideH);
        const blip = firstByLocalName(node, 'blip');
        const embedId = blip?.getAttribute('r:embed') || blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
        if (embedId && rels.has(embedId)) {
          const src = await loadMediaDataUrl(resolveZipRel(slideDir, rels.get(embedId)!));
          if (src && box) {
            elementsHtml.push(
              `<img class="rr-pptx-pic" src="${src}" alt="" style="left:${box.left.toFixed(2)}%;top:${box.top.toFixed(2)}%;width:${box.width.toFixed(2)}%;height:${box.height.toFixed(2)}%;" />`
            );
          }
        }
      } else if (ln === 'graphicFrame') {
        const box = readTransform(node, slideW, slideH);
        const tbl = firstByLocalName(node, 'tbl');
        if (tbl && box) {
          const rows = directChildrenByLocalName(tbl, 'tr');
          const rowHtmls = rows.map((tr, rIdx) => {
            const cells = directChildrenByLocalName(tr, 'tc');
            const tag = rIdx === 0 ? 'th' : 'td';
            const cellHtmls = cells.map((tc) => {
              const txb = directChildrenByLocalName(tc, 'txBody')[0] || null;
              const txt = txb ? renderPptxTextBody(txb) : { html: '', plainText: '' };
              if (txt.plainText.trim()) slideTextParts.push(txt.plainText);
              return `<${tag}>${txt.html || '&nbsp;'}</${tag}>`;
            });
            return `<tr>${cellHtmls.join('')}</tr>`;
          });
          elementsHtml.push(
            `<div class="rr-pptx-table-wrap" style="left:${box.left.toFixed(2)}%;top:${box.top.toFixed(2)}%;width:${box.width.toFixed(2)}%;height:${box.height.toFixed(2)}%;"><table class="rr-pptx-table">${rowHtmls.join('')}</table></div>`
          );
        }
      }
    }

    // Speaker notes if linked
    let notesHtml = '';
    for (const target of rels.values()) {
      if (target.toLowerCase().includes('notesslide')) {
        const notesPath = resolveZipRel(slideDir, target);
        const notesEntry = findZipEntry(zip, notesPath);
        if (notesEntry) {
          const notesXml = await notesEntry.async('text');
          const notesDoc = new DOMParser().parseFromString(notesXml, 'application/xml');
          const notesTexts: string[] = [];
          for (const el of Array.from(notesDoc.getElementsByTagName('*'))) {
            if (el.localName === 't' && el.textContent?.trim()) {
              notesTexts.push(el.textContent.trim());
            }
          }
          const cleaned = notesTexts.filter((t) => t !== String(i + 1)).join(' ');
          if (cleaned.trim()) {
            slideTextParts.push(cleaned);
            notesHtml = `<div class="rr-pptx-notes"><strong>Speaker Notes</strong><p>${escapeHtml(cleaned)}</p></div>`;
          }
        }
        break;
      }
    }

    const title = slideTitle || `Slide ${i + 1}`;
    if (i === 0 && slideTitle) firstSlideTitle = slideTitle;
    const wc = countWords(slideTextParts.join(' '));
    totalWords += wc;

    const bgStyle = bgImgUrl
      ? `background-color:${bgColor};background-image:url('${bgImgUrl}');background-size:cover;background-position:center;`
      : `background-color:${bgColor};`;

    const html = `
      <div class="rr-pptx-slide rr-office-fixed-slide" style="width:${normW}px;height:${normH}px;${bgStyle}">
        ${elementsHtml.join('\n') || `<div class="rr-pptx-empty">Slide ${i + 1}</div>`}
      </div>
    `;

    fixedPages.push({
      pageNumber: i + 1,
      title: `Slide ${i + 1}: ${title}`,
      width: normW,
      height: normH,
      html,
      plainText: slideTextParts.join('\n'),
    });

    chapters.push({
      index: i,
      href: `slide-${i + 1}`,
      title: `Slide ${i + 1}: ${title}`,
      html: notesHtml ? `${html}${notesHtml}` : html,
      wordCount: wc,
    });
    toc.push({
      id: `pptx-toc-${i}`,
      title: `Slide ${i + 1}: ${title}`,
      href: `slide-${i + 1}`,
      chapterIndex: i,
      level: 0,
    });
  }

  return {
    title: core.title || cleanBookTitle(fallbackName),
    author: core.author || 'Presentation',
    year: core.year,
    description: core.description,
    coverDataUrl: buildPptxCoverSvg(firstSlideTitle, chapters.length, firstSlideBg),
    chapters,
    toc,
    totalWords,
    pages: fixedPages,
  };
}
