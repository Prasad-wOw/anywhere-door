import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  BookOpen,
  Check,
  ChevronDown,
  FolderPlus,
  Highlighter,
  Layers,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Upload,
  ZoomIn,
} from 'lucide-react';
import type {
  BookRecord,
  BookSortBy,
  BookStatusFilter,
  ReadingRoomLibraryState,
  Shelf,
  ShelfViewSettings,
  ShelfWoodStyle,
} from '../types/reading';
import { DEFAULT_SHELF_ID, RECENTS_SHELF_ID } from '../storage/readingDb';
import { formatBytes } from '../utils/bookParsers';
import { ShelfCardBook } from './ShelfCardBook';
import { BookInspectorModal, ShelfEditorModal } from './ShelfModals';

interface ShelvesLibraryProps {
  state: ReadingRoomLibraryState;
  importing: string | null;
  onImportFiles: (files: FileList | File[]) => Promise<void>;
  onLoadSamples: () => Promise<void>;
  onOpenBook: (bookId: string) => void;
  onSelectShelf: (shelfId: string) => void;
  onSaveShelf: (data: {
    id?: string;
    name: string;
    description: string;
    woodStyle: ShelfWoodStyle;
    accent: string;
  }) => void;
  onDeleteShelf: (shelfId: string) => void;
  onUpdateShelfView: (patch: Partial<ShelfViewSettings>) => void;
  onUpdateBook: (bookId: string, updater: (prev: BookRecord) => BookRecord) => void;
  onDeleteBook: (bookId: string) => void;
}

