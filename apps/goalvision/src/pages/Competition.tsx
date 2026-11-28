import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, ListOrdered } from 'lucide-react';
import { competition, jornadaFixtures, jornadaFor, lpCompOf, type Competition as Comp } from '../lib/extra';
import { useFavs } from '../lib/favs';
import { Card, Crest, Empty, FormPills, Skeleton, StatusBadge, fmtTime } from '../components/ui';
import FavStar from '../components/FavStar';
import type { Fixture } from '../api';

/** Competición de fútbol regional (La Preferente): jornadas y clasificación. */
export default function Competition() {
  const { id = '' } = useParams();
  const compId = lpCompOf(Number(id));
  const [C, setC] = useState<Comp | null>(null);
  const [n, setN] = useState<number | null>(null);
  const [fx, setFx] = useState<Fixture[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const favs = useFavs();
  useEffect(() => {
    let alive = true; setC(null); setErr(null);
    competition(compId).then((c) => { if (!alive) return; setC(c); setN(jornadaFor(c, new Date().toISOString().slice(0, 10))?.n ?? c.jornadas[0]?.n ?? null); }).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [compId]);
  useEffect(() => {
    if (n == null) return;
    let alive = true; setFx(null);
    jornadaFixtures(compId, n).then((x) => alive && setFx(x)).catch(() => alive && setFx([]));
    return () => { alive = false; };
  }, [compId, n]);
  if (err) return <div className="page"><Link to="/ligas" className="back"><ArrowLeft size={16} />Ligas</Link><Empty>No se pudo cargar la competición ({err}).</Empty></div>;
  if (!C) return <div className="page"><Skeleton h={120} /><Skeleton h={400} /></div>;
  const j = C.jornadas.find((x) => x.n === n);
  const idx = C.jornadas.findIndex((x) => x.n === n);
  return (
    <div className="page comp-page">
      <Link to="/ligas" className="back"><ArrowLeft size={16} />Ligas</Link>
      <section className="card comp-hero">
        <div><h1>{C.name}</h1><small className="muted">Temporada actual · {C.standings.length} equipos · datos de La Preferente</small></div>
        <FavStar on={favs.hasLeague(C.id)} onClick={() => favs.toggleLeague(C.id, { id: C.id, name: C.name, country: 'Spain' })} label="Ver en Partidos" />
      </section>
      <div className="grid-2">
        <Card title={<span className="jor-nav">
          <button disabled={idx <= 0} onClick={() => setN(C.jornadas[idx - 1].n)} aria-label="Jornada anterior"><ChevronLeft size={16} /></button>
          Jornada {n}{j?.date && <small className="muted"> · {new Date(j.date).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</small>}
          <button disabled={idx < 0 || idx >= C.jornadas.length - 1} onClick={() => setN(C.jornadas[idx + 1].n)} aria-label="Jornada siguiente"><ChevronRight size={16} /></button></span>}>
          {!fx ? <Skeleton h={300} /> : fx.length === 0 ? <Empty>Sin partidos.</Empty> : fx.map((f) => (
            <Link key={String(f.id)} to={`/match/${f.id}`} className="tm-fx">
              <span className="ev-date">{f.status.finished ? 'Final' : `${new Date(f.date).toLocaleDateString('es-ES', { weekday: 'short' })} ${fmtTime(f.date)}`}</span>
              <span className="tm-teams"><span><Crest team={f.home} size={18} />{f.home.name}</span><span><Crest team={f.away} size={18} />{f.away.name}</span></span>
              {f.status.finished ? <b className="tm-score">{f.goals.home}-{f.goals.away}</b> : <StatusBadge f={f} />}
            </Link>
          ))}
        </Card>
        <Card title="Clasificación" icon={<ListOrdered size={16} />}>
          {C.standings.length === 0 ? <Empty>Sin clasificación.</Empty> : (
            <div className="table-wrap">
              <table className="pl-table st-table">
                <thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th className="m-hide">GF</th><th className="m-hide">GC</th><th title="Diferencia de goles">DG</th><th>Pts</th><th className="m-hide">Racha</th></tr></thead>
                <tbody>{C.standings.map((r) => (
                  <tr key={r.team.id} title={r.description || ''}><td>{r.rank}</td>
                    <td><Link to={`/equipo/lp_${r.team.id}_${compId}`} className="ev-opp"><Crest team={r.team} size={18} />{r.team.name}</Link></td>
                    <td>{r.played}</td><td className="m-hide">{r.gf}</td><td className="m-hide">{r.ga}</td><td className="muted">{r.gf - r.ga > 0 ? '+' : ''}{r.gf - r.ga}</td><td><b>{r.points}</b></td><td className="m-hide">{r.form && <FormPills form={r.form} />}</td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
