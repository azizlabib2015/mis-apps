// Worker del admin: API de estadísticas y gestión sobre D1. Solo accesible a través de Cloudflare Access.
import { ensureSchema } from '../../../packages/db/index.js';

const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

function madridOffsetMin(date = new Date()) {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Madrid', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(date);
  const g = (t) => Number(p.find((x) => x.type === t).value);
  const local = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'));
  return Math.round((local - date.getTime()) / 60000);
}

const DENIED = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Admin</title>
<body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#06080d;color:#e8edf7;font-family:system-ui;padding:24px">
<div style="max-width:520px"><h1>🔒 Admin protegido</h1><p style="color:#9aa6bf;line-height:1.6">Este panel solo funciona detrás de <b>Cloudflare Access</b>.
Actívalo en Cloudflare → Workers → <i>admin</i> → Settings → Domains &amp; Routes → <b>Cloudflare Access</b>, y añade tu email.</p></div></body>`;

function authorized(request, env) {
  const url = new URL(request.url);
  if (['localhost', '127.0.0.1'].includes(url.hostname)) return true; // desarrollo local
  const email = (request.headers.get('cf-access-authenticated-user-email') || '').toLowerCase();
  if (!email) return false;
  const allowed = String(env.ADMIN_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  return allowed.length === 0 || allowed.includes(email);
}

async function stats(db, days) {
  const now = Date.now(), since = now - days * 86400000, prevSince = since - days * 86400000;
  const off = `${madridOffsetMin() >= 0 ? '+' : ''}${madridOffsetMin()} minutes`;
  const q = (sql, ...b) => db.prepare(sql).bind(...b);
  const [tot, prev, daily, byApp, matches, countries, devices, hours, apps, live] = await db.batch([
    q('SELECT COUNT(*) AS visits, COUNT(DISTINCT visitor) AS visitors, SUM(type = \'match\') AS matches FROM events WHERE ts >= ?', since),
    q('SELECT COUNT(*) AS visits, COUNT(DISTINCT visitor) AS visitors, SUM(type = \'match\') AS matches FROM events WHERE ts >= ? AND ts < ?', prevSince, since),
    q(`SELECT date(ts / 1000, 'unixepoch', ?) AS d, app, COUNT(*) AS visits, COUNT(DISTINCT visitor) AS visitors FROM events WHERE ts >= ? GROUP BY d, app ORDER BY d`, off, since),
    q('SELECT app, COUNT(*) AS visits, COUNT(DISTINCT visitor) AS visitors, MAX(ts) AS last FROM events WHERE ts >= ? GROUP BY app', since),
    q('SELECT label, COUNT(*) AS n, COUNT(DISTINCT visitor) AS people FROM events WHERE ts >= ? AND type = \'match\' AND label IS NOT NULL GROUP BY label ORDER BY n DESC LIMIT 10', since),
    q('SELECT country, COUNT(DISTINCT visitor) AS n FROM events WHERE ts >= ? GROUP BY country ORDER BY n DESC LIMIT 8', since),
    q('SELECT device, COUNT(*) AS n FROM events WHERE ts >= ? GROUP BY device', since),
    q(`SELECT CAST(strftime('%H', ts / 1000, 'unixepoch', ?) AS INTEGER) AS h, COUNT(*) AS n FROM events WHERE ts >= ? GROUP BY h`, off, since),
    q('SELECT * FROM apps ORDER BY created_at'),
    q('SELECT COUNT(DISTINCT visitor) AS n FROM events WHERE ts >= ?', now - 5 * 60000),
  ]);
  return {
    days, generatedAt: now,
    totals: tot.results[0], previous: prev.results[0], live: live.results[0]?.n || 0,
    daily: daily.results, byApp: byApp.results, matches: matches.results, countries: countries.results,
    devices: devices.results, hours: hours.results, apps: apps.results,
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isApi = url.pathname.startsWith('/api/');
    if (!authorized(request, env)) return isApi ? json({ error: 'No autorizado' }, 403) : new Response(DENIED, { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    if (!isApi) return env.ASSETS.fetch(request);
    const db = env.DB;
    await ensureSchema(db);
    try {
      if (url.pathname === '/api/me') return json({ email: request.headers.get('cf-access-authenticated-user-email') || 'local' });
      if (url.pathname === '/api/stats') return json(await stats(db, Math.min(365, Math.max(1, Number(url.searchParams.get('days') || 30)))));
      if (url.pathname === '/api/events') {
        const r = await db.prepare('SELECT * FROM events ORDER BY ts DESC LIMIT ?').bind(Math.min(200, Number(url.searchParams.get('limit') || 40))).all();
        return json(r.results);
      }
      const appM = url.pathname.match(/^\/api\/apps\/([a-z0-9-]+)$/);
      if (url.pathname === '/api/apps' && request.method === 'POST') {
        const b = await request.json();
        if (!/^[a-z0-9-]{2,40}$/.test(b.id || '')) return json({ error: 'id no válido (minúsculas, números y guiones)' }, 400);
        await db.prepare('INSERT INTO apps (id, name, url, description, enabled, created_at) VALUES (?, ?, ?, ?, 1, ?)').bind(b.id, b.name || b.id, b.url || null, b.description || null, Date.now()).run();
        return json({ ok: true });
      }
      if (appM && request.method === 'PATCH') {
        const b = await request.json();
        const sets = [], vals = [];
        for (const k of ['name', 'url', 'description']) if (k in b) { sets.push(`${k} = ?`); vals.push(b[k]); }
        if ('enabled' in b) { sets.push('enabled = ?'); vals.push(b.enabled ? 1 : 0); }
        if (!sets.length) return json({ error: 'Nada que cambiar' }, 400);
        await db.prepare(`UPDATE apps SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, appM[1]).run();
        return json({ ok: true });
      }
      return json({ error: 'No encontrado' }, 404);
    } catch (e) {
      return json({ error: e.message }, 500);
    }
  },
};
