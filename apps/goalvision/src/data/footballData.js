// football-data.co.uk: CSV gratuitos con resultados, córners, tarjetas, tiros y cuotas de Bet365.
// Se usa para enriquecer los datos de ESPN: medias de córners/tarjetas, H2H histórico y cuotas Bet365.
import { cache } from './cache.js';
import { BY_ID } from './leagues.js';

const BASE = typeof window !== 'undefined' ? '/api/fd' : 'https://www.football-data.co.uk';
const UA = { 'User-Agent': 'Mozilla/5.0 GoalVision' };

function parseCsv(txt) {
  const lines = txt.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const head = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((l) => {
    const c = l.split(',');
    const o = {}; head.forEach((h, i) => { if (h) o[h] = (c[i] ?? '').trim(); });
    return o;
  }).filter((r) => (r.HomeTeam || r.Home) && (r.AwayTeam || r.Away));
}

async function csv(url, ttl) {
  return cache.wrap(`fd:${url}`, ttl, async () => {
    const res = await fetch(url, typeof window !== 'undefined' ? undefined : { headers: UA });
    if (!res.ok) throw new Error(`football-data ${res.status}`);
    return parseCsv(await res.text());
  });
}

const num = (v) => (v === undefined || v === '' ? null : Number(v));
const parseDate = (d) => {
  const [dd, mm, yy] = String(d).split('/');
  if (!yy) return null;
  const y = yy.length === 2 ? 2000 + Number(yy) : Number(yy);
  return new Date(Date.UTC(y, Number(mm) - 1, Number(dd), 12));
};

// ---------- emparejar nombres de equipos ESPN ↔ football-data ----------
const ALIAS = {
  'manchester united': 'man united', 'manchester city': 'man city', 'athletic club': 'ath bilbao', 'atletico madrid': 'ath madrid',
  'real sociedad': 'sociedad', 'real betis': 'betis', 'rayo vallecano': 'vallecano', 'celta vigo': 'celta', 'espanyol': 'espanol',
  'deportivo alaves': 'alaves', 'alaves': 'alaves', 'nottingham forest': "nott'm forest", 'wolverhampton wanderers': 'wolves', 'tottenham hotspur': 'tottenham',
  'newcastle united': 'newcastle', 'west ham united': 'west ham', 'brighton & hove albion': 'brighton', 'leeds united': 'leeds', 'afc bournemouth': 'bournemouth',
  'bayern munich': 'bayern munich', 'borussia dortmund': 'dortmund', 'bayer leverkusen': 'leverkusen', 'borussia monchengladbach': "m'gladbach",
  'eintracht frankfurt': 'ein frankfurt', 'vfb stuttgart': 'stuttgart', 'tsg hoffenheim': 'hoffenheim', '1. fc union berlin': 'union berlin', 'fc cologne': 'fc koln',
  'paris saint-germain': 'paris sg', 'internazionale': 'inter', 'ac milan': 'milan', 'as roma': 'roma', 'hellas verona': 'verona', 'olympique lyonnais': 'lyon', 'olympique de marseille': 'marseille',
  'as monaco': 'monaco', 'stade rennais': 'rennes', 'psv eindhoven': 'psv eindhoven', 'sporting cp': 'sp lisbon', 'fc porto': 'porto', 'sl benfica': 'benfica',
};
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/\b(fc|cf|afc|sc|cd|ud|rcd|sd|ac|ss|as|club|de|the|calcio|1\.)\b/g, ' ').replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
const bigrams = (s) => { const b = new Map(); const t = s.replace(/ /g, ''); for (let i = 0; i < t.length - 1; i++) { const g = t.slice(i, i + 2); b.set(g, (b.get(g) || 0) + 1); } return b; };
function dice(a, b) {
  const A = bigrams(a), B = bigrams(b); let inter = 0, n = 0;
  for (const [g, c] of A) { inter += Math.min(c, B.get(g) || 0); n += c; }
  for (const c of B.values()) n += c;
  return n ? (2 * inter) / n : 0;
}
export function matchTeam(espnName, fdNames) {
  const raw = String(espnName).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const alias = ALIAS[raw];
  if (alias) { const hit = fdNames.find((n) => n.toLowerCase() === alias); if (hit) return hit; }
  const target = norm(espnName);
  let best = null, score = 0;
  for (const n of fdNames) {
    const nn = norm(n);
    let s = dice(target, nn);
    if (nn && (target.includes(nn) || nn.includes(target))) s += 0.35;
    if (target.split(' ')[0] === nn.split(' ')[0]) s += 0.1;
    if (s > score) { score = s; best = n; }
  }
  return score >= 0.5 ? best : null;
}

// ---------- carga de temporadas ----------
function seasonCodes(date = new Date(), back = 0) {
  const y = date.getUTCFullYear() - (date.getUTCMonth() < 6 ? 1 : 0) - back;
  return `${String(y).slice(2)}${String(y + 1).slice(2)}`;
}
const homeOf = (r) => r.HomeTeam || r.Home;
const awayOf = (r) => r.AwayTeam || r.Away;

async function leagueRows(code, seasonsBack = 0) {
  if (code.startsWith('new:')) { // ligas "extra": un archivo con todas las temporadas, sin córners/tarjetas
    return csv(`${BASE}/new/${code.slice(4)}.csv`, 6 * 3600);
  }
  const out = [];
  for (let b = 0; b <= seasonsBack; b++) {
    try { out.push(...(await csv(`${BASE}/mmz4281/${seasonCodes(new Date(), b)}/${code}.csv`, b === 0 ? 3 * 3600 : 7 * 86400))); } catch { /* temporada no disponible */ }
  }
  return out;
}

