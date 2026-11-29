// Intérprete de peticiones en texto libre para la combinada. Todo local: solo usa los partidos, ligas y jugadores cargados.
import type { Fixture } from '../api';
import { LEVELS, type Level, type MarketType } from './combo';

export const nrm = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Arregla faltas típicas de escribir rápido o dictar por voz antes de interpretar. */
export function fixTypos(raw: string) {
  let t = ` ${nrm(raw).replace(/[¿?¡!,;()"']/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ')} `;
  const R: [RegExp, string][] = [
    [/ (code|codes|coda|couta|cuta|quota|kuota|cota|cotas|cuotas|cuote) /g, ' cuota '],
    [/ (compartidos?|con partido|compartid) /g, ' con partidos '],
    [/ (jerez|xeres|jeres|el jerez) /g, ' xerez '],
    [/ (premiere?|premie|premiers|primer league|premier lig|premierleague|la premier league) /g, ' premier '],
    [/ (la liga|liga santander|liga ea sports) /g, ' laliga '],
    [/ (bundes) /g, ' bundesliga '],
    [/ (corneres|corne|cornes|korner|korners|corners?) /g, ' corners '],
    [/ (tarjeta|targeta|targetas|amarilla|amarillas) /g, ' tarjetas '],
    [/ (tiro|tiros) a porteria /g, ' tiros a puerta '], [/ disparos? a puerta /g, ' tiros a puerta '], [/ disparos? /g, ' remates '],
    [/ over /g, ' mas de '], [/ under /g, ' menos de '],
    [/ (selecion|seleciones|seleccion|seleccione|selecione|seleccionadas?|seleccionados?|selecionadas?|elecciones|patas|eventos|picks?|apuestas) /g, ' selecciones '],
    [/ (limite|limites) /g, ' limite '], [/ (maximo|max|como maximo|hasta) (\d+|una|uno|dos|tres) por partido /g, ' $2 por partido '],
    [/ (combi|conbinada|combinado|combinacion) /g, ' combinada '],
    [/ esta tarde /g, ' por la tarde '], [/ (esta noche|de noche) /g, ' por la noche '],
  ];
  // dos pasadas: así se corrigen también palabras seguidas
  for (let k = 0; k < 2; k++) for (const [re, to] of R) t = t.replace(re, to);
  const W: Record<string, number> = { uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, quince: 15, veinte: 20 };
  t = t.replace(/ cuota (?:de |a |sobre |alrededor de |aproximada de )?(uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|quince|veinte) /g, (_, w: string) => ` cuota ${W[w]} `);
  t = t.replace(/ x(\d+(?:[.,]\d+)?) /g, ' cuota $1 ');
  return t;
}
/** Distancia de edición (para nombres mal escritos). */
function lev(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const near = (w: string, words: Set<string>) => words.has(w) || (w.length >= 6 && [...words].some((x) => x.length >= 6 && !STOP.has(x) && lev(w, x) <= (w.length >= 8 ? 2 : 1)));
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const NUM: Record<string, number> = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };
const num = (w: string) => (/^\d+$/.test(w) ? Number(w) : NUM[w]);
const WEEK = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

export type Intent = {
  date?: string; from?: number; to?: number; types?: MarketType[]; n?: number; level?: Level; pm?: number; odds?: number;
  weekend?: boolean; stake?: number; mine?: boolean; favLeagues?: boolean; live?: boolean; fresh?: boolean;
  /** «quita…»: lo nombrado se quita en vez de ponerse */ remove?: boolean; removeTypes?: MarketType[]; nDelta?: number;
  understood: string[];
};
const NW = '(\\d+|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)';

