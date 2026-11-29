// Guiones tácticos del partido: los 3 escenarios más probables (dominio, partido abierto, batalla táctica)
// con su probabilidad, la cuota del guion (probabilidad conjunta con correlación) y «Cargar guion en combinada».
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clapperboard, Crosshair, Flame, Swords, Zap, Clock } from 'lucide-react';
import type { Analysis, Fixture } from '../../api';
import type { Markets } from '../../lib/model';
import type { Leg } from '../../lib/combo';
import { matchScripts, type MatchScript } from '../../lib/MatchScriptEngine';
import { evPct, quarterKelly } from '../../lib/QuantEngine';
import { setFilters } from '../../lib/filterStore';

const pc = (p: number, d = 0) => `${(p * 100).toFixed(d).replace('.', ',')}%`;
const od = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : '—');
const ICON = { dominio: Crosshair, abierto: Flame, batalla: Swords } as const;

/** Vuelca el guion al constructor: selecciones fijadas, ese partido, sin límite por partido. */
/** Día del partido para el filtro de Combinadas (null = hoy). */
export const dayFilter = (iso: string) => { const d = new Date(iso).toLocaleDateString('sv-SE'), t = new Date().toLocaleDateString('sv-SE'); return d === t ? null : d; };
export function loadScript(s: MatchScript, nav: (to: string) => void, date: string) {
  const fid = s.legs[0].fixtureId;
  setFilters({ fix: s.legs.map((l) => l.id).join('|'), pt: fid, n: String(s.legs.length), pm: 'all', mk: s.types.join(','), nivel: null, cuota: null, jug: null, de: null, a: null, date: dayFilter(date) }, { flash: true });
  nav('/combinadas');
}

export function ScriptCard({ s, date, compact = false }: { s: MatchScript; date: string; compact?: boolean }) {
  const nav = useNavigate();
  const [bk, setBk] = useState('');
  const Icon = ICON[s.id];
  const o = Number(bk.replace(',', '.'));
  const myOdd = o > 1 ? o : s.book;
  const ev = myOdd ? evPct(s.joint, myOdd) : null;
  const kelly = myOdd ? quarterKelly(s.joint, myOdd) : 0;
  return (
    <article className={`gs-card gs-${s.id}`}>
      <header className="gs-h">
        <span className="gs-ic"><Icon size={18} /></span>
        <div><h4>{s.title}</h4><p>{s.blurb}</p></div>
      </header>
      <div className="gs-nums">
        <span><small>Escenario</small><b>{pc(s.p)}</b></span>
        <span className="gs-odd"><small>Cuota del guion</small><b>{od(s.fairOdd)}</b><em>{pc(s.joint, 1)} juntas</em></span>
        {!compact && <span><small>Si fueran independientes</small><b className="muted">{od(1 / s.indep)}</b><em>{s.joint > s.indep ? 'van de la mano' : 'se estorban'}</em></span>}
      </div>
      <ul className="gs-legs">
        {s.legs.map((l) => <li key={l.id}><span>{l.label}</span><em>{pc(l.p)}</em></li>)}
      </ul>
      {s.pendingXI && <p className="gs-xi"><Clock size={13} />Hay jugadores con la alineación sin confirmar.</p>}
      {!compact && (
        <div className="gs-sim">
          <label>Cuota Bet365 del guion<input inputMode="decimal" placeholder={s.book ? s.book.toFixed(2) : 'p. ej. 4,50'} value={bk} onChange={(e) => setBk(e.target.value)} /></label>
          {ev != null && <span><small>Ventaja (EV)</small><b className={ev >= 0 ? 'ok' : 'bad'}>{ev >= 0 ? '+' : ''}{(ev * 100).toFixed(1).replace('.', ',')}%</b></span>}
          {ev != null && <span><small>Stake Kelly ¼</small><b>{kelly > 0 ? `${(kelly * 100).toFixed(1).replace('.', ',')}% banca` : 'no apostar'}</b></span>}
        </div>
      )}
      <button className="gs-load" onClick={() => loadScript(s, nav, date)}><Zap size={16} />Cargar guion en combinada</button>
    </article>
  );
}

export default function MatchScripts({ f, a, mk, legs }: { f: Fixture; a: Analysis; mk: Markets; legs: Leg[] }) {
  const scripts = useMemo(() => { try { return matchScripts(f, a, mk, legs); } catch (e) { console.warn('guiones', e); return []; } }, [f, a, mk, legs]);
  if (mk.live || f.status.finished) return null;
  return (
    <section className="gs">
      <div className="gs-top">
        <h3><Clapperboard size={18} />Guiones tácticos del partido</h3>
        <small className="muted">{mk.basic ? 'Liga sin estadísticas detalladas: guiones sólo con goles y resultado.' : '12.000 partidos simulados con goles, remates, córners, tarjetas y faltas correlacionados.'}</small>
      </div>
      {scripts.length ? <div className="gs-list">{scripts.map((s) => <ScriptCard key={s.id} s={s} date={f.date} />)}</div>
        : <p className="muted">No hay selecciones suficientes para montar guiones en este partido.</p>}
    </section>
  );
}
