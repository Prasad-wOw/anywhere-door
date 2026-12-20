import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  CheckCircle2,
  FileText,
  Highlighter,
  Layers,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type { BookRecord, ShelfViewSettings } from '../types/reading';
import { formatBytes } from '../utils/bookParsers';

interface ShelfCardBookProps {
  book: BookRecord;
  view: ShelfViewSettings;
  onOpen: (bookId: string) => void;
  onInspect: (book: BookRecord) => void;
  onDelete: (bookId: string) => void;
}

export const ShelfCardBook: React.FC<ShelfCardBookProps> = ({
  book,
  view,
  onOpen,
  onInspect,
  onDelete,
}) => {
  const [hovered, setHovered] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const statusLabel =
    book.progress >= 99 ? 'Completed' : book.progress > 0 ? 'Reading' : 'Unread';

  const handleMouseEnter = () => {
    setHovered(true);
    if (cardRef.current) {
      const rect = cardRef.current.getBoundingClientRect();
      setAlignRight(rect.right + 300 > window.innerWidth - 16);
    }
  };

  const handleMouseLeave = () => {
    setHovered(false);
    setConfirmDelete(false);
  };

  const coverHeight = Math.round(view.bookScale * 1.44);

  return (
    <div
      ref={cardRef}
      className={`rr-book-card ${hovered ? 'is-hovered' : ''}`}
      style={{ width: view.bookScale }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      data-book-id={book.id}
    >
      {/* Centered book title & optional author above cover (matching reference bookshelf) */}
      {(view.showTitles || view.showAuthors) && (
        <div className="rr-book-meta-caption is-top">
          {view.showTitles && (
            <div className="rr-book-caption-title" title={book.title}>
              {book.title}
            </div>
          )}
          {view.showAuthors && (
            <div className="rr-book-caption-author" title={book.author}>
              {book.author}
            </div>
          )}
        </div>
      )}

      <div
        className="rr-book-cover-wrap"
        style={{ height: coverHeight }}
        onClick={() => onOpen(book.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen(book.id);
          }
        }}
        aria-label={`Open ${book.title}`}
      >
        {/* Classic left book spine crease */}
        <span className="rr-book-spine-groove" aria-hidden="true" />

        {book.coverDataUrl ? (
          <img
            src={book.coverDataUrl}
            alt={book.title}
            className="rr-book-cover-img"
            draggable={false}
          />
        ) : (
          <div
            className="rr-book-cover-fallback"
            style={{
              background: `linear-gradient(145deg, ${book.coverGradient[0]}, ${book.coverGradient[1]})`,
            }}
          >
            <span className="rr-fallback-ornament" />
            <strong className="rr-fallback-title">{book.title}</strong>
            <span className="rr-fallback-author">{book.author}</span>
          </div>
        )}

        {view.showFormatBadge && (
          <span className={`rr-format-badge is-${book.format}`}>
            {book.format.toUpperCase()}
          </span>
        )}

        {book.progress >= 99 && (
          <span className="rr-completed-ribbon" title="Completed">
            <CheckCircle2 size={13} />
          </span>
        )}

        {view.showProgress && book.progress > 0 && (
          <div className="rr-cover-progress-track" title={`${Math.round(book.progress)}% read`}>
            <div
              className="rr-cover-progress-fill"
              style={{ width: `${Math.min(100, Math.max(2, book.progress))}%` }}
            />
          </div>
        )}
      </div>

      {/* Subtle contact shadow right where book rests on wooden shelf */}
      <span className="rr-book-base-shadow" aria-hidden="true" />

      {hovered && (
        <div
          className={`rr-book-hover-card ${alignRight ? 'align-right' : 'align-left'}`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="rr-hover-head">
            <div>
              <div className="rr-hover-badges">
                <span className={`rr-format-pill is-${book.format}`}>
                  {book.format.toUpperCase()}
                </span>
                {book.year && <span className="rr-meta-pill">{book.year}</span>}
                <span className="rr-meta-pill">{formatBytes(book.fileSize)}</span>
              </div>
              <h4>{book.title}</h4>
              <p className="rr-hover-author">by {book.author}</p>
            </div>
          </div>

          {book.description && (
            <p className="rr-hover-desc">{book.description}</p>
          )}

          <div className="rr-hover-progress-row">
            <span>
              {book.format === 'pdf'
                ? `Page ${book.currentPage} of ${Math.max(1, book.totalPages)}`
                : `Section ${book.currentChapterIndex + 1} of ${Math.max(1, book.totalPages)}`}
            </span>
            <strong>{Math.round(book.progress)}%</strong>
          </div>
          <div className="rr-hover-progress-bar">
            <div style={{ width: `${Math.min(100, book.progress)}%` }} />
          </div>

          <div className="rr-hover-stats-grid">
            <div className="rr-hover-stat">
              <FileText size={12} />
              <div>
                <span>Length</span>
                <strong>
                  {book.totalPages} {book.format === 'pdf' ? 'pages' : 'sections'}
                </strong>
              </div>
            </div>
            <div className="rr-hover-stat">
              <BookOpen size={12} />
              <div>
                <span>Word Count</span>
                <strong>
                  {book.totalWords >= 1000
                    ? `${(book.totalWords / 1000).toFixed(1)}k words`
                    : `${book.totalWords} words`}
                </strong>
              </div>
            </div>
            <div className="rr-hover-stat">
              <Highlighter size={12} />
              <div>
                <span>Highlights &amp; Marks</span>
                <strong>
                  {book.highlights.length} · <Bookmark size={10} style={{ display: 'inline' }} />{' '}
                  {book.bookmarks.length}
                </strong>
              </div>
            </div>
            <div className="rr-hover-stat">
              <Layers size={12} />
              <div>
                <span>Status</span>
                <strong>{statusLabel}</strong>
              </div>
            </div>
          </div>

          <div className="rr-hover-actions">
            <button
              type="button"
              className="rr-btn-primary"
              onClick={() => onOpen(book.id)}
            >
              <BookOpen size={13} />
              <span>{book.progress > 0 && book.progress < 99 ? 'Continue' : 'Read Now'}</span>
            </button>
            <button
              type="button"
              className="rr-icon-btn"
              title="Book details, custom cover & shelves"
              onClick={() => onInspect(book)}
            >
              <SlidersHorizontal size={13} />
            </button>
            {confirmDelete ? (
              <button
                type="button"
                className="rr-btn-danger-sm"
                onClick={() => onDelete(book.id)}
              >
                Confirm
              </button>
            ) : (
              <button
                type="button"
                className="rr-icon-btn is-danger"
                title="Remove book from library"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
