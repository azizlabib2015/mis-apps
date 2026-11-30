import { AnimatePresence, motion } from 'framer-motion'
import { useState } from 'react'
import { Bell, RefreshCw, Trash2 } from 'lucide-react'
import type { SavedSearch, SearchQuery } from '../lib/types'
import { useSaved } from '../lib/store'
import { checkPrices, removeSaved } from '../lib/favorites'
import { fmtDateShort, money } from '../lib/format'
import { haptic } from '../lib/fx'
import { Empty, spring, useToast } from '../components/ui'

export function FavoritesPage({ onOpen }: { onOpen: (q: SearchQuery, title: string) => void }) {
  const saved = useSaved()
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported')

  const refresh = async () => {
    haptic(); setBusy(true)
    const d = await checkPrices(true)
    setBusy(false)
    toast(d.length ? `📉 Han bajado ${d.length} búsqueda${d.length > 1 ? 's' : ''}` : 'Precios al día: sin bajadas por ahora', d.length ? 'ok' : 'info')
  }

  const askNotif = async () => {
    try { const p = await Notification.requestPermission(); setPerm(p) } catch { setPerm('unsupported') }
  }

  return (
    <div>
      <motion.h1 className="page-title" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>Favoritos <span className="grad-text">y alertas</span></motion.h1>
      <p className="page-sub">Guarda búsquedas con ♥ y te aviso cuando baje el precio.</p>

      {saved.length > 0 && (
        <div className="row" style={{ marginBottom: 12 }}>
          <button className="btn btn-glass btn-sm" onClick={refresh} disabled={busy}><RefreshCw size={16} className={busy ? 'spin' : ''} /> Comprobar precios</button>
          {perm === 'default' && <button className="btn btn-glass btn-sm" onClick={askNotif}><Bell size={16} /> Activar avisos</button>}
        </div>
      )}
      {perm === 'unsupported' && saved.length > 0 && <div className="tiny faint" style={{ margin: '-4px 4px 10px' }}>En iPhone, los avisos solo funcionan con la app añadida a la pantalla de inicio. Si no, te lo marco aquí al abrir.</div>}

      {!saved.length && <Empty emoji="💘" title="Aún no hay favoritos" text="En cualquier resultado, pulsa el corazón para guardar la búsqueda y seguir su precio." />}
      <div className="list-gap">
        <AnimatePresence>
          {saved.map((s, i) => <SavedCard key={s.id} s={s} i={i} onOpen={() => onOpen(s.query, s.label)} />)}
        </AnimatePresence>
      </div>
    </div>
  )
}

function SavedCard({ s, i, onOpen }: { s: SavedSearch; i: number; onOpen: () => void }) {
  const h = s.history
  const prices = h.map((x) => x.price)
  const min = Math.min(...prices); const max = Math.max(...prices)
  const pts = h.map((x, k) => `${h.length === 1 ? 50 : (k / (h.length - 1)) * 100},${max === min ? 20 : 36 - ((x.price - min) / (max - min)) * 32}`).join(' ')
  return (
    <motion.div layout className={`glass card ${s.dropped ? 'glow' : ''}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -80 }} transition={{ ...spring, delay: i * 0.04 }}
      onClick={() => { haptic(); onOpen() }} style={{ cursor: 'pointer' }}>
      <div className="row between">
        <div className="grow">
          <div className="bold ellipsis" style={{ fontSize: 17 }}>{s.label}</div>
          <div className="small muted">{fmtDateShort(s.query.departFrom)} – {fmtDateShort(s.query.departTo)} · {s.query.oneWay ? 'solo ida' : `${s.query.nightsMin}-${s.query.nightsMax} noches`}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className={`price num ${s.dropped ? 'deal' : ''}`} style={{ fontSize: 22 }}>{s.lastPrice != null ? money(s.lastPrice) : '—'}</div>
          {s.dropped && <span className="tag tag-deal">📉 −{s.dropped} €</span>}
        </div>
      </div>
      {h.length > 1 && (
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" style={{ width: '100%', height: 44, marginTop: 8 }}>
          <defs><linearGradient id={`sg${s.id}`} x1="0" x2="1"><stop offset="0" stopColor="#ff8a4c" /><stop offset="1" stopColor="#7b5cff" /></linearGradient></defs>
          <motion.polyline points={pts} fill="none" stroke={`url(#sg${s.id})`} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2 }} />
        </svg>
      )}
      <div className="row between" style={{ marginTop: 6 }}>
        <span className="tiny faint">{h.length} comprobaciones · mín. {prices.length ? money(min) : '—'}</span>
        <button className="icon-btn" style={{ width: 34, height: 34 }} onClick={(e) => { e.stopPropagation(); haptic(); removeSaved(s.id) }} aria-label="Borrar"><Trash2 size={15} /></button>
      </div>
    </motion.div>
  )
}
