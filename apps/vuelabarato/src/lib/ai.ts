import type { Airport, SearchQuery } from './types'
import { addDays, fromYmd, today, ymd } from './format'
import { COUNTRY_WORDS, airportsOfCountry, searchAirports } from './airports'
import { getConfig } from './providers'

export type AiFilters = {
  origin: string
  destinations: string[]
  destinationLabel: string
  departFrom: string
  departTo: string
  oneWay: boolean
  nightsMin: number
  nightsMax: number
  maxPrice: number
  directOnly: boolean
  passengers: number
  summary: string
}
export type SurpriseIdea = { iata: string; city: string; country: string; emoji: string; why: string }
export type RouteIdea = { originIata: string; destIata: string; hubIata: string; title: string; why: string }
export type LegEstimate = { id: string; mode: string; minutes: number; priceMin: number; priceMax: number; note: string }

export class AiError extends Error {
  code: string
  constructor(code: string) { super(code); this.code = code }
}

// Caché de respuestas (misma frase → misma respuesta, no se gasta cuota)
const memo = new Map<string, unknown>()

async function call<T>(task: string, text: string, context: Record<string, unknown>): Promise<{ data: T; via: 'gemini' }> {
  const key = `${task}|${text}|${JSON.stringify(context)}`
  if (memo.has(key)) return { data: memo.get(key) as T, via: 'gemini' }
  const r = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task, text, context }) })
    .catch(() => { throw new AiError('red') })
  const body = await r.json().catch(() => ({}))
  if (!r.ok) throw new AiError(body.error || 'upstream')
  memo.set(key, body.data)
  return { data: body.data as T, via: 'gemini' }
}

export const aiMessage = (code: string) => ({
  'sin-key': 'La IA de Gemini no está configurada: uso el intérprete local.',
  cuota: 'Se ha agotado la cuota gratuita de Gemini por ahora: uso el intérprete local.',
  'key-invalida': 'La API key de Gemini no es válida: uso el intérprete local.',
  red: 'Sin conexión con la IA: uso el intérprete local.',
  modelo: 'El modelo de Gemini configurado ya no existe: uso el intérprete local.',
}[code] || 'La IA no respondió bien: uso el intérprete local.')

async function aiAvailable() {
  return (await getConfig()).ai
}

// ---------------- Frase → filtros ----------------
export async function phraseToFilters(text: string, ctx: { origin: Airport | null; airports: Airport[] }): Promise<{ filters: AiFilters; via: 'gemini' | 'local'; warning?: string }> {
  let warning: string | undefined
  if (await aiAvailable()) {
    try {
      const { data } = await call<AiFilters>('filters', text, { today: today(), origin: ctx.origin?.iata || '', originName: ctx.origin ? `${ctx.origin.city}` : '' })
      return { filters: sanitize(data, ctx.airports), via: 'gemini' }
    } catch (e) { warning = aiMessage(e instanceof AiError ? e.code : 'x') }
  }
  return { filters: localParse(text, ctx.airports), via: 'local', warning }
}

