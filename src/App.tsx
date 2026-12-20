import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Armchair,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Command,
  DoorOpen,
  Eye,
  EyeOff,
  LayoutGrid,
  Moon,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Puzzle,
  Search,
  Settings,
  Smile,
  Sun,
  Trash2,
} from 'lucide-react';
import { AppStateProvider, useAppState } from './state/AppStateContext';
import { SpaceCanvas } from './components/SpaceCanvas';
import { ROOM_PLUGIN_CATALOG } from './data/roomPlugins';
import { getRoomPluginIcon } from './components/PluginRoomView';

const PluginRoomView = lazy(() =>
  import('./components/PluginRoomView').then((m) => ({ default: m.PluginRoomView }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const CreateSpaceModal = lazy(() =>
  import('./components/CreateSpaceModal').then((m) => ({ default: m.CreateSpaceModal }))
);
const PluginsPage = lazy(() =>
  import('./components/NavigationPages').then((m) => ({ default: m.PluginsPage }))
);
const SettingsPage = lazy(() =>
  import('./components/NavigationPages').then((m) => ({ default: m.SettingsPage }))
);
const SpacesDashboardView = lazy(() =>
  import('./components/SpacesDashboardView').then((m) => ({ default: m.SpacesDashboardView }))
);

const QUICK_SPACE_EMOJIS = ['🚪', '✨', '🎨', '📚', '🎧', '🚀', '🌿', '🧠', '💼', '🏠', '📝', '⚡'];

const AppShell: React.FC = () => {
  const {
    state,
    activeSpace,
    detectedRoomExtensions,
    setDestination,
    setActiveRoom,
    setActiveSpace,
    updateSpace,
    togglePinSpace,
    deleteSpace,
    setThemeMode,
    toggleSidebar,
    commandPaletteOpen,
    setCommandPaletteOpen,
  } = useAppState();

  const [createSpaceOpen, setCreateSpaceOpen] = useState(false);
  const [editingSpaceId, setEditingSpaceId] = useState<string | null>(null);
  const [editingSpaceTitle, setEditingSpaceTitle] = useState('');
  const [emojiPickerSpaceId, setEmojiPickerSpaceId] = useState<string | null>(null);
  const [emojiSearch, setEmojiSearch] = useState('');
  const [rawEmojiMap, setRawEmojiMap] = useState<Record<string, any> | null>(null);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [sidebarPeeked, setSidebarPeeked] = useState(false);
  const [spacesDropdownOpen, setSpacesDropdownOpen] = useState(true);
  const [roomsDropdownOpen, setRoomsDropdownOpen] = useState(true);
  const [spaceCtxMenu, setSpaceCtxMenu] = useState<{
    space: (typeof state.spaces)[number];
    x: number;
    y: number;
  } | null>(null);
  const [confirmDeleteSidebarSpace, setConfirmDeleteSidebarSpace] = useState<
    (typeof state.spaces)[number] | null
  >(null);

  useEffect(() => {
    if (!emojiPickerSpaceId || rawEmojiMap) return;
    let active = true;
    void import('unicode-emoji-json').then((mod) => {
      if (active) setRawEmojiMap((mod.default || mod) as Record<string, any>);
    });
    return () => {
      active = false;
    };
  }, [emojiPickerSpaceId, rawEmojiMap]);

  const handleToggleSidebarHidden = () => {
    if (!sidebarHidden) {
      if (!state.sidebarCollapsed) {
        toggleSidebar();
      }
      setSidebarPeeked(false);
      setSidebarHidden(true);
    } else {
      setSidebarHidden(false);
      setSidebarPeeked(false);
    }
  };

  const emojiCatalog = useMemo(() => {
    if (!rawEmojiMap) return [];
    const entries = Object.entries(rawEmojiMap).map(([char, info]) => ({
      char,
      name: String(info?.name || ''),
    }));
    const q = emojiSearch.trim().toLowerCase();
    if (!q) return entries.slice(0, 72);
    return entries.filter((e) => e.name.toLowerCase().includes(q)).slice(0, 72);
  }, [emojiSearch, rawEmojiMap]);

  // In-app Ctrl+K shortcut for centered Search Anything command palette
  // (Leave Ctrl+K to Excalidraw for Add/Edit Link when Draw mode is active)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        const isDrawActive = Boolean(document.querySelector('.ad-space-viewport.mode-draw'));
        if (isDrawActive) return;
        e.preventDefault();
        setCommandPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setCommandPaletteOpen]);

  useEffect(() => {
    if (!emojiPickerSpaceId) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest('.ad-space-emoji-popover') && !t.closest('.ad-space-emoji-btn')) {
        setEmojiPickerSpaceId(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [emojiPickerSpaceId]);

  useEffect(() => {
    if (!spaceCtxMenu) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest('.ad-space-ctx-menu')) setSpaceCtxMenu(null);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [spaceCtxMenu]);

  const commitSpaceRename = (spaceId: string) => {
    const trimmed = editingSpaceTitle.trim();
    if (trimmed) {
      updateSpace(spaceId, (s) => ({ ...s, name: trimmed }));
    }
    setEditingSpaceId(null);
  };

  const renderMainContent = () => {
    switch (state.activeDestination) {
      case 'spaces':
        return <SpaceCanvas />;
      case 'spaces-dashboard':
        return <SpacesDashboardView onOpenCreateSpace={() => setCreateSpaceOpen(true)} />;
      case 'rooms':
        return <PluginRoomView />;
      case 'settings':
        return <SettingsPage />;
      case 'plugins':
        return <PluginsPage />;
      default:
        return <SpaceCanvas />;
    }
  };

  return (
    <div className={`ad-app-root theme-${state.themeMode}`}>
      <div className="ad-shell-body">
        {sidebarHidden && !sidebarPeeked && (
          <div
            className="ad-sidebar-hover-zone"
            onMouseEnter={() => setSidebarPeeked(true)}
            aria-hidden="true"
          />
        )}
        {/* Sidebar: Brand + Collapse Arrow, Top Search, Spaces (with title & emoji edit), Rooms, Light/Dark, Eye hide & Settings at bottom */}
        <aside
          className={`ad-sidebar ${state.sidebarCollapsed || sidebarHidden ? 'is-collapsed' : ''} ${
            sidebarHidden ? 'is-auto-hidden' : ''
          } ${sidebarHidden && sidebarPeeked ? 'is-peeked' : ''}`}
          onMouseEnter={() => {
            if (sidebarHidden) setSidebarPeeked(true);
          }}
          onMouseLeave={() => {
            if (sidebarHidden) setSidebarPeeked(false);
          }}
        >
          {/* Brand Header + Collapse/Expand */}
          <div className="ad-sidebar-brand-row">
            {state.sidebarCollapsed || sidebarHidden ? (
              <button
                type="button"
                className="ad-collapsed-expand-brand"
                onClick={() => {
                  if (sidebarHidden) {
                    setSidebarHidden(false);
                    setSidebarPeeked(false);
                  }
                  if (state.sidebarCollapsed) {
                    toggleSidebar();
                  }
                }}
                title="Expand sidebar"
                aria-label="Expand sidebar"
              >
                <span className="ad-brand-door-icon">
                  <DoorOpen size={19} />
                </span>
                <span className="ad-brand-expand-icon">
                  <ChevronRight size={19} />
                </span>
              </button>
            ) : (
              <>
                <div className="ad-brand-mark" title="Anywhere Door">
                  <DoorOpen size={18} />
                  <span>Anywhere Door</span>
                </div>
                <button
                  type="button"
                  className="ad-icon-ghost-btn ad-sidebar-collapse-btn"
                  onClick={toggleSidebar}
                  title="Collapse sidebar"
                  aria-label="Collapse sidebar"
                >
                  <ChevronLeft size={15} />
                </button>
              </>
            )}
          </div>

          {/* Search bar in expanded sidebar, compact icon when collapsed */}
          <button
            type="button"
            className={`ad-sidebar-search-btn ${state.sidebarCollapsed ? 'is-compact' : ''}`}
            onClick={() => setCommandPaletteOpen(true)}
            title="Search Anything (Ctrl+K)"
            aria-label="Search Anything (Ctrl+K)"
          >
            <Search size={15} />
            {!state.sidebarCollapsed && (
              <>
                <span>Search...</span>
                <kbd className="ad-kbd">
                  <Command size={10} />K
                </kbd>
              </>
            )}
          </button>

          {/* Spaces Section (Top) */}
          <div className="ad-sidebar-spaces ad-sidebar-spaces-top">
            {state.sidebarCollapsed ? (
              <div className="ad-sidebar-spaces-collapsed-head">
                <button
                  type="button"
                  className={`ad-nav-item ad-sidebar-spaces-collapsed-btn ${
                    state.activeDestination === 'spaces-dashboard' ? 'active' : ''
                  }`}
                  onClick={() => setDestination('spaces-dashboard')}
                  title="All Spaces Dashboard"
                  aria-label="All Spaces Dashboard"
                >
                  <LayoutGrid size={16} />
                </button>
                <button
                  type="button"
                  className={`ad-sidebar-spaces-chevron-btn is-collapsed ${
                    spacesDropdownOpen ? 'is-open' : ''
                  }`}
                  onClick={() => setSpacesDropdownOpen((v) => !v)}
                  title={spacesDropdownOpen ? 'Collapse Spaces list' : 'Expand Spaces list'}
                  aria-label="Toggle Spaces dropdown"
                  aria-expanded={spacesDropdownOpen}
                >
                  <ChevronDown size={11} />
                </button>
              </div>
            ) : (
              <div className="ad-sidebar-section-head">
                <div className="ad-sidebar-spaces-head-group">
                  <button
                    type="button"
                    className={`ad-sidebar-spaces-head-btn ${
                      state.activeDestination === 'spaces-dashboard' ? 'active' : ''
                    }`}
                    onClick={() => setDestination('spaces-dashboard')}
                    title="Open All Spaces Dashboard"
                  >
                    <LayoutGrid size={13} />
                    <span>SPACES</span>
                  </button>
                  <button
                    type="button"
                    className={`ad-sidebar-spaces-chevron-btn ${
                      spacesDropdownOpen ? 'is-open' : ''
                    }`}
                    onClick={() => setSpacesDropdownOpen((v) => !v)}
                    title={spacesDropdownOpen ? 'Collapse Spaces list' : 'Expand Spaces list'}
                    aria-label="Toggle Spaces dropdown"
                    aria-expanded={spacesDropdownOpen}
                  >
                    <ChevronDown size={12} />
                  </button>
                </div>
                <button
                  type="button"
                  className="ad-icon-ghost-btn"
                  onClick={() => setCreateSpaceOpen(true)}
                  title="New Space"
                >
                  <Plus size={13} />
                </button>
              </div>
            )}
            {spacesDropdownOpen && (
              <div className="ad-sidebar-space-list">
              {state.spaces.map((sp) => {
                const isActive = state.activeDestination === 'spaces' && activeSpace.id === sp.id;
                const isEditingTitle = editingSpaceId === sp.id;
                return (
                  <div key={sp.id} className="ad-space-row-wrap">
                    <div
                      className={`ad-nav-item ad-space-nav-item ${isActive ? 'active' : ''} ${
                        sp.pinned ? 'is-pinned' : ''
                      }`}
                      onClick={() => {
                        if (!isEditingTitle) setActiveSpace(sp.id);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setEmojiPickerSpaceId(null);
                        setSpaceCtxMenu({ space: sp, x: e.clientX, y: e.clientY });
                      }}
                      title={`${sp.name}${sp.pinned ? ' · Pinned' : ''} (Right-click for options)`}
                    >
                      {state.sidebarCollapsed ? (
                        <span className="ad-space-emoji" aria-hidden="true">{sp.icon}</span>
                      ) : (
                        <button
                          type="button"
                          className="ad-space-emoji-btn"
                          title="Change Space emoji icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEmojiSearch('');
                            setEmojiPickerSpaceId((curr) => (curr === sp.id ? null : sp.id));
                          }}
                        >
                          <span className="ad-space-emoji">{sp.icon}</span>
                        </button>
                      )}

                      {!state.sidebarCollapsed && (
                        <>
                          {isEditingTitle ? (
                            <input
                              type="text"
                              className="ad-space-inline-rename"
                              value={editingSpaceTitle}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => setEditingSpaceTitle(e.target.value)}
                              onBlur={() => commitSpaceRename(sp.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitSpaceRename(sp.id);
                                else if (e.key === 'Escape') setEditingSpaceId(null);
                              }}
                              autoFocus
                            />
                          ) : (
                            <span
                              className="ad-truncate ad-space-name-span"
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                setEditingSpaceId(sp.id);
                                setEditingSpaceTitle(sp.name);
                              }}
                            >
                              {sp.name}
                            </span>
                          )}

                          {sp.pinned && (
                            <Pin
                              size={10}
                              className="ad-space-pin-indicator"
                              aria-label="Pinned"
                            />
                          )}
                          <button
                            type="button"
                            className="ad-space-edit-btn"
                            title="Edit Space title"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingSpaceId(sp.id);
                              setEditingSpaceTitle(sp.name);
                            }}
                          >
                            <Pencil size={11} />
                          </button>
                        </>
                      )}
                    </div>

                    {emojiPickerSpaceId === sp.id && (
                      <div className="ad-space-emoji-popover" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="text"
                          className="ad-space-emoji-search"
                          placeholder="Search emoji..."
                          value={emojiSearch}
                          onChange={(e) => setEmojiSearch(e.target.value)}
                          autoFocus
                        />
                        {!emojiSearch && (
                          <div className="ad-space-emoji-quick">
                            {QUICK_SPACE_EMOJIS.map((em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() => {
                                  updateSpace(sp.id, (s) => ({ ...s, icon: em }));
                                  setEmojiPickerSpaceId(null);
                                }}
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                        )}
                        <div className="ad-space-emoji-grid">
                          {emojiCatalog.map((item) => (
                            <button
                              key={item.char}
                              type="button"
                              title={item.name}
                              onClick={() => {
                                updateSpace(sp.id, (s) => ({ ...s, icon: item.char }));
                                setEmojiPickerSpaceId(null);
                              }}
                            >
                              {item.char}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              </div>
            )}
          </div>

          {/* Rooms Section (populated dynamically from installed Room Plugins) */}
          <div className="ad-sidebar-rooms">
            {state.sidebarCollapsed ? (
              <div className="ad-sidebar-spaces-collapsed-head">
                <button
                  type="button"
                  className={`ad-nav-item ad-sidebar-spaces-collapsed-btn ${
                    state.activeDestination === 'rooms' ? 'active' : ''
                  }`}
                  onClick={() => setRoomsDropdownOpen((v) => !v)}
                  title={roomsDropdownOpen ? 'Collapse Rooms list' : 'Expand Rooms list'}
                  aria-label="Toggle Rooms dropdown"
                  aria-expanded={roomsDropdownOpen}
                >
                  <Armchair size={16} />
                </button>
                <button
                  type="button"
                  className={`ad-sidebar-spaces-chevron-btn is-collapsed ${
                    roomsDropdownOpen ? 'is-open' : ''
                  }`}
                  onClick={() => setRoomsDropdownOpen((v) => !v)}
                  title={roomsDropdownOpen ? 'Collapse Rooms list' : 'Expand Rooms list'}
                  aria-label="Toggle Rooms dropdown"
                  aria-expanded={roomsDropdownOpen}
                >
                  <ChevronDown size={11} />
                </button>
              </div>
            ) : (
              <div className="ad-sidebar-section-head">
                <div className="ad-sidebar-spaces-head-group">
                  <button
                    type="button"
                    className={`ad-sidebar-spaces-head-btn ${
                      state.activeDestination === 'rooms' ? 'active' : ''
                    }`}
                    onClick={() => setRoomsDropdownOpen((v) => !v)}
                    title={roomsDropdownOpen ? 'Collapse Rooms list' : 'Expand Rooms list'}
                    aria-expanded={roomsDropdownOpen}
                  >
                    <Armchair size={13} />
                    <span>ROOMS</span>
                  </button>
                  <button
                    type="button"
                    className={`ad-sidebar-spaces-chevron-btn ${
                      roomsDropdownOpen ? 'is-open' : ''
                    }`}
                    onClick={() => setRoomsDropdownOpen((v) => !v)}
                    title={roomsDropdownOpen ? 'Collapse Rooms list' : 'Expand Rooms list'}
                    aria-label="Toggle Rooms dropdown"
                    aria-expanded={roomsDropdownOpen}
                  >
                    <ChevronDown size={12} />
                  </button>
                </div>
                <button
                  type="button"
                  className="ad-icon-ghost-btn"
                  onClick={() => setDestination('plugins')}
                  title="Install or manage Room plugins"
                  aria-label="Install or manage Room plugins"
                >
                  <Plus size={13} />
                </button>
              </div>
            )}
            {roomsDropdownOpen && (
            <div className="ad-sidebar-nav">
              {(() => {
                const activeRoomPlugins = ROOM_PLUGIN_CATALOG.filter((p) => {
                  const isInstalled = Boolean(detectedRoomExtensions[p.id]?.installed);
                  const showInRooms = state.roomPluginPrefs?.[p.id]?.showInRooms ?? true;
                  return isInstalled && showInRooms;
                });

                if (activeRoomPlugins.length === 0) {
                  return state.sidebarCollapsed ? (
                    <button
                      type="button"
                      className={`ad-nav-item ${
                        state.activeDestination === 'plugins' ? 'active' : ''
                      }`}
                      onClick={() => setDestination('plugins')}
                      title="Install Room Plugins"
                      aria-label="Install Room Plugins"
                    >
                      <Puzzle size={16} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ad-sidebar-rooms-empty-btn"
                      onClick={() => setDestination('plugins')}
                      title="Open Plugins to install Room extensions"
                    >
                      <Puzzle size={14} />
                      <span>Browse Room Plugins</span>
                    </button>
                  );
                }

                return activeRoomPlugins.map((plugin) => {
                  const Icon = getRoomPluginIcon(plugin.iconKey);
                  return (
                    <button
                      key={plugin.id}
                      type="button"
                      className={`ad-nav-item ${
                        state.activeDestination === 'rooms' && state.activeRoom === plugin.id
                          ? 'active'
                          : ''
                      }`}
                      onClick={() => setActiveRoom(plugin.id)}
                      title={plugin.name}
                    >
                      <Icon size={17} />
                      {!state.sidebarCollapsed && <span>{plugin.name}</span>}
                    </button>
                  );
                });
              })()}
            </div>
            )}
          </div>

          {/* Bottom: Hide/Peek Eye toggle, Light/Dark toggle, Settings, Plugins */}
          <div className="ad-sidebar-footer">
            <button
              type="button"
              className={`ad-nav-item ${sidebarHidden ? 'active' : ''}`}
              onClick={handleToggleSidebarHidden}
              title={
                sidebarHidden
                  ? 'Show collapsed sidebar permanently'
                  : 'Hide collapsed sidebar (hover left edge to show)'
              }
              aria-label={
                sidebarHidden ? 'Show collapsed sidebar permanently' : 'Hide collapsed sidebar'
              }
              aria-pressed={sidebarHidden}
            >
              {sidebarHidden ? <EyeOff size={17} /> : <Eye size={17} />}
              {!state.sidebarCollapsed && !sidebarHidden && <span>Hide sidebar</span>}
            </button>
            <button
              type="button"
              className="ad-nav-item"
              onClick={() => setThemeMode(state.themeMode === 'dark' ? 'light' : 'dark')}
              title={state.themeMode === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
            >
              {state.themeMode === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
              {!state.sidebarCollapsed && (
                <span>{state.themeMode === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
              )}
            </button>
            <button
              type="button"
              className={`ad-nav-item ${state.activeDestination === 'settings' ? 'active' : ''}`}
              onClick={() => setDestination('settings')}
              title="Settings"
            >
              <Settings size={17} />
              {!state.sidebarCollapsed && <span>Settings</span>}
            </button>
            <button
              type="button"
              className={`ad-nav-item ${state.activeDestination === 'plugins' ? 'active' : ''}`}
              onClick={() => setDestination('plugins')}
              title="Plugins"
            >
              <Puzzle size={17} />
              {!state.sidebarCollapsed && <span>Plugins</span>}
            </button>
          </div>
        </aside>

        {/* Main Destination Area */}
        <main className="ad-main-content">
          <Suspense fallback={null}>{renderMainContent()}</Suspense>
        </main>
      </div>

      {commandPaletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette />
        </Suspense>
      )}
      {createSpaceOpen && (
        <Suspense fallback={null}>
          <CreateSpaceModal open={createSpaceOpen} onClose={() => setCreateSpaceOpen(false)} />
        </Suspense>
      )}
      {spaceCtxMenu && (
        <div
          className="ad-space-ctx-menu"
          style={{
            left: Math.min(window.innerWidth - 196, Math.max(12, spaceCtxMenu.x)),
            top: Math.min(window.innerHeight - 210, Math.max(12, spaceCtxMenu.y)),
          }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              togglePinSpace(spaceCtxMenu.space.id);
              setSpaceCtxMenu(null);
            }}
          >
            {spaceCtxMenu.space.pinned ? <PinOff size={13} /> : <Pin size={13} />}
            <span>{spaceCtxMenu.space.pinned ? 'Unpin from top' : 'Pin to top'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (state.sidebarCollapsed) toggleSidebar();
              setEditingSpaceId(spaceCtxMenu.space.id);
              setEditingSpaceTitle(spaceCtxMenu.space.name);
              setSpaceCtxMenu(null);
            }}
          >
            <Pencil size={13} />
            <span>Edit title</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (state.sidebarCollapsed) toggleSidebar();
              setEmojiSearch('');
              setEmojiPickerSpaceId(spaceCtxMenu.space.id);
              setSpaceCtxMenu(null);
            }}
          >
            <Smile size={13} />
            <span>Change icon</span>
          </button>
          <button
            type="button"
            className="danger"
            disabled={state.spaces.length <= 1}
            onClick={() => {
              setConfirmDeleteSidebarSpace(spaceCtxMenu.space);
              setSpaceCtxMenu(null);
            }}
          >
            <Trash2 size={13} />
            <span>Delete Space</span>
          </button>
        </div>
      )}
      {confirmDeleteSidebarSpace && (
        <div className="ad-modal-backdrop" onMouseDown={() => setConfirmDeleteSidebarSpace(null)}>
          <div
            className="ad-modal-panel ad-confirm-slot-modal"
            role="alertdialog"
            aria-modal="true"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="ad-modal-header">
              <div>
                <h3>Delete &ldquo;{confirmDeleteSidebarSpace.name}&rdquo;?</h3>
                <p className="ad-modal-sub">
                  This permanently removes this Space and all items inside it.
                </p>
              </div>
              <button
                type="button"
                className="ad-icon-ghost-btn"
                onClick={() => setConfirmDeleteSidebarSpace(null)}
                aria-label="Cancel"
              >
                ×
              </button>
            </div>
            <div className="ad-confirm-slot-actions">
              <button
                type="button"
                className="ad-btn-ghost"
                onClick={() => setConfirmDeleteSidebarSpace(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ad-btn-danger"
                onClick={() => {
                  deleteSpace(confirmDeleteSidebarSpace.id);
                  setConfirmDeleteSidebarSpace(null);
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

export const App: React.FC = () => {
  return (
    <AppStateProvider>
      <AppShell />
    </AppStateProvider>
  );
};

export default App;
