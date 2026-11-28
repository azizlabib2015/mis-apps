import { MemberGate, useMember } from '../components/MemberGate';
import { DataTable } from '../components/DataTable';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Briefcase, Check, History, X } from 'lucide-react';
import { lpPlayer, playerProfile, type FmCareer, type FmClub, type LpPlayer, type PlayerProfile } from '../lib/extra';
import { fairOdd, pct } from '../lib/model';
import { useFavs } from '../lib/favs';
import { Avatar, Card, Crest, Empty, Ring, Skeleton, fmtDate } from '../components/ui';
import FavStar from '../components/FavStar';
import { BarChart, LineChart, SplitBar } from '../components/Charts';
import { track } from '../lib/track';
import { AssistIcon, CardIcon, GoalIcon } from '../components/Icons';

type FmFull = PlayerProfile & { career: FmCareer[]; national: FmCareer[]; clubs: FmClub[] };
const per90 = (v: number, min: number) => (min ? (v / min) * 90 : 0);
const fmtN = (n: number) => n.toLocaleString('es-ES');

/** Probabilidades para el próximo partido a partir del ritmo por minuto. */
function Props({ goals, assists, yellow, minutes, expMin, note }: { goals: number; assists: number | null; yellow: number; minutes: number; expMin: number; note: string }) {
  const member = useMember();
  if (!member) return <MemberGate compact title="Probabilidades del jugador" text="Marca, asiste o ve tarjeta: crea tu perfil para verlas" />;
  const P = (v: number) => (minutes ? 1 - Math.exp(-(v / minutes) * expMin) : 0);
  const items = [{ label: 'Marca', p: P(goals), color: 'var(--lime)' }, ...(assists != null ? [{ label: 'Da asistencia', p: P(assists), color: 'var(--cyan)' }, { label: 'Marca o asiste', p: P(goals + assists), color: 'var(--violet)' }] : []), { label: 'Ve tarjeta', p: P(yellow), color: 'var(--amber)' }];
  return (
    <>
      <div className="pm-rings">{items.map((x) => <div key={x.label}><Ring value={x.p} size={74} color={x.color} /><span>{x.label}</span><small>justa {fairOdd(x.p)}</small></div>)}</div>
      <p className="muted md-note">{note} Probabilidades orientativas ({pct(items[0].p)} de marcar ≈ cuota justa {fairOdd(items[0].p)}). +18</p>
    </>
  );
}

