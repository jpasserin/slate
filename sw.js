/* sw.js — Slate 2's own worker (scope /slate/, its home since it took Slate 1's place): cache-first, so the installed app opens without the network.
   CACHE is bumped by deploy.js on every ship; a stale worker would keep
   serving the old app otherwise. */
const CACHE = 'slate2-v16';
const FILES = ['./', './index.html', './backend.js', './js/util.js', './js/model.js', './js/store.js', './js/blocks.js', './js/guides.js', './js/readings.js', './js/plan.js', './js/app.js', './floor.html', './manifest.webmanifest',
  './icon.svg', './icon-180.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

/* Every file is fetched past the browser's own cache: GitHub Pages lets a
   file live there for ten minutes, and a new worker precaching a stale
   backend.js gave a new index.html an old backend - "BK.rates is not a
   function". */
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => Promise.all(FILES.map((f) => fetch(f, { cache: 'reload' }).then((r) => {
      if (!r.ok) throw new Error(f + ' ' + r.status);
      return c.put(f, r);
    }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    /* Only this app's own old caches: the other apps share jpasserin.github.io and its cache storage. */
    /* ...and Slate 1's caches from when it lived here (slate-v39 and before): they hold
       /slate/index.html too. Slate 1 at /slate/v1/ makes its own from slate-v40 on. */
    .then((keys) => Promise.all(keys.filter((k) => (k !== CACHE && k.startsWith('slate2-v')) || (/^slate-v(\d+)$/.test(k) && +k.slice(7) <= 39)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  /* Its own cache only: the other apps on jpasserin.github.io keep theirs in the same storage. */
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => {
    if (hit) {
      e.waitUntil(fetch(e.request)
        .then((r) => (r && r.ok ? caches.open(CACHE).then((c) => c.put(e.request, r)) : null))
        .catch(() => {}));
      return hit;
    }
    return fetch(e.request).catch(() => caches.match('./index.html'));
  }));
});
