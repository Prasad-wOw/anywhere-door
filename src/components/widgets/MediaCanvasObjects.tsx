import React, { memo, useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  Film,
  Frame,
  Globe,
  Image as ImageIcon,
  Link2,
  Maximize2,
  Music as MusicIcon,
  Pause,
  Pencil,
  PictureInPicture2,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Upload,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { CanvasObject, ClassicalFrameStyle } from '../../types/anywhere';
import { useAppState } from '../../state/AppStateContext';
import { useResolvedMediaUrl } from '../../hooks/useResolvedMediaUrl';
import {
  buildLocalEmbedProxyUrl,
  checkWebEmbedBlocked,
  isChromeExtensionContext,
  resolveMusicProvider,
  resolveVideoProvider,
  resolveWebEmbedTarget,
} from '../../utils/mediaProviders';
import { extractAudioMetadata, type AudioMetadataInfo } from '../../utils/audioCover';
import {
  pickBrowserFiles,
  preloadLocalFileWithProgress,
  preloadRemoteMediaWithProgress,
} from '../../utils/webStorage';
import { SmartIcon } from '../SmartIcon';

export const CLASSICAL_FRAME_PRESETS: Array<{ id: ClassicalFrameStyle; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'polaroid', label: 'Polaroid' },
  { id: 'museum-gold', label: 'Museum Gold' },
  { id: 'walnut-classic', label: 'Classic Walnut' },
  { id: 'gallery-black', label: 'Gallery Noir' },
  { id: 'vintage-brass', label: 'Antique Brass' },
];

