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

async function fetchJson(url: string, timeoutMs = 6000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'AnywhereDoor/1.0 (Desktop Launcher)',
        Accept: 'application/json, text/plain, */*',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSuggestions(
  engineKind: 'google' | 'bing' | 'custom',
  query: string,
  suggestionsUrlTemplate?: string
): Promise<string[]> {
  const q = query.trim();
  if (!q) return [];
  const encoded = encodeURIComponent(q);

  let url = '';
  if (engineKind === 'google') {
    url = `https://suggestqueries.google.com/complete/search?client=firefox&q=${encoded}`;
  } else if (engineKind === 'bing') {
    url = `https://api.bing.com/osjson.aspx?query=${encoded}`;
  } else if (suggestionsUrlTemplate) {
    if (suggestionsUrlTemplate.includes('{query}')) {
      url = suggestionsUrlTemplate.replace(/\{query\}/g, encoded);
    } else if (suggestionsUrlTemplate.includes('%s')) {
      url = suggestionsUrlTemplate.replace(/%s/g, encoded);
    } else {
      url = `${suggestionsUrlTemplate}${encoded}`;
    }
  }

  if (!url) return [];

  try {
    const data = await fetchJson(url, 4000);
    // Standard OpenSearch JSON: [query, [suggestions...], ...]
    if (Array.isArray(data) && Array.isArray(data[1])) {
      return data[1].filter((s: any) => typeof s === 'string').slice(0, 8);
    }
    return [];
  } catch {
    return [];
  }
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

export async function searchWikimediaGifs(query: string): Promise<WikimediaGifResult[]> {
  const q = query.trim() || 'animation';
  const searchTerm = `${q} filetype:bitmap`;
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
    q + ' .gif'
  )}&gsrlimit=24&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=320&format=json&origin=*`;

  try {
    const data = await fetchJson(url, 8000);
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
    // Fallback query without .gif suffix in search term if needed
    void searchTerm;
    return [];
  }
}

export async function geocodeOpenMeteo(query: string) {
  const q = query.trim();
  if (!q) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`;
  try {
    const data = await fetchJson(url, 6000);
    return Array.isArray(data?.results) ? data.results : [];
  } catch {
    return [];
  }
}

export async function fetchOpenMeteoWeather(lat: number, lon: number) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&forecast_days=3`;
  try {
    return await fetchJson(url, 6000);
  } catch {
    return null;
  }
}