export default function Player() {
  const { id = '' } = useParams();
  const isLp = id.startsWith('lp_');
  const [fm, setFm] = useState<FmFull | null>(null);
  const [lp, setLp] = useState<LpPlayer | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const favs = useFavs();
  useEffect(() => {
    let alive = true; setFm(null); setLp(null); setErr(null);
    const p = isLp ? lpPlayer(Number(id.slice(3))).then((x) => { if (alive) { setLp(x); track('player', `${x.name} · ${x.team}`); } })
      : playerProfile(Number(id)).then((x) => { if (alive) { setFm(x as FmFull); track('player', `${x.name} · ${x.team}`); } });
    p.catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [id, isLp]);

  if (err) return <div className="page"><Link to="/" className="back"><ArrowLeft size={16} />Partidos</Link><Empty>No se pudo cargar el jugador ({err}).</Empty></div>;
  const P = fm || lp;
  if (!P) return <div className="page"><Skeleton h={180} /><Skeleton h={300} /></div>;
  const favId = isLp ? id : String(P.id);
  const teamLink = fm ? (fm.teamId ? `/equipo/fm_${fm.teamId}` : null) : lp?.teamId ? `/equipo/lp_${lp.teamId}` : null;

  return (
    <div className="page player-page">
      <Link to="/" className="back"><ArrowLeft size={16} />Partidos</Link>
      <section className="pl-hero card hero-xl">
        <div className="hero-glow" />
        <Avatar name={P.name} photo={P.photo} size={132} ring="var(--lime)" />
        <div className="pl-main">
          <h1>{P.name}{fm?.shirt != null && <small className="muted"> #{fm.shirt}</small>}</h1>
          {lp?.fullName && <div className="muted">{lp.fullName}</div>}
          <div className="pl-team">{P.teamLogo && <Crest team={{ name: P.team, logo: P.teamLogo }} size={22} />}{teamLink ? <Link to={teamLink}>{P.team}</Link> : P.team}{lp?.league && <small className="muted"> · {lp.league}</small>}</div>
          <div className="pl-tags">
            {fm && [fm.position, fm.age && `${fm.age} años`, fm.country, fm.height, fm.foot && `Pie ${fm.foot.toLowerCase() === 'right' ? 'derecho' : fm.foot.toLowerCase() === 'left' ? 'izquierdo' : fm.foot}`, fm.marketValue && `Valor ${fm.marketValue}`].filter(Boolean).map((t) => <span key={String(t)} className="tag">{t}</span>)}
            {lp && [lp.position, lp.age && `${lp.age} años`, lp.birthPlace && `Nacido en ${lp.birthPlace}`, lp.from && `Procede de ${lp.from}`].filter(Boolean).map((t) => <span key={String(t)} className="tag">{t}</span>)}
            {fm?.injury && <span className="tag tag-red">Lesionado: {fm.injury}</span>}
          </div>
          {lp?.notes && <p className="muted md-note">{lp.notes}</p>}
          <div className="pl-actions"><FavStar on={favs.hasPlayer(favId)} onClick={() => favs.togglePlayer({ id: favId, name: P.name, photo: P.photo, team: P.team })} /></div>
        </div>
        <HeroStats items={fm ? [
          ['Partidos carrera', fm.career.reduce((a, c) => a + c.apps, 0)], ['Goles carrera', fm.career.reduce((a, c) => a + c.goals, 0)],
          ['Asistencias', fm.career.reduce((a, c) => a + c.assists, 0)], ['Nota temporada', fm.season.rating ?? '—']]
          : [['Temporadas', new Set(lp!.career.map((c) => c.season)).size], ['Partidos', lp!.career.reduce((a, c) => a + c.apps, 0)],
            ['Goles', lp!.career.reduce((a, c) => a + c.goals, 0)], ['Minutos', lp!.career.reduce((a, c) => a + c.minutes, 0).toLocaleString('es-ES')]]} />
      </section>
      {fm ? <FmBody p={fm} /> : <LpBody p={lp!} />}
      <p className="muted md-note">{fm ? 'Datos de FotMob.' : 'Datos de La Preferente (fútbol modesto).'} +18 · Juega con responsabilidad.</p>
    </div>
  );
}

function HeroStats({ items }: { items: (string | number)[][] }) {
  return <div className="hero-stats">{items.map(([l, v]) => <div key={String(l)}><b>{v}</b><small>{l}</small></div>)}</div>;
}
const shortSeason = (s: string) => s.replace(/^20(\d\d)\/20(\d\d)$/, '$1/$2');

function FmBody({ p }: { p: FmFull }) {
  const s = p.season;
  const played = p.recent.filter((r) => r.played);
  const mins = played.reduce((a, r) => a + r.minutes, 0);
  const avgMin = played.length ? mins / played.length : 75;
  const base = s.minutes >= 270 ? { g: s.goals, a: s.assists, y: s.yellow, m: s.minutes } : { g: played.reduce((a, r) => a + r.goals, 0), a: played.reduce((a, r) => a + r.assists, 0), y: played.reduce((a, r) => a + r.yellow, 0), m: mins };
  const last = (k: 'goals' | 'assists' | 'yellow') => played.slice(0, 10).filter((r) => r[k] > 0).length;
  const totals = p.career.reduce((a, c) => ({ apps: a.apps + c.apps, goals: a.goals + c.goals, assists: a.assists + c.assists }), { apps: 0, goals: 0, assists: 0 });
  return (
    <>
      <div className="grid-2">
        <Card title={<>Temporada {s.season} <small className="muted">· {s.league}</small></>}>
          <div className="pm-kpis">
            {[['Partidos', s.apps], ['Titular', s.starts], ['Minutos', s.minutes], ['Goles', s.goals], ['Asist.', s.assists], ['Goles/90', per90(s.goals, s.minutes).toFixed(2)], ['G+A/90', per90(s.goals + s.assists, s.minutes).toFixed(2)], ['Amarillas', s.yellow], ['Rojas', s.red], ['Nota', s.rating ?? '—']].map(([l, v]) => <div key={String(l)}><b>{v}</b><small>{l}</small></div>)}
          </div>
        </Card>
        <Card title={<>Próximo partido {p.next?.opp && <small className="muted">· {p.next.home === false ? '@' : 'vs'} {p.next.opp}{p.next.date ? ` · ${fmtDate(p.next.date)}` : ''}</small>}</>}>
          <Props goals={base.g} assists={base.a} yellow={base.y} minutes={base.m} expMin={Math.min(90, avgMin)} note={`Ritmo ${s.minutes >= 270 ? 'de la temporada' : 'de los últimos partidos'}, ~${Math.round(Math.min(90, avgMin))}' por partido. En los últimos ${Math.min(10, played.length)}: marcó en ${last('goals')}, asistió en ${last('assists')}, amarilla en ${last('yellow')}.`} />
        </Card>
      </div>
      <div className="grid-2">
        {p.career.length > 1 && (() => { const c = [...p.career].reverse().slice(-12); return (
          <Card title="Goles y asistencias por temporada"><BarChart labels={c.map((x) => shortSeason(x.season))} series={[{ name: 'Goles', values: c.map((x) => x.goals) }, { name: 'Asistencias', values: c.map((x) => x.assists) }]} /></Card>); })()}
        {played.filter((r) => r.rating != null).length > 2 && (() => { const r = played.filter((x) => x.rating != null).slice(0, 15).reverse(); return (
          <Card title="Nota por partido"><LineChart name="Nota" labels={r.map((x) => new Date(x.date).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }))} values={r.map((x) => x.rating)} refLine={7}
            sub={r.map((x) => `${x.isHome ? 'vs' : '@'} ${x.opp} ${x.gf}-${x.ga}${x.goals ? ` · ${x.goals} gol` : ''}${x.assists ? ` · ${x.assists} asist.` : ''}`)} /></Card>); })()}
      </div>
      {p.career.length > 0 && (
        <Card title={<>Carrera profesional <small className="muted">· {fmtN(totals.apps)} partidos · {totals.goals} goles · {totals.assists} asistencias</small></>} icon={<History size={16} />}>
          <DataTable cols={[
            { key: 'season', label: 'Temporada', role: 'sub' }, { key: 'team', label: 'Equipo', role: 'main' }, { key: 'comps', label: 'Competiciones', role: 'sub' },
            { key: 'apps', label: 'PJ', title: 'Partidos jugados' }, { key: 'goals', label: <GoalIcon />, short: 'Goles', title: 'Goles' }, { key: 'assists', label: <AssistIcon />, short: 'Asist.', title: 'Asistencias' }, { key: 'rating', label: 'Nota', role: 'aside' },
          ]} rows={p.career.map((c, i) => ({ key: i, empty: { rating: c.rating == null }, cells: {
            season: c.season, team: <span className="ev-opp"><Crest team={{ name: c.team, logo: c.teamLogo }} size={18} /><Link to={`/equipo/fm_${c.teamId}`}>{c.team}</Link></span>,
            comps: <span className="muted pl-comps">{c.comps.map((x) => `${x.league} (${x.apps}/${x.goals})`).join(' · ')}</span>, apps: c.apps, goals: c.goals, assists: c.assists,
            rating: c.rating != null ? <span className={`rating ${c.rating >= 7.3 ? 'hi' : c.rating < 6.5 ? 'lo' : ''}`}>{c.rating.toFixed(2)}</span> : '—',
          } }))} />
        </Card>
      )}
      {p.clubs.length > 0 && (
        <Card title="Clubes" icon={<Briefcase size={16} />}>
          <div className="clubs">{p.clubs.map((c, i) => (
            <Link key={i} to={`/equipo/fm_${c.teamId}`} className="club"><Crest team={{ name: c.team, logo: c.teamLogo }} size={30} />
              <span><b>{c.team}{c.loan && <em className="muted"> (cedido)</em>}</b><small>{c.from?.slice(0, 4) || '?'} – {c.active ? 'hoy' : c.to?.slice(0, 4) || '?'} · {c.apps} PJ · {c.goals} goles</small></span></Link>
          ))}</div>
          {p.national.length > 0 && <p className="muted md-note">Selección: {p.national.reduce((a, c) => a + c.apps, 0)} partidos y {p.national.reduce((a, c) => a + c.goals, 0)} goles ({[...new Set(p.national.map((c) => c.team))].join(', ')}).</p>}
        </Card>
      )}
      <Card title="Últimos partidos">
        {p.recent.length === 0 ? <Empty>Sin partidos recientes.</Empty> : (
          <DataTable cols={[
            { key: 'date', label: 'Fecha', role: 'sub' }, { key: 'opp', label: 'Rival', role: 'main' }, { key: 'league', label: 'Comp.', role: 'sub' }, { key: 'res', label: 'Res.', role: 'aside' },
            { key: 'min', label: 'Min', short: 'Min' }, { key: 'goals', label: <GoalIcon />, short: 'Gol', title: 'Goles' }, { key: 'assists', label: <AssistIcon />, short: 'Asist.', title: 'Asistencias' },
            { key: 'cards', label: <CardIcon />, short: 'Tarj.', title: 'Tarjetas' }, { key: 'rating', label: 'Nota' },
          ]} rows={p.recent.map((r) => ({ key: r.id, dim: !r.played, empty: { assists: !r.assists, cards: !r.yellow && !r.red, rating: r.rating == null, goals: !r.played },
            cells: {
              date: fmtDate(r.date), opp: <span className="ev-opp"><em>{r.isHome ? 'vs' : '@'}</em><Crest team={{ name: r.opp, logo: r.oppLogo }} size={16} />{r.opp}</span>,
              league: <span className="muted">{r.league}</span>, res: <span className={`res ${r.gf > r.ga ? 'w' : r.gf < r.ga ? 'l' : 'd'}`}>{r.gf}-{r.ga}</span>,
              min: r.played ? `${r.minutes}'` : r.bench ? 'Banquillo' : '—',
              goals: r.goals ? <b className="hit hit-y"><Check size={12} />{r.goals > 1 ? r.goals : ''}</b> : r.played ? <span className="hit hit-n"><X size={12} /></span> : '',
              assists: r.assists || '', cards: <>{r.yellow ? <CardIcon /> : null}{r.red ? <CardIcon red /> : null}</>,
              rating: r.rating != null ? <span className={`rating ${r.rating >= 7.5 ? 'hi' : r.rating < 6.3 ? 'lo' : ''}`}>{r.rating.toFixed(1)}</span> : '—',
            } }))} />
        )}
      </Card>
    </>
  );
}

