export type NavDestination = 'spaces' | 'spaces-dashboard' | 'rooms' | 'settings' | 'plugins';

export type RoomType = string;

export type RoomPluginIconKey = 'reading' | 'music' | 'video' | 'photo' | 'file';

export interface RoomPluginDefinition {
  id: string;
  name: string;
  description: string;
  color: string;
  iconKey: RoomPluginIconKey;
  chromeExtensionId?: string;
  chromeWebStoreUrl: string;
  matchNames: string[];
  entryPath: string;
}

export interface RoomPluginPreference {
  pluginId: string;
  showInRooms: boolean;
  customExtensionId?: string;
}

export interface DetectedRoomExtension {
  pluginId: string;
  installed: boolean;
  enabled: boolean;
  extensionId?: string;
  version?: string;
  name?: string;
  entryUrl?: string;
  source: 'management' | 'runtime' | 'postmessage';
}

export type CanvasMode = 'interact' | 'arrange' | 'draw' | 'pan';

export type ObjectKind =
  | 'app'
  | 'link'
  | 'file'
  | 'folder'
  | 'photo'
  | 'video'
  | 'music'
  | 'gif'
  | 'emoji'
  | 'text'
  | 'widget'
  | 'system-shortcut';

export type WidgetKind =
  | 'search'
  | 'landscape-clock'
  | 'analog-clock'
  | 'digital-timer'
  | 'calendar'
  | 'countdown'
  | 'pomodoro'
  | 'streak-tracker'
  | 'weather'
  | 'note'
  | 'web-launcher'
  | 'file-launcher'
  | 'folder-palette'
  | 'image-slideshow'
  | 'photo-widget'
  | 'video-widget'
  | 'music-widget'
  | 'web-embed'
  | 'system-shortcut'
  | 'browser-bookmarks';

export type ClassicalFrameStyle =
  | 'none'
  | 'polaroid'
  | 'museum-gold'
  | 'walnut-classic'
  | 'gallery-black'
  | 'vintage-brass';

export interface BookmarkNode {
  id: string;
  type: 'folder' | 'url';
  title: string;
  url?: string;
  iconDataUrl?: string;
  children?: BookmarkNode[];
  addedAt?: number;
}

export type ThemeMode = 'light' | 'dark';

