import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Hand, ArrowLeft, BarChart3, Clock3, Gauge, History, LayoutList, ListOrdered, MapPin, Shirt, Sparkles, Target, Timer, User, Users } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { api, type Analysis, type MatchDetail } from '../api';
import { track } from '../lib/track';
import { buildMarkets, insights } from '../lib/model';
import { Crest, LiveDot, ProbTriple, Skeleton, StatusBadge, Empty, fmtTime, teamColor } from '../components/ui';
import { flagOf } from './Home';
import { SummaryTab, FoulsTab, MarketsTab, StatsTab, EventsTab, LineupsTab, PlayersTab, MinutesTab, H2HTab, TableTab } from '../components/MatchTabs';

const TABS = [
  ['resumen', 'Resumen', Sparkles], ['mercados', 'Mercados', Target], ['stats', 'Estadísticas', BarChart3], ['eventos', 'Eventos', Timer],
  ['alineaciones', 'Alineaciones', Shirt], ['jugadores', 'Jugadores', Users], ['faltas', 'Faltas', Hand], ['minutos', 'Minutos', Clock3], ['h2h', 'H2H', History], ['tabla', 'Clasificación', ListOrdered],
] as const;
export type TabKey = (typeof TABS)[number][0];

export default function Match() {
  const { id } = useParams();
  const [m, setM] = useState<MatchDetail | null>(null);
  const [a, setA] = useState<Analysis | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>('resumen');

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

  const mk = useMemo(() => (a ? buildMarkets(a, m || undefined) : null), [a, m]);
  const ins = useMemo(() => (a && mk ? insights(a, mk) : []), [a, mk]);

  if (err && !m) return <div className="page"><Empty>⚠️ {err}</Empty></div>;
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
          <span>{f.league.logo ? <img src={f.league.logo} alt="" /> : flagOf(f.league.country)} {f.league.name} · {f.league.round?.replace('Regular Season - ', 'Jornada ')}</span>
          <span className="muted">{f.venue?.name && <><MapPin size={13} />{f.venue.name}</>} {f.referee && <> · <User size={13} />{f.referee}</>}</span>
        </div>
        <div className="hero-main">
          <div className="hero-team">
            <Crest team={f.home} size={96} /><h2>{f.home.name}</h2>
            <ul className="scorers">{side(f.home.id).map((s, i) => <li key={i} className={s.k}>{s.k === 'g' ? '⚽' : '🟥'} {s.txt}</li>)}</ul>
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
            <Crest team={f.away} size={96} /><h2>{f.away.name}</h2>
            <ul className="scorers">{side(f.away.id).map((s, i) => <li key={i} className={s.k}>{s.k === 'g' ? '⚽' : '🟥'} {s.txt}</li>)}</ul>
          </div>
        </div>
        {mk ? (
          <div className="hero-model">
            <div className="hm-label"><Gauge size={14} />{mk.live ? <>Modelo en vivo <LiveDot /></> : 'Probabilidad del modelo'}</div>
            <ProbTriple p1={mk.p1} pX={mk.pX} p2={mk.p2} labels={[f.home.name, 'Empate', f.away.name]} />
            <div className="hm-xg"><span>xG esperado <b>{mk.lambdaHome.toFixed(2)}</b></span><span>Goles totales <b>{(mk.lambdaHome + mk.lambdaAway).toFixed(2)}</b></span><span>xG esperado <b>{mk.lambdaAway.toFixed(2)}</b></span></div>
          </div>
        ) : <div className="hero-model"><Skeleton h={60} /></div>}
      </motion.section>

      <nav className="tabs">
        {TABS.map(([k, label, Icon]) => (
          <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>
            <Icon size={15} />{label}{tab === k && <motion.span layoutId="tabline" className="tabline" />}
          </button>
        ))}
      </nav>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
          {!a && ['resumen', 'mercados', 'faltas', 'minutos', 'h2h', 'tabla'].includes(tab) ? <Skeleton h={400} /> : (
            <>
              {tab === 'resumen' && a && mk && <SummaryTab m={m} a={a} mk={mk} ins={ins} go={setTab} />}
              {tab === 'mercados' && a && mk && <MarketsTab m={m} mk={mk} book={a.book} />}
              {tab === 'stats' && <StatsTab m={m} a={a} />}
              {tab === 'eventos' && <EventsTab m={m} />}
              {tab === 'alineaciones' && <LineupsTab m={m} a={a} />}
              {tab === 'jugadores' && <PlayersTab m={m} mk={mk} />}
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
