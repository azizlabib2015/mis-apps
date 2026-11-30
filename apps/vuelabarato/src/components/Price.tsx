import { animate, useMotionValue, useTransform, motion } from 'framer-motion'
import { useEffect } from 'react'
import { money } from '../lib/format'

/** Precio con efecto contador al aparecer o al cambiar. */
export function Price({ value, deal, size, still }: { value: number; deal?: boolean; size?: number; still?: boolean }) {
  const mv = useMotionValue(still ? value : Math.max(0, value * 1.6))
  const text = useTransform(mv, (v) => money(v))
  useEffect(() => {
    if (still) { mv.set(value); return }
    const c = animate(mv, value, { duration: 0.9, ease: [0.16, 1, 0.3, 1] })
    return () => c.stop()
  }, [value, still, mv])
  return <motion.span className={`price num ${deal ? 'deal' : ''}`} style={size ? { fontSize: size } : undefined}>{text}</motion.span>
}
