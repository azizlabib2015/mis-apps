export type Team = { id: number; name: string; logo: string | null; winner?: boolean | null; color?: string };
export type League = { id: number; name: string; country: string; logo: string | null; flag: string | null; round: string; season: number };
export type Status = { short: string; long: string; elapsed: number | null; extra?: number | null; live: boolean; finished: boolean };
export type Fixture = {
  id: number | string; date: string; timestamp: number; referee: string | null; venue: { name: string; city: string } | null;
  status: Status; league: League; home: Team; away: Team; goals: { home: number | null; away: number | null };
  halftime: { home: number | null; away: number | null } | null;
  extra?: { corners: number | null; cards: number | null };
  refereeInfo?: RefereeInfo | null; fm?: { matchId: number; leagueId: number } | null; lp?: { compId: number; matchId: number; jornada?: number } | null;
};
export type RefereeInfo = { name: string; id: number | null; country?: string; countryCode?: string };
export type MatchEvent = { minute: number; extra: number | null; teamId: number; type: 'Goal' | 'Card' | 'subst' | 'Var'; detail: string; comments?: string | null; player: { id: number; name: string } | null; assist: { id: number; name: string } | null };
export type LineupPlayer = { id: number; fmId?: number; lpId?: number; name: string; number: number; pos: string; grid?: string | null; photo: string | null };
export type Lineup = { teamId: number; formation: string; coach: { name: string; photo: string | null } | null; startXI: LineupPlayer[]; substitutes: LineupPlayer[] };
export type PlayerLine = {
  id: number; fmId?: number; name: string; photo: string | null; number?: number; pos?: string; rating: number | null; minutes: number; captain?: boolean; substitute?: boolean;
  goals: number; assists: number; conceded: number; saves: number; shots: number; shotsOn: number; passes: number; keyPasses: number; passAcc: number | null;
  tackles: number; interceptions: number; duels: number; duelsWon: number; dribbles: number; dribblesOk: number; foulsDrawn: number; foulsCommitted: number; yellow: number; red: number; offsides: number;
};
export type MatchDetail = {
  fixture: Fixture; events: MatchEvent[]; statistics: { teamId: number; stats: Record<string, number> }[];
  lineups: Lineup[]; players: { teamId: number; players: PlayerLine[] }[];
};
export type Bucket = Record<string, { total: number; pct: number }>;
export type Season = {
  played: number; playedHome: number; playedAway: number; wins: number; draws: number; loses: number; form: string;
  gfAvg: number; gaAvg: number; gfAvgHome: number; gaAvgHome: number; gfAvgAway: number; gaAvgAway: number;
  cleanSheets: number; failedToScore: number; goalsForMinute: Bucket; goalsAgainstMinute: Bucket; yellowMinute: Bucket; redMinute: Bucket;
  minuteSample?: number; fd?: { cornersFor: number | null; cornersAgainst: number | null; yellow: number | null; cardsTotalAvg: number | null; cornersTotalAvg: number | null; fouls?: number | null; foulsAgainst?: number | null; n: number } | null;
  yellowAvg: number; redAvg: number; penalty: { scored: number; missed: number }; formations: { formation: string; played: number }[];
};
export type Recent = {
  fixture: Fixture; isHome: boolean; gf: number; ga: number; hasStats: boolean; corners: number | null; cornersAgainst: number | null;
  yellow: number | null; red: number | null; oppYellow: number | null; shots: number | null; shotsOn: number | null; shotsAg?: number | null; shotsOnAg?: number | null; possession: number | null; fouls: number | null; foulsDrawn?: number | null; xg: number | null; referee?: string | null;
};
export type SeasonResult = { date: string; isHome: boolean; opp: string; oppLogo: string | null; gf: number; ga: number };
export type TeamProfile = { team: Team; season: Season | null; recent: Recent[]; results?: SeasonResult[] };
export type StandingRow = { rank: number; team: Team; points: number; played: number; win: number; draw: number; lose: number; gf: number; ga: number; diff: number; form: string | null; description: string | null };
export type SquadPlayer = { id: number; fmId?: number; lpId?: number; name: string; photo: string | null; pos: string; apps: number; starts: number; minutes: number; goals: number; assists: number; shots: number; shotsOn: number; foulsCommitted: number; foulsDrawn: number; yellow: number; red: number; teamId: number; saves?: number;
  /** últimos 5 partidos (más reciente primero) */ games?: { min: number; sh: number; sot: number; g: number; a: number; y: number; fc: number; fd: number; sv: number }[] };
export type BookOdds = { source: string; odds: Record<string, number>; ah?: { line: number; home: number; away: number } | null };
export type Analysis = {
  fixtureId: number | string; book?: BookOdds | null; squadStats?: { home: SquadPlayer[]; away: SquadPlayer[] }; sources?: { espn?: boolean; fotmob?: boolean; lapreferente?: boolean; footballData?: boolean }; home: TeamProfile; away: TeamProfile; h2h: Fixture[];
  prediction: { advice: string; winner?: string; percent: { home: string; draw: string; away: string } } | null;
  standings: StandingRow[]; injuries: { teamId: number; player: { id: number; name: string; photo: string | null }; type: string; reason: string }[];
};
export type PlayerSeason = {
  id: number; fmId?: number; lpId?: number; name: string; photo: string | null; age: number; nationality: string; height: string; weight: string; injured: boolean;
  competitions: { league: string; leagueLogo: string | null; team: string; teamLogo: string | null; position: string; apps: number; minutes: number; rating: number | null; goals: number; assists: number; shots: number; shotsOn: number; keyPasses: number; tackles: number; foulsCommitted: number; foulsDrawn: number; yellow: number; red: number; penScored: number }[];
};
export type Account = { name: string; email: string; plan: string; end: string; active: boolean; used: number; limit: number };
export type Meta = { mode: 'demo' | 'live' | 'espn'; leagues: { id: number; name: string; country: string; tier: number }[]; quota: { remaining: number | null; limit: number | null } | null; account: Account | null; options: { economy: boolean; formN: number } | null; timezone: string };

async function send<T>(url: string, method: string, body?: unknown): Promise<T> {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j as T;
}

async function get<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j as T;
}

import { STATIC, staticApi } from './staticApi';

const serverApi = {
  meta: () => get<Meta>('/api/meta'),
  connect: (key: string) => send<{ ok: true; account: Account; options: { economy: boolean; formN: number } }>('/api/config', 'POST', { key }),
  disconnect: () => send<{ ok: true }>('/api/config', 'DELETE'),
  source: (source: 'demo' | 'espn') => send<{ mode: string }>('/api/config/source', 'POST', { source }),
  economy: (economy: boolean) => send<{ economy: boolean; formN: number }>('/api/config/economy', 'POST', { economy }),
  fixtures: (date: string) => get<Fixture[]>(`/api/fixtures?date=${date}`),
  match: (id: string | number) => get<MatchDetail>(`/api/match/${id}`),
  analysis: (id: string | number) => get<Analysis>(`/api/match/${id}/analysis`),
  player: (id: number, season?: number, fixture?: number | string, _fmId?: number) => get<PlayerSeason>(`/api/player/${id}?season=${season ?? ''}${fixture != null ? `&fixture=${encodeURIComponent(String(fixture))}` : ''}`),
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const api: typeof serverApi = STATIC ? ({ ...serverApi, ...(staticApi as any) }) : serverApi; // eslint-disable-line @typescript-eslint/no-explicit-any
