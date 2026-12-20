import React, { memo, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  FileImage,
  FileText,
  Film,
  FolderPlus,
  Globe,
  Layers,
  Music,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CanvasObject, FolderPaletteEntry, SavedWebsite, StoredFileMeta } from '../../types/anywhere';
import { useAppState } from '../../state/AppStateContext';
import { WEB_APP_CATALOG } from '../../data/webAppCatalog';
import { SmartIcon } from '../SmartIcon';
import { PortalContextMenu } from '../PortalContextMenu';
import { hexToRgba } from '../../utils/iconResolver';
import { uid } from '../../utils/fileUrl';
import { pickBrowserFiles } from '../../utils/webStorage';
import { useResolvedMediaUrl } from '../../hooks/useResolvedMediaUrl';
import { inspectBookFile, peekBookCacheSync } from '../../utils/pdfBookInfo';
import { extractAudioMetadata, peekAudioCacheSync } from '../../utils/audioCover';

interface TileItem {
  id: string;
  kind: 'app' | 'link' | 'file' | 'folder';
  title: string;
  target: string;
  customIconUrl?: string;
  brandColor?: string;
}

const LauncherTile: React.FC<{
  item: TileItem;
  onOpen: () => void;
  onRemove?: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  draggableOrder?: boolean;
  onDragStartTile?: (e: React.DragEvent) => void;
  onDropOnTile?: (e: React.DragEvent) => void;
  noBackground?: boolean;
}> = memo(({
  item,
  onOpen,
  onRemove,
  onContextMenu,
  onDragStartTile,
  onDropOnTile,
  noBackground = false,
}) => {
  const [tint, setTint] = useState<string>(item.brandColor || '#6366f1');
  const [dragOver, setDragOver] = useState(false);

  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData(
      'application/x-anywhere-item',
      JSON.stringify({
        kind: item.kind,
        title: item.title,
        target: item.target,
        customIconUrl: item.customIconUrl,
        brandColor: tint,
      })
    );
    e.dataTransfer.effectAllowed = 'copyMove';
    onDragStartTile?.(e);
  };

  return (
    <div
      className={`ad-launcher-tile ${noBackground ? 'is-plain-tile' : ''} ${dragOver ? 'is-reorder-over' : ''}`}
      draggable
      onDragStart={handleDragStart}
      onDragOver={(e) => {
        if (onDropOnTile) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        setDragOver(false);
        onDropOnTile?.(e);
      }}
      onClick={onOpen}
      onContextMenu={onContextMenu}
      title={`${item.title}\n${item.target}`}
      style={
        noBackground
          ? undefined
          : {
              background: `linear-gradient(145deg, ${hexToRgba(tint, 0.16)} 0%, ${hexToRgba(tint, 0.05)} 100%)`,
              borderColor: hexToRgba(tint, 0.22),
            }
      }
    >
      <div className="ad-launcher-tile-icon">
        <SmartIcon
          kind={item.kind}
          title={item.title}
          target={item.target}
          customIconUrl={item.customIconUrl}
          size={noBackground ? 40 : 28}
          onColorResolved={setTint}
        />
      </div>
      <span className="ad-launcher-tile-label">{item.title}</span>
      {onRemove && (
        <button
          type="button"
          className="ad-tile-remove"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          title="Remove"
        >
          <X size={10} />
        </button>
      )}
    </div>
  );
});

/* ---------------- 1. APP LIBRARY (APPLE APP FOLDER + SMART ADD) ---------------- */
function normalizeWebAppUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/\.[a-z]{2,}/i.test(trimmed)) return `https://${trimmed}`;
  return `https://${trimmed.replace(/[^a-z0-9-]/gi, '').toLowerCase()}.com`;
}

