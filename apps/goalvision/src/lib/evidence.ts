// "¿Por qué esta apuesta?": para cada mercado, mira si se habría cumplido en los partidos recientes de cada equipo,
// en toda la temporada, en los enfrentamientos directos y en los partidos del árbitro.
import type { Analysis, Fixture, Recent, SeasonResult } from '../api';
import type { Markets } from './model';
import type { RefRow, RefStats } from './extra';

type GoalTest = (gf: number, ga: number) => boolean;
type Side = { label: string; recent: (r: Recent) => boolean | null; value: (r: Recent) => string | null; season?: (x: SeasonResult) => boolean };
export type MarketSpec = {
  kind: 'result' | 'goals' | 'corners' | 'cards' | 'fouls'; line?: number;
  home: Side; away: Side;
  h2h?: (hg: number, ag: number, f: Fixture) => boolean | null;
  ref?: (r: RefRow) => boolean | null; refValue?: (r: RefRow) => string | null;
  expected?: string;
};

const score = (r: Recent) => `${r.gf}-${r.ga}`;
const sum = (a: number | null | undefined, b: number | null | undefined) => (a == null || b == null ? null : a + b);

function goalSides(Hn: string, An: string, h: GoalTest, a: GoalTest, hl: string, al: string, value: (r: Recent) => string = score): { home: Side; away: Side } {
  return {
    home: { label: `${Hn}: ${hl}`, recent: (r) => h(r.gf, r.ga), value, season: (x) => h(x.gf, x.ga) },
    away: { label: `${An}: ${al}`, recent: (r) => a(r.gf, r.ga), value, season: (x) => a(x.gf, x.ga) },
  };
}

