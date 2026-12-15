/* Service worker: network-first with offline fallback (scope ./) */
const CACHE = 'luke5-v8';
const ASSETS = [
  './', './index.html', './css/style.css', './manifest.webmanifest', './js/lang.js', './js/core.js', './js/m4.js', './js/hill.js', './js/jump.js', './js/controls.js', './js/bots.js', './js/tour.js', './js/gl3d.js', './js/mesh.js', './js/figure.js', './js/shaders.js', './js/tex.js', './js/venue.js', './js/jumper.js', './js/render.js', './js/camera.js', './js/fx.js', './js/audio.js', './js/input.js', './js/ui.js', './js/hud.js', './js/game.js', './js/scenes.js', './js/curling_sim.js', './js/curling_ai.js', './js/curling_tex.js', './js/curling_venue.js', './js/curling_render.js', './js/curling_people.js', './js/curling_audio.js', './js/curling.js', './js/curling_hud.js', './js/biathlon_course.js', './js/biathlon_sim.js', './js/biathlon_shaders.js', './js/biathlon_venue.js', './js/biathlon_skier.js', './js/biathlon_render.js', './js/biathlon_audio.js', './js/biathlon_hud.js', './js/biathlon.js', './js/bench.js', './js/main.js', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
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
