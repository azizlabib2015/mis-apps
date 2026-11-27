// Las 55 competiciones que sigue la app (IDs de API-Football v3).
// espn = código de liga en ESPN · fd = archivo de football-data.co.uk (córners, tarjetas, cuotas Bet365)
// Puedes añadir/quitar IDs aquí. Verifica IDs con: GET /api/leagues/search?q=nombre
export const LEAGUES = [
  // Top 5 + segundas
  { id: 140, name: 'LaLiga', country: 'Spain', tier: 1 , espn: 'esp.1', fd: 'SP1' },
  { id: 39, name: 'Premier League', country: 'England', tier: 1 , espn: 'eng.1', fd: 'E0' },
  { id: 135, name: 'Serie A', country: 'Italy', tier: 1 , espn: 'ita.1', fd: 'I1' },
  { id: 78, name: 'Bundesliga', country: 'Germany', tier: 1 , espn: 'ger.1', fd: 'D1' },
  { id: 61, name: 'Ligue 1', country: 'France', tier: 1 , espn: 'fra.1', fd: 'F1' },
  { id: 2, name: 'UEFA Champions League', country: 'World', tier: 1 , espn: 'uefa.champions' },
  { id: 3, name: 'UEFA Europa League', country: 'World', tier: 1 , espn: 'uefa.europa' },
  { id: 848, name: 'UEFA Conference League', country: 'World', tier: 1 , espn: 'uefa.europa.conf' },
  { id: 141, name: 'Segunda División', country: 'Spain', tier: 2 , espn: 'esp.2', fd: 'SP2' },
  { id: 40, name: 'Championship', country: 'England', tier: 2 , espn: 'eng.2', fd: 'E1' },
  { id: 136, name: 'Serie B', country: 'Italy', tier: 2 , espn: 'ita.2', fd: 'I2' },
  { id: 79, name: '2. Bundesliga', country: 'Germany', tier: 2 , espn: 'ger.2', fd: 'D2' },
  { id: 62, name: 'Ligue 2', country: 'France', tier: 2 , espn: 'fra.2', fd: 'F2' },
  { id: 143, name: 'Copa del Rey', country: 'Spain', tier: 2 , espn: 'esp.copa_del_rey' },
  { id: 45, name: 'FA Cup', country: 'England', tier: 2 , espn: 'eng.fa' },
  // Resto de Europa
  { id: 88, name: 'Eredivisie', country: 'Netherlands', tier: 2 , espn: 'ned.1', fd: 'N1' },
  { id: 94, name: 'Primeira Liga', country: 'Portugal', tier: 2 , espn: 'por.1', fd: 'P1' },
  { id: 144, name: 'Jupiler Pro League', country: 'Belgium', tier: 2 , espn: 'bel.1', fd: 'B1' },
  { id: 203, name: 'Süper Lig', country: 'Turkey', tier: 2 , espn: 'tur.1', fd: 'T1' },
  { id: 179, name: 'Premiership', country: 'Scotland', tier: 3 , espn: 'sco.1', fd: 'SC0' },
  { id: 218, name: 'Bundesliga', country: 'Austria', tier: 3 , espn: 'aut.1', fd: 'new:AUT' },
  { id: 207, name: 'Super League', country: 'Switzerland', tier: 3 , espn: 'sui.1', fd: 'new:SWZ' },
  { id: 197, name: 'Super League 1', country: 'Greece', tier: 3 , espn: 'gre.1', fd: 'G1' },
  { id: 119, name: 'Superliga', country: 'Denmark', tier: 3 , espn: 'den.1', fd: 'new:DNK' },
  { id: 113, name: 'Allsvenskan', country: 'Sweden', tier: 3 , espn: 'swe.1', fd: 'new:SWE' },
  { id: 103, name: 'Eliteserien', country: 'Norway', tier: 3 , espn: 'nor.1', fd: 'new:NOR' },
  { id: 106, name: 'Ekstraklasa', country: 'Poland', tier: 3 , espn: 'pol.1', fd: 'new:POL' },
  { id: 345, name: 'Czech Liga', country: 'Czech-Republic', tier: 3 , espn: 'cze.1' },
  { id: 283, name: 'Liga I', country: 'Romania', tier: 3 , espn: 'rou.1', fd: 'new:ROU' },
  { id: 210, name: 'HNL', country: 'Croatia', tier: 3 , espn: 'cro.1' },
  { id: 286, name: 'Super Liga', country: 'Serbia', tier: 3 , espn: 'srb.1' },
  { id: 333, name: 'Premier League', country: 'Ukraine', tier: 3 , espn: 'ukr.1' },
  { id: 271, name: 'NB I', country: 'Hungary', tier: 3 , espn: 'hun.1' },
  { id: 172, name: 'First League', country: 'Bulgaria', tier: 3 , espn: 'bul.1' },
  { id: 235, name: 'Premier League', country: 'Russia', tier: 3 , espn: 'rus.1', fd: 'new:RUS' },
  // América
  { id: 71, name: 'Serie A', country: 'Brazil', tier: 2 , espn: 'bra.1', fd: 'new:BRA' },
  { id: 72, name: 'Serie B', country: 'Brazil', tier: 3 , espn: 'bra.2' },
  { id: 128, name: 'Liga Profesional', country: 'Argentina', tier: 2 , espn: 'arg.1', fd: 'new:ARG' },
  { id: 262, name: 'Liga MX', country: 'Mexico', tier: 2 , espn: 'mex.1', fd: 'new:MEX' },
  { id: 253, name: 'MLS', country: 'USA', tier: 2 , espn: 'usa.1', fd: 'new:USA' },
  { id: 239, name: 'Primera A', country: 'Colombia', tier: 3 , espn: 'col.1' },
  { id: 265, name: 'Primera División', country: 'Chile', tier: 3 , espn: 'chi.1' },
  { id: 281, name: 'Liga 1', country: 'Peru', tier: 3 , espn: 'per.1' },
  { id: 268, name: 'Primera División', country: 'Uruguay', tier: 3 , espn: 'uru.1' },
  { id: 242, name: 'Liga Pro', country: 'Ecuador', tier: 3 , espn: 'ecu.1' },
  { id: 13, name: 'Copa Libertadores', country: 'World', tier: 2 , espn: 'conmebol.libertadores' },
  { id: 11, name: 'Copa Sudamericana', country: 'World', tier: 3 , espn: 'conmebol.sudamericana' },
  // Asia, Oceanía, África
  { id: 307, name: 'Pro League', country: 'Saudi-Arabia', tier: 2 , espn: 'ksa.1' },
  { id: 98, name: 'J1 League', country: 'Japan', tier: 3 , espn: 'jpn.1', fd: 'new:JPN' },
  { id: 292, name: 'K League 1', country: 'South-Korea', tier: 3 , espn: 'kor.1' },
  { id: 169, name: 'Super League', country: 'China', tier: 3 , espn: 'chn.1', fd: 'new:CHN' },
  { id: 188, name: 'A-League', country: 'Australia', tier: 3 , espn: 'aus.1' },
  { id: 233, name: 'Premier League', country: 'Egypt', tier: 3 , espn: 'egy.1' },
  { id: 200, name: 'Botola Pro', country: 'Morocco', tier: 3 , espn: 'mar.1' },
  { id: 288, name: 'Premier Soccer League', country: 'South-Africa', tier: 3 , espn: 'rsa.1' },
];

export const LEAGUE_IDS = new Set(LEAGUES.map((l) => l.id));
export const LEAGUE_ORDER = new Map(LEAGUES.map((l, i) => [l.id, i]));
export const BY_ID = new Map(LEAGUES.map((l) => [l.id, l]));
export const BY_SLUG = new Map(LEAGUES.map((l) => [l.espn, l]));
