import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { arc } from '../lib/geo'
import type { Airport } from '../lib/types'

export type MapArc = { from: { lat: number; lon: number }; to: { lat: number; lon: number }; kind: 'flight' | 'ground' }
export type MapPin = { lat: number; lon: number; label: string; color?: string }

const TILES = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
const ATTR = '© OpenStreetMap · © CARTO'

/** Mapa con rutas animadas (los arcos se "dibujan" solos) y pines. */
export function RouteMap({ pins, arcs, tall }: { pins: MapPin[]; arcs: MapArc[]; tall?: boolean }) {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!el.current) return
    const map = L.map(el.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false })
    L.tileLayer(TILES, { attribution: ATTR, subdomains: 'abcd', maxZoom: 12 }).addTo(map)
    const bounds = L.latLngBounds([])
    arcs.forEach((a, i) => {
      const pts = a.kind === 'flight' ? arc(a.from.lat, a.from.lon, a.to.lat, a.to.lon) : [[a.from.lat, a.from.lon], [a.to.lat, a.to.lon]] as [number, number][]
      const line = L.polyline(pts, { color: a.kind === 'flight' ? '#ff4f81' : '#39e5a5', weight: a.kind === 'flight' ? 3 : 3, className: `route-arc ${a.kind === 'ground' ? 'ground' : ''}` }).addTo(map)
      const path = line.getElement() as SVGPathElement | undefined
      if (path) path.style.animationDelay = `${i * 0.35}s`
      pts.forEach((p) => bounds.extend(p))
    })
    pins.forEach((p) => {
      L.marker([p.lat, p.lon], { icon: L.divIcon({ className: '', html: `<div class="ap-pin" style="background:${p.color || '#ff4f81'}"></div>`, iconSize: [14, 14], iconAnchor: [7, 7] }) })
        .addTo(map).bindTooltip(p.label, { permanent: pins.length <= 5, direction: 'top', offset: [0, -8], className: 'vb-tip' })
      bounds.extend([p.lat, p.lon])
    })
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 9 })
    else map.setView([40, -3], 5)
    return () => { map.remove() }
  }, [pins, arcs])
  return <div ref={el} className={`map ${tall ? 'tall' : ''}`} />
}

/** Mapa de aeropuertos con pines tocables para elegir origen. */
export function AirportMap({ airports, center, selected, onPick }: { airports: Airport[]; center: { lat: number; lon: number } | null; selected?: string; onPick: (a: Airport) => void }) {
  const el = useRef<HTMLDivElement>(null)
  const pickRef = useRef(onPick)
  pickRef.current = onPick
  useEffect(() => {
    if (!el.current) return
    const map = L.map(el.current, { zoomControl: false, preferCanvas: true })
    L.tileLayer(TILES, { attribution: ATTR, subdomains: 'abcd', maxZoom: 12 }).addTo(map)
    const renderer = L.canvas({ padding: 0.5 })
    for (const a of airports) {
      const sel = a.iata === selected
      L.circleMarker([a.lat, a.lon], { renderer, radius: sel ? 9 : a.large ? 6 : 4.5, color: '#fff', weight: sel ? 3 : 1.2, fillColor: sel ? '#39e5a5' : a.large ? '#ff4f81' : '#ff8a4c', fillOpacity: 0.95 })
        .addTo(map).bindTooltip(`${a.iata} · ${a.city}`, { direction: 'top' }).on('click', () => pickRef.current(a))
    }
    if (center) {
      L.circleMarker([center.lat, center.lon], { radius: 7, color: '#4cc3ff', weight: 3, fillColor: '#fff', fillOpacity: 1 }).addTo(map).bindTooltip('Estás aquí')
      map.setView([center.lat, center.lon], 7)
    } else map.setView([40.2, -3.7], 5)
    return () => { map.remove() }
  }, [airports, center, selected])
  return <div ref={el} className="map tall" />
}
