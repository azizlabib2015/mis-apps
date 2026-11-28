import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, MapPin } from 'lucide-react';
import { REGIONS, regionCompetitions, type CompItem } from '../lib/extra';
import { useFavs } from '../lib/favs';
import { Card, Empty, Skeleton } from '../components/ui';
import FavStar from '../components/FavStar';

const TIER: Record<number, string> = { 5: 'Tercera Federación', 6: 'División de Honor', 7: 'Primera / Preferente', 8: 'Segunda', 9: 'Tercera regional', 10: 'Otras', 20: 'Copas' };

/** Fútbol regional español: regiones → competiciones (La Preferente). */
export default function Regional() {
  const [sp, setSp] = useSearchParams();
  const region = sp.get('r');
  const [comps, setComps] = useState<CompItem[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const favs = useFavs();
  useEffect(() => {
    if (!region) return;
    let alive = true; setComps(null); setErr(null);
    regionCompetitions(region).then((c) => alive && setComps(c)).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [region]);
  const R = REGIONS.find((r) => r.id === region);
  const groups = new Map<number, CompItem[]>();
  (comps || []).forEach((c) => { const k = TIER[c.tier] ? c.tier : 10; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(c); });
  return (
    <div className="page regional-page">
      <Link to={R ? '/regional' : '/'} className="back" onClick={(e) => { if (R) { e.preventDefault(); setSp({}); } }}><ArrowLeft size={16} />{R ? 'Regiones' : 'Partidos'}</Link>
      <section className="card comp-hero"><div><h1>{R ? R.name : 'Fútbol regional'}</h1><small className="muted">{R ? 'Elige una competición. Con la ⭐ aparece también en la lista de Partidos.' : 'Tercera Federación y categorías regionales de cada comunidad (datos de La Preferente).'}</small></div></section>
      {!R && (
        <div className="region-grid">
          {REGIONS.map((r) => <button key={r.id} className="region" onClick={() => setSp({ r: r.id })}><MapPin size={16} /><span>{r.name}</span><small className="muted">Tercera Fed. Grupo {r.group}</small><ChevronRight size={16} /></button>)}
        </div>
      )}
      {R && (err ? <Empty>⚠️ {err}</Empty> : !comps ? <Skeleton h={400} /> : comps.length === 0 ? <Empty>Sin competiciones.</Empty> : (
        [...groups].sort((a, b) => a[0] - b[0]).map(([tier, list]) => (
          <Card key={tier} title={TIER[tier]}>
            <div className="comp-list">{list.map((c) => (
              <Link key={c.compId} to={`/competicion/${c.id}`} className="comp-item">
                <span>{c.name}</span>
                <FavStar on={favs.hasLeague(c.id)} onClick={() => favs.toggleLeague(c.id, { id: c.id, name: c.name, country: 'Spain' })} label="" />
                <ChevronRight size={15} className="muted" />
              </Link>
            ))}</div>
          </Card>
        ))
      ))}
    </div>
  );
}
