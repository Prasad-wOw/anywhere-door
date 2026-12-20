import { describe, expect, it } from 'vitest';
import {
  bringForwardOneLayer,
  buildSearchUrl,
  computeAlignmentSnap,
  computeCanvasContentBounds,
  computeFitToContentCamera,
  computeResponsiveCameraForViewport,
  computeSelectionBounds,
  doesRectsIntersect,
  getActiveSlide,
  getAllSpaceObjects,
  getSpaceObjects,
  scaleCameraForViewportResize,
  sendBackwardOneLayer,
  snapValue,
} from './canvasMath';
import { resolveMusicProvider, resolveVideoProvider, resolveWebEmbedTarget } from './mediaProviders';
import { buildAdtTemplatePayload, parseAdtTemplateText, sanitizeFileStem } from './spaceExport';
import { searchLocalContent } from './localSearch';
import { findBrandIcon, getWebsiteFaviconCandidates, resolveTheSvgIcon } from './iconResolver';
import {
  countBookmarkStats,
  flattenBookmarks,
  parseBookmarksContent,
} from './bookmarkParser';
import { convertChromeBookmarkTree, subscribeExtensionBookmarks } from './bookmarkSync';
import { looksLikeMarkdown, normalizeMarkdownForClipboard } from './noteMarkdown';
import { parseIcsCalendarData, parseIcsCalendarEvents } from './webNetService';
import { BUILTIN_WEB_CATEGORIES, createDefaultState } from '../data/defaultState';
import {
  detectInstalledRoomExtensions,
  getRoomPluginWebStoreUrl,
  normalizeChromeExtId,
  ROOM_PLUGIN_CATALOG,
} from '../data/roomPlugins';
import { MONTHLY_WALLPAPERS } from '../data/monthlyWallpapers';
import { DARK_PRESETS, LIGHT_PRESETS, NOTE_PAPER_STYLES, STREAK_COLORS } from '../data/themes';
import type { CanvasObject } from '../types/anywhere';

function makeObj(id: string, zIndex: number): CanvasObject {
  return {
    id,
    kind: 'text',
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    scale: 1,
    rotation: 0,
    opacity: 1,
    zIndex,
  };
}

