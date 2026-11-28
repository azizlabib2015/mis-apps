// Favoritos (jugadores, equipos y ligas) guardados en el navegador y compartidos entre pantallas.
import { useSyncExternalStore } from 'react';

export type FavPlayer = { id: string; name: string; photo: string | null; team?: string };
export type FavTeam = { id: string; name: string; logo: string | null; league?: string };
export type FavComp = { id: number; name: string; country: string };
type State = { players: FavPlayer[]; teams: FavTeam[]; leagues: number[]; comps: FavComp[] };

const KEYS = { players: 'gv.favPlayers', teams: 'gv.favTeams', leagues: 'gv.favLeagues', comps: 'gv.favComps' } as const;
const DEFAULT_LEAGUES = [140, 39, 2];
const read = <T,>(k: string, d: T): T => { try { const s = localStorage.getItem(k); return s ? (JSON.parse(s) as T) : d; } catch { return d; } };
let state: State = { players: read(KEYS.players, []), teams: read(KEYS.teams, []), leagues: read(KEYS.leagues, DEFAULT_LEAGUES), comps: read(KEYS.comps, []) };
const subs = new Set<() => void>();
function set<K extends keyof State>(k: K, v: State[K]) {
  state = { ...state, [k]: v };
  try { localStorage.setItem(KEYS[k], JSON.stringify(v)); } catch { /* sin almacenamiento */ }
  subs.forEach((f) => f());
}
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => {
  const k = (Object.keys(KEYS) as (keyof State)[]).find((x) => KEYS[x] === e.key);
  if (k) { state = { ...state, [k]: read(KEYS[k], state[k]) }; subs.forEach((f) => f()); }
});

export function useFavs() {
  const s = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
  return {
    ...s,
    hasPlayer: (id: string) => s.players.some((p) => p.id === id),
    togglePlayer: (p: FavPlayer) => set('players', s.players.some((x) => x.id === p.id) ? s.players.filter((x) => x.id !== p.id) : [...s.players, p]),
    hasTeam: (id: string) => s.teams.some((t) => t.id === id),
    toggleTeam: (t: FavTeam) => set('teams', s.teams.some((x) => x.id === t.id) ? s.teams.filter((x) => x.id !== t.id) : [...s.teams, t]),
    hasLeague: (id: number) => s.leagues.includes(id),
    toggleLeague: (id: number, comp?: FavComp) => {
      const on = s.leagues.includes(id);
      set('leagues', on ? s.leagues.filter((x) => x !== id) : [...s.leagues, id]);
      if (comp) set('comps', on ? state.comps.filter((c) => c.id !== id) : [...state.comps.filter((c) => c.id !== id), comp]);
    },
  };
}

/** Lectura directa (fuera de React), p. ej. para pedir los partidos de las ligas regionales favoritas. */
export const favSnapshot = () => state;

// ---- sincronización con el perfil ----
export type FavData = State;
export const exportFavs = (): FavData => ({ ...state });
/** Sustituye todos los favoritos (al entrar o salir de un perfil). */
export function importFavs(d: Partial<FavData> | null) {
  const next: State = { players: d?.players ?? [], teams: d?.teams ?? [], leagues: d?.leagues ?? DEFAULT_LEAGUES, comps: d?.comps ?? [] };
  (Object.keys(KEYS) as (keyof State)[]).forEach((k) => { try { localStorage.setItem(KEYS[k], JSON.stringify(next[k])); } catch { /* */ } });
  state = next; subs.forEach((f) => f());
}
/** Avisa cuando cambian los favoritos. */
export const onFavsChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