export interface SpaceBackground {
  mode: ThemeMode;
  presetId: string;
  wallpaperType: 'none' | 'monthly' | 'local' | 'url';
  wallpaperValue?: string;
  wallpaperOpacity?: number;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export interface TodoTask {
  id: string;
  text: string;
  completed: boolean;
  indent: number;
  googleTaskId?: string;
}

export interface FolderPaletteEntry {
  id: string;
  kind: 'app' | 'link' | 'file' | 'folder' | 'system-shortcut';
  title: string;
  target: string;
  iconHint?: string;
  customIconUrl?: string;
  color?: string;
}

export type NotePaperStyle = 'dark' | 'ivory' | 'sage' | 'lilac' | 'peach' | 'blue';
export type TextTypeface = 'DM Sans' | 'DM Serif Text' | 'Caveat' | 'Kalam' | 'Patrick Hand';

export interface NoteFolder {
  id: string;
  name: string;
  parentId?: string | null;
  createdAt: number;
}

export interface NoteDocument {
  id: string;
  folderId?: string | null;
  title: string;
  markdown: string;
  paperStyle: NotePaperStyle;
  updatedAt: number;
}

export interface SlideshowSlide {
  id: string;
  src: string; // webfile:// or https:// or data:
  caption?: string;
}

export interface CanvasObject {
  id: string;
  kind: ObjectKind;
  widgetKind?: WidgetKind;
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  rotation: number;
  opacity: number;
  zIndex: number;
  title?: string;
  target?: string;
  iconKey?: string;
  customIconUrl?: string;
  brandColor?: string;
  notes?: string;
  tags?: string[];
  mediaSource?: 'local' | 'url' | 'device-emoji' | 'noto-animated' | 'wikimedia-gif';
  mediaUrl?: string;
  emojiChar?: string;
  emojiVariant?: string;
  notoVariant?: '2d' | '3d';
  frameStyle?: ClassicalFrameStyle;
  commonsMeta?: {
    pageUrl: string;
    license: string;
    author?: string;
    title?: string;
  };
  showFrame?: boolean;
  textStyle?: {
    variant: 'heading' | 'quote' | 'italic' | 'plain';
    fontFamily: TextTypeface;
    color: string;
    fontSize: number;
    align: 'left' | 'center' | 'right';
    content: string;
  };
  widgetConfig?: Record<string, any>;
}

export type SpaceCanvasType = 'infinite' | 'slides';

export interface SpaceSlide {
  id: string;
  title: string;
  objects: CanvasObject[];
  excalidrawElements?: any[];
  excalidrawFiles?: Record<string, any>;
}

export interface SpaceTemplateData {
  name: string;
  icon: string;
  canvasType: SpaceCanvasType;
  background: SpaceBackground;
  showDots: boolean;
  snapToGrid: boolean;
  gridSize: number;
  objects: CanvasObject[];
  excalidrawElements?: any[];
  excalidrawFiles?: Record<string, any>;
  slides?: SpaceSlide[];
}

export interface AnywhereDoorTemplateFile {
  format: 'anywhere-door-template';
  version: 1;
  exportedAt: number;
  scope: 'space' | 'slide';
  templateName: string;
  space: SpaceTemplateData;
}

export interface SavedSpaceTemplate {
  id: string;
  name: string;
  icon: string;
  canvasType: SpaceCanvasType;
  createdAt: number;
  fileName: string;
  data: SpaceTemplateData;
}

export interface Space {
  id: string;
  name: string;
  icon: string;
  pinned?: boolean;
  pinnedAt?: number;
  canvasType?: SpaceCanvasType; // default 'infinite'; 'slides' = static paginated slides canvas
  slides?: SpaceSlide[];
  activeSlideIndex?: number;
  background: SpaceBackground;
  showDots: boolean;
  snapToGrid: boolean;
  layoutLocked?: boolean;
  gridSize: number;
  camera: CameraState;
  objects: CanvasObject[];
  excalidrawElements?: any[];
  excalidrawFiles?: Record<string, any>;
  createdAt: number;
  updatedAt: number;
}

export interface SearchEngine {
  id: string;
  name: string;
  kind: 'builtin-local' | 'builtin-web' | 'custom';
  searchUrlTemplate: string;
  suggestionsUrlTemplate?: string;
  iconUrl?: string;
  iconSlug?: string;
  color?: string;
}

export interface SavedWebsite {
  id: string;
  title: string;
  url: string;
  categories: string[]; // e.g. ['Google'], ['AI'], or custom categories
  customIconUrl?: string;
  notes?: string;
  tags?: string[];
  color?: string;
}

export interface WebCategory {
  id: string;
  name: string;
  builtin?: boolean;
}

export interface StoredFileMeta {
  id: string;
  name: string;
  uri: string; // webfile://... or https://...
  ext: string;
  size: number;
  mimeType: string;
  mtimeMs: number;
  room?: RoomType;
  folderName?: string;
}

export interface GoogleCalendarEvent {
  id: string;
  summary: string;
  dateKey: string; // YYYY-MM-DD
  timeLabel?: string;
  htmlLink?: string;
}

export interface GoogleIntegrationState {
  clientId: string;
  accessToken?: string;
  expiresAt?: number;
  userEmail?: string;
  icalUrl?: string;
  lastSyncedAt?: number;
  events: Record<string, GoogleCalendarEvent[]>; // YYYY-MM-DD -> events
}

export type RoomViewMode = 'card' | 'list' | 'moodboard';
export type RoomSortField = 'manual' | 'name' | 'dateAdded' | 'fileType';
export type SortDirection = 'asc' | 'desc';

export interface RoomPreferences {
  viewMode: RoomViewMode;
  itemSize: number;
  showIcons: boolean;
  showTitles: boolean;
  showNotes: boolean;
  showTags: boolean;
  sortBy: RoomSortField;
  sortDirection: SortDirection;
  manualOrder: string[];
  itemMeta: Record<string, { notes?: string; tags?: string[]; addedAt?: number }>;
}

export interface SystemShortcutItem {
  id: string;
  title: string;
  target: string; // e.g. ms-settings:, vscode://, spotify:, or URL / protocol
  iconHint?: string;
  customIconUrl?: string;
  brandColor?: string;
}

export interface PersistedState {
  schemaVersion: number;
  themeMode: ThemeMode;
  sidebarCollapsed: boolean;
  topbarCollapsed: boolean;
  activeDestination: NavDestination;
  activeRoom: RoomType;
  activeSpaceId: string;
  spaces: Space[];
  savedWebsites: SavedWebsite[];
  webCategories: WebCategory[];
  systemShortcuts: SystemShortcutItem[];
  libraryFiles: StoredFileMeta[];
  searchEngines: SearchEngine[];
  activeSearchEngineId: string;
  calendarTasks: Record<string, TodoTask[]>;
  googleCalendar: GoogleIntegrationState;
  roomPrefs: Record<RoomType, RoomPreferences>;
  roomPluginPrefs?: Record<string, RoomPluginPreference>;
  recentFiles: string[];
  savedTemplates?: SavedSpaceTemplate[];
}
