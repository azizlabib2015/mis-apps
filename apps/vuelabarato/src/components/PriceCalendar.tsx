import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Flight } from '../lib/types'
import { fmtMonth, fromYmd, today, ymd } from '../lib/format'
import type { FlightProvider } from '../lib/providers'

const DOW = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

/** Heatmap mensual de precios: verde = barato, rojo = caro. Se revela en cascada. */
export function PriceCalendar({ provider, origin, destination, oneWay, nights, directOnly, passengers, onPick, initialMonth }: {
  provider: FlightProvider; origin: string; destination: string; oneWay: boolean; nights: number; directOnly: boolean; passengers: number
  onPick: (day: string, f: Flight) => void; initialMonth: string
}) {
  const [month, setMonth] = useState(initialMonth)
  const [data, setData] = useState<Record<string, Flight> | null>(null)
  const [err, setErr] = useState('')
  const [sel, setSel] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setData(null); setErr('')
    provider.priceCalendar(origin, destination, month, { oneWay, nights, directOnly })
      .then((d) => { if (live) setData(d) })
      .catch((e) => { if (live) setErr(e?.message || 'No se pudo cargar el calendario') })
    return () => { live = false }
  }, [provider, origin, destination, month, oneWay, nights, directOnly])

  const first = fromYmd(`${month}-01`)
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const lead = (first.getDay() + 6) % 7
  const prices = useMemo(() => Object.values(data || {}).map((f) => f.price), [data])
  const min = Math.min(...prices); const max = Math.max(...prices)
  const color = (p: number) => {
    const t = max === min ? 0 : (p - min) / (max - min)
    const hue = 150 - t * 145
    return `hsla(${hue}, 85%, 52%, ${0.22 + (1 - t) * 0.25})`
  }
  const shift = (n: number) => { const d = new Date(first); d.setMonth(d.getMonth() + n); setMonth(ymd(d).slice(0, 7)); setSel(null) }
  const canPrev = ymd(new Date(first.getFullYear(), first.getMonth(), 0)) >= today()

  return (
    <div className="glass card">
      <div className="row between" style={{ marginBottom: 12 }}>
        <button className="icon-btn" onClick={() => shift(-1)} disabled={!canPrev} style={{ opacity: canPrev ? 1 : .3 }} aria-label="Mes anterior"><ChevronLeft size={18} /></button>
        <AnimatePresence mode="wait"><motion.div key={month} className="bold" style={{ textTransform: 'capitalize', fontSize: 17 }} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>{fmtMonth(first)}</motion.div></AnimatePresence>
        <button className="icon-btn" onClick={() => shift(1)} aria-label="Mes siguiente"><ChevronRight size={18} /></button>
      </div>
      <div className="cal">
        {DOW.map((d) => <div key={d} className="dow">{d}</div>)}
        {Array.from({ length: lead }, (_, i) => <div key={`e${i}`} className="day empty" />)}
        {Array.from({ length: days }, (_, i) => {
          const day = `${month}-${String(i + 1).padStart(2, '0')}`
          const f = data?.[day]
          const past = day < today()
          if (!data) return <div key={day} className="day skel" />
          return (
            <motion.button key={day} className={`day ${f && !past ? '' : 'none'} ${sel === day ? 'sel' : ''}`} disabled={!f || past}
              initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: (lead + i) * 0.012, type: 'spring', stiffness: 400, damping: 22 }}
              whileTap={{ scale: 0.9 }} style={f && !past ? { background: color(f.price) } : undefined} onClick={() => { if (f) { setSel(day); onPick(day, f) } }}>
              <span className="d">{i + 1}</span>
              {f && !past && <span className="p num">{Math.round(f.price * passengers)}€</span>}
            </motion.button>
          )
        })}
      </div>
      {err && <div className="small" style={{ color: 'var(--warn)', marginTop: 10 }}>{err}</div>}
      {data && !Object.keys(data).length && <div className="small muted" style={{ marginTop: 10 }}>Sin precios este mes. Prueba el siguiente.</div>}
      {data && prices.length > 0 && <div className="row small muted" style={{ marginTop: 10, justifyContent: 'center' }}><span style={{ color: 'var(--deal)' }}>●</span> {Math.round(min * passengers)} € <span style={{ opacity: .4 }}>—</span> <span style={{ color: 'var(--danger)' }}>●</span> {Math.round(max * passengers)} €</div>}
    </div>
  )
}
