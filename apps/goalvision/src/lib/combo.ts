// Generador de combinadas: convierte los mercados del modelo en selecciones y elige las que encajan con el nivel de riesgo.
import type { Analysis, Fixture } from '../api';
import { playerProps, type Markets } from './model';

export type MarketType = 'resultado' | 'goles' | 'ambos' | 'corners' | 'tarjetas' | 'remates' | 'puerta' | 'jugador';
export const MARKET_TYPES: { id: MarketType; label: string }[] = [
  { id: 'resultado', label: 'Resultado' }, { id: 'goles', label: 'Goles' }, { id: 'ambos', label: 'Ambos marcan' },
  { id: 'corners', label: 'Córners' }, { id: 'tarjetas', label: 'Tarjetas' }, { id: 'remates', label: 'Remates' },
  { id: 'puerta', label: 'Tiros a puerta' }, { id: 'jugador', label: 'Jugadores' },
];
export type Leg = { id: string; fixtureId: string; type: MarketType; label: string; p: number; detail?: string; family?: string; player?: string };
/** Familia de mercado: total, local, visitante o jugador. Dos selecciones de la misma familia se contradicen o se solapan. */
const familyOf = (l: Leg) => l.family || (l.type === 'resultado' ? 'res' : l.type === 'ambos' ? 'btts' : l.id.split(':').slice(1, -1).join(':') || l.type);
export type Level = 'segura' | 'equilibrada' | 'atrevida';
export const LEVELS: { id: Level; label: string; target: number; hint: string }[] = [
  { id: 'segura', label: 'Segura', target: 0.8, hint: 'cada selección ~80%' },
  { id: 'equilibrada', label: 'Equilibrada', target: 0.7, hint: 'cada selección ~70%' },
  { id: 'atrevida', label: 'Atrevida', target: 0.6, hint: 'cada selección ~60%, paga más' },
];

const ou = (base: string, kind: string, line: number, over: number, type: MarketType, fid: string, who = ''): Leg[] => [
  { id: `${fid}:${base}:o${line}`, fixtureId: fid, type, label: `${who}Más de ${line} ${kind}`, p: over },
  { id: `${fid}:${base}:u${line}`, fixtureId: fid, type, label: `${who}Menos de ${line} ${kind}`, p: 1 - over },
];

