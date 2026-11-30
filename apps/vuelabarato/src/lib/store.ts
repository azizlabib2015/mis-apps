import { useSyncExternalStore } from 'react'
import type { SavedSearch } from './types'

// Guardado local en el navegador (cada persona tiene lo suyo, nada se sube a ningún servidor)
export type Settings = {
  manualOrigin: string | null // IATA elegido a mano (manda sobre la ubicación)
  lastLocation: { lat: number; lon: number; t: number } | null
  locationAsked: boolean
  radiusKm: number // "todos los aeropuertos a menos de X km"
  multiOrigin: boolean
  budget: number
  passengers: number
  demo: boolean // forzar datos de demostración
  reduceMotion: boolean
  routeRadiusKm: number // Ruta Pilla: radio de aeropuertos alternativos
}

const DEFAULTS: Settings = {
  manualOrigin: null, lastLocation: null, locationAsked: false, radiusKm: 150, multiOrigin: false,
  budget: 150, passengers: 1, demo: false, reduceMotion: false, routeRadiusKm: 300,
}

function read<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? { ...fallback as object, ...JSON.parse(v) } as T : fallback } catch { return fallback }
}
function readArr<T>(key: string): T[] {
  try { const v = localStorage.getItem(key); const a = v ? JSON.parse(v) : []; return Array.isArray(a) ? a : [] } catch { return [] }
}
function write(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* modo privado o sin espacio */ }
}

function createStore<T>(get: () => T, key: string) {
  let state = get()
  const subs = new Set<() => void>()
  return {
    get: () => state,
    set(next: T | ((s: T) => T)) {
      state = typeof next === 'function' ? (next as (s: T) => T)(state) : next
      write(key, state)
      subs.forEach((f) => f())
    },
    subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  }
}

export const settingsStore = createStore<Settings>(() => read('vb.settings', DEFAULTS), 'vb.settings')
export const savedStore = createStore<SavedSearch[]>(() => readArr<SavedSearch>('vb.saved'), 'vb.saved')

export function useSettings(): [Settings, (p: Partial<Settings>) => void] {
  const s = useSyncExternalStore(settingsStore.subscribe, settingsStore.get)
  return [s, (p) => settingsStore.set((cur) => ({ ...cur, ...p }))]
}
export function useSaved(): SavedSearch[] {
  return useSyncExternalStore(savedStore.subscribe, savedStore.get)
}

export function resetAll() {
  try { localStorage.removeItem('vb.settings'); localStorage.removeItem('vb.saved'); localStorage.removeItem('vb.cache') } catch { /* nada */ }
  settingsStore.set(DEFAULTS)
  savedStore.set([])
}