/** Parte general: día, horas, mercados, tamaño, riesgo. */
export function parseIntent(raw: string, now = new Date()): Intent {
  const t = fixTypos(raw);
  const out: Intent = { understood: [] };
  const say = (s: string) => out.understood.push(s);

  // Día
  const d = new Date(now);
  if (/ pasado manana /.test(t)) { d.setDate(d.getDate() + 2); out.date = iso(d); say('pasado mañana'); }
  else if (/ manana /.test(t) && !/ (por|de|esta) (la )?manana /.test(t)) { d.setDate(d.getDate() + 1); out.date = iso(d); say('mañana'); }
  else if (/ ayer /.test(t)) { d.setDate(d.getDate() - 1); out.date = iso(d); say('ayer'); }
  else if (/ hoy /.test(t)) { out.date = iso(d); say('hoy'); }
  else if (/ (fin de semana|finde|fin de sem) /.test(t)) { out.weekend = true; say('fin de semana'); }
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
  if (/ (faltas?|faltas cometidas|faltas recibidas) /.test(t)) add('faltas');
  if (/ (primera parte|1 parte|1a parte|1ª parte|descanso|segunda parte|2a parte|2ª parte|por partes|medio tiempo) /.test(t)) add('mitad');
  if (/ (goles|gol |over|under|mas de \d+[.,]?\d* goles|menos de \d+[.,]?\d* goles)/.test(t)) add('goles');
  if (/ (gana|ganador|ganar|victoria|resultado|1x2|quien gana|favorito|empate|doble oportunidad)/.test(t)) add('resultado');
  if (/ (jugador|jugadores|goleador|marcador|que marque|anotador)/.test(t)) add('jugador');
  if (types.length) out.types = types;
  // Cambios parciales: «quita el partido del Arsenal», «quita los córners», «una selección más / menos»
  if (/ (quita|quitame|quitar|quitale|elimina|eliminar|borra|borrar|saca|sacar|descarta|descartar|fuera|sin) /.test(t) && !/ sin limite /.test(t)) {
    out.remove = true;
    if (out.types) { out.removeTypes = out.types; out.types = undefined; say(`sin ${out.removeTypes.join(', ')}`); }
  }
  if (/ ((una|otra) (seleccion|selecciones) mas|(anade|pon|mete) (una|otra)( seleccion| selecciones)?|una mas) /.test(t)) { out.nDelta = 1; say('+1 selección'); }
  else if (/ (una (seleccion|selecciones) menos|una menos|(quita|quitame) una( seleccion| selecciones)?) /.test(t)) { out.nDelta = -1; say('−1 selección'); }

  // Tamaño de la combinada: «7 selecciones», «selecciones 6», «combinada de/con 5», «con 5», «triple»…
  const NOTN = '(?! ?(?:€|euros?|eur|pavos|por partido|goles|gol|corners|tarjetas|remates|tiros|cuota|horas?|h |:))';
  // quitamos horas, cuota e importes para no confundir números
  const tn = t.replace(new RegExp(` (?:de|entre)(?: las?)? ${H} (?:a|y|hasta)(?: las?)? ${H}`, 'g'), ' ').replace(new RegExp(` (?:desde|a partir de|hasta|antes de|a|de) las? ${H}`, 'g'), ' ').replace(/ cuota (?:de |a )?\d+(?:[.,]\d+)? /g, ' ').replace(/ \d+(?:[.,]\d+)? ?(?:€|euros?|eur) /g, ' ').replace(/\s+/g, ' ');
  if ((m = tn.match(new RegExp(` ${NW} selecciones `)))) out.n = num(m[1]);
  else if ((m = tn.match(new RegExp(` selecciones (?:de |con )?${NW} `)))) out.n = num(m[1]);
  else if ((m = tn.match(new RegExp(` combinada (?:de |con )?${NW} ${NOTN}`)))) out.n = num(m[1]);
  else if ((m = ` ${tn} `.match(new RegExp(` (?:con|de) ${NW} ${NOTN}`)))) out.n = num(m[1]);
  else if (/ triple /.test(t)) out.n = 3;
  else if (/ doble /.test(t) && !/ doble oportunidad /.test(t)) out.n = 2;
  if (out.n) { out.n = Math.max(1, Math.min(10, out.n)); say(`${out.n} selecciones`); }

  // Por partido: «2 por partido», «una por partido», «sin límite», «mismo partido»
  if ((m = t.match(new RegExp(` ${NW} por partido `)))) out.pm = Math.min(10, num(m[1]) || 1);
  else if (/ (sin limite|todas las que quieras por partido|las que sean por partido) /.test(t)) out.pm = 10;
  // Importe: «10 €», «20 euros», «apuesto 15»
  if ((m = t.match(/ (\d+(?:[.,]\d+)?) ?(?:€|euros?|eur|pavos|napos) /)) || (m = t.match(/ (?:apuesto|apostar|apuesta de|meto|meter) (\d+(?:[.,]\d+)?) /))) { out.stake = Number(m[1].replace(',', '.')); say(`${String(out.stake).replace('.', ',')} €`); }
  if (/ mis equipos /.test(t)) { out.mine = true; say('mis equipos'); }
  if (/ (mis ligas|ligas favoritas|mis favoritas|mis favoritos) /.test(t)) { out.favLeagues = true; say('mis ligas'); }
  if (/ (en vivo|en directo|en juego|ya empezados) /.test(t)) { out.live = true; say('incluye en juego'); }
  if (/ (de cero|desde cero|empezar de nuevo|borra(r)? (los )?filtros|nueva combinada) /.test(t)) out.fresh = true;
  if (/ (todos los mercados|cualquier mercado|de todo|todo tipo) /.test(t)) out.types = ['resultado', 'goles', 'ambos', 'mitad', 'corners', 'tarjetas', 'faltas', 'remates', 'puerta', 'jugador'];

  // Riesgo / cuota
  if ((m = t.match(/ cuota(?: de| a| sobre| alrededor de| aproximada de)? (\d+(?:[.,]\d+)?)/)) || (m = t.match(/ a (\d+(?:[.,]\d+)?) de cuota /))) out.odds = Number(m[1].replace(',', '.'));
  if (/ (segura|seguro|segurisima|conservadora|tranquila|facil|bajo riesgo|poco riesgo)/.test(t)) out.level = 'segura';
  else if (/ (arriesgada|atrevida|loca|alto riesgo|mucho riesgo|cuota alta|que pague|pague mucho|bombazo)/.test(t)) out.level = 'atrevida';
  else if (/ (equilibrada|normal|media)/.test(t)) out.level = 'equilibrada';
  if (out.odds && out.odds > 1) say(`cuota ~${String(out.odds).replace('.', ',')}`); else out.odds = undefined;
  if (out.level) say(LEVELS.find((l) => l.id === out.level)!.label.toLowerCase());
  if (out.pm == null && / (mismo partido|un solo partido|un partido solo)/.test(t)) out.pm = 10;
  else if (out.pm == null && / (partidos distintos|distintos partidos|diferentes partidos)/.test(t)) out.pm = 1;
  if (out.pm) say(out.pm >= 10 ? 'sin límite por partido' : out.pm === 1 ? 'una por partido' : `hasta ${out.pm} por partido`);
  return out;
}

