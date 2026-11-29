// Motor de guiones de partido: simula el partido miles de veces con las distribuciones del QuantEngine
// unidas por una cópula gaussiana (goles, remates, tiros a puerta, córners, tarjetas y faltas correlacionados),
// y con eso mide (a) la probabilidad de cada escenario táctico y (b) la probabilidad CONJUNTA de las selecciones
// que lo cuentan, que no es el producto de las sueltas porque van correlacionadas.
import type { Analysis, Fixture, SquadPlayer } from '../api';
import type { Markets } from './model';
import { conflicts, type Leg, type MarketType } from './combo';
import { countCdf, fair, playerModel, posGroup, quantile, type PlayerStatus } from './QuantEngine';

// ───────────── Aleatoriedad reproducible ─────────────
function mulberry32(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
function gauss(r: () => number) { let u = 0; while (u === 0) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }
/** Φ(x) (función de distribución normal estándar). */
function phi(x: number) { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989422804 * Math.exp((-x * x) / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; }

// ───────────── Correlaciones de la cópula ─────────────
const VARS = ['gh', 'ga', 'shH', 'shA', 'sotH', 'sotA', 'cH', 'cA', 'kH', 'kA', 'fH', 'fA'] as const;
type Var = (typeof VARS)[number];
const IX = Object.fromEntries(VARS.map((v, i) => [v, i])) as Record<Var, number>;
/** Correlaciones de rango típicas entre estadísticas de un mismo partido (ligas top). */
const PAIRS: [Var, Var, number][] = [
  ['gh', 'shH', 0.3], ['gh', 'sotH', 0.5], ['shH', 'sotH', 0.75], ['shH', 'cH', 0.45], ['sotH', 'cH', 0.3],
  ['ga', 'shA', 0.3], ['ga', 'sotA', 0.5], ['shA', 'sotA', 0.75], ['shA', 'cA', 0.45], ['sotA', 'cA', 0.3],
  // dominio: si uno tira y saca córners, el otro menos
  ['shH', 'shA', -0.2], ['cH', 'cA', -0.15], ['shH', 'cA', -0.15], ['shA', 'cH', -0.15], ['sotH', 'sotA', -0.15], ['gh', 'shA', -0.1], ['ga', 'shH', -0.1],
  // fricción: tarjetas y faltas van juntas
  ['kH', 'kA', 0.4], ['kH', 'fH', 0.5], ['kA', 'fA', 0.5], ['fH', 'fA', 0.35], ['kH', 'fA', 0.2], ['kA', 'fH', 0.2],
];
function cholesky(R: number[][]): number[][] | null {
  const n = R.length, L = R.map(() => Array(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = R[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
    if (i === j) { if (s <= 1e-9) return null; L[i][i] = Math.sqrt(s); } else L[i][j] = s / L[j][j];
  }
  return L;
}
let CHOL: number[][] | null = null;
function chol() {
  if (CHOL) return CHOL;
  for (let shrink = 1; shrink > 0.3; shrink *= 0.9) {
    const R: number[][] = VARS.map((_, i) => VARS.map((__, j) => (i === j ? 1 : 0)));
    for (const [a, b, r] of PAIRS) { R[IX[a]][IX[b]] = r * shrink; R[IX[b]][IX[a]] = r * shrink; }
    const L = cholesky(R); if (L) return (CHOL = L);
  }
  return (CHOL = VARS.map((_, i) => VARS.map((__, j) => (i === j ? 1 : 0))));
}

// ───────────── Simulación ─────────────
export type Sim = { n: number; v: Record<Var, Int16Array>; has: Set<Var>; seed: number; f: Fixture; a: Analysis; mk: Markets; pl: Map<string, Int16Array> };
const N_SIM = 12000;
const cache = new WeakMap<Markets, Sim>();

/** Simula el partido N veces (reproducible: misma semilla por partido). */
export function simulate(f: Fixture, a: Analysis, mk: Markets): Sim {
  const hit = cache.get(mk); if (hit) return hit;
  const seed = hash(String(f.id));
  const rnd = mulberry32(seed), L = chol();
  const mx = mk.matrix, G = mx.length;
  // goles: marginal del local y condicional del visitante (respeta la matriz Dixon-Coles exacta)
  const rowSum = mx.map((r) => r.reduce((s, p) => s + p, 0));
  const cdfH: number[] = []; rowSum.reduce((c, p, i) => (cdfH[i] = c + p), 0);
  const condA = mx.map((r, i) => { const t = rowSum[i] || 1; let c = 0; return r.map((p) => (c += p / t)); });
  // contadores: binomial negativa con la media y la dispersión del modelo
  const cdfs: Partial<Record<Var, number[]>> = {};
  const nb = (v: Var, mu: number | undefined, d: number) => { if (mu != null && mu > 0) cdfs[v] = countCdf(mu, mu * d); };
  if (!mk.basic && !mk.live) {
    nb('shH', mk.shots?.expHome, mk.disp.shots); nb('shA', mk.shots?.expAway, mk.disp.shots);
    nb('sotH', mk.sot?.expHome, mk.disp.sot); nb('sotA', mk.sot?.expAway, mk.disp.sot);
    nb('cH', mk.corners?.expHome, mk.disp.corners); nb('cA', mk.corners?.expAway, mk.disp.corners);
    nb('kH', mk.cards?.expHome, mk.disp.cards); nb('kA', mk.cards?.expAway, mk.disp.cards);
    nb('fH', mk.fouls?.expHome, mk.disp.fouls); nb('fA', mk.fouls?.expAway, mk.disp.fouls);
  }
  const has = new Set<Var>(['gh', 'ga', ...(Object.keys(cdfs) as Var[])]);
  const v = Object.fromEntries(VARS.map((k) => [k, new Int16Array(N_SIM)])) as Record<Var, Int16Array>;
  const z = new Float64Array(VARS.length), x = new Float64Array(VARS.length);
  for (let s = 0; s < N_SIM; s++) {
    for (let i = 0; i < z.length; i++) z[i] = gauss(rnd);
    for (let i = 0; i < x.length; i++) { let t = 0; for (let k = 0; k <= i; k++) t += L[i][k] * z[k]; x[i] = t; }
    const gh = Math.min(G - 1, quantile(cdfH, phi(x[0]))); const ga = quantile(condA[gh], phi(x[1]));
    v.gh[s] = gh; v.ga[s] = ga;
    for (const k of has) { if (k === 'gh' || k === 'ga') continue; v[k][s] = quantile(cdfs[k]!, phi(x[IX[k]])); }
    // coherencia: tiros a puerta ≥ goles, remates ≥ tiros a puerta
    if (has.has('sotH')) { v.sotH[s] = Math.max(v.sotH[s], gh); if (has.has('shH')) v.shH[s] = Math.max(v.shH[s], v.sotH[s]); }
    if (has.has('sotA')) { v.sotA[s] = Math.max(v.sotA[s], ga); if (has.has('shA')) v.shA[s] = Math.max(v.shA[s], v.sotA[s]); }
  }
  const sim: Sim = { n: N_SIM, v, has, seed, f, a, mk, pl: new Map() };
  cache.set(mk, sim);
  return sim;
}

// ───────────── Jugadores dentro de la simulación ─────────────
const findSquad = (a: Analysis, id: number): { p: SquadPlayer; home: boolean } | null => {
  const h = a.squadStats?.home.find((p) => p.id === id); if (h) return { p: h, home: true };
  const w = a.squadStats?.away.find((p) => p.id === id); return w ? { p: w, home: false } : null;
};
function binom(n: number, p: number, r: () => number) { let c = 0; for (let i = 0; i < n; i++) if (r() < p) c++; return c; }
/** Cuenta simulada del jugador: reparto binomial del total de su equipo (si su equipo remata más, él también). */
function playerSeries(sim: Sim, pid: number, stat: string, status: PlayerStatus): Int16Array | null {
  const key = `${pid}:${stat}:${status}`; const c = sim.pl.get(key); if (c) return c;
  const sq = findSquad(sim.a, pid); const mk = sim.mk; if (!sq || !mk.players) return null;
  const { p, home } = sq;
  const pm = playerModel(p, status, home ? mk.players.home : mk.players.away, mk.players.prior); if (!pm) return null;
  const V = sim.v, out = new Int16Array(sim.n), r = mulberry32(sim.seed ^ hash(key));
  const thin = (team: Int16Array, mean: number | undefined, lam: number) => {
    if (!mean || mean <= 0) return null; const share = Math.min(0.95, lam / mean);
    for (let s = 0; s < sim.n; s++) out[s] = binom(team[s], share, r); return out;
  };
  let res: Int16Array | null = null;
  const H = (a: Var, b: Var) => (home ? V[a] : V[b]);
  switch (stat) {
    case 's': res = sim.has.has('shH') ? thin(H('shH', 'shA'), home ? mk.shots?.expHome : mk.shots?.expAway, pm.lam.shots) : null; break;
    case 't': res = sim.has.has('sotH') ? thin(H('sotH', 'sotA'), home ? mk.sot?.expHome : mk.sot?.expAway, pm.lam.sot) : null; break;
    case 'g': res = thin(H('gh', 'ga'), home ? mk.lambdaHome : mk.lambdaAway, pm.lam.goals); break;
    case 'a': res = thin(H('gh', 'ga'), home ? mk.lambdaHome : mk.lambdaAway, pm.lam.assists); break;
    case 'fc': res = sim.has.has('fH') ? thin(H('fH', 'fA'), home ? mk.fouls?.expHome : mk.fouls?.expAway, pm.lam.fc) : null; break;
    case 'fd': res = sim.has.has('fA') ? thin(H('fA', 'fH'), home ? mk.fouls?.expAway : mk.fouls?.expHome, pm.lam.fd) : null; break;
    case 'k': res = sim.has.has('kH') ? thin(H('kH', 'kA'), home ? mk.cards?.expHome : mk.cards?.expAway, pm.lam.yellow) : null; break;
    case 'sv': { // paradas del portero = tiros a puerta del rival que no son gol
      if (!sim.has.has('sotA')) break; const sot = home ? V.sotA : V.sotH, g = home ? V.ga : V.gh;
      for (let s = 0; s < sim.n; s++) out[s] = Math.max(0, sot[s] - g[s]); res = out; break;
    }
  }
  if (res) sim.pl.set(key, res);
  return res;
}

// ───────────── Selecciones → acierto en cada simulación ─────────────
const keyOf = (l: Leg) => l.id.slice(l.fixtureId.length + 1);
/** 1/0 por simulación para una selección; null si esa selección no se simula (se trata como independiente). */
export function legHits(sim: Sim, l: Leg): Uint8Array | null {
  const k = keyOf(l), V = sim.v, n = sim.n, out = new Uint8Array(n);
  const each = (f: (s: number) => boolean) => { for (let s = 0; s < n; s++) out[s] = f(s) ? 1 : 0; return out; };
  switch (k) {
    case '1': return each((s) => V.gh[s] > V.ga[s]);
    case '2': return each((s) => V.gh[s] < V.ga[s]);
    case 'X': return each((s) => V.gh[s] === V.ga[s]);
    case '1X': return each((s) => V.gh[s] >= V.ga[s]);
    case 'X2': return each((s) => V.gh[s] <= V.ga[s]);
    case '12': return each((s) => V.gh[s] !== V.ga[s]);
    case 'bttsY': return each((s) => V.gh[s] > 0 && V.ga[s] > 0);
    case 'bttsN': return each((s) => !(V.gh[s] > 0 && V.ga[s] > 0));
    case 'cm:h': return sim.has.has('cH') ? each((s) => V.cH[s] > V.cA[s]) : null;
    case 'cm:a': return sim.has.has('cH') ? each((s) => V.cA[s] > V.cH[s]) : null;
    case 'km:h': return sim.has.has('kH') ? each((s) => V.kH[s] > V.kA[s]) : null;
    case 'km:a': return sim.has.has('kH') ? each((s) => V.kA[s] > V.kH[s]) : null;
  }
  const ou = k.match(/^(g|gh|ga|c|ch|ca|k|kh|ka|f|fh|fa|s|sh|sa|t|th|ta):(o|u)(\d+(?:\.\d+)?)$/);
  if (ou) {
    const [, b, dir, ln] = ou; const line = Number(ln);
    const pair: Record<string, [Var, Var | null]> = { g: ['gh', 'ga'], gh: ['gh', null], ga: ['ga', null], c: ['cH', 'cA'], ch: ['cH', null], ca: ['cA', null], k: ['kH', 'kA'], kh: ['kH', null], ka: ['kA', null],
      f: ['fH', 'fA'], fh: ['fH', null], fa: ['fA', null], s: ['shH', 'shA'], sh: ['shH', null], sa: ['shA', null], t: ['sotH', 'sotA'], th: ['sotH', null], ta: ['sotA', null] };
    const [x, y] = pair[b]; if (!sim.has.has(x) || (y && !sim.has.has(y))) return null;
    return each((s) => { const val = V[x][s] + (y ? V[y][s] : 0); return dir === 'o' ? val > line : val < line; });
  }
  const pl = k.match(/^pl(\d+):([a-z]+)(\d?)$/);
  if (pl) {
    const pid = Number(pl[1]), stat = pl[2], kk = Number(pl[3] || 1);
    const st: PlayerStatus = l.lineup === 'ok' ? 'titular' : 'probable';
    if (stat === 'ga') { const g = playerSeries(sim, pid, 'g', st), a = playerSeries(sim, pid, 'a', st); return g && a ? each((s) => g[s] + a[s] >= 1) : null; }
    const base = stat === 'sv' ? 'sv' : stat;
    const ser = playerSeries(sim, pid, base, st); if (!ser) return null;
    return each((s) => ser[s] >= kk);
  }
  return null; // 1ª/2ª parte y especiales: fuera de la simulación
}

/**
 * Probabilidad conjunta de varias selecciones del MISMO partido:
 * P = Π p_i × lift, donde lift = P_sim(todas) / Π P_sim(cada una) recoge la correlación.
 * Así respeta las probabilidades del modelo de cada selección y sólo corrige la dependencia.
 */
export function jointProb(sim: Sim, legs: Leg[]) {
  const indep = legs.reduce((s, l) => s * l.p, 1);
  const hits = legs.map((l) => legHits(sim, l)).filter((h): h is Uint8Array => !!h);
  if (hits.length < 2) return { p: indep, indep, lift: 1 };
  let all = 0; const marg = hits.map(() => 0);
  for (let s = 0; s < sim.n; s++) { let ok = 1; for (let i = 0; i < hits.length; i++) { if (hits[i][s]) marg[i]++; else ok = 0; } all += ok; }
  const pm = marg.reduce((x, m) => x * (m / sim.n), 1);
  const lift = pm > 0 ? Math.max(0.15, Math.min(6, Math.max(all, 0.5) / sim.n / pm)) : 1;
  const p = Math.min(Math.min(...legs.map((l) => l.p)), indep * lift);
  return { p, indep, lift };
}

/** Probabilidad conjunta de una combinada con varios partidos: producto entre partidos, cópula dentro de cada uno. */
export function comboJoint(legs: Leg[], ctx: (fixtureId: string) => { f: Fixture; a: Analysis; mk: Markets } | null) {
  const byFx = new Map<string, Leg[]>(); legs.forEach((l) => byFx.set(l.fixtureId, [...(byFx.get(l.fixtureId) || []), l]));
  let p = 1;
  for (const [fid, ls] of byFx) {
    const c = ls.length > 1 ? ctx(fid) : null;
    p *= c && !c.mk.live ? jointProb(simulate(c.f, c.a, c.mk), ls).p : ls.reduce((s, l) => s * l.p, 1);
  }
  return p;
}

// ───────────── Guiones ─────────────
export type ScriptId = 'dominio' | 'abierto' | 'batalla';
export type MatchScript = {
  id: ScriptId; title: string; blurb: string;
  /** probabilidad de que el partido siga ese guion */ p: number;
  legs: Leg[]; /** prob. conjunta de las selecciones */ joint: number; /** si fueran independientes */ indep: number;
  fairOdd: number; /** cuota Bet365 si todas las selecciones la tienen (producto, sin ajuste de crear apuesta) */ book: number | null;
  pendingXI: boolean; types: MarketType[];
};

export function matchScripts(f: Fixture, a: Analysis, mk: Markets, legs: Leg[]): MatchScript[] {
  if (mk.live || f.status.finished) return [];
  const fid = String(f.id), K = keyOf;
  const mine = legs.filter((l) => l.fixtureId === fid);
  if (!mine.length) return [];
  const sim = simulate(f, a, mk), V = sim.v, n = sim.n;
  const homeFav = mk.p1 >= mk.p2, F = homeFav ? f.home.name : f.away.name, U = homeFav ? f.away.name : f.home.name;
  const fs = homeFav ? 'h' : 'a', us = homeFav ? 'a' : 'h';
  const by = (re: RegExp) => mine.filter((l) => re.test(K(l)));
  const best = (c: Leg[], t = 0.66, lo = 0.45, hi = 0.88) => c.filter((l) => l.p >= lo && l.p <= hi).sort((x, y) => Math.abs(x.p - t) - Math.abs(y.p - t))[0];
  const one = (k: string) => mine.find((l) => K(l) === k);
  const sideIds = (home: boolean) => new Set((home ? a.squadStats?.home : a.squadStats?.away)?.map((p) => p.id) || []);
  const groupOf = (l: Leg) => { const m = K(l).match(/^pl(\d+):/); const s = m ? findSquad(a, Number(m[1])) : null; return s ? posGroup(s.p.pos) : undefined; };
  const playerLegs = (stat: RegExp, home: boolean | null, group?: string) => { const ids = home == null ? null : sideIds(home);
    return mine.filter((l) => { const m = K(l).match(/^pl(\d+):([a-z0-9]+)$/); return !!m && stat.test(m[2]) && (!ids || ids.has(Number(m[1]))) && (!group || groupOf(l) === group); }); };
  const freq = (f2: (s: number) => boolean) => { let c = 0; for (let s = 0; s < n; s++) if (f2(s)) c++; return c / n; };
  const has = (v: Var) => sim.has.has(v);
  const gF = homeFav ? V.gh : V.ga, gU = homeFav ? V.ga : V.gh;

  const out: MatchScript[] = [];
  const push = (id: ScriptId, title: string, blurb: string, p: number, cand: (Leg | undefined)[]) => {
    const ls: Leg[] = [];
    for (const l of cand) if (l && !ls.some((x) => x.id === l.id || conflicts(x, l) || (x.player && x.player === l.player))) ls.push(l);
    if (ls.length < 2) return;
    const j = jointProb(sim, ls);
    const book = ls.every((l) => l.book) ? ls.reduce((s, l) => s * l.book!, 1) : null;
    out.push({ id, title, blurb, p, legs: ls, joint: j.p, indep: j.indep, fairOdd: fair(j.p), book, pendingXI: ls.some((l) => l.lineup === 'pending'), types: [...new Set(ls.map((l) => l.type))] });
  };
  const result = (homeFav ? mk.p1 : mk.p2) >= 0.5 ? one(homeFav ? '1' : '2') : one(homeFav ? '1X' : 'X2');

  // 1) Dominio / asedio del favorito
  if (mk.basic || !has('shH') || !has('cH')) {
    const pDom = freq((s) => gF[s] - gU[s] >= 2);
    push('dominio', `Dominio de ${F}`, `${F} manda en el marcador: gana por dos o más y ${U} apenas llega.`, pDom,
      [result, best(by(new RegExp(`^g${fs}:o`)), 0.6), best(by(new RegExp(`^g${us}:u`)), 0.62)]);
  } else {
    const sF = homeFav ? V.shH : V.shA, sU = homeFav ? V.shA : V.shH, cF = homeFav ? V.cH : V.cA, cU = homeFav ? V.cA : V.cH;
    const pDom = freq((s) => gF[s] > gU[s] && sF[s] >= 1.4 * sU[s] && cF[s] > cU[s]);
    const gkSaves = best(playerLegs(/^sv\d$/, !homeFav), 0.62, 0.4, 0.9);
    push('dominio', `Dominio de ${F}`, `Asedio: ${F} acumula remates y córners y el portero de ${U} trabaja.`, pDom,
      [result, best(by(new RegExp(`^s${fs}:o`))), best(by(new RegExp(`^c${fs}:o`)), 0.62) || one(`cm:${fs}`), gkSaves || best(by(new RegExp(`^t${fs}:o`)), 0.62)]);
  }

  // 2) Partido abierto / ida y vuelta
  const pOpen = freq((s) => V.gh[s] >= 1 && V.ga[s] >= 1 && V.gh[s] + V.ga[s] >= 3);
  const striker = (home: boolean) => {
    const fw = playerLegs(/^t$/, home, 'F'), sh = playerLegs(/^s$/, home, 'F');
    return best(fw, 0.6, 0.45, 0.85) || sh.filter((l) => l.p >= 0.5 && l.p <= 0.9).sort((x, y) => y.p - x.p)[0];
  };
  push('abierto', 'Partido abierto', mk.basic ? 'Ida y vuelta: goles en las dos porterías y tres o más en total.' : 'Ida y vuelta: goles en las dos porterías y los delanteros de ambos con remate.', pOpen,
    mk.basic ? [one('bttsY'), one('g:o2.5')] : [one('bttsY'), one('g:o2.5'), striker(true), striker(false)]);

  // 3) Batalla táctica / fricción
  if (mk.basic || !has('kH') || !has('fH')) {
    const pBat = freq((s) => V.gh[s] + V.ga[s] <= 2 && Math.abs(V.gh[s] - V.ga[s]) <= 1);
    push('batalla', 'Batalla táctica', 'Partido cerrado y de pocos goles; diferencia corta en el marcador.', pBat,
      [one('g:u2.5'), one(homeFav ? '1X' : 'X2'), one('bttsN')]);
  } else {
    const kT = Math.round(mk.cards!.total), fT = Math.round(mk.fouls!.total);
    const pBat = freq((s) => V.gh[s] + V.ga[s] <= 2 && V.kH[s] + V.kA[s] >= kT && V.fH[s] + V.fA[s] >= fT);
    const under = (one('g:u2.5')?.p ?? 0) >= 0.42 ? one('g:u2.5') : one('g:u3.5');
    const mid = best(playerLegs(/^fc2?$/, null, 'M'), 0.72, 0.5, 0.92);
    const ref = (mk.refCardsF ?? 1) > 1.05 ? 'árbitro tarjetero, ' : '';
    push('batalla', 'Batalla táctica', `Fricción: ${ref}muchas faltas y tarjetas, pocos goles.`, pBat,
      [best(by(/^k:o/), 0.62), best(by(/^f:o/), 0.62), under, mid]);
  }
  return out.sort((x, y) => y.p - x.p);
}
