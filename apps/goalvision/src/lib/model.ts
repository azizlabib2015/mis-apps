// Motor de probabilidades (usa QuantEngine): Dixon-Coles con decaimiento temporal para goles,
// binomial negativa para córners, tarjetas, faltas y tiros, y ajuste en vivo por tiempo restante.
import type { Analysis, MatchDetail, Recent, Season, TeamProfile } from '../api';
import { PRIOR_DISP, countOver, dcTau, dispersion, firstHalfGoalShare, fitDixonColes, goalMarkets, dcMatrix, positionPriors, recentWeights, type PlayerCtx, type TeamFactors } from './QuantEngine';

const fact = (n: number) => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
export const pois = (k: number, l: number) => (Math.exp(-l) * l ** k) / fact(k);
export const poisCdf = (k: number, l: number) => { let s = 0; for (let i = 0; i <= k; i++) s += pois(i, l); return s; };
/** P(X > line) para línea x.5 */
export const over = (line: number, l: number) => 1 - poisCdf(Math.floor(line), l);

const avg = (xs: (number | null | undefined)[]) => { const v = xs.filter((x): x is number => typeof x === 'number' && !Number.isNaN(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const blend = (a: number | null, b: number | null, wa: number) => (a == null ? b : b == null ? a : a * wa + b * (1 - wa));

export type Markets = {
  lambdaHome: number; lambdaAway: number; matrix: number[][];
  p1: number; pX: number; p2: number; dc1X: number; dc12: number; dcX2: number;
  overs: { line: number; over: number; under: number }[]; btts: number;
  homeOver: { line: number; over: number }[]; awayOver: { line: number; over: number }[];
  topScores: { h: number; a: number; p: number }[]; cleanHome: number; cleanAway: number;
  ahHomeMinus1: number; ahAwayPlus1: number; winToNilHome: number; winToNilAway: number;
  corners: { expHome: number; expAway: number; total: number; lines: { line: number; over: number }[] } | null;
  cards: { expHome: number; expAway: number; total: number; lines: { line: number; over: number }[] } | null;
  fouls: { expHome: number; expAway: number; total: number; lines: { line: number; over: number }[]; home: { line: number; over: number }[]; away: { line: number; over: number }[] } | null;
  shots: TeamLines | null; sot: TeamLines | null;
  live: boolean; minuteLeft: number; refCardsF?: number; refFoulsF?: number;
  /** ρ de Dixon-Coles */ rho: number;
  /** 1ª parte (sólo antes del partido) */ firstHalf: { lh: number; la: number; p1: number; pX: number; p2: number; btts: number; overs: { line: number; over: number }[] } | null;
  /** índice de dispersión (varianza/media) de cada contador */ disp: { corners: number; cards: number; fouls: number; shots: number; sot: number };
  /** liga sin estadísticas detalladas: sólo goles y resultado */ basic: boolean;
  /** contexto para el modelo de jugadores */ players: PlayerCtx | null;
  /** duelo: lo que cada equipo genera y concede por partido (últimos partidos) */ matchup: { home: DuelSide; away: DuelSide } | null;
};
export type DuelSide = { shots: number | null; shotsAg: number | null; sot: number | null; sotAg: number | null; corners: number | null; cornersAg: number | null;
  fouls: number | null; foulsDrawn: number | null; cards: number | null; cardsAg: number | null; gf: number | null; ga: number | null };
type Ln = { line: number; over: number }[];
export type TeamLines = { expHome: number; expAway: number; total: number; lines: Ln; home: Ln; away: Ln };
/** Ajustes externos: factor del árbitro sobre tarjetas y faltas (1 = neutro). */
export type MarketOpts = { refCardsF?: number; refFoulsF?: number; basic?: boolean };

function recentRates(t: TeamProfile) {
  const r = t.recent;
  return {
    gf: avg(r.map((x) => x.gf)), ga: avg(r.map((x) => x.ga)), xg: avg(r.map((x) => x.xg)),
    corners: avg(r.map((x) => x.corners)), cornersAg: avg(r.map((x) => x.cornersAgainst)),
    yellow: avg(r.map((x) => x.yellow)), oppYellow: avg(r.map((x) => x.oppYellow)),
    fouls: avg(r.map((x) => x.fouls)), foulsDrawn: avg(r.map((x) => x.foulsDrawn ?? null)),
    shots: avg(r.map((x) => x.shots)), shotsAg: avg(r.map((x) => x.shotsAg ?? null)), sot: avg(r.map((x) => x.shotsOn)), sotAg: avg(r.map((x) => x.shotsOnAg ?? null)),
  };
}

/** Goles esperados de Dixon-Coles con decaimiento temporal (ver QuantEngine). */
export function expectedGoals(a: Analysis) { const f = fitDixonColes(a); return { lh: f.lh, la: f.la, rho: f.rho }; }

export function buildMarkets(a: Analysis, m?: MatchDetail, opts: MarketOpts = {}): Markets {
  const rcf = opts.refCardsF ?? 1, rff = opts.refFoulsF ?? 1;
  const { lh, la, rho: rhoFit } = expectedGoals(a);
  // Regionales: sólo el módulo de goles (Dixon-Coles); nada de córners, tarjetas, faltas, tiros ni jugadores
  const basic = !!opts.basic || String(a.fixtureId).startsWith('lp_');
  const st = m?.fixture.status;
  const live = !!st?.live;
  const elapsed = live ? Math.min(90, st?.elapsed || 0) : 0;
  const minuteLeft = live ? Math.max(1, 92 - elapsed) : 90;
  const cur = live ? { h: m!.fixture.goals.home || 0, a: m!.fixture.goals.away || 0 } : { h: 0, a: 0 };
  const scale = minuteLeft / 92;
  const rlh = live ? lh * scale : lh, rla = live ? la * scale : la;

  const N = 10, rho = live ? 0 : rhoFit;
  const mx: number[][] = Array.from({ length: N + 1 }, () => Array(N + 1).fill(0));
  let tot = 0;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const p = pois(i, rlh) * pois(j, rla) * dcTau(i, j, rlh, rla, rho);
    mx[i][j] = Math.max(0, p); tot += mx[i][j];
  }
  // matriz de resultado FINAL (marcador actual + goles restantes)
  const fin: number[][] = Array.from({ length: N + 1 }, () => Array(N + 1).fill(0));
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const fh = Math.min(N, i + cur.h), fa = Math.min(N, j + cur.a);
    fin[fh][fa] += mx[i][j] / tot;
  }
  let p1 = 0, pX = 0, p2 = 0, btts = 0, ah1 = 0, ahA1 = 0, wtnH = 0, wtnA = 0, csH = 0, csA = 0;
  const goalsDist = Array(2 * N + 1).fill(0), hd = Array(N + 1).fill(0), ad = Array(N + 1).fill(0);
  const scores: { h: number; a: number; p: number }[] = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const p = fin[i][j];
    if (i > j) p1 += p; else if (i === j) pX += p; else p2 += p;
    if (i > 0 && j > 0) btts += p;
    if (i - j >= 2) ah1 += p; // -1 hándicap: gana por 2+
    if (i > j && j === 0) wtnH += p;
    if (j > i && i === 0) wtnA += p;
    if (j === 0) csH += p; if (i === 0) csA += p;
    goalsDist[i + j] += p; hd[i] += p; ad[j] += p;
    scores.push({ h: i, a: j, p });
  }
  ahA1 = 1 - ah1; // visitante +1 (europeo): no pierde por 2 o más
  const cum = (d: number[], line: number) => d.reduce((s, p, k) => (k > line ? s + p : s), 0);
  const overs = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5].map((line) => { const o = cum(goalsDist, line); return { line, over: o, under: 1 - o }; });
  // 1ª parte: Dixon-Coles con λ × (parte de los goles que llegan antes del descanso)
  let firstHalf: Markets['firstHalf'] = null;
  if (!live) {
    const sh = firstHalfGoalShare(a), l1 = lh * sh, l2 = la * sh;
    const g = goalMarkets(dcMatrix(l1, l2, rho * 0.5, 8));
    firstHalf = { lh: l1, la: l2, p1: g.p1, pX: g.pX, p2: g.p2, btts: g.btts, overs: g.overs.filter((o) => o.line <= 2.5).map((o) => ({ line: o.line, over: o.over })) };
  }
  // Dispersión (varianza/media) de cada contador con los partidos recientes ponderados en el tiempo
  const wH = recentWeights(a.home.recent || []), wA = recentWeights(a.away.recent || []);
  // una muestra por equipo: el total de sus partidos (lo suyo + lo del rival) o sólo lo suyo
  const per = (f: (x: Recent) => number | null | undefined, g?: (x: Recent) => number | null | undefined) => [wH, wA].map((W) => W.map(({ m: x, w }) => { const u = f(x), v = g ? g(x) : 0; return { v: u != null && v != null ? u + v : NaN, w }; }));
  const disp = {
    corners: dispersion(per((x) => x.corners, (x) => x.cornersAgainst), PRIOR_DISP.corners),
    cards: dispersion(per((x) => x.yellow, (x) => x.oppYellow), PRIOR_DISP.cards),
    fouls: dispersion(per((x) => x.fouls), PRIOR_DISP.fouls),
    shots: dispersion(per((x) => x.shots), PRIOR_DISP.shots),
    sot: dispersion(per((x) => x.shotsOn), PRIOR_DISP.sot),
  };
  const nbOver = (line: number, mu: number, d: number) => countOver(line, mu, mu * d);

  // Córners
  const rh = recentRates(a.home), ra = recentRates(a.away);
  let corners: Markets['corners'] = null;
  if (!basic && rh.corners != null && ra.corners != null) {
    const eh = blend(rh.corners, ra.cornersAg, 0.55)! * 1.04, ea = blend(ra.corners, rh.cornersAg, 0.55)! * 0.96;
    const curC = live && m ? (m.statistics.reduce((s, t) => s + (t.stats['Corner Kicks'] || 0), 0)) : 0;
    const total = curC + (eh + ea) * (live ? scale : 1);
    const lam = (eh + ea) * (live ? scale : 1);
    corners = { expHome: eh, expAway: ea, total, lines: [6.5, 7.5, 8.5, 9.5, 10.5, 11.5, 12.5].map((line) => ({ line, over: line < curC ? 1 : nbOver(line - curC, lam, disp.corners) })) };
  }
  // Tarjetas (amarillas)
  let cards: Markets['cards'] = null;
  const sy = (s: Season | null) => (s && s.played ? s.yellowAvg : null);
  const yh = blend(sy(a.home.season), rh.yellow, 0.6), ya = blend(sy(a.away.season), ra.yellow, 0.6);
  if (!basic && yh != null && ya != null) {
    // las tarjetas suben en partidos igualados (derbi factor ligero)
    const tight = 1 + Math.max(0, 0.12 - Math.abs(p1 - p2) * 0.2);
    const eh = yh * tight * rcf, ea = ya * 1.05 * tight * rcf;
    const curY = live && m ? m.events.filter((e) => e.type === 'Card').length : 0;
    // ~62% de las amarillas llegan en la 2ª parte → peso temporal no lineal
    const remFrac = live ? Math.min(1, (minuteLeft / 92) ** 0.8) : 1;
    const lam = (eh + ea) * remFrac;
    cards = { expHome: eh, expAway: ea, total: curY + lam, lines: [1.5, 2.5, 3.5, 4.5, 5.5, 6.5].map((line) => ({ line, over: line < curY ? 1 : nbOver(line - curY, lam, disp.cards) })) };
  }
  // Faltas: lo que comete cada equipo mezclado con lo que suele provocar el rival
  let fouls: Markets['fouls'] = null;
  const fdH = a.home.season?.fd, fdA = a.away.season?.fd;
  const hCommit = blend(fdH?.fouls ?? null, rh.fouls, 0.5), aCommit = blend(fdA?.fouls ?? null, ra.fouls, 0.5);
  const hDrawn = blend(fdH?.foulsAgainst ?? null, rh.foulsDrawn, 0.5), aDrawn = blend(fdA?.foulsAgainst ?? null, ra.foulsDrawn, 0.5);
  if (!basic && hCommit != null && aCommit != null) {
    const eh = blend(hCommit, aDrawn, 0.6)! * rff, ea = blend(aCommit, hDrawn, 0.6)! * rff;
    const curH = live && m ? m.statistics.find((t) => t.teamId === m.fixture.home.id)?.stats.Fouls || 0 : 0;
    const curA = live && m ? m.statistics.find((t) => t.teamId === m.fixture.away.id)?.stats.Fouls || 0 : 0;
    const k = live ? scale : 1;
    const ln = (base: number, cur: number, lines: number[]) => lines.map((line) => ({ line, over: line < cur ? 1 : nbOver(line - cur, base * k, disp.fouls) }));
    fouls = { expHome: eh, expAway: ea, total: curH + curA + (eh + ea) * k, lines: ln(eh + ea, curH + curA, [19.5, 21.5, 23.5, 25.5, 27.5]), home: ln(eh, curH, [9.5, 10.5, 11.5, 12.5, 13.5]), away: ln(ea, curA, [9.5, 10.5, 11.5, 12.5, 13.5]) };
  }
  // Remates y tiros a puerta: lo que tira cada equipo mezclado con lo que concede el rival,
  // corregido por los goles esperados del partido. Sólo antes del partido (en vivo no se recalcula).
  const teamLines = (hFor: number | null, hAg: number | null, aFor: number | null, aAg: number | null, totL: number[], teamL: number[], d: number): TeamLines | null => {
    if (basic || live || hFor == null || aFor == null) return null;
    const gH = rh.gf != null && rh.gf > 0.2 ? Math.max(0.8, Math.min(1.25, lh / rh.gf)) : 1;
    const gA = ra.gf != null && ra.gf > 0.2 ? Math.max(0.8, Math.min(1.25, la / ra.gf)) : 1;
    const eh = blend(hFor, aAg, 0.6)! * (0.7 + 0.3 * gH), ea = blend(aFor, hAg, 0.6)! * (0.7 + 0.3 * gA);
    // los tiros tienen más varianza que una Poisson: binomial negativa con la dispersión observada
    const nb = (line: number, mu: number) => nbOver(line, mu, d);
    return { expHome: eh, expAway: ea, total: eh + ea, lines: totL.map((line) => ({ line, over: nb(line, eh + ea) })), home: teamL.map((line) => ({ line, over: nb(line, eh) })), away: teamL.map((line) => ({ line, over: nb(line, ea) })) };
  };
  const shots = teamLines(rh.shots, rh.shotsAg, ra.shots, ra.shotsAg, [19.5, 21.5, 23.5, 25.5, 27.5, 29.5], [7.5, 9.5, 11.5, 13.5, 15.5], disp.shots);
  const sot = teamLines(rh.sot, rh.sotAg, ra.sot, ra.sotAg, [5.5, 6.5, 7.5, 8.5, 9.5, 10.5], [2.5, 3.5, 4.5, 5.5, 6.5], disp.sot);
  // Factores rival × localía para el modelo de jugadores
  let players: PlayerCtx | null = null;
  if (!basic && a.squadStats) {
    const r = (x: number | null | undefined, ref: number | null | undefined, lo = 0.75, hi = 1.3) => (x != null && ref ? Math.max(lo, Math.min(hi, x / ref)) : 1);
    const mean2 = (x: number | null, y: number | null) => (x != null && y != null ? (x + y) / 2 : x ?? y);
    const shM = mean2(rh.shots, ra.shots), sotM = mean2(rh.sot, ra.sot), fM = mean2(rh.fouls, ra.fouls);
    const gH = a.home.season?.gfAvg, gA = a.away.season?.gfAvg;
    const team = (home: boolean): TeamFactors => {
      const me = home ? rh : ra, op = home ? ra : rh;
      const loc = home ? 1.04 : 0.96;
      return {
        shots: r(op.shotsAg, shM) * loc, sot: r(op.sotAg, sotM) * loc,
        goals: r(home ? lh : la, home ? gH : gA, 0.6, 1.6), assists: r(home ? lh : la, home ? gH : gA, 0.6, 1.6),
        fc: r(op.foulsDrawn, fM) * (home ? 0.97 : 1.03) * rff, fd: r(op.fouls, fM) * (home ? 1.03 : 0.97) * rff,
        cards: rcf * (home ? 0.95 : 1.05),
        saves: r(op.sot, me.sotAg ?? sotM),
      };
    };
    players = { home: team(true), away: team(false), prior: positionPriors([...a.squadStats.home, ...a.squadStats.away]) };
  }
  scores.sort((x, y) => y.p - x.p);
  return {
    lambdaHome: lh, lambdaAway: la, matrix: fin, p1, pX, p2, dc1X: p1 + pX, dc12: p1 + p2, dcX2: pX + p2,
    overs, btts, homeOver: [0.5, 1.5, 2.5].map((line) => ({ line, over: cum(hd, line) })), awayOver: [0.5, 1.5, 2.5].map((line) => ({ line, over: cum(ad, line) })),
    topScores: scores.slice(0, 9), cleanHome: csH, cleanAway: csA, ahHomeMinus1: ah1, ahAwayPlus1: ahA1, winToNilHome: wtnH, winToNilAway: wtnA,
    corners, cards, fouls, shots, sot, live, minuteLeft, refCardsF: rcf, refFoulsF: rff,
    rho, firstHalf, disp, basic, players,
    matchup: basic ? null : (() => {
      const side = (r: ReturnType<typeof recentRates>): DuelSide => ({ shots: r.shots, shotsAg: r.shotsAg, sot: r.sot, sotAg: r.sotAg, corners: r.corners, cornersAg: r.cornersAg,
        fouls: r.fouls, foulsDrawn: r.foulsDrawn, cards: r.yellow, cardsAg: r.oppYellow, gf: r.gf, ga: r.ga });
      return rh.shots == null && rh.corners == null && ra.shots == null ? null : { home: side(rh), away: side(ra) };
    })(),
  };
}

