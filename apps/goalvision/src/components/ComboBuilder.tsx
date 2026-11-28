import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Minus, Plus, RefreshCw, Shuffle, X } from 'lucide-react';
import type { Fixture } from '../api';
import { LEVELS, MARKET_TYPES, buildCombo, comboProb, type Leg, type Level, type MarketType } from '../lib/combo';
import { Empty, Skeleton, fmtTime } from './ui';

const DEFAULT_TYPES: MarketType[] = ['resultado', 'goles', 'corners', 'tarjetas', 'puerta'];
const pc = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`;
const odd = (p: number) => (p > 0 ? (1 / p).toFixed(2) : '—');

type Props = {
  sp: URLSearchParams; set: (k: string, v: string | null) => void;
  fixtures: Fixture[] | null; err: string | null; candidates: Fixture[]; scoped: Fixture[]; legs: Leg[]; done: number;
};

/** Generador de combinadas: tipos de mercado, número de selecciones, nivel de riesgo y partido o franja. */
export default function ComboBuilder({ sp, set, fixtures, err, candidates, scoped, legs, done }: Props) {
  const types = (sp.get('mk') ? sp.get('mk')!.split(',') : DEFAULT_TYPES).filter((t) => MARKET_TYPES.some((m) => m.id === t)) as MarketType[];
  const n = Math.max(1, Math.min(10, Number(sp.get('n') || 4)));
  const level = (LEVELS.some((l) => l.id === sp.get('nivel')) ? sp.get('nivel') : 'equilibrada') as Level;
  const matchSel = sp.get('pt') || '';
  const perMatch = matchSel ? 10 : Math.max(1, Number(sp.get('pm') || 1));
  const [exclude, setExclude] = useState<Set<string>>(new Set());
  const [seed, setSeed] = useState(1);
  const [copied, setCopied] = useState(false);

  const byId = useMemo(() => new Map((fixtures || []).map((f) => [String(f.id), f])), [fixtures]);
  const combo = useMemo(() => (types.length ? buildCombo(legs, { types, n, level, perMatch, exclude, seed }) : []), [legs, types.join(','), n, level, perMatch, exclude, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = comboProb(combo);
  const pending = scoped.length - done;
  const sameMatch = new Set(combo.map((l) => l.fixtureId)).size < combo.length;

  const toggleType = (t: MarketType) => { const next = types.includes(t) ? types.filter((x) => x !== t) : [...types, t]; set('mk', next.join(',') || 'resultado'); setExclude(new Set()); };
  const copy = async () => {
    const txt = combo.map((l) => { const f = byId.get(l.fixtureId); return `${f ? `${fmtTime(f.date)} ${f.home.name} - ${f.away.name}` : ''}: ${l.label} (${pc(l.p)})`; }).join('\n') + `\nTotal: ${pc(total, 1)} · cuota justa ${odd(total)}`;
    try { await navigator.clipboard.writeText(txt); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* sin portapapeles */ }
  };

  return (
    <>
      <section className="pk-filters card cb-opts">
        <div className="pk-field">
          <span className="pk-lbl">Partido</span>
          <select className="cb-select" value={matchSel} onChange={(e) => { set('pt', e.target.value || null); setExclude(new Set()); }}>
            <option value="">Todos los partidos del filtro ({candidates.length})</option>
            {candidates.map((f) => <option key={String(f.id)} value={String(f.id)}>{fmtTime(f.date)} · {f.home.name} - {f.away.name} ({f.league.name})</option>)}
          </select>
        </div>
        <div className="pk-field">
          <span className="pk-lbl">Mercados</span>
          <div className="pk-seg">{MARKET_TYPES.map((m) => <button key={m.id} className={types.includes(m.id) ? 'on' : ''} aria-pressed={types.includes(m.id)} onClick={() => toggleType(m.id)}>{m.label}</button>)}</div>
        </div>
        <div className="cb-row">
          <div className="pk-field">
            <span className="pk-lbl">Selecciones</span>
            <div className="cb-step">
              <button aria-label="Menos selecciones" onClick={() => set('n', String(Math.max(1, n - 1)))} disabled={n <= 1}><Minus size={16} /></button>
              <b>{n}</b>
              <button aria-label="Más selecciones" onClick={() => set('n', String(Math.min(10, n + 1)))} disabled={n >= 10}><Plus size={16} /></button>
            </div>
          </div>
          {!matchSel && (
            <div className="pk-field">
              <span className="pk-lbl">Por partido</span>
              <div className="pk-seg">{[1, 2, 3].map((k) => <button key={k} className={perMatch === k ? 'on' : ''} onClick={() => set('pm', k === 1 ? null : String(k))}>{k === 1 ? 'Máx. 1' : `Hasta ${k}`}</button>)}</div>
            </div>
          )}
        </div>
        <div className="pk-field">
          <span className="pk-lbl">Nivel de riesgo</span>
          <div className="pk-seg">{LEVELS.map((l) => <button key={l.id} className={level === l.id ? 'on' : ''} onClick={() => set('nivel', l.id === 'equilibrada' ? null : l.id)} title={l.hint}>{l.label}</button>)}</div>
          <small className="muted">{LEVELS.find((l) => l.id === level)!.hint}</small>
        </div>
      </section>

      {err && <Empty>{err}</Empty>}
      {!fixtures && !err && <Skeleton h={260} />}
      {fixtures && scoped.length === 0 && <Empty>No hay partidos con ese filtro. Prueba otra franja, otra liga u otro día.</Empty>}
      {fixtures && scoped.length > 0 && (
        <section className="cb-card card">
          <header className="cb-head">
            <div>
              <h2>Tu combinada</h2>
              <small className="muted">{pending > 0 ? <><RefreshCw size={12} className="spin" /> Analizando {done}/{scoped.length} partidos…</> : `${scoped.length} ${scoped.length === 1 ? 'partido analizado' : 'partidos analizados'}`}</small>
            </div>
            {combo.length > 0 && <div className="cb-total"><b>{pc(total, total < 0.1 ? 1 : 0)}</b><small>cuota justa {odd(total)}</small></div>}
          </header>

          {combo.length === 0 ? (
            pending > 0 ? <Skeleton h={140} /> : <Empty>No encuentro selecciones de esos mercados al nivel «{LEVELS.find((l) => l.id === level)!.label}». Añade mercados, baja el nivel o amplía la franja.</Empty>
          ) : (
            <ol className="cb-legs">
              {combo.map((l) => {
                const f = byId.get(l.fixtureId);
                return (
                  <li key={l.id} className="cb-leg">
                    <div className="cb-leg-main">
                      <span className="cb-tag">{MARKET_TYPES.find((m) => m.id === l.type)?.label}</span>
                      <b>{l.label}</b>
                      {f && <Link to={`/match/${f.id}`} className="cb-match">{fmtTime(f.date)} · {f.home.name} - {f.away.name}</Link>}
                      {l.detail && <small className="muted">{l.detail}</small>}
                    </div>
                    <div className="cb-leg-p"><b>{pc(l.p)}</b><small>{odd(l.p)}</small></div>
                    <button className="cb-x" aria-label={`Quitar ${l.label}`} onClick={() => setExclude((s) => new Set(s).add(l.id))}><X size={16} /></button>
                  </li>
                );
              })}
            </ol>
          )}
          {combo.length > 0 && combo.length < n && pending === 0 && <p className="muted cb-note">Solo he encontrado {combo.length} de {n} selecciones con esos mercados y ese nivel.</p>}
          {sameMatch && <p className="muted cb-note">Hay varias selecciones del mismo partido: no son independientes, así que la probabilidad real puede ser algo distinta.</p>}
          <div className="cb-actions">
            <button className="chip" onClick={() => { setSeed((s) => s + 1); }}><Shuffle size={15} />Otra combinación</button>
            {exclude.size > 0 && <button className="chip" onClick={() => setExclude(new Set())}>Recuperar quitadas ({exclude.size})</button>}
            {combo.length > 0 && <button className="chip" onClick={copy}><Copy size={15} />{copied ? 'Copiada' : 'Copiar'}</button>}
          </div>
        </section>
      )}
    </>
  );
}
