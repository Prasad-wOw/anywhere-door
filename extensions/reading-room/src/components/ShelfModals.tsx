import React, { useState } from 'react';
import {
  Check,
  Download,
  ImagePlus,
  Trash2,
  X,
} from 'lucide-react';
import type { BookRecord, Shelf, ShelfWoodStyle } from '../types/reading';
import { DEFAULT_SHELF_ID } from '../storage/readingDb';
import { formatNotesAsMarkdown } from '../utils/quoteCard';

const DEFAULT_WOOD_STYLE: ShelfWoodStyle = 'oak';
const DEFAULT_SHELF_ACCENT = '#1d6f8a';

interface ShelfModalProps {
  shelf?: Shelf | null;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    name: string;
    description: string;
    woodStyle: ShelfWoodStyle;
    accent: string;
  }) => void;
  onDelete?: (shelfId: string) => void;
}

export const ShelfEditorModal: React.FC<ShelfModalProps> = ({
  shelf,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState(shelf?.name || '');
  const [description, setDescription] = useState(shelf?.description || '');
  const [confirmDel, setConfirmDel] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({
      id: shelf?.id,
      name: name.trim(),
      description: description.trim(),
      woodStyle: DEFAULT_WOOD_STYLE,
      accent: DEFAULT_SHELF_ACCENT,
    });
  };

  return (
    <div className="rr-modal-backdrop" onClick={onClose}>
      <div className="rr-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="rr-modal-head">
          <h3>{shelf ? 'Customize Shelf' : 'Create New Shelf'}</h3>
          <button type="button" className="rr-icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="rr-modal-form">
          <label className="rr-field">
            <span>Shelf Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Philosophy, Research Papers, Weekend Fiction"
              required
              autoFocus
            />
          </label>

          <label className="rr-field">
            <span>Description (optional)</span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short note about this shelf"
            />
          </label>

          <div className="rr-modal-foot">
            {shelf && !shelf.isDefault && onDelete ? (
              confirmDel ? (
                <button
                  type="button"
                  className="rr-btn-danger-sm"
                  onClick={() => onDelete(shelf.id)}
                >
                  Delete Shelf Permanently
                </button>
              ) : (
                <button
                  type="button"
                  className="rr-btn-ghost is-danger"
                  onClick={() => setConfirmDel(true)}
                >
                  <Trash2 size={13} />
                  <span>Delete Shelf</span>
                </button>
              )
            ) : (
              <span />
            )}

            <div className="rr-modal-foot-right">
              <button type="button" className="rr-btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="rr-btn-primary">
                {shelf ? 'Save Changes' : 'Create Shelf'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

interface BookInspectorModalProps {
  book: BookRecord;
  shelves: Shelf[];
  onClose: () => void;
  onUpdate: (bookId: string, updater: (prev: BookRecord) => BookRecord) => void;
  onDelete: (bookId: string) => void;
  onOpenReader: (bookId: string) => void;
}

export const BookInspectorModal: React.FC<BookInspectorModalProps> = ({
  book,
  shelves,
  onClose,
  onUpdate,
  onDelete,
  onOpenReader,
}) => {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [publisher, setPublisher] = useState(book.publisher || '');
  const [year, setYear] = useState(book.year || '');
  const [description, setDescription] = useState(book.description || '');
  const [tagsRaw, setTagsRaw] = useState(book.tags.join(', '));
  const [selectedShelves, setSelectedShelves] = useState<string[]>(book.shelfIds || []);
  const [coverDataUrl, setCoverDataUrl] = useState<string | undefined>(book.coverDataUrl);
  const [confirmDel, setConfirmDel] = useState(false);

  const customShelves = shelves.filter((s) => s.id !== DEFAULT_SHELF_ID && !s.isDefault);

  const handleUploadCover = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCoverDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleShelf = (shelfId: string) => {
    setSelectedShelves((prev) =>
      prev.includes(shelfId) ? prev.filter((id) => id !== shelfId) : [...prev, shelfId]
    );
  };

  const handleExportNotes = () => {
    const md = formatNotesAsMarkdown(book);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${book.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}_notes.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdate(book.id, (prev) => ({
      ...prev,
      title: title.trim() || prev.title,
      author: author.trim() || prev.author,
      publisher: publisher.trim() || undefined,
      year: year.trim() || undefined,
      description: description.trim() || undefined,
      coverDataUrl,
      shelfIds: selectedShelves,
      tags: tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    }));
    onClose();
  };

  return (
    <div className="rr-modal-backdrop" onClick={onClose}>
      <div className="rr-modal-card is-wide" onClick={(e) => e.stopPropagation()}>
        <div className="rr-modal-head">
          <h3>Book Metadata &amp; Shelves</h3>
          <button type="button" className="rr-icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="rr-inspector-body">
          <div className="rr-inspector-left">
            <div className="rr-inspector-cover-box">
              {coverDataUrl ? (
                <img src={coverDataUrl} alt={title} />
              ) : (
                <div
                  className="rr-book-cover-fallback"
                  style={{
                    background: `linear-gradient(145deg, ${book.coverGradient[0]}, ${book.coverGradient[1]})`,
                  }}
                >
                  <strong>{title}</strong>
                  <span>{author}</span>
                </div>
              )}
            </div>
            <label className="rr-btn-ghost rr-upload-cover-btn">
              <ImagePlus size={13} />
              <span>Custom Cover</span>
              <input type="file" accept="image/*" hidden onChange={handleUploadCover} />
            </label>

            <div className="rr-inspector-quick-analytics">
              <div>
                <span>Progress</span>
                <strong>{Math.round(book.progress)}%</strong>
              </div>
              <div>
                <span>Length</span>
                <strong>
                  {book.totalPages} {book.format === 'pdf' ? 'pages' : 'sec'}
                </strong>
              </div>
              <div>
                <span>Highlights</span>
                <strong>{book.highlights.length}</strong>
              </div>
              <div>
                <span>Bookmarks</span>
                <strong>{book.bookmarks.length}</strong>
              </div>
            </div>

            {(book.highlights.length > 0 || book.bookmarks.length > 0) && (
              <button
                type="button"
                className="rr-btn-ghost"
                style={{ width: '100%', justifyContent: 'center' }}
                onClick={handleExportNotes}
              >
                <Download size={13} />
                <span>Export Notes (.md)</span>
              </button>
            )}
          </div>

          <div className="rr-inspector-right">
            <label className="rr-field">
              <span>Title</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </label>
            <div className="rr-field-row">
              <label className="rr-field">
                <span>Author</span>
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                />
              </label>
              <label className="rr-field">
                <span>Year</span>
                <input
                  type="text"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="2025"
                />
              </label>
            </div>
            <div className="rr-field-row">
              <label className="rr-field">
                <span>Publisher</span>
                <input
                  type="text"
                  value={publisher}
                  onChange={(e) => setPublisher(e.target.value)}
                />
              </label>
              <label className="rr-field">
                <span>Tags (comma-separated)</span>
                <input
                  type="text"
                  value={tagsRaw}
                  onChange={(e) => setTagsRaw(e.target.value)}
                  placeholder="philosophy, essays"
                />
              </label>
            </div>
            <label className="rr-field">
              <span>Synopsis / Notes</span>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>

            <div className="rr-field">
              <span>Organize into Shelves</span>
              {customShelves.length === 0 ? (
                <p className="rr-muted-hint">
                  Always visible in <strong>All in One</strong>. Create custom shelves to group books
                  further.
                </p>
              ) : (
                <div className="rr-shelf-assign-pills">
                  {customShelves.map((s) => {
                    const checked = selectedShelves.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        className={`rr-assign-pill ${checked ? 'active' : ''}`}
                        onClick={() => toggleShelf(s.id)}
                      >
                        <Check size={12} />
                        <span>{s.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rr-modal-foot">
              {confirmDel ? (
                <button
                  type="button"
                  className="rr-btn-danger-sm"
                  onClick={() => {
                    onDelete(book.id);
                    onClose();
                  }}
                >
                  Confirm Delete
                </button>
              ) : (
                <button
                  type="button"
                  className="rr-btn-ghost is-danger"
                  onClick={() => setConfirmDel(true)}
                >
                  <Trash2 size={13} />
                  <span>Delete Book</span>
                </button>
              )}

              <div className="rr-modal-foot-right">
                <button
                  type="button"
                  className="rr-btn-ghost"
                  onClick={() => {
                    onClose();
                    onOpenReader(book.id);
                  }}
                >
                  Open Reader
                </button>
                <button type="submit" className="rr-btn-primary">
                  Save
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
