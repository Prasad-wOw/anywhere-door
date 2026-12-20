import React, { useEffect, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  ExternalLink,
  HardDrive,
  Languages,
  LayoutTemplate,
  Link2,
  PawPrint,
  Plus,
  Puzzle,
  RefreshCw,
  Repeat,
  Sparkles,
  Sticker,
  Trash2,
} from 'lucide-react';
import { useAppState } from '../state/AppStateContext';
import {
  getRoomPluginWebStoreUrl,
  ROOM_PLUGIN_CATALOG,
} from '../data/roomPlugins';
import { getRoomPluginIcon } from './PluginRoomView';
import { formatBytes } from '../utils/fileUrl';
import { hexToRgba } from '../utils/iconResolver';
import {
  clearRemoteAssetCache,
  getAssetCacheStats,
  type AssetCacheStats,
} from '../utils/webStorage';

/* ---------------- SETTINGS PAGE ---------------- */
export const SettingsPage: React.FC = () => {
  const { state, setThemeMode, addCustomEngine, removeSearchEngine, updateGoogleCalendar } =
    useAppState();
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [suggest, setSuggest] = useState('');
  const [cacheStats, setCacheStats] = useState<AssetCacheStats | null>(null);
  const [clearingCache, setClearingCache] = useState(false);

  const refreshStats = () => {
    void getAssetCacheStats().then(setCacheStats);
  };

  useEffect(() => {
    refreshStats();
  }, []);

  return (
    <div className="ad-page-container">
      <div className="ad-page-header">
        <div>
          <h2>Settings</h2>
          <p className="ad-page-sub">Appearance, Google Calendar sync, and custom search engines</p>
        </div>
      </div>

      <div className="ad-settings-card">
        <h3>Appearance</h3>
        <div className="ad-inline-between" style={{ marginTop: 10 }}>
          <span>App Theme</span>
          <div className="ad-pomo-tabs">
            <button
              type="button"
              className={`ad-pill-tab ${state.themeMode === 'light' ? 'active' : ''}`}
              onClick={() => setThemeMode('light')}
            >
              Light
            </button>
            <button
              type="button"
              className={`ad-pill-tab ${state.themeMode === 'dark' ? 'active' : ''}`}
              onClick={() => setThemeMode('dark')}
            >
              Dark
            </button>
          </div>
        </div>
      </div>

      <div className="ad-settings-card">
        <h3>Google Calendar & Tasks Integration</h3>
        <p className="ad-page-sub" style={{ marginBottom: 10 }}>
          Provide a Google Cloud OAuth 2.0 Web Client ID to connect and sync Google Calendar events
          and Google Tasks inside the Calendar widget.
        </p>
        <input
          type="text"
          className="ad-settings-full-input"
          placeholder="xxxx.apps.googleusercontent.com"
          value={state.googleCalendar.clientId || ''}
          onChange={(e) => updateGoogleCalendar({ clientId: e.target.value })}
        />
      </div>

      <div className="ad-settings-card">
        <h3>Search Engines</h3>
        <div className="ad-engine-settings-list">
          {state.searchEngines.map((eng) => (
            <div key={eng.id} className="ad-engine-setting-row">
              <div>
                <strong>{eng.name}</strong>
                <span>{eng.searchUrlTemplate || 'Local websites, files, Spaces & widgets'}</span>
              </div>
              {eng.kind === 'custom' && (
                <button
                  type="button"
                  className="ad-icon-ghost-btn"
                  onClick={() => removeSearchEngine(eng.id)}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
        </div>

        <form
          className="ad-shortcut-creator"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || !url.trim()) return;
            addCustomEngine({
              name: name.trim(),
              searchUrlTemplate: url.trim(),
              suggestionsUrlTemplate: suggest.trim() || undefined,
            });
            setName('');
            setUrl('');
            setSuggest('');
          }}
        >
          <input
            type="text"
            placeholder="Engine name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <input
            type="text"
            placeholder="Search URL (e.g. https://kagi.com/search?q={query})"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
          />
          <input
            type="text"
            placeholder="OpenSearch suggestions URL (optional)"
            value={suggest}
            onChange={(e) => setSuggest(e.target.value)}
          />
          <button type="submit" className="ad-btn-primary">
            <Plus size={14} /> Add Engine
          </button>
        </form>
      </div>

      <div className="ad-settings-card">
        <h3>Memory &amp; Asset Cache</h3>
        <p className="ad-page-sub" style={{ marginBottom: 10 }}>
          Loaded brand icons, remote images, and thumbnails are persisted locally in IndexedDB with
          a bounded LRU memory pool for instant offline startup.
        </p>
        <div className="ad-inline-between">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <HardDrive size={15} />
            {cacheStats
              ? `${cacheStats.remoteAssetCount} cached icons/images (${formatBytes(
                  cacheStats.remoteAssetBytes
                )}) · ${cacheStats.localFileCount} local files · ${
                  cacheStats.memoryObjectUrls
                } active URLs`
              : 'Loading cache stats...'}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="ad-btn-ghost" onClick={refreshStats}>
              <RefreshCw size={13} /> Refresh
            </button>
            <button
              type="button"
              className="ad-btn-ghost"
              disabled={clearingCache}
              onClick={async () => {
                setClearingCache(true);
                await clearRemoteAssetCache();
                refreshStats();
                setClearingCache(false);
              }}
            >
              <Trash2 size={13} /> Clear Asset Cache
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------------- PLUGINS PAGE & ROADMAP ---------------- */
const PLUGIN_ROADMAP = [
  {
    id: 'sticker-theme-packs',
    name: 'Sticker & Theme Packs',
    desc: 'Downloadable seasonal sticker sets, hand-drawn badges, and curated palettes.',
    color: '#9333ea',
    Icon: Sticker,
  },
  {
    id: 'workspace-pets',
    name: 'Interactive Workspace Pets',
    desc: 'Playful desk companions that roam your Space and react to timers.',
    color: '#10b981',
    Icon: PawPrint,
  },
  {
    id: 'space-templates',
    name: 'Space Templates',
    desc: 'Community starter canvases for study, creative studio, coding, and planning.',
    color: '#3b82f6',
    Icon: LayoutTemplate,
  },
  {
    id: 'widget-packs',
    name: 'Widget Packs',
    desc: 'Community-crafted productivity, finance, and ambient desktop widgets.',
    color: '#6366f1',
    Icon: Puzzle,
  },
  {
    id: 'dictionaries',
    name: 'Dictionaries',
    desc: 'Instant offline definitions, thesaurus, and etymology lookups.',
    color: '#0284c7',
    Icon: Languages,
  },
  {
    id: 'calculators',
    name: 'Calculators',
    desc: 'Scientific, graphing, and programmer calculators right on the canvas.',
    color: '#ef4444',
    Icon: Calculator,
  },
  {
    id: 'converters',
    name: 'Converters',
    desc: 'Units, currencies, timezones, and color format conversions.',
    color: '#14b8a6',
    Icon: Repeat,
  },
];

export const PluginsPage: React.FC = () => {
  const {
    state,
    detectedRoomExtensions,
    refreshRoomExtensions,
    setRoomPluginShowInRooms,
    setRoomPluginCustomExtensionId,
    setActiveRoom,
  } = useAppState();

  const [scanning, setScanning] = useState(false);
  const [pairingPluginId, setPairingPluginId] = useState<string | null>(null);
  const [pairDraft, setPairDraft] = useState('');

  const handleScan = async () => {
    setScanning(true);
    try {
      await refreshRoomExtensions();
    } finally {
      window.setTimeout(() => setScanning(false), 300);
    }
  };

  const installedCount = ROOM_PLUGIN_CATALOG.filter(
    (p) => Boolean(detectedRoomExtensions[p.id]?.installed)
  ).length;
  const activeInRoomsCount = ROOM_PLUGIN_CATALOG.filter(
    (p) =>
      Boolean(detectedRoomExtensions[p.id]?.installed) &&
      (state.roomPluginPrefs?.[p.id]?.showInRooms ?? true)
  ).length;

  return (
    <div className="ad-page-container">
      <div className="ad-page-header">
        <div>
          <h2>Room Plugins (Chrome Extensions)</h2>
          <p className="ad-page-sub">
            Rooms are built separately as independent Chrome extensions. Install from Chrome Web
            Store—already-installed extensions are detected automatically and can be toggled in Rooms.
          </p>
        </div>
        <div className="ad-head-actions">
          <span className="ad-badge">
            {installedCount} Installed &middot; {activeInRoomsCount} in Rooms
          </span>
          <button
            type="button"
            className="ad-btn-ghost"
            onClick={() => void handleScan()}
            disabled={scanning}
          >
            <RefreshCw size={13} className={scanning ? 'ad-spin' : ''} />
            <span>{scanning ? 'Scanning...' : 'Scan Extensions'}</span>
          </button>
        </div>
      </div>

      <div className="ad-plugins-grid is-room-plugins">
        {ROOM_PLUGIN_CATALOG.map((plugin) => {
          const Icon = getRoomPluginIcon(plugin.iconKey);
          const detected = detectedRoomExtensions[plugin.id];
          const isInstalled = Boolean(detected?.installed);
          const pref = state.roomPluginPrefs?.[plugin.id];
          const showInRooms = pref?.showInRooms ?? true;
          const storeUrl = getRoomPluginWebStoreUrl(plugin, pref?.customExtensionId);
          const isPairing = pairingPluginId === plugin.id;

          return (
            <div
              key={plugin.id}
              className={`ad-plugin-card ad-plugin-card-ext ${isInstalled ? 'is-installed' : ''}`}
              style={{
                background: `linear-gradient(145deg, ${hexToRgba(plugin.color, 0.12)} 0%, ${hexToRgba(
                  plugin.color,
                  0.03
                )} 100%)`,
                borderColor: hexToRgba(plugin.color, isInstalled ? 0.42 : 0.22),
              }}
              data-plugin-id={plugin.id}
            >
              <div className="ad-plugin-ext-top">
                <div
                  className="ad-plugin-icon"
                  style={{ color: plugin.color, backgroundColor: hexToRgba(plugin.color, 0.15) }}
                >
                  <Icon size={22} />
                </div>
                <div className="ad-plugin-body">
                  <div className="ad-plugin-title-row">
                    <strong>{plugin.name}</strong>
                    {isInstalled ? (
                      <span
                        className="ad-plugin-status-pill is-installed"
                        title={detected?.extensionId ? `Extension ID: ${detected.extensionId}` : undefined}
                      >
                        <CheckCircle2 size={11} />
                        <span>
                          Installed{detected?.version ? ` · v${detected.version}` : ''}
                        </span>
                      </span>
                    ) : (
                      <span className="ad-plugin-status-pill is-missing">Not Installed</span>
                    )}
                  </div>
                  <p>{plugin.description}</p>
                </div>
              </div>

              <div className="ad-plugin-ext-footer">
                {isInstalled ? (
                  <>
                    <label className="ad-plugin-switch-label">
                      <input
                        type="checkbox"
                        checked={showInRooms}
                        onChange={(e) => setRoomPluginShowInRooms(plugin.id, e.target.checked)}
                        role="switch"
                        aria-checked={showInRooms}
                        aria-label={`Show ${plugin.name} in Rooms`}
                      />
                      <span className="ad-plugin-switch-track" aria-hidden="true">
                        <span className="ad-plugin-switch-thumb" />
                      </span>
                      <span>Show in Rooms</span>
                    </label>
                    <div className="ad-head-actions">
                      {showInRooms && (
                        <button
                          type="button"
                          className="ad-chip-btn active"
                          onClick={() => setActiveRoom(plugin.id)}
                        >
                          Open Room
                        </button>
                      )}
                      {detected?.entryUrl && (
                        <a
                          href={detected.entryUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ad-icon-ghost-btn"
                          title="Open as standalone Chrome extension"
                          aria-label={`Open ${plugin.name} standalone extension`}
                        >
                          <ExternalLink size={13} />
                        </a>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <a
                      href={storeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ad-btn-primary"
                      data-plugin-install={plugin.id}
                    >
                      <ExternalLink size={13} />
                      <span>Install Plugin</span>
                    </a>
                    <button
                      type="button"
                      className="ad-btn-ghost"
                      onClick={() => {
                        setPairingPluginId(isPairing ? null : plugin.id);
                        setPairDraft(pref?.customExtensionId || '');
                      }}
                      title="Pair a local unpacked or Web Store Chrome Extension ID"
                    >
                      <Link2 size={13} />
                      <span>Pair ID</span>
                    </button>
                  </>
                )}
              </div>

              {isPairing && !isInstalled && (
                <form
                  className="ad-plugin-pair-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setRoomPluginCustomExtensionId(plugin.id, pairDraft);
                    setPairingPluginId(null);
                    void refreshRoomExtensions();
                  }}
                >
                  <input
                    type="text"
                    placeholder="32-char Chrome Extension ID or Web Store URL..."
                    value={pairDraft}
                    onChange={(e) => setPairDraft(e.target.value)}
                    autoFocus
                  />
                  <button type="submit" className="ad-chip-btn active">
                    Connect
                  </button>
                </form>
              )}
            </div>
          );
        })}
      </div>

      <div className="ad-page-header" style={{ marginTop: 28 }}>
        <div>
          <h3>Future Extensions (Roadmap Preview)</h3>
          <p className="ad-page-sub">
            Additional widgets, packs, and utility plugins planned for future releases.
          </p>
        </div>
        <span className="ad-badge">
          <Sparkles size={12} /> Roadmap Preview
        </span>
      </div>

      <div className="ad-plugins-grid">
        {PLUGIN_ROADMAP.map(({ id, name, desc, color, Icon }) => (
          <div
            key={id}
            className="ad-plugin-card"
            style={{
              background: `linear-gradient(145deg, ${hexToRgba(color, 0.12)} 0%, ${hexToRgba(color, 0.03)} 100%)`,
              borderColor: hexToRgba(color, 0.24),
            }}
          >
            <div className="ad-plugin-icon" style={{ color, backgroundColor: hexToRgba(color, 0.14) }}>
              <Icon size={22} />
            </div>
            <div className="ad-plugin-body">
              <div className="ad-plugin-title-row">
                <strong>{name}</strong>
                <span className="ad-roadmap-pill">Planned</span>
              </div>
              <p>{desc}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
