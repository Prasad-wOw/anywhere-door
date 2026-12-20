import React from 'react';
import {
  Bookmark,
  CalendarDays,
  Clock,
  CloudSun,
  FileText,
  Film,
  Flame,
  Folder,
  Globe,
  Hourglass,
  Image as ImageIcon,
  Images,
  Music,
  PanelTop,
  Search,
  StickyNote,
  Timer,
  Watch,
  X,
} from 'lucide-react';
import { useAppState } from '../state/AppStateContext';
import type { WidgetKind } from '../types/anywhere';
import { getSpaceObjects } from '../utils/canvasMath';

interface AddWidgetsModalProps {
  open: boolean;
  onClose: () => void;
}

interface CatalogEntry {
  kind: WidgetKind;
  name: string;
  desc: string;
  w: number;
  h: number;
  Icon: React.FC<any>;
  defaultConfig?: Record<string, any>;
}

const CORE_WIDGET_CATALOG: CatalogEntry[] = [
  { kind: 'search', name: 'Search Bar', desc: 'Pill search with engines & suggestions', w: 540, h: 62, Icon: Search, defaultConfig: { engineId: 'engine-anywhere' } },
  { kind: 'landscape-clock', name: 'Digital Clock', desc: '9-direction alignment over natural dark gradient', w: 400, h: 224, Icon: Clock, defaultConfig: { align: 'bottom-left', wallpaperSource: 'gradient', gradientId: 'midnight-fjord' } },
  { kind: 'analog-clock', name: 'Analog Clock', desc: 'Numbered dial with ticking second hand', w: 224, h: 224, Icon: Watch, defaultConfig: { showSeconds: true, showDateWindow: true } },
  { kind: 'digital-timer', name: 'Digital Timer', desc: 'Countdown timer with completion chime', w: 260, h: 200, Icon: Timer, defaultConfig: { durationSeconds: 300, chimeEnabled: true } },
  { kind: 'pomodoro', name: 'Pomodoro', desc: 'Focus & break timer with sessions', w: 300, h: 215, Icon: Hourglass, defaultConfig: { focusMinutes: 25, breakMinutes: 5, completedSessions: 0 } },
  { kind: 'calendar', name: 'Calendar', desc: 'Google Calendar & Tasks sync + seasonal art', w: 360, h: 460, Icon: CalendarDays, defaultConfig: {} },
  { kind: 'countdown', name: 'Countdown', desc: 'Gradient countdown with final-day H:M:S', w: 270, h: 170, Icon: Hourglass, defaultConfig: { eventName: 'Launch Day', eventIcon: '🚀', gradientId: 'indigo-violet', targetDateTime: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16) } },
  { kind: 'streak-tracker', name: 'Streak Tracker', desc: '7-column habit calendar & streak', w: 340, h: 250, Icon: Flame, defaultConfig: { habitName: 'Daily Focus', colorHex: '#ef6c57', completedDates: [] } },
  { kind: 'weather', name: 'Weather', desc: 'Open-Meteo city search & conditions', w: 280, h: 180, Icon: CloudSun, defaultConfig: { cityName: 'Bengaluru', lat: 12.9716, lon: 77.5946 } },
  { kind: 'note', name: 'Notes', desc: 'Folders, subfolders & live Markdown', w: 500, h: 370, Icon: StickyNote, defaultConfig: { paperStyle: 'dark' } },
  { kind: 'web-launcher', name: 'App Library', desc: 'Google Workspace, Microsoft, Popular & custom', w: 500, h: 300, Icon: Globe, defaultConfig: { categoryId: 'all' } },
  { kind: 'browser-bookmarks', name: 'Browser Bookmarks', desc: 'Browse browser bookmark folders & sites', w: 460, h: 320, Icon: Bookmark, defaultConfig: { roots: [] } },
  { kind: 'file-launcher', name: 'File Launcher', desc: 'Thumbnails & tag filters for files', w: 380, h: 280, Icon: FileText, defaultConfig: {} },
  { kind: 'folder-palette', name: 'Folder Palette', desc: 'Drop links, files & shortcuts into grid', w: 330, h: 250, Icon: Folder, defaultConfig: { entries: [] } },
];

