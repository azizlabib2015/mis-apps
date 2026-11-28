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

const isFm = (id: string | number) => String(id).startsWith('fm_');

export const STATIC = true;
export const staticApi = {
  meta: async () => ({ mode: 'espn', leagues: LEAGUES, quota: null, account: null, options: null, timezone: 'Europe/Madrid', static: true }),
  fixtures: async (date: string) => {
    const [a, b] = await Promise.all([espn.fixturesByDate(date).catch(() => []), fotmob.fixturesByDate(date).catch(() => [])]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return [...a, ...b].sort((x: any, y: any) => (LEAGUE_ORDER.get(x.league.id) ?? 999) - (LEAGUE_ORDER.get(y.league.id) ?? 999) || x.timestamp - y.timestamp);
  },
  match: (id: string | number) => (isFm(id) ? fotmob.match(id) : espn.match(id)),
  analysis: async (id: string | number) => { const { _players, ...a } = await (isFm(id) ? fotmob.analysis(id) : espn.analysis(id)); void _players; return a; },
  player: (id: number, season?: number, fixture?: string | number, fmId?: number) => (fmId ? fotmob.player(fmId) : fixture != null && isFm(fixture) ? fotmob.player(id) : espn.player(id, season, fixture)),
};

// Acceso para depurar desde la consola del navegador
(globalThis as unknown as { __gv: unknown }).__gv = { lp, fotmob, espn };
