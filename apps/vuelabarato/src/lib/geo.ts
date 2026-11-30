import type { Airport } from './types'

const R = 6371
const rad = (d: number) => (d * Math.PI) / 180

/** Distancia en km entre dos puntos (fórmula de Haversine). */
export function haversine(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const dLat = rad(bLat - aLat)
  const dLon = rad(bLon - aLon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export type Near = { airport: Airport; km: number }

/** Aeropuertos ordenados por cercanía a un punto. */
export function nearest(list: Airport[], lat: number, lon: number, n = 6, maxKm = Infinity): Near[] {
  const out: Near[] = []
  for (const a of list) {
    const km = haversine(lat, lon, a.lat, a.lon)
    if (km <= maxKm) out.push({ airport: a, km })
  }
  out.sort((x, y) => x.km - y.km)
  return out.slice(0, n)
}

/** Puntos de un arco suave (curva de Bézier cuadrática) entre dos coordenadas, para dibujar rutas. */
export function arc(aLat: number, aLon: number, bLat: number, bLon: number, steps = 48): [number, number][] {
  const mLat = (aLat + bLat) / 2
  const mLon = (aLon + bLon) / 2
  const dLat = bLat - aLat
  const dLon = bLon - aLon
  const bend = 0.18
  const cLat = mLat + dLon * bend
  const cLon = mLon - dLat * bend
  const pts: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const u = 1 - t
    pts.push([u * u * aLat + 2 * u * t * cLat + t * t * bLat, u * u * aLon + 2 * u * t * cLon + t * t * bLon])
  }
  return pts
}