/** Describe cómo comprobar un mercado (por su id de la pestaña Mercados). */
export function marketSpec(id: string, H: string, A: string, mk: Markets): MarketSpec | null {
  const R = (h: GoalTest, a: GoalTest, hl: string, al: string, h2h: (hg: number, ag: number) => boolean): MarketSpec =>
    ({ kind: 'result', ...goalSides(H, A, h, a, hl, al), h2h, expected: `Goles esperados ${H} ${mk.lambdaHome.toFixed(2)} · ${A} ${mk.lambdaAway.toFixed(2)}` });
  switch (id) {
    case '1': return R((f, c) => f > c, (f, c) => f < c, 'ganó', 'perdió', (h, a) => h > a);
    case 'X': return R((f, c) => f === c, (f, c) => f === c, 'empató', 'empató', (h, a) => h === a);
    case '2': return R((f, c) => f < c, (f, c) => f > c, 'perdió', 'ganó', (h, a) => h < a);
    case '1X': return R((f, c) => f >= c, (f, c) => f <= c, 'no perdió', 'no ganó', (h, a) => h >= a);
    case '12': return R((f, c) => f !== c, (f, c) => f !== c, 'no empató', 'no empató', (h, a) => h !== a);
    case 'X2': return R((f, c) => f <= c, (f, c) => f >= c, 'no ganó', 'no perdió', (h, a) => h <= a);
    case 'bttsY': return R((f, c) => f > 0 && c > 0, (f, c) => f > 0 && c > 0, 'marcaron ambos', 'marcaron ambos', (h, a) => h > 0 && a > 0);
    case 'bttsN': return R((f, c) => !(f > 0 && c > 0), (f, c) => !(f > 0 && c > 0), 'no marcaron ambos', 'no marcaron ambos', (h, a) => !(h > 0 && a > 0));
    case 'ah1': return R((f, c) => f - c >= 2, (f, c) => c - f >= 2, 'ganó por 2+', 'perdió por 2+', (h, a) => h - a >= 2);
    case 'ah2': return R((f, c) => f - c < 2, (f, c) => c - f < 2, 'no ganó por 2+', 'no perdió por 2+', (h, a) => h - a < 2);
    case 'wtnH': return R((f, c) => f > c && c === 0, (f, c) => c > f && f === 0, 'ganó a cero', 'perdió sin marcar', (h, a) => h > a && a === 0);
    case 'wtnA': return R((f, c) => c > f && f === 0, (f, c) => f > c && c === 0, 'perdió sin marcar', 'ganó a cero', (h, a) => a > h && h === 0);
    case 'csH': return R((_f, c) => c === 0, (f) => f === 0, 'portería a cero', 'no marcó', (_h, a) => a === 0);
    case 'csA': return R((f) => f === 0, (_f, c) => c === 0, 'no marcó', 'portería a cero', (h) => h === 0);
  }
  let m = id.match(/^([ou])(\d+(?:\.\d)?)$/);
  if (m) {
    const line = Number(m[2]), ov = m[1] === 'o';
    const t: GoalTest = (f, c) => (ov ? f + c > line : f + c < line);
    return { kind: 'goals', line, ...goalSides(H, A, t, t, `${ov ? 'más' : 'menos'} de ${line} goles`, `${ov ? 'más' : 'menos'} de ${line} goles`, (r) => `${r.gf + r.ga} goles (${score(r)})`),
      h2h: (h, a) => (ov ? h + a > line : h + a < line), expected: `Goles esperados en total: ${(mk.lambdaHome + mk.lambdaAway).toFixed(2)}` };
  }
  m = id.match(/^([ha])(\d+(?:\.\d)?)$/);
  if (m) {
    const line = Number(m[2]), forHome = m[1] === 'h';
    const team = forHome ? H : A;
    return { kind: 'goals', line,
      home: forHome ? { label: `${H}: marcó más de ${line}`, recent: (r) => r.gf > line, value: (r) => `marcó ${r.gf} (${score(r)})`, season: (x) => x.gf > line }
        : { label: `${H}: encajó más de ${line}`, recent: (r) => r.ga > line, value: (r) => `encajó ${r.ga} (${score(r)})`, season: (x) => x.ga > line },
      away: forHome ? { label: `${A}: encajó más de ${line}`, recent: (r) => r.ga > line, value: (r) => `encajó ${r.ga} (${score(r)})`, season: (x) => x.ga > line }
        : { label: `${A}: marcó más de ${line}`, recent: (r) => r.gf > line, value: (r) => `marcó ${r.gf} (${score(r)})`, season: (x) => x.gf > line },
      h2h: (h, a) => (forHome ? h : a) > line, expected: `Goles esperados de ${team}: ${(forHome ? mk.lambdaHome : mk.lambdaAway).toFixed(2)}` };
  }
  m = id.match(/^c([ou])(\d+(?:\.\d)?)$/);
  if (m) {
    const line = Number(m[2]), ov = m[1] === 'o';
    const tot = (r: Recent) => sum(r.corners, r.cornersAgainst);
    const test = (r: Recent) => { const t = tot(r); return t == null ? null : ov ? t > line : t < line; };
    const side = (n: string): Side => ({ label: `${n}: ${ov ? 'más' : 'menos'} de ${line} córners en el partido`, recent: test, value: (r) => (tot(r) == null ? null : `${tot(r)} córners (${r.corners}-${r.cornersAgainst})`) });
    return { kind: 'corners', line, home: side(H), away: side(A),
      h2h: (_h, _a, f) => (f.extra?.corners == null ? null : ov ? f.extra.corners > line : f.extra.corners < line),
      ref: (r) => { const t = sum(r.ch, r.ca); return t == null ? null : ov ? t > line : t < line; }, refValue: (r) => (sum(r.ch, r.ca) == null ? null : `${sum(r.ch, r.ca)} córners`),
      expected: mk.corners ? `Córners esperados: ${mk.corners.total.toFixed(1)} (${H} ${mk.corners.expHome.toFixed(1)} · ${A} ${mk.corners.expAway.toFixed(1)})` : undefined };
  }
  m = id.match(/^k([ou])(\d+(?:\.\d)?)$/);
  if (m) {
    const line = Number(m[2]), ov = m[1] === 'o';
    const tot = (r: Recent) => sum(r.yellow, r.oppYellow);
    const test = (r: Recent) => { const t = tot(r); return t == null ? null : ov ? t > line : t < line; };
    const side = (n: string): Side => ({ label: `${n}: ${ov ? 'más' : 'menos'} de ${line} amarillas en el partido`, recent: test, value: (r) => (tot(r) == null ? null : `${tot(r)} amarillas (${r.yellow}-${r.oppYellow})`) });
    return { kind: 'cards', line, home: side(H), away: side(A),
      h2h: (_h, _a, f) => (f.extra?.cards == null ? null : ov ? f.extra.cards > line : f.extra.cards < line),
      ref: (r) => { const t = sum(r.yh, r.ya); return t == null ? null : ov ? t > line : t < line; }, refValue: (r) => (sum(r.yh, r.ya) == null ? null : `${sum(r.yh, r.ya)} amarillas`),
      expected: mk.cards ? `Amarillas esperadas: ${mk.cards.total.toFixed(1)} (${H} ${mk.cards.expHome.toFixed(1)} · ${A} ${mk.cards.expAway.toFixed(1)})` : undefined };
  }
  m = id.match(/^f([ou])(\d+(?:\.\d)?)$/);
  if (m) {
    const line = Number(m[2]), ov = m[1] === 'o';
    const tot = (r: Recent) => sum(r.fouls, r.foulsDrawn);
    const test = (r: Recent) => { const t = tot(r); return t == null ? null : ov ? t > line : t < line; };
    const side = (n: string): Side => ({ label: `${n}: ${ov ? 'más' : 'menos'} de ${line} faltas en el partido`, recent: test, value: (r) => (tot(r) == null ? null : `${tot(r)} faltas (${r.fouls}-${r.foulsDrawn})`) });
    return { kind: 'fouls', line, home: side(H), away: side(A),
      ref: (r) => { const t = sum(r.fh, r.fa); return t == null ? null : ov ? t > line : t < line; }, refValue: (r) => (sum(r.fh, r.fa) == null ? null : `${sum(r.fh, r.fa)} faltas`),
      expected: mk.fouls ? `Faltas esperadas: ${mk.fouls.total.toFixed(1)}` : undefined };
  }
  m = id.match(/^f([ha])(\d+(?:\.\d)?)$/);
  if (m) {
    const line = Number(m[2]), forHome = m[1] === 'h';
    const commits = (n: string): Side => ({ label: `${n}: cometió más de ${line} faltas`, recent: (r) => (r.fouls == null ? null : r.fouls > line), value: (r) => (r.fouls == null ? null : `cometió ${r.fouls}`) });
    const suffers = (n: string): Side => ({ label: `${n}: sus rivales cometieron más de ${line}`, recent: (r) => (r.foulsDrawn == null ? null : r.foulsDrawn > line), value: (r) => (r.foulsDrawn == null ? null : `rival cometió ${r.foulsDrawn}`) });
    return { kind: 'fouls', line, home: forHome ? commits(H) : suffers(H), away: forHome ? suffers(A) : commits(A),
      ref: (r) => { const v = forHome ? r.fh : r.fa; return v == null ? null : v > line; }, refValue: (r) => { const v = forHome ? r.fh : r.fa; return v == null ? null : `${forHome ? 'local' : 'visitante'} ${v}`; },
      expected: mk.fouls ? `Faltas esperadas de ${forHome ? H : A}: ${(forHome ? mk.fouls.expHome : mk.fouls.expAway).toFixed(1)}` : undefined };
  }
  return null;
}

