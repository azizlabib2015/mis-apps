// Intérprete de peticiones en texto libre para la combinada. Todo local: solo usa los partidos, ligas y jugadores cargados.
import type { Fixture } from '../api';
import { LEVELS, type Level, type MarketType } from './combo';

export const nrm = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const NUM: Record<string, number> = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };
const num = (w: string) => (/^\d+$/.test(w) ? Number(w) : NUM[w]);
const WEEK = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

export type Intent = {
  date?: string; from?: number; to?: number; types?: MarketType[]; n?: number; level?: Level; pm?: number; odds?: number;
  understood: string[];
};

/** Parte general: día, horas, mercados, tamaño, riesgo. */
export function parseIntent(raw: string, now = new Date()): Intent {
  const t = ` ${nrm(raw).replace(/[¿?¡!.,;]/g, ' ').replace(/\s+/g, ' ')} `;
  const out: Intent = { understood: [] };
  const say = (s: string) => out.understood.push(s);

  // Día
  const d = new Date(now);
  if (/ pasado manana /.test(t)) { d.setDate(d.getDate() + 2); out.date = iso(d); say('pasado mañana'); }
  else if (/ manana /.test(t) && !/ (por|de|esta) (la )?manana /.test(t)) { d.setDate(d.getDate() + 1); out.date = iso(d); say('mañana'); }
  else if (/ ayer /.test(t)) { d.setDate(d.getDate() - 1); out.date = iso(d); say('ayer'); }
  else if (/ hoy /.test(t)) { out.date = iso(d); say('hoy'); }
  else {
    const w = WEEK.findIndex((x) => t.includes(` ${x} `));
    if (w >= 0) { const diff = (w - d.getDay() + 7) % 7; d.setDate(d.getDate() + diff); out.date = iso(d); say(WEEK[w].replace('miercoles', 'miércoles').replace('sabado', 'sábado')); }
  }

  // Horas: «de 14 a 18», «entre las 16:00 y las 20», «desde las 18», «hasta las 16», «a las 21», franjas del día
  const H = '(\\d{1,2})(?::(\\d{2})|h| ?horas?)?';
  let m = t.match(new RegExp(`(?:de|entre)(?: las?)? ${H} (?:a|y|hasta)(?: las?)? ${H}`));
  const hr = (h: string) => Math.max(0, Math.min(24, Number(h)));
  if (m) { out.from = hr(m[1]); out.to = hr(m[3]); if (out.to <= out.from) out.to = Math.min(24, out.to + 12 > out.from ? out.to + 12 : 24); }
  else if ((m = t.match(new RegExp(`(?:desde|a partir de)(?: las?)? ${H}`)))) { out.from = hr(m[1]); out.to = 24; }
  else if ((m = t.match(new RegExp(`(?:hasta|antes de)(?: las?)? ${H}`)))) { out.from = 0; out.to = hr(m[1]); }
  else if ((m = t.match(new RegExp(` a las ${H}`)))) { out.from = hr(m[1]); out.to = Math.min(24, out.from + 1); }
  else if (/ (por|de|esta) (la )?manana /.test(t)) { out.from = 9; out.to = 14; }
  else if (/ (mediodia|al mediodia) /.test(t)) { out.from = 12; out.to = 16; }
  else if (/ (por|de|esta) (la )?tarde /.test(t)) { out.from = 15; out.to = 20; }
  else if (/ (por|de|esta) (la )?noche /.test(t)) { out.from = 20; out.to = 24; }
  else if (/ todo el dia /.test(t)) { out.from = 0; out.to = 24; }
  if (out.from != null) say(out.from === 0 && out.to === 24 ? 'todo el día' : `de ${String(out.from).padStart(2, '0')}:00 a ${out.to === 24 ? '23:59' : `${String(out.to).padStart(2, '0')}:00`}`);

  // Mercados
  const types: MarketType[] = [];
  const add = (k: MarketType) => { if (!types.includes(k)) types.push(k); };
  if (/ (tiros? a puerta|a puerta|entre palos|remates? a puerta) /.test(t)) add('puerta');
  if (/ (remates?|tiros?)(?! a puerta) /.test(t.replace(/tiros? a puerta|remates? a puerta/g, ''))) add('remates');
  if (/ (tarjetas?|amarillas?|amonestacion)/.test(t)) add('tarjetas');
  if (/ (corners?|corner|saques? de esquina)/.test(t)) add('corners');
  if (/ (ambos marcan|ambos equipos marcan|btts)/.test(t)) add('ambos');
  if (/ (goles|gol |over|under|mas de \d+[.,]?\d* goles|menos de \d+[.,]?\d* goles)/.test(t)) add('goles');
  if (/ (gana|ganador|ganar|victoria|resultado|1x2|quien gana|favorito|empate|doble oportunidad)/.test(t)) add('resultado');
  if (/ (jugador|jugadores|goleador|marcador|que marque|anotador)/.test(t)) add('jugador');
  if (types.length) { out.types = types; }

  // Tamaño de la combinada
  if ((m = t.match(/ (\d+|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez) (selecciones|apuestas|picks|eventos|partidos|patas|mercados)/))) out.n = num(m[1]);
  else if ((m = t.match(/ (?:combinada|combi) de (\d+|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez) /))) out.n = num(m[1]);
  else if (/ triple /.test(t)) out.n = 3;
  else if (/ doble /.test(t) && !/ doble oportunidad /.test(t)) out.n = 2;
  if (out.n) { out.n = Math.max(1, Math.min(10, out.n)); say(`${out.n} selecciones`); }

  // Riesgo / cuota
  if ((m = t.match(/ cuota(?: de| a| sobre| alrededor de| aproximada de)? (\d+(?:[.,]\d+)?)/)) || (m = t.match(/ a (\d+(?:[.,]\d+)?) de cuota /))) out.odds = Number(m[1].replace(',', '.'));
  if (/ (segura|seguro|segurisima|conservadora|tranquila|facil|bajo riesgo|poco riesgo)/.test(t)) out.level = 'segura';
  else if (/ (arriesgada|atrevida|loca|alto riesgo|mucho riesgo|cuota alta|que pague|pague mucho|bombazo)/.test(t)) out.level = 'atrevida';
  else if (/ (equilibrada|normal|media)/.test(t)) out.level = 'equilibrada';
  if (out.odds && out.odds > 1) {
    // con cuota objetivo: si no dicen cuántas, calculamos las selecciones a partir del nivel
    const tgt = LEVELS.find((l) => l.id === (out.level || 'equilibrada'))!.target;
    if (!out.n) out.n = Math.max(1, Math.min(10, Math.round(Math.log(out.odds) / Math.log(1 / tgt))));
    if (!out.level) out.level = 'equilibrada';
    say(`cuota ~${out.odds}${out.understood.some((u) => u.endsWith('selecciones')) ? '' : ` → ${out.n} selecciones`}`);
  }
  if (out.level) say(LEVELS.find((l) => l.id === out.level)!.label.toLowerCase());
  if (/ (mismo partido|un solo partido|un partido solo|del partido)/.test(t)) out.pm = 10;
  else if (/ (partidos distintos|distintos partidos|diferentes partidos|uno por partido|una por partido)/.test(t)) { out.pm = 1; say('una por partido'); }
  return out;
}

