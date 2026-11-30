import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { CheckCircle2, CircleAlert, Share } from 'lucide-react'
import type { Airport } from '../lib/types'
import type { OriginApi } from '../lib/origin'
import { getConfig } from '../lib/providers'
import { resetAll, useSettings } from '../lib/store'
import { AirportPicker } from '../components/Origin'
import { Seg, Toggle, useToast } from '../components/ui'

export function SettingsPage({ airports, origin, theme, setTheme }: { airports: Airport[]; origin: OriginApi; theme: string; setTheme: (t: 'auto' | 'dark' | 'light') => void }) {
  const [s, set] = useSettings()
  const [cfg, setCfg] = useState<{ flights: boolean; ai: boolean; model: string | null } | null>(null)
  const [pick, setPick] = useState(false)
  const toast = useToast()
  useEffect(() => { getConfig().then(setCfg) }, [])
  const standalone = typeof matchMedia !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone)

  return (
    <div>
      <motion.h1 className="page-title" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>Ajustes</motion.h1>
      <p className="page-sub">Todo se guarda solo en este móvil.</p>

      {!standalone && (
        <div className="glass card glow" style={{ marginBottom: 12 }}>
          <div className="bold">📲 Instálala como app</div>
          <p className="small muted" style={{ margin: '6px 0 0' }}>En Safari pulsa <Share size={14} style={{ verticalAlign: -2 }} /> <b>Compartir</b> → <b>Añadir a pantalla de inicio</b>. Se abre a pantalla completa, como una app normal.</p>
        </div>
      )}

      <div className="section-label">Origen</div>
      <div className="glass card col">
        <button className="row between" onClick={() => setPick(true)}>
          <span className="bold">Aeropuerto por defecto</span>
          <span className="muted">{origin.origin ? `${origin.origin.city} · ${origin.origin.iata}` : '—'} ›</span>
        </button>
        <div className="small muted">{origin.manual ? 'Elegido a mano (manda sobre la ubicación).' : 'Automático: el más cercano a tu ubicación.'}</div>
        {origin.manual && <button className="btn btn-glass btn-sm" onClick={origin.useLocation}>Volver a usar mi ubicación</button>}
        <div className="divider" style={{ margin: 0 }} />
        <div className="col" style={{ gap: 6 }}>
          <div className="row between"><span className="bold">Radio “todos los aeropuertos cerca”</span><span className="num bold">{s.radiusKm} km</span></div>
          <input type="range" min={50} max={400} step={10} value={s.radiusKm} onChange={(e) => set({ radiusKm: Number(e.target.value) })} />
        </div>
        <div className="row between"><span className="bold">Buscar desde todos a la vez</span><Toggle on={s.multiOrigin} onChange={(v) => set({ multiOrigin: v })} /></div>
      </div>

      <div className="section-label">Viaje</div>
      <div className="glass card col">
        <div className="col" style={{ gap: 6 }}>
          <div className="row between"><span className="bold">Presupuesto habitual (Sorpréndeme)</span><span className="num bold">{s.budget ? `${s.budget} €` : 'Sin límite'}</span></div>
          <input type="range" min={0} max={500} step={10} value={s.budget} onChange={(e) => set({ budget: Number(e.target.value) })} />
        </div>
        <div className="row between"><span className="bold">Moneda</span><span className="muted">EUR €</span></div>
      </div>

      <div className="section-label">Apariencia</div>
      <div className="glass card col">
        <Seg id="theme" value={theme as 'auto' | 'dark' | 'light'} onChange={setTheme} options={[{ v: 'auto', label: 'Automático' }, { v: 'dark', label: 'Oscuro' }, { v: 'light', label: 'Claro' }]} />
        <div className="row between"><span className="bold">Reducir animaciones</span><Toggle on={s.reduceMotion} onChange={(v) => set({ reduceMotion: v })} /></div>
      </div>

      <div className="section-label">Datos y servicios (gratis)</div>
      <div className="glass card col">
        <Status ok={!!cfg?.flights} title="Precios reales · Travelpayouts" text={cfg?.flights ? 'Conectado. Precios cacheados de Aviasales (últimas 48 h).' : 'Sin token: se usan datos de demostración.'} />
        <Status ok={!!cfg?.ai} title={`IA · Gemini${cfg?.model ? ` (${cfg.model})` : ''}`} text={cfg?.ai ? 'Conectada con el nivel gratuito de Google AI Studio.' : 'Sin API key: se usa el intérprete de frases local.'} />
        <div className="row between"><span className="bold">Forzar modo demo</span><Toggle on={s.demo} onChange={(v) => set({ demo: v })} /></div>
        <p className="tiny faint" style={{ margin: 0 }}>Las claves no se guardan en el móvil: van como secretos en Cloudflare (Workers → vuelabarato → Settings → Variables and Secrets): <span className="kbd">TRAVELPAYOUTS_TOKEN</span> y <span className="kbd">GEMINI_API_KEY</span>. Así nadie puede verlas.</p>
      </div>

      <div className="section-label">Privacidad</div>
      <div className="glass card col">
        <p className="small muted" style={{ margin: 0 }}>Tu ubicación, favoritos y ajustes solo viven en este navegador. VuelaBarato no vende billetes: te lleva a la web de reserva.</p>
        <button className="btn btn-glass btn-sm" style={{ color: 'var(--danger)' }} onClick={() => { if (confirm('¿Borrar favoritos, ajustes y caché de este móvil?')) { resetAll(); toast('Datos borrados', 'ok') } }}>Borrar mis datos</button>
      </div>
      <p className="tiny faint" style={{ textAlign: 'center', marginTop: 18 }}>VuelaBarato · aeropuertos de OurAirports · mapas © OpenStreetMap / CARTO</p>

      <AirportPicker open={pick} onClose={() => setPick(false)} airports={airports} title="Aeropuerto por defecto" api={origin} selected={origin.origin?.iata} onPick={(a) => origin.pick(a.iata)} />
    </div>
  )
}

function Status({ ok, title, text }: { ok: boolean; title: string; text: string }) {
  return (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      {ok ? <CheckCircle2 size={20} color="var(--deal)" style={{ flex: 'none' }} /> : <CircleAlert size={20} color="var(--warn)" style={{ flex: 'none' }} />}
      <div><div className="bold">{title}</div><div className="small muted">{text}</div></div>
    </div>
  )
}
