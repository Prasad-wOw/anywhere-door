export interface WikimediaGifResult {
  title: string;
  url: string;
  thumbUrl: string;
  pageUrl: string;
  license: string;
  author: string;
  width?: number;
  height?: number;
}

export interface GiphyGifResult {
  id: string;
  title: string;
  url: string;
  thumbUrl: string;
  pageUrl: string;
}

export interface NotoAnimatedEmojiEntry {
  codepoint: string;
  char: string;
  name: string;
  tags: string[];
  categories: string[];
  popularity: number;
}

function jsonpRequest(url: string, callbackParam: string, timeoutMs = 4500): Promise<any> {
  return new Promise((resolve, reject) => {
    const cbName = `__ad_cb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const script = document.createElement('script');
    const sep = url.includes('?') ? '&' : '?';
    const fullUrl = `${url}${sep}${callbackParam}=${cbName}`;

    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('JSONP timeout'));
    }, timeoutMs);

    const cleanup = () => {
      window.clearTimeout(timer);
      delete (window as any)[cbName];
      if (script.parentNode) script.parentNode.removeChild(script);
    };

    (window as any)[cbName] = (data: any) => {
      cleanup();
      resolve(data);
    };

    script.src = fullUrl;
    script.async = true;
    script.onerror = () => {
      cleanup();
      reject(new Error('JSONP error'));
    };
    document.head.appendChild(script);
  });
}

export async function fetchWebSuggestions(
  engineKind: 'google' | 'bing' | 'custom',
  query: string,
  suggestionsUrlTemplate?: string
): Promise<string[]> {
  const q = query.trim();
  if (!q) return [];
  const encoded = encodeURIComponent(q);
  const isExtension = Boolean((globalThis as any).chrome?.runtime?.id);

  try {
    if (engineKind === 'google') {
      const url = `https://suggestqueries.google.com/complete/search?client=firefox&q=${encoded}`;
      const data = isExtension
        ? await fetch(url).then((r) => (r.ok ? r.json() : null))
        : await jsonpRequest(url, 'callback');
      if (Array.isArray(data) && Array.isArray(data[1])) {
        return data[1].filter((s: any) => typeof s === 'string').slice(0, 8);
      }
      return [];
    }

    if (engineKind === 'bing') {
      const data = isExtension
        ? await fetch(`https://api.bing.com/osjson.aspx?query=${encoded}`).then((r) =>
            r.ok ? r.json() : null
          )
        : await jsonpRequest(
            `https://api.bing.com/osjson.aspx?query=${encoded}&JsonType=callback`,
            'JsonCallback'
          );
      if (Array.isArray(data) && Array.isArray(data[1])) {
        return data[1].filter((s: any) => typeof s === 'string').slice(0, 8);
      }
      return [];
    }

    if (suggestionsUrlTemplate) {
      let url = '';
      if (suggestionsUrlTemplate.includes('{query}')) {
        url = suggestionsUrlTemplate.replace(/\{query\}/g, encoded);
      } else if (suggestionsUrlTemplate.includes('%s')) {
        url = suggestionsUrlTemplate.replace(/%s/g, encoded);
      } else {
        url = `${suggestionsUrlTemplate}${encoded}`;
      }
      const res = await fetch(url);
      if (!res.ok) return [];
      const data = await res.json();
      if (Array.isArray(data) && Array.isArray(data[1])) {
        return data[1].filter((s: any) => typeof s === 'string').slice(0, 8);
      }
    }
  } catch {
    return [];
  }
  return [];
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

function extractGiphyFromHtml(html: string, queryLabel: string): GiphyGifResult[] {
  const re =
    /https:\/\/media\d?\.giphy\.com\/media\/([^"\\]+)\/([A-Za-z0-9]{10,24})\/(?:200\.webp|200\.gif|giphy\.gif)/g;
  const byId = new Map<string, { id: string; prefix: string }>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const prefix = m[1];
    const id = m[2];
    if (!byId.has(id)) {
      byId.set(id, { id, prefix });
    }
    if (byId.size >= 28) break;
  }
  return Array.from(byId.values()).map(({ id, prefix }) => ({
    id,
    title: queryLabel ? `${queryLabel} GIF` : 'Trending GIPHY GIF',
    thumbUrl: `https://media.giphy.com/media/${prefix}/${id}/200.gif`,
    url: `https://media.giphy.com/media/${prefix}/${id}/giphy.gif`,
    pageUrl: `https://giphy.com/gifs/${id}`,
  }));
}

const giphyQueryCache = new Map<string, GiphyGifResult[]>();

/** Fetches trending or searched GIFs from GIPHY with extension & web proxy support + in-memory cache. */
export async function searchGiphyGifsWeb(query: string): Promise<GiphyGifResult[]> {
  const cleanQ = query.trim();
  const cacheKey = (cleanQ || 'trending').toLowerCase();
  const cached = giphyQueryCache.get(cacheKey);
  if (cached) return cached;

  const isExtension = Boolean((globalThis as any).chrome?.runtime?.id);
  try {
    let results: GiphyGifResult[] = [];
    if (isExtension) {
      const slug = cleanQ
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, ' ')
        .trim()
        .replace(/\s+/g, '-');
      const target =
        !cleanQ || cacheKey === 'trending' || !slug
          ? 'https://giphy.com/trending-gifs'
          : `https://giphy.com/search/${encodeURIComponent(slug)}`;
      const res = await fetch(target);
      if (res.ok) {
        results = extractGiphyFromHtml(await res.text(), cleanQ);
      }
    } else {
      const res = await fetch(`/api/giphy?q=${encodeURIComponent(cleanQ)}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.results)) {
          results = data.results;
        }
      }
    }
    if (results.length > 0) {
      giphyQueryCache.set(cacheKey, results);
    }
    return results;
  } catch {
    return [];
  }
}

const NOTO_CATALOG_CACHE_KEY = 'noto_anim_catalog_v1';
const NOTO_CATALOG_TTL_MS = 7 * 86400_000;
let notoMemoryCatalog: NotoAnimatedEmojiEntry[] | null = null;
let notoFetchPromise: Promise<NotoAnimatedEmojiEntry[]> | null = null;

function notoCodepointToChar(cpStr: string): string {
  try {
    const parts = cpStr
      .split('_')
      .map((h) => parseInt(h, 16))
      .filter((n) => Number.isFinite(n) && n > 0);
    return parts.length > 0 ? String.fromCodePoint(...parts) : '';
  } catch {
    return '';
  }
}

/**
 * Fetches Google's complete published Noto animated emoji catalog (~881 entries),
 * ranked by popularity, with module-memory and localStorage caching.
 */
export async function fetchAllNotoAnimatedEmojis(): Promise<NotoAnimatedEmojiEntry[]> {
  if (notoMemoryCatalog) return notoMemoryCatalog;
  if (notoFetchPromise) return notoFetchPromise;

  try {
    const raw = localStorage.getItem(NOTO_CATALOG_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        Array.isArray(parsed.entries) &&
        parsed.entries.length > 50 &&
        Date.now() - Number(parsed.cachedAt || 0) < NOTO_CATALOG_TTL_MS
      ) {
        notoMemoryCatalog = parsed.entries;
        return notoMemoryCatalog!;
      }
    }
  } catch {
    // ignore storage errors
  }

  notoFetchPromise = fetch('https://googlefonts.github.io/noto-emoji-animation/data/api.json')
    .then(async (res) => {
      if (!res.ok) return [];
      const data = await res.json();
      const icons: any[] = Array.isArray(data?.icons) ? data.icons : [];
      const entries: NotoAnimatedEmojiEntry[] = [];
      for (const ic of icons) {
        const cp = String(ic?.codepoint || '').trim();
        const ch = notoCodepointToChar(cp);
        if (!cp || !ch) continue;
        const tags = Array.isArray(ic.tags)
          ? ic.tags.map((t: any) => String(t).replace(/^:+|:+$/g, '').replace(/-/g, ' ').trim()).filter(Boolean)
          : [];
        const categories = Array.isArray(ic.categories) ? ic.categories.map(String) : [];
        entries.push({
          codepoint: cp,
          char: ch,
          name: tags[0] || cp,
          tags,
          categories,
          popularity: Number(ic.popularity || 0),
        });
      }
      entries.sort((a, b) => b.popularity - a.popularity);
      if (entries.length > 0) {
        notoMemoryCatalog = entries;
        try {
          localStorage.setItem(
            NOTO_CATALOG_CACHE_KEY,
            JSON.stringify({ cachedAt: Date.now(), entries })
          );
        } catch {
          // ignore quota errors
        }
      }
      return entries;
    })
    .catch(() => [])
    .finally(() => {
      notoFetchPromise = null;
    });

  return notoFetchPromise;
}

export async function searchWikimediaGifsWeb(query: string): Promise<WikimediaGifResult[]> {
  const q = query.trim() || 'animation';
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
    `${q} .gif`
  )}&gsrlimit=24&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=320&format=json&origin=*`;

  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    const pages = data?.query?.pages;
    if (!pages) return [];

    const results: WikimediaGifResult[] = [];
    for (const key of Object.keys(pages)) {
      const page = pages[key];
      const info = page?.imageinfo?.[0];
      if (!info) continue;
      const mime = String(info.mime || '');
      const fileUrl = String(info.url || '');
      if (mime !== 'image/gif' && !fileUrl.toLowerCase().endsWith('.gif')) continue;

      const meta = info.extmetadata || {};
      const license = stripHtml(meta.LicenseShortName?.value || meta.License?.value || 'Wikimedia Commons');
      const author = stripHtml(meta.Artist?.value || 'Wikimedia contributor');
      const title = String(page.title || '').replace(/^File:/i, '');

      results.push({
        title,
        url: fileUrl,
        thumbUrl: info.thumburl || fileUrl,
        pageUrl: info.descriptionurl || `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(title)}`,
        license,
        author,
        width: info.width,
        height: info.height,
      });
    }
    return results;
  } catch {
    return [];
  }
}

export async function geocodeOpenMeteoWeb(query: string) {
  const q = query.trim();
  if (!q) return [];
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.results) ? data.results : [];
  } catch {
    return [];
  }
}

export async function fetchOpenMeteoWeatherWeb(lat: number, lon: number) {
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&forecast_days=3`
    );
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/* ---------------- GOOGLE CALENDAR & TASKS SYNC ---------------- */
const GOOGLE_SCOPES =
  'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/tasks https://www.googleapis.com/auth/userinfo.email';

export function getGoogleOAuthTargetHint(): { isExtension: boolean; value: string; label: string } {
  const cr = (globalThis as {
    chrome?: { runtime?: { id?: string }; identity?: { getRedirectURL?: () => string; launchWebAuthFlow?: unknown } };
  }).chrome;
  if (cr?.runtime?.id && cr?.identity?.getRedirectURL) {
    return {
      isExtension: true,
      value: cr.identity.getRedirectURL(),
      label: 'Copy Redirect URI',
    };
  }
  return {
    isExtension: false,
    value: typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:5173',
    label: 'Copy Origin',
  };
}

let gsiPromise: Promise<void> | null = null;
function loadGsiScript(): Promise<void> {
  if ((window as any).google?.accounts?.oauth2) return Promise.resolve();
  if (gsiPromise) return gsiPromise;
  gsiPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load Google Identity Services'));
    document.head.appendChild(s);
  });
  return gsiPromise;
}

export async function connectGoogleCalendarAndTasks(clientId: string): Promise<{
  accessToken: string;
  expiresAt: number;
  email?: string;
}> {
  const cr = (globalThis as {
    chrome?: {
      runtime?: { id?: string; lastError?: { message?: string } };
      identity?: {
        getRedirectURL?: () => string;
        launchWebAuthFlow?: (
          details: { url: string; interactive: boolean },
          cb: (redirectUrl?: string) => void
        ) => void;
      };
    };
  }).chrome;

  let accessToken = '';
  let expiresAt = Date.now() + 3600 * 1000;

  // In MV3 Chrome Extensions, CSP forbids external scripts (accounts.google.com/gsi/client).
  // Use chrome.identity.launchWebAuthFlow when running inside the Chrome Extension.
  if (cr?.runtime?.id && cr?.identity?.launchWebAuthFlow && cr?.identity?.getRedirectURL) {
    const redirectUri = cr.identity.getRedirectURL();
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', clientId.trim());
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'token');
    authUrl.searchParams.set('scope', GOOGLE_SCOPES);
    authUrl.searchParams.set('prompt', 'consent');
    authUrl.searchParams.set('include_granted_scopes', 'true');

    const returnedUrl = await new Promise<string>((resolve, reject) => {
      cr.identity!.launchWebAuthFlow!({ url: authUrl.toString(), interactive: true }, (resUrl) => {
        const err = cr.runtime?.lastError?.message;
        if (err || !resUrl) {
          reject(new Error(err || 'Google sign-in window closed before completing authentication'));
          return;
        }
        resolve(resUrl);
      });
    });

    const hashParams = new URLSearchParams(new URL(returnedUrl).hash.replace(/^#/, ''));
    const errParam = hashParams.get('error');
    if (errParam) throw new Error(hashParams.get('error_description') || errParam);
    accessToken = hashParams.get('access_token') || '';
    if (!accessToken) throw new Error('Google sign-in did not return an access token');
    expiresAt = Date.now() + (Number(hashParams.get('expires_in')) || 3600) * 1000;
  } else {
    await loadGsiScript();
    const oauth2 = (window as any).google?.accounts?.oauth2;
    if (!oauth2) throw new Error('Google OAuth client unavailable');

    const tokenResp: any = await new Promise((resolve, reject) => {
      const client = oauth2.initTokenClient({
        client_id: clientId.trim(),
        scope: GOOGLE_SCOPES,
        callback: (resp: any) => {
          if (resp?.error) reject(new Error(resp.error_description || resp.error));
          else resolve(resp);
        },
      });
      client.requestAccessToken({ prompt: 'consent' });
    });

    accessToken = tokenResp.access_token;
    expiresAt = Date.now() + (Number(tokenResp.expires_in) || 3600) * 1000;
  }

  let email: string | undefined;
  try {
    const uRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (uRes.ok) {
      const u = await uRes.json();
      email = u.email;
    }
  } catch {
    // ignore
  }
  return { accessToken, expiresAt, email };
}

export async function syncGoogleMonthEvents(
  accessToken: string,
  year: number,
  monthZeroBased: number
) {
  const timeMin = new Date(year, monthZeroBased, 1).toISOString();
  const timeMax = new Date(year, monthZeroBased + 1, 1).toISOString();
  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&timeMin=${encodeURIComponent(
    timeMin
  )}&timeMax=${encodeURIComponent(timeMax)}&maxResults=150`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Google Calendar HTTP ${res.status}`);
  const data = await res.json();
  const map: Record<string, Array<{ id: string; summary: string; dateKey: string; timeLabel?: string; htmlLink?: string }>> = {};

  for (const ev of data.items || []) {
    const startRaw = ev.start?.dateTime || ev.start?.date;
    if (!startRaw) continue;
    const dateKey = String(startRaw).slice(0, 10);
    const timeLabel = ev.start?.dateTime
      ? new Date(ev.start.dateTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : 'All day';
    if (!map[dateKey]) map[dateKey] = [];
    map[dateKey].push({
      id: ev.id,
      summary: ev.summary || '(Untitled event)',
      dateKey,
      timeLabel,
      htmlLink: ev.htmlLink,
    });
  }
  return map;
}

function localDateKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export async function fetchGoogleTasks(accessToken: string) {
  const res = await fetch(
    'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks?showCompleted=true&maxResults=100',
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) throw new Error(`Google Tasks HTTP ${res.status}`);
  const data = await res.json();
  const byDate: Record<string, Array<{ id: string; text: string; completed: boolean; indent: number; googleTaskId: string }>> = {};
  const fallbackToday = localDateKey();
  for (const t of data.items || []) {
    if (!t.title) continue;
    const dateKey = t.due ? String(t.due).slice(0, 10) : fallbackToday;
    if (!byDate[dateKey]) byDate[dateKey] = [];
    byDate[dateKey].push({
      id: `gt-${t.id}`,
      googleTaskId: t.id,
      text: t.title,
      completed: t.status === 'completed',
      indent: t.parent ? 1 : 0,
    });
  }
  return byDate;
}

export async function pushGoogleTask(
  accessToken: string,
  title: string,
  dateKey: string,
  completed: boolean,
  googleTaskId?: string
): Promise<string | undefined> {
  const body = {
    title,
    status: completed ? 'completed' : 'needsAction',
    due: `${dateKey}T00:00:00.000Z`,
  };
  if (googleTaskId) {
    const res = await fetch(
      `https://tasks.googleapis.com/tasks/v1/lists/@default/tasks/${encodeURIComponent(googleTaskId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      }
    );
    if (res.ok) {
      const d = await res.json();
      return d.id;
    }
  } else {
    const res = await fetch('https://tasks.googleapis.com/tasks/v1/lists/@default/tasks', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const d = await res.json();
      return d.id;
    }
  }
  return googleTaskId;
}

