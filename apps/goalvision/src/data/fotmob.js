// Proveedor FotMob (gratis, sin API key). Se usa para:
//  · las ligas que ESPN no tiene (Primera/Segunda Federación, terceras divisiones…) → fixtures, partido, análisis
//  · enriquecer partidos de ESPN: árbitro, fotos de jugadores e ids de FotMob
//  · fichas y buscador de jugadores, y datos de árbitros
// Devuelve las mismas formas que espn.js para que la interfaz no tenga que distinguir.
import { BY_FM } from './leagues.js';
import { cache } from './cache.js';
import * as FD from './footballData.js';

const IN_BROWSER = typeof window !== 'undefined';
const BASE = IN_BROWSER ? '/api/fm' : 'https://www.fotmob.com/api/data';
const DIRECT = 'https://www.fotmob.com/api/data';
const RECENT_N = 5;
const DAY = 86400;

export const img = {
  team: (id) => (id ? `https://images.fotmob.com/image_resources/logo/teamlogo/${id}_small.png` : null),
  league: (id) => (id ? `https://images.fotmob.com/image_resources/logo/leaguelogo/${id}.png` : null),
  player: (id) => (id ? `https://images.fotmob.com/image_resources/playerimages/${id}.png` : null),
};

async function fetchJson(url) {
  const res = await fetch(url, IN_BROWSER ? undefined : { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' } });
  if (!res.ok) throw new Error(`FotMob ${res.status}`);
  return res.json();
}

/** GET a FotMob con caché en memoria. ttl en segundos; si ttl > 1 h se pide también caché larga al Worker. */
async function load(path, ttl) {
  const sep = path.includes('?') ? '&' : '?';
  const url = `${BASE}/${path}${ttl > 3600 && IN_BROWSER ? `${sep}gvttl=${ttl}` : ''}`;
  try { return await fetchJson(url); } catch (e) {
    if (!IN_BROWSER) throw e;
    return fetchJson(`${DIRECT}/${path}`); // si el proxy falla, se intenta directo
  }
}
export async function get(path, ttl = 60) {
  return cache.wrap(`fm:${path}`, ttl, () => load(path, ttl));
}

// ---------- utilidades ----------
export const normName = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const TEAM_STOP = /\b(fc|cf|afc|sc|cd|ud|rcd|sd|ac|ss|as|club|de|del|la|the|calcio|cp|sl|sv|fk|nk|sk|bk|if|tsg|vfb|vfl|1)\b/g;
const teamNorm = (s) => normName(s).replace(TEAM_STOP, ' ').replace(/\s+/g, ' ').trim();
function dice(a, b) {
  const bg = (s) => { const m = new Map(); const t = s.replace(/ /g, ''); for (let i = 0; i < t.length - 1; i++) { const g = t.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return m; };
  const A = bg(a), B = bg(b); let inter = 0, n = 0;
  for (const [g, c] of A) { inter += Math.min(c, B.get(g) || 0); n += c; }
  for (const c of B.values()) n += c;
  return n ? (2 * inter) / n : 0;
}
export function teamSim(x, y) {
  const a = teamNorm(x), b = teamNorm(y);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) return 0.9;
  return dice(a, b);
}
const madridDay = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date(iso));
const ymd = (d) => d.replaceAll('-', '');
const scorePair = (s) => { const m = String(s || '').match(/(\d+)\s*-\s*(\d+)/); return m ? [Number(m[1]), Number(m[2])] : [null, null]; };
const num = (v) => { if (v == null || v === '') return null; const n = parseFloat(String(v)); return Number.isNaN(n) ? null : n; };
const groupOf = (name) => { const m = String(name || '').match(/(?:Group|Grupo|Girone|Zona|Zone)\s+([A-Z0-9]+)/i); return m ? `Grupo ${m[1]}` : ''; };

function status(s = {}) {
  const reason = s.reason?.short || s.reason?.long || '';
  const base = { long: s.reason?.long || '', extra: null };
  if (s.cancelled) return { ...base, short: /pst|post/i.test(reason) ? 'PST' : 'CANC', elapsed: null, live: false, finished: false };
  if (s.finished) return { ...base, short: /pen/i.test(reason) ? 'PEN' : /aet|et/i.test(reason) ? 'AET' : 'FT', long: 'Final', elapsed: 90, live: false, finished: true };
  if (s.started) {
    const t = String(s.liveTime?.short || '');
    if (/HT|descanso/i.test(t)) return { ...base, short: 'HT', elapsed: 45, live: true, finished: false };
    const m = t.match(/(\d+)(?:\s*\+\s*(\d+))?/);
    const el = m ? Number(m[1]) : 0;
    return { ...base, short: el > 45 ? '2H' : '1H', elapsed: el, extra: m?.[2] ? Number(m[2]) : null, live: true, finished: false };
  }
  return { ...base, short: 'NS', elapsed: null, live: false, finished: false };
}

function leagueOf(primaryId, parentId, fallbackName, countryCode) {
  const L = BY_FM.get(primaryId) || BY_FM.get(parentId);
  if (L) return L;
  const fm = parentId || primaryId;
  return { id: 900000 + Number(fm || 0), name: fallbackName || 'Liga', country: countryCode || '', tier: 3, fm, src: 'fm' };
}

// ---------- listados ----------
/** Todos los partidos de un día (todas las ligas que cubre FotMob). */
export async function matchesOn(date) {
  const today = madridDay(new Date().toISOString());
  const ttl = date === today ? 60 : date < today ? 6 * 3600 : 900;
  return get(`matches?date=${ymd(date)}&timezone=Europe/Madrid`, ttl);
}

function listFixture(m, lg) {
  const L = leagueOf(lg.primaryId, lg.parentLeagueId, lg.name, lg.ccode);
  const st = status(m.status);
  const started = st.live || st.finished;
  const utc = m.status?.utcTime || null;
  const ts = utc ? Date.parse(utc) : m.timeTS;
  const grp = groupOf(lg.name);
  return {
    id: `fm_${m.id}`, date: new Date(ts).toISOString(), timestamp: Math.floor(ts / 1000), referee: null, venue: null, status: st,
    league: { id: L.id, name: L.name, country: L.country, logo: img.league(lg.primaryId), flag: null, round: [grp, m.tournamentStage ? `Jornada ${m.tournamentStage}` : ''].filter(Boolean).join(' · '), season: new Date(ts).getUTCFullYear() },
    home: { id: Number(m.home.id), name: m.home.name, logo: img.team(m.home.id), winner: st.finished ? (m.home.score > m.away.score ? true : m.home.score < m.away.score ? false : null) : null },
    away: { id: Number(m.away.id), name: m.away.name, logo: img.team(m.away.id), winner: st.finished ? (m.away.score > m.home.score ? true : m.away.score < m.home.score ? false : null) : null },
    goals: started ? { home: m.home.score ?? null, away: m.away.score ?? null } : { home: null, away: null },
    halftime: null, form: { home: null, away: null }, marketOdds: null,
  };
}

/** Partidos del día de las ligas que la app sirve desde FotMob. */
export async function fixturesByDate(date) {
  try {
    const j = await matchesOn(date);
    const out = [];
    for (const lg of j.leagues || []) {
      if (!BY_FM.has(lg.primaryId) && !BY_FM.has(lg.parentLeagueId)) continue;
      for (const m of lg.matches || []) out.push(listFixture(m, lg));
    }
    return out;
  } catch { return []; }
}

// ---------- detalle de partido ----------
export async function details(matchId, ttl = 45, { noCache = false } = {}) {
  const path = `matchDetails?matchId=${matchId}`;
  return noCache ? load(path, ttl) : get(path, ttl);
}

const STAT_MAP = { 'Ball possession': 'Ball Possession', 'Total shots': 'Total Shots', 'Shots on target': 'Shots on Goal', 'Shots off target': 'Shots off Goal', 'Blocked shots': 'Blocked Shots',
  'Shots inside box': 'Shots insidebox', 'Shots outside box': 'Shots outsidebox', Corners: 'Corner Kicks', Offsides: 'Offsides', 'Fouls committed': 'Fouls', 'Yellow cards': 'Yellow Cards',
  'Red cards': 'Red Cards', 'Keeper saves': 'Goalkeeper Saves', Passes: 'Total passes', Tackles: 'Tackles', Interceptions: 'Interceptions', Clearances: 'Clearances', 'Expected goals (xG)': 'expected_goals' };

/** Estadísticas de equipo de un matchDetails → [{...local}, {...visitante}] con las claves de la app. */
function teamStats(md) {
  const H = {}, A = {};
  for (const g of md?.content?.stats?.Periods?.All?.stats || []) for (const s of g.stats || []) {
    const [h, a] = s.stats || [];
    if (h == null && a == null) continue;
    if (s.title === 'Accurate passes') { H['Passes accurate'] = num(h); A['Passes accurate'] = num(a); const p = (v) => num(String(v).match(/\((\d+)%\)/)?.[1]); H['Passes %'] = p(h); A['Passes %'] = p(a); continue; }
    const k = STAT_MAP[s.title]; if (!k || H[k] != null) continue;
    H[k] = num(h); A[k] = num(a);
  }
  for (const o of [H, A]) for (const k of Object.keys(o)) if (o[k] == null) delete o[k];
  return [H, A];
}

function isPenalty(e) { return /penal/i.test(`${e.goalDescription || ''} ${e.goalDescriptionKey || ''}`) || e.isPenalty === true || e.penalty === true; }

function keyEvents(md, homeId, awayId) {
  const out = [];
  for (const e of md?.content?.matchFacts?.events?.events || []) {
    if (e.isPenaltyShootoutEvent) continue;
    const minute = Number(e.time) || 0, extra = e.overloadTime ? Number(e.overloadTime) : null;
    const teamId = e.isHome ? homeId : awayId;
    const P = (id, name) => (id || name ? { id: Number(id) || 0, name: name || '' } : null);
    if (e.type === 'Goal') {
      out.push({ minute, extra, teamId, type: 'Goal', detail: e.ownGoal ? 'Own Goal' : isPenalty(e) ? 'Penalty' : 'Normal Goal', player: P(e.playerId, e.nameStr || e.fullName), assist: e.assistPlayerId ? P(e.assistPlayerId, e.assistInput) : null });
    } else if (/miss.*pen|pen.*miss/i.test(e.type)) {
      out.push({ minute, extra, teamId, type: 'Goal', detail: 'Missed Penalty', player: P(e.playerId, e.nameStr || e.fullName), assist: null });
    } else if (e.type === 'Card') {
      out.push({ minute, extra, teamId, type: 'Card', detail: /red/i.test(e.card || '') ? 'Red Card' : 'Yellow Card', player: P(e.playerId, e.nameStr || e.fullName), assist: null });
    } else if (e.type === 'Substitution') {
      const [pin, pout] = e.swap || [];
      out.push({ minute, extra, teamId, type: 'subst', detail: 'Substitution', player: P(pin?.id, pin?.name), assist: P(pout?.id, pout?.name) });
    } else if (/var/i.test(e.type)) {
      out.push({ minute, extra, teamId, type: 'Var', detail: 'VAR', player: P(e.playerId, e.nameStr), assist: null });
    }
  }
  return out.sort((a, b) => a.minute - b.minute || (a.extra || 0) - (b.extra || 0));
}

const POS = ['G', 'D', 'M', 'F'];
const posOf = (p) => POS[p?.usualPlayingPositionId ?? (p?.positionId === 11 ? 0 : -1)] || '';

function gridLineup(starters) {
  const withX = starters.filter((p) => p.horizontalLayout);
  if (withX.length !== starters.length) return starters.map((p) => ({ p, grid: null }));
  const rows = [];
  for (const p of [...starters].sort((a, b) => a.horizontalLayout.x - b.horizontalLayout.x)) {
    const r = rows.find((row) => Math.abs(row.x - p.horizontalLayout.x) < 0.04);
    if (r) r.ps.push(p); else rows.push({ x: p.horizontalLayout.x, ps: [p] });
  }
  return rows.flatMap((r, ri) => r.ps.sort((a, b) => b.horizontalLayout.y - a.horizontalLayout.y).map((p, ci) => ({ p, grid: `${ri + 1}:${ci + 1}` })));
}

function lineups(md) {
  const L = md?.content?.lineup; if (!L) return [];
  const out = [];
  for (const t of [L.homeTeam, L.awayTeam]) {
    if (!t?.starters?.length) continue;
    const P = (p) => ({ id: Number(p.id), fmId: Number(p.id), name: p.name, number: Number(p.shirtNumber) || null, pos: posOf(p), photo: img.player(p.id) });
    out.push({ teamId: Number(t.id), formation: t.formation || '', coach: t.coach ? { name: t.coach.name, photo: img.player(t.coach.id) } : null,
      startXI: gridLineup(t.starters).map(({ p, grid }) => ({ ...P(p), grid })), substitutes: (t.subs || []).map(P) });
  }
  return out;
}

/** Aplana las estadísticas de un jugador: clave → { value, total } */
function flatStats(ps) {
  const o = {};
  for (const g of ps?.stats || []) for (const [title, s] of Object.entries(g.stats || {})) {
    const k = s.key || title; if (o[k] == null) o[k] = s.stat || {};
  }
  return o;
}

function playerLines(md, events, homeId) {
  const PS = md?.content?.playerStats; if (!PS) return [];
  const lu = md.content.lineup || {};
  const meta = new Map();
  for (const t of [lu.homeTeam, lu.awayTeam]) for (const p of [...(t?.starters || []), ...(t?.subs || [])]) meta.set(Number(p.id), { number: Number(p.shirtNumber) || null, pos: posOf(p), starter: (t.starters || []).includes(p), captain: !!p.isCaptain });
  const byTeam = new Map();
  for (const p of Object.values(PS)) {
    const s = flatStats(p); const id = Number(p.id); const mt = meta.get(id) || {};
    const v = (k) => num(s[k]?.value) || 0;
    const minutes = v('minutes_played');
    const cards = events.filter((e) => e.type === 'Card' && e.player?.id === id);
    const line = { id, fmId: id, name: p.name, photo: img.player(id), number: mt.number ?? (Number(p.shirtNumber) || null), pos: mt.pos || (p.isGoalkeeper ? 'G' : ''), rating: num(s.rating_title?.value),
      minutes, captain: mt.captain || false, substitute: mt.starter === false, goals: v('goals'), assists: v('assists'), conceded: v('goals_conceded'), saves: v('saves'),
      shots: v('total_shots'), shotsOn: v('ShotsOnTarget'), passes: num(s.accurate_passes?.total) || 0, keyPasses: v('chances_created'),
      passAcc: s.accurate_passes?.total ? Math.round((num(s.accurate_passes.value) / num(s.accurate_passes.total)) * 100) : null,
      tackles: v('matchstats.headers.tackles'), interceptions: v('interceptions'), duels: v('duel_won') + v('duel_lost'), duelsWon: v('duel_won'),
      dribbles: num(s.dribbles_succeeded?.total) || v('dribbles_succeeded'), dribblesOk: v('dribbles_succeeded'), foulsDrawn: v('was_fouled'), foulsCommitted: v('fouls'),
      yellow: cards.filter((e) => e.detail === 'Yellow Card').length, red: cards.filter((e) => e.detail === 'Red Card').length, offsides: v('Offsides') };
    if (!minutes && !line.goals && !line.yellow) continue;
    const tid = Number(p.teamId) || homeId;
    if (!byTeam.has(tid)) byTeam.set(tid, []);
    byTeam.get(tid).push(line);
  }
  return [...byTeam].map(([teamId, players]) => ({ teamId, players }));
}

function refereeOf(md) {
  const R = md?.content?.matchFacts?.infoBox?.Referee;
  return R?.text ? { name: R.text, id: Number(R.id) || null, country: R.country || '', countryCode: R.countryCode || '' } : null;
}

/** matchDetails → Fixture */
export function mdFixture(md) {
  const g = md.general || {}, h = md.header || {};
  const [th = {}, ta = {}] = h.teams || [];
  const st = status(h.status || {});
  const L = leagueOf(g.leagueId, g.parentLeagueId, g.leagueName, g.countryCode);
  const started = st.live || st.finished;
  const info = md.content?.matchFacts?.infoBox || {};
  const utc = g.matchTimeUTCDate || h.status?.utcTime;
  const ref = refereeOf(md);
  const colors = g.teamColors?.darkMode || {};
  const grp = groupOf(g.leagueName);
  return {
    id: `fm_${g.matchId}`, date: utc, timestamp: Math.floor(Date.parse(utc) / 1000), referee: ref?.name || null, refereeInfo: ref,
    venue: info.Stadium ? { name: info.Stadium.name, city: info.Stadium.city } : null, status: st,
    league: { id: L.id, name: L.name, country: L.country, logo: img.league(g.parentLeagueId || g.leagueId), flag: null, round: [grp, g.leagueRoundName ? `Jornada ${g.leagueRoundName}` : ''].filter(Boolean).join(' · '), season: new Date(utc).getUTCFullYear() },
    home: { id: Number(th.id), name: th.name, logo: th.imageUrl || img.team(th.id), color: colors.home, winner: st.finished ? th.score > ta.score ? true : th.score < ta.score ? false : null : null },
    away: { id: Number(ta.id), name: ta.name, logo: ta.imageUrl || img.team(ta.id), color: colors.away, winner: st.finished ? ta.score > th.score ? true : ta.score < th.score ? false : null : null },
    goals: started ? { home: th.score ?? null, away: ta.score ?? null } : { home: null, away: null },
    halftime: null, form: { home: null, away: null }, marketOdds: null,
    fm: { matchId: Number(g.matchId), leagueId: Number(g.parentLeagueId || g.leagueId) },
  };
}

const fmIdOf = (id) => Number(String(id).replace(/^fm_/, ''));

export async function match(id) {
  const md = await details(fmIdOf(id), 30);
  const fx = mdFixture(md);
  const events = keyEvents(md, fx.home.id, fx.away.id);
  const ht = events.filter((e) => e.type === 'Goal' && e.detail !== 'Missed Penalty' && e.minute <= 45);
  if (fx.status.finished || (fx.status.live && (fx.status.elapsed || 0) > 45)) fx.halftime = { home: ht.filter((e) => e.teamId === fx.home.id).length, away: ht.filter((e) => e.teamId === fx.away.id).length };
  const [sh, sa] = teamStats(md);
  const statistics = fx.status.live || fx.status.finished ? [{ teamId: fx.home.id, stats: sh }, { teamId: fx.away.id, stats: sa }].filter((t) => Object.keys(t.stats).length) : [];
  if (fx.status.finished) reportRefRows([refRow(md)]);
  return { fixture: fx, events, statistics, lineups: lineups(md), players: fx.status.live || fx.status.finished ? playerLines(md, events, fx.home.id) : [] };
}

// ---------- árbitros: fila por partido terminado ----------
export function refRow(md) {
  const g = md?.general || {}; const ref = refereeOf(md);
  if (!g.finished || !ref) return null;
  const [th = {}, ta = {}] = md.header?.teams || [];
  const [H, A] = teamStats(md);
  const ev = md.content?.matchFacts?.events?.events || [];
  const cards = (home, red) => ev.filter((e) => e.type === 'Card' && !!e.isHome === home && /red/i.test(e.card || '') === red).length;
  const pens = ev.filter((e) => !e.isPenaltyShootoutEvent && ((e.type === 'Goal' && isPenalty(e)) || /miss.*pen|pen.*miss/i.test(e.type))).length;
  return { id: String(g.matchId), league: Number(g.parentLeagueId || g.leagueId) || 0, date: g.matchTimeUTCDate, referee: ref.name, ref_key: normName(ref.name), ref_id: ref.id,
    home: th.name, away: ta.name, hg: th.score, ag: ta.score, yh: H['Yellow Cards'] ?? cards(true, false), ya: A['Yellow Cards'] ?? cards(false, false),
    rh: H['Red Cards'] ?? cards(true, true), ra: A['Red Cards'] ?? cards(false, true), fh: H.Fouls ?? null, fa: A.Fouls ?? null, ch: H['Corner Kicks'] ?? null, ca: A['Corner Kicks'] ?? null, pens };
}

let refQueue = []; let refTimer = null;
export function reportRefRows(rows) {
  if (!IN_BROWSER) return;
  refQueue.push(...rows.filter(Boolean));
  if (refTimer) return;
  refTimer = setTimeout(async () => {
    refTimer = null;
    const seen = new Set(); const batch = refQueue.filter((r) => !seen.has(r.id) && seen.add(r.id)); refQueue = [];
    for (let i = 0; i < batch.length; i += 40) {
      await fetch('/api/ref/add', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rows: batch.slice(i, i + 40) }) }).catch(() => {});
    }
  }, 1500);
}

