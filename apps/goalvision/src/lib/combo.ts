// Generador de combinadas: convierte los mercados del modelo en selecciones y elige las que encajan con el nivel de riesgo.
import type { Analysis, Fixture, Lineup } from '../api';
import type { Markets } from './model';
import { countOver, playerModel, type PlayerStatus } from './QuantEngine';

// Poisson: P(X > line) y P(X ≥ k)
const pOver = (line: number, lam: number) => { let c = 0, pk = Math.exp(-lam); for (let k = 0; k <= Math.floor(line); k++) { c += pk; pk *= lam / (k + 1); } return Math.max(0, 1 - c); };
/** P(A > B), P(A = B), P(A < B) con A, B Poisson independientes. */
function pMore(la: number, lb: number) {
  const pa: number[] = [], pb: number[] = []; let x = Math.exp(-la), y = Math.exp(-lb);
  for (let k = 0; k <= 30; k++) { pa.push(x); pb.push(y); x *= la / (k + 1); y *= lb / (k + 1); }
  let gt = 0, eq = 0; for (let i = 0; i <= 30; i++) for (let j = 0; j <= 30; j++) { const q = pa[i] * pb[j]; if (i > j) gt += q; else if (i === j) eq += q; }
  return { a: gt, eq, b: Math.max(0, 1 - gt - eq) };
}
/** Parte de un tipo de evento que cae en la 1ª parte, según los minutos de la temporada (si los hay). */
function firstHalfShare(buckets: Array<Record<string, { pct?: number | null } | undefined> | undefined>, fallback: number) {
  const v = buckets.map((b) => (b ? ['0-15', '16-30', '31-45'].reduce((s, k) => s + (b[k]?.pct || 0), 0) / 100 : 0)).filter((x) => x > 0.15 && x < 0.85);
  return v.length ? Math.max(0.3, Math.min(0.6, v.reduce((s, x) => s + x, 0) / v.length * 0.7 + fallback * 0.3)) : fallback;
}

export type MarketType = 'resultado' | 'goles' | 'ambos' | 'mitad' | 'corners' | 'tarjetas' | 'faltas' | 'remates' | 'puerta' | 'jugador';
export const MARKET_TYPES: { id: MarketType; label: string }[] = [
  { id: 'resultado', label: 'Resultado' }, { id: 'goles', label: 'Goles' }, { id: 'ambos', label: 'Ambos marcan' }, { id: 'mitad', label: '1ª parte' },
  { id: 'corners', label: 'Córners' }, { id: 'tarjetas', label: 'Tarjetas' }, { id: 'faltas', label: 'Faltas' }, { id: 'remates', label: 'Remates' },
  { id: 'puerta', label: 'Tiros a puerta' }, { id: 'jugador', label: 'Jugadores' },
];
export type Leg = { id: string; fixtureId: string; type: MarketType; label: string; p: number; detail?: string; family?: string; player?: string; lineup?: 'ok' | 'pending';
  /** cuota real de Bet365 si la hay (1X2 y goles) */ book?: number;
  /** ventaja del duelo: lo que concede el rival en esa estadística ÷ media del duelo (1 = neutro) */ edge?: number };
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
/** ¿Tiene el partido estadísticas detalladas (córners, tarjetas, tiros, jugadores)? Las regionales y la Tercera no. */
export const hasDetailedStats = (f: Fixture, mk: Markets) => !String(f.id).startsWith('lp_') && !!(mk.corners || mk.shots || mk.sot);
const BASIC: MarketType[] = ['resultado', 'goles', 'ambos'];

export function legsFor(f: Fixture, a: Analysis, mk: Markets, lineups?: Lineup[] | null): Leg[] {
  const all = legsForAll(f, a, mk, lineups);
  // Cuotas reales de Bet365 (1X2 y más/menos goles) para comparar con la justa
  const bo = a.book?.odds || {};
  const bookKey = (l: Leg) => { const k = l.id.slice(String(f.id).length + 1); return k === '1' || k === 'X' || k === '2' ? k : k.startsWith('g:') ? k.slice(2) : null; };
  for (const l of all) { const k = bookKey(l); if (k && bo[k] > 1) l.book = bo[k]; }
  // Regionales / Tercera: solo 1X2, doble oportunidad, goles y ambos marcan
  return hasDetailedStats(f, mk) ? all : all.filter((l) => BASIC.includes(l.type) && !/:g[12]:/.test(l.id));
}

