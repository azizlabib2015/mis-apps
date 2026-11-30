import { useEffect, useRef } from 'react'

/** Explosión de confeti en canvas (se borra sola). */
export function Confetti({ fire }: { fire: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!fire || !ref.current) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion')) return
    const c = ref.current
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = innerWidth * dpr; c.height = innerHeight * dpr
    const ctx = c.getContext('2d')!
    ctx.scale(dpr, dpr)
    const colors = ['#ff8a4c', '#ff4f81', '#7b5cff', '#39e5a5', '#4cc3ff', '#ffd166']
    const parts = Array.from({ length: 140 }, () => ({
      x: innerWidth / 2, y: innerHeight * 0.38, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 15 - 4,
      r: Math.random() * 6 + 4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[Math.floor(Math.random() * colors.length)], s: Math.random() > 0.5,
    }))
    let raf = 0; let t = 0
    const tick = () => {
      t++
      ctx.clearRect(0, 0, innerWidth, innerHeight)
      for (const p of parts) {
        p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.globalAlpha = Math.max(0, 1 - t / 140)
        if (p.s) ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); else { ctx.beginPath(); ctx.arc(0, 0, p.r / 2.5, 0, Math.PI * 2); ctx.fill() }
        ctx.restore()
      }
      if (t < 140) raf = requestAnimationFrame(tick); else ctx.clearRect(0, 0, innerWidth, innerHeight)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [fire])
  return <canvas ref={ref} style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 95 }} />
}
