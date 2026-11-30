const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
export const money = (n: number) => eur.format(Math.round(n))

export function duration(min: number): string {
  if (!min || min < 0) return '—'
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`
}

const dayFmt = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })
const timeFmt = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' })
const monthFmt = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' })

/** Las horas de Travelpayouts vienen con su zona local (+02:00…): se muestran tal cual, sin pasar a la hora del móvil. */
export function localParts(iso: string) {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/)
  if (!m) return { date: new Date(iso), hm: '' }
  return { date: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), hm: `${m[4]}:${m[5]}` }
}
export const fmtDay = (iso: string) => dayFmt.format(localParts(iso).date)
export const fmtTime = (iso: string) => localParts(iso).hm || timeFmt.format(new Date(iso))
export const fmtMonth = (d: Date) => monthFmt.format(d)
export const fmtDateShort = (ymd: string) => dayFmt.format(fromYmd(ymd))

export function ymd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
export function fromYmd(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}
export function addDays(s: string, n: number): string {
  const d = fromYmd(s)
  d.setDate(d.getDate() + n)
  return ymd(d)
}
export const today = () => ymd(new Date())

const countryNames = new Intl.DisplayNames(['es'], { type: 'region' })
export function countryName(iso: string): string {
  try { return countryNames.of(iso) || iso } catch { return iso }
}

const airlineNames: Record<string, string> = {
  FR: 'Ryanair', U2: 'easyJet', VY: 'Vueling', IB: 'Iberia', UX: 'Air Europa', I2: 'Iberia Express', V7: 'Volotea',
  W6: 'Wizz Air', W4: 'Wizz Air', TP: 'TAP', AF: 'Air France', KL: 'KLM', LH: 'Lufthansa', BA: 'British Airways',
  LX: 'Swiss', AZ: 'ITA Airways', TO: 'Transavia', HV: 'Transavia', EW: 'Eurowings', BT: 'airBaltic', LS: 'Jet2',
  NT: 'Binter', AT: 'Royal Air Maroc', TK: 'Turkish', PC: 'Pegasus', EI: 'Aer Lingus', SN: 'Brussels', OS: 'Austrian',
  DY: 'Norwegian', SK: 'SAS', A3: 'Aegean', LG: 'Luxair', '3O': 'Air Arabia', YW: 'Air Nostrum',
}
export const airlineName = (code: string) => airlineNames[code] || code
export const airlineLogo = (code: string) => `https://pics.avs.io/96/96/${encodeURIComponent(code)}.png`
