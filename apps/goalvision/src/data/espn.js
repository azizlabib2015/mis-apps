// Proveedor ESPN (gratis, sin API key). Usa los endpoints JSON públicos que alimentan espn.com.
// No son oficiales: si ESPN cambia algo, este es el único archivo a tocar.
import { ESPN_LEAGUES as LEAGUES, BY_SLUG } from './leagues.js';
import { cache } from './cache.js';
import * as FD from './footballData.js';
import * as FMX from './fotmob.js';

// Varias fotos posibles separadas por '|': el Avatar prueba una tras otra
const photos = (...u) => u.filter(Boolean).join('|') || null;

// En el navegador pasamos por el proxy del Worker (/api/espn), que añade caché y evita problemas de CORS
const IN_BROWSER = typeof window !== 'undefined';
const ESPN = IN_BROWSER ? '/api/espn' : 'https://site.api.espn.com';
const SITE = `${ESPN}/apis/site/v2/sports/soccer`;
const STAND = `${ESPN}/apis/v2/sports/soccer`;
const RECENT_N = Number(globalThis.process?.env?.ESPN_RECENT || 5);
const BROWSER = typeof window !== 'undefined';
const headshot = (id) => (id ? `https://a.espncdn.com/i/headshots/soccer/players/full/${id}.png` : null);

async function get(url, ttl) {
  return cache.wrap(`espn:${url}`, ttl, async () => {
    const res = await fetch(url, BROWSER ? undefined : { headers: { 'User-Agent': 'Mozilla/5.0 GoalVision', Accept: 'application/json' } });
    if (!res.ok) throw new Error(`ESPN ${res.status}`);
    return res.json();
  });
}

const makeId = (slug, ev) => `${slug}_${ev}`;
const splitId = (id) => { const i = String(id).lastIndexOf('_'); return { slug: String(id).slice(0, i), ev: String(id).slice(i + 1) }; };
const scoreOf = (s) => (s == null ? null : typeof s === 'object' ? (s.value ?? Number(s.displayValue)) : Number(s));
const ymd = (date) => date.replaceAll('-', '');

