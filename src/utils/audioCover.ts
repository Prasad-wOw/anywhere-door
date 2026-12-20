import { parseBuffer, selectCover } from 'music-metadata';
import { getCachedDerivedMeta, readWebFileBytes, setCachedDerivedMeta } from './webStorage';

export interface AudioMetadataInfo {
  title?: string;
  artist?: string;
  album?: string;
  duration?: number;
  coverDataUrl?: string;
}

const MAX_AUDIO_MEM_CACHE = 120;
const audioMetaCache = new Map<string, AudioMetadataInfo>();
const inFlightAudio = new Map<string, Promise<AudioMetadataInfo>>();

function setMemAudioCache(key: string, info: AudioMetadataInfo): void {
  if (audioMetaCache.has(key)) audioMetaCache.delete(key);
  audioMetaCache.set(key, info);
  if (audioMetaCache.size > MAX_AUDIO_MEM_CACHE) {
    const oldest = audioMetaCache.keys().next().value;
    if (oldest) audioMetaCache.delete(oldest);
  }
}

export function peekAudioCacheSync(fileUri: string): AudioMetadataInfo | undefined {
  const hit = audioMetaCache.get(fileUri);
  if (hit) {
    audioMetaCache.delete(fileUri);
    audioMetaCache.set(fileUri, hit);
  }
  return hit;
}

export async function extractAudioMetadata(fileUri: string): Promise<AudioMetadataInfo> {
  const memHit = peekAudioCacheSync(fileUri);
  if (memHit) return memHit;

  const pending = inFlightAudio.get(fileUri);
  if (pending) return pending;

  const task = (async (): Promise<AudioMetadataInfo> => {
    const idbKey = `audio:${fileUri}`;
    const persisted = await getCachedDerivedMeta<AudioMetadataInfo>(idbKey);
    if (persisted) {
      setMemAudioCache(fileUri, persisted);
      return persisted;
    }

    try {
      const bytes = await readWebFileBytes(fileUri);
      if (!bytes) return {};
      const meta = await parseBuffer(bytes, undefined, { duration: true, skipCovers: false });
      const cover = selectCover(meta.common.picture);
      let coverDataUrl: string | undefined;
      if (cover?.data) {
        const blob = new Blob([new Uint8Array(cover.data)], { type: cover.format || 'image/jpeg' });
        coverDataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(blob);
        });
      }
      const info: AudioMetadataInfo = {
        title: meta.common.title,
        artist: meta.common.artist,
        album: meta.common.album,
        duration: meta.format.duration,
        coverDataUrl,
      };
      setMemAudioCache(fileUri, info);
      void setCachedDerivedMeta(idbKey, info);
      return info;
    } catch {
      return {};
    }
  })().finally(() => {
    inFlightAudio.delete(fileUri);
  });

  inFlightAudio.set(fileUri, task);
  return task;
}