export const ShelvesLibrary: React.FC<ShelvesLibraryProps> = ({
  state,
  importing,
  onImportFiles,
  onOpenBook,
  onSelectShelf,
  onSaveShelf,
  onDeleteShelf,
  onUpdateShelfView,
  onUpdateBook,
  onDeleteBook,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<BookStatusFilter>('all');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shelfMenuOpen, setShelfMenuOpen] = useState(false);
  const [shelfModal, setShelfModal] = useState<{ open: boolean; shelf: Shelf | null }>({
    open: false,
    shelf: null,
  });
  const [inspectBook, setInspectBook] = useState<BookRecord | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [containerWidth, setContainerWidth] = useState(960);

  const stageRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const shelfMenuRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!shelfMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!shelfMenuRef.current?.contains(e.target as Node)) {
        setShelfMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShelfMenuOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [shelfMenuOpen]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!settingsRef.current?.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [settingsOpen]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setContainerWidth(entry.contentRect.width);
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activeShelf =
    state.shelves.find((s) => s.id === state.activeShelfId) || state.shelves[0];

  const shelfBooksAll = useMemo(() => {
    if (!activeShelf || activeShelf.id === DEFAULT_SHELF_ID) {
      return state.books;
    }
    if (activeShelf.id === RECENTS_SHELF_ID) {
      return [...state.books]
        .filter((b) => Boolean(b.lastOpenedAt))
        .sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
    }
    return state.books.filter((b) => b.shelfIds.includes(activeShelf.id));
  }, [state.books, activeShelf]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = shelfBooksAll.filter((b) => {
      if (statusFilter === 'pdf' && b.format !== 'pdf') return false;
      if (statusFilter === 'epub' && b.format !== 'epub') return false;
      if (statusFilter === 'docx' && b.format !== 'docx') return false;
      if (statusFilter === 'pptx' && b.format !== 'pptx') return false;
      if (statusFilter === 'reading' && !(b.progress > 0 && b.progress < 99)) return false;
      if (statusFilter === 'completed' && b.progress < 99) return false;
      if (statusFilter === 'unread' && b.progress > 0) return false;

      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.tags.some((t) => t.toLowerCase().includes(q)) ||
        b.highlights.some((h) => h.text.toLowerCase().includes(q))
      );
    });

    const { sortBy, sortDir } = state.shelfView;
    const factor = sortDir === 'asc' ? 1 : -1;

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'title':
          return a.title.localeCompare(b.title) * factor;
        case 'author':
          return a.author.localeCompare(b.author) * factor;
        case 'progress':
          return (a.progress - b.progress) * factor;
        case 'length':
          return (a.totalWords - b.totalWords) * factor;
        case 'added':
          return (a.addedAt - b.addedAt) * factor;
        case 'recent':
        default:
          return ((a.lastOpenedAt || a.addedAt) - (b.lastOpenedAt || b.addedAt)) * factor;
      }
    });
  }, [shelfBooksAll, searchQuery, statusFilter, state.shelfView]);

  // Compute classic bookshelf rows based on container width & bookScale
  const shelfRows = useMemo(() => {
    const gap = 24;
    const usable = Math.max(280, containerWidth - 56);
    const cols = Math.max(1, Math.floor((usable + gap) / (state.shelfView.bookScale + gap)));
    const rows: BookRecord[][] = [];
    for (let i = 0; i < filteredBooks.length; i += cols) {
      rows.push(filteredBooks.slice(i, i + cols));
    }
    return rows;
  }, [filteredBooks, containerWidth, state.shelfView.bookScale]);

  const sortedShelves = useMemo(
    () => [...state.shelves].sort((a, b) => a.order - b.order),
    [state.shelves]
  );

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await onImportFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      className={`rr-library-shell ${dragOver ? 'is-drag-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false);
      }}
      onDrop={(e) => void handleDrop(e)}
    >
      {/* Single-Row Library Controls Bar */}
      <div className="rr-shelves-bar">
        <div className="rr-controls-bar">
          <div className="rr-search-box">
            <Search size={14} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search titles, authors, tags, or highlights..."
            />
          </div>

          <div className="rr-filter-pills">
            {(
              [
                ['all', 'All'],
                ['epub', 'EPUB'],
                ['pdf', 'PDF'],
                ['docx', 'DOCX'],
                ['pptx', 'PPTX'],
                ['reading', 'Reading'],
                ['completed', 'Done'],
              ] as [BookStatusFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`rr-filter-pill ${statusFilter === key ? 'active' : ''}`}
                onClick={() => setStatusFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="rr-view-controls">
            <div className="rr-segmented">
              <button
                type="button"
                className={state.shelfView.viewMode === 'shelves' ? 'active' : ''}
                onClick={() => onUpdateShelfView({ viewMode: 'shelves' })}
                title="Classic Bookshelves View"
              >
                <Layers size={14} />
              </button>
              <button
                type="button"
                className={state.shelfView.viewMode === 'grid' ? 'active' : ''}
                onClick={() => onUpdateShelfView({ viewMode: 'grid' })}
                title="Clean Cover Grid View"
              >
                <LayoutGrid size={14} />
              </button>
              <button
                type="button"
                className={state.shelfView.viewMode === 'list' ? 'active' : ''}
                onClick={() => onUpdateShelfView({ viewMode: 'list' })}
                title="Detailed Table View"
              >
                <List size={14} />
              </button>
            </div>

            <div className="rr-zoom-slider" title="Adjust book cover scale">
              <ZoomIn size={13} />
              <input
                type="range"
                min={120}
                max={220}
                step={4}
                value={state.shelfView.bookScale}
                onChange={(e) => onUpdateShelfView({ bookScale: Number(e.target.value) })}
                aria-label="Book cover zoom"
              />
            </div>

            <div className="rr-settings-anchor" ref={settingsRef}>
              <button
                type="button"
                className={`rr-btn-ghost rr-btn-sm ${settingsOpen ? 'active' : ''}`}
                onClick={() => setSettingsOpen((v) => !v)}
              >
                <SlidersHorizontal size={13} />
                <span>Shelf Settings</span>
              </button>

              {settingsOpen && (
                <div className="rr-shelf-settings-popover">
                  <div className="rr-pop-section">
                    <span className="rr-pop-label">Sort Books</span>
                    <div className="rr-sort-row">
                      <select
                        value={state.shelfView.sortBy}
                        onChange={(e) =>
                          onUpdateShelfView({ sortBy: e.target.value as BookSortBy })
                        }
                      >
                        <option value="recent">Recently Opened</option>
                        <option value="added">Date Added</option>
                        <option value="title">Title</option>
                        <option value="author">Author</option>
                        <option value="progress">Progress %</option>
                        <option value="length">Length / Words</option>
                      </select>
                      <button
                        type="button"
                        className="rr-icon-btn"
                        onClick={() =>
                          onUpdateShelfView({
                            sortDir: state.shelfView.sortDir === 'asc' ? 'desc' : 'asc',
                          })
                        }
                        title={`Order: ${state.shelfView.sortDir.toUpperCase()}`}
                      >
                        <ArrowDownUp size={13} />
                      </button>
                    </div>
                  </div>

                  <div className="rr-pop-section">
                    <span className="rr-pop-label">Display &amp; Details</span>
                    {(
                      [
                        ['showTitles', 'Book titles above covers'],
                        ['showAuthors', 'Author names'],
                        ['showProgress', 'Progress ribbons'],
                        ['showFormatBadge', 'Format badges'],
                        ['showShelfWood', 'Classic wood shelf planks'],
                      ] as [keyof ShelfViewSettings, string][]
                    ).map(([key, label]) => (
                      <label key={key} className="rr-check-row">
                        <input
                          type="checkbox"
                          checked={Boolean(state.shelfView[key])}
                          onChange={(e) => onUpdateShelfView({ [key]: e.target.checked })}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.epub,.docx,.pptx,.ppt,application/pdf,application/epub+zip,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files?.length) {
                  void onImportFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />

            <button
              type="button"
              className="rr-btn-primary rr-btn-sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={Boolean(importing)}
              title="Import PDF, EPUB, DOCX, or PPTX files"
            >
              <Upload size={13} />
              <span>{importing ? importing : 'Import Files'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Books Stage (dark library background + light blue theme accent) */}
      <div ref={stageRef} className="rr-stage-area">
        {/* Centered 3D Engraved Shelf Name — interactive Dropdown */}
        {activeShelf && (
          <div className="rr-shelf-engraved-wrap" ref={shelfMenuRef}>
            <button
              type="button"
              className={`rr-shelf-engraved-trigger ${shelfMenuOpen ? 'open' : ''}`}
              onClick={() => setShelfMenuOpen((v) => !v)}
              aria-haspopup="listbox"
              aria-expanded={shelfMenuOpen}
              title="Switch or manage shelves"
            >
              <span className="rr-shelf-engraved-title">{activeShelf.name}</span>
              <ChevronDown size={17} className="rr-shelf-engraved-chevron" />
            </button>

            {shelfMenuOpen && (
              <div className="rr-shelf-dropdown-menu" role="listbox" aria-label="Book Shelves">
                {sortedShelves.map((shelf) => {
                  const count =
                    shelf.id === DEFAULT_SHELF_ID
                      ? state.books.length
                      : shelf.id === RECENTS_SHELF_ID
                      ? state.books.filter((b) => Boolean(b.lastOpenedAt)).length
                      : state.books.filter((b) => b.shelfIds.includes(shelf.id)).length;
                  const active = shelf.id === activeShelf.id;
                  return (
                    <div
                      key={shelf.id}
                      className={`rr-shelf-dd-item ${active ? 'active' : ''}`}
                    >
                      <button
                        type="button"
                        role="option"
                        aria-selected={active}
                        className="rr-shelf-dd-main"
                        onClick={() => {
                          onSelectShelf(shelf.id);
                          setShelfMenuOpen(false);
                        }}
                      >
                        <span className="rr-shelf-dd-check">
                          {active && <Check size={13} />}
                        </span>
                        <span className="rr-shelf-dd-name">{shelf.name}</span>
                        <span className="rr-shelf-count">{count}</span>
                      </button>
                      <button
                        type="button"
                        className="rr-shelf-dd-edit"
                        title={`Edit ${shelf.name}`}
                        aria-label={`Customize ${shelf.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setShelfMenuOpen(false);
                          setShelfModal({ open: true, shelf });
                        }}
                      >
                        <Pencil size={12} />
                      </button>
                    </div>
                  );
                })}
                <div className="rr-shelf-dd-sep" />
                <button
                  type="button"
                  className="rr-shelf-dd-new"
                  onClick={() => {
                    setShelfMenuOpen(false);
                    setShelfModal({ open: true, shelf: null });
                  }}
                >
                  <FolderPlus size={14} />
                  <span>New Shelf</span>
                </button>
              </div>
            )}
          </div>
        )}
        {filteredBooks.length === 0 ? (
          <div className="rr-empty-shelf">
            <img
              src="./icons/icon-128.png"
              alt="Reading Room"
              width={64}
              height={64}
              className="rr-empty-brand-icon"
            />
            <h2>
              {shelfBooksAll.length === 0
                ? activeShelf.id === DEFAULT_SHELF_ID
                  ? 'Your Reading Room is ready'
                  : activeShelf.id === RECENTS_SHELF_ID
                  ? 'No recently opened books yet'
                  : `“${activeShelf.name}” shelf is empty`
                : 'No books match this filter'}
            </h2>
            <p>
              {shelfBooksAll.length === 0
                ? 'Drop any PDF, EPUB, DOCX, or PPTX file here, or import files from your computer to build your bookshelf.'
                : 'Try clearing your search query or switching the format filter above.'}
            </p>
            {shelfBooksAll.length === 0 && (
              <div className="rr-empty-actions">
                <button
                  type="button"
                  className="rr-btn-primary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Plus size={14} />
                  <span>Import Files</span>
                </button>
              </div>
            )}
          </div>
        ) : state.shelfView.viewMode === 'list' ? (
          <div className="rr-list-table-wrap">
            <table className="rr-list-table">
              <thead>
                <tr>
                  <th>Title &amp; Author</th>
                  <th>Format</th>
                  <th>Progress</th>
                  <th>Length</th>
                  <th>Notes</th>
                  <th>Size</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filteredBooks.map((book) => (
                  <tr key={book.id} onDoubleClick={() => onOpenBook(book.id)}>
                    <td>
                      <div className="rr-list-book-cell">
                        <div className="rr-list-mini-cover">
                          {book.coverDataUrl ? (
                            <img src={book.coverDataUrl} alt="" />
                          ) : (
                            <span
                              style={{
                                background: `linear-gradient(135deg, ${book.coverGradient[0]}, ${book.coverGradient[1]})`,
                              }}
                            />
                          )}
                        </div>
                        <div>
                          <strong>{book.title}</strong>
                          <span>{book.author}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`rr-format-pill is-${book.format}`}>
                        {book.format.toUpperCase()}
                      </span>
                    </td>
                    <td>
                      <div className="rr-list-prog">
                        <div className="rr-list-prog-bar">
                          <div style={{ width: `${Math.min(100, book.progress)}%` }} />
                        </div>
                        <span>{Math.round(book.progress)}%</span>
                      </div>
                    </td>
                    <td>
                      {book.totalPages} {book.format === 'pdf' ? 'pages' : 'sec'}
                    </td>
                    <td>{book.highlights.length}</td>
                    <td>{formatBytes(book.fileSize)}</td>
                    <td className="rr-list-actions-cell">
                      <button
                        type="button"
                        className="rr-btn-primary"
                        onClick={() => onOpenBook(book.id)}
                      >
                        Read
                      </button>
                      <button
                        type="button"
                        className="rr-icon-btn"
                        onClick={() => setInspectBook(book)}
                        title="Edit details & shelves"
                      >
                        <SlidersHorizontal size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : state.shelfView.viewMode === 'shelves' && state.shelfView.showShelfWood ? (
          <div className="rr-wooden-case">
            {shelfRows.map((row, rIdx) => (
              <div key={rIdx} className="rr-shelf-tier">
                <div className="rr-shelf-books-row">
                  {row.map((book) => (
                    <ShelfCardBook
                      key={book.id}
                      book={book}
                      view={state.shelfView}
                      onOpen={onOpenBook}
                      onInspect={setInspectBook}
                      onDelete={onDeleteBook}
                    />
                  ))}
                </div>
                <div className="rr-shelf-plank" aria-hidden="true">
                  <div className="rr-shelf-plank-edge" />
                  <div className="rr-shelf-bracket left" />
                  <div className="rr-shelf-bracket right" />
                  <div className="rr-shelf-wall-shadow" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div
            className="rr-clean-grid"
            style={{
              gridTemplateColumns: `repeat(auto-fill, minmax(${state.shelfView.bookScale}px, 1fr))`,
            }}
          >
            {filteredBooks.map((book) => (
              <ShelfCardBook
                key={book.id}
                book={book}
                view={state.shelfView}
                onOpen={onOpenBook}
                onInspect={setInspectBook}
                onDelete={onDeleteBook}
              />
            ))}
          </div>
        )}
      </div>

      {dragOver && (
        <div className="rr-drop-overlay">
          <Upload size={36} />
          <strong>Drop PDF or EPUB books onto “{activeShelf.name}”</strong>
        </div>
      )}

      {shelfModal.open && (
        <ShelfEditorModal
          shelf={shelfModal.shelf}
          onClose={() => setShelfModal({ open: false, shelf: null })}
          onSave={(data) => {
            onSaveShelf(data);
            setShelfModal({ open: false, shelf: null });
          }}
          onDelete={(id) => {
            onDeleteShelf(id);
            setShelfModal({ open: false, shelf: null });
          }}
        />
      )}

      {inspectBook && (
        <BookInspectorModal
          book={inspectBook}
          shelves={state.shelves}
          onClose={() => setInspectBook(null)}
          onUpdate={onUpdateBook}
          onDelete={onDeleteBook}
          onOpenReader={onOpenBook}
        />
      )}
    </div>
  );
};