const STOP = new Set(['gana', 'ganar', 'ganador', 'victoria', 'empate', 'marca', 'marcan', 'marque', 'ambos', 'total', 'menos', 'doble', 'oportunidad', 'apuesta', 'apuestas', 'selecciones', 'hoy', 'contra', 'vs', 'local', 'visitante', 'primera parte', 'segunda', 'parte', 'falta', 'faltas', 'tarjeta', 'corner', 'remate', 'tiro', 'over', 'under', 'club', 'futbol', 'deportivo', 'real', 'union', 'sporting', 'atletico', 'city', 'united', 'liga', 'league', 'division', 'grupo', 'primera', 'segunda', 'tercera', 'federacion', 'copa', 'cup', 'serie', 'football', 'regional', 'preferente', 'honor', 'categoria', 'jornada', 'partido', 'partidos', 'combinada', 'tarjetas', 'corners', 'goles', 'remates', 'tiros', 'puerta', 'jugador', 'manana', 'tarde', 'noche', 'segura', 'cuota', 'equipo', 'equipos']);
const tokens = (s: string) => nrm(s).replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter((w) => w.length >= 4 && !STOP.has(w));
const COUNTRY: Record<string, string> = { espanol: 'Spain', espanola: 'Spain', espana: 'Spain', ingles: 'England', inglesa: 'England', inglaterra: 'England', italiano: 'Italy', italiana: 'Italy', italia: 'Italy', aleman: 'Germany', alemana: 'Germany', alemania: 'Germany', frances: 'France', francesa: 'France', francia: 'France', portugues: 'Portugal', portuguesa: 'Portugal', holandesa: 'Netherlands', holanda: 'Netherlands', belga: 'Belgium', turca: 'Turkey', escocesa: 'Scotland', argentina: 'Argentina', brasil: 'Brazil', brasilena: 'Brazil', mexicana: 'Mexico', mexico: 'Mexico' };
const LEAGUE_ALIAS: [RegExp, RegExp][] = [
  [/ (la ?liga|liga espanola|primera espanola|primera division) /, /laliga|primera division|la liga/], [/ (premier) /, /premier league/], [/ (serie a|calcio) /, /serie a/],
  [/ (bundesliga) /, /bundesliga/], [/ (ligue 1|liga francesa) /, /ligue 1/], [/ (champions) /, /champions/], [/ (europa league) /, /europa league/],
  [/ (segunda espanola|la ?liga 2|hypermotion|segunda division) /, /laliga 2|segunda division|hypermotion/], [/ (primera (rfef|federacion)) /, /primera (rfef|federacion)/],
  [/ (segunda (rfef|federacion)) /, /segunda (rfef|federacion)/], [/ (tercera( federacion| rfef)?) /, /tercera/],
];

