/* Service worker: network first with an offline fallback (scope ./). Only this folder's own caches are touched. */
const CACHE = 'luke5-v3';
const ASSETS = [
  './', './index.html', './css/style.css', './manifest.webmanifest', './js/core.js', './js/data.js',
  './js/sim_hopp.js', './js/sim_skoyter.js', './js/sim_skiskyting.js', './js/sim_slalam.js', './js/champ.js',
  './js/audio.js', './js/music.js', './js/input.js', './js/ui.js', './js/art.js', './js/fig.js', './js/views.js',
  './js/ev_hopp.js', './js/ev_skoyter.js', './js/ev_skiskyting.js', './js/ev_slalam.js', './js/events.js',
  './js/scenes.js', './js/main.js', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(ASSETS.map((a) => c.add(new Request(a, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('luke5-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

// network first (so updates arrive), but fall back to the cache after 3 s on a flaky connection
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(new Promise((resolve) => {
    let done = false;
    const fromCache = () => caches.match(e.request, { ignoreSearch: true }).then((r) => r || (e.request.mode === 'navigate' ? caches.match('./') : r));
    const timer = setTimeout(() => {
      fromCache().then((r) => { if (r && !done) { done = true; resolve(r); } });
    }, 3000);
    fetch(e.request)
      .then((res) => {
        clearTimeout(timer);
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {}); }
        if (!done) { done = true; resolve(res); }
      })
      .catch(() => {
        clearTimeout(timer);
        fromCache().then((r) => { if (!done) { done = true; resolve(r || Response.error()); } });
      });
  }));
});
