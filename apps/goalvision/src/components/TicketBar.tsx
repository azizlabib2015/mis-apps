import { useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Layers, Trash2, X } from 'lucide-react';
import { useTicket } from '../lib/ticket';
import { fairOdd, pct } from '../lib/model';

export default function TicketBar() {
  const t = useTicket();
  const [open, setOpen] = useState(false);
  const [stake, setStake] = useState('10');
  if (!t.sel.length) return null;
  const p = t.sel.reduce((a, s) => a * s.p, 1);
  const allOdds = t.sel.every((s) => s.odd && s.odd > 1);
  const odd = allOdds ? t.sel.reduce((a, s) => a * (s.odd as number), 1) : null;
  const ev = odd ? p * odd - 1 : null;
  const sameMatch = new Set(t.sel.map((s) => s.fixtureId)).size < t.sel.length;
  const st = parseFloat(stake.replace(',', '.')) || 0;
  return createPortal(
    <>
      <motion.button className="ticket-fab" onClick={() => setOpen(true)} initial={{ y: 80 }} animate={{ y: 0 }}>
        <Layers size={18} /><span>Combinada</span><b>{t.sel.length}</b><em>{odd ? `@${odd.toFixed(2)}` : `justa ${fairOdd(p)}`}</em>
      </motion.button>
      <AnimatePresence>
        {open && (
          <motion.div className="ticket-bg" onClick={() => setOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.aside className="ticket" onClick={(e) => e.stopPropagation()} initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }}>
              <header><h3><Layers size={18} />Mi combinada <small>{t.sel.length} selecciones</small></h3><button onClick={() => setOpen(false)}><X size={18} /></button></header>
              <div className="tk-list">
                {t.sel.map((s) => (
                  <div className="tk-sel" key={s.key}>
                    <div><small>{s.match}</small><b>{s.market}</b><em>Modelo {pct(s.p)} · justa {fairOdd(s.p)}{s.live ? ' · en vivo' : ''}</em></div>
                    <input inputMode="decimal" placeholder="cuota" value={s.odd ?? ''} onChange={(e) => t.setOdd(s.key, parseFloat(e.target.value.replace(',', '.')) || null)} />
                    <button onClick={() => t.remove(s.key)}><X size={14} /></button>
                  </div>
                ))}
              </div>
              {sameMatch && <div className="tk-warn"><AlertTriangle size={14} />Hay varias selecciones del mismo partido: están relacionadas y la probabilidad real puede diferir (las casas suelen ajustar estas cuotas).</div>}
              <div className="tk-sum">
                <div><small>Probabilidad combinada</small><b>{pct(p, 1)}</b></div>
                <div><small>Cuota justa</small><b>{fairOdd(p)}</b></div>
                <div><small>Cuota total</small><b>{odd ? odd.toFixed(2) : '—'}</b></div>
                <div className={ev == null ? '' : ev > 0 ? 'pos' : 'neg'}><small>EV</small><b>{ev == null ? 'pon cuotas' : `${ev > 0 ? '+' : ''}${(ev * 100).toFixed(1)}%`}</b></div>
              </div>
              <label className="tk-stake"><span>Importe</span><input inputMode="decimal" value={stake} onChange={(e) => setStake(e.target.value)} /><span>€ → posible ganancia <b>{odd ? (st * odd).toFixed(2) : '—'} €</b></span></label>
              <button className="btn-ghost" onClick={() => { t.clear(); setOpen(false); }}><Trash2 size={14} /> Vaciar</button>
              <p className="small muted">Estimación estadística, no garantía. Juega solo lo que puedas permitirte perder.</p>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>, document.body);
}
