import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Shield, Star, Trophy, User } from 'lucide-react';
import { useFavs, type FavTeam } from '../lib/favs';
import { teamPage } from '../lib/extra';
import { isLpLeague } from '../lib/extra';
import { useMeta } from '../App';
import { Avatar, Card, Crest, Empty, StatusBadge, fmtDate } from '../components/ui';
import FavStar from '../components/FavStar';
import { useUser } from '../lib/auth';
import type { Fixture } from '../api';

/** Tarjeta de equipo favorito con su próximo partido y el último resultado. */
function TeamCard({ t }: { t: FavTeam }) {
  const [next, setNext] = useState<Fixture | null | undefined>(undefined);
  const [last, setLast] = useState<Fixture | null>(null);
  const favs = useFavs();
  useEffect(() => {
    let alive = true;
    teamPage(t.id).then((p) => {
      if (!alive) return;
      const now = Date.now() / 1000; const fx = p.fixtures.slice().sort((a, b) => a.timestamp - b.timestamp);
      setNext(fx.find((f) => !f.status.finished && f.timestamp > now - 3 * 3600) || null);
      setLast(fx.filter((f) => f.status.finished).pop() || null);
    }).catch(() => alive && setNext(null));
    return () => { alive = false; };
  }, [t.id]);
  return (
    <div className="fav-team card">
      <Link to={`/equipo/${t.id}`} className="fav-head"><Crest team={{ name: t.name, logo: t.logo }} size={40} /><span><b>{t.name}</b><small className="muted">{t.league}</small></span></Link>
      <FavStar on onClick={() => favs.toggleTeam(t)} label="" />
      <div className="fav-fx">
        {next === undefined ? <small className="muted">Cargando…</small> : next ? (
          <Link to={`/match/${next.id}`}><small className="muted">Próximo · {fmtDate(next.date)}</small><span>{next.home.name} - {next.away.name}</span><StatusBadge f={next} /></Link>
        ) : <small className="muted">Sin próximo partido</small>}
        {last && <Link to={`/match/${last.id}`}><small className="muted">Último</small><span>{last.home.name} <b>{last.goals.home}-{last.goals.away}</b> {last.away.name}</span></Link>}
      </div>
    </div>
  );
}

export default function Favorites() {
  const favs = useFavs();
  const meta = useMeta();
  const user = useUser();
  if (!user) return (
    <div className="page fav-page">
      <Link to="/" className="back"><ArrowLeft size={16} />Partidos</Link>
      <section className="card prof-auth"><div className="prof-hero-ico"><Star size={28} /></div><h1>Tus favoritos</h1>
        <p className="muted">Entra en tu perfil para guardar jugadores, equipos, ligas y partidos favoritos. Cada persona tiene los suyos.</p>
        <Link to="/perfil?next=%2Ffavoritos" className="prof-btn login">Entrar o crear perfil</Link></section>
    </div>
  );
  const leagues = favs.leagues.map((id) => meta?.leagues.find((l) => l.id === id) || favs.comps.find((c) => c.id === id)).filter(Boolean) as { id: number; name: string; country: string }[];
  return (
    <div className="page fav-page">
      <Link to="/" className="back"><ArrowLeft size={16} />Partidos</Link>
      <section className="card comp-hero"><div><h1><Star size={22} /> Mis favoritos</h1><small className="muted">Toca la ⭐ en cualquier jugador, equipo o liga para guardarlo aquí. Se guarda en tu perfil ({user.name}).</small></div></section>
      <Card title={`Jugadores (${favs.players.length})`} icon={<User size={16} />}>
        {favs.players.length === 0 ? <Empty>Busca un jugador arriba y pulsa la estrella en su ficha.</Empty> : (
          <div className="fav-grid">{favs.players.map((p) => (
            <Link key={p.id} to={`/jugador/${p.id}`} className="fav-player"><Avatar name={p.name} photo={p.photo} size={56} /><b>{p.name}</b><small className="muted">{p.team}</small>
              <FavStar on onClick={() => favs.togglePlayer(p)} label="" /></Link>
          ))}</div>
        )}
      </Card>
      <Card title={`Equipos (${favs.teams.length})`} icon={<Shield size={16} />}>
        {favs.teams.length === 0 ? <Empty>Abre un equipo (desde el buscador o un partido) y pulsa la estrella.</Empty> : <div className="fav-teams">{favs.teams.map((t) => <TeamCard key={t.id} t={t} />)}</div>}
      </Card>
      <Card title={`Ligas y competiciones (${leagues.length})`} icon={<Trophy size={16} />}>
        {leagues.length === 0 ? <Empty>Marca ligas con la estrella en la lista de Partidos o en Fútbol regional.</Empty> : (
          <div className="comp-list">{leagues.map((l) => (
            <Link key={l.id} to={isLpLeague(l.id) ? `/competicion/${l.id}` : `/?liga=${l.id}`} className="comp-item"><span>{l.name} <small className="muted">· {isLpLeague(l.id) ? 'Regional' : l.country}</small></span>
              <FavStar on onClick={() => favs.toggleLeague(l.id, isLpLeague(l.id) ? { id: l.id, name: l.name, country: 'Spain' } : undefined)} label="" /></Link>
          ))}</div>
        )}
      </Card>
    </div>
  );
}
