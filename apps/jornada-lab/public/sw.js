// Service worker de Jornada de laboratorio: guarda la app para que abra sin conexión en el laboratorio.
// Red primero (así cada cambio publicado llega al momento) y, si no hay red, la copia guardada.
const CACHE = 'jornada-lab-v2';
const FILES = ['/', '/manifest.webmanifest', '/icon-192.png', '/apple-touch-icon.png'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).catch(() => {})); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).pathname.startsWith('/api/')) return;
  e.respondWith(fetch(r).then((res) => {
    if (res.ok && new URL(r.url).origin === location.origin) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(r, copy)); }
    return res;
  }).catch(() => caches.match(r).then((hit) => hit || caches.match('/'))));
});
