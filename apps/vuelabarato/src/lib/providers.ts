import type { Flight, SearchQuery } from './types'
import { addDays, fromYmd, ymd } from './format'
import { allAirports, getAirport } from './airports'
import { haversine } from './geo'

/** Errores que la interfaz sabe explicar con un mensaje amable. */
export type FlightErrorCode = 'red' | 'cuota' | 'token-invalido' | 'sin-token' | 'upstream' | 'peticion'
export class FlightError extends Error {
  code: FlightErrorCode
  constructor(code: FlightErrorCode, msg?: string) { super(msg || code); this.code = code }
}

export interface FlightProvider {
  readonly name: string
  readonly demo: boolean
  searchCheapest(q: SearchQuery): Promise<Flight[]>
  searchAnywhere(origin: string, budget: number, range: { from: string; to: string }, q?: Partial<SearchQuery>): Promise<Flight[]>
  priceCalendar(origin: string, destination: string, month: string, opts: { oneWay: boolean; nights: number; directOnly: boolean }): Promise<Record<string, Flight>>
}

// ---------- utilidades ----------
/** Ejecuta tareas en paralelo con un límite de concurrencia (como un TaskGroup con tope). */
export async function pool<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = new Array(items.length)
  let i = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++
      try { out[idx] = { status: 'fulfilled', value: await fn(items[idx]) } } catch (e) { out[idx] = { status: 'rejected', reason: e } }
    }
  })
  await Promise.all(workers)
  return out
}

/** Meses (YYYY-MM) que cubre un rango de fechas. */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = []
  const d = fromYmd(from); d.setDate(1)
  const end = fromYmd(to)
  while (d <= end && out.length < 12) { out.push(ymd(d).slice(0, 7)); d.setMonth(d.getMonth() + 1) }
  return out
}

const nightsBetween = (a: string, b: string) => Math.round((fromYmd(b.slice(0, 10)).getTime() - fromYmd(a.slice(0, 10)).getTime()) / 86400000)

/** Filtra por fechas, noches, directos y precio (los datos llegan por meses enteros). */
export function applyFilters(list: Flight[], q: SearchQuery): Flight[] {
  return list.filter((f) => {
    const d = f.departAt.slice(0, 10)
    if (d < q.departFrom || d > q.departTo) return false
    if (q.directOnly && (f.transfers > 0 || (f.returnTransfers ?? 0) > 0)) return false
    if (q.maxPrice > 0 && f.price > q.maxPrice) return false
    if (!q.oneWay) {
      if (!f.returnAt) return false
      const n = nightsBetween(f.departAt, f.returnAt)
      if (n < q.nightsMin || n > q.nightsMax) return false
      // Fechas exactas: la vuelta tiene que ser justo la elegida
      if (q.departFrom === q.departTo && q.targetReturn && f.returnAt.slice(0, 10) !== q.targetReturn) return false
    }
    return true
  })
}

/** Quita duplicados (misma ruta, día y vuelo) quedándose con el más barato. */
/** Días de diferencia respecto a las fechas elegidas (0 = justo tus fechas). */
export function dateOffset(f: Flight, q: SearchQuery): { dep: number; ret: number } | null {
  if (!q.targetDepart) return null
  const diff = (a: string, b: string) => Math.round((fromYmd(a.slice(0, 10)).getTime() - fromYmd(b).getTime()) / 86400000)
  return { dep: diff(f.departAt, q.targetDepart), ret: f.returnAt && q.targetReturn ? diff(f.returnAt, q.targetReturn) : 0 }
}

export function dedupe(list: Flight[]): Flight[] {
  const m = new Map<string, Flight>()
  for (const f of list) {
    const k = `${f.origin}${f.destination}${f.departAt.slice(0, 10)}${f.returnAt?.slice(0, 10) || ''}${f.airline}${f.flightNumber}`
    const cur = m.get(k)
    if (!cur || f.price < cur.price) m.set(k, f)
  }
  return [...m.values()].sort((a, b) => a.price - b.price)
}

