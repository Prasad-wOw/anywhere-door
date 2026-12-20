import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  FolderOpen,
  Infinity as InfinityIcon,
  Layers,
  LayoutGrid,
  Palette,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppState } from '../state/AppStateContext';
import { getPresetById } from '../data/themes';
import { getMonthlyWallpaper } from '../data/monthlyWallpapers';
import { getAllSpaceObjects, getSpaceObjects } from '../utils/canvasMath';
import {
  getSpaceThumbnail,
  subscribeSpaceThumbnails,
} from '../utils/spaceThumbnails';
import { buildAdtTemplatePayload, downloadAdtTemplate } from '../utils/spaceExport';
import type { Space } from '../types/anywhere';

interface SpacesDashboardViewProps {
  onOpenCreateSpace: () => void;
}

function formatRelativeTime(ts: number): string {
  const diff = Math.max(0, Date.now() - (ts || Date.now()));
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

export const SpacesDashboardView: React.FC<SpacesDashboardViewProps> = ({
  onOpenCreateSpace,
}) => {
  const {
    state,
    activeSpace,
    setActiveSpace,
    updateSpace,
    togglePinSpace,
    deleteSpace,
    importTemplateFile,
  } = useAppState();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'pinned' | 'infinite' | 'slides'>('all');
  const [, setThumbTick] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteSpace, setConfirmDeleteSpace] = useState<Space | null>(null);
  const [menuState, setMenuState] = useState<{ space: Space; x: number; y: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return subscribeSpaceThumbnails(() => setThumbTick((n) => n + 1));
  }, []);

  useEffect(() => {
    if (!menuState) return;
    const close = () => setMenuState(null);
    window.addEventListener('mousedown', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [menuState]);

  const filteredSpaces = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.spaces.filter((sp) => {
      if (filter === 'pinned' && !sp.pinned) return false;
      if (filter === 'infinite' && sp.canvasType === 'slides') return false;
      if (filter === 'slides' && sp.canvasType !== 'slides') return false;
      if (q && !sp.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [state.spaces, query, filter]);

  const commitRename = (spaceId: string) => {
    const trimmed = editingName.trim();
    if (trimmed) {
      updateSpace(spaceId, (s) => ({ ...s, name: trimmed }));
    }
    setEditingId(null);
  };

  const handleImportAdt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { space } = await importTemplateFile(file, { createSpaceImmediately: true });
      setToast(`Loaded "${space?.name || file.name}"`);
    } catch (err: any) {
      setToast(err?.message || 'Could not load .adt template');
    }
  };

  const handleExportTemplate = (sp: Space) => {
    const payload = buildAdtTemplatePayload(sp);
    const fileName = downloadAdtTemplate(payload, sp.name);
    setToast(`Saved template ${fileName}`);
    window.setTimeout(() => setToast(null), 2600);
  };

  return (
    <div className="ad-spaces-dashboard">
      <div className="ad-spaces-dash-head">
        <div className="ad-spaces-dash-title-wrap">
          <div className="ad-spaces-dash-title-row">
            <LayoutGrid size={20} style={{ color: 'var(--accent)' }} />
            <h1>All Spaces</h1>
            <span className="ad-spaces-dash-count">{state.spaces.length}</span>
          </div>
          <p className="ad-spaces-dash-sub">
            Live workspace previews, pinned order, layout metadata, and quick actions
          </p>
        </div>

        <div className="ad-spaces-dash-actions">
          <div className="ad-spaces-dash-search">
            <Search size={14} />
            <input
              type="text"
              placeholder="Search spaces..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <input
            ref={importRef}
            type="file"
            accept=".adt,.json"
            style={{ display: 'none' }}
            onChange={handleImportAdt}
          />
          <button
            type="button"
            className="ad-btn-ghost"
            onClick={() => importRef.current?.click()}
            title="Import .adt template"
          >
            <Upload size={14} />
            <span>Import .adt</span>
          </button>
          <button type="button" className="ad-btn-primary" onClick={onOpenCreateSpace}>
            <Plus size={14} />
            <span>New Space</span>
          </button>
        </div>
      </div>

      <div className="ad-spaces-dash-filters">
        {(
          [
            { id: 'all', label: `All (${state.spaces.length})` },
            { id: 'pinned', label: `Pinned (${state.spaces.filter((s) => s.pinned).length})` },
            {
              id: 'infinite',
              label: `Infinite (${state.spaces.filter((s) => s.canvasType !== 'slides').length})`,
            },
            {
              id: 'slides',
              label: `Slots (${state.spaces.filter((s) => s.canvasType === 'slides').length})`,
            },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            className={`ad-pill-tab ${filter === item.id ? 'active' : ''}`}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
        {toast && <span className="ad-spaces-dash-toast">{toast}</span>}
      </div>

      <div className="ad-spaces-dash-grid">
        {filteredSpaces.map((sp) => {
          const isSlides = sp.canvasType === 'slides';
          const slidesCount = sp.slides?.length || 1;
          const allObjects = getAllSpaceObjects(sp);
          const visibleObjects = getSpaceObjects(sp);
          const drawCount = isSlides
            ? (sp.slides || []).reduce(
                (acc, sl) => acc + (sl.excalidrawElements?.filter((e) => e && !e.isDeleted).length || 0),
                0
              )
            : (sp.excalidrawElements?.filter((e) => e && !e.isDeleted).length || 0);
          const preset = getPresetById(sp.background.presetId);
          const wallpaperUrl =
            sp.background.wallpaperType === 'monthly' && sp.background.wallpaperValue
              ? getMonthlyWallpaper(String(sp.background.wallpaperValue))?.dataUrl
              : sp.background.wallpaperType === 'url' && sp.background.wallpaperValue
              ? sp.background.wallpaperValue
              : undefined;
          const thumb = getSpaceThumbnail(sp.id);
          const isCurrent = sp.id === activeSpace.id;
          const isEditing = editingId === sp.id;

          return (
            <div
              key={sp.id}
              className={`ad-space-dash-card ${isCurrent ? 'is-active' : ''} ${
                sp.pinned ? 'is-pinned' : ''
              }`}
              onClick={() => {
                if (!isEditing) setActiveSpace(sp.id);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setMenuState({ space: sp, x: e.clientX, y: e.clientY });
              }}
            >
              {/* Realtime Preview Window */}
              <div
                className="ad-space-dash-preview"
                style={{
                  backgroundColor: preset.canvasBg,
                  backgroundImage: wallpaperUrl ? `url("${wallpaperUrl}")` : undefined,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt={`${sp.name} preview`}
                    className="ad-space-dash-thumb"
                    draggable={false}
                  />
                ) : (
                  <div
                    className="ad-space-dash-mini-stage"
                    style={
                      sp.showDots
                        ? {
                            backgroundImage: `radial-gradient(${preset.dotColor} 1px, transparent 1px)`,
                            backgroundSize: '12px 12px',
                          }
                        : undefined
                    }
                  >
                    {visibleObjects.slice(0, 12).map((obj) => (
                      <div
                        key={obj.id}
                        className="ad-space-dash-mini-box"
                        style={{
                          left: `${Math.max(4, Math.min(82, (obj.x / 1280) * 100))}%`,
                          top: `${Math.max(6, Math.min(80, (obj.y / 760) * 100))}%`,
                          width: `${Math.max(10, Math.min(34, ((obj.width * (obj.scale || 1)) / 1280) * 100))}%`,
                          height: `${Math.max(10, Math.min(36, ((obj.height * (obj.scale || 1)) / 760) * 100))}%`,
                          background: preset.surfaceBg,
                          borderColor: preset.dotColor,
                        }}
                      />
                    ))}
                  </div>
                )}

                <div className="ad-space-dash-preview-badges">
                  {sp.pinned && (
                    <span className="ad-space-dash-badge is-pinned">
                      <Pin size={10} />
                      <span>Pinned</span>
                    </span>
                  )}
                  {isCurrent && <span className="ad-space-dash-badge is-current">Active</span>}
                </div>

                <button
                  type="button"
                  className={`ad-space-dash-pin-btn ${sp.pinned ? 'active' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePinSpace(sp.id);
                  }}
                  title={sp.pinned ? 'Unpin from top' : 'Pin Space to top'}
                  aria-label={sp.pinned ? `Unpin ${sp.name}` : `Pin ${sp.name} to top`}
                >
                  <Pin size={13} />
                </button>
              </div>

              {/* Card Body & Metadata */}
              <div className="ad-space-dash-body">
                <div className="ad-space-dash-title-bar">
                  <span className="ad-space-dash-emoji">{sp.icon}</span>
                  {isEditing ? (
                    <input
                      type="text"
                      className="ad-space-inline-rename"
                      value={editingName}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setEditingName(e.target.value)}
                      onBlur={() => commitRename(sp.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(sp.id);
                        else if (e.key === 'Escape') setEditingId(null);
                      }}
                      autoFocus
                    />
                  ) : (
                    <strong className="ad-truncate">{sp.name}</strong>
                  )}
                  <span className="ad-space-dash-type-chip">
                    {isSlides ? <Layers size={11} /> : <InfinityIcon size={11} />}
                    <span>{isSlides ? `${slidesCount} slots` : 'Infinite'}</span>
                  </span>
                </div>

                <div className="ad-space-dash-meta-grid">
                  <div className="ad-space-dash-meta-item">
                    <FolderOpen size={12} />
                    <span>
                      {allObjects.length} item{allObjects.length === 1 ? '' : 's'}
                      {drawCount > 0 ? ` · ${drawCount} strokes` : ''}
                    </span>
                  </div>
                  <div className="ad-space-dash-meta-item">
                    <Palette size={12} />
                    <span className="ad-truncate">{preset.name}</span>
                  </div>
                  <div className="ad-space-dash-meta-item">
                    <Clock size={12} />
                    <span>Updated {formatRelativeTime(sp.updatedAt)}</span>
                  </div>
                </div>

                <div
                  className="ad-space-dash-card-footer"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className="ad-chip-btn active"
                    onClick={() => setActiveSpace(sp.id)}
                  >
                    Open Space
                  </button>
                  <div className="ad-head-actions">
                    <button
                      type="button"
                      className="ad-icon-ghost-btn"
                      onClick={() => {
                        setEditingId(sp.id);
                        setEditingName(sp.name);
                      }}
                      title="Rename Space"
                      aria-label={`Edit ${sp.name}`}
                    >
                      <Pencil size={12} />
                    </button>
                    <button
                      type="button"
                      className="ad-icon-ghost-btn"
                      onClick={() => handleExportTemplate(sp)}
                      title="Export .adt template"
                      aria-label={`Export ${sp.name} as template`}
                    >
                      <Share2 size={12} />
                    </button>
                    <button
                      type="button"
                      className="ad-icon-ghost-btn danger"
                      disabled={state.spaces.length <= 1}
                      onClick={() => setConfirmDeleteSpace(sp)}
                      title={
                        state.spaces.length <= 1
                          ? 'At least one Space is required'
                          : 'Delete Space'
                      }
                      aria-label={`Delete ${sp.name}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Right-click Context Menu on Dashboard Card */}
      {menuState && (
        <div
          className="ad-space-ctx-menu"
          style={{
            left: Math.min(window.innerWidth - 196, Math.max(12, menuState.x)),
            top: Math.min(window.innerHeight - 196, Math.max(12, menuState.y)),
          }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              togglePinSpace(menuState.space.id);
              setMenuState(null);
            }}
          >
            {menuState.space.pinned ? <PinOff size={13} /> : <Pin size={13} />}
            <span>{menuState.space.pinned ? 'Unpin from top' : 'Pin to top'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingId(menuState.space.id);
              setEditingName(menuState.space.name);
              setMenuState(null);
            }}
          >
            <Pencil size={13} />
            <span>Edit title</span>
          </button>
          <button
            type="button"
            onClick={() => {
              handleExportTemplate(menuState.space);
              setMenuState(null);
            }}
          >
            <Share2 size={13} />
            <span>Export .adt template</span>
          </button>
          <button
            type="button"
            className="danger"
            disabled={state.spaces.length <= 1}
            onClick={() => {
              setConfirmDeleteSpace(menuState.space);
              setMenuState(null);
            }}
          >
            <Trash2 size={13} />
            <span>Delete Space</span>
          </button>
        </div>
      )}

      {/* Delete Space Confirmation */}
      {confirmDeleteSpace && (
        <div className="ad-modal-backdrop" onMouseDown={() => setConfirmDeleteSpace(null)}>
          <div
            className="ad-modal-panel ad-confirm-slot-modal"
            role="alertdialog"
            aria-modal="true"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="ad-modal-header">
              <div>
                <h3>Delete &ldquo;{confirmDeleteSpace.name}&rdquo;?</h3>
                <p className="ad-modal-sub">
                  This permanently removes this Space and all widgets or drawings inside it.
                </p>
              </div>
              <button
                type="button"
                className="ad-icon-ghost-btn"
                onClick={() => setConfirmDeleteSpace(null)}
                aria-label="Cancel"
              >
                ×
              </button>
            </div>
            <div className="ad-confirm-slot-actions">
              <button
                type="button"
                className="ad-btn-ghost"
                onClick={() => setConfirmDeleteSpace(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ad-btn-danger"
                onClick={() => {
                  deleteSpace(confirmDeleteSpace.id);
                  setConfirmDeleteSpace(null);
                }}
              >
                Delete Space
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