export const WebLauncherWidget: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const {
    state,
    launchTarget,
    addWebsite,
    updateWebsite,
    removeWebsite,
    reorderWebsites,
    addWebCategory,
    toggleWebsiteCategory,
    updateObject,
    activeSpace,
    addObjectToActiveSpace,
  } = useAppState();

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [draggedSiteId, setDraggedSiteId] = useState<string | null>(null);

  const [ctxMenu, setCtxMenu] = useState<{ site: SavedWebsite; x: number; y: number } | null>(null);
  const [editingSite, setEditingSite] = useState<SavedWebsite | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editIconUrl, setEditIconUrl] = useState('');

  const selectedCat = obj.widgetConfig?.categoryId || 'all';
  const folderTitle = selectedCat === 'all' ? 'App Library' : selectedCat;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = state.savedWebsites;
    if (selectedCat !== 'all') {
      list = list.filter((w) => w.categories.includes(selectedCat));
    }
    if (q) {
      list = list.filter(
        (w) => w.title.toLowerCase().includes(q) || w.url.toLowerCase().includes(q)
      );
    }
    return list;
  }, [state.savedWebsites, query, selectedCat]);

  const savedByHostMap = useMemo(() => {
    const map = new Map<string, SavedWebsite>();
    for (const s of state.savedWebsites) {
      try {
        const u = new URL(s.url);
        map.set(`${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '')}`, s);
      } catch {
        map.set(s.title.toLowerCase(), s);
      }
    }
    return map;
  }, [state.savedWebsites]);

  const findExistingSaved = (url: string, title: string): SavedWebsite | undefined => {
    try {
      const u = new URL(url);
      const key = `${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '')}`;
      if (savedByHostMap.has(key)) return savedByHostMap.get(key);
    } catch {
      // ignore
    }
    return state.savedWebsites.find((s) => s.title.toLowerCase() === title.toLowerCase());
  };

  const catalogMatches = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    if (!q) return WEB_APP_CATALOG.slice(0, 18);
    return WEB_APP_CATALOG.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    ).slice(0, 24);
  }, [addSearch]);

  const customCandidate = useMemo(() => {
    const raw = addSearch.trim();
    if (!raw) return null;
    const url = normalizeWebAppUrl(raw);
    if (!url) return null;
    try {
      const u = new URL(url);
      const hostClean = u.hostname.replace(/^www\./, '');
      const title =
        /^[a-z0-9-]+$/i.test(raw)
          ? raw.charAt(0).toUpperCase() + raw.slice(1)
          : hostClean.split('.')[0].charAt(0).toUpperCase() + hostClean.split('.')[0].slice(1);
      return { title, url, host: hostClean };
    } catch {
      return null;
    }
  }, [addSearch]);

  const addCatalogOrCustomApp = (title: string, url: string, defaultCategory?: string) => {
    const existing = findExistingSaved(url, title);
    if (existing) {
      if (selectedCat !== 'all' && !existing.categories.includes(selectedCat)) {
        toggleWebsiteCategory(existing.id, selectedCat);
      }
      return;
    }
    const cats = new Set<string>();
    if (selectedCat !== 'all') cats.add(selectedCat);
    if (defaultCategory && state.webCategories.some((c) => c.id === defaultCategory)) {
      cats.add(defaultCategory);
    }
    addWebsite({
      title,
      url,
      categories: Array.from(cats),
    });
  };

  const handleAddCat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    addWebCategory(newCatName.trim());
    updateObject(activeSpace.id, obj.id, {
      widgetConfig: { ...obj.widgetConfig, categoryId: newCatName.trim() },
    });
    setNewCatName('');
    setAddingCat(false);
  };

  const handleReorderDrop = (targetSiteId: string) => {
    if (!draggedSiteId || draggedSiteId === targetSiteId) return;
    const ids = state.savedWebsites.map((s) => s.id);
    const fromIdx = ids.indexOf(draggedSiteId);
    const toIdx = ids.indexOf(targetSiteId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...ids];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    reorderWebsites(next);
    setDraggedSiteId(null);
  };

  return (
    <div className="ad-widget-card ad-launcher-widget ad-web-launcher ad-apple-folder">
      <div className="ad-apple-folder-head">
        <div className="ad-apple-folder-title-wrap">
          <span className="ad-apple-folder-title">{folderTitle}</span>
          <span className="ad-apple-folder-count">{filtered.length}</span>
        </div>
        <div className="ad-head-actions">
          <button
            type="button"
            className={`ad-apple-head-btn ${searchOpen ? 'active' : ''}`}
            onClick={() => {
              const next = !searchOpen;
              setSearchOpen(next);
              if (!next) setQuery('');
            }}
            title="Search folder"
            aria-label="Search App Library"
          >
            <Search size={13} />
          </button>
          <button
            type="button"
            className={`ad-apple-head-btn is-add ${addSheetOpen ? 'active' : ''}`}
            onClick={() => {
              setAddSheetOpen((v) => !v);
              setAddSearch('');
            }}
            title="Search & add apps or websites"
            aria-label="Add website or app"
          >
            {addSheetOpen ? <X size={13} /> : <Plus size={14} />}
          </button>
        </div>
      </div>

      {/* Frosted Category Switcher inside Apple Folder */}
      <div className="ad-web-cats-bar ad-apple-cats-bar">
        <button
          type="button"
          className={`ad-cat-pill ${selectedCat === 'all' ? 'active' : ''}`}
          onClick={() =>
            updateObject(activeSpace.id, obj.id, {
              widgetConfig: { ...obj.widgetConfig, categoryId: 'all' },
            })
          }
        >
          All
        </button>
        {state.webCategories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={`ad-cat-pill ${selectedCat === cat.id ? 'active' : ''}`}
            onClick={() =>
              updateObject(activeSpace.id, obj.id, {
                widgetConfig: { ...obj.widgetConfig, categoryId: cat.id },
              })
            }
          >
            {cat.name}
          </button>
        ))}
        <button
          type="button"
          className="ad-cat-pill add"
          onClick={() => setAddingCat((v) => !v)}
          title="Add folder category"
        >
          <Plus size={11} />
        </button>
      </div>

      {addingCat && (
        <form className="ad-inline-add-form" onSubmit={handleAddCat}>
          <input
            type="text"
            placeholder="New folder category..."
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            autoFocus
          />
          <button type="submit" className="ad-btn-primary">
            Add
          </button>
        </form>
      )}

      {searchOpen && !addSheetOpen && (
        <div className="ad-launcher-search ad-apple-search-bar">
          <Search size={13} opacity={0.65} />
          <input
            type="text"
            placeholder={`Search in ${folderTitle}...`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          {query && (
            <button type="button" className="ad-bm-clear-btn" onClick={() => setQuery('')}>
              <X size={12} />
            </button>
          )}
        </div>
      )}

      {addSheetOpen ? (
        <div
          className="ad-apple-add-sheet"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              setAddSheetOpen(false);
            }
          }}
        >
          <div className="ad-apple-add-search">
            <Search size={14} className="ad-bm-input-icon" />
            <input
              type="text"
              placeholder="Search apps to add (e.g. Notion, Figma, reddit.com)..."
              value={addSearch}
              onChange={(e) => setAddSearch(e.target.value)}
              autoFocus
            />
            {addSearch && (
              <button type="button" className="ad-bm-clear-btn" onClick={() => setAddSearch('')}>
                <X size={12} />
              </button>
            )}
          </div>

          <div className="ad-apple-add-results">
            {customCandidate &&
              !catalogMatches.some(
                (m) => m.title.toLowerCase() === customCandidate.title.toLowerCase()
              ) &&
              (() => {
                const existingCustom = findExistingSaved(customCandidate.url, customCandidate.title);
                const inCurr =
                  Boolean(existingCustom) &&
                  (selectedCat === 'all' || existingCustom!.categories.includes(selectedCat));
                return (
                  <div className="ad-apple-add-row is-custom">
                    <div className="ad-apple-add-icon">
                      <SmartIcon
                        kind="link"
                        title={customCandidate.title}
                        target={customCandidate.url}
                        size={28}
                      />
                    </div>
                    <div className="ad-apple-add-meta">
                      <span className="ad-apple-add-name">{customCandidate.title}</span>
                      <span className="ad-apple-add-url">{customCandidate.url}</span>
                    </div>
                    <button
                      type="button"
                      className={`ad-apple-add-action ${inCurr ? 'is-added' : ''}`}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        addCatalogOrCustomApp(customCandidate.title, customCandidate.url);
                        setAddSearch('');
                        setAddSheetOpen(false);
                      }}
                    >
                      {inCurr ? (
                        <>
                          <Check size={11} /> Added
                        </>
                      ) : (
                        <>
                          <Globe size={11} /> Add URL
                        </>
                      )}
                    </button>
                  </div>
                );
              })()}

            {catalogMatches.map((entry) => {
              const existing = findExistingSaved(entry.url, entry.title);
              const inCurrentCat =
                Boolean(existing) &&
                (selectedCat === 'all' || existing!.categories.includes(selectedCat));
              return (
                <div key={entry.url} className="ad-apple-add-row">
                  <div className="ad-apple-add-icon">
                    <SmartIcon
                      kind="link"
                      title={entry.title}
                      target={entry.url}
                      size={28}
                    />
                  </div>
                  <div className="ad-apple-add-meta">
                    <span className="ad-apple-add-name">{entry.title}</span>
                    <span className="ad-apple-add-url">
                      {entry.url.replace(/^https?:\/\/(?:www\.)?/, '').replace(/\/$/, '')}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`ad-apple-add-action ${inCurrentCat ? 'is-added' : ''}`}
                    onClick={() =>
                      addCatalogOrCustomApp(entry.title, entry.url, entry.defaultCategory)
                    }
                  >
                    {inCurrentCat ? (
                      <>
                        <Check size={11} /> Added
                      </>
                    ) : existing ? (
                      <>
                        <Plus size={11} /> Add to {selectedCat}
                      </>
                    ) : (
                      <>
                        <Plus size={11} /> Add
                      </>
                    )}
                  </button>
                </div>
              );
            })}

            {catalogMatches.length === 0 && !customCandidate && (
              <div className="ad-empty-hint">
                Type an app name or domain (like spotify.com) to add it.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="ad-apple-folder-well">
          <div className="ad-launcher-grid ad-apple-app-grid">
            {filtered.map((site) => (
              <LauncherTile
                key={site.id}
                noBackground
                item={{
                  id: site.id,
                  kind: 'link',
                  title: site.title,
                  target: site.url,
                  customIconUrl: site.customIconUrl,
                  brandColor: site.color,
                }}
                onOpen={() => launchTarget(site.url)}
                onDragStartTile={() => setDraggedSiteId(site.id)}
                onDropOnTile={(e) => {
                  e.stopPropagation();
                  handleReorderDrop(site.id);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setCtxMenu({ site, x: e.clientX, y: e.clientY });
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Right-click context menu on an App Library app icon (viewport portal) */}
      {ctxMenu && (
        <PortalContextMenu x={ctxMenu.x} y={ctxMenu.y} onClose={() => setCtxMenu(null)}>
          <div className="ad-ctx-title">{ctxMenu.site.title}</div>
          <button
            type="button"
            className="ad-ctx-btn"
            onClick={() => {
              setEditingSite(ctxMenu.site);
              setEditTitle(ctxMenu.site.title);
              setEditUrl(ctxMenu.site.url);
              setEditIconUrl(ctxMenu.site.customIconUrl || '');
              setCtxMenu(null);
            }}
          >
            <Pencil size={12} /> Edit shortcut
          </button>
          <button
            type="button"
            className="ad-ctx-btn"
            onClick={() => {
              addObjectToActiveSpace({
                kind: 'link',
                x: obj.x + 40,
                y: obj.y + 40,
                width: 108,
                height: 108,
                scale: 1,
                rotation: 0,
                opacity: 1,
                title: ctxMenu.site.title,
                target: ctxMenu.site.url,
                customIconUrl: ctxMenu.site.customIconUrl,
              });
              setCtxMenu(null);
            }}
          >
            <Plus size={12} /> Place on Space
          </button>
          <div className="ad-ctx-divider" />
          <div className="ad-ctx-sub">Categories</div>
          <div className="ad-ctx-cats">
            {state.webCategories.map((cat) => {
              const checked = ctxMenu.site.categories.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`ad-ctx-cat-row ${checked ? 'active' : ''}`}
                  onClick={() => {
                    toggleWebsiteCategory(ctxMenu.site.id, cat.id);
                    setCtxMenu((prev) =>
                      prev
                        ? {
                            ...prev,
                            site: {
                              ...prev.site,
                              categories: checked
                                ? prev.site.categories.filter((c) => c !== cat.id)
                                : [...prev.site.categories, cat.id],
                            },
                          }
                        : null
                    );
                  }}
                >
                  <span>{cat.name}</span>
                  {checked && <Check size={12} />}
                </button>
              );
            })}
          </div>
          <div className="ad-ctx-divider" />
          <button
            type="button"
            className="ad-ctx-btn danger"
            onClick={() => {
              removeWebsite(ctxMenu.site.id);
              setCtxMenu(null);
            }}
          >
            <Trash2 size={12} /> Remove
          </button>
        </PortalContextMenu>
      )}

      {/* Inline Edit Modal for App Library Icon */}
      {editingSite &&
        createPortal(
          <div
            className="ad-inline-edit-overlay is-portal"
            onClick={() => setEditingSite(null)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setEditingSite(null);
            }}
          >
            <form
              className="ad-inline-edit-card"
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                updateWebsite(editingSite.id, {
                  title: editTitle.trim() || editingSite.title,
                  url: editUrl.trim() || editingSite.url,
                  customIconUrl: editIconUrl.trim() || undefined,
                });
                setEditingSite(null);
              }}
            >
              <strong>Edit Website</strong>
              <input
                type="text"
                placeholder="Title"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                autoFocus
              />
              <input
                type="text"
                placeholder="URL"
                value={editUrl}
                onChange={(e) => setEditUrl(e.target.value)}
              />
              <input
                type="text"
                placeholder="Custom icon URL (optional)"
                value={editIconUrl}
                onChange={(e) => setEditIconUrl(e.target.value)}
              />
              <div className="ad-inspector-actions">
                <button type="button" className="ad-btn-ghost" onClick={() => setEditingSite(null)}>
                  Cancel
                </button>
                <button type="submit" className="ad-btn-primary">
                  Save
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
};

/* ---------------- 2. FILE LAUNCHER (THUMBNAILS, CORNER TYPE BADGE, TAG FILTER, COLLAPSED SEARCH) ---------------- */
type FileFilterTag = 'all' | 'pdf' | 'image' | 'music' | 'video' | 'doc';

function getFileTag(ext: string): Exclude<FileFilterTag, 'all'> {
  const e = ext.toLowerCase();
  if (e === '.pdf') return 'pdf';
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.bmp', '.avif'].includes(e)) return 'image';
  if (['.mp3', '.flac', '.wav', '.m4a', '.ogg', '.aac', '.opus'].includes(e)) return 'music';
  if (['.mp4', '.webm', '.mkv', '.mov', '.avi', '.m4v'].includes(e)) return 'video';
  return 'doc';
}

const FileThumbnailTile: React.FC<{
  file: StoredFileMeta;
  onOpen: () => void;
  onRemove: () => void;
}> = memo(({ file, onOpen, onRemove }) => {
  const resolvedUrl = useResolvedMediaUrl(file.uri);
  const tag = getFileTag(file.ext);
  const [thumb, setThumb] = useState<string>(() => {
    if (tag === 'pdf') return peekBookCacheSync(file.uri)?.coverDataUrl || '';
    if (tag === 'music') return peekAudioCacheSync(file.uri)?.coverDataUrl || '';
    return '';
  });

  useEffect(() => {
    let cancelled = false;
    if (thumb) return;
    if (tag === 'pdf') {
      inspectBookFile(file.uri, file.ext).then((info) => {
        if (!cancelled && info.coverDataUrl) setThumb(info.coverDataUrl);
      });
    } else if (tag === 'music') {
      extractAudioMetadata(file.uri).then((info) => {
        if (!cancelled && info.coverDataUrl) setThumb(info.coverDataUrl);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [file.uri, file.ext, tag, thumb]);

  const BadgeIcon =
    tag === 'pdf'
      ? FileText
      : tag === 'image'
      ? FileImage
      : tag === 'music'
      ? Music
      : tag === 'video'
      ? Film
      : FileText;

  return (
    <div
      className="ad-file-launcher-tile"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(
          'application/x-anywhere-item',
          JSON.stringify({ kind: 'file', title: file.name, target: file.uri })
        );
      }}
      onClick={onOpen}
      title={file.name}
    >
      <div className="ad-file-thumb-box">
        {tag === 'image' && resolvedUrl ? (
          <img src={resolvedUrl} alt={file.name} loading="lazy" decoding="async" />
        ) : tag === 'video' && resolvedUrl ? (
          <video src={`${resolvedUrl}#t=0.8`} preload="metadata" muted playsInline />
        ) : thumb ? (
          <img src={thumb} alt={file.name} loading="lazy" decoding="async" />
        ) : (
          <SmartIcon kind="file" title={file.name} target={file.name} size={28} />
        )}
        <span className={`ad-file-type-corner tag-${tag}`} title={tag.toUpperCase()}>
          <BadgeIcon size={10} />
        </span>
      </div>
      <span className="ad-launcher-tile-label">{file.name}</span>
      <button
        type="button"
        className="ad-tile-remove"
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        title="Remove"
      >
        <X size={10} />
      </button>
    </div>
  );
});

export const FileLauncherWidget: React.FC<{ obj: CanvasObject }> = () => {
  const { state, importBrowserFiles, removeLibraryFile, launchTarget } = useAppState();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<FileFilterTag>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.libraryFiles.filter((f) => {
      if (tagFilter !== 'all' && getFileTag(f.ext) !== tagFilter) return false;
      if (q && !f.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [state.libraryFiles, tagFilter, query]);

  const handleUpload = async () => {
    const picked = await pickBrowserFiles({ multiple: true });
    if (picked.length > 0) await importBrowserFiles(picked);
  };

  const FILTER_TAGS: Array<{ id: FileFilterTag; label: string; Icon: React.FC<any> }> = [
    { id: 'all', label: 'All', Icon: Layers },
    { id: 'pdf', label: 'PDF', Icon: FileText },
    { id: 'image', label: 'Images', Icon: FileImage },
    { id: 'music', label: 'Music', Icon: Music },
    { id: 'video', label: 'Video', Icon: Film },
  ];

  return (
    <div className="ad-widget-card ad-launcher-widget">
      <div className="ad-widget-head">
        <span className="ad-widget-title">File Launcher</span>
        <div className="ad-head-actions">
          <button
            type="button"
            className={`ad-icon-ghost-btn ${searchOpen ? 'active' : ''}`}
            onClick={() => setSearchOpen((v) => !v)}
            title="Search files"
          >
            <Search size={14} />
          </button>
          <button
            type="button"
            className="ad-icon-ghost-btn"
            onClick={handleUpload}
            title="Add files"
          >
            <FolderPlus size={14} />
          </button>
        </div>
      </div>

      {/* Type filter tag icons */}
      <div className="ad-file-tag-bar">
        {FILTER_TAGS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            className={`ad-file-tag-btn ${tagFilter === id ? 'active' : ''}`}
            onClick={() => setTagFilter(id)}
            title={label}
          >
            <Icon size={12} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {searchOpen && (
        <div className="ad-launcher-search">
          <Search size={13} opacity={0.6} />
          <input
            type="text"
            placeholder="Search files..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
        </div>
      )}

      <div className="ad-launcher-grid">
        {filtered.length === 0 ? (
          <div className="ad-empty-hint">Click folder+ to add PDFs, music, video, or images</div>
        ) : (
          filtered.map((file) => (
            <FileThumbnailTile
              key={file.id}
              file={file}
              onOpen={() => launchTarget(file.uri)}
              onRemove={() => removeLibraryFile(file.id)}
            />
          ))
        )}
      </div>
    </div>
  );
};

/* ---------------- 3. FOLDER PALETTE (APPLE APP FOLDER UI) ---------------- */
export const FolderPaletteWidget: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const {
    state,
    activeSpace,
    updateObject,
    launchTarget,
    importBrowserFiles,
    addObjectToActiveSpace,
  } = useAppState();
  const [dragOver, setDragOver] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [ctxMenu, setCtxMenu] = useState<{ entry: FolderPaletteEntry; x: number; y: number } | null>(null);

  const entries: FolderPaletteEntry[] = obj.widgetConfig?.entries ?? [];

  const saveEntries = (next: FolderPaletteEntry[]) => {
    updateObject(activeSpace.id, obj.id, {
      widgetConfig: { ...obj.widgetConfig, entries: next },
    });
  };

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (en) => en.title.toLowerCase().includes(q) || en.target.toLowerCase().includes(q)
    );
  }, [entries, query]);

  const addMatches = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    const existingTargets = new Set(entries.map((e) => e.target.toLowerCase()));
    const pool = [
      ...state.savedWebsites.map((s) => ({
        title: s.title,
        target: s.url,
        kind: 'link' as const,
        added: existingTargets.has(s.url.toLowerCase()),
      })),
      ...WEB_APP_CATALOG.filter(
        (c) => !state.savedWebsites.some((s) => s.url.toLowerCase() === c.url.toLowerCase())
      ).map((c) => ({
        title: c.title,
        target: c.url,
        kind: 'link' as const,
        added: existingTargets.has(c.url.toLowerCase()),
      })),
    ];
    if (!q) return pool.slice(0, 14);
    return pool
      .filter((p) => p.title.toLowerCase().includes(q) || p.target.toLowerCase().includes(q))
      .slice(0, 16);
  }, [addSearch, entries, state.savedWebsites]);

  const customUrlCandidate = useMemo(() => {
    const q = addSearch.trim();
    if (!q) return null;
    const normalized = normalizeWebAppUrl(q);
    if (!normalized) return null;
    try {
      const host = new URL(normalized).hostname.replace(/^www\./, '');
      const name = host.split('.')[0] || 'Site';
      return {
        title: name.charAt(0).toUpperCase() + name.slice(1),
        target: normalized,
      };
    } catch {
      return null;
    }
  }, [addSearch]);

  const addEntry = (item: { title: string; target: string; kind: 'link' | 'file' | 'app' }) => {
    if (entries.some((e) => e.target.toLowerCase() === item.target.toLowerCase())) return;
    saveEntries([
      {
        id: uid('fp'),
        kind: item.kind,
        title: item.title,
        target: item.target,
      },
      ...entries,
    ]);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);

    const json = e.dataTransfer.getData('application/x-anywhere-item');
    if (json) {
      try {
        const parsed = JSON.parse(json);
        if (parsed?.target) {
          const entry: FolderPaletteEntry = {
            id: uid('fp'),
            kind: parsed.kind || 'file',
            title: parsed.title || parsed.target,
            target: parsed.target,
            customIconUrl: parsed.customIconUrl,
            color: parsed.brandColor,
          };
          saveEntries([...entries, entry]);
        }
      } catch {
        // ignore
      }
      return;
    }

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const saved = await importBrowserFiles(Array.from(e.dataTransfer.files));
      const added: FolderPaletteEntry[] = saved.map((f) => ({
        id: uid('fp'),
        kind: 'file',
        title: f.name,
        target: f.uri,
      }));
      if (added.length > 0) saveEntries([...entries, ...added]);
    }
  };

  return (
    <div
      className={`ad-widget-card ad-launcher-widget ad-folder-palette ad-apple-folder ${
        dragOver ? 'is-drag-over' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      <div className="ad-apple-folder-head">
        <div className="ad-apple-folder-title-wrap">
          <span className="ad-apple-folder-title">{obj.title || 'Folder Palette'}</span>
          <span className="ad-apple-folder-count">{filteredEntries.length}</span>
        </div>
        <div className="ad-head-actions">
          <button
            type="button"
            className={`ad-apple-head-btn ${searchOpen ? 'active' : ''}`}
            onClick={() => {
              const next = !searchOpen;
              setSearchOpen(next);
              if (!next) setQuery('');
            }}
            title="Search folder"
            aria-label="Search Folder Palette"
          >
            <Search size={13} />
          </button>
          <button
            type="button"
            className={`ad-apple-head-btn is-add ${addSheetOpen ? 'active' : ''}`}
            onClick={() => {
              setAddSheetOpen((v) => !v);
              setAddSearch('');
            }}
            title="Add links or files to Folder Palette"
            aria-label="Add item to Folder Palette"
          >
            {addSheetOpen ? <X size={13} /> : <Plus size={14} />}
          </button>
        </div>
      </div>

      {searchOpen && !addSheetOpen && (
        <div className="ad-apple-search-bar">
          <Search size={12} opacity={0.6} />
          <input
            type="text"
            placeholder="Filter items in folder..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          {query && (
            <button type="button" className="ad-bm-clear-btn" onClick={() => setQuery('')}>
              <X size={11} />
            </button>
          )}
        </div>
      )}

      {addSheetOpen ? (
        <div className="ad-apple-add-sheet">
          <div className="ad-apple-add-search">
            <Search size={13} opacity={0.65} />
            <input
              type="text"
              placeholder="Search apps/sites or paste URL..."
              value={addSearch}
              onChange={(e) => setAddSearch(e.target.value)}
              autoFocus
            />
            <button
              type="button"
              className="ad-apple-add-action"
              onClick={async () => {
                const picked = await pickBrowserFiles({ multiple: true });
                if (picked.length > 0) {
                  const saved = await importBrowserFiles(picked);
                  const added: FolderPaletteEntry[] = saved.map((f) => ({
                    id: uid('fp'),
                    kind: 'file',
                    title: f.name,
                    target: f.uri,
                  }));
                  saveEntries([...added, ...entries]);
                  setAddSheetOpen(false);
                }
              }}
              title="Pick local files"
            >
              <Upload size={11} /> Files
            </button>
          </div>
          <div className="ad-apple-add-results">
            {customUrlCandidate &&
              !entries.some((e) => e.target.toLowerCase() === customUrlCandidate.target.toLowerCase()) && (
                <div className="ad-apple-add-row is-custom">
                  <div className="ad-apple-add-icon">
                    <SmartIcon
                      kind="link"
                      title={customUrlCandidate.title}
                      target={customUrlCandidate.target}
                      size={22}
                    />
                  </div>
                  <div className="ad-apple-add-meta">
                    <span className="ad-apple-add-name">{customUrlCandidate.title}</span>
                    <span className="ad-apple-add-url">{customUrlCandidate.target}</span>
                  </div>
                  <button
                    type="button"
                    className="ad-apple-add-action"
                    onClick={() => {
                      addEntry({
                        title: customUrlCandidate.title,
                        target: customUrlCandidate.target,
                        kind: 'link',
                      });
                      setAddSearch('');
                      setAddSheetOpen(false);
                    }}
                  >
                    <Globe size={11} /> Add URL
                  </button>
                </div>
              )}
            {addMatches.map((item) => (
              <div key={item.target} className="ad-apple-add-row">
                <div className="ad-apple-add-icon">
                  <SmartIcon kind="link" title={item.title} target={item.target} size={22} />
                </div>
                <div className="ad-apple-add-meta">
                  <span className="ad-apple-add-name">{item.title}</span>
                  <span className="ad-apple-add-url">{item.target}</span>
                </div>
                <button
                  type="button"
                  className={`ad-apple-add-action ${item.added ? 'is-added' : ''}`}
                  onClick={() => {
                    if (!item.added) {
                      addEntry(item);
                      setAddSheetOpen(false);
                    }
                  }}
                >
                  {item.added ? <Check size={11} /> : <Plus size={11} />}
                  {item.added ? 'Added' : 'Add'}
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="ad-apple-folder-well">
          <div className="ad-launcher-grid ad-apple-app-grid">
            {filteredEntries.length === 0 ? (
              <div className="ad-empty-hint">
                Drag &amp; drop apps, websites, or files here — or click + above
              </div>
            ) : (
              filteredEntries.map((entry) => (
                <LauncherTile
                  key={entry.id}
                  noBackground
                  item={{
                    id: entry.id,
                    kind: entry.kind === 'system-shortcut' ? 'link' : entry.kind,
                    title: entry.title,
                    target: entry.target,
                    customIconUrl: entry.customIconUrl,
                    brandColor: entry.color,
                  }}
                  onOpen={() => launchTarget(entry.target)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setCtxMenu({ entry, x: e.clientX, y: e.clientY });
                  }}
                />
              ))
            )}
          </div>
        </div>
      )}

      {ctxMenu && (
        <PortalContextMenu x={ctxMenu.x} y={ctxMenu.y} onClose={() => setCtxMenu(null)}>
          <div className="ad-ctx-title ad-truncate">{ctxMenu.entry.title}</div>
          <button
            type="button"
            className="ad-ctx-btn"
            onClick={() => {
              launchTarget(ctxMenu.entry.target);
              setCtxMenu(null);
            }}
          >
            <Globe size={12} /> Open
          </button>
          <button
            type="button"
            className="ad-ctx-btn"
            onClick={() => {
              addObjectToActiveSpace({
                kind: ctxMenu.entry.kind === 'file' ? 'file' : 'link',
                x: obj.x + 40,
                y: obj.y + 40,
                width: 110,
                height: 110,
                scale: 1,
                rotation: 0,
                opacity: 1,
                title: ctxMenu.entry.title,
                target: ctxMenu.entry.target,
                customIconUrl: ctxMenu.entry.customIconUrl,
              });
              setCtxMenu(null);
            }}
          >
            <Plus size={12} /> Place on Space
          </button>
          <div className="ad-ctx-divider" />
          <button
            type="button"
            className="ad-ctx-btn danger"
            onClick={() => {
              saveEntries(entries.filter((x) => x.id !== ctxMenu.entry.id));
              setCtxMenu(null);
            }}
          >
            <Trash2 size={12} /> Remove
          </button>
        </PortalContextMenu>
      )}
    </div>
  );
};
