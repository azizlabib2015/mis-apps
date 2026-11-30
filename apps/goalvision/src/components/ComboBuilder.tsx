import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { flashed } from '../lib/filterStore';
import { Link } from 'react-router-dom';
import { Check, Clock, Copy, Flag, Info, Lock, Minus, Pin, Plus, RefreshCw, Search, Shuffle, X } from 'lucide-react';
import type { Fixture } from '../api';
import { getPref, setPref } from '../lib/auth';
import { quarterKelly } from '../lib/QuantEngine';
import { Crosshair } from 'lucide-react';
import { LEVELS, MARKET_TYPES, buildCombo, buildForOdds, comboOdd, comboProb, type Leg, type Level, type MarketType } from '../lib/combo';
import { Empty, Skeleton, fmtTime } from './ui';

const DEFAULT_TYPES: MarketType[] = ['resultado', 'goles', 'corners', 'tarjetas', 'puerta'];
const pc = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`;
const odd = (p: number) => (p > 0 ? (1 / p).toFixed(2) : '—');

type Props = {
  sp: URLSearchParams; set: (k: string, v: string | null) => void; setMany: (o: Record<string, string | null>) => void;
  fixtures: Fixture[] | null; err: string | null; candidates: Fixture[]; scoped: Fixture[]; legs: Leg[]; done: number;
  leagues: { id: number; name: string; country: string; n: number }[];
  noData?: Fixture[]; onRetry?: () => void; lockAdvanced?: boolean; lineupOk?: Record<string, boolean>;
  matchInfo?: Record<string, { ref: { name: string; yellow: number } | null; regional: boolean; limited: boolean; duel?: { label: string; text: string; hot: boolean }[] }>; capped?: { shown: number; total: number; all: () => void }; collapsed?: boolean; onResult?: (r: { count: number; odd: number; p: number; pending: boolean }) => void;
  /** probabilidad conjunta (correlación dentro de cada partido); si no, producto */ jointOf?: (legs: Leg[]) => number;
};

/** Generador de combinadas: tipos de mercado, número de selecciones, nivel de riesgo y partido o franja. */
export default function ComboBuilder({ sp, set, setMany, fixtures, err, candidates, scoped, legs: allLegs, done, leagues, collapsed = false, onResult, noData = [], onRetry, capped, lineupOk = {}, matchInfo = {}, lockAdvanced = false, jointOf }: Props) {
  // las opciones de la combinada se pintan dentro del cajón de filtros
  const [sheetEl, setSheetEl] = useState<HTMLElement | null>(null);
  useEffect(() => { setSheetEl(collapsed ? null : document.getElementById('fs-combo')); }, [collapsed]);
  const players = (sp.get('jug') || '').split('|').filter(Boolean);
  const leagueSel = (sp.get('ligas') || '').split(',').filter(Boolean);
  const [pq, setPq] = useState('');
  // jugadores disponibles (titulares habituales de los partidos analizados)
  const playerOpts = useMemo(() => {
    const m = new Map<string, string>();
    const xi = new Set<string>();
    allLegs.forEach((l) => { if (l.player && !m.has(l.player)) m.set(l.player, l.fixtureId); if (l.player && l.lineup === 'ok') xi.add(l.player); });
    return [...m].map(([name, fid]) => ({ name, fid, xi: xi.has(name) })).sort((a, b) => Number(b.xi) - Number(a.xi) || a.name.localeCompare(b.name, 'es'));
  }, [allLegs]);
  const playerFx = new Set(allLegs.filter((l) => l.player && players.includes(l.player)).map((l) => l.fixtureId));
  // con jugador elegido y sin partido fijo, la combinada se centra en los partidos de esos jugadores
  const legs = players.length && !sp.get('pt') && playerFx.size ? allLegs.filter((l) => playerFx.has(l.fixtureId)) : allLegs;
  const addPlayer = (name: string) => {
    const hit = playerOpts.find((o) => o.name.toLowerCase() === name.trim().toLowerCase());
    if (!hit || players.includes(hit.name)) return;
    set('jug', [...players, hit.name].join('|')); setPq('');
  };
  const types = (sp.get('mk') ? sp.get('mk')!.split(',') : DEFAULT_TYPES).filter((t) => MARKET_TYPES.some((m) => m.id === t)) as MarketType[];
  const n = Math.max(1, Math.min(10, Number(sp.get('n') || 4)));
  const level = (LEVELS.some((l) => l.id === sp.get('nivel')) ? sp.get('nivel') : 'equilibrada') as Level;
  const ptList = (sp.get('pt') || '').split(',').filter(Boolean);
  const matchSel = ptList.length === 1 ? ptList[0] : '';
  const pmRaw = sp.get('pm');
  const perMatch = matchSel || pmRaw === 'all' ? 10 : Math.max(1, Number(pmRaw || 1));
  const [exclude, setExclude] = useState<Set<string>>(new Set());
  // selecciones fijadas a mano: en la dirección (?fix=) para poder enviarlas desde otras vistas
  const pinned = (sp.get('fix') || '').split('|').filter(Boolean);
  const setPinned = (f: (p: string[]) => string[]) => set('fix', f(pinned).join('|') || null);
  const [openMk, setOpenMk] = useState<string | null>(null);
  // «Cambiar» una selección: las demás se quedan como están (bloqueo suave, sin marcarlas como fijadas)
  const [keepIds, setKeepIds] = useState<string[]>([]);
  const filterSig = [sp.get('mk'), sp.get('n'), sp.get('nivel'), sp.get('pm'), sp.get('pt'), sp.get('jug'), sp.get('cuota'), sp.get('ligas'), sp.get('de'), sp.get('a'), sp.get('date')].join('|');
  useEffect(() => { setKeepIds([]); }, [filterSig]);
  const [mkCat, setMkCat] = useState<string>('');
  const [seed, setSeed] = useState(1);
  const [copied, setCopied] = useState(false);

  const byId = useMemo(() => new Map((fixtures || []).map((f) => [String(f.id), f])), [fixtures]);
  const target = Number((sp.get('cuota') || '').replace(',', '.')) > 1 ? Number(sp.get('cuota')!.replace(',', '.')) : null;
  const combo = useMemo(() => {
    if (!types.length) return [];
    const forced = [...new Set([...pinned, ...keepIds])].map((id) => allLegs.find((l) => l.id === id)).filter((l): l is Leg => !!l && !exclude.has(l.id));
    if (target) return buildForOdds(legs, { types, perMatch, exclude, seed, players, forced, target, n: sp.has('n') ? n : undefined, level: sp.has('nivel') ? level : undefined });
    return buildCombo(legs, { types, n: Math.max(n, forced.length), level, perMatch, exclude, seed, players, forced });
  }, [legs, types.join(','), n, level, perMatch, exclude, seed, players.join('|'), target, sp.has('n'), sp.has('nivel'), pinned.join(','), keepIds.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const prob = (ls: Leg[]) => { if (!jointOf) return comboProb(ls); try { return jointOf(ls); } catch { return comboProb(ls); } };
  const total = useMemo(() => prob(combo), [combo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onResult?.({ count: combo.length, odd: total > 0 ? 1 / total : 0, p: total, pending: scoped.length - done > 0 }); }, [combo.length, total, scoped.length, done]); // eslint-disable-line react-hooks/exhaustive-deps
  // Simulador: importe + cuota real de tu casa en cada selección (si no la pones, se usa la justa)
  const [stake, setStakeS] = useState<string>(() => sp.get('imp') || String(getPref<number>('stake') ?? 10));
  useEffect(() => { const v = sp.get('imp'); if (v) { setStakeS(v); const n = Number(v); if (n > 0) setPref('stake', n); } }, [sp.get('imp')]); // eslint-disable-line react-hooks/exhaustive-deps
  const [myOdds, setMyOdds] = useState<Record<string, string>>({});
  const num = (x: string) => { const v = Number(String(x).replace(',', '.')); return Number.isFinite(v) && v > 1 ? v : null; };
  const legOdd = (l: Leg) => num(myOdds[l.id] || '') ?? l.book ?? 1 / l.p;
  const usesMine = combo.some((l) => num(myOdds[l.id] || ''));
  const usesBook = !usesMine && combo.some((l) => l.book);
  // Las selecciones sin cuota real usan la justa; si van correlacionadas (mismo partido), su parte justa se corrige
  // con la correlación para que el EV salga sólo de las cuotas reales y no de la dependencia entre selecciones.
  const realOdd = (l: Leg) => num(myOdds[l.id] || '') ?? l.book ?? null;
  const lift = combo.length ? total / Math.max(1e-9, comboProb(combo)) : 1;
  const fairLegs = combo.filter((l) => realOdd(l) == null);
  const totalOdd = combo.reduce((acc, l) => acc * legOdd(l), 1) / (fairLegs.length ? lift : 1);
  const st = Math.max(0, Number(stake.replace(',', '.')) || 0);
  const payout = st * totalOdd, ev = total * payout - st;
  // Quarter-Kelly: 0,25 × EV / (cuota − 1), en % de la banca
  const kelly = quarterKelly(total, totalOdd);
  const [bank, setBankS] = useState<string>(() => String(getPref<number>('bank') ?? ''));
  const bk = Number(bank.replace(',', '.')) || 0;
  const setBank = (v: string) => { setBankS(v); const n = Number(v.replace(',', '.')); if (Number.isFinite(n) && n > 0) setPref('bank', n); };
  const setStake = (v: string) => { setStakeS(v); const n = Number(v.replace(',', '.')); if (Number.isFinite(n) && n > 0) setPref('stake', n); };
  const eur = (x: number) => x.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  // Por qué salen menos de las pedidas
  const withData = new Set(legs.map((l) => l.fixtureId)).size;
  const short = combo.length < n && scoped.length - done === 0 && types.length > 0;
  const byLimit = short && perMatch < 10 && withData * perMatch < n;
  const pending = scoped.length - done;
  const sameMatch = new Set(combo.map((l) => l.fixtureId)).size < combo.length;

  const toggleType = (t: MarketType) => { const next = types.includes(t) ? types.filter((x) => x !== t) : [...types, t]; set('mk', next.join(',') || 'resultado'); setExclude(new Set()); };
  const copy = async () => {
    const txt = combo.map((l) => { const f = byId.get(l.fixtureId); return `${f ? `${fmtTime(f.date)} ${f.home.name} - ${f.away.name}` : ''}: ${l.label} (${pc(l.p)})`; }).join('\n') + `\nTotal: ${pc(total, 1)} · cuota justa ${odd(total)}`;
    try { await navigator.clipboard.writeText(txt); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* sin portapapeles */ }
  };

  return (
    <>
      {!collapsed && sheetEl && createPortal(<section className="cb-opts">
        <div className="cb-filters">
          <label className="pk-field">
            <span className="pk-lbl">Liga</span>
            <select className="cb-select" value={leagueSel.length === 1 ? leagueSel[0] : ''} onChange={(e) => { setMany({ ligas: e.target.value || null, pt: null }); setExclude(new Set()); }}>
              <option value="">{leagueSel.length > 1 ? `${leagueSel.length} ligas elegidas` : 'Todas las ligas'}</option>
              {leagues.map((l) => <option key={l.id} value={String(l.id)}>{l.name} ({l.n})</option>)}
            </select>
          </label>
          <label className="pk-field">
            <span className="pk-lbl">Partidos {ptList.length > 0 && <small className="muted">({ptList.length} elegidos)</small>}</span>
            <select className="cb-select" value="" onChange={(e) => { const v = e.target.value; if (!v) return; set('pt', v === '*' ? null : [...ptList.filter((x) => x !== v), v].join(',')); setExclude(new Set()); }}>
              <option value="">{ptList.length ? 'Añadir otro partido…' : `Todos (${candidates.length}) · añadir uno…`}</option>
              {ptList.length > 0 && <option value="*">Volver a todos los partidos</option>}
              {candidates.filter((f) => !ptList.includes(String(f.id))).map((f) => <option key={String(f.id)} value={String(f.id)}>{fmtTime(f.date)} · {f.home.name} - {f.away.name} ({f.league.name})</option>)}
            </select>
          </label>
          <div className="pk-field">
            <span className="pk-lbl">Jugador</span>
            <form className="lp-search cb-player" onSubmit={(e) => { e.preventDefault(); addPlayer(pq); }}>
              <Search size={17} />
              <input list="cb-players" value={pq} onChange={(e) => { setPq(e.target.value); if (playerOpts.some((o) => o.name === e.target.value)) addPlayer(e.target.value); }}
                placeholder={playerOpts.length ? `Ej. ${playerOpts[0].name}` : done < scoped.length ? 'Cargando jugadores…' : 'Sin datos de jugadores'} aria-label="Añadir jugador" disabled={!playerOpts.length} />
              <datalist id="cb-players">{playerOpts.filter((o) => !players.includes(o.name)).map((o) => { const f = byId.get(o.fid); return <option key={o.name} value={o.name}>{f ? `${f.home.name} - ${f.away.name}` : ''}</option>; })}</datalist>
            </form>
          </div>
        </div>
        {ptList.length > 0 && (
          <div className="cb-chips">
            {ptList.map((id) => { const f = byId.get(id); return <button key={id} className="cb-pchip cb-mchip" onClick={() => set('pt', ptList.filter((x) => x !== id).join(',') || null)} aria-label="Quitar partido">{f ? `${fmtTime(f.date)} ${f.home.name} - ${f.away.name}` : id}<X size={14} /></button>; })}
          </div>
        )}
        {players.length > 0 && (
          <div className="cb-chips">
            {players.map((p) => <button key={p} className="cb-pchip" onClick={() => set('jug', players.filter((x) => x !== p).join('|') || null)} aria-label={`Quitar ${p}`}>{p}<X size={14} /></button>)}
            {players.some((p) => !playerOpts.some((o) => o.name === p)) && done >= scoped.length && <small className="muted">Algún jugador no juega en los partidos filtrados.</small>}
          </div>
        )}
        <div className="pk-field">
          <span className={`pk-lbl ${flashed('mk') ? 'flash' : ''}`}>Mercados</span>
          <div className="fchips">{MARKET_TYPES.map((m) => { const lock = lockAdvanced && !['resultado', 'goles', 'ambos'].includes(m.id); return (
            <button key={m.id} className={`fopt ${types.includes(m.id) && !lock ? 'on' : ''}`} aria-pressed={types.includes(m.id)} disabled={lock} title={lock ? 'No disponible en categorías regionales' : undefined} onClick={() => toggleType(m.id)}>{lock && <Lock size={12} />}{m.label}</button>); })}</div>
          {lockAdvanced && <small className="muted">Solo ligas regionales: resultado, goles y ambos marcan.</small>}
        </div>
        <div className="cb-row">
          <div className="pk-field">
            <span className={`pk-lbl ${flashed('n') || flashed('cuota') ? 'flash' : ''}`}>Selecciones <small className="muted">{target && !sp.has('n') ? '(automático por la cuota)' : '(máx. 10)'}</small></span>
            <div className="cb-step">
              <button aria-label="Menos selecciones" onClick={() => set('n', String(Math.max(1, n - 1)))} disabled={n <= 1}><Minus size={16} /></button>
              <b>{target && !sp.has('n') ? combo.length || '–' : n}</b>
              <button aria-label="Más selecciones" onClick={() => set('n', String(Math.min(10, n + 1)))} disabled={n >= 10}><Plus size={16} /></button>
            </div>
          </div>
          {!matchSel && (
            <div className="pk-field">
              <span className={`pk-lbl ${flashed('pm') ? 'flash' : ''}`}>Por partido</span>
              <div className="pk-seg">{([1, 2, 3, 10] as const).map((k) => <button key={k} className={perMatch === k ? 'on' : ''} onClick={() => set('pm', k === 1 ? null : k === 10 ? 'all' : String(k))}>{k === 1 ? 'Máx. 1' : k === 10 ? 'Sin límite' : `Hasta ${k}`}</button>)}</div>
            </div>
          )}
        </div>
        <div className="pk-field">
          <span className={`pk-lbl ${flashed('nivel') ? 'flash' : ''}`}>Nivel de riesgo</span>
          <div className="pk-seg">{LEVELS.map((l) => <button key={l.id} className={level === l.id ? 'on' : ''} onClick={() => set('nivel', l.id === 'equilibrada' ? null : l.id)} title={l.hint}>{l.label}</button>)}</div>
          <small className="muted">{LEVELS.find((l) => l.id === level)!.hint}</small>
        </div>
      </section>, sheetEl)}

      {err && <Empty>{err}</Empty>}
      {!fixtures && !err && <Skeleton h={260} />}
      {fixtures && scoped.length === 0 && <Empty>No hay partidos con ese filtro. Prueba otra franja, otra liga u otro día.</Empty>}
      {fixtures && scoped.length > 0 && (
        <section className="cb-card card">
          <header className="cb-head">
            <div>
              <h2>Tu combinada</h2>
              {target && <button className={`cb-target ${combo.length && Math.abs(comboOdd(combo) / target - 1) <= 0.1 ? 'in' : 'out'}`} onClick={() => set('cuota', null)} aria-label="Quitar cuota objetivo">Objetivo {String(target).replace('.', ',')} {combo.length > 0 && <>→ <b>{comboOdd(combo).toFixed(2).replace('.', ',')}</b> {Math.abs(comboOdd(combo) / target - 1) <= 0.1 ? '· en margen' : '· fuera ±10%'}</>}<X size={13} /></button>}
              {capped && <small className="cb-capped">Uso los {capped.shown} partidos más relevantes de {capped.total} (tus ligas y las principales). <button className="link" onClick={capped.all}>Analizar todos</button> o filtra por liga u horas.</small>}
              <small className="muted">{pending > 0 ? <><RefreshCw size={12} className="spin" /> Analizando {done}/{scoped.length} partidos…</> : `${scoped.length} ${scoped.length === 1 ? 'partido analizado' : 'partidos analizados'}`}</small>
            </div>
            {combo.length > 0 && <div className="cb-total"><b>{pc(total, total < 0.1 ? 1 : 0)}</b><small>cuota justa {odd(total)}</small></div>}
          </header>

          {combo.length === 0 ? (
            pending > 0 ? <Skeleton h={140} /> : noData.length && onRetry ? <div className="cb-nodata"><span>No he podido cargar los datos de {noData.length === 1 ? 'este partido' : 'estos partidos'}.</span><button className="chip on" onClick={onRetry}><RefreshCw size={14} />Reintentar</button></div> : <Empty>No encuentro selecciones de esos mercados al nivel «{LEVELS.find((l) => l.id === level)!.label}». Añade mercados, baja el nivel o amplía la franja.</Empty>
          ) : (<>
            <div className="cb-groups">
              {[...new Set(combo.map((l) => l.fixtureId))].sort((a, b) => (byId.get(a)?.date || '').localeCompare(byId.get(b)?.date || '')).map((fid) => {
                const f = byId.get(fid); const ls = combo.filter((l) => l.fixtureId === fid);
                return (
                  <div key={fid} className="cb-group">
                    {f && <Link to={`/match/${f.id}`} className="cb-ghead"><span className="cb-gtime">{fmtTime(f.date)}</span><span className="cb-gteams"><b>{f.home.name} - {f.away.name}</b><small>{f.league.name}</small></span><span className="cb-gp">{ls.length} · {pc(prob(ls))}</span></Link>}
                    <div className="cb-badges">
                      {matchInfo[fid]?.regional ? <span className="bdg info"><Info size={12} />Cobertura regional: solo resultado, goles y ambos marcan</span>
                        : lineupOk[fid] ? <span className="bdg ok"><Check size={12} />XI confirmado</span> : <span className="bdg warn"><Clock size={12} />XI pendiente de confirmar</span>}
                      {matchInfo[fid]?.ref && <span className="bdg" title={matchInfo[fid]!.ref!.name}><Flag size={12} />Árbitro: {matchInfo[fid]!.ref!.yellow.toFixed(1).replace('.', ',')} tarj.</span>}
                      {matchInfo[fid]?.limited && <span className="bdg warn">Datos limitados</span>}
                      {matchInfo[fid]?.duel?.map((d) => <span key={d.label} className={`bdg duel ${d.hot ? 'hot' : ''}`} title={d.text}><Crosshair size={12} />{d.label}</span>)}
                    </div>
                    <ol className="cb-legs">
                      {ls.map((l) => (
                        <li key={l.id} className={`cb-leg ${combo.length > 2 && l.p === Math.min(...combo.map((x) => x.p)) && l.p < combo.reduce((a, x) => a + x.p, 0) / combo.length - 0.04 ? 'weak' : ''}`}>
                          <div className="cb-leg-main">
                            {f && <span className="cb-legctx">{f.league.name} · {fmtTime(f.date)}</span>}
                            <span className="cb-tag">{MARKET_TYPES.find((m) => m.id === l.type)?.label}{pinned.includes(l.id) && <em className="cb-pin"><Pin size={11} />fijada</em>}{l.lineup === 'ok' && <em className="cb-xi">titular</em>}{l.edge != null && l.edge >= 1.1 && <em className="cb-duel" title="El rival concede por encima de la media en esta estadística">duelo +{Math.round((l.edge - 1) * 100)}%</em>}</span>
                            <b>{l.label}</b>
                            {l.detail && <small className="muted cb-why">{l.detail}</small>}
                            <span className="cb-odds">
                              {l.book ? <><span>Bet365 <b>{l.book.toFixed(2)}</b></span><span>Justa <b>{odd(l.p)}</b></span>{l.p * l.book - 1 > 0.02 && <em className="ev-pos">EV+ {Math.round((l.p * l.book - 1) * 100)}%</em>}</> : <span>Justa <b>{odd(l.p)}</b></span>}
                            </span>
                            <label className="cb-odd">Tu cuota
                              <input inputMode="decimal" placeholder={l.book ? l.book.toFixed(2) : odd(l.p)} value={myOdds[l.id] || ''} onChange={(e) => setMyOdds((o) => ({ ...o, [l.id]: e.target.value }))} aria-label={`Cuota de tu casa para ${l.label}`} />
                              {num(myOdds[l.id] || '') && <em className={num(myOdds[l.id])! * l.p > 1.02 ? 'v-up' : num(myOdds[l.id])! * l.p < 0.98 ? 'v-down' : ''}>{num(myOdds[l.id])! * l.p > 1.02 ? 'con valor' : num(myOdds[l.id])! * l.p < 0.98 ? 'paga poco' : 'justa'}</em>}
                            </label>
                            <span className="cb-acts">
                              <button className={`cb-act ${pinned.includes(l.id) ? 'on' : ''}`} onClick={() => setPinned((p) => (p.includes(l.id) ? p.filter((x) => x !== l.id) : [...p, l.id]))} aria-pressed={pinned.includes(l.id)}><Pin size={14} />{pinned.includes(l.id) ? 'Desfijar' : 'Fijar'}</button>
                              {!pinned.includes(l.id) && <button className="cb-act" onClick={() => { setKeepIds(combo.filter((x) => x.id !== l.id).map((x) => x.id)); setExclude((s2) => new Set(s2).add(l.id)); }}><RefreshCw size={14} />Cambiar</button>}
                            </span>
                          </div>
                          <div className="cb-leg-p"><b>{pc(l.p)}</b><small>prob.</small></div>
                          <button className="cb-x" aria-label={`Quitar ${l.label}`} onClick={() => { if (pinned.includes(l.id)) setPinned((p) => p.filter((x) => x !== l.id)); setKeepIds((k) => k.filter((x) => x !== l.id)); setExclude((s2) => new Set(s2).add(l.id)); }}><X size={16} /></button>
                        </li>
                      ))}
                    </ol>
                    <button className="cb-addmk" onClick={() => { setOpenMk(openMk === fid ? null : fid); setMkCat(''); }} aria-expanded={openMk === fid}><Plus size={15} />{openMk === fid ? 'Cerrar mercados' : 'Añadir mercado'}</button>
                    {openMk === fid && <MarketPicker legs={allLegs.filter((l) => l.fixtureId === fid)} inCombo={new Set(combo.map((l) => l.id))} cat={mkCat} setCat={setMkCat}
                      onPick={(l) => { setPinned((p) => (p.includes(l.id) ? p : [...p, l.id])); setExclude((s) => { const n2 = new Set(s); n2.delete(l.id); return n2; }); }} />}
                  </div>
                );
              })}
            </div>
            {(() => {
              const others = scoped.filter((f) => !combo.some((l) => l.fixtureId === String(f.id)) && allLegs.some((l) => l.fixtureId === String(f.id)));
              if (!others.length) return null;
              return (
                <label className="cb-other">Crear apuesta en otro partido
                  <select className="cb-select" value="" onChange={(e) => { if (e.target.value) { setOpenMk(e.target.value); setMkCat(''); } }}>
                    <option value="">Elige partido…</option>
                    {others.map((f) => <option key={String(f.id)} value={String(f.id)}>{fmtTime(f.date)} · {f.home.name} - {f.away.name}</option>)}
                  </select>
                </label>
              );
            })()}
            {openMk && !combo.some((l) => l.fixtureId === openMk) && (
              <div className="cb-group">
                {byId.get(openMk) && <div className="cb-ghead"><span className="cb-gtime">{fmtTime(byId.get(openMk)!.date)}</span><span className="cb-gteams"><b>{byId.get(openMk)!.home.name} - {byId.get(openMk)!.away.name}</b><small>{byId.get(openMk)!.league.name}</small></span><button className="cb-x" onClick={() => setOpenMk(null)} aria-label="Cerrar"><X size={16} /></button></div>}
                <MarketPicker legs={allLegs.filter((l) => l.fixtureId === openMk)} inCombo={new Set(combo.map((l) => l.id))} cat={mkCat} setCat={setMkCat}
                  onPick={(l) => { setPinned((p) => (p.includes(l.id) ? p : [...p, l.id])); }} />
              </div>
            )}
            {noData.length > 0 && pending === 0 && <div className="cb-nodata"><span>No he podido cargar: {noData.map((f) => `${f.home.name} - ${f.away.name}`).join(', ')}.</span>{onRetry && <button className="chip on" onClick={onRetry}><RefreshCw size={14} />Reintentar</button>}</div>}
          </>)}
          {short && combo.length > 0 && (
            <div className="cb-short">
              {byLimit
                ? <p>Te salen {combo.length} de {n}: en tu filtro hay {withData} {withData === 1 ? 'partido' : 'partidos'} con datos y con «{perMatch === 1 ? 'Máx. 1' : `Hasta ${perMatch}`}» por partido caben como mucho {withData * perMatch}.</p>
                : <p>Te salen {combo.length} de {n}: no hay más selecciones de esos mercados cerca del {Math.round(LEVELS.find((l) => l.id === level)!.target * 100)}% en estos partidos.</p>}
              <div className="cb-short-act">
                {byLimit && <button className="chip on" onClick={() => set('pm', 'all')}>Quitar límite por partido</button>}
                {(sp.get('de') !== '0' || sp.get('a') !== '24') && <button className="chip" onClick={() => setMany({ de: '0', a: '24', pt: null })}>Ampliar a todo el día</button>}
                {!byLimit && types.length < MARKET_TYPES.length && <button className="chip" onClick={() => set('mk', MARKET_TYPES.map((m) => m.id).join(','))}>Usar todos los mercados</button>}
                {!byLimit && level !== 'atrevida' && <button className="chip" onClick={() => set('nivel', 'atrevida')}>Nivel atrevido</button>}
              </div>
            </div>
          )}
          {combo.length > 0 && (
            <div className="cb-sim">
              <label className="cb-stake">Apuestas
                <span><input inputMode="decimal" value={stake} onChange={(e) => setStake(e.target.value)} aria-label="Importe de la apuesta" />€</span>
              </label>
              <div><small>Cuota total</small><b>{totalOdd.toFixed(2)}</b><em>{usesMine ? 'con tus cuotas' : usesBook ? 'Bet365 + justas' : 'cuotas justas'}</em></div>
              <div><small>Cobrarías</small><b className="lime">{eur(payout)}</b><em>beneficio {eur(payout - st)}</em></div>
              {(usesMine || usesBook) && <div><small>Stake Kelly ¼</small><b className={kelly > 0 ? 'lime' : 'bad'}>{kelly > 0 ? `${(kelly * 100).toFixed(1).replace('.', ',')}%` : 'No apostar'}</b>
                <em>{kelly > 0 ? <>de tu banca{bk > 0 ? <> = <b>{eur(bk * kelly)}</b></> : ''}</> : 'sin ventaja con esta cuota'}</em>
                <label className="cb-bank">Banca<span><input inputMode="decimal" value={bank} placeholder="—" onChange={(e) => setBank(e.target.value)} aria-label="Tu banca" />€</span></label></div>}
              {(usesMine || usesBook) && <div><small>Ventaja (EV)</small><b className={ev >= 0 ? 'ok' : 'bad'}>{ev >= 0 ? '+' : ''}{st > 0 ? ((ev / st) * 100).toFixed(1) : '0'}%</b><em>{ev >= 0 ? `a la larga +${eur(ev)}` : `a la larga ${eur(ev)}`}</em></div>}
            </div>
          )}
          {sameMatch && <p className="muted cb-note">{jointOf ? 'Las selecciones del mismo partido se calculan juntas: simulo el partido 12.000 veces con goles, remates, córners, tarjetas y faltas correlacionados.' : 'Hay varias selecciones del mismo partido: no son independientes, así que la probabilidad real puede ser algo distinta.'}</p>}
          <div className="cb-actions">
            <button className="chip" onClick={() => { setKeepIds([]); setSeed((s) => s + 1); }}><Shuffle size={15} />Otra combinación</button>
            {exclude.size > 0 && <button className="chip" onClick={() => setExclude(new Set())}>Recuperar quitadas ({exclude.size})</button>}
            {combo.length > 0 && <button className="chip" onClick={copy}><Copy size={15} />{copied ? 'Copiada' : 'Copiar'}</button>}
          </div>
        </section>
      )}
    </>
  );
}

/** Lista completa de mercados de un partido, por categorías (como «Crear apuesta»). */
function MarketPicker({ legs, inCombo, cat, setCat, onPick }: { legs: Leg[]; inCombo: Set<string>; cat: string; setCat: (c: string) => void; onPick: (l: Leg) => void }) {
  const cats = MARKET_TYPES.filter((m) => legs.some((l) => l.type === m.id));
  const cur = cat && cats.some((c) => c.id === cat) ? cat : cats[0]?.id;
  const list = legs.filter((l) => l.type === cur).sort((a, b) => (a.player || '').localeCompare(b.player || '') || b.p - a.p);
  if (!cats.length) return <p className="muted cb-note" style={{ padding: 12 }}>Este partido no tiene mercados con datos.</p>;
  return (
    <div className="mkp">
      <div className="mkp-cats" role="tablist">{cats.map((c) => <button key={c.id} role="tab" aria-selected={c.id === cur} className={c.id === cur ? 'on' : ''} onClick={() => setCat(c.id)}>{c.label}</button>)}</div>
      <ul className="mkp-list">
        {list.map((l) => {
          const on = inCombo.has(l.id);
          return (
            <li key={l.id}>
              <button className={`mkp-item ${on ? 'on' : ''}`} onClick={() => onPick(l)} disabled={on}>
                <span><b>{l.label}</b>{l.detail && <small>{l.detail}</small>}</span>
                <em>{Math.round(l.p * 100)}%<small>{(1 / l.p).toFixed(2)}</small></em>
                {on ? <Pin size={15} /> : <Plus size={15} />}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
