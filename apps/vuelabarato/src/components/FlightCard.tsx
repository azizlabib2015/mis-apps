import { motion } from 'framer-motion'
import { useMemo, useState } from 'react'
import { ExternalLink, Heart, Plane, Route as RouteIcon } from 'lucide-react'
import type { Flight } from '../lib/types'
import { airlineLogo, airlineName, countryName, duration, fmtDay, fmtTime } from '../lib/format'
import { getAirport } from '../lib/airports'
import { googleFlightsUrl } from '../lib/providers'
import { Price } from './Price'
import { Sheet, stagger } from './ui'
import { RouteMap } from './MapView'
import { haptic } from '../lib/fx'

const stops = (n: number) => (n === 0 ? 'Directo' : n === 1 ? '1 escala' : `${n} escalas`)

export function FlightCard({ f, deal, passengers, onOpen, showDest, dateBadge }: { f: Flight; deal: boolean; passengers: number; onOpen: () => void; showDest?: boolean; dateBadge?: { text: string; exact: boolean } }) {
  const [logoOk, setLogoOk] = useState(true)
  const dest = getAirport(f.destination)
  return (
    <motion.div variants={stagger.item} layout className="glass flight" whileTap={{ scale: 0.985 }} onClick={() => { haptic(); onOpen() }}>
      {showDest && dest && (
        <div className="row between" style={{ marginBottom: 8 }}>
          <div className="bold ellipsis" style={{ fontSize: 17 }}>{dest.city} <span className="muted small">· {countryName(dest.country)}</span></div>
        </div>
      )}
      <div className="row">
        {logoOk ? <img className="logo" src={airlineLogo(f.airline)} alt="" onError={() => setLogoOk(false)} /> : <div className="logo" style={{ display: 'grid', placeItems: 'center', color: '#333' }}><Plane size={16} /></div>}
        <div className="grow">
          <div className="row" style={{ gap: 0 }}>
            <span className="times num">{fmtTime(f.departAt)}</span>
            <span className="route-line" />
            <span className="muted bold small">{f.origin} → {f.destination}</span>
          </div>
          <div className="small muted ellipsis" style={{ marginTop: 2 }}>
            {fmtDay(f.departAt)}{f.returnAt ? ` → ${fmtDay(f.returnAt)}` : ' · solo ida'} · {airlineName(f.airline)}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <Price value={f.price * passengers} deal={deal} size={24} />
          <div className="tiny muted">{passengers > 1 ? `${passengers} pers.` : f.returnAt ? 'ida y vuelta' : 'por persona'}</div>
        </div>
      </div>
      <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
        {dateBadge && <span className={`tag ${dateBadge.exact ? 'tag-deal' : 'tag-violet'}`}>{dateBadge.text}</span>}
        {deal && <motion.span className="tag tag-deal" animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 1.6, repeat: Infinity }}>🔥 Chollo</motion.span>}
        <span className={`tag ${f.transfers === 0 ? 'tag-info' : 'tag-warn'}`}>{stops(f.transfers)}</span>
        {f.split && <span className="tag tag-violet">ida + vuelta por separado</span>}
        {f.durationTo > 0 && <span className="tag tag-violet">{duration(f.durationTo)}</span>}
        {f.source === 'mock' && <span className="tag" style={{ background: 'var(--glass-strong)', color: 'var(--muted)' }}>demo</span>}
      </div>
    </motion.div>
  )
}

