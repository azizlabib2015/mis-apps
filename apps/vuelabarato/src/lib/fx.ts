// Efectos: háptica y movimiento reducido.

let sw: HTMLLabelElement | null = null
/**
 * Vibración ligera. Android: navigator.vibrate. iPhone (Safari 18+): no hay API de vibración,
 * pero pulsar un <input type="checkbox" switch> produce un toque háptico del sistema.
 */
export function haptic(kind: 'light' | 'success' = 'light') {
  try {
    if ('vibrate' in navigator && typeof navigator.vibrate === 'function') { navigator.vibrate(kind === 'success' ? [12, 40, 18] : 10); return }
    if (!sw) {
      sw = document.createElement('label')
      sw.ariaHidden = 'true'
      sw.style.cssText = 'position:fixed;opacity:0;pointer-events:none;width:1px;height:1px;overflow:hidden;left:-10px;top:0'
      const input = document.createElement('input')
      input.type = 'checkbox'
      input.setAttribute('switch', '')
      sw.appendChild(input)
      document.body.appendChild(sw)
    }
    sw.click()
    if (kind === 'success') setTimeout(() => sw?.click(), 90)
  } catch { /* sin háptica */ }
}

export const prefersReducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