/** Busca ligas, partido/equipo y jugadores mencionados entre los datos cargados. */
export function resolveEntities(raw: string, fixtures: Fixture[], players: string[], knownLeagues: { name: string; country: string }[] = []) {
  const t = fixTypos(raw).replace(/[^a-z0-9 ]+/g, ' ');
  const words = new Set(tokens(t));
  // Ligas
  const leagues = new Map<number, string>();
  for (const f of fixtures) {
    const ln = nrm(f.league.name);
    const alias = LEAGUE_ALIAS.some(([q, l]) => q.test(t) && l.test(ln));
    const country = Object.entries(COUNTRY).some(([w, c]) => t.includes(` ${w} `) && f.league.country === c && / (liga|primera|futbol|partidos) /.test(t) && !/ (segunda|tercera) /.test(t) ? /primera|laliga|premier|serie a|bundesliga|ligue 1|liga portugal|eredivisie|super lig|premiership|primeira/.test(ln) : false);
    const byName = tokens(f.league.name).some((w) => w.length >= 6 && near(w, words));
    if (alias || country || byName) leagues.set(f.league.id, f.league.name);
  }
  // Equipos → partidos
  const teamHit = (name: string) => { const tk = tokens(name); return tk.length > 0 && tk.some((w) => near(w, words)); };
  const matches = fixtures.filter((f) => teamHit(f.home.name) || teamHit(f.away.name));
  const teams = [...new Set(matches.flatMap((f) => [f.home.name, f.away.name].filter(teamHit)))];
  // Jugadores: nombre completo o apellido distintivo
  const found = players.filter((p) => { const tk = tokens(p); return tk.length > 0 && (t.includes(` ${nrm(p)} `) || tk.some((w) => w.length >= 4 && near(w, words) && players.filter((q) => tokens(q).includes(w)).length === 1)); });
  // Ligas nombradas que no tienen partidos en lo cargado
  const missing = knownLeagues.filter((l) => {
    const ln = nrm(l.name);
    const named = LEAGUE_ALIAS.some(([q, re]) => q.test(t) && re.test(ln)) || tokens(l.name).some((w) => w.length >= 6 && near(w, words));
    return named && ![...leagues.values()].some((n) => nrm(n) === ln);
  }).map((l) => l.name);
  return { leagues: [...leagues.keys()], leagueNames: [...new Set(leagues.values())], matches, teams, players: found, missing: [...new Set(missing)].slice(0, 3) };
}
