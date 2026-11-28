import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronRight, MapPin, Search, Star, X } from 'lucide-react';
import { useMeta } from '../App';
import { REGIONS, isLpLeague, regionCompetitions, type CompItem } from '../lib/extra';
import { useFavs } from '../lib/favs';
import { Empty, Skeleton } from '../components/ui';
import { Flag, countryEs } from '../components/Icons';
import FavStar from '../components/FavStar';

const TIER: Record<number, string> = { 5: 'Tercera Federación', 6: 'División de Honor', 7: 'Primera / Preferente', 8: 'Segunda', 9: 'Tercera regional', 10: 'Otras', 20: 'Copas' };
type L = { id: number; name: string; country: string; tier: number };
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Todas las ligas en un solo sitio: favoritas, España (profesional + regional por comunidad) y el resto de países. */
export default function Leagues() {
  const meta = useMeta();
  const favs = useFavs();
  const [sp, setSp] = useSearchParams();
  const openRegion = sp.get('r');
  const [q, setQ] = useState('');
  const all: L[] = useMemo(() => (meta?.leagues || []).filter((l) => !isLpLeague(l.id)), [meta]);
  const favList: L[] = useMemo(() => (meta?.leagues || []).filter((l) => favs.hasLeague(l.id)), [meta, favs]);
  const s = norm(q.trim());
  const match = (l: { name: string; country: string }) => !s || norm(`${l.name} ${countryEs(l.country)} ${l.country}`).includes(s);

  const countries = useMemo(() => {
    const m = new Map<string, L[]>();
    all.forEach((l) => { if (!m.has(l.country)) m.set(l.country, []); m.get(l.country)!.push(l); });
    return [...m].sort((a, b) => (a[0] === 'Spain' ? -1 : b[0] === 'Spain' ? 1 : a[0] === 'World' ? -1 : b[0] === 'World' ? 1 : countryEs(a[0]).localeCompare(countryEs(b[0]), 'es')));
  }, [all]);
  const regions = REGIONS.filter((r) => !s || norm(`${r.name} regional tercera`).includes(s));
  const toggleRegion = (id: string) => { const n = new URLSearchParams(sp); if (openRegion === id) n.delete('r'); else n.set('r', id); setSp(n, { replace: true }); };

  const row = (l: L, showCountry = false) => (
    <Link key={l.id} to={isLpLeague(l.id) ? `/competicion/${l.id}` : `/?liga=${l.id}`} className={`lg-row ${showCountry ? '' : 'nf'}`}>
      {showCountry && <span className="lg-row-flag"><Flag country={l.country} size={14} /></span>}
      <span className="lg-row-name"><b>{l.name}</b>{showCountry && <small>{countryEs(l.country)}{isLpLeague(l.id) ? ' · regional' : ''}</small>}</span>
      <FavStar on={favs.hasLeague(l.id)} onClick={() => favs.toggleLeague(l.id, isLpLeague(l.id) ? { id: l.id, name: l.name, country: l.country } : undefined)} label="" />
      <ChevronRight size={16} className="muted" />
    </Link>
  );

  let shown = 0;
  return (
    <div className="page leagues-page">
      <header className="lp-head">
        <h1>Ligas</h1>
        <p className="muted">Todas las competiciones: profesionales y fútbol regional de cada comunidad. Marca con la estrella las que sigas y saldrán primero en Partidos.</p>
        <label className="lp-search"><Search size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar liga, país o comunidad" aria-label="Buscar liga" />{q && <button onClick={() => setQ('')} aria-label="Borrar"><X size={16} /></button>}</label>
      </header>

      {favList.filter(match).length > 0 && (
        <section className="lg-sec">
          <h2><Star size={16} className="lg-sec-ic" />Favoritas</h2>
          <div className="lg-rows">{favList.filter(match).map((l) => row(l, true))}</div>
        </section>
      )}

      {countries.map(([c, ls]) => {
        const list = ls.filter(match);
        const isEs = c === 'Spain';
        if (!list.length && !(isEs && regions.length)) return null;
        shown++;
        return (
          <section key={c} className="lg-sec">
            <h2><Flag country={c} size={16} />{c === 'World' ? 'Competiciones europeas' : countryEs(c)}</h2>
            {list.length > 0 && <div className="lg-rows">{list.map((l) => row(l))}</div>}
            {isEs && regions.length > 0 && (
              <>
                <h3 className="lg-sub"><MapPin size={14} />Fútbol regional <small className="muted">Tercera Federación y categorías de cada comunidad</small></h3>
                <div className="lg-rows">{regions.map((r) => <RegionRow key={r.id} r={r} open={openRegion === r.id} onToggle={() => toggleRegion(r.id)} />)}</div>
              </>
            )}
          </section>
        );
      })}
      {!meta && <Skeleton h={400} />}
      {meta && shown === 0 && <Empty>Ninguna liga coincide con «{q}».</Empty>}
    </div>
  );
}

function RegionRow({ r, open, onToggle }: { r: { id: string; name: string; group: number }; open: boolean; onToggle: () => void }) {
  const [comps, setComps] = useState<CompItem[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const favs = useFavs();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || comps) return;
    let alive = true; setErr(null);
    regionCompetitions(r.id).then((c) => alive && setComps(c)).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [open, r.id, comps]);
  useEffect(() => { if (open) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [open]);
  const groups = new Map<number, CompItem[]>();
  (comps || []).forEach((c) => { const k = TIER[c.tier] ? c.tier : 10; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(c); });
  return (
    <div ref={ref} className={`lg-region ${open ? 'open' : ''}`}>
      <button className="lg-row" onClick={onToggle} aria-expanded={open}>
        <span className="lg-row-flag"><MapPin size={15} /></span>
        <span className="lg-row-name"><b>{r.name}</b><small>Tercera Federación · Grupo {r.group}</small></span>
        <ChevronDown size={18} className="muted lg-chev" />
      </button>
      {open && (
        <div className="lg-region-body">
          {err ? <Empty>{err}</Empty> : !comps ? <Skeleton h={160} /> : comps.length === 0 ? <Empty>Sin competiciones.</Empty> : (
            [...groups].sort((a, b) => a[0] - b[0]).map(([tier, list]) => (
              <div key={tier} className="lg-tier">
                <div className="lg-tier-h">{TIER[tier]}</div>
                {list.map((c) => (
                  <Link key={c.compId} to={`/competicion/${c.id}`} className="lg-comp">
                    <span>{c.name}</span>
                    <FavStar on={favs.hasLeague(c.id)} onClick={() => favs.toggleLeague(c.id, { id: c.id, name: c.name, country: 'Spain' })} label="" />
                    <ChevronRight size={15} className="muted" />
                  </Link>
                ))}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
