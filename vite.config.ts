import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

/** Local proxy endpoint so browser sessions can fetch cross-origin Google/iCal .ics feeds without CORS blocks. */
function icsProxyPlugin(): Plugin {
  const attachMiddleware = (middlewares: any) => {
    middlewares.use('/api/ics-proxy', async (req: any, res: any) => {
      try {
        const reqUrl = new URL(req.url || '', 'http://localhost');
        const targetRaw = (reqUrl.searchParams.get('url') || '').trim();
        if (!targetRaw) {
          res.statusCode = 400;
          res.end('Missing url parameter');
          return;
        }
        const normalized = targetRaw.replace(/^webcal:\/\//i, 'https://');
        let parsed: URL;
        try {
          parsed = new URL(normalized);
        } catch {
          res.statusCode = 400;
          res.end('Invalid URL');
          return;
        }
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          res.statusCode = 400;
          res.end('Unsupported URL protocol');
          return;
        }
        const upstream = await fetch(parsed.toString(), {
          headers: { 'User-Agent': 'AnywhereDoor/1.0' },
        });
        const body = await upstream.text();
        res.statusCode = upstream.status;
        res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(body);
      } catch (err: any) {
        res.statusCode = 502;
        res.end(err?.message || 'Failed to fetch iCal feed');
      }
    });

    middlewares.use('/api/giphy', async (req: any, res: any) => {
      try {
        const reqUrl = new URL(req.url || '', 'http://localhost');
        const q = (reqUrl.searchParams.get('q') || '').trim();
        const isTrending = !q || q.toLowerCase() === 'trending';
        const slug = q
          .toLowerCase()
          .replace(/[^a-z0-9\s-]/g, ' ')
          .trim()
          .replace(/\s+/g, '-');
        const target = isTrending || !slug
          ? 'https://giphy.com/trending-gifs'
          : `https://giphy.com/search/${encodeURIComponent(slug)}`;

        const upstream = await fetch(target, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml',
          },
        });
        if (!upstream.ok) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ results: [] }));
          return;
        }
        const html = await upstream.text();
        const re = /https:\/\/media\d?\.giphy\.com\/media\/([^"\\]+)\/([A-Za-z0-9]{10,24})\/(?:200\.webp|200\.gif|giphy\.gif)/g;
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
        const results = Array.from(byId.values()).map(({ id, prefix }) => ({
          id,
          title: q ? `${q} GIF` : 'Trending GIPHY GIF',
          thumbUrl: `https://media.giphy.com/media/${prefix}/${id}/200.gif`,
          url: `https://media.giphy.com/media/${prefix}/${id}/giphy.gif`,
          pageUrl: `https://giphy.com/gifs/${id}`,
        }));

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.end(JSON.stringify({ results }));
      } catch {
        res.statusCode = 502;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ results: [] }));
      }
    });

    middlewares.use('/api/embed-check', async (req: any, res: any) => {
      try {
        const reqUrl = new URL(req.url || '', 'http://localhost');
        const targetRaw = (reqUrl.searchParams.get('url') || '').trim();
        let parsed: URL;
        try {
          parsed = new URL(targetRaw);
        } catch {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ blocked: false, error: 'Invalid URL' }));
          return;
        }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ blocked: false, error: 'Unsupported protocol' }));
          return;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        const upstream = await fetch(parsed.toString(), {
          method: 'GET',
          redirect: 'follow',
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,*/*',
          },
        });
        clearTimeout(timer);
        try {
          await upstream.body?.cancel();
        } catch {
          // ignore
        }

        const xfo = (upstream.headers.get('x-frame-options') || '').toLowerCase();
        const csp = (upstream.headers.get('content-security-policy') || '').toLowerCase();
        let blocked = false;
        if (xfo.includes('deny') || xfo.includes('sameorigin') || xfo.includes('allow-from')) {
          blocked = true;
        }
        const faMatch = csp.match(/frame-ancestors\s+([^;]+)/i);
        if (faMatch && faMatch[1]) {
          const directive = faMatch[1].trim();
          const allowsAll = /\*/.test(directive) && !/'none'/.test(directive);
          const allowsLocal = directive.includes('127.0.0.1') || directive.includes('localhost');
          if (!allowsAll && !allowsLocal) {
            blocked = true;
          }
        }

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(
          JSON.stringify({
            blocked,
            status: upstream.status,
            finalUrl: upstream.url || parsed.toString(),
          })
        );
      } catch {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ blocked: false }));
      }
    });

    middlewares.use('/api/embed-proxy', async (req: any, res: any) => {
      try {
        const reqUrl = new URL(req.url || '', 'http://localhost');
        const targetRaw = (reqUrl.searchParams.get('url') || '').trim();
        const origRaw = (reqUrl.searchParams.get('orig') || '').trim();
        let parsed: URL;
        try {
          parsed = new URL(targetRaw);
        } catch {
          res.statusCode = 400;
          res.end('Invalid url parameter');
          return;
        }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          res.statusCode = 400;
          res.end('Unsupported URL protocol');
          return;
        }

        const openTarget = origRaw && /^https?:\/\//i.test(origRaw) ? origRaw : parsed.toString();
        const isLoginHost = (u: string) =>
          /^https:\/\/(accounts\.google\.com|accounts\.youtube\.com|login\.microsoftonline\.com|login\.live\.com|appleid\.apple\.com)\//i.test(
            u
          );

        const renderProtectedNotice = (reason: string, hostLabel: string) => {
          const safeHref = openTarget.replace(/"/g, '&quot;').replace(/</g, '&lt;');
          const safeHost = hostLabel.replace(/</g, '&lt;');
          const safeReason = reason.replace(/</g, '&lt;');
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(
            `<!doctype html><html><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;background:#111318;color:#e5e7eb;padding:20px;box-sizing:border-box;"><div style="max-width:360px;width:100%;background:#1b1f27;border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:18px;text-align:center;box-shadow:0 12px 32px rgba(0,0,0,0.35);"><div style="font-size:15px;font-weight:600;margin-bottom:6px;">${safeHost}</div><div style="font-size:12.5px;line-height:1.5;color:#9ca3af;margin-bottom:14px;">${safeReason}</div><a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:999px;background:#ec4899;color:#fff;text-decoration:none;font-size:12.5px;font-weight:600;">Open in New Tab &#8599;</a></div></body></html>`
          );
        };

        if (isLoginHost(parsed.toString())) {
          renderProtectedNotice(
            'This app requires your signed-in browser session and cannot authenticate through the localhost proxy. Open it in a new tab or use the Anywhere Door Chrome Extension to embed your signed-in session.',
            (() => {
              try {
                return new URL(openTarget).hostname.replace(/^www\./, '');
              } catch {
                return parsed.hostname;
              }
            })()
          );
          return;
        }

        const upstream = await fetch(parsed.toString(), {
          redirect: 'follow',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
          },
        });

        const finalUrl = upstream.url || parsed.toString();
        const ct = upstream.headers.get('content-type') || 'text/html; charset=utf-8';
        if (
          ct.toLowerCase().includes('text/html') &&
          (isLoginHost(finalUrl) || upstream.status === 401 || upstream.status === 403)
        ) {
          try {
            await upstream.body?.cancel();
          } catch {
            // ignore
          }
          renderProtectedNotice(
            upstream.status === 401 || upstream.status === 403
              ? `Blocked by remote host (HTTP ${upstream.status}) through localhost proxy. Open in a new tab or use the Anywhere Door Chrome Extension.`
              : 'This app requires your signed-in browser session. Open it in a new tab or use the Anywhere Door Chrome Extension to embed it directly.',
            (() => {
              try {
                return new URL(openTarget).hostname.replace(/^www\./, '');
              } catch {
                return parsed.hostname;
              }
            })()
          );
          return;
        }

        res.statusCode = upstream.status;
        res.setHeader('Content-Type', ct);
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

        if (ct.toLowerCase().includes('text/html')) {
          const proxyOrigin = req.headers?.host ? `http://${req.headers.host}` : 'http://127.0.0.1:5173';
          let html = await upstream.text();
          // Strip framing & CSP meta tags that can block rendering inside iframe
          html = html.replace(
            /<meta[^>]+http-equiv=["']?(?:Content-Security-Policy|X-Frame-Options)["']?[^>]*>/gi,
            ''
          );
          // Strip integrity/crossorigin attributes that fail when served through localhost proxy
          html = html.replace(/\s+(?:integrity|nonce)=["'][^"']*["']/gi, '');
          html = html.replace(/\s+crossorigin(?:=["'][^"']*["'])?/gi, '');
          // Proxy stylesheets through absolute proxyOrigin so <base href> doesn't capture /api/embed-proxy
          html = html.replace(
            /(<link\b[^>]*\bhref=)(["'])([^"']+)\2/gi,
            (full, prefix, q, hrefVal) => {
              if (!/rel=["']?(?:stylesheet|icon|shortcut)/i.test(full) || /^data:|^javascript:/i.test(hrefVal)) {
                return full;
              }
              try {
                const abs = new URL(hrefVal, finalUrl).toString();
                if (/^https?:\/\//i.test(abs)) {
                  return `${prefix}${q}${proxyOrigin}/api/embed-proxy?url=${encodeURIComponent(abs)}${q}`;
                }
              } catch {
                // keep original
              }
              return full;
            }
          );
          const safeBase = finalUrl.replace(/"/g, '&quot;');
          const safeOrigin = new URL(finalUrl).origin.replace(/"/g, '&quot;');
          const inject = `<base href="${safeBase}"><script>(function(){try{var p=window.history.pushState,r=window.history.replaceState;window.history.pushState=function(s,t,u){try{return p.call(this,s,t,u);}catch(e){}};window.history.replaceState=function(s,t,u){try{return r.call(this,s,t,u);}catch(e){}};document.addEventListener('click',function(ev){var a=ev.target&&ev.target.closest?ev.target.closest('a[href]'):null;if(!a)return;var h=a.getAttribute('href')||'';if(!h||h.startsWith('#')||h.startsWith('javascript:'))return;try{var abs=new URL(h,'${safeBase}').toString();if(/^https?:\\/\\//i.test(abs)&&a.target!=='_blank'){ev.preventDefault();window.location.href='${proxyOrigin}/api/embed-proxy?url='+encodeURIComponent(abs);}}catch(e){}},true);}catch(e){}void '${safeOrigin}';})();<\/script>`;
          if (/<head[^>]*>/i.test(html)) {
            html = html.replace(/<head[^>]*>/i, (match) => `${match}${inject}`);
          } else {
            html = `${inject}${html}`;
          }
          const bodyBuf = Buffer.from(html, 'utf8');
          res.setHeader('Content-Length', String(bodyBuf.byteLength));
          res.end(bodyBuf);
        } else {
          const buf = Buffer.from(await upstream.arrayBuffer());
          res.setHeader('Content-Length', String(buf.byteLength));
          res.end(buf);
        }
      } catch (err: any) {
        res.statusCode = 502;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(
          `<html><body style="font-family:sans-serif;padding:20px;color:#e5e7eb;background:#111318;"><h3>Unable to embed site</h3><p>${String(
            err?.message || 'Network error'
          ).replace(/</g, '&lt;')}</p></body></html>`
        );
      }
    });
  };

  return {
    name: 'anywhere-door-ics-proxy',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), icsProxyPlugin()],
  base: './',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks: {
          excalidraw_chunk: ['@excalidraw/excalidraw'],
          pdf_chunk: ['pdfjs-dist'],
          tiptap_chunk: [
            '@tiptap/react',
            '@tiptap/starter-kit',
            '@tiptap/extension-table',
            '@tiptap/extension-task-list',
            '@tiptap/extension-task-item',
            'tiptap-markdown',
          ],
          emoji_chunk: ['unicode-emoji-json'],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
