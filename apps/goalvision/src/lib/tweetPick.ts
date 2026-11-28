// Lector de apuestas pegadas desde X (Twitter) u otro sitio: reconoce partido, mercado, línea y cuota de cada selección
// y la compara con las selecciones del modelo (las mismas que usa el generador de combinadas).
import type { Fixture } from '../api';
import type { Leg, MarketType } from './combo';
import { fixTypos, nrm, resolveEntities } from './comboPrompt';

export type TweetItem = {
  raw: string; fixtureId: string | null; odd: number | null;
  want: { key: string; label: string; type: MarketType } | null; // id relativo al partido, p. ej. «c:o8.5»
  leg: Leg | null; approx: boolean;
};

const num = (s: string) => Number(s.replace(',', '.'));
const KIND: [RegExp, string, MarketType, string][] = [
  [/(tiros? a puerta|a puerta)/, 't', 'puerta', 'tiros a puerta'],
  [/(remates?|tiros?)/, 's', 'remates', 'remates'],
  [/(corners?)/, 'c', 'corners', 'córners'],
  [/(tarjetas?)/, 'k', 'tarjetas', 'tarjetas'],
  [/(faltas?)/, 'f', 'faltas', 'faltas'],
  [/(goles?|gol)/, 'g', 'goles', 'goles'],
];

/** Lee el texto línea a línea (o por «+», «/», «·»). */
export function tweetTotalOdd(text: string) { const m = fixTypos(text).match(/ cuota (?:total|final|combinada)? ?(?:de )?(\d+(?:[.,]\d+)?) /); return m && /total|final|combinada/.test(fixTypos(text)) ? num(m[1]) : null; }

export function parseTweet(text: string, fixtures: Fixture[], players: string[]): TweetItem[] {
  const parts = text.split(/\n|\s\+\s|\s\/\s|·|;|\|/).map((x) => x.trim()).filter((x) => x.length > 2);
  const out: TweetItem[] = [];
  let lastFx: Fixture | null = null;
  for (const raw of parts) {
    const t = fixTypos(raw);
    if (/ cuota (total|final|combinada) /.test(t)) continue;
    const r = resolveEntities(raw, fixtures, players);
    const fx = r.matches[0] || lastFx;
    if (r.matches[0]) lastFx = r.matches[0];
    // cuota: «@1.85», «cuota 1,85», «(1.85)», «x1.85»
    const om = raw.match(/@\s?(\d+[.,]\d+)/) || raw.match(/cuota\s?(\d+[.,]\d+)/i) || raw.match(/\((\d[.,]\d{1,2})\)/) || t.match(/ cuota (\d+(?:[.,]\d+)?) /);
    const odd = om ? num(om[1]) : null;
    if (!fx) { if (/\d|gana|marca|corner|tarjeta|gol/.test(t)) out.push({ raw, fixtureId: null, odd, want: null, leg: null, approx: false }); continue; }
    const H = fx.home.name, A = fx.away.name;
    const isTeam = (name: string) => r.teams.some((x) => x === name);
    const side = isTeam(H) && !isTeam(A) ? 'h' : isTeam(A) && !isTeam(H) ? 'a' : null;
    let want: TweetItem['want'] = null;
    // jugador
    const pl = resolveEntities(raw, [], players).players[0];
    if (pl) {
      const k = / (tarjeta|amonestado|amarilla|tarjetas) /.test(t) ? 'k' : / (asistencia|asiste) /.test(t) ? 'a' : / (marca o asiste) /.test(t) ? 'ga'
        : / (2\+? tiros? a puerta|dos tiros a puerta) /.test(t) ? 't2' : / tiros? a puerta /.test(t) ? 't' : / (3\+? remates) /.test(t) ? 's3' : / (2\+? remates) /.test(t) ? 's2' : / remates? /.test(t) ? 's'
        : / (faltas? recibid)/.test(t) ? 'fd' : / faltas? /.test(t) ? 'fc' : 'g';
      const KL: Record<string, string> = { k: 've tarjeta', a: 'da una asistencia', ga: 'marca o asiste', t2: '2+ tiros a puerta', t: '1+ tiro a puerta', s3: '3+ remates', s2: '2+ remates', s: '1+ remate', fd: '1+ falta recibida', fc: '1+ falta cometida', g: 'marca' };
      want = { key: `pl:${pl}:${k}`, label: `${pl}: ${KL[k]}`, type: 'jugador' };
    }
    // más/menos de X <mercado>
    const ou = !want && (t.match(/ (mas de |\+ ?|over ?|o(?=\d))(\d+(?:[.,]5)?) /) || t.match(/ (menos de |- ?|under ?|u(?=\d))(\d+(?:[.,]5)?) /));
    if (ou) {
      const dir = /^(mas de|\+|over|o)$/.test(ou[1].trim()) ? 'o' : 'u';
      let line = num(ou[2]); if (Number.isInteger(line)) line += 0.5;
      const k = KIND.find(([re]) => re.test(t.slice((ou.index ?? 0))) ) || KIND.find(([re]) => re.test(t));
      if (k) {
        const half = / (1a parte|primera parte|descanso|1 parte) /.test(t) && (k[1] === 'g' || k[1] === 'c' || k[1] === 'k');
        const fam = half ? `${k[1]}1` : side && k[1] !== 'f' ? `${k[1]}${side}` : side ? `f${side}` : k[1];
        want = { key: `${fam}:${dir}${line}`, label: `${dir === 'o' ? 'Más' : 'Menos'} de ${line} ${k[3]}${half ? ' en la 1ª parte' : ''}${side ? ` (${side === 'h' ? H : A})` : ''}`, type: half ? 'mitad' : k[2] };
      }
    }
    if (!want && / (ambos marcan|btts|ambos equipos marcan) /.test(t)) want = / (no) /.test(t) ? { key: 'bttsN', label: 'Ambos marcan: No', type: 'ambos' } : { key: 'bttsY', label: 'Ambos marcan: Sí', type: 'ambos' };
    if (!want && / (doble oportunidad|o empate|1x|x2) /.test(t)) want = side === 'a' || / x2 /.test(t) ? { key: 'X2', label: `${A} o empate`, type: 'resultado' } : { key: '1X', label: `${H} o empate`, type: 'resultado' };
    if (!want && / (empate|x) /.test(t) && !/ (gana|victoria) /.test(t)) want = { key: 'X', label: 'Empate', type: 'resultado' };
    if (!want && (/ (gana|victoria|ganador|ml|1x2) /.test(t) || side)) want = side === 'a' ? { key: '2', label: `Gana ${A}`, type: 'resultado' } : { key: '1', label: `Gana ${H}`, type: 'resultado' };
    out.push({ raw, fixtureId: String(fx.id), odd, want, leg: null, approx: false });
  }
  return out;
}

