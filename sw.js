/* Service worker: network-first with offline fallback */
const CACHE = 'bd91-v7';
const ASSETS = [
  './', './index.html', './css/style.css', './manifest.webmanifest',
  './js/core.js', './js/input.js', './js/font.js', './js/audio.js', './js/music.js', './js/data.js',
  './js/sprites.js', './js/match.js', './js/matchview.js', './js/scenes.js', './js/cup.js', './js/eggs.js', './js/main.js',
  './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