// ---------- liga (calendario completo + tabla) ----------
export async function leagueData(fmLeagueId) {
  return get(`leagues?id=${fmLeagueId}`, 1800);
}

function leagueMatches(lg) {
  return (lg?.fixtures?.allMatches || []).map((m) => {
    const [hg, ag] = scorePair(m.status?.scoreStr);
    return { id: Number(m.id), date: m.status?.utcTime, ts: Date.parse(m.status?.utcTime) / 1000, finished: !!m.status?.finished, cancelled: !!m.status?.cancelled,
      home: { id: Number(m.home?.id), name: m.home?.name }, away: { id: Number(m.away?.id), name: m.away?.name }, hg, ag };
  });
}
export const finishedLeagueMatchIds = (lg) => leagueMatches(lg).filter((m) => m.finished && m.hg != null).sort((a, b) => b.ts - a.ts).map((m) => m.id);

function standingsOf(lg, teamId) {
  const T = lg?.table?.[0]?.data; if (!T) return [];
  const tables = T.tables?.length ? T.tables : [T];
  const t = tables.find((x) => (x.table?.all || []).some((r) => r.id === teamId)) || tables[0];
  const legend = t.legend || T.legend || [];
  return (t.table?.all || []).map((r) => {
    const [gf, ga] = scorePair(r.scoresStr);
    return { rank: r.idx, team: { id: r.id, name: r.name, logo: img.team(r.id) }, points: r.pts, played: r.played, win: r.wins, draw: r.draws, lose: r.losses, gf: gf ?? 0, ga: ga ?? 0,
      diff: r.goalConDiff, form: null, description: legend.find((l) => (l.indices || []).includes(r.idx - 1))?.title || null };
  });
}