export function googleFlightsUrl(o: string, d: string, dep: string, ret?: string) {
  const q = `Flights from ${o} to ${d} on ${dep.slice(0, 10)}${ret ? ` returning ${ret.slice(0, 10)}` : ' one way'}`
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(q)}&hl=es&curr=EUR`
}

// ---------- caché local de 1 hora ----------
const mem = new Map<string, { t: number; v: unknown }>()
const TTL = 3600_000
function cacheGet<T>(k: string): T | undefined {
  const hit = mem.get(k)
  if (hit && Date.now() - hit.t < TTL) return hit.v as T
  try {
    const all = JSON.parse(localStorage.getItem('vb.cache') || '{}')
    const e = all[k]
    if (e && Date.now() - e.t < TTL) { mem.set(k, e); return e.v as T }
  } catch { /* nada */ }
  return undefined
}
function cacheSet(k: string, v: unknown) {
  const e = { t: Date.now(), v }
  mem.set(k, e)
  try {
    const all = JSON.parse(localStorage.getItem('vb.cache') || '{}')
    all[k] = e
    for (const [key, val] of Object.entries(all) as [string, { t: number }][]) if (Date.now() - val.t > TTL) delete all[key]
    const keys = Object.keys(all)
    if (keys.length > 120) for (const key of keys.slice(0, keys.length - 120)) delete all[key]
    localStorage.setItem('vb.cache', JSON.stringify(all))
  } catch { /* sin espacio: solo memoria */ }
}

// ---------- Travelpayouts (vía el Worker) ----------
type TpItem = {
  origin: string; destination: string; origin_airport?: string; destination_airport?: string; price: number; airline: string
  flight_number: string | number; departure_at: string; return_at?: string; transfers: number; return_transfers?: number
  duration?: number; duration_to?: number; duration_back?: number; link: string
}

function fromTp(x: TpItem, base: string): Flight {
  const o = x.origin_airport || x.origin
  const d = x.destination_airport || x.destination
  const link = x.link ? `${base}${x.link.startsWith('/') ? x.link.slice(1) : x.link}` : googleFlightsUrl(o, d, x.departure_at, x.return_at)
  return {
    id: `${o}-${d}-${x.departure_at}-${x.return_at || ''}-${x.airline}${x.flight_number}`,
    origin: o, destination: d, price: x.price, airline: x.airline, flightNumber: String(x.flight_number ?? ''),
    departAt: x.departure_at, returnAt: x.return_at || undefined, transfers: x.transfers ?? 0, returnTransfers: x.return_transfers,
    durationTo: x.duration_to ?? x.duration ?? 0, durationBack: x.duration_back, link, source: 'tp',
  }
}

async function api<T>(path: string): Promise<T> {
  const hit = cacheGet<T>(path)
  if (hit) return hit
  let r: Response
  try { r = await fetch(path) } catch { throw new FlightError('red', 'Sin conexión') }
  const body = await r.json().catch(() => ({}))
  if (!r.ok) throw new FlightError(body.error || 'upstream', body.message)
  if (body.success === false) throw new FlightError('upstream', body.error || 'Error de Travelpayouts')
  cacheSet(path, body)
  return body as T
}

export class TravelpayoutsProvider implements FlightProvider {
  readonly name = 'Travelpayouts'
  readonly demo = false

  private async prices(params: Record<string, string>): Promise<Flight[]> {
    const qs = new URLSearchParams(params).toString()
    const body = await api<{ data: TpItem[] }>(`/api/prices?${qs}`)
    return (body.data || []).map((x) => fromTp(x, 'https://www.aviasales.com/'))
  }

  async searchCheapest(q: SearchQuery): Promise<Flight[]> {
    const months = monthsBetween(q.departFrom, q.departTo)
    const dests = q.destinations.length ? q.destinations : ['']
    const jobs: Record<string, string>[] = []
    for (const o of q.origins) for (const d of dests) {
      // Fechas concretas elegidas por el usuario: pedir justo esa ida y esa vuelta
      if (q.targetDepart && q.targetDepart >= q.departFrom && q.targetDepart <= q.departTo) {
        const exact: Record<string, string> = { origin: o, departure_at: q.targetDepart, limit: d ? '60' : '150', direct: String(q.directOnly) }
        if (d) exact.destination = d
        if (q.oneWay) jobs.push({ ...exact, one_way: 'true' })
        else if (q.targetReturn) jobs.push({ ...exact, one_way: 'false', return_at: q.targetReturn })
      }
      if (q.departFrom === q.departTo && q.targetDepart === q.departFrom && (q.oneWay || q.targetReturn)) continue
      for (const m of months) {
      const base: Record<string, string> = { origin: o, departure_at: q.departFrom === q.departTo ? q.departFrom : m, limit: d ? '60' : '150', direct: String(q.directOnly) }
      if (d) base.destination = d
      if (q.oneWay) { jobs.push({ ...base, one_way: 'true' }); continue }
      // Ida y vuelta: Travelpayouts necesita return_at (sin él devuelve solo ida). La vuelta puede caer en el mes siguiente.
      const first = q.departFrom > `${m}-01` ? q.departFrom : `${m}-01`
      const lastDay = ymd(new Date(fromYmd(`${m}-01`).getFullYear(), fromYmd(`${m}-01`).getMonth() + 1, 0))
      const last = q.departTo < lastDay ? q.departTo : lastDay
      for (const rm of monthsBetween(addDays(first, q.nightsMin), addDays(last, q.nightsMax))) jobs.push({ ...base, one_way: 'false', return_at: rm })
      }
    }
    const res = await pool(jobs.slice(0, 40), 4, (p) => this.prices(p))
    const ok = res.filter((r): r is PromiseFulfilledResult<Flight[]> => r.status === 'fulfilled').flatMap((r) => r.value)
    // Ida y vuelta con fechas exactas: la caché casi nunca tiene esa pareja justa,
    // así que también se buscan la ida y la vuelta como 2 billetes sueltos y se suman.
    if (!q.oneWay && q.targetDepart && q.targetReturn && q.destinations.length) {
      const retFrom = addDays(q.targetReturn, -3) < q.departFrom ? q.departFrom : addDays(q.targetReturn, -3)
      const retTo = addDays(q.targetReturn, 3)
      const pairs = q.origins.flatMap((o) => q.destinations.map((d) => [o, d] as const)).slice(0, 6)
      const oneWays = async (o: string, d: string, from: string, to: string) => {
        const singles = await Promise.all(monthsBetween(from, to).map((m) => this.prices({ origin: o, destination: d, departure_at: m, one_way: 'true', direct: String(q.directOnly), limit: '100', sorting: 'price' }).catch(() => [] as Flight[])))
        return singles.flat().filter((f) => { const day = f.departAt.slice(0, 10); return day >= from && day <= to })
      }
      const split = await pool(pairs, 2, async ([o, d]) => {
        const [out, back] = await Promise.all([oneWays(o, d, q.departFrom, q.departTo), oneWays(d, o, retFrom, retTo)])
        const combos: Flight[] = []
        for (const a of out.sort((x, y) => x.price - y.price).slice(0, 8)) {
          for (const b of back.sort((x, y) => x.price - y.price).slice(0, 8)) {
            const n = nightsBetween(a.departAt, b.departAt)
            if (n < q.nightsMin || n > q.nightsMax) continue
            combos.push({
              id: `split-${a.id}-${b.id}`, origin: a.origin, destination: a.destination, price: a.price + b.price, airline: a.airline,
              flightNumber: a.flightNumber, departAt: a.departAt, returnAt: b.departAt, transfers: a.transfers, returnTransfers: b.transfers,
              durationTo: a.durationTo, durationBack: b.durationTo, link: a.link, returnLink: b.link, split: true, source: 'tp',
            })
          }
        }
        return combos
      })
      for (const r of split) if (r.status === 'fulfilled') ok.push(...r.value)
    }
    if (!ok.length) {
      const err = res.find((r): r is PromiseRejectedResult => r.status === 'rejected')
      if (err) throw err.reason
    }
    return dedupe(applyFilters(ok, q))
  }

  searchAnywhere(origin: string, budget: number, range: { from: string; to: string }, q: Partial<SearchQuery> = {}) {
    return this.searchCheapest({
      origins: [origin], destinations: [], departFrom: range.from, departTo: range.to, oneWay: q.oneWay ?? false,
      nightsMin: q.nightsMin ?? 2, nightsMax: q.nightsMax ?? 7, maxPrice: budget, directOnly: q.directOnly ?? false, passengers: 1,
    })
  }

  async priceCalendar(origin: string, destination: string, month: string, opts: { oneWay: boolean; nights: number; directOnly: boolean }) {
    const p = new URLSearchParams({ origin, destination, departure_at: month, direct: String(opts.directOnly) })
    if (!opts.oneWay) p.set('trip_duration', String(Math.max(1, opts.nights)))
    const body = await api<{ data: Record<string, TpItem> }>(`/api/calendar?${p}`)
    const out: Record<string, Flight> = {}
    for (const [day, x] of Object.entries(body.data || {})) out[day] = fromTp(x, 'https://www.aviasales.com/search/')
    return out
  }
}

// ---------- Datos de demostración ----------
// Precios inventados pero coherentes (distancia + aerolínea + día de la semana), deterministas para una misma búsqueda.
function seeded(str: string) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000 }
}
const DEMO_DESTS = ['BCN', 'MAD', 'PMI', 'TFS', 'LPA', 'BIO', 'LIS', 'OPO', 'FCO', 'BGY', 'MXP', 'NAP', 'VCE', 'PSA', 'ORY', 'BVA', 'CDG', 'LYS', 'NCE', 'GVA', 'BSL', 'STN', 'LGW', 'DUB', 'EDI', 'AMS', 'BRU', 'CRL', 'BER', 'MUC', 'VIE', 'BTS', 'PRG', 'BUD', 'KRK', 'WAW', 'ATH', 'MLA', 'RAK', 'TNG', 'FEZ', 'CPH', 'OSL', 'KEF', 'IST', 'OTP', 'SOF', 'ZAG', 'SPU', 'DBV', 'CTA', 'PMO', 'BRI', 'ZRH', 'TLS', 'MRS', 'FAO', 'SCQ', 'ALC', 'VLC', 'AGP', 'IBZ', 'MAH']
const DEMO_AIRLINES = ['FR', 'FR', 'FR', 'VY', 'VY', 'U2', 'IB', 'UX', 'V7', 'W6', 'TP']

export class MockFlightProvider implements FlightProvider {
  readonly name = 'Demostración'
  readonly demo = true

  private gen(o: string, d: string, day: string, oneWay: boolean, nights: number): Flight | null {
    const A = getAirport(o); const B = getAirport(d)
    if (!A || !B || o === d) return null
    const rnd = seeded(`${o}${d}${day}${oneWay}${nights}`)
    if (rnd() < 0.12) return null // días sin vuelo
    const km = haversine(A.lat, A.lon, B.lat, B.lon)
    const dow = fromYmd(day).getDay()
    const weekend = dow === 5 || dow === 0 ? 1.35 : dow === 2 || dow === 3 ? 0.8 : 1
    let base = (18 + km * 0.045) * weekend * (0.6 + rnd() * 0.9)
    if (rnd() < 0.07) base *= 0.45 // chollo
    const airline = DEMO_AIRLINES[Math.floor(rnd() * DEMO_AIRLINES.length)]
    const transfers = km > 1800 && rnd() < 0.6 ? 1 : km > 700 && rnd() < 0.15 ? 1 : 0
    const durationTo = Math.round(35 + km / 12.5 + transfers * (70 + rnd() * 120))
    const hour = 6 + Math.floor(rnd() * 15)
    const min = [0, 5, 15, 25, 30, 40, 50, 55][Math.floor(rnd() * 8)]
    const departAt = `${day}T${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:00+01:00`
    const ret = oneWay ? undefined : `${addDays(day, nights)}T${String(8 + Math.floor(rnd() * 13)).padStart(2, '0')}:${String(min).padStart(2, '0')}:00+01:00`
    const price = Math.max(14, Math.round(oneWay ? base : base * (1.7 + rnd() * 0.4)))
    return {
      id: `mock-${o}-${d}-${day}-${nights}`, origin: o, destination: d, price, airline, flightNumber: String(1000 + Math.floor(rnd() * 8999)),
      departAt, returnAt: ret, transfers, returnTransfers: oneWay ? undefined : transfers, durationTo, durationBack: oneWay ? undefined : durationTo + Math.round(rnd() * 20 - 10),
      link: googleFlightsUrl(o, d, departAt, ret), source: 'mock',
    }
  }

  private async wait() { await new Promise((r) => setTimeout(r, 650 + Math.random() * 700)) }

  async searchCheapest(q: SearchQuery): Promise<Flight[]> {
    await this.wait()
    const dests = q.destinations.length ? q.destinations : DEMO_DESTS.filter((d) => {
      const a = getAirport(q.origins[0]); const b = getAirport(d)
      return a && b && haversine(a.lat, a.lon, b.lat, b.lon) > 250
    })
    const out: Flight[] = []
    for (const o of q.origins) for (const d of dests) {
      let day = q.departFrom; let guard = 0
      while (day <= q.departTo && guard++ < 62) {
        const nights = q.oneWay ? 0 : q.nightsMin + Math.floor(seeded(`${o}${d}${day}n`)() * (q.nightsMax - q.nightsMin + 1))
        const f = this.gen(o, d, day, q.oneWay, nights)
        if (f) out.push(f)
        day = addDays(day, q.destinations.length ? 1 : 3)
      }
    }
    // En las fechas exactas elegidas, también la pareja justa ida/vuelta
    if (q.targetDepart) for (const o of q.origins) for (const d of dests.slice(0, 20)) {
      const n = q.oneWay || !q.targetReturn ? 0 : Math.max(1, Math.round((fromYmd(q.targetReturn).getTime() - fromYmd(q.targetDepart).getTime()) / 86400000))
      const f = this.gen(o, d, q.targetDepart, q.oneWay, n)
      if (f) out.push(f)
    }
    return dedupe(applyFilters(out, q)).slice(0, 300)
  }

  searchAnywhere(origin: string, budget: number, range: { from: string; to: string }, q: Partial<SearchQuery> = {}) {
    return this.searchCheapest({
      origins: [origin], destinations: [], departFrom: range.from, departTo: range.to, oneWay: q.oneWay ?? false,
      nightsMin: q.nightsMin ?? 2, nightsMax: q.nightsMax ?? 7, maxPrice: budget, directOnly: q.directOnly ?? false, passengers: 1,
    })
  }

  async priceCalendar(origin: string, destination: string, month: string, opts: { oneWay: boolean; nights: number; directOnly: boolean }) {
    await this.wait()
    const out: Record<string, Flight> = {}
    const d = fromYmd(`${month}-01`)
    while (ymd(d).startsWith(month)) {
      const day = ymd(d)
      const f = this.gen(origin, destination, day, opts.oneWay, Math.max(1, opts.nights))
      if (f && (!opts.directOnly || f.transfers === 0)) out[day] = f
      d.setDate(d.getDate() + 1)
    }
    return out
  }
}

// ---------- elección del proveedor ----------
let config: Promise<{ flights: boolean; ai: boolean; model: string | null }> | null = null
export function getConfig() {
  if (!config) config = fetch('/api/config').then((r) => (r.ok ? r.json() : { flights: false, ai: false, model: null })).catch(() => ({ flights: false, ai: false, model: null }))
  return config
}

const mock = new MockFlightProvider()
const tp = new TravelpayoutsProvider()
export async function getProvider(forceDemo: boolean): Promise<FlightProvider> {
  if (forceDemo) return mock
  const c = await getConfig()
  return c.flights ? tp : mock
}

/** Marca como "chollo" lo que está muy por debajo de lo normal en su ruta (o del conjunto si hay pocos datos). */
export function dealSet(list: Flight[]): Set<string> {
  const byRoute = new Map<string, number[]>()
  for (const f of list) {
    const k = `${f.origin}${f.destination}`
    byRoute.set(k, [...(byRoute.get(k) || []), f.price])
  }
  const all = list.map((f) => f.price).sort((a, b) => a - b)
  const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }
  const globalMed = all.length ? median(all) : 0
  const out = new Set<string>()
  for (const f of list) {
    const prices = byRoute.get(`${f.origin}${f.destination}`) || []
    // Con historial de la ruta: 30 % por debajo de su mediana. Sin él: solo si es muy barato frente al resto
    const ok = prices.length >= 3 ? f.price <= median(prices) * 0.7 : f.price <= globalMed * 0.45
    if (ok) out.add(f.id)
  }
  return out
}

export { allAirports }
