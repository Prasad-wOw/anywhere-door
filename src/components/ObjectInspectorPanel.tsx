import React from 'react';
import { ArrowDown, ArrowUp, Copy, RotateCcw, Trash2, X } from 'lucide-react';
import type { CanvasObject, ClassicalFrameStyle, TextTypeface } from '../types/anywhere';
import { useAppState } from '../state/AppStateContext';
import { CLOCK_DARK_GRADIENTS, STREAK_COLORS } from '../data/themes';
import { pickBrowserFiles, saveBrowserFile } from '../utils/webStorage';
import { COUNTDOWN_GRADIENTS, type ClockAlignment8 } from './widgets/TimeWeatherWidgets';
import { CLASSICAL_FRAME_PRESETS } from './widgets/MediaCanvasObjects';

const TYPEFACES: TextTypeface[] = ['DM Sans', 'DM Serif Text', 'Caveat', 'Kalam', 'Patrick Hand'];

const ALIGN_8_DIRECTIONS: Array<{ id: ClockAlignment8; label: string }> = [
  { id: 'top-left', label: '↖' },
  { id: 'top-center', label: '↑' },
  { id: 'top-right', label: '↗' },
  { id: 'center-left', label: '←' },
  { id: 'center', label: '•' },
  { id: 'center-right', label: '→' },
  { id: 'bottom-left', label: '↙' },
  { id: 'bottom-center', label: '↓' },
  { id: 'bottom-right', label: '↘' },
];

