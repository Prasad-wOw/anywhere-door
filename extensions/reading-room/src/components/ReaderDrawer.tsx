import React, { useState } from 'react';
import {
  Bookmark,
  Download,
  Highlighter,
  Image as ImageIcon,
  ListTree,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { BookRecord, EpubTocItem } from '../types/reading';
import { exportQuoteCardPng, formatNotesAsMarkdown } from '../utils/quoteCard';

export interface SearchHit {
  id: string;
  label: string;
  snippet: string;
  chapterIndex?: number;
  pageNumber?: number;
}

export interface PdfOutlineItem {
  id: string;
  title: string;
  pageNumber: number;
  level: number;
}

interface ReaderDrawerProps {
  open: boolean;
  tab: 'toc' | 'highlights' | 'bookmarks' | 'search';
  onTabChange: (tab: 'toc' | 'highlights' | 'bookmarks' | 'search') => void;
  onClose: () => void;
  book: BookRecord;
  epubToc: EpubTocItem[];
  pdfOutline: PdfOutlineItem[];
  activeChapterIndex: number;
  activePageNumber: number;
  searchQuery: string;
  searchHits: SearchHit[];
  searching: boolean;
  onSearchChange: (q: string) => void;
  onJumpToChapter: (chapterIndex: number) => void;
  onJumpToPage: (pageNumber: number) => void;
  onDeleteHighlight: (highlightId: string) => void;
  onUpdateHighlightNote: (highlightId: string, note: string) => void;
  onDeleteBookmark: (bookmarkId: string) => void;
}

export const ReaderDrawer: React.FC<ReaderDrawerProps> = ({
  open,
  tab,
  onTabChange,
  onClose,
  book,
  epubToc,
  pdfOutline,
  activeChapterIndex,
  activePageNumber,
  searchQuery,
  searchHits,
  searching,
  onSearchChange,
  onJumpToChapter,
  onJumpToPage,
  onDeleteHighlight,
  onUpdateHighlightNote,
  onDeleteBookmark,
}) => {
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  if (!open) return null;

  const handleExportMd = () => {
    const md = formatNotesAsMarkdown(book);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${book.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}_notes.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <aside className="rr-drawer">
      <div className="rr-drawer-head">
        <div className="rr-drawer-tabs">
          <button
            type="button"
            className={tab === 'toc' ? 'active' : ''}
            onClick={() => onTabChange('toc')}
            title="Table of Contents"
          >
            <ListTree size={14} />
            <span>Contents</span>
          </button>
          <button
            type="button"
            className={tab === 'highlights' ? 'active' : ''}
            onClick={() => onTabChange('highlights')}
            title="Highlights & Notes"
          >
            <Highlighter size={14} />
            <span>Notes ({book.highlights.length})</span>
          </button>
          <button
            type="button"
            className={tab === 'bookmarks' ? 'active' : ''}
            onClick={() => onTabChange('bookmarks')}
            title="Bookmarks"
          >
            <Bookmark size={14} />
            <span>Marks ({book.bookmarks.length})</span>
          </button>
          <button
            type="button"
            className={tab === 'search' ? 'active' : ''}
            onClick={() => onTabChange('search')}
            title="Search inside book"
          >
            <Search size={14} />
          </button>
        </div>
        <button type="button" className="rr-icon-btn" onClick={onClose} aria-label="Close panel">
          <X size={14} />
        </button>
      </div>

      <div className="rr-drawer-body">
        {tab === 'toc' && (
          <div className="rr-toc-list">
            {book.format === 'epub' ? (
              epubToc.length === 0 ? (
                <p className="rr-muted-hint">No chapters found in this EPUB.</p>
              ) : (
                epubToc.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`rr-toc-item ${
                      item.chapterIndex === activeChapterIndex ? 'active' : ''
                    }`}
                    style={{ paddingLeft: 12 + item.level * 14 }}
                    onClick={() => onJumpToChapter(item.chapterIndex)}
                  >
                    <span>{item.title}</span>
                  </button>
                ))
              )
            ) : pdfOutline.length > 0 ? (
              pdfOutline.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`rr-toc-item ${
                    item.pageNumber === activePageNumber ? 'active' : ''
                  }`}
                  style={{ paddingLeft: 12 + item.level * 14 }}
                  onClick={() => onJumpToPage(item.pageNumber)}
                >
                  <span>{item.title}</span>
                  <small>p.{item.pageNumber}</small>
                </button>
              ))
            ) : (
              <div className="rr-pdf-page-jump-grid">
                {Array.from({ length: Math.max(1, book.totalPages) }, (_, idx) => {
                  const p = idx + 1;
                  return (
                    <button
                      key={p}
                      type="button"
                      className={`rr-page-chip ${p === activePageNumber ? 'active' : ''}`}
                      onClick={() => onJumpToPage(p)}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'highlights' && (
          <div className="rr-notes-panel">
            {book.highlights.length > 0 && (
              <div className="rr-notes-export-bar">
                <button type="button" className="rr-btn-ghost" onClick={handleExportMd}>
                  <Download size={13} />
                  <span>Export All as Markdown</span>
                </button>
              </div>
            )}
            {book.highlights.length === 0 ? (
              <div className="rr-drawer-empty">
                <Highlighter size={24} />
                <p>Select any passage in the book to highlight, add marginalia, or create a quote card.</p>
              </div>
            ) : (
              book.highlights.map((hl) => (
                <div key={hl.id} className={`rr-note-card is-${hl.color}`}>
                  <div
                    className="rr-note-quote"
                    onClick={() => {
                      if (typeof hl.chapterIndex === 'number') onJumpToChapter(hl.chapterIndex);
                      else if (typeof hl.pageNumber === 'number') onJumpToPage(hl.pageNumber);
                    }}
                  >
                    “{hl.text}”
                  </div>
                  {editingNoteId === hl.id ? (
                    <div className="rr-note-edit-box">
                      <textarea
                        rows={2}
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder="Add your thoughts or marginalia..."
                        autoFocus
                      />
                      <div className="rr-note-edit-actions">
                        <button
                          type="button"
                          className="rr-btn-ghost"
                          onClick={() => setEditingNoteId(null)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="rr-btn-primary"
                          onClick={() => {
                            onUpdateHighlightNote(hl.id, noteDraft.trim());
                            setEditingNoteId(null);
                          }}
                        >
                          Save Note
                        </button>
                      </div>
                    </div>
                  ) : (
                    hl.note && <p className="rr-note-body">{hl.note}</p>
                  )}
                  <div className="rr-note-foot">
                    <span>
                      {hl.chapterTitle || (hl.pageNumber ? `Page ${hl.pageNumber}` : 'Excerpt')}
                    </span>
                    <div className="rr-note-actions">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(hl.id);
                          setNoteDraft(hl.note || '');
                        }}
                      >
                        {hl.note ? 'Edit Note' : '+ Note'}
                      </button>
                      <button
                        type="button"
                        title="Download Quote Card PNG"
                        onClick={() => exportQuoteCardPng(book, hl)}
                      >
                        <ImageIcon size={12} />
                      </button>
                      <button
                        type="button"
                        className="is-danger"
                        title="Delete highlight"
                        onClick={() => onDeleteHighlight(hl.id)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'bookmarks' && (
          <div className="rr-notes-panel">
            {book.bookmarks.length === 0 ? (
              <div className="rr-drawer-empty">
                <Bookmark size={24} />
                <p>Use the Bookmark button in the top bar to save your exact reading spot.</p>
              </div>
            ) : (
              book.bookmarks.map((bm) => (
                <div key={bm.id} className="rr-bm-item">
                  <button
                    type="button"
                    className="rr-bm-main"
                    onClick={() => {
                      if (typeof bm.chapterIndex === 'number') onJumpToChapter(bm.chapterIndex);
                      else if (typeof bm.pageNumber === 'number') onJumpToPage(bm.pageNumber);
                    }}
                  >
                    <strong>{bm.label}</strong>
                    <span>{bm.locationLabel}</span>
                  </button>
                  <button
                    type="button"
                    className="rr-icon-btn is-danger"
                    onClick={() => onDeleteBookmark(bm.id)}
                    title="Remove bookmark"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'search' && (
          <div className="rr-search-panel">
            <div className="rr-search-box is-compact">
              <Search size={13} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Find phrase in book..."
                autoFocus
              />
            </div>
            {searching ? (
              <p className="rr-muted-hint">Searching book...</p>
            ) : searchQuery.trim().length < 2 ? (
              <p className="rr-muted-hint">Type at least 2 characters to search.</p>
            ) : searchHits.length === 0 ? (
              <p className="rr-muted-hint">No matches found.</p>
            ) : (
              <div className="rr-search-hits">
                {searchHits.map((hit) => (
                  <button
                    key={hit.id}
                    type="button"
                    className="rr-search-hit"
                    onClick={() => {
                      if (typeof hit.chapterIndex === 'number') onJumpToChapter(hit.chapterIndex);
                      else if (typeof hit.pageNumber === 'number') onJumpToPage(hit.pageNumber);
                    }}
                  >
                    <strong>{hit.label}</strong>
                    <span>{hit.snippet}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
