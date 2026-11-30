import { AnimatePresence, motion } from 'framer-motion'
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { haptic } from '../lib/fx'

export const spring = { type: 'spring', stiffness: 420, damping: 34 } as const
export const softSpring = { type: 'spring', stiffness: 220, damping: 26 } as const

/** Hoja inferior estilo iOS que se cierra arrastrando hacia abajo. */
export function Sheet({ open, onClose, title, children, right }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            className="sheet"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={spring}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => { if (i.offset.y > 120 || i.velocity.y > 600) onClose() }}
          >
            <div className="grabber" />
            {(title || right) && (
              <div className="sheet-head">
                <div style={{ fontSize: 20, fontWeight: 800 }}>{title}</div>
                <div className="row">{right}<button className="icon-btn" onClick={onClose} aria-label="Cerrar"><X size={18} /></button></div>
              </div>
            )}
            <div className="sheet-body" onPointerDown={(e) => e.stopPropagation()}>{children}</div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button className={`toggle ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => { haptic(); onChange(!on) }}><i /></button>
}

export function Seg<T extends string>({ value, options, onChange, id }: { value: T; options: { v: T; label: ReactNode }[]; onChange: (v: T) => void; id: string }) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={o.v} className={o.v === value ? 'on' : ''} onClick={() => { haptic(); onChange(o.v) }}>
          {o.v === value && <motion.span layoutId={`seg-${id}`} className="pill" transition={spring} />}
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Stepper({ value, min, max, onChange, suffix }: { value: number; min: number; max: number; onChange: (v: number) => void; suffix?: string }) {
  return (
    <div className="stepper">
      <button onClick={() => { haptic(); onChange(Math.max(min, value - 1)) }} aria-label="Menos">−</button>
      <motion.span key={value} initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="bold num" style={{ minWidth: 26, textAlign: 'center' }}>{value}{suffix}</motion.span>
      <button onClick={() => { haptic(); onChange(Math.min(max, value + 1)) }} aria-label="Más">+</button>
    </div>
  )
}

export function Skeleton({ h = 86, n = 4 }: { h?: number; n?: number }) {
  return <div className="list-gap">{Array.from({ length: n }, (_, i) => <div key={i} className="skel" style={{ height: h, borderRadius: 18, opacity: 1 - i * 0.15 }} />)}</div>
}

export function Empty({ emoji, title, text, children }: { emoji: string; title: string; text?: string; children?: ReactNode }) {
  return (
    <motion.div className="empty" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <motion.div className="big" animate={{ rotate: [0, -8, 8, 0], y: [0, -4, 0] }} transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 1.5 }}>{emoji}</motion.div>
      <div className="bold" style={{ fontSize: 18 }}>{title}</div>
      {text && <p className="muted small" style={{ margin: '6px auto 14px', maxWidth: 320 }}>{text}</p>}
      {children}
    </motion.div>
  )
}

// ---------- toasts ----------
type Toast = { id: number; text: ReactNode; tone: 'info' | 'ok' | 'warn' }
const ToastCtx = createContext<(text: ReactNode, tone?: Toast['tone']) => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([])
  const push = useCallback((text: ReactNode, tone: Toast['tone'] = 'info') => {
    const id = Date.now() + Math.random()
    setList((l) => [...l.slice(-2), { id, text, tone }])
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 4200)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts">
        <AnimatePresence>
          {list.map((t) => (
            <motion.div key={t.id} layout className="toast glass" initial={{ y: -30, opacity: 0, scale: .95 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -20, opacity: 0 }} transition={spring}
              style={{ borderColor: t.tone === 'ok' ? 'rgba(57,229,165,.5)' : t.tone === 'warn' ? 'rgba(255,194,76,.5)' : undefined }}>
              <span>{t.tone === 'ok' ? '✅' : t.tone === 'warn' ? '⚠️' : '✈️'}</span><span>{t.text}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  )
}

/** Entrada escalonada para listas. */
export const stagger = {
  container: { hidden: {}, show: { transition: { staggerChildren: 0.055 } } },
  item: { hidden: { opacity: 0, y: 18, scale: 0.98 }, show: { opacity: 1, y: 0, scale: 1, transition: softSpring } },
}
