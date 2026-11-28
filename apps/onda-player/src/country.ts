// Detección de país a partir del nombre de una categoría o canal de una lista IPTV
// ("ES | DEPORTES", "[FR] Cinéma", "UK: Sky Sports", "ESPAÑA FHD"...).

export type Country = { code: string; name: string; flag: string };

// [código, nombre en español, ...otros nombres que aparecen en las listas]
const TABLE: string[][] = [
  ['ES', 'España', 'SPAIN', 'ESPANA', 'ESP'],
  ['FR', 'Francia', 'FRANCE', 'FRA'],
  ['DE', 'Alemania', 'GERMANY', 'DEUTSCHLAND', 'GER', 'DEU'],
  ['IT', 'Italia', 'ITALY', 'ITA'],
  ['PT', 'Portugal', 'POR', 'PRT'],
  ['GB', 'Reino Unido', 'UK', 'UNITED KINGDOM', 'ENGLAND', 'INGLATERRA', 'BRITAIN', 'GBR', 'ENG'],
  ['IE', 'Irlanda', 'IRELAND'],
  ['US', 'Estados Unidos', 'USA', 'EEUU', 'UNITED STATES'],
  ['CA', 'Canadá', 'CANADA', 'CAN'],
  ['MX', 'México', 'MEXICO', 'MEX'],
  ['AR', 'Argentina', 'ARG'],
  ['CO', 'Colombia', 'COL'],
  ['CL', 'Chile', 'CHL'],
  ['PE', 'Perú', 'PERU', 'PER'],
  ['VE', 'Venezuela', 'VEN'],
  ['EC', 'Ecuador', 'ECU'],
  ['UY', 'Uruguay', 'URU'],
  ['PY', 'Paraguay', 'PAR'],
  ['BO', 'Bolivia', 'BOL'],
  ['BR', 'Brasil', 'BRAZIL', 'BRA'],
  ['CU', 'Cuba'],
  ['DO', 'Rep. Dominicana', 'DOMINICANA', 'REPUBLICA DOMINICANA', 'DOMINICAN REPUBLIC'],
  ['PR', 'Puerto Rico'],
  ['CR', 'Costa Rica'],
  ['PA', 'Panamá', 'PANAMA'],
  ['GT', 'Guatemala'],
  ['HN', 'Honduras'],
  ['SV', 'El Salvador', 'SALVADOR'],
  ['NI', 'Nicaragua'],
  ['NL', 'Países Bajos', 'NETHERLANDS', 'HOLANDA', 'HOLLAND', 'PAISES BAJOS', 'NEDERLAND', 'NED', 'NLD'],
  ['BE', 'Bélgica', 'BELGIUM', 'BELGICA', 'BELGIQUE', 'BEL'],
  ['CH', 'Suiza', 'SWITZERLAND', 'SCHWEIZ', 'SUISSE', 'SUI', 'CHE'],
  ['AT', 'Austria', 'OSTERREICH', 'AUT'],
  ['PL', 'Polonia', 'POLAND', 'POLSKA', 'POL'],
  ['RO', 'Rumanía', 'ROMANIA', 'RUMANIA', 'ROU'],
  ['GR', 'Grecia', 'GREECE', 'GRE'],
  ['RU', 'Rusia', 'RUSSIA', 'RUS'],
  ['UA', 'Ucrania', 'UKRAINE', 'UKR'],
  ['SE', 'Suecia', 'SWEDEN', 'SWE'],
  ['NO', 'Noruega', 'NORWAY', 'NOR'],
  ['DK', 'Dinamarca', 'DENMARK', 'DEN', 'DNK'],
  ['FI', 'Finlandia', 'FINLAND', 'FIN'],
  ['AL', 'Albania', 'ALB', 'SHQIP'],
  ['RS', 'Serbia', 'SRB'],
  ['HR', 'Croacia', 'CROATIA', 'HRV', 'CRO'],
  ['BA', 'Bosnia', 'BIH'],
  ['MK', 'Macedonia del Norte', 'MACEDONIA'],
  ['SI', 'Eslovenia', 'SLOVENIA'],
  ['SK', 'Eslovaquia', 'SLOVAKIA'],
  ['BG', 'Bulgaria', 'BGR'],
  ['HU', 'Hungría', 'HUNGARY', 'HUNGRIA', 'HUN'],
  ['CZ', 'Chequia', 'CZECH', 'CZECHIA', 'CZE'],
  ['TR', 'Turquía', 'TURKEY', 'TURKIYE', 'TURQUIA', 'TURK', 'TUR'],
  ['MA', 'Marruecos', 'MOROCCO', 'MAROC', 'MAR'],
  ['DZ', 'Argelia', 'ALGERIA', 'ALGERIE', 'ALG', 'DZA'],
  ['TN', 'Túnez', 'TUNISIA', 'TUNISIE', 'TUNEZ', 'TUN'],
  ['EG', 'Egipto', 'EGYPT', 'EGY'],
  ['LY', 'Libia', 'LIBYA'],
  ['SA', 'Arabia Saudí', 'SAUDI', 'SAUDI ARABIA', 'ARABIA SAUDI', 'KSA'],
  ['AE', 'Emiratos Árabes', 'UAE', 'EMIRATES', 'EMIRATOS'],
  ['QA', 'Catar', 'QATAR'],
  ['KW', 'Kuwait'],
  ['IQ', 'Irak', 'IRAQ'],
  ['SY', 'Siria', 'SYRIA'],
  ['LB', 'Líbano', 'LEBANON', 'LIBANO', 'LIBAN'],
  ['JO', 'Jordania', 'JORDAN'],
  ['PS', 'Palestina', 'PALESTINE'],
  ['IL', 'Israel'],
  ['IR', 'Irán', 'IRAN'],
  ['AF', 'Afganistán', 'AFGHANISTAN'],
  ['IN', 'India', 'IND'],
  ['PK', 'Pakistán', 'PAKISTAN', 'PAK'],
  ['BD', 'Bangladés', 'BANGLADESH'],
  ['CN', 'China', 'CHN'],
  ['JP', 'Japón', 'JAPAN', 'JAPON'],
  ['KR', 'Corea del Sur', 'KOREA', 'COREA'],
  ['PH', 'Filipinas', 'PHILIPPINES'],
  ['ID', 'Indonesia'],
  ['TH', 'Tailandia', 'THAILAND'],
  ['VN', 'Vietnam'],
  ['AU', 'Australia', 'AUS'],
  ['NZ', 'Nueva Zelanda', 'NEW ZEALAND'],
  ['ZA', 'Sudáfrica', 'SOUTH AFRICA'],
  ['NG', 'Nigeria'],
  ['SN', 'Senegal'],
  ['GH', 'Ghana'],
  ['KE', 'Kenia', 'KENYA'],
  ['ET', 'Etiopía', 'ETHIOPIA'],
  ['SO', 'Somalia'],
  ['AM', 'Armenia'],
  ['AZ', 'Azerbaiyán', 'AZERBAIJAN'],
  ['GE', 'Georgia'],
  ['KZ', 'Kazajistán', 'KAZAKHSTAN'],
  ['CY', 'Chipre', 'CYPRUS'],
  ['MT', 'Malta'],
  ['IS', 'Islandia', 'ICELAND'],
  ['LU', 'Luxemburgo', 'LUXEMBOURG'],
  ['EE', 'Estonia'],
  ['LV', 'Letonia', 'LATVIA'],
  ['LT', 'Lituania', 'LITHUANIA'],
];

