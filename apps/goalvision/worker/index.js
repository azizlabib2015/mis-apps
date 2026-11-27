// Worker de GoalVision: sirve la app (assets estáticos) y hace de proxy con caché hacia ESPN y football-data.co.uk.
// Así el móvil no tiene problemas de CORS y ESPN recibe muy pocas peticiones aunque entren muchos amigos.
import { appEnabled, trackEvent } from '../../../packages/db/index.js';

const UPSTREAM = { espn: 'https://site.api.espn.com', fd: 'https://www.football-data.co.uk' };

function ttlFor(kind, path) {
  if (kind === 'fd') return path.includes('fixtures') ? 1800 : 3 * 3600;
  if (path.includes('/scoreboard')) return 30;
  if (path.includes('/summary')) return 45;
  if (path.includes('/standings')) return 1800;
  if (path.includes('/schedule')) return 3600;
  return 300;
}

async function proxy(request, ctx, kind, rest) {
  const url = new URL(request.url);
  const target = `${UPSTREAM[kind]}/${rest}${url.search}`;
  const cache = caches.default;
  const key = new Request(`https://cache.goalvision/${kind}/${rest}${url.search}`);
  let res = await cache.match(key);
  if (res) return res;
  const up = await fetch(target, { headers: { 'User-Agent': 'Mozilla/5.0 (GoalVision)', Accept: kind === 'fd' ? 'text/csv,*/*' : 'application/json' }, cf: { cacheTtl: ttlFor(kind, rest), cacheEverything: true } });
  res = new Response(up.body, up);
  res.headers.set('Cache-Control', `public, max-age=${ttlFor(kind, rest)}`);
  res.headers.set('Access-Control-Allow-Origin', '*');
  res.headers.delete('Set-Cookie');
  if (up.ok) ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

const MAINTENANCE = `<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GoalVision</title>
<body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#06080d;color:#e8edf7;font-family:system-ui;text-align:center">
<div><div style="font-size:48px">⚽</div><h1 style="font-weight:600">GoalVision está en pausa</h1><p style="color:#7d89a3">Vuelve en un rato.</p></div></body></html>`;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/api\/(espn|fd)\/(.+)$/);
    if (m && request.method === 'GET') return proxy(request, ctx, m[1], m[2]);
    if (url.pathname === '/api/track' && request.method === 'POST') {
      const b = await request.json().catch(() => null); // leer el cuerpo ANTES de responder
      if (env.DB && b) ctx.waitUntil(trackEvent(env.DB, request, { ...b, app: 'goalvision' }).catch((e) => console.error('track', e.message)));
      return new Response(null, { status: 204 });
    }
    if (url.pathname.startsWith('/api/')) return new Response('No encontrado', { status: 404 });
    // Interruptor desde el admin: si la app está desactivada, se muestra una página de pausa
    const isPage = !/\.[a-z0-9]+$/i.test(url.pathname);
    if (isPage && env.DB && !(await appEnabled(env.DB, 'goalvision').catch(() => true))) {
      return new Response(MAINTENANCE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    return env.ASSETS.fetch(request);
  },
};
