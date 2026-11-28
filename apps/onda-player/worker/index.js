// Worker de Onda Player (versión web). Sirve la app y hace de pasarela hacia los proveedores IPTV.
//
// Por qué hace falta la pasarela (/proxy/...):
//  - La app se sirve por https y casi todos los proveedores van por http: el navegador bloquea esas peticiones.
//  - Muchos proveedores no permiten peticiones desde una página web (CORS).
// Formato: /proxy/http/servidor:8080/ruta?consulta  →  http://servidor:8080/ruta?consulta
// Conserva la ruta original para que las direcciones relativas de una emisión HLS sigan funcionando.
//
// Solo atiende a la propia app (no es un proxy abierto) y no guarda nada: ni listas, ni usuarios, ni vídeo.
import { appEnabled, trackEvent } from '../../../packages/db/index.js';
import { rawFetch } from './rawhttp.js';

const APP = 'onda-player';
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const PASS = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag'];

const MAINTENANCE = `<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Onda Player</title>
<body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#F5F6F8;color:#101828;font-family:system-ui;text-align:center">
<div><h1 style="font-weight:700">Onda Player está en pausa</h1><p style="color:#667085">Vuelve en un rato.</p></div></body></html>`;

/** ¿La petición viene de la propia app? (evita que cualquiera use la pasarela desde fuera) */
function fromApp(request, origin) {
  const site = request.headers.get('Sec-Fetch-Site');
  if (site) return site === 'same-origin';
  const ref = request.headers.get('Referer') || '';
  return ref.startsWith(`${origin}/`);
}

/** Direcciones que no tiene sentido pedir desde la nube (red local o propia máquina). */
const PRIVATE = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[?::1\]?|.*\.local$)/i;
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

async function proxy(request, url, env) {
  if (!fromApp(request, url.origin)) return new Response('Solo disponible desde Onda Player', { status: 403 });
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Método no permitido', { status: 405 });

  const m = url.pathname.match(/^\/proxy\/(https?)\/([^/]+)(\/.*)?$/);
  let target;
  try {
    if (!m) throw new Error();
    target = new URL(`${m[1]}://${decodeURIComponent(m[2])}${m[3] ?? '/'}${url.search}`);
  } catch {
    return new Response('Dirección no válida', { status: 400 });
  }
  if (PRIVATE.test(target.hostname) && !env?.ALLOW_PRIVATE) {
    return new Response('Las direcciones de tu red local solo funcionan con la app instalada o con el servidor de tu Mac', { status: 400 });
  }

  const headers = { 'User-Agent': UA, Accept: request.headers.get('Accept') || '*/*' };
  const range = request.headers.get('Range');
  if (range) headers.Range = range;
  try {
    // fetch() no puede pedir a una IP desde un Worker: en ese caso se habla HTTP directamente por TCP.
    const upstream = IPV4.test(target.hostname)
      ? await rawFetch(target, { method: request.method, headers })
      : await fetch(target, { method: request.method, headers, redirect: 'manual' });

    // Las redirecciones se devuelven al navegador apuntando otra vez a la pasarela. Así el navegador
    // conoce la dirección final y los fragmentos relativos de la emisión se resuelven contra ella.
    const location = upstream.headers.get('Location');
    if (upstream.status >= 300 && upstream.status < 400 && location) {
      const next = new URL(location, target);
      if (!/^https?:$/.test(next.protocol)) return new Response('Redirección no válida', { status: 502 });
      const path = `/proxy/${next.protocol.replace(':', '')}/${next.host}${next.pathname}${next.search}`;
      return new Response(null, { status: 302, headers: { Location: path, 'Cache-Control': 'no-store' } });
    }

    const out = new Headers({ 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': url.origin });
    for (const name of PASS) {
      const value = upstream.headers.get(name);
      if (value) out.set(name, value);
    }
    // Pista para diagnosticar desde la app (qué servidor respondió y con qué código).
    out.set('X-Onda-Upstream', `${upstream.status} ${target.host}`);
    out.set('Access-Control-Expose-Headers', 'X-Onda-Upstream');
    return new Response(upstream.body, { status: upstream.status, headers: out });
  } catch (e) {
    const detail = `No se pudo conectar con ${target.host}: ${e?.message ?? e}`;
    return new Response(detail, { status: 502, headers: { 'X-Onda-Upstream': `error ${target.host}`, 'Access-Control-Expose-Headers': 'X-Onda-Upstream' } });
  }
}

const deviceOf = (ua = '') => (/smart-?tv|vidaa|tizen|webos|hbbtv/i.test(ua) ? 'tv' : /ipad|tablet/i.test(ua) ? 'tablet' : /mobi|android|iphone/i.test(ua) ? 'movil' : 'ordenador');

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/proxy/')) return proxy(request, url, env);

    const isPage = !/\.[a-z0-9]+$/i.test(url.pathname);
    if (isPage && env.DB && !(await appEnabled(env.DB, APP).catch(() => true))) {
      return new Response(MAINTENANCE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    if (isPage && env.DB && request.method === 'GET') {
      const visitor = (request.headers.get('CF-Connecting-IP') || '').replace(/[.:]\w*$/, ''); // IP recortada, sin identificar a nadie
      ctx.waitUntil(
        trackEvent(env.DB, request, { app: APP, type: 'view', path: url.pathname, visitor, device: deviceOf(request.headers.get('User-Agent')) })
          .catch((e) => console.error('track', e.message))
      );
    }

    const res = await env.ASSETS.fetch(request);
    if (!isPage) return res;
    const out = new Response(res.body, res); // la página siempre se revalida, para que los cambios lleguen al momento
    out.headers.set('Cache-Control', 'no-cache');
    return out;
  },
};