function normalizeMediaWebUrl(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function fmtMediaTime(sec: number): string {
  if (!sec || !Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/* ---------------- SHARED MEDIA SOURCE PICKER (LOCAL FILE / ONLINE URL) ---------------- */
const MediaSourcePicker: React.FC<{
  kindLabel: string;
  Icon: React.FC<any>;
  accept: string;
  urlPlaceholder: string;
  hintText: string;
  initialMode?: 'local' | 'url';
  initialUrl?: string;
  onSelectLocalFile: (file: File) => void | Promise<void>;
  onSelectUrl: (url: string) => void | Promise<void>;
  onCancel?: () => void;
}> = ({
  kindLabel,
  Icon,
  accept,
  urlPlaceholder,
  hintText,
  initialMode = 'local',
  initialUrl = '',
  onSelectLocalFile,
  onSelectUrl,
  onCancel,
}) => {
  const [mode, setMode] = useState<'local' | 'url'>(initialMode);
  const [urlVal, setUrlVal] = useState(initialUrl);
  const [dragOver, setDragOver] = useState(false);

  const pickFile = async () => {
    const picked = await pickBrowserFiles({ accept });
    if (picked[0]) await onSelectLocalFile(picked[0]);
  };

  const submitUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeMediaWebUrl(urlVal);
    if (!normalized) return;
    await onSelectUrl(normalized);
  };

  return (
    <div
      className="ad-media-setup"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="ad-media-setup-head">
        <div className="ad-media-setup-title">
          <Icon size={14} style={{ color: 'var(--accent)' }} />
          <span>{kindLabel} Source</span>
        </div>
        {onCancel && (
          <button
            type="button"
            className="ad-icon-ghost-btn"
            onClick={onCancel}
            aria-label="Cancel source change"
            title="Back"
          >
            <X size={13} />
          </button>
        )}
      </div>

      <div className="ad-media-source-tabs">
        <button
          type="button"
          className={`ad-pill-tab ${mode === 'local' ? 'active' : ''}`}
          onClick={() => setMode('local')}
        >
          <Upload size={11} /> Local File
        </button>
        <button
          type="button"
          className={`ad-pill-tab ${mode === 'url' ? 'active' : ''}`}
          onClick={() => setMode('url')}
        >
          <Link2 size={11} /> Online URL
        </button>
      </div>

      {mode === 'local' ? (
        <div
          className={`ad-media-dropzone ${dragOver ? 'is-drag-over' : ''}`}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('Files')) {
              e.preventDefault();
              e.stopPropagation();
              setDragOver(true);
            }
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={async (e) => {
            if (e.dataTransfer.files && e.dataTransfer.files[0]) {
              e.preventDefault();
              e.stopPropagation();
              setDragOver(false);
              await onSelectLocalFile(e.dataTransfer.files[0]);
            }
          }}
        >
          <Upload size={18} opacity={0.65} />
          <span className="ad-media-drop-text">{hintText}</span>
          <button type="button" className="ad-btn-primary" onClick={pickFile}>
            Choose {kindLabel}
          </button>
        </div>
      ) : (
        <form className="ad-media-url-form" onSubmit={submitUrl}>
          <input
            type="text"
            placeholder={urlPlaceholder}
            value={urlVal}
            onChange={(e) => setUrlVal(e.target.value)}
            autoFocus
            required
          />
          <button type="submit" className="ad-btn-primary">
            Load {kindLabel}
          </button>
        </form>
      )}
    </div>
  );
};

/* ---------------- PHOTO (CANVAS OBJECT + WIDGET WITH CLASSICAL FRAMES) ---------------- */
export const PhotoCanvasObject: React.FC<{ obj: CanvasObject }> = memo(({ obj }) => {
  const raw = obj.mediaUrl || obj.target || '';
  const src = useResolvedMediaUrl(raw);
  const frameStyle: ClassicalFrameStyle = obj.frameStyle || (obj.showFrame ? 'polaroid' : 'none');

  return (
    <div className={`ad-photo-object ad-photo-frame is-frame-${frameStyle}`}>
      {src ? (
        <div className="ad-photo-mat">
          <img
            src={src}
            alt={obj.title || 'Photo'}
            className="ad-photo-img"
            draggable={false}
            loading="lazy"
            decoding="async"
          />
        </div>
      ) : (
        <div className="ad-empty-hint">No image selected</div>
      )}
    </div>
  );
});

export const PhotoWidget: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const { activeSpace, updateObject, importBrowserFiles, runWithSpaceLoadingBar } = useAppState();
  const cfg = obj.widgetConfig || {};
  const raw = String(cfg.mediaUrl || obj.mediaUrl || '');
  const src = useResolvedMediaUrl(raw);
  const frameStyle: ClassicalFrameStyle = cfg.frameStyle || obj.frameStyle || 'none';
  const fit: 'contain' | 'cover' = cfg.fit === 'cover' ? 'cover' : 'contain';
  const caption: string = typeof cfg.caption === 'string' ? cfg.caption : '';
  const [configuring, setConfiguring] = useState(false);

  const patchCfg = (patch: Record<string, any>, extraObjPatch?: Partial<CanvasObject>) => {
    updateObject(activeSpace.id, obj.id, {
      ...extraObjPatch,
      widgetConfig: { ...cfg, ...patch },
    });
  };

  const loadLocalPhoto = async (file: File) => {
    setConfiguring(false);
    await runWithSpaceLoadingBar(`Loading "${file.name}"...`, async (setP) => {
      await importBrowserFiles([file], { room: 'photo' });
      const saved = await preloadLocalFileWithProgress(file, setP, { room: 'photo' });
      patchCfg(
        { mediaSource: 'local', mediaUrl: saved.uri },
        { title: file.name, mediaSource: 'local', mediaUrl: saved.uri }
      );
    });
  };

  const loadUrlPhoto = async (url: string) => {
    setConfiguring(false);
    await runWithSpaceLoadingBar('Loading photo...', async (setP) => {
      await preloadRemoteMediaWithProgress(url, setP);
      patchCfg(
        { mediaSource: 'url', mediaUrl: url },
        { mediaSource: 'url', mediaUrl: url }
      );
    });
  };

  if (!raw || configuring) {
    return (
      <div className="ad-widget-card ad-media-widget-card">
        <MediaSourcePicker
          kindLabel="Photo"
          Icon={ImageIcon}
          accept="image/*"
          urlPlaceholder="https://example.com/photo.jpg"
          hintText="Drop an image here or pick a local file"
          initialMode={cfg.mediaSource === 'url' ? 'url' : 'local'}
          initialUrl={cfg.mediaSource === 'url' ? raw : ''}
          onSelectLocalFile={loadLocalPhoto}
          onSelectUrl={loadUrlPhoto}
          onCancel={raw ? () => setConfiguring(false) : undefined}
        />
      </div>
    );
  }

  return (
    <div
      className={`ad-photo-widget-shell ad-photo-frame is-frame-${frameStyle}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault();
      }}
      onDrop={async (e) => {
        const f = e.dataTransfer.files?.[0];
        if (f && f.type.startsWith('image/')) {
          e.preventDefault();
          e.stopPropagation();
          await loadLocalPhoto(f);
        }
      }}
    >
      <div className="ad-photo-mat">
        {src ? (
          <img
            src={src}
            alt={obj.title || 'Photo'}
            className={`ad-photo-img ${fit === 'cover' ? 'is-cover' : 'is-contain'}`}
            draggable={false}
          />
        ) : (
          <div className="ad-empty-hint">Loading photo...</div>
        )}
      </div>
      {frameStyle === 'polaroid' && caption && (
        <div className="ad-polaroid-caption">{caption}</div>
      )}

      {/* Subtle hover controls */}
      <div
        className="ad-media-hover-bar"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <select
          className="ad-media-mini-select"
          value={frameStyle}
          onChange={(e) => {
            const nextFrame = e.target.value as ClassicalFrameStyle;
            patchCfg({ frameStyle: nextFrame }, { frameStyle: nextFrame });
          }}
          title="Classical frame style"
          aria-label="Frame style"
        >
          {CLASSICAL_FRAME_PRESETS.map((f) => (
            <option key={f.id} value={f.id}>
              Frame: {f.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="ad-media-hover-btn"
          onClick={() => patchCfg({ fit: fit === 'cover' ? 'contain' : 'cover' })}
          title={fit === 'cover' ? 'Switch to Fit (no crop)' : 'Switch to Fill frame'}
          aria-label="Toggle image fit"
        >
          <Frame size={12} />
        </button>
        <button
          type="button"
          className="ad-media-hover-btn"
          onClick={() => setConfiguring(true)}
          title="Change photo source"
          aria-label="Change photo source"
        >
          <Pencil size={12} />
        </button>
      </div>
    </div>
  );
};

/* ---------------- GIF ---------------- */
export const GifCanvasObject: React.FC<{ obj: CanvasObject }> = memo(({ obj }) => {
  const { launchTarget } = useAppState();
  const raw = obj.mediaUrl || obj.target || '';
  const src = useResolvedMediaUrl(raw);

  return (
    <div className="ad-gif-object transparent-bg">
      {src ? (
        <img
          src={src}
          alt={obj.title || 'GIF'}
          className="ad-photo-img"
          draggable={false}
          loading="lazy"
          decoding="async"
        />
      ) : (
        <div className="ad-empty-hint">No GIF</div>
      )}
      {obj.commonsMeta?.pageUrl && (
        <button
          type="button"
          className="ad-commons-badge"
          title={`${obj.commonsMeta.license} · Click to view source`}
          onClick={(e) => {
            e.stopPropagation();
            launchTarget(obj.commonsMeta!.pageUrl);
          }}
        >
          {obj.commonsMeta.license}
        </button>
      )}
    </div>
  );
});

/* ---------------- EMOJI ---------------- */
export function emojiToNotoCodepoints(emoji: string): string {
  const cps: string[] = [];
  for (const ch of Array.from(emoji)) {
    const cp = ch.codePointAt(0);
    if (!cp || cp === 0xfe0f) continue;
    cps.push(cp.toString(16));
  }
  return cps.join('_');
}

export const EmojiCanvasObject: React.FC<{ obj: CanvasObject }> = memo(({ obj }) => {
  const [notoFallback, setNotoFallback] = useState(false);
  const notoRaw =
    obj.mediaSource === 'noto-animated' && !notoFallback
      ? obj.mediaUrl ||
        `https://fonts.gstatic.com/s/e/notoemoji/latest/${emojiToNotoCodepoints(obj.emojiChar || '😀')}/512.gif`
      : '';
  const resolvedNotoUrl = useResolvedMediaUrl(notoRaw);

  if (obj.mediaSource === 'noto-animated' && !notoFallback && resolvedNotoUrl) {
    return (
      <div className="ad-emoji-object transparent-bg">
        <img
          src={resolvedNotoUrl}
          alt={obj.emojiChar || 'emoji'}
          className="ad-photo-img"
          draggable={false}
          loading="lazy"
          decoding="async"
          onError={() => setNotoFallback(true)}
        />
      </div>
    );
  }

  const baseFontSize = Math.min(obj.width, obj.height) * 0.78;
  return (
    <div
      className="ad-emoji-object transparent-bg"
      style={{
        fontFamily: "'Segoe UI Emoji', 'Apple Color Emoji', sans-serif",
        fontSize: `${baseFontSize}px`,
        lineHeight: 1,
      }}
    >
      <span>{obj.emojiVariant || obj.emojiChar || '✨'}</span>
    </div>
  );
});

/* ---------------- VIDEO (CANVAS OBJECT + WIDGET) ---------------- */
export const VideoCanvasObject: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const { launchTarget } = useAppState();
  const raw = obj.mediaUrl || obj.target || '';
  const info = resolveVideoProvider(raw);
  const resolvedLocal = useResolvedMediaUrl(info.embedUrl ? '' : raw);

  return (
    <div className="ad-widget-card ad-video-object">
      <div className="ad-widget-head">
        <span className="ad-widget-title">{obj.title || info.title}</span>
        {/^https?:\/\//i.test(raw) && (
          <button
            type="button"
            className="ad-chip-btn"
            onClick={() => launchTarget(raw)}
            title="Open in Browser (if provider restricts embedded playback)"
          >
            <ExternalLink size={11} /> Browser
          </button>
        )}
      </div>
      <div className="ad-video-stage">
        {info.embedUrl ? (
          <iframe
            src={info.embedUrl}
            title={obj.title || info.title}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            className="ad-embed-frame"
          />
        ) : resolvedLocal ? (
          <video src={resolvedLocal} controls className="ad-video-el" />
        ) : (
          <div className="ad-empty-hint">No video selected</div>
        )}
      </div>
    </div>
  );
};

