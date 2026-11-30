import { animate, motion, useMotionValue } from 'framer-motion'
import { useEffect, useRef } from 'react'
import { haptic } from '../lib/fx'

export type ReelItem = { emoji: string; label: string }

const H = 92

/** Ruleta tipo tragaperras: gira y frena en el destino elegido. */
export function SlotMachine({ items, target, spinning, onDone }: { items: ReelItem[]; target: ReelItem | null; spinning: boolean; onDone?: () => void }) {
  const y = useMotionValue(0)
  const loop = useRef<ReturnType<typeof animate> | null>(null)
  const done = useRef(onDone)
  done.current = onDone
  const reel = items.length ? [...items, ...items, ...items, ...items] : [{ emoji: '🎲', label: 'Sorpréndeme' }]
  const total = items.length * H

  useEffect(() => {
    if (!items.length) return
    if (spinning && !target) {
      loop.current?.stop()
      y.set(0)
      loop.current = animate(y, -total, { duration: items.length * 0.07, ease: 'linear', repeat: Infinity })
      return
    }
    if (target) {
      loop.current?.stop()
      const idx = Math.max(0, items.findIndex((i) => i.label === target.label))
      const cur = ((y.get() % total) + total) % total * -1
      y.set(cur)
      const end = -(total * 2 + idx * H)
      const c = animate(y, end, {
        duration: 2.2, ease: [0.12, 0.8, 0.18, 1],
        onComplete: () => { haptic('success'); done.current?.() },
      })
      return () => c.stop()
    }
  }, [spinning, target, items, total, y])

  return (
    <div className="reel glass glow">
      <motion.div style={{ y }}>
        {reel.map((it, i) => (
          <div key={i} className="reel-item"><span>{it.emoji}</span><span className="grad-text">{it.label}</span></div>
        ))}
      </motion.div>
    </div>
  )
}
