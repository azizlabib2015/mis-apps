// Worker de Jornada de laboratorio: sirve la PWA (public/) y registra visitas para el admin.
// La planificación se calcula en el navegador y los análisis se guardan en el navegador de cada persona.
import { appEnabled, trackEvent } from '../../../packages/db/index.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const p = url.pathname;

    if (p.startsWith('/api/')) {
      const origin = request.headers.get('Origin');
      if (origin && new URL(origin).host !== url.host) return new Response(null, { status: 403 });
      if (p === '/api/track' && request.method === 'POST') {
        const b = await request.json().catch(() => null);
        if (env.DB && b) ctx.waitUntil(trackEvent(env.DB, request, { ...b, app: 'jornada-lab' }).catch((e) => console.error('track', e.message)));
        return new Response(null, { status: 204 });
      }
      return new Response(null, { status: 404 });
    }

    const isPage = !/\.[a-z0-9]+$/i.test(p);
    if (isPage && env.DB && !(await appEnabled(env.DB, 'jornada-lab').catch(() => true))) {
      return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0"><p>Jornada de laboratorio está en pausa. Vuelve en un rato.</p>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    const res = await env.ASSETS.fetch(request);
    if (!isPage) return res;
    const out = new Response(res.body, res);
    out.headers.set('Cache-Control', 'no-cache');
    return out;
  },
};