export const VideoWidget: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const { activeSpace, updateObject, importBrowserFiles, runWithSpaceLoadingBar, launchTarget } =
    useAppState();
  const cfg = obj.widgetConfig || {};
  const raw = String(cfg.mediaUrl || obj.mediaUrl || '');
  const info = resolveVideoProvider(raw);
  const resolvedLocal = useResolvedMediaUrl(info.embedUrl ? '' : raw);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [configuring, setConfiguring] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const loop = Boolean(cfg.loop);
  const playbackRate = Number(cfg.playbackRate || 1);
  const fit: 'contain' | 'cover' = cfg.fit === 'cover' ? 'cover' : 'contain';

  const patchCfg = (patch: Record<string, any>, extraObjPatch?: Partial<CanvasObject>) => {
    updateObject(activeSpace.id, obj.id, {
      ...extraObjPatch,
      widgetConfig: { ...cfg, ...patch },
    });
  };

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, resolvedLocal]);

  const loadLocalVideo = async (file: File) => {
    setConfiguring(false);
    await runWithSpaceLoadingBar(`Loading "${file.name}"...`, async (setP) => {
      await importBrowserFiles([file], { room: 'video' });
      const saved = await preloadLocalFileWithProgress(file, setP, { room: 'video' });
      patchCfg(
        { mediaSource: 'local', mediaUrl: saved.uri },
        { title: file.name, mediaSource: 'local', mediaUrl: saved.uri }
      );
    });
  };

  const loadUrlVideo = async (url: string) => {
    setConfiguring(false);
    const parsed = resolveVideoProvider(url);
    const displayName =
      parsed.embedUrl ? parsed.title : url.split('/').pop()?.split('?')[0] || 'Video Stream';
    patchCfg(
      { mediaSource: 'url', mediaUrl: url },
      { title: displayName, mediaSource: 'url', mediaUrl: url }
    );
  };

  if (!raw || configuring) {
    return (
      <div className="ad-widget-card ad-video-object">
        <MediaSourcePicker
          kindLabel="Video"
          Icon={Film}
          accept="video/*"
          urlPlaceholder="YouTube, Vimeo, Instagram, or .mp4 URL..."
          hintText="Drop a video file here or choose from your device"
          initialMode={cfg.mediaSource === 'url' ? 'url' : 'local'}
          initialUrl={cfg.mediaSource === 'url' ? raw : ''}
          onSelectLocalFile={loadLocalVideo}
          onSelectUrl={loadUrlVideo}
          onCancel={raw ? () => setConfiguring(false) : undefined}
        />
      </div>
    );
  }

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  };

  return (
    <div ref={stageRef} className="ad-widget-card ad-video-object">
      <div className="ad-widget-head">
        <span className="ad-widget-title ad-truncate">
          <Film size={13} style={{ marginRight: 5, verticalAlign: -2, color: 'var(--accent)' }} />
          {obj.title || info.title || 'Video'}
        </span>
        <div className="ad-head-actions">
          {!info.embedUrl && (
            <>
              <select
                className="ad-video-rate-select"
                value={playbackRate}
                onChange={(e) => patchCfg({ playbackRate: Number(e.target.value) })}
                title="Playback speed"
                aria-label="Playback speed"
              >
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
                  <option key={r} value={r}>
                    {r}x
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={`ad-icon-ghost-btn ${loop ? 'active' : ''}`}
                onClick={() => patchCfg({ loop: !loop })}
                title="Toggle loop"
                aria-label="Toggle loop"
              >
                <Repeat size={12} />
              </button>
              <button
                type="button"
                className={`ad-icon-ghost-btn ${fit === 'cover' ? 'active' : ''}`}
                onClick={() => patchCfg({ fit: fit === 'cover' ? 'contain' : 'cover' })}
                title={fit === 'cover' ? 'Fit video inside frame' : 'Fill video frame'}
                aria-label="Toggle video fit"
              >
                <Frame size={12} />
              </button>
            </>
          )}
          {/^https?:\/\//i.test(raw) && (
            <button
              type="button"
              className="ad-chip-btn"
              onClick={() => launchTarget(raw)}
              title="Open in Browser"
            >
              <ExternalLink size={11} /> Browser
            </button>
          )}
          <button
            type="button"
            className="ad-icon-ghost-btn"
            onClick={() => setConfiguring(true)}
            title="Change video source"
            aria-label="Change video source"
          >
            <Pencil size={12} />
          </button>
        </div>
      </div>

      <div className="ad-video-stage ad-video-widget-stage">
        {info.embedUrl ? (
          <iframe
            src={info.embedUrl}
            title={obj.title || info.title}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            className="ad-embed-frame"
          />
        ) : resolvedLocal ? (
          <>
            <video
              ref={videoRef}
              src={resolvedLocal}
              loop={loop}
              muted={muted}
              className={`ad-video-el ${fit === 'cover' ? 'is-cover' : ''}`}
              onClick={togglePlay}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
              onTimeUpdate={() => setCurrentTime(videoRef.current?.currentTime || 0)}
              onLoadedMetadata={() => setDuration(videoRef.current?.duration || 0)}
            />
            {!playing && (
              <button
                type="button"
                className="ad-video-center-play"
                onClick={togglePlay}
                aria-label="Play video"
              >
                <Play size={22} />
              </button>
            )}
          </>
        ) : (
          <div className="ad-empty-hint">Loading video...</div>
        )}
      </div>

      {!info.embedUrl && resolvedLocal && (
        <div className="ad-video-controls-bar" onMouseDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="ad-music-play-btn ad-video-play-btn"
            onClick={togglePlay}
            aria-label={playing ? 'Pause' : 'Play'}
          >
            {playing ? <Pause size={12} /> : <Play size={12} />}
          </button>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.1}
            value={currentTime}
            onChange={(e) => {
              const t = Number(e.target.value);
              if (videoRef.current) videoRef.current.currentTime = t;
              setCurrentTime(t);
            }}
            className="ad-music-range"
            aria-label="Seek video"
          />
          <span className="ad-music-time">
            {fmtMediaTime(currentTime)}/{fmtMediaTime(duration)}
          </span>
          <button
            type="button"
            className="ad-icon-ghost-btn"
            onClick={() => {
              const nextMuted = !muted;
              setMuted(nextMuted);
              if (videoRef.current) videoRef.current.muted = nextMuted;
            }}
            title={muted ? 'Unmute' : 'Mute'}
            aria-label={muted ? 'Unmute' : 'Mute'}
          >
            {muted || volume === 0 ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(e) => {
              const nextV = Number(e.target.value);
              setVolume(nextV);
              setMuted(nextV === 0);
              if (videoRef.current) {
                videoRef.current.volume = nextV;
                videoRef.current.muted = nextV === 0;
              }
            }}
            className="ad-media-vol-range"
            aria-label="Volume"
          />
          {typeof document !== 'undefined' && (document as any).pictureInPictureEnabled && (
            <button
              type="button"
              className="ad-icon-ghost-btn"
              onClick={() => {
                const v = videoRef.current as any;
                if (!v) return;
                if ((document as any).pictureInPictureElement) {
                  void (document as any).exitPictureInPicture?.();
                } else {
                  void v.requestPictureInPicture?.();
                }
              }}
              title="Picture-in-Picture"
              aria-label="Picture in Picture"
            >
              <PictureInPicture2 size={13} />
            </button>
          )}
          <button
            type="button"
            className="ad-icon-ghost-btn"
            onClick={() => {
              const el = videoRef.current || stageRef.current;
              void el?.requestFullscreen?.();
            }}
            title="Fullscreen"
            aria-label="Fullscreen video"
          >
            <Maximize2 size={13} />
          </button>
        </div>
      )}
    </div>
  );
};

