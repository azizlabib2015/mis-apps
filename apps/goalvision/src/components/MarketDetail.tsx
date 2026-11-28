import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { Check, Gavel, History, X } from 'lucide-react';
import type { Analysis } from '../api';
import { fairOdd, pct, type Markets } from '../lib/model';
import { marketEvidence, type EvRow, type Tally } from '../lib/evidence';
import type { RefStats } from '../lib/extra';
import { Crest, Ring, fmtDate } from './ui';

export type MarketPick = { id: string; label: string; group?: string; p: number; odd?: number | null };

const tone = (t: Tally | null) => (!t || !t.n ? '' : t.hits / t.n >= 0.65 ? 'good' : t.hits / t.n <= 0.35 ? 'bad' : 'mid');
function Hit({ hit }: { hit: boolean | null }) {
  if (hit == null) return <span className="hit hit-na">—</span>;
  return hit ? <span className="hit hit-y"><Check size={12} /></span> : <span className="hit hit-n"><X size={12} /></span>;
}
function TallyBox({ title, t, sub }: { title: string; t: Tally | null; sub?: string }) {
  if (!t || !t.n) return null;
  return (
    <div className={`tally ${tone(t)}`}>
      <small>{title}</small>
      <b>{t.hits}/{t.n}</b>
      <em>{Math.round((t.hits / t.n) * 100)}%{sub ? ` · ${sub}` : ''}</em>
      <div className="tally-bar"><i style={{ width: `${(t.hits / t.n) * 100}%` }} /></div>
    </div>
  );
}

function TeamRows({ title, rows, team }: { title: string; rows: EvRow[]; team: Analysis['home']['team'] }) {
  return (
    <div className="ev-col">
      <h4><Crest team={team} size={20} />{title}</h4>
      {rows.length === 0 && <small className="muted">Sin partidos recientes.</small>}
      {rows.map(({ r, hit, value }) => {
        const opp = r.isHome ? r.fixture.away : r.fixture.home;
        return (
          <div key={String(r.fixture.id)} className={`ev-row ${hit === true ? 'y' : hit === false ? 'n' : ''}`}>
            <span className="ev-date">{fmtDate(r.fixture.date)}</span>
            <span className="ev-opp"><em>{r.isHome ? 'vs' : '@'}</em><Crest team={opp} size={16} />{opp.name}</span>
            <span className="ev-val">{value ?? 'sin datos'}</span>
            <Hit hit={hit} />
          </div>
        );
      })}
    </div>
  );
}

/** Ventana con el detalle estadístico de una opción de apuesta. */
export function MarketDetail({ pick, a, mk, rs, onClose }: { pick: MarketPick; a: Analysis; mk: Markets; rs?: RefStats | null; onClose: () => void }) {
  const ev = marketEvidence(pick.id, a, mk, rs);
  const H = a.home.team.name, A = a.away.team.name;
  const evPct = pick.odd && pick.odd > 1 ? pick.p * pick.odd - 1 : null;
  return createPortal(
    <div className="modal-bg" onClick={onClose}>
      <motion.div className="modal md-modal" onClick={(e) => e.stopPropagation()} initial={{ opacity: 0, y: 20, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}>
        <button className="modal-x" onClick={onClose}><X size={18} /></button>
        <div className="md-head">
          <Ring value={pick.p} size={76} color={pick.p > 0.65 ? 'var(--lime)' : pick.p > 0.5 ? 'var(--cyan)' : 'var(--amber)'} />
          <div>
            <small className="muted">{pick.group || 'Mercado'} · {H} - {A}</small>
            <h3>{pick.label}</h3>
            <div className="md-odds">
              <span>Cuota justa <b>{fairOdd(pick.p)}</b></span>
              {pick.odd && <span>Cuota casa <b>{pick.odd.toFixed(2)}</b></span>}
              {evPct != null && <span className={evPct > 0 ? 'pos' : 'neg'}>Valor <b>{evPct > 0 ? '+' : ''}{(evPct * 100).toFixed(1)}%</b></span>}
            </div>
          </div>
        </div>
        {!ev ? <p className="muted">No hay detalle estadístico para este mercado.</p> : (
          <>
            {ev.spec.expected && <p className="md-exp">{ev.spec.expected}{ev.spec.kind === 'cards' && mk.refCardsF && Math.abs(mk.refCardsF - 1) > 0.02 && <> · ajustado por el árbitro ×{mk.refCardsF.toFixed(2)}</>}</p>}
            <div className="tallies">
              <TallyBox title={`${H} · últimos ${ev.home.recent.n}`} t={ev.home.recent} sub={ev.spec.home.label.split(': ')[1]} />
              <TallyBox title={`${A} · últimos ${ev.away.recent.n}`} t={ev.away.recent} sub={ev.spec.away.label.split(': ')[1]} />
              <TallyBox title={`${H} · temporada en casa`} t={ev.home.venue} />
              <TallyBox title={`${A} · temporada fuera`} t={ev.away.venue} />
              <TallyBox title={`${H} · toda la temporada`} t={ev.home.season} />
              <TallyBox title={`${A} · toda la temporada`} t={ev.away.season} />
              {ev.h2h && <TallyBox title="Enfrentamientos directos" t={ev.h2h.tally} />}
              {ev.ref && <TallyBox title={`Árbitro · ${rs?.name}`} t={ev.ref.tally} />}
            </div>
            <div className="ev-cols">
              <TeamRows title={ev.spec.home.label} rows={ev.home.rows} team={a.home.team} />
              <TeamRows title={ev.spec.away.label} rows={ev.away.rows} team={a.away.team} />
            </div>
            {ev.h2h && ev.h2h.rows.length > 0 && (
              <div className="ev-col">
                <h4><History size={15} />Enfrentamientos directos</h4>
                {ev.h2h.rows.map(({ f, hit }) => (
                  <div key={String(f.id)} className={`ev-row ${hit === true ? 'y' : hit === false ? 'n' : ''}`}>
                    <span className="ev-date">{fmtDate(f.date)}</span>
                    <span className="ev-opp">{f.home.name} - {f.away.name}</span>
                    <span className="ev-val">{f.goals.home}-{f.goals.away}{ev.spec.kind === 'corners' && f.extra?.corners != null ? ` · ${f.extra.corners} córners` : ''}{ev.spec.kind === 'cards' && f.extra?.cards != null ? ` · ${f.extra.cards} tarjetas` : ''}</span>
                    <Hit hit={hit} />
                  </div>
                ))}
              </div>
            )}
            {ev.ref && (
              <div className="ev-col">
                <h4><Gavel size={15} />Partidos del árbitro {rs?.name}</h4>
                {ev.ref.rows.slice(0, 12).map(({ r, hit, value }) => (
                  <div key={r.id} className={`ev-row ${hit === true ? 'y' : hit === false ? 'n' : ''}`}>
                    <span className="ev-date">{fmtDate(r.date)}</span>
                    <span className="ev-opp">{r.home} - {r.away}</span>
                    <span className="ev-val">{value ?? 'sin datos'}</span>
                    <Hit hit={hit} />
                  </div>
                ))}
              </div>
            )}
            <p className="muted md-note">La marca verde indica que la apuesta se habría cumplido en ese partido. Cuantas más marcas verdes en partidos recientes, temporada y H2H, más respaldada está la probabilidad del modelo ({pct(pick.p, 1)}).</p>
          </>
        )}
      </motion.div>
    </div>, document.body,
  );
}
