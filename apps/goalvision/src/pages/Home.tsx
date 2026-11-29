import { MemberGate, useMember } from '../components/MemberGate';
import { XI_WINDOW_MIN, useMatchFlags } from '../lib/matchFlags';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Activity, CalendarDays, Check, ListFilter, ChevronLeft, ChevronRight, Flame, MapPin, Radio, Star, Target, Trophy, X, Zap } from 'lucide-react';
import { Flag, countryEs } from '../components/Icons';
import { motion } from 'framer-motion';
import { api, type Fixture } from '../api';
import { useMeta } from '../App';
import { Crest, Empty, LiveDot, Skeleton, StatusBadge, fmtTime, teamColor } from '../components/ui';
import { useFavs } from '../lib/favs';
import { isLpLeague } from '../lib/extra';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (s: string, n: number) => { const d = new Date(`${s}T12:00:00`); d.setDate(d.getDate() + n); return iso(d); };
export const flagOf = (c: string) => countryEs(c);

type Filter = 'all' | 'live' | 'upcoming' | 'finished' | 'fav';

export default function Home() {
  const member = useMember();
  const meta = useMeta();
  const [sp, setSp] = useSearchParams();
  const today = iso(new Date());
  const date = sp.get('date') || today;
  const [fixtures, setFixtures] = useState<Fixture[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  // filtros tácticos combinables (en la dirección para poder compartirlos)
  const onlyXi = sp.get('xi') === '1', onlyRef = sp.get('arb') === '1';
  const toggleQuick = (k: 'xi' | 'arb') => { const n = new URLSearchParams(sp); if (n.get(k) === '1') n.delete(k); else n.set(k, '1'); setSp(n, { replace: true }); };
  const [league, setLeagueState] = useState<number | null>(() => Number(sp.get('liga')) || null);
  const setLeague = (l: number | null) => { setLeagueState(l); const n = new URLSearchParams(sp); if (l == null) n.delete('liga'); else n.set('liga', String(l)); setSp(n, { replace: true }); };
  useEffect(() => { const l = Number(sp.get('liga')) || null; setLeagueState(l); }, [sp]);
  const q = ''; // la búsqueda está en la cabecera (buscador único)
  const [drawer, setDrawer] = useState(false);
  const favs = useFavs();
  const favLeagues = favs.leagues;
  const setFavLeagues = (next: number[]) => { const changed = next.length > favLeagues.length ? next.find((x) => !favLeagues.includes(x)) : favLeagues.find((x) => !next.includes(x)); if (changed != null) { const l = meta?.leagues.find((x) => x.id === changed); favs.toggleLeague(changed, isLpLeague(changed) && l ? { id: changed, name: l.name, country: l.country } : undefined); } };
  const favMatches = favs.matches;
  const nav = useNavigate();

  useEffect(() => {
    let alive = true; setFixtures(null); setError(null);
    const load = () => api.fixtures(date).then((f) => alive && setFixtures(f)).catch((e) => alive && setError(e.message));
    load();
    const t = date === today ? setInterval(load, 30000) : undefined;
    return () => { alive = false; if (t) clearInterval(t); };
  }, [date, today]);

  const flags = useMatchFlags(date === today ? fixtures : null);
  const xiCount = fixtures?.filter((f) => (league == null || f.league.id === league) && flags.xi(f)).length ?? 0;
  const refCount = fixtures?.filter((f) => (league == null || f.league.id === league) && flags.refAlert(f)).length ?? 0;

  const counts = useMemo(() => {
    const m = new Map<number, number>(); fixtures?.forEach((f) => m.set(f.league.id, (m.get(f.league.id) || 0) + 1)); return m;
  }, [fixtures]);

  const visible = useMemo(() => {
    if (!fixtures) return [];
    const s = q.trim().toLowerCase();
    return fixtures.filter((f) =>
      (league == null || f.league.id === league) &&
      (filter === 'all' || (filter === 'live' && f.status.live) || (filter === 'finished' && f.status.finished) || (filter === 'upcoming' && !f.status.live && !f.status.finished) || (filter === 'fav' && (favMatches.includes(f.id) || favLeagues.includes(f.league.id)))) &&
      (!onlyXi || flags.xi(f)) && (!onlyRef || flags.refAlert(f)) &&
      (!s || `${f.home.name} ${f.away.name} ${f.league.name} ${f.league.country}`.toLowerCase().includes(s)));
  }, [fixtures, league, filter, q, favLeagues, favMatches, onlyXi, onlyRef, xiCount, refCount]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => {
    const g = new Map<number, Fixture[]>();
    visible.forEach((f) => { if (!g.has(f.league.id)) g.set(f.league.id, []); g.get(f.league.id)!.push(f); });
    const arr = [...g.values()];
    return arr.sort((a, b) => Number(favLeagues.includes(b[0].league.id)) - Number(favLeagues.includes(a[0].league.id)));
  }, [visible, favLeagues]);

  const liveList = fixtures?.filter((f) => f.status.live) || [];
  const featured = useMemo(() => {
    if (!fixtures?.length) return null;
    const tier = (id: number) => meta?.leagues.find((l) => l.id === id)?.tier ?? 3;
    const pool = [...fixtures].sort((a, b) => tier(a.league.id) - tier(b.league.id) || Number(b.status.live) - Number(a.status.live) || Number(a.status.finished) - Number(b.status.finished));
    return pool[0];
  }, [fixtures, meta]);

  const days = Array.from({ length: 9 }, (_, i) => addDays(date, i - 4));
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  return (
    <div className="home">
      {/* Sidebar de ligas */}
      {drawer && <div className="drawer-bg" onClick={() => setDrawer(false)} aria-hidden="true" />}
      <aside className={`sidebar ${drawer ? 'open' : ''}`} onClick={(e) => (e.target as HTMLElement).closest('.side-item') && setDrawer(false)}>
        <div className="sheet-grab" aria-hidden="true" />
        <div className="sheet-head"><h2>Ligas</h2><button className="sheet-close" onClick={() => setDrawer(false)} aria-label="Cerrar"><X size={20} /></button></div>
        <button className={`side-item side-all ${league == null ? 'active' : ''}`} onClick={() => setLeague(null)}>
          <span className="flag"><Trophy size={16} /></span><span className="si-name">Todas las ligas<small>Partidos de este día</small></span><em>{fixtures?.length ?? '…'}</em>
        </button>
        <Link to="/ligas" className="side-item side-regional"><span className="flag"><MapPin size={16} /></span><span className="si-name">Todas las ligas y fútbol regional<small>Por país y por comunidad</small></span><ChevronRight size={16} /></Link>
        <div className="side-scroll">
          {favLeagues.length > 0 && <div className="side-label">Favoritas</div>}
          {meta?.leagues.filter((l) => favLeagues.includes(l.id)).map((l) => <LeagueBtn key={l.id} l={l} n={counts.get(l.id)} active={league === l.id} fav onClick={() => setLeague(l.id)} onFav={() => setFavLeagues(toggle(favLeagues, l.id))} />)}
          {(() => {
            const rest = (meta?.leagues || []).filter((l) => !favLeagues.includes(l.id));
            const playing = rest.filter((l) => counts.get(l.id));
            const byCountry = new Map<string, typeof rest>();
            rest.filter((l) => !counts.get(l.id)).forEach((l) => { const k = l.country; if (!byCountry.has(k)) byCountry.set(k, []); byCountry.get(k)!.push(l); });
            return (
              <>
                {playing.length > 0 && <div className="side-label">Con partidos este día</div>}
                {playing.map((l) => <LeagueBtn key={l.id} l={l} n={counts.get(l.id)} active={league === l.id} onClick={() => setLeague(l.id)} onFav={() => setFavLeagues(toggle(favLeagues, l.id))} />)}
                <div className="side-label">Sin partidos este día</div>
                {[...byCountry].map(([c, ls]) => (
                  <div key={c} className="side-country">
                    <div className="side-country-h"><Flag country={c} size={12} />{countryEs(c)}</div>
                    {ls.map((l) => <LeagueBtn key={l.id} l={l} grouped active={league === l.id} onClick={() => setLeague(l.id)} onFav={() => setFavLeagues(toggle(favLeagues, l.id))} />)}
                  </div>
                ))}
              </>
            );
          })()}
        </div>
      </aside>

      {/* Centro */}
      <main className="center">
        <div className="datestrip">
          <button className="ds-arrow" onClick={() => setSp({ date: addDays(date, -1) })}><ChevronLeft size={18} /></button>
          {days.map((d) => {
            const dd = new Date(`${d}T12:00:00`);
            const label = d === today ? 'Hoy' : d === addDays(today, 1) ? 'Mañana' : d === addDays(today, -1) ? 'Ayer' : dd.toLocaleDateString('es-ES', { weekday: 'short' });
            return <button key={d} className={`ds-day ${d === date ? 'on' : ''}`} onClick={() => setSp({ date: d })}><small>{label}</small><b>{dd.getDate()}</b><small>{dd.toLocaleDateString('es-ES', { month: 'short' })}</small></button>;
          })}
          <button className="ds-arrow" onClick={() => setSp({ date: addDays(date, 1) })}><ChevronRight size={18} /></button>
          <label className="ds-cal"><CalendarDays size={16} /><input type="date" value={date} onChange={(e) => e.target.value && setSp({ date: e.target.value })} /></label>
        </div>

        {member ? (
          <Link to={`/combinadas${date !== today ? `?date=${date}` : ''}`} className="home-picks"><Target size={20} /><span><b>Combinadas</b><small>Pídela con tus palabras o filtra por horas, liga, partido y jugador</small></span><ChevronRight size={18} /></Link>
        ) : <MemberGate compact title="Combinadas y pronósticos" text="Crea tu perfil gratis para verlos" />}
        {featured && <Featured f={featured} onOpen={() => nav(`/match/${featured.id}`)} />}

        <div className="filters">
          <button className="chip only-m" onClick={() => setDrawer(true)}><ListFilter size={14} />{league == null ? 'Ligas' : meta?.leagues.find((l) => l.id === league)?.name}</button>
          {([['all', 'Todos', null], ['live', 'En vivo', <Radio size={14} key="r" />], ['upcoming', 'Próximos', null], ['finished', 'Finalizados', null], ['fav', 'Favoritos', <Star size={14} key="s" />]] as const).map(([k, label, icon]) => (
            <button key={k} className={`chip ${filter === k ? 'on' : ''} ${k === 'live' ? 'chip-live' : ''}`} onClick={() => setFilter(k as Filter)}>{icon}{label}{k === 'live' && liveList.length > 0 && <em>{liveList.length}</em>}</button>
          ))}
        </div>

        {date === today && (
          <div className="quick-filters" role="group" aria-label="Filtros tácticos">
            <button className={`qf ${onlyXi ? 'on' : ''}`} aria-pressed={onlyXi} onClick={() => toggleQuick('xi')} title={`Alineaciones publicadas en partidos de los próximos ${XI_WINDOW_MIN}' o en juego`}>
              <span className="qf-ic qf-xi"><Check size={13} strokeWidth={3} /></span>XI confirmado <em>{xiCount}</em>
            </button>
            <button className={`qf ${onlyRef ? 'on' : ''}`} aria-pressed={onlyRef} onClick={() => toggleQuick('arb')} title="Árbitros que sacan claramente más amarillas que la media de su liga">
              <span className="qf-ic qf-card" aria-hidden="true" />Alerta árbitro <em>{refCount}</em>
            </button>
          </div>
        )}

        {error && <Empty>{error}</Empty>}
        {!fixtures && !error && <>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={150} />)}</>}
        {fixtures && groups.length === 0 && <Empty>{onlyXi || onlyRef ? `Ahora mismo ningún partido cumple ${onlyXi && onlyRef ? 'los dos filtros' : onlyXi ? '«XI confirmado» (alineaciones de la próxima hora)' : '«Alerta árbitro»'}. Las alineaciones salen ~1 h antes del inicio.` : 'No hay partidos con estos filtros.'}</Empty>}

        {groups.map((g, gi) => (
          <motion.section key={g[0].league.id} className="lg-group" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(gi * 0.03, 0.3) }}>
            <header className="lg-head">
              {g[0].league.logo ? <img src={g[0].league.logo} alt="" className="lg-logo" /> : <span className="lg-flag"><Flag country={g[0].league.country} size={16} /></span>}
              <div><b>{g[0].league.name}</b><small><Flag country={g[0].league.country} size={10} /> {countryEs(g[0].league.country)}{g[0].league.round && !/^[A-Z ]+$/.test(g[0].league.round) ? ` · ${g[0].league.round.replace('Regular Season - ', 'Jornada ')}` : ''}</small></div>
              <button className={`star ${favLeagues.includes(g[0].league.id) ? 'on' : ''}`} onClick={() => setFavLeagues(toggle(favLeagues, g[0].league.id))}><Star size={15} /></button>
            </header>
            {g.map((f) => (
              <Link to={`/match/${f.id}`} key={f.id} className={`mrow ${f.status.live ? 'is-live' : ''}`}>
                <div className="mrow-st"><StatusBadge f={f} />
                  {(flags.xi(f) || flags.refAlert(f)) && <span className="mrow-flags">
                    {flags.xi(f) && <span className="mf mf-xi" title="Alineaciones confirmadas"><Check size={11} strokeWidth={3} />XI</span>}
                    {flags.refAlert(f) && <span className="mf mf-ref" title={`${flags.ref(f)!.name}: ${flags.ref(f)!.yellow.toFixed(1)} amarillas por partido${flags.ref(f)!.league ? ` (liga ${flags.ref(f)!.league!.toFixed(1)})` : ''}`}><i />{flags.ref(f)!.yellow.toFixed(1).replace('.', ',')}</span>}
                  </span>}
                </div>
                <div className="mrow-teams">
                  <div className={`mt ${f.home.winner ? 'win' : ''}`}><Crest team={f.home} size={22} /><span>{f.home.name}</span><b>{f.goals.home ?? ''}</b></div>
                  <div className={`mt ${f.away.winner ? 'win' : ''}`}><Crest team={f.away} size={22} /><span>{f.away.name}</span><b>{f.goals.away ?? ''}</b></div>
                </div>
                <div className="mrow-ht">{f.halftime && f.halftime.home != null ? <small>HT {f.halftime.home}-{f.halftime.away}</small> : null}</div>
                <button className={`star ${favMatches.includes(f.id) ? 'on' : ''}`} onClick={(e) => { e.preventDefault(); favs.toggleMatch(f.id); }}><Star size={15} /></button>
                <span className="mrow-go">Analizar <ChevronRight size={14} /></span>
              </Link>
            ))}
          </motion.section>
        ))}
      </main>

      {/* Columna derecha */}
      <aside className="rail">
        <div className="card rail-card">
          <header className="card-h"><h3><Activity size={16} />Resumen del día</h3></header>
          <div className="kpis">
            <div><b>{fixtures?.length ?? '–'}</b><small>Partidos</small></div>
            <div><b className="t-live">{liveList.length}</b><small>En vivo</small></div>
            <div><b>{counts.size}</b><small>Ligas</small></div>
            <div><b>{fixtures?.filter((f) => f.status.finished).reduce((s, f) => s + (f.goals.home || 0) + (f.goals.away || 0), 0) ?? '–'}</b><small>Goles (fin.)</small></div>
          </div>
        </div>
        <div className="card rail-card">
          <header className="card-h"><h3><LiveDot />En directo</h3><small className="muted">auto 30s</small></header>
          {liveList.length === 0 && <p className="muted small pad">No hay partidos en juego ahora mismo.</p>}
          {liveList.slice(0, 12).map((f) => (
            <Link key={f.id} to={`/match/${f.id}`} className="live-item">
              <span className="li-min">{f.status.short === 'HT' ? 'HT' : `${f.status.elapsed}'`}</span>
              <div className="li-t"><span><Crest team={f.home} size={16} />{f.home.name}</span><span><Crest team={f.away} size={16} />{f.away.name}</span></div>
              <div className="li-s"><b>{f.goals.home}</b><b>{f.goals.away}</b></div>
            </Link>
          ))}
        </div>
        <div className="card rail-card tip">
          <header className="card-h"><h3><Zap size={16} />Cómo usarlo</h3></header>
          <p className="small muted pad">Abre cualquier partido: el modelo calcula probabilidades y <b>cuota justa</b> de cada mercado. Introduce la cuota de tu casa y verás si tiene <b>valor (EV+)</b>.</p>
          <p className="small muted pad"><Flame size={12} /> Apuesta con cabeza: ningún modelo garantiza resultados.</p>
        </div>
      </aside>
    </div>
  );
}