/** Todas las selecciones posibles de un partido. */
export function legsFor(f: Fixture, a: Analysis, mk: Markets): Leg[] {
  const fid = String(f.id), H = f.home.name, A = f.away.name;
  const L: Leg[] = [
    { id: `${fid}:1`, fixtureId: fid, type: 'resultado', label: `Gana ${H}`, p: mk.p1 },
    { id: `${fid}:2`, fixtureId: fid, type: 'resultado', label: `Gana ${A}`, p: mk.p2 },
    { id: `${fid}:X`, fixtureId: fid, type: 'resultado', label: 'Empate', p: mk.pX },
    { id: `${fid}:1X`, fixtureId: fid, type: 'resultado', label: `${H} o empate`, p: mk.dc1X },
    { id: `${fid}:X2`, fixtureId: fid, type: 'resultado', label: `${A} o empate`, p: mk.dcX2 },
    { id: `${fid}:12`, fixtureId: fid, type: 'resultado', label: 'No hay empate', p: mk.dc12 },
    { id: `${fid}:bttsY`, fixtureId: fid, type: 'ambos', label: 'Ambos marcan: Sí', p: mk.btts },
    { id: `${fid}:bttsN`, fixtureId: fid, type: 'ambos', label: 'Ambos marcan: No', p: 1 - mk.btts },
    ...mk.overs.flatMap((o) => ou('g', 'goles', o.line, o.over, 'goles', fid)),
    ...mk.homeOver.flatMap((o) => ou('gh', o.line === 0.5 ? 'gol' : 'goles', o.line, o.over, 'goles', fid, `${H}: `)),
    ...mk.awayOver.flatMap((o) => ou('ga', o.line === 0.5 ? 'gol' : 'goles', o.line, o.over, 'goles', fid, `${A}: `)),
  ];
  if (mk.corners) L.push(...mk.corners.lines.flatMap((l) => ou('c', 'córners', l.line, l.over, 'corners', fid)));
  if (mk.cards) L.push(...mk.cards.lines.flatMap((l) => ou('k', 'tarjetas', l.line, l.over, 'tarjetas', fid)));
  if (mk.shots) {
    L.push(...mk.shots.lines.flatMap((l) => ou('s', 'remates', l.line, l.over, 'remates', fid)));
    L.push(...mk.shots.home.flatMap((l) => ou('sh', 'remates', l.line, l.over, 'remates', fid, `${H}: `)));
    L.push(...mk.shots.away.flatMap((l) => ou('sa', 'remates', l.line, l.over, 'remates', fid, `${A}: `)));
  }
  if (mk.sot) {
    L.push(...mk.sot.lines.flatMap((l) => ou('t', 'tiros a puerta', l.line, l.over, 'puerta', fid)));
    L.push(...mk.sot.home.flatMap((l) => ou('th', 'tiros a puerta', l.line, l.over, 'puerta', fid, `${H}: `)));
    L.push(...mk.sot.away.flatMap((l) => ou('ta', 'tiros a puerta', l.line, l.over, 'puerta', fid, `${A}: `)));
  }
  // Jugadores titulares habituales: remata, tiro a puerta, tarjeta, marca
  const sq = a.squadStats;
  if (sq) {
    for (const [list, lam, avgGf] of [[sq.home, mk.lambdaHome, a.home.season?.gfAvg], [sq.away, mk.lambdaAway, a.away.season?.gfAvg]] as const) {
      const regulars = list.filter((p) => p.apps >= 4 && p.starts / Math.max(1, p.apps) >= 0.6 && p.minutes >= 360);
      for (const p of regulars) {
        const expMin = Math.min(88, p.minutes / Math.max(1, p.apps));
        const pp = playerProps(p, expMin, avgGf ? Math.max(0.7, Math.min(1.4, lam / avgGf)) : 1);
        if (!pp) continue;
        const pid = `${fid}:pl${p.id}`, nm = p.name, family = `pl${p.id}`, player = p.name;
        const shots1 = 1 - Math.exp(-(p.shots / p.minutes) * expMin);
        if (p.shots) L.push({ id: `${pid}:s`, family, player, fixtureId: fid, type: 'jugador', label: `${nm}: 1+ remate`, p: shots1, detail: `${(pp.shots90).toFixed(1)} remates/90'` });
        if (p.shotsOn) L.push({ id: `${pid}:t`, family, player, fixtureId: fid, type: 'jugador', label: `${nm}: 1+ tiro a puerta`, p: pp.sotOver05, detail: `${pp.sot90.toFixed(1)} a puerta/90'` });
        if (p.yellow >= 2) L.push({ id: `${pid}:k`, family, player, fixtureId: fid, type: 'jugador', label: `${nm}: ve tarjeta`, p: pp.card, detail: `${p.yellow} amarillas en ${p.apps} partidos` });
        if (p.goals >= 2) L.push({ id: `${pid}:g`, family, player, fixtureId: fid, type: 'jugador', label: `${nm}: marca`, p: pp.scorer, detail: `${p.goals} goles en ${p.apps} partidos` });
      }
    }
  }
  return L.filter((l) => l.p > 0.02 && l.p < 0.995 && Number.isFinite(l.p));
}

