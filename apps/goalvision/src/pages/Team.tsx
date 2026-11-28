import { DataTable, type Col } from '../components/DataTable';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, ListOrdered, Users } from 'lucide-react';
import { teamPage, type TeamPage } from '../lib/extra';
import { useFavs } from '../lib/favs';
import { Avatar, Card, Crest, Empty, FormPills, Skeleton, StatusBadge, fmtDate } from '../components/ui';
import FavStar from '../components/FavStar';
import { BarChart, SplitBar } from '../components/Charts';
import type { Fixture } from '../api';
import { CardIcon, GoalIcon } from '../components/Icons';

export function FixtureRow({ f, teamId }: { f: Fixture; teamId?: number }) {
  const res = f.status.finished && teamId != null ? (() => { const home = f.home.id === teamId; const gf = home ? f.goals.home! : f.goals.away!, ga = home ? f.goals.away! : f.goals.home!; return gf > ga ? 'w' : gf < ga ? 'l' : 'd'; })() : '';
  return (
    <Link to={`/match/${f.id}`} className="tm-fx">
      <span className="ev-date">{fmtDate(f.date)}</span>
      <span className="tm-teams"><span><Crest team={f.home} size={18} />{f.home.name}</span><span><Crest team={f.away} size={18} />{f.away.name}</span></span>
      {f.status.finished ? <span className={`res ${res}`}>{f.goals.home}-{f.goals.away}</span> : <StatusBadge f={f} />}
      <small className="muted tm-lg">{f.league.name}</small>
    </Link>
  );
}