export async function deleteGoogleTask(accessToken: string, googleTaskId: string): Promise<void> {
  await fetch(
    `https://tasks.googleapis.com/tasks/v1/lists/@default/tasks/${encodeURIComponent(googleTaskId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  ).catch(() => {});
}

export interface ParsedIcsData {
  events: Record<
    string,
    Array<{ id: string; summary: string; dateKey: string; timeLabel?: string; htmlLink?: string }>
  >;
  tasks: Record<
    string,
    Array<{ id: string; text: string; completed: boolean; indent: number }>
  >;
}

/**
 * Parses a standard .ics (iCalendar) export or Google Calendar Secret iCal feed
 * into both calendar events (VEVENT) and any embedded tasks (VTODO).
 */
export function parseIcsCalendarData(icsText: string): ParsedIcsData {
  const unfolded = icsText.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);
  const events: ParsedIcsData['events'] = {};
  const tasks: ParsedIcsData['tasks'] = {};

  let blockType: 'VEVENT' | 'VTODO' | null = null;
  let uidVal = '';
  let summary = '';
  let dtStart = '';
  let dueStr = '';
  let statusStr = '';
  let urlVal = '';

  const unescapeIcs = (s: string) =>
    s.replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\n/gi, ' ').trim();

  const extractDateParts = (raw: string) => {
    const m = raw.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
    if (!m) return null;
    const dateKey = `${m[1]}-${m[2]}-${m[3]}`;
    let timeLabel = 'All day';
    if (m[4] && m[5]) {
      const isUtc = raw.endsWith('Z');
      const d = isUtc
        ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])))
        : new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
      timeLabel = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return { dateKey, timeLabel };
  };

  const flushBlock = () => {
    if (blockType === 'VEVENT') {
      const parsed = extractDateParts(dtStart);
      if (!parsed) return;
      if (!events[parsed.dateKey]) events[parsed.dateKey] = [];
      events[parsed.dateKey].push({
        id: uidVal || `ics-${parsed.dateKey}-${events[parsed.dateKey].length}`,
        summary: unescapeIcs(summary) || '(Untitled event)',
        dateKey: parsed.dateKey,
        timeLabel: parsed.timeLabel,
        htmlLink: urlVal || undefined,
      });
    } else if (blockType === 'VTODO') {
      const text = unescapeIcs(summary);
      if (!text) return;
      const parsed = extractDateParts(dueStr || dtStart);
      const dateKey = parsed?.dateKey || localDateKey();
      if (!tasks[dateKey]) tasks[dateKey] = [];
      tasks[dateKey].push({
        id: uidVal ? `ics-todo-${uidVal}` : `ics-todo-${dateKey}-${tasks[dateKey].length}`,
        text,
        completed: statusStr.toUpperCase() === 'COMPLETED',
        indent: 0,
      });
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === 'BEGIN:VEVENT' || line === 'BEGIN:VTODO') {
      blockType = line === 'BEGIN:VEVENT' ? 'VEVENT' : 'VTODO';
      uidVal = '';
      summary = '';
      dtStart = '';
      dueStr = '';
      statusStr = '';
      urlVal = '';
      continue;
    }
    if (line === 'END:VEVENT' || line === 'END:VTODO') {
      if (blockType) flushBlock();
      blockType = null;
      continue;
    }
    if (!blockType) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const keyPart = line.slice(0, colonIdx).toUpperCase();
    const keyBase = keyPart.split(';')[0];
    const val = line.slice(colonIdx + 1).trim();

    if (keyBase === 'UID') uidVal = val;
    else if (keyBase === 'SUMMARY') summary = val;
    else if (keyBase === 'DTSTART') dtStart = val;
    else if (keyBase === 'DUE') dueStr = val;
    else if (keyBase === 'STATUS') statusStr = val;
    else if (keyBase === 'URL') urlVal = val;
  }

  return { events, tasks };
}

export function parseIcsCalendarEvents(icsText: string) {
  return parseIcsCalendarData(icsText).events;
}

export async function fetchIcsCalendarData(icalUrl: string): Promise<ParsedIcsData> {
  const normalized = icalUrl.trim().replace(/^webcal:\/\//i, 'https://');
  const isExtension = Boolean((globalThis as any).chrome?.runtime?.id);
  const isLocalHost =
    typeof window !== 'undefined' &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(window.location.origin);

  let text = '';
  if (!isExtension && isLocalHost) {
    const proxyRes = await fetch(`/api/ics-proxy?url=${encodeURIComponent(normalized)}`);
    if (!proxyRes.ok) {
      throw new Error(`iCal fetch failed (HTTP ${proxyRes.status})`);
    }
    text = await proxyRes.text();
  } else {
    const res = await fetch(normalized);
    if (!res.ok) throw new Error(`iCal HTTP ${res.status}`);
    text = await res.text();
  }

  if (!text.includes('BEGIN:VCALENDAR')) {
    throw new Error('URL did not return a valid .ics calendar feed (check Google Calendar Secret iCal URL)');
  }
  return parseIcsCalendarData(text);
}

export async function fetchIcsCalendarEvents(icalUrl: string) {
  const parsed = await fetchIcsCalendarData(icalUrl);
  return parsed.events;
}