function parseClock(display, seconds) {
  const m = String(display || '').match(/(\d+)'?\s*(?:\+\s*(\d+))?/);
  if (m) return { minute: Number(m[1]), extra: m[2] ? Number(m[2]) : null };
  return { minute: seconds ? Math.floor(seconds / 60) : 0, extra: null };
}

function status(st) {
  const t = st?.type || {}; const name = t.name || ''; const state = t.state;
  const base = { long: t.description || t.detail || '', extra: null };
  if (/POSTPONED/.test(name)) return { ...base, short: 'PST', elapsed: null, live: false, finished: false };
  if (/CANCELED|CANCELLED|ABANDONED/.test(name)) return { ...base, short: 'CANC', elapsed: null, live: false, finished: false };
  if (state === 'pre') return { ...base, short: 'NS', elapsed: null, live: false, finished: false };
  if (state === 'post') return { ...base, short: /PEN|SHOOTOUT/.test(name) ? 'PEN' : /AET|EXTRA/.test(name) ? 'AET' : 'FT', elapsed: 90, live: false, finished: true };
  const c = parseClock(st.displayClock, st.clock);
  const short = /HALFTIME/.test(name) ? 'HT' : /FIRST_HALF/.test(name) ? '1H' : /SECOND_HALF/.test(name) ? '2H' : /SHOOTOUT/.test(name) ? 'P' : /EXTRA|OVERTIME/.test(name) ? 'ET' : 'LIVE';
  return { ...base, short, elapsed: short === 'HT' ? 45 : c.minute, extra: c.extra, live: true, finished: false };
}

function team(c) {
  const t = c.team || {};
  return { id: Number(t.id), name: t.displayName || t.name, logo: t.logo || t.logos?.[0]?.href || null, color: t.color ? `#${t.color}` : undefined, winner: c.winner ?? null };
}

function normEvent(ev, L, leagueMeta) {
  const comp = ev.competitions?.[0] || ev;
  const cs = comp.competitors || [];
  const h = cs.find((c) => c.homeAway === 'home') || cs[0], a = cs.find((c) => c.homeAway === 'away') || cs[1];
  const st = status(comp.status || ev.status);
  const started = st.live || st.finished;
  return {
    id: makeId(L.espn, ev.id), date: ev.date || comp.date, timestamp: Math.floor(Date.parse(ev.date || comp.date) / 1000),
    referee: null, venue: comp.venue ? { name: comp.venue.fullName || comp.venue.displayName, city: comp.venue.address?.city } : null,
    status: st,
    league: { id: L.id, name: L.name, country: L.country, logo: leagueMeta?.logos?.[0]?.href || null, flag: null, round: comp.altGameNote || leagueMeta?.season?.displayName || '', season: leagueMeta?.season?.year || new Date().getFullYear() },
    home: { ...team(h), winner: st.finished ? h?.winner ?? null : null }, away: { ...team(a), winner: st.finished ? a?.winner ?? null : null },
    goals: started ? { home: scoreOf(h?.score), away: scoreOf(a?.score) } : { home: null, away: null },
    halftime: null, form: { home: h?.form || null, away: a?.form || null },
    marketOdds: dkOdds(comp.odds?.[0]),
  };
}

// ---------- cuotas DraftKings que publica ESPN (americanas → decimales) ----------
const am = (v) => { const n = Number(String(v ?? '').replace('+', '')); if (!n || Number.isNaN(n)) return null; return +(n > 0 ? 1 + n / 100 : 1 + 100 / Math.abs(n)).toFixed(2); };
function dkOdds(o) {
  if (!o) return null;
  const ml = o.moneyline || {};
  const odds = {};
  const set = (k, v) => { const d = am(v); if (d) odds[k] = d; };
  set('1', ml.home?.close?.odds ?? ml.home?.open?.odds ?? o.homeTeamOdds?.moneyLine);
  set('X', ml.draw?.close?.odds ?? ml.draw?.open?.odds ?? o.drawOdds?.moneyLine);
  set('2', ml.away?.close?.odds ?? ml.away?.open?.odds ?? o.awayTeamOdds?.moneyLine);
  if (o.overUnder) { set(`o${o.overUnder}`, o.total?.over?.close?.odds ?? o.total?.over?.open?.odds ?? o.overOdds); set(`u${o.overUnder}`, o.total?.under?.close?.odds ?? o.total?.under?.open?.odds ?? o.underOdds); }
  return Object.keys(odds).length ? { source: o.provider?.displayName || o.provider?.name || 'ESPN', odds } : null;
}

// ---------- listados ----------
export async function fixturesByDate(date) {
  const today = new Date().toISOString().slice(0, 10);
  const ttl = date === today ? 30 : date < today ? 3600 : 600;
  const all = await Promise.all(LEAGUES.map(async (L) => {
    try {
      const j = await get(`${SITE}/${L.espn}/scoreboard?dates=${ymd(date)}&limit=200`, ttl);
      const meta = j.leagues?.[0];
      return (j.events || []).map((ev) => normEvent(ev, L, meta));
    } catch { return []; }
  }));
  const order = new Map(LEAGUES.map((l, i) => [l.id, i]));
  return all.flat().sort((a, b) => order.get(a.league.id) - order.get(b.league.id) || a.timestamp - b.timestamp);
}

export async function live() {
  return (await fixturesByDate(new Date().toISOString().slice(0, 10))).filter((f) => f.status.live);
}

// ---------- detalle de partido ----------
const STAT_MAP = { totalShots: 'Total Shots', shotsOnTarget: 'Shots on Goal', blockedShots: 'Blocked Shots', wonCorners: 'Corner Kicks', foulsCommitted: 'Fouls', offsides: 'Offsides',
  possessionPct: 'Ball Possession', yellowCards: 'Yellow Cards', redCards: 'Red Cards', saves: 'Goalkeeper Saves', totalPasses: 'Total passes', accuratePasses: 'Passes accurate',
  totalCrosses: 'Crosses', totalTackles: 'Tackles', interceptions: 'Interceptions', totalClearance: 'Clearances' };

function teamStats(arr = []) {
  const s = {};
  for (const x of arr) { const k = STAT_MAP[x.name]; if (k) s[k] = Number(x.displayValue ?? x.value) || 0; }
  if (s['Total Shots'] != null) s['Shots off Goal'] = Math.max(0, s['Total Shots'] - (s['Shots on Goal'] || 0) - (s['Blocked Shots'] || 0));
  if (s['Total passes']) s['Passes %'] = Math.round(((s['Passes accurate'] || 0) / s['Total passes']) * 100);
  return s;
}

function keyEvents(arr = []) {
  const out = [];
  for (const e of arr) {
    const t = e.type?.type || ''; const { minute, extra } = parseClock(e.clock?.displayValue, e.clock?.value);
    const p0 = e.participants?.[0]?.athlete, p1 = e.participants?.[1]?.athlete;
    const P = (p) => (p ? { id: Number(p.id), name: p.displayName } : null);
    const teamId = Number(e.team?.id) || 0;
    if (e.scoringPlay || t.startsWith('goal') || t === 'penalty---scored' || t === 'own-goal') {
      out.push({ minute, extra, teamId, type: 'Goal', detail: t.includes('own') ? 'Own Goal' : t.includes('penalty') ? 'Penalty' : 'Normal Goal', player: P(p0), assist: t.includes('penalty') || t.includes('own') ? null : P(p1) });
    } else if (t === 'penalty---missed' || t === 'penalty---saved') {
      out.push({ minute, extra, teamId, type: 'Goal', detail: 'Missed Penalty', player: P(p0), assist: null });
    } else if (t === 'yellow-card') {
      out.push({ minute, extra, teamId, type: 'Card', detail: 'Yellow Card', player: P(p0), assist: null });
    } else if (t.includes('red-card') || t === 'yellow-red-card') {
      out.push({ minute, extra, teamId, type: 'Card', detail: 'Red Card', player: P(p0), assist: null });
    } else if (t === 'substitution') {
      out.push({ minute, extra, teamId, type: 'subst', detail: 'Substitution', player: P(p0), assist: P(p1) });
    } else if (t.includes('var')) {
      out.push({ minute, extra, teamId, type: 'Var', detail: e.type?.text || 'VAR', player: P(p0), assist: null });
    }
  }
  return out.sort((a, b) => a.minute - b.minute || (a.extra || 0) - (b.extra || 0));
}

// Coloca a los titulares en filas según la formación usando la posición de ESPN (CD-L, LB, DM, AM, F…)
const ROW = (p) => { const x = String(p || '').toUpperCase().replace(/-[LR]$/, '');
  if (x === 'G' || x === 'GK') return 0;
  if (/^(CD|CB|D|LB|RB|SW|LWB|RWB|WB)$/.test(x)) return 1; if (x === 'DM' || x === 'CDM') return 2;
  if (/^(CM|M|LM|RM|MF)$/.test(x)) return 3; if (/^(AM|CAM|LAM|RAM)$/.test(x)) return 4; return 5; };
const SIDE = (p) => { const x = String(p || '').toUpperCase(); if (/-R$|^R/.test(x)) return 0; if (/-L$|^L/.test(x)) return 2; return 1; };

function gridLineup(starters, formation) {
  const rows = String(formation || '').split('-').map(Number).filter((n) => n > 0);
  const gk = starters.filter((p) => ROW(p.pos) === 0); const field = starters.filter((p) => ROW(p.pos) !== 0);
  field.sort((a, b) => ROW(a.pos) - ROW(b.pos) || SIDE(a.pos) - SIDE(b.pos) || (a.place || 0) - (b.place || 0));
  const plan = rows.reduce((s, n) => s + n, 0) === field.length ? rows : [field.length];
  const out = gk.slice(0, 1).map((p) => ({ ...p, grid: '1:1' }));
  let k = 0;
  plan.forEach((n, ri) => { const row = field.slice(k, k + n).sort((a, b) => SIDE(a.pos) - SIDE(b.pos)); row.forEach((p, ci) => out.push({ ...p, grid: `${ri + 2}:${ci + 1}` })); k += n; });
  field.slice(k).forEach((p, i) => out.push({ ...p, grid: `${plan.length + 2}:${i + 1}` }));
  return out;
}

const stat = (arr, ...names) => { for (const n of names) { const s = (arr || []).find((x) => x.name === n || x.abbreviation === n); if (s) return Number(s.value ?? s.displayValue) || 0; } return 0; };

function rostersToLineups(rosters = [], events, st) {
  const lineups = [], players = [];
  const now = st.finished ? 90 : st.live ? st.elapsed || 0 : 0;
  for (const r of rosters) {
    const tid = Number(r.team?.id);
    const list = (r.roster || []).map((p) => ({
      id: Number(p.athlete?.id), name: p.athlete?.displayName || p.athlete?.shortName, number: Number(p.jersey) || null,
      pos: p.position?.abbreviation || '', place: Number(p.formationPlace) || 0, starter: !!p.starter, photo: headshot(p.athlete?.id), stats: p.stats || [],
    }));
    const starters = list.filter((p) => p.starter);
    if (!starters.length) continue;
    const clean = ({ stats, place, starter, ...p }) => p; // eslint-disable-line no-unused-vars
    lineups.push({ teamId: tid, formation: r.formation || '', coach: null, startXI: gridLineup(starters, r.formation).map(clean), substitutes: list.filter((p) => !p.starter).map(clean) });
    if (st.live || st.finished) {
      players.push({ teamId: tid, players: list.map((p) => {
        const off = events.find((e) => e.type === 'subst' && e.assist?.id === p.id); const on = events.find((e) => e.type === 'subst' && e.player?.id === p.id);
        const minutes = p.starter ? (off ? off.minute : now) : on ? Math.max(0, (off ? off.minute : now) - on.minute) : 0;
        const ps = p.stats;
        return { id: p.id, name: p.name, photo: p.photo, number: p.number, pos: p.pos, rating: null, minutes, captain: false, substitute: !p.starter,
          goals: stat(ps, 'totalGoals', 'G'), assists: stat(ps, 'goalAssists', 'A'), conceded: stat(ps, 'goalsConceded', 'GA'), saves: stat(ps, 'saves', 'SV'),
          shots: stat(ps, 'totalShots', 'SH', 'SHOT'), shotsOn: stat(ps, 'shotsOnTarget', 'ST', 'SOG'), passes: 0, keyPasses: 0, passAcc: null, tackles: 0, interceptions: 0,
          duels: 0, duelsWon: 0, dribbles: 0, dribblesOk: 0, foulsDrawn: stat(ps, 'foulsSuffered', 'FA'), foulsCommitted: stat(ps, 'foulsCommitted', 'FC'),
          yellow: stat(ps, 'yellowCards', 'YC'), red: stat(ps, 'redCards', 'RC'), offsides: stat(ps, 'offsides', 'OF') };
      }).filter((p) => p.minutes > 0 || p.goals || p.yellow) });
    }
  }
  return { lineups, players };
}

async function summary(id, ttl) {
  const { slug, ev } = splitId(id);
  return get(`${SITE}/${slug}/summary?event=${ev}`, ttl);
}

export async function match(id) {
  const { slug } = splitId(id);
  const L = BY_SLUG.get(slug) || { id: 0, espn: slug, name: slug, country: '' };
  const first = await summary(id, 20);
  const st = status(first.header?.competitions?.[0]?.status);
  const s = st.finished ? await summary(id, 86400) : first;
  const comp = s.header?.competitions?.[0] || {};
  const fx = normEvent({ id: splitId(id).ev, date: comp.date, competitions: [comp] }, L, { season: s.header?.season, logos: s.header?.league?.logos });
  fx.league.name = L.name || s.header?.league?.name; fx.venue = s.gameInfo?.venue ? { name: s.gameInfo.venue.fullName, city: s.gameInfo.venue.address?.city } : fx.venue;
  fx.referee = s.gameInfo?.officials?.[0]?.displayName || null;
  const events = keyEvents(s.keyEvents);
  const ht = events.filter((e) => e.type === 'Goal' && e.detail !== 'Missed Penalty' && e.minute <= 45);
  if (fx.status.finished || (fx.status.live && (fx.status.elapsed || 0) > 45)) fx.halftime = { home: ht.filter((e) => e.teamId === fx.home.id).length, away: ht.filter((e) => e.teamId === fx.away.id).length };
  const statistics = (s.boxscore?.teams || []).map((t) => ({ teamId: Number(t.team?.id), stats: teamStats(t.statistics) })).filter((t) => Object.keys(t.stats).length);
  const { lineups, players } = rostersToLineups(s.rosters, events, fx.status);
  fx.marketOdds = dkOdds(s.pickcenter?.[0] || s.odds?.[0]) || fx.marketOdds;
  const out = { fixture: fx, events, statistics: fx.status.live || fx.status.finished ? statistics : [], lineups, players };
  // FotMob aporta el árbitro y fotos de jugadores que ESPN no tiene (máx. 6 s para no bloquear)
  await Promise.race([enrich(out).catch(() => null), new Promise((r) => setTimeout(r, 6000))]);
  return out;
}

async function fmExtras(fx) {
  const hit = await FMX.findMatch(fx.date, fx.home.name, fx.away.name);
  if (!hit) return null;
  const x = await FMX.matchExtras(hit.matchId, fx.status.finished);
  return { ...x, matchId: hit.matchId, leagueId: x.leagueId || hit.leagueId };
}

async function enrich(out) {
  const fx = out.fixture;
  const x = await fmExtras(fx);
  if (!x) return out;
  fx.fm = { matchId: x.matchId, leagueId: x.leagueId };
  if (x.referee) { fx.refereeInfo = x.referee; fx.referee = x.referee.name; }
  const fix = (p, tid) => { const m = FMX.pickPlayer(tid === fx.home.id ? x.home : x.away, p.name, p.number); if (m) { p.fmId = m.id; p.photo = photos(FMX.img.player(m.id), p.photo); } };
  out.lineups.forEach((l) => [...l.startXI, ...l.substitutes].forEach((p) => fix(p, l.teamId)));
  out.players.forEach((t) => t.players.forEach((p) => fix(p, t.teamId)));
  return out;
}

// ---------- análisis ----------
const BUCKETS = ['0-15', '16-30', '31-45', '46-60', '61-75', '76-90', '91-105', '106-120'];
const bucketOf = (m, extra) => (m <= 45 && extra && m === 45 ? '31-45' : m <= 15 ? '0-15' : m <= 30 ? '16-30' : m <= 45 ? '31-45' : m <= 60 ? '46-60' : m <= 75 ? '61-75' : m <= 90 ? '76-90' : m <= 105 ? '91-105' : '106-120');
function buckets(list) {
  const o = Object.fromEntries(BUCKETS.map((b) => [b, { total: 0, pct: 0 }]));
  list.forEach((e) => { o[bucketOf(e.minute, e.extra)].total++; });
  const tot = list.length; BUCKETS.forEach((b) => { o[b].pct = tot ? Math.round((o[b].total / tot) * 1000) / 10 : 0; });
  return o;
}

async function teamSchedule(slug, teamId) {
  try { const j = await get(`${SITE}/${slug}/teams/${teamId}/schedule`, 3600); return j.events || []; } catch { return []; }
}

async function teamProfile(L, t, kickoffTs, fdTeam) {
  const sched = (await teamSchedule(L.espn, t.id))
    .map((ev) => normEvent(ev, L, null)).filter((f) => f.status.finished && f.timestamp < kickoffTs && f.goals.home != null)
    .sort((a, b) => b.timestamp - a.timestamp);
  const isH = (f) => f.home.id === t.id;
  const gf = (f) => (isH(f) ? f.goals.home : f.goals.away), ga = (f) => (isH(f) ? f.goals.away : f.goals.home);
  const recentFx = sched.slice(0, RECENT_N);
  const details = await Promise.all(recentFx.map((f) => summary(f.id, 7 * 86400).catch(() => null)));
  const allEv = [], recent = [], formations = new Map(), playerAgg = new Map();
  recentFx.forEach((f, i) => {
    const s = details[i];
    const bx = (s?.boxscore?.teams || []).map((x) => ({ id: Number(x.team?.id), st: teamStats(x.statistics) }));
    const me = bx.find((x) => x.id === t.id)?.st || {}, op = bx.find((x) => x.id !== t.id)?.st || {};
    const ev = keyEvents(s?.keyEvents); allEv.push(...ev.map((e) => ({ ...e, mine: e.teamId === t.id })));
    const ro = (s?.rosters || []).find((r) => Number(r.team?.id) === t.id);
    if (ro?.formation) formations.set(ro.formation, (formations.get(ro.formation) || 0) + 1);
    for (const p of ro?.roster || []) {
      const id = Number(p.athlete?.id); if (!id) continue;
      const a = playerAgg.get(id) || { id, name: p.athlete?.displayName, pos: p.position?.displayName || p.position?.abbreviation, apps: 0, starts: 0, minutes: 0, goals: 0, assists: 0, shots: 0, shotsOn: 0, yellow: 0, red: 0, foulsCommitted: 0, foulsDrawn: 0, saves: 0, games: [] };
      const off = ev.find((e) => e.type === 'subst' && e.assist?.id === id), on = ev.find((e) => e.type === 'subst' && e.player?.id === id);
      const mins = p.starter ? (off ? off.minute : 90) : on ? Math.max(0, (off ? off.minute : 90) - on.minute) : 0;
      if (mins > 0) { a.apps++; if (p.starter) a.starts++; a.minutes += mins; }
      a.goals += stat(p.stats, 'totalGoals', 'G'); a.assists += stat(p.stats, 'goalAssists', 'A'); a.shots += stat(p.stats, 'totalShots', 'SH', 'SHOT'); a.shotsOn += stat(p.stats, 'shotsOnTarget', 'ST', 'SOG');
      a.yellow += stat(p.stats, 'yellowCards', 'YC'); a.red += stat(p.stats, 'redCards', 'RC'); a.foulsCommitted += stat(p.stats, 'foulsCommitted', 'FC'); a.foulsDrawn += stat(p.stats, 'foulsSuffered', 'FA'); a.saves += stat(p.stats, 'saves', 'SV');
      // partido a partido (para las rachas de los últimos 5 en la ficha del jugador)
      if (mins > 0 && a.games.length < 5) a.games.push({ min: mins, sh: stat(p.stats, 'totalShots', 'SH', 'SHOT'), sot: stat(p.stats, 'shotsOnTarget', 'ST', 'SOG'), g: stat(p.stats, 'totalGoals', 'G'), a: stat(p.stats, 'goalAssists', 'A'), y: stat(p.stats, 'yellowCards', 'YC'), fc: stat(p.stats, 'foulsCommitted', 'FC'), fd: stat(p.stats, 'foulsSuffered', 'FA'), sv: stat(p.stats, 'saves', 'SV') });
      playerAgg.set(id, a);
    }
    recent.push({ fixture: f, isHome: isH(f), gf: gf(f), ga: ga(f), hasStats: !!bx.length,
      corners: me['Corner Kicks'] ?? null, cornersAgainst: op['Corner Kicks'] ?? null, yellow: me['Yellow Cards'] ?? null, red: me['Red Cards'] ?? null, oppYellow: op['Yellow Cards'] ?? null,
      shots: me['Total Shots'] ?? null, shotsOn: me['Shots on Goal'] ?? null, shotsAg: op['Total Shots'] ?? null, shotsOnAg: op['Shots on Goal'] ?? null, possession: me['Ball Possession'] ?? null, fouls: me.Fouls ?? null, foulsDrawn: op.Fouls ?? null, xg: null });
  });
  const home = sched.filter(isH), away = sched.filter((f) => !isH(f));
  const avg = (arr, fn) => (arr.length ? arr.reduce((s, f) => s + fn(f), 0) / arr.length : 0);
  const res = (f) => (gf(f) > ga(f) ? 'W' : gf(f) < ga(f) ? 'L' : 'D');
  const ycRecent = recent.filter((r) => r.yellow != null);
  const season = sched.length ? {
    played: sched.length, playedHome: home.length, playedAway: away.length,
    wins: sched.filter((f) => res(f) === 'W').length, draws: sched.filter((f) => res(f) === 'D').length, loses: sched.filter((f) => res(f) === 'L').length,
    form: sched.slice(0, 5).reverse().map(res).join(''),
    gfAvg: +avg(sched, gf).toFixed(2), gaAvg: +avg(sched, ga).toFixed(2), gfAvgHome: +avg(home, gf).toFixed(2), gaAvgHome: +avg(home, ga).toFixed(2), gfAvgAway: +avg(away, gf).toFixed(2), gaAvgAway: +avg(away, ga).toFixed(2),
    cleanSheets: sched.filter((f) => ga(f) === 0).length, failedToScore: sched.filter((f) => gf(f) === 0).length,
    goalsForMinute: buckets(allEv.filter((e) => e.type === 'Goal' && e.detail !== 'Missed Penalty' && e.mine)),
    goalsAgainstMinute: buckets(allEv.filter((e) => e.type === 'Goal' && e.detail !== 'Missed Penalty' && !e.mine)),
    yellowMinute: buckets(allEv.filter((e) => e.detail === 'Yellow Card' && e.mine)), redMinute: buckets(allEv.filter((e) => e.detail === 'Red Card' && e.mine)),
    yellowAvg: fdTeam?.yellow ?? (ycRecent.length ? ycRecent.reduce((s, r) => s + r.yellow, 0) / ycRecent.length : 0),
    redAvg: fdTeam?.red ?? 0, penalty: { scored: 0, missed: 0 },
    formations: [...formations].map(([formation, played]) => ({ formation, played })).sort((a, b) => b.played - a.played),
    minuteSample: recentFx.length, fd: fdTeam || null,
  } : null;
  // Si football-data tiene medias de toda la temporada, se usan como respaldo de córners
  if (fdTeam?.cornersFor != null && !recent.some((r) => r.corners != null)) recent.forEach((r) => { r.corners = fdTeam.cornersFor; r.cornersAgainst = fdTeam.cornersAgainst; });
  const results = sched.map((f) => ({ date: f.date, isHome: isH(f), opp: isH(f) ? f.away.name : f.home.name, oppLogo: isH(f) ? f.away.logo : f.home.logo, gf: gf(f), ga: ga(f) }));
  return { team: t, season, recent, results, playerAgg };
}

export async function analysis(id) {
  return cache.wrap(`espn:analysis:${id}`, 600, async () => {
    const { fixture: f } = await match(id);
    const L = BY_SLUG.get(splitId(id).slug);
    const [fd, standingsJ, s] = await Promise.all([
      FD.forFixture(L.id, f.home.name, f.away.name, f.date),
      get(`${STAND}/${L.espn}/standings`, 1800).catch(() => null),
      summary(id, 60),
    ]);
    const [hp, ap] = await Promise.all([teamProfile(L, f.home, f.timestamp, fd?.matched ? fd.home : null), teamProfile(L, f.away, f.timestamp, fd?.matched ? fd.away : null)]);
    // H2H: serie de temporada de ESPN + histórico de football-data
    const h2h = [];
    for (const ss of s.seasonseries || []) for (const ev of ss.events || []) {
      const nf = normEvent({ ...ev, competitions: [{ ...ev, competitors: ev.competitors, status: ev.status }] }, L, null);
      if (nf.status.finished && nf.timestamp < f.timestamp) h2h.push(nf);
    }
    for (const x of fd?.h2h || []) {
      if (h2h.some((y) => Math.abs(Date.parse(y.date) - Date.parse(x.date)) < 3 * 86400000)) continue;
      const home = x.homeIsOurHome ? f.home : f.away, away = x.homeIsOurHome ? f.away : f.home;
      h2h.push({ id: `fd_${x.date.slice(0, 10)}`, date: x.date, timestamp: Date.parse(x.date) / 1000, status: { short: 'FT', long: 'Final', elapsed: 90, live: false, finished: true }, league: f.league,
        home: { ...home, winner: x.hg > x.ag ? true : x.hg < x.ag ? false : null }, away: { ...away, winner: x.ag > x.hg ? true : x.ag < x.hg ? false : null }, goals: { home: x.hg, away: x.ag }, halftime: null, extra: { corners: x.corners, cards: x.cards } });
    }
    h2h.sort((a, b) => b.timestamp - a.timestamp);
    const entries = standingsJ?.children?.[0]?.standings?.entries || standingsJ?.standings?.entries || [];
    const sv = (e, n) => Number(e.stats?.find((x) => x.name === n)?.value ?? 0);
    const standings = entries.map((e) => ({ rank: sv(e, 'rank'), team: { id: Number(e.team?.id), name: e.team?.displayName, logo: e.team?.logos?.[0]?.href || null }, points: sv(e, 'points'), played: sv(e, 'gamesPlayed'),
      win: sv(e, 'wins'), draw: sv(e, 'ties'), lose: sv(e, 'losses'), gf: sv(e, 'pointsFor'), ga: sv(e, 'pointsAgainst'), diff: sv(e, 'pointDifferential'), form: null, description: e.note?.description || null }))
      .sort((a, b) => a.rank - b.rank);
    const players = new Map([...hp.playerAgg, ...ap.playerAgg]);
    const book = fd?.book || f.marketOdds || null;
    const fx = await Promise.race([fmExtras(f).catch(() => null), new Promise((r) => setTimeout(() => r(null), 6000))]);
    const fmOf = (p, t) => (fx ? FMX.pickPlayer(t.id === f.home.id ? fx.home : fx.away, p.name, null) : null);
    const squad = (agg, t) => [...agg.values()].filter((p) => p.minutes >= 45).map((p) => { const m = fmOf(p, t); return { id: p.id, fmId: m?.id, name: p.name, photo: photos(m && FMX.img.player(m.id), headshot(p.id)), pos: p.pos, apps: p.apps, starts: p.starts, minutes: p.minutes,
      goals: p.goals, assists: p.assists, shots: p.shots, shotsOn: p.shotsOn, foulsCommitted: p.foulsCommitted, foulsDrawn: p.foulsDrawn, yellow: p.yellow, red: p.red, saves: p.saves || 0, games: p.games || [], teamId: t.id }; });
    return {
      fixtureId: id, home: { team: hp.team, season: hp.season, recent: hp.recent, results: hp.results }, away: { team: ap.team, season: ap.season, recent: ap.recent, results: ap.results },
      h2h: h2h.slice(0, 10), prediction: null, standings, injuries: [], book, squadStats: { home: squad(hp.playerAgg, f.home), away: squad(ap.playerAgg, f.away) },
      sources: { espn: true, footballData: !!fd?.matched, fdNames: fd?.names || null },
      _players: Object.fromEntries([...players].map(([k, v]) => [k, { ...v, team: hp.playerAgg.has(k) ? f.home.name : f.away.name, teamLogo: hp.playerAgg.has(k) ? f.home.logo : f.away.logo }])),
    };
  });
}

/** Ficha de jugador: agregado de los últimos partidos de liga de su equipo (necesita el id del partido). */
export async function player(id, season, fixtureId) {
  if (!fixtureId) throw new Error('Abre la ficha desde un partido para ver sus datos');
  const a = await analysis(fixtureId);
  const p = a._players?.[id];
  if (!p) throw new Error('Sin datos recientes de este jugador en liga');
  return { id: p.id, name: p.name, photo: headshot(p.id), age: null, nationality: '', height: '', weight: '', injured: false,
    competitions: [{ league: `Últimos ${RECENT_N} partidos de liga`, leagueLogo: null, team: p.team, teamLogo: p.teamLogo, position: p.pos, apps: p.apps, minutes: p.minutes, rating: null,
      goals: p.goals, assists: p.assists, shots: p.shots, shotsOn: p.shotsOn, keyPasses: 0, tackles: 0, foulsCommitted: p.foulsCommitted, foulsDrawn: p.foulsDrawn, yellow: p.yellow, red: p.red, penScored: 0 }] };
}

export async function searchLeagues(q) {
  return LEAGUES.filter((l) => `${l.name} ${l.country}`.toLowerCase().includes(String(q).toLowerCase())).map((l) => ({ ...l, type: 'League', logo: null }));
}