export const fairOdd = (p: number) => (p <= 0.001 ? '—' : (1 / p).toFixed(2));
export const pct = (p: number, d = 0) => `${(p * 100).toFixed(d)}%`;

// ---------- Insights automáticos ----------
export type Insight = { tone: 'good' | 'warn' | 'info'; icon: string; title: string; text: string; weight: number };

const count = (r: Recent[], f: (x: Recent) => boolean) => r.filter(f).length;

export function insights(a: Analysis, mk: Markets): Insight[] {
  const out: Insight[] = [];
  const H = a.home.team.name, A = a.away.team.name;
  for (const [t, name] of [[a.home, H], [a.away, A]] as const) {
    const r = t.recent; if (!r.length) continue;
    const o25 = count(r, (x) => x.gf + x.ga > 2.5), btts = count(r, (x) => x.gf > 0 && x.ga > 0), wins = count(r, (x) => x.gf > x.ga), lose = count(r, (x) => x.gf < x.ga);
    if (o25 >= Math.ceil(r.length * 0.66)) out.push({ tone: 'good', icon: 'flame', title: `Over 2.5 en ${o25}/${r.length}`, text: `Los últimos partidos de ${name} superan los 2.5 goles con frecuencia.`, weight: o25 / r.length });
    if (o25 <= Math.floor(r.length * 0.33)) out.push({ tone: 'info', icon: 'shield', title: `Under 2.5 en ${r.length - o25}/${r.length}`, text: `${name} juega partidos cerrados últimamente.`, weight: (r.length - o25) / r.length });
    if (btts >= Math.ceil(r.length * 0.66)) out.push({ tone: 'good', icon: 'swap', title: `Ambos marcan ${btts}/${r.length}`, text: `En los partidos recientes de ${name} suelen marcar los dos equipos.`, weight: btts / r.length });
    if (wins >= r.length - 1) out.push({ tone: 'good', icon: 'trend', title: `${name} en racha`, text: `${wins} victorias en los últimos ${r.length}.`, weight: 0.9 });
    if (lose >= r.length - 2 && lose >= 4) out.push({ tone: 'warn', icon: 'down', title: `${name} en mala dinámica`, text: `${lose} derrotas en los últimos ${r.length}.`, weight: 0.8 });
    const s = t.season;
    if (s) {
      const late = (s.goalsForMinute['76-90']?.pct || 0); if (late >= 25) out.push({ tone: 'info', icon: 'clock', title: `${late.toFixed(0)}% de sus goles entre 76'-90'`, text: `${name} es peligroso en el tramo final.`, weight: late / 100 + 0.3 });
      const lateAg = (s.goalsAgainstMinute['76-90']?.pct || 0); if (lateAg >= 25) out.push({ tone: 'warn', icon: 'clock', title: `Encaja el ${lateAg.toFixed(0)}% al final`, text: `${name} concede mucho entre el 76' y el 90'.`, weight: lateAg / 100 + 0.3 });
      const yLate = (s.yellowMinute['76-90']?.pct || 0) + (s.yellowMinute['91-105']?.pct || 0); if (yLate >= 35) out.push({ tone: 'info', icon: 'card', title: `${yLate.toFixed(0)}% de amarillas desde el 76'`, text: `${name} acumula tarjetas en el final de los partidos.`, weight: yLate / 100 });
      const first = s.yellowMinute['0-15']?.pct || 0; if (first >= 12) out.push({ tone: 'info', icon: 'card', title: `Tarjeta temprana`, text: `${name} ve el ${first.toFixed(0)}% de sus amarillas antes del 15'.`, weight: 0.4 });
      if (s.played && s.cleanSheets / s.played >= 0.4) out.push({ tone: 'good', icon: 'shield', title: `Portería a cero ${s.cleanSheets}/${s.played}`, text: `${name} deja la portería a cero en el ${Math.round((s.cleanSheets / s.played) * 100)}% de sus partidos.`, weight: s.cleanSheets / s.played });
      if (s.played && s.failedToScore / s.played >= 0.35) out.push({ tone: 'warn', icon: 'ban', title: `Sin marcar ${s.failedToScore}/${s.played}`, text: `${name} se queda sin marcar a menudo.`, weight: s.failedToScore / s.played });
    }
  }
  if (a.h2h.length >= 3) {
    const g = a.h2h.filter((f) => f.goals.home != null);
    const o = g.filter((f) => (f.goals.home! + f.goals.away!) > 2.5).length;
    const b = g.filter((f) => f.goals.home! > 0 && f.goals.away! > 0).length;
    out.push({ tone: 'info', icon: 'history', title: `H2H: Over 2.5 ${o}/${g.length} · BTTS ${b}/${g.length}`, text: `Media de ${(g.reduce((s, f) => s + f.goals.home! + f.goals.away!, 0) / g.length).toFixed(2)} goles en los enfrentamientos directos.`, weight: 0.5 });
  }
  if (mk.cards) out.push({ tone: mk.cards.total >= 4.8 ? 'warn' : 'info', icon: 'card', title: `${mk.cards.total.toFixed(1)} amarillas esperadas`, text: `Más de 3.5 tarjetas: ${pct(mk.cards.lines.find((l) => l.line === 3.5)!.over)} según el modelo.`, weight: 0.6 });
  if (mk.fouls) out.push({ tone: 'info', icon: 'whistle', title: `${mk.fouls.total.toFixed(1)} faltas esperadas`, text: `${H} ${mk.fouls.expHome.toFixed(1)} · ${A} ${mk.fouls.expAway.toFixed(1)}. Más de 23.5: ${pct(mk.fouls.lines.find((l) => l.line === 23.5)!.over)}.`, weight: 0.52 });
  const sq = a.squadStats;
  if (sq) {
    const per90 = (p: { foulsDrawn: number; minutes: number }) => (p.foulsDrawn / p.minutes) * 90;
    const magnet = [...sq.home, ...sq.away].filter((p) => p.minutes >= 180).sort((x, y) => per90(y) - per90(x))[0];
    if (magnet && per90(magnet) >= 2) out.push({ tone: 'info', icon: 'whistle', title: `${magnet.name}: imán de faltas`, text: `Recibe ${per90(magnet).toFixed(1)} faltas por 90' en sus últimos partidos.`, weight: 0.58 });
  }
  if (mk.corners) out.push({ tone: 'info', icon: 'flag', title: `${mk.corners.total.toFixed(1)} córners esperados`, text: `Más de 9.5 córners: ${pct(mk.corners.lines.find((l) => l.line === 9.5)!.over)} según el modelo.`, weight: 0.55 });
  return out.sort((x, y) => y.weight - x.weight).slice(0, 10);
}

