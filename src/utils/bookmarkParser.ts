import type { BookmarkNode } from '../types/anywhere';
import { uid } from './fileUrl';

function safeUrl(raw?: string): string {
  const s = (raw || '').trim();
  if (!s) return '';
  if (/^(https?|file|ftp|mailto):/i.test(s)) return s;
  if (/^javascript:/i.test(s)) return '';
  return `https://${s}`;
}

/** Parse Chrome/Edge Chromium `Bookmarks` JSON structure cleanly. */
function parseChromiumNode(raw: any): BookmarkNode | null {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.type === 'url' && raw.url) {
    const url = safeUrl(String(raw.url));
    if (!url) return null;
    return {
      id: uid('bm'),
      type: 'url',
      title: String(raw.name || raw.title || url).trim() || url,
      url,
      addedAt: Number(raw.date_added) || Date.now(),
    };
  }
  if (raw.type === 'folder' || Array.isArray(raw.children)) {
    const children = (raw.children || [])
      .map(parseChromiumNode)
      .filter(Boolean) as BookmarkNode[];
    return {
      id: uid('bmf'),
      type: 'folder',
      title: String(raw.name || raw.title || 'Folder').trim() || 'Folder',
      children,
      addedAt: Number(raw.date_added) || Date.now(),
    };
  }
  return null;
}

/** Parse Firefox JSON bookmark backup structure (`typeCode` 1 = url, 2 = folder). */
function parseFirefoxNode(raw: any): BookmarkNode | null {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.uri && (raw.typeCode === 1 || raw.type === 'text/x-moz-place')) {
    const url = safeUrl(String(raw.uri));
    if (!url) return null;
    return {
      id: uid('bm'),
      type: 'url',
      title: String(raw.title || url).trim() || url,
      url,
      iconDataUrl: typeof raw.iconuri === 'string' && raw.iconuri.startsWith('data:') ? raw.iconuri : undefined,
      addedAt: Number(raw.dateAdded) || Date.now(),
    };
  }
  if (Array.isArray(raw.children) || raw.typeCode === 2 || raw.type === 'text/x-moz-place-container') {
    const children = (raw.children || [])
      .map(parseFirefoxNode)
      .filter(Boolean) as BookmarkNode[];
    return {
      id: uid('bmf'),
      type: 'folder',
      title: String(raw.title || 'Folder').trim() || 'Folder',
      children,
      addedAt: Number(raw.dateAdded) || Date.now(),
    };
  }
  return null;
}

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseNetscapeHtmlRegexFallback(html: string): BookmarkNode[] {
  const stack: BookmarkNode[][] = [[]];
  const tokenRe = /<(\/?)(DL|H3|A)\b([^>]*)>([^<]*)/gi;
  let pendingFolderTitle: string | null = null;
  let m: RegExpExecArray | null;

  while ((m = tokenRe.exec(html)) !== null) {
    const isClose = m[1] === '/';
    const tag = m[2].toUpperCase();
    const attrs = m[3] || '';
    const text = decodeHtmlEntities(m[4] || '').trim();

    if (tag === 'H3' && !isClose) {
      pendingFolderTitle = text || 'Folder';
    } else if (tag === 'DL' && !isClose) {
      if (pendingFolderTitle !== null) {
        const folder: BookmarkNode = {
          id: uid('bmf'),
          type: 'folder',
          title: pendingFolderTitle,
          children: [],
          addedAt: Date.now(),
        };
        stack[stack.length - 1].push(folder);
        stack.push(folder.children!);
        pendingFolderTitle = null;
      }
    } else if (tag === 'DL' && isClose) {
      if (stack.length > 1) stack.pop();
    } else if (tag === 'A' && !isClose) {
      const hrefMatch = attrs.match(/\bHREF="([^"]*)"/i);
      const iconMatch = attrs.match(/\bICON="([^"]*)"/i);
      const href = safeUrl(hrefMatch?.[1] || '');
      if (href) {
        stack[stack.length - 1].push({
          id: uid('bm'),
          type: 'url',
          title: text || href,
          url: href,
          iconDataUrl: iconMatch?.[1]?.startsWith('data:image/') ? iconMatch[1] : undefined,
          addedAt: Date.now(),
        });
      }
    }
  }
  return stack[0];
}

