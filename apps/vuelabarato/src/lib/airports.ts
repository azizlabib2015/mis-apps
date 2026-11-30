import type { Airport } from './types'
import { countryName } from './format'

type Row = [string, string, string, string, number, number, number]

// Nombres en español de ciudades frecuentes (el CSV de OurAirports viene en inglés)
const ES_CITY: Record<string, string> = {
  Seville: 'Sevilla', 'Jerez de la Frontera': 'Jerez', Geneva: 'Ginebra', London: 'Londres', Rome: 'Roma', Milan: 'Milán',
  Naples: 'Nápoles', Venice: 'Venecia', Florence: 'Florencia', Turin: 'Turín', Genoa: 'Génova', Lisbon: 'Lisboa',
  Porto: 'Oporto', Brussels: 'Bruselas', Munich: 'Múnich', Cologne: 'Colonia', Vienna: 'Viena', Prague: 'Praga',
  Warsaw: 'Varsovia', Krakow: 'Cracovia', Athens: 'Atenas', Copenhagen: 'Copenhague', Stockholm: 'Estocolmo',
  Edinburgh: 'Edimburgo', Basel: 'Basilea', Zurich: 'Zúrich', Marseille: 'Marsella', Lyon: 'Lyon', Nice: 'Niza',
  Toulouse: 'Toulouse', Bordeaux: 'Burdeos', Strasbourg: 'Estrasburgo', Hamburg: 'Hamburgo', Berlin: 'Berlín',
  Frankfurt: 'Fráncfort', 'Frankfurt am Main': 'Fráncfort', Bucharest: 'Bucarest', Moscow: 'Moscú', Istanbul: 'Estambul',
  Marrakesh: 'Marrakech', Tangier: 'Tánger', Cairo: 'El Cairo', 'New York': 'Nueva York', Tokyo: 'Tokio',
  'Palma De Mallorca': 'Palma de Mallorca', Málaga: 'Málaga', Malaga: 'Málaga', Corunna: 'A Coruña', 'A Coruña': 'A Coruña',
  Bratislava: 'Bratislava', Mulhouse: 'Mulhouse', Dublin: 'Dublín', Bergamo: 'Bérgamo', Pisa: 'Pisa', Bologna: 'Bolonia',
  Faro: 'Faro', Luxembourg: 'Luxemburgo', Budapest: 'Budapest', Belgrade: 'Belgrado', Sofia: 'Sofía', Valletta: 'La Valeta',
  Luqa: 'Malta', Reykjavik: 'Reikiavik', Dubrovnik: 'Dubrovnik', Split: 'Split', Catania: 'Catania', Palermo: 'Palermo',
  Lille: 'Lille', Paris: 'París', Amsterdam: 'Ámsterdam', Antwerp: 'Amberes', Gothenburg: 'Gotemburgo', Oslo: 'Oslo',
  Helsinki: 'Helsinki', 'Saïss': 'Fez', Fes: 'Fez', Tenerife: 'Tenerife', 'Las Palmas': 'Gran Canaria', Ibiza: 'Ibiza', Menorca: 'Menorca',
}

// Nombres claros para aeropuertos cuyo municipio no es la ciudad que todo el mundo conoce
const ES_IATA: Record<string, string> = {
  LYS: 'Lyon', BGY: 'Bérgamo (Milán)', STN: 'Londres-Stansted', LTN: 'Londres-Luton', LGW: 'Londres-Gatwick', LHR: 'Londres-Heathrow',
  MXP: 'Milán-Malpensa', LIN: 'Milán-Linate', TSF: 'Treviso (Venecia)', WMI: 'Varsovia-Modlin', BSL: 'Basilea-Mulhouse',
  HHN: 'Fráncfort-Hahn', NRN: 'Weeze (Düsseldorf)', LPA: 'Gran Canaria', ACE: 'Lanzarote', FUE: 'Fuerteventura',
  CRL: 'Bruselas-Charleroi', BVA: 'París-Beauvais', ORY: 'París-Orly', CDG: 'París-CDG', CIA: 'Roma-Ciampino', FCO: 'Roma-Fiumicino',
  TFS: 'Tenerife Sur', TFN: 'Tenerife Norte', SPC: 'La Palma', EIN: 'Eindhoven', SXF: 'Berlín', BER: 'Berlín', NCE: 'Niza', IBZ: 'Ibiza',
  OPO: 'Oporto', LIS: 'Lisboa', GIB: 'Gibraltar', SVQ: 'Sevilla', XRY: 'Jerez', AGP: 'Málaga', MAD: 'Madrid', BCN: 'Barcelona',
}
const cleanCity = (c: string) => c.replace(/\s*\(.*\)\s*/g, '').replace(/,.*$/, '').trim()

