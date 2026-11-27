// Funciones nuevas (árbitros y jugadores) con sus tipos.
// @ts-expect-error módulo JS
import * as fotmob from '../data/fotmob.js';
// @ts-expect-error módulo JS
import * as referee from '../data/referee.js';
import type { RefereeInfo } from '../api';

export type RefRow = { id: string; league: number; date: string; referee: string; home: string; away: string; hg: number; ag: number; yh: number | null; ya: number | null; rh: number | null; ra: number | null; fh: number | null; fa: number | null; ch: number | null; ca: number | null; pens: number | null };
export type RefStats = {
  name: string; id: number | null; country: string; n: number;
  yellow: number | null; red: number | null; fouls: number | null; corners: number | null; pens: number | null; yellowHome: number | null; yellowAway: number | null;
  redMatches: number; homeWins: number; draws: number; awayWins: number;
  over: { line: number; p: number | null }[];
  league: { n: number; yellow: number | null; red: number | null; fouls: number | null; corners: number | null; pens: number | null } | null;
  rows: RefRow[];
};
export type BackfillProgress = { done: number; todo: number; total: number; missing: number };

export const refereeStats = (ref: RefereeInfo, leagueId?: number | null): Promise<RefStats | null> => referee.refereeStats(ref, leagueId);
export const backfillLeague = (leagueId: number, opts?: { max?: number; onProgress?: (p: BackfillProgress) => void }): Promise<{ total: number; missing: number; done: number } | null> => referee.backfillLeague(leagueId, opts);

export type PlayerHit = { id: number; name: string; team: string; teamId: number | null; teamLogo: string | null; photo: string | null };
export type PlayerMatch = { id: number; date: string; league: string; leagueId: number; opp: string; oppId: number; oppLogo: string | null; isHome: boolean; gf: number; ga: number; minutes: number; goals: number; assists: number; yellow: number; red: number; rating: number | null; bench: boolean; played: boolean };
export type PlayerProfile = {
  id: number; name: string; photo: string | null; team: string; teamId: number | null; teamLogo: string | null; position: string; positionShort: string;
  age: number | null; height: string; foot: string; country: string; marketValue: string; shirt: number | string | null; birthDate: string | null; injury: string | null;
  season: { league: string; leagueId: number | null; season: string; goals: number; assists: number; starts: number; apps: number; minutes: number; rating: number | null; yellow: number; red: number };
  recent: PlayerMatch[]; next: { opp: string; home?: boolean; date: string | null; league: string } | null;
};
export const searchPlayers = (q: string): Promise<PlayerHit[]> => fotmob.searchPlayers(q);
export const playerProfile = (id: number): Promise<PlayerProfile> => fotmob.playerProfile(id);
