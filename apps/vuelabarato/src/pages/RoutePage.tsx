import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CalendarDays, Dices, ExternalLink, PlaneLanding, Route as RouteIcon } from 'lucide-react'
import type { Airport, RouteOption } from '../lib/types'
import type { OriginApi } from '../lib/origin'
import { findRoutes, groundLinks, type RouteResult } from '../lib/route'
import { getProvider, googleFlightsUrl } from '../lib/providers'
import { addDays, airlineName, duration, fmtDay, fmtTime, money, today } from '../lib/format'
import { getAirport } from '../lib/airports'
import { useSettings } from '../lib/store'
import { haptic } from '../lib/fx'
import { AirportPicker } from '../components/Origin'
import { PlaneLoader } from '../components/PlaneLoader'
import { RouteMap, type MapArc, type MapPin } from '../components/MapView'
import { Confetti } from '../components/Confetti'
import { Empty, Stepper, Toggle, spring, stagger, useToast } from '../components/ui'

const MODE_ICON: Record<string, string> = { tren: '🚆', bus: '🚌', ferry: '⛴️', 'coche compartido': '🚗', 'metro/cercanías': '🚇' }

export function RoutePage({ airports, origin, initialDest }: { airports: Airport[]; origin: OriginApi; initialDest: string | null }) {
  const [settings, setSettings] = useSettings()
  const [dest, setDest] = useState<Airport | null>(null)
  const [pick, setPick] = useState(false)
  const [from, setFrom] = useState(addDays(today(), 14))
  const [to, setTo] = useState(addDays(today(), 28))
  const [maxExtra, setMaxExtra] = useState(6)
  const [maxTransfers, setMaxTransfers] = useState(2)
  const [overnight, setOvernight] = useState(false)
  const [hint, setHint] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [res, setRes] = useState<RouteResult | null>(null)
  const [surpriseMode, setSurpriseMode] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [boom, setBoom] = useState(0)
  const toast = useToast()

  useEffect(() => { if (initialDest) { const a = getAirport(initialDest); if (a) { setDest(a); setRes(null) } } }, [initialDest])

  const run = async (surprise: boolean) => {
    if (!dest || !origin.origin) { toast('Elige primero a dónde quieres llegar'); return }
    haptic(); setBusy(true); setRes(null); setSurpriseMode(surprise); setOpen(null)
    try {
      const provider = await getProvider(settings.demo)
      const r = await findRoutes(provider, airports, {
        origin: origin.origin, dest, from, to: to < from ? from : to, radiusKm: settings.routeRadiusKm, maxExtraHours: surprise ? 24 : maxExtra,
        maxTransfers: surprise ? 3 : maxTransfers, allowOvernight: surprise ? true : overnight, hint, useAiIdeas: true,
      }, setMsg)
      setRes(r)
      if (r.options.some((o) => o.savings > 20)) { setBoom((b) => b + 1); haptic('success') }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Algo falló buscando rutas', 'warn')
    } finally { setBusy(false) }
  }

  const shown = res ? (surpriseMode ? res.options.filter((o) => o.savings > 0).slice(0, 3) : res.options) : []
  const bestSaving = res ? Math.max(0, ...res.options.map((o) => o.savings)) : 0

  return (
    <div>
      <Confetti fire={boom} />
      <motion.h1 className="page-title" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>Ruta <span className="grad-text">Pilla</span> 🧭</motion.h1>
      <p className="page-sub">Vuela a otro aeropuerto (aunque sea de otro país) y termina en tren o bus. A veces sale mucho más barato.</p>

      <div className="glass card col" style={{ gap: 12 }}>
        <div className="field"><span className="muted small bold">Desde</span><span className="bold grow ellipsis">{origin.origin ? `${origin.origin.city} · ${origin.origin.iata}` : '—'}</span></div>
        <button className="field" style={{ textAlign: 'left' }} onClick={() => setPick(true)}>
          <PlaneLanding size={20} color="var(--violet)" />
          <div className="grow"><div className="lbl">Quiero llegar a</div><div className="val ellipsis">{dest ? `${dest.city} · ${dest.iata}` : 'Elige destino'}</div></div>
        </button>
        <div className="row">
          <label className="field grow"><CalendarDays size={18} className="muted" /><div className="grow"><div className="lbl">Salir entre</div><input type="date" min={today()} value={from} onChange={(e) => setFrom(e.target.value)} /></div></label>
          <label className="field grow"><div className="grow"><div className="lbl">y</div><input type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} /></div></label>
        </div>
        <input className="field" style={{ fontSize: 15 }} placeholder="Pista opcional: “a los Alpes en enero, lo más barato”" value={hint} onChange={(e) => setHint(e.target.value)} />
        <details>
          <summary className="small bold muted" style={{ cursor: 'pointer', padding: '2px 4px' }}>Ajustes de la ruta</summary>
          <div className="col" style={{ marginTop: 10 }}>
            <div className="field col" style={{ alignItems: 'stretch', gap: 6 }}>
              <div className="row between"><span className="bold">Radio de aeropuertos alternativos</span><span className="num bold">{settings.routeRadiusKm} km</span></div>
              <input type="range" min={100} max={600} step={25} value={settings.routeRadiusKm} onChange={(e) => setSettings({ routeRadiusKm: Number(e.target.value) })} />
            </div>
            <div className="field col" style={{ alignItems: 'stretch', gap: 6 }}>
              <div className="row between"><span className="bold">Tiempo extra máximo</span><span className="num bold">{maxExtra} h</span></div>
              <input type="range" min={1} max={14} value={maxExtra} onChange={(e) => setMaxExtra(Number(e.target.value))} />
            </div>
            <div className="row between field"><span className="bold">Transbordos máximos</span><Stepper value={maxTransfers} min={0} max={3} onChange={setMaxTransfers} /></div>
            <div className="row between field"><span className="bold">Permitir noche en ruta</span><Toggle on={overnight} onChange={setOvernight} /></div>
          </div>
        </details>
        <div className="row">
          <motion.button className="btn btn-primary grow" whileTap={{ scale: .97 }} disabled={busy} onClick={() => run(false)}><RouteIcon size={18} /> Buscar rutas</motion.button>
          <motion.button className="btn btn-glass" whileTap={{ scale: .95, rotate: -8 }} disabled={busy} onClick={() => run(true)}><Dices size={18} /> Sorpréndeme</motion.button>
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        {busy && <PlaneLoader from={origin.origin?.iata || ''} to={dest?.iata || ''} message={msg} />}
        {res && !busy && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            {res.direct && <OptionCard o={res.direct} direct open={open === res.direct.id} onToggle={() => setOpen(open === res.direct!.id ? null : res.direct!.id)} />}
            {!res.direct && <div className="glass card small muted">No hay vuelo directo con precio en esas fechas: comparo las alternativas entre sí.</div>}
            {bestSaving <= 20 && res.direct && (
              <motion.div className="glass card" style={{ marginTop: 12, borderColor: 'rgba(76,195,255,.5)' }} initial={{ scale: .95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                <div className="bold">👍 El directo es lo mejor</div>
                <div className="small muted">Ninguna alternativa ahorra más de 20 € en estas fechas.</div>
              </motion.div>
            )}
            <div className="section-label">{surpriseMode ? '🎲 Las 3 jugadas más pillas' : `Alternativas (${shown.length})`} · {res.checked} combinaciones comprobadas</div>
            {shown.length ? (
              <motion.div className="list-gap" variants={stagger.container} initial="hidden" animate="show">
                {shown.map((o) => <OptionCard key={o.id} o={o} open={open === o.id} onToggle={() => setOpen(open === o.id ? null : o.id)} />)}
              </motion.div>
            ) : <Empty emoji="🧭" title="Sin alternativas mejores" text="Prueba a ampliar el radio, el tiempo extra o las fechas." />}
            <p className="tiny faint">Vuelos: precios reales {res.direct?.steps.some((s) => s.kind === 'flight' && s.flight.source === 'mock') ? '(demo)' : 'de las últimas 48 h'}. Tren/bus: {res.legsVia === 'gemini' ? 'estimados por Gemini' : 'estimados por distancia'}, compruébalos siempre. Ideas: {res.ideasVia === 'gemini' ? '✨ Gemini + búsqueda sistemática' : 'búsqueda sistemática'}.</p>
          </motion.div>
        )}
        {!res && !busy && <Empty emoji="🗺️" title="Elige destino y te busco trucos" text="Por ejemplo: a Ginebra entrando por Lyon, a Viena por Bratislava o a Milán por Bérgamo." />}
      </div>

      <AirportPicker open={pick} onClose={() => setPick(false)} airports={airports} title="¿A dónde quieres llegar?" selected={dest?.iata} onPick={(a) => { setDest(a); setRes(null) }} />
    </div>
  )
}

