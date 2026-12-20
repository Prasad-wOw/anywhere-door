export interface MediaEmbedInfo {
  provider:
    | 'youtube'
    | 'vimeo'
    | 'instagram'
    | 'youtube-music'
    | 'spotify'
    | 'soundcloud'
    | 'apple-music'
    | 'direct';
  embedUrl?: string;
  originalUrl: string;
  title: string;
}

export function resolveVideoProvider(input: string): MediaEmbedInfo {
  const url = input.trim();
  if (!/^https?:\/\//i.test(url)) {
    return { provider: 'direct', originalUrl: url, title: url.split(/[\\/]/).pop() || 'Video' };
  }

  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');

    // YouTube
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
      let videoId = '';
      if (host === 'youtu.be') {
        videoId = u.pathname.slice(1).split('/')[0];
      } else if (u.pathname.startsWith('/shorts/')) {
        videoId = u.pathname.split('/')[2] || '';
      } else if (u.pathname.startsWith('/embed/')) {
        videoId = u.pathname.split('/')[2] || '';
      } else {
        videoId = u.searchParams.get('v') || '';
      }
      if (videoId) {
        return {
          provider: 'youtube',
          embedUrl: `https://www.youtube.com/embed/${videoId}`,
          originalUrl: url,
          title: 'YouTube Video',
        };
      }
    }

    // Vimeo
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const m = u.pathname.match(/\/(\d+)/);
      if (m?.[1]) {
        return {
          provider: 'vimeo',
          embedUrl: `https://player.vimeo.com/video/${m[1]}`,
          originalUrl: url,
          title: 'Vimeo Video',
        };
      }
    }

    // Instagram Reel or Post
    if (host === 'instagram.com') {
      const m = u.pathname.match(/\/(p|reel|reels|tv)\/([A-Za-z0-9_-]+)/);
      if (m?.[2]) {
        return {
          provider: 'instagram',
          embedUrl: `https://www.instagram.com/${m[1] === 'reels' ? 'reel' : m[1]}/${m[2]}/embed`,
          originalUrl: url,
          title: 'Instagram Video',
        };
      }
    }
  } catch {
    // ignore
  }

  return { provider: 'direct', originalUrl: url, title: url };
}

export function resolveMusicProvider(input: string): MediaEmbedInfo {
  const url = input.trim();
  if (!/^https?:\/\//i.test(url)) {
    return { provider: 'direct', originalUrl: url, title: url.split(/[\\/]/).pop() || 'Audio' };
  }

  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');

    if (host === 'music.youtube.com') {
      const vid = u.searchParams.get('v');
      const list = u.searchParams.get('list');
      const embedUrl = vid
        ? `https://www.youtube.com/embed/${vid}`
        : list
        ? `https://www.youtube.com/embed/videoseries?list=${list}`
        : undefined;
      return {
        provider: 'youtube-music',
        embedUrl,
        originalUrl: url,
        title: 'YouTube Music',
      };
    }

    if (host === 'open.spotify.com') {
      const cleanPath = u.pathname.replace(/^\/intl-[a-z-]+/, '');
      return {
        provider: 'spotify',
        embedUrl: `https://open.spotify.com/embed${cleanPath}`,
        originalUrl: url,
        title: 'Spotify',
      };
    }

    if (host === 'soundcloud.com') {
      return {
        provider: 'soundcloud',
        embedUrl: `https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&color=%23ec4899&auto_play=false&show_teaser=true`,
        originalUrl: url,
        title: 'SoundCloud',
      };
    }

    if (host === 'music.apple.com') {
      return {
        provider: 'apple-music',
        embedUrl: `https://embed.music.apple.com${u.pathname}${u.search}`,
        originalUrl: url,
        title: 'Apple Music',
      };
    }
  } catch {
    // ignore
  }

  return { provider: 'direct', originalUrl: url, title: url };
}

export interface WebEmbedResolution {
  targetUrl: string;
  embedUrl: string;
  isProviderEmbed: boolean;
  title: string;
}

/**
 * Normalizes a website URL and automatically upgrades known providers
 * (YouTube, Vimeo, Instagram, Spotify, SoundCloud, Apple Music, Figma)
 * into their frame-friendly embed endpoints.
 */
export function resolveWebEmbedTarget(raw: string): WebEmbedResolution {
  const trimmed = String(raw || '').trim();
  const normalized = !trimmed
    ? ''
    : /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  if (!normalized) {
    return { targetUrl: '', embedUrl: '', isProviderEmbed: false, title: 'Web Embed' };
  }

  const vid = resolveVideoProvider(normalized);
  if (vid.embedUrl) {
    return {
      targetUrl: normalized,
      embedUrl: vid.embedUrl,
      isProviderEmbed: true,
      title: vid.title,
    };
  }

  const mus = resolveMusicProvider(normalized);
  if (mus.embedUrl) {
    return {
      targetUrl: normalized,
      embedUrl: mus.embedUrl,
      isProviderEmbed: true,
      title: mus.title,
    };
  }

  try {
    const u = new URL(normalized);
    const host = u.hostname.replace(/^www\./, '');
    if (host === 'figma.com' && /^\/(file|design|proto|board|slides)\//.test(u.pathname)) {
      return {
        targetUrl: normalized,
        embedUrl: `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(normalized)}`,
        isProviderEmbed: true,
        title: 'Figma',
      };
    }
    return {
      targetUrl: normalized,
      embedUrl: normalized,
      isProviderEmbed: false,
      title: host,
    };
  } catch {
    return {
      targetUrl: normalized,
      embedUrl: normalized,
      isProviderEmbed: false,
      title: normalized,
    };
  }
}

const embedCheckCache = new Map<string, Promise<{ blocked: boolean; finalUrl: string }>>();

export function isChromeExtensionContext(): boolean {
  return typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:';
}

export async function checkWebEmbedBlocked(
  url: string
): Promise<{ blocked: boolean; finalUrl: string }> {
  if (!url || isChromeExtensionContext()) {
    return { blocked: false, finalUrl: url };
  }
  const existing = embedCheckCache.get(url);
  if (existing) return existing;

  const task = (async () => {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`/api/embed-check?url=${encodeURIComponent(url)}`, {
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      if (!res.ok) return { blocked: false, finalUrl: url };
      const data = await res.json();
      return {
        blocked: Boolean(data?.blocked),
        finalUrl: typeof data?.finalUrl === 'string' && data.finalUrl ? data.finalUrl : url,
      };
    } catch {
      return { blocked: false, finalUrl: url };
    }
  })();

  embedCheckCache.set(url, task);
  return task;
}

export function buildLocalEmbedProxyUrl(url: string, originalUrl?: string): string {
  const qs = new URLSearchParams({ url });
  if (originalUrl && originalUrl !== url) {
    qs.set('orig', originalUrl);
  }
  return `/api/embed-proxy?${qs.toString()}`;
}