export const ObjectInspectorPanel: React.FC<{
  obj: CanvasObject;
  onClose: () => void;
}> = ({ obj, onClose }) => {
  const {
    activeSpace,
    updateObject,
    deleteObject,
    bringForward,
    sendBackward,
    addObjectToActiveSpace,
  } = useAppState();

  const cfg = obj.widgetConfig || {};
  const setCfg = (patch: Record<string, any>) =>
    updateObject(activeSpace.id, obj.id, { widgetConfig: { ...cfg, ...patch } });

  const pickLocalWallpaper = async () => {
    const picked = await pickBrowserFiles({ accept: 'image/*' });
    if (picked[0]) {
      const saved = await saveBrowserFile(picked[0]);
      setCfg({ wallpaperSource: 'local', localPath: saved.uri });
    }
  };

  return (
    <div
      className="ad-inspector-panel ad-simple-inspector"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="ad-inspector-head">
        <span>{obj.title || obj.widgetKind || obj.kind}</span>
        <button type="button" className="ad-icon-ghost-btn" onClick={onClose}>
          <X size={14} />
        </button>
      </div>

      {/* Simple core controls: Opacity, Layer, Reset */}
      <div className="ad-inspector-row">
        <div className="ad-inline-between">
          <label>Opacity</label>
          <span className="ad-muted-label">{Math.round((obj.opacity ?? 1) * 100)}%</span>
        </div>
        <input
          type="range"
          min={0.15}
          max={1}
          step={0.05}
          value={obj.opacity ?? 1}
          onChange={(e) => updateObject(activeSpace.id, obj.id, { opacity: Number(e.target.value) })}
        />
      </div>

      <div className="ad-inspector-actions">
        <button
          type="button"
          className="ad-btn-ghost"
          onClick={() => bringForward(activeSpace.id, obj.id)}
          title="Bring forward 1 layer"
        >
          <ArrowUp size={13} /> Forward
        </button>
        <button
          type="button"
          className="ad-btn-ghost"
          onClick={() => sendBackward(activeSpace.id, obj.id)}
          title="Send backward 1 layer"
        >
          <ArrowDown size={13} /> Back
        </button>
        <button
          type="button"
          className="ad-btn-ghost"
          onClick={() => updateObject(activeSpace.id, obj.id, { rotation: 0, scale: 1 })}
          title="Reset rotation & zoom"
        >
          <RotateCcw size={13} />
        </button>
      </div>

      {/* Widget-specific simple settings */}
      {obj.widgetKind === 'landscape-clock' && (
        <div className="ad-inspector-section">
          <div className="ad-inspector-subtitle">Alignment</div>
          <div className="ad-align-8-grid">
            {ALIGN_8_DIRECTIONS.map((dir) => (
              <button
                key={dir.id}
                type="button"
                className={(cfg.align || 'bottom-left') === dir.id ? 'active' : ''}
                onClick={() => setCfg({ align: dir.id })}
                title={dir.id}
              >
                {dir.label}
              </button>
            ))}
          </div>

          <label className="ad-check-line">
            <input
              type="checkbox"
              checked={Boolean(cfg.use24Hour)}
              onChange={(e) => setCfg({ use24Hour: e.target.checked })}
            />
            <span>24-hour format</span>
          </label>

          <div className="ad-month-thumb-grid">
            {CLOCK_DARK_GRADIENTS.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`ad-month-thumb ${
                  (cfg.wallpaperSource === 'gradient' || !cfg.wallpaperSource) &&
                  (cfg.gradientId || CLOCK_DARK_GRADIENTS[0].id) === g.id
                    ? 'active'
                    : ''
                }`}
                style={{ background: g.css }}
                title={g.name}
                onClick={() => setCfg({ wallpaperSource: 'gradient', gradientId: g.id })}
              />
            ))}
          </div>
          <div className="ad-inspector-actions">
            <button type="button" className="ad-btn-ghost" onClick={pickLocalWallpaper}>
              Upload photo
            </button>
            <button
              type="button"
              className="ad-btn-ghost"
              onClick={() => {
                const u = window.prompt('Image URL:', cfg.imageUrl || 'https://');
                if (u) setCfg({ wallpaperSource: 'url', imageUrl: u });
              }}
            >
              Image URL
            </button>
          </div>
        </div>
      )}

      {obj.widgetKind === 'analog-clock' && (
        <div className="ad-inspector-section">
          <label className="ad-check-line">
            <input
              type="checkbox"
              checked={cfg.showSeconds !== false}
              onChange={(e) => setCfg({ showSeconds: e.target.checked })}
            />
            <span>Ticking seconds hand</span>
          </label>
          <label className="ad-check-line">
            <input
              type="checkbox"
              checked={cfg.showDateWindow !== false}
              onChange={(e) => setCfg({ showDateWindow: e.target.checked })}
            />
            <span>Date window</span>
          </label>
        </div>
      )}

      {obj.widgetKind === 'digital-timer' && (
        <div className="ad-inspector-section">
          <div className="ad-inspector-row">
            <label>Minutes</label>
            <input
              type="number"
              min={1}
              max={600}
              value={Math.round((cfg.durationSeconds ?? 300) / 60)}
              onChange={(e) => setCfg({ durationSeconds: Math.max(1, Number(e.target.value)) * 60 })}
            />
          </div>
          <label className="ad-check-line">
            <input
              type="checkbox"
              checked={cfg.chimeEnabled !== false}
              onChange={(e) => setCfg({ chimeEnabled: e.target.checked })}
            />
            <span>Completion chime</span>
          </label>
        </div>
      )}

      {obj.widgetKind === 'pomodoro' && (
        <div className="ad-inspector-section">
          <div className="ad-inspector-two-col">
            <div>
              <label>Focus (m)</label>
              <input
                type="number"
                min={1}
                max={120}
                value={cfg.focusMinutes ?? 25}
                onChange={(e) => setCfg({ focusMinutes: Math.max(1, Number(e.target.value)) })}
              />
            </div>
            <div>
              <label>Break (m)</label>
              <input
                type="number"
                min={1}
                max={60}
                value={cfg.breakMinutes ?? 5}
                onChange={(e) => setCfg({ breakMinutes: Math.max(1, Number(e.target.value)) })}
              />
            </div>
          </div>
        </div>
      )}

      {obj.widgetKind === 'countdown' && (
        <div className="ad-inspector-section">
          <div className="ad-inspector-row">
            <label>Event</label>
            <input
              type="text"
              value={cfg.eventName || ''}
              onChange={(e) => setCfg({ eventName: e.target.value })}
            />
          </div>
          <div className="ad-inspector-two-col">
            <div>
              <label>Icon</label>
              <input
                type="text"
                value={cfg.eventIcon || '✨'}
                onChange={(e) => setCfg({ eventIcon: e.target.value })}
              />
            </div>
            <div>
              <label>Target</label>
              <input
                type="datetime-local"
                value={cfg.targetDateTime || ''}
                onChange={(e) => setCfg({ targetDateTime: e.target.value })}
              />
            </div>
          </div>
          <div className="ad-inspector-subtitle">Gradient Background</div>
          <div className="ad-swatch-row">
            {COUNTDOWN_GRADIENTS.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`ad-color-swatch ${(cfg.gradientId || COUNTDOWN_GRADIENTS[0].id) === g.id ? 'active' : ''}`}
                style={{ background: g.css }}
                title={g.name}
                onClick={() => setCfg({ gradientId: g.id })}
              />
            ))}
          </div>
        </div>
      )}

      {obj.widgetKind === 'streak-tracker' && (
        <div className="ad-inspector-section">
          <div className="ad-inspector-row">
            <label>Habit name</label>
            <input
              type="text"
              value={cfg.habitName || ''}
              onChange={(e) => setCfg({ habitName: e.target.value })}
            />
          </div>
          <div className="ad-swatch-row">
            {STREAK_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`ad-color-swatch ${cfg.colorHex === c.hex ? 'active' : ''}`}
                style={{ backgroundColor: c.hex }}
                title={c.name}
                onClick={() => setCfg({ colorHex: c.hex })}
              />
            ))}
          </div>
        </div>
      )}

      {obj.widgetKind === 'image-slideshow' && (
        <div className="ad-inspector-section">
          <div className="ad-inspector-two-col">
            <div>
              <label>Interval (s)</label>
              <input
                type="number"
                min={2}
                max={60}
                value={cfg.intervalSec ?? 5}
                onChange={(e) => setCfg({ intervalSec: Math.max(2, Number(e.target.value)) })}
              />
            </div>
            <div>
              <label>Fit</label>
              <select
                value={cfg.fit || 'cover'}
                onChange={(e) => setCfg({ fit: e.target.value })}
              >
                <option value="cover">Fill</option>
                <option value="contain">Fit</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {obj.kind === 'text' && obj.textStyle && (
        <div className="ad-inspector-section">
          <div className="ad-pomo-tabs">
            {(['plain', 'heading', 'quote', 'italic'] as const).map((v) => (
              <button
                key={v}
                type="button"
                className={`ad-pill-tab ${obj.textStyle?.variant === v ? 'active' : ''}`}
                onClick={() =>
                  updateObject(activeSpace.id, obj.id, {
                    textStyle: { ...obj.textStyle!, variant: v },
                  })
                }
              >
                {v}
              </button>
            ))}
          </div>
          <div className="ad-inspector-row">
            <select
              value={obj.textStyle.fontFamily}
              onChange={(e) =>
                updateObject(activeSpace.id, obj.id, {
                  textStyle: { ...obj.textStyle!, fontFamily: e.target.value as TextTypeface },
                })
              }
            >
              {TYPEFACES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
          <div className="ad-inspector-two-col">
            <div>
              <label>Color</label>
              <input
                type="color"
                value={obj.textStyle.color}
                onChange={(e) =>
                  updateObject(activeSpace.id, obj.id, {
                    textStyle: { ...obj.textStyle!, color: e.target.value },
                  })
                }
              />
            </div>
            <div>
              <label>Size</label>
              <input
                type="number"
                min={12}
                max={72}
                value={obj.textStyle.fontSize}
                onChange={(e) =>
                  updateObject(activeSpace.id, obj.id, {
                    textStyle: { ...obj.textStyle!, fontSize: Number(e.target.value) },
                  })
                }
              />
            </div>
          </div>
        </div>
      )}

      {(obj.kind === 'photo' || obj.widgetKind === 'photo-widget') && (
        <div className="ad-inspector-section">
          <div className="ad-inspector-subtitle">Classical Frame</div>
          <select
            value={
              obj.widgetKind === 'photo-widget'
                ? cfg.frameStyle || obj.frameStyle || 'none'
                : obj.frameStyle || (obj.showFrame ? 'polaroid' : 'none')
            }
            onChange={(e) => {
              const next = e.target.value as ClassicalFrameStyle;
              if (obj.widgetKind === 'photo-widget') {
                updateObject(activeSpace.id, obj.id, {
                  frameStyle: next,
                  widgetConfig: { ...cfg, frameStyle: next },
                });
              } else {
                updateObject(activeSpace.id, obj.id, {
                  frameStyle: next,
                  showFrame: next !== 'none',
                });
              }
            }}
          >
            {CLASSICAL_FRAME_PRESETS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
          {obj.widgetKind === 'photo-widget' && (
            <>
              <div className="ad-inspector-two-col">
                <div>
                  <label>Fit</label>
                  <select
                    value={cfg.fit || 'contain'}
                    onChange={(e) => setCfg({ fit: e.target.value })}
                  >
                    <option value="contain">Fit</option>
                    <option value="cover">Fill</option>
                  </select>
                </div>
                {(cfg.frameStyle || obj.frameStyle) === 'polaroid' && (
                  <div>
                    <label>Caption</label>
                    <input
                      type="text"
                      placeholder="Memory..."
                      value={cfg.caption || ''}
                      onChange={(e) => setCfg({ caption: e.target.value })}
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {(obj.widgetKind === 'folder-palette' || obj.kind === 'app' || obj.kind === 'link' || obj.kind === 'file') && (
        <div className="ad-inspector-section">
          <div className="ad-inspector-row">
            <label>Label</label>
            <input
              type="text"
              value={obj.title || ''}
              onChange={(e) => updateObject(activeSpace.id, obj.id, { title: e.target.value })}
            />
          </div>
        </div>
      )}

      <div className="ad-inspector-actions ad-inspector-footer">
        <button
          type="button"
          className="ad-btn-ghost"
          onClick={() => {
            const { id: _id, zIndex: _z, ...rest } = obj;
            addObjectToActiveSpace({ ...rest, x: obj.x + 28, y: obj.y + 28 });
          }}
        >
          <Copy size={13} /> Copy
        </button>
        <button
          type="button"
          className="ad-btn-danger"
          onClick={() => {
            deleteObject(activeSpace.id, obj.id);
            onClose();
          }}
        >
          <Trash2 size={13} /> Delete
        </button>
      </div>
    </div>
  );
};