function LpBody({ p }: { p: LpPlayer }) {
  const cur = p.career[0];
  const tot = p.career.reduce((a, c) => ({ apps: a.apps + c.apps, minutes: a.minutes + c.minutes, goals: a.goals + c.goals, yellow: a.yellow + c.yellow, red: a.red + c.red }), { apps: 0, minutes: 0, goals: 0, yellow: 0, red: 0 });
  const seasons = new Set(p.career.map((c) => c.season)).size;
  // ritmo: temporada actual si ya ha jugado bastante, si no la última con minutos
  const base = cur && cur.minutes >= 270 ? cur : p.career.find((c) => c.minutes >= 270) || cur;
  const avgMin = base && base.apps ? base.minutes / base.apps : 60;
  return (
    <>
      <div className="grid-2">
        {cur && (
          <Card title={<>Temporada {cur.season} <small className="muted">· {cur.comp}</small></>}>
            <div className="pm-kpis">
              {[['Convocado', cur.called], ['Jugados', cur.apps], ['Titular', cur.starts], ['Minutos', fmtN(cur.minutes)], ['Goles', cur.goals], ['Goles/90', per90(cur.goals, cur.minutes).toFixed(2)], ['Amarillas', cur.yellow], ['Rojas', cur.red], ['Ganados', cur.won], ['Posición eq.', cur.rank || '—']].map(([l, v]) => <div key={String(l)}><b>{v}</b><small>{l}</small></div>)}
            </div>
          </Card>
        )}
        {base && (
          <Card title="Próximo partido">
            <Props goals={base.goals} assists={null} yellow={base.yellow} minutes={base.minutes} expMin={Math.min(90, avgMin)} note={`Ritmo de la temporada ${base.season} (${base.team}), ~${Math.round(Math.min(90, avgMin))}' por partido jugado.`} />
          </Card>
        )}
      </div>
      {p.career.length > 1 && (() => {
        const bySeason = new Map<string, { minutes: number; goals: number; apps: number }>();
        [...p.career].reverse().forEach((c) => { const x = bySeason.get(c.season) || { minutes: 0, goals: 0, apps: 0 }; x.minutes += c.minutes; x.goals += c.goals; x.apps += c.apps; bySeason.set(c.season, x); });
        const L = [...bySeason.keys()].map(shortSeason), V = [...bySeason.values()];
        const W = p.career.reduce((a, c) => a + c.won, 0), D = p.career.reduce((a, c) => a + c.drawn, 0), Lo = p.career.reduce((a, c) => a + c.lost, 0);
        return (
          <>
            <div className="grid-2">
              <Card title="Partidos jugados por temporada"><BarChart labels={L} series={[{ name: 'Partidos', values: V.map((x) => x.apps) }]} /></Card>
              <Card title="Goles por temporada"><BarChart labels={L} series={[{ name: 'Goles', values: V.map((x) => x.goals) }]} /></Card>
            </div>
            {W + D + Lo > 0 && <Card title="Resultados de sus equipos en los partidos que jugó"><SplitBar parts={[{ label: 'Ganados', value: W, color: 'var(--s-win)' }, { label: 'Empatados', value: D, color: 'var(--s-neutral)' }, { label: 'Perdidos', value: Lo, color: 'var(--s-loss)' }]} /></Card>}
          </>
        );
      })()}
      <Card title={<>Carrera <small className="muted">· {seasons} temporadas · {fmtN(tot.apps)} partidos · {fmtN(tot.minutes)} min · {tot.goals} goles · {tot.yellow} amarillas · {tot.red} rojas</small></>} icon={<History size={16} />}>
        {p.career.length === 0 ? <Empty>Sin trayectoria registrada.</Empty> : (
          <DataTable cols={[
            { key: 'season', label: 'Temporada', role: 'sub' }, { key: 'team', label: 'Equipo', role: 'main' }, { key: 'comp', label: 'Competición', role: 'sub' },
            { key: 'called', label: 'PC', short: 'Conv.', title: 'Convocado' }, { key: 'apps', label: 'PJ', title: 'Jugados' }, { key: 'starts', label: 'PT', short: 'Titular', title: 'Titular' },
            { key: 'min', label: 'Min' }, { key: 'goals', label: <GoalIcon />, short: 'Goles', title: 'Goles' }, { key: 'yellow', label: <CardIcon />, short: 'Amar.', title: 'Amarillas' },
            { key: 'red', label: <CardIcon red />, short: 'Rojas', title: 'Rojas' }, { key: 'gep', label: 'G-E-P', title: 'Ganados-Empatados-Perdidos' },
          ]} rows={p.career.map((c, i) => ({ key: i, empty: { red: !c.red }, cells: {
            season: <>{c.season}{c.age ? <small className="muted"> · {c.age} años</small> : null}</>,
            team: <span className="ev-opp"><Crest team={{ name: c.team, logo: c.teamLogo }} size={18} />{c.teamId ? <Link to={`/equipo/lp_${c.teamId}`}>{c.team}</Link> : c.team}</span>,
            comp: <span className="muted">{c.comp}{c.rank && <small> · {c.rank}</small>}</span>, called: c.called, apps: c.apps, starts: c.starts, min: fmtN(c.minutes),
            goals: c.goals, yellow: c.yellow, red: c.red, gep: <span className="muted">{c.won}-{c.drawn}-{c.lost}</span>,
          } }))} />
        )}
      </Card>
      <Card title="Partidos de esta temporada">
        {p.recent.length === 0 ? <Empty>Aún no ha jugado esta temporada.</Empty> : (
          <DataTable cols={[
            { key: 'date', label: 'Fecha', role: 'sub' }, { key: 'match', label: 'Partido', role: 'main' }, { key: 'league', label: 'Comp.', role: 'sub' },
            { key: 'starter', label: 'Titular' }, { key: 'min', label: 'Min' }, { key: 'goals', label: <GoalIcon />, short: 'Goles', title: 'Goles' },
            { key: 'yellow', label: <CardIcon />, short: 'Amar.', title: 'Amarillas' }, { key: 'red', label: <CardIcon red />, short: 'Rojas', title: 'Rojas' },
          ]} rows={p.recent.map((r, i) => ({ key: i, empty: { goals: !r.goals, yellow: !r.yellow, red: !r.red }, cells: {
            date: r.date ? fmtDate(r.date) : '—', match: <span className="dt-match">{r.home} <b>{r.hg}-{r.ag}</b> {r.away}</span>, league: <span className="muted">{r.league}</span>,
            starter: r.starter ? 'Sí' : 'No', min: `${r.minutes}'`, goals: r.goals || '', yellow: r.yellow || '', red: r.red || '',
          } }))} />
        )}
      </Card>
    </>
  );
}