let cache: Promise<Airport[]> | null = null
let byIata = new Map<string, Airport>()

export function loadAirports(): Promise<Airport[]> {
  if (!cache) {
    cache = fetch('/airports.json')
      .then((r) => r.json() as Promise<Row[]>)
      .then((rows) => {
        const list = rows.map(([iata, name, city, country, lat, lon, large]) => ({
          iata, name, city: ES_IATA[iata] || ES_CITY[cleanCity(city)] || ES_CITY[city] || cleanCity(city) || name, country, lat, lon, large: large === 1,
        }))
        byIata = new Map(list.map((a) => [a.iata, a]))
        return list
      })
      .catch((e) => { cache = null; throw e })
  }
  return cache
}

export const getAirport = (iata: string) => byIata.get(iata.toUpperCase())
export const allAirports = () => [...byIata.values()]

export function airportLabel(a?: Airport | null): string {
  if (!a) return ''
  return `${a.city || a.name}`
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Autocompletado por código IATA, ciudad, nombre o país (en español o inglés). */
export function searchAirports(list: Airport[], q: string, n = 12): Airport[] {
  const s = norm(q)
  if (!s) return []
  const scored: { a: Airport; score: number }[] = []
  for (const a of list) {
    let score = 0
    if (a.iata.toLowerCase() === s) score = 100
    else {
      const city = norm(a.city)
      const name = norm(a.name)
      const country = norm(countryName(a.country))
      if (city === s) score = 80
      else if (city.startsWith(s)) score = 60
      else if (name.startsWith(s)) score = 50
      else if (city.includes(s) || name.includes(s)) score = 35
      else if (country.startsWith(s)) score = 20
    }
    if (score) scored.push({ a, score: score + (a.large ? 5 : 0) })
  }
  scored.sort((x, y) => y.score - x.score)
  return scored.slice(0, n).map((x) => x.a)
}

/** Aeropuertos principales de un país (los grandes primero). */
export function airportsOfCountry(list: Airport[], iso: string, n = 6): Airport[] {
  return list.filter((a) => a.country === iso).sort((a, b) => Number(b.large) - Number(a.large)).slice(0, n)
}

export const COUNTRY_WORDS: Record<string, string> = {
  italia: 'IT', francia: 'FR', portugal: 'PT', alemania: 'DE', 'reino unido': 'GB', inglaterra: 'GB', escocia: 'GB', irlanda: 'IE',
  grecia: 'GR', croacia: 'HR', marruecos: 'MA', suiza: 'CH', austria: 'AT', belgica: 'BE', holanda: 'NL', 'paises bajos': 'NL',
  polonia: 'PL', hungria: 'HU', chequia: 'CZ', 'republica checa': 'CZ', rumania: 'RO', bulgaria: 'BG', turquia: 'TR', malta: 'MT',
  dinamarca: 'DK', suecia: 'SE', noruega: 'NO', finlandia: 'FI', islandia: 'IS', egipto: 'EG', tunez: 'TN', chipre: 'CY',
  albania: 'AL', montenegro: 'ME', eslovenia: 'SI', eslovaquia: 'SK', estonia: 'EE', letonia: 'LV', lituania: 'LT', espana: 'ES',
}