export type EvRow = { r: Recent; hit: boolean | null; value: string | null };
export type Tally = { hits: number; n: number };
export type Evidence = {
  spec: MarketSpec;
  home: { rows: EvRow[]; recent: Tally; season: Tally | null; venue: Tally | null };
  away: { rows: EvRow[]; recent: Tally; season: Tally | null; venue: Tally | null };
  h2h: { rows: { f: Fixture; hit: boolean | null; hg: number; ag: number }[]; tally: Tally } | null;
  ref: { rows: { r: RefRow; hit: boolean | null; value: string | null }[]; tally: Tally } | null;
};

const tally = (xs: (boolean | null)[]): Tally => { const v = xs.filter((x): x is boolean => x != null); return { hits: v.filter(Boolean).length, n: v.length }; };

export function marketEvidence(id: string, a: Analysis, mk: Markets, rs?: RefStats | null): Evidence | null {
  const H = a.home.team.name, A = a.away.team.name;
  const spec = marketSpec(id, H, A, mk);
  if (!spec) return null;
  const side = (t: Analysis['home'], s: Side, venueHome: boolean) => {
    const rows = t.recent.map((r) => { const hit = s.recent(r); return { r, hit, value: s.value(r) }; });
    const res = t.results || [];
    const venue = res.filter((x) => x.isHome === venueHome);
    return { rows, recent: tally(rows.map((x) => x.hit)), season: s.season && res.length ? tally(res.map(s.season)) : null, venue: s.season && venue.length ? tally(venue.map(s.season)) : null };
  };
  let h2h: Evidence['h2h'] = null;
  if (spec.h2h && a.h2h.length) {
    const rows = a.h2h.filter((f) => f.goals.home != null).map((f) => {
      const homeIsH = f.home.id === a.home.team.id || f.home.name === H;
      const hg = homeIsH ? f.goals.home! : f.goals.away!, ag = homeIsH ? f.goals.away! : f.goals.home!;
      return { f, hg, ag, hit: spec.h2h!(hg, ag, f) };
    });
    h2h = { rows, tally: tally(rows.map((x) => x.hit)) };
  }
  let ref: Evidence['ref'] = null;
  if (spec.ref && rs?.rows.length) {
    const rows = rs.rows.map((r) => ({ r, hit: spec.ref!(r), value: spec.refValue?.(r) ?? null }));
    ref = { rows, tally: tally(rows.map((x) => x.hit)) };
  }
  return { spec, home: side(a.home, spec.home, true), away: side(a.away, spec.away, false), h2h, ref };
}