// Abreviaturas que no coinciden con el código del país.
const CODE_OVERRIDES: Record<string, string> = { UK: 'GB', EN: 'GB' };

// "AR" en las listas suele significar "árabe" (un idioma, no un país): no lleva bandera.
// Argentina se reconoce por su nombre o por "ARG".
const NOT_A_COUNTRY = ['AR'];

// Códigos de 2 letras que también son palabras corrientes: solo valen con separador ("DE | ...").
const NEEDS_SEPARATOR = new Set(['DE', 'IT', 'BE', 'NO', 'SE', 'IN', 'AT', 'IS', 'SO', 'MA', 'PA', 'CA', 'AL', 'SI', 'LA', 'ID', 'AM', 'GE']);

const flagOf = (code: string) =>
  String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));

const BY_CODE = new Map<string, Country>();
const CODES = new Map<string, string>(); // abreviatura → código
const NAMES: [string, string][] = []; // nombre completo → código

for (const [code, name, ...aliases] of TABLE) {
  BY_CODE.set(code, { code, name, flag: flagOf(code) });
  CODES.set(code, code);
  for (const alias of [normalize(name), ...aliases]) {
    if (alias.length <= 3 && !alias.includes(' ')) CODES.set(alias, code);
    else NAMES.push([` ${alias} `, code]);
  }
}
for (const [k, v] of Object.entries(CODE_OVERRIDES)) CODES.set(k, v);
for (const k of NOT_A_COUNTRY) CODES.delete(k);
NAMES.sort((a, b) => b[0].length - a[0].length);

function normalize(text: string): string {
  return text
    .toUpperCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

// "ES | X", "|ES| X", "[ES] X", "ES: X", "ES - X"
const PREFIX_SEP = /^[^A-Za-z0-9]*([A-Za-z]{2,5})\s*[^A-Za-z0-9\s]+\s*/;
// "ES DEPORTES"
const PREFIX_SPACE = /^([A-Z]{2,3})\s+/;

export type Detected = { country?: Country; label: string };

/** Busca solo un código al principio ("ES: La 1"). Devuelve también el texto sin el prefijo. */
export function detectPrefix(text: string): Detected {
  const raw = text.trim();
  let m = raw.match(PREFIX_SEP);
  let code = m ? CODES.get(m[1].toUpperCase()) : undefined;
  if (!code) {
    m = raw.match(PREFIX_SPACE);
    code = m && !NEEDS_SEPARATOR.has(m[1]) ? CODES.get(m[1]) : undefined;
  }
  if (!code || !m) {
    // "AR | beIN" → se quita el prefijo de idioma, pero sin asignar país.
    const lang = raw.match(PREFIX_SEP);
    if (lang && NOT_A_COUNTRY.includes(lang[1].toUpperCase())) {
      return { label: raw.slice(lang[0].length).trim() || raw };
    }
    return { label: raw };
  }
  const rest = raw.slice(m[0].length).trim();
  return { country: BY_CODE.get(code), label: rest || raw };
}

const cache = new Map<string, Detected>();

/** País de una categoría: primero por código al principio y, si no, por nombre de país. */
export function detectCountry(text: string): Detected {
  const hit = cache.get(text);
  if (hit) return hit;
  let result = detectPrefix(text);
  const padded = ` ${normalize(text)} `;
  const named = NAMES.find(([name]) => padded.includes(name));
  // Un nombre completo ("ARGENTINA") manda sobre un código ambiguo ("AR").
  if (named) result = { country: BY_CODE.get(named[1]), label: result.label };
  if (cache.size > 5000) cache.clear();
  cache.set(text, result);
  return result;
}

export const countryByCode = (code?: string) => (code ? BY_CODE.get(code) : undefined);
