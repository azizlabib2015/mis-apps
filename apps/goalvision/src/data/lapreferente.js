// Proveedor La Preferente (lapreferente.com): fútbol modesto español (Tercera Federación, divisiones regionales…).
// No tiene API: se leen sus páginas (HTML en windows-1252) a través del Worker (/api/lp) y se interpretan en el navegador.
// Si la web cambia de diseño, este es el único archivo a tocar.
import { cache } from './cache.js';

const BASE = '/api/lp';
const SITE = 'https://www.lapreferente.com';
const LP_BASE_ID = 700000; // id de liga en la app = 700000 + id de competición
export const lpLeagueId = (comp) => LP_BASE_ID + Number(comp);
export const isLpLeague = (id) => Number(id) >= LP_BASE_ID && Number(id) < 900000;
export const lpCompOf = (leagueId) => Number(leagueId) - LP_BASE_ID;
export const SEASON = (() => { const d = new Date(); const y = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1; return { label: `${y}/${y + 1}`, slug: `${y}-${y + 1}`, code: `${y}${y + 1}` }; })();

// ---------- descarga ----------
async function text(path, ttl = 600) {
  return cache.wrap(`lp:${path}`, ttl, async () => {
    const sep = path.includes('?') ? '&' : '?';
    const res = await fetch(`${BASE}/${path}${ttl > 3600 ? `${sep}gvttl=${ttl}` : ''}`);
    if (!res.ok) throw new Error(`La Preferente ${res.status}`);
    const buf = await res.arrayBuffer();
    const ct = res.headers.get('content-type') || '';
    return new TextDecoder(/utf-8/i.test(ct) ? 'utf-8' : 'windows-1252').decode(buf);
  });
}
const doc = async (path, ttl) => new DOMParser().parseFromString(await text(path, ttl), 'text/html');
async function json(path, ttl = 86400) { return JSON.parse(await text(path, ttl)); }

// ---------- utilidades ----------
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const abs = (src) => (!src ? null : /^https?:/.test(src) ? src : `${SITE}/${String(src).replace(/^\//, '')}`);
const leafRows = (d) => [...d.querySelectorAll('tr')].filter((r) => !r.querySelector('table'));
const intOf = (s) => { const n = parseInt(String(s || '').replace(/\./g, ''), 10); return Number.isNaN(n) ? 0 : n; };
export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const teamKey = (s) => norm(s).replace(/\b(cf|cd|fc|ud|sd|ad|rb|rc|club|deportivo|futbol|de|del|la|el|c|f|d|sad)\b/g, ' ').replace(/\s+/g, ' ').trim();
const fromDmy = (s) => { const m = String(s).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], 11)) : null; };
const MONTHS = { enero: 0, febrero: 1, marzo: 2, abril: 3, mayo: 4, junio: 5, julio: 6, agosto: 7, septiembre: 8, setiembre: 8, octubre: 9, noviembre: 10, diciembre: 11 };
const DOW = { L: 1, M: 2, X: 3, J: 4, V: 5, S: 6, D: 0 };
/** Fecha y hora local de Madrid → ISO (aprox. del cambio horario: invierno +1, verano +2) */
function madridIso(y, mo, d, h = 12, mi = 0) {
  const probe = new Date(Date.UTC(y, mo, d, 12));
  const summer = probe > lastSunday(y, 2) && probe < lastSunday(y, 9);
  return new Date(Date.UTC(y, mo, d, h - (summer ? 2 : 1), mi)).toISOString();
}
function lastSunday(y, m) { const d = new Date(Date.UTC(y, m + 1, 0, 12)); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d; }

// ---------- regiones y competiciones ----------
// Cada región tiene su grupo de Tercera Federación; desde su página se obtiene la lista de competiciones de esa región.
export const REGIONS = [
  { id: 'and-occ', name: 'Andalucía (occidental) y Ceuta', group: 10 }, { id: 'and-or', name: 'Andalucía (oriental) y Melilla', group: 9 },
  { id: 'ara', name: 'Aragón', group: 17 }, { id: 'ast', name: 'Asturias', group: 2 }, { id: 'bal', name: 'Baleares', group: 11 }, { id: 'can', name: 'Canarias', group: 12 },
  { id: 'cant', name: 'Cantabria', group: 3 }, { id: 'clm', name: 'Castilla-La Mancha', group: 18 }, { id: 'cyl', name: 'Castilla y León', group: 8 },
  { id: 'cat', name: 'Catalunya', group: 5 }, { id: 'val', name: 'Comunidad Valenciana', group: 6 }, { id: 'eus', name: 'Euskadi', group: 4 }, { id: 'ext', name: 'Extremadura', group: 14 },
  { id: 'gal', name: 'Galicia', group: 1 }, { id: 'rio', name: 'La Rioja', group: 16 }, { id: 'mad', name: 'Madrid', group: 7 }, { id: 'mur', name: 'Murcia', group: 13 }, { id: 'nav', name: 'Navarra', group: 15 },
];
// Ids de Tercera Federación 2026/27 (si cambia la temporada se buscan solos)
const TERCERA_2026 = { 1: 26758, 2: 26764, 3: 26765, 4: 26766, 5: 26785, 6: 26787, 7: 26770, 8: 26786, 9: 26705, 10: 26702, 11: 26789, 12: 26791, 13: 26788, 14: 26759, 15: 26792, 16: 26794, 17: 26795, 18: 26760 };