/** Mercados con mayor probabilidad del modelo (lista tipo "picks"). */
export function topPicks(mk: Markets, H: string, A: string) {
  const c: { id: string; label: string; p: number; group: string }[] = [
    { id: '1', group: '1X2', label: `Gana ${H}`, p: mk.p1 }, { id: 'X', group: '1X2', label: 'Empate', p: mk.pX }, { id: '2', group: '1X2', label: `Gana ${A}`, p: mk.p2 },
    { id: '1X', group: 'Doble op.', label: `${H} o empate`, p: mk.dc1X }, { id: 'X2', group: 'Doble op.', label: `${A} o empate`, p: mk.dcX2 },
    { id: 'bttsY', group: 'Ambos marcan', label: 'Sí', p: mk.btts }, { id: 'bttsN', group: 'Ambos marcan', label: 'No', p: 1 - mk.btts },
    ...mk.overs.filter((o) => o.line >= 1.5 && o.line <= 3.5).flatMap((o) => [{ id: `o${o.line}`, group: 'Goles', label: `Más de ${o.line}`, p: o.over }, { id: `u${o.line}`, group: 'Goles', label: `Menos de ${o.line}`, p: o.under }]),
    ...(mk.corners ? mk.corners.lines.filter((l) => l.line >= 7.5 && l.line <= 10.5).flatMap((l) => [{ id: `co${l.line}`, group: 'Córners', label: `Más de ${l.line}`, p: l.over }, { id: `cu${l.line}`, group: 'Córners', label: `Menos de ${l.line}`, p: 1 - l.over }]) : []),
    ...(mk.cards ? mk.cards.lines.filter((l) => l.line >= 2.5 && l.line <= 5.5).flatMap((l) => [{ id: `ko${l.line}`, group: 'Tarjetas', label: `Más de ${l.line}`, p: l.over }, { id: `ku${l.line}`, group: 'Tarjetas', label: `Menos de ${l.line}`, p: 1 - l.over }]) : []),
  ];
  // Puntuación: preferimos probabilidad alta pero penalizamos lo "obvio" (cuotas < 1.20 apenas pagan)
  return c.filter((x) => x.p < 0.86 && x.p > 0.5).sort((x, y) => y.p - x.p).slice(0, 6);
}

