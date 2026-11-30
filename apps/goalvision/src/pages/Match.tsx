import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Gavel, Hand, ArrowLeft, BarChart3, Clock3, Gauge, History, LayoutList, ListOrdered, MapPin, Shirt, Sparkles, Target, Timer, User, Users } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { api, type Analysis, type MatchDetail } from '../api';
import { track } from '../lib/track';
import { buildMarkets, insights } from '../lib/model';
import { Crest, LiveDot, ProbTriple, Skeleton, StatusBadge, Empty, fmtTime, teamColor } from '../components/ui';
import { Flag } from '../components/Icons';
import { RefereeTab } from '../components/RefereeTab';
import { backfillLeague, refereeStats, type BackfillProgress, type RefStats } from '../lib/extra';
import { CardIcon, GoalIcon } from '../components/Icons';
// @ts-expect-error módulo JS
import { backfillReferees as lpBackfill } from '../data/lapreferente.js';
import { MemberGate, useMember } from '../components/MemberGate';
import { SummaryTab, FoulsTab, MarketsTab, StatsTab, EventsTab, PlayersTab, MinutesTab, H2HTab, TableTab } from '../components/MatchTabs';
import MatchHighlightsCard from '../components/match/MatchHighlightsCard';
import TacticalLineupPitch from '../components/match/TacticalLineupPitch';
import MatchScripts from '../components/match/MatchScripts';
import PlayerMatchupCard from '../components/match/PlayerMatchupCard';
import { legsFor } from '../lib/combo';

const TABS = [
  ['resumen', 'Resumen', Sparkles], ['mercados', 'Mercados', Target], ['stats', 'Estadísticas', BarChart3], ['eventos', 'Eventos', Timer],
  ['alineaciones', 'Alineaciones', Shirt], ['jugadores', 'Jugadores', Users], ['faltas', 'Faltas', Hand], ['arbitro', 'Árbitro', Gavel], ['minutos', 'Minutos', Clock3], ['h2h', 'H2H', History], ['tabla', 'Clasificación', ListOrdered],
] as const;
export type TabKey = (typeof TABS)[number][0];
const BET_TABS: TabKey[] = ['resumen', 'mercados', 'faltas'];

/** Enlace a la ficha del equipo según la fuente del partido. */
function teamHref(f: MatchDetail['fixture'], teamId: number) {
  if (f.lp) return `/equipo/lp_${teamId}_${f.lp.compId}`;
  if (String(f.id).startsWith('fm_')) return `/equipo/fm_${teamId}`;
  return `/equipo/q_${encodeURIComponent(teamId === f.home.id ? f.home.name : f.away.name)}`;
}