/** Busca la selección del modelo que corresponde a cada línea del tuit (o la línea más cercana del mismo mercado). */
export function matchLegs(items: TweetItem[], legs: Leg[]): TweetItem[] {
  return items.map((it) => {
    const want = it.want;
    if (!it.fixtureId || !want) return it;
    const mine = legs.filter((l) => l.fixtureId === it.fixtureId);
    if (want.type === 'jugador') {
      const [, name, k] = want.key.split(':');
      const leg = mine.find((l) => l.player === name && l.id.endsWith(`:${k}`)) || mine.find((l) => l.player === name && l.id.endsWith(':g'));
      return { ...it, leg: leg || null, approx: !!leg && !leg.id.endsWith(`:${k}`) };
    }
    const exact = mine.find((l) => l.id === `${it.fixtureId}:${want.key}`);
    if (exact) return { ...it, leg: exact };
    const m = want.key.match(/^([a-z0-9]+):([ou])(\d+(?:\.\d+)?)$/);
    if (m) {
      const fam = mine.filter((l) => new RegExp(`^${it.fixtureId!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:${m[1]}:${m[2]}`).test(l.id));
      const near = fam.sort((a, b) => Math.abs(Number(a.id.split(':').pop()!.slice(1)) - Number(m[3])) - Math.abs(Number(b.id.split(':').pop()!.slice(1)) - Number(m[3])))[0];
      if (near) return { ...it, leg: near, approx: true };
    }
    return it;
  });
}

/** Veredicto de una selección: la cuota del tuit contra la probabilidad del modelo. */
export function verdict(p: number, odd: number | null) {
  if (!odd) return { tone: p >= 0.7 ? 'ok' : p >= 0.55 ? 'mid' : 'bad', text: p >= 0.7 ? 'Bien vista' : p >= 0.55 ? 'Justa' : 'Floja' };
  const ev = p * odd - 1;
  return ev > 0.04 ? { tone: 'ok', text: `Con valor (+${Math.round(ev * 100)}%)` } : ev > -0.05 ? { tone: 'mid', text: 'Cuota justa' } : { tone: 'bad', text: `Sin valor (${Math.round(ev * 100)}%)` };
}

export const xSearchUrl = (q: string) => `https://x.com/search?q=${encodeURIComponent(q)}&f=live`;
export const normKey = nrm;