const MEDIA_WIDGET_CATALOG: CatalogEntry[] = [
  { kind: 'photo-widget', name: 'Photo', desc: 'Local or URL photo with classical frames', w: 300, h: 260, Icon: ImageIcon, defaultConfig: { frameStyle: 'none', fit: 'contain', mediaSource: 'local', mediaUrl: '', caption: '' } },
  { kind: 'video-widget', name: 'Video', desc: 'Local video, YouTube, Vimeo or direct URL', w: 380, h: 255, Icon: Film, defaultConfig: { mediaSource: 'local', mediaUrl: '', fit: 'contain', playbackRate: 1, loop: false } },
  { kind: 'music-widget', name: 'Music', desc: 'Local audio player, Spotify or SoundCloud', w: 340, h: 168, Icon: Music, defaultConfig: { mediaSource: 'local', mediaUrl: '', loop: false } },
  { kind: 'web-embed', name: 'Web Embed', desc: 'Interactive embedded website frame', w: 460, h: 340, Icon: PanelTop, defaultConfig: { url: '' } },
  { kind: 'image-slideshow', name: 'Image Slideshow', desc: 'Auto-playing photo slideshow', w: 340, h: 250, Icon: Images, defaultConfig: { slides: [], intervalSec: 5, fit: 'cover' } },
];

export const AddWidgetsModal: React.FC<AddWidgetsModalProps> = ({ open, onClose }) => {
  const { activeSpace, addObjectToActiveSpace } = useAppState();

  if (!open) return null;

  const getSpawnPos = (w: number, h: number) => {
    const visibleObjs = getSpaceObjects(activeSpace);
    const offset = (visibleObjs.length % 5) * 24;
    if (activeSpace.canvasType === 'slides') {
      return {
        x: Math.max(24, Math.min(540, Math.round(400 - w / 2 + offset))),
        y: Math.max(56, Math.min(340, Math.round(280 - h / 2 + offset))),
      };
    }
    const cam = activeSpace.camera || { x: 0, y: 0, zoom: 1 };
    const zoom = cam.zoom || 1;
    return {
      x: Math.round((-cam.x + 420) / zoom - w / 2 + offset),
      y: Math.round((-cam.y + 300) / zoom - h / 2 + offset),
    };
  };

  const addWidget = (item: CatalogEntry) => {
    const pos = getSpawnPos(item.w, item.h);
    addObjectToActiveSpace({
      kind: 'widget',
      widgetKind: item.kind,
      x: pos.x,
      y: pos.y,
      width: item.w,
      height: item.h,
      scale: 1,
      rotation: 0,
      opacity: 1,
      title: item.name,
      widgetConfig: item.defaultConfig ?? {},
    });
    onClose();
  };

  const renderSection = (title: string, items: CatalogEntry[]) => (
    <div className="ad-widget-catalog-section">
      <div className="ad-widget-catalog-section-title">{title}</div>
      <div className="ad-widget-catalog-grid">
        {items.map((item) => {
          const Icon = item.Icon;
          return (
            <button
              key={item.kind}
              type="button"
              className="ad-catalog-card"
              onClick={() => addWidget(item)}
            >
              <div className="ad-catalog-icon">
                <Icon size={20} />
              </div>
              <div className="ad-catalog-info">
                <strong>{item.name}</strong>
                <span>{item.desc}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="ad-modal-backdrop" onMouseDown={onClose}>
      <div className="ad-modal-panel ad-add-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="ad-modal-header">
          <div>
            <h3>Add Widgets to {activeSpace.name}</h3>
            <p className="ad-modal-sub">Placed onto your currently active Space</p>
          </div>
          <button type="button" className="ad-icon-ghost-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="ad-widget-catalog-scroll">
          {renderSection('Media', MEDIA_WIDGET_CATALOG)}
          {renderSection('Widgets', CORE_WIDGET_CATALOG)}
        </div>
      </div>
    </div>
  );
};
