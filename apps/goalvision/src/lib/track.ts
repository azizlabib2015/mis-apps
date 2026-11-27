// Envía eventos de uso al Worker → D1 (los ves en el admin). Anónimo: un id aleatorio por navegador.
const vid = (() => { try { let v = localStorage.getItem('gv.vid'); if (!v) { v = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('gv.vid', v); } return v; } catch { return 'anon'; } })();
export function track(type: string, label?: string) {
  try {
    const body = JSON.stringify({ app: 'goalvision', type, path: location.pathname, label: label || null, visitor: vid, device: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'móvil' : 'escritorio' });
    if (!navigator.sendBeacon?.('/api/track', new Blob([body], { type: 'application/json' }))) fetch('/api/track', { method: 'POST', body, keepalive: true }).catch(() => {});
  } catch { /* sin tracking */ }
}