/* ---------------- MUSIC (CANVAS OBJECT + WIDGET) ---------------- */
export const MusicCanvasObject: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const { launchTarget } = useAppState();
  const raw = obj.mediaUrl || obj.target || '';
  const info = resolveMusicProvider(raw);
  const resolvedAudio = useResolvedMediaUrl(info.embedUrl ? '' : raw);
  const [meta, setMeta] = useState<AudioMetadataInfo>({});
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);

  const isLocal = info.provider === 'direct' && raw && !/^https?:\/\//i.test(raw);

  useEffect(() => {
    if (!isLocal) return;
    extractAudioMetadata(raw).then(setMeta);
  }, [raw, isLocal]);

  if (info.embedUrl) {
    return (
      <div className="ad-widget-card ad-music-embed-card">
        <div className="ad-widget-head">
          <span className="ad-widget-title">{obj.title || info.title}</span>
          <button
            type="button"
            className="ad-chip-btn"
            onClick={() => launchTarget(raw)}
            title="Open in Browser"
          >
            <ExternalLink size={11} /> Open
          </button>
        </div>
        <iframe
          src={info.embedUrl}
          title={obj.title || info.title}
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          className="ad-embed-frame"
        />
      </div>
    );
  }

  const trackTitle = meta.title || obj.title || raw.split(/[\\/]/).pop() || 'Audio Track';
  const artistName = meta.artist || (isLocal ? 'Local Audio' : 'Audio URL');

  return (
    <div className="ad-widget-card ad-music-player-card">
      <audio
        ref={audioRef}
        src={resolvedAudio}
        onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime || 0)}
        onLoadedMetadata={() => setDuration(audioRef.current?.duration || 0)}
        onEnded={() => setPlaying(false)}
      />
      <div className="ad-music-cover">
        {meta.coverDataUrl ? (
          <img src={meta.coverDataUrl} alt={trackTitle} />
        ) : (
          <MusicIcon size={28} opacity={0.6} />
        )}
      </div>
      <div className="ad-music-info">
        <div className="ad-music-track" title={trackTitle}>
          {trackTitle}
        </div>
        <div className="ad-music-artist">{artistName}</div>
        <div className="ad-music-scrubber-row">
          <button
            type="button"
            className="ad-music-play-btn"
            onClick={() => {
              if (!audioRef.current) return;
              if (playing) {
                audioRef.current.pause();
                setPlaying(false);
              } else {
                audioRef.current.play().catch(() => {});
                setPlaying(true);
              }
            }}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <input
            type="range"
            min={0}
            max={duration || 100}
            value={currentTime}
            onChange={(e) => {
              const t = Number(e.target.value);
              if (audioRef.current) audioRef.current.currentTime = t;
              setCurrentTime(t);
            }}
            className="ad-music-range"
          />
          <span className="ad-music-time">
            {fmtMediaTime(currentTime)}/{fmtMediaTime(duration)}
          </span>
          <Volume2 size={13} opacity={0.6} />
        </div>
      </div>
    </div>
  );
};

