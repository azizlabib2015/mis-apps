import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Airport } from './types'
import { nearest, type Near } from './geo'
import { getAirport } from './airports'
import { useSettings } from './store'

export type LocState = 'idle' | 'asking' | 'ok' | 'denied' | 'unavailable'

/**
 * Aeropuerto de origen: el elegido a mano manda; si no, el más cercano a la ubicación (Haversine sobre OurAirports).
 * Si no hay permiso ni GPS, la app sigue funcionando con selección manual.
 */
export function useOrigin(airports: Airport[]) {
  const [settings, setSettings] = useSettings()
  const [loc, setLoc] = useState<LocState>(settings.lastLocation ? 'ok' : 'idle')

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) { setLoc('unavailable'); return }
    setLoc('asking')
    navigator.geolocation.getCurrentPosition(
      (p) => { setLoc('ok'); setSettings({ lastLocation: { lat: p.coords.latitude, lon: p.coords.longitude, t: Date.now() }, locationAsked: true }) },
      (e) => { setLoc(e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable'); setSettings({ locationAsked: true }) },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 30 * 60_000 },
    )
  }, [setSettings])

  // Si ya dio permiso antes, se refresca la ubicación en silencio al abrir
  useEffect(() => {
    if (!settings.locationAsked || !settings.lastLocation) return
    navigator.permissions?.query({ name: 'geolocation' as PermissionName }).then((s) => { if (s.state === 'granted') locate() }).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const near: Near[] = useMemo(() => {
    const l = settings.lastLocation
    if (!l || !airports.length) return []
    return nearest(airports, l.lat, l.lon, 6, 600)
  }, [airports, settings.lastLocation])

  const manual = settings.manualOrigin ? getAirport(settings.manualOrigin) || null : null
  const origin: Airport | null = manual || near[0]?.airport || (airports.length ? getAirport('SVQ') || airports[0] : null)

  const multi: Airport[] = useMemo(() => {
    if (!settings.multiOrigin || !origin) return origin ? [origin] : []
    const around = nearest(airports, origin.lat, origin.lon, 6, settings.radiusKm).map((n) => n.airport)
    return around.length ? around : [origin]
  }, [airports, origin, settings.multiOrigin, settings.radiusKm])

  return {
    origin,
    near,
    manual: !!manual,
    loc,
    locate,
    origins: multi,
    pick: (iata: string) => setSettings({ manualOrigin: iata }),
    useLocation: () => { setSettings({ manualOrigin: null }); locate() },
  }
}
export type OriginApi = ReturnType<typeof useOrigin>