export async function terceraId(group) {
  if (SEASON.code === '20262027' && TERCERA_2026[group]) return TERCERA_2026[group];
  const r = await searchCompetitions(`Tercera Federación Grupo ${group}`);
  return r.find((c) => c.name === `Tercera Federación Grupo ${group}`)?.compId || null;
}

const NATIONAL = /^(Primera División|Segunda División|Primera Federación|Segunda Federación|Copa del Rey|Copa Federación - Fase Nacional)/i;
const tierOf = (name) => (/Tercera Federaci/i.test(name) ? 5 : /Divisi[oó]n de Honor|Honor/i.test(name) ? 6 : /Preferente/i.test(name) ? 7 : /^Primera/i.test(name) ? 7 : /^Segunda/i.test(name) ? 8 : /^Tercera/i.test(name) ? 9 : /Copa|Supercopa|Trofeo/i.test(name) ? 20 : 10);

/** Competiciones sénior de una región (Tercera Federación + regionales). */
export async function regionCompetitions(regionId) {
  const R = REGIONS.find((r) => r.id === regionId); if (!R) return [];
  const t = await terceraId(R.group);
  const d = await doc(`C${t}-1/x/calendario.html`, 6 * 3600);
  const sel = d.querySelector('select[name=grupo]');
  const out = [];
  for (const o of sel ? [...sel.options] : []) {
    const m = String(o.value).match(/^C(\d+)-/); const name = clean(o.textContent);
    if (!m || NATIONAL.test(name)) continue;
    const g = name.match(/^Tercera Federaci[oó]n Grupo (\d+)$/i);
    if (g && Number(g[1]) !== R.group) continue; // solo el grupo de Tercera de esta región
    out.push({ compId: Number(m[1]), id: lpLeagueId(m[1]), name, tier: tierOf(name), cup: /Copa|Supercopa|Trofeo/i.test(name) });
  }
  return out.sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name, 'es', { numeric: true }));
}

// ---------- buscadores ----------
const decodeName = (s) => clean(String(s || '').replace(/^#\d+\s*-?\s*/, ''));
export async function searchPlayers(q) {
  if (String(q).trim().length < 3) return [];
  const j = await json(`json/buscaJugador.php?q=${encodeURIComponent(q)}`, 86400).catch(() => ({ results: [] }));
  return (j.results || []).slice(0, 10).map((x) => {
    const alias = (String(x.jugador).match(/"([^"]+)"/) || [])[1];
    return { id: `lp_${x.id}`, lpId: Number(x.id), name: alias || clean(String(x.jugador).replace(/".*"/, '')), fullName: clean(String(x.jugador).replace(/".*"/, '')),
      team: clean(String(x.equipo).replace(/\s+(Senior|Juvenil|Cadete|Infantil).*$/i, '')), category: x.competicion || '', photo: abs(x.img)?.replace('-mini', '') + '|' + abs(x.img) };
  });
}
export async function searchTeams(q) {
  if (String(q).trim().length < 3) return [];
  const j = await json(`json/buscaEquipos.php?q=${encodeURIComponent(q)}`, 86400).catch(() => ({ results: [] }));
  return (j.results || []).filter((x) => !x.desaparicion).slice(0, 10).map((x) => ({ id: `lp_${x.id}`, lpId: Number(x.id), name: decodeName(x.nombre).replace(/\s+Senior$/, ''), category: x.categoria || '', place: x.localidad || '', logo: abs(x.escudo) }));
}
export async function searchCompetitions(q) {
  if (String(q).trim().length < 3) return [];
  const j = await json(`json/getCompeticion.php?q=${encodeURIComponent(q)}`, 86400).catch(() => ({ results: [] }));
  return (j.results || []).filter((x) => x.temporada === SEASON.label).slice(0, 10).map((x) => ({ compId: Number(x.id), id: lpLeagueId(x.id), name: clean(x.nombre), category: x.categoria || '', logo: abs(x.img) }));
}

// ---------- competición: calendario, clasificación ----------
function parseStandings(d) {
  const head = leafRows(d).find((r) => /\bPT\b/.test(r.textContent) && /\bPJ\b/.test(r.textContent) && /Equipo/.test(r.textContent));
  if (!head) return [];
  const rows = [...head.closest('table').rows].filter((r) => r !== head && r.querySelector('a[href^="E"]'));
  return rows.map((r) => {
    const a = r.querySelector('a[href^="E"]'); const tid = Number((a.getAttribute('href').match(/^E(\d+)/) || [])[1]);
    const name = clean(r.querySelector('span.size12')?.textContent || a.textContent);
    const nums = [...r.cells].map((c) => clean(c.textContent)).filter((t) => /^[+-]?\d+$/.test(t)).map(Number);
    // nums: [pos, PT, PJ, PG, PE, PP, GF, GC, DG, ...]
    const [pos, pt, pj, pg, pe, pp, gf, gc] = nums;
    const form = [...r.querySelectorAll('[class^="clasifEvolucion"]')].map((x) => (/Gana/.test(x.className) ? 'W' : /Pierde/.test(x.className) ? 'L' : 'D')).join('');
    return { rank: pos, team: { id: tid, name, logo: abs(r.querySelector('img')?.getAttribute('src')) }, points: pt, played: pj, win: pg, draw: pe, lose: pp, gf, ga: gc, diff: gf - gc, form: form || null,
      description: r.cells[0]?.getAttribute('title') || null };
  });
}

function parseJornadas(d) {
  const seen = new Map();
  for (const t of d.querySelectorAll('table')) {
    const h = clean(t.rows[0]?.textContent);
    const m = h.match(/JORNADA\s+(\d+)\s*-\s*(\d{1,2}\/\d{1,2}\/\d{4})/i);
    if (!m || t.querySelector('table') || seen.has(+m[1])) continue;
    const matches = [];
    for (const r of [...t.rows].slice(1)) {
      if (r.cells.length < 3) continue;
      const on = r.getAttribute('onclick') || '';
      const pm = on.match(/P(\d+)C(\d+)/);
      const res = clean(r.cells[1].textContent);
      const sc = res.match(/^(\d+)\s*-\s*(\d+)$/);
      const tm = res.match(/^([LMXJVSD])-(\d{1,2}):(\d{2})/);
      matches.push({ id: pm ? Number(pm[1]) : null, home: { name: clean(r.cells[0].textContent), logo: abs(r.cells[0].querySelector('img')?.getAttribute('src')) },
        away: { name: clean(r.cells[2].textContent), logo: abs(r.cells[2].querySelector('img')?.getAttribute('src')) },
        hg: sc ? +sc[1] : null, ag: sc ? +sc[2] : null, played: !!sc, day: tm?.[1] || null, time: tm ? `${tm[2].padStart(2, '0')}:${tm[3]}` : null, note: !sc && !tm && res !== '-' ? res : null });
    }
    seen.set(+m[1], { n: +m[1], date: fromDmy(m[2]), matches });
  }
  return [...seen.values()].sort((a, b) => a.n - b.n);
}

/** Toda la competición: nombre, jornadas con resultados, clasificación y equipos. */
export async function competition(compId) {
  return cache.wrap(`lp:comp:${compId}`, 600, async () => {
    const d = await doc(`C${compId}-1/x/calendario.html`, 900);
    const name = clean(d.querySelector('select[name=grupo] option[selected]')?.textContent) || clean(d.title).split('|')[0] || `Competición ${compId}`;
    const jornadas = parseJornadas(d);
    const standings = parseStandings(d);
    const teams = new Map(standings.map((s) => [teamKey(s.team.name), s.team]));
    return { compId: Number(compId), id: lpLeagueId(compId), name, jornadas, standings, teams };
  });
}

/** Horas de una jornada (el calendario completo no las trae). */
export async function jornadaTimes(compId, n) {
  const d = await doc(`index.php?comp=${compId}&accion=&jor=${n}`, 900);
  const out = new Map();
  for (const r of d.querySelectorAll('tr[onclick*="window.location=\'P"]')) {
    const pm = (r.getAttribute('onclick') || '').match(/P(\d+)C/); const c = clean(r.cells[1]?.textContent);
    const tm = c.match(/^([LMXJVSD])-(\d{1,2}):(\d{2})/);
    if (pm && tm) out.set(Number(pm[1]), { day: tm[1], time: `${tm[2].padStart(2, '0')}:${tm[3]}` });
  }
  return out;
}

const teamOf = (C, t) => { const s = C.teams.get(teamKey(t.name)); return { id: s?.id || hash(t.name), name: s?.name || t.name, logo: t.logo || s?.logo || null }; };
function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }

function kickoff(j, m) {
  const base = j.date ? new Date(j.date) : new Date();
  if (m.day) { const want = DOW[m.day]; let diff = want - base.getUTCDay(); if (diff > 1) diff -= 7; if (diff < -5) diff += 7; base.setUTCDate(base.getUTCDate() + diff); }
  const [h, mi] = (m.time || '12:00').split(':').map(Number);
  return madridIso(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), h, mi);
}

