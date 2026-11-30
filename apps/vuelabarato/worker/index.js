// Worker de VuelaBarato: sirve la PWA y hace de pasarela con caché hacia
//  · Travelpayouts / Aviasales Data API (precios de vuelos, gratis)  → /api/prices, /api/calendar
//  · Gemini API (nivel gratuito de Google AI Studio)                 → /api/ai
// Las claves viven como secretos del Worker (TRAVELPAYOUTS_TOKEN, GEMINI_API_KEY): nunca llegan al navegador.
// Sin claves, /api/config lo indica y la app usa datos de demostración y su intérprete de frases local.
import { appEnabled, trackEvent } from '../../../packages/db/index.js';

const TP = 'https://api.travelpayouts.com/aviasales/v3';
const HOUR = 3600;

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });

const IATA = /^[A-Z]{3}$/;
const DATE = /^\d{4}-\d{2}(-\d{2})?$/;

/** Llama a Travelpayouts con caché de 1 hora en el edge (la clave de caché no lleva el token). */
async function travelpayouts(env, ctx, endpoint, params) {
  if (!env.TRAVELPAYOUTS_TOKEN) return json({ error: 'sin-token', message: 'Falta TRAVELPAYOUTS_TOKEN' }, 503);
  params.set('currency', 'eur');
  params.set('market', 'es');
  const qs = params.toString();
  const cache = caches.default;
  const key = new Request(`https://cache.vuelabarato/${endpoint}?${qs}`);
  const hit = await cache.match(key);
  if (hit) return hit;
  let up;
  try {
    up = await fetch(`${TP}/${endpoint}?${qs}`, { headers: { 'X-Access-Token': env.TRAVELPAYOUTS_TOKEN, Accept: 'application/json', 'Accept-Encoding': 'gzip, deflate' } });
  } catch {
    return json({ error: 'red', message: 'No se pudo contactar con Travelpayouts' }, 502);
  }
  if (up.status === 401 || up.status === 403) return json({ error: 'token-invalido', message: 'El token de Travelpayouts no es válido' }, 502);
  if (up.status === 429) return json({ error: 'cuota', message: 'Cuota de Travelpayouts agotada por ahora' }, 429);
  if (!up.ok) return json({ error: 'upstream', message: `Travelpayouts respondió ${up.status}` }, 502);
  const res = new Response(up.body, { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${HOUR}` } });
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

function pricesParams(url) {
  const q = url.searchParams; const p = new URLSearchParams();
  const origin = (q.get('origin') || '').toUpperCase(); const destination = (q.get('destination') || '').toUpperCase();
  if (origin && IATA.test(origin)) p.set('origin', origin);
  if (destination && IATA.test(destination)) p.set('destination', destination);
  if (!p.has('origin') && !p.has('destination')) return null;
  for (const k of ['departure_at', 'return_at']) { const v = q.get(k); if (v && DATE.test(v)) p.set(k, v); }
  for (const k of ['one_way', 'direct', 'unique']) { const v = q.get(k); if (v === 'true' || v === 'false') p.set(k, v); }
  const limit = Math.min(200, Math.max(1, Number(q.get('limit')) || 30)); p.set('limit', String(limit));
  p.set('sorting', q.get('sorting') === 'route' ? 'route' : 'price');
  return p;
}

function calendarParams(url) {
  const q = url.searchParams; const p = new URLSearchParams();
  const origin = (q.get('origin') || '').toUpperCase(); const destination = (q.get('destination') || '').toUpperCase();
  if (!IATA.test(origin) || !IATA.test(destination)) return null;
  p.set('origin', origin); p.set('destination', destination); p.set('group_by', 'departure_at');
  for (const k of ['departure_at', 'return_at']) { const v = q.get(k); if (v && DATE.test(v)) p.set(k, v); }
  const d = q.get('direct'); if (d === 'true' || d === 'false') p.set('direct', d);
  const td = Number(q.get('trip_duration')); if (td > 0 && td < 60) p.set('trip_duration', String(Math.round(td)));
  return p;
}

// ---------------- Gemini ----------------
const S = (type, extra = {}) => ({ type, ...extra });
const SCHEMAS = {
  filters: S('OBJECT', {
    properties: {
      origin: S('STRING', { description: 'IATA del aeropuerto de salida, o cadena vacía para usar el del usuario' }),
      destinations: S('ARRAY', { items: S('STRING'), description: 'IATA de aeropuertos de destino (máx. 8). Vacío = cualquier destino' }),
      destinationLabel: S('STRING', { description: 'Cómo llamar al destino en la interfaz: "Italia", "Playa cálida", "Cualquier sitio"' }),
      departFrom: S('STRING', { description: 'YYYY-MM-DD' }),
      departTo: S('STRING', { description: 'YYYY-MM-DD' }),
      oneWay: S('BOOLEAN'),
      nightsMin: S('INTEGER'),
      nightsMax: S('INTEGER'),
      maxPrice: S('NUMBER', { description: 'Precio máximo total por persona en EUR, 0 si no hay' }),
      directOnly: S('BOOLEAN'),
      passengers: S('INTEGER'),
      summary: S('STRING', { description: 'Resumen de 3-8 palabras de lo que busca' }),
    },
    required: ['origin', 'destinations', 'destinationLabel', 'departFrom', 'departTo', 'oneWay', 'nightsMin', 'nightsMax', 'maxPrice', 'directOnly', 'passengers', 'summary'],
  }),
  surprise: S('OBJECT', {
    properties: {
      ideas: S('ARRAY', {
        items: S('OBJECT', {
          properties: { iata: S('STRING'), city: S('STRING'), country: S('STRING'), emoji: S('STRING'), why: S('STRING', { description: 'Una frase con gancho (máx. 20 palabras)' }) },
          required: ['iata', 'city', 'country', 'emoji', 'why'],
        }),
      }),
    },
    required: ['ideas'],
  }),
  routeIdeas: S('OBJECT', {
    properties: {
      ideas: S('ARRAY', {
        items: S('OBJECT', {
          properties: {
            originIata: S('STRING'), destIata: S('STRING'), hubIata: S('STRING', { description: 'IATA del hub low-cost si son 2 vuelos separados; si no, cadena vacía' }),
            title: S('STRING'), why: S('STRING', { description: 'Una frase explicando el truco (máx. 25 palabras)' }),
          },
          required: ['originIata', 'destIata', 'hubIata', 'title', 'why'],
        }),
      }),
    },
    required: ['ideas'],
  }),
  legs: S('OBJECT', {
    properties: {
      legs: S('ARRAY', {
        items: S('OBJECT', {
          properties: {
            id: S('STRING'), mode: S('STRING', { enum: ['tren', 'bus', 'ferry', 'coche compartido', 'metro/cercanías'] }),
            minutes: S('INTEGER'), priceMin: S('NUMBER'), priceMax: S('NUMBER'), note: S('STRING', { description: 'Operador o consejo corto (máx. 12 palabras)' }),
          },
          required: ['id', 'mode', 'minutes', 'priceMin', 'priceMax', 'note'],
        }),
      }),
    },
    required: ['legs'],
  }),
};

function systemFor(task, ctx) {
  const base = `Eres el motor de VuelaBarato, una app española para encontrar vuelos baratos. Hoy es ${ctx.today}. ` +
    `El usuario sale por defecto de ${ctx.originName || 'España'} (${ctx.origin || 'sin aeropuerto'}). Responde SIEMPRE en español y SOLO con JSON válido según el esquema. ` +
    'Usa solo códigos IATA reales de aeropuertos con vuelos comerciales. No inventes precios de vuelos.';
  if (task === 'filters') return `${base}
Convierte la frase del usuario en filtros de búsqueda.
- Interpreta fechas relativas a hoy ("el mes que viene", "finde largo" = viernes-lunes, "puente", "en febrero" = todo febrero del próximo febrero futuro). departFrom/departTo es el rango en el que puede SALIR.
- Si no da fechas, usa las próximas 6 semanas. Si no dice duración: escapada 2-4 noches, "semana" 6-8 noches.
- "Ida y vuelta" o sin decir nada → oneWay=false. "Solo ida" → true.
- Países, regiones o tipos ("Italia", "playa caliente", "capital europea", "nieve") → 3-8 aeropuertos representativos y baratos desde su origen (prioriza los que operan low-cost). Destino concreto → su aeropuerto principal (y alternativo si es muy típico). "Donde sea", "sorpréndeme" o nada → destinations vacío.
- maxPrice es por persona y por el total ida+vuelta si es ida y vuelta. 0 si no lo dice.
- origin: solo si nombra otro sitio de salida; si no, cadena vacía.
- passengers: 1 por defecto.`;
  if (task === 'surprise') return `${base}
Propón 8 destinos sorpresa REALISTAS a los que suela haber vuelos baratos desde ${ctx.origin || 'el sur de España'} (rutas low-cost directas o con 1 escala fácil), variados (playa, ciudad, naturaleza, algo exótico pero barato).
Ten en cuenta la pista del usuario si la hay, la época del año y su presupuesto (${ctx.budget ? ctx.budget + ' €' : 'sin límite'}). Nada de destinos con vuelos carísimos.`;
  if (task === 'routeIdeas') return `${base}
El usuario quiere llegar a ${ctx.destName} (${ctx.dest}) lo más barato posible combinando vuelos y transporte público.
Propón 3-5 estrategias ingeniosas y REALES: volar a un aeropuerto alternativo cerca del destino, incluidos los de países vecinos (p. ej. a Ginebra por Lyon, a Viena por Bratislava, a Basilea por Mulhouse), salir desde otro aeropuerto cercano al origen, o 2 vuelos separados vía un hub low-cost (hubIata: puede ser cualquier hub low-cost real como BGY, STN, CRL, BVA, MXP, DUB, BUD, EIN, CIA). Para originIata y destIata usa solo aeropuertos de estas listas:
Origen posibles: ${ctx.originCandidates}
Destino posibles: ${ctx.destCandidates}
No propongas "hidden city" ni saltarse tramos.`;
  return `${base}
Estima el transporte terrestre público más práctico para cada tramo (tren, bus, ferry...). Da duración puerta a puerta aproximada entre ambos puntos y rango de precio típico por persona comprando con algo de antelación, y el operador habitual si lo conoces. Sé conservador y realista; si hay frontera, tenlo en cuenta.`;
}

async function gemini(env, task, text, context) {
  const models = [env.GEMINI_MODEL || 'gemini-3.8-flash', env.GEMINI_FALLBACK_MODEL].filter(Boolean);
  let last = { status: 502, error: 'upstream' };
  for (const model of models) {
    let r;
    try {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemFor(task, context) }] },
          contents: [{ role: 'user', parts: [{ text: text || '(sin texto)' }] }],
          generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMAS[task], temperature: task === 'surprise' || task === 'routeIdeas' ? 0.9 : 0.2 },
        }),
      });
    } catch { last = { status: 502, error: 'red' }; continue; }
    if (r.status === 429) { last = { status: 429, error: 'cuota' }; continue; }
    if (r.status === 400 || r.status === 401 || r.status === 403) {
      const t = await r.text();
      if (/API key|API_KEY|permission/i.test(t)) return { status: 502, error: 'key-invalida' };
      last = { status: 502, error: 'upstream' }; continue;
    }
    if (r.status === 404) { last = { status: 502, error: 'modelo' }; continue; }
    if (!r.ok) { last = { status: 502, error: 'upstream' }; continue; }
    const body = await r.json();
    const out = (body.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought && p.text).map((p) => p.text).join('');
    try { return { status: 200, data: JSON.parse(out), model }; } catch { last = { status: 502, error: 'json' }; }
  }
  return last;
}

async function aiApi(request, env) {
  if (!env.GEMINI_API_KEY) return json({ error: 'sin-key', message: 'Falta GEMINI_API_KEY' }, 503);
  const b = await request.json().catch(() => null);
  if (!b || !SCHEMAS[b.task]) return json({ error: 'peticion' }, 400);
  const text = String(b.text || '').slice(0, 600);
  const c = b.context && typeof b.context === 'object' ? b.context : {};
  const context = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, String(v ?? '').slice(0, 2000)]));
  context.today ||= new Date().toISOString().slice(0, 10);
  let res = await gemini(env, b.task, b.task === 'legs' ? String(b.text || '').slice(0, 4000) : text, context);
  if (res.status === 502 && res.error === 'json') res = await gemini(env, b.task, text, context); // 1 reintento
  if (res.status !== 200) return json({ error: res.error }, res.status);
  return json({ data: res.data, model: res.model });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const p = url.pathname;

    if (p.startsWith('/api/')) {
      // Solo la propia app puede usar la pasarela (evita que otras webs gasten tu cuota)
      const origin = request.headers.get('Origin');
      if (origin && new URL(origin).host !== url.host) return json({ error: 'origen' }, 403);

      if (p === '/api/config') return json({ flights: !!env.TRAVELPAYOUTS_TOKEN, ai: !!env.GEMINI_API_KEY, model: env.GEMINI_MODEL || null });
      if (p === '/api/prices' && request.method === 'GET') {
        const params = pricesParams(url);
        return params ? travelpayouts(env, ctx, 'prices_for_dates', params) : json({ error: 'peticion' }, 400);
      }
      if (p === '/api/calendar' && request.method === 'GET') {
        const params = calendarParams(url);
        return params ? travelpayouts(env, ctx, 'grouped_prices', params) : json({ error: 'peticion' }, 400);
      }
      if (p === '/api/ai' && request.method === 'POST') return aiApi(request, env);
      if (p === '/api/track' && request.method === 'POST') {
        const b = await request.json().catch(() => null);
        if (env.DB && b) ctx.waitUntil(trackEvent(env.DB, request, { ...b, app: 'vuelabarato' }).catch((e) => console.error('track', e.message)));
        return new Response(null, { status: 204 });
      }
      return json({ error: 'no-encontrado' }, 404);
    }

    const isPage = !/\.[a-z0-9]+$/i.test(p);
    if (isPage && env.DB && !(await appEnabled(env.DB, 'vuelabarato').catch(() => true))) {
      return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font-family:system-ui;background:#07111f;color:#fff;display:grid;place-items:center;height:100vh;margin:0"><p>✈️ VuelaBarato está en pausa. Vuelve en un rato.</p>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    const res = await env.ASSETS.fetch(request);
    if (!isPage) return res;
    const out = new Response(res.body, res);
    out.headers.set('Cache-Control', 'no-cache');
    return out;
  },
};