const STOP = new Set(['club', 'futbol', 'deportivo', 'real', 'union', 'sporting', 'atletico', 'city', 'united', 'liga', 'league', 'division', 'grupo', 'primera', 'segunda', 'tercera', 'federacion', 'copa', 'cup', 'serie', 'football', 'regional', 'preferente', 'honor', 'categoria', 'jornada', 'partido', 'partidos', 'combinada', 'tarjetas', 'corners', 'goles', 'remates', 'tiros', 'puerta', 'jugador', 'manana', 'tarde', 'noche', 'segura', 'cuota', 'equipo', 'equipos']);
const tokens = (s: string) => nrm(s).replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter((w) => w.length >= 4 && !STOP.has(w));
const COUNTRY: Record<string, string> = { espanol: 'Spain', espanola: 'Spain', espana: 'Spain', ingles: 'England', inglesa: 'England', inglaterra: 'England', italiano: 'Italy', italiana: 'Italy', italia: 'Italy', aleman: 'Germany', alemana: 'Germany', alemania: 'Germany', frances: 'France', francesa: 'France', francia: 'France', portugues: 'Portugal', portuguesa: 'Portugal', holandesa: 'Netherlands', holanda: 'Netherlands', belga: 'Belgium', turca: 'Turkey', escocesa: 'Scotland', argentina: 'Argentina', brasil: 'Brazil', brasilena: 'Brazil', mexicana: 'Mexico', mexico: 'Mexico' };
const LEAGUE_ALIAS: [RegExp, RegExp][] = [
  [/ (la ?liga|liga espanola|primera espanola|primera division) /, /laliga|primera division|la liga/], [/ (premier) /, /premier league/], [/ (serie a|calcio) /, /serie a/],
  [/ (bundesliga) /, /bundesliga/], [/ (ligue 1|liga francesa) /, /ligue 1/], [/ (champions) /, /champions/], [/ (europa league) /, /europa league/],
  [/ (segunda espanola|la ?liga 2|hypermotion|segunda division) /, /laliga 2|segunda division|hypermotion/], [/ (primera (rfef|federacion)) /, /primera (rfef|federacion)/],
  [/ (segunda (rfef|federacion)) /, /segunda (rfef|federacion)/], [/ (tercera( federacion| rfef)?) /, /tercera/],
];

/** Busca ligas, partido/equipo y jugadores mencionados entre los datos cargados. */
export function resolveEntities(raw: string, fixtures: Fixture[], players: string[]) {
  const t = ` ${nrm(raw).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ')} `;
  const words = new Set(tokens(raw));
  // Ligas
  const leagues = new Map<number, string>();
  for (const f of fixtures) {
    const ln = nrm(f.league.name);
    const alias = LEAGUE_ALIAS.some(([q, l]) => q.test(t) && l.test(ln));
    const country = Object.entries(COUNTRY).some(([w, c]) => t.includes(` ${w} `) && f.league.country === c && / (liga|primera|futbol|partidos) /.test(t) && !/ (segunda|tercera) /.test(t) ? /primera|laliga|premier|serie a|bundesliga|ligue 1|liga portugal|eredivisie|super lig|premiership|primeira/.test(ln) : false);
    const byName = tokens(f.league.name).some((w) => words.has(w) && w.length >= 6);
    if (alias || country || byName) leagues.set(f.league.id, f.league.name);
  }
  // Equipos → partidos
  const teamHit = (name: string) => { const tk = tokens(name); return tk.length > 0 && tk.some((w) => words.has(w)); };
  const matches = fixtures.filter((f) => teamHit(f.home.name) || teamHit(f.away.name));
  const teams = [...new Set(matches.flatMap((f) => [f.home.name, f.away.name].filter(teamHit)))];
  // Jugadores: nombre completo o apellido distintivo
  const found = players.filter((p) => { const tk = tokens(p); return tk.length > 0 && (t.includes(` ${nrm(p)} `) || tk.some((w) => w.length >= 4 && words.has(w) && players.filter((q) => tokens(q).includes(w)).length === 1)); });
  return { leagues: [...leagues.keys()], leagueNames: [...new Set(leagues.values())], matches, teams, players: found };
}
