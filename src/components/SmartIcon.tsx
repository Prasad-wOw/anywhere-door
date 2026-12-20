import React, { memo, useEffect, useMemo, useState } from 'react';
import {
  findBrandIcon,
  getMdiFallbackPath,
  getWebsiteFaviconCandidates,
  resolveTheSvgIcon,
} from '../utils/iconResolver';
import {
  acquireObjectUrlRef,
  getCachedDerivedMeta,
  loadCachedRemoteAssetUrl,
  peekCachedUrlSync,
  releaseObjectUrlRef,
  setCachedDerivedMeta,
} from '../utils/webStorage';

interface SmartIconProps {
  kind?: string;
  title?: string;
  target?: string;
  iconSourcePath?: string;
  customIconUrl?: string;
  fallbackIconUrl?: string;
  size?: number;
  className?: string;
  preferNative?: boolean;
  onColorResolved?: (hex: string) => void;
}

const WINNERS_META_KEY = 'icon_winners_v3';
const MAX_WINNER_ENTRIES = 400;
const iconWinnerMap = new Map<string, string>();
let winnersLoadedPromise: Promise<void> | null = null;
let winnersSaveTimer: number | null = null;

function scheduleWinnersPersist(): void {
  if (winnersSaveTimer !== null) window.clearTimeout(winnersSaveTimer);
  winnersSaveTimer = window.setTimeout(() => {
    winnersSaveTimer = null;
    void setCachedDerivedMeta(WINNERS_META_KEY, Object.fromEntries(iconWinnerMap));
  }, 1200);
}

function ensureWinnersLoaded(): Promise<void> {
  if (winnersLoadedPromise) return winnersLoadedPromise;
  winnersLoadedPromise = getCachedDerivedMeta<Record<string, string>>(WINNERS_META_KEY)
    .then((data) => {
      if (data && typeof data === 'object') {
        for (const [k, v] of Object.entries(data)) {
          if (typeof v === 'string' && !iconWinnerMap.has(k)) {
            iconWinnerMap.set(k, v);
          }
        }
      }
    })
    .catch(() => {});
  return winnersLoadedPromise;
}

function recordWinningIconUrl(cacheKey: string, url: string): void {
  if (!cacheKey || !url || iconWinnerMap.get(cacheKey) === url) return;
  if (iconWinnerMap.has(cacheKey)) iconWinnerMap.delete(cacheKey);
  iconWinnerMap.set(cacheKey, url);
  if (iconWinnerMap.size > MAX_WINNER_ENTRIES) {
    const oldest = iconWinnerMap.keys().next().value;
    if (oldest) iconWinnerMap.delete(oldest);
  }
  scheduleWinnersPersist();
}

function forgetWinningIconUrl(cacheKey: string, failedUrl: string): void {
  if (!cacheKey || !failedUrl) return;
  if (iconWinnerMap.get(cacheKey) === failedUrl) {
    iconWinnerMap.delete(cacheKey);
    scheduleWinnersPersist();
  }
}

