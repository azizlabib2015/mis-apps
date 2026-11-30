import { AnimatePresence, motion } from 'framer-motion'
import { useState } from 'react'
import { ArrowDownUp, CalendarDays, Globe2, PlaneLanding, Search, Users } from 'lucide-react'
import type { Airport, SearchQuery } from '../lib/types'
import type { OriginApi } from '../lib/origin'
import { addDays, fromYmd, today, ymd } from '../lib/format'
import { getAirport } from '../lib/airports'
import { useSettings } from '../lib/store'
import { haptic } from '../lib/fx'
import { AirportPicker, LocationPrompt, OriginBar } from '../components/Origin'
import { Seg, Stepper, Toggle, spring } from '../components/ui'

type DateMode = 'exact' | 'flex' | 'month'

export function SearchPage({ airports, origin, onSearch }: { airports: Airport[]; origin: OriginApi; onSearch: (q: SearchQuery, title?: string) => void }) {
  const [settings, setSettings] = useSettings()
  const [dest, setDest] = useState<Airport | null>(null) // null = cualquier destino
  const [pick, setPick] = useState<'origin' | 'dest' | null>(null)
  const [oneWay, setOneWay] = useState(false)
  const [mode, setMode] = useState<DateMode>('exact')
  const [depart, setDepart] = useState(addDays(today(), 14))
  const [ret, setRet] = useState(addDays(today(), 18))
  const [month, setMonth] = useState(addDays(today(), 20).slice(0, 7))
  const [nights, setNights] = useState<[number, number]>([2, 5])
  const [direct, setDirect] = useState(false)
  const [maxPrice, setMaxPrice] = useState(0)
  const [spin, setSpin] = useState(0)
  const pax = settings.passengers

  const showPrompt = !settings.locationAsked && !settings.manualOrigin && origin.loc !== 'ok'

  const swap = () => {
    haptic(); setSpin((s) => s + 180)
    if (!dest || !origin.origin) return
    const o = origin.origin
    origin.pick(dest.iata)
    setDest(o)
  }

  const build = (): SearchQuery => {
    const stay = Math.max(1, Math.round((fromYmd(ret).getTime() - fromYmd(depart).getTime()) / 86400000))
    // Fechas fijas o flexibles: se busca un margen de ±3 días para tener siempre opciones,
    // pero en "fijas" se enseñan primero los vuelos de tus fechas exactas.
    const departFrom = addDays(depart, -3) < today() ? today() : addDays(depart, -3)
    let from = departFrom; let departTo = addDays(depart, 3); let nMin = Math.max(1, stay - 2); let nMax = stay + 2
    if (mode === 'month') {
      const f = `${month}-01`; from = f < today() ? today() : f
      const d = fromYmd(f); departTo = ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0)); nMin = nights[0]; nMax = nights[1]
    }
    return {
      origins: origin.origins.map((a) => a.iata), destinations: dest ? [dest.iata] : [], destinationLabel: dest ? dest.city : 'Cualquier destino',
      departFrom: from, departTo, oneWay, nightsMin: nMin, nightsMax: nMax, maxPrice, directOnly: direct, passengers: pax,
      ...(mode !== 'month' ? { targetDepart: depart, targetReturn: oneWay ? undefined : ret, dateMode: mode } : {}),
    }
  }

  return (
    <div>
      <motion.h1 className="page-title" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>¿A dónde <span className="grad-text">volamos</span>?</motion.h1>
      <p className="page-sub">Los vuelos más baratos desde tu aeropuerto, al momento.</p>

      <AnimatePresence>{showPrompt && <LocationPrompt api={origin} onSkip={() => { setSettings({ locationAsked: true }); setPick('origin') }} />}</AnimatePresence>

      <div className="glass card col" style={{ gap: 12 }}>
        <OriginBar api={origin} airports={airports} onOpenPicker={() => setPick('origin')} />
        <div className="row" style={{ justifyContent: 'center', margin: '-4px 0' }}>
          <motion.button className="icon-btn" animate={{ rotate: spin }} transition={spring} onClick={swap} aria-label="Intercambiar origen y destino"><ArrowDownUp size={18} /></motion.button>
        </div>
        <button className="field" style={{ textAlign: 'left' }} onClick={() => { haptic(); setPick('dest') }}>
          {dest ? <PlaneLanding size={20} color="var(--violet)" /> : <Globe2 size={20} color="var(--violet)" />}
          <div className="grow">
            <div className="lbl">Destino</div>
            <div className="val ellipsis">{dest ? <>{dest.city} <span className="muted" style={{ fontWeight: 600 }}>· {dest.iata}</span></> : 'Cualquier destino 🌍'}</div>
          </div>
          {dest && <span className="chip" onClick={(e) => { e.stopPropagation(); setDest(null) }}>🌍 Cualquiera</span>}
        </button>

        <Seg id="trip" value={oneWay ? 'ow' : 'rt'} onChange={(v) => setOneWay(v === 'ow')} options={[{ v: 'rt', label: 'Ida y vuelta' }, { v: 'ow', label: 'Solo ida' }]} />
        <Seg id="datemode" value={mode} onChange={setMode} options={[{ v: 'exact', label: 'Fechas fijas' }, { v: 'flex', label: 'Flexibles ±3' }, { v: 'month', label: 'Todo el mes' }]} />

        <AnimatePresence mode="wait" initial={false}>
          {mode !== 'month' ? (
            <motion.div key="dates" className="row" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
              <label className="field grow">
                <CalendarDays size={18} className="muted" />
                <div className="grow"><div className="lbl">Ida</div><input type="date" min={today()} value={depart} onChange={(e) => { setDepart(e.target.value); if (ret <= e.target.value) setRet(addDays(e.target.value, 3)) }} /></div>
              </label>
              {!oneWay && (
                <label className="field grow">
                  <div className="grow"><div className="lbl">Vuelta</div><input type="date" min={addDays(depart, 1)} value={ret} onChange={(e) => setRet(e.target.value)} /></div>
                </label>
              )}
            </motion.div>
          ) : (
            <motion.div key="month" className="col" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
              <label className="field">
                <CalendarDays size={18} className="muted" />
                <div className="grow"><div className="lbl">Mes</div><input type="month" min={today().slice(0, 7)} value={month} onChange={(e) => setMonth(e.target.value)} /></div>
              </label>
              {!oneWay && (
                <div className="row between field">
                  <div className="lbl">Noches</div>
                  <div className="row">
                    <Stepper value={nights[0]} min={1} max={nights[1]} onChange={(v) => setNights([v, nights[1]])} />
                    <span className="muted">a</span>
                    <Stepper value={nights[1]} min={nights[0]} max={30} onChange={(v) => setNights([nights[0], v])} />
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="row between field">
          <div className="row"><Users size={18} className="muted" /><span className="bold">Pasajeros</span></div>
          <Stepper value={pax} min={1} max={9} onChange={(v) => setSettings({ passengers: v })} />
        </div>
        <div className="row between field">
          <span className="bold">Solo vuelos directos</span>
          <Toggle on={direct} onChange={setDirect} label="Solo directos" />
        </div>
        <div className="field col" style={{ alignItems: 'stretch', gap: 6 }}>
          <div className="row between"><span className="bold">Presupuesto máximo</span><span className="bold num" style={{ color: maxPrice ? 'var(--deal)' : 'var(--muted)' }}>{maxPrice ? `${maxPrice} €/pers.` : 'Sin límite'}</span></div>
          <input type="range" min={0} max={600} step={10} value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))} />
        </div>
        <div className="tiny faint">Equipaje: los precios son de tarifa básica (normalmente solo equipaje de mano pequeño). Revisa la maleta en la web de reserva.</div>

        <motion.button className="btn btn-primary btn-block" style={{ height: 56, fontSize: 17 }} whileTap={{ scale: 0.97 }} disabled={!origin.origin}
          onClick={() => { haptic(); onSearch(build()) }}>
          <Search size={20} /> Buscar vuelos baratos
        </motion.button>
      </div>

      <div className="section-label">Atajos</div>
      <div className="chips">
        {[
          { t: '🌍 Donde sea < 60 €', q: () => ({ ...build(), destinations: [], destinationLabel: 'Cualquier destino', maxPrice: 60, departFrom: today(), departTo: addDays(today(), 45), oneWay: false, nightsMin: 2, nightsMax: 5 }) },
          { t: '🎒 Finde que viene', q: () => { const d = new Date(); while (d.getDay() !== 5) d.setDate(d.getDate() + 1); const f = ymd(d); return { ...build(), destinations: dest ? [dest.iata] : [], departFrom: addDays(f, 7), departTo: addDays(f, 7), nightsMin: 2, nightsMax: 3, oneWay: false } } },
          { t: '☀️ Islas en 30 días', q: () => ({ ...build(), destinations: ['TFS', 'LPA', 'PMI', 'IBZ', 'ACE', 'MLA'], destinationLabel: 'Islas', departFrom: today(), departTo: addDays(today(), 30), oneWay: false, nightsMin: 3, nightsMax: 6 }) },
          { t: '➡️ Solo ida baratísima', q: () => ({ ...build(), destinations: [], destinationLabel: 'Cualquier destino', oneWay: true, maxPrice: 40, departFrom: today(), departTo: addDays(today(), 30) }) },
        ].map((c, i) => (
          <motion.button key={c.t} className="chip" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.05 }} onClick={() => { haptic(); onSearch(c.q() as SearchQuery) }}>{c.t}</motion.button>
        ))}
      </div>

      <AirportPicker open={pick === 'origin'} onClose={() => setPick(null)} airports={airports} title="Aeropuerto de salida" api={origin} selected={origin.origin?.iata}
        onPick={(a) => origin.pick(a.iata)} />
      <AirportPicker open={pick === 'dest'} onClose={() => setPick(null)} airports={airports} title="¿A dónde?" selected={dest?.iata} onPick={(a) => setDest(getAirport(a.iata) || a)} />
    </div>
  )
}
