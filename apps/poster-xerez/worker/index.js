// Worker de Póster Studio Azulino (pósters de partido para Rubén Cabeza · Xerez DFC).
// Sirve la página y hace de proxy con caché hacia La Preferente (calendario, clasificación y plantilla de la
// Tercera Federación) y hacia sus imágenes de escudos, añadiendo CORS para que el canvas pueda exportar el PNG.
import { appEnabled, trackEvent } from '../../../packages/db/index.js';

const LP = 'https://www.lapreferente.com';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

async function cached(ctx, key, ttl, makeReq) {
  const cache = caches.default;
  const k = new Request(`https://cache.poster-xerez/${key}#${ttl}`);
  let res = await cache.match(k);
  if (res) return res;
  const up = await makeReq();
  res = new Response(up.body, up);
  res.headers.set('Cache-Control', `public, max-age=${ttl}`);
  res.headers.set('Access-Control-Allow-Origin', '*');
  res.headers.delete('Set-Cookie');
  if (up.ok) ctx.waitUntil(cache.put(k, res.clone()));
  return res;
}

const MAINTENANCE = `<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Póster Studio</title>
<body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#061430;color:#eef3ff;font-family:system-ui;text-align:center">
<div><h1 style="font-weight:600">Póster Studio está en pausa</h1><p style="color:#9db0d8">Vuelve en un rato.</p></div></body></html>`;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api/diag') { // diagnóstico temporal de fuentes de datos
      const out = {};
      const urls = [
        'https://futbolme.com/resultados-directo/equipo/xerez-deportivo-fc/13042/calendario',
        'https://futbolme.com/resultados-directo/equipo/xerez-deportivo-fc/13042/clasificacion',
        'https://futbolme.com/resultados-directo/equipo/xerez-deportivo-fc/13042/plantilla',
        'https://api.sofascore.com/api/v1/search/all?q=xerez%20deportivo',
        'https://www.besoccer.com/team/xerez-deportivo-f-c',
      ];
      for (const u of urls) {
        try {
          const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'text/html,application/json,*/*', 'Accept-Language': 'es-ES,es;q=0.9' } });
          const t = await r.text();
          const imgs = [...t.matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]).filter((x) => /escud|shield|logo|team/i.test(x)).slice(0, 6);
          const i = t.search(/Utrera/);
          out[u] = { status: r.status, type: r.headers.get('content-type'), len: t.length, title: (t.match(/<title>([^<]*)/) || [])[1], imgs, near: i >= 0 ? t.slice(Math.max(0, i - 400), i + 300).replace(/\s+/g, ' ') : t.slice(0, 300) };
        } catch (e) { out[u] = { error: e.message }; }
      }
      return new Response(JSON.stringify(out, null, 1), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    }

    const lp = url.pathname.match(/^\/api\/lp\/(.+)$/);
    if (lp && request.method === 'GET') {
      const rest = lp[1] + url.search;
      return cached(ctx, `lp/${rest}`, 900, () =>
        fetch(`${LP}/${rest}`, { headers: { 'User-Agent': UA, Accept: 'text/html,application/json', 'Accept-Language': 'es-ES,es;q=0.9' } }));
    }

    if (url.pathname === '/api/lpimg' && request.method === 'GET') {
      let src;
      try { src = new URL(url.searchParams.get('u') || ''); } catch { return new Response('URL no válida', { status: 400 }); }
      if (!/(^|\.)lapreferente\.com$/.test(src.hostname) || !src.pathname.startsWith('/imagenes/')) return new Response('No permitido', { status: 403 });
      return cached(ctx, `lpimg${src.pathname}`, 7 * 86400, () =>
        fetch(src.href, { headers: { 'User-Agent': UA, Referer: `${LP}/` }, cf: { cacheTtl: 7 * 86400, cacheEverything: true } }));
    }

    if (url.pathname === '/api/track' && request.method === 'POST') {
      const b = await request.json().catch(() => null);
      if (env.DB && b) ctx.waitUntil(trackEvent(env.DB, request, { ...b, app: 'poster-xerez' }).catch((e) => console.error('track', e.message)));
      return new Response(null, { status: 204 });
    }
    if (url.pathname.startsWith('/api/')) return new Response('No encontrado', { status: 404 });

    const isPage = !/\.[a-z0-9]+$/i.test(url.pathname);
    if (isPage && env.DB && !(await appEnabled(env.DB, 'poster-xerez').catch(() => true))) {
      return new Response(MAINTENANCE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    return env.ASSETS.fetch(request);
  },
};