export const MusicWidget: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const { activeSpace, updateObject, importBrowserFiles, runWithSpaceLoadingBar, launchTarget } =
    useAppState();
  const cfg = obj.widgetConfig || {};
  const raw = String(cfg.mediaUrl || obj.mediaUrl || '');
  const info = resolveMusicProvider(raw);
  const resolvedAudio = useResolvedMediaUrl(info.embedUrl ? '' : raw);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [configuring, setConfiguring] = useState(false);
  const [meta, setMeta] = useState<AudioMetadataInfo>({});
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const loop = Boolean(cfg.loop);

  const isLocal = info.provider === 'direct' && raw && !/^https?:\/\//i.test(raw);

  useEffect(() => {
    if (!isLocal) {
      setMeta({});
      return;
    }
    extractAudioMetadata(raw).then(setMeta);
  }, [raw, isLocal]);

  const patchCfg = (patch: Record<string, any>, extraObjPatch?: Partial<CanvasObject>) => {
    updateObject(activeSpace.id, obj.id, {
      ...extraObjPatch,
      widgetConfig: { ...cfg, ...patch },
    });
  };

  const loadLocalAudio = async (file: File) => {
    setConfiguring(false);
    await runWithSpaceLoadingBar(`Loading "${file.name}"...`, async (setP) => {
      await importBrowserFiles([file], { room: 'music' });
      const saved = await preloadLocalFileWithProgress(file, setP, { room: 'music' });
      patchCfg(
        { mediaSource: 'local', mediaUrl: saved.uri },
        { title: file.name, mediaSource: 'local', mediaUrl: saved.uri }
      );
    });
  };

  const loadUrlAudio = async (url: string) => {
    setConfiguring(false);
    const parsed = resolveMusicProvider(url);
    const displayName =
      parsed.embedUrl ? parsed.title : url.split('/').pop()?.split('?')[0] || 'Audio Stream';
    patchCfg(
      { mediaSource: 'url', mediaUrl: url },
      { title: displayName, mediaSource: 'url', mediaUrl: url }
    );
  };

  if (!raw || configuring) {
    return (
      <div className="ad-widget-card ad-music-setup-card">
        <MediaSourcePicker
          kindLabel="Audio"
          Icon={MusicIcon}
          accept="audio/*"
          urlPlaceholder="Spotify, YouTube Music, SoundCloud, or .mp3 URL..."
          hintText="Drop an audio file here or pick from your device"
          initialMode={cfg.mediaSource === 'url' ? 'url' : 'local'}
          initialUrl={cfg.mediaSource === 'url' ? raw : ''}
          onSelectLocalFile={loadLocalAudio}
          onSelectUrl={loadUrlAudio}
          onCancel={raw ? () => setConfiguring(false) : undefined}
        />
      </div>
    );
  }

  if (info.embedUrl) {
    return (
      <div className="ad-widget-card ad-music-embed-card">
        <div className="ad-widget-head">
          <span className="ad-widget-title ad-truncate">
            <MusicIcon size={13} style={{ marginRight: 5, verticalAlign: -2, color: 'var(--accent)' }} />
            {obj.title || info.title}
          </span>
          <div className="ad-head-actions">
            <button
              type="button"
              className="ad-chip-btn"
              onClick={() => launchTarget(raw)}
              title="Open in Browser"
            >
              <ExternalLink size={11} /> Open
            </button>
            <button
              type="button"
              className="ad-icon-ghost-btn"
              onClick={() => setConfiguring(true)}
              title="Change audio source"
              aria-label="Change audio source"
            >
              <Pencil size={12} />
            </button>
          </div>
        </div>
        <iframe
          src={info.embedUrl}
          title={obj.title || info.title}
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          className="ad-embed-frame"
        />
      </div>
    );
  }

  const trackTitle =
    meta.title ||
    (obj.title && obj.title !== 'Music' ? obj.title : raw.split(/[\\/]/).pop()) ||
    'Audio Track';
  const artistName = meta.artist || (isLocal ? 'Local Audio' : 'Online Audio');

  const toggleAudioPlay = () => {
    if (!audioRef.current) return;
    if (playing) {
      audioRef.current.pause();
    } else {
      audioRef.current.play().catch(() => {});
    }
  };

  return (
    <div className="ad-widget-card ad-music-player-card ad-music-widget-card">
      <audio
        ref={audioRef}
        src={resolvedAudio}
        loop={loop}
        muted={muted}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime || 0)}
        onLoadedMetadata={() => setDuration(audioRef.current?.duration || 0)}
        onEnded={() => setPlaying(false)}
      />
      <div className={`ad-music-cover ${playing ? 'is-playing' : ''}`}>
        {meta.coverDataUrl ? (
          <img src={meta.coverDataUrl} alt={trackTitle} />
        ) : (
          <MusicIcon size={28} opacity={0.65} />
        )}
      </div>
      <div className="ad-music-info">
        <div className="ad-music-top-row">
          <div className="ad-music-titles">
            <div className="ad-music-track" title={trackTitle}>
              {trackTitle}
            </div>
            <div className="ad-music-artist ad-truncate">{artistName}</div>
          </div>
          <div className="ad-head-actions">
            <button
              type="button"
              className={`ad-icon-ghost-btn ${loop ? 'active' : ''}`}
              onClick={() => patchCfg({ loop: !loop })}
              title="Toggle loop"
              aria-label="Toggle loop"
            >
              <Repeat size={12} />
            </button>
            <button
              type="button"
              className="ad-icon-ghost-btn"
              onClick={() => setConfiguring(true)}
              title="Change audio source"
              aria-label="Change audio source"
            >
              <Pencil size={12} />
            </button>
          </div>
        </div>

        <div className="ad-music-scrubber-row">
          <button
            type="button"
            className="ad-icon-ghost-btn"
            onClick={() => {
              if (!audioRef.current) return;
              audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 10);
            }}
            title="Rewind 10s"
            aria-label="Rewind 10 seconds"
          >
            <RotateCcw size={12} />
          </button>
          <button
            type="button"
            className="ad-music-play-btn"
            onClick={toggleAudioPlay}
            aria-label={playing ? 'Pause' : 'Play'}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.2}
            value={currentTime}
            onChange={(e) => {
              const t = Number(e.target.value);
              if (audioRef.current) audioRef.current.currentTime = t;
              setCurrentTime(t);
            }}
            className="ad-music-range"
            aria-label="Seek audio"
          />
          <span className="ad-music-time">
            {fmtMediaTime(currentTime)}/{fmtMediaTime(duration)}
          </span>
          <button
            type="button"
            className="ad-icon-ghost-btn"
            onClick={() => {
              const nextMuted = !muted;
              setMuted(nextMuted);
              if (audioRef.current) audioRef.current.muted = nextMuted;
            }}
            title={muted ? 'Unmute' : 'Mute'}
            aria-label={muted ? 'Unmute' : 'Mute'}
          >
            {muted || volume === 0 ? <VolumeX size={12} /> : <Volume2 size={12} />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(e) => {
              const nextV = Number(e.target.value);
              setVolume(nextV);
              setMuted(nextV === 0);
              if (audioRef.current) {
                audioRef.current.volume = nextV;
                audioRef.current.muted = nextV === 0;
              }
            }}
            className="ad-media-vol-range"
            aria-label="Volume"
          />
        </div>
      </div>
    </div>
  );
};

