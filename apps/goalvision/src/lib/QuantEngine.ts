// QuantEngine: núcleo matemático de GoalVision.
//  1) Dixon-Coles con decaimiento temporal para goles, 1X2, ambos marcan y 1ª parte.
//  2) Binomial negativa (r = μ² / (σ² − μ)) para córners, remates, tiros a puerta, faltas y tarjetas,
//     con el factor multiplicativo del árbitro (media del árbitro / media de la liga).
//  3) Modelo bayesiano por jugador (Gamma-Poisson): tasa por 90' encogida hacia la media de su posición,
//     × minutos esperados × factor rival × factor localía. La predictiva es una binomial negativa.
//  4) Valor esperado y Kelly fraccionado (¼).
// En ligas regionales (sin estadísticas detalladas) sólo funciona el módulo 1.
import type { Analysis, Recent, SquadPlayer } from '../api';

const DAY = 86_400_000;
/** ξ por día: vida media de 90 días (un partido de hace 3 meses pesa la mitad que el de hoy). */
export const XI = Math.LN2 / 90;
export const decay = (days: number) => Math.exp(-XI * Math.max(0, days));
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

// ───────────────────────── Distribuciones ─────────────────────────

/** Probabilidades de Poisson 0..kmax. */
export function poisPmf(lam: number, kmax: number): number[] {
  const out: number[] = []; let p = Math.exp(-lam);
  for (let k = 0; k <= kmax; k++) { out.push(p); p *= lam / (k + 1); }
  return out;
}

/** Binomial negativa por media y varianza. Si no hay sobredispersión (σ² ≤ μ) cae a Poisson. */
export function countPmf(mu: number, variance: number, kmax: number): number[] {
  if (!(mu > 0)) return [1, ...Array(kmax).fill(0)];
  if (!(variance > mu * 1.001)) return poisPmf(mu, kmax);
  const r = (mu * mu) / (variance - mu); // parámetro de dispersión
  const q = r / (r + mu); // probabilidad de «éxito»
  const out: number[] = []; let p = q ** r;
  for (let k = 0; k <= kmax; k++) { out.push(p); p *= ((k + r) / (k + 1)) * (1 - q); }
  return out;
}

const kmaxFor = (mu: number, variance: number) => Math.ceil(mu + 10 * Math.sqrt(Math.max(variance, mu, 1)) + 5);

/** P(X > line) para una línea x.5 con binomial negativa (o Poisson si σ² ≤ μ). */
export function countOver(line: number, mu: number, variance: number): number {
  const k = Math.floor(line); if (k < 0) return 1;
  const pmf = countPmf(mu, variance, Math.max(k, 1));
  let c = 0; for (let i = 0; i <= k; i++) c += pmf[i];
  return clamp(1 - c, 0, 1);
}
/** P(X ≥ k). */
export const countAtLeast = (k: number, mu: number, variance: number) => countOver(k - 0.5, mu, variance);

/** Tabla de distribución acumulada (para muestrear por cuantiles). */
export function countCdf(mu: number, variance: number): number[] {
  const pmf = countPmf(mu, variance, kmaxFor(mu, variance));
  const cdf: number[] = []; let c = 0; for (const p of pmf) { c += p; cdf.push(c); }
  return cdf;
}
/** Cuantil discreto: el menor k con F(k) ≥ u. */
export function quantile(cdf: number[], u: number) {
  let lo = 0, hi = cdf.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (cdf[mid] >= u) hi = mid; else lo = mid + 1; }
  return lo;
}

/**
 * Índice de dispersión (varianza/media) estimado con varias muestras ponderadas (una por equipo): la varianza
 * se mide alrededor de la media de CADA equipo (si no, la diferencia entre equipos se colaría como varianza)
 * y se encoge hacia el valor típico del mercado, para que 5-10 partidos no den un valor disparatado.
 */
