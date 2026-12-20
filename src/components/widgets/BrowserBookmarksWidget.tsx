import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Folder,
  FolderPlus,
  Globe,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { BookmarkNode, CanvasObject } from '../../types/anywhere';
import { useAppState } from '../../state/AppStateContext';
import { uid } from '../../utils/fileUrl';
import { pickBrowserFiles } from '../../utils/webStorage';
import {
  countBookmarkStats,
  flattenBookmarks,
  getFolderPathNodes,
  getItemsAtFolderPath,
  mapNodesAtFolderPath,
  parseBookmarksContent,
} from '../../utils/bookmarkParser';
import {
  createChromeBookmarkNode,
  deleteChromeBookmarkNode,
  hasDirectChromeBookmarksApi,
  readLinkedLiveBookmarkFile,
  requestExtensionBookmarks,
  subscribeExtensionBookmarks,
  updateChromeBookmarkNode,
} from '../../utils/bookmarkSync';
import { SmartIcon } from '../SmartIcon';
import { PortalContextMenu } from '../PortalContextMenu';

type SyncSourceKind = 'none' | 'extension' | 'live-file' | 'manual';

const SolidFolderIcon: React.FC<{ size?: number }> = ({ size = 38 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M2.5 6.2C2.5 5 3.45 4 4.65 4H9.1c.6 0 1.18.28 1.55.76l1.05 1.34c.24.31.61.49 1 .49h6.65c1.2 0 2.15.96 2.15 2.15v8.86c0 1.32-1.08 2.4-2.4 2.4H4.9c-1.32 0-2.4-1.08-2.4-2.4V6.2z"
      fill="#D97706"
    />
    <path
      d="M2.5 8.6C2.5 7.72 3.22 7 4.1 7h15.8c.88 0 1.6.72 1.6 1.6v8.9c0 1.38-1.12 2.5-2.5 2.5H5c-1.38 0-2.5-1.12-2.5-2.5V8.6z"
      fill="#FBBF24"
    />
    <path
      d="M4.1 7h15.8c.88 0 1.6.72 1.6 1.6v1.1H2.5V8.6C2.5 7.72 3.22 7 4.1 7z"
      fill="#FCD34D"
      opacity="0.55"
    />
  </svg>
);

const BookmarkUrlTile: React.FC<{
  node: BookmarkNode;
  subtitle?: string;
  onOpen: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
}> = memo(({ node, subtitle, onOpen, onContextMenu }) => {
  const [tint, setTint] = useState('#3b82f6');
  const url = node.url || '';

  return (
    <div
      className="ad-launcher-tile is-plain-tile ad-bookmark-url-tile"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(
          'application/x-anywhere-item',
          JSON.stringify({
            kind: 'link',
            title: node.title,
            target: url,
            customIconUrl: node.iconDataUrl,
            brandColor: tint,
          })
        );
        e.dataTransfer.effectAllowed = 'copy';
      }}
      onClick={onOpen}
      onContextMenu={onContextMenu}
      title={`${node.title}\n${url}${subtitle ? `\nFolder: ${subtitle}` : ''}`}
    >
      <div className="ad-launcher-tile-icon">
        <SmartIcon
          kind="link"
          title={node.title}
          target={url}
          fallbackIconUrl={node.iconDataUrl}
          size={40}
          onColorResolved={setTint}
        />
      </div>
      <span className="ad-launcher-tile-label">{node.title}</span>
    </div>
  );
});

