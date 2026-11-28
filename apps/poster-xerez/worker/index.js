// Worker de Póster Studio Azulino (pósters de partido para Rubén Cabeza · Xerez DFC).
// Sirve la página y hace de proxy con caché hacia FotMob (partidos, clasificación, estadísticas)
// y hacia sus imágenes de escudos, añadiendo CORS para que el canvas pueda exportar el PNG.
import { appEnabled, trackEvent } from '../../../packages/db/index.js';

const FM = 'https://www.fotmob.com/api/data';
const IMG = {
  team: (id) => `https://images.fotmob.com/image_resources/logo/teamlogo/${id}.png`,
  league: (id) => `https://images.fotmob.com/image_resources/logo/leaguelogo/${id}.png`,
  player: (id) => `https://images.fotmob.com/image_resources/playerimages/${id}.png`,
};
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const ttlFor = (path) =>
  path.startsWith('search') ? 86400 : path.startsWith('matchDetails') ? 600 : path.startsWith('playerData') ? 3600 : path.startsWith('teams') ? 900 : 1800;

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

    const fm = url.pathname.match(/^\/api\/fm\/(.+)$/);
    if (fm && request.method === 'GET') {
      const rest = fm[1] + url.search;
      return cached(ctx, `fm/${rest}`, ttlFor(fm[1]), () =>
        fetch(`${FM}/${rest}`, { headers: { 'User-Agent': UA, Accept: 'application/json', Referer: 'https://www.fotmob.com/', 'Accept-Language': 'es-ES,es;q=0.9' } }));
    }

    const im = url.pathname.match(/^\/api\/img\/(team|league|player)\/(\d+)$/);
    if (im && request.method === 'GET') {
      return cached(ctx, `img/${im[1]}/${im[2]}`, 7 * 86400, () =>
        fetch(IMG[im[1]](im[2]), { headers: { 'User-Agent': UA, Referer: 'https://www.fotmob.com/' }, cf: { cacheTtl: 7 * 86400, cacheEverything: true } }));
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
