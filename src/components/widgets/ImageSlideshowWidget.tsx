import React, { memo, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ImagePlus, Link2, Pause, Play, Trash2 } from 'lucide-react';
import type { CanvasObject, SlideshowSlide } from '../../types/anywhere';
import { useAppState } from '../../state/AppStateContext';
import { loadCachedRemoteAssetUrl, pickBrowserFiles, saveBrowserFile } from '../../utils/webStorage';
import { useResolvedMediaUrl } from '../../hooks/useResolvedMediaUrl';
import { uid } from '../../utils/fileUrl';

const SlideImage: React.FC<{ src: string; fit: 'cover' | 'contain'; alt?: string }> = memo(
  ({ src, fit, alt }) => {
    const resolved = useResolvedMediaUrl(src);
    if (!resolved) return <div className="ad-empty-hint">Loading image...</div>;
    return (
      <img
        src={resolved}
        alt={alt || ''}
        className="ad-slideshow-img"
        style={{ objectFit: fit }}
        draggable={false}
        decoding="async"
      />
    );
  }
);

export const ImageSlideshowWidget: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const { activeSpace, updateObject } = useAppState();
  const cfg = obj.widgetConfig || {};
  const slides: SlideshowSlide[] = cfg.slides || [];
  const intervalSec = Math.max(2, Number(cfg.intervalSec ?? 5));
  const fit: 'cover' | 'contain' = cfg.fit === 'contain' ? 'contain' : 'cover';

  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(cfg.autoPlay !== false);
  const [urlOpen, setUrlOpen] = useState(false);
  const [urlInput, setUrlInput] = useState('');

  useEffect(() => {
    if (index >= slides.length && slides.length > 0) setIndex(0);
  }, [slides.length, index]);

  // Preload upcoming slide into asset cache for zero-flicker transitions
  useEffect(() => {
    if (slides.length <= 1) return;
    const nextSlide = slides[(index + 1) % slides.length];
    if (nextSlide?.src) {
      void loadCachedRemoteAssetUrl(nextSlide.src);
    }
  }, [index, slides]);

  useEffect(() => {
    if (!playing || slides.length <= 1) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % slides.length);
    }, intervalSec * 1000);
    return () => window.clearInterval(id);
  }, [playing, slides.length, intervalSec]);

  const setSlides = (next: SlideshowSlide[]) => {
    updateObject(activeSpace.id, obj.id, {
      widgetConfig: { ...cfg, slides: next },
    });
  };

  const handleAddLocalImages = async () => {
    const picked = await pickBrowserFiles({ accept: 'image/*', multiple: true });
    if (picked.length === 0) return;
    const added: SlideshowSlide[] = [];
    for (const f of picked) {
      const saved = await saveBrowserFile(f);
      added.push({ id: uid('slide'), src: saved.uri, caption: f.name });
    }
    setSlides([...slides, ...added]);
  };

  const handleAddUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const u = urlInput.trim();
    if (!u) return;
    setSlides([...slides, { id: uid('slide'), src: u }]);
    setUrlInput('');
    setUrlOpen(false);
  };

  const current = slides[index];

  return (
    <div className="ad-widget-card ad-slideshow-widget">
      <div className="ad-slideshow-stage">
        {current ? (
          <SlideImage src={current.src} fit={fit} alt={current.caption} />
        ) : (
          <div className="ad-slideshow-empty">
            <ImagePlus size={28} opacity={0.45} />
            <span>Add photos to start slideshow</span>
            <div className="ad-slideshow-empty-btns">
              <button type="button" className="ad-btn-primary" onClick={handleAddLocalImages}>
                Upload Photos
              </button>
              <button type="button" className="ad-btn-ghost" onClick={() => setUrlOpen((v) => !v)}>
                Paste URL
              </button>
            </div>
          </div>
        )}

        {/* Top overlay controls */}
        <div className="ad-slideshow-top-bar">
          <span className="ad-slideshow-counter">
            {slides.length > 0 ? `${index + 1} / ${slides.length}` : 'Slideshow'}
          </span>
          <div className="ad-head-actions">
            <button
              type="button"
              className="ad-slide-icon-btn"
              onClick={handleAddLocalImages}
              title="Add local photos"
            >
              <ImagePlus size={13} />
            </button>
            <button
              type="button"
              className="ad-slide-icon-btn"
              onClick={() => setUrlOpen((v) => !v)}
              title="Add image URL"
            >
              <Link2 size={13} />
            </button>
            {slides.length > 1 && (
              <button
                type="button"
                className="ad-slide-icon-btn"
                onClick={() => setPlaying((p) => !p)}
                title={playing ? 'Pause' : 'Play'}
              >
                {playing ? <Pause size={13} /> : <Play size={13} />}
              </button>
            )}
            {current && (
              <button
                type="button"
                className="ad-slide-icon-btn"
                onClick={() => setSlides(slides.filter((s) => s.id !== current.id))}
                title="Remove current slide"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>

        {urlOpen && (
          <form className="ad-slideshow-url-bar" onSubmit={handleAddUrl}>
            <input
              type="text"
              placeholder="https://example.com/photo.jpg"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              autoFocus
            />
            <button type="submit" className="ad-btn-primary">
              Add
            </button>
          </form>
        )}

        {slides.length > 1 && (
          <>
            <button
              type="button"
              className="ad-slide-nav prev"
              onClick={() => setIndex((i) => (i - 1 + slides.length) % slides.length)}
              aria-label="Previous slide"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="ad-slide-nav next"
              onClick={() => setIndex((i) => (i + 1) % slides.length)}
              aria-label="Next slide"
            >
              <ChevronRight size={16} />
            </button>
            <div className="ad-slide-dots">
              {slides.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  className={i === index ? 'active' : ''}
                  onClick={() => setIndex(i)}
                  aria-label={`Slide ${i + 1}`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
