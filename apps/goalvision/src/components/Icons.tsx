// Iconos propios en SVG/CSS (sin emojis): balón, tarjetas, asistencia y banderas.
import { useState } from 'react';
import { Globe } from 'lucide-react';

/** Balón de fútbol. */
export function GoalIcon({ size = 14 }: { size?: number }) {
  return (
    <svg className="ico-ball" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#f3f5ff" stroke="currentColor" strokeOpacity=".25" />
      <path d="M12 7.2l3.6 2.6-1.4 4.2H9.8L8.4 9.8z" fill="#0a1530" />
      <path d="M12 1.5v5.7M15.6 9.8l5.3-1.8M14.2 14l3.3 4.6M9.8 14l-3.3 4.6M8.4 9.8L3.1 8" stroke="#0a1530" strokeWidth="1.3" />
    </svg>
  );
}
/** Tarjeta amarilla o roja. */
export const CardIcon = ({ red = false, sm = false }: { red?: boolean; sm?: boolean }) => <i className={`ico-card ${red ? 'red' : ''} ${sm ? 'sm' : ''}`} aria-label={red ? 'Tarjeta roja' : 'Tarjeta amarilla'} />;
/** Asistencia. */
export const AssistIcon = () => <b className="ico-assist" aria-label="Asistencias">A</b>;

// ---------- banderas (imágenes de flagcdn, nítidas en todos los móviles) ----------
const ISO: Record<string, string> = { Spain: 'es', England: 'gb-eng', Scotland: 'gb-sct', Italy: 'it', Germany: 'de', France: 'fr', Netherlands: 'nl', Portugal: 'pt', Belgium: 'be', Turkey: 'tr',
  Austria: 'at', Switzerland: 'ch', Greece: 'gr', Denmark: 'dk', Sweden: 'se', Norway: 'no', Poland: 'pl', 'Czech-Republic': 'cz', Romania: 'ro', Croatia: 'hr', Serbia: 'rs', Ukraine: 'ua',
  Hungary: 'hu', Bulgaria: 'bg', Russia: 'ru', Brazil: 'br', Argentina: 'ar', Mexico: 'mx', USA: 'us', Colombia: 'co', Chile: 'cl', Peru: 'pe', Uruguay: 'uy', Ecuador: 'ec',
  'Saudi-Arabia': 'sa', Japan: 'jp', 'South-Korea': 'kr', China: 'cn', Australia: 'au', Egypt: 'eg', Morocco: 'ma', 'South-Africa': 'za' };
export const COUNTRY_ES: Record<string, string> = { Spain: 'España', England: 'Inglaterra', Scotland: 'Escocia', Italy: 'Italia', Germany: 'Alemania', France: 'Francia', Netherlands: 'Países Bajos',
  Portugal: 'Portugal', Belgium: 'Bélgica', Turkey: 'Turquía', Austria: 'Austria', Switzerland: 'Suiza', Greece: 'Grecia', Denmark: 'Dinamarca', Sweden: 'Suecia', Norway: 'Noruega', Poland: 'Polonia',
  'Czech-Republic': 'Chequia', Romania: 'Rumanía', Croatia: 'Croacia', Serbia: 'Serbia', Ukraine: 'Ucrania', Hungary: 'Hungría', Bulgaria: 'Bulgaria', Russia: 'Rusia', Brazil: 'Brasil',
  Argentina: 'Argentina', Mexico: 'México', USA: 'Estados Unidos', Colombia: 'Colombia', Chile: 'Chile', Peru: 'Perú', Uruguay: 'Uruguay', Ecuador: 'Ecuador', 'Saudi-Arabia': 'Arabia Saudí',
  Japan: 'Japón', 'South-Korea': 'Corea del Sur', China: 'China', Australia: 'Australia', Egypt: 'Egipto', Morocco: 'Marruecos', 'South-Africa': 'Sudáfrica', World: 'Internacional' };
export const countryEs = (c: string) => COUNTRY_ES[c] || c.replace(/-/g, ' ');

export function Flag({ country, size = 18 }: { country: string; size?: number }) {
  const code = ISO[country];
  const [bad, setBad] = useState(false);
  if (code && bad) return <span className="flag-code" style={{ fontSize: Math.max(8, size * 0.55) }}>{code.slice(-2).toUpperCase()}</span>;
  if (!code) return <Globe size={size} className="flag-globe" aria-label={countryEs(country)} />;
  return <img className="flag-img" src={`https://flagcdn.com/w40/${code}.png`} srcSet={`https://flagcdn.com/w80/${code}.png 2x`} width={size * 1.33} height={size} alt={countryEs(country)} loading="lazy" onError={() => setBad(true)} />;
}
