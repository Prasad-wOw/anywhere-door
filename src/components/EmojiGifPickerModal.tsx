import React, { memo, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Flame, ImagePlus, Search, Sparkles, X } from 'lucide-react';
import emojiData from 'unicode-emoji-json';
import { useAppState } from '../state/AppStateContext';
import { emojiToNotoCodepoints } from './widgets/MediaCanvasObjects';
import {
  fetchAllNotoAnimatedEmojis,
  searchGiphyGifsWeb,
  type GiphyGifResult,
  type NotoAnimatedEmojiEntry,
} from '../utils/webNetService';
import {
  pickBrowserFiles,
  preloadLocalFileWithProgress,
  preloadRemoteMediaWithProgress,
} from '../utils/webStorage';

interface EmojiEntry {
  char: string;
  name: string;
  group: string;
  skinToneSupport: boolean;
}

const SKIN_TONES = [
  { id: 'none', label: 'Default', mod: '' },
  { id: 'light', label: '🏻', mod: '\u{1F3FB}' },
  { id: 'med-light', label: '🏼', mod: '\u{1F3FC}' },
  { id: 'medium', label: '🏽', mod: '\u{1F3FD}' },
  { id: 'med-dark', label: '🏾', mod: '\u{1F3FE}' },
  { id: 'dark', label: '🏿', mod: '\u{1F3FF}' },
];

// Instant initial popular set while the complete 881-item Google Noto catalog loads/caches
const POPULAR_ANIMATED_FALLBACK: NotoAnimatedEmojiEntry[] = [
  { char: '😀', codepoint: '1f600', name: 'grinning face', tags: ['smile', 'happy'], categories: ['Smileys and emotions'], popularity: 881 },
  { char: '😂', codepoint: '1f602', name: 'face with tears of joy', tags: ['laugh', 'lol'], categories: ['Smileys and emotions'], popularity: 880 },
  { char: '🥳', codepoint: '1f973', name: 'partying face', tags: ['celebrate', 'party'], categories: ['Smileys and emotions'], popularity: 879 },
  { char: '😍', codepoint: '1f60d', name: 'smiling face with heart-eyes', tags: ['love', 'heart'], categories: ['Smileys and emotions'], popularity: 878 },
  { char: '🤩', codepoint: '1f929', name: 'star-struck', tags: ['wow', 'amazed'], categories: ['Smileys and emotions'], popularity: 877 },
  { char: '🤔', codepoint: '1f914', name: 'thinking face', tags: ['think', 'hmm'], categories: ['Smileys and emotions'], popularity: 876 },
  { char: '🤯', codepoint: '1f92f', name: 'exploding head', tags: ['mind blown', 'shock'], categories: ['Smileys and emotions'], popularity: 875 },
  { char: '😎', codepoint: '1f60e', name: 'smiling face with sunglasses', tags: ['cool'], categories: ['Smileys and emotions'], popularity: 874 },
  { char: '🥺', codepoint: '1f97a', name: 'pleading face', tags: ['puppy eyes', 'please'], categories: ['Smileys and emotions'], popularity: 873 },
  { char: '😴', codepoint: '1f634', name: 'sleeping face', tags: ['sleep', 'zzz'], categories: ['Smileys and emotions'], popularity: 872 },
  { char: '😭', codepoint: '1f62d', name: 'loudly crying face', tags: ['cry', 'sob'], categories: ['Smileys and emotions'], popularity: 871 },
  { char: '🔥', codepoint: '1f525', name: 'fire', tags: ['lit', 'hot'], categories: ['Activities and events'], popularity: 870 },
  { char: '✨', codepoint: '2728', name: 'sparkles', tags: ['magic', 'shine'], categories: ['Activities and events'], popularity: 869 },
  { char: '🎉', codepoint: '1f389', name: 'party popper', tags: ['congrats', 'confetti'], categories: ['Activities and events'], popularity: 868 },
  { char: '❤️', codepoint: '2764', name: 'red heart', tags: ['love', 'heart'], categories: ['Smileys and emotions'], popularity: 867 },
  { char: '🚀', codepoint: '1f680', name: 'rocket', tags: ['launch', 'space'], categories: ['Travel and places'], popularity: 866 },
  { char: '👍', codepoint: '1f44d', name: 'thumbs up', tags: ['like', 'ok', 'yes'], categories: ['People'], popularity: 865 },
  { char: '👏', codepoint: '1f44f', name: 'clapping hands', tags: ['applause', 'bravo'], categories: ['People'], popularity: 864 },
  { char: '🙌', codepoint: '1f64c', name: 'raising hands', tags: ['hooray', 'praise'], categories: ['People'], popularity: 863 },
  { char: '💯', codepoint: '1f4af', name: 'hundred points', tags: ['100', 'perfect'], categories: ['Symbols'], popularity: 862 },
  { char: '⚡', codepoint: '26a1', name: 'high voltage', tags: ['lightning', 'fast'], categories: ['Travel and places'], popularity: 861 },
  { char: '🌈', codepoint: '1f308', name: 'rainbow', tags: ['colors', 'sky'], categories: ['Travel and places'], popularity: 860 },
  { char: '🦋', codepoint: '1f98b', name: 'butterfly', tags: ['nature', 'insect'], categories: ['Animals and nature'], popularity: 859 },
  { char: '🐱', codepoint: '1f431', name: 'cat face', tags: ['cat', 'kitty'], categories: ['Animals and nature'], popularity: 858 },
];