export default function Match() {
  const { id } = useParams();
  const [m, setM] = useState<MatchDetail | null>(null);
  const [a, setA] = useState<Analysis | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const member = useMember();
  const [tab, setTab] = useState<TabKey>(member ? 'resumen' : 'eventos');
  useEffect(() => { if (!member && BET_TABS.includes(tab)) setTab('eventos'); }, [member, tab]);

  useEffect(() => {
    let alive = true; setM(null); setA(null); setErr(null);
    api.match(id!).then((x) => alive && setM(x)).catch((e) => alive && setErr(e.message));
    api.analysis(id!).then((x) => alive && setA(x)).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [id]);

  const fid = m?.fixture.id;
  useEffect(() => { if (m) track('match', `${m.fixture.home.name} - ${m.fixture.away.name} · ${m.fixture.league.name}`); }, [fid]); // eslint-disable-line react-hooks/exhaustive-deps

  // refresco en vivo
  useEffect(() => {
    if (!m?.fixture.status.live) return;
    const t = setInterval(() => api.match(id!).then(setM).catch(() => {}), 30000);
    return () => clearInterval(t);
  }, [id, m?.fixture.status.live]);

  // ---- árbitro: estadísticas desde D1 y relleno de la liga en segundo plano ----
  const [rs, setRs] = useState<RefStats | null>(null);
  const [rsLoading, setRsLoading] = useState(false);
  const [bf, setBf] = useState<BackfillProgress | null>(null);
  const refInfo = m?.fixture.refereeInfo || (m?.fixture.referee ? { name: m.fixture.referee, id: null } : null);
  const refKey = refInfo ? `${refInfo.id ?? ''}|${refInfo.name}` : '';
  const fmLeague = m?.fixture.fm?.leagueId ?? null;
  const lpComp = m?.fixture.lp?.compId ?? null;
  const refLeague = fmLeague ?? (lpComp ? 700000 + lpComp : null);
  const loadRef = useCallback(async () => {
    if (!refInfo) return null;
    const s = await refereeStats(refInfo, refLeague).catch(() => null);
    setRs(s); return s;
  }, [refKey, refLeague]); // eslint-disable-line react-hooks/exhaustive-deps
  const runBackfill = useCallback(async (max: number) => {
    if ((!fmLeague && !lpComp) || bf) return;
    setBf({ done: 0, todo: 0, total: 0, missing: 0 });
    await (fmLeague ? backfillLeague(fmLeague, { max, onProgress: setBf }) : lpBackfill(lpComp, { max, onProgress: setBf })).catch(() => null);
    setBf(null); await loadRef();
  }, [fmLeague, lpComp, bf, loadRef]);
  useEffect(() => {
    if (!refKey) { setRs(null); return; }
    let alive = true; setRsLoading(true);
    loadRef().then((s) => { if (!alive) return; setRsLoading(false); if ((s?.n ?? 0) < 8 && (fmLeague || lpComp)) runBackfill(25); });
    return () => { alive = false; };
  }, [refKey, refLeague]); // eslint-disable-line react-hooks/exhaustive-deps

  // factor del árbitro (con prudencia: se encoge hacia 1 si tiene pocos partidos)
  const refF = useMemo(() => {
    if (!rs || rs.n < 3 || !rs.league || rs.league.n < 30) return {};
    const shrink = (v: number | null, lg: number | null) => (v == null || !lg ? 1 : Math.max(0.75, Math.min(1.35, ((rs.n * v + 8 * lg) / (rs.n + 8)) / lg)));
    return { refCardsF: shrink(rs.yellow, rs.league.yellow), refFoulsF: shrink(rs.fouls, rs.league.fouls) };
  }, [rs]);
  const mk = useMemo(() => (a ? buildMarkets(a, m || undefined, refF) : null), [a, m, refF]);
  // selecciones del partido (mismas que Combinadas) para los guiones tácticos
  const legs = useMemo(() => { if (!a || !mk || !m) return []; try { return legsFor(m.fixture, a, mk, m.lineups?.length ? m.lineups : null); } catch { return []; } }, [a, mk, m]);
  const ins = useMemo(() => (a && mk ? insights(a, mk) : []), [a, mk]);

  if (err && !m) return <div className="page"><Empty>{err}</Empty></div>;
  if (!m) return <div className="page"><Skeleton h={260} /><Skeleton h={400} /></div>;
  const f = m.fixture;
  const goals = m.events.filter((e) => e.type === 'Goal' && e.detail !== 'Missed Penalty');
  const reds = m.events.filter((e) => e.type === 'Card' && e.detail.includes('Red'));
  const side = (tid: number) => [...goals.filter((g) => g.teamId === tid).map((g) => ({ k: 'g', txt: `${g.player?.name} ${g.minute}'${g.detail === 'Penalty' ? ' (p)' : g.detail === 'Own Goal' ? ' (pp)' : ''}` })), ...reds.filter((r) => r.teamId === tid).map((r) => ({ k: 'r', txt: `${r.player?.name} ${r.minute}'` }))];

  return (
    <div className="page match" style={{ ['--ch' as string]: teamColor(f.home), ['--ca' as string]: teamColor(f.away) }}>
      <Link to="/" className="back"><ArrowLeft size={16} />Partidos</Link>

      <motion.section className="hero" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="hero-bg" />
        <div className="hero-meta">
          <span>{f.league.logo ? <img src={f.league.logo} alt="" /> : <Flag country={f.league.country} size={12} />} {f.league.name} · {f.league.round?.replace('Regular Season - ', 'Jornada ')}</span>
          <span className="muted">{f.venue?.name && <><MapPin size={13} />{f.venue.name}</>} {f.referee && <> · <button className="link hero-ref" onClick={() => setTab('arbitro')}><User size={13} />{f.referee}{rs && rs.n > 0 && rs.yellow != null && <em> · {rs.yellow.toFixed(1)} amarillas/partido</em>}</button></>}</span>
        </div>
        <div className="hero-main">
          <div className="hero-team">
            <Link to={teamHref(f, f.home.id)} className="hero-tlink"><Crest team={f.home} size={96} /><h2>{f.home.name}</h2></Link>
            <ul className="scorers">{side(f.home.id).map((s, i) => <li key={i} className={s.k}>{s.k === 'g' ? <GoalIcon size={12} /> : <CardIcon red sm />} {s.txt}</li>)}</ul>
          </div>
          <div className="hero-score">
            {f.status.live || f.status.finished
              ? <div className="big-score"><span>{f.goals.home}</span><i>-</i><span>{f.goals.away}</span></div>
              : <div className="big-score kickoff">{fmtTime(f.date)}<small>{new Date(f.date).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</small></div>}
            <StatusBadge f={f} />
            {f.halftime && f.halftime.home != null && <small className="muted">Descanso {f.halftime.home}-{f.halftime.away}</small>}
            {f.status.live && <div className="live-progress"><div style={{ width: `${Math.min(100, ((f.status.elapsed || 0) / 90) * 100)}%` }} /></div>}
          </div>
          <div className="hero-team">
            <Link to={teamHref(f, f.away.id)} className="hero-tlink"><Crest team={f.away} size={96} /><h2>{f.away.name}</h2></Link>
            <ul className="scorers">{side(f.away.id).map((s, i) => <li key={i} className={s.k}>{s.k === 'g' ? <GoalIcon size={12} /> : <CardIcon red sm />} {s.txt}</li>)}</ul>
          </div>
        </div>
        {!member ? (
          <div className="hero-model"><MemberGate compact title="Probabilidades y mercados" text="Crea tu perfil para ver quién es favorito, mercados y cuotas justas" /></div>
        ) : mk ? (
          <div className="hero-model">
            <div className="hm-label"><Gauge size={14} />{mk.live ? <>Modelo en vivo <LiveDot /></> : 'Probabilidad del modelo'}</div>
            <ProbTriple p1={mk.p1} pX={mk.pX} p2={mk.p2} labels={[f.home.name, 'Empate', f.away.name]} />
            <div className="hm-xg"><span>xG esperado <b>{mk.lambdaHome.toFixed(2)}</b></span><span>Goles totales <b>{(mk.lambdaHome + mk.lambdaAway).toFixed(2)}</b></span><span>xG esperado <b>{mk.lambdaAway.toFixed(2)}</b></span></div>
          </div>
        ) : <div className="hero-model"><Skeleton h={60} /></div>}
      </motion.section>

      <MatchHighlightsCard m={m} a={a} mk={mk} rs={rs} member={member} />

      <nav className="tabs">
        {TABS.filter(([k]) => member || !BET_TABS.includes(k)).map(([k, label, Icon]) => (
          <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>
            <Icon size={15} />{label}{tab === k && <motion.span layoutId="tabline" className="tabline" />}
          </button>
        ))}
      </nav>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
          {!a && ['resumen', 'mercados', 'faltas', 'minutos', 'h2h', 'tabla'].includes(tab) ? <Skeleton h={400} /> : (
            <>
              {tab === 'resumen' && a && mk && <><PlayerMatchupCard m={m} a={a} mk={mk} member={member} /><SummaryTab m={m} a={a} mk={mk} ins={ins} go={setTab} rs={rs} /></>}
              {tab === 'mercados' && a && mk && <><MatchScripts f={m.fixture} a={a} mk={mk} legs={legs} /><MarketsTab m={m} mk={mk} book={a.book} a={a} rs={rs} /></>}
              {tab === 'arbitro' && <RefereeTab m={m} rs={rs} loading={rsLoading} progress={bf} onMore={fmLeague || lpComp ? () => runBackfill(60) : undefined} />}
              {tab === 'stats' && <StatsTab m={m} a={a} rs={rs} />}
              {tab === 'eventos' && <EventsTab m={m} />}
              {tab === 'alineaciones' && <TacticalLineupPitch m={m} a={a} mk={member ? mk : null} member={member} />}
              {tab === 'jugadores' && <PlayersTab m={m} mk={member ? mk : null} a={a} member={member} />}
              {tab === 'minutos' && a && <MinutesTab a={a} />}
              {tab === 'faltas' && a && mk && <FoulsTab m={m} a={a} mk={mk} />}
              {tab === 'h2h' && a && <H2HTab a={a} />}
              {tab === 'tabla' && a && <TableTab a={a} m={m} />}
            </>
          )}
        </motion.div>
      </AnimatePresence>
      <p className="disclaimer"><LayoutList size={12} /> Probabilidades estimadas por un modelo estadístico (Poisson + Dixon-Coles). Son orientativas, no garantizan resultados. +18 · Juega con responsabilidad.</p>
    </div>
  );
}
