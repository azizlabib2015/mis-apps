import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Heart, Search, Settings as Cog, Sparkles, Route } from 'lucide-react'
import type { Airport, SearchQuery } from './lib/types'
import { loadAirports } from './lib/airports'
import { useOrigin } from './lib/origin'
import { savedStore, useSettings } from './lib/store'
import { checkPrices, queryKey, toggleSaved } from './lib/favorites'
import { haptic } from './lib/fx'
import { Sky } from './components/Sky'
import { ResultsView, queryTitle } from './components/Results'
import { Skeleton, ToastProvider, spring, useToast } from './components/ui'
import { SearchPage } from './pages/SearchPage'
import { AIPage } from './pages/AIPage'
import { RoutePage } from './pages/RoutePage'
import { FavoritesPage } from './pages/FavoritesPage'
import { SettingsPage } from './pages/SettingsPage'

type Tab = 'search' | 'ai' | 'route' | 'fav' | 'settings'
const TABS: { id: Tab; label: string; icon: typeof Search }[] = [
  { id: 'search', label: 'Buscar', icon: Search },
  { id: 'ai', label: 'IA ✨', icon: Sparkles },
  { id: 'route', label: 'Ruta Pilla', icon: Route },
  { id: 'fav', label: 'Favoritos', icon: Heart },
  { id: 'settings', label: 'Ajustes', icon: Cog },
]

function useTheme(): ['auto' | 'dark' | 'light', (t: 'auto' | 'dark' | 'light') => void] {
  const [t, setT] = useState<'auto' | 'dark' | 'light'>(() => (localStorage.getItem('vb.theme') as 'auto' | 'dark' | 'light') || 'dark')
  useEffect(() => {
    const apply = () => {
      const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#07111f' : '#eef3fb')
    }
    apply()
    try { localStorage.setItem('vb.theme', t) } catch { /* nada */ }
    const mq = matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [t])
  return [t, setT]
}

function Shell() {
  const [airports, setAirports] = useState<Airport[]>([])
  const [loadErr, setLoadErr] = useState(false)
  const [tab, setTab] = useState<Tab>('search')
  const [results, setResults] = useState<{ q: SearchQuery; title: string } | null>(null)
  const [routeDest, setRouteDest] = useState<string | null>(null)
  const [dot, setDot] = useState(false)
  const [settings] = useSettings()
  const [theme, setTheme] = useTheme()
  const origin = useOrigin(airports)
  const toast = useToast()
  const saved = useSyncExternalStore(savedStore.subscribe, savedStore.get)

  useEffect(() => { loadAirports().then(setAirports).catch(() => setLoadErr(true)) }, [])
  useEffect(() => { document.documentElement.classList.toggle('reduce-motion', settings.reduceMotion) }, [settings.reduceMotion])
  useEffect(() => {
    fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'view', path: '/', device: /Mobi/.test(navigator.userAgent) ? 'mobile' : 'desktop' }) }).catch(() => {})
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
  }, [])
  useEffect(() => {
    if (!airports.length || !saved.length) return
    checkPrices().then((d) => { if (d.length) { setDot(true); toast(`📉 ¡Ha bajado ${d[0].label}! (−${d[0].dropped} €)`, 'ok') } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [airports.length])

  const openResults = (q: SearchQuery, title?: string) => setResults({ q, title: title ? `${queryTitle(q)} · ${title}` : queryTitle(q) })
  const goRoute = (dest: string) => { setRouteDest(dest); setTab('route'); setResults(null) }

  if (loadErr) return <div className="app"><div className="glass card">No se pudo cargar la lista de aeropuertos. Revisa la conexión y recarga.</div></div>

  return (
    <MotionConfig reducedMotion={settings.reduceMotion ? 'always' : 'user'}>
      <Sky still={settings.reduceMotion} />
      <main className="app">
        {!airports.length ? <div style={{ paddingTop: 60 }}><Skeleton h={120} n={4} /></div> : (
          <AnimatePresence mode="wait">
            <motion.div key={tab} initial={{ opacity: 0, y: 12, filter: 'blur(4px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }} transition={{ duration: 0.25 }}>
              {tab === 'search' && <SearchPage airports={airports} origin={origin} onSearch={openResults} />}
              {tab === 'ai' && <AIPage airports={airports} origin={origin} onSearch={openResults} />}
              {tab === 'route' && <RoutePage airports={airports} origin={origin} initialDest={routeDest} />}
              {tab === 'fav' && <FavoritesPage onOpen={(q, t) => setResults({ q, title: t })} />}
              {tab === 'settings' && <SettingsPage airports={airports} origin={origin} theme={theme} setTheme={setTheme} />}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      <nav className="tabbar glass">
        {TABS.map((t) => {
          const Icon = t.icon
          const on = tab === t.id
          return (
            <button key={t.id} className={on ? 'on' : ''} onClick={() => { haptic(); setTab(t.id); if (t.id === 'fav') setDot(false) }} aria-label={t.label}>
              {on && <motion.span layoutId="tab-pill" className="tab-pill" transition={spring} />}
              <motion.span animate={on ? { scale: [1, 1.25, 1], y: [0, -2, 0] } : { scale: 1 }} transition={{ duration: 0.35 }}><Icon size={21} strokeWidth={on ? 2.4 : 2} /></motion.span>
              {t.label}
              {t.id === 'fav' && dot && <span className="dot" />}
            </button>
          )
        })}
      </nav>

      <AnimatePresence>
        {results && (
          <ResultsView key={queryKey(results.q)} query={results.q} title={results.title} onClose={() => setResults(null)} onRoute={goRoute}
            isSaved={saved.some((s) => queryKey(s.query) === queryKey(results.q))}
            onSave={(q, best) => toggleSaved(q, results.title, best)}
            onOpenQuery={(q) => setResults({ q, title: queryTitle(q) })} />
        )}
      </AnimatePresence>
    </MotionConfig>
  )
}

export default function App() {
  return <ToastProvider><Shell /></ToastProvider>
}