const FREQ_ANIMATED_KEY = 'anywhere_door_freq_emoji_v1';

function readFrequentEmojiMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(FREQ_ANIMATED_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function recordFrequentEmoji(codepoint: string): Record<string, number> {
  const map = readFrequentEmojiMap();
  map[codepoint] = (map[codepoint] || 0) + 1;
  try {
    localStorage.setItem(FREQ_ANIMATED_KEY, JSON.stringify(map));
  } catch {
    // ignore storage limits
  }
  return map;
}

const GIPHY_MOOD_CHIPS = [
  { id: 'trending', label: 'Trending' },
  { id: 'celebrate', label: 'Celebrate' },
  { id: 'haha', label: 'Haha' },
  { id: 'love', label: 'Love' },
  { id: 'thumbs up', label: 'Agree' },
  { id: 'mind blown', label: 'Mind Blown' },
  { id: 'dance', label: 'Dance' },
  { id: 'cats', label: 'Cats' },
  { id: 'coding', label: 'Coding' },
  { id: 'coffee', label: 'Coffee' },
];

const AnimatedEmojiTile: React.FC<{
  item: NotoAnimatedEmojiEntry;
  label: string;
  onSelect: () => void;
}> = memo(({ item, label, onSelect }) => {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  const src = `https://fonts.gstatic.com/s/e/notoemoji/latest/${item.codepoint}/512.gif`;
  return (
    <button
      type="button"
      className="ad-animated-cell"
      title={label}
      onClick={onSelect}
    >
      <img
        src={src}
        alt={label}
        loading="lazy"
        decoding="async"
        onError={() => setBroken(true)}
      />
      <span>{label}</span>
    </button>
  );
});

export const EmojiGifPickerModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const { addObjectToActiveSpace, activeSpace, launchTarget, runWithSpaceLoadingBar } = useAppState();
  const [tab, setTab] = useState<'device' | 'animated' | 'gifs'>('device');
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('All');
  const [skinTone, setSkinTone] = useState('');

  const [notoCatalog, setNotoCatalog] = useState<NotoAnimatedEmojiEntry[]>(POPULAR_ANIMATED_FALLBACK);
  const [notoLoading, setNotoLoading] = useState(false);
  const [freqMap, setFreqMap] = useState<Record<string, number>>(() => readFrequentEmojiMap());

  const [gifChip, setGifChip] = useState('trending');
  const [gifResults, setGifResults] = useState<GiphyGifResult[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [directUrl, setDirectUrl] = useState('');

  const emojiNameByChar = useMemo(() => {
    const map = new Map<string, string>();
    for (const [char, info] of Object.entries(emojiData as Record<string, any>)) {
      if (info?.name) map.set(char, String(info.name));
    }
    return map;
  }, []);

  const allDeviceEmojis = useMemo<EmojiEntry[]>(() => {
    if (tab !== 'device') return [];
    return Object.entries(emojiData as Record<string, any>).map(([char, info]) => ({
      char,
      name: info.name || '',
      group: info.group || 'Other',
      skinToneSupport: Boolean(info.skin_tone_support),
    }));
  }, [tab]);

  const groups = useMemo(() => {
    const s = new Set<string>(['All']);
    allDeviceEmojis.forEach((e) => s.add(e.group));
    return Array.from(s);
  }, [allDeviceEmojis]);

  const filteredDevice = useMemo(() => {
    if (tab !== 'device') return [];
    const q = query.trim().toLowerCase();
    return allDeviceEmojis
      .filter((e) => (groupFilter === 'All' ? true : e.group === groupFilter))
      .filter((e) => (!q ? true : e.name.toLowerCase().includes(q)))
      .slice(0, 150);
  }, [tab, allDeviceEmojis, groupFilter, query]);

  useEffect(() => {
    if (!open || tab !== 'animated') return;
    let cancelled = false;
    if (notoCatalog.length <= POPULAR_ANIMATED_FALLBACK.length) {
      setNotoLoading(true);
      void fetchAllNotoAnimatedEmojis().then((list) => {
        if (!cancelled && list.length > 0) {
          setNotoCatalog(list);
        }
        if (!cancelled) setNotoLoading(false);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [open, tab, notoCatalog.length]);

  const filteredAnimated = useMemo(() => {
    const q = query.trim().toLowerCase();
    const resolveLabel = (item: NotoAnimatedEmojiEntry) =>
      emojiNameByChar.get(item.char) ||
      emojiNameByChar.get(`${item.char}\uFE0F`) ||
      item.name;

    if (!q) {
      // Show frequently used first, then top famous/popular animated emojis (compact 32-item view)
      const ranked = [...notoCatalog].sort((a, b) => {
        const fa = freqMap[a.codepoint] || 0;
        const fb = freqMap[b.codepoint] || 0;
        if (fa !== fb) return fb - fa;
        return b.popularity - a.popularity;
      });
      return ranked.slice(0, 32).map((item) => ({ item, label: resolveLabel(item) }));
    }

    // Search across the entire fetched catalog (881 emojis) dynamically
    const matches: Array<{ item: NotoAnimatedEmojiEntry; label: string }> = [];
    for (const item of notoCatalog) {
      const label = resolveLabel(item);
      const hit =
        label.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q)) ||
        item.categories.some((c) => c.toLowerCase().includes(q)) ||
        item.char === q;
      if (hit) {
        matches.push({ item, label });
        if (matches.length >= 48) break;
      }
    }
    return matches;
  }, [notoCatalog, query, freqMap, emojiNameByChar]);

  useEffect(() => {
    if (!open || tab !== 'gifs') return;
    let cancelled = false;
    const searchTerm = query.trim() || gifChip;
    const timer = window.setTimeout(async () => {
      setGifLoading(true);
      try {
        const res = await searchGiphyGifsWeb(searchTerm);
        if (!cancelled) setGifResults(res);
      } finally {
        if (!cancelled) setGifLoading(false);
      }
    }, query.trim() ? 280 : 40);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, tab, query, gifChip]);

  if (!open) return null;

  const centerPos = () => {
    const cam = activeSpace.camera || { x: 0, y: 0, zoom: 1 };
    return {
      x: Math.round((-cam.x + 380) / (cam.zoom || 1)),
      y: Math.round((-cam.y + 220) / (cam.zoom || 1)),
    };
  };

  const insertDeviceEmoji = (entry: EmojiEntry) => {
    const char = entry.skinToneSupport && skinTone ? `${entry.char}${skinTone}` : entry.char;
    const pos = centerPos();
    addObjectToActiveSpace({
      kind: 'emoji',
      x: pos.x,
      y: pos.y,
      width: 96,
      height: 96,
      scale: 1,
      rotation: 0,
      opacity: 1,
      title: entry.name,
      mediaSource: 'device-emoji',
      emojiChar: entry.char,
      emojiVariant: char,
    });
    onClose();
  };

  const insertAnimatedEmoji = (item: NotoAnimatedEmojiEntry, label: string) => {
    const cp = item.codepoint || emojiToNotoCodepoints(item.char);
    setFreqMap(recordFrequentEmoji(cp));
    const notoUrl = `https://fonts.gstatic.com/s/e/notoemoji/latest/${cp}/512.gif`;
    const pos = centerPos();
    onClose();
    void runWithSpaceLoadingBar(`Loading "${label}" emoji...`, async (setProgress) => {
      await preloadRemoteMediaWithProgress(notoUrl, setProgress);
      addObjectToActiveSpace({
        kind: 'emoji',
        x: pos.x,
        y: pos.y,
        width: 112,
        height: 112,
        scale: 1,
        rotation: 0,
        opacity: 1,
        title: label,
        mediaSource: 'noto-animated',
        emojiChar: item.char,
        mediaUrl: notoUrl,
      });
    });
  };

  const insertGiphyGif = (g: GiphyGifResult) => {
    const pos = centerPos();
    onClose();
    void runWithSpaceLoadingBar(`Loading "${g.title || 'GIF'}"...`, async (setProgress) => {
      await preloadRemoteMediaWithProgress(g.url, setProgress);
      addObjectToActiveSpace({
        kind: 'gif',
        x: pos.x,
        y: pos.y,
        width: 220,
        height: 170,
        scale: 1,
        rotation: 0,
        opacity: 1,
        title: g.title,
        mediaSource: 'url',
        mediaUrl: g.url,
        commonsMeta: {
          pageUrl: g.pageUrl,
          license: 'GIPHY',
          author: 'GIPHY',
          title: g.title,
        },
      });
    });
  };

  const insertLocalGif = async () => {
    const picked = await pickBrowserFiles({ accept: 'image/gif,image/webp,image/png,image/svg+xml' });
    const file = picked[0];
    if (file) {
      const pos = centerPos();
      onClose();
      void runWithSpaceLoadingBar(`Loading "${file.name}"...`, async (setProgress) => {
        const saved = await preloadLocalFileWithProgress(file, (pct) => setProgress(pct, false));
        addObjectToActiveSpace({
          kind: 'gif',
          x: pos.x,
          y: pos.y,
          width: 200,
          height: 160,
          scale: 1,
          rotation: 0,
          opacity: 1,
          title: saved.name,
          mediaSource: 'local',
          mediaUrl: saved.uri,
        });
      });
    }
  };

  const insertDirectGifUrl = () => {
    const url = directUrl.trim();
    if (!url) return;
    const pos = centerPos();
    setDirectUrl('');
    onClose();
    void runWithSpaceLoadingBar('Loading GIF / image...', async (setProgress) => {
      await preloadRemoteMediaWithProgress(url, setProgress);
      addObjectToActiveSpace({
        kind: 'gif',
        x: pos.x,
        y: pos.y,
        width: 200,
        height: 160,
        scale: 1,
        rotation: 0,
        opacity: 1,
        title: 'GIF / Image',
        mediaSource: 'url',
        mediaUrl: url,
      });
    });
  };

  return (
    <div className="ad-modal-backdrop" onMouseDown={onClose}>
      <div className="ad-modal-panel ad-emoji-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="ad-modal-header">
          <h3>Emojis &amp; GIFs</h3>
          <button type="button" className="ad-icon-ghost-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="ad-picker-tabs">
          <button
            type="button"
            className={`ad-pill-tab ${tab === 'device' ? 'active' : ''}`}
            onClick={() => setTab('device')}
          >
            Device Emoji
          </button>
          <button
            type="button"
            className={`ad-pill-tab ${tab === 'animated' ? 'active' : ''}`}
            onClick={() => setTab('animated')}
          >
            Animated Emoji
          </button>
          <button
            type="button"
            className={`ad-pill-tab ${tab === 'gifs' ? 'active' : ''}`}
            onClick={() => setTab('gifs')}
          >
            GIFs (GIPHY)
          </button>
        </div>

        <div className="ad-launcher-search">
          <Search size={14} opacity={0.6} />
          <input
            type="text"
            placeholder={
              tab === 'gifs'
                ? 'Search GIPHY GIFs (e.g. excited, coding, cats)...'
                : tab === 'animated'
                ? `Search all ${notoCatalog.length} Noto animated emojis...`
                : 'Search emoji by name...'
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          {query && (
            <button type="button" className="ad-bm-clear-btn" onClick={() => setQuery('')}>
              <X size={12} />
            </button>
          )}
        </div>

        {tab === 'device' && (
          <>
            <div className="ad-emoji-controls">
              <select
                className="ad-mini-select"
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
              >
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <div className="ad-skin-tones">
                {SKIN_TONES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    className={`ad-tone-btn ${skinTone === st.mod ? 'active' : ''}`}
                    onClick={() => setSkinTone(st.mod)}
                    title={st.id}
                  >
                    {st.mod ? `👋${st.mod}` : '👋'}
                  </button>
                ))}
              </div>
            </div>
            <div className="ad-emoji-grid">
              {filteredDevice.map((e) => {
                const display = e.skinToneSupport && skinTone ? `${e.char}${skinTone}` : e.char;
                return (
                  <button
                    key={e.char}
                    type="button"
                    className="ad-emoji-cell"
                    title={e.name}
                    style={{ fontFamily: "'Segoe UI Emoji', 'Apple Color Emoji', sans-serif" }}
                    onClick={() => insertDeviceEmoji(e)}
                  >
                    {display}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {tab === 'animated' && (
          <>
            <div className="ad-emoji-controls">
              <span className="ad-muted-label ad-noto-status">
                <Sparkles size={12} />
                {query.trim()
                  ? `${filteredAnimated.length} matches from ${notoCatalog.length} animated emojis`
                  : `Popular & Recent (${notoCatalog.length} total — search for more)`}
              </span>
              {notoLoading && <span className="ad-badge">Loading catalog...</span>}
            </div>
            <div className="ad-emoji-grid ad-animated-grid">
              {filteredAnimated.length === 0 ? (
                <div className="ad-empty-hint" style={{ gridColumn: '1 / -1' }}>
                  No animated emojis match &ldquo;{query}&rdquo;.
                </div>
              ) : (
                filteredAnimated.map(({ item, label }) => (
                  <AnimatedEmojiTile
                    key={item.codepoint}
                    item={item}
                    label={label}
                    onSelect={() => insertAnimatedEmoji(item, label)}
                  />
                ))
              )}
            </div>
          </>
        )}

        {tab === 'gifs' && (
          <>
            <div className="ad-giphy-chips">
              {GIPHY_MOOD_CHIPS.map((chip) => {
                const active = !query.trim() && gifChip === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    className={`ad-cat-pill ${active ? 'active' : ''}`}
                    onClick={() => {
                      setQuery('');
                      setGifChip(chip.id);
                    }}
                  >
                    {chip.id === 'trending' && <Flame size={11} />}
                    {chip.label}
                  </button>
                );
              })}
            </div>

            <div className="ad-gif-extra-row">
              <button type="button" className="ad-btn-ghost" onClick={insertLocalGif}>
                <ImagePlus size={14} /> Upload GIF
              </button>
              <div className="ad-url-insert">
                <input
                  type="text"
                  placeholder="Or paste direct GIF / image URL..."
                  value={directUrl}
                  onChange={(e) => setDirectUrl(e.target.value)}
                />
                <button type="button" className="ad-btn-primary" onClick={insertDirectGifUrl}>
                  Insert
                </button>
              </div>
            </div>

            <div className="ad-gif-grid">
              {gifLoading ? (
                Array.from({ length: 8 }, (_, idx) => (
                  <div key={idx} className="ad-gif-skeleton" aria-hidden="true" />
                ))
              ) : gifResults.length === 0 ? (
                <div className="ad-empty-hint" style={{ gridColumn: '1 / -1' }}>
                  No GIPHY GIFs found. Try another keyword or paste a direct GIF URL above.
                </div>
              ) : (
                gifResults.map((g) => (
                  <div key={g.id} className="ad-gif-card">
                    <button
                      type="button"
                      className="ad-gif-thumb-btn"
                      onClick={() => insertGiphyGif(g)}
                      title={`Insert ${g.title}`}
                    >
                      <img src={g.thumbUrl || g.url} alt={g.title} loading="lazy" decoding="async" />
                    </button>
                    <div className="ad-gif-meta">
                      <span className="ad-gif-license">GIPHY</span>
                      <button
                        type="button"
                        className="ad-icon-ghost-btn"
                        title="View on GIPHY"
                        onClick={() => launchTarget(g.pageUrl)}
                      >
                        <ExternalLink size={12} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
