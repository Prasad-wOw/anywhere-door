export type BookFormat = 'pdf' | 'epub' | 'docx' | 'pptx';

export type ShelfWoodStyle = 'oak' | 'walnut' | 'mahogany' | 'ash' | 'obsidian';

export type ShelfViewMode = 'shelves' | 'grid' | 'list';

export type BookSortBy = 'recent' | 'added' | 'title' | 'author' | 'progress' | 'length';

export type BookStatusFilter =
  | 'all'
  | 'pdf'
  | 'epub'
  | 'docx'
  | 'pptx'
  | 'reading'
  | 'completed'
  | 'unread';

export type ReadingTheme = 'paper' | 'ivory' | 'sepia' | 'forest' | 'slate' | 'midnight';

export type ReadingFont = 'serif' | 'sans' | 'garamond' | 'mono' | 'dyslexic';

export type ReadingLayout = 'scroll' | 'page' | 'spread' | 'book';

export type PdfColorFilter = 'original' | 'warm' | 'sepia' | 'night';

export type HighlightColor = 'amber' | 'mint' | 'sky' | 'rose' | 'lavender';

export interface Shelf {
  id: string;
  name: string;
  description?: string;
  woodStyle: ShelfWoodStyle;
  accent: string;
  isDefault?: boolean;
  createdAt: number;
  order: number;
}

export interface ShelfViewSettings {
  viewMode: ShelfViewMode;
  bookScale: number;
  showTitles: boolean;
  showAuthors: boolean;
  showProgress: boolean;
  showFormatBadge: boolean;
  showShelfWood: boolean;
  showAnalyticsBar: boolean;
  sortBy: BookSortBy;
  sortDir: 'asc' | 'desc';
}

export interface BookBookmark {
  id: string;
  label: string;
  locationLabel: string;
  chapterIndex?: number;
  pageNumber?: number;
  scrollRatio?: number;
  createdAt: number;
}

export interface HighlightRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface InkPoint {
  x: number;
  y: number;
}

export interface InkStroke {
  id: string;
  color: string;
  thickness: number;
  pageNumber?: number;
  chapterIndex?: number;
  points: InkPoint[];
  createdAt: number;
}

export interface BookHighlight {
  id: string;
  text: string;
  note?: string;
  color: HighlightColor;
  chapterIndex?: number;
  chapterTitle?: string;
  pageNumber?: number;
  rects?: HighlightRect[];
  createdAt: number;
}

export interface BookRecord {
  id: string;
  title: string;
  author: string;
  publisher?: string;
  year?: string;
  language?: string;
  description?: string;
  format: BookFormat;
  fileName: string;
  fileSize: number;
  coverDataUrl?: string;
  coverGradient: [string, string];
  shelfIds: string[];
  tags: string[];
  totalPages: number;
  totalWords: number;
  currentPage: number;
  currentChapterIndex: number;
  chapterScrollRatio: number;
  progress: number;
  totalReadSeconds: number;
  sessionsCount: number;
  estimatedWpm: number;
  lastOpenedAt?: number;
  addedAt: number;
  completedAt?: number;
  bookmarks: BookBookmark[];
  highlights: BookHighlight[];
  strokes?: InkStroke[];
}

export interface ReaderSettings {
  theme: ReadingTheme;
  font: ReadingFont;
  fontSize: number;
  lineHeight: number;
  pageWidth: number;
  paragraphSpacing: number;
  textAlign: 'left' | 'justify';
  layout: ReadingLayout;
  bookShowCover?: boolean;
  pdfZoom: number;
  pdfFilter: PdfColorFilter;
  bionicReading: boolean;
  readingRuler: boolean;
  ttsRate: number;
  ttsVoiceUri?: string;
  zenMode: boolean;
  dailyGoalMinutes: number;
}

export interface PersistedWorkspaceTab {
  id: string;
  type: 'library' | 'book';
  bookId?: string;
  readerSettings?: ReaderSettings;
}

export interface ReadingRoomLibraryState {
  shelves: Shelf[];
  activeShelfId: string;
  shelfView: ShelfViewSettings;
  reader: ReaderSettings;
  books: BookRecord[];
  dailyReadSeconds: Record<string, number>;
  openTabs?: PersistedWorkspaceTab[];
  activeTabId?: string;
  splitTabId?: string;
  splitRatio?: number;
}

export interface EpubTocItem {
  id: string;
  title: string;
  href: string;
  chapterIndex: number;
  level: number;
}

export interface EpubChapter {
  index: number;
  href: string;
  title: string;
  html: string;
  wordCount: number;
}

export interface ParsedEpubDocument {
  title: string;
  author: string;
  publisher?: string;
  year?: string;
  language?: string;
  description?: string;
  coverDataUrl?: string;
  chapters: EpubChapter[];
  toc: EpubTocItem[];
  totalWords: number;
}