export const SmartIcon: React.FC<SmartIconProps> = memo(
  ({
    kind,
    title,
    target,
    customIconUrl,
    fallbackIconUrl,
    size = 28,
    className = '',
    onColorResolved,
  }) => {
    const brand = useMemo(() => findBrandIcon(title, target), [title, target]);
    const theSvg = useMemo(() => resolveTheSvgIcon(title, target, kind), [title, target, kind]);
    const isAnywhereDoor = Boolean(
      title?.toLowerCase().includes('anywhere door') || target?.toLowerCase().includes('anywhere-door')
    );

    const cacheKey = useMemo(
      () => `${kind || ''}|${title || ''}|${target || ''}|${customIconUrl || ''}`,
      [kind, title, target, customIconUrl]
    );

    const onlineCandidates = useMemo(() => {
      const favs = getWebsiteFaviconCandidates(target || '', title);
      const list: string[] = [];
      if (customIconUrl) list.push(customIconUrl);
      const winner = iconWinnerMap.get(cacheKey);
      if (winner) list.push(winner);
      // Prioritize Chrome bookmark / website favicon sources first; fall back to iconSource (thesvg/jsdelivr/explicit)
      for (const u of [...favs, ...theSvg.urls, ...(fallbackIconUrl ? [fallbackIconUrl] : [])]) {
        if (u && !list.includes(u)) list.push(u);
      }
      return list;
    }, [customIconUrl, fallbackIconUrl, cacheKey, theSvg.urls, target, title]);

    const [failedUrls, setFailedUrls] = useState<string[]>([]);
    const activeCandidates = useMemo(
      () => onlineCandidates.filter((c) => !failedUrls.includes(c)),
      [onlineCandidates, failedUrls]
    );

    const [resolvedImg, setResolvedImg] = useState<{ src: string; origUrl: string } | null>(() => {
      for (const cand of onlineCandidates) {
        const hit = peekCachedUrlSync(cand);
        if (hit) return { src: hit, origUrl: cand };
      }
      return null;
    });
    const [allFailed, setAllFailed] = useState(false);

    useEffect(() => {
      setFailedUrls([]);
    }, [cacheKey]);

    useEffect(() => {
      if (brand?.hex && onColorResolved) {
        onColorResolved(`#${brand.hex}`);
      }
    }, [brand?.hex, onColorResolved]);

    useEffect(() => {
      if (isAnywhereDoor || activeCandidates.length === 0) {
        setResolvedImg(null);
        setAllFailed(activeCandidates.length === 0);
        return;
      }

      let cancelled = false;
      let acquiredOrigUrl: string | undefined;

      // Fast sync path
      for (const cand of activeCandidates) {
        const hit = peekCachedUrlSync(cand);
        if (hit) {
          if (hit.startsWith('blob:')) {
            acquireObjectUrlRef(cand);
            acquiredOrigUrl = cand;
          }
          setResolvedImg({ src: hit, origUrl: cand });
          setAllFailed(false);
          return () => {
            if (acquiredOrigUrl) releaseObjectUrlRef(acquiredOrigUrl);
          };
        }
      }

      (async () => {
        await ensureWinnersLoaded();
        if (cancelled) return;

        // Reorder with newly loaded persistent winner if available and not marked failed
        const winner = iconWinnerMap.get(cacheKey);
        const ordered =
          winner && !failedUrls.includes(winner)
            ? [winner, ...activeCandidates.filter((c) => c !== winner)]
            : activeCandidates;

        for (const cand of ordered) {
          const isCorsSafeSvg =
            cand.includes('thesvg.org') || cand.includes('cdn.jsdelivr.net');
          if (!isCorsSafeSvg) {
            setResolvedImg({ src: cand, origUrl: cand });
            setAllFailed(false);
            return;
          }
          const loaded = await loadCachedRemoteAssetUrl(cand);
          if (cancelled) return;
          if (loaded) {
            if (loaded.startsWith('blob:')) {
              acquireObjectUrlRef(cand);
              acquiredOrigUrl = cand;
            }
            setResolvedImg({ src: loaded, origUrl: cand });
            setAllFailed(false);
            return;
          }
        }
        if (!cancelled) {
          setResolvedImg(null);
          setAllFailed(true);
        }
      })();

      return () => {
        cancelled = true;
        if (acquiredOrigUrl) {
          releaseObjectUrlRef(acquiredOrigUrl);
        }
      };
    }, [isAnywhereDoor, cacheKey, activeCandidates, failedUrls]);

    const handleImgError = () => {
      if (!resolvedImg) return;
      const failedUrl = resolvedImg.origUrl;
      forgetWinningIconUrl(cacheKey, failedUrl);
      setFailedUrls((prev) => (prev.includes(failedUrl) ? prev : [...prev, failedUrl]));
    };

    const handleImgLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
      if (!resolvedImg) return;
      const w = e.currentTarget.naturalWidth;
      if (w === 0) {
        handleImgError();
        return;
      }
      // Chrome extension _favicon returns a generic 16x16 globe when Chrome has not cached a real site icon yet;
      // fall through to high-res favicon / iconSource candidates when other candidates exist.
      const isExtFallbackGlobe =
        resolvedImg.origUrl.includes('/_favicon/') &&
        w <= 16 &&
        activeCandidates.length > 1;
      if (isExtFallbackGlobe) {
        handleImgError();
        return;
      }
      recordWinningIconUrl(cacheKey, resolvedImg.origUrl);
    };

    // 1. Crisp local door mark for Anywhere Door itself
    if (isAnywhereDoor && brand) {
      return (
        <div
          className={`smart-icon-box ${className}`}
          style={{ width: size, height: size, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
        >
          <svg
            viewBox="0 0 24 24"
            width={size * 0.86}
            height={size * 0.86}
            fill={`#${brand.hex}`}
            aria-hidden="true"
          >
            <path d={brand.svgPath} />
          </svg>
        </div>
      );
    }

    // 2. Cached or fetched real icon (thesvg.org SVG, custom URL, or favicon)
    if (resolvedImg && !allFailed) {
      const isMonoTheSvg = Boolean(resolvedImg.origUrl.includes('thesvg') && theSvg.monoInk);
      return (
        <div
          className={`smart-icon-box ${isMonoTheSvg ? 'is-mono-ink' : ''} ${className}`}
          style={{ width: size, height: size, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
        >
          <img
            src={resolvedImg.src}
            alt={title || ''}
            style={{ width: '88%', height: '88%', objectFit: 'contain', borderRadius: 4 }}
            draggable={false}
            decoding="async"
            onLoad={handleImgLoad}
            onError={handleImgError}
          />
        </div>
      );
    }

    // 3. Offline bundled brand SVG fallback (shown instantly while loading or if offline/all failed)
    if (brand) {
      return (
        <div
          className={`smart-icon-box ${className}`}
          style={{ width: size, height: size, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
        >
          <svg
            viewBox="0 0 24 24"
            width={size * 0.86}
            height={size * 0.86}
            fill={`#${brand.hex}`}
            aria-hidden="true"
          >
            <path d={brand.svgPath} />
          </svg>
        </div>
      );
    }

    // 4. Material Design fallback
    const ext = target && target.includes('.') ? `.${target.split('.').pop()}` : '';
    const mdiPath = getMdiFallbackPath(kind, ext);
    return (
      <div
        className={`smart-icon-box ${className}`}
        style={{ width: size, height: size, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
      >
        <svg viewBox="0 0 24 24" width={size * 0.86} height={size * 0.86} fill="currentColor" opacity={0.82} aria-hidden="true">
          <path d={mdiPath} />
        </svg>
      </div>
    );
  }
);
