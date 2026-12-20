import type {
  DetectedRoomExtension,
  RoomPluginDefinition,
  RoomPluginPreference,
} from '../types/anywhere';

export const ROOM_PLUGIN_CATALOG: RoomPluginDefinition[] = [
  {
    id: 'room-reading',
    name: 'Reading Room',
    description:
      'Independent PDF & EPUB bookshelf Chrome extension with table of contents, covers, and reader mode.',
    color: '#d97706',
    iconKey: 'reading',
    chromeWebStoreUrl:
      'https://chromewebstore.google.com/search/Anywhere%20Door%20Reading%20Room',
    matchNames: ['Anywhere Door Reading Room', 'Anywhere Door - Reading Room', 'Reading Room'],
    entryPath: 'index.html',
  },
  {
    id: 'room-music',
    name: 'Music Room',
    description:
      'Standalone Chrome extension audio library with embedded album artwork, queues, and playback controls.',
    color: '#ec4899',
    iconKey: 'music',
    chromeWebStoreUrl:
      'https://chromewebstore.google.com/search/Anywhere%20Door%20Music%20Room',
    matchNames: ['Anywhere Door Music Room', 'Anywhere Door - Music Room', 'Music Room'],
    entryPath: 'index.html',
  },
  {
    id: 'room-video',
    name: 'Video Room',
    description:
      'Standalone Chrome extension video gallery with thumbnails, playlists, and inline media playback.',
    color: '#8b5cf6',
    iconKey: 'video',
    chromeWebStoreUrl:
      'https://chromewebstore.google.com/search/Anywhere%20Door%20Video%20Room',
    matchNames: ['Anywhere Door Video Room', 'Anywhere Door - Video Room', 'Video Room'],
    entryPath: 'index.html',
  },
  {
    id: 'room-photo',
    name: 'Photo Room',
    description:
      'Standalone Chrome extension gallery for inspecting, organizing, and previewing local or curated photos.',
    color: '#10b981',
    iconKey: 'photo',
    chromeWebStoreUrl:
      'https://chromewebstore.google.com/search/Anywhere%20Door%20Photo%20Room',
    matchNames: ['Anywhere Door Photo Room', 'Anywhere Door - Photo Room', 'Photo Room'],
    entryPath: 'index.html',
  },
  {
    id: 'room-file',
    name: 'File Room',
    description:
      'Standalone Chrome extension file manager for browsing folders, searching files, and quick launching.',
    color: '#0284c7',
    iconKey: 'file',
    chromeWebStoreUrl:
      'https://chromewebstore.google.com/search/Anywhere%20Door%20File%20Room',
    matchNames: ['Anywhere Door File Room', 'Anywhere Door - File Room', 'File Room'],
    entryPath: 'index.html',
  },
];

export function getRoomPluginWebStoreUrl(
  plugin: RoomPluginDefinition,
  customExtId?: string
): string {
  const extId = (customExtId || plugin.chromeExtensionId || '').trim();
  if (/^[a-p]{32}$/i.test(extId)) {
    return `https://chromewebstore.google.com/detail/${extId}`;
  }
  return plugin.chromeWebStoreUrl;
}

export function normalizeChromeExtId(raw: string): string {
  const trimmed = String(raw || '').trim();
  const detailMatch = trimmed.match(/([a-p]{32})/i);
  return detailMatch ? detailMatch[1].toLowerCase() : trimmed;
}

function getChromeManagement(): any {
  return (globalThis as { chrome?: { management?: any } }).chrome?.management;
}

function getChromeRuntime(): any {
  return (globalThis as { chrome?: { runtime?: any } }).chrome?.runtime;
}

function pingSingleExtension(extId: string): Promise<any | null> {
  const runtime = getChromeRuntime();
  if (!runtime?.sendMessage || !/^[a-p]{32}$/i.test(extId)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let done = false;
    const finish = (val: any | null) => {
      if (done) return;
      done = true;
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(null), 500);
    try {
      const maybePromise = runtime.sendMessage(
        extId,
        { type: 'ANYWHERE_DOOR_ROOM_PING' },
        (resp: any) => {
          window.clearTimeout(timer);
          if (runtime.lastError || !resp) finish(null);
          else finish(resp);
        }
      );
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(
          (resp: any) => {
            window.clearTimeout(timer);
            finish(resp || null);
          },
          () => {
            window.clearTimeout(timer);
            finish(null);
          }
        );
      }
    } catch {
      window.clearTimeout(timer);
      finish(null);
    }
  });
}

function matchPluginByExtensionInfo(
  plugin: RoomPluginDefinition,
  ext: { id?: string; name?: string },
  customExtId?: string
): boolean {
  const targetId = (customExtId || plugin.chromeExtensionId || '').trim().toLowerCase();
  if (targetId && ext.id && ext.id.toLowerCase() === targetId) return true;
  const extName = (ext.name || '').trim().toLowerCase();
  if (!extName) return false;
  return plugin.matchNames.some((candidate) => {
    const c = candidate.toLowerCase();
    return extName === c || extName.includes(c);
  });
}

