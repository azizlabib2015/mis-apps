// Estado único de filtros de GoalVision, compartido por «Partidos» y «Combinadas».
// Se guarda en la sesión y en el perfil, así que no se pierde al cambiar de pestaña ni al alternar texto y filtros a mano.
// Claves (todas texto, como en la dirección):
//   date  día (YYYY-MM-DD o «finde») · de/a  franja horaria · ligas  ids separados por comas · pt  partidos · jug  jugadores (|)
//   eq  equipo (texto) · st  estado (all|live|upcoming|finished) · fav  mis ligas · mis  mis equipos · pend  0 = incluir empezados
//   xi  XI confirmado · arb  alerta árbitro · ev  solo partidos con valor · mk  mercados · n  selecciones · nivel · pm  por partido
//   cuota  cuota objetivo · imp  importe · fix  selecciones fijadas (|)
import { useSyncExternalStore } from 'react';
import { getPref, setPref } from './auth';

export type FilterMap = Record<string, string>;
const SKEY = 'gv.filters';
/** Claves que no se guardan en el perfil (dependen del día o de una búsqueda concreta). */
const VOLATILE = ['pt', 'fix', 'jug', 'eq'];

let state: FilterMap = (() => {
  try { const s = sessionStorage.getItem(SKEY); if (s) return JSON.parse(s) as FilterMap; } catch { /* */ }
  const saved = getPref<FilterMap>('filters');
  return saved && typeof saved === 'object' ? { ...saved } : {};
})();
let changedKeys: string[] = [];
let changedAt = 0;
const subs = new Set<() => void>();
let params = new URLSearchParams(state);

function emit() {
  params = new URLSearchParams(state);
  try { sessionStorage.setItem(SKEY, JSON.stringify(state)); } catch { /* */ }
  setPref('filters', Object.fromEntries(Object.entries(state).filter(([k]) => !VOLATILE.includes(k) && k !== 'date')));
  subs.forEach((f) => f());
}

/** Cambia varias claves a la vez (null o '' borra). `flash` marca las claves para resaltarlas en la interfaz. */
export function setFilters(o: Record<string, string | null | undefined>, opts: { flash?: boolean } = {}) {
  const next = { ...state }; const changed: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined) continue;
    if (v == null || v === '') { if (k in next) { delete next[k]; changed.push(k); } }
    else if (next[k] !== v) { next[k] = v; changed.push(k); }
  }
  if (!changed.length) return;
  state = next;
  if (opts.flash) { changedKeys = changed; changedAt = Date.now(); }
  emit();
}
export const getFilters = () => params;
export const clearFilters = (keep: string[] = []) => { state = Object.fromEntries(Object.entries(state).filter(([k]) => keep.includes(k))); emit(); };
/** Claves cambiadas por el asistente en el último segundo (para el destello amarillo). */
export const flashed = (k: string) => Date.now() - changedAt < 1200 && changedKeys.includes(k);

/** Importa filtros que llegan en la dirección (enlaces antiguos o compartidos): ?liga= ?date= ?xi=… */
export function importFromUrl(sp: URLSearchParams) {
  const o: Record<string, string> = {};
  sp.forEach((v, k) => { if (k === 'liga') o.ligas = v; else if (k !== 'v' && k !== 'nocache') o[k] = v; });
  if (Object.keys(o).length) setFilters(o);
  return Object.keys(o).length > 0;
}

/** Hook: filtros actuales (como URLSearchParams, para leer con .get/.has) y función para cambiarlos. */
export function useFilters(): [URLSearchParams, typeof setFilters] {
  const p = useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => params);
  return [p, setFilters];
}

/** Número de filtros activos (para el chip «Filtros (N)»). */
export function activeCount(p: URLSearchParams, scope: 'partidos' | 'combinadas') {
  const keys = scope === 'partidos'
    ? ['ligas', 'de', 'st', 'fav', 'xi', 'arb', 'ev', 'eq']
    : ['ligas', 'de', 'pt', 'jug', 'eq', 'fav', 'mis', 'mk', 'n', 'nivel', 'pm', 'cuota'];
  return keys.filter((k) => p.has(k) && !(k === 'de' && p.get('de') === '0' && (p.get('a') ?? '24') === '24') && !(k === 'st' && p.get('st') === 'all')).length;
}

// ---- Filtros guardados (presets) en el perfil ----
export type Preset = { name: string; f: FilterMap };
export const getPresets = (): Preset[] => getPref<Preset[]>('presets') || [];
export function savePreset(name: string) {
  const f = Object.fromEntries(Object.entries(state).filter(([k]) => !VOLATILE.includes(k) && k !== 'date'));
  setPref('presets', [...getPresets().filter((p) => p.name !== name), { name, f }].slice(-8));
}
export const deletePreset = (name: string) => setPref('presets', getPresets().filter((p) => p.name !== name));
export const applyPreset = (p: Preset) => { const keep = ['date', 'imp']; state = { ...Object.fromEntries(Object.entries(state).filter(([k]) => keep.includes(k))), ...p.f }; changedKeys = Object.keys(p.f); changedAt = Date.now(); emit(); };

const isoD = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** «finde» → sábado y domingo (los de esta semana, o solo hoy si ya es domingo). */
export function resolveDays(raw: string | null, today: string) {
  if (!raw) return [today];
  if (raw !== 'finde') return [raw];
  const d = new Date(`${today}T12:00:00`), dow = d.getDay();
  const sat = new Date(d); sat.setDate(d.getDate() + (dow === 0 ? -1 : 6 - dow));
  const sun = new Date(sat); sun.setDate(sat.getDate() + 1);
  return [isoD(sat), isoD(sun)].filter((x) => x >= today);
}
/** Ligas regionales (La Preferente: 700000 + competición): sin estadísticas detalladas. */
export const isRegionalLeague = (id: number) => id >= 700000 && id < 900000;
