import React from 'react';
import {
  AlignJustify,
  AlignLeft,
  BookCopy,
  BookOpen,
  BookOpenText,
  Columns2,
  Eye,
  Minus,
  Plus,
  RotateCcw,
  ScrollText,
  Sparkles,
} from 'lucide-react';
import type {
  BookFormat,
  PdfColorFilter,
  ReaderSettings,
  ReadingFont,
  ReadingLayout,
  ReadingTheme,
} from '../types/reading';

interface ReaderAppearancePopoverProps {
  format: BookFormat;
  settings: ReaderSettings;
  onChange: (patch: Partial<ReaderSettings>) => void;
}

const THEMES: { id: ReadingTheme; label: string; bg: string; fg: string }[] = [
  { id: 'paper', label: 'Paper', bg: '#ffffff', fg: '#18181b' },
  { id: 'ivory', label: 'Ivory', bg: '#fbf7ee', fg: '#2d261d' },
  { id: 'sepia', label: 'Sepia', bg: '#f2e5cf', fg: '#3b2b1a' },
  { id: 'forest', label: 'Forest', bg: '#13211a', fg: '#d6e5db' },
  { id: 'slate', label: 'Slate', bg: '#1e2430', fg: '#dce3ee' },
  { id: 'midnight', label: 'Midnight', bg: '#0c0c0e', fg: '#e4e4e7' },
];

const FONTS: { id: ReadingFont; label: string; sample: string }[] = [
  { id: 'serif', label: 'Literata Serif', sample: 'Aa' },
  { id: 'sans', label: 'Modern Sans', sample: 'Aa' },
  { id: 'garamond', label: 'Classic Book', sample: 'Aa' },
  { id: 'mono', label: 'Editorial Mono', sample: 'Aa' },
  { id: 'dyslexic', label: 'Clear Sans', sample: 'Aa' },
];

const PDF_FILTERS: { id: PdfColorFilter; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: 'warm', label: 'Warm Paper' },
  { id: 'sepia', label: 'Sepia' },
  { id: 'night', label: 'Night Invert' },
];

