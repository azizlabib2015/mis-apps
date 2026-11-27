import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, X } from 'lucide-react';
import { playerProfile, type PlayerProfile } from '../lib/extra';
import { fairOdd, pct } from '../lib/model';
import { Avatar, Card, Crest, Empty, Ring, Skeleton, fmtDate } from '../components/ui';
import { track } from '../lib/track';

const per90 = (v: number, min: number) => (min ? (v / min) * 90 : 0);

export default function Player() {
  const { id } = useParams();
  const [p, setP] = useState<PlayerProfile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let alive = true; setP(null); setErr(null);
    playerProfile(Number(id)).then((x) => { if (!alive) return; setP(x); track('player', `${x.name} · ${x.team}`); }).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [id]);

  if (err) return <div className="page"><Link to="/" className="back"><ArrowLeft size={16} />Partidos</Link><Empty>⚠️ No se pudo cargar el jugador ({err}).</Empty></div>;
  if (!p) return <div className="page"><Skeleton h={180} /><Skeleton h={300} /></div>;
  const s = p.season;
  const played = p.recent.filter((r) => r.played);
  const mins = played.reduce((a, r) => a + r.minutes, 0);
  const avgMin = played.length ? mins / played.length : 75;
  // probabilidades para el próximo partido: ratio por minuto de la temporada (o de los últimos partidos si no hay)
  const base = s.minutes >= 270 ? { g: s.goals, a: s.assists, y: s.yellow, m: s.minutes } : { g: played.reduce((a, r) => a + r.goals, 0), a: played.reduce((a, r) => a + r.assists, 0), y: played.reduce((a, r) => a + r.yellow, 0), m: mins };
  const exp = Math.min(90, avgMin);
  const P = (v: number) => (base.m ? 1 - Math.exp(-(v / base.m) * exp) : 0);
  const props = [
    { label: 'Marca', p: P(base.g), color: 'var(--lime)' },
    { label: 'Da asistencia', p: P(base.a), color: 'var(--cyan)' },
    { label: 'Marca o asiste', p: P(base.g + base.a), color: 'var(--violet)' },
    { label: 'Ve tarjeta', p: P(base.y), color: 'var(--amber)' },
  ];
  const last = (k: 'goals' | 'assists' | 'yellow') => played.slice(0, 10).filter((r) => r[k] > 0).length;
  return (
    <div className="page player-page">
      <Link to="/" className="back"><ArrowLeft size={16} />Partidos</Link>
      <section className="pl-hero card">
        <Avatar name={p.name} photo={p.photo} size={112} ring="var(--lime)" />
        <div className="pl-main">
          <h1>{p.name}{p.shirt != null && <small className="muted"> #{p.shirt}</small>}</h1>
          <div className="pl-team">{p.teamId && <Crest team={{ name: p.team, logo: p.teamLogo }} size={22} />}{p.team}</div>
          <div className="pl-tags">
            {[p.position, p.age && `${p.age} años`, p.country, p.height, p.foot && `Pie ${p.foot.toLowerCase() === 'right' ? 'derecho' : p.foot.toLowerCase() === 'left' ? 'izquierdo' : p.foot}`, p.marketValue && `Valor ${p.marketValue}`].filter(Boolean).map((t) => <span key={String(t)} className="tag">{t}</span>)}
            {p.injury && <span className="tag tag-red">Lesionado: {p.injury}</span>}
          </div>
        </div>
      </section>

      <div className="grid-2">
        <Card title={<>Temporada {s.season} <small className="muted">· {s.league}</small></>}>
          <div className="pm-kpis">
            {[['Partidos', s.apps], ['Titular', s.starts], ['Minutos', s.minutes], ['Goles', s.goals], ['Asist.', s.assists], ['Goles/90', per90(s.goals, s.minutes).toFixed(2)], ['G+A/90', per90(s.goals + s.assists, s.minutes).toFixed(2)], ['Amarillas', s.yellow], ['Rojas', s.red], ['Nota', s.rating ?? '—']].map(([l, v]) => <div key={String(l)}><b>{v}</b><small>{l}</small></div>)}
          </div>
        </Card>
        <Card title={<>Próximo partido {p.next?.opp && <small className="muted">· {p.next.home === false ? '@' : 'vs'} {p.next.opp}{p.next.date ? ` · ${fmtDate(p.next.date)}` : ''}</small>}</>}>
          <div className="pm-rings">
            {props.map((x) => <div key={x.label}><Ring value={x.p} size={74} color={x.color} /><span>{x.label}</span><small>justa {fairOdd(x.p)}</small></div>)}
          </div>
          <p className="muted md-note">Estimado con su ritmo por minuto {s.minutes >= 270 ? 'en la temporada' : 'en los últimos partidos'} y ~{Math.round(exp)} minutos jugados. En los últimos {Math.min(10, played.length)}: marcó en {last('goals')}, asistió en {last('assists')}, vio amarilla en {last('yellow')}.</p>
        </Card>
      </div>

      <Card title="Últimos partidos">
        {p.recent.length === 0 ? <Empty>Sin partidos recientes.</Empty> : (
          <div className="table-wrap">
            <table className="pl-table">
              <thead><tr><th>Fecha</th><th>Rival</th><th>Comp.</th><th>Res.</th><th>Min</th><th>⚽</th><th>🅰️</th><th>🟨</th><th>Nota</th></tr></thead>
              <tbody>
                {p.recent.map((r) => (
                  <tr key={r.id} className={!r.played ? 'dim' : ''}>
                    <td>{fmtDate(r.date)}</td>
                    <td><span className="ev-opp"><em>{r.isHome ? 'vs' : '@'}</em><Crest team={{ name: r.opp, logo: r.oppLogo }} size={16} />{r.opp}</span></td>
                    <td className="muted">{r.league}</td>
                    <td><span className={`res ${r.gf > r.ga ? 'w' : r.gf < r.ga ? 'l' : 'd'}`}>{r.gf}-{r.ga}</span></td>
                    <td>{r.played ? `${r.minutes}'` : r.bench ? 'Banquillo' : '—'}</td>
                    <td>{r.goals ? <b className="hit hit-y"><Check size={12} />{r.goals > 1 ? r.goals : ''}</b> : r.played ? <span className="hit hit-n"><X size={12} /></span> : ''}</td>
                    <td>{r.assists || ''}</td><td>{r.yellow ? '🟨' : ''}{r.red ? '🟥' : ''}</td>
                    <td>{r.rating != null ? <span className={`rating ${r.rating >= 7.5 ? 'hi' : r.rating < 6.3 ? 'lo' : ''}`}>{r.rating.toFixed(1)}</span> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="muted md-note">Probabilidades orientativas: {pct(props[0].p)} de marcar equivale a una cuota justa de {fairOdd(props[0].p)}. +18 · Juega con responsabilidad.</p>
      </Card>
    </div>
  );
}