// ---------- análisis ----------
const BUCKETS = ['0-15', '16-30', '31-45', '46-60', '61-75', '76-90', '91-105', '106-120'];
const bucketOf = (m, extra) => (m === 45 && extra ? '31-45' : m <= 15 ? '0-15' : m <= 30 ? '16-30' : m <= 45 ? '31-45' : m <= 60 ? '46-60' : m <= 75 ? '61-75' : m <= 90 ? '76-90' : m <= 105 ? '91-105' : '106-120');
function buckets(list) {
  const o = Object.fromEntries(BUCKETS.map((b) => [b, { total: 0, pct: 0 }]));
  list.forEach((e) => { o[bucketOf(e.minute, e.extra)].total++; });
  const tot = list.length; BUCKETS.forEach((b) => { o[b].pct = tot ? Math.round((o[b].total / tot) * 1000) / 10 : 0; });
  return o;
}

function asFixture(x, L, fmLeague) {
  const fin = x.finished && x.hg != null;
  return { id: `fm_${x.id}`, date: x.date, timestamp: x.ts, referee: null, venue: null, status: fin ? { short: 'FT', long: 'Final', elapsed: 90, live: false, finished: true } : { short: 'NS', long: '', elapsed: null, live: false, finished: false },
    league: { id: L.id, name: L.name, country: L.country, logo: img.league(fmLeague), flag: null, round: '', season: new Date(x.date).getUTCFullYear() },
    home: { id: x.home.id, name: x.home.name, logo: img.team(x.home.id), winner: fin ? (x.hg > x.ag ? true : x.hg < x.ag ? false : null) : null },
    away: { id: x.away.id, name: x.away.name, logo: img.team(x.away.id), winner: fin ? (x.ag > x.hg ? true : x.ag < x.hg ? false : null) : null },
    goals: { home: x.hg, away: x.ag }, halftime: null };
}

