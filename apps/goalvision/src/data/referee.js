// Estadísticas de árbitros. Los partidos se guardan en D1 (tabla ref_matches) a partir de los datos de FotMob:
// cada vez que alguien abre un partido se aprovechan los partidos que ya se descargan para el análisis,
// y además se puede "rellenar" la liga entera poco a poco (backfill) desde el navegador.
import { details, leagueData, finishedLeagueMatchIds, refRow, normName } from './fotmob.js';
const running = new Map();

const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
const avg = (xs) => { const v = xs.filter((x) => typeof x === 'number'); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const LINES = [2.5, 3.5, 4.5, 5.5, 6.5];

/** Resumen de un árbitro: medias, % de partidos por encima de cada línea y lista de partidos. */
export async function refereeStats(ref, leagueId) {
  if (!ref?.id && !ref?.name) return null;
  const q = ref.id ? `id=${ref.id}` : `key=${encodeURIComponent(normName(ref.name))}`;
  const [{ rows = [] } = {}, lg] = await Promise.all([
    fetch(`/api/ref/stats?${q}`).then((r) => r.json()).catch(() => ({ rows: [] })),
    leagueId ? fetch(`/api/ref/league?l=${leagueId}`).then((r) => r.json()).catch(() => null) : null,
  ]);
  const yel = rows.map((r) => (r.yh ?? 0) + (r.ya ?? 0));
  const n = rows.length;
  const pctOver = (vals, line) => { const v = vals.filter((x) => x != null); return v.length ? v.filter((x) => x > line).length / v.length : null; };
  const fouls = rows.map((r) => (r.fh != null && r.fa != null ? r.fh + r.fa : null));
  return {
    name: ref.name, id: ref.id || null, country: ref.country || '', n,
    yellow: avg(yel), red: avg(rows.map((r) => (r.rh ?? 0) + (r.ra ?? 0))), fouls: avg(fouls), corners: avg(rows.map((r) => (r.ch != null && r.ca != null ? r.ch + r.ca : null))),
    pens: avg(rows.map((r) => r.pens)), yellowHome: avg(rows.map((r) => r.yh)), yellowAway: avg(rows.map((r) => r.ya)),
    redMatches: rows.filter((r) => (r.rh ?? 0) + (r.ra ?? 0) > 0).length,
    homeWins: rows.filter((r) => r.hg > r.ag).length, draws: rows.filter((r) => r.hg === r.ag).length, awayWins: rows.filter((r) => r.hg < r.ag).length,
    over: LINES.map((line) => ({ line, p: pctOver(yel, line) })),
    league: lg && lg.n ? { n: lg.n, yellow: lg.y, red: lg.r, fouls: lg.f, corners: lg.c, pens: lg.p } : null,
    rows,
  };
}

/** Descarga y guarda en D1 partidos de la liga que aún no están (los más recientes primero). */
export async function backfillLeague(fmLeagueId, { max = 30, onProgress } = {}) {
  if (!fmLeagueId) return null;
  if (running.has(fmLeagueId)) return running.get(fmLeagueId); // no lanzar dos veces la misma liga a la vez
  const job = (async () => {
    const lg = await leagueData(fmLeagueId);
    const ids = finishedLeagueMatchIds(lg).map(String);
    if (!ids.length) return { total: 0, missing: 0, done: 0 };
    const { missing = [] } = await post('/api/ref/missing', { league: fmLeagueId, ids }).catch(() => ({ missing: [] }));
    const todo = missing.slice(0, max);
    let done = 0; const rows = [];
    const flush = async () => { if (rows.length) await post('/api/ref/add', { rows: rows.splice(0, rows.length) }).catch(() => {}); };
    let i = 0;
    const worker = async () => {
      while (i < todo.length) {
        const id = todo[i++];
        try { const r = refRow(await details(id, 7 * 86400, { noCache: true })); if (r) rows.push({ ...r, league: fmLeagueId }); } catch { /* partido sin datos */ }
        done++; onProgress?.({ done, todo: todo.length, total: ids.length, missing: missing.length });
        if (rows.length >= 20) await flush();
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    await flush();
    return { total: ids.length, missing: missing.length - done, done };
  })().finally(() => running.delete(fmLeagueId));
  running.set(fmLeagueId, job);
  return job;
}
