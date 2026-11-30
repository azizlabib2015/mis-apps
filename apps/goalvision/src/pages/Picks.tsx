import { useEffect, useMemo, useState } from 'react';
// @ts-expect-error módulo JS
import { LEAGUE_ORDER } from '../data/leagues.js';
import { Link, useSearchParams } from 'react-router-dom';
import { useFilters, setFilters, getFilters, importFromUrl, isRegionalLeague, resolveDays } from '../lib/filterStore';
import { ArrowLeft, Check, Clapperboard, Layers, RefreshCw, Search, Send, Sparkles, Star, X } from 'lucide-react';
import { useMeta } from '../App';
import { api, type Analysis, type Fixture } from '../api';
import { buildMarkets, type Markets } from '../lib/model';
import { comboJoint, matchScripts, type MatchScript } from '../lib/MatchScriptEngine';
import { ScriptCard } from '../components/match/MatchScripts';
import { fmtTime } from '../components/ui';
import { refereeStats } from '../lib/extra';
import { hasDetailedStats, legsFor, type Leg } from '../lib/combo';
import ComboBuilder from '../components/ComboBuilder';
import { FilterBar, FilterSheet, FSection, FToggle, LeaguePicker, TimeSlots } from '../components/Filters';
import { MemberGate, useMember } from '../components/MemberGate';
import { useFavs } from '../lib/favs';
import { parseIntent, resolveEntities, type Intent } from '../lib/comboPrompt';
import { MARKET_TYPES } from '../lib/combo';

/** Combinadas: filtros de día, horas, ligas y equipo + asistente de texto que arma la combinada con los datos de la app. */
type P = { p1: number; pX: number; p2: number; legs: Leg[]; lineups: boolean; at: number; ref: { name: string; yellow: number } | null; regional: boolean; limited: boolean;
  /** contexto del modelo para la probabilidad conjunta y los guiones */ ctx: { f: Fixture; a: Analysis; mk: Markets } | null };
const probs = new Map<string, P | null>(); // caché de la sesión
const failedOnce = new Set<string>(); const retried = new Set<string>();
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (s: string, n: number) => { const d = new Date(`${s}T12:00:00`); d.setDate(d.getDate() + n); return iso(d); };
const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(fc|cf|cd|ud|sd|rcd|club|deportivo|futbol|real)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const EXAMPLES = ['Cuota 5 con partidos de la Premier hoy', 'Combinada segura de córners y tarjetas de 16 a 20', 'Tiros a puerta y remates del Betis', 'Triple arriesgada de goles y ambos marcan mañana por la tarde'];

const DEFAULT_MK = ['resultado', 'goles', 'corners', 'tarjetas', 'puerta'];

export default function Picks() {
  const member = useMember();
  if (!member) return (
    <div className="page picks-page">
      <Link to="/" className="back"><ArrowLeft size={16} />Partidos</Link>
      <header className="lp-head"><h1>Combinadas</h1></header>
      <MemberGate title="Las combinadas son para perfiles" text="Crea tu perfil gratis para armar combinadas de goles, córners, tarjetas, remates y tiros a puerta, o pedirlas con tus palabras." />
    </div>
  );
  return <PicksInner />;
}