describe('Anywhere Door web app core utilities', () => {
  it('moves objects strictly one layer at a time for Bring forward and Send backward', () => {
    const objs = [makeObj('a', 1), makeObj('b', 5), makeObj('c', 9)];
    const fwd = bringForwardOneLayer(objs, 'a');
    expect(fwd.find((o) => o.id === 'a')?.zIndex).toBe(2);
    expect(fwd.find((o) => o.id === 'b')?.zIndex).toBe(1);
    expect(fwd.find((o) => o.id === 'c')?.zIndex).toBe(3);

    const back = sendBackwardOneLayer(fwd, 'c');
    expect(back.find((o) => o.id === 'c')?.zIndex).toBe(2);
    expect(back.find((o) => o.id === 'a')?.zIndex).toBe(3);
  });

  it('supports search URL templates, ?q= endings, and bare domains', () => {
    expect(buildSearchUrl('https://www.google.com/search?q={query}', 'hello world')).toBe(
      'https://www.google.com/search?q=hello%20world'
    );
    expect(buildSearchUrl('https://duckduckgo.com/?q=', 'cats')).toBe(
      'https://duckduckgo.com/?q=cats'
    );
    expect(buildSearchUrl('https://search.example.com/find?term=%s', 'test')).toBe(
      'https://search.example.com/find?term=test'
    );
    expect(buildSearchUrl('example.com', 'docs')).toBe('https://example.com?q=docs');
  });

  it('computes snap-to-grid and fit-to-content camera', () => {
    expect(snapValue(37, true, 24)).toBe(48);
    expect(snapValue(37, false, 24)).toBe(37);

    const cam = computeFitToContentCamera(
      [{ ...makeObj('x', 1), x: 100, y: 100, width: 200, height: 100 }],
      1000,
      700
    );
    expect(cam.zoom).toBeGreaterThan(0.25);
    expect(cam.zoom).toBeLessThanOrEqual(1.35);
  });

  it('resolves video & music provider embeds and direct fallbacks', () => {
    expect(resolveVideoProvider('https://www.youtube.com/watch?v=dQw4w9WgXcQ').embedUrl).toBe(
      'https://www.youtube.com/embed/dQw4w9WgXcQ'
    );
    expect(resolveVideoProvider('https://vimeo.com/123456').embedUrl).toBe(
      'https://player.vimeo.com/video/123456'
    );
    expect(resolveVideoProvider('https://www.instagram.com/reel/AbCdEf123/').embedUrl).toBe(
      'https://www.instagram.com/reel/AbCdEf123/embed'
    );
    expect(resolveMusicProvider('https://open.spotify.com/track/12345').embedUrl).toBe(
      'https://open.spotify.com/embed/track/12345'
    );
    expect(resolveMusicProvider('https://music.youtube.com/watch?v=abc').embedUrl).toBe(
      'https://www.youtube.com/embed/abc'
    );
    expect(resolveMusicProvider('https://soundcloud.com/artist/song').embedUrl).toContain(
      'w.soundcloud.com/player'
    );
    expect(resolveMusicProvider('https://music.apple.com/us/album/test/123').embedUrl).toBe(
      'https://embed.music.apple.com/us/album/test/123'
    );
  });

  it('resolves recognizable brand icons for Google, Microsoft, Popular sites, and system shortcuts', () => {
    expect(findBrandIcon('YouTube', 'https://www.youtube.com')?.hex.toUpperCase()).toBe('FF0000');
    expect(findBrandIcon('Outlook', 'https://outlook.live.com')?.hex.toUpperCase()).toBe('0078D4');
    expect(findBrandIcon('ChatGPT', 'https://chatgpt.com')).not.toBeNull();
    expect(findBrandIcon('VS Code', 'vscode://')).not.toBeNull();

    expect(resolveTheSvgIcon('Gmail', 'https://mail.google.com').urls[0]).toBe(
      'https://thesvg.org/icons/gmail/default.svg'
    );
    expect(resolveTheSvgIcon('Excel', 'https://excel.cloud.microsoft').urls[0]).toBe(
      'https://thesvg.org/icons/microsoft-excel/default.svg'
    );
    expect(resolveTheSvgIcon('Claude', 'https://claude.ai').urls[0]).toBe(
      'https://thesvg.org/icons/claude-ai/default.svg'
    );
    expect(resolveTheSvgIcon('Anywhere Door', 'anywhere-door').urls).toHaveLength(0);
    expect(resolveTheSvgIcon('report.pdf', 'webfile://f-1', 'file').urls).toHaveLength(0);
    expect(resolveTheSvgIcon('notes.md', '', 'file').urls).toHaveLength(0);
  });

  it('provides Personal studio, Google/Microsoft/Popular Web Launcher categories (>=45 global sites), 12 wallpapers, and dark note style', () => {
    const def = createDefaultState();
    const studio = def.spaces[0];
    expect(studio.name).toBe('Personal studio');
    const widgets = studio.objects.map((o) => o.widgetKind);
    expect(widgets).toEqual(
      expect.arrayContaining([
        'search',
        'landscape-clock',
        'analog-clock',
        'web-launcher',
        'file-launcher',
        'pomodoro',
      ])
    );
    expect(widgets).not.toContain('windows-launcher');
    expect(widgets).not.toContain('room-shortcuts');
    expect(widgets).not.toContain('quick-launch');
    expect(widgets).not.toContain('todo');

    expect(BUILTIN_WEB_CATEGORIES.map((c) => c.name)).toEqual([
      'Google',
      'Microsoft',
      'Popular',
    ]);
    const popularCount = def.savedWebsites.filter((w) => w.categories.includes('Popular')).length;
    expect(popularCount).toBeGreaterThanOrEqual(45);
    expect(MONTHLY_WALLPAPERS).toHaveLength(12);
    expect(LIGHT_PRESETS).toHaveLength(10);
    expect(DARK_PRESETS).toHaveLength(10);
    expect(NOTE_PAPER_STYLES.dark).toBeDefined();
    expect(STREAK_COLORS).toHaveLength(9);
  });

  it('parses Chromium Bookmarks JSON, Netscape bookmarks.html, and Firefox JSON with nested folders', () => {
    const chromiumJson = JSON.stringify({
      roots: {
        bookmark_bar: {
          type: 'folder',
          name: 'Bookmarks Bar',
          children: [
            {
              type: 'folder',
              name: 'Dev Tools',
              children: [
                { type: 'url', name: 'GitHub', url: 'https://github.com' },
                { type: 'url', name: 'TypeScript', url: 'https://www.typescriptlang.org' },
              ],
            },
            { type: 'url', name: 'Google', url: 'https://www.google.com' },
          ],
        },
      },
    });
    const chromiumTree = parseBookmarksContent(chromiumJson, 'Bookmarks');
    expect(chromiumTree).toHaveLength(1);
    expect(chromiumTree[0].title).toBe('Bookmarks Bar');
    expect(countBookmarkStats(chromiumTree)).toEqual({ folders: 2, links: 3 });
    expect(flattenBookmarks(chromiumTree)[0].folderPath).toEqual(['Bookmarks Bar', 'Dev Tools']);

    const netscapeHtml = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
      <DL><p>
        <DT><H3>Bookmarks Bar</H3>
        <DL><p>
          <DT><H3>AI</H3>
          <DL><p>
            <DT><A HREF="https://chatgpt.com">ChatGPT</A>
          </DL><p>
          <DT><A HREF="https://www.youtube.com">YouTube</A>
        </DL><p>
      </DL><p>`;
    const htmlTree = parseBookmarksContent(netscapeHtml, 'bookmarks.html');
    expect(countBookmarkStats(htmlTree)).toEqual({ folders: 2, links: 2 });
    const flatHtml = flattenBookmarks(htmlTree);
    expect(flatHtml.map((x) => x.node.title)).toEqual(['ChatGPT', 'YouTube']);
    expect(flatHtml[0].folderPath).toEqual(['Bookmarks Bar', 'AI']);

    const chromeTree = [
      {
        id: '0',
        title: '',
        children: [
          {
            id: '1',
            title: 'Bookmarks bar',
            children: [
              { id: '10', title: 'Google', url: 'https://www.google.com' },
              {
                id: '11',
                title: 'Dev',
                children: [{ id: '12', title: 'GitHub', url: 'https://github.com' }],
              },
            ],
          },
          { id: '3', title: 'Mobile bookmarks', children: [] },
        ],
      },
    ];
    const converted = convertChromeBookmarkTree(chromeTree);
    expect(converted).toHaveLength(1);
    expect(converted[0].id).toBe('bmf-1');
    expect(converted[0].children?.[0].id).toBe('bm-10');
    expect(countBookmarkStats(converted)).toEqual({ folders: 2, links: 2 });

    // Verify extension postMessage bridge & chrome.bookmarks subscription
    const listeners = new Map<string, Set<(ev: any) => void>>();
    const mockWin: any = {
      location: { origin: 'http://127.0.0.1:5173' },
      addEventListener: (t: string, fn: (ev: any) => void) => {
        if (!listeners.has(t)) listeners.set(t, new Set());
        listeners.get(t)!.add(fn);
      },
      removeEventListener: (t: string, fn: (ev: any) => void) => listeners.get(t)?.delete(fn),
      postMessage: (data: any) => {
        for (const fn of listeners.get('message') || []) {
          fn({ source: mockWin, data });
        }
      },
    };
    (globalThis as any).window = mockWin;
    (globalThis as any).document = { documentElement: { dataset: {} } };

    let syncedCount = 0;
    let readyCalled = false;
    const unsub = subscribeExtensionBookmarks(
      (nodes) => {
        syncedCount = countBookmarkStats(nodes).links;
      },
      () => {
        readyCalled = true;
      }
    );
    mockWin.postMessage({
      channel: 'anywhere-door-bookmarks',
      type: 'ANYWHERE_DOOR_BOOKMARKS_SYNC',
      tree: chromeTree,
      syncedAt: Date.now(),
    });
    expect(readyCalled).toBe(true);
    expect(syncedCount).toBe(2);
    unsub();
    delete (globalThis as any).window;
    delete (globalThis as any).document;
  });

  it('supports Slides Canvas per-slide objects and localSearch indexing across slides', () => {
    const def = createDefaultState();
    const slideSpace: any = {
      id: 'space-slides-1',
      name: 'Deck Space',
      icon: '📊',
      canvasType: 'slides',
      activeSlideIndex: 1,
      background: { mode: 'light', presetId: 'light-default', wallpaperType: 'none' },
      showDots: true,
      snapToGrid: false,
      gridSize: 24,
      camera: { x: 0, y: 0, zoom: 1 },
      objects: [],
      slides: [
        { id: 'sl-1', title: 'Intro', objects: [makeObj('w-intro', 1)] },
        { id: 'sl-2', title: 'Metrics', objects: [{ ...makeObj('w-metrics', 1), title: 'Revenue Weather' }] },
      ],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    expect(getActiveSlide(slideSpace)?.id).toBe('sl-2');
    expect(getSpaceObjects(slideSpace).map((o) => o.id)).toEqual(['w-metrics']);
    expect(getAllSpaceObjects(slideSpace).map((o) => o.id)).toEqual(['w-intro', 'w-metrics']);

    const matches = searchLocalContent('Revenue Weather', { ...def, spaces: [slideSpace] });
    expect(matches[0]?.subtitle).toBe('In Deck Space · Metrics');
    expect(matches[0]?.objectId).toBe('w-metrics');

    const bmMatches = searchLocalContent('GitHub', def, [
      {
        id: 'bmf-dev',
        type: 'folder',
        title: 'Dev',
        children: [{ id: 'bm-gh', type: 'url', title: 'GitHub', url: 'https://github.com' }],
      },
    ]);
    expect(bmMatches.some((m) => m.group === 'Bookmarks' && m.title === 'GitHub')).toBe(true);
  });

  it('detects marquee rectangle intersections, alignment snap guides, and group selection bounds', () => {
    const marquee = { x: 50, y: 50, width: 210, height: 210 };
    expect(doesRectsIntersect({ x: 80, y: 80, width: 100, height: 100 }, marquee)).toBe(true);
    expect(doesRectsIntersect({ x: 200, y: 200, width: 150, height: 150 }, marquee)).toBe(true);
    expect(doesRectsIntersect({ x: 400, y: 400, width: 100, height: 100 }, marquee)).toBe(false);

    const snapped = computeAlignmentSnap(
      { x: 104, y: 295, width: 120, height: 80 },
      [{ x: 100, y: 100, width: 120, height: 80 }],
      7
    );
    expect(snapped.x).toBe(100);
    expect(snapped.guides.some((g) => g.axis === 'x' && g.coord === 100)).toBe(true);

    const centerSnapped = computeAlignmentSnap(
      { x: 300, y: 118, width: 100, height: 60 },
      [{ x: 100, y: 100, width: 100, height: 100 }],
      7
    );
    // Center Y of target is 150; center Y of moving at y=118 is 148 -> snaps to y=120
    expect(centerSnapped.y).toBe(120);
    expect(centerSnapped.guides.some((g) => g.axis === 'y' && g.coord === 150)).toBe(true);

    const bounds = computeSelectionBounds([
      { ...makeObj('g1', 1), x: 100, y: 120, width: 200, height: 100, scale: 1 },
      { ...makeObj('g2', 2), x: 350, y: 80, width: 100, height: 200, scale: 1.5 },
    ]);
    expect(bounds).toEqual({ x: 100, y: 80, width: 400, height: 300 });
  });

  it('scales camera proportionally on sidebar/viewport resize and reverses cleanly', () => {
    const start = { x: 40, y: 20, zoom: 1 };
    const shrunk = scaleCameraForViewportResize(start, 1000, 800);
    expect(shrunk.zoom).toBeCloseTo(0.8, 5);
    expect(shrunk.x).toBeCloseTo(32, 5);
    expect(shrunk.y).toBeCloseTo(16, 5);

    const restored = scaleCameraForViewportResize(shrunk, 800, 1000);
    expect(restored.zoom).toBeCloseTo(1, 5);
    expect(restored.x).toBeCloseTo(40, 5);
    expect(restored.y).toBeCloseTo(20, 5);
  });

  it('keeps all canvas items inside screen bounds during sidebar toggles without bottom/right overflow', () => {
    const objs = [
      { ...makeObj('a', 1), x: 145, y: 154, width: 270, height: 170, scale: 1 },
      { ...makeObj('b', 2), x: 355, y: 335, width: 319, height: 370, scale: 1 },
    ];
    const bounds = computeCanvasContentBounds(objs)!;
    expect(bounds).toEqual({ x: 145, y: 154, width: 529, height: 551 });

    // Collapsing sidebar widens viewport 826 -> 978 at fixed height 750; bottom item must stay inside 750 - 24 = 726
    const anchor = { vpW: 826, vpH: 750, camera: { x: 0, y: 0, zoom: 1 } };
    const collapsed = computeResponsiveCameraForViewport(anchor, 978, 750, bounds, {
      alwaysContain: true,
    });
    expect(collapsed.zoom).toBeGreaterThan(1);
    const screenBottom = collapsed.y + (bounds.y + bounds.height) * collapsed.zoom;
    const screenRight = collapsed.x + (bounds.x + bounds.width) * collapsed.zoom;
    expect(screenBottom).toBeLessThanOrEqual(726 + 0.01);
    expect(screenRight).toBeLessThanOrEqual(978 - 10);

    // Expanding back to 826 from same anchor restores exact 1.0 camera
    const restored = computeResponsiveCameraForViewport(anchor, 826, 750, bounds, {
      alwaysContain: true,
    });
    expect(restored.zoom).toBeCloseTo(1, 5);
    expect(restored.x).toBeCloseTo(0, 5);
    expect(restored.y).toBeCloseTo(0, 5);

    // Wide content (right = 1321) shrinking to narrower viewport (826) stays inside right edge
    const wideBounds = { x: 72, y: 36, width: 1249, height: 650 };
    const fitNarrow = computeResponsiveCameraForViewport(
      { vpW: 978, vpH: 750, camera: { x: 0, y: 0, zoom: 0.9 } },
      826,
      750,
      wideBounds
    );
    expect(fitNarrow.x + (wideBounds.x + wideBounds.width) * fitNarrow.zoom).toBeLessThanOrEqual(
      826 - 10
    );
    expect(fitNarrow.x + wideBounds.x * fitNarrow.zoom).toBeGreaterThanOrEqual(10);
  });

  it('normalizes markdown clipboard lists without extra blank lines and parses ICS + photo wallpapers', () => {
    const rawMd = '# Title\r\n\r\n\r\n- item 1\r\n\r\n- item 2\r\n\r\n- [ ] task A\r\n\r\n- [x] task B\r\n\r\n```js\nconst a = 1;\n\n\nconst b = 2;\n```';
    const clean = normalizeMarkdownForClipboard(rawMd);
    expect(clean).toBe(
      '# Title\n\n- item 1\n- item 2\n- [ ] task A\n- [x] task B\n\n```js\nconst a = 1;\n\n\nconst b = 2;\n```'
    );
    expect(looksLikeMarkdown('## Heading\n- **Bold** item')).toBe(true);
    expect(looksLikeMarkdown('just plain words')).toBe(false);

    const ics = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'UID:ev-1',
      'DTSTART;VALUE=DATE:20261225',
      'SUMMARY:Winter Holiday',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:ev-2',
      'DTSTART:20261213T093000',
      'SUMMARY:Design Review\\, Team',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\n');
    const parsed = parseIcsCalendarEvents(ics);
    expect(parsed['2026-12-25']?.[0]?.summary).toBe('Winter Holiday');
    expect(parsed['2026-12-13']?.[0]?.summary).toBe('Design Review, Team');

    const icsWithTodo = [
      'BEGIN:VCALENDAR',
      'BEGIN:VTODO',
      'UID:todo-1',
      'DUE;VALUE=DATE:20261213',
      'STATUS:COMPLETED',
      'SUMMARY:Ship calendar update',
      'END:VTODO',
      'END:VCALENDAR',
    ].join('\n');
    const data = parseIcsCalendarData(icsWithTodo);
    expect(data.tasks['2026-12-13']?.[0]).toMatchObject({
      text: 'Ship calendar update',
      completed: true,
    });

    const favs = getWebsiteFaviconCandidates('https://github.com/trending');
    expect(favs[0]).toContain('google.com/s2/favicons');
    expect(favs).toContain('https://github.com/favicon.ico');

    expect(MONTHLY_WALLPAPERS.every((w) => !w.dataUrl.startsWith('data:image/svg') && w.dataUrl.endsWith('.jpg'))).toBe(true);
  });

  it('resolves Web Embed URLs for bare domains and supported providers cleanly', () => {
    expect(resolveWebEmbedTarget('example.com')).toMatchObject({
      targetUrl: 'https://example.com',
      embedUrl: 'https://example.com',
      isProviderEmbed: false,
      title: 'example.com',
    });
    expect(resolveWebEmbedTarget('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toMatchObject({
      embedUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
      isProviderEmbed: true,
    });
    expect(resolveWebEmbedTarget('https://open.spotify.com/track/123')).toMatchObject({
      embedUrl: 'https://open.spotify.com/embed/track/123',
      isProviderEmbed: true,
    });
    expect(resolveWebEmbedTarget('https://www.figma.com/design/abc123/App')).toMatchObject({
      embedUrl: expect.stringContaining('figma.com/embed?embed_host=share&url='),
      isProviderEmbed: true,
    });
  });

  it('builds and parses .adt templates for infinite Spaces and individual slides', () => {
    const def = createDefaultState();
    const infPayload = buildAdtTemplatePayload(def.spaces[0], { name: 'My Studio' });
    expect(infPayload.format).toBe('anywhere-door-template');
    expect(infPayload.scope).toBe('space');
    const parsedInf = parseAdtTemplateText(JSON.stringify(infPayload));
    expect(parsedInf.space.name).toBe('My Studio');
    expect(parsedInf.space.canvasType).toBe('infinite');
    expect(parsedInf.space.objects.length).toBeGreaterThan(0);

    const slidesSpace: any = {
      ...def.spaces[0],
      id: 'space-sl-1',
      name: 'Pitch Deck',
      canvasType: 'slides',
      objects: [],
      slides: [
        { id: 's1', title: 'Cover', objects: [makeObj('o1', 1)] },
        { id: 's2', title: 'Roadmap', objects: [makeObj('o2', 1)] },
      ],
    };
    const slidePayload = buildAdtTemplatePayload(slidesSpace, { slideIndex: 1 });
    expect(slidePayload.scope).toBe('slide');
    expect(slidePayload.space.slides?.length).toBe(1);
    expect(slidePayload.space.slides?.[0].title).toBe('Roadmap');
    const parsedSlide = parseAdtTemplateText(JSON.stringify(slidePayload));
    expect(parsedSlide.space.canvasType).toBe('slides');
    expect(parsedSlide.space.slides?.[0].objects[0].id).not.toBe('o2');
    expect(sanitizeFileStem('My Space: Q1/2026')).toBe('My-Space-Q12026');
  });

  it('detects installed Room Chrome extensions and builds Chrome Web Store URLs', async () => {
    const reading = ROOM_PLUGIN_CATALOG.find((p) => p.id === 'room-reading')!;
    expect(getRoomPluginWebStoreUrl(reading)).toContain('chromewebstore.google.com');
    const sampleId = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    expect(getRoomPluginWebStoreUrl(reading, sampleId)).toBe(
      `https://chromewebstore.google.com/detail/${sampleId}`
    );
    expect(
      normalizeChromeExtId(`https://chromewebstore.google.com/detail/reading/${sampleId}`)
    ).toBe(sampleId);

    (globalThis as any).chrome = {
      runtime: { id: 'selfextensionid00000000000000000' },
      management: {
        getAll: (cb: (items: any[]) => void) =>
          cb([
            {
              id: sampleId,
              name: 'Anywhere Door Reading Room',
              version: '1.2.0',
              enabled: true,
            },
          ]),
      },
    };
    const found = await detectInstalledRoomExtensions();
    expect(found['room-reading']?.installed).toBe(true);
    expect(found['room-reading']?.extensionId).toBe(sampleId);
    expect(found['room-reading']?.entryUrl).toBe(`chrome-extension://${sampleId}/index.html`);
    expect(found['room-music']).toBeUndefined();
    delete (globalThis as any).chrome;
  });
});
