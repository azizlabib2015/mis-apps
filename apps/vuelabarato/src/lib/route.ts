import type { Airport, Flight, GroundLeg, RouteOption, RouteStep } from './types'
import { haversine, nearest } from './geo'
import { pool, type FlightProvider } from './providers'
import { legsAI, routeIdeasAI, type RouteIdea } from './ai'

// "Ruta Pilla": llegar más barato combinando vuelos con tren/bus.
// Los vuelos son precios reales del proveedor; los tramos de tierra son ESTIMACIONES (heurística o Gemini), siempre marcadas.

const HUBS = ['BGY', 'STN', 'CRL', 'BVA', 'MXP', 'DUB', 'BUD', 'EIN', 'CIA', 'WMI', 'BCN', 'MAD', 'LIS', 'OPO', 'TSF']
const AIRPORT_TIME = 90 // minutos de margen en el aeropuerto por cada vuelo

export type RouteParams = {
  origin: Airport
  dest: Airport
  from: string
  to: string
  radiusKm: number
  maxExtraHours: number
  maxTransfers: number
  allowOvernight: boolean
  hint?: string
  useAiIdeas?: boolean
}
export type RouteResult = { direct: RouteOption | null; options: RouteOption[]; ideasVia: 'gemini' | 'local'; legsVia: 'gemini' | 'local'; checked: number }

const point = (a: Airport) => ({ name: `${a.city} (${a.iata})`, lat: a.lat, lon: a.lon, country: a.country })

function estimateLeg(id: string, a: Airport, b: Airport): GroundLeg {
  const km = haversine(a.lat, a.lon, b.lat, b.lon)
  const road = km * 1.3
  const border = a.country !== b.country
  const mode = km < 35 ? 'metro/cercanías' : km < 120 ? 'bus' : 'tren'
  const minutes = Math.round(25 + (road / (km < 300 ? 65 : 85)) * 60 + (border ? 15 : 0))
  const priceMin = Math.max(3, Math.round(road * (mode === 'tren' ? 0.06 : 0.05) + (border ? 4 : 0)))
  const priceMax = Math.max(priceMin + 4, Math.round(road * (mode === 'tren' ? 0.15 : 0.11) + (border ? 8 : 0)))
  return {
    id, from: point(a), to: point(b), km, mode, minutes, priceMin, priceMax, estimated: true,
    note: border ? 'Cruza frontera: lleva documentación' : mode === 'bus' ? 'Bus regional o lanzadera' : mode === 'tren' ? 'Tren regional o de media distancia' : 'Transporte urbano',
  }
}

const legCost = (l: GroundLeg) => (l.priceMin + l.priceMax) / 2
const flightMinutes = (f: Flight) => f.durationTo + AIRPORT_TIME
const arrival = (f: Flight) => new Date(new Date(f.departAt).getTime() + f.durationTo * 60_000)

function build(id: string, title: string, strategy: RouteOption['strategy'], steps: RouteStep[], why?: string): RouteOption {
  let cost = 0; let minutes = 0; let transfers = 0; let flights = 0
  for (const s of steps) {
    if (s.kind === 'flight') { cost += s.flight.price; minutes += flightMinutes(s.flight); transfers += s.flight.transfers; flights++ }
    else { cost += legCost(s.leg); minutes += s.leg.minutes }
  }
  const fl = steps.filter((s): s is { kind: 'flight'; flight: Flight } => s.kind === 'flight').map((s) => s.flight)
  let overnight = false
  if (fl.length === 2) {
    minutes += Math.round((new Date(fl[1].departAt).getTime() - arrival(fl[0]).getTime()) / 60_000) - AIRPORT_TIME
    overnight = fl[1].departAt.slice(0, 10) !== fl[0].departAt.slice(0, 10)
  }
  return { id, title, why, strategy, steps, totalCost: Math.round(cost), totalMinutes: minutes, savings: 0, extraMinutes: 0, transfers: transfers + Math.max(0, flights - 1), overnight, risky: flights > 1 }
}