function sanitize(f: AiFilters, airports: Airport[]): AiFilters {
  const valid = new Set(airports.map((a) => a.iata))
  const t = today()
  let from = /^\d{4}-\d{2}-\d{2}$/.test(f.departFrom) ? f.departFrom : addDays(t, 7)
  let to = /^\d{4}-\d{2}-\d{2}$/.test(f.departTo) ? f.departTo : addDays(from, 42)
  if (from < t) from = t
  if (to < from) to = addDays(from, 30)
  const nMin = Math.max(1, Math.min(30, f.nightsMin || 2))
  return {
    origin: valid.has((f.origin || '').toUpperCase()) ? f.origin.toUpperCase() : '',
    destinations: (f.destinations || []).map((d) => d.toUpperCase()).filter((d) => valid.has(d)).slice(0, 8),
    destinationLabel: f.destinationLabel || 'Cualquier destino',
    departFrom: from, departTo: to, oneWay: !!f.oneWay,
    nightsMin: nMin, nightsMax: Math.max(nMin, Math.min(30, f.nightsMax || nMin + 3)),
    maxPrice: Math.max(0, Math.round(f.maxPrice || 0)), directOnly: !!f.directOnly,
    passengers: Math.max(1, Math.min(9, f.passengers || 1)), summary: f.summary || '',
  }
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const THEMES: [RegExp, string, string[]][] = [
  [/playa|calor|caliente|sol\b|tropical|isla/, 'Playa y sol', ['TFS', 'LPA', 'ACE', 'FUE', 'PMI', 'MLA', 'FAO', 'RAK']],
  [/capital|europea|ciudad/, 'Capital europea', ['LIS', 'FCO', 'ORY', 'BER', 'AMS', 'STN', 'BRU', 'PRG', 'BUD', 'VIE']],
  [/nieve|esqu[ií]|monta[ñn]a/, 'Nieve y montaña', ['GVA', 'TRN', 'INN', 'SZG', 'TLS', 'BGY']],
  [/comida|gastron|comer/, 'Buena comida', ['NAP', 'BLQ', 'LYS', 'OPO', 'IST', 'BCN']],
  [/fiesta|noche|marcha/, 'Fiesta', ['IBZ', 'BUD', 'BER', 'AMS', 'PRG']],
  [/ex[oó]tico|lejos|aventura/, 'Algo exótico', ['RAK', 'IST', 'KEF', 'CAI', 'TNG']],
]

/** Intérprete de frases sin IA (gratis y sin conexión): entiende meses, findes, precios, países y ciudades. */
export function localParse(text: string, airports: Airport[]): AiFilters {
  const s = text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const t = today()
  const now = fromYmd(t)
  let from = addDays(t, 3); let to = addDays(t, 45)
  let nMin = 2; let nMax = 6
  const mi = MONTHS.findIndex((m) => s.includes(m.normalize('NFD').replace(/[̀-ͯ]/g, '')))
  if (mi >= 0) {
    const y = now.getFullYear() + (mi < now.getMonth() ? 1 : 0)
    from = ymd(new Date(y, mi, 1)); to = ymd(new Date(y, mi + 1, 0))
    if (from < t) from = t
  } else if (/mes que viene|proximo mes/.test(s)) {
    from = ymd(new Date(now.getFullYear(), now.getMonth() + 1, 1)); to = ymd(new Date(now.getFullYear(), now.getMonth() + 2, 0))
  } else if (/este finde|fin de semana|finde/.test(s)) {
    const d = new Date(now); while (d.getDay() !== 5) d.setDate(d.getDate() + 1)
    from = ymd(d); to = /este finde/.test(s) ? ymd(d) : addDays(ymd(d), 28)
  }
  if (/finde largo|puente/.test(s)) { nMin = 3; nMax = 4 } else if (/finde|fin de semana/.test(s)) { nMin = 2; nMax = 3 }
  else if (/dos semanas|15 dias|quincena/.test(s)) { nMin = 12; nMax = 16 } else if (/semana/.test(s)) { nMin = 6; nMax = 8 }
  const nm = s.match(/(\d+)\s*(noches|dias)/); if (nm) { nMin = Math.max(1, +nm[1] - (nm[2] === 'dias' ? 1 : 0)); nMax = nMin + 1 }
  const pm = s.match(/(?:menos de|max(?:imo)?|hasta|por)\s*(\d{2,4})\s*(?:€|eur|euros)?|(\d{2,4})\s*(?:€|eur|euros)/)
  const maxPrice = pm ? Number(pm[1] || pm[2]) : 0
  const oneWay = /solo ida|sin vuelta|ida solo/.test(s)
  const directOnly = /directo|sin escala/.test(s)
  const px = s.match(/(\d)\s*(personas|pasajeros|adultos)/) ; const passengers = px ? +px[1] : /\bpareja\b|\bdos\b/.test(s) ? 2 : 1

  let destinations: string[] = []; let label = 'Cualquier destino'
  for (const [word, iso] of Object.entries(COUNTRY_WORDS)) {
    if (new RegExp(`\\b${word}\\b`).test(s)) { destinations = airportsOfCountry(airports, iso, 6).map((a) => a.iata); label = word[0].toUpperCase() + word.slice(1); break }
  }
  if (!destinations.length) for (const [re, lab, list] of THEMES) if (re.test(s)) { destinations = list; label = lab; break }
  let origin = ''
  if (!destinations.length || /desde/.test(s)) {
    // Ciudades sueltas: "a Roma", "desde Málaga"
    const words = s.match(/\b(?:a|en|hacia|desde)\s+([a-z ]{3,22}?)(?=[,.]|\s(?:en|por|el|la|los|menos|con|sin|de|y|para|desde|hasta)\b|$)/g) || []
    for (const w of words) {
      const name = w.replace(/^(a|en|hacia|desde)\s+/, '').trim()
      const hit = searchAirports(airports, name, 1)[0]
      if (!hit) continue
      if (w.startsWith('desde')) origin = hit.iata
      else if (!destinations.length) { destinations = [hit.iata]; label = hit.city }
    }
  }
  const parts = [label, maxPrice ? `máx. ${maxPrice} €` : '', oneWay ? 'solo ida' : `${nMin}-${nMax} noches`].filter(Boolean)
  return { origin, destinations, destinationLabel: label, departFrom: from, departTo: to, oneWay, nightsMin: nMin, nightsMax: nMax, maxPrice, directOnly, passengers, summary: parts.join(' · ') }
}

export function filtersToQuery(f: AiFilters, defaultOrigins: string[]): SearchQuery {
  return {
    origins: f.origin ? [f.origin] : defaultOrigins, destinations: f.destinations, destinationLabel: f.destinationLabel,
    departFrom: f.departFrom, departTo: f.departTo, oneWay: f.oneWay, nightsMin: f.nightsMin, nightsMax: f.nightsMax,
    maxPrice: f.maxPrice, directOnly: f.directOnly, passengers: f.passengers,
  }
}

// ---------------- Sorpréndeme ----------------
const SURPRISES: SurpriseIdea[] = [
  { iata: 'BGY', city: 'Bérgamo', country: 'Italia', emoji: '🏔️', why: 'Ciudad alta medieval y a 50 min de Milán y del lago de Como.' },
  { iata: 'OPO', city: 'Oporto', country: 'Portugal', emoji: '🍷', why: 'Vino, azulejos y atardeceres en el Duero por poco dinero.' },
  { iata: 'MLA', city: 'Malta', country: 'Malta', emoji: '🏝️', why: 'Calas turquesa, historia por todas partes y vuelos low-cost.' },
  { iata: 'RAK', city: 'Marrakech', country: 'Marruecos', emoji: '🕌', why: 'Otro mundo a hora y media: zocos, riads y desierto cerca.' },
  { iata: 'BUD', city: 'Budapest', country: 'Hungría', emoji: '♨️', why: 'Balnearios termales y ruin bars con precios de risa.' },
  { iata: 'KRK', city: 'Cracovia', country: 'Polonia', emoji: '🏰', why: 'Casco antiguo de cuento y de las ciudades más baratas de Europa.' },
  { iata: 'NAP', city: 'Nápoles', country: 'Italia', emoji: '🍕', why: 'La mejor pizza del mundo y la costa Amalfitana al lado.' },
  { iata: 'TFS', city: 'Tenerife', country: 'España', emoji: '🌋', why: 'Sol todo el año, el Teide y playas sin salir de España.' },
  { iata: 'EDI', city: 'Edimburgo', country: 'Reino Unido', emoji: '🏴', why: 'Castillos, callejones góticos y pubs con mucho ambiente.' },
  { iata: 'BTS', city: 'Bratislava', country: 'Eslovaquia', emoji: '🚤', why: 'Barata y a 1 h de Viena en bus o barco por el Danubio.' },
  { iata: 'CTA', city: 'Catania', country: 'Italia', emoji: '🌋', why: 'Sicilia, el Etna y arancini por un par de euros.' },
  { iata: 'KEF', city: 'Reikiavik', country: 'Islandia', emoji: '🌌', why: 'Auroras boreales y paisajes de otro planeta.' },
  { iata: 'PRG', city: 'Praga', country: 'Chequia', emoji: '🍺', why: 'Una de las ciudades más bonitas y la cerveza más barata.' },
  { iata: 'DBV', city: 'Dubrovnik', country: 'Croacia', emoji: '⚓', why: 'Murallas sobre el Adriático y aguas cristalinas.' },
  { iata: 'TNG', city: 'Tánger', country: 'Marruecos', emoji: '🌊', why: 'África a un salto, con medina y mucha historia.' },
  { iata: 'CRL', city: 'Bruselas-Charleroi', country: 'Bélgica', emoji: '🧇', why: 'Gofres, chocolate y Brujas a una hora en tren.' },
  { iata: 'IST', city: 'Estambul', country: 'Turquía', emoji: '🕌', why: 'Entre dos continentes, comida increíble y bazares.' },
  { iata: 'BRI', city: 'Bari', country: 'Italia', emoji: '🫒', why: 'Puglia: trulli, playas y orecchiette caseras.' },
]

export async function surpriseIdeas(hint: string, ctx: { origin: Airport | null; budget: number; airports: Airport[] }): Promise<{ ideas: SurpriseIdea[]; via: 'gemini' | 'local'; warning?: string }> {
  let warning: string | undefined
  if (await aiAvailable()) {
    try {
      const { data } = await call<{ ideas: SurpriseIdea[] }>('surprise', `${hint || 'Sorpréndeme'} (aleatorio ${Math.floor(Math.random() * 1e6)})`, { today: today(), origin: ctx.origin?.iata || '', originName: ctx.origin?.city || '', budget: ctx.budget })
      const valid = new Set(ctx.airports.map((a) => a.iata))
      const ideas = (data.ideas || []).filter((i) => valid.has(i.iata?.toUpperCase())).map((i) => ({ ...i, iata: i.iata.toUpperCase() }))
      if (ideas.length >= 3) return { ideas, via: 'gemini' }
    } catch (e) { warning = aiMessage(e instanceof AiError ? e.code : 'x') }
  }
  const shuffled = [...SURPRISES].sort(() => Math.random() - 0.5)
  return { ideas: shuffled.slice(0, 8), via: 'local', warning }
}

// ---------------- Ruta Pilla ----------------
export async function routeIdeasAI(ctx: { dest: Airport; originCandidates: Airport[]; destCandidates: Airport[]; hint: string }): Promise<RouteIdea[] | null> {
  if (!(await aiAvailable())) return null
  try {
    const fmt = (l: Airport[]) => l.map((a) => `${a.iata} (${a.city}, ${a.country})`).join(', ')
    const { data } = await call<{ ideas: RouteIdea[] }>('routeIdeas', ctx.hint || 'Lo más barato posible', {
      today: today(), dest: ctx.dest.iata, destName: ctx.dest.city, origin: ctx.originCandidates[0]?.iata || '', originName: ctx.originCandidates[0]?.city || '',
      originCandidates: fmt(ctx.originCandidates), destCandidates: fmt(ctx.destCandidates),
    })
    return data.ideas || null
  } catch { return null }
}

export async function legsAI(legs: { id: string; from: string; to: string; km: number }[]): Promise<LegEstimate[] | null> {
  if (!legs.length || !(await aiAvailable())) return null
  try {
    const text = legs.map((l) => `${l.id}: de ${l.from} a ${l.to} (${Math.round(l.km)} km en línea recta)`).join('\n')
    const { data } = await call<{ legs: LegEstimate[] }>('legs', text, { today: today() })
    return data.legs || null
  } catch { return null }
}