function teamSeason(rows, team) {
  const mine = rows.filter((r) => homeOf(r) === team || awayOf(r) === team);
  const pick = (r, h, a) => (homeOf(r) === team ? num(r[h]) : num(r[a]));
  const opp = (r, h, a) => (homeOf(r) === team ? num(r[a]) : num(r[h]));
  const avgOf = (f) => { const v = mine.map(f).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  return {
    n: mine.length,
    cornersFor: avgOf((r) => pick(r, 'HC', 'AC')), cornersAgainst: avgOf((r) => opp(r, 'HC', 'AC')),
    yellow: avgOf((r) => pick(r, 'HY', 'AY')), red: avgOf((r) => pick(r, 'HR', 'AR')), oppYellow: avgOf((r) => opp(r, 'HY', 'AY')),
    shots: avgOf((r) => pick(r, 'HS', 'AS')), shotsOn: avgOf((r) => pick(r, 'HST', 'AST')), fouls: avgOf((r) => pick(r, 'HF', 'AF')), foulsAgainst: avgOf((r) => opp(r, 'HF', 'AF')),
    cardsTotalAvg: avgOf((r) => (num(r.HY) ?? 0) + (num(r.AY) ?? 0) + (num(r.HR) ?? 0) + (num(r.AR) ?? 0)),
    cornersTotalAvg: avgOf((r) => (num(r.HC) ?? 0) + (num(r.AC) ?? 0)),
  };
}

function oddsFromRow(r) {
  const o = {};
  const set = (k, ...cols) => { for (const c of cols) { const v = num(r[c]); if (v && v > 1) { o[k] = v; return; } } };
  set('1', 'B365H', 'B365CH', 'AvgH', 'AvgCH', 'PSCH'); set('X', 'B365D', 'B365CD', 'AvgD', 'AvgCD', 'PSCD'); set('2', 'B365A', 'B365CA', 'AvgA', 'AvgCA', 'PSCA');
  set('o2.5', 'B365>2.5', 'B365C>2.5', 'Avg>2.5'); set('u2.5', 'B365<2.5', 'B365C<2.5', 'Avg<2.5');
  const bk = r.B365H || r.B365CH ? 'Bet365' : 'media del mercado';
  return Object.keys(o).length ? { source: bk, odds: o, ah: num(r.AHh) != null ? { line: num(r.AHh), home: num(r.B365AHH), away: num(r.B365AHA) } : null } : null;
}

/** Datos de football-data para un partido concreto (todo opcional: si algo falla devuelve null). */
export async function forFixture(leagueId, homeName, awayName, dateIso) {
  const L = BY_ID.get(leagueId);
  if (!L?.fd) return null;
  try {
    const rows = await leagueRows(L.fd, L.fd.startsWith('new:') ? 0 : 4);
    if (!rows.length) return null;
    const names = [...new Set(rows.flatMap((r) => [homeOf(r), awayOf(r)]))];
    const h = matchTeam(homeName, names), a = matchTeam(awayName, names);
    if (!h || !a) return { matched: false };
    const curCode = seasonCodes();
    const current = L.fd.startsWith('new:') ? rows.filter((r) => String(r.Season || '').includes(String(new Date().getUTCFullYear()))) : await leagueRows(L.fd, 0);
    const date = new Date(dateIso);
    // H2H histórico (5 temporadas)
    const h2h = rows.filter((r) => (homeOf(r) === h && awayOf(r) === a) || (homeOf(r) === a && awayOf(r) === h))
      .map((r) => ({ date: parseDate(r.Date), r })).filter((x) => x.date && x.date < date).sort((x, y) => y.date - x.date).slice(0, 10)
      .map(({ date: d, r }) => {
        const hg = num(r.FTHG ?? r.HG), ag = num(r.FTAG ?? r.AG); const homeIsH = homeOf(r) === h;
        return { date: d.toISOString(), homeIsOurHome: homeIsH, hg, ag, corners: num(r.HC) != null ? num(r.HC) + num(r.AC) : null, cards: num(r.HY) != null ? num(r.HY) + num(r.AY) + (num(r.HR) || 0) + (num(r.AR) || 0) : null };
      });
    // Cuotas: próximo partido (fixtures.csv) o el propio partido si ya está en el CSV de la temporada
    let book = null;
    try {
      const fx = await csv(`${BASE}/${L.fd.startsWith('new:') ? 'new_league_fixtures' : 'fixtures'}.csv`, 1800);
      const names2 = [...new Set(fx.map(homeOf).concat(fx.map(awayOf)))];
      const fh = matchTeam(homeName, names2), fa = matchTeam(awayName, names2);
      const row = fx.find((r) => homeOf(r) === fh && awayOf(r) === fa);
      if (row) book = oddsFromRow(row);
    } catch { /* sin fixtures */ }
    if (!book) {
      const row = current.find((r) => homeOf(r) === h && awayOf(r) === a && Math.abs((parseDate(r.Date)?.getTime() || 0) - date.getTime()) < 3 * 86400000);
      if (row) book = oddsFromRow(row);
    }
    return { matched: true, season: curCode, names: { home: h, away: a }, home: teamSeason(current, h), away: teamSeason(current, a), h2h, book };
  } catch (e) {
    console.warn('[football-data]', e.message);
    return null;
  }
}
