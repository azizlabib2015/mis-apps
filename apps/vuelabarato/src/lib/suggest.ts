import type { Airport, Flight, SearchQuery } from './types'
import { addDays, fromYmd, today, ymd } from './format'
import { haversine, nearest } from './geo'
import { allAirports, getAirport } from './airports'
import { pool, type FlightProvider } from './providers'

// Cuando una búsqueda no da resultados (o da muy pocos), la app nunca se queda en blanco:
// prueba variantes y propone alternativas con su precio real más barato.

export type SuggestionKind = 'fechas' | 'noches' | 'origen' | 'destino' | 'filtros' | 'ida' | 'otros-destinos'

export type Suggestion = {
  id: string
  kind: SuggestionKind
  icon: string
  title: string
  detail: string
  query: SearchQuery
  best: Flight
  routeHint?: string // destino original, para ofrecer "cómo llegar por tierra"
  note?: string // p. ej. "sin límite de precio"
}

const ORDER: SuggestionKind[] = ['fechas', 'origen', 'destino', 'filtros', 'noches', 'ida', 'otros-destinos']

type Candidate = Omit<Suggestion, 'best' | 'detail'> & { detail: (f: Flight) => string }

const cityOf = (iata: string) => getAirport(iata)?.city || iata
const km = (a: Airport, b: Airport) => Math.round(haversine(a.lat, a.lon, b.lat, b.lon))
const dayEs = (iso: string) => new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).format(fromYmd(iso.slice(0, 10)))

function candidates(q: SearchQuery): Candidate[] {
  const out: Candidate[] = []
  const t = today()
  const origin = getAirport(q.origins[0])
  const dest = q.destinations.length === 1 ? getAirport(q.destinations[0]) : undefined
  const anywhere = q.destinations.length === 0
  const label = anywhere ? 'cualquier destino' : q.destinations.length === 1 ? cityOf(q.destinations[0]) : (q.destinationLabel || 'esos destinos')
  const when = (f: Flight) => `${dayEs(f.departAt)}${f.returnAt ? ` → ${dayEs(f.returnAt)}` : ''}`

  // 1) Fechas: ±7 días y, si no, el mes siguiente
  const wFrom = addDays(q.departFrom, -7) < t ? t : addDays(q.departFrom, -7)
  out.push({ id: 'fechas-7', kind: 'fechas', icon: '📅', title: 'Fechas cercanas (hasta una semana antes o después)', detail: (f) => `${when(f)} · ${cityOf(f.origin)} → ${cityOf(f.destination)}`,
    query: { ...q, departFrom: wFrom, departTo: addDays(q.departTo, 7) } })
  const d = fromYmd(q.departFrom)
  const nextStart = ymd(new Date(d.getFullYear(), d.getMonth() + 1, 1))
  const nextEnd = ymd(new Date(d.getFullYear(), d.getMonth() + 2, 0))
  if (nextStart > q.departTo) {
    out.push({ id: 'fechas-mes', kind: 'fechas', icon: '🗓️', title: 'El mes siguiente', detail: (f) => when(f), query: { ...q, departFrom: nextStart, departTo: nextEnd } })
  }

  // 2) Aeropuertos de salida cercanos (hasta 250 km)
  if (origin) {
    const near = nearest(allAirports(), origin.lat, origin.lon, 6, 250).map((n) => n.airport).filter((a) => !q.origins.includes(a.iata)).slice(0, 3)
    for (const a of near) {
      out.push({ id: `origen-${a.iata}`, kind: 'origen', icon: '🛫', title: `Sal desde ${a.city} (${km(origin, a)} km)`, detail: (f) => `${when(f)} · a ${cityOf(f.destination)}`,
        query: { ...q, origins: [a.iata] } })
    }
  }

  // 3) Aeropuertos de llegada cercanos (también de países vecinos)
  if (dest) {
    const near = nearest(allAirports(), dest.lat, dest.lon, 7, 300).map((n) => n.airport).filter((a) => a.iata !== dest.iata).slice(0, 4)
    for (const a of near) {
      const border = a.country !== dest.country ? ` · ${new Intl.DisplayNames(['es'], { type: 'region' }).of(a.country)}` : ''
      out.push({ id: `destino-${a.iata}`, kind: 'destino', icon: '🛬', title: `Vuela a ${a.city} (${km(dest, a)} km de ${dest.city})${border}`, detail: (f) => `${when(f)} · y sigue en tren o bus`,
        query: { ...q, destinations: [a.iata], destinationLabel: a.city }, routeHint: dest.iata })
    }
  }

  // 4) Filtros más flexibles
  if (q.directOnly) out.push({ id: 'filtros-escalas', kind: 'filtros', icon: '🔀', title: 'Aceptando vuelos con escala', detail: (f) => `${when(f)} · ${f.transfers ? `${f.transfers} escala` : 'directo'}`, query: { ...q, directOnly: false } })
  if (q.maxPrice > 0) out.push({ id: 'filtros-precio', kind: 'filtros', icon: '💶', title: `Sin el límite de ${q.maxPrice} €`, detail: (f) => when(f), query: { ...q, maxPrice: 0 } })
  if (!q.oneWay) {
    out.push({ id: 'noches', kind: 'noches', icon: '🌙', title: `Estancia más flexible (${Math.max(1, q.nightsMin - 2)}-${q.nightsMax + 3} noches)`, detail: (f) => when(f),
      query: { ...q, nightsMin: Math.max(1, q.nightsMin - 2), nightsMax: q.nightsMax + 3 } })
    out.push({ id: 'ida', kind: 'ida', icon: '➡️', title: 'Solo la ida (la vuelta la buscas aparte)', detail: (f) => when(f), query: { ...q, oneWay: true } })
  }

  // 5) Otros destinos baratos en esas fechas
  if (!anywhere) {
    out.push({ id: 'otros', kind: 'otros-destinos', icon: '🌍', title: `Otros destinos baratos esas fechas (en vez de ${label})`, detail: (f) => `${cityOf(f.destination)} · ${when(f)}`,
      query: { ...q, destinations: [], destinationLabel: 'Cualquier destino', maxPrice: 0 } })
  }
  return out
}

