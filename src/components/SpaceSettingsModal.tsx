import React from 'react';
import { X } from 'lucide-react';
import { useAppState } from '../state/AppStateContext';
import { DARK_PRESETS, LIGHT_PRESETS } from '../data/themes';

export const SpaceSettingsModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  const { activeSpace, state, updateSpace, setThemeMode } = useAppState();

  if (!open) return null;

  const presets = state.themeMode === 'dark' ? DARK_PRESETS : LIGHT_PRESETS;

  return (
    <div className="ad-modal-backdrop" onMouseDown={onClose}>
      <div className="ad-modal-panel ad-space-settings-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="ad-modal-header">
          <h3>Theme &amp; Background</h3>
          <button type="button" className="ad-icon-ghost-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="ad-settings-scroll">
          <div className="ad-settings-section">
            <div className="ad-inline-between">
              <label>
                Theme &amp; Space Background ({state.themeMode === 'dark' ? 'Dark' : 'Light'} pastels)
              </label>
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

            <div className="ad-preset-grid">
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`ad-preset-swatch ${
                    activeSpace.background.presetId === p.id ? 'active' : ''
                  }`}
                  style={{ backgroundColor: p.canvasBg, color: p.textColor }}
                  onClick={() =>
                    updateSpace(activeSpace.id, (s) => ({
                      ...s,
                      background: {
                        ...s.background,
                        presetId: p.id,
                        wallpaperType: 'none',
                      },
                    }))
                  }
                  title={p.name}
                >
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