async function teamProfile(t, kickoffTs, all, L, fmLeague, fdTeam) {
  const sched = all.filter((x) => x.finished && x.hg != null && x.ts < kickoffTs && (x.home.id === t.id || x.away.id === t.id)).sort((a, b) => b.ts - a.ts);
  const isH = (x) => x.home.id === t.id;
  const gf = (x) => (isH(x) ? x.hg : x.ag), ga = (x) => (isH(x) ? x.ag : x.hg);
  const recentFx = sched.slice(0, RECENT_N);
  const dets = await Promise.all(recentFx.map((x) => details(x.id, 7 * DAY).catch(() => null)));
  reportRefRows(dets.map((d) => (d ? refRow(d) : null)));
  const allEv = [], recent = [], formations = new Map(), playerAgg = new Map();
  recentFx.forEach((x, i) => {
    const md = dets[i]; const home = isH(x);
    const [Hs, As] = md ? teamStats(md) : [{}, {}];
    const me = home ? Hs : As, op = home ? As : Hs;
    const ev = md ? keyEvents(md, x.home.id, x.away.id) : [];
    allEv.push(...ev.map((e) => ({ ...e, mine: e.teamId === t.id })));
    const side = home ? md?.content?.lineup?.homeTeam : md?.content?.lineup?.awayTeam;
    if (side?.formation) formations.set(side.formation, (formations.get(side.formation) || 0) + 1);
    for (const pl of md ? playerLines(md, ev, x.home.id) : []) {
      if (pl.teamId !== t.id) continue;
      for (const p of pl.players) {
        const a = playerAgg.get(p.id) || { id: p.id, name: p.name, pos: p.pos, apps: 0, starts: 0, minutes: 0, goals: 0, assists: 0, shots: 0, shotsOn: 0, yellow: 0, red: 0, foulsCommitted: 0, foulsDrawn: 0, saves: 0 };
        if (p.minutes > 0) { a.apps++; if (!p.substitute) a.starts++; a.minutes += p.minutes; }
        for (const k of ['goals', 'assists', 'shots', 'shotsOn', 'yellow', 'red', 'foulsCommitted', 'foulsDrawn', 'saves']) a[k] += p[k] || 0;
        playerAgg.set(p.id, a);
      }
    }
    recent.push({ fixture: asFixture(x, L, fmLeague), isHome: home, gf: gf(x), ga: ga(x), hasStats: Object.keys(me).length > 0,
      corners: me['Corner Kicks'] ?? null, cornersAgainst: op['Corner Kicks'] ?? null, yellow: me['Yellow Cards'] ?? null, red: me['Red Cards'] ?? null, oppYellow: op['Yellow Cards'] ?? null,
      shots: me['Total Shots'] ?? null, shotsOn: me['Shots on Goal'] ?? null, shotsAg: op['Total Shots'] ?? null, shotsOnAg: op['Shots on Goal'] ?? null, possession: me['Ball Possession'] ?? null, fouls: me.Fouls ?? null, foulsDrawn: op.Fouls ?? null, xg: me.expected_goals ?? null,
      referee: md ? refereeOf(md)?.name || null : null });
  });
  const home = sched.filter(isH), away = sched.filter((x) => !isH(x));
  const avg = (arr, fn) => (arr.length ? arr.reduce((s, x) => s + fn(x), 0) / arr.length : 0);
  const res = (x) => (gf(x) > ga(x) ? 'W' : gf(x) < ga(x) ? 'L' : 'D');
  const yc = recent.filter((r) => r.yellow != null);
  const season = sched.length ? {
    played: sched.length, playedHome: home.length, playedAway: away.length,
    wins: sched.filter((x) => res(x) === 'W').length, draws: sched.filter((x) => res(x) === 'D').length, loses: sched.filter((x) => res(x) === 'L').length,
    form: sched.slice(0, 5).reverse().map(res).join(''),
    gfAvg: +avg(sched, gf).toFixed(2), gaAvg: +avg(sched, ga).toFixed(2), gfAvgHome: +avg(home, gf).toFixed(2), gaAvgHome: +avg(home, ga).toFixed(2), gfAvgAway: +avg(away, gf).toFixed(2), gaAvgAway: +avg(away, ga).toFixed(2),
    cleanSheets: sched.filter((x) => ga(x) === 0).length, failedToScore: sched.filter((x) => gf(x) === 0).length,
    goalsForMinute: buckets(allEv.filter((e) => e.type === 'Goal' && e.detail !== 'Missed Penalty' && e.mine)),
    goalsAgainstMinute: buckets(allEv.filter((e) => e.type === 'Goal' && e.detail !== 'Missed Penalty' && !e.mine)),
    yellowMinute: buckets(allEv.filter((e) => e.detail === 'Yellow Card' && e.mine)), redMinute: buckets(allEv.filter((e) => e.detail === 'Red Card' && e.mine)),
    yellowAvg: fdTeam?.yellow ?? (yc.length ? yc.reduce((s, r) => s + r.yellow, 0) / yc.length : 0),
    redAvg: fdTeam?.red ?? 0, penalty: { scored: 0, missed: 0 },
    formations: [...formations].map(([formation, played]) => ({ formation, played })).sort((a, b) => b.played - a.played),
    minuteSample: recentFx.length, fd: fdTeam || null,
  } : null;
  const results = sched.map((x) => ({ date: x.date, isHome: isH(x), opp: isH(x) ? x.away.name : x.home.name, oppLogo: img.team(isH(x) ? x.away.id : x.home.id), gf: gf(x), ga: ga(x) }));
  return { team: t, season, recent, results, playerAgg };
}

