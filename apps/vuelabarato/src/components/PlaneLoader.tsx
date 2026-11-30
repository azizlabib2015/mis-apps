import { motion } from 'framer-motion'

/** Carga de búsqueda: un avión que recorre un arco entre origen y destino, con nubes en parallax. */
export function PlaneLoader({ from, to, message }: { from: string; to: string; message?: string }) {
  const path = 'M 30 120 Q 170 -10 310 120'
  return (
    <div className="glass card" style={{ overflow: 'hidden', position: 'relative', padding: '18px 10px 16px' }}>
      {[0, 1, 2].map((i) => (
        <motion.div key={i} style={{ position: 'absolute', top: 14 + i * 34, fontSize: 22 + i * 8, opacity: 0.18 + i * 0.08, filter: 'blur(.3px)' }}
          initial={{ x: 380 }} animate={{ x: -80 }} transition={{ duration: 7 - i * 1.6, repeat: Infinity, ease: 'linear', delay: i * 1.1 }}>☁️</motion.div>
      ))}
      <svg viewBox="0 0 340 140" width="100%" style={{ display: 'block', position: 'relative' }}>
        <defs>
          <linearGradient id="pl-g" x1="0" x2="1"><stop offset="0" stopColor="#ff8a4c" /><stop offset=".6" stopColor="#ff4f81" /><stop offset="1" stopColor="#7b5cff" /></linearGradient>
        </defs>
        <path d={path} stroke="rgba(255,255,255,.14)" strokeWidth="2" strokeDasharray="4 7" fill="none" />
        <motion.path d={path} stroke="url(#pl-g)" strokeWidth="3" fill="none" strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: [0, 1, 1] }} transition={{ duration: 2.4, times: [0, .8, 1], repeat: Infinity, ease: 'easeInOut' }} />
        <circle cx="30" cy="120" r="6" fill="#ff8a4c" /><circle cx="310" cy="120" r="6" fill="#7b5cff" />
        <text x="30" y="138" textAnchor="middle" fontSize="12" fontWeight="800" fill="currentColor">{from}</text>
        <text x="310" y="138" textAnchor="middle" fontSize="12" fontWeight="800" fill="currentColor">{to}</text>
        <g>
          <path d="M -12 -2 L 4 -2 L 10 -9 L 13 -9 L 9 -2 L 14 -2 L 17 -5 L 19 -5 L 17 0 L 19 5 L 17 5 L 14 2 L 9 2 L 13 9 L 10 9 L 4 2 L -12 2 Q -15 0 -12 -2 Z" fill="#fff" />
          <animateMotion dur="2.4s" repeatCount="indefinite" path={path} rotate="auto" keyPoints="0;1;1" keyTimes="0;0.8;1" calcMode="spline" keySplines="0.45 0 0.55 1;0 0 1 1" />
        </g>
      </svg>
      <div className="thinking bold small" style={{ textAlign: 'center', marginTop: 4 }}>{message || 'Buscando los vuelos más baratos…'}</div>
    </div>
  )
}
