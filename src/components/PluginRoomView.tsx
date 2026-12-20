import React, { useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Music,
  Puzzle,
  RefreshCw,
  RotateCw,
} from 'lucide-react';
import { useAppState } from '../state/AppStateContext';
import { getRoomPluginWebStoreUrl, ROOM_PLUGIN_CATALOG } from '../data/roomPlugins';
import type { RoomPluginIconKey } from '../types/anywhere';

export function getRoomPluginIcon(iconKey: RoomPluginIconKey): React.FC<any> {
  switch (iconKey) {
    case 'reading':
      return BookOpen;
    case 'music':
      return Music;
    case 'video':
      return Film;
    case 'photo':
      return ImageIcon;
    case 'file':
      return FolderOpen;
    default:
      return Puzzle;
  }
}

export const PluginRoomView: React.FC = () => {
  const {
    state,
    detectedRoomExtensions,
    refreshRoomExtensions,
    setDestination,
  } = useAppState();
  const [reloadKey, setReloadKey] = useState(0);

  const plugin = ROOM_PLUGIN_CATALOG.find((p) => p.id === state.activeRoom);
  const detected = plugin ? detectedRoomExtensions[plugin.id] : undefined;
  const Icon = plugin ? getRoomPluginIcon(plugin.iconKey) : Puzzle;

  if (!plugin) {
    return (
      <div className="ad-plugin-room-empty">
        <div className="ad-plugin-room-empty-card">
          <Puzzle size={32} style={{ color: 'var(--accent)' }} />
          <h2>Rooms Come as Plugins</h2>
          <p>
            Install any Room Chrome Extension from the Plugins catalog and enable{' '}
            <strong>Show in Rooms</strong> to access it here or standalone in Chrome.
          </p>
          <button
            type="button"
            className="ad-btn-primary"
            onClick={() => setDestination('plugins')}
          >
            <Puzzle size={14} />
            <span>Browse Room Plugins</span>
          </button>
        </div>
      </div>
    );
  }

  const customExtId = state.roomPluginPrefs?.[plugin.id]?.customExtensionId;
  const storeUrl = getRoomPluginWebStoreUrl(plugin, customExtId);
  const frameUrl = detected?.installed ? detected.entryUrl : undefined;

  return (
    <div className="ad-plugin-room-shell">
      <div className="ad-plugin-room-bar">
        <div className="ad-plugin-room-title">
          <span
            className="ad-plugin-room-icon"
            style={{ color: plugin.color, backgroundColor: `${plugin.color}1e` }}
          >
            <Icon size={16} />
          </span>
          <strong>{plugin.name}</strong>
          {detected?.installed && (
            <span className="ad-plugin-status-pill is-installed">
              {detected.version ? `v${detected.version}` : 'Extension Active'}
            </span>
          )}
        </div>
        <div className="ad-head-actions">
          {frameUrl && (
            <>
              <button
                type="button"
                className="ad-btn-ghost"
                onClick={() => setReloadKey((k) => k + 1)}
                title="Reload Room extension view"
              >
                <RotateCw size={13} />
                <span>Reload</span>
              </button>
              <a
                href={frameUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ad-btn-ghost"
                title="Open as independent Chrome extension tab"
              >
                <ExternalLink size={13} />
                <span>Open Standalone</span>
              </a>
            </>
          )}
          <button
            type="button"
            className="ad-btn-ghost"
            onClick={() => setDestination('plugins')}
          >
            <Puzzle size={13} />
            <span>Manage Plugins</span>
          </button>
        </div>
      </div>

      {frameUrl ? (
        <div className="ad-plugin-room-frame-wrap">
          <iframe
            key={`${frameUrl}-${reloadKey}`}
            src={`${frameUrl}${frameUrl.includes('?') ? '&' : '?'}embedded=anywhere-door`}
            title={plugin.name}
            className="ad-plugin-room-iframe"
          />
        </div>
      ) : (
        <div className="ad-plugin-room-empty">
          <div className="ad-plugin-room-empty-card">
            <Icon size={32} style={{ color: plugin.color }} />
            <h2>{plugin.name} Extension Not Detected</h2>
            <p>
              Install the {plugin.name} Chrome extension from the Chrome Web Store, then click
              Rescan Extensions or manage it in Plugins.
            </p>
            <div className="ad-head-actions">
              <a
                href={storeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ad-btn-primary"
              >
                <ExternalLink size={14} />
                <span>Install from Chrome Web Store</span>
              </a>
              <button
                type="button"
                className="ad-btn-ghost"
                onClick={() => void refreshRoomExtensions()}
              >
                <RefreshCw size={13} />
                <span>Rescan</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