/* ---------------- SHARED SMART WEB EMBED FRAME ---------------- */
function ensureExtensionEmbedRulesReady(): Promise<void> {
  if (!isChromeExtensionContext()) return Promise.resolve();
  const sendMessage = (
    globalThis as {
      chrome?: { runtime?: { sendMessage?: (msg: unknown, cb: () => void) => Promise<unknown> | void } };
    }
  ).chrome?.runtime?.sendMessage;
  if (typeof sendMessage !== 'function') return Promise.resolve();
  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = window.setTimeout(finish, 350);
    try {
      const maybePromise = sendMessage({ type: 'ENSURE_EMBED_RULES' }, () => {
        window.clearTimeout(timer);
        finish();
      });
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(
          () => {
            window.clearTimeout(timer);
            finish();
          },
          () => {
            window.clearTimeout(timer);
            finish();
          }
        );
      }
    } catch {
      window.clearTimeout(timer);
      finish();
    }
  });
}

export const SmartWebFrame: React.FC<{
  url: string;
  reloadNonce?: number;
  className?: string;
  title?: string;
  modeOverride?: 'auto' | 'direct' | 'proxy';
  onModeResolved?: (mode: 'direct' | 'proxy') => void;
}> = ({
  url,
  reloadNonce = 0,
  className = 'ad-web-embed-iframe',
  title,
  modeOverride = 'auto',
  onModeResolved,
}) => {
  const resolved = resolveWebEmbedTarget(url);
  const inExtension = isChromeExtensionContext();
  const [frameSrc, setFrameSrc] = useState<string>(() =>
    !inExtension && resolved.isProviderEmbed ? resolved.embedUrl : ''
  );
  const [checking, setChecking] = useState<boolean>(
    () => inExtension || (!resolved.isProviderEmbed && modeOverride === 'auto')
  );
  const [frameLoaded, setFrameLoaded] = useState<boolean>(false);
  const onModeResolvedRef = useRef(onModeResolved);
  onModeResolvedRef.current = onModeResolved;

  useEffect(() => {
    let cancelled = false;
    const target = resolved.embedUrl;
    setFrameLoaded(false);
    if (!target) {
      setFrameSrc('');
      setChecking(false);
      return;
    }

    if (inExtension) {
      setChecking(true);
      void ensureExtensionEmbedRulesReady().then(() => {
        if (cancelled) return;
        setFrameSrc(target);
        setChecking(false);
        onModeResolvedRef.current?.('direct');
      });
      return () => {
        cancelled = true;
      };
    }

    if (resolved.isProviderEmbed || modeOverride === 'direct') {
      setFrameSrc(target);
      setChecking(false);
      onModeResolvedRef.current?.('direct');
      return;
    }

    if (modeOverride === 'proxy') {
      setFrameSrc(buildLocalEmbedProxyUrl(target));
      setChecking(false);
      onModeResolvedRef.current?.('proxy');
      return;
    }

    setChecking(true);
    void checkWebEmbedBlocked(target).then(({ blocked, finalUrl }) => {
      if (cancelled) return;
      if (blocked) {
        setFrameSrc(buildLocalEmbedProxyUrl(finalUrl || target, target));
        onModeResolvedRef.current?.('proxy');
      } else {
        setFrameSrc(target);
        onModeResolvedRef.current?.('direct');
      }
      setChecking(false);
    });

    return () => {
      cancelled = true;
    };
  }, [resolved.embedUrl, resolved.isProviderEmbed, modeOverride, inExtension, reloadNonce]);

  useEffect(() => {
    if (!frameSrc || frameLoaded) return;
    const timer = window.setTimeout(() => setFrameLoaded(true), 9000);
    return () => window.clearTimeout(timer);
  }, [frameSrc, reloadNonce, frameLoaded]);

  if (checking || !frameSrc) {
    return (
      <div className="ad-web-embed-loading" role="status">
        <div className="ad-web-embed-loading-bar" />
        <span>Loading {resolved.title}...</span>
      </div>
    );
  }

  return (
    <div className="ad-web-embed-frame-shell">
      <iframe
        key={`${frameSrc}-${reloadNonce}`}
        src={frameSrc}
        title={title || resolved.title}
        className={className}
        referrerPolicy="strict-origin-when-cross-origin"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture"
        allowFullScreen
        onLoad={() => setFrameLoaded(true)}
      />
      {!frameLoaded && (
        <div className="ad-web-embed-loading-overlay" role="status">
          <div className="ad-web-embed-loading-bar" />
          <span>Loading {resolved.title}...</span>
        </div>
      )}
    </div>
  );
};

