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
/** Grupo de mercado dentro de un partido: limita cuántas selecciones «parecidas» se juntan. */
const groupOf = (l: Leg) => {
  const f = familyOf(l);
  if (l.type === 'jugador') return f;
  if (f === 'res') return 'res';
  if (f === 'btts' || f === 'g' || f === 'gh' || f === 'ga') return 'goles';
  if (f === 's' || f === 'sh' || f === 'sa') return 'remates';
  if (f === 't' || f === 'th' || f === 'ta') return 'puerta';
  return f;
};
const GROUP_MAX: Record<string, number> = { res: 1, goles: 2, remates: 2, puerta: 2 };
/** Dos selecciones del mismo partido que se contradicen (no pueden darse a la vez o casi nunca). */
function conflicts(a: Leg, b: Leg) {
  if (a.fixtureId !== b.fixtureId) return false;
  const k = (l: Leg) => l.id.slice(l.fixtureId.length + 1);
  const pair = (x: string, y: string, test: (p: string, q: string) => boolean) => test(x, y) || test(y, x);
  const ka = k(a), kb = k(b);
  const under = (s: string) => { const m = s.match(/^(g|gh|ga):u(\d+(?:\.\d+)?)$/); return m ? { who: m[1], line: Number(m[2]) } : null; };
  const over = (s: string) => { const m = s.match(/^(g|gh|ga):o(\d+(?:\.\d+)?)$/); return m ? { who: m[1], line: Number(m[2]) } : null; };
  return pair(ka, kb, (x, y) => {
    const ux = under(x), oy = over(y), uy = under(y);
    // ambos marcan + partido casi sin goles
    if (x === 'bttsY' && uy && ((uy.who === 'g' && uy.line <= 1.5) || (uy.who !== 'g' && uy.line <= 0.5))) return true;
    // total de goles bajo + un equipo que marca muchos
    if (ux && oy && ux.who === 'g' && oy.who !== 'g' && oy.line >= ux.line - 0.5) return true;
    // un equipo no marca + ese equipo gana
    if (ux && ux.line <= 0.5 && ((ux.who === 'gh' && y === '1') || (ux.who === 'ga' && y === '2'))) return true;
    // empate + «no hay empate»
    if (x === 'X' && y === '12') return true;
    return false;
  });
}

/** Arma la combinada de forma equilibrada: cubre cada partido, reparte tipos y evita selecciones incompatibles. */
export function buildCombo(all: Leg[], opts: { types: MarketType[]; n: number; level: Level; perMatch: number; exclude: Set<string>; seed: number; players?: string[] }): Leg[] {
  const target = LEVELS.find((l) => l.id === opts.level)!.target;
  const lo = target - 0.06, hi = Math.min(0.92, target + 0.1);
  let s = opts.seed || 1; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const jitter = () => (opts.seed > 1 ? rnd() * 0.08 : 0);
  const usable = all.filter((l) => opts.types.includes(l.type) && !opts.exclude.has(l.id));
  // por (partido, familia): la línea más cercana al objetivo. «strict» = dentro de la banda; «loose» = la más cercana aunque se salga (mín. 55%)
  const pick = (inBand: boolean) => {
    const m = new Map<string, Leg[]>();
    for (const l of usable) {
      if (inBand ? l.p < lo || l.p > hi : l.p < 0.55 || l.p > 0.95) continue;
      const k = `${l.fixtureId}|${familyOf(l)}`; (m.get(k) || m.set(k, []).get(k)!).push(l);
    }
    const out: Leg[] = [];
    m.forEach((ls) => { ls.sort((x, y) => Math.abs(x.p - target) - Math.abs(y.p - target)); out.push(ls[Math.min(ls.length - 1, opts.seed > 1 ? Math.floor(rnd() * Math.min(2, ls.length)) : 0)]); });
    return out;
  };
  const strict = pick(true), loose = pick(false);
  const score = (l: Leg) => 1 - Math.abs(l.p - target) * 2 + l.p * 0.2 + jitter();
  strict.sort((x, y) => score(y) - score(x)); loose.sort((x, y) => score(y) - score(x));

  const out: Leg[] = [];
  const cnt = (f: (l: Leg) => boolean) => out.filter(f).length;
  const ok = (l: Leg) => !out.some((o) => o.id === l.id) &&
    cnt((o) => o.fixtureId === l.fixtureId) < opts.perMatch &&
    !out.some((o) => o.fixtureId === l.fixtureId && familyOf(o) === familyOf(l)) &&
    cnt((o) => o.fixtureId === l.fixtureId && groupOf(o) === groupOf(l)) < (GROUP_MAX[groupOf(l)] ?? 1) &&
    !out.some((o) => conflicts(o, l));
  const take = (l: Leg | undefined) => { if (l && out.length < opts.n && ok(l)) { out.push(l); return true; } return false; };

  // 0) jugadores pedidos: siempre entran
  for (const name of opts.players || []) {
    const mine = usable.concat(all.filter((l) => l.player === name && !opts.exclude.has(l.id))).filter((l) => l.player === name)
      .sort((x, y) => Math.abs(x.p - target) - Math.abs(y.p - target));
    take(opts.seed > 1 && mine.length > 1 ? mine[Math.floor(rnd() * Math.min(3, mine.length))] : mine[0]);
  }
  // 1) cubrir cada partido (si caben): su mejor selección, de la banda o la más cercana
  const fixtures = [...new Set(usable.map((l) => l.fixtureId))];
  const bestOf = (fid: string, list: Leg[]) => list.find((l) => l.fixtureId === fid && ok(l));
  fixtures.sort((a, b) => { const sa = strict.find((l) => l.fixtureId === a), sb = strict.find((l) => l.fixtureId === b); return (sb ? score(sb) : -1) - (sa ? score(sa) : -1); });
  for (const fid of fixtures) { if (out.length >= opts.n) break; if (!out.some((o) => o.fixtureId === fid)) take(bestOf(fid, strict) || bestOf(fid, loose)); }
  // 2) repartir: primero el partido con menos selecciones, luego el tipo menos usado, luego la mejor nota
  const fill = (list: Leg[]) => {
    while (out.length < opts.n) {
      const c = list.filter(ok);
      if (!c.length) return;
      c.sort((x, y) => cnt((o) => o.fixtureId === x.fixtureId) - cnt((o) => o.fixtureId === y.fixtureId)
        || cnt((o) => o.type === x.type) - cnt((o) => o.type === y.type) || score(y) - score(x));
      take(c[0]);
    }
  };
  fill(strict);
  // 3) si faltan, completar con lo más cercano al nivel aunque se salga un poco de la banda
  fill(loose);
  // orden: por partido y por probabilidad
  const order = new Map(fixtures.map((f, i) => [f, i]));
  return out.sort((a, b) => (order.get(a.fixtureId)! - order.get(b.fixtureId)!) || b.p - a.p);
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
