// Competiciones que sigue la app. Hasta 3 divisiones por país (España: todas las que hay con datos gratis).
// src: 'espn' (por defecto) → datos de ESPN · 'fm' → datos de FotMob (ligas que ESPN no tiene o que dejó de servir).
// espn = código de liga en ESPN · fm = id de liga en FotMob (solo ligas src 'fm') · fd = archivo de football-data.co.uk (córners, tarjetas, cuotas Bet365)
// id = id numérico propio de la app (los de FotMob van con 900000 + id para no chocar).
const FM = (fm, name, country, tier, extra = {}) => ({ id: 900000 + fm, name, country, tier, fm, src: 'fm', ...extra });

export const LEAGUES = [
  // España (todas las categorías con datos)
  { id: 140, name: 'LaLiga', country: 'Spain', tier: 1, espn: 'esp.1', fd: 'SP1' },
  { id: 141, name: 'Segunda División', country: 'Spain', tier: 2, espn: 'esp.2', fd: 'SP2' },
  FM(8968, 'Primera Federación', 'Spain', 2),
  FM(9138, 'Segunda Federación', 'Spain', 2),
  { id: 143, name: 'Copa del Rey', country: 'Spain', tier: 2, espn: 'esp.copa_del_rey' },
  // Competiciones europeas
  { id: 2, name: 'UEFA Champions League', country: 'World', tier: 1, espn: 'uefa.champions' },
  { id: 3, name: 'UEFA Europa League', country: 'World', tier: 1, espn: 'uefa.europa' },
  { id: 848, name: 'UEFA Conference League', country: 'World', tier: 1, espn: 'uefa.europa.conf' },
  // Inglaterra
  { id: 39, name: 'Premier League', country: 'England', tier: 1, espn: 'eng.1', fd: 'E0' },
  { id: 40, name: 'Championship', country: 'England', tier: 2, espn: 'eng.2', fd: 'E1' },
  { id: 41, name: 'League One', country: 'England', tier: 3, espn: 'eng.3', fd: 'E2' },
  { id: 45, name: 'FA Cup', country: 'England', tier: 2, espn: 'eng.fa' },
  // Italia
  { id: 135, name: 'Serie A', country: 'Italy', tier: 1, espn: 'ita.1', fd: 'I1' },
  { id: 136, name: 'Serie B', country: 'Italy', tier: 2, espn: 'ita.2', fd: 'I2' },
  FM(147, 'Serie C', 'Italy', 3),
  // Alemania
  { id: 78, name: 'Bundesliga', country: 'Germany', tier: 1, espn: 'ger.1', fd: 'D1' },
  { id: 79, name: '2. Bundesliga', country: 'Germany', tier: 2, espn: 'ger.2', fd: 'D2' },
  FM(208, '3. Liga', 'Germany', 3),
  // Francia
  { id: 61, name: 'Ligue 1', country: 'France', tier: 1, espn: 'fra.1', fd: 'F1' },
  { id: 62, name: 'Ligue 2', country: 'France', tier: 2, espn: 'fra.2', fd: 'F2' },
  FM(8970, 'National (Ligue 3)', 'France', 3),
  // Resto de Europa
  { id: 88, name: 'Eredivisie', country: 'Netherlands', tier: 2, espn: 'ned.1', fd: 'N1' },
  { id: 89, name: 'Eerste Divisie', country: 'Netherlands', tier: 3, espn: 'ned.2' },
  FM(9195, 'Tweede Divisie', 'Netherlands', 3),
  { id: 94, name: 'Primeira Liga', country: 'Portugal', tier: 2, espn: 'por.1', fd: 'P1' },
  FM(185, 'Liga Portugal 2', 'Portugal', 3),
  FM(9112, 'Liga 3', 'Portugal', 3),
  { id: 144, name: 'Jupiler Pro League', country: 'Belgium', tier: 2, espn: 'bel.1', fd: 'B1' },
  FM(264, 'Challenger Pro League', 'Belgium', 3),
  { id: 203, name: 'Süper Lig', country: 'Turkey', tier: 2, espn: 'tur.1', fd: 'T1' },
  { id: 204, name: '1. Lig', country: 'Turkey', tier: 3, espn: 'tur.2' },
  { id: 179, name: 'Premiership', country: 'Scotland', tier: 3, espn: 'sco.1', fd: 'SC0' },
  { id: 180, name: 'Championship', country: 'Scotland', tier: 3, espn: 'sco.2', fd: 'SC1' },
  { id: 183, name: 'League One', country: 'Scotland', tier: 3, espn: 'sco.3', fd: 'SC2' },
  { id: 218, name: 'Bundesliga', country: 'Austria', tier: 3, espn: 'aut.1', fd: 'new:AUT' },
  { id: 219, name: '2. Liga', country: 'Austria', tier: 3, espn: 'aut.2' },
  { id: 207, name: 'Super League', country: 'Switzerland', tier: 3, espn: 'sui.1', fd: 'new:SWZ' },
  { id: 208, name: 'Challenge League', country: 'Switzerland', tier: 3, espn: 'sui.2' },
  { id: 197, name: 'Super League 1', country: 'Greece', tier: 3, espn: 'gre.1', fd: 'G1' },
  FM(8815, 'Super League 2', 'Greece', 3),
  { id: 119, name: 'Superliga', country: 'Denmark', tier: 3, espn: 'den.1', fd: 'new:DNK' },
  { id: 120, name: '1. Division', country: 'Denmark', tier: 3, espn: 'den.2' },
  { id: 113, name: 'Allsvenskan', country: 'Sweden', tier: 3, espn: 'swe.1', fd: 'new:SWE' },
  { id: 114, name: 'Superettan', country: 'Sweden', tier: 3, espn: 'swe.2' },
  { id: 103, name: 'Eliteserien', country: 'Norway', tier: 3, espn: 'nor.1', fd: 'new:NOR' },
  { id: 104, name: '1. Divisjon', country: 'Norway', tier: 3, espn: 'nor.2' },
  FM(196, 'Ekstraklasa', 'Poland', 3, { fd: 'new:POL' }),
  FM(197, 'I Liga', 'Poland', 3),
  FM(8935, 'II Liga', 'Poland', 3),
  { id: 345, name: 'Czech Liga', country: 'Czech-Republic', tier: 3, espn: 'cze.1' },
  FM(253, 'FNL', 'Czech-Republic', 3),
  { id: 283, name: 'Liga I', country: 'Romania', tier: 3, espn: 'rou.1', fd: 'new:ROU' },
  FM(9113, 'Liga II', 'Romania', 3),
  FM(252, 'HNL', 'Croatia', 3),
  FM(182, 'Super Liga', 'Serbia', 3),
  FM(441, 'Premier League', 'Ukraine', 3),
  FM(212, 'NB I', 'Hungary', 3),
  FM(9117, 'NB II', 'Hungary', 3),
  FM(270, 'First League', 'Bulgaria', 3),
  FM(9096, 'Second League', 'Bulgaria', 3),
  FM(63, 'Premier League', 'Russia', 3, { fd: 'new:RUS' }),
  // América
  { id: 71, name: 'Serie A', country: 'Brazil', tier: 2, espn: 'bra.1', fd: 'new:BRA' },
  { id: 72, name: 'Serie B', country: 'Brazil', tier: 3, espn: 'bra.2' },
  { id: 75, name: 'Serie C', country: 'Brazil', tier: 3, espn: 'bra.3' },
  { id: 128, name: 'Liga Profesional', country: 'Argentina', tier: 2, espn: 'arg.1', fd: 'new:ARG' },
  { id: 129, name: 'Primera Nacional', country: 'Argentina', tier: 3, espn: 'arg.2' },
  { id: 262, name: 'Liga MX', country: 'Mexico', tier: 2, espn: 'mex.1', fd: 'new:MEX' },
  { id: 263, name: 'Liga de Expansión', country: 'Mexico', tier: 3, espn: 'mex.2' },
  { id: 253, name: 'MLS', country: 'USA', tier: 2, espn: 'usa.1', fd: 'new:USA' },
  { id: 255, name: 'USL Championship', country: 'USA', tier: 3, espn: 'usa.usl.1' },
  { id: 239, name: 'Primera A', country: 'Colombia', tier: 3, espn: 'col.1' },
  { id: 265, name: 'Primera División', country: 'Chile', tier: 3, espn: 'chi.1' },
  { id: 281, name: 'Liga 1', country: 'Peru', tier: 3, espn: 'per.1' },
  { id: 268, name: 'Primera División', country: 'Uruguay', tier: 3, espn: 'uru.1' },
  { id: 242, name: 'Liga Pro', country: 'Ecuador', tier: 3, espn: 'ecu.1' },
  { id: 13, name: 'Copa Libertadores', country: 'World', tier: 2, espn: 'conmebol.libertadores' },
  { id: 11, name: 'Copa Sudamericana', country: 'World', tier: 3, espn: 'conmebol.sudamericana' },
  // Asia, Oceanía, África
  { id: 307, name: 'Pro League', country: 'Saudi-Arabia', tier: 2, espn: 'ksa.1' },
  FM(10721, 'First Division', 'Saudi-Arabia', 3),
  { id: 98, name: 'J1 League', country: 'Japan', tier: 3, espn: 'jpn.1', fd: 'new:JPN' },
  FM(8974, 'J2 League', 'Japan', 3),
  FM(9136, 'J3 League', 'Japan', 3),
  FM(9080, 'K League 1', 'South-Korea', 3),
  FM(9116, 'K League 2', 'South-Korea', 3),
  { id: 169, name: 'Super League', country: 'China', tier: 3, espn: 'chn.1', fd: 'new:CHN' },
  { id: 188, name: 'A-League', country: 'Australia', tier: 3, espn: 'aus.1' },
  FM(519, 'Premier League', 'Egypt', 3),
  FM(530, 'Botola Pro', 'Morocco', 3),
  { id: 288, name: 'Premier Soccer League', country: 'South-Africa', tier: 3, espn: 'rsa.1' },
];

export const ESPN_LEAGUES = LEAGUES.filter((l) => l.src !== 'fm');
export const FM_LEAGUES = LEAGUES.filter((l) => l.src === 'fm');
export const LEAGUE_IDS = new Set(LEAGUES.map((l) => l.id));
export const LEAGUE_ORDER = new Map(LEAGUES.map((l, i) => [l.id, i]));
export const BY_ID = new Map(LEAGUES.map((l) => [l.id, l]));
export const BY_SLUG = new Map(ESPN_LEAGUES.map((l) => [l.espn, l]));
export const BY_FM = new Map(FM_LEAGUES.map((l) => [l.fm, l]));
