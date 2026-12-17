// Service worker of pjbaert.be (PWA): the site is installable and works offline.
// Same URL as the worker of the previous site, so it replaces that one for returning visitors: on activation every
// cache that is not from this version is deleted, and if there were old ones, open tabs reload once.
// Never delete or rename this file.
// Strategy: pages network first (always the latest version), from the cache when offline; hashed files (_astro/)
// from the cache; everything else (icons, og image) from the cache first, refreshed in the background.
// Same origin only: Google Analytics and other domains never go through the cache.
const CACHE = 'pjb-v2';
const BASE = new URL('./', self.location).pathname;
const PRECACHE = ['', 'manifest.webmanifest', 'favicon.svg', 'icon-192.png'].map((p) => BASE + p);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter((k) => k !== CACHE);
    await Promise.all(old.map((k) => caches.delete(k)));
    await self.clients.claim();
    if (old.length) {
      const windows = await self.clients.matchAll({ type: 'window' });
      for (const win of windows) win.navigate(win.url);
    }
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(req);
        if (response.ok && response.type === 'basic') {
          const c = await caches.open(CACHE);
          c.put(req, response.clone());
        }
        return response;
      } catch (e) {
        return (await caches.match(req, { ignoreSearch: true })) || (await caches.match(BASE)) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const c = await caches.open(CACHE);
    const cached = await c.match(req);
    const fresh = fetch(req).then((response) => {
      if (response.ok && response.type === 'basic') c.put(req, response.clone());
      return response;
    }).catch(() => cached || Response.error());
    if (cached && url.pathname.includes('/_astro/')) return cached;
    if (cached) { event.waitUntil(fresh); return cached; }
    return fresh;
  })());
});