export function FlightDetail({ f, open, onClose, passengers, saved, onSave, onRoute }: { f: Flight | null; open: boolean; onClose: () => void; passengers: number; saved?: boolean; onSave?: () => void; onRoute?: (dest: string) => void }) {
  const o = f ? getAirport(f.origin) : undefined
  const d = f ? getAirport(f.destination) : undefined
  const pins = useMemo(() => (o && d ? [{ lat: o.lat, lon: o.lon, label: o.iata, color: '#ff8a4c' }, { lat: d.lat, lon: d.lon, label: d.iata, color: '#7b5cff' }] : []), [o, d])
  const arcs = useMemo(() => (o && d ? [{ from: o, to: d, kind: 'flight' as const }] : []), [o, d])
  if (!f) return <Sheet open={false} onClose={onClose}>{null}</Sheet>
  return (
    <Sheet open={open} onClose={onClose} title={<span>{o?.city || f.origin} → {d?.city || f.destination}</span>}
      right={onSave && <button className="icon-btn" onClick={() => { haptic('success'); onSave() }} aria-label="Guardar"><Heart size={18} fill={saved ? 'var(--rose)' : 'none'} color={saved ? 'var(--rose)' : 'currentColor'} /></button>}>
      <div className="col">
        {open && <RouteMap pins={pins} arcs={arcs} />}
        <div className="glass card">
          <div className="row between">
            <div>
              <div className="small muted">{airlineName(f.airline)} {f.flightNumber && `· ${f.airline}${f.flightNumber}`}</div>
              <div style={{ fontSize: 13 }} className="muted">{f.source === 'mock' ? 'Datos de demostración' : 'Precio visto en las últimas 48 h (caché de Aviasales)'}</div>
            </div>
            <Price value={f.price * passengers} size={30} />
          </div>
          <div className="divider" />
          <Leg label="Ida" iso={f.departAt} from={f.origin} to={f.destination} min={f.durationTo} transfers={f.transfers} />
          {f.returnAt && <><div className="divider" /><Leg label="Vuelta" iso={f.returnAt} from={f.destination} to={f.origin} min={f.durationBack || 0} transfers={f.returnTransfers ?? 0} /></>}
        </div>
        {f.split ? (
          <>
            <p className="small muted" style={{ margin: 0 }}>💡 Sale más barato (o solo hay datos) comprando la ida y la vuelta como 2 billetes separados. El precio de arriba es la suma.</p>
            <a className="btn btn-primary btn-block" href={f.link} target="_blank" rel="noreferrer"><ExternalLink size={18} /> Reservar la ida</a>
            <a className="btn btn-primary btn-block" href={f.returnLink} target="_blank" rel="noreferrer"><ExternalLink size={18} /> Reservar la vuelta</a>
          </>
        ) : (
          <a className="btn btn-primary btn-block" href={f.source === 'mock' ? googleFlightsUrl(f.origin, f.destination, f.departAt, f.returnAt) : f.link} target="_blank" rel="noreferrer">
            <ExternalLink size={18} /> {f.source === 'mock' ? 'Ver precios reales en Google Flights' : 'Ver y reservar en Aviasales'}
          </a>
        )}
        {f.source !== 'mock' && (
          <a className="btn btn-glass btn-block" href={googleFlightsUrl(f.origin, f.destination, f.departAt, f.returnAt)} target="_blank" rel="noreferrer"><ExternalLink size={18} /> Comparar en Google Flights</a>
        )}
        {onRoute && <button className="btn btn-glass btn-block" onClick={() => { onClose(); onRoute(f.destination) }}><RouteIcon size={18} /> ¿Hay forma más barata de llegar?</button>}
        <p className="tiny faint" style={{ margin: 0 }}>VuelaBarato no vende billetes: el precio final se confirma en la web de reserva.</p>
      </div>
    </Sheet>
  )
}

function Leg({ label, iso, from, to, min, transfers }: { label: string; iso: string; from: string; to: string; min: number; transfers: number }) {
  return (
    <div className="row">
      <div className="grow">
        <div className="tiny faint bold" style={{ textTransform: 'uppercase', letterSpacing: '.06em' }}>{label} · {fmtDay(iso)}</div>
        <div className="bold" style={{ fontSize: 18 }}>{fmtTime(iso)} <span className="muted small">{from} → {to}</span></div>
      </div>
      <div style={{ textAlign: 'right' }} className="small">
        <div className="bold">{duration(min)}</div>
        <div className="muted">{stops(transfers)}</div>
      </div>
    </div>
  )
}
