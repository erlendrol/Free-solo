/* Service worker: network-first with offline fallback (scope ./) */
const CACHE = 'luke6-v4';
const ASSETS = [
  './', './index.html', './css/style.css', './manifest.webmanifest', './js/lang.js', './js/core.js', './js/m4.js', './js/sim.js', './js/levels.js', './js/kapp.js', './js/gl3d.js', './js/mesh.js', './js/shaders.js', './js/world.js', './js/sled.js', './js/render.js', './js/fx.js', './js/audio.js', './js/input.js', './js/ui.js', './js/hud.js', './js/game.js', './js/scenes.js', './js/duel.js', './js/net.js', './js/kappnet.js', './js/main.js', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('luke6-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

// network first (so updates arrive), but fall back to the cache after 3 s on a flaky connection
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(new Promise((resolve) => {
    let done = false;
    const fromCache = () => caches.match(e.request, { ignoreSearch: true });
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