export async function detectInstalledRoomExtensions(
  prefs: Record<string, RoomPluginPreference> = {}
): Promise<Record<string, DetectedRoomExtension>> {
  const detected: Record<string, DetectedRoomExtension> = {};
  const mgmt = getChromeManagement();

  // 1. Inside Chrome Extension context: use chrome.management.getAll() to inspect all installed extensions
  if (mgmt && typeof mgmt.getAll === 'function') {
    try {
      const allExts: any[] = await new Promise((resolve) => {
        try {
          const maybe = mgmt.getAll((list: any[]) => resolve(Array.isArray(list) ? list : []));
          if (maybe && typeof maybe.then === 'function') {
            maybe.then((list: any[]) => resolve(Array.isArray(list) ? list : []), () => resolve([]));
          }
        } catch {
          resolve([]);
        }
      });

      const selfId = getChromeRuntime()?.id;
      for (const plugin of ROOM_PLUGIN_CATALOG) {
        const customId = prefs[plugin.id]?.customExtensionId;
        const match = allExts.find(
          (ext) => ext?.id && ext.id !== selfId && matchPluginByExtensionInfo(plugin, ext, customId)
        );
        if (match) {
          detected[plugin.id] = {
            pluginId: plugin.id,
            installed: true,
            enabled: match.enabled !== false,
            extensionId: match.id,
            version: match.version || '1.0.0',
            name: match.name || plugin.name,
            entryUrl: `chrome-extension://${match.id}/${plugin.entryPath}`,
            source: 'management',
          };
        }
      }
    } catch {
      // fall through to runtime ping
    }
  }

  // 2. Fallback / Web app detection: ping any known or user-paired Chrome Extension IDs directly
  await Promise.all(
    ROOM_PLUGIN_CATALOG.map(async (plugin) => {
      if (detected[plugin.id]) return;
      const extId = normalizeChromeExtId(
        prefs[plugin.id]?.customExtensionId || plugin.chromeExtensionId || ''
      );
      if (!/^[a-p]{32}$/i.test(extId)) return;
      const resp = await pingSingleExtension(extId);
      if (resp && (resp.ok || resp.pluginId || resp.name)) {
        const entryPath = String(resp.entryPath || plugin.entryPath).replace(/^\/+/, '');
        detected[plugin.id] = {
          pluginId: plugin.id,
          installed: true,
          enabled: true,
          extensionId: extId,
          version: resp.version || '1.0.0',
          name: resp.name || plugin.name,
          entryUrl: `chrome-extension://${extId}/${entryPath}`,
          source: 'runtime',
        };
      }
    })
  );

  // 3. Also inspect DOM markers injected by companion extension content scripts (when on web app)
  if (typeof document !== 'undefined') {
    for (const plugin of ROOM_PLUGIN_CATALOG) {
      if (detected[plugin.id]) continue;
      const markerKey = `adRoomPlugin_${plugin.id.replace(/[^a-zA-Z0-9]/g, '_')}`;
      const rawMarker = document.documentElement?.dataset?.[markerKey];
      if (!rawMarker) continue;
      try {
        const info = JSON.parse(rawMarker);
        if (info?.extensionId) {
          const entryPath = String(info.entryPath || plugin.entryPath).replace(/^\/+/, '');
          detected[plugin.id] = {
            pluginId: plugin.id,
            installed: true,
            enabled: true,
            extensionId: String(info.extensionId),
            version: info.version || '1.0.0',
            name: info.name || plugin.name,
            entryUrl: `chrome-extension://${info.extensionId}/${entryPath}`,
            source: 'postmessage',
          };
        }
      } catch {
        // ignore malformed marker
      }
    }
  }

  return detected;
}

export function subscribeExtensionChanges(onChange: () => void): () => void {
  const mgmt = getChromeManagement();
  const events = [
    mgmt?.onInstalled,
    mgmt?.onUninstalled,
    mgmt?.onEnabled,
    mgmt?.onDisabled,
  ].filter(Boolean);

  events.forEach((ev) => {
    try {
      ev.addListener(onChange);
    } catch {
      // ignore
    }
  });

  const onWindowMsg = (ev: MessageEvent) => {
    const d = ev.data;
    if (d && d.channel === 'anywhere-door-room-plugin') {
      onChange();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('message', onWindowMsg);
  }

  return () => {
    events.forEach((ev) => {
      try {
        ev.removeListener(onChange);
      } catch {
        // ignore
      }
    });
    if (typeof window !== 'undefined') {
      window.removeEventListener('message', onWindowMsg);
    }
  };
}
