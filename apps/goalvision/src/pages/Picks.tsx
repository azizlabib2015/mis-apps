import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Clock, RefreshCw, Search, SlidersHorizontal, Star, X } from 'lucide-react';
import { api, type Fixture } from '../api';
import { buildMarkets } from '../lib/model';
import { legsFor, type Leg } from '../lib/combo';
import ComboBuilder from '../components/ComboBuilder';
import { useFavs } from '../lib/favs';
import { Crest, Empty, Skeleton, fmtTime } from '../components/ui';
import { Flag } from '../components/Icons';

/** Pronósticos filtrados: día, franja horaria, ligas y probabilidad mínima → quién gana y quién pierde. */
type P = { p1: number; pX: number; p2: number; legs: Leg[] };
const probs = new Map<string, P | null>(); // caché de la sesión
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (s: string, n: number) => { const d = new Date(`${s}T12:00:00`); d.setDate(d.getDate() + n); return iso(d); };
const HOURS = Array.from({ length: 25 }, (_, i) => i);
const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(fc|cf|cd|ud|sd|rcd|club|deportivo|futbol|real)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const pc = (x: number) => `${Math.round(x * 100)}%`;
type PickKind = 'fav' | 'home' | 'away' | 'draw';

export default function Picks() {
  const [sp, setSp] = useSearchParams();
  const today = iso(new Date());
  const date = sp.get('date') || today;
  const from = Number(sp.get('de') ?? 14), to = Number(sp.get('a') ?? 18);
  const min = Number(sp.get('min') ?? 55);
  const pick = (sp.get('tipo') as PickKind) || 'fav';
  const onlyFav = sp.get('fav') === '1';
  const pending = sp.get('pend') !== '0';
  const mode = sp.get('modo') === 'combi' ? 'combi' : 'win';
  const matchSel = sp.get('pt') || '';
  const team = sp.get('eq') || '';
  const myTeams = sp.get('mis') === '1';
  const leagueSel = (sp.get('ligas') || '').split(',').filter(Boolean).map(Number);
  const setMany = (o: Record<string, string | null>) => { const n = new URLSearchParams(sp); for (const [k, v] of Object.entries(o)) { if (v == null || v === '') n.delete(k); else n.set(k, v); } setSp(n, { replace: true }); };
  const set = (k: string, v: string | null) => setMany({ [k]: v });

  const favs = useFavs();
  const [fixtures, setFixtures] = useState<Fixture[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [, bump] = useState(0);
  const [showLeagues, setShowLeagues] = useState(false);

  useEffect(() => {
    let alive = true; setFixtures(null); setErr(null);
    api.fixtures(date).then((f) => alive && setFixtures(f)).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [date]);

  const inRange = useMemo(() => (fixtures || []).filter((f) => {
    const d = new Date(f.date); const h = d.getHours() + d.getMinutes() / 60;
    return h >= from && h < to;
  }), [fixtures, from, to]);

  const leagues = useMemo(() => {
    const m = new Map<number, { id: number; name: string; country: string; n: number }>();
    inRange.forEach((f) => { const x = m.get(f.league.id) || { id: f.league.id, name: f.league.name, country: f.league.country, n: 0 }; x.n++; m.set(f.league.id, x); });
    return [...m.values()].sort((a, b) => Number(favs.hasLeague(b.id)) - Number(favs.hasLeague(a.id)) || b.n - a.n);
  }, [inRange, favs]);

  const teamQ = norm(team) || team.trim().toLowerCase();
  const favTeamNames = favs.teams.map((t) => norm(t.name)).filter((t) => t.length > 2);
  const teamNames = useMemo(() => [...new Set(inRange.flatMap((f) => [f.home.name, f.away.name]))].sort((a, b) => a.localeCompare(b, 'es')), [inRange]);
  const base = useMemo(() => inRange.filter((f) =>
    (!leagueSel.length || leagueSel.includes(f.league.id)) &&
    (!onlyFav || favs.hasLeague(f.league.id) || favs.matches.includes(f.id)) &&
    (!pending || !f.status.finished) &&
    (!teamQ || norm(f.home.name).includes(teamQ) || norm(f.away.name).includes(teamQ) || `${f.home.name} ${f.away.name}`.toLowerCase().includes(team.toLowerCase())) &&
    (!myTeams || [f.home.name, f.away.name].some((n) => favTeamNames.some((t) => t && (norm(n) === t || norm(n).includes(t) || t.includes(norm(n))))))
  ), [inRange, leagueSel.join(','), onlyFav, pending, favs, teamQ, myTeams, favTeamNames.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const candidates = useMemo(() => (mode === 'combi' && matchSel ? base.filter((f) => String(f.id) === matchSel) : base), [base, mode, matchSel]);

  // calcula probabilidades de los candidatos, 4 a la vez
  const todo = candidates.filter((f) => !probs.has(String(f.id)));
  const todoKey = todo.map((f) => f.id).join(',');
  useEffect(() => {
    if (!todo.length) return;
    let alive = true;
    const queue = [...todo];
    const worker = async () => {
      while (alive && queue.length) {
        const f = queue.shift()!; const k = String(f.id);
        if (probs.has(k)) continue;
        try { const a = await api.analysis(f.id); const mk = buildMarkets(a); probs.set(k, { p1: mk.p1, pX: mk.pX, p2: mk.p2, legs: legsFor(f, a, mk) }); }
        catch { probs.set(k, null); }
        if (alive) bump((x) => x + 1);
      }
    };
    void Promise.all([worker(), worker(), worker(), worker()]);
    return () => { alive = false; };
  }, [todoKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = candidates.map((f) => {
    const p = probs.get(String(f.id));
    if (!p) return { f, p, sel: null as null | { side: 'home' | 'away' | 'draw'; prob: number } };
    const side = pick === 'home' ? 'home' : pick === 'away' ? 'away' : pick === 'draw' ? 'draw' : p.p1 >= p.p2 ? (p.pX > Math.max(p.p1, p.p2) ? 'draw' : 'home') : (p.pX > p.p2 ? 'draw' : 'away');
    const prob = side === 'home' ? p.p1 : side === 'away' ? p.p2 : p.pX;
    return { f, p, sel: { side, prob } as { side: 'home' | 'away' | 'draw'; prob: number } };
  });
  const byTeam = !!teamQ || myTeams;
  const shown = rows.filter((r) => r.sel && (byTeam || r.sel.prob * 100 >= min)).sort((a, b) => b.sel!.prob - a.sel!.prob);
  const done = candidates.length - todo.length;
  const failed = rows.filter((r) => r.p === null).length;

  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 1));
  return (
    <div className="page picks-page">
      <Link to="/" className="back"><ArrowLeft size={16} />Partidos</Link>
      <header className="lp-head">
        <h1>Pronósticos</h1>
        <p className="muted">Elige día, horas, ligas o equipo. Mira quién es favorito para ganar o arma una combinada de goles, córners, tarjetas, remates y tiros a puerta.</p>
      </header>
      <div className="pk-tabs" role="tablist">
        <button role="tab" aria-selected={mode === 'win'} className={mode === 'win' ? 'on' : ''} onClick={() => set('modo', null)}>Quién gana</button>
        <button role="tab" aria-selected={mode === 'combi'} className={mode === 'combi' ? 'on' : ''} onClick={() => set('modo', 'combi')}>Combinada</button>
      </div>

      <section className="pk-filters card">
        <div className="pk-field">
          <span className="pk-lbl">Día</span>
          <div className="pk-seg pk-days">
            {days.map((d) => <button key={d} className={d === date ? 'on' : ''} onClick={() => set('date', d === today ? null : d)}>{d === today ? 'Hoy' : d === addDays(today, 1) ? 'Mañana' : d === addDays(today, -1) ? 'Ayer' : ((x) => x[0].toUpperCase() + x.slice(1))(new Date(`${d}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' }))}</button>)}
          </div>
        </div>
        <div className="pk-field">
          <span className="pk-lbl"><Clock size={14} />Horas</span>
          <div className="pk-hours">
            <label>De<select value={from} onChange={(e) => { const v = Number(e.target.value); set('de', String(v)); if (v >= to) set('a', String(Math.min(24, v + 1))); }}>{HOURS.slice(0, 24).map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select></label>
            <label>a<select value={to} onChange={(e) => set('a', e.target.value)}>{HOURS.filter((h) => h > from).map((h) => <option key={h} value={h}>{h === 24 ? '23:59' : `${String(h).padStart(2, '0')}:00`}</option>)}</select></label>
            <div className="pk-quick">{[[12, 16], [14, 18], [16, 20], [18, 22], [20, 24], [0, 24]].map(([a, b]) => <button key={`${a}${b}`} className={from === a && to === b ? 'on' : ''} onClick={() => { const n = new URLSearchParams(sp); n.set('de', String(a)); n.set('a', String(b)); setSp(n, { replace: true }); }}>{a === 0 && b === 24 ? 'Todo el día' : `${a}–${b === 24 ? 24 : b}h`}</button>)}</div>
          </div>
        </div>
        <div className="pk-field">
          <span className="pk-lbl">Equipo</span>
          <div className="pk-team">
            <label className="lp-search pk-team-in"><Search size={17} /><input list="pk-teams" value={team} onChange={(e) => set('eq', e.target.value)} placeholder="Ej. Betis, Xerez…" aria-label="Filtrar por equipo" />{team && <button onClick={() => set('eq', null)} aria-label="Borrar equipo"><X size={16} /></button>}</label>
            <datalist id="pk-teams">{teamNames.map((n) => <option key={n} value={n} />)}</datalist>
            <button className={`chip ${myTeams ? 'on' : ''}`} onClick={() => set('mis', myTeams ? null : '1')} disabled={!favs.teams.length} title={favs.teams.length ? 'Solo partidos de tus equipos favoritos' : 'Añade equipos a favoritos desde su ficha'}><Star size={14} />Mis equipos{favs.teams.length ? ` (${favs.teams.length})` : ''}</button>
          </div>
        </div>
        {mode === 'win' && <>
        <div className="pk-field">
          <span className="pk-lbl">Qué buscas</span>
          <div className="pk-seg">
            {([['fav', 'Favorito'], ['home', 'Gana local'], ['away', 'Gana visitante'], ['draw', 'Empate']] as const).map(([k, l]) => <button key={k} className={pick === k ? 'on' : ''} onClick={() => set('tipo', k === 'fav' ? null : k)}>{l}</button>)}
          </div>
        </div>
        <div className="pk-field">
          <span className="pk-lbl">Probabilidad mínima <b>{min}%</b></span>
          <input type="range" min={30} max={90} step={5} value={min} onChange={(e) => set('min', e.target.value)} className="pk-range" aria-label="Probabilidad mínima" />
        </div>
        </>}
        <div className="pk-field pk-row">
          <button className={`chip ${showLeagues || leagueSel.length ? 'on' : ''}`} onClick={() => setShowLeagues((v) => !v)}><SlidersHorizontal size={14} />Ligas{leagueSel.length ? ` (${leagueSel.length})` : ''}</button>
          <button className={`chip ${onlyFav ? 'on' : ''}`} onClick={() => set('fav', onlyFav ? null : '1')}>Solo mis favoritas</button>
          <button className={`chip ${pending ? 'on' : ''}`} onClick={() => set('pend', pending ? '0' : null)}>Sin empezar</button>
          {leagueSel.length > 0 && <button className="link" onClick={() => set('ligas', null)}>Quitar ligas</button>}
        </div>
        {showLeagues && (
          <div className="pk-leagues">
            {leagues.length === 0 ? <small className="muted">No hay ligas con partidos en esa franja.</small> : leagues.map((l) => {
              const on = leagueSel.includes(l.id);
              return <button key={l.id} className={`pk-lg ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => set('ligas', (on ? leagueSel.filter((x) => x !== l.id) : [...leagueSel, l.id]).join(','))}><Flag country={l.country} size={12} />{l.name}<em>{l.n}</em></button>;
            })}
          </div>
        )}
      </section>

      {mode === 'combi' ? (
        <ComboBuilder sp={sp} set={set} setMany={setMany} fixtures={fixtures} err={err} candidates={base} leagues={leagues}
          scoped={candidates} legs={candidates.flatMap((f) => probs.get(String(f.id))?.legs || [])} done={done} />
      ) : (<>
      <div className="pk-status">
        {fixtures && (byTeam ? <span><b>{shown.length}</b> {shown.length === 1 ? 'partido' : 'partidos'} de {myTeams && !teamQ ? 'tus equipos' : `«${team || 'tus equipos'}»`} <small className="muted">(se muestran todos, sin mínimo de probabilidad)</small></span> : <span><b>{shown.length}</b> de {candidates.length} partidos cumplen el filtro</span>)}
        {todo.length > 0 && <span className="muted"><RefreshCw size={13} className="spin" /> Calculando {done}/{candidates.length}…</span>}
        {failed > 0 && <span className="muted">{failed} sin datos suficientes</span>}
      </div>

      {err && <Empty>{err}</Empty>}
      {!fixtures && !err && [0, 1, 2].map((i) => <Skeleton key={i} h={110} />)}
      {fixtures && candidates.length === 0 && byTeam && <Empty>{team ? `«${team}»` : 'Tus equipos'} no {team ? 'juega' : 'juegan'} {pending ? 'sin empezar ' : ''}entre las {String(from).padStart(2, '0')}:00 y las {to === 24 ? '23:59' : `${String(to).padStart(2, '0')}:00`}. Prueba «Todo el día» u otro día.</Empty>}
      {fixtures && candidates.length === 0 && !byTeam && <Empty>No hay partidos {pending ? 'sin empezar ' : ''}entre las {String(from).padStart(2, '0')}:00 y las {to === 24 ? '23:59' : `${String(to).padStart(2, '0')}:00`}. Prueba otra franja u otro día.</Empty>}
      {fixtures && candidates.length > 0 && shown.length === 0 && !todo.length && !byTeam && <Empty>Ningún partido llega al {min}%. Baja la probabilidad mínima.</Empty>}

      <div className="pk-list">
        {shown.map(({ f, p, sel }) => <PickCard key={String(f.id)} f={f} p={p!} side={sel!.side} prob={sel!.prob} />)}
      </div>
      </>)}
      <p className="muted pk-note">Las probabilidades salen del modelo estadístico de la app (goles esperados de cada equipo). Son orientativas, no una garantía.</p>
    </div>
  );
}

function PickCard({ f, p, side, prob }: { f: Fixture; p: P; side: 'home' | 'away' | 'draw'; prob: number }) {
  const win = side === 'home' ? f.home : side === 'away' ? f.away : null;
  const lose = side === 'home' ? f.away : side === 'away' ? f.home : null;
  const fin = f.status.finished, gh = f.goals.home ?? 0, ga = f.goals.away ?? 0;
  const real = fin ? (gh > ga ? 'home' : gh < ga ? 'away' : 'draw') : null;
  const conf = prob >= 0.7 ? 'hi' : prob >= 0.55 ? 'mid' : 'lo';
  return (
    <Link to={`/match/${f.id}`} className="pk-card card">
      <div className="pk-top">
        <span className="pk-time">{f.status.live ? <b className="live-txt">En juego</b> : fin ? 'Final' : fmtTime(f.date)}</span>
        <span className="pk-league"><Flag country={f.league.country} size={11} />{f.league.name}</span>
        {real && <span className={`pk-hit ${real === side ? 'y' : 'n'}`}>{real === side ? <><Check size={13} />Acertado</> : <><X size={13} />Fallado</>}</span>}
      </div>
      <div className="pk-teams">
        <span className={side === 'home' ? 'w' : side === 'away' ? 'l' : ''}><Crest team={f.home} size={22} /><b>{f.home.name}</b>{(fin || f.status.live) && <em>{gh}</em>}</span>
        <span className={side === 'away' ? 'w' : side === 'home' ? 'l' : ''}><Crest team={f.away} size={22} /><b>{f.away.name}</b>{(fin || f.status.live) && <em>{ga}</em>}</span>
      </div>
      <div className="pk-verdict">
        <div className={`pk-prob ${conf}`}><b>{pc(prob)}</b><small>{side === 'draw' ? 'empate' : 'gana'}</small></div>
        <div className="pk-say">
          {win ? <><span>Gana <b>{win.name}</b></span><span className="muted">Pierde {lose!.name} · empate {pc(p.pX)}</span></> : <><span><b>Empate</b> más probable</span><span className="muted">{f.home.name} {pc(p.p1)} · {f.away.name} {pc(p.p2)}</span></>}
        </div>
      </div>
      <div className="pk-bar" aria-label={`Local ${pc(p.p1)}, empate ${pc(p.pX)}, visitante ${pc(p.p2)}`}>
        <i style={{ width: pc(p.p1) }} className="h" /><i style={{ width: pc(p.pX) }} className="d" /><i style={{ width: pc(p.p2) }} className="a" />
      </div>
      <div className="pk-legend"><span>1 · {pc(p.p1)}</span><span>X · {pc(p.pX)}</span><span>2 · {pc(p.p2)}</span></div>
    </Link>
  );
}
