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

// ---------- La Preferente, equipos, búsqueda unificada ----------
// @ts-expect-error módulo JS
import * as lp from '../data/lapreferente.js';
import { api, type Fixture, type StandingRow } from '../api';
// @ts-expect-error módulo JS
import { LEAGUES } from '../data/leagues.js';

export const SEASON: { label: string; slug: string; code: string } = lp.SEASON;
export const isLpLeague = (id: number): boolean => lp.isLpLeague(id);
export const lpLeagueId = (comp: number): number => lp.lpLeagueId(comp);
export const lpCompOf = (id: number): number => lp.lpCompOf(id);

export type Region = { id: string; name: string; group: number };
export const REGIONS: Region[] = lp.REGIONS;
export type CompItem = { compId: number; id: number; name: string; tier: number; cup: boolean };
export const regionCompetitions = (regionId: string): Promise<CompItem[]> => lp.regionCompetitions(regionId);

export type Jornada = { n: number; date: string | number | Date | null };
export type Competition = { compId: number; id: number; name: string; jornadas: Jornada[]; standings: StandingRow[] };
export const competition = (compId: number): Promise<Competition> => lp.competition(compId);
export const jornadaFixtures = (compId: number, n: number): Promise<Fixture[]> => lp.jornadaFixtures(compId, n);
export const jornadaFor = (C: Competition, date: string): Jornada | null => lp.jornadaFor(C, date);

// jugadores de La Preferente
export type LpCareer = { season: string; age: number | null; team: string; teamId: number | null; teamLogo: string | null; comp: string; rank: string; role: string; called: number; apps: number; starts: number; minutes: number; goals: number; yellow: number; red: number; won: number; drawn: number; lost: number };
export type LpMatch = { id: number | null; date: string | null; league: string; match: string; home: string; away: string; hg: number | null; ag: number | null; starter: boolean; minutes: number; goals: number; yellow: number; red: number };
export type LpPlayer = { id: string; lpId: number; source: 'lp'; name: string; fullName: string; photo: string | null; club: string; team: string; teamId: number | null; teamLogo: string | null; league: string;
  position: string; birthPlace: string; birthDate: string; age: number | null; from: string; notes: string; career: LpCareer[]; recent: LpMatch[] };
export const lpPlayer = (lpId: number): Promise<LpPlayer> => lp.player(lpId);

// carrera FotMob
export type FmCareer = { season: string; team: string; teamId: number; teamLogo: string | null; apps: number; goals: number; assists: number; rating: number | null; comps: { league: string; leagueId: number; apps: number; goals: number; assists: number; rating: number | null }[] };
export type FmClub = { team: string; teamId: number; teamLogo: string | null; from: string | null; to: string | null; active: boolean; apps: number; goals: number; assists: number; loan: boolean };

// equipos
export type SquadItem = { id: number; name: string; fullName?: string; number: number | null; pos: string; age: number | null; country?: string; photo: string | null; called?: number; apps?: number; starts?: number; minutes?: number; goals?: number; yellow?: number; red?: number };
export type TeamPage = { id: string; name: string; logo: string | null; league: string; leagueId: number | null; place?: string; venue?: string; coach?: { name: string; photo: string | null } | null;
  fixtures: Fixture[]; squad: SquadItem[]; standings: StandingRow[]; source: 'fm' | 'lp'; compId?: number | null };
export async function teamPage(id: string): Promise<TeamPage> {
  const m = id.match(/^lp_(\d+)(?:_(\d+))?$/);
  if (m) { const t = await lp.team(Number(m[1]), m[2] ? Number(m[2]) : null); return { ...t, fixtures: t.matches, source: 'lp' }; }
  if (id.startsWith('q_')) { // equipo de un partido de ESPN: se busca en FotMob por nombre
    const name = decodeURIComponent(id.slice(2));
    const hit = (await fotmob.searchAll(name)).teams[0];
    if (!hit) throw new Error(`No encuentro "${name}"`);
    id = hit.id;
  }
  const t = await fotmob.team(Number(id.replace(/^fm_/, '')));
  return { ...t, source: 'fm' };
}

// búsqueda unificada
export type SearchResult = {
  players: { id: string; name: string; sub: string; photo: string | null; src: 'fm' | 'lp' }[];
  teams: { id: string; name: string; sub: string; logo: string | null; src: 'fm' | 'lp' }[];
  leagues: { to: string; name: string; sub: string; logo: string | null }[];
  matches: Fixture[];
};
let fixturePool: { t: number; list: Fixture[] } | null = null;
async function poolFixtures(): Promise<Fixture[]> {
  if (fixturePool && Date.now() - fixturePool.t < 5 * 60000) return fixturePool.list;
  const d = new Date(); const iso = (x: Date) => x.toISOString().slice(0, 10);
  const days = [0, 1, 2].map((k) => iso(new Date(d.getTime() + k * 86400000)));
  const list = (await Promise.all(days.map((x) => api.fixtures(x).catch(() => [])))).flat();
  fixturePool = { t: Date.now(), list };
  return list;
}
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export async function searchEverything(q: string): Promise<SearchResult> {
  const term = q.trim(); const f = fold(term);
  const [fm, lpP, lpT, lpC, pool] = await Promise.all([
    fotmob.searchAll(term).catch(() => ({ players: [], teams: [], leagues: [] })), lp.searchPlayers(term).catch(() => []), lp.searchTeams(term).catch(() => []), lp.searchCompetitions(term).catch(() => []),
    poolFixtures().catch(() => []),
  ]);
  type L = { id: number; name: string; country: string; fm?: number };
  const app: L[] = (LEAGUES as L[]).filter((l) => fold(`${l.name} ${l.country}`).includes(f));
  return {
    players: [
      ...fm.players.map((p: PlayerHit) => ({ id: String(p.id), name: p.name, sub: p.team, photo: p.photo, src: 'fm' as const })),
      ...lpP.map((p: { id: string; name: string; team: string; photo: string | null }) => ({ id: p.id, name: p.name, sub: p.team, photo: p.photo, src: 'lp' as const })),
    ].slice(0, 10),
    teams: [
      ...fm.teams.map((t: { id: string; name: string; league: string; logo: string | null }) => ({ id: t.id, name: t.name, sub: t.league, logo: t.logo, src: 'fm' as const })),
      ...lpT.map((t: { id: string; name: string; place: string; logo: string | null }) => ({ id: t.id, name: t.name, sub: t.place, logo: t.logo, src: 'lp' as const })),
    ].slice(0, 10),
    leagues: [
      ...app.map((l) => ({ to: `/?liga=${l.id}`, name: l.name, sub: l.country, logo: null })),
      ...lpC.map((c: { id: number; name: string; category: string; logo: string | null }) => ({ to: `/competicion/${c.id}`, name: c.name, sub: `${c.category} · fútbol regional`, logo: c.logo })),
    ].slice(0, 8),
    matches: f.length >= 3 ? (pool as Fixture[]).filter((x) => fold(`${x.home.name} ${x.away.name}`).includes(f)).slice(0, 6) : [],
  };
}