/** Parse Netscape Bookmark HTML (`bookmarks.html` exported by Chrome, Edge, Firefox, Safari). */
function parseNetscapeHtml(html: string): BookmarkNode[] {
  if (typeof DOMParser === 'undefined') {
    return parseNetscapeHtmlRegexFallback(html);
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const topDl = doc.querySelector('dl');
  if (!topDl) return [];

  const parseDl = (dl: Element): BookmarkNode[] => {
    const items: BookmarkNode[] = [];
    const children = Array.from(dl.children);
    for (let i = 0; i < children.length; i++) {
      const el = children[i];
      const tag = el.tagName.toUpperCase();
      if (tag === 'DT') {
        const directHeading = Array.from(el.children).find((c) => c.tagName.toUpperCase() === 'H3');
        const directAnchor = Array.from(el.children).find((c) => c.tagName.toUpperCase() === 'A');
        const nestedDl = Array.from(el.children).find((c) => c.tagName.toUpperCase() === 'DL');

        if (directHeading) {
          let folderDl: Element | undefined = nestedDl;
          // Some exports place <DL> as next sibling after <DT><H3>...</H3></DT>
          if (!folderDl && children[i + 1]?.tagName.toUpperCase() === 'DL') {
            folderDl = children[i + 1];
            i++;
          }
          items.push({
            id: uid('bmf'),
            type: 'folder',
            title: (directHeading.textContent || 'Folder').trim() || 'Folder',
            children: folderDl ? parseDl(folderDl) : [],
            addedAt: Date.now(),
          });
        } else if (directAnchor) {
          const href = safeUrl(directAnchor.getAttribute('href') || '');
          if (href) {
            const iconAttr = directAnchor.getAttribute('icon') || '';
            items.push({
              id: uid('bm'),
              type: 'url',
              title: (directAnchor.textContent || href).trim() || href,
              url: href,
              iconDataUrl: iconAttr.startsWith('data:image/') ? iconAttr : undefined,
              addedAt: Date.now(),
            });
          }
        }
      } else if (tag === 'DD' || tag === 'P') {
        // Check if description/container wraps a nested DL
        const subDl = el.querySelector(':scope > dl');
        if (subDl) items.push(...parseDl(subDl));
      }
    }
    return items;
  };

  return parseDl(topDl);
}

/** Parse Chromium Bookmarks JSON, Firefox JSON, Netscape bookmarks.html, or .url/URL lines. */
export function parseBookmarksContent(rawText: string, fileName?: string): BookmarkNode[] {
  const text = rawText.trim();
  if (!text) return [];

  // 1. JSON (Chromium `Bookmarks` or Firefox backup)
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      if (parsed?.roots && typeof parsed.roots === 'object') {
        const roots: BookmarkNode[] = [];
        for (const rootVal of Object.values(parsed.roots)) {
          const node = parseChromiumNode(rootVal);
          if (node && ((node.children?.length ?? 0) > 0 || node.type === 'url')) {
            roots.push(node);
          }
        }
        return roots;
      }
      if (parsed?.children || parsed?.typeCode === 2) {
        const root = parseFirefoxNode(parsed);
        if (root) {
          return root.children && root.children.length > 0 ? root.children : [root];
        }
      }
      if (Array.isArray(parsed)) {
        return parsed.map(parseChromiumNode).filter(Boolean) as BookmarkNode[];
      }
    } catch {
      // fall through to HTML / line parser
    }
  }

  // 2. Netscape HTML export (`<!DOCTYPE NETSCAPE-Bookmark-file-1>` / `<DL>`)
  if (/<!DOCTYPE\s+NETSCAPE-Bookmark-file|<DL\b|<A\s+HREF=/i.test(text)) {
    const nodes = parseNetscapeHtml(text);
    if (nodes.length > 0) return nodes;
  }

  // 3. Windows .url InternetShortcut file
  if (/\[InternetShortcut\]/i.test(text) || fileName?.toLowerCase().endsWith('.url')) {
    const match = text.match(/^URL=(.+)$/im);
    if (match?.[1]) {
      const url = safeUrl(match[1]);
      if (url) {
        const title = (fileName || url).replace(/\.url$/i, '');
        return [{ id: uid('bm'), type: 'url', title, url, addedAt: Date.now() }];
      }
    }
  }

  // 4. Plain URL lines fallback
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^https?:\/\//i.test(l));
  if (lines.length > 0) {
    return lines.map((url) => {
      let title = url;
      try {
        title = new URL(url).hostname.replace(/^www\./, '');
      } catch {
        // ignore
      }
      return { id: uid('bm'), type: 'url', title, url, addedAt: Date.now() };
    });
  }

  return [];
}

export function countBookmarkStats(nodes: BookmarkNode[]): { folders: number; links: number } {
  let folders = 0;
  let links = 0;
  const walk = (list: BookmarkNode[]) => {
    for (const n of list) {
      if (n.type === 'folder') {
        folders += 1;
        if (n.children) walk(n.children);
      } else {
        links += 1;
      }
    }
  };
  walk(nodes);
  return { folders, links };
}

export interface FlattenedBookmarkLink {
  node: BookmarkNode;
  folderPath: string[];
}

export function flattenBookmarks(nodes: BookmarkNode[], prefix: string[] = []): FlattenedBookmarkLink[] {
  const out: FlattenedBookmarkLink[] = [];
  for (const n of nodes) {
    if (n.type === 'folder') {
      if (n.children) out.push(...flattenBookmarks(n.children, [...prefix, n.title]));
    } else if (n.url) {
      out.push({ node: n, folderPath: prefix });
    }
  }
  return out;
}

export function getFolderPathNodes(roots: BookmarkNode[], folderIdPath: string[]): BookmarkNode[] {
  const chain: BookmarkNode[] = [];
  let level = roots;
  for (const fid of folderIdPath) {
    const found = level.find((n) => n.type === 'folder' && n.id === fid);
    if (!found) break;
    chain.push(found);
    level = found.children || [];
  }
  return chain;
}

export function getItemsAtFolderPath(roots: BookmarkNode[], folderIdPath: string[]): BookmarkNode[] {
  const chain = getFolderPathNodes(roots, folderIdPath);
  if (chain.length === 0) return roots;
  return chain[chain.length - 1].children || [];
}

export function mapNodesAtFolderPath(
  roots: BookmarkNode[],
  folderIdPath: string[],
  updater: (items: BookmarkNode[]) => BookmarkNode[]
): BookmarkNode[] {
  if (folderIdPath.length === 0) {
    return updater(roots);
  }
  const [head, ...rest] = folderIdPath;
  return roots.map((n) => {
    if (n.type === 'folder' && n.id === head) {
      return {
        ...n,
        children: mapNodesAtFolderPath(n.children || [], rest, updater),
      };
    }
    return n;
  });
}