function toFixture(C, j, m) {
  const date = kickoff(j, m);
  const home = teamOf(C, m.home), away = teamOf(C, m.away);
  const st = m.played ? { short: 'FT', long: 'Final', elapsed: 90, live: false, finished: true } : m.note && /aplaz|susp/i.test(m.note) ? { short: 'PST', long: m.note, elapsed: null, live: false, finished: false } : { short: 'NS', long: '', elapsed: null, live: false, finished: false };
  return { id: `lp_${m.id}_${C.compId}`, date, timestamp: Math.floor(Date.parse(date) / 1000), referee: null, venue: null, status: st,
    league: { id: C.id, name: C.name, country: 'Spain', logo: null, flag: null, round: `Jornada ${j.n}`, season: Number(SEASON.code.slice(0, 4)) },
    home: { ...home, winner: m.played ? (m.hg > m.ag ? true : m.hg < m.ag ? false : null) : null }, away: { ...away, winner: m.played ? (m.ag > m.hg ? true : m.ag < m.hg ? false : null) : null },
    goals: m.played ? { home: m.hg, away: m.ag } : { home: null, away: null }, halftime: null, form: { home: null, away: null }, marketOdds: null, lp: { compId: C.compId, matchId: m.id, jornada: j.n } };
}

/** Partidos de una jornada (con horas). */
export async function jornadaFixtures(compId, n) {
  const C = await competition(compId);
  const j = C.jornadas.find((x) => x.n === n); if (!j) return [];
  const times = await jornadaTimes(compId, n).catch(() => new Map());
  return j.matches.filter((m) => m.id).map((m) => toFixture(C, j, { ...m, ...(m.played ? {} : times.get(m.id) || {}) }));
}

/** Jornada que toca para una fecha (la más cercana). */
export function jornadaFor(C, dateStr) {
  const t = Date.parse(`${dateStr}T12:00:00Z`);
  let best = null;
  for (const j of C.jornadas) { const d = Math.abs(j.date - t); if (!best || d < best.d) best = { j, d }; }
  return best?.j || null;
}

