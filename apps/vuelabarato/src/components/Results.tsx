import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Heart } from 'lucide-react'
import type { Flight, SearchQuery, SortKey } from '../lib/types'
import { dateOffset, dealSet, FlightError, getProvider, type FlightProvider } from '../lib/providers'
import { getAirport } from '../lib/airports'
import { fmtDateShort, money } from '../lib/format'
import { haptic } from '../lib/fx'
import { useSettings } from '../lib/store'
import { FlightCard, FlightDetail } from './FlightCard'
import { PlaneLoader } from './PlaneLoader'
import { PriceCalendar } from './PriceCalendar'
import { Confetti } from './Confetti'
import { Empty, Seg, stagger, useToast } from './ui'
import { checkQuery, findSuggestions, type Suggestion } from '../lib/suggest'
import { Suggestions } from './Suggestions'

const ERR: Record<string, string> = {
  red: 'Sin conexión. Revisa tu internet y vuelve a intentarlo.',
  cuota: 'Se ha agotado la cuota gratuita de precios por ahora. Prueba en un rato.',
  'token-invalido': 'El token de Travelpayouts no es válido. Revísalo en Cloudflare.',
  'sin-token': 'Falta configurar el token de Travelpayouts: mostrando demo.',
  upstream: 'El proveedor de precios ha fallado. Prueba otra vez.',
  peticion: 'La búsqueda tiene algún dato raro. Revisa origen y destino.',
}

