// Worker de Póster Studio Azulino (pósters de partido para Rubén Cabeza · Xerez DFC).
// Sirve la página y hace de proxy con caché hacia futbolme.com (calendario, resultados, clasificación y plantilla
// de la Tercera Federación) y hacia sus escudos, añadiendo CORS para que el canvas pueda exportar el PNG.
// (FotMob no cubre la Tercera Federación y La Preferente bloquea las peticiones desde servidores.)
import { appEnabled, trackEvent } from '../../../packages/db/index.js';

const FME = 'https://futbolme.com';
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

    const fme = url.pathname.match(/^\/api\/fme\/(resultados-directo\/.+)$/);
    if (fme && request.method === 'GET') {
      return cached(ctx, `fme/${fme[1]}`, 900, () =>
        fetch(`${FME}/${fme[1]}`, { headers: { 'User-Agent': UA, Accept: 'text/html', 'Accept-Language': 'es-ES,es;q=0.9' } }));
    }

    if (url.pathname === '/api/fmeimg' && request.method === 'GET') {
      let src;
      try { src = new URL(url.searchParams.get('u') || ''); } catch { return new Response('URL no válida', { status: 400 }); }
      if (!/(^|\.)futbolme\.com$/.test(src.hostname) || !src.pathname.startsWith('/static/img/')) return new Response('No permitido', { status: 403 });
      return cached(ctx, `fmeimg${src.pathname}`, 7 * 86400, () =>
        fetch(src.href, { headers: { 'User-Agent': UA, Referer: `${FME}/` }, cf: { cacheTtl: 7 * 86400, cacheEverything: true } }));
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
    const res = await env.ASSETS.fetch(request);
    if (!isPage) return res;
    const out = new Response(res.body, res); // la página siempre se revalida, para que los cambios lleguen al momento
    out.headers.set('Cache-Control', 'no-cache');
    return out;
  },
};