export const BrowserBookmarksWidget: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const { activeSpace, updateObject, addObjectToActiveSpace, launchTarget } = useAppState();
  const cfg = obj.widgetConfig || {};
  const roots: BookmarkNode[] = Array.isArray(cfg.roots) ? cfg.roots : [];
  const viewMode: 'grid' | 'table' = cfg.viewMode === 'table' ? 'table' : 'grid';

  const latestCfgRef = useRef(cfg);
  latestCfgRef.current = cfg;

  const folderPath: string[] = Array.isArray(cfg.folderPath) ? cfg.folderPath : [];
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [addingFolder, setAddingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [addingLink, setAddingLink] = useState(false);
  const [newLinkTitle, setNewLinkTitle] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');

  const widgetCardRef = useRef<HTMLDivElement | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{
    node: BookmarkNode;
    x: number;
    y: number;
  } | null>(null);
  const [editingNode, setEditingNode] = useState<BookmarkNode | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editIconUrl, setEditIconUrl] = useState('');
  const [deletingNode, setDeletingNode] = useState<BookmarkNode | null>(null);

  const openEditModal = (node: BookmarkNode) => {
    setEditingNode(node);
    setEditTitle(node.title);
    setEditUrl(node.url || '');
    setEditIconUrl(node.iconDataUrl || '');
    setCtxMenu(null);
  };

  const openContextMenuAt = (e: React.MouseEvent, node: BookmarkNode) => {
    e.preventDefault();
    e.stopPropagation();
    setCtxMenu({
      node,
      x: e.clientX,
      y: e.clientY,
    });
  };

  const patchCfg = (patch: Record<string, any>) => {
    const nextCfg = { ...latestCfgRef.current, ...patch };
    latestCfgRef.current = nextCfg;
    updateObject(activeSpace.id, obj.id, {
      widgetConfig: nextCfg,
    });
  };

  const setFolderPath = (updater: string[] | ((prev: string[]) => string[])) => {
    const curr: string[] = Array.isArray(latestCfgRef.current.folderPath)
      ? latestCfgRef.current.folderPath
      : [];
    const next = typeof updater === 'function' ? updater(curr) : updater;
    patchCfg({ folderPath: next });
  };

  // Preserve user-supplied custom bookmark icons across live Chrome bookmark tree refreshes
  const mergeLocalIcons = (incoming: BookmarkNode[], existing: BookmarkNode[]): BookmarkNode[] => {
    const iconById = new Map<string, string>();
    const walk = (list: BookmarkNode[]) => {
      for (const n of list) {
        if (n.iconDataUrl) iconById.set(n.id, n.iconDataUrl);
        if (n.children) walk(n.children);
      }
    };
    walk(existing);
    if (iconById.size === 0) return incoming;
    const apply = (list: BookmarkNode[]): BookmarkNode[] =>
      list.map((n) => ({
        ...n,
        ...(iconById.has(n.id) ? { iconDataUrl: iconById.get(n.id) } : {}),
        ...(n.children ? { children: apply(n.children) } : {}),
      }));
    return apply(incoming);
  };

  // Prune folderPath only if a folder in it genuinely no longer exists inside incoming roots
  const sanitizeFolderPath = (pathIds: string[], treeRoots: BookmarkNode[]): string[] => {
    if (!Array.isArray(pathIds) || pathIds.length === 0 || treeRoots.length === 0) return pathIds;
    const valid: string[] = [];
    let level = treeRoots;
    for (const id of pathIds) {
      const match = level.find((n) => n.type === 'folder' && n.id === id);
      if (!match) break;
      valid.push(id);
      level = match.children || [];
    }
    return valid;
  };

  // Silently sync live browser extension & linked bookmarks file on focus/load
  useEffect(() => {
    const unsub = subscribeExtensionBookmarks(
      (nodes, syncedAt) => {
        setSyncing(false);
        const existingRoots: BookmarkNode[] = Array.isArray(latestCfgRef.current.roots)
          ? latestCfgRef.current.roots
          : [];
        const currPath: string[] = Array.isArray(latestCfgRef.current.folderPath)
          ? latestCfgRef.current.folderPath
          : [];
        patchCfg({
          roots: mergeLocalIcons(nodes, existingRoots),
          folderPath: sanitizeFolderPath(currPath, nodes),
          syncSource: 'extension',
          lastSyncedAt: syncedAt,
        });
      },
      () => {}
    );

    requestExtensionBookmarks();

    const syncLiveFileSilently = async () => {
      const res = await readLinkedLiveBookmarkFile(latestCfgRef.current.linkedLastModified, false);
      if (res.status === 'synced' && res.changed && res.nodes) {
        const currPath: string[] = Array.isArray(latestCfgRef.current.folderPath)
          ? latestCfgRef.current.folderPath
          : [];
        patchCfg({
          roots: res.nodes,
          folderPath: sanitizeFolderPath(currPath, res.nodes),
          syncSource: 'live-file',
          linkedFileName: res.handleName,
          linkedLastModified: res.lastModified,
          lastSyncedAt: Date.now(),
        });
      }
    };

    void syncLiveFileSilently();

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'hidden') return;
      requestExtensionBookmarks();
      void syncLiveFileSilently();
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      unsub();
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [activeSpace.id, obj.id]);

  const setRoots = (nextRoots: BookmarkNode[], source?: SyncSourceKind) => {
    patchCfg({
      roots: nextRoots,
      ...(source ? { syncSource: source } : {}),
    });
  };

  const stats = useMemo(() => countBookmarkStats(roots), [roots]);
  const breadcrumbChain = useMemo(() => getFolderPathNodes(roots, folderPath), [roots, folderPath]);
  const currentItems = useMemo(() => {
    const raw = getItemsAtFolderPath(roots, folderPath);
    const folders = raw.filter((n) => n.type === 'folder');
    const links = raw.filter((n) => n.type === 'url');
    return [...folders, ...links];
  }, [roots, folderPath]);

  const searchMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return flattenBookmarks(roots)
      .filter(
        ({ node, folderPath: fp }) =>
          node.title.toLowerCase().includes(q) ||
          (node.url || '').toLowerCase().includes(q) ||
          fp.join(' / ').toLowerCase().includes(q)
      )
      .slice(0, 80);
  }, [roots, query]);

  const handleImportFiles = async (files: File[]) => {
    for (const file of files) {
      const text = await file.text();
      const parsed = parseBookmarksContent(text, file.name);
      if (parsed.length > 0) {
        patchCfg({
          roots: parsed,
          syncSource: 'manual',
          lastSyncedAt: Date.now(),
        });
        setFolderPath([]);
        return;
      }
    }
  };

  const handlePickBookmarksFile = async () => {
    const picked = await pickBrowserFiles({
      accept: '.html,.htm,.json,.url,Bookmarks,*/*',
      multiple: false,
    });
    if (picked.length > 0) {
      await handleImportFiles(picked);
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    requestExtensionBookmarks();

    const fileRes = await readLinkedLiveBookmarkFile(undefined, true);
    if (fileRes.status === 'synced' && fileRes.nodes) {
      patchCfg({
        roots: fileRes.nodes,
        syncSource: 'live-file',
        linkedFileName: fileRes.handleName,
        linkedLastModified: fileRes.lastModified,
        lastSyncedAt: Date.now(),
      });
      setSyncing(false);
      return;
    }

    window.setTimeout(() => {
      setSyncing(false);
    }, 350);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await handleImportFiles(Array.from(e.dataTransfer.files));
      return;
    }
    const textData = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (textData) {
      const parsed = parseBookmarksContent(textData);
      if (parsed.length > 0) {
        const next = mapNodesAtFolderPath(roots, folderPath, (items) => [...items, ...parsed]);
        setRoots(next);
      }
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newFolderName.trim();
    if (!title) return;
    setNewFolderName('');
    setAddingFolder(false);

    const parentId = folderPath.length > 0 ? folderPath[folderPath.length - 1] : null;
    const chromeNode = hasDirectChromeBookmarksApi()
      ? await createChromeBookmarkNode(parentId, { title })
      : null;

    const node: BookmarkNode = chromeNode || {
      id: uid('bmf'),
      type: 'folder',
      title,
      children: [],
      addedAt: Date.now(),
    };
    const latestRoots: BookmarkNode[] = Array.isArray(latestCfgRef.current.roots)
      ? latestCfgRef.current.roots
      : roots;
    const targetPath = chromeNode && !parentId && latestRoots[0]?.type === 'folder'
      ? [latestRoots[0].id]
      : folderPath;
    setRoots(mapNodesAtFolderPath(latestRoots, targetPath, (items) => [node, ...items]));
  };

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawUrl = newLinkUrl.trim();
    if (!rawUrl) return;
    const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    let title = newLinkTitle.trim();
    if (!title) {
      try {
        title = new URL(url).hostname.replace(/^www\./, '');
      } catch {
        title = url;
      }
    }
    setNewLinkTitle('');
    setNewLinkUrl('');
    setAddingLink(false);

    const parentId = folderPath.length > 0 ? folderPath[folderPath.length - 1] : null;
    const chromeNode = hasDirectChromeBookmarksApi()
      ? await createChromeBookmarkNode(parentId, { title, url })
      : null;

    const node: BookmarkNode = chromeNode || {
      id: uid('bm'),
      type: 'url',
      title,
      url,
      addedAt: Date.now(),
    };
    const latestRoots: BookmarkNode[] = Array.isArray(latestCfgRef.current.roots)
      ? latestCfgRef.current.roots
      : roots;
    const targetPath = chromeNode && !parentId && latestRoots[0]?.type === 'folder'
      ? [latestRoots[0].id]
      : folderPath;
    setRoots(mapNodesAtFolderPath(latestRoots, targetPath, (items) => [...items, node]));
  };

  const deleteNodeById = (targetId: string, isFolder = false) => {
    const prune = (list: BookmarkNode[]): BookmarkNode[] =>
      list
        .filter((n) => n.id !== targetId)
        .map((n) => (n.type === 'folder' && n.children ? { ...n, children: prune(n.children) } : n));
    const currPath: string[] = Array.isArray(latestCfgRef.current.folderPath)
      ? latestCfgRef.current.folderPath
      : [];
    const idx = currPath.indexOf(targetId);
    const nextPath = idx >= 0 ? currPath.slice(0, idx) : currPath;
    patchCfg({ roots: prune(roots), folderPath: nextPath });
    void deleteChromeBookmarkNode(targetId, isFolder);
  };

  const updateNodeById = (
    targetId: string,
    updater: (node: BookmarkNode) => BookmarkNode,
    chromePatch?: { title?: string; url?: string }
  ) => {
    const patch = (list: BookmarkNode[]): BookmarkNode[] =>
      list.map((n) => {
        if (n.id === targetId) return updater(n);
        if (n.type === 'folder' && n.children) return { ...n, children: patch(n.children) };
        return n;
      });
    setRoots(patch(roots));
    if (chromePatch) {
      void updateChromeBookmarkNode(targetId, chromePatch);
    }
  };

  const isSearching = query.trim().length > 0;
  const currentLocationLabel =
    breadcrumbChain.length > 0 ? breadcrumbChain[breadcrumbChain.length - 1].title : 'All Bookmarks';

  return (
    <div
      ref={widgetCardRef}
      className={`ad-widget-card ad-launcher-widget ad-bookmarks-widget ad-apple-folder ${
        dragOver ? 'is-drag-over' : ''
      }`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      <div className="ad-apple-folder-head">
        <div className="ad-apple-folder-title-wrap">
          <Bookmark size={14} style={{ flexShrink: 0, color: 'var(--accent)' }} />
          <span className="ad-apple-folder-title">
            {breadcrumbChain.length > 0
              ? breadcrumbChain[breadcrumbChain.length - 1].title
              : 'Browser Bookmarks'}
          </span>
          {stats.links > 0 && (
            <span className="ad-apple-folder-count" title={`${stats.links} sites · ${stats.folders} folders`}>
              {stats.links}
            </span>
          )}
        </div>
        <div className="ad-head-actions">
          <button
            type="button"
            className={`ad-apple-head-btn ${viewMode === 'table' ? 'active' : ''}`}
            onClick={() => patchCfg({ viewMode: viewMode === 'table' ? 'grid' : 'table' })}
            title={viewMode === 'table' ? 'Switch to grid view' : 'Switch to tabular view'}
            aria-label={viewMode === 'table' ? 'Switch to grid view' : 'Switch to tabular view'}
          >
            {viewMode === 'table' ? <LayoutGrid size={13} /> : <Table2 size={13} />}
          </button>
          <button
            type="button"
            className={`ad-apple-head-btn ${syncing ? 'active' : ''}`}
            onClick={handleSyncNow}
            title="Refresh bookmarks"
            aria-label="Refresh bookmarks"
          >
            <RefreshCw size={12} className={syncing ? 'ad-spin' : ''} />
          </button>
          <button
            type="button"
            className={`ad-apple-head-btn ${searchOpen ? 'active' : ''}`}
            onClick={() => {
              const next = !searchOpen;
              setSearchOpen(next);
              if (!next) setQuery('');
            }}
            title="Search bookmarks"
            aria-label="Search bookmarks"
          >
            <Search size={13} />
          </button>
          <button
            type="button"
            className={`ad-apple-head-btn ${addingFolder ? 'active' : ''}`}
            onClick={() => {
              setAddingFolder((v) => !v);
              setAddingLink(false);
            }}
            title="New bookmark folder"
            aria-label="New bookmark folder"
          >
            <FolderPlus size={13} />
          </button>
          <button
            type="button"
            className={`ad-apple-head-btn is-add ${addingLink ? 'active' : ''}`}
            onClick={() => {
              setAddingLink((v) => !v);
              setAddingFolder(false);
            }}
            title="Add bookmark website"
            aria-label="Add bookmark website"
          >
            {addingLink ? <X size={13} /> : <Plus size={14} />}
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="ad-apple-search-bar">
          <Search size={13} className="ad-bm-input-icon" />
          <input
            type="text"
            placeholder="Search folders & websites..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setQuery('');
                setSearchOpen(false);
              }
            }}
            autoFocus
          />
          {isSearching && (
            <span className="ad-bm-match-count">
              {searchMatches.length} {searchMatches.length === 1 ? 'match' : 'matches'}
            </span>
          )}
          <button
            type="button"
            className="ad-bm-clear-btn"
            onClick={() => {
              if (query) {
                setQuery('');
              } else {
                setSearchOpen(false);
              }
            }}
            title={query ? 'Clear search' : 'Close search'}
            aria-label={query ? 'Clear search' : 'Close search'}
          >
            <X size={12} />
          </button>
        </div>
      )}

      {addingFolder && (
        <form
          className="ad-bm-composer"
          onSubmit={handleCreateFolder}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              setAddingFolder(false);
            }
          }}
        >
          <div className="ad-bm-composer-head">
            <span className="ad-bm-composer-title">
              <FolderPlus size={13} />
              <span>New Folder</span>
              <span className="ad-bm-composer-target">in {currentLocationLabel}</span>
            </span>
            <button
              type="button"
              className="ad-bm-clear-btn"
              onClick={() => setAddingFolder(false)}
              aria-label="Close new folder"
            >
              <X size={12} />
            </button>
          </div>
          <div className="ad-bm-composer-row">
            <div className="ad-bm-field">
              <Folder size={13} className="ad-bm-input-icon" />
              <input
                type="text"
                placeholder="Folder name (e.g. Work, Dev, Reading)"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                autoFocus
                required
              />
            </div>
            <button type="submit" className="ad-btn-primary ad-bm-submit-btn">
              Create
            </button>
          </div>
        </form>
      )}

      {addingLink && (
        <form
          className="ad-bm-composer"
          onSubmit={handleCreateLink}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              setAddingLink(false);
            }
          }}
        >
          <div className="ad-bm-composer-head">
            <span className="ad-bm-composer-title">
              <Plus size={13} />
              <span>Add Website</span>
              <span className="ad-bm-composer-target">in {currentLocationLabel}</span>
            </span>
            <button
              type="button"
              className="ad-bm-clear-btn"
              onClick={() => setAddingLink(false)}
              aria-label="Close add website"
            >
              <X size={12} />
            </button>
          </div>
          <div className="ad-bm-composer-grid">
            <div className="ad-bm-field">
              <Globe size={13} className="ad-bm-input-icon" />
              <input
                type="text"
                placeholder="Website URL (https://...)"
                value={newLinkUrl}
                onChange={(e) => setNewLinkUrl(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div className="ad-bm-field">
              <Bookmark size={13} className="ad-bm-input-icon" />
              <input
                type="text"
                placeholder="Title (optional)"
                value={newLinkTitle}
                onChange={(e) => setNewLinkTitle(e.target.value)}
              />
            </div>
          </div>
          <div className="ad-bm-composer-actions">
            <button
              type="button"
              className="ad-btn-ghost ad-bm-cancel-btn"
              onClick={() => setAddingLink(false)}
            >
              Cancel
            </button>
            <button type="submit" className="ad-btn-primary ad-bm-submit-btn">
              Add Website
            </button>
          </div>
        </form>
      )}

      {/* Breadcrumbs when browsing folders */}
      {!isSearching && roots.length > 0 && (
        <div className="ad-bookmark-breadcrumbs ad-apple-cats-bar">
          {folderPath.length > 0 && (
            <button
              type="button"
              className="ad-icon-ghost-btn"
              onClick={() => setFolderPath((p) => p.slice(0, -1))}
              title="Back one folder"
            >
              <ChevronLeft size={14} />
            </button>
          )}
          <button
            type="button"
            className={`ad-cat-pill ${folderPath.length === 0 ? 'active' : ''}`}
            onClick={() => setFolderPath([])}
          >
            <Home size={11} /> All
          </button>
          {breadcrumbChain.map((folder, idx) => {
            const isLast = idx === breadcrumbChain.length - 1;
            return (
              <React.Fragment key={folder.id}>
                <ChevronRight size={12} className="ad-crumb-sep" />
                <button
                  type="button"
                  className={`ad-cat-pill ${isLast ? 'active' : ''}`}
                  onClick={() => setFolderPath(folderPath.slice(0, idx + 1))}
                >
                  {folder.title}
                </button>
              </React.Fragment>
            );
          })}
        </div>
      )}

      {/* Apple Folder Frosted Well for Bookmarks & Folders */}
      <div className="ad-apple-folder-well">
        {roots.length === 0 && !addingFolder && !addingLink ? (
          <div className="ad-bookmark-empty">
            <Bookmark size={24} opacity={0.45} />
            <strong>No Bookmarks Yet</strong>
            <span>Drop a bookmarks HTML/JSON file here, import a file, or add folders and sites above.</span>
            <div className="ad-bookmark-import-actions">
              <button type="button" className="ad-btn-ghost" onClick={handlePickBookmarksFile}>
                <Upload size={13} /> Import File
              </button>
            </div>
          </div>
        ) : isSearching ? (
          viewMode === 'table' ? (
            <div className="ad-bm-table-wrap">
              {searchMatches.length === 0 ? (
                <div className="ad-empty-hint">No bookmarks match &ldquo;{query}&rdquo;</div>
              ) : (
                <table className="ad-bm-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Folder</th>
                      <th>URL</th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {searchMatches.map(({ node, folderPath: fp }) => (
                      <tr
                        key={node.id}
                        onClick={() => node.url && launchTarget(node.url)}
                        onContextMenu={(e) => openContextMenuAt(e, node)}
                      >
                        <td>
                          <div className="ad-bm-table-name">
                            <SmartIcon
                              kind="link"
                              title={node.title}
                              target={node.url || ''}
                              fallbackIconUrl={node.iconDataUrl}
                              size={18}
                            />
                            <span className="ad-truncate">{node.title}</span>
                          </div>
                        </td>
                        <td className="ad-bm-table-muted">{fp.length ? fp.join(' / ') : 'Root'}</td>
                        <td className="ad-bm-table-url">{node.url || ''}</td>
                        <td>
                          <div className="ad-bm-row-actions">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditModal(node);
                              }}
                              title="Edit bookmark"
                            >
                              <Pencil size={12} />
                            </button>
                            <button
                              type="button"
                              className="danger"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeletingNode(node);
                              }}
                              title="Delete bookmark"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ) : (
            <div className="ad-launcher-grid ad-apple-app-grid">
              {searchMatches.length === 0 ? (
                <div className="ad-empty-hint">No bookmarks match &ldquo;{query}&rdquo;</div>
              ) : (
                searchMatches.map(({ node, folderPath: fp }) => (
                  <BookmarkUrlTile
                    key={node.id}
                    node={node}
                    subtitle={fp.join(' / ')}
                    onOpen={() => node.url && launchTarget(node.url)}
                    onContextMenu={(e) => openContextMenuAt(e, node)}
                  />
                ))
              )}
            </div>
          )
        ) : viewMode === 'table' ? (
          <div className="ad-bm-table-wrap">
            {currentItems.length === 0 ? (
              <div className="ad-empty-hint">This folder is empty</div>
            ) : (
              <table className="ad-bm-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Type</th>
                    <th>Details</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {currentItems.map((node) =>
                    node.type === 'folder' ? (
                      <tr
                        key={node.id}
                        data-dblclick-action="true"
                        className={selectedFolderId === node.id ? 'is-selected-row' : ''}
                        onClick={() => setSelectedFolderId(node.id)}
                        onDoubleClick={() => {
                          setSelectedFolderId(null);
                          setFolderPath((p) => [...p, node.id]);
                        }}
                        onContextMenu={(e) => {
                          setSelectedFolderId(node.id);
                          openContextMenuAt(e, node);
                        }}
                        title="Double-click to open folder"
                      >
                        <td>
                          <div className="ad-bm-table-name">
                            <SolidFolderIcon size={24} />
                            <span className="ad-truncate">{node.title}</span>
                          </div>
                        </td>
                        <td className="ad-bm-table-muted">Folder</td>
                        <td className="ad-bm-table-url">{node.children?.length || 0} items</td>
                        <td>
                          <div className="ad-bm-row-actions">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedFolderId(null);
                                setFolderPath((p) => [...p, node.id]);
                              }}
                              title="Open folder"
                            >
                              <ChevronRight size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditModal(node);
                              }}
                              title="Edit folder"
                            >
                              <Pencil size={12} />
                            </button>
                            <button
                              type="button"
                              className="danger"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeletingNode(node);
                              }}
                              title="Delete folder"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      <tr
                        key={node.id}
                        onClick={() => node.url && launchTarget(node.url)}
                        onContextMenu={(e) => openContextMenuAt(e, node)}
                        title={node.url || node.title}
                      >
                        <td>
                          <div className="ad-bm-table-name">
                            <SmartIcon
                              kind="link"
                              title={node.title}
                              target={node.url || ''}
                              fallbackIconUrl={node.iconDataUrl}
                              size={18}
                            />
                            <span className="ad-truncate">{node.title}</span>
                          </div>
                        </td>
                        <td className="ad-bm-table-muted">Bookmark</td>
                        <td className="ad-bm-table-url">{node.url || ''}</td>
                        <td>
                          <div className="ad-bm-row-actions">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (node.url) {
                                  addObjectToActiveSpace({
                                    kind: 'link',
                                    x: Math.round(activeSpace.camera?.x ? -activeSpace.camera.x + 260 : 260),
                                    y: Math.round(activeSpace.camera?.y ? -activeSpace.camera.y + 200 : 200),
                                    width: 112,
                                    height: 112,
                                    scale: 1,
                                    rotation: 0,
                                    opacity: 1,
                                    title: node.title,
                                    target: node.url,
                                    customIconUrl: node.iconDataUrl,
                                  });
                                }
                              }}
                              title="Pin to Space"
                            >
                              <Pin size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditModal(node);
                              }}
                              title="Edit bookmark"
                            >
                              <Pencil size={12} />
                            </button>
                            <button
                              type="button"
                              className="danger"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeletingNode(node);
                              }}
                              title="Delete bookmark"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          <div className="ad-launcher-grid ad-apple-app-grid">
            {currentItems.length === 0 ? (
              <div className="ad-empty-hint">This folder is empty</div>
            ) : (
              currentItems.map((node) =>
                node.type === 'folder' ? (
                  <button
                    key={node.id}
                    type="button"
                    data-dblclick-action="true"
                    className={`ad-launcher-tile is-plain-tile ad-bookmark-folder-tile ${
                      selectedFolderId === node.id ? 'is-selected-folder' : ''
                    }`}
                    onClick={() => setSelectedFolderId(node.id)}
                    onDoubleClick={() => {
                      setSelectedFolderId(null);
                      setFolderPath((p) => [...p, node.id]);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        setSelectedFolderId(null);
                        setFolderPath((p) => [...p, node.id]);
                      }
                    }}
                    onContextMenu={(e) => {
                      setSelectedFolderId(node.id);
                      openContextMenuAt(e, node);
                    }}
                    title={`${node.title} (${node.children?.length || 0} items) · Double-click to open`}
                  >
                    <div className="ad-launcher-tile-icon ad-bookmark-folder-icon">
                      <SolidFolderIcon size={46} />
                    </div>
                    <span className="ad-launcher-tile-label">{node.title}</span>
                    <span className="ad-bookmark-folder-count">{node.children?.length || 0}</span>
                  </button>
                ) : (
                  <BookmarkUrlTile
                    key={node.id}
                    node={node}
                    onOpen={() => node.url && launchTarget(node.url)}
                    onContextMenu={(e) => openContextMenuAt(e, node)}
                  />
                )
              )
            )}
          </div>
        )}
      </div>

      {/* Right-click Bookmark / Folder Context Menu (viewport portal) */}
      {ctxMenu && (
        <PortalContextMenu x={ctxMenu.x} y={ctxMenu.y} onClose={() => setCtxMenu(null)}>
          <div className="ad-ctx-title ad-truncate">{ctxMenu.node.title}</div>
          <div className="ad-ctx-divider" />
          {ctxMenu.node.type === 'url' && ctxMenu.node.url && (
            <>
              <button
                type="button"
                className="ad-ctx-btn"
                onClick={() => {
                  launchTarget(ctxMenu.node.url!);
                  setCtxMenu(null);
                }}
              >
                <ExternalLink size={13} /> Open Website
              </button>
              <button
                type="button"
                className="ad-ctx-btn"
                onClick={() => {
                  addObjectToActiveSpace({
                    kind: 'link',
                    x: Math.round(activeSpace.camera?.x ? -activeSpace.camera.x + 260 : 260),
                    y: Math.round(activeSpace.camera?.y ? -activeSpace.camera.y + 200 : 200),
                    width: 112,
                    height: 112,
                    scale: 1,
                    rotation: 0,
                    opacity: 1,
                    title: ctxMenu.node.title,
                    target: ctxMenu.node.url,
                    customIconUrl: ctxMenu.node.iconDataUrl,
                  });
                  setCtxMenu(null);
                }}
              >
                <Pin size={13} /> Pin to Space
              </button>
            </>
          )}
          {ctxMenu.node.type === 'folder' && (
            <button
              type="button"
              className="ad-ctx-btn"
              onClick={() => {
                setFolderPath((p) => [...p, ctxMenu.node.id]);
                setCtxMenu(null);
              }}
            >
              <Folder size={13} /> Open Folder
            </button>
          )}
          <button
            type="button"
            className="ad-ctx-btn"
            onClick={() => openEditModal(ctxMenu.node)}
          >
            <Pencil size={13} /> Edit {ctxMenu.node.type === 'folder' ? 'Folder' : 'Bookmark'}
          </button>
          <div className="ad-ctx-divider" />
          <button
            type="button"
            className="ad-ctx-btn danger"
            onClick={() => {
              setDeletingNode(ctxMenu.node);
              setCtxMenu(null);
            }}
          >
            <Trash2 size={13} /> Delete
          </button>
        </PortalContextMenu>
      )}

      {/* Clean Edit Modal (Folder or Bookmark) */}
      {editingNode &&
        createPortal(
          <div className="ad-bm-modal-overlay is-portal" onClick={() => setEditingNode(null)}>
          <form
            className="ad-bm-modal"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setEditingNode(null);
              }
            }}
            onSubmit={(e) => {
              e.preventDefault();
              const nextTitle = editTitle.trim();
              if (!nextTitle) return;
              if (editingNode.type === 'folder') {
                updateNodeById(editingNode.id, (n) => ({ ...n, title: nextTitle }), {
                  title: nextTitle,
                });
              } else {
                const rawUrl = editUrl.trim();
                const nextUrl = rawUrl
                  ? /^https?:\/\//i.test(rawUrl)
                    ? rawUrl
                    : `https://${rawUrl}`
                  : editingNode.url;
                updateNodeById(
                  editingNode.id,
                  (n) => ({
                    ...n,
                    title: nextTitle,
                    url: nextUrl,
                    iconDataUrl: editIconUrl.trim() || undefined,
                  }),
                  { title: nextTitle, url: nextUrl }
                );
              }
              setEditingNode(null);
            }}
          >
            <div className="ad-bm-modal-head">
              <div className="ad-bm-modal-title-wrap">
                {editingNode.type === 'folder' ? <SolidFolderIcon size={20} /> : <Pencil size={14} />}
                <h4>Edit {editingNode.type === 'folder' ? 'Folder' : 'Bookmark'}</h4>
              </div>
              <button
                type="button"
                className="ad-bm-clear-btn"
                onClick={() => setEditingNode(null)}
                aria-label="Close edit dialog"
              >
                <X size={14} />
              </button>
            </div>

            <div className="ad-bm-modal-fields">
              <label className="ad-bm-modal-label">
                <span>{editingNode.type === 'folder' ? 'Folder Name' : 'Title'}</span>
                <div className="ad-bm-field">
                  {editingNode.type === 'folder' ? (
                    <Folder size={13} className="ad-bm-input-icon" />
                  ) : (
                    <Bookmark size={13} className="ad-bm-input-icon" />
                  )}
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder={editingNode.type === 'folder' ? 'Folder name...' : 'Bookmark title...'}
                    required
                    autoFocus
                  />
                </div>
              </label>

              {editingNode.type === 'url' && (
                <>
                  <label className="ad-bm-modal-label">
                    <span>Website URL</span>
                    <div className="ad-bm-field">
                      <Globe size={13} className="ad-bm-input-icon" />
                      <input
                        type="text"
                        value={editUrl}
                        onChange={(e) => setEditUrl(e.target.value)}
                        placeholder="https://example.com"
                        required
                      />
                    </div>
                  </label>
                  <label className="ad-bm-modal-label">
                    <span>Custom Icon URL (optional)</span>
                    <div className="ad-bm-field">
                      <ImageIcon size={13} className="ad-bm-input-icon" />
                      <input
                        type="text"
                        value={editIconUrl}
                        onChange={(e) => setEditIconUrl(e.target.value)}
                        placeholder="https://..."
                      />
                    </div>
                  </label>
                </>
              )}
            </div>

            <div className="ad-bm-composer-actions">
              <button
                type="button"
                className="ad-btn-ghost ad-bm-cancel-btn"
                onClick={() => setEditingNode(null)}
              >
                Cancel
              </button>
              <button type="submit" className="ad-btn-primary ad-bm-submit-btn">
                Save Changes
              </button>
            </div>
          </form>
        </div>,
          document.body
        )}

      {/* Delete Confirmation Modal */}
      {deletingNode &&
        createPortal(
          <div
            className="ad-bm-modal-overlay is-portal"
            onClick={() => setDeletingNode(null)}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="ad-bm-delete-title"
          >
            <div
              className="ad-bm-modal ad-bm-confirm-modal"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setDeletingNode(null);
                }
              }}
            >
              <div className="ad-bm-modal-head">
                <div className="ad-bm-modal-title-wrap">
                  <span className="ad-confirm-warn-icon ad-bm-warn-badge">
                    <AlertTriangle size={16} />
                  </span>
                  <h4 id="ad-bm-delete-title">
                    Delete {deletingNode.type === 'folder' ? 'Folder' : 'Bookmark'}?
                  </h4>
                </div>
                <button
                  type="button"
                  className="ad-bm-clear-btn"
                  onClick={() => setDeletingNode(null)}
                  aria-label="Cancel deletion"
                >
                  <X size={14} />
                </button>
              </div>
              <p className="ad-bm-confirm-msg">
                Are you sure you want to delete{' '}
                <strong>&ldquo;{deletingNode.title}&rdquo;</strong>
                {deletingNode.type === 'folder' &&
                deletingNode.children &&
                deletingNode.children.length > 0
                  ? ` and its ${deletingNode.children.length} item(s)`
                  : ''}
                ? This action cannot be undone.
              </p>
              <div className="ad-bm-composer-actions">
                <button
                  type="button"
                  className="ad-btn-ghost ad-bm-cancel-btn"
                  onClick={() => setDeletingNode(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="ad-btn-danger ad-bm-submit-btn"
                  onClick={() => {
                    deleteNodeById(deletingNode.id, deletingNode.type === 'folder');
                    setDeletingNode(null);
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