function OptionCard({ o, open, onToggle, direct }: { o: RouteOption; open: boolean; onToggle: () => void; direct?: boolean }) {
  const { pins, arcs } = useMemo(() => {
    const pins: MapPin[] = []; const arcs: MapArc[] = []
    const add = (lat: number, lon: number, label: string, color: string) => { if (!pins.some((p) => p.label === label)) pins.push({ lat, lon, label, color }) }
    for (const s of o.steps) {
      if (s.kind === 'flight') {
        const a = getAirport(s.flight.origin); const b = getAirport(s.flight.destination)
        if (a && b) { arcs.push({ from: a, to: b, kind: 'flight' }); add(a.lat, a.lon, a.iata, '#ff8a4c'); add(b.lat, b.lon, b.iata, '#7b5cff') }
      } else {
        arcs.push({ from: s.leg.from, to: s.leg.to, kind: 'ground' })
        add(s.leg.from.lat, s.leg.from.lon, s.leg.from.name.replace(/.*\((\w+)\)/, '$1'), '#39e5a5'); add(s.leg.to.lat, s.leg.to.lon, s.leg.to.name.replace(/.*\((\w+)\)/, '$1'), '#39e5a5')
      }
    }
    return { pins, arcs }
  }, [o])
  return (
    <motion.div variants={stagger.item} layout className={`glass card ${!direct && o.savings > 20 ? 'glow' : ''}`} style={{ cursor: 'pointer' }} onClick={() => { haptic(); onToggle() }}>
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <div className="grow">
          <div className="row wrap" style={{ gap: 6 }}>
            {direct ? <span className="tag tag-info">Referencia</span> : o.savings > 0 ? <span className="tag tag-deal">Ahorras {money(o.savings)}</span> : <span className="tag tag-warn">{money(-o.savings)} más caro</span>}
            {!direct && <span className="tag tag-violet">{o.extraMinutes >= 0 ? '+' : '−'}{duration(Math.abs(o.extraMinutes))}</span>}
            {o.risky && <span className="tag tag-warn">2 billetes</span>}
            {o.overnight && <span className="tag tag-warn">🌙 noche en ruta</span>}
          </div>
          <div className="bold" style={{ fontSize: 17, marginTop: 6 }}>{o.title}</div>
          {o.why && <div className="small muted" style={{ marginTop: 2 }}>💡 {o.why}</div>}
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="price num" style={{ fontSize: 24, color: !direct && o.savings > 20 ? 'var(--deal)' : undefined }}>{money(o.totalCost)}</div>
          <div className="tiny muted">{duration(o.totalMinutes)} total</div>
        </div>
      </div>
      <div className="row" style={{ gap: 6, marginTop: 10, fontSize: 13, flexWrap: 'wrap' }}>
        {o.steps.map((s, i) => (
          <span key={i} className="row" style={{ gap: 6 }}>
            {i > 0 && <span className="faint">·</span>}
            {s.kind === 'flight' ? <span>✈️ {s.flight.origin}→{s.flight.destination}</span> : <span>{MODE_ICON[s.leg.mode] || '🚌'} {s.leg.from.name.replace(/ \(.+/, '')}→{s.leg.to.name.replace(/ \(.+/, '')}</span>}
          </span>
        ))}
      </div>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring} style={{ overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ marginTop: 12 }}><RouteMap pins={pins} arcs={arcs} /></div>
            <div className="timeline" style={{ marginTop: 14 }}>
              {o.steps.map((s, i) => (
                <motion.div key={i} className="tl-step" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.12 }}>
                  <span className="ico">{s.kind === 'flight' ? '✈️' : MODE_ICON[s.leg.mode] || '🚌'}</span>
                  {s.kind === 'flight' ? (
                    <div>
                      <div className="row between"><span className="bold">{s.flight.origin} → {s.flight.destination} · {airlineName(s.flight.airline)}</span><span className="bold num">{money(s.flight.price)}</span></div>
                      <div className="small muted">{fmtDay(s.flight.departAt)} {fmtTime(s.flight.departAt)} · {duration(s.flight.durationTo)} · {s.flight.transfers ? `${s.flight.transfers} escala` : 'directo'}</div>
                      <a className="small" style={{ color: 'var(--sky)' }} href={s.flight.source === 'mock' ? googleFlightsUrl(s.flight.origin, s.flight.destination, s.flight.departAt) : s.flight.link} target="_blank" rel="noreferrer">Ver vuelo <ExternalLink size={12} /></a>
                    </div>
                  ) : (
                    <div>
                      <div className="row between"><span className="bold" style={{ textTransform: 'capitalize' }}>{s.leg.mode}: {s.leg.from.name.replace(/ \(.+/, '')} → {s.leg.to.name.replace(/ \(.+/, '')}</span><span className="bold num">{s.leg.priceMin}–{s.leg.priceMax} €</span></div>
                      <div className="small muted">≈ {duration(s.leg.minutes)} · {s.leg.note} · <span className="tag tag-warn" style={{ padding: '1px 6px' }}>estimado</span></div>
                      <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                        {groundLinks(s.leg).map((l) => <a key={l.label} className="chip" style={{ padding: '5px 10px', fontSize: 12 }} href={l.url} target="_blank" rel="noreferrer">{l.label}</a>)}
                      </div>
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
            {o.risky && <div className="row small" style={{ color: 'var(--warn)', alignItems: 'flex-start' }}><AlertTriangle size={16} style={{ flex: 'none', marginTop: 2 }} /> Son dos billetes separados: si el primero se retrasa y pierdes el segundo, la aerolínea no te recoloca. Dejamos mínimo 4 h de margen.</div>}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
