/* sw.js at /slate/v2/ — Slate 2 moved to /slate/. The worker a phone still has
   here is replaced by this one, which removes itself and sends its pages to /slate/. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(self.registration.unregister()
    .then(() => self.clients.matchAll({ type: 'window' }))
    .then((cs) => Promise.all(cs.map((c) => c.navigate(new URL('../', self.registration.scope).href).catch(() => {})))));
});