export const ReaderAppearancePopover: React.FC<ReaderAppearancePopoverProps> = ({
  format,
  settings,
  onChange,
}) => {
  return (
    <div className="rr-appearance-popover" onClick={(e) => e.stopPropagation()}>
      <div className="rr-pop-section">
        <span className="rr-pop-label">Reading Theme</span>
        <div className="rr-theme-grid">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`rr-theme-swatch ${settings.theme === t.id ? 'active' : ''}`}
              style={{ background: t.bg, color: t.fg }}
              onClick={() => onChange({ theme: t.id })}
            >
              <span>Aa</span>
              <small>{t.label}</small>
            </button>
          ))}
        </div>
      </div>

      <div className="rr-pop-section">
        <span className="rr-pop-label">Page Layout</span>
        <div className="rr-layout-pills">
          {(
            [
              ['scroll', 'Scroll', ScrollText],
              ['page', 'Single Page', BookOpen],
              ['spread', '2-Page Spread', Columns2],
              ['book', 'Book View', BookOpenText],
            ] as [ReadingLayout, string, React.FC<any>][]
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              className={`rr-layout-pill ${settings.layout === id ? 'active' : ''}`}
              onClick={() => onChange({ layout: id })}
            >
              <Icon size={13} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {(settings.layout === 'spread' || settings.layout === 'book') && (
          <button
            type="button"
            className={`rr-toggle-chip rr-cover-toggle ${settings.bookShowCover ? 'active' : ''}`}
            onClick={() => onChange({ bookShowCover: !settings.bookShowCover })}
            title="Display page 1 alone as a front cover before 2-page spreads"
          >
            <BookCopy size={13} />
            <span>First Page as Cover</span>
            <small>{settings.bookShowCover ? 'On' : 'Off'}</small>
          </button>
        )}
      </div>

      {format === 'epub' ? (
        <>
          <div className="rr-pop-section">
            <span className="rr-pop-label">Typeface</span>
            <div className="rr-font-chips">
              {FONTS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`rr-font-chip is-${f.id} ${settings.font === f.id ? 'active' : ''}`}
                  onClick={() => onChange({ font: f.id })}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rr-pop-sliders">
            <label className="rr-slider-row">
              <span>Font Size ({settings.fontSize}px)</span>
              <input
                type="range"
                min={13}
                max={30}
                step={1}
                value={settings.fontSize}
                onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
              />
            </label>

            <label className="rr-slider-row">
              <span>Line Spacing ({settings.lineHeight.toFixed(2)})</span>
              <input
                type="range"
                min={1.25}
                max={2.2}
                step={0.05}
                value={settings.lineHeight}
                onChange={(e) => onChange({ lineHeight: Number(e.target.value) })}
              />
            </label>

            <label className="rr-slider-row">
              <span>Page Width ({settings.pageWidth}px)</span>
              <input
                type="range"
                min={540}
                max={1000}
                step={20}
                value={settings.pageWidth}
                onChange={(e) => onChange({ pageWidth: Number(e.target.value) })}
              />
            </label>
          </div>

          <div className="rr-pop-row-split">
            <div className="rr-segmented">
              <button
                type="button"
                className={settings.textAlign === 'left' ? 'active' : ''}
                onClick={() => onChange({ textAlign: 'left' })}
                title="Align Left"
              >
                <AlignLeft size={13} />
              </button>
              <button
                type="button"
                className={settings.textAlign === 'justify' ? 'active' : ''}
                onClick={() => onChange({ textAlign: 'justify' })}
                title="Justify"
              >
                <AlignJustify size={13} />
              </button>
            </div>

            <button
              type="button"
              className={`rr-toggle-chip ${settings.bionicReading ? 'active' : ''}`}
              onClick={() => onChange({ bionicReading: !settings.bionicReading })}
              title="Bold opening letters for faster focus"
            >
              <Sparkles size={13} />
              <span>Bionic Focus</span>
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="rr-pop-section">
            <div className="rr-zoom-row-head">
              <span className="rr-pop-label">
                {settings.layout === 'book'
                  ? `Book Zoom (${Math.round((settings.pdfZoom / 1.2) * 100)}%)`
                  : `PDF Zoom (${Math.round(settings.pdfZoom * 100)}%)`}
              </span>
              <div className="rr-zoom-btns">
                <button
                  type="button"
                  title="Zoom Out (Ctrl -)"
                  onClick={() =>
                    onChange({
                      pdfZoom: Math.max(0.5, Math.round(settings.pdfZoom * 0.88 * 100) / 100),
                    })
                  }
                >
                  <Minus size={12} />
                </button>
                <button
                  type="button"
                  title="Reset Zoom (Ctrl 0)"
                  onClick={() => onChange({ pdfZoom: 1.2 })}
                >
                  <RotateCcw size={11} />
                </button>
                <button
                  type="button"
                  title="Zoom In (Ctrl +)"
                  onClick={() =>
                    onChange({
                      pdfZoom: Math.min(2.8, Math.round(settings.pdfZoom * 1.14 * 100) / 100),
                    })
                  }
                >
                  <Plus size={12} />
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.8}
              step={0.05}
              value={settings.pdfZoom}
              onChange={(e) => onChange({ pdfZoom: Number(e.target.value) })}
              style={{ width: '100%' }}
            />
          </div>

          <div className="rr-pop-section">
            <span className="rr-pop-label">PDF Page Tint</span>
            <div className="rr-layout-pills">
              {PDF_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`rr-layout-pill ${settings.pdfFilter === f.id ? 'active' : ''}`}
                  onClick={() => onChange({ pdfFilter: f.id })}
                >
                  <span>{f.label}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="rr-pop-section rr-pop-extras">
        <button
          type="button"
          className={`rr-toggle-chip ${settings.readingRuler ? 'active' : ''}`}
          onClick={() => onChange({ readingRuler: !settings.readingRuler })}
        >
          <Eye size={13} />
          <span>Reading Guide Ruler</span>
        </button>
      </div>
    </div>
  );
};