export function ResultsView({ query, title, onClose, onSave, isSaved, onRoute, onOpenQuery }: {
  query: SearchQuery; title: string; onClose: () => void; onSave: (q: SearchQuery, best: number | null) => void; isSaved: boolean; onRoute: (dest: string) => void
  onOpenQuery: (q: SearchQuery, title: string) => void
}) {
  const [settings] = useSettings()
  const [provider, setProvider] = useState<FlightProvider | null>(null)
  const [list, setList] = useState<Flight[] | null>(null)
  const [error, setError] = useState<string>('')
  const [sort, setSort] = useState<SortKey>('price')
  const [view, setView] = useState<'list' | 'cal'>('list')
  const [open, setOpen] = useState<Flight | null>(null)
  const [boom, setBoom] = useState(0)
  const [retry, setRetry] = useState(0)
  const [sugs, setSugs] = useState<Suggestion[] | null>(null)
  const [sugsLoading, setSugsLoading] = useState(false)
  const warning = useMemo(() => checkQuery(query), [query])
  const toast = useToast()
  const anywhere = query.destinations.length === 0
  const single = query.destinations.length === 1 && query.origins.length === 1

  useEffect(() => {
    let live = true
    setList(null); setError(''); setSugs(null)
    getProvider(settings.demo).then(async (p) => {
      setProvider(p)
      try {
        const r = await p.searchCheapest(query)
        if (!live) return
        setList(r)
        // Pocos o ningún resultado: buscar alternativas para que nunca se quede en blanco
        const exactCount = query.targetDepart ? r.filter((f) => { const o = dateOffset(f, query); return o && o.dep === 0 && o.ret === 0 }).length : r.length
        const distinct = query.destinations.length === 0 ? new Set(r.map((f) => f.destination)).size : exactCount
        if (distinct < 3) {
          setSugs([]); setSugsLoading(true)
          findSuggestions(p, query, (partial) => { if (live) setSugs(partial) })
            .then((final) => { if (live) setSugs(final) })
            .catch(() => { if (live) setSugs((cur) => cur ?? []) })
            .finally(() => { if (live) setSugsLoading(false) })
        }
        const deals = dealSet(r)
        if (r.length && deals.has(r[0].id)) { setBoom((b) => b + 1); haptic('success') }
      } catch (e) {
        if (!live) return
        const code = e instanceof FlightError ? e.code : 'upstream'
        setError(ERR[code] || ERR.upstream)
      }
    })
    return () => { live = false }
  }, [query, settings.demo, retry])

  const deals = useMemo(() => dealSet(list || []), [list])
  const sorted = useMemo(() => {
    if (!list) return []
    let l = [...list]
    if (anywhere) {
      // cualquier destino: el más barato de cada ciudad
      const best = new Map<string, Flight>()
      for (const f of l) if (!best.has(f.destination) || f.price < best.get(f.destination)!.price) best.set(f.destination, f)
      l = [...best.values()]
    }
    const score = (f: Flight) => f.price * (1 + f.transfers * 0.25) + f.durationTo * 0.08
    l.sort((a, b) => sort === 'price' ? a.price - b.price : sort === 'duration' ? a.durationTo - b.durationTo : score(a) - score(b))
    return l.slice(0, 80)
  }, [list, sort, anywhere])

  const best = list?.length ? Math.min(...list.map((f) => f.price)) : null
  // Separar "justo tus fechas" de "fechas cercanas"
  const badge = (f: Flight) => {
    const o = dateOffset(f, query)
    if (!o) return undefined
    if (o.dep === 0 && o.ret === 0) return { text: '📅 Tus fechas', exact: true }
    const fmt = (n: number, l: string) => (n === 0 ? '' : `${l} ${n > 0 ? '+' : '−'}${Math.abs(n)} día${Math.abs(n) > 1 ? 's' : ''}`)
    return { text: [fmt(o.dep, 'Ida'), fmt(o.ret, 'Vuelta')].filter(Boolean).join(' · '), exact: false }
  }
  const split = !!query.targetDepart && query.dateMode !== 'flex'
  const exactList = split ? sorted.filter((f) => badge(f)?.exact) : sorted
  const nearList = split ? sorted.filter((f) => !badge(f)?.exact) : []
  const exactBest = exactList.length ? Math.min(...exactList.map((f) => f.price)) : null
  const nearBest = nearList.length ? Math.min(...nearList.map((f) => f.price)) : null
  const from = query.origins.map((o) => o).join('·')
  const to = anywhere ? '🌍' : query.destinations.length === 1 ? query.destinations[0] : (query.destinationLabel || '…')

  return (
    <motion.div className="full" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}>
      <Confetti fire={boom} />
      <div className="full-inner">
        <div className="topbar">
          <button className="icon-btn" onClick={onClose} aria-label="Volver"><ArrowLeft size={18} /></button>
          <div className="grow">
            <div className="bold ellipsis" style={{ fontSize: 17 }}>{title}</div>
            <div className="small muted ellipsis">{query.targetDepart ? `Ida ${fmtDateShort(query.targetDepart)}${query.targetReturn ? ` · Vuelta ${fmtDateShort(query.targetReturn)}` : ' · solo ida'}` : <>{fmtDateShort(query.departFrom)} – {fmtDateShort(query.departTo)} · {query.oneWay ? 'solo ida' : `${query.nightsMin}-${query.nightsMax} noches`}</>} · {query.passengers} pers.{query.maxPrice ? ` · máx. ${money(query.maxPrice)}` : ''}</div>
          </div>
          <button className="icon-btn" onClick={() => { haptic('success'); onSave(query, best); toast(isSaved ? 'Ya estaba en favoritos' : 'Guardado en favoritos: te aviso si baja', 'ok') }} aria-label="Guardar búsqueda">
            <Heart size={18} fill={isSaved ? 'var(--rose)' : 'none'} color={isSaved ? 'var(--rose)' : 'currentColor'} />
          </button>
        </div>

        {provider?.demo && <div className="tag tag-warn" style={{ marginBottom: 10 }}>Modo demo · precios inventados para probar</div>}
        {warning && <motion.div className="glass card small" style={{ marginBottom: 12, borderColor: 'rgba(255,194,76,.5)' }} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>⚠️ {warning}</motion.div>}

        {single && (
          <div style={{ marginBottom: 12 }}>
            <Seg id="view" value={view} onChange={setView} options={[{ v: 'list', label: 'Lista' }, { v: 'cal', label: 'Calendario de precios' }]} />
          </div>
        )}

        <AnimatePresence mode="wait">
          {view === 'cal' && single && provider ? (
            <motion.div key="cal" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <PriceCalendar provider={provider} origin={query.origins[0]} destination={query.destinations[0]} oneWay={query.oneWay} nights={Math.round((query.nightsMin + query.nightsMax) / 2)}
                directOnly={query.directOnly} passengers={query.passengers} initialMonth={query.departFrom.slice(0, 7)} onPick={(_, f) => setOpen(f)} />
              <p className="small muted" style={{ marginTop: 10 }}>Toca un día para ver el vuelo. {query.oneWay ? '' : `Calculado con estancias de ${Math.round((query.nightsMin + query.nightsMax) / 2)} noches.`}</p>
            </motion.div>
          ) : (
            <motion.div key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {!list && !error && (
                <div className="col">
                  <PlaneLoader from={from} to={to} message={anywhere ? 'Rastreando destinos baratos…' : undefined} />
                  <div className="skel" style={{ height: 96, borderRadius: 18 }} />
                  <div className="skel" style={{ height: 96, borderRadius: 18, opacity: .7 }} />
                </div>
              )}
              {error && <Empty emoji="🌩️" title="Turbulencias" text={error}><button className="btn btn-glass" onClick={() => setRetry((r) => r + 1)}>Reintentar</button></Empty>}
              {list && !list.length && !error && (
                <Suggestions sugs={sugs} loading={sugsLoading} empty passengers={query.passengers} onOpen={(sg) => onOpenQuery(sg.query, sg.title)} onRoute={(d) => { onClose(); onRoute(d) }} />
              )}
              {list && list.length > 0 && (
                <>
                  <div className="row between" style={{ margin: '2px 2px 10px' }}>
                    <div className="small muted">{anywhere ? `${sorted.length} destinos` : `${list.length} ${list.length === 1 ? 'vuelo' : 'vuelos'}`} · desde <b style={{ color: 'var(--deal)' }}>{money((best || 0) * query.passengers)}</b></div>
                  </div>
                  <div style={{ marginBottom: 12 }}>
                    <Seg id="sort" value={sort} onChange={setSort} options={[{ v: 'price', label: 'Más barato' }, { v: 'best', label: 'Mejor' }, { v: 'duration', label: 'Más rápido' }]} />
                  </div>
                  {split && (
                    <div className="section-label" style={{ marginTop: 6 }}>
                      {exactList.length ? `📅 Justo tus fechas (${exactList.length})` : '📅 Justo en tus fechas no hay precios · mira estas fechas cercanas 👇'}
                    </div>
                  )}
                  <motion.div key={sort} className="list-gap" variants={stagger.container} initial="hidden" animate="show">
                    {exactList.map((f) => <FlightCard key={f.id} f={f} deal={deals.has(f.id)} passengers={query.passengers} onOpen={() => setOpen(f)} showDest={anywhere || query.destinations.length > 1} dateBadge={badge(f)} />)}
                  </motion.div>
                  {nearList.length > 0 && (
                    <>
                      <div className="section-label">
                        🔁 Fechas cercanas ({nearList.length}){exactBest != null && nearBest != null && nearBest < exactBest ? ` · ahorras hasta ${money((exactBest - nearBest) * query.passengers)}` : ''}
                      </div>
                      <motion.div key={`near-${sort}`} className="list-gap" variants={stagger.container} initial="hidden" animate="show">
                        {nearList.map((f) => <FlightCard key={f.id} f={f} deal={deals.has(f.id)} passengers={query.passengers} onOpen={() => setOpen(f)} showDest={anywhere || query.destinations.length > 1} dateBadge={badge(f)} />)}
                      </motion.div>
                    </>
                  )}
                  {sugs && (sugsLoading || sugs.length > 0) && <Suggestions sugs={sugs} loading={sugsLoading} passengers={query.passengers} onOpen={(sg) => onOpenQuery(sg.query, sg.title)} onRoute={(d) => { onClose(); onRoute(d) }} />}
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <FlightDetail f={open} open={!!open} onClose={() => setOpen(null)} passengers={query.passengers} onRoute={(d) => { onClose(); onRoute(d) }} />
    </motion.div>
  )
}

export function queryTitle(q: SearchQuery): string {
  const o = q.origins.length > 1 ? `${q.origins.length} aeropuertos` : getAirport(q.origins[0])?.city || q.origins[0]
  const d = q.destinations.length === 0 ? 'Cualquier destino' : q.destinations.length === 1 ? (getAirport(q.destinations[0])?.city || q.destinations[0]) : (q.destinationLabel || `${q.destinations.length} destinos`)
  return `${o} → ${d}`
}