export function dispersion(groups: { v: number; w: number }[][], prior: number, k = 8) {
  let ss = 0, sm = 0, n = 0;
  for (const g of groups) {
    const s = g.filter((x) => isNum(x.v) && x.w > 0);
    const w = s.reduce((a, x) => a + x.w, 0); if (s.length < 3 || w <= 0) continue;
    const mean = s.reduce((a, x) => a + x.v * x.w, 0) / w;
    const nEff = (w * w) / s.reduce((a, x) => a + x.w * x.w, 0);
    const v = (s.reduce((a, x) => a + x.w * (x.v - mean) ** 2, 0) / w) * (nEff > 1 ? nEff / (nEff - 1) : 1);
    ss += v * nEff; sm += mean * nEff; n += nEff;
  }
  if (!n || sm <= 0) return prior;
  const ratio = Math.max(0.8, ss / sm); // con tan pocos partidos, por debajo de Poisson es ruido
  return clamp((n * ratio + k * prior) / (n + k), 1, 3);
}
/** Índices de dispersión típicos (varianza/media) en fútbol profesional. */
export const PRIOR_DISP = { corners: 1.35, cards: 1.15, fouls: 1.25, shots: 1.6, sot: 1.4 } as const;

// ───────────────────────── 1. Dixon-Coles ─────────────────────────

export const HOME_ADV = 1.12, AWAY_ADV = 0.88;

export type DCFit = {
  lh: number; la: number; rho: number; L: number;
  att: { home: number; away: number }; def: { home: number; away: number };
  /** peso efectivo (suma de pesos temporales) de cada equipo */ nEff: { home: number; away: number };
};

/** Goles por equipo y partido en la liga (clasificación) o 1,35 si no hay datos. */
export function leagueGoalAvg(a: Analysis) {
  const s = a.standings || [];
  const gf = s.reduce((x, r) => x + r.gf, 0), pl = s.reduce((x, r) => x + r.played, 0);
  return pl > 20 ? gf / pl : 1.35;
}

/** Peso temporal de cada partido reciente (sólo los 10 últimos). */
export function recentWeights(r: Recent[], now = Date.now()) {
  const sorted = [...r].sort((x, y) => (y.fixture.timestamp || Date.parse(y.fixture.date)) - (x.fixture.timestamp || Date.parse(x.fixture.date))).slice(0, 10);
  return sorted.map((x) => {
    const t = x.fixture.timestamp ? x.fixture.timestamp * (x.fixture.timestamp < 1e12 ? 1000 : 1) : Date.parse(x.fixture.date);
    return { m: x, w: decay(Number.isFinite(t) ? (now - t) / DAY : 30) };
  });
}

/**
 * Fuerzas de ataque (α) y defensa (β) con decaimiento temporal w = e^(−ξ·t):
 *  α = media ponderada de goles marcados / (goles esperados de la liga en esa condición × defensa del rival),
 *  β = media ponderada de goles encajados / (goles esperados × ataque del rival).
 * La temporada entra como observación previa y todo se encoge hacia 1 (equipo medio).
 * λ_local = L·1,12·α_local·β_visitante ; λ_visitante = L·0,88·α_visitante·β_local.
 */
export function fitDixonColes(a: Analysis, now = Date.now()): DCFit {
  const L = leagueGoalAvg(a);
  const table = new Map((a.standings || []).filter((r) => r.played >= 3).map((r) => [String(r.team.id), r]));
  const oppAtt = (id: string | number) => { const r = table.get(String(id)); return r ? clamp(r.gf / r.played / L, 0.5, 2) : 1; };
  const oppDef = (id: string | number) => { const r = table.get(String(id)); return r ? clamp(r.ga / r.played / L, 0.5, 2) : 1; };

  const side = (t: Analysis['home'], isHome: boolean) => {
    const W = recentWeights(t.recent || [], now);
    let sa = 0, sd = 0, sw = 0;
    for (const { m: x, w } of W) {
      if (!isNum(x.gf) || !isNum(x.ga)) continue;
      const opp = x.isHome ? x.fixture.away : x.fixture.home;
      const gfObs = isNum(x.xg) ? 0.6 * x.gf + 0.4 * x.xg : x.gf; // el xG reduce el ruido del marcador
      sa += w * (gfObs / (L * (x.isHome ? HOME_ADV : AWAY_ADV) * oppDef(opp.id)));
      sd += w * (x.ga / (L * (x.isHome ? AWAY_ADV : HOME_ADV) * oppAtt(opp.id)));
      sw += w;
    }
    const s = t.season;
    // previa de temporada en la condición del partido (local en casa, visitante fuera)
    const pl = s ? (isHome ? s.playedHome : s.playedAway) : 0;
    const sAtt = s && pl ? (isHome ? s.gfAvgHome : s.gfAvgAway) / (L * (isHome ? HOME_ADV : AWAY_ADV)) : null;
    const sDef = s && pl ? (isHome ? s.gaAvgHome : s.gaAvgAway) / (L * (isHome ? AWAY_ADV : HOME_ADV)) : null;
    const kS = Math.min(pl, 8) * 0.5, k0 = 2; // pesos de la temporada y del «equipo medio»
    const att = (sa + (sAtt != null ? sAtt * kS : 0) + k0) / (sw + (sAtt != null ? kS : 0) + k0);
    const def = (sd + (sDef != null ? sDef * kS : 0) + k0) / (sw + (sDef != null ? kS : 0) + k0);
    return { att: clamp(att, 0.25, 3.5), def: clamp(def, 0.25, 3.5), n: sw };
  };
  const H = side(a.home, true), A = side(a.away, false);
  const lh = clamp(L * HOME_ADV * H.att * A.def, 0.15, 4.5);
  const la = clamp(L * AWAY_ADV * A.att * H.def, 0.1, 4);
  // ρ negativo = más 0-0 y 1-1 de lo que da Poisson; acotado para que τ ≥ 0
  const rho = clamp(-0.08, -0.9 / Math.max(lh, la, 1), 0);
  return { lh, la, rho, L, att: { home: H.att, away: A.att }, def: { home: H.def, away: A.def }, nEff: { home: H.n, away: A.n } };
}

