import type { BookHighlight, BookRecord } from '../types/reading';

export function applyBionicTransformToHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return html;

  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    const parentTag = current.parentElement?.tagName.toLowerCase();
    if (
      parentTag !== 'code' &&
      parentTag !== 'pre' &&
      parentTag !== 'script' &&
      parentTag !== 'style' &&
      current.nodeValue &&
      current.nodeValue.trim().length > 0
    ) {
      textNodes.push(current as Text);
    }
    current = walker.nextNode();
  }

  for (const node of textNodes) {
    const text = node.nodeValue || '';
    const frag = doc.createDocumentFragment();
    const tokens = text.split(/([A-Za-zÀ-ÖØ-öø-ÿ]{2,})/g);
    for (const tok of tokens) {
      if (!tok) continue;
      if (/^[A-Za-zÀ-ÖØ-öø-ÿ]{2,}$/.test(tok)) {
        const splitAt = tok.length <= 3 ? 1 : tok.length <= 6 ? 2 : Math.ceil(tok.length * 0.42);
        const b = doc.createElement('b');
        b.className = 'rr-bionic-head';
        b.textContent = tok.slice(0, splitAt);
        frag.appendChild(b);
        frag.appendChild(doc.createTextNode(tok.slice(splitAt)));
      } else {
        frag.appendChild(doc.createTextNode(tok));
      }
    }
    node.replaceWith(frag);
  }

  return root.innerHTML;
}

export function formatNotesAsMarkdown(book: BookRecord): string {
  const lines: string[] = [
    `# ${book.title}`,
    `**Author:** ${book.author}`,
    `**Format:** ${book.format.toUpperCase()} · **Progress:** ${Math.round(book.progress)}%`,
    '',
  ];

  if (book.highlights.length > 0) {
    lines.push('## Highlights & Marginalia', '');
    for (const hl of book.highlights) {
      const loc = hl.chapterTitle
        ? hl.chapterTitle
        : hl.pageNumber
        ? `Page ${hl.pageNumber}`
        : 'Passage';
      lines.push(`> "${hl.text}"`);
      lines.push(`— *${loc}* (${hl.color})`);
      if (hl.note) {
        lines.push('', `**Note:** ${hl.note}`);
      }
      lines.push('');
    }
  }

  if (book.bookmarks.length > 0) {
    lines.push('## Bookmarks', '');
    for (const bm of book.bookmarks) {
      lines.push(`- **${bm.label}** (${bm.locationLabel})`);
    }
  }

  return lines.join('\n');
}

export function exportQuoteCardPng(book: BookRecord, highlight: BookHighlight): void {
  const width = 960;
  const height = 560;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const [c1, c2] = book.coverGradient || ['#1e293b', '#334155'];
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#131110');
  grad.addColorStop(1, c1);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Warm accent bar
  ctx.fillStyle = c2;
  ctx.fillRect(64, 68, 6, height - 136);

  // Decorative quote mark
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.font = 'bold 96px Georgia, serif';
  ctx.fillText('“', 88, 134);

  // Wrap quote text
  ctx.fillStyle = '#faf8f5';
  ctx.font = '500 28px Georgia, "Times New Roman", serif';
  const maxWidth = width - 170;
  const words = highlight.text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);

  const visibleLines = lines.slice(0, 7);
  if (lines.length > 7) {
    visibleLines[6] = `${visibleLines[6].slice(0, -3)}...`;
  }

  let y = 160;
  for (const l of visibleLines) {
    ctx.fillText(l, 96, y);
    y += 42;
  }

  if (highlight.note) {
    ctx.fillStyle = 'rgba(250, 248, 245, 0.72)';
    ctx.font = 'italic 18px system-ui, sans-serif';
    ctx.fillText(`Note: ${highlight.note.slice(0, 88)}`, 96, height - 118);
  }

  // Footer metadata
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(book.title, 96, height - 74);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.font = '15px system-ui, -apple-system, sans-serif';
  const loc = highlight.chapterTitle || (highlight.pageNumber ? `Page ${highlight.pageNumber}` : '');
  ctx.fillText(`${book.author}${loc ? ` · ${loc}` : ''}`, 96, height - 48);

  const link = document.createElement('a');
  link.download = `${book.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}_quote.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export async function lookupWordDefinition(word: string): Promise<{
  word: string;
  phonetic?: string;
  partOfSpeech?: string;
  definition: string;
  example?: string;
} | null> {
  const clean = word.trim().toLowerCase().replace(/[^a-z'-]/g, '');
  if (!clean) return null;
  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`);
    if (!res.ok) return null;
    const data = await res.json();
    const first = Array.isArray(data) ? data[0] : null;
    const meaning = first?.meanings?.[0];
    const def = meaning?.definitions?.[0];
    if (!def?.definition) return null;
    return {
      word: first.word || clean,
      phonetic: first.phonetic,
      partOfSpeech: meaning.partOfSpeech,
      definition: def.definition,
      example: def.example,
    };
  } catch {
    return null;
  }
}