export async function findRoutes(provider: FlightProvider, airports: Airport[], p: RouteParams, onProgress?: (msg: string) => void): Promise<RouteResult> {
  const originCands = nearest(airports, p.origin.lat, p.origin.lon, 4, 260).map((n) => n.airport)
  if (!originCands.some((a) => a.iata === p.origin.iata)) originCands.unshift(p.origin)
  const destNear = nearest(airports, p.dest.lat, p.dest.lon, 10, p.radiusKm).map((n) => n.airport)
  const destCands = [p.dest, ...destNear.filter((a) => a.iata !== p.dest.iata)].slice(0, 7)

  // 1) Ideas: Gemini (si está) + combinaciones sistemáticas
  let ideas: RouteIdea[] | null = null
  if (p.useAiIdeas !== false) {
    onProgress?.('La IA está pensando estrategias…')
    ideas = await routeIdeasAI({ dest: p.dest, originCandidates: originCands, destCandidates: [...destCands, ...nearest(airports, p.dest.lat, p.dest.lon, 14, p.radiusKm * 1.3).map((n) => n.airport)], hint: p.hint || '' })
  }
  const pairs = new Map<string, { o: string; d: string; why?: string; title?: string }>()
  const addPair = (o: string, d: string, why?: string, title?: string) => { if (o !== d && !pairs.has(`${o}-${d}`)) pairs.set(`${o}-${d}`, { o, d, why, title }) }
  addPair(p.origin.iata, p.dest.iata)
  const hubIdeas: RouteIdea[] = []
  for (const i of ideas || []) {
    if (i.hubIata) hubIdeas.push(i)
    else addPair(i.originIata, i.destIata, i.why, i.title)
  }
  for (const d of destCands) addPair(p.origin.iata, d.iata)
  for (const o of originCands.slice(0, 3)) for (const d of destCands.slice(0, 4)) addPair(o.iata, d.iata)
  const pairList = [...pairs.values()].filter((x) => airports.some((a) => a.iata === x.o) && airports.some((a) => a.iata === x.d)).slice(0, 16)

  const byIata = new Map(airports.map((a) => [a.iata, a]))
  const q = (o: string, d: string) => provider.searchCheapest({
    origins: [o], destinations: [d], departFrom: p.from, departTo: p.to, oneWay: true, nightsMin: 1, nightsMax: 1, maxPrice: 0, directOnly: false, passengers: 1,
  })

  onProgress?.(`Comparando ${pairList.length} combinaciones de aeropuertos…`)
  const flightsRes = await pool(pairList, 4, (x) => q(x.o, x.d))
  let checked = pairList.length

  // 2) Hubs low-cost (2 billetes separados, mínimo 4 h de margen)
  const hubList = hubIdeas.length
    ? hubIdeas.map((h) => ({ o: h.originIata, h: h.hubIata, d: h.destIata, why: h.why, title: h.title }))
    : HUBS.filter((h) => h !== p.origin.iata && h !== p.dest.iata && byIata.has(h))
      .map((h) => byIata.get(h)!)
      .sort((a, b) => haversine(a.lat, a.lon, p.dest.lat, p.dest.lon) - haversine(b.lat, b.lon, p.dest.lat, p.dest.lon))
      .slice(0, 3).map((h) => ({ o: p.origin.iata, h: h.iata, d: p.dest.iata, why: undefined as string | undefined, title: undefined as string | undefined }))
  onProgress?.('Probando escalas en hubs low-cost…')
  const hubRes = await pool(hubList.filter((x) => byIata.has(x.o) && byIata.has(x.h) && byIata.has(x.d)), 2, async (x) => {
    const [a, b] = await Promise.all([q(x.o, x.h), q(x.h, x.d)])
    let best: [Flight, Flight] | null = null
    for (const f1 of a.slice(0, 25)) for (const f2 of b.slice(0, 25)) {
      const gap = (new Date(f2.departAt).getTime() - arrival(f1).getTime()) / 60_000
      if (gap < 240 || gap > 30 * 60) continue
      if (!best || f1.price + f2.price < best[0].price + best[1].price) best = [f1, f2]
    }
    return best ? { ...x, f: best } : null
  })
  checked += hubList.length * 2

  // 3) Tramos terrestres
  type Pending = { kind: 'pair'; o: Airport; d: Airport; flight: Flight; why?: string; title?: string } | { kind: 'hub'; o: Airport; h: Airport; d: Airport; f: [Flight, Flight]; why?: string; title?: string }
  const pend: Pending[] = []
  flightsRes.forEach((r, i) => {
    if (r.status !== 'fulfilled' || !r.value.length) return
    const x = pairList[i]
    pend.push({ kind: 'pair', o: byIata.get(x.o)!, d: byIata.get(x.d)!, flight: r.value[0], why: x.why, title: x.title })
  })
  hubRes.forEach((r) => { if (r.status === 'fulfilled' && r.value) pend.push({ kind: 'hub', o: byIata.get(r.value.o)!, h: byIata.get(r.value.h)!, d: byIata.get(r.value.d)!, f: r.value.f, why: r.value.why, title: r.value.title }) })

  const legs = new Map<string, GroundLeg>()
  const needLeg = (a: Airport, b: Airport) => {
    const id = `${a.iata}>${b.iata}`
    if (!legs.has(id)) legs.set(id, estimateLeg(id, a, b))
    return legs.get(id)!
  }
  for (const x of pend) {
    if (x.o.iata !== p.origin.iata) needLeg(p.origin, x.o)
    if (x.d.iata !== p.dest.iata) needLeg(x.d, p.dest)
  }
  let legsVia: 'gemini' | 'local' = 'local'
  if (legs.size) {
    onProgress?.('Estimando trenes y buses…')
    const est = await legsAI([...legs.values()].map((l) => ({ id: l.id, from: l.from.name, to: l.to.name, km: l.km })))
    if (est) {
      legsVia = 'gemini'
      for (const e of est) {
        const l = legs.get(e.id)
        if (l && e.minutes > 0 && e.priceMax >= e.priceMin && e.priceMin >= 0) Object.assign(l, { mode: e.mode, minutes: e.minutes, priceMin: Math.round(e.priceMin), priceMax: Math.round(e.priceMax), note: e.note })
      }
    }
  }

  // 4) Opciones
  const options: RouteOption[] = []
  let direct: RouteOption | null = null
  for (const x of pend) {
    const steps: RouteStep[] = []
    if (x.o.iata !== p.origin.iata) steps.push({ kind: 'ground', leg: needLeg(p.origin, x.o) })
    if (x.kind === 'pair') steps.push({ kind: 'flight', flight: x.flight })
    else { steps.push({ kind: 'flight', flight: x.f[0] }); steps.push({ kind: 'flight', flight: x.f[1] }) }
    if (x.d.iata !== p.dest.iata) steps.push({ kind: 'ground', leg: needLeg(x.d, p.dest) })
    const altO = x.o.iata !== p.origin.iata; const altD = x.d.iata !== p.dest.iata
    const strategy: RouteOption['strategy'] = x.kind === 'hub' ? 'hub' : altO && altD ? 'combinada' : altD ? 'destino-alternativo' : altO ? 'origen-alternativo' : 'directo'
    const title = x.title || (x.kind === 'hub' ? `Vía ${x.h.city} (2 billetes)` : strategy === 'directo' ? `Directo a ${x.d.city}` : strategy === 'destino-alternativo' ? `Vuela a ${x.d.city} y sigue por tierra` : strategy === 'origen-alternativo' ? `Sal desde ${x.o.city}` : `${x.o.city} → ${x.d.city} + tierra`)
    const opt = build(`${x.kind}-${x.o.iata}-${x.kind === 'hub' ? x.h.iata + '-' : ''}${x.d.iata}`, title, strategy, steps, x.why)
    if (strategy === 'directo') direct = opt
    else options.push(opt)
  }
  const ref = direct
  for (const o of options) {
    o.savings = ref ? ref.totalCost - o.totalCost : 0
    o.extraMinutes = ref ? o.totalMinutes - ref.totalMinutes : 0
  }
  const filtered = options.filter((o) => o.transfers <= p.maxTransfers && (p.allowOvernight || !o.overnight) && (!ref || o.extraMinutes <= p.maxExtraHours * 60))
  filtered.sort((a, b) => a.totalCost - b.totalCost)
  return { direct, options: filtered.slice(0, 12), ideasVia: ideas ? 'gemini' : 'local', legsVia, checked }
}

export function groundLinks(l: GroundLeg) {
  const f = encodeURIComponent(l.from.name.replace(/\s*\(.+\)/, ''))
  const t = encodeURIComponent(l.to.name.replace(/\s*\(.+\)/, ''))
  return [
    { label: 'Google Maps', url: `https://www.google.com/maps/dir/?api=1&origin=${l.from.lat},${l.from.lon}&destination=${l.to.lat},${l.to.lon}&travelmode=transit` },
    { label: 'Omio', url: `https://www.omio.es/search?departure=${f}&arrival=${t}` },
    { label: 'Trainline', url: `https://www.thetrainline.com/es` },
    { label: 'FlixBus', url: `https://www.flixbus.es/` },
    { label: 'BlaBlaCar', url: `https://www.blablacar.es/search?fn=${f}&tn=${t}` },
  ]
}