/** Corrección τ de Dixon-Coles para 0-0, 1-0, 0-1 y 1-1. */
export function dcTau(h: number, a: number, lh: number, la: number, rho: number) {
  if (h === 0 && a === 0) return 1 - lh * la * rho;
  if (h === 0 && a === 1) return 1 + lh * rho;
  if (h === 1 && a === 0) return 1 + la * rho;
  if (h === 1 && a === 1) return 1 - rho;
  return 1;
}

/** Matriz de marcadores (Poisson bivariante con τ), normalizada. */
export function dcMatrix(lh: number, la: number, rho: number, N = 10): number[][] {
  const ph = poisPmf(lh, N), pa = poisPmf(la, N);
  const mx = ph.map((x, i) => pa.map((y, j) => Math.max(0, x * y * dcTau(i, j, lh, la, rho))));
  const tot = mx.flat().reduce((s, p) => s + p, 0) || 1;
  return mx.map((r) => r.map((p) => p / tot));
}

export type GoalMarkets = {
  p1: number; pX: number; p2: number; dc1X: number; dc12: number; dcX2: number; btts: number;
  overs: { line: number; over: number; under: number }[]; homeDist: number[]; awayDist: number[];
};
/** Todo lo que sale de la matriz: 1X2, doble oportunidad, ambos marcan y más/menos 0,5–5,5. */
export function goalMarkets(mx: number[][]): GoalMarkets {
  let p1 = 0, pX = 0, p2 = 0, btts = 0; const N = mx.length - 1;
  const tot = Array(2 * N + 1).fill(0), hd = Array(N + 1).fill(0), ad = Array(N + 1).fill(0);
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const p = mx[i][j];
    if (i > j) p1 += p; else if (i === j) pX += p; else p2 += p;
    if (i > 0 && j > 0) btts += p;
    tot[i + j] += p; hd[i] += p; ad[j] += p;
  }
  const overs = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5].map((line) => { const o = tot.reduce((s, p, k) => (k > line ? s + p : s), 0); return { line, over: o, under: 1 - o }; });
  return { p1, pX, p2, dc1X: p1 + pX, dc12: p1 + p2, dcX2: pX + p2, btts, overs, homeDist: hd, awayDist: ad };
}

/** Parte de los goles que caen en la 1ª parte según los minutos de la temporada (≈ 44 %). */
export function firstHalfGoalShare(a: Analysis) {
  const bs = [a.home.season?.goalsForMinute, a.away.season?.goalsForMinute, a.home.season?.goalsAgainstMinute, a.away.season?.goalsAgainstMinute];
  const v = bs.map((b) => (b ? ['0-15', '16-30', '31-45'].reduce((s, k) => s + (b[k]?.pct || 0), 0) / 100 : 0)).filter((x) => x > 0.15 && x < 0.85);
  return v.length ? clamp((v.reduce((s, x) => s + x, 0) / v.length) * 0.7 + 0.44 * 0.3, 0.3, 0.6) : 0.44;
}

// ───────────────────────── 3. Jugadores (bayesiano) ─────────────────────────