/** Prueba las variantes (en paralelo, con tope) y devuelve las que tienen vuelos, ordenadas por utilidad y precio. */
export async function findSuggestions(provider: FlightProvider, q: SearchQuery, onPartial?: (s: Suggestion[]) => void): Promise<Suggestion[]> {
  const cands = candidates(q).slice(0, 12)
  // Si había límite de precio o "solo directos", probar también las mismas ideas sin esos filtros
  if (q.maxPrice > 0 || q.directOnly) {
    const relaxed = { ...q, maxPrice: 0, directOnly: false }
    const note = [q.maxPrice > 0 ? 'sin límite de precio' : '', q.directOnly ? 'con escalas' : ''].filter(Boolean).join(' y ')
    for (const c of candidates(relaxed)) {
      if (c.kind === 'filtros' || c.kind === 'otros-destinos') continue
      cands.push({ ...c, id: `${c.id}-flex`, note })
    }
    if (!cands.some((c) => c.id === 'todo-flex')) {
      cands.push({ id: 'todo-flex', kind: 'filtros', icon: '✨', title: `Tu búsqueda ${note}`, detail: (f) => `${f.transfers ? `${f.transfers} escala` : 'directo'}`, query: relaxed })
    }
  }
  const found: Suggestion[] = []
  const sortAll = (l: Suggestion[]) => [...l].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.best.price - b.best.price)
  await pool(cands.slice(0, 18), 3, async (c) => {
    const r = await provider.searchCheapest(c.query)
    if (!r.length) return
    if (c.kind === 'otros-destinos') {
      // los 3 destinos más baratos, cada uno como sugerencia propia
      const seen = new Set<string>()
      for (const f of r) {
        if (seen.has(f.destination) || seen.size >= 3) continue
        seen.add(f.destination)
        found.push({ ...c, id: `otros-${f.destination}`, title: `${cityOf(f.destination)} en esas fechas`, detail: c.detail(f), best: f,
          query: { ...q, destinations: [f.destination], destinationLabel: cityOf(f.destination), maxPrice: 0 } })
      }
    } else {
      found.push({ ...c, detail: c.detail(r[0]), best: r[0] })
    }
    onPartial?.(sortAll(found))
  })
  // Si la versión con tus filtros ya tiene vuelos, no repetir la versión "sin filtros"
  const ids = new Set(found.map((f) => f.id))
  const sorted = sortAll(found.filter((f) => !(f.id.endsWith('-flex') && ids.has(f.id.slice(0, -5)))))
  return sorted.slice(0, 8)
}

/** Avisos de datos mal puestos antes de buscar. Devuelve el texto del aviso o null. */
export function checkQuery(q: SearchQuery): string | null {
  if (!q.origins.length) return 'Elige un aeropuerto de salida.'
  if (q.destinations.some((d) => q.origins.includes(d))) return 'El origen y el destino son el mismo aeropuerto.'
  if (q.departTo < today()) return 'Esas fechas ya han pasado. Elige unas a partir de hoy.'
  if (q.departFrom > q.departTo) return 'La fecha de ida está después de la de vuelta.'
  const o = getAirport(q.origins[0]); const d = q.destinations.length === 1 ? getAirport(q.destinations[0]) : undefined
  if (o && d && haversine(o.lat, o.lon, d.lat, d.lon) < 120) return `${o.city} y ${d.city} están muy cerca: seguramente no haya vuelos, mejor tren o bus.`
  return null
}
