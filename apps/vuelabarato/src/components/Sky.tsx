import { motion } from 'framer-motion'
import { useMemo } from 'react'

// Paleta del cielo según la hora: amanecer, día, atardecer y noche.
function palette(h: number): [string, string, string, string] {
  if (h >= 6 && h < 10) return ['#ff9a5a', '#ff5f8f', '#5b7cff', '#2bc4ff']
  if (h >= 10 && h < 17) return ['#2f8bff', '#4cc3ff', '#7b5cff', '#00d0b0']
  if (h >= 17 && h < 21) return ['#ff7a3d', '#ff4f81', '#a24dff', '#ffb347']
  return ['#3b2c8f', '#1b4dff', '#7b2cff', '#0f6b8f']
}

/** Fondo de "mesh gradient" animado que cambia de color con la hora del día. */
export function Sky({ still }: { still: boolean }) {
  const colors = useMemo(() => palette(new Date().getHours()), [])
  const blobs = [
    { c: colors[0], x: ['-20%', '10%', '-10%'], y: ['-30%', '-10%', '-25%'] },
    { c: colors[1], x: ['50%', '30%', '55%'], y: ['-20%', '5%', '-15%'] },
    { c: colors[2], x: ['20%', '45%', '10%'], y: ['40%', '25%', '50%'] },
    { c: colors[3], x: ['-30%', '-5%', '-25%'], y: ['70%', '55%', '80%'] },
  ]
  return (
    <div className="sky" aria-hidden>
      {blobs.map((b, i) => (
        <motion.div
          key={i}
          className="blob"
          style={{ background: `radial-gradient(circle at center, ${b.c}, transparent 65%)`, opacity: i === 3 ? 0.28 : 0.42 }}
          initial={{ x: b.x[0], y: b.y[0] }}
          animate={still ? { x: b.x[0], y: b.y[0] } : { x: b.x, y: b.y }}
          transition={{ duration: 18 + i * 4, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut' }}
        />
      ))}
      <div className="stars" />
      <div className="grain" />
    </div>
  )
}