export type PosGroup = 'G' | 'D' | 'M' | 'F';
export const posGroup = (pos?: string | null): PosGroup => {
  const p = (pos || '').toLowerCase();
  if (/^g|goal|porter|gk/.test(p)) return 'G';
  if (/^d|def|lateral|central|back/.test(p)) return 'D';
  if (/^f|^a|for|del|att|striker|wing|extremo/.test(p)) return 'F';
  return 'M';
};
export type Rates90 = { shots: number; sot: number; goals: number; assists: number; fc: number; fd: number; yellow: number; saves: number };
const ZERO: Rates90 = { shots: 0, sot: 0, goals: 0, assists: 0, fc: 0, fd: 0, yellow: 0, saves: 0 };
/** Medias por posición de la liga profesional (por 90'), por si la plantilla no da para estimarlas. */
const DEFAULT_PRIOR: Record<PosGroup, Rates90> = {
  G: { shots: 0, sot: 0, goals: 0, assists: 0.02, fc: 0.1, fd: 0.3, yellow: 0.05, saves: 2.6 },
  D: { shots: 0.6, sot: 0.18, goals: 0.05, assists: 0.07, fc: 1.1, fd: 0.9, yellow: 0.2, saves: 0 },
  M: { shots: 1.2, sot: 0.4, goals: 0.12, assists: 0.13, fc: 1.2, fd: 1.3, yellow: 0.22, saves: 0 },
  F: { shots: 2.4, sot: 0.95, goals: 0.38, assists: 0.15, fc: 0.9, fd: 1.4, yellow: 0.14, saves: 0 },
};
/** Media por posición calculada con las dos plantillas (encogida hacia la media general). */
export function positionPriors(players: SquadPlayer[]): Record<PosGroup, Rates90> {
  const out = {} as Record<PosGroup, Rates90>;
  for (const g of ['G', 'D', 'M', 'F'] as PosGroup[]) {
    const ps = players.filter((p) => p.minutes >= 90 && posGroup(p.pos) === g);
    const min = ps.reduce((s, p) => s + p.minutes, 0) / 90;
    const sum = (f: (p: SquadPlayer) => number) => ps.reduce((s, p) => s + (f(p) || 0), 0);
    const d = DEFAULT_PRIOR[g], k = 10; // 10 partidos de previa
    const mix = (x: number, dv: number) => (x + dv * k) / (min + k);
    out[g] = { shots: mix(sum((p) => p.shots), d.shots), sot: mix(sum((p) => p.shotsOn), d.sot), goals: mix(sum((p) => p.goals), d.goals), assists: mix(sum((p) => p.assists), d.assists),
      fc: mix(sum((p) => p.foulsCommitted), d.fc), fd: mix(sum((p) => p.foulsDrawn), d.fd), yellow: mix(sum((p) => p.yellow), d.yellow), saves: mix(sum((p) => p.saves || 0), d.saves) };
  }
  return out;
}

/** Factores del equipo para sus jugadores: factor rival × factor localía de cada métrica. */
export type TeamFactors = { shots: number; sot: number; goals: number; fc: number; fd: number; cards: number; saves: number; assists: number };
export type PlayerCtx = { home: TeamFactors; away: TeamFactors; prior: Record<PosGroup, Rates90> };

export type PlayerStatus = 'titular' | 'probable' | 'suplente';
/**
 * Minutos esperados. Si suele ser sustituido antes del 70', usamos su media real (no inflamos las líneas altas).
 * Titular confirmado que suele acabar: ~85'. Probable: mezcla de P(titular) y minutos de suplente.
 */
export function expectedMinutes(p: { minutes: number; starts?: number | null; apps: number }, status: PlayerStatus) {
  const starts = p.starts ?? p.apps;
  const avgStart = p.minutes / Math.max(1, starts || p.apps || 1);
  if (status === 'suplente') return 22;
  const asStarter = avgStart < 70 ? avgStart : Math.min(88, Math.max(78, avgStart));
  if (status === 'titular') return clamp(asStarter, 20, 90);
  const pStart = p.apps ? clamp(starts / p.apps, 0, 1) : 0.5;
  return clamp(pStart * asStarter + (1 - pStart) * 20, 10, 90);
}

/**
 * Predictiva Gamma-Poisson: con previa Gamma(α₀ = tasa_posición·k, β₀ = k partidos) y el registro del jugador
 * (count en minutes), la tasa posterior es Gamma(α₀ + count, β₀ + minutes/90). Para una exposición
 * e = (min. esperados / 90) × factor, el número de eventos sigue una binomial negativa r = α, q = β / (β + e).
 * Devuelve P(X ≥ k).
 */
