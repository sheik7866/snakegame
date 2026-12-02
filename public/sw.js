/* World Cup 2026 — offline shell cache */
const CACHE = 'wc26-shell-v2';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const upgrading = keys.some((key) => key !== CACHE);
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();

      /* A cached old shell may still be on screen. Reload it once onto the new worker. */
      if (upgrading) {
        const windows = await self.clients.matchAll({ type: 'window' });
        await Promise.all(
          windows.map((client) => client.navigate(client.url).catch(() => undefined))
        );
      }
    })()
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === 'basic') {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch {
    return (
      (await cache.match(request)) ||
      (await cache.match('./index.html')) ||
      (await cache.match('./')) ||
      Response.error()
    );
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  /* Always check the network for pages so a new deployment is picked up. */
  if (
    req.mode === 'navigate' ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('/index.html')
  ) {
    event.respondWith(networkFirst(req));
    return;
  }

  /* Hashed build assets are immutable, so the cache is safe for them. */
  event.respondWith(
    (async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      } catch {
        const shell = (await caches.match('./index.html')) || (await caches.match('./'));
        if (shell) return shell;
        throw new Error('offline');
      }
    })()
  );
});