/* ---------------- WEB EMBED WIDGET ---------------- */
export const WebEmbedWidget: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const { activeSpace, updateObject, launchTarget } = useAppState();
  const cfg = obj.widgetConfig || {};
  const savedUrl = String(cfg.url || obj.target || '');
  const autoLoad = cfg.autoLoad !== false;
  const [urlDraft, setUrlDraft] = useState(savedUrl);
  const [autoLoadDraft, setAutoLoadDraft] = useState<boolean>(autoLoad);
  const [editing, setEditing] = useState(!savedUrl);
  const [manualLoaded, setManualLoaded] = useState<boolean>(() => autoLoad);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [modeOverride, setModeOverride] = useState<'auto' | 'direct' | 'proxy'>('auto');
  const [activeMode, setActiveMode] = useState<'direct' | 'proxy'>('direct');

  useEffect(() => {
    setUrlDraft(savedUrl);
    setModeOverride('auto');
    setManualLoaded(autoLoad);
  }, [savedUrl]);

  useEffect(() => {
    setAutoLoadDraft(autoLoad);
  }, [autoLoad]);

  const toggleAutoLoad = () => {
    const next = !autoLoad;
    updateObject(activeSpace.id, obj.id, {
      widgetConfig: { ...cfg, url: savedUrl, autoLoad: next },
    });
    setAutoLoadDraft(next);
    setManualLoaded(next);
    if (next) {
      setReloadNonce((n) => n + 1);
    }
  };

  const applyUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const resolved = resolveWebEmbedTarget(urlDraft);
    if (!resolved.targetUrl) return;
    updateObject(activeSpace.id, obj.id, {
      title: resolved.title,
      target: resolved.targetUrl,
      widgetConfig: { ...cfg, url: resolved.targetUrl, autoLoad: autoLoadDraft },
    });
    setModeOverride('auto');
    setManualLoaded(autoLoadDraft);
    setEditing(false);
    if (autoLoadDraft) {
      setReloadNonce((n) => n + 1);
    }
  };

  if (!savedUrl || editing) {
    return (
      <div
        className="ad-widget-card ad-web-embed-card"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ad-media-setup">
          <div className="ad-media-setup-head">
            <div className="ad-media-setup-title">
              <Globe size={14} style={{ color: 'var(--accent)' }} />
              <span>Web Embed</span>
            </div>
            {savedUrl && (
              <button
                type="button"
                className="ad-icon-ghost-btn"
                onClick={() => setEditing(false)}
                aria-label="Cancel"
              >
                <X size={13} />
              </button>
            )}
          </div>
          <p className="ad-web-embed-hint">
            Enter any website, YouTube, Spotify, Figma, or docs URL to embed live on your Space.
          </p>
          <form className="ad-media-url-form" onSubmit={applyUrl}>
            <input
              type="text"
              placeholder="https://example.com or YouTube / Figma / Spotify URL..."
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              autoFocus
              required
            />
            <label className="ad-web-embed-autoload-row">
              <input
                type="checkbox"
                checked={autoLoadDraft}
                onChange={(e) => setAutoLoadDraft(e.target.checked)}
              />
              <span>Auto-load when Space opens</span>
            </label>
            <button type="submit" className="ad-btn-primary">
              Embed Website
            </button>
          </form>
        </div>
      </div>
    );
  }

  const resolved = resolveWebEmbedTarget(savedUrl);
  const shouldLoadFrame = autoLoad || manualLoaded;

  return (
    <div className="ad-widget-card ad-web-embed-card">
      <div className="ad-web-embed-bar">
        <SmartIcon kind="link" title={resolved.title} target={savedUrl} size={15} />
        <button
          type="button"
          className="ad-web-embed-url-pill ad-truncate"
          onClick={() => setEditing(true)}
          title={`${savedUrl} · Click to edit URL`}
        >
          {savedUrl}
        </button>
        <div className="ad-head-actions">
          <button
            type="button"
            className={`ad-chip-btn ${autoLoad ? 'active' : ''}`}
            onClick={toggleAutoLoad}
            aria-pressed={autoLoad}
            aria-label={autoLoad ? 'Auto-load On' : 'Auto-load Off'}
            title={
              autoLoad
                ? 'Auto-load is ON (loads automatically). Click to turn OFF.'
                : 'Auto-load is OFF (click to turn ON auto-load).'
            }
          >
            {autoLoad ? <Zap size={11} /> : <Pause size={11} />}
            <span>{autoLoad ? 'Auto' : 'Auto Off'}</span>
          </button>
          {!isChromeExtensionContext() && !resolved.isProviderEmbed && shouldLoadFrame && (
            <button
              type="button"
              className={`ad-chip-btn ${activeMode === 'proxy' ? 'active' : ''}`}
              onClick={() =>
                setModeOverride((prev) =>
                  prev === 'proxy' || (prev === 'auto' && activeMode === 'proxy') ? 'direct' : 'proxy'
                )
              }
              title={
                activeMode === 'proxy'
                  ? 'Loaded via Anywhere Door embed proxy (click for direct iframe)'
                  : 'Direct iframe (click to use embed proxy if site refuses to connect)'
              }
            >
              {activeMode === 'proxy' ? 'Proxy' : 'Direct'}
            </button>
          )}
          <button
            type="button"
            className="ad-icon-ghost-btn"
            onClick={() => {
              setManualLoaded(true);
              setReloadNonce((n) => n + 1);
            }}
            title="Reload embedded page"
            aria-label="Reload embedded page"
          >
            <RotateCw size={12} />
          </button>
          <button
            type="button"
            className="ad-icon-ghost-btn"
            onClick={() => setEditing(true)}
            title="Change website URL"
            aria-label="Change website URL"
          >
            <Pencil size={12} />
          </button>
          <button
            type="button"
            className="ad-icon-ghost-btn"
            onClick={() => launchTarget(savedUrl)}
            title="Open in new tab"
            aria-label="Open in new tab"
          >
            <ExternalLink size={12} />
          </button>
        </div>
      </div>
      <div className="ad-web-embed-frame-wrap">
        {shouldLoadFrame ? (
          <SmartWebFrame
            url={savedUrl}
            reloadNonce={reloadNonce}
            title={resolved.title}
            modeOverride={modeOverride}
            onModeResolved={setActiveMode}
          />
        ) : (
          <div
            className="ad-web-embed-paused"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <SmartIcon kind="link" title={resolved.title} target={savedUrl} size={36} />
            <strong className="ad-web-embed-paused-title ad-truncate">{resolved.title}</strong>
            <span className="ad-web-embed-paused-sub">Auto-load is off</span>
            <div className="ad-web-embed-paused-actions">
              <button
                type="button"
                className="ad-btn-primary"
                onClick={() => {
                  setManualLoaded(true);
                  setReloadNonce((n) => n + 1);
                }}
              >
                <Play size={12} />
                <span>Load Embed</span>
              </button>
              <button type="button" className="ad-btn-ghost" onClick={toggleAutoLoad}>
                <Zap size={12} />
                <span>Enable Auto-load</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