export async function analysis(id) {
  return cache.wrap(`fm:analysis:${id}`, 600, async () => {
    const md = await details(fmIdOf(id), 30);
    const f = mdFixture(md);
    const fmLeague = f.fm.leagueId;
    const L = BY_FM.get(fmLeague) || { id: f.league.id, name: f.league.name, country: f.league.country };
    const [lg, fd] = await Promise.all([leagueData(fmLeague).catch(() => null), L.fd ? FD.forFixture(L.id, f.home.name, f.away.name, f.date).catch(() => null) : null]);
    const all = leagueMatches(lg);
    const [hp, ap] = await Promise.all([teamProfile(f.home, f.timestamp, all, L, fmLeague, fd?.matched ? fd.home : null), teamProfile(f.away, f.timestamp, all, L, fmLeague, fd?.matched ? fd.away : null)]);
    // H2H de FotMob (+ histórico de football-data si la liga lo tiene)
    const h2h = [];
    for (const x of md.content?.h2h?.matches || []) {
      if (!x.finished && !x.status?.finished) continue;
      const [hg, ag] = scorePair(x.status?.scoreStr || x.scoreStr || `${x.home?.score} - ${x.away?.score}`);
      if (hg == null) continue;
      const hid = Number(x.home?.id), aid = Number(x.away?.id);
      const ht = hid === f.home.id ? f.home : hid === f.away.id ? f.away : { id: hid, name: x.home?.name, logo: img.team(hid) };
      const at = aid === f.home.id ? f.home : aid === f.away.id ? f.away : { id: aid, name: x.away?.name, logo: img.team(aid) };
      const date = x.time?.utcTime || x.status?.utcTime;
      if (Date.parse(date) / 1000 >= f.timestamp) continue;
      h2h.push({ id: `fm_${String(x.matchUrl || '').split('#')[1] || date}`, date, timestamp: Date.parse(date) / 1000, status: { short: 'FT', long: 'Final', elapsed: 90, live: false, finished: true },
        league: { ...f.league, name: x.league?.name || f.league.name }, home: { ...ht, winner: hg > ag ? true : hg < ag ? false : null }, away: { ...at, winner: ag > hg ? true : ag < hg ? false : null }, goals: { home: hg, away: ag }, halftime: null });
    }
    for (const x of fd?.h2h || []) {
      if (h2h.some((y) => Math.abs(Date.parse(y.date) - Date.parse(x.date)) < 3 * 86400000)) continue;
      const home = x.homeIsOurHome ? f.home : f.away, away = x.homeIsOurHome ? f.away : f.home;
      h2h.push({ id: `fd_${x.date.slice(0, 10)}`, date: x.date, timestamp: Date.parse(x.date) / 1000, status: { short: 'FT', long: 'Final', elapsed: 90, live: false, finished: true }, league: f.league,
        home: { ...home, winner: x.hg > x.ag ? true : x.hg < x.ag ? false : null }, away: { ...away, winner: x.ag > x.hg ? true : x.ag < x.hg ? false : null }, goals: { home: x.hg, away: x.ag }, halftime: null, extra: { corners: x.corners, cards: x.cards } });
    }
    h2h.sort((a, b) => b.timestamp - a.timestamp);
    const squad = (agg, t) => [...agg.values()].filter((p) => p.minutes >= 45).map((p) => ({ id: p.id, fmId: p.id, name: p.name, photo: img.player(p.id), pos: p.pos, apps: p.apps, starts: p.starts, minutes: p.minutes,
      goals: p.goals, assists: p.assists, shots: p.shots, shotsOn: p.shotsOn, foulsCommitted: p.foulsCommitted, foulsDrawn: p.foulsDrawn, yellow: p.yellow, red: p.red, teamId: t.id }));
    const lu = md.content?.lineup || {};
    const injuries = [];
    for (const [side, t] of [[lu.homeTeam, f.home], [lu.awayTeam, f.away]]) for (const p of side?.unavailable || []) {
      const u = p.unavailability || {};
      injuries.push({ teamId: t.id, player: { id: Number(p.id), name: p.name, photo: img.player(p.id) }, type: /doubt|question/i.test(u.type || '') ? 'Questionable' : 'Missing Fixture',
        reason: `${/susp/i.test(u.type || '') ? 'Sanción' : /injur/i.test(u.type || '') ? 'Lesión' : u.type || 'Baja'}${u.expectedReturn ? ` · vuelve ${u.expectedReturn}` : ''}` });
    }
    return {
      fixtureId: id, home: { team: hp.team, season: hp.season, recent: hp.recent, results: hp.results }, away: { team: ap.team, season: ap.season, recent: ap.recent, results: ap.results },
      h2h: h2h.slice(0, 10), prediction: null, standings: standingsOf(lg, f.home.id), injuries, book: fd?.book || null,
      squadStats: { home: squad(hp.playerAgg, f.home), away: squad(ap.playerAgg, f.away) }, sources: { fotmob: true, footballData: !!fd?.matched },
    };
  });
}