function legsForAll(f: Fixture, a: Analysis, mk: Markets, lineups?: Lineup[] | null): Leg[] {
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
  // ---- Mercados tipo «Crear apuesta» (Bet365) ----
  const add = (l: Leg) => L.push(l);
  // líneas por equipo con binomial negativa (varianza = media × dispersión observada)
  const teamOU = (base: string, kind: string, who: string, lam: number, lines: number[], type: MarketType, d = 1) => lines.forEach((line) => {
    const o = d > 1.001 ? countOver(line, lam, lam * d) : pOver(line, lam);
    add({ id: `${fid}:${base}:o${line}`, fixtureId: fid, type, label: `${who}Más de ${line} ${kind}`, p: o });
    add({ id: `${fid}:${base}:u${line}`, fixtureId: fid, type, label: `${who}Menos de ${line} ${kind}`, p: 1 - o });
  });
  if (mk.corners && !mk.live) {
    const { expHome: ch, expAway: ca } = mk.corners;
    teamOU('ch', 'córners', `${H}: `, ch, [2.5, 3.5, 4.5, 5.5, 6.5], 'corners', mk.disp?.corners);
    teamOU('ca', 'córners', `${A}: `, ca, [2.5, 3.5, 4.5, 5.5, 6.5], 'corners', mk.disp?.corners);
    const m = pMore(ch, ca);
    add({ id: `${fid}:cm:h`, family: 'cm', fixtureId: fid, type: 'corners', label: `Más córners: ${H}`, p: m.a, detail: `${ch.toFixed(1)} vs ${ca.toFixed(1)} esperados` });
    add({ id: `${fid}:cm:a`, family: 'cm', fixtureId: fid, type: 'corners', label: `Más córners: ${A}`, p: m.b, detail: `${ca.toFixed(1)} vs ${ch.toFixed(1)} esperados` });
    teamOU('c1', 'córners en la 1ª parte', '', (ch + ca) * 0.46, [2.5, 3.5, 4.5, 5.5], 'mitad', mk.disp?.corners);
  }
  if (mk.cards && !mk.live) {
    const { expHome: kh, expAway: ka } = mk.cards;
    teamOU('kh', 'tarjetas', `${H}: `, kh, [0.5, 1.5, 2.5, 3.5], 'tarjetas', mk.disp?.cards);
    teamOU('ka', 'tarjetas', `${A}: `, ka, [0.5, 1.5, 2.5, 3.5], 'tarjetas', mk.disp?.cards);
    const m = pMore(kh, ka);
    add({ id: `${fid}:km:h`, family: 'km', fixtureId: fid, type: 'tarjetas', label: `Más tarjetas: ${H}`, p: m.a, detail: `${kh.toFixed(1)} vs ${ka.toFixed(1)} esperadas` });
    add({ id: `${fid}:km:a`, family: 'km', fixtureId: fid, type: 'tarjetas', label: `Más tarjetas: ${A}`, p: m.b, detail: `${ka.toFixed(1)} vs ${kh.toFixed(1)} esperadas` });
    const sh = firstHalfShare([a.home.season?.yellowMinute as never, a.away.season?.yellowMinute as never], 0.38);
    teamOU('k1', 'tarjetas en la 1ª parte', '', (kh + ka) * sh, [0.5, 1.5, 2.5], 'mitad', mk.disp?.cards);
  }
  if (mk.fouls && !mk.live) {
    mk.fouls.lines.forEach((l) => { add({ id: `${fid}:f:o${l.line}`, fixtureId: fid, type: 'faltas', label: `Más de ${l.line} faltas`, p: l.over }); add({ id: `${fid}:f:u${l.line}`, fixtureId: fid, type: 'faltas', label: `Menos de ${l.line} faltas`, p: 1 - l.over }); });
    mk.fouls.home.forEach((l) => { add({ id: `${fid}:fh:o${l.line}`, fixtureId: fid, type: 'faltas', label: `${H}: más de ${l.line} faltas`, p: l.over }); add({ id: `${fid}:fh:u${l.line}`, fixtureId: fid, type: 'faltas', label: `${H}: menos de ${l.line} faltas`, p: 1 - l.over }); });
    mk.fouls.away.forEach((l) => { add({ id: `${fid}:fa:o${l.line}`, fixtureId: fid, type: 'faltas', label: `${A}: más de ${l.line} faltas`, p: l.over }); add({ id: `${fid}:fa:u${l.line}`, fixtureId: fid, type: 'faltas', label: `${A}: menos de ${l.line} faltas`, p: 1 - l.over }); });
  }
  if (!mk.live) {
    // Goles por partes: reparto de goles por minuto de la temporada (≈44% en la 1ª parte)
    const gsh = firstHalfShare([a.home.season?.goalsForMinute as never, a.away.season?.goalsForMinute as never, a.home.season?.goalsAgainstMinute as never, a.away.season?.goalsAgainstMinute as never], 0.44);
    const lam = mk.lambdaHome + mk.lambdaAway, l1 = lam * gsh, l2 = lam * (1 - gsh);
    teamOU('g1', 'goles en la 1ª parte', '', l1, [0.5, 1.5], 'mitad');
    add({ id: `${fid}:gb:y`, family: 'gb', fixtureId: fid, type: 'mitad', label: 'Gol en las dos partes', p: (1 - Math.exp(-l1)) * (1 - Math.exp(-l2)) });
    add({ id: `${fid}:g2:o1.5`, family: 'g2', fixtureId: fid, type: 'mitad', label: 'Más de 1.5 goles en la 2ª parte', p: pOver(1.5, l2) });
    add({ id: `${fid}:g2:o0.5`, family: 'g2', fixtureId: fid, type: 'mitad', label: 'Gol en la 2ª parte', p: pOver(0.5, l2) });
    // 1X2 al descanso (Dixon-Coles de la 1ª parte)
    if (mk.firstHalf) {
      const h = mk.firstHalf;
      add({ id: `${fid}:h1:1`, family: 'h1', fixtureId: fid, type: 'mitad', label: `Descanso: gana ${H}`, p: h.p1 });
      add({ id: `${fid}:h1:X`, family: 'h1', fixtureId: fid, type: 'mitad', label: 'Descanso: empate', p: h.pX });
      add({ id: `${fid}:h1:2`, family: 'h1', fixtureId: fid, type: 'mitad', label: `Descanso: gana ${A}`, p: h.p2 });
    }
  }

  // Jugadores titulares habituales: remata, tiro a puerta, tarjeta, marca
  const sq = a.squadStats;
  if (sq) {
    const nm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '').trim();
    for (const [list, teamId, home] of [[sq.home, f.home.id, true], [sq.away, f.away.id, false]] as const) {
      // Alineación: con el once confirmado solo entran titulares; sin él, titulares habituales marcados «sin confirmar»
      const lu = lineups?.find((l) => l.teamId === teamId) || null;
      const xi = lu && lu.startXI.length >= 11 ? lu.startXI : null;
      const inXI = (p: { id: number; fmId?: number; name: string }) => !!xi && xi.some((x) => x.id === p.id || (p.fmId && x.fmId === p.fmId) || (x.fmId && x.fmId === p.id) || nm(x.name) === nm(p.name) || (nm(x.name).split(' ').pop() === nm(p.name).split(' ').pop() && nm(x.name)[0] === nm(p.name)[0]));
      const pool = xi ? list.filter((p) => p.apps >= 2 && p.minutes >= 150 && inXI(p)) : list.filter((p) => p.apps >= 4 && p.starts / Math.max(1, p.apps) >= 0.6 && p.minutes >= 360);
      const lineup: Leg['lineup'] = xi ? 'ok' : 'pending';
      const status: PlayerStatus = xi ? 'titular' : 'probable';
      for (const p of pool) {
        // modelo bayesiano: tasa por 90' encogida hacia su posición × minutos esperados × rival × localía
        const pm = playerModel(p, status, mk.players ? (home ? mk.players.home : mk.players.away) : null, mk.players?.prior || null);
        if (!pm) continue;
        const pid = `${fid}:pl${p.id}`, name = p.name, family = `pl${p.id}`, player = p.name, tag = xi ? ' · titular confirmado' : ' · alineación sin confirmar';
        const per90 = (x: number | undefined) => (((x || 0) / p.minutes) * 90).toFixed(1);
        const mins = ` · ~${Math.round(pm.expMin)}'`;
        // lo que concede el rival en esa estadística
        const op = mk.matchup ? (home ? mk.matchup.away : mk.matchup.home) : null, rival = home ? A : H;
        const n1 = (x: number | null | undefined) => (x == null ? null : x.toFixed(1).replace('.', ','));
        const vs = (x: number | null | undefined, what: string) => (n1(x) ? ` · ${rival} ${what.replace('#', n1(x)!)}` : '');
        const du = mk.matchup, avg2 = (x: number | null | undefined, y: number | null | undefined) => (x != null && y != null ? (x + y) / 2 : null);
        const edgeOf = (x: number | null | undefined, m: number | null) => (x != null && m ? Math.max(0.6, Math.min(1.6, x / m)) : undefined);
        const EDGE: Record<string, number | undefined> = {
          s: edgeOf(op?.shotsAg, avg2(du?.home.shots, du?.away.shots)), t: edgeOf(op?.sotAg, avg2(du?.home.sot, du?.away.sot)),
          fd: edgeOf(op?.fouls, avg2(du?.home.fouls, du?.away.fouls)), fc: edgeOf(op?.foulsDrawn, avg2(du?.home.foulsDrawn, du?.away.foulsDrawn)),
        };
        EDGE.k = EDGE.fc != null ? EDGE.fc * (mk.refCardsF ?? 1) : undefined;
        const P = (k: string, label: string, detail: string) => { const prob = pm.probs[k]; if (prob != null) L.push({ id: `${pid}:${k}`, family, player, lineup, fixtureId: fid, type: 'jugador', label: `${name}: ${label}`, p: prob, detail: detail + mins + tag, edge: EDGE[k.replace(/\d$/, '')] }); };
        if (p.shots) { const d = `${per90(p.shots)} remates/90'${vs(op?.shotsAg, 'concede # remates')}`; P('s', '1+ remate', d); P('s2', '2+ remates', d); P('s3', '3+ remates', d); }
        if (p.shotsOn) { const d = `${per90(p.shotsOn)} a puerta/90'${vs(op?.sotAg, 'concede # a puerta')}`; P('t', '1+ tiro a puerta', d); P('t2', '2+ tiros a puerta', d); }
        if (p.foulsCommitted) { const d = `${per90(p.foulsCommitted)} faltas/90'${vs(op?.foulsDrawn, 'recibe # faltas')}`; P('fc', '1+ falta cometida', d); P('fc2', '2+ faltas cometidas', d); }
        if (p.foulsDrawn) { const d = `${per90(p.foulsDrawn)} faltas recibidas/90'${vs(op?.fouls, 'comete # faltas')}`; P('fd', '1+ falta recibida', d); P('fd2', '2+ faltas recibidas', d); }
        if (p.assists >= 2) P('a', 'da una asistencia', `${p.assists} asistencias en ${p.apps} partidos`);
        if (p.goals + p.assists >= 3) P('ga', 'marca o asiste', `${p.goals} goles y ${p.assists} asistencias`);
        if ((p.saves || 0) >= 6 && pm.group === 'G') { const d = `${per90(p.saves)} paradas/90'`; P('sv2', '2+ paradas', d); P('sv3', '3+ paradas', d); P('sv4', '4+ paradas', d); }
        if (p.yellow >= 2) P('k', 've tarjeta', `${p.yellow} amarillas en ${p.apps} partidos`);
        if (p.goals >= 2) P('g', 'marca', `${p.goals} goles en ${p.apps} partidos`);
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
  if (l.type === 'corners') return 'corners';
  if (l.type === 'tarjetas') return 'tarjetas';
  if (l.type === 'faltas') return 'faltas';
  if (l.type === 'mitad') return 'mitad';
  return f;
};
const GROUP_MAX: Record<string, number> = { res: 1, goles: 2, remates: 2, puerta: 2, corners: 2, tarjetas: 2, faltas: 2, mitad: 2 };
/** Dos selecciones del mismo partido que se contradicen (no pueden darse a la vez o casi nunca). */
export function conflicts(a: Leg, b: Leg) {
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
    // goles en una parte por encima del total del partido
    const half = (z: string) => { const m = z.match(/^(g1|g2):o(\d+(?:\.\d+)?)$/); return m ? Number(m[2]) : null; };
    if (half(x) != null && uy && uy.who === 'g' && half(x)! >= uy.line - 0.5) return true;
    // córners/tarjetas de la 1ª parte por encima del total
    const ov = (z: string, f: string) => { const m = z.match(new RegExp(`^${f}:o(\\d+(?:\\.\\d+)?)$`)); return m ? Number(m[1]) : null; };
    const un = (z: string, f: string) => { const m = z.match(new RegExp(`^${f}:u(\\d+(?:\\.\\d+)?)$`)); return m ? Number(m[1]) : null; };
    if (ov(x, 'c1') != null && un(y, 'c') != null && ov(x, 'c1')! >= un(y, 'c')! - 1) return true;
    if (ov(x, 'k1') != null && un(y, 'k') != null && ov(x, 'k1')! >= un(y, 'k')! - 1) return true;
    // un equipo con más córners/tarjetas pero con «menos de» bajo para ese equipo
    if (x === 'cm:h' && un(y, 'ch') != null && un(y, 'ch')! <= 3.5) return true;
    if (x === 'cm:a' && un(y, 'ca') != null && un(y, 'ca')! <= 3.5) return true;
    if (x === 'km:h' && un(y, 'kh') != null && un(y, 'kh')! <= 0.5) return true;
    if (x === 'km:a' && un(y, 'ka') != null && un(y, 'ka')! <= 0.5) return true;
    return false;
  });
}

