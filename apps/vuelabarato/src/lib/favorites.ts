import type { SavedSearch, SearchQuery } from './types'
import { savedStore, settingsStore } from './store'
import { getProvider } from './providers'
import { today } from './format'

export const queryKey = (q: SearchQuery) => JSON.stringify([q.origins, q.destinations, q.departFrom, q.departTo, q.oneWay, q.nightsMin, q.nightsMax, q.directOnly, q.maxPrice])

export function isSaved(q: SearchQuery) {
  return savedStore.get().some((s) => queryKey(s.query) === queryKey(q))
}

export function toggleSaved(q: SearchQuery, label: string, best: number | null) {
  const k = queryKey(q)
  const cur = savedStore.get()
  if (cur.some((s) => queryKey(s.query) === k)) { savedStore.set(cur.filter((s) => queryKey(s.query) !== k)); return false }
  const s: SavedSearch = { id: String(Date.now()), label, query: q, createdAt: Date.now(), lastPrice: best, history: best != null ? [{ t: Date.now(), price: best }] : [] }
  savedStore.set([s, ...cur].slice(0, 30))
  return true
}

export function removeSaved(id: string) { savedStore.set(savedStore.get().filter((s) => s.id !== id)) }

const lastCheck = () => Number(localStorage.getItem('vb.lastCheck') || 0)

/**
 * Revisa los precios de las búsquedas guardadas (al abrir la app; sin push remotas, que exigirían backend).
 * Devuelve las que han bajado.
 */
export async function checkPrices(force = false): Promise<SavedSearch[]> {
  if (!force && Date.now() - lastCheck() < 3 * 3600_000) return []
  try { localStorage.setItem('vb.lastCheck', String(Date.now())) } catch { /* nada */ }
  const provider = await getProvider(settingsStore.get().demo)
  const list = savedStore.get()
  const dropped: SavedSearch[] = []
  const updated: SavedSearch[] = []
  for (const s of list.slice(0, 8)) {
    if (s.query.departTo < today()) { updated.push(s); continue }
    const q = { ...s.query, departFrom: s.query.departFrom < today() ? today() : s.query.departFrom }
    try {
      const r = await provider.searchCheapest(q)
      const best = r[0]?.price ?? null
      const next: SavedSearch = { ...s, history: best != null ? [...s.history, { t: Date.now(), price: best }].slice(-40) : s.history, dropped: undefined }
      if (best != null && s.lastPrice != null && best < s.lastPrice - 1) { next.dropped = Math.round(s.lastPrice - best); dropped.push(next) }
      next.lastPrice = best ?? s.lastPrice
      updated.push(next)
    } catch { updated.push(s) }
  }
  savedStore.set([...updated, ...list.slice(8)])
  if (dropped.length) notify(dropped)
  return dropped
}

async function notify(list: SavedSearch[]) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return
    const reg = await navigator.serviceWorker?.getRegistration()
    const body = list.map((s) => `${s.label}: −${s.dropped} €`).join('\n')
    if (reg) await reg.showNotification('📉 ¡Ha bajado el precio!', { body, icon: '/icon-192.png', tag: 'vb-drop' })
    else new Notification('📉 ¡Ha bajado el precio!', { body, icon: '/icon-192.png' })
  } catch { /* el aviso dentro de la app ya basta */ }
}