// ---------- jugadores ----------
const POS_ES = { keeper: 'Portero', goalkeeper: 'Portero', centerback: 'Central', leftback: 'Lateral izquierdo', rightback: 'Lateral derecho', leftwingback: 'Carrilero izquierdo', rightwingback: 'Carrilero derecho',
  centerdefensivemidfielder: 'Mediocentro defensivo', centermidfielder: 'Centrocampista', centerattackingmidfielder: 'Mediapunta', leftmidfielder: 'Interior izquierdo', rightmidfielder: 'Interior derecho',
  leftwinger: 'Extremo izquierdo', rightwinger: 'Extremo derecho', striker: 'Delantero centro', centerforward: 'Delantero centro', secondstriker: 'Segundo delantero' };
const infoVal = (P, key) => P.playerInformation?.find((x) => x.title === key || x.translationKey === key)?.value;

/** Ficha completa de un jugador (id de FotMob). */
export async function playerProfile(fmId) {
  const P = await get(`playerData?id=${fmId}`, 6 * 3600);
  const stat = (arr, ...keys) => { for (const k of keys) { const s = (arr || []).find((x) => x.localizedTitleId === k || x.title === k); if (s) return num(s.value) ?? 0; } return 0; };
  const ml = P.mainLeague || {};
  const age = infoVal(P, 'Age'), height = infoVal(P, 'Height'), foot = infoVal(P, 'Preferred foot'), country = infoVal(P, 'Country'), value = infoVal(P, 'Market value'), shirt = infoVal(P, 'Shirt');
  const recent = (P.recentMatches || []).map((m) => ({ id: m.id, date: m.matchDate?.utcTime, league: m.leagueName, leagueId: m.leagueId, opp: m.opponentTeamName, oppId: m.opponentTeamId, oppLogo: img.team(m.opponentTeamId),
    isHome: !!m.isHomeTeam, gf: m.isHomeTeam ? m.homeScore : m.awayScore, ga: m.isHomeTeam ? m.awayScore : m.homeScore, minutes: m.minutesPlayed || 0, goals: m.goals || 0, assists: m.assists || 0,
    yellow: m.yellowCards || 0, red: m.redCards || 0, rating: num(m.ratingProps?.rating), bench: !!m.onBench, played: m.playedInMatch !== false && (m.minutesPlayed || 0) > 0 }));
  const nm = P.nextMatch || null;
  const myTeam = P.primaryTeam?.teamId;
  const mainPos = P.positionDescription?.positions?.find((x) => x.isMainPosition)?.strPos || P.positionDescription?.primaryPosition;
  return {
    id: P.id, name: P.name, photo: img.player(P.id), team: P.primaryTeam?.teamName || '', teamId: P.primaryTeam?.teamId || null, teamLogo: img.team(P.primaryTeam?.teamId),
    position: POS_ES[mainPos?.key] || mainPos?.label || '', positionShort: P.positionDescription?.positions?.find((p) => p.isMainPosition)?.strPosShort?.label || '',
    age: num(age?.fallback ?? age?.numberValue), height: height?.fallback || '', foot: foot?.fallback || '', country: country?.fallback || '', marketValue: value?.fallback || '', shirt: shirt?.fallback ?? null,
    birthDate: P.birthDate?.utcTime || null, injury: P.injuryInformation ? (P.injuryInformation.name || 'Lesionado') : null,
    season: { league: ml.leagueName || '', leagueId: ml.leagueId || null, season: ml.season || '', goals: stat(ml.stats, 'goals'), assists: stat(ml.stats, 'assists'), starts: stat(ml.stats, 'player_started_matches'),
      apps: stat(ml.stats, 'matches_uppercase'), minutes: stat(ml.stats, 'minutes_played'), rating: stat(ml.stats, 'rating') || null, yellow: stat(ml.stats, 'yellow_cards'), red: stat(ml.stats, 'red_cards') },
    recent, source: 'fm',
    career: careerOf(P.careerHistory, 'senior'), national: careerOf(P.careerHistory, 'national team'), clubs: (P.careerHistory?.careerItems?.senior?.teamEntries || []).map((t) => ({
      team: t.team, teamId: t.teamId, teamLogo: img.team(t.teamId), from: t.startDate?.slice(0, 10) || null, to: t.endDate?.slice(0, 10) || null, active: !!t.active, apps: num(t.appearances) ?? 0, goals: num(t.goals) ?? 0, assists: num(t.assists) ?? 0, loan: /loan/i.test(t.transferType || '') })),
    next: nm ? { opp: (nm.homeId === myTeam ? nm.awayName : nm.homeName) || nm.opponentTeamName || '', home: nm.homeId === myTeam, date: nm.matchDate?.utcTime || nm.matchDate || nm.status?.utcTime || null, league: nm.leagueName || '' } : null,
  };
}

