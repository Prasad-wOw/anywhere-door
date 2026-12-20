import { useEffect, useState } from 'react';
import {
  acquireObjectUrlRef,
  loadCachedRemoteAssetUrl,
  peekCachedUrlSync,
  releaseObjectUrlRef,
  resolveWebFileUrl,
} from '../utils/webStorage';

function getInitialResolvedUrl(raw?: string): string {
  if (!raw) return '';
  if (raw.startsWith('data:') || raw.startsWith('blob:')) return raw;
  const cached = peekCachedUrlSync(raw);
  if (cached) return cached;
  return raw.startsWith('webfile://') ? '' : raw;
}

export function useResolvedMediaUrl(raw?: string): string {
  const [url, setUrl] = useState<string>(() => getInitialResolvedUrl(raw));

  useEffect(() => {
    if (!raw) {
      setUrl('');
      return;
    }
    if (raw.startsWith('data:') || raw.startsWith('blob:')) {
      setUrl(raw);
      return;
    }

    let cancelled = false;
    let acquiredKey: string | undefined;

    const attachResolved = (resolved: string) => {
      if (cancelled || !resolved) return;
      if (resolved.startsWith('blob:')) {
        acquireObjectUrlRef(raw);
        acquiredKey = raw;
      }
      setUrl(resolved);
    };

    const syncHit = peekCachedUrlSync(raw);
    if (syncHit && syncHit.startsWith('blob:')) {
      attachResolved(syncHit);
    } else if (raw.startsWith('webfile://')) {
      resolveWebFileUrl(raw).then(attachResolved);
    } else if (/^https?:\/\//i.test(raw)) {
      // Render direct URL immediately on first visit while caching blob in background for subsequent visits
      setUrl(syncHit || raw);
      loadCachedRemoteAssetUrl(raw).then((cachedUrl) => {
        if (cachedUrl) attachResolved(cachedUrl);
      });
    } else {
      setUrl(raw);
    }

    return () => {
      cancelled = true;
      if (acquiredKey) {
        releaseObjectUrlRef(acquiredKey);
      }
    };
  }, [raw]);

  return url;
}
