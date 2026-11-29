import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowDownRight, Hand, Ban, CircleDot, Clock, Crosshair, Flag, Flame, History, Repeat, Shield, Sparkles, Target, TrendingUp, Trophy, X, Zap } from 'lucide-react';
import { Bar, BarChart, Legend, PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { motion } from 'framer-motion';
import { api, type BookOdds, type Analysis, type Fixture, type LineupPlayer, type MatchDetail, type PlayerLine, type PlayerSeason, type Recent, type TeamProfile } from '../api';
import { buildMarkets, fairOdd, pct, playerProps, topPicks, type Insight, type Markets } from '../lib/model';
import { MemberGate, useMember } from './MemberGate';
import { Avatar, Card, Crest, Empty, FormPills, Ring, StatBar, fmtDate, teamColor } from './ui';
import { useLocal, useIsMobile } from '../lib/useLocal';
import { useTicket } from '../lib/ticket';
import { Plus, Check } from 'lucide-react';
import type { SquadPlayer } from '../api';
import type { TabKey } from '../pages/Match';
import { MarketDetail, type MarketPick } from './MarketDetail';
import type { RefStats } from '../lib/extra';
import { GoalIcon } from './Icons';
import DetailedMatchStats from './match/DetailedMatchStats';
import PlayerBetDrawer from './match/PlayerBetDrawer';

const ICON: Record<string, React.ReactNode> = { flame: <Flame size={16} />, shield: <Shield size={16} />, swap: <Repeat size={16} />, trend: <TrendingUp size={16} />, down: <ArrowDownRight size={16} />, clock: <Clock size={16} />, card: <span className="ico-card" />, ban: <Ban size={16} />, history: <History size={16} />, flag: <Flag size={16} />, whistle: <span className="ico-whistle">🫳</span> };
const tip = { contentStyle: { background: '#0f1522', border: '1px solid #253047', borderRadius: 10, fontSize: 12 }, cursor: { fill: 'rgba(255,255,255,.04)' } };

// ============ RESUMEN ============
export function SummaryTab({ m, a, mk, ins, go, rs }: { m: MatchDetail; a: Analysis; mk: Markets; ins: Insight[]; go: (t: TabKey) => void; rs?: RefStats | null }) {
  const f = m.fixture; const H = f.home.name, A = f.away.name;
  const picks = topPicks(mk, H, A);
  const [detail, setDetail] = useState<MarketPick | null>(null);
  const tk = useTicket(); const matchLabel = `${H} - ${A}`;
  return (
    <div className="grid-2">
      {detail && <MarketDetail pick={detail} a={a} mk={mk} rs={rs} onClose={() => setDetail(null)} />}
      <div className="col">
        <Card title="Picks del modelo" icon={<Sparkles size={16} />} right={<button className="link" onClick={() => go('mercados')}>Todos los mercados →</button>}>
          <div className="picks">
            {picks.map((p, i) => (
              <motion.div key={p.group + p.label} className="pick" initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}>
                <Ring value={p.p} size={54} color={p.p > 0.7 ? 'var(--lime)' : p.p > 0.6 ? 'var(--cyan)' : 'var(--amber)'} />
                <button className="pick-txt" onClick={() => setDetail({ id: p.id, label: p.label, group: p.group, p: p.p, odd: mk.live ? null : a.book?.odds[p.id] ?? null })} title="Ver estadísticas de esta apuesta"><small>{p.group}</small><b>{p.label}</b><em>Ver detalle →</em></button>
                <div className="pick-odd"><small>Cuota justa</small><b>{fairOdd(p.p)}</b></div>
                <AddBtn on={tk.has(`${f.id}|${p.group}|${p.label}`)} onClick={() => tk.toggle({ key: `${f.id}|${p.group}|${p.label}`, fixtureId: f.id, match: matchLabel, market: `${p.group}: ${p.label}`, p: p.p, odd: null, live: mk.live })} />
              </motion.div>
            ))}
          </div>
        </Card>
        {a.book && <ValueCard mk={mk.live ? buildMarkets(a) : mk} live={mk.live || f.status.finished} book={a.book} H={H} A={A} go={go} />}
        <Card title="Claves para apostar" icon={<Zap size={16} />}>
          <div className="insights">
            {ins.length === 0 && <Empty>No hay suficientes datos históricos.</Empty>}
            {ins.map((x, i) => <div key={i} className={`insight t-${x.tone}`}><span className="ins-ico">{ICON[x.icon]}</span><div><b>{x.title}</b><p>{x.text}</p></div></div>)}
          </div>
        </Card>
        <Card title="Comparativa" icon={<Crosshair size={16} />}><TeamRadar a={a} /></Card>
      </div>
      <div className="col">
        <Card title="Mercados rápidos" icon={<Trophy size={16} />}>
          <div className="quick">
            <QuickStat label="Ambos marcan" p={mk.btts} />
            <QuickStat label="Más de 1.5 goles" p={mk.overs[1].over} />
            <QuickStat label="Más de 2.5 goles" p={mk.overs[2].over} />
            <QuickStat label="Más de 3.5 goles" p={mk.overs[3].over} />
            {mk.corners && <QuickStat label="Más de 9.5 córners" p={mk.corners.lines.find((l) => l.line === 9.5)!.over} />}
            {mk.cards && <QuickStat label="Más de 3.5 tarjetas" p={mk.cards.lines.find((l) => l.line === 3.5)!.over} />}
          </div>
          <div className="exp-row">
            <div><small>Córners esperados</small><b>{mk.corners ? mk.corners.total.toFixed(1) : '—'}</b>{mk.corners && <em>{mk.corners.expHome.toFixed(1)} · {mk.corners.expAway.toFixed(1)}</em>}</div>
            <div><small>Amarillas esperadas</small><b>{mk.cards ? mk.cards.total.toFixed(1) : '—'}</b>{mk.cards && <em>{mk.cards.expHome.toFixed(1)} · {mk.cards.expAway.toFixed(1)}</em>}</div>
            <div><small>Marcador más probable</small><b>{mk.topScores[0].h}-{mk.topScores[0].a}</b><em>{pct(mk.topScores[0].p, 1)}</em></div>
          </div>
        </Card>
        <Card title="Forma reciente" icon={<TrendingUp size={16} />}>
          <FormBlock t={a.home} />
          <FormBlock t={a.away} />
        </Card>
        {a.prediction && <Card title="Predicción del proveedor" icon={<Sparkles size={16} />}><p className="pad">{a.prediction.advice}</p><div className="pad small muted">1 {a.prediction.percent.home} · X {a.prediction.percent.draw} · 2 {a.prediction.percent.away}</div></Card>}
        <Card title="Bajas y dudas" icon={<AlertTriangle size={16} />}>
          {a.injuries.length === 0 ? <Empty>Sin bajas reportadas.</Empty> : (
            <div className="injuries">
              {[a.home.team, a.away.team].map((t) => (
                <div key={t.id}>
                  <div className="inj-team"><Crest team={t} size={18} />{t.name}</div>
                  {a.injuries.filter((i) => i.teamId === t.id).map((i) => <div className="inj" key={i.player.id}><Avatar name={i.player.name} photo={i.player.photo} size={30} /><div><b>{i.player.name}</b><small>{i.reason}</small></div><span className={`tag ${i.type === 'Missing Fixture' ? 'tag-red' : 'tag-amber'}`}>{i.type === 'Missing Fixture' ? 'Baja' : 'Duda'}</span></div>)}
                  {a.injuries.filter((i) => i.teamId === t.id).length === 0 && <small className="muted">Sin bajas</small>}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

// Valor según la casa de apuestas: probabilidad del modelo × cuota real
function ValueCard({ mk, book, H, A, go, live }: { mk: Markets; book: BookOdds; H: string; A: string; go: (t: TabKey) => void; live?: boolean }) {
  const P: Record<string, [string, number]> = { '1': [`Gana ${H}`, mk.p1], X: ['Empate', mk.pX], '2': [`Gana ${A}`, mk.p2] };
  mk.overs.forEach((o) => { P[`o${o.line}`] = [`Más de ${o.line} goles`, o.over]; P[`u${o.line}`] = [`Menos de ${o.line} goles`, o.under]; });
  const rows = Object.entries(book.odds).filter(([k]) => P[k]).map(([k, odd]) => { const [label, p] = P[k]; return { k, label, p, odd, ev: p * odd - 1, implied: 1 / odd }; }).sort((x, y) => y.ev - x.ev);
  if (!rows.length) return null;
  return (
    <Card title={<>Modelo vs {book.source}{live && <small className="muted"> · prepartido</small>}</>} icon={<Target size={16} />} right={<button className="link" onClick={() => go('mercados')}>Ver mercados →</button>}>
      <div className="vtable">
        <div className="vrow vhead"><span>Mercado</span><span>Cuota</span><span>Casa</span><span>Modelo</span><span>EV</span></div>
        {rows.map((r) => (
          <div key={r.k} className={`vrow ${r.ev > 0.03 ? 'pos' : r.ev < -0.05 ? 'neg' : ''}`}>
            <span>{r.label}</span><b>{r.odd.toFixed(2)}</b><span className="muted">{pct(r.implied)}</span><span>{pct(r.p)}</span><b className="ev">{r.ev > 0 ? '+' : ''}{(r.ev * 100).toFixed(1)}%</b>
          </div>
        ))}
      </div>
      <p className="small muted pad">“Casa” = probabilidad implícita en la cuota (incluye su margen). EV positivo = el modelo ve valor.</p>
    </Card>
  );
}

function QuickStat({ label, p }: { label: string; p: number }) {
  return <div className="qs"><div className="qs-top"><span>{label}</span><b>{pct(p)}</b></div><div className="qs-bar"><i style={{ width: pct(p) }} className={p > 0.65 ? 'hi' : p > 0.45 ? 'mid' : 'lo'} /></div><small>cuota justa {fairOdd(p)}</small></div>;
}

function FormBlock({ t }: { t: TeamProfile }) {
  const r = t.recent;
  return (
    <div className="formblock">
      <div className="fb-h"><Crest team={t.team} size={22} /><b>{t.team.name}</b>{t.season?.form && <FormPills form={t.season.form} />}</div>
      <div className="fb-list">
        {r.map((x) => {
          const opp = x.isHome ? x.fixture.away : x.fixture.home; const res = x.gf > x.ga ? 'W' : x.gf < x.ga ? 'L' : 'D';
          return (
            <div className="fb-item" key={x.fixture.id} title={`${x.fixture.home.name} ${x.fixture.goals.home}-${x.fixture.goals.away} ${x.fixture.away.name}`}>
              <span className={`fp fp-${res}`}>{x.gf}-{x.ga}</span><Crest team={opp} size={18} /><small>{x.isHome ? 'C' : 'F'}</small>
              <div className="fb-mini">{x.corners != null && <span><Flag size={10} />{x.corners}</span>}{x.yellow != null && <span><i className="ico-card sm" />{x.yellow}</span>}</div>
            </div>
          );
        })}
        {r.length === 0 && <small className="muted">Sin datos</small>}
      </div>
    </div>
  );
}

const ravg = (r: Recent[], k: keyof Recent) => { const v = r.map((x) => x[k]).filter((x): x is number => typeof x === 'number'); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
function TeamRadar({ a }: { a: Analysis }) {
  const metric = (t: TeamProfile) => {
    const s = t.season, r = t.recent;
    const pts = r.reduce((p, x) => p + (x.gf > x.ga ? 3 : x.gf === x.ga ? 1 : 0), 0) / Math.max(1, r.length * 3);
    return {
      Ataque: Math.min(100, ((s?.gfAvg ?? ravg(r, 'gf')) / 2.6) * 100), Defensa: Math.max(0, 100 - ((s?.gaAvg ?? ravg(r, 'ga')) / 2.6) * 100),
      Córners: Math.min(100, (ravg(r, 'corners') / 8) * 100), Tiros: Math.min(100, (ravg(r, 'shots') / 18) * 100),
      Forma: pts * 100, Disciplina: Math.max(0, 100 - ((s?.yellowAvg ?? ravg(r, 'yellow')) / 4) * 100),
    };
  };
  const h = metric(a.home), w = metric(a.away);
  const data = Object.keys(h).map((k) => ({ k, h: Math.round(h[k as keyof typeof h]), a: Math.round(w[k as keyof typeof w]) }));
  return (
    <div style={{ height: 290 }}>
      <ResponsiveContainer>
        <RadarChart data={data} outerRadius="72%">
          <PolarGrid stroke="#243049" /><PolarAngleAxis dataKey="k" tick={{ fill: '#9aa6bf', fontSize: 12 }} />
          <Radar name={a.home.team.name} dataKey="h" stroke="var(--lime)" fill="var(--lime)" fillOpacity={0.22} />
          <Radar name={a.away.team.name} dataKey="a" stroke="var(--cyan)" fill="var(--cyan)" fillOpacity={0.18} />
          <Legend wrapperStyle={{ fontSize: 12 }} /><Tooltip {...tip} />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ============ MERCADOS ============
export function MarketsTab({ m, mk, book, a, rs }: { m: MatchDetail; mk: Markets; book?: BookOdds | null; a: Analysis; rs?: RefStats | null }) {
  const f = m.fixture; const H = f.home.name, A = f.away.name;
  const [detail, setDetail] = useState<MarketPick | null>(null);
  const [odds, setOdds] = useLocal<Record<string, string>>(`gv.odds.${f.id}`, {});
  const tk = useTicket();
  const Row = ({ id, label, p, group = '' }: { id: string; label: string; p: number; group?: string }) => {
    const pre = mk.live ? undefined : book?.odds[id];
    const val = odds[id] ?? (pre ? pre.toFixed(2) : '');
    const o = parseFloat(String(val).replace(',', '.'));
    const ev = o > 1 ? p * o - 1 : null;
    return (
      <div className={`mkt-row ${ev != null ? (ev > 0 ? 'ev-pos' : 'ev-neg') : ''}`}>
        <button className="mkt-l mkt-link" onClick={() => setDetail({ id, label, group, p, odd: o > 1 ? o : null })} title="Ver estadísticas de esta apuesta">{label}</button>
        <div className="mkt-p"><i style={{ width: pct(p) }} /><b>{pct(p, 1)}</b></div>
        <span className="mkt-fair">{fairOdd(p)}</span>
        <input className={`mkt-in ${pre && odds[id] == null ? 'from-book' : ''}`} title={pre && odds[id] == null ? `Cuota ${book?.source}` : ''} inputMode="decimal" placeholder="cuota" value={val} onChange={(e) => setOdds({ ...odds, [id]: e.target.value })} />
        <span className="mkt-ev">{ev == null ? '' : `${ev > 0 ? '+' : ''}${(ev * 100).toFixed(1)}%`}</span>
        <AddBtn on={tk.has(`${f.id}|${id}`)} onClick={() => tk.toggle({ key: `${f.id}|${id}`, fixtureId: f.id, match: `${H} - ${A}`, market: group ? `${group}: ${label}` : label, p, odd: o > 1 ? o : null, live: mk.live })} />
      </div>
    );
  };
  const Head = () => <div className="mkt-head"><span>Selección</span><span>Probabilidad</span><span>Justa</span><span>Tu cuota</span><span>EV</span><span /></div>;
  return (
    <div className="markets">
      {detail && <MarketDetail pick={detail} a={a} mk={mk} rs={rs} onClose={() => setDetail(null)} />}
      <div className="mkt-note"><Zap size={14} /><b>Toca cualquier opción</b> para ver en cuántos partidos recientes, de la temporada, H2H y del árbitro se habría cumplido. {book && !mk.live ? <>Cuotas precargadas de <b>{book.source}</b> (en cian). Puedes sobrescribirlas con las de tu casa.</> : <>Introduce la cuota de tu casa de apuestas.</>} Si el <b>EV</b> sale en verde, el modelo cree que la cuota paga más de lo que debería.{mk.live && <> Las probabilidades se recalculan con el marcador y el minuto actuales.</>}</div>
      <div className="grid-2">
        <Card title="Resultado final"><Head /><Row id="1" label={`1 · ${H}`} p={mk.p1} /><Row id="X" label="X · Empate" p={mk.pX} /><Row id="2" label={`2 · ${A}`} p={mk.p2} /></Card>
        <Card title="Doble oportunidad"><Head /><Row id="1X" label={`${H} o empate`} p={mk.dc1X} /><Row id="12" label={`${H} o ${A}`} p={mk.dc12} /><Row id="X2" label={`Empate o ${A}`} p={mk.dcX2} /></Card>
        <Card title="Goles · Más/Menos"><Head />{mk.overs.map((o) => <div key={o.line}><Row id={`o${o.line}`} label={`Más de ${o.line}`} p={o.over} /><Row id={`u${o.line}`} label={`Menos de ${o.line}`} p={o.under} /></div>)}</Card>
        <div className="col">
          <Card title="Ambos equipos marcan"><Head /><Row id="bttsY" label="Sí" p={mk.btts} /><Row id="bttsN" label="No" p={1 - mk.btts} /></Card>
          {mk.firstHalf && <Card title={<>1ª parte <small className="muted"> Dixon-Coles · {(mk.firstHalf.lh + mk.firstHalf.la).toFixed(2)} goles esperados</small></>}><Head />
            <Row id="h1_1" group="Descanso" label={`Descanso: ${H}`} p={mk.firstHalf.p1} /><Row id="h1_X" group="Descanso" label="Descanso: empate" p={mk.firstHalf.pX} /><Row id="h1_2" group="Descanso" label={`Descanso: ${A}`} p={mk.firstHalf.p2} />
            {mk.firstHalf.overs.map((o) => <Row key={o.line} id={`h1o${o.line}`} group="1ª parte" label={`Más de ${o.line} goles (1ª p.)`} p={o.over} />)}
          </Card>}
          <Card title={`Goles de ${H}`}><Head />{mk.homeOver.map((o) => <Row key={o.line} id={`h${o.line}`} label={`Más de ${o.line}`} p={o.over} />)}</Card>
          <Card title={`Goles de ${A}`}><Head />{mk.awayOver.map((o) => <Row key={o.line} id={`a${o.line}`} label={`Más de ${o.line}`} p={o.over} />)}</Card>
          <Card title="Hándicap y especiales"><Head />
            <Row id="ah1" label={`${H} -1 (gana por 2+)`} p={mk.ahHomeMinus1} /><Row id="ah2" label={`${A} +1`} p={mk.ahAwayPlus1} />
            <Row id="wtnH" label={`${H} gana a cero`} p={mk.winToNilHome} /><Row id="wtnA" label={`${A} gana a cero`} p={mk.winToNilAway} />
            <Row id="csH" label={`${H} portería a cero`} p={mk.cleanHome} /><Row id="csA" label={`${A} portería a cero`} p={mk.cleanAway} />
          </Card>
        </div>
        <Card title={<>Córners · Más/Menos {mk.corners && <small className="muted"> esperados {mk.corners.total.toFixed(1)}</small>}</>}>
          {mk.corners ? <><Head />{mk.corners.lines.map((l) => <div key={l.line}><Row id={`co${l.line}`} label={`Más de ${l.line}`} p={l.over} /><Row id={`cu${l.line}`} label={`Menos de ${l.line}`} p={1 - l.over} /></div>)}</> : <Empty>Sin datos de córners recientes.</Empty>}
        </Card>
        <Card title={<>Tarjetas · Más/Menos {mk.cards && <small className="muted"> esperadas {mk.cards.total.toFixed(1)}</small>}</>}>
          {mk.cards ? <><Head />{mk.cards.lines.map((l) => <div key={l.line}><Row id={`ko${l.line}`} label={`Más de ${l.line}`} p={l.over} /><Row id={`ku${l.line}`} label={`Menos de ${l.line}`} p={1 - l.over} /></div>)}</> : <Empty>Sin datos de tarjetas.</Empty>}
        </Card>
      </div>
      {mk.fouls && <div className="grid-2">
        <Card title={<>Faltas totales · Más/Menos <small className="muted"> esperadas {mk.fouls.total.toFixed(1)}</small></>}><Head />{mk.fouls.lines.map((l) => <div key={l.line}><Row id={`fo${l.line}`} group="Faltas" label={`Más de ${l.line}`} p={l.over} /><Row id={`fu${l.line}`} group="Faltas" label={`Menos de ${l.line}`} p={1 - l.over} /></div>)}</Card>
        <Card title="Faltas por equipo"><Head />
          {mk.fouls.home.map((l) => <Row key={`h${l.line}`} id={`fh${l.line}`} group={`Faltas ${H}`} label={`${H} más de ${l.line}`} p={l.over} />)}
          {mk.fouls.away.map((l) => <Row key={`a${l.line}`} id={`fa${l.line}`} group={`Faltas ${A}`} label={`${A} más de ${l.line}`} p={l.over} />)}
        </Card>
      </div>}
      <Card title="Resultado exacto · mapa de calor" icon={<CircleDot size={16} />}>
        <ScoreMatrix mk={mk} H={H} A={A} />
      </Card>
    </div>
  );
}

function ScoreMatrix({ mk, H, A }: { mk: Markets; H: string; A: string }) {
  const N = 6; const max = Math.max(...mk.matrix.slice(0, N).flatMap((r) => r.slice(0, N)));
  return (
    <div className="matrix-wrap">
      <div className="matrix-axis-y">{H} →</div>
      <div className="matrix" style={{ gridTemplateColumns: `40px repeat(${N}, 1fr)` }}>
        <span />{Array.from({ length: N }, (_, j) => <span key={j} className="mx-h">{j}</span>)}
        {Array.from({ length: N }, (_, i) => [
          <span key={`r${i}`} className="mx-h">{i}</span>,
          ...Array.from({ length: N }, (_, j) => { const p = mk.matrix[i][j]; return <div key={`${i}-${j}`} className="mx-c" style={{ background: `rgba(255,198,41,${(p / max) * 0.85 + 0.03})`, color: p / max > 0.5 ? '#0a0e14' : undefined }} title={`${i}-${j}: ${pct(p, 1)} · cuota justa ${fairOdd(p)}`}><b>{i}-{j}</b><small>{pct(p, 1)}</small></div>; }),
        ])}
      </div>
      <div className="matrix-axis-x">{A} →</div>
    </div>
  );
}

// ============ ESTADÍSTICAS ============
const STAT_ORDER: [string, string, string?][] = [
  ['expected_goals', 'xG (goles esperados)'], ['Ball Possession', 'Posesión', '%'], ['Total Shots', 'Tiros totales'], ['Shots on Goal', 'Tiros a puerta'], ['Shots off Goal', 'Tiros fuera'], ['Blocked Shots', 'Tiros bloqueados'],
  ['Shots insidebox', 'Tiros dentro del área'], ['Shots outsidebox', 'Tiros fuera del área'], ['Corner Kicks', 'Córners'], ['Offsides', 'Fueras de juego'], ['Fouls', 'Faltas'],
  ['Yellow Cards', 'Tarjetas amarillas'], ['Red Cards', 'Tarjetas rojas'], ['Goalkeeper Saves', 'Paradas'], ['Total passes', 'Pases'], ['Passes accurate', 'Pases precisos'], ['Passes %', 'Precisión de pase', '%'],
];
export function StatsTab({ m, a, rs }: { m: MatchDetail; a: Analysis | null; rs?: RefStats | null }) {
  const f = m.fixture;
  const hs = m.statistics.find((s) => s.teamId === f.home.id)?.stats, as = m.statistics.find((s) => s.teamId === f.away.id)?.stats;
  return (
    <div className="col">
      {hs && as && <Card title="Estadísticas del partido" icon={<CircleDot size={16} />}><TeamsHeader f={f} />{STAT_ORDER.filter(([k]) => k in hs || k in as).map(([k, label, suf]) => <StatBar key={k} label={label} h={hs[k] ?? 0} a={as[k] ?? 0} suffix={suf} />)}</Card>}
      {a ? <DetailedMatchStats f={f} a={a} rs={rs ?? null} /> : <Empty>Cargando estadísticas…</Empty>}
    </div>
  );
}
export function StatsTabOld({ m, a }: { m: MatchDetail; a: Analysis | null }) {
  const f = m.fixture;
  const hs = m.statistics.find((s) => s.teamId === f.home.id)?.stats, as = m.statistics.find((s) => s.teamId === f.away.id)?.stats;
  return (
    <div className="grid-2">
      <Card title={hs ? 'Estadísticas del partido' : 'Estadísticas del partido (aún no disponibles)'} icon={<CircleDot size={16} />}>
        <TeamsHeader f={f} />
        {hs && as ? STAT_ORDER.filter(([k]) => k in hs || k in as).map(([k, label, suf]) => <StatBar key={k} label={label} h={hs[k] ?? 0} a={as[k] ?? 0} suffix={suf} />) : <Empty>Se mostrarán cuando empiece el partido. Mientras, tienes las medias de la temporada →</Empty>}
      </Card>
      <div className="col">
        {a && <Card title="Medias de la temporada y últimos partidos" icon={<TrendingUp size={16} />}>
          <TeamsHeader f={f} />
          <AvgBars a={a} />
        </Card>}
        {a && <Card title="Córners en los últimos partidos" icon={<Flag size={16} />}><RecentChart a={a} k="corners" /></Card>}
        {a && <Card title="Amarillas en los últimos partidos" icon={<span className="ico-card" />}><RecentChart a={a} k="yellow" /></Card>}
      </div>
    </div>
  );
}
function TeamsHeader({ f }: { f: Fixture }) {
  return <div className="teams-h"><span><Crest team={f.home} size={22} />{f.home.name}</span><span>{f.away.name}<Crest team={f.away} size={22} /></span></div>;
}
function AvgBars({ a }: { a: Analysis }) {
  const hs = a.home.season, as = a.away.season, hr = a.home.recent, ar = a.away.recent;
  const rows: [string, number, number, boolean?][] = [
    ['Goles a favor (casa / fuera)', hs?.gfAvgHome ?? ravg(hr, 'gf'), as?.gfAvgAway ?? ravg(ar, 'gf')],
    ['Goles en contra (casa / fuera)', hs?.gaAvgHome ?? ravg(hr, 'ga'), as?.gaAvgAway ?? ravg(ar, 'ga'), true],
    ['xG últimos', ravg(hr, 'xg'), ravg(ar, 'xg')], ['Tiros', ravg(hr, 'shots'), ravg(ar, 'shots')], ['Tiros a puerta', ravg(hr, 'shotsOn'), ravg(ar, 'shotsOn')],
    ['Posesión %', ravg(hr, 'possession'), ravg(ar, 'possession')], ['Córners a favor', ravg(hr, 'corners'), ravg(ar, 'corners')], ['Córners en contra', ravg(hr, 'cornersAgainst'), ravg(ar, 'cornersAgainst'), true],
    ['Amarillas por partido', hs?.yellowAvg ?? ravg(hr, 'yellow'), as?.yellowAvg ?? ravg(ar, 'yellow'), true], ['Faltas', ravg(hr, 'fouls'), ravg(ar, 'fouls'), true],
    ['% porterías a cero', hs?.played ? (hs.cleanSheets / hs.played) * 100 : 0, as?.played ? (as.cleanSheets / as.played) * 100 : 0],
  ];
  return <>{rows.map(([l, h, w, inv]) => <StatBar key={l} label={l} h={Number(h.toFixed(2))} a={Number(w.toFixed(2))} invert={inv} />)}</>;
}
function RecentChart({ a, k }: { a: Analysis; k: 'corners' | 'yellow' }) {
  const n = Math.max(a.home.recent.length, a.away.recent.length);
  const data = Array.from({ length: n }, (_, i) => ({ name: `-${i + 1}`, [a.home.team.name]: a.home.recent[i]?.[k] ?? 0, [a.away.team.name]: a.away.recent[i]?.[k] ?? 0 })).reverse();
  return (
    <div style={{ height: 190 }}>
      <ResponsiveContainer>
        <BarChart data={data} barGap={2}><XAxis dataKey="name" tick={{ fill: '#7d89a3', fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#7d89a3', fontSize: 11 }} axisLine={false} tickLine={false} width={24} allowDecimals={false} />
          <Tooltip {...tip} /><Bar dataKey={a.home.team.name} fill="var(--lime)" radius={[4, 4, 0, 0]} /><Bar dataKey={a.away.team.name} fill="var(--cyan)" radius={[4, 4, 0, 0]} /></BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ============ EVENTOS ============
const evIcon = (t: string, d: string) => t === 'Goal' ? (d === 'Missed Penalty' ? <X size={14} /> : <GoalIcon />) : t === 'Card' ? <i className={`ico-card ${d.includes('Red') ? 'red' : ''}`} /> : t === 'subst' ? <Repeat size={14} /> : <Target size={14} />;
export function EventsTab({ m }: { m: MatchDetail }) {
  const f = m.fixture; const ev = m.events;
  if (!ev.length) return <Card><Empty>Todavía no hay eventos en este partido.</Empty></Card>;
  const maxMin = Math.max(90, ...ev.map((e) => e.minute + (e.extra || 0)));
  return (
    <div className="col">
      <Card title="Línea de tiempo" icon={<Clock size={16} />}>
        <div className="tl">
          <div className="tl-team"><Crest team={f.home} size={18} /></div>
          <div className="tl-track">
            <div className="tl-line" /><div className="tl-ht" style={{ left: `${(45 / maxMin) * 100}%` }}>HT</div>
            {f.status.live && <div className="tl-now" style={{ left: `${((f.status.elapsed || 0) / maxMin) * 100}%` }} />}
            {ev.filter((e) => e.type !== 'subst').map((e, i) => (
              <div key={i} className={`tl-ev ${e.teamId === f.home.id ? 'up' : 'down'}`} style={{ left: `${((e.minute + (e.extra || 0)) / maxMin) * 100}%` }} title={`${e.minute}' ${e.player?.name ?? ''} · ${e.detail}`}>
                <span>{evIcon(e.type, e.detail)}</span><small>{e.minute}'</small>
              </div>
            ))}
            {[0, 15, 30, 45, 60, 75, 90].map((x) => <span key={x} className="tl-tick" style={{ left: `${(x / maxMin) * 100}%` }}>{x}'</span>)}
          </div>
          <div className="tl-team"><Crest team={f.away} size={18} /></div>
        </div>
      </Card>
      <Card title="Minuto a minuto" icon={<History size={16} />}>
        <div className="evlist">
          {[...ev].reverse().map((e, i) => {
            const home = e.teamId === f.home.id;
            return (
              <div key={i} className={`ev ${home ? 'ev-h' : 'ev-a'} ev-${e.type}`}>
                <div className="ev-side">{home && <EvBody e={e} />}</div>
                <div className="ev-min"><b>{e.minute}{e.extra ? `+${e.extra}` : ''}'</b><span>{evIcon(e.type, e.detail)}</span></div>
                <div className="ev-side">{!home && <EvBody e={e} />}</div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
function EvBody({ e }: { e: MatchDetail['events'][number] }) {
  const label = e.type === 'Goal' ? (e.detail === 'Penalty' ? 'Gol de penalti' : e.detail === 'Own Goal' ? 'Gol en propia' : e.detail === 'Missed Penalty' ? 'Penalti fallado' : 'Gol') : e.type === 'Card' ? (e.detail.includes('Red') ? 'Tarjeta roja' : 'Tarjeta amarilla') : e.type === 'subst' ? 'Cambio' : `VAR · ${e.detail}`;
  return (
    <div className="ev-body">
      <b>{e.player?.name ?? label}</b>
      <small>{e.type === 'subst' ? <>Entra · sale <s>{e.assist?.name}</s></> : e.type === 'Goal' && e.assist ? `Asistencia: ${e.assist.name}` : label}</small>
    </div>
  );
}

// ============ ALINEACIONES ============
export function LineupsTab({ m, a }: { m: MatchDetail; a: Analysis | null }) {
  const f = m.fixture; const [sel, setSel] = useState<{ p: LineupPlayer; teamId: number } | null>(null);
  const vertical = useIsMobile();
  if (m.lineups.length < 2) return (
    <Card title="Alineaciones" icon={<Shield size={16} />}>
      <Empty>Las alineaciones oficiales se publican ~1 hora antes del partido.</Empty>
      {a && <div className="formations">{[a.home, a.away].map((t) => <div key={t.team.id}><Crest team={t.team} size={24} /><b>{t.team.name}</b><span className="muted small">Sistemas más usados: {t.season?.formations.slice(0, 3).map((x) => `${x.formation} (${x.played})`).join(' · ') || '—'}</span></div>)}</div>}
    </Card>
  );
  const [lh, la] = [m.lineups.find((l) => l.teamId === f.home.id)!, m.lineups.find((l) => l.teamId === f.away.id)!];
  const stats = new Map<number, PlayerLine>(); m.players.forEach((t) => t.players.forEach((p) => stats.set(p.id, p)));
  const evBy = (id: number) => m.events.filter((e) => e.player?.id === id || (e.type === 'subst' && e.assist?.id === id));
  // Sin posiciones (fútbol regional, alineaciones probables): portero + 4-4-2 en el orden de la ficha
  const autoGrid = (xi: LineupPlayer[]) => {
    if (xi.some((p) => p.grid)) return xi;
    const plan = [1, 4, 4, Math.max(0, xi.length - 9)];
    let k = 0;
    return xi.map((p) => { let row = 0, acc = 0; while (row < plan.length - 1 && k >= acc + plan[row]) { acc += plan[row]; row++; } const g = `${row + 1}:${k - acc + 1}`; k++; return { ...p, grid: g }; });
  };
  const place = (l0: typeof lh, home: boolean) => {
    const l = { ...l0, startXI: autoGrid(l0.startXI) };
    const rows = new Map<number, LineupPlayer[]>();
    l.startXI.forEach((p) => { const [r] = (p.grid || '1:1').split(':').map(Number); if (!rows.has(r)) rows.set(r, []); rows.get(r)!.push(p); });
    const nRows = Math.max(...rows.keys());
    return l.startXI.map((p) => {
      const [r, c] = (p.grid || '1:1').split(':').map(Number); const inRow = rows.get(r)!.length;
      const x = 6 + ((r - 1) / Math.max(1, nRows - 1)) * 40; const y = (c / (inRow + 1)) * 100;
      // En móvil el campo va en vertical: local abajo, visitante arriba
      if (vertical) return { p, left: home ? y : 100 - y, top: home ? 96 - x * 0.98 : 4 + x * 0.98 };
      return { p, left: home ? x : 100 - x, top: home ? 100 - y : y };
    });
  };
  const Chip = ({ p, left, top, teamId, color }: { p: LineupPlayer; left: number; top: number; teamId: number; color: string }) => {
    const s = stats.get(p.id); const evs = evBy(p.id);
    const g = evs.filter((e) => e.type === 'Goal' && e.player?.id === p.id).length, y = evs.some((e) => e.detail === 'Yellow Card'), r = evs.some((e) => e.detail.includes('Red')), out = evs.some((e) => e.type === 'subst' && e.assist?.id === p.id);
    return (
      <motion.button className="pchip" style={{ left: `${left}%`, top: `${top}%` }} onClick={() => setSel({ p, teamId })} initial={{ scale: 0 }} animate={{ scale: 1 }} whileHover={{ scale: 1.08 }}>
        <div className="pchip-av"><Avatar name={p.name} photo={p.photo} size={44} ring={color} /><span className="pnum" style={{ background: color }}>{p.number}</span>
          {s?.rating && <span className={`prate ${s.rating >= 7.5 ? 'hi' : s.rating >= 6.8 ? 'mid' : 'lo'}`}>{s.rating.toFixed(1)}</span>}
          <span className="picons">{Array.from({ length: g }).map((_, i) => <span key={i}><GoalIcon size={11} /></span>)}{y && <i className="ico-card sm" />}{r && <i className="ico-card sm red" />}{out && <span><ArrowDownRight size={11} /></span>}</span>
        </div>
        <span className="pname">{p.name.split(' ').slice(-1)[0]}</span>
      </motion.button>
    );
  };
  return (
    <div className="col">
      <Card>
        <div className="lu-head"><span><Crest team={f.home} size={22} /><b>{f.home.name}</b><em>{lh.formation}</em></span><span><em>{la.formation}</em><b>{f.away.name}</b><Crest team={f.away} size={22} /></span></div>
        <div className={`pitch ${vertical ? 'vertical' : ''}`}>
          <div className="pitch-lines"><div className="pl-mid" /><div className="pl-circle" /><div className="pl-box l" /><div className="pl-box r" /><div className="pl-six l" /><div className="pl-six r" /></div>
          {place(lh, true).map((x) => <Chip key={x.p.id} {...x} teamId={f.home.id} color="var(--lime)" />)}
          {place(la, false).map((x) => <Chip key={x.p.id} {...x} teamId={f.away.id} color="var(--cyan)" />)}
        </div>
      </Card>
      <div className="grid-2">
        {[lh, la].map((l, i) => (
          <Card key={l.teamId} title={<>Banquillo · {i === 0 ? f.home.name : f.away.name}</>}>
            {l.coach && <div className="coach"><Avatar name={l.coach.name} photo={l.coach.photo} size={34} /><div><small>Entrenador</small><b>{l.coach.name}</b></div></div>}
            <div className="bench">{l.substitutes.map((p) => { const came = m.events.find((e) => e.type === 'subst' && e.player?.id === p.id); return <button key={p.id} className="bench-p" onClick={() => setSel({ p, teamId: l.teamId })}><Avatar name={p.name} photo={p.photo} size={30} /><span>{p.number}</span><b>{p.name}</b>{came && <em>Entra {came.minute}'</em>}</button>; })}</div>
          </Card>
        ))}
      </div>
      {sel && <PlayerModal id={sel.p.id} fmId={sel.p.fmId} fixtureId={f.id} name={sel.p.name} photo={sel.p.photo} season={f.league.season} match={stats.get(sel.p.id)} starter={lh.startXI.concat(la.startXI).some((x) => x.id === sel.p.id)} onClose={() => setSel(null)} />}
    </div>
  );
}

// ============ JUGADORES ============
type SortKey = 'rating' | 'minutes' | 'goals' | 'assists' | 'shots' | 'keyPasses' | 'tackles' | 'foulsCommitted' | 'foulsDrawn' | 'yellow';
export function PlayersTab({ m, mk, a, member = false }: { m: MatchDetail; mk: Markets | null; a?: Analysis | null; member?: boolean }) {
  const f = m.fixture; const [sort, setSort] = useState<SortKey>('rating'); const [team, setTeam] = useState<number | null>(null);
  const [sel, setSel] = useState<{ id: number; fmId?: number; name: string; photo: string | null; starter: boolean; match?: PlayerLine } | null>(null);
  const rows = useMemo(() => m.players.flatMap((t) => t.players.map((p) => ({ ...p, teamId: t.teamId }))).filter((p) => team == null || p.teamId === team).sort((a, b) => ((b[sort] ?? 0) as number) - ((a[sort] ?? 0) as number)), [m, sort, team]);
  void mk;
  if (!m.players.length) {
    const xi = m.lineups.flatMap((l) => l.startXI.map((p) => ({ ...p, teamId: l.teamId })));
    return (
      <Card title="Jugadores" icon={<Sparkles size={16} />}>
        {xi.length ? <>
          <p className="pad small muted">El partido no ha empezado. Pulsa un titular para ver sus estadísticas de temporada y la probabilidad de marcar o ver tarjeta.</p>
          <div className="xi-grid">{xi.map((p) => <button key={p.id} className="bench-p" onClick={() => setSel({ id: p.id, fmId: p.fmId, name: p.name, photo: p.photo, starter: true })}><Avatar name={p.name} photo={p.photo} size={34} ring={p.teamId === f.home.id ? 'var(--lime)' : 'var(--cyan)'} /><span>{p.number}</span><b>{p.name}</b><em>{p.pos}</em></button>)}</div>
        </> : <Empty>Las estadísticas individuales aparecen con las alineaciones y durante el partido.</Empty>}
        {sel && <BetDrawerFor sel={sel} m={m} a={a ?? null} mk={mk} member={member} onClose={() => setSel(null)} />}
      </Card>
    );
  }
  const cols: [SortKey, string][] = [['minutes', 'Min'], ['rating', 'Nota'], ['goals', 'G'], ['assists', 'A'], ['shots', 'Tiros'], ['keyPasses', 'P. clave'], ['foulsCommitted', 'F. com.'], ['foulsDrawn', 'F. rec.'], ['yellow', 'Tarj.']];
  return (
    <Card title="Rendimiento individual" icon={<Sparkles size={16} />} right={<div className="seg"><button className={team == null ? 'on' : ''} onClick={() => setTeam(null)}>Todos</button><button className={team === f.home.id ? 'on' : ''} onClick={() => setTeam(f.home.id)}>{f.home.name}</button><button className={team === f.away.id ? 'on' : ''} onClick={() => setTeam(f.away.id)}>{f.away.name}</button></div>}>
      <div className="ptable-wrap">
        <table className="ptable">
          <thead><tr><th>Jugador</th>{cols.map(([k, l]) => <th key={k} className={sort === k ? 'on' : ''} onClick={() => setSort(k)}>{l}</th>)}</tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} onClick={() => setSel({ id: p.id, fmId: p.fmId, name: p.name, photo: p.photo, starter: !p.substitute, match: p })}>
                <td><div className="pcell"><Avatar name={p.name} photo={p.photo} size={32} ring={p.teamId === f.home.id ? 'var(--lime)' : 'var(--cyan)'} /><div><b>{p.name}{p.captain && <em className="cap">C</em>}</b><small>{p.pos} · #{p.number}</small></div></div></td>
                <td>{p.minutes}'</td>
                <td>{p.rating ? <span className={`prate inline ${p.rating >= 7.5 ? 'hi' : p.rating >= 6.8 ? 'mid' : 'lo'}`}>{p.rating.toFixed(1)}</span> : '—'}</td>
                <td className={p.goals ? 'hl' : ''}>{p.goals}</td><td className={p.assists ? 'hl' : ''}>{p.assists}</td><td>{p.shots} <small className="muted">({p.shotsOn})</small></td>
                <td>{p.keyPasses}</td><td>{p.foulsCommitted}</td><td>{p.foulsDrawn}</td>
                <td>{p.yellow ? <i className="ico-card sm" /> : null}{p.red ? <i className="ico-card sm red" /> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sel && <BetDrawerFor sel={sel} m={m} a={a ?? null} mk={mk} member={member} onClose={() => setSel(null)} />}
    </Card>
  );
}

/** Abre la ficha de apuestas de un jugador desde la pestaña Jugadores. */
function BetDrawerFor({ sel, m, a, mk, member, onClose }: { sel: { id: number; fmId?: number; name: string; photo: string | null; starter: boolean; match?: PlayerLine }; m: MatchDetail; a: Analysis | null; mk: Markets | null; member: boolean; onClose: () => void }) {
  const f = m.fixture;
  const lu = m.lineups.find((l) => [...l.startXI, ...l.substitutes].some((x) => x.id === sel.id));
  const teamId = lu?.teamId ?? m.players.find((t) => t.players.some((p) => p.id === sel.id))?.teamId ?? f.home.id;
  const home = String(teamId) === String(f.home.id);
  const sqList = (home ? a?.squadStats?.home : a?.squadStats?.away) || [];
  const sq = sqList.find((s) => s.id === sel.id || (sel.fmId && s.fmId === sel.fmId) || s.name === sel.name);
  const num = lu ? [...lu.startXI, ...lu.substitutes].find((x) => x.id === sel.id)?.number : undefined;
  const official = m.lineups.filter((l) => l.startXI.length >= 11).length >= 2;
  return <PlayerBetDrawer player={{ id: sel.id, fmId: sel.fmId, name: sel.name, photo: sel.photo, number: num }} status={sel.starter ? 'titular' : 'suplente'} fixture={f} teamName={home ? f.home.name : f.away.name} sq={sq} match={sel.match} mk={mk} member={member} lineupConfirmed={official} teamGaAvg={(home ? a?.home.season?.gaAvg : a?.away.season?.gaAvg) ?? null} onClose={onClose} />;
}

export function PlayerModal({ id, name, photo, season, match, starter, fixtureId, fmId, onClose }: { id: number; name: string; photo: string | null; season: number; match?: PlayerLine; starter?: boolean; fixtureId?: number | string; fmId?: number; onClose: () => void }) {
  const [p, setP] = useState<PlayerSeason | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.player(id, season, fixtureId).then(setP).catch((e) => setErr(e.message)); }, [id, season, fixtureId]);
  const full = fmId ?? p?.fmId ?? (p?.lpId ? `lp_${p.lpId}` : null);
  const c = p?.competitions.reduce((acc, x) => ({ ...x, apps: acc.apps + x.apps, minutes: acc.minutes + x.minutes, goals: acc.goals + x.goals, assists: acc.assists + x.assists, shots: acc.shots + x.shots, shotsOn: acc.shotsOn + x.shotsOn, yellow: acc.yellow + x.yellow, red: acc.red + x.red, keyPasses: acc.keyPasses + x.keyPasses, tackles: acc.tackles + x.tackles, foulsCommitted: acc.foulsCommitted + x.foulsCommitted, foulsDrawn: acc.foulsDrawn + x.foulsDrawn }));
  const member = useMember();
  const props = c && member ? playerProps(c, starter === false ? 25 : 78, 1) : null;
  return createPortal(
    <div className="modal-bg" onClick={onClose}>
      <motion.div className="modal" onClick={(e) => e.stopPropagation()} initial={{ opacity: 0, y: 20, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}>
        <button className="modal-x" onClick={onClose}><X size={18} /></button>
        <div className="pm-head">
          <Avatar name={name} photo={photo || p?.photo} size={84} ring="var(--lime)" />
          <div><h3>{name}</h3>{p && <small className="muted">{[c?.position, p.age && `${p.age} años`, p.nationality, p.height].filter(Boolean).join(' · ')}</small>}{c && <div className="pm-team">{c.teamLogo && <img src={c.teamLogo} alt="" />}{c.team} · {c.league}</div>}{full && <Link className="link pm-full" to={`/jugador/${full}`} onClick={onClose}>Ver ficha completa →</Link>}</div>
        </div>
        {err && <Empty>{err}</Empty>}
        {!p && !err && <div className="skeleton" style={{ height: 160 }} />}
        {c && (
          <>
            <div className="pm-kpis">
              {[['Partidos', c.apps], ['Minutos', c.minutes], ['Goles', c.goals], ['Asist.', c.assists], ['Tiros/90', c.minutes ? ((c.shots / c.minutes) * 90).toFixed(1) : '—'], ['A puerta/90', c.minutes ? ((c.shotsOn / c.minutes) * 90).toFixed(1) : '—'], ['Amarillas', c.yellow], ['Rojas', c.red], ['Faltas com.', c.foulsCommitted], ['Faltas rec.', c.foulsDrawn]].map(([l, v]) => <div key={String(l)}><b>{v}</b><small>{l}</small></div>)}
            </div>
            {!member && <MemberGate compact title="Probabilidades del jugador" text="Marca, tiro a puerta o tarjeta: crea tu perfil para verlas" />}
            {props && (
              <div className="pm-props">
                <h4>Probabilidades para este partido <small className="muted">({starter === false ? 'suplente ~25 min' : 'titular ~78 min'})</small></h4>
                <div className="pm-rings">
                  <div><Ring value={props.scorer} size={74} color="var(--lime)" /><span>Marca en cualquier momento</span><small>justa {fairOdd(props.scorer)}</small></div>
                  <div><Ring value={props.sotOver05} size={74} color="var(--cyan)" /><span>1+ tiro a puerta</span><small>justa {fairOdd(props.sotOver05)}</small></div>
                  <div><Ring value={props.card} size={74} color="var(--amber)" /><span>Ve tarjeta</span><small>justa {fairOdd(props.card)}</small></div>
                  <div><Ring value={props.commit1} size={74} color="var(--red)" /><span>Comete 1+ falta</span><small>{props.fc90.toFixed(1)}/90' · 2+: {pct(props.commit2)}</small></div>
                  <div><Ring value={props.drawn1} size={74} color="var(--violet)" /><span>Recibe 1+ falta</span><small>{props.fd90.toFixed(1)}/90' · 2+: {pct(props.drawn2)}</small></div>
                </div>
              </div>
            )}
          </>
        )}
        {match && <div className="pm-match"><h4>En este partido</h4><div className="pm-kpis sm">{[['Min', match.minutes], ['Nota', match.rating ?? '—'], ['Goles', match.goals], ['Tiros', `${match.shots} (${match.shotsOn})`], ['Pases', `${match.passes}${match.passAcc ? ` · ${match.passAcc}%` : ''}`], ['Duelos', `${match.duelsWon}/${match.duels}`], ['Regates', `${match.dribblesOk}/${match.dribbles}`], ['Faltas rec.', match.foulsDrawn]].map(([l, v]) => <div key={String(l)}><b>{v}</b><small>{l}</small></div>)}</div></div>}
      </motion.div>
    </div>, document.body
  );
}

// ============ MINUTOS ============
const BK = ['0-15', '16-30', '31-45', '46-60', '61-75', '76-90', '91-105'];
export function MinutesTab({ a }: { a: Analysis }) {
  const teams = [a.home, a.away];
  const Heat = ({ title, k, color }: { title: string; k: 'goalsForMinute' | 'goalsAgainstMinute' | 'yellowMinute' | 'redMinute'; color: string }) => (
    <Card title={title}>
      <div className="heat" style={{ gridTemplateColumns: `150px repeat(${BK.length}, 1fr)` }}>
        <span />{BK.map((b) => <span key={b} className="heat-h">{b === '91-105' ? '90+' : b}'</span>)}
        {teams.map((t) => [
          <span key={t.team.id} className="heat-t"><Crest team={t.team} size={18} />{t.team.name}</span>,
          ...BK.map((b) => { const v = t.season?.[k]?.[b]; const p = v?.pct || 0; return <div key={b} className="heat-c" style={{ background: `color-mix(in oklab, ${color} ${Math.min(95, p * 2.6)}%, #121a29)` }} title={`${v?.total ?? 0} (${p}%)`}><b>{v?.total ?? 0}</b><small>{p ? `${p.toFixed(0)}%` : ''}</small></div>; }),
        ])}
      </div>
    </Card>
  );
  if (!a.home.season && !a.away.season) return <Card><Empty>Sin estadísticas de temporada para esta competición.</Empty></Card>;
  const chart = BK.map((b) => ({ b: b === '91-105' ? '90+' : b, [`${a.home.team.name}`]: a.home.season?.yellowMinute[b]?.total || 0, [`${a.away.team.name}`]: a.away.season?.yellowMinute[b]?.total || 0 }));
  return (
    <div className="col">
      <div className="mkt-note"><Clock size={14} />¿Cuándo pasan las cosas? Distribución por tramos de 15' {a.home.season?.minuteSample ? `en los últimos ${a.home.season.minuteSample} partidos de liga` : 'en la temporada'} — clave para mercados de <b>primer gol</b>, <b>goles por mitad</b> y <b>tarjetas por tramo</b>.</div>
      <Heat title="Goles a favor por minuto" k="goalsForMinute" color="var(--lime)" />
      <Heat title="Goles en contra por minuto" k="goalsAgainstMinute" color="var(--red)" />
      <Heat title="Tarjetas amarillas por minuto" k="yellowMinute" color="var(--amber)" />
      <Heat title="Tarjetas rojas por minuto" k="redMinute" color="var(--red)" />
      <Card title="Amarillas por tramo (comparativa)">
        <div style={{ height: 220 }}><ResponsiveContainer><BarChart data={chart}><XAxis dataKey="b" tick={{ fill: '#7d89a3', fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#7d89a3', fontSize: 11 }} axisLine={false} tickLine={false} width={24} /><Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 12 }} /><Bar dataKey={a.home.team.name} fill="var(--lime)" radius={[4, 4, 0, 0]} /><Bar dataKey={a.away.team.name} fill="var(--cyan)" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
      </Card>
    </div>
  );
}

// ============ H2H ============
export function H2HTab({ a }: { a: Analysis }) {
  const g = a.h2h.filter((f) => f.status.finished && f.goals.home != null);
  if (!g.length) return <Card><Empty>No hay enfrentamientos directos registrados.</Empty></Card>;
  const hid = a.home.team.id;
  const hw = g.filter((f) => (f.home.id === hid ? f.goals.home! > f.goals.away! : f.goals.away! > f.goals.home!)).length;
  const aw = g.filter((f) => (f.home.id === hid ? f.goals.home! < f.goals.away! : f.goals.away! < f.goals.home!)).length;
  const d = g.length - hw - aw;
  const goals = g.reduce((s, f) => s + f.goals.home! + f.goals.away!, 0) / g.length;
  return (
    <div className="grid-2">
      <Card title="Balance" icon={<Trophy size={16} />}>
        <div className="h2h-sum">
          <div><Crest team={a.home.team} size={44} /><b>{hw}</b><small>Victorias</small></div>
          <div><b className="muted">{d}</b><small>Empates</small></div>
          <div><Crest team={a.away.team} size={44} /><b>{aw}</b><small>Victorias</small></div>
        </div>
        <div className="quick">
          <QuickStat label="Media de goles" p={Math.min(1, goals / 5)} />
          <QuickStat label="Over 2.5 en el H2H" p={g.filter((f) => f.goals.home! + f.goals.away! > 2.5).length / g.length} />
          <QuickStat label="Ambos marcan en el H2H" p={g.filter((f) => f.goals.home! > 0 && f.goals.away! > 0).length / g.length} />
        </div>
        <p className="small muted pad">Media de {goals.toFixed(2)} goles por partido en {g.length} enfrentamientos.</p>
      </Card>
      <Card title="Últimos enfrentamientos" icon={<History size={16} />}>
        {g.map((f) => (
          <Link to={String(f.id).startsWith('fd_') ? '#' : `/match/${f.id}`} onClick={(e) => String(f.id).startsWith('fd_') && e.preventDefault()} key={f.id} className="h2h-row">
            <small className="muted">{fmtDate(f.date)}{f.extra && (f.extra.corners != null || f.extra.cards != null) && <em className="h2h-x">{f.extra.corners ?? '–'} córners · {f.extra.cards ?? '–'} tarjetas</em>}</small>
            <span className={`h2h-t r ${f.home.winner ? 'win' : ''}`}>{f.home.name}<Crest team={f.home} size={18} /></span>
            <b className="h2h-s">{f.goals.home} - {f.goals.away}</b>
            <span className={`h2h-t ${f.away.winner ? 'win' : ''}`}><Crest team={f.away} size={18} />{f.away.name}</span>
          </Link>
        ))}
      </Card>
    </div>
  );
}

// ============ CLASIFICACIÓN ============
export function TableTab({ a, m }: { a: Analysis; m: MatchDetail }) {
  if (!a.standings.length) return <Card><Empty>Clasificación no disponible para esta competición.</Empty></Card>;
  const ids = [m.fixture.home.id, m.fixture.away.id];
  return (
    <Card title={`Clasificación · ${m.fixture.league.name}`} icon={<Trophy size={16} />}>
      <div className="ptable-wrap">
        <table className="ptable stand">
          <thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>GF</th><th>GC</th><th>DG</th><th>Pts</th><th>Forma</th></tr></thead>
          <tbody>{a.standings.map((r) => (
            <tr key={r.team.id} className={ids.includes(r.team.id) ? 'me' : ''}>
              <td><span className={`rank ${r.description?.includes('Champions') ? 'cl' : r.description?.includes('Europa') || r.description?.includes('Conference') ? 'el' : r.description?.includes('Releg') ? 'rel' : ''}`}>{r.rank}</span></td>
              <td><div className="pcell"><Crest team={{ ...r.team, color: r.team.color || (r.team.id === m.fixture.home.id ? teamColor(m.fixture.home) : undefined) }} size={20} /><b>{r.team.name}</b></div></td>
              <td>{r.played}</td><td>{r.win}</td><td>{r.draw}</td><td>{r.lose}</td><td>{r.gf}</td><td>{r.ga}</td><td>{r.diff > 0 ? `+${r.diff}` : r.diff}</td><td><b>{r.points}</b></td>
              <td>{r.form && <FormPills form={r.form} />}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </Card>
  );
}

function AddBtn({ on, onClick }: { on: boolean; onClick: () => void }) {
  return <button className={`add-btn ${on ? 'on' : ''}`} title={on ? 'Quitar de la combinada' : 'Añadir a la combinada'} onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(); }}>{on ? <Check size={14} /> : <Plus size={14} />}</button>;
}

// ============ FALTAS ============
const per90 = (v: number, m: number) => (m ? (v / m) * 90 : 0);
const atLeast = (k: number, lam: number) => { let s = 0, t = Math.exp(-lam); for (let i = 0; i < k; i++) { s += t; t *= lam / (i + 1); } return 1 - s; };

export function FoulsTab({ m, a, mk }: { m: MatchDetail; a: Analysis; mk: Markets }) {
  const f = m.fixture; const H = f.home.name, A = f.away.name;
  const [sel, setSel] = useState<SquadPlayer | null>(null);
  const tk = useTicket();
  const fd = (t: TeamProfile) => t.season?.fd;
  const rec = (t: TeamProfile, k: 'fouls' | 'foulsDrawn' | 'yellow') => ravg(t.recent, k as keyof Recent);
  const hs = m.statistics.find((s) => s.teamId === f.home.id)?.stats, as = m.statistics.find((s) => s.teamId === f.away.id)?.stats;
  const sqH = a.squadStats?.home || [], sqA = a.squadStats?.away || [];
  const byC = (l: SquadPlayer[]) => [...l].filter((p) => p.minutes >= 90).sort((x, y) => per90(y.foulsCommitted, y.minutes) - per90(x.foulsCommitted, x.minutes)).slice(0, 5);
  const byD = (l: SquadPlayer[]) => [...l].filter((p) => p.minutes >= 90).sort((x, y) => per90(y.foulsDrawn, y.minutes) - per90(x.foulsDrawn, x.minutes)).slice(0, 5);
  // Duelos: quien más faltas recibe de un equipo contra quien más comete del otro
  const duels = [...byD(sqH).slice(0, 3).flatMap((x) => byC(sqA).slice(0, 3).map((y) => ({ victim: x, fouler: y }))), ...byD(sqA).slice(0, 3).flatMap((x) => byC(sqH).slice(0, 3).map((y) => ({ victim: x, fouler: y })))]
    .map((d) => ({ ...d, heat: per90(d.victim.foulsDrawn, d.victim.minutes) * per90(d.fouler.foulsCommitted, d.fouler.minutes) })).sort((x, y) => y.heat - x.heat)
    .filter((d, i, arr) => arr.findIndex((z) => z.victim.id === d.victim.id) === i && arr.findIndex((z) => z.fouler.id === d.fouler.id) === i).slice(0, 4);
  const maxHeat = Math.max(1, ...duels.map((d) => d.heat));
  const chart = Array.from({ length: Math.max(a.home.recent.length, a.away.recent.length) }, (_, i) => ({
    name: `-${i + 1}`, [`${H} cometidas`]: a.home.recent[i]?.fouls ?? 0, [`${H} recibidas`]: a.home.recent[i]?.foulsDrawn ?? 0, [`${A} cometidas`]: a.away.recent[i]?.fouls ?? 0, [`${A} recibidas`]: a.away.recent[i]?.foulsDrawn ?? 0,
  })).reverse();
  const cardsPer10 = (t: TeamProfile) => { const fo = fd(t)?.fouls ?? rec(t, 'fouls'); const y = t.season?.yellowAvg ?? rec(t, 'yellow'); return fo ? (y / fo) * 10 : 0; };
  const PlayerList = ({ list, kind, color }: { list: SquadPlayer[]; kind: 'c' | 'd'; color: string }) => (
    <div className="flist">
      {list.length === 0 && <small className="muted">Sin datos de jugadores</small>}
      {list.map((p, i) => { const r = per90(kind === 'c' ? p.foulsCommitted : p.foulsDrawn, p.minutes); const lam = (r / 90) * 78;
        return (
          <button key={p.id} className="fl-row" onClick={() => setSel(p)}>
            <span className="fl-rank">{i + 1}</span><Avatar name={p.name} photo={p.photo} size={32} ring={color} />
            <div className="fl-n"><b>{p.name}</b><small>{p.pos} · {p.minutes}' · {kind === 'c' ? `${p.yellow} amarillas` : `${p.foulsDrawn} recibidas`}</small></div>
            <div className="fl-bar"><i style={{ width: `${Math.min(100, (r / 4) * 100)}%`, background: color }} /><b>{r.toFixed(1)}</b><small>/90'</small></div>
            <div className="fl-p"><small>1+</small><b>{pct(atLeast(1, lam))}</b></div><div className="fl-p"><small>2+</small><b>{pct(atLeast(2, lam))}</b></div>
          </button>
        ); })}
    </div>
  );
  return (
    <div className="col">
      <div className="grid-2">
        <Card title="Faltas: cometidas vs recibidas" icon={<Hand size={16} />}>
          <TeamsHeader f={f} />
          {hs && as && <><StatBar label="Faltas en este partido" h={hs.Fouls ?? 0} a={as.Fouls ?? 0} invert /><div className="sep" /></>}
          <StatBar label="Cometidas / partido (temporada)" h={+(fd(a.home)?.fouls ?? rec(a.home, 'fouls')).toFixed(1)} a={+(fd(a.away)?.fouls ?? rec(a.away, 'fouls')).toFixed(1)} invert />
          <StatBar label="Recibidas / partido (temporada)" h={+(fd(a.home)?.foulsAgainst ?? rec(a.home, 'foulsDrawn')).toFixed(1)} a={+(fd(a.away)?.foulsAgainst ?? rec(a.away, 'foulsDrawn')).toFixed(1)} />
          <StatBar label="Cometidas (últimos partidos)" h={+rec(a.home, 'fouls').toFixed(1)} a={+rec(a.away, 'fouls').toFixed(1)} invert />
          <StatBar label="Recibidas (últimos partidos)" h={+rec(a.home, 'foulsDrawn').toFixed(1)} a={+rec(a.away, 'foulsDrawn').toFixed(1)} />
          <StatBar label="Amarillas por cada 10 faltas" h={+cardsPer10(a.home).toFixed(2)} a={+cardsPer10(a.away).toFixed(2)} invert />
        </Card>
        <Card title="Mercado de faltas" icon={<Target size={16} />}>
          {mk.fouls ? <>
            <div className="exp-row">
              <div><small>Faltas esperadas</small><b>{mk.fouls.total.toFixed(1)}</b><em>{H.split(' ')[0]} {mk.fouls.expHome.toFixed(1)} · {A.split(' ')[0]} {mk.fouls.expAway.toFixed(1)}</em></div>
              <div><small>Equipo más duro</small><b style={{ fontSize: 18 }}>{mk.fouls.expHome >= mk.fouls.expAway ? H : A}</b><em>+{Math.abs(mk.fouls.expHome - mk.fouls.expAway).toFixed(1)} faltas</em></div>
            </div>
            <div className="quick" style={{ marginTop: 12 }}>
              {mk.fouls.lines.map((l) => <div key={l.line} className="qs-wrap"><QuickStat label={`Más de ${l.line} faltas`} p={l.over} /><AddBtn on={tk.has(`${f.id}|fo${l.line}`)} onClick={() => tk.toggle({ key: `${f.id}|fo${l.line}`, fixtureId: f.id, match: `${H} - ${A}`, market: `Faltas: más de ${l.line}`, p: l.over, live: mk.live })} /></div>)}
            </div>
          </> : <Empty>No hay datos de faltas suficientes para esta liga.</Empty>}
        </Card>
      </div>
      <Card title="Duelos calientes" icon={<Flame size={16} />}>
        <p className="small muted pad">Cruce entre los jugadores que más faltas reciben y los que más cometen del rival. Cuanto más intenso, más opciones de falta… y de tarjeta.</p>
        {duels.length === 0 ? <Empty>Sin datos suficientes de jugadores.</Empty> : (
          <div className="duels">
            {duels.map((d, i) => { const fl = per90(d.fouler.foulsCommitted, d.fouler.minutes), vi = per90(d.victim.foulsDrawn, d.victim.minutes); const card = d.fouler.minutes ? 1 - Math.exp(-(d.fouler.yellow / d.fouler.minutes) * 78 * (1 + d.heat / maxHeat * 0.25)) : 0;
              return (
                <motion.div key={i} className="duel" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
                  <div className="du-p" onClick={() => setSel(d.victim)}><Avatar name={d.victim.name} photo={d.victim.photo} size={52} ring="var(--violet)" /><b>{d.victim.name}</b><small>recibe {vi.toFixed(1)}/90'</small></div>
                  <div className="du-mid"><div className="du-heat"><i style={{ width: `${(d.heat / maxHeat) * 100}%` }} /></div><span>VS</span><small>Tarjeta para {d.fouler.name.split(' ').slice(-1)[0]}: <b>{pct(card)}</b></small></div>
                  <div className="du-p" onClick={() => setSel(d.fouler)}><Avatar name={d.fouler.name} photo={d.fouler.photo} size={52} ring="var(--red)" /><b>{d.fouler.name}</b><small>comete {fl.toFixed(1)}/90'</small></div>
                </motion.div>
              ); })}
          </div>
        )}
      </Card>
      <div className="grid-2">
        <Card title={<>Más faltas cometidas · {H}</>}><PlayerList list={byC(sqH)} kind="c" color="var(--red)" /></Card>
        <Card title={<>Más faltas cometidas · {A}</>}><PlayerList list={byC(sqA)} kind="c" color="var(--red)" /></Card>
        <Card title={<>Más faltas recibidas · {H}</>}><PlayerList list={byD(sqH)} kind="d" color="var(--violet)" /></Card>
        <Card title={<>Más faltas recibidas · {A}</>}><PlayerList list={byD(sqA)} kind="d" color="var(--violet)" /></Card>
      </div>
      {chart.length > 0 && <Card title="Faltas en los últimos partidos">
        <div style={{ height: 230 }}><ResponsiveContainer><BarChart data={chart} barGap={1}><XAxis dataKey="name" tick={{ fill: '#7d89a3', fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#7d89a3', fontSize: 11 }} axisLine={false} tickLine={false} width={24} /><Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey={`${H} cometidas`} fill="var(--lime)" radius={[3, 3, 0, 0]} /><Bar dataKey={`${H} recibidas`} fill="rgba(255,198,41,.35)" radius={[3, 3, 0, 0]} /><Bar dataKey={`${A} cometidas`} fill="var(--cyan)" radius={[3, 3, 0, 0]} /><Bar dataKey={`${A} recibidas`} fill="rgba(61,220,255,.35)" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div>
      </Card>}
      {sel && <PlayerModal id={sel.id} fmId={sel.fmId} name={sel.name} photo={sel.photo} fixtureId={f.id} season={f.league.season} starter onClose={() => setSel(null)} />}
    </div>
  );
}
