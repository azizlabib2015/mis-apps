// Service worker mínimo de VuelaBarato: permite instalar la PWA y mostrar avisos de bajada de precio.
// No cachea páginas (así cada cambio publicado llega al momento).
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => (list[0] ? list[0].focus() : self.clients.openWindow('/'))))
})