function LeagueBtn({ l, n, active, fav, grouped, onClick, onFav }: { l: { id: number; name: string; country: string }; n?: number; active: boolean; fav?: boolean; grouped?: boolean; onClick: () => void; onFav: () => void }) {
  return (
    <div className={`side-item ${active ? 'active' : ''} ${!n ? 'none' : ''}`} onClick={onClick} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onClick()}>
      <span className="flag"><Flag country={l.country} size={14} /></span><span className="si-name">{l.name}{!grouped && <small>{countryEs(l.country)}</small>}</span>
      {n ? <em aria-label={`${n} partidos`}>{n}</em> : null}
      <button className={`star ${fav ? 'on' : ''}`} aria-label={fav ? `Quitar ${l.name} de favoritas` : `Añadir ${l.name} a favoritas`} aria-pressed={!!fav} onClick={(e) => { e.stopPropagation(); onFav(); }}><Star size={16} fill={fav ? 'currentColor' : 'none'} /></button>
    </div>
  );
}

function Featured({ f, onOpen }: { f: Fixture; onOpen: () => void }) {
  const ch = teamColor(f.home), ca = teamColor(f.away);
  const started = f.status.live || f.status.finished;
  return (
    <motion.div className="featured" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} onClick={onOpen}
      style={{ ['--ch' as string]: ch, ['--ca' as string]: ca }}>
      <div className="ft-glow" />
      <div className="ft-top"><span className="ft-tag">{f.status.live ? <><LiveDot />EN VIVO</> : f.status.finished ? 'DESTACADO · FINAL' : 'PARTIDO DESTACADO'}</span><span className="muted ft-lg"><Flag country={f.league.country} size={12} /> {f.league.name}</span></div>
      <div className="ft-main">
        <div className="ft-team"><Crest team={f.home} size={72} /><b>{f.home.name}</b></div>
        <div className="ft-score">
          {started ? <div className="ft-big">{f.goals.home}<span>:</span>{f.goals.away}</div> : <div className="ft-big ft-time">{fmtTime(f.date)}</div>}
          <StatusBadge f={f} />
        </div>
        <div className="ft-team"><Crest team={f.away} size={72} /><b>{f.away.name}</b></div>
      </div>
      <button className="btn-primary">Ver análisis completo <ChevronRight size={16} /></button>
    </motion.div>
  );
}
