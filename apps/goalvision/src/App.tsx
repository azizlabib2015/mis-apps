import { createContext, useContext, useEffect, useState } from 'react';
import { BrowserRouter as Router, Link, Route, Routes, useLocation } from 'react-router-dom';
import { track } from './lib/track';

function PageTracker() { const loc = useLocation(); useEffect(() => { if (!loc.pathname.startsWith('/match/') && !loc.pathname.startsWith('/jugador/')) track('view'); }, [loc.pathname]); return null; }
import { Database, Radar } from 'lucide-react';
import TicketBar from './components/TicketBar';
import { api, type Meta } from './api';
import Home from './pages/Home';
import Match from './pages/Match';
import Player from './pages/Player';
import Team from './pages/Team';
import Competition from './pages/Competition';
import Regional from './pages/Regional';
import Favorites from './pages/Favorites';
import UnifiedSearch from './components/UnifiedSearch';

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
          <Link to="/" className="brand"><span className="brand-mark"><Radar size={18} /></span>Goal<b>Vision</b></Link>
          <nav className="top-nav"><Link to="/">Partidos</Link><Link to="/regional">Regional</Link><Link to="/favoritos">Favoritos</Link></nav>
          <UnifiedSearch />
          <div className="top-right">
            {meta && <span className={`mode ${meta.mode}`} title="Datos de ESPN, FotMob y football-data.co.uk"><Database size={13} />{{ demo: 'Modo demo', espn: 'Datos reales · ESPN + FotMob', live: 'Datos reales · API-Football' }[meta.mode]}{meta.quota?.remaining != null && <em>{meta.quota.remaining}/{meta.quota.limit}</em>}</span>}
            <span className="clock hide-m">{clock.toLocaleTimeString('es-ES')}</span>
          </div>
        </header>
        <nav className="mnav"><Link to="/">⚽ Partidos</Link><Link to="/regional">🇪🇸 Regional</Link><Link to="/favoritos">⭐ Favoritos</Link></nav>
        <TicketBar />
        <PageTracker />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/match/:id" element={<Match />} />
          <Route path="/jugador/:id" element={<Player />} />
          <Route path="/equipo/:id" element={<Team />} />
          <Route path="/competicion/:id" element={<Competition />} />
          <Route path="/regional" element={<Regional />} />
          <Route path="/favoritos" element={<Favorites />} />
        </Routes>
      </Router>
    </MetaCtx.Provider>
  );
}
