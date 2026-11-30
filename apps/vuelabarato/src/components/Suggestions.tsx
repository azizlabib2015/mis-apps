import { AnimatePresence, motion } from 'framer-motion'
import { ChevronRight, Route as RouteIcon } from 'lucide-react'
import type { Suggestion } from '../lib/suggest'
import { money } from '../lib/format'
import { haptic } from '../lib/fx'
import { Price } from './Price'
import { spring } from './ui'

const KIND_LABEL: Record<Suggestion['kind'], string> = {
  fechas: 'Otras fechas', noches: 'Estancia', origen: 'Otro aeropuerto de salida', destino: 'Aeropuerto cercano al destino',
  filtros: 'Filtros', ida: 'Solo ida', 'otros-destinos': 'Otro destino',
}

/**
 * Alternativas cuando no hay vuelos (o hay pocos): otras fechas, aeropuertos cercanos de salida/llegada,
 * filtros más flexibles u otros destinos. Así el usuario nunca se queda sin opciones.
 */
export function Suggestions({ sugs, loading, empty, passengers, onOpen, onRoute }: {
  sugs: Suggestion[] | null; loading: boolean; empty?: boolean; passengers: number; onOpen: (s: Suggestion) => void; onRoute: (dest: string) => void
}) {
  const cheapest = sugs?.length ? Math.min(...sugs.map((s) => s.best.price)) : null
  return (
    <div style={{ marginTop: empty ? 0 : 18 }}>
      {empty ? (
        <motion.div className="glass card glow" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={{ marginBottom: 12 }}>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <motion.div style={{ fontSize: 34 }} animate={{ rotate: [0, -10, 10, 0] }} transition={{ duration: 1.8, repeat: Infinity, repeatDelay: 1 }}>🧭</motion.div>
            <div>
              <div className="bold" style={{ fontSize: 17 }}>No hay vuelos justo así… pero no te dejo tirado</div>
              <div className="small muted" style={{ marginTop: 4 }}>
                {(loading && !sugs?.length) || sugs === null ? 'Estoy probando otras fechas, aeropuertos cercanos y filtros más flexibles…'
                  : sugs.length ? `He encontrado ${sugs.length} alternativas${cheapest != null ? `, desde ${money(cheapest * passengers)}` : ''}. Toca una para verla.`
                  : 'Tampoco hay alternativas cerca. Prueba otras fechas más adelante o usa Ruta Pilla para combinar vuelo y tren.'}
              </div>
            </div>
          </div>
        </motion.div>
      ) : (
        <div className="section-label">💡 Más opciones parecidas</div>
      )}

      <div className="list-gap">
        <AnimatePresence>
          {sugs?.map((s, i) => (
            <motion.div key={s.id} layout className="glass card" style={{ padding: 14, cursor: 'pointer' }}
              initial={{ opacity: 0, y: 14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ ...spring, delay: i * 0.04 }}
              whileTap={{ scale: 0.98 }} onClick={() => { haptic(); onOpen(s) }}>
              <div className="row">
                <div style={{ fontSize: 26, width: 34, textAlign: 'center' }}>{s.icon}</div>
                <div className="grow">
                  <div className="tiny faint bold" style={{ textTransform: 'uppercase', letterSpacing: '.06em' }}>{KIND_LABEL[s.kind]}</div>
                  <div className="bold" style={{ fontSize: 15.5, lineHeight: 1.25 }}>{s.title}</div>
                  <div className="small muted ellipsis">{s.detail}</div>
                  {s.note && <span className="tag tag-warn" style={{ marginTop: 4 }}>{s.note}</span>}
                </div>
                <div style={{ textAlign: 'right' }}>
                  <Price value={s.best.price * passengers} size={21} deal={cheapest != null && s.best.price === cheapest} />
                  <div className="tiny muted">desde</div>
                </div>
                <ChevronRight size={18} className="faint" />
              </div>
              {s.routeHint && (
                <button className="chip" style={{ marginTop: 10, fontSize: 12.5 }} onClick={(e) => { e.stopPropagation(); haptic(); onRoute(s.routeHint!) }}>
                  <RouteIcon size={14} /> Ver la ruta completa con tren/bus (Ruta Pilla)
                </button>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      {loading && (
        <div className="list-gap" style={{ marginTop: 10 }}>
          {(sugs?.length ? [0] : [0, 1, 2]).map((i) => <div key={i} className="skel" style={{ height: 78, borderRadius: 18, opacity: 1 - i * 0.2 }} />)}
        </div>
      )}

    </div>
  )
}
