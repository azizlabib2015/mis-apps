import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { Dices, Sparkles, X } from 'lucide-react'
import type { Airport, Flight, SearchQuery } from '../lib/types'
import type { OriginApi } from '../lib/origin'
import { filtersToQuery, phraseToFilters, surpriseIdeas, type AiFilters, type SurpriseIdea } from '../lib/ai'
import { getProvider, pool } from '../lib/providers'
import { addDays, fmtDateShort, fmtDay, money, today } from '../lib/format'
import { getAirport } from '../lib/airports'
import { useSettings } from '../lib/store'
import { haptic } from '../lib/fx'
import { SlotMachine, type ReelItem } from '../components/SlotMachine'
import { Confetti } from '../components/Confetti'
import { Price } from '../components/Price'
import { spring, useToast } from '../components/ui'

const EXAMPLES = [
  'Algo caliente en febrero, menos de 80 € ida y vuelta',
  'Finde largo en una capital europea con buena comida',
  'Lo más barato posible a cualquier sitio de Italia en marzo',
  'Una semana de playa en abril, solo directos, 2 personas',
  'Escapada a la nieve el mes que viene',
]

type Pick = { idea: SurpriseIdea; flight: Flight }

export function AIPage({ origin, airports, onSearch }: { origin: OriginApi; airports: Airport[]; onSearch: (q: SearchQuery, title?: string) => void }) {
  const [settings] = useSettings()
  const [text, setText] = useState('')
  const [ph, setPh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [filters, setFilters] = useState<AiFilters | null>(null)
  const [via, setVia] = useState<'gemini' | 'local' | null>(null)
  const toast = useToast()

  // Sorpréndeme
  const [reel, setReel] = useState<ReelItem[]>([])
  const [spinning, setSpinning] = useState(false)
  const [target, setTarget] = useState<ReelItem | null>(null)
  const [picks, setPicks] = useState<Pick[] | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [boom, setBoom] = useState(0)
  const reelRef = useRef<HTMLDivElement>(null)
  useEffect(() => { if (spinning) setTimeout(() => reelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150) }, [spinning])

  useEffect(() => { const t = setInterval(() => setPh((p) => (p + 1) % EXAMPLES.length), 3200); return () => clearInterval(t) }, [])

  const interpret = async (t = text) => {
    if (!t.trim()) { toast('Escribe qué te apetece o pulsa Sorpréndeme 🎲'); return }
    haptic(); setBusy(true); setFilters(null)
    const r = await phraseToFilters(t, { origin: origin.origin, airports })
    setBusy(false); setFilters(r.filters); setVia(r.via)
    if (r.warning) toast(r.warning, 'warn')
  }

  const surprise = async () => {
    if (!origin.origin) return
    haptic(); setPicks(null); setRevealed(false); setTarget(null)
    const placeholder = ['🏝️ Malta', '🍕 Nápoles', '🏰 Cracovia', '🍷 Oporto', '🕌 Marrakech', '♨️ Budapest'].map((s) => ({ emoji: s.split(' ')[0], label: s.split(' ').slice(1).join(' ') }))
    setReel(placeholder); setSpinning(true)
    const { ideas, warning } = await surpriseIdeas(text, { origin: origin.origin, budget: settings.budget, airports })
    if (warning) toast(warning, 'warn')
    const items = ideas.map((i) => ({ emoji: i.emoji, label: i.city }))
    setReel(items)
    const provider = await getProvider(settings.demo)
    const from = addDays(today(), 7); const to = addDays(today(), 60)
    const res = await pool(ideas, 4, async (idea) => {
      const list = await provider.searchCheapest({ origins: [origin.origin!.iata], destinations: [idea.iata], departFrom: from, departTo: to, oneWay: false, nightsMin: 2, nightsMax: 6, maxPrice: 0, directOnly: false, passengers: 1 })
      return list[0] ? { idea, flight: list[0] } : null
    })
    const found = res.filter((r): r is PromiseFulfilledResult<Pick | null> => r.status === 'fulfilled').map((r) => r.value).filter((x): x is Pick => !!x)
    const withinBudget = found.filter((p) => !settings.budget || p.flight.price <= settings.budget)
    const top = (withinBudget.length >= 3 ? withinBudget : found).sort((a, b) => a.flight.price - b.flight.price).slice(0, 3)
    if (!top.length) { setSpinning(false); toast('No encontré chollos sorpresa ahora mismo. Prueba otra vez.', 'warn'); return }
    setPicks(top)
    setTarget({ emoji: top[0].idea.emoji, label: top[0].idea.city })
  }

  const chips = filters ? chipList(filters, origin.origin) : []
  const removeChip = (k: string) => {
    if (!filters) return
    haptic()
    if (k === 'price') setFilters({ ...filters, maxPrice: 0 })
    if (k === 'direct') setFilters({ ...filters, directOnly: false })
    if (k === 'dest') setFilters({ ...filters, destinations: [], destinationLabel: 'Cualquier destino' })
  }

  return (
    <div>
      <Confetti fire={boom} />
      <motion.h1 className="page-title" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>Dímelo <span className="grad-text">con palabras</span> ✨</motion.h1>
      <p className="page-sub">Escribe lo que te apetece y la IA pone los filtros por ti.</p>

      <div className="glass card glow">
        <div style={{ position: 'relative' }}>
          <textarea className="textarea" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); interpret() } }} />
          {!text && (
            <AnimatePresence mode="wait">
              <motion.div key={ph} className="textarea" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', color: 'var(--faint)' }}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>“{EXAMPLES[ph]}”</motion.div>
            </AnimatePresence>
          )}
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <motion.button className="btn btn-primary grow" whileTap={{ scale: .97 }} onClick={() => interpret()} disabled={busy}>
            <Sparkles size={18} /> {busy ? 'Pensando…' : 'Buscar con IA'}
          </motion.button>
          <motion.button className="btn btn-glass" whileTap={{ scale: .95, rotate: -8 }} onClick={surprise} disabled={spinning && !target}><Dices size={20} /> Sorpréndeme</motion.button>
        </div>
      </div>

      {!filters && !busy && !reel.length && (
        <div className="chips" style={{ marginTop: 12 }}>
          {EXAMPLES.slice(0, 4).map((e) => <button key={e} className="chip" onClick={() => { setText(e); interpret(e) }}>{e}</button>)}
        </div>
      )}

      <AnimatePresence>
        {busy && (
          <motion.div className="glass card shimmer" style={{ marginTop: 12 }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="thinking bold">La IA está leyendo tu frase…</div>
            <div className="chips" style={{ marginTop: 10 }}>{[80, 110, 70, 95].map((w, i) => <div key={i} className="skel" style={{ width: w, height: 34, borderRadius: 99, flex: 'none' }} />)}</div>
          </motion.div>
        )}
        {filters && !busy && (
          <motion.div className="glass card" style={{ marginTop: 12 }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="row between">
              <div className="bold">Esto he entendido</div>
              <span className="tag tag-violet">{via === 'gemini' ? '✨ Gemini' : '⚙️ intérprete local'}</span>
            </div>
            <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
              {chips.map((c, i) => (
                <motion.span key={c.k + c.t} className="chip on" initial={{ opacity: 0, scale: .6, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ ...spring, delay: i * 0.12 }}>
                  {c.t}{c.removable && <button className="x" onClick={() => removeChip(c.k)} aria-label="Quitar"><X size={14} /></button>}
                </motion.span>
              ))}
            </div>
            <motion.button className="btn btn-primary btn-block" style={{ marginTop: 14 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: chips.length * 0.12 }}
              onClick={() => { haptic(); onSearch(filtersToQuery(filters, origin.origins.map((a) => a.iata)), filters.summary || undefined) }}>Ver vuelos ✈️</motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {reel.length > 0 && (
          <motion.div ref={reelRef} style={{ marginTop: 16, scrollMarginTop: 20 }} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="section-label">🎲 Sorpréndeme desde {origin.origin?.city}</div>
            <SlotMachine items={reel} spinning={spinning} target={target} onDone={() => { setRevealed(true); setSpinning(false); setBoom((b) => b + 1) }} />
            <AnimatePresence>
              {revealed && picks && (
                <motion.div className="list-gap" style={{ marginTop: 12 }} initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.12 } } }}>
                  {picks.map((p, i) => {
                    const a = getAirport(p.idea.iata)
                    return (
                      <motion.button key={p.idea.iata} className={`glass card ${i === 0 ? 'glow' : ''}`} style={{ width: '100%', textAlign: 'left', display: 'block' }}
                        variants={{ hidden: { opacity: 0, y: 20, scale: .95 }, show: { opacity: 1, y: 0, scale: 1, transition: spring } }} whileTap={{ scale: .98 }}
                        onClick={() => { haptic(); onSearch({ origins: [origin.origin!.iata], destinations: [p.idea.iata], destinationLabel: p.idea.city, departFrom: addDays(today(), 7), departTo: addDays(today(), 60), oneWay: false, nightsMin: 2, nightsMax: 6, maxPrice: 0, directOnly: false, passengers: settings.passengers }) }}>
                        <div className="row">
                          <div style={{ fontSize: 38 }}>{p.idea.emoji}</div>
                          <div className="grow">
                            <div className="row" style={{ gap: 6 }}><span className="bold" style={{ fontSize: 18 }}>{p.idea.city}</span>{i === 0 && <span className="tag tag-deal">🏆 El mejor</span>}</div>
                            <div className="small muted">{p.idea.country}{a ? ` · ${a.iata}` : ''} · {fmtDay(p.flight.departAt)}{p.flight.returnAt ? ` → ${fmtDay(p.flight.returnAt)}` : ''}</div>
                          </div>
                          <Price value={p.flight.price} deal={i === 0} size={24} />
                        </div>
                        <p className="small" style={{ margin: '8px 0 0' }}>{p.idea.why}</p>
                      </motion.button>
                    )
                  })}
                  <div className="tiny faint">Precio más barato ida y vuelta por persona en los próximos 2 meses{settings.budget ? `, con tu presupuesto de ${money(settings.budget)}` : ''}. Toca para ver todas las fechas.</div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function chipList(f: AiFilters, origin: Airport | null) {
  const o = f.origin ? getAirport(f.origin)?.city || f.origin : origin?.city
  const out: { k: string; t: string; removable?: boolean }[] = []
  out.push({ k: 'origin', t: `🛫 ${o}` })
  out.push({ k: 'dest', t: `📍 ${f.destinations.length ? f.destinationLabel : 'Cualquier destino'}${f.destinations.length > 1 ? ` (${f.destinations.slice(0, 4).join(', ')}${f.destinations.length > 4 ? '…' : ''})` : ''}`, removable: f.destinations.length > 0 })
  out.push({ k: 'dates', t: `📅 ${fmtDateShort(f.departFrom)} – ${fmtDateShort(f.departTo)}` })
  out.push({ k: 'trip', t: f.oneWay ? '➡️ Solo ida' : `🔁 ${f.nightsMin === f.nightsMax ? f.nightsMin : `${f.nightsMin}-${f.nightsMax}`} noches` })
  if (f.maxPrice) out.push({ k: 'price', t: `💶 Máx. ${f.maxPrice} €`, removable: true })
  if (f.directOnly) out.push({ k: 'direct', t: '⚡ Directos', removable: true })
  if (f.passengers > 1) out.push({ k: 'pax', t: `👥 ${f.passengers} personas` })
  return out
}
