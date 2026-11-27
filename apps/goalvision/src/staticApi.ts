// GoalVision en Cloudflare: la lógica de datos corre en el navegador y pide todo al Worker (/api/espn, /api/fd).
// @ts-expect-error módulo JS
import * as espn from './data/espn.js';
// @ts-expect-error módulo JS
import { LEAGUES } from './data/leagues.js';
export const STATIC = true;
export const staticApi = {
  meta: async () => ({ mode: 'espn', leagues: LEAGUES, quota: null, account: null, options: null, timezone: 'Europe/Madrid', static: true }),
  fixtures: (date: string) => espn.fixturesByDate(date),
  match: (id: string | number) => espn.match(id),
  analysis: async (id: string | number) => { const { _players, ...a } = await espn.analysis(id); void _players; return a; },
  player: (id: number, season?: number, fixture?: string | number) => espn.player(id, season, fixture),
};