/** Arma la combinada de forma equilibrada: cubre cada partido, reparte tipos y evita selecciones incompatibles. */
export function buildCombo(all: Leg[], opts: { types: MarketType[]; n: number; level: Level; perMatch: number; exclude: Set<string>; seed: number; players?: string[]; forced?: Leg[] }): Leg[] {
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
  // nota: cerca del objetivo del nivel, algo más si es probable y bonus si Bet365 paga por encima de lo justo (EV+)
  const ev = (l: Leg) => (l.book ? Math.max(-0.1, Math.min(0.15, l.p * l.book - 1)) : 0);
  // bonus de duelo: el rival concede por encima de la media en esa estadística
  const duel = (l: Leg) => (l.edge ? Math.max(-0.06, Math.min(0.12, (l.edge - 1) * 0.5)) : 0);
  const score = (l: Leg) => 1 - Math.abs(l.p - target) * 2 + l.p * 0.2 + ev(l) * 1.5 + duel(l) + jitter();
  strict.sort((x, y) => score(y) - score(x)); loose.sort((x, y) => score(y) - score(x));

  const out: Leg[] = [];
  const forcedIds = new Set((opts.forced || []).map((l) => l.id));
  const cnt = (f: (l: Leg) => boolean) => out.filter(f).length;
  const ok = (l: Leg) => !out.some((o) => o.id === l.id) &&
    cnt((o) => o.fixtureId === l.fixtureId && !forcedIds.has(o.id)) < opts.perMatch &&
    !out.some((o) => o.fixtureId === l.fixtureId && familyOf(o) === familyOf(l)) &&
    cnt((o) => o.fixtureId === l.fixtureId && groupOf(o) === groupOf(l)) < (GROUP_MAX[groupOf(l)] ?? 1) &&
    !out.some((o) => conflicts(o, l));
  const take = (l: Leg | undefined) => { if (l && out.length < opts.n && ok(l)) { out.push(l); return true; } return false; };

  // 0) selecciones fijadas a mano: entran siempre (no cuentan para el límite por partido ni para los grupos)
  for (const l of opts.forced || []) if (!opts.exclude.has(l.id) && !out.some((o) => o.id === l.id || conflicts(o, l)) && out.length < Math.max(opts.n, (opts.forced || []).length)) out.push(l);
  // 0b) jugadores pedidos: siempre entran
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
export function buildForOdds(all: Leg[], opts: { types: MarketType[]; perMatch: number; exclude: Set<string>; seed: number; players?: string[]; forced?: Leg[]; target: number; n?: number; level?: Level }): Leg[] {
  const nf = (opts.forced || []).length;
  const ns = opts.n ? [Math.max(opts.n, nf)] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((k) => k >= nf);
  const lvls = opts.level ? [opts.level] : (['segura', 'equilibrada', 'atrevida'] as Level[]);
  let best: { legs: Leg[]; err: number; p: number } | null = null;
  for (const level of lvls) for (const n of ns) {
    const legs = buildCombo(all, { ...opts, n, level });
    if (!legs.length) continue;
    const odd = legs.reduce((s2, l) => s2 * (l.book ?? 1 / l.p), 1);
    const p = comboProb(legs), err = Math.abs(Math.log(odd) - Math.log(opts.target)) + (Math.abs(odd / opts.target - 1) <= 0.1 ? 0 : 0.05);
    // a igualdad de cercanía, mejor menos selecciones (más probable)
    if (!best || err < best.err - 0.02 || (Math.abs(err - best.err) <= 0.02 && legs.length < best.legs.length)) best = { legs, err, p };
  }
  // si con el límite por partido no se llega a la cuota, se permite repetir partido
  if (best && opts.perMatch < 3 && 1 / best.p < opts.target * 0.9) {
    const more: Leg[] = buildForOdds(all, { ...opts, perMatch: opts.perMatch + 1 });
    if (more.length && Math.abs(Math.log(1 / comboProb(more)) - Math.log(opts.target)) < best.err) return more;
  }
  return best?.legs ?? [];
}

/** Cuota de la combinada: la de Bet365 donde la hay y la justa en el resto. */
export const comboOdd = (legs: Leg[]) => legs.reduce((s, l) => s * (l.book ?? 1 / l.p), 1);