/** Partidos de un día en las competiciones indicadas. */
export async function fixturesByDate(date, compIds) {
  const day = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date(iso));
  const all = await Promise.all(compIds.map(async (c) => {
    try {
      const C = await competition(c);
      const j = jornadaFor(C, date); if (!j || Math.abs(j.date - Date.parse(`${date}T12:00:00Z`)) > 6 * 86400000) return [];
      return (await jornadaFixtures(c, j.n)).filter((f) => day(f.date) === date);
    } catch { return []; }
  }));
  return all.flat();
}

// ---------- partido ----------
const parseLpId = (id) => { const m = String(id).match(/^lp_(\d+)_(\d+)$/); return m ? { mid: Number(m[1]), comp: Number(m[2]) } : null; };

function splitNames(s) { return String(s || '').replace(/\.\s*$/, '').split(/\s*,\s*|\s+y\s+/).map(clean).filter(Boolean); }

/** Texto de la página respetando los saltos de línea (<br>, párrafos, filas…). */
function pageText(d) {
  const html = (d.body?.innerHTML || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d|table)>/gi, '\n').replace(/<\/(td|th)>/gi, ' ');
  return new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body.textContent || '';
}

function parseMatchPage(d) {
  const raw = pageText(d).replace(/\r/g, '');
  const lines = raw.split('\n').map(clean).filter(Boolean);
  const T = lines.join('\n');
  const find = (re) => (T.match(re) || [])[1] || null;
  // cabecera "EQUIPO A 1 - EQUIPO B 0"
  const head = lines.find((l) => /^.+\s\d+\s-\s.+\s\d+$/.test(l) && l === l.toUpperCase()) || null;
  const hm = head?.match(/^(.+?)\s(\d+)\s-\s(.+?)\s(\d+)$/);
  const fecha = find(/Fecha:\s*([^\n]+)/);
  let date = null;
  const fm = fecha?.match(/(\d{1,2})\s+de\s+([a-záéíóú]+)\s+de\s+(\d{4})(?:\s+a\s+las\s+(\d{1,2}):(\d{2}))?/i);
  if (fm) date = madridIso(+fm[3], MONTHS[norm(fm[2])] ?? 0, +fm[1], fm[4] ? +fm[4] : 12, fm[5] ? +fm[5] : 0);
  const estadio = find(/Estadio:\s*([^\n]+)/);
  const arb = find(/Árbitro:\s*([^\n]+)/);
  const am = arb?.match(/^([^,(]+),\s*([^(]+?)\s*(?:\(([^)]+)\))?\.?$/);
  const referee = arb ? { name: am ? clean(`${am[2]} ${am[1]}`) : clean(arb), id: null, country: am?.[3] ? clean(am[3]).replace(/^\w/, (c) => c) : '' } : null;
  // goles: "Goles del X: 1-0, Kevin (15'); ..." (puede haber una línea por equipo o una sola)
  const goals = [];
  for (const g of T.matchAll(/(\d+)\s*-\s*(\d+),\s*([^(;\n]+?)\s*\((\d+)'?\s*(?:,\s*([^)]*))?\)/g)) goals.push({ h: +g[1], a: +g[2], name: clean(g[3]), minute: +g[4], note: g[5] || '' });
  // tarjetas
  const tj = find(/Tarjetas:\s*([^\n]+)/) || '';
  const yh = splitNames((tj.match(/por los locales a ([^.]+?)(?:\s+y por los visitantes|\.|$)/i) || [])[1]);
  const ya = splitNames((tj.match(/por los visitantes a ([^.]+?)(?:\.|$)/i) || [])[1]);
  const exp = (T.match(/Expuls[oó][^\n.]*/gi) || []).join(' ');
  const rh = splitNames((exp.match(/locales? a ([^.]+?)(?:\s+y por|\.|$)/i) || [])[1]);
  const ra = splitNames((exp.match(/visitantes? a ([^.]+?)(?:\.|$)/i) || [])[1]);
  // alineaciones en texto: "Equipo: A, B (C 54'), D y E"
  const lineupLines = lines.filter((l) => /^[^:]{2,60}:\s.+\s+y\s+.+/.test(l) && !/^(Fecha|Estadio|Árbitro|Tarjetas|Goles)/.test(l)).slice(0, 2);
  return { head: hm ? { home: hm[1], hg: +hm[2], away: hm[3], ag: +hm[4] } : null, date, estadio, referee, goals, yh, ya, rh, ra, lineupLines, text: T };
}

function lineupPlayers(d) {
  // Recorre la página en orden: los enlaces de jugador (J…) bajo "TITULARES X", "SUPLENTES", hasta "CUERPO TÉCNICO"
  const out = { home: { xi: [], subs: [] }, away: { xi: [], subs: [] } };
  let side = null, part = null, seen = new Set();
  const walker = d.createTreeWalker(d.body, 1 | 4);
  let node;
  while ((node = walker.nextNode())) {
    if (node.nodeType === 3) {
      const t = clean(node.textContent);
      if (/^TITULARES\s/.test(t)) { side = side == null ? 'home' : 'away'; part = 'xi'; seen = new Set(); }
      else if (/^SUPLENTES$/.test(t) && side) part = 'subs';
      else if (/^CUERPO T[EÉ]CNICO$|^Goleadores del Partido$|^Amonestaciones del Partido$/i.test(t)) part = null;
      continue;
    }
    if (node.tagName === 'A' && side && part) {
      const m = (node.getAttribute('href') || '').match(/J(\d+)/);
      if (!m || seen.has(`${part}${m[1]}`)) continue;
      seen.add(`${part}${m[1]}`);
      const txt = [...node.querySelectorAll('span,b,div')].map((x) => clean(x.textContent)).filter(Boolean);
      const name = txt[0] || clean(node.textContent);
      const row = node.closest('tr,div');
      const num = clean(row?.textContent || '').match(/^\s*(\d{1,2})\b|\b(\d{1,2})\s*$/);
      out[side][part].push({ id: Number(m[1]), name, number: num ? Number(num[1] || num[2]) : null });
    }
  }
  // En "TITULARES" aparecen también los que entraron desde el banquillo: se quitan si están en "SUPLENTES"
  for (const k of ['home', 'away']) { const subIds = new Set(out[k].subs.map((p) => p.id)); out[k].xi = out[k].xi.filter((p) => !subIds.has(p.id)); }
  return out;
}

const playerPhoto = (id) => `${SITE}/imagenes/jugadores/${SEASON.code}/${id}.png|${SITE}/imagenes/jugadores/${SEASON.code}/${id}.jpg`;

export async function match(id) {
  const k = parseLpId(id); if (!k) throw new Error('Partido no válido');
  const C = await competition(k.comp);
  const j = C.jornadas.find((x) => x.matches.some((m) => m.id === k.mid));
  const base = j ? toFixture(C, j, j.matches.find((m) => m.id === k.mid)) : null;
  const d = await doc(`P${k.mid}C${k.comp}-1/x/x`, base?.status.finished ? 86400 : 600);
  const P = parseMatchPage(d);
  const fx = base || { id, date: P.date, timestamp: Math.floor(Date.parse(P.date || Date.now()) / 1000), status: { short: P.head ? 'FT' : 'NS', long: '', elapsed: P.head ? 90 : null, live: false, finished: !!P.head },
    league: { id: C.id, name: C.name, country: 'Spain', logo: null, flag: null, round: '', season: Number(SEASON.code.slice(0, 4)) }, home: { id: hash(P.head?.home), name: P.head?.home, logo: null }, away: { id: hash(P.head?.away), name: P.head?.away, logo: null },
    goals: { home: P.head?.hg ?? null, away: P.head?.ag ?? null }, halftime: null, form: {}, lp: { compId: k.comp, matchId: k.mid } };
  if (P.date) { fx.date = P.date; fx.timestamp = Math.floor(Date.parse(P.date) / 1000); }
  if (P.head && !fx.status.finished) { fx.status = { short: 'FT', long: 'Final', elapsed: 90, live: false, finished: true }; fx.goals = { home: P.head.hg, away: P.head.ag }; }
  if (P.estadio) { const pre = P.estadio.split('(')[0].replace(/\.\s*$/, ''); fx.venue = { name: clean(pre.includes(' - ') ? pre.split(' - ').slice(1).join(' - ') : pre), city: clean((P.estadio.match(/\(([^)]+)\)/) || [])[1] || '') }; } else fx.venue = null;
  fx.referee = P.referee?.name || null; fx.refereeInfo = P.referee;
  const H = fx.home.id, A = fx.away.id;
  const events = [];
  let prev = { h: 0, a: 0 };
  for (const g of P.goals) {
    const team = g.h > prev.h ? H : A; prev = g;
    const own = /propia/i.test(`${g.name} ${g.note}`) || /p\.p/i.test(g.note);
    const name = clean(g.name.replace(/\s*(en propia( meta)?|de penalti)\s*/gi, ' ')) || (own ? 'Gol en propia' : '');
    events.push({ minute: g.minute, extra: null, teamId: team, type: 'Goal', detail: own ? 'Own Goal' : /penal/i.test(`${g.name} ${g.note}`) || /p\.?$/i.test(g.note) ? 'Penalty' : 'Normal Goal', player: { id: 0, name }, assist: null });
  }
  const lu = lineupPlayers(d);
  // minutos de tarjetas: secciones "TARJETAS EQUIPO" → "Min.NN"
  const amon = P.text.slice(Math.max(0, P.text.search(/Amonestaciones del Partido/i)));
  const minOf = (n) => { const i = amon.indexOf(n); const m = i >= 0 ? amon.slice(i, i + 200).match(/Min\.\s*(\d+)/) : null; return m ? +m[1] : 0; };
  const cards = (names, team, red) => names.forEach((raw) => {
    const m = raw.match(/\((?:[^)]*?)(\d+)'?\)/); const n = clean(raw.replace(/\s*\([^)]*\)/g, ''));
    events.push({ minute: m ? +m[1] : minOf(n), extra: null, teamId: team, type: 'Card', detail: red ? 'Red Card' : 'Yellow Card', player: { id: 0, name: n }, assist: null });
  });
  cards(P.yh, H, false); cards(P.ya, A, false); cards(P.rh, H, true); cards(P.ra, A, true);
  // cambios desde la línea de alineación: "Titular (Suplente 54')"
  P.lineupLines.forEach((l, i) => { for (const s of l.matchAll(/([^,(]+?)\s*\(([^)]+?)\s+(\d+)'\)/g)) events.push({ minute: +s[3], extra: null, teamId: i === 0 ? H : A, type: 'subst', detail: 'Substitution', player: { id: 0, name: clean(s[2]) }, assist: { id: 0, name: clean(s[1]).replace(/^y\s+/, '') } }); });
  events.sort((a, b) => a.minute - b.minute);
  const P2 = (p) => ({ id: p.id, lpId: p.id, name: p.name, number: p.number, pos: '', photo: playerPhoto(p.id), grid: null });
  const lineups = [];
  if (lu.home.xi.length) lineups.push({ teamId: H, formation: '', coach: null, startXI: lu.home.xi.map(P2), substitutes: lu.home.subs.map(P2) });
  if (lu.away.xi.length) lineups.push({ teamId: A, formation: '', coach: null, startXI: lu.away.xi.map(P2), substitutes: lu.away.subs.map(P2) });
  const statistics = fx.status.finished ? [{ teamId: H, stats: { 'Yellow Cards': P.yh.length, 'Red Cards': P.rh.length } }, { teamId: A, stats: { 'Yellow Cards': P.ya.length, 'Red Cards': P.ra.length } }] : [];
  if (fx.status.finished && P.referee) reportRef([{ id: `lp_${k.mid}`, league: C.id, date: fx.date, referee: P.referee.name, ref_key: norm(P.referee.name), ref_id: null, home: fx.home.name, away: fx.away.name,
    hg: fx.goals.home, ag: fx.goals.away, yh: P.yh.length, ya: P.ya.length, rh: P.rh.length, ra: P.ra.length, fh: null, fa: null, ch: null, ca: null, pens: events.filter((e) => e.detail === 'Penalty').length }]);
  return { fixture: fx, events, statistics, lineups, players: [] };
}

function reportRef(rows) {
  fetch('/api/ref/add', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rows: rows.filter(Boolean) }) }).catch(() => {});
}

// ---------- análisis (modelo de goles con resultados de la temporada) ----------
const BUCKETS = ['0-15', '16-30', '31-45', '46-60', '61-75', '76-90', '91-105', '106-120'];
const emptyBuckets = () => Object.fromEntries(BUCKETS.map((b) => [b, { total: 0, pct: 0 }]));
const bucketOf = (m) => (m <= 15 ? '0-15' : m <= 30 ? '16-30' : m <= 45 ? '31-45' : m <= 60 ? '46-60' : m <= 75 ? '61-75' : m <= 90 ? '76-90' : '91-105');
function buckets(list) { const o = emptyBuckets(); list.forEach((e) => { o[bucketOf(e.minute)].total++; }); const t = list.length; BUCKETS.forEach((b) => { o[b].pct = t ? Math.round((o[b].total / t) * 1000) / 10 : 0; }); return o; }

export async function analysis(id) {
  return cache.wrap(`lp:analysis:${id}`, 600, async () => {
    const k = parseLpId(id);
    const [{ fixture: f }, C] = await Promise.all([match(id), competition(k.comp)]);
    const all = C.jornadas.flatMap((j) => j.matches.filter((m) => m.id && m.played).map((m) => ({ ...toFixture(C, j, m), _m: m })));
    const prof = async (t) => {
      const mine = all.filter((x) => (x.home.id === t.id || x.away.id === t.id) && x.timestamp < f.timestamp).sort((a, b) => b.timestamp - a.timestamp);
      const isH = (x) => x.home.id === t.id;
      const gf = (x) => (isH(x) ? x.goals.home : x.goals.away), ga = (x) => (isH(x) ? x.goals.away : x.goals.home);
      const recentFx = mine.slice(0, 5);
      const dets = await Promise.all(recentFx.map((x) => match(x.id).catch(() => null)));
      const allEv = [];
      const recent = recentFx.map((x, i) => {
        const m = dets[i]; const ev = m?.events || []; allEv.push(...ev.map((e) => ({ ...e, mine: e.teamId === t.id })));
        const y = ev.filter((e) => e.detail === 'Yellow Card'); const r = ev.filter((e) => e.detail === 'Red Card');
        return { fixture: x, isHome: isH(x), gf: gf(x), ga: ga(x), hasStats: !!m, corners: null, cornersAgainst: null, yellow: m ? y.filter((e) => e.teamId === t.id).length : null, red: m ? r.filter((e) => e.teamId === t.id).length : null,
          oppYellow: m ? y.filter((e) => e.teamId !== t.id).length : null, shots: null, shotsOn: null, possession: null, fouls: null, foulsDrawn: null, xg: null, referee: m?.fixture.referee || null };
      });
      const home = mine.filter(isH), away = mine.filter((x) => !isH(x));
      const avg = (arr, fn) => (arr.length ? arr.reduce((s, x) => s + fn(x), 0) / arr.length : 0);
      const res = (x) => (gf(x) > ga(x) ? 'W' : gf(x) < ga(x) ? 'L' : 'D');
      const yc = recent.filter((r) => r.yellow != null);
      const season = mine.length ? { played: mine.length, playedHome: home.length, playedAway: away.length, wins: mine.filter((x) => res(x) === 'W').length, draws: mine.filter((x) => res(x) === 'D').length, loses: mine.filter((x) => res(x) === 'L').length,
        form: mine.slice(0, 5).reverse().map(res).join(''), gfAvg: +avg(mine, gf).toFixed(2), gaAvg: +avg(mine, ga).toFixed(2), gfAvgHome: +avg(home, gf).toFixed(2), gaAvgHome: +avg(home, ga).toFixed(2), gfAvgAway: +avg(away, gf).toFixed(2), gaAvgAway: +avg(away, ga).toFixed(2),
        cleanSheets: mine.filter((x) => ga(x) === 0).length, failedToScore: mine.filter((x) => gf(x) === 0).length,
        goalsForMinute: buckets(allEv.filter((e) => e.type === 'Goal' && e.mine)), goalsAgainstMinute: buckets(allEv.filter((e) => e.type === 'Goal' && !e.mine)),
        yellowMinute: buckets(allEv.filter((e) => e.detail === 'Yellow Card' && e.mine)), redMinute: buckets(allEv.filter((e) => e.detail === 'Red Card' && e.mine)),
        yellowAvg: yc.length ? yc.reduce((s, r) => s + r.yellow, 0) / yc.length : 0, redAvg: 0, penalty: { scored: 0, missed: 0 }, formations: [], minuteSample: recentFx.length, fd: null } : null;
      const results = mine.map((x) => ({ date: x.date, isHome: isH(x), opp: isH(x) ? x.away.name : x.home.name, oppLogo: isH(x) ? x.away.logo : x.home.logo, gf: gf(x), ga: ga(x) }));
      return { team: t, season, recent, results };
    };
    const [hp, ap] = await Promise.all([prof(f.home), prof(f.away)]);
    const h2h = all.filter((x) => x.timestamp < f.timestamp && ((x.home.id === f.home.id && x.away.id === f.away.id) || (x.home.id === f.away.id && x.away.id === f.home.id)));
    const sq = await Promise.all([f.home, f.away].map((t) => teamSquad(t.id, k.comp).catch(() => [])));
    const squad = (list, t) => list.filter((p) => p.minutes >= 45).map((p) => ({ id: p.id, lpId: p.id, name: p.name, photo: p.photo, pos: p.pos, apps: p.apps, starts: p.starts, minutes: p.minutes, goals: p.goals, assists: 0, shots: 0, shotsOn: 0, foulsCommitted: 0, foulsDrawn: 0, yellow: p.yellow, red: p.red, teamId: t.id }));
    return { fixtureId: id, home: hp, away: ap, h2h, prediction: null, standings: C.standings, injuries: [], book: null, squadStats: { home: squad(sq[0], f.home), away: squad(sq[1], f.away) }, sources: { lapreferente: true } };
  });
}

// ---------- equipo ----------
/** Plantilla de un equipo con sus estadísticas de la temporada. */
export async function teamSquad(teamId, compId) {
  const d = await doc(`E${teamId}C${compId || 0}-1/x`, 3600);
  return parseSquad(d);
}
function parseSquad(d) {
  const out = [];
  for (const r of leafRows(d)) {
    const a = r.querySelector('a[href^="J"]'); if (!a || r.cells.length < 10) continue;
    const id = Number((a.getAttribute('href').match(/^J(\d+)/) || [])[1]);
    const spans = [...a.querySelectorAll('span')].map((s) => clean(s.textContent));
    const cells = [...r.cells].map((c) => clean(c.textContent));
    const nums = cells.slice(-7).map(intOf); // PC PJ PT Min Goles TA TR
    if (out.some((p) => p.id === id)) continue;
    out.push({ id, name: spans[0] || clean(a.textContent), fullName: spans[1] || '', number: intOf(clean(r.querySelector('#plantillaDorsal')?.textContent)) || null, pos: cells[3] || '', age: intOf(cells[5]) || null,
      called: nums[0], apps: nums[1], starts: nums[2], minutes: nums[3], goals: nums[4], yellow: nums[5], red: nums[6], photo: abs(r.querySelector('img')?.getAttribute('src'))?.replace('-mini', '') + '|' + abs(r.querySelector('img')?.getAttribute('src')) });
  }
  return out;
}

/** Ficha de equipo: datos, plantilla y partidos de la competición. */
export async function team(teamId, compId) {
  const d = await doc(`E${teamId}C${compId || 0}-1/x`, 3600);
  const name = clean(d.querySelector('p[style*="Paytone"]')?.textContent) || clean(d.title).split('|')[0];
  const sub = clean(d.querySelector('p.v10whiteb')?.textContent);
  const logo = abs([...d.querySelectorAll('img')].find((i) => /imagenes\/escudos\/escudo-/.test(i.getAttribute('src') || '') && !/thumbs/.test(i.getAttribute('src')))?.getAttribute('src'));
  const squad = parseSquad(d);
  // competición actual: la del selector de la página si no se indicó
  let cid = Number(compId) || null;
  if (!cid) cid = Number((d.querySelector('input[id^="chkCompeticion"]')?.id || '').replace('chkCompeticion', '')) || null; // competición activa del equipo
  if (!cid) { // "COMPETICIONES ACTIVAS 2026/2027 · Tercera Federación Grupo 10 Senior" → se busca su id
    const t = pageText(d).split('\n').map(clean).filter(Boolean);
    const i = t.findIndex((x) => /^COMPETICIONES ACTIVAS/i.test(x));
    const nm = i >= 0 ? t.slice(i + 1, i + 3).find((x) => /\w/.test(x) && !/^Jugador/.test(x))?.replace(/\s+(Senior|Juvenil|Cadete).*$/i, '') : null;
    if (nm) cid = (await searchCompetitions(nm)).find((c) => c.name === nm)?.compId || null;
  }
  let matches = [], standings = [], compName = '';
  if (cid) {
    const C = await competition(cid);
    compName = C.name; standings = C.standings;
    const key = teamKey(name);
    const me = C.standings.find((s) => s.team.id === Number(teamId))?.team;
    for (const j of C.jornadas) for (const m of j.matches) {
      const f = toFixture(C, j, m);
      if (f.home.id === Number(teamId) || f.away.id === Number(teamId) || (!me && (teamKey(m.home.name) === key || teamKey(m.away.name) === key))) matches.push(f);
    }
  }
  return { id: `lp_${teamId}`, lpId: Number(teamId), compId: cid, name, place: sub, logo, league: compName, leagueId: cid ? lpLeagueId(cid) : null, squad, matches, standings };
}

// ---------- jugador ----------
export async function player(lpId) {
  const d = await doc(`J${lpId}C0/x/x.html`, 3600);
  const info = {};
  for (const li of d.querySelectorAll('li')) { const t = clean(li.textContent); const m = t.match(/^([A-ZÁÉÍÓÚÑ ]{3,}):\s*(.*)$/); if (m) info[m[1].trim()] = m[2].trim(); }
  const box = [...d.querySelectorAll('td')].filter((td) => /LUGAR DE NACIMIENTO/.test(td.textContent)).sort((a, b) => a.textContent.length - b.textContent.length)[0];
  const spans = box ? [...(box.querySelector('div') || box).querySelectorAll('span')].map((s) => clean(s.textContent)).filter(Boolean) : [];
  const imgs = [...d.querySelectorAll('img')].map((i) => i.getAttribute('src') || '').filter((s) => new RegExp(`imagenes/jugadores/\\d+/${lpId}\\.`).test(s));
  // trayectoria
  const head = leafRows(d).find((r) => /Temporada/.test(r.textContent) && /MIN/.test(r.textContent) && /GOL/.test(r.textContent));
  const career = [];
  if (head) {
    let season = '', age = '';
    for (const r of [...head.closest('table').rows].slice(head.rowIndex + 1)) {
      const cells = [...r.cells];
      if (cells.length < 12) continue;
      let i = 0;
      const first = clean(cells[0].textContent);
      if (/^\d{4}\/\d{4}/.test(first)) { season = first.slice(0, 9); age = (first.slice(9).match(/(\d{1,2})\s*Años/) || [])[1] || ''; i = 1; }
      const c = cells.slice(i).map((x) => clean(x.textContent));
      const ps = [...cells[i + 2].querySelectorAll('p')].map((p) => clean(p.textContent));
      const teamId = Number(((cells[i].querySelector('img')?.getAttribute('onclick') || '').match(/IDequipo=(\d+)/) || [])[1]) || null;
      const [pc, pj, pt, min, gol, ta, tr, g, e, p] = c.slice(4, 14).map(intOf);
      career.push({ season, age: Number(age) || null, team: (ps[0] || c[2]).replace(/\s+Senior$/, ''), teamId, teamLogo: abs(cells[i].querySelector('img')?.getAttribute('src')), comp: ps[1] || '', rank: c[1] || '',
        role: cells[i + 3]?.querySelector('img')?.getAttribute('title') || '', called: pc, apps: pj, starts: pt, minutes: min, goals: gol, yellow: ta, red: tr, won: g, drawn: e, lost: p });
    }
  }
  // partidos de esta temporada
  const recent = [];
  for (const r of d.querySelectorAll('tr.plantillas[onclick*="P"]')) {
    const c = [...r.cells].map((x) => clean(x.textContent));
    const sc = c[1].match(/^(.*?)\s(\d+)\s-\s(.*?)\s(\d+)$/);
    const pm = (r.getAttribute('onclick') || '').match(/P(\d+)/);
    recent.push({ id: pm ? Number(pm[1]) : null, date: fromDmy(r.cells[0].getAttribute('title') || '')?.toISOString() || null, league: c[0], match: c[1], home: sc?.[1] || '', away: sc?.[3] || '', hg: sc ? +sc[2] : null, ag: sc ? +sc[4] : null,
      starter: /^s[ií]$/i.test(c[2]), minutes: intOf(c[3]), goals: intOf(c[4]), yellow: intOf(c[5]), red: intOf(c[6]) });
  }
  const cur = career.find((x) => x.season === SEASON.label) || career[0];
  return {
    id: `lp_${lpId}`, lpId: Number(lpId), source: 'lp', name: spans[0] ? spans[0].toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase()) : `Jugador ${lpId}`,
    fullName: spans[1] || '', photo: [...new Set(imgs.map(abs).sort((a, b) => b.localeCompare(a)))].filter((s) => !/-mini/.test(s)).concat(imgs.map(abs).filter((s) => /-mini/.test(s))).join('|') || null,
    club: info['CLUB AL QUE PERTENECE'] || cur?.team || '', team: cur?.team || '', teamId: cur?.teamId || null, teamLogo: cur?.teamLogo || null, league: cur?.comp || '',
    position: info['POSICIÓN ESPECÍFICA'] || info['POSICIÓN'] || '', birthPlace: info['LUGAR DE NACIMIENTO'] || '', birthDate: info['FECHA DE NACIMIENTO'] || '', age: intOf(info.EDAD) || cur?.age || null,
    from: info['EQUIPO DE PROCEDENCIA'] || '', notes: info['OTRAS OBSERVACIONES'] || '', career, recent,
  };
}

// ---------- árbitros: relleno de la competición ----------
export async function backfillReferees(compId, { max = 40, onProgress } = {}) {
  const C = await competition(compId);
  const ids = C.jornadas.flatMap((j) => j.matches.filter((m) => m.played && m.id).map((m) => `lp_${m.id}`));
  const r = await fetch('/api/ref/missing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ league: C.id, ids }) }).then((x) => x.json()).catch(() => ({ missing: [] }));
  const todo = (r.missing || []).slice(-max).reverse();
  let done = 0; let i = 0;
  const worker = async () => { while (i < todo.length) { const mid = todo[i++].slice(3); await match(`lp_${mid}_${compId}`).catch(() => null); done++; onProgress?.({ done, todo: todo.length, total: ids.length, missing: (r.missing || []).length }); } };
  await Promise.all([worker(), worker(), worker()]);
  return { total: ids.length, missing: (r.missing || []).length - done, done };
}
