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

    if (url.pathname === '/api/diag') { // diagnóstico temporal: estructura de futbolme
      const H = { headers: { 'User-Agent': UA, Accept: 'text/html', 'Accept-Language': 'es-ES,es;q=0.9' } };
      const shape = (seg) => ({
        tags: [...seg.matchAll(/<([a-z0-9]+)([^>]*)>/g)].map((m) => { const c = (m[2].match(/class="([^"]*)"/) || [])[1]; const src = (m[2].match(/(?:src|href)="([^"]*)"/) || [])[1]; return `${m[1]}${c ? '.' + c.trim().replace(/\s+/g, '.') : ''}${src ? ' ' + src.slice(0, 70) : ''}`; }).slice(0, 70),
        texts: seg.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, '|').replace(/\s+/g, ' ').split('|').map((x) => x.trim()).filter(Boolean).slice(0, 50),
      });
      const out = {};
      const cal = await (await fetch('https://futbolme.com/resultados-directo/equipo/xerez-deportivo-fc/13042/calendario', H)).text();
      const i = cal.indexOf('Xerez Deportivo FC - CD Pozoblanco'); const st = cal.lastIndexOf('cajaPartido', i); const en = cal.indexOf('cajaPartido', i + 50);
      out.partido = shape(cal.slice(st - 20, en));
      const tor = await (await fetch('https://futbolme.com/resultados-directo/torneo/tercera-federacion-grupo-10/3080/', H)).text();
      const k = tor.indexOf('Dos Hermanas'); out.tablaAntes = shape(tor.slice(Math.max(0, k - 2500), k)); out.tabla = shape(tor.slice(k - 300, k + 1500));
      const pl = await (await fetch('https://futbolme.com/resultados-directo/equipo/xerez-deportivo-fc/13042/plantilla', H)).text();
      const q = pl.search(/Rub[eé]n/); out.plantilla = q >= 0 ? shape(pl.slice(q - 1500, q + 1500)) : { nada: true, len: pl.length };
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
