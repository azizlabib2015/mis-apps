// Worker de GoalVision: sirve la app (assets estáticos) y hace de proxy con caché hacia ESPN, football-data.co.uk y FotMob.
// Así el móvil no tiene problemas de CORS y las fuentes reciben muy pocas peticiones aunque entren muchos amigos.
// Plan gratis = 10 ms de CPU: aquí nunca se parsea JSON grande, solo se reenvían bytes y se hacen consultas pequeñas a D1.
import { appEnabled, trackEvent, ensureSchema } from '../../../packages/db/index.js';
import { authApi } from './auth.js';

const UPSTREAM = { espn: 'https://site.api.espn.com', fd: 'https://www.football-data.co.uk', fm: 'https://www.fotmob.com/api/data', lp: 'https://www.lapreferente.com' };
const BROWSER_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

function ttlFor(kind, path) {
  if (kind === 'fd') return path.includes('fixtures') ? 1800 : 3 * 3600;
  if (kind === 'lp') return path.startsWith('json/') ? 86400 : /^E|^J/.test(path) ? 3600 : 900;
  if (kind === 'fm') {
    if (path.startsWith('search')) return 86400;
    if (path.startsWith('matches')) return 60;
    if (path.startsWith('matchDetails')) return 60;
    if (path.startsWith('leagues')) return 1800;
    return 3600;
  }
  if (path.includes('/scoreboard')) return 30;
  if (path.includes('/summary')) return 45;
  if (path.includes('/standings')) return 1800;
  if (path.includes('/schedule')) return 3600;
  return 300;
}

async function proxy(request, ctx, kind, rest) {
  const url = new URL(request.url);
  // gvttl: el navegador puede pedir una caché más larga (p. ej. partidos ya terminados)
  const want = Number(url.searchParams.get('gvttl')) || 0;
  url.searchParams.delete('gvttl');
  const ttl = want > 0 ? Math.min(want, 7 * 86400) : ttlFor(kind, rest);
  const search = url.searchParams.toString() ? `?${url.searchParams}` : '';
  const target = `${UPSTREAM[kind]}/${rest}${search}`;
  const cache = caches.default;
  const key = new Request(`https://cache.goalvision/${kind}/${rest}${search}#${ttl}`);
  let res = await cache.match(key);
  if (res) return res;
  const headers = kind === 'fm' || kind === 'lp'
    ? { 'User-Agent': BROWSER_UA, Accept: kind === 'lp' ? 'text/html,application/json,*/*' : 'application/json', Referer: kind === 'lp' ? 'https://www.lapreferente.com/' : 'https://www.fotmob.com/', 'Accept-Language': 'es-ES,es;q=0.9' }
    : { 'User-Agent': 'Mozilla/5.0 (GoalVision)', Accept: kind === 'fd' ? 'text/csv,*/*' : 'application/json' };
  const up = await fetch(target, { headers, cf: { cacheTtl: ttl, cacheEverything: true } });
  res = new Response(up.body, up);
  res.headers.set('Cache-Control', `public, max-age=${ttl}`);
  res.headers.set('Access-Control-Allow-Origin', '*');
  res.headers.delete('Set-Cookie');
  if (up.ok) ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

// ---------- árbitros (tabla ref_matches en D1) ----------
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const int = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Math.max(0, Math.min(999, Math.round(Number(v)))));
const txt = (v, n) => (v == null ? null : String(v).slice(0, n));
const COLS = 'id, league, date, referee, ref_key, ref_id, home, away, hg, ag, yh, ya, rh, ra, fh, fa, ch, ca, pens';

async function refApi(request, env, path) {
  if (!env.DB) return json({ error: 'Sin base de datos' }, 503);
  await ensureSchema(env.DB);
  const url = new URL(request.url);
  if (path === 'stats' && request.method === 'GET') {
    const id = url.searchParams.get('id'), key = url.searchParams.get('key');
    const q = id ? env.DB.prepare(`SELECT ${COLS} FROM ref_matches WHERE ref_id = ? ORDER BY date DESC LIMIT 80`).bind(Number(id))
      : env.DB.prepare(`SELECT ${COLS} FROM ref_matches WHERE ref_key = ? ORDER BY date DESC LIMIT 80`).bind(txt(key, 80) || '');
    const { results } = await q.all();
    return json({ rows: results });
  }
  if (path === 'league' && request.method === 'GET') {
    const l = Number(url.searchParams.get('l')) || 0;
    const row = await env.DB.prepare(`SELECT COUNT(*) n, AVG(yh + ya) y, AVG(rh + ra) r, AVG(fh + fa) f, AVG(ch + ca) c, AVG(pens) p FROM ref_matches WHERE league = ?`).bind(l).first();
    return json(row || { n: 0 });
  }
  if (path === 'missing' && request.method === 'POST') {
    const b = await request.json().catch(() => null);
    const ids = Array.isArray(b?.ids) ? b.ids.slice(0, 1000).map(String) : [];
    const { results } = await env.DB.prepare('SELECT id FROM ref_matches WHERE league = ?').bind(Number(b?.league) || 0).all();
    const have = new Set(results.map((r) => r.id));
    return json({ missing: ids.filter((x) => !have.has(x)) });
  }
  if (path === 'add' && request.method === 'POST') {
    const b = await request.json().catch(() => null);
    const rows = (Array.isArray(b?.rows) ? b.rows : []).slice(0, 50).filter((r) => r && r.id && r.referee && /^\d{4}-\d{2}-\d{2}/.test(String(r.date)));
    if (!rows.length) return json({ added: 0 });
    const st = env.DB.prepare(`INSERT OR REPLACE INTO ref_matches (${COLS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    await env.DB.batch(rows.map((r) => st.bind(txt(r.id, 40), Number(r.league) || 0, txt(r.date, 25), txt(r.referee, 80), txt(r.ref_key, 80), Number(r.ref_id) || null,
      txt(r.home, 60), txt(r.away, 60), int(r.hg), int(r.ag), int(r.yh), int(r.ya), int(r.rh), int(r.ra), int(r.fh), int(r.fa), int(r.ch), int(r.ca), int(r.pens))));
    return json({ added: rows.length });
  }
  return json({ error: 'No encontrado' }, 404);
}

const MAINTENANCE = `<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GoalVision</title>
<body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#06080d;color:#e8edf7;font-family:system-ui;text-align:center">
<div><div style="font-size:48px">⚽</div><h1 style="font-weight:600">GoalVision está en pausa</h1><p style="color:#7d89a3">Vuelve en un rato.</p></div></body></html>`;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/api\/(espn|fd|fm|lp)\/(.+)$/);
    if (m && request.method === 'GET') return proxy(request, ctx, m[1], m[2]);
    const r = url.pathname.match(/^\/api\/ref\/(stats|league|missing|add)$/);
    if (r) return refApi(request, env, r[1]).catch((e) => json({ error: e.message }, 500));
    const au = url.pathname.match(/^\/api\/(?:auth\/(register|login|logout)|(me))$/);
    if (au) {
      if (!env.DB) return new Response('Sin base de datos', { status: 503 });
      await ensureSchema(env.DB);
      return authApi(request, env, au[1] || au[2]).catch((e) => new Response(JSON.stringify({ error: e.message }), { status: 500 }));
    }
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