/** Arma la combinada: una selección por tipo y partido, la más cercana al objetivo del nivel. */
export function buildCombo(all: Leg[], opts: { types: MarketType[]; n: number; level: Level; perMatch: number; exclude: Set<string>; seed: number; players?: string[] }): Leg[] {
  const target = LEVELS.find((l) => l.id === opts.level)!.target;
  const lo = target - 0.06, hi = Math.min(0.92, target + 0.1);
  // mejor línea por (partido, tipo): la más cercana al objetivo dentro de la banda
  const best = new Map<string, Leg[]>();
  for (const l of all) {
    if (!opts.types.includes(l.type) || opts.exclude.has(l.id) || l.p < lo || l.p > hi) continue;
    const k = `${l.fixtureId}|${familyOf(l)}`;
    (best.get(k) || best.set(k, []).get(k)!).push(l);
  }
  // un poco de aleatoriedad controlada para «Otra combinación»
  let s = opts.seed || 1; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pool: Leg[] = [];
  best.forEach((ls) => { ls.sort((x, y) => Math.abs(x.p - target) - Math.abs(y.p - target)); pool.push(ls[Math.min(ls.length - 1, opts.seed > 1 ? Math.floor(rnd() * Math.min(2, ls.length)) : 0)]); });
  const score = (l: Leg) => 1 - Math.abs(l.p - target) * 2 + l.p * 0.2 + (opts.seed > 1 ? rnd() * 0.08 : 0);
  pool.sort((x, y) => score(y) - score(x));
  const out: Leg[] = [], perMatch = new Map<string, number>(), perType = new Map<MarketType, number>();
  const ok = (l: Leg) => (perMatch.get(l.fixtureId) || 0) < opts.perMatch && !out.some((o) => o.fixtureId === l.fixtureId && familyOf(o) === familyOf(l));
  const take = (l: Leg) => { out.push(l); perMatch.set(l.fixtureId, (perMatch.get(l.fixtureId) || 0) + 1); perType.set(l.type, (perType.get(l.type) || 0) + 1); };
  // 0.º los jugadores elegidos entran siempre: su selección más cercana al objetivo (aunque quede fuera de la banda)
  for (const name of opts.players || []) {
    if (out.length >= opts.n) break;
    const mine = all.filter((l) => l.player === name && !opts.exclude.has(l.id) && !out.some((o) => o.id === l.id))
      .sort((x, y) => Math.abs(x.p - target) - Math.abs(y.p - target));
    const extra = opts.seed > 1 && mine.length > 1 ? mine[Math.floor(rnd() * Math.min(3, mine.length))] : mine[0];
    if (extra) { out.push(extra); perMatch.set(extra.fixtureId, (perMatch.get(extra.fixtureId) || 0) + 1); perType.set('jugador', (perType.get('jugador') || 0) + 1); }
  }
  // 1.º cubrir cada tipo pedido; 2.º rellenar con lo mejor repartiendo tipos
  for (const t of opts.types) { if (out.length >= opts.n) break; const l = pool.find((x) => x.type === t && ok(x)); if (l) take(l); }
  while (out.length < opts.n) {
    const cands = pool.filter((x) => !out.includes(x) && ok(x));
    if (!cands.length) break;
    cands.sort((x, y) => (perType.get(x.type) || 0) - (perType.get(y.type) || 0) || score(y) - score(x));
    take(cands[0]);
  }
  return out;
}

export const comboProb = (legs: Leg[]) => legs.reduce((s, l) => s * l.p, 1);

/** Con cuota objetivo: prueba tamaños y niveles y se queda con la combinada cuya cuota justa se acerca más. */
export function buildForOdds(all: Leg[], opts: { types: MarketType[]; perMatch: number; exclude: Set<string>; seed: number; players?: string[]; target: number; n?: number; level?: Level }): Leg[] {
  const ns = opts.n ? [opts.n] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const lvls = opts.level ? [opts.level] : (['segura', 'equilibrada', 'atrevida'] as Level[]);
  let best: { legs: Leg[]; err: number; p: number } | null = null;
  for (const level of lvls) for (const n of ns) {
    const legs = buildCombo(all, { ...opts, n, level });
    if (!legs.length) continue;
    const p = comboProb(legs), err = Math.abs(Math.log(1 / p) - Math.log(opts.target));
    // a igualdad de cercanía, mejor menos selecciones (más probable)
    if (!best || err < best.err - 0.02 || (Math.abs(err - best.err) <= 0.02 && legs.length < best.legs.length)) best = { legs, err, p };
  }
  // si con el límite por partido no se llega a la cuota, se permite repetir partido
  if (best && opts.perMatch < 3 && 1 / best.p < opts.target * 0.75) {
    const more: Leg[] = buildForOdds(all, { ...opts, perMatch: opts.perMatch + 1 });
    if (more.length && Math.abs(Math.log(1 / comboProb(more)) - Math.log(opts.target)) < best.err) return more;
  }
  return best?.legs ?? [];
}
