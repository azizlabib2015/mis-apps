import { AnimatePresence, motion } from 'framer-motion'
import { useMemo, useState } from 'react'
import { LocateFixed, MapPin, Map as MapIcon, Search, List } from 'lucide-react'
import type { Airport } from '../lib/types'
import type { OriginApi } from '../lib/origin'
import { searchAirports } from '../lib/airports'
import { countryName } from '../lib/format'
import { haptic } from '../lib/fx'
import { Seg, Sheet, spring } from './ui'
import { AirportMap } from './MapView'
import { useSettings } from '../lib/store'

/** Pantalla previa al permiso de ubicación. */
export function LocationPrompt({ api, onSkip }: { api: OriginApi; onSkip: () => void }) {
  return (
    <motion.div className="glass card glow" initial={{ opacity: 0, y: 14, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: .95 }} transition={spring} style={{ marginBottom: 14 }}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <motion.div animate={{ scale: [1, 1.12, 1] }} transition={{ duration: 2, repeat: Infinity }} style={{ fontSize: 34 }}>📍</motion.div>
        <div className="grow">
          <div className="bold" style={{ fontSize: 17 }}>¿Desde dónde sueles volar?</div>
          <p className="muted small" style={{ margin: '4px 0 12px' }}>Usamos tu ubicación solo en este móvil para encontrar tus aeropuertos más cercanos. No se guarda en ningún servidor y puedes cambiarlo a mano cuando quieras.</p>
          <div className="row">
            <button className="btn btn-primary btn-sm" onClick={() => { haptic(); api.locate() }}>{api.loc === 'asking' ? 'Buscando…' : 'Usar mi ubicación'}</button>
            <button className="btn btn-glass btn-sm" onClick={onSkip}>Elegir a mano</button>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

/** Barra del origen: aeropuerto actual + los más cercanos para cambiar con un toque. */
export function OriginBar({ api, airports, onOpenPicker }: { api: OriginApi; airports: Airport[]; onOpenPicker: () => void }) {
  const [settings, setSettings] = useSettings()
  const o = api.origin
  void airports
  return (
    <div>
      <button className="field" style={{ width: '100%', textAlign: 'left' }} onClick={() => { haptic(); onOpenPicker() }}>
        <MapPin size={20} color="var(--sun)" />
        <div className="grow">
          <div className="lbl">Origen {api.manual ? '· elegido a mano' : api.near.length ? '· más cercano' : ''}</div>
          <div className="val ellipsis">{o ? <>{o.city} <span className="muted" style={{ fontWeight: 600 }}>· {o.iata}</span></> : 'Elige aeropuerto'}</div>
        </div>
        <span className="tag tag-info">Cambiar</span>
      </button>
      {api.near.length > 0 && (
        <div className="chips" style={{ marginTop: 10 }}>
          {api.near.map((n, i) => (
            <motion.button key={n.airport.iata} className={`chip ${o?.iata === n.airport.iata ? 'on' : ''}`} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}
              onClick={() => { haptic(); api.pick(n.airport.iata) }}>
              <b>{n.airport.iata}</b> · {n.airport.city} · <span className="muted num">{Math.round(n.km)} km</span>
            </motion.button>
          ))}
        </div>
      )}
      <button className="row small" style={{ marginTop: 8, padding: '4px 2px', textAlign: 'left', width: '100%', color: settings.multiOrigin ? 'var(--deal)' : 'var(--muted)' }}
        onClick={() => { haptic(); setSettings({ multiOrigin: !settings.multiOrigin }) }}>
        <span className={`toggle ${settings.multiOrigin ? 'on' : ''}`} style={{ transform: 'scale(.72)', transformOrigin: 'left center', marginRight: -12 }}><i /></span>
        <span className="grow">Buscar desde todos los aeropuertos a menos de {settings.radiusKm} km{settings.multiOrigin && api.origins.length > 1 ? ` (${api.origins.map((a) => a.iata).join(', ')})` : ''}</span>
      </button>
    </div>
  )
}

/** Selector de aeropuerto: buscador con autocompletado o mapa con pines. */
export function AirportPicker({ open, onClose, airports, onPick, title, api, selected }: {
  open: boolean; onClose: () => void; airports: Airport[]; onPick: (a: Airport) => void; title: string; api?: OriginApi; selected?: string
}) {
  const [q, setQ] = useState('')
  const [mode, setMode] = useState<'list' | 'map'>('list')
  const results = useMemo(() => searchAirports(airports, q, 14), [airports, q])
  const [settings] = useSettings()
  const pick = (a: Airport) => { haptic('success'); onPick(a); setQ(''); onClose() }
  const center = settings.lastLocation ? { lat: settings.lastLocation.lat, lon: settings.lastLocation.lon } : null
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="col">
        <Seg id="picker" value={mode} onChange={setMode} options={[{ v: 'list', label: <span className="row" style={{ justifyContent: 'center', gap: 6 }}><List size={15} />Buscar</span> }, { v: 'map', label: <span className="row" style={{ justifyContent: 'center', gap: 6 }}><MapIcon size={15} />Mapa</span> }]} />
        {api && (
          <button className="btn btn-glass btn-block" onClick={() => { haptic(); api.useLocation(); onClose() }}>
            <LocateFixed size={18} /> Usar mi ubicación
          </button>
        )}
        {api?.loc === 'denied' && <div className="small" style={{ color: 'var(--warn)' }}>No hay permiso de ubicación. Actívalo en Ajustes → Safari → Ubicación (o en la app instalada) o elige a mano.</div>}
        <AnimatePresence mode="wait">
          {mode === 'list' ? (
            <motion.div key="list" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} className="col">
              <label className="field">
                <Search size={18} className="muted" />
                <input autoFocus placeholder="Ciudad, aeropuerto o código (SVQ)" value={q} onChange={(e) => setQ(e.target.value)} />
              </label>
              <div className="col" style={{ gap: 6 }}>
                {results.map((a, i) => (
                  <motion.button key={a.iata} className="glass row" style={{ padding: '10px 12px', borderRadius: 14, textAlign: 'left' }} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.02 }} onClick={() => pick(a)}>
                    <span className="tag tag-violet" style={{ fontSize: 13, minWidth: 44, justifyContent: 'center' }}>{a.iata}</span>
                    <div className="grow">
                      <div className="bold ellipsis">{a.city || a.name}{a.iata === selected ? ' ✓' : ''}</div>
                      <div className="small muted ellipsis">{a.name} · {countryName(a.country)}</div>
                    </div>
                  </motion.button>
                ))}
                {q && !results.length && <div className="muted small" style={{ padding: 10 }}>No encuentro ese aeropuerto. Prueba con la ciudad o el código IATA.</div>}
                {!q && <div className="muted small" style={{ padding: '4px 4px' }}>Escribe para buscar entre {airports.length.toLocaleString('es-ES')} aeropuertos con vuelos comerciales.</div>}
              </div>
            </motion.div>
          ) : (
            <motion.div key="map" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}>
              <AirportMap airports={airports} center={center} selected={selected} onPick={pick} />
              <div className="tiny faint" style={{ marginTop: 6 }}>Toca un pin para elegirlo. Rosa = aeropuerto grande, naranja = mediano.</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Sheet>
  )
}
