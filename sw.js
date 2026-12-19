// Service worker: makes Timering installable and lets it open offline.
// Network first: when online you always get the newest version (bypassing the
// browser's HTTP cache); the saved copy is only used offline.
// Google sign-in / Drive requests are never touched.
const CACHE = 'timering-v3';
const SHELL = [
  './',
  'index.html',
  'css/style.css',
  'js/app.js',
  'js/store.js',
  'js/google.js',
  'js/stats.js',
  'js/art.js',
  'js/compare.js',
  'js/utils.js',
  'js/config.js',
  'icon.svg',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/badge-96.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(req, { cache: 'no-cache' });
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch {
        const cached = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
        if (cached) return cached;
        if (req.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
        return Response.error();
      }
    })(),
  );
});

// Notification taps: open (or focus) the app; "Stop" stops that habit's timer.
self.addEventListener('notificationclick', (e) => {
  const n = e.notification;
  const habit = n.data?.habit;
  n.close();
  e.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const win = wins[0];
      if (e.action === 'stop' && habit) {
        if (win) {
          win.postMessage({ type: 'stop', habit });
          return;
        }
        return self.clients.openWindow(`./?stop=${encodeURIComponent(habit)}#/h/${habit}`);
      }
      if (win) return win.focus();
      return self.clients.openWindow(habit ? `./#/h/${habit}` : './');
    })(),
  );
});