export function playerAtLeast(count: number, minutes: number, prior90: number, expMin: number, factor: number, k: number, priorMatches = 3) {
  const alpha = count + prior90 * priorMatches, beta = minutes / 90 + priorMatches;
  const e = (expMin / 90) * factor;
  if (alpha <= 0 || e <= 0) return 0;
  const q = beta / (beta + e);
  let c = 0, p = q ** alpha; for (let i = 0; i < k; i++) { c += p; p *= ((i + alpha) / (i + 1)) * (1 - q); }
  return clamp(1 - c, 0, 1);
}
/** Media posterior del número de eventos en el partido. */
export const playerLambda = (count: number, minutes: number, prior90: number, expMin: number, factor: number, priorMatches = 3) =>
  ((count + prior90 * priorMatches) / (minutes / 90 + priorMatches)) * (expMin / 90) * factor;

export type PlayerInput = { pos?: string | null; minutes: number; apps: number; starts?: number | null; goals: number; assists: number; shots: number; shotsOn: number; foulsCommitted: number; foulsDrawn: number; yellow: number; saves?: number };
export type PlayerModel = { expMin: number; group: PosGroup; lam: Rates90; probs: Record<string, number> };
/** Modelo completo del jugador en este partido: tasas esperadas y probabilidades con las claves del generador. */
export function playerModel(p: PlayerInput, status: PlayerStatus, f: TeamFactors | null, prior: Record<PosGroup, Rates90> | null): PlayerModel | null {
  if (!p.minutes) return null;
  const g = posGroup(p.pos), pr = prior?.[g] || DEFAULT_PRIOR[g], F = f || { shots: 1, sot: 1, goals: 1, fc: 1, fd: 1, cards: 1, saves: 1, assists: 1 };
  const expMin = expectedMinutes(p, status);
  const at = (count: number, pri: number, fac: number, k: number) => playerAtLeast(count, p.minutes, pri, expMin, fac, k);
  const lam = (count: number, pri: number, fac: number) => playerLambda(count, p.minutes, pri, expMin, fac);
  const L: Rates90 = { shots: lam(p.shots, pr.shots, F.shots), sot: lam(p.shotsOn, pr.sot, F.sot), goals: lam(p.goals, pr.goals, F.goals), assists: lam(p.assists, pr.assists, F.assists),
    fc: lam(p.foulsCommitted, pr.fc, F.fc), fd: lam(p.foulsDrawn, pr.fd, F.fd), yellow: lam(p.yellow, pr.yellow, F.cards), saves: lam(p.saves || 0, pr.saves, F.saves) };
  const probs: Record<string, number> = {
    s: at(p.shots, pr.shots, F.shots, 1), s2: at(p.shots, pr.shots, F.shots, 2), s3: at(p.shots, pr.shots, F.shots, 3),
    t: at(p.shotsOn, pr.sot, F.sot, 1), t2: at(p.shotsOn, pr.sot, F.sot, 2),
    fc: at(p.foulsCommitted, pr.fc, F.fc, 1), fc2: at(p.foulsCommitted, pr.fc, F.fc, 2),
    fd: at(p.foulsDrawn, pr.fd, F.fd, 1), fd2: at(p.foulsDrawn, pr.fd, F.fd, 2),
    k: at(p.yellow, pr.yellow, F.cards, 1), g: at(p.goals, pr.goals, F.goals, 1), a: at(p.assists, pr.assists, F.assists, 1),
  };
  probs.ga = 1 - (1 - probs.g) * (1 - probs.a);
  if (g === 'G') { probs.sv2 = at(p.saves || 0, pr.saves, F.saves, 2); probs.sv3 = at(p.saves || 0, pr.saves, F.saves, 3); probs.sv4 = at(p.saves || 0, pr.saves, F.saves, 4); }
  return { expMin, group: g, lam: L, probs };
}
export const ZERO_RATES = ZERO;

// ───────────────────────── 4. Valor esperado y Kelly ─────────────────────────

/** EV = P_modelo × cuota − 1 (en tanto por uno). */
export const evPct = (p: number, odd: number) => p * odd - 1;
/** Quarter-Kelly: 0,25 × EV / (cuota − 1). Fracción de la banca; 0 si no hay ventaja. */
export const quarterKelly = (p: number, odd: number) => (odd > 1 ? Math.max(0, (0.25 * evPct(p, odd)) / (odd - 1)) : 0);
export const fair = (p: number) => (p > 0 ? 1 / p : Infinity);