/** Carrera por temporadas (FotMob careerHistory). */
function careerOf(ch, kind) {
  return (ch?.careerItems?.[kind]?.seasonEntries || []).map((e) => ({
    season: e.seasonName, team: e.team, teamId: e.teamId, teamLogo: img.team(e.teamId), apps: num(e.appearances) ?? 0, goals: num(e.goals) ?? 0, assists: num(e.assists) ?? 0,
    rating: num(e.rating?.rating), comps: (e.tournamentStats || []).filter((t) => !t.isFriendly).map((t) => ({ league: t.leagueName, leagueId: t.leagueId, apps: num(t.appearances) ?? 0, goals: num(t.goals) ?? 0, assists: num(t.assists) ?? 0, rating: num(t.rating?.rating) })),
  }));
}

/** Para el modal de jugador (mismo formato que espn.player). */
export async function player(fmId) {
  const p = await playerProfile(fmId);
  return { id: p.id, name: p.name, photo: p.photo, age: p.age, nationality: p.country, height: p.height, weight: '', injured: !!p.injury, fmId: p.id,
    competitions: [{ league: `${p.season.league} ${p.season.season}`.trim(), leagueLogo: img.league(p.season.leagueId), team: p.team, teamLogo: p.teamLogo, position: p.position, apps: p.season.apps, minutes: p.season.minutes, rating: p.season.rating,
      goals: p.season.goals, assists: p.season.assists, shots: 0, shotsOn: 0, keyPasses: 0, tackles: 0, foulsCommitted: 0, foulsDrawn: 0, yellow: p.season.yellow, red: p.season.red, penScored: 0 }] };
}

/** Buscador general de FotMob: jugadores, equipos y ligas. */
export async function searchAll(q) {
  const term = String(q || '').trim();
  if (term.length < 2) return { players: [], teams: [], leagues: [] };
  const j = await get(`search/suggest?term=${encodeURIComponent(term)}&lang=es`, DAY);
  const all = (Array.isArray(j) ? j : []).flatMap((g) => g.suggestions || []);
  const uniq = (arr) => arr.filter((x, i) => arr.findIndex((y) => y.id === x.id) === i);
  return {
    players: uniq(all.filter((s) => s.type === 'player' && !s.isCoach)).slice(0, 8).map((s) => ({ id: Number(s.id), name: s.name, team: s.teamName || '', teamId: s.teamId || null, teamLogo: img.team(s.teamId), photo: img.player(s.id) })),
    teams: uniq(all.filter((s) => s.type === 'team')).slice(0, 8).map((s) => ({ id: `fm_${s.id}`, fmId: Number(s.id), name: s.name, league: s.leagueName || '', logo: img.team(s.id) })),
    leagues: uniq(all.filter((s) => s.type === 'league')).slice(0, 6).map((s) => ({ fmId: Number(s.id), name: s.name, country: s.ccode || '', logo: img.league(s.id) })),
  };
}