function PicksInner() {
  // Filtros: estado único compartido con «Partidos» (la dirección solo se lee al entrar, para enlaces antiguos)
  const [urlSp, setUrlSp] = useSearchParams();
  useEffect(() => { if (importFromUrl(urlSp)) setUrlSp(new URLSearchParams(), { replace: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [sp] = useFilters();
  const today = iso(new Date());
  const dateRaw = sp.get('date') || today;
  const dayList = useMemo(() => resolveDays(dateRaw, today), [dateRaw, today]);
  const date = dayList[0];
  const from = Number(sp.get('de') ?? 0), to = Number(sp.get('a') ?? 24);
  const onlyFav = sp.get('fav') === '1';
  const pending = sp.get('pend') !== '0';
  const matchSel = (sp.get('pt') || '').split(',').filter(Boolean);
  const team = sp.get('eq') || '';
  const myTeams = sp.get('mis') === '1';
  const leagueSel = (sp.get('ligas') || '').split(',').filter(Boolean).map(Number);
  // el almacén es síncrono: cambios seguidos se componen siempre sobre lo último
  const spRef = { get current() { return getFilters(); } };
  const setMany = (o: Record<string, string | null>, flash = false) => setFilters(o, { flash });
  const set = (k: string, v: string | null) => setMany({ [k]: v });
  const favs = useFavs();
  const [fixtures, setFixtures] = useState<Fixture[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [, bump] = useState(0);

  useEffect(() => {
    let alive = true; setFixtures(null); setErr(null);
    // «finde»: sábado y domingo juntos
    Promise.all(dayList.map((d) => api.fixtures(d))).then((all) => alive && setFixtures(all.flat())).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [dayList.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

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
    (!pending || (!f.status.finished && !f.status.live && Date.parse(f.date) > Date.now() - 5 * 60000)) &&
    (!teamQ || norm(f.home.name).includes(teamQ) || norm(f.away.name).includes(teamQ) || `${f.home.name} ${f.away.name}`.toLowerCase().includes(team.toLowerCase())) &&
    (!myTeams || [f.home.name, f.away.name].some((n) => favTeamNames.some((t) => t && (norm(n) === t || norm(n).includes(t) || t.includes(norm(n))))))
  ), [inRange, leagueSel.join(','), onlyFav, pending, favs, teamQ, myTeams, favTeamNames.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  // Orden de interés: tus ligas favoritas, luego las principales, luego los más próximos
  const [analyzeAll, setAnalyzeAll] = useState(false);
  const [mode, setMode] = useState<'combo' | 'guiones'>('combo');
  const ranked = useMemo(() => [...base].sort((a, b) =>
    Number(favs.hasLeague(b.league.id)) - Number(favs.hasLeague(a.league.id)) ||
    ((LEAGUE_ORDER as Map<number, number>).get(a.league.id) ?? 999) - ((LEAGUE_ORDER as Map<number, number>).get(b.league.id) ?? 999) ||
    Date.parse(a.date) - Date.parse(b.date)), [base, favs]);
  const MAX_AUTO = 40;
  // con liga, equipo, partido o jugador concretos se analiza todo lo filtrado (sin tope de 40)
  const specific = leagueSel.length > 0 || !!team || myTeams || onlyFav || !!sp.get('jug');
  const candidates = useMemo(() => (matchSel.length ? base.filter((f) => matchSel.includes(String(f.id))) : analyzeAll || specific ? ranked : ranked.slice(0, MAX_AUTO)), [base, ranked, matchSel.join(','), analyzeAll, specific]); // eslint-disable-line react-hooks/exhaustive-deps
  const capped = !matchSel.length && !analyzeAll && !specific && base.length > MAX_AUTO;
  const onlyRegional = leagueSel.length > 0 && leagueSel.every(isRegionalLeague);
  const leagueName = (id: number) => (fixtures || []).find((f) => f.league.id === id)?.league.name || meta?.leagues.find((l) => l.id === id)?.name || `Liga ${id}`;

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
        // hasta 3 intentos: las fuentes a veces fallan si se piden muchos partidos a la vez
        let ok = false;
        for (let attempt = 0; attempt < 3 && alive && !ok; attempt++) { // 1 intento + 2 reintentos
          try {
            if (attempt) await new Promise((r) => setTimeout(r, attempt * 1500));
            // análisis + alineaciones (si ya están publicadas)
            const [a, md] = await Promise.all([
              api.analysis(f.id),
              Promise.race([api.match(f.id).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 7000))]),
            ]);
            // árbitro: su media de tarjetas y faltas ajusta esos mercados (encogida hacia la media de la liga)
            const fx = md?.fixture || f;
            const refInfo = fx.refereeInfo || (fx.referee ? { name: fx.referee, id: null } : null);
            const refLeague = fx.fm?.leagueId ?? (fx.lp?.compId ? 700000 + fx.lp.compId : null);
            const rs = refInfo ? await Promise.race([refereeStats(refInfo, refLeague).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 4000))]) : null;
            const refF = rs && rs.n >= 3 && rs.league && rs.league.n >= 30
              ? (() => { const sh = (v: number | null, lg: number | null) => (v == null || !lg ? 1 : Math.max(0.75, Math.min(1.35, ((rs.n * v + 8 * lg) / (rs.n + 8)) / lg))); return { refCardsF: sh(rs.yellow, rs.league.yellow), refFoulsF: sh(rs.fouls, rs.league.fouls) }; })()
              : {};
            const mk = buildMarkets(a, undefined, refF);
            const lineups = md?.lineups?.filter((l) => l.startXI?.length >= 11) || [];
            let legs: Leg[] = [];
            try { legs = legsFor(f, a, mk, lineups.length ? lineups : null); } catch (e) { console.warn('legsFor', f.id, e); }
            const regional = !hasDetailedStats(f, mk);
            probs.set(k, { p1: mk.p1, pX: mk.pX, p2: mk.p2, legs, lineups: lineups.length >= 2, at: Date.now(),
              ref: rs && rs.n >= 3 && rs.yellow != null && refInfo ? { name: refInfo.name, yellow: rs.yellow } : null,
              regional, limited: !regional && (!mk.corners || !mk.cards || !mk.shots), ctx: { f: md?.fixture || f, a, mk } });
            failedOnce.delete(k); ok = true;
          } catch (e) { console.warn('analysis', f.id, attempt, e); }
        }
        if (!ok && alive) { probs.set(k, null); failedOnce.add(k); }
        if (alive) bump((x) => x + 1);
      }
    };
    void Promise.all([worker(), worker(), worker()]).then(() => {
      // segunda vuelta automática para los que fallaron (una vez)
      if (!alive) return;
      const again = candidates.filter((f) => probs.get(String(f.id)) === null && !retried.has(String(f.id)));
      if (again.length) setTimeout(() => { if (!alive) return; again.forEach((f) => { retried.add(String(f.id)); probs.delete(String(f.id)); }); bump((x) => x + 1); }, 4000);
    });
    return () => { alive = false; };
  }, [todoKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // a menos de 75' del inicio y sin once confirmado: se vuelve a mirar cada 4 minutos
  useEffect(() => {
    const t = setInterval(() => {
      let changed = false;
      for (const f of candidates) {
        const e = probs.get(String(f.id)); const left = Date.parse(f.date) - Date.now();
        if (e && !e.lineups && left < 75 * 60000 && left > -10 * 60000 && Date.now() - e.at > 4 * 60000) { probs.delete(String(f.id)); changed = true; }
      }
      if (changed) bump((x) => x + 1);
    }, 60000);
    return () => clearInterval(t);
  }, [candidates]);
  // probabilidad conjunta: cópula dentro de cada partido, independencia entre partidos
  const jointOf = (ls: Leg[]) => comboJoint(ls, (fid) => probs.get(fid)?.ctx || null);
  const lineupOk = Object.fromEntries(candidates.map((f) => [String(f.id), !!probs.get(String(f.id))?.lineups]));
  // duelo de remates y tiros a puerta: lo que genera cada uno frente a lo que concede el rival
  const duelOf = (f: Fixture, e: P | null | undefined) => {
    const du = e?.ctx?.mk.matchup, mk = e?.ctx?.mk; if (!du || !mk) return undefined;
    const n1 = (x: number | null | undefined) => (x == null ? '—' : x.toFixed(1).replace('.', ','));
    const short = (s: string) => s.length > 12 ? s.split(' ')[0] : s;
    const out: { label: string; text: string; hot: boolean }[] = [];
    const add = (lab: string, eh: number | undefined, ea: number | undefined, gH: number | null, cA: number | null, gA: number | null, cH: number | null) => {
      if (eh == null || ea == null) return;
      const mean = gH != null && gA != null ? (gH + gA) / 2 : null;
      const hot = !!mean && ((cA != null && cA > mean * 1.15) || (cH != null && cH > mean * 1.15));
      out.push({ label: `${lab} ${n1(eh)}–${n1(ea)}`, hot, text: `${short(f.home.name)} genera ${n1(gH)}, ${short(f.away.name)} concede ${n1(cA)} · ${short(f.away.name)} genera ${n1(gA)}, ${short(f.home.name)} concede ${n1(cH)}` });
    };
    add('Remates', mk.shots?.expHome, mk.shots?.expAway, du.home.shots, du.away.shotsAg, du.away.shots, du.home.shotsAg);
    add('A puerta', mk.sot?.expHome, mk.sot?.expAway, du.home.sot, du.away.sotAg, du.away.sot, du.home.sotAg);
    return out;
  };
  const matchInfo = Object.fromEntries(candidates.map((f) => { const e = probs.get(String(f.id)); return [String(f.id), { ref: e?.ref ?? null, regional: !!e?.regional, limited: !!e?.limited, duel: duelOf(f, e) }]; }));
  const done = candidates.length - todo.length;
  const legs = candidates.flatMap((f) => probs.get(String(f.id))?.legs || []);

  // ---- Asistente: texto → filtros + combinada ----
  // Cada petición empieza de cero: lo que no digas vuelve a su valor por defecto (todo el día, mercados habituales…)
  const meta = useMeta();
  const [q, setQ] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [result, setResult] = useState<{ count: number; odd: number; p: number; pending: boolean } | null>(null);
  type Ask = { text: string; intent: Intent; stage: 'teams' | 'players' | 'done'; date: string; found: string[]; warn: string[] };
  const [ask, setAsk] = useState<Ask | null>(null);
  // El texto solo cambia lo que mencionas; el resto de filtros de la página se respeta («empezar de cero» lo resetea todo)
  const submit = (text: string) => {
    const t = text.trim(); if (!t) return;
    const intent = parseIntent(t);
    const keep = (k: string) => (intent.fresh ? null : sp.get(k));
    const d = intent.date || (intent.fresh ? today : date);
    setMany({
      date: intent.weekend ? 'finde' : d === today ? null : d,
      de: intent.from != null ? String(intent.from) : keep('de'), a: intent.to != null ? String(intent.to) : keep('a'),
      mk: intent.types ? intent.types.join(',') : intent.removeTypes ? ((keep('mk') || DEFAULT_MK.join(',')).split(',').filter((x) => !intent.removeTypes!.includes(x as never)).join(',') || 'resultado') : keep('mk'),
      n: intent.n ? String(intent.n) : intent.nDelta ? String(Math.max(1, Math.min(10, Number(sp.get('n') || 4) + intent.nDelta))) : intent.odds ? null : keep('n'),
      nivel: intent.level ? (intent.level === 'equilibrada' && !intent.odds ? null : intent.level) : keep('nivel'),
      cuota: intent.odds ? String(intent.odds) : intent.n ? null : keep('cuota'),
      pm: intent.pm ? (intent.pm >= 10 ? 'all' : intent.pm === 1 ? null : String(intent.pm)) : keep('pm'),
      imp: intent.stake ? String(intent.stake) : sp.get('imp'),
      mis: intent.mine ? '1' : keep('mis'), fav: intent.favLeagues ? '1' : keep('fav'),
      pend: intent.live ? '0' : keep('pend'),
      eq: keep('eq'), pt: keep('pt'), ligas: keep('ligas'), jug: keep('jug'),
    }, true);
    setResult(null); setShowFilters(false);
    setAsk({ text: t, intent, stage: 'teams', date: d, found: [], warn: [] });
  };
  // 2.º paso: con los partidos del día cargados, buscamos ligas y equipos nombrados
  useEffect(() => {
    if (!ask || ask.stage !== 'teams' || !fixtures || date !== ask.date) return;
    if ((ask.intent.from != null && ask.intent.from !== from) || (ask.intent.to != null && ask.intent.to !== to)) return; // espera a que se apliquen las horas
    const r = resolveEntities(ask.text, inRange, [], meta?.leagues || []);
    const found: string[] = [], warn: string[] = [];
    const upd: Record<string, string | null> = {};
    if (ask.intent.remove && (r.matches.length || r.leagues.length)) {
      const cur = spRef.current;
      if (r.matches.length) {
        const from = (cur.get('pt') || '').split(',').filter(Boolean);
        const list = (from.length ? from : base.map((f) => String(f.id))).filter((id) => !r.matches.some((m) => String(m.id) === id));
        upd.pt = list.join(',') || null; found.push(...r.matches.map((m) => `sin ${m.home.name} - ${m.away.name}`));
      } else {
        const from = (cur.get('ligas') || '').split(',').filter(Boolean).map(Number);
        const list = (from.length ? from : leagues.map((l) => l.id)).filter((id) => !r.leagues.includes(id));
        upd.ligas = list.join(',') || null; found.push(...r.leagueNames.map((n) => `sin ${n}`));
      }
      setMany(upd, true); setAsk({ ...ask, stage: 'players', found, warn }); return;
    }
    if (r.leagues.length) { upd.ligas = r.leagues.join(','); upd.pt = null; upd.eq = null; found.push(...r.leagueNames); }
    const ms = r.matches.filter((f) => !r.leagues.length || r.leagues.includes(f.league.id));
    if (ms.length) { upd.pt = ms.map((f) => String(f.id)).join(','); upd.eq = null; found.push(...ms.map((f) => `${f.home.name} - ${f.away.name}`)); if (ms.length === 1 && !ask.intent.pm) upd.pm = 'all'; }
    else if (r.teams.length) warn.push(`${r.teams.join(', ')}: no juega${r.teams.length > 1 ? 'n' : ''} en ese día u horario.`);
    const missing = r.missing.filter((m) => !r.leagueNames.includes(m));
    if (missing.length && !r.leagues.length) warn.push(`${missing[0]}: no tiene partidos ${ask.intent.from != null ? 'en esa franja' : 'ese día'}. Uso todas las ligas.`);
    if (Object.keys(upd).length) setMany(upd, true);
    setAsk({ ...ask, stage: 'players', found, warn });
  }, [ask, fixtures, date, inRange, from, to]); // eslint-disable-line react-hooks/exhaustive-deps
  // 3.er paso: cuando están analizados los partidos, buscamos jugadores nombrados
  useEffect(() => {
    if (!ask || ask.stage !== 'players' || !fixtures || todo.length) return;
    const names = [...new Set(legs.filter((l) => l.player).map((l) => l.player!))];
    const r = resolveEntities(ask.text, [], names);
    if (r.players.length) {
      const cur = (spRef.current.get('jug') || '').split('|').filter(Boolean);
      setMany({ jug: ask.intent.remove ? cur.filter((p) => !r.players.includes(p)).join('|') || null : r.players.join('|') });
    }
    setAsk({ ...ask, stage: 'done', found: [...ask.found, ...r.players] });
  }, [ask, fixtures, todo.length, legs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // al terminar, baja a la combinada
  useEffect(() => { if (ask?.stage === 'done') setTimeout(() => document.querySelector('.cb-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150); }, [ask?.stage]);
  const summary = ask ? [
    ...ask.intent.understood,
    ...(ask.intent.types && !ask.intent.remove ? [ask.intent.types.length >= MARKET_TYPES.length ? 'todos los mercados' : ask.intent.types.map((t) => MARKET_TYPES.find((m) => m.id === t)!.label.toLowerCase()).join(', ')] : []),
    ...ask.found,
  ] : [];
  const wantN = Number(sp.get('n') || 0);
  const fmtOdd = (x: number) => x.toFixed(2).replace('.', ',');
  const filterLine = [
    date === today ? 'Hoy' : new Date(`${date}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' }),
    from === 0 && to === 24 ? 'todo el día' : `${String(from).padStart(2, '0')}:00–${to === 24 ? '23:59' : `${String(to).padStart(2, '0')}:00`}`,
    leagueSel.length ? `${leagueSel.length} liga${leagueSel.length > 1 ? 's' : ''}` : 'todas las ligas',
    team ? `equipo: ${team}` : '', sp.get('pt') ? `${sp.get('pt')!.split(',').length} partido(s) fijado(s)` : '', sp.get('jug') ? `jugador: ${sp.get('jug')!.split('|').join(', ')}` : '',
    sp.get('cuota') ? `cuota ~${sp.get('cuota')}` : `${sp.get('n') || 4} selecciones`, sp.get('nivel') ? `nivel ${sp.get('nivel')}` : '',
    sp.get('pm') === 'all' ? 'sin límite por partido' : sp.get('pm') ? `hasta ${sp.get('pm')} por partido` : '', sp.get('mis') ? 'mis equipos' : '', sp.get('fav') ? 'mis ligas' : '',
  ].filter(Boolean).join(' · ');

  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 1));
  return (
    <div className="page picks-page">
      <Link to="/" className="back"><ArrowLeft size={16} />Partidos</Link>
      <header className="lp-head">
        <h1>Combinadas</h1>
        <p className="muted">Pídela con tus palabras o ajusta los filtros. Todo sale de los datos de la app: goles, córners, tarjetas, remates, tiros a puerta y jugadores.</p>
      </header>

      <>
      <section className="ask card">
        <form className="ask-form" onSubmit={(e) => { e.preventDefault(); submit(q); }}>
          <Sparkles size={18} className="ask-ic" />
          <textarea value={q} onChange={(e) => setQ(e.target.value)} rows={2} placeholder="Ej.: combinada segura de córners y tarjetas para hoy de 16 a 20 con partidos de LaLiga"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(q); } }} aria-label="Pide tu combinada" />
          <button type="submit" className="ask-send" aria-label="Crear combinada" disabled={!q.trim()}><Send size={18} /></button>
        </form>
        {ask ? (
          <div className="ask-reply">
            <p className="ask-you">«{ask.text}»</p>
            {summary.length > 0 ? <div className="ask-chips">{summary.map((x, i) => <span key={i}>{x}</span>)}</div> : <p className="muted ask-small">No he reconocido nada nuevo en el texto: uso tus filtros actuales.</p>}
            {!ask.intent.fresh && <p className="muted ask-small">Filtros activos: {filterLine}. Lo que no nombras se respeta; escribe «empezar de cero» para resetear.</p>}
            {ask.warn.map((w) => <p key={w} className="ask-warn">{w}</p>)}
            <p className="ask-done">
              {ask.stage !== 'done' || result?.pending ? <><RefreshCw size={14} className="spin" /> {ask.stage === 'teams' ? 'Buscando partidos…' : 'Analizando partidos…'}</>
                : result && result.count > 0 ? <><Check size={15} /> Te he armado <b>{wantN && result.count < wantN && !sp.get('cuota') ? `${result.count} de ${wantN}` : result.count} {result.count === 1 ? 'selección' : 'selecciones'}</b>{wantN && result.count < wantN && !sp.get('cuota') ? ' (abajo te digo por qué)' : ''} · cuota justa <b>{fmtOdd(result.odd)}</b> · {Math.round(result.p * 100)}% de acertar. Está abajo.</>
                : <>No he podido armar una combinada con eso. Prueba con otro día, más horas u otros mercados.</>}
            </p>
            <button className="link ask-new" onClick={() => { setAsk(null); setQ(''); }}>Ver ejemplos</button>
          </div>
        ) : (
          <div className="ask-ex">{EXAMPLES.map((e) => <button key={e} onClick={() => { setQ(e); submit(e); }}>{e}</button>)}</div>
        )}
      </section>

      <FilterBar scope="combinadas" member onOpen={() => setShowFilters(true)} leagueName={leagueName} />
      <FilterSheet open={showFilters} onClose={() => setShowFilters(false)} title="Filtros de la combinada"
        cta={`Aplicar a combinada (${capped ? MAX_AUTO : candidates.length} partidos)`}>
        <FSection title="Día" keys={['date']}>
          <div className="fchips">
            {days.map((d) => <button key={d} className={`fopt ${d === dateRaw ? 'on' : ''}`} onClick={() => set('date', d === today ? null : d)}>{d === today ? 'Hoy' : d === addDays(today, 1) ? 'Mañana' : d === addDays(today, -1) ? 'Ayer' : ((x) => x[0].toUpperCase() + x.slice(1))(new Date(`${d}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' }))}</button>)}
            <button className={`fopt ${dateRaw === 'finde' ? 'on' : ''}`} onClick={() => set('date', 'finde')}>Fin de semana</button>
          </div>
        </FSection>
        <FSection title="Horas" keys={['de', 'a']}><TimeSlots /></FSection>
        <FSection title="Ligas" keys={['ligas']}><LeaguePicker leagues={leagues.map((l) => ({ ...l, regional: isRegionalLeague(l.id) }))} /></FSection>
        <FSection title="Equipo" keys={['eq', 'mis']}>
          <div className="pk-team">
            <label className="lp-search pk-team-in"><Search size={17} /><input list="pk-teams" value={team} onChange={(e) => set('eq', e.target.value)} placeholder="Ej. Betis, Xerez…" aria-label="Filtrar por equipo" />{team && <button onClick={() => set('eq', null)} aria-label="Borrar equipo"><X size={16} /></button>}</label>
            <datalist id="pk-teams">{teamNames.map((n) => <option key={n} value={n} />)}</datalist>
          </div>
          <div className="fchips">
            <FToggle k="mis" label={<><Star size={13} />Mis equipos{favs.teams.length ? ` (${favs.teams.length})` : ''}</>} disabled={favs.teams.length ? undefined : 'Añade equipos a favoritos desde su ficha'} />
            <FToggle k="fav" label="Mis ligas" />
            <button className={`fopt ${pending ? 'on' : ''}`} onClick={() => set('pend', pending ? '0' : null)}>Solo sin empezar</button>
          </div>
        </FSection>
        <div id="fs-combo" />
      </FilterSheet>

      <div className="pk-modes" role="tablist" aria-label="Modo">
        <button role="tab" aria-selected={mode === 'combo'} className={mode === 'combo' ? 'on' : ''} onClick={() => setMode('combo')}><Layers size={15} />Combinada</button>
        <button role="tab" aria-selected={mode === 'guiones'} className={mode === 'guiones' ? 'on' : ''} onClick={() => setMode('guiones')}><Clapperboard size={15} />Guiones tácticos</button>
      </div>
      {mode === 'guiones' && <ScriptsQuick fixtures={candidates} pending={candidates.length - done} />}

      <div hidden={mode !== 'combo'}>
      <ComboBuilder sp={sp} set={set} setMany={setMany} fixtures={fixtures} err={err} candidates={base} leagues={leagues} collapsed={!showFilters} onResult={setResult} lockAdvanced={onlyRegional}
        scoped={candidates} legs={legs} done={done} noData={candidates.filter((f) => probs.has(String(f.id)) && !(probs.get(String(f.id))?.legs.length))}
        lineupOk={lineupOk} matchInfo={matchInfo} jointOf={jointOf}
        capped={capped ? { shown: MAX_AUTO, total: base.length, all: () => setAnalyzeAll(true) } : undefined}
        onRetry={() => { candidates.forEach((f) => { const k = String(f.id); if (!probs.get(k)?.legs.length) { probs.delete(k); retried.delete(k); } }); bump((x) => x + 1); }} />
      </div>
      </>
      <p className="muted pk-note">Las probabilidades salen del modelo estadístico de la app. Son orientativas, no una garantía.</p>
    </div>
  );
}

/** Modo rápido: los guiones tácticos de los partidos analizados, listos para cargar en la combinada. */
function ScriptsQuick({ fixtures, pending }: { fixtures: Fixture[]; pending: number }) {
  const list = fixtures.map((f) => ({ f, e: probs.get(String(f.id)) })).filter((x) => x.e?.ctx && !x.f.status.live && !x.f.status.finished)
    .sort((x, y) => Date.parse(x.f.date) - Date.parse(y.f.date)).slice(0, 12);
  const rows = list.map(({ f, e }) => { let sc: MatchScript[] = []; try { sc = matchScripts(e!.ctx!.f, e!.ctx!.a, e!.ctx!.mk, e!.legs); } catch { /* sin guiones */ } return { f, sc }; }).filter((r) => r.sc.length);
  return (
    <section className="gs gs-quick">
      <div className="gs-top"><h3><Clapperboard size={18} />Guiones tácticos</h3><small className="muted">Los escenarios más probables de cada partido de tu filtro. Toca «Cargar guion» para llevarlo al constructor.</small></div>
      {pending > 0 && <p className="muted"><RefreshCw size={14} className="spin" /> Analizando {pending} {pending === 1 ? 'partido' : 'partidos'}…</p>}
      {!rows.length && !pending && <p className="muted">No hay partidos sin empezar con datos en tu filtro.</p>}
      {rows.map(({ f, sc }) => (
        <div key={f.id} className="gs-match">
          <Link to={`/match/${f.id}`} className="cb-ghead"><span className="cb-gtime">{fmtTime(f.date)}</span><span className="cb-gteams"><b>{f.home.name} - {f.away.name}</b><small>{f.league.name}</small></span></Link>
          <div className="gs-list gs-row">{sc.map((s) => <ScriptCard key={s.id} s={s} date={f.date} compact />)}</div>
        </div>
      ))}
    </section>
  );
}