/** Probabilidad de que un jugador marque / vea tarjeta a partir de sus ratios por 90'. */
export function playerProps(perGame: { goals: number; minutes: number; yellow: number; shots: number; shotsOn: number; foulsCommitted?: number; foulsDrawn?: number }, expMinutes: number, teamGoalFactor: number) {
  if (!perGame.minutes) return null;
  const m = perGame.minutes;
  const g = (perGame.goals / m) * expMinutes * teamGoalFactor;
  const y = (perGame.yellow / m) * expMinutes;
  return {
    scorer: 1 - Math.exp(-g), card: 1 - Math.exp(-y),
    shots90: (perGame.shots / m) * 90, sot90: (perGame.shotsOn / m) * 90, goals90: (perGame.goals / m) * 90,
    sotOver05: 1 - Math.exp(-(perGame.shotsOn / m) * expMinutes),
    fc90: ((perGame.foulsCommitted || 0) / m) * 90, fd90: ((perGame.foulsDrawn || 0) / m) * 90,
    commit1: 1 - Math.exp(-((perGame.foulsCommitted || 0) / m) * expMinutes),
    commit2: 1 - poisCdf(1, ((perGame.foulsCommitted || 0) / m) * expMinutes),
    drawn1: 1 - Math.exp(-((perGame.foulsDrawn || 0) / m) * expMinutes),
    drawn2: 1 - poisCdf(1, ((perGame.foulsDrawn || 0) / m) * expMinutes),
  };
}