export default function Team() {
  const { id = '' } = useParams();
  const [t, setT] = useState<TeamPage | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const favs = useFavs();
  useEffect(() => {
    let alive = true; setT(null); setErr(null);
    teamPage(id).then((x) => alive && setT(x)).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [id]);
  const tid = t ? Number(String(t.id).replace(/^(fm|lp)_/, '').split('_')[0]) : 0;
  const { past, next } = useMemo(() => {
    const now = Date.now() / 1000;
    const fx = (t?.fixtures || []).slice().sort((a, b) => a.timestamp - b.timestamp);
    return { past: fx.filter((f) => f.status.finished).reverse(), next: fx.filter((f) => !f.status.finished && f.timestamp > now - 3 * 3600) };
  }, [t]);
  if (err) return <div className="page"><Link to="/" className="back"><ArrowLeft size={16} />Partidos</Link><Empty>No se pudo cargar el equipo ({err}).</Empty></div>;
  if (!t) return <div className="page"><Skeleton h={160} /><Skeleton h={320} /></div>;
  const form = past.slice(0, 5).reverse().map((f) => { const home = f.home.id === tid; const gf = home ? f.goals.home! : f.goals.away!, ga = home ? f.goals.away! : f.goals.home!; return gf > ga ? 'W' : gf < ga ? 'L' : 'D'; }).join('');
  const favId = t.source === 'lp' ? `lp_${tid}` : t.id;
  const playerLink = (pid: number) => (t.source === 'lp' ? `/jugador/lp_${pid}` : `/jugador/${pid}`);
  const compLink = t.source === 'lp' && t.leagueId ? `/competicion/${t.leagueId}` : t.leagueId ? `/?liga=${t.leagueId}` : null;
  return (
    <div className="page team-page">
      <Link to="/" className="back"><ArrowLeft size={16} />Partidos</Link>
      <section className="pl-hero card hero-xl">
        <div className="hero-glow" />
        <Crest team={{ name: t.name, logo: t.logo }} size={110} />
        <div className="pl-main">
          <h1>{t.name}</h1>
          <div className="pl-team">{compLink ? <Link to={compLink}>{t.league}</Link> : t.league}{t.place && <small className="muted"> · {t.place}</small>}{t.venue && <small className="muted"> · {t.venue}</small>}</div>
          {form && <FormPills form={form} />}
          <div className="pl-actions"><FavStar on={favs.hasTeam(favId)} onClick={() => favs.toggleTeam({ id: favId, name: t.name, logo: t.logo, league: t.league })} /></div>
        </div>
      </section>
      {past.length > 1 && (() => {
        const gf = (f: Fixture) => (f.home.id === tid ? f.goals.home! : f.goals.away!), ga = (f: Fixture) => (f.home.id === tid ? f.goals.away! : f.goals.home!);
        const W = past.filter((f) => gf(f) > ga(f)).length, D = past.filter((f) => gf(f) === ga(f)).length, L = past.length - W - D;
        const last = past.slice(0, 12).reverse();
        return (
          <div className="grid-2">
            <Card title={`Temporada · ${past.length} partidos`}>
              <SplitBar parts={[{ label: 'Victorias', value: W, color: 'var(--s-win)' }, { label: 'Empates', value: D, color: 'var(--s-neutral)' }, { label: 'Derrotas', value: L, color: 'var(--s-loss)' }]} />
              <div className="hero-stats team-kpis">
                <div><b>{(past.reduce((a, f) => a + gf(f), 0) / past.length).toFixed(2)}</b><small>Goles a favor / partido</small></div>
                <div><b>{(past.reduce((a, f) => a + ga(f), 0) / past.length).toFixed(2)}</b><small>Goles en contra / partido</small></div>
                <div><b>{Math.round((past.filter((f) => gf(f) + ga(f) > 2.5).length / past.length) * 100)}%</b><small>Partidos con +2.5 goles</small></div>
                <div><b>{Math.round((past.filter((f) => gf(f) > 0 && ga(f) > 0).length / past.length) * 100)}%</b><small>Marcan ambos</small></div>
              </div>
            </Card>
            <Card title="Goles en los últimos partidos">
              <BarChart labels={last.map((f) => (f.home.id === tid ? f.away.name : f.home.name).slice(0, 10))} series={[{ name: 'A favor', values: last.map(gf) }, { name: 'En contra', values: last.map(ga) }]} />
            </Card>
          </div>
        );
      })()}
      <div className="grid-2">
        <Card title="Próximos partidos" icon={<CalendarDays size={16} />}>{next.length ? next.slice(0, 5).map((f) => <FixtureRow key={String(f.id)} f={f} teamId={tid} />) : <Empty>Sin partidos programados.</Empty>}</Card>
        <Card title="Últimos resultados" icon={<CalendarDays size={16} />}>{past.length ? past.slice(0, 8).map((f) => <FixtureRow key={String(f.id)} f={f} teamId={tid} />) : <Empty>Sin resultados.</Empty>}</Card>
      </div>
      <Card title={<>Plantilla <small className="muted">· {t.squad.length} jugadores</small></>} icon={<Users size={16} />}>
        {t.squad.length === 0 ? <Empty>Plantilla no disponible.</Empty> : (
          <DataTable cols={[
            { key: 'player', label: 'Jugador', role: 'main' }, { key: 'pos', label: 'Posición', role: 'sub' }, { key: 'age', label: 'Edad', role: 'sub' },
            ...(t.source === 'lp' ? [
              { key: 'apps', label: 'PJ', title: 'Jugados' }, { key: 'starts', label: 'PT', short: 'Titular', title: 'Titular' }, { key: 'min', label: 'Min' },
              { key: 'goals', label: <GoalIcon />, short: 'Goles', title: 'Goles' }, { key: 'yellow', label: <CardIcon />, short: 'Amar.', title: 'Amarillas' }, { key: 'red', label: <CardIcon red />, short: 'Rojas', title: 'Rojas' },
            ] as Col[] : []),
          ]} rows={t.squad.map((p) => ({ key: p.id, empty: { goals: !p.goals, yellow: !p.yellow, red: !p.red, age: p.age == null }, cells: {
            player: <Link to={playerLink(p.id)} className="pcell"><Avatar name={p.name} photo={p.photo} size={30} /><div><b>{p.number != null && <span className="muted">{p.number} · </span>}{p.name}</b>{p.fullName && <small>{p.fullName}</small>}</div></Link>,
            pos: <span className="muted">{p.pos}</span>, age: p.age != null ? `${p.age} años` : '—',
            apps: p.apps, starts: p.starts, min: p.minutes, goals: p.goals || '', yellow: p.yellow || '', red: p.red || '',
          } }))} />
        )}
      </Card>
      {t.standings.length > 0 && (
        <Card title="Clasificación" icon={<ListOrdered size={16} />}>
          <div className="table-wrap">
            <table className="pl-table st-table">
              <thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th className="m-hide">G</th><th className="m-hide">E</th><th className="m-hide">P</th><th className="m-hide">GF</th><th className="m-hide">GC</th><th title="Diferencia de goles">DG</th><th>Pts</th></tr></thead>
              <tbody>{t.standings.map((r) => (
                <tr key={r.team.id} className={r.team.id === tid ? 'me' : ''}><td>{r.rank}</td>
                  <td><Link to={`/equipo/${t.source}_${r.team.id}${t.source === 'lp' && t.compId ? `_${t.compId}` : ''}`} className="ev-opp"><Crest team={r.team} size={18} />{r.team.name}</Link></td>
                  <td>{r.played}</td><td className="m-hide">{r.win}</td><td className="m-hide">{r.draw}</td><td className="m-hide">{r.lose}</td><td className="m-hide">{r.gf}</td><td className="m-hide">{r.ga}</td><td className="muted">{r.gf - r.ga > 0 ? '+' : ''}{r.gf - r.ga}</td><td><b>{r.points}</b></td></tr>
              ))}</tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
