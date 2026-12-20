import type { BookmarkNode, PersistedState } from '../types/anywhere';
import { flattenBookmarks } from './bookmarkParser';

export type SearchResultGroup =
  | 'Websites'
  | 'Bookmarks'
  | 'System Shortcuts'
  | 'Files & Media'
  | 'Spaces'
  | 'Widgets';

export interface LocalSearchResult {
  id: string;
  group: SearchResultGroup;
  title: string;
  subtitle?: string;
  kind: 'app' | 'link' | 'file' | 'folder' | 'space' | 'widget' | 'system-shortcut';
  target?: string;
  customIconUrl?: string;
  spaceId?: string;
  objectId?: string;
  score: number;
}

export function searchLocalContent(
  query: string,
  state: PersistedState,
  extraBookmarkRoots?: BookmarkNode[]
): LocalSearchResult[] {
  const q = query.trim().toLowerCase();
  const results: LocalSearchResult[] = [];
  const seenBookmarkKeys = new Set<string>();

  const scoreMatch = (text: string): number => {
    if (!q) return 10;
    const lower = text.toLowerCase();
    if (lower === q) return 100;
    if (lower.startsWith(q)) return 80;
    if (lower.includes(q)) return 50;
    return 0;
  };

  for (const space of state.spaces) {
    const isSlides = space.canvasType === 'slides' && space.slides && space.slides.length > 0;
    const totalCount = isSlides
      ? space.slides!.reduce((sum, sl) => sum + sl.objects.length, 0)
      : space.objects.length;

    const s = scoreMatch(space.name);
    if (s > 0) {
      results.push({
        id: `space:${space.id}`,
        group: 'Spaces',
        title: space.name,
        subtitle: isSlides
          ? `${space.slides!.length} slots · ${totalCount} items`
          : `${totalCount} items on canvas`,
        kind: 'space',
        spaceId: space.id,
        score: s + 5,
      });
    }

    const slideSets = isSlides
      ? space.slides!.map((sl) => ({ label: `In ${space.name} · ${sl.title}`, objects: sl.objects }))
      : [{ label: `In ${space.name}`, objects: space.objects }];

    for (const set of slideSets) {
      for (const obj of set.objects) {
        const label = obj.title || obj.widgetKind || obj.kind;
        const textMatch = scoreMatch(`${label} ${obj.target ?? ''} ${obj.textStyle?.content ?? ''}`);
        if (textMatch > 0) {
          results.push({
            id: `widget:${space.id}:${obj.id}`,
            group: 'Widgets',
            title: label,
            subtitle: set.label,
            kind: 'widget',
            spaceId: space.id,
            objectId: obj.id,
            target: obj.target,
            score: textMatch,
          });
        }
        if (obj.widgetKind === 'browser-bookmarks' && Array.isArray(obj.widgetConfig?.roots)) {
          for (const { node, folderPath } of flattenBookmarks(obj.widgetConfig.roots)) {
            if (!node.url) continue;
            const dedupeKey = `${node.title}|${node.url}`;
            if (seenBookmarkKeys.has(dedupeKey)) continue;
            const bScore = Math.max(
              scoreMatch(node.title),
              scoreMatch(node.url),
              scoreMatch(folderPath.join(' '))
            );
            if (bScore > 0) {
              seenBookmarkKeys.add(dedupeKey);
              results.push({
                id: `bm:${space.id}:${obj.id}:${node.id}`,
                group: 'Bookmarks',
                title: node.title,
                subtitle: folderPath.length ? `${folderPath.join(' / ')} · ${node.url}` : node.url,
                kind: 'link',
                target: node.url,
                customIconUrl: node.iconDataUrl,
                score: bScore + 6,
              });
            }
          }
        }
      }
    }
  }

  if (Array.isArray(extraBookmarkRoots) && extraBookmarkRoots.length > 0) {
    for (const { node, folderPath } of flattenBookmarks(extraBookmarkRoots)) {
      if (!node.url) continue;
      const dedupeKey = `${node.title}|${node.url}`;
      if (seenBookmarkKeys.has(dedupeKey)) continue;
      const bScore = Math.max(
        scoreMatch(node.title),
        scoreMatch(node.url),
        scoreMatch(folderPath.join(' '))
      );
      if (bScore > 0) {
        seenBookmarkKeys.add(dedupeKey);
        results.push({
          id: `bm-live:${node.id}`,
          group: 'Bookmarks',
          title: node.title,
          subtitle: folderPath.length ? `${folderPath.join(' / ')} · ${node.url}` : node.url,
          kind: 'link',
          target: node.url,
          customIconUrl: node.iconDataUrl,
          score: bScore + 6,
        });
      }
    }
  }

  for (const site of state.savedWebsites) {
    const s = Math.max(scoreMatch(site.title), scoreMatch(site.url), scoreMatch(site.categories.join(' ')));
    if (s > 0) {
      results.push({
        id: `web:${site.id}`,
        group: 'Websites',
        title: site.title,
        subtitle: site.url,
        kind: 'link',
        target: site.url,
        customIconUrl: site.customIconUrl,
        score: s + 4,
      });
    }
  }

  for (const f of state.libraryFiles) {
    const s = Math.max(scoreMatch(f.name), scoreMatch(f.folderName || ''));
    if (s > 0) {
      results.push({
        id: `file:${f.id}`,
        group: 'Files & Media',
        title: f.name,
        subtitle: f.folderName || f.ext.toUpperCase(),
        kind: 'file',
        target: f.uri,
        score: s + 2,
      });
    }
  }

  return results.sort((a, b) => b.score - a.score).slice(0, 40);
}

export function groupSearchResults(
  items: LocalSearchResult[]
): Array<{ group: SearchResultGroup; items: LocalSearchResult[] }> {
  const order: SearchResultGroup[] = [
    'Websites',
    'Bookmarks',
    'System Shortcuts',
    'Files & Media',
    'Spaces',
    'Widgets',
  ];
  const map = new Map<SearchResultGroup, LocalSearchResult[]>();
  for (const g of order) map.set(g, []);
  for (const item of items) {
    map.get(item.group)?.push(item);
  }
  return order
    .map((group) => ({ group, items: map.get(group) ?? [] }))
    .filter((g) => g.items.length > 0);
}
