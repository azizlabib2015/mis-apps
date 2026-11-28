// GoalVision en Cloudflare: la lógica de datos corre en el navegador y pide todo al Worker (/api/espn, /api/fd, /api/fm).
// Partidos con id "fm_…" vienen de FotMob; el resto, de ESPN.
// @ts-expect-error módulo JS
import * as espn from './data/espn.js';
// @ts-expect-error módulo JS
import * as fotmob from './data/fotmob.js';
// @ts-expect-error módulo JS
import * as lp from './data/lapreferente.js';
// @ts-expect-error módulo JS
import { LEAGUES, LEAGUE_ORDER } from './data/leagues.js';

import { favSnapshot } from './lib/favs';

const isFm = (id: string | number) => String(id).startsWith('fm_');
const isLp = (id: string | number) => String(id).startsWith('lp_');
const lpComps = () => favSnapshot().comps.filter((c) => lp.isLpLeague(c.id));

export const STATIC = true;
export const staticApi = {
  meta: async () => ({ mode: 'espn', leagues: [...LEAGUES, ...lpComps().map((c) => ({ ...c, tier: 3, src: 'lp' }))], quota: null, account: null, options: null, timezone: 'Europe/Madrid', static: true }),
  fixtures: async (date: string) => {
    const [a, b, c] = await Promise.all([espn.fixturesByDate(date).catch(() => []), fotmob.fixturesByDate(date).catch(() => []),
      lp.fixturesByDate(date, lpComps().map((x) => lp.lpCompOf(x.id))).catch(() => [])]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return [...a, ...b, ...c].sort((x: any, y: any) => (LEAGUE_ORDER.get(x.league.id) ?? 999) - (LEAGUE_ORDER.get(y.league.id) ?? 999) || x.timestamp - y.timestamp);
  },
  match: (id: string | number) => (isFm(id) ? fotmob.match(id) : isLp(id) ? lp.match(id) : espn.match(id)),
  analysis: async (id: string | number) => { const { _players, ...a } = await (isFm(id) ? fotmob.analysis(id) : isLp(id) ? lp.analysis(id) : espn.analysis(id)); void _players; return a; },
  player: (id: number, season?: number, fixture?: string | number, fmId?: number) => (fmId ? fotmob.player(fmId) : fixture != null && isFm(fixture) ? fotmob.player(id) : fixture != null && isLp(fixture) ? lpSeason(id) : espn.player(id, season, fixture)),
};


/** Jugador de La Preferente en el formato del modal de jugador. */
async function lpSeason(id: number) {
  const p = await lp.player(id);
  const c = p.career.find((x: { season: string }) => x.season === lp.SEASON.label) || p.career[0] || {};
  return { id: p.lpId, lpId: p.lpId, name: p.name, photo: p.photo, age: p.age, nationality: '', height: '', weight: '', injured: false,
    competitions: [{ league: c.comp || '', leagueLogo: null, team: c.team || p.team, teamLogo: c.teamLogo || null, position: p.position, apps: c.apps ?? 0, minutes: c.minutes ?? 0, rating: null,
      goals: c.goals ?? 0, assists: 0, shots: 0, shotsOn: 0, keyPasses: 0, tackles: 0, foulsCommitted: 0, foulsDrawn: 0, yellow: c.yellow ?? 0, red: c.red ?? 0, penScored: 0 }] };
}
