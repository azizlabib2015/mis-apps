import { createContext, useContext, useEffect, useState } from 'react';
import { BrowserRouter as Router, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { track } from './lib/track';

function PageTracker() { const loc = useLocation(); useEffect(() => { if (!loc.pathname.startsWith('/match/') && !loc.pathname.startsWith('/jugador/')) track('view'); }, [loc.pathname]); return null; }
import { CalendarDays, Radar, Search, Star, Trophy, UserRound } from 'lucide-react';
import TicketBar from './components/TicketBar';
import { api, type Meta } from './api';
import Home from './pages/Home';
import Match from './pages/Match';
import Player from './pages/Player';
import Team from './pages/Team';
import Competition from './pages/Competition';
import Leagues from './pages/Leagues';
import Picks from './pages/Picks';
import Favorites from './pages/Favorites';
import UnifiedSearch from './components/UnifiedSearch';
import Profile, { ProfileBadge } from './pages/Profile';
import { refreshSession, useUser } from './lib/auth';

const MetaCtx = createContext<Meta | null>(null);
export const useMeta = () => useContext(MetaCtx);

export default function App() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [clock, setClock] = useState(new Date());
  const loadMeta = () => api.meta().then(setMeta).catch(() => {});
  useEffect(() => { loadMeta(); const q = setInterval(loadMeta, 60000); return () => clearInterval(q); }, []);
  useEffect(() => { const t = setInterval(() => setClock(new Date()), 1000); return () => clearInterval(t); }, []);
  return (
    <MetaCtx.Provider value={meta}>
      <Router>
        <div className="bg-mesh" />
        <header className="topbar">
          <Link to="/" className="brand"><span className="brand-mark"><Radar size={18} /></span><span className="brand-name">Goal<b>Vision</b></span></Link>
          <nav className="top-nav"><Link to="/">Partidos</Link><Link to="/combinadas">Combinadas</Link><Link to="/ligas">Ligas</Link><Link to="/favoritos">Favoritos</Link></nav>
          <div className="top-search"><UnifiedSearch /></div>
          <div className="top-right">
            <span className="clock hide-m">{clock.toLocaleTimeString('es-ES')}</span>
            <ProfileButton />
          </div>
        </header>
        <TabBar />
        <TicketBar />
        <PageTracker />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/match/:id" element={<Match />} />
          <Route path="/jugador/:id" element={<Player />} />
          <Route path="/equipo/:id" element={<Team />} />
          <Route path="/competicion/:id" element={<Competition />} />
          <Route path="/ligas" element={<Leagues />} />
          <Route path="/combinadas" element={<Picks />} />
          <Route path="/pronosticos" element={<Picks />} />
          <Route path="/regional" element={<RegionalRedirect />} />
          <Route path="/favoritos" element={<Favorites />} />
          <Route path="/perfil" element={<Profile />} />
        </Routes>
      </Router>
    </MetaCtx.Provider>
  );
}

/** Botón de perfil de la cabecera: icono del usuario o "Entrar". */
function ProfileButton() {
  const user = useUser();
  const nav = useNavigate();
  const loc = useLocation();
  useEffect(() => { refreshSession(); }, []);
  // Al pulsar una ⭐ sin perfil: se abre "Entrar" y luego se vuelve a la misma pantalla
  useEffect(() => {
    const go = () => nav(`/perfil?next=${encodeURIComponent(loc.pathname + loc.search)}&fav=1`);
    window.addEventListener('gv:need-login', go); return () => window.removeEventListener('gv:need-login', go);
  }, [nav, loc]);
  return user ? <Link to="/perfil" className="prof-btn" title={`Perfil de ${user.name}`}><ProfileBadge avatar={user.avatar} name={user.name} size={30} /><span className="hide-m">{user.name}</span></Link>
    : <Link to="/perfil" className="prof-btn login">Entrar</Link>;
}

/** Enlaces antiguos a /regional → página de ligas, conservando la comunidad abierta. */
function RegionalRedirect() {
  const loc = useLocation();
  return <Navigate to={`/ligas${loc.search}`} replace />;
}

/** Barra de pestañas inferior (solo móvil), como una app nativa. El buscador se abre a pantalla completa. */
function TabBar() {
  const loc = useLocation();
  const user = useUser();
  const [search, setSearch] = useState(false);
  useEffect(() => { setSearch(false); }, [loc.pathname]);
  useEffect(() => { document.body.classList.toggle('sheet-open', search); }, [search]);
  const p = loc.pathname;
  const tabs = [
    { to: '/', label: 'Partidos', icon: <CalendarDays size={22} />, on: p === '/' || p.startsWith('/match') || p.startsWith('/pronosticos') || p.startsWith('/combinadas') },
    { to: '/ligas', label: 'Ligas', icon: <Trophy size={22} />, on: p.startsWith('/ligas') || p.startsWith('/competicion') },
    { to: '#buscar', label: 'Buscar', icon: <Search size={22} />, on: search },
    { to: '/favoritos', label: 'Favoritos', icon: <Star size={22} />, on: p.startsWith('/favoritos') },
    { to: '/perfil', label: user ? user.name.split(' ')[0] : 'Perfil', icon: user ? <ProfileBadge avatar={user.avatar} name={user.name} size={24} /> : <UserRound size={22} />, on: p.startsWith('/perfil') },
  ];
  return (
    <>
      <nav className="tabbar" aria-label="Secciones">
        {tabs.map((t) => t.to === '#buscar'
          ? <button key={t.label} className={`tb ${t.on ? 'on' : ''}`} onClick={() => setSearch((v) => !v)} aria-pressed={t.on}>{t.icon}<span>{t.label}</span></button>
          : <Link key={t.label} to={t.to} className={`tb ${t.on ? 'on' : ''}`} aria-current={t.on ? 'page' : undefined}>{t.icon}<span>{t.label}</span></Link>)}
      </nav>
      {search && (
        <div className="search-sheet" role="dialog" aria-label="Buscar">
          <div className="ss-head"><UnifiedSearch autoFocus inSheet /><button className="ss-close" onClick={() => setSearch(false)}>Cerrar</button></div>
        </div>
      )}
    </>
  );
}