/** Ficha de equipo (FotMob). */
export async function team(fmId) {
  const j = await get(`teams?id=${fmId}`, 3600);
  const D = j.details || {};
  const fx = (m) => {
    const st = status(m.status || {}); const [hg, ag] = scorePair(m.status?.scoreStr);
    const hs = m.home?.score ?? hg, as = m.away?.score ?? ag;
    return { id: `fm_${m.id}`, date: m.status?.utcTime, timestamp: Math.floor(Date.parse(m.status?.utcTime) / 1000), status: st, referee: null, venue: null,
      league: { id: (BY_FM.get(m.tournament?.leagueId)?.id) ?? 900000 + Number(m.tournament?.leagueId || 0), name: m.tournament?.name || '', country: '', logo: img.league(m.tournament?.leagueId), flag: null, round: '', season: 0 },
      home: { id: Number(m.home?.id), name: m.home?.name, logo: img.team(m.home?.id), winner: st.finished ? hs > as : null }, away: { id: Number(m.away?.id), name: m.away?.name, logo: img.team(m.away?.id), winner: st.finished ? as > hs : null },
      goals: st.finished || st.live ? { home: hs, away: as } : { home: null, away: null }, halftime: null };
  };
  const fixtures = (j.fixtures?.allFixtures?.fixtures || []).filter((m) => !/friendl/i.test(m.tournament?.name || '')).map(fx);
  const squad = (j.squad?.squad || []).filter((g) => g.title !== 'coach').flatMap((g) => (g.members || []).map((p) => ({ id: Number(p.id), name: p.name, number: p.shirtNumber ?? null, pos: { keepers: 'Portero', defenders: 'Defensa', midfielders: 'Centrocampista', attackers: 'Delantero' }[g.title] || g.title, age: p.age ?? null, country: p.cname || '', photo: img.player(p.id) })));
  const coach = (j.squad?.squad || []).find((g) => g.title === 'coach')?.members?.[0];
  const lg = { table: j.table }; // misma forma que leagues?id
  return { id: `fm_${fmId}`, fmId: Number(fmId), name: D.name, logo: img.team(fmId), country: D.country || '', league: D.primaryLeagueName || '', leagueFm: D.primaryLeagueId || null, leagueId: BY_FM.get(D.primaryLeagueId)?.id ?? null,
    venue: j.overview?.venue?.widget?.name || '', coach: coach ? { name: coach.name, photo: img.player(coach.id) } : null, color: D.teamColors?.darkMode || null, fixtures, squad, standings: standingsOf(lg, Number(fmId)) };
}

/** Buscador de jugadores. */
export async function searchPlayers(q) {
  const term = String(q || '').trim();
  if (term.length < 2) return [];
  const j = await get(`search/suggest?term=${encodeURIComponent(term)}&lang=es`, DAY);
  const seen = new Set(); const out = [];
  for (const g of Array.isArray(j) ? j : []) for (const s of g.suggestions || []) {
    if (s.type !== 'player' || s.isCoach || seen.has(s.id)) continue;
    seen.add(s.id);
    out.push({ id: Number(s.id), name: s.name, team: s.teamName || '', teamId: s.teamId || null, teamLogo: img.team(s.teamId), photo: img.player(s.id) });
  }
  return out.slice(0, 12);
}

// ---------- enriquecer partidos de ESPN ----------
/** Busca el mismo partido en FotMob por fecha y nombres de equipo. */
export async function findMatch(dateIso, homeName, awayName) {
  return cache.wrap(`fm:find:${dateIso}:${homeName}:${awayName}`, 6 * 3600, async () => {
    const j = await matchesOn(madridDay(dateIso));
    let best = null;
    for (const lg of j.leagues || []) for (const m of lg.matches || []) {
      const s = Math.min(teamSim(homeName, m.home?.name), teamSim(awayName, m.away?.name));
      const t = Math.abs((Date.parse(m.status?.utcTime) || m.timeTS) - Date.parse(dateIso)) <= 3 * 3600 * 1000 ? 0.1 : 0;
      if (s >= 0.5 && (!best || s + t > best.score)) best = { score: s + t, matchId: Number(m.id), leagueId: Number(lg.primaryId || lg.parentLeagueId) };
    }
    return best;
  });
}

/** Árbitro y jugadores (id, dorsal, nombre) del partido en FotMob. */
export async function matchExtras(fmMatchId, finished) {
  const md = await details(fmMatchId, finished ? 7 * DAY : 60);
  if (finished) reportRefRows([refRow(md)]);
  const lu = md.content?.lineup || {};
  const side = (t) => [...(t?.starters || []), ...(t?.subs || []), ...(t?.unavailable || [])].map((p) => ({ id: Number(p.id), name: p.name, number: Number(p.shirtNumber) || null }));
  return { referee: refereeOf(md), home: side(lu.homeTeam), away: side(lu.awayTeam), leagueId: Number(md.general?.parentLeagueId || md.general?.leagueId) || null };
}

/** Empareja un jugador de ESPN con uno de FotMob (dorsal + nombre). */
export function pickPlayer(list, name, number) {
  if (!list?.length) return null;
  const n = normName(name); const last = n.split(' ').pop();
  const byNum = number ? list.filter((p) => p.number === Number(number)) : [];
  const nameOk = (p) => { const m = normName(p.name); return m === n || m.endsWith(` ${last}`) || m === last || dice(m, n) > 0.72; };
  return byNum.find(nameOk) || (byNum.length === 1 && byNum[0]) || list.find((p) => normName(p.name) === n) || list.find(nameOk) || null;
}
