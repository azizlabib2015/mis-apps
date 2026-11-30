export type Airport = {
  iata: string
  name: string
  city: string
  country: string // ISO-2
  lat: number
  lon: number
  large: boolean
}

export type Flight = {
  id: string
  origin: string // IATA aeropuerto
  destination: string
  price: number // EUR por persona (ida, o ida+vuelta si returnAt)
  airline: string
  flightNumber: string
  departAt: string // ISO
  returnAt?: string
  transfers: number
  returnTransfers?: number
  durationTo: number // minutos
  durationBack?: number
  link: string // URL absoluta para reservar
  returnLink?: string // si ida y vuelta son 2 billetes separados
  split?: boolean // ida y vuelta compradas por separado
  source: 'tp' | 'mock'
}

export type SearchQuery = {
  origins: string[] // IATA (1 o varios si "todos a menos de X km")
  destinations: string[] // vacío = cualquier destino
  destinationLabel?: string
  departFrom: string // YYYY-MM-DD
  departTo: string
  oneWay: boolean
  nightsMin: number
  nightsMax: number
  maxPrice: number // 0 = sin límite (por persona)
  directOnly: boolean
  passengers: number
  // Fechas que eligió el usuario (para buscar justo esas y marcar las cercanas)
  targetDepart?: string
  targetReturn?: string
  dateMode?: 'exact' | 'flex' // exact: primero tus fechas y aparte las cercanas
}

export type SortKey = 'price' | 'duration' | 'best'

export type GroundLeg = {
  id: string
  from: { name: string; lat: number; lon: number; country: string }
  to: { name: string; lat: number; lon: number; country: string }
  km: number
  mode: string
  minutes: number
  priceMin: number
  priceMax: number
  note: string
  estimated: true
}

export type RouteStep =
  | { kind: 'ground'; leg: GroundLeg }
  | { kind: 'flight'; flight: Flight }

export type RouteOption = {
  id: string
  title: string
  why?: string
  strategy: 'directo' | 'destino-alternativo' | 'origen-alternativo' | 'combinada' | 'hub'
  steps: RouteStep[]
  totalCost: number
  totalMinutes: number
  savings: number // vs directo (positivo = ahorra)
  extraMinutes: number
  transfers: number
  overnight: boolean
  risky: boolean // 2 billetes separados
}

export type SavedSearch = {
  id: string
  label: string
  query: SearchQuery
  createdAt: number
  lastPrice: number | null
  history: { t: number; price: number }[]
  dropped?: number // € que ha bajado desde la última vez
}
