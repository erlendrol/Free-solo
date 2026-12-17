/* Service worker for the advent calendar at the site root (same URL as the old root service worker, so it
 * replaces it on devices that had it). It only ever handles the calendar's own files: the root page and
 * everything in kalender/ (+ the manifest). Each game folder (fotball/, nordlys/, luke3/ ...) has its own
 * service worker, so requests there are left alone (plain `return`). Network first, cache after 3 s. */
const CACHE = 'kalender-v15';
const ASSETS = [
  './', './index.html', './manifest.webmanifest',
  './kalender/lang.js', './kalender/doors.js', './kalender/scene.js', './kalender/kalender.js', './kalender/kalender.css',
  './kalender/img/luke1.webp', './kalender/img/luke2.webp', './kalender/img/luke3.webp', './kalender/img/luke4.webp', './kalender/img/luke5.webp', './kalender/img/luke6.webp', './kalender/img/luke7.webp', './kalender/img/luke8.webp',
  './kalender/img/luke4-en.webp', './kalender/img/luke5-en.webp', './kalender/img/luke6-en.webp', './kalender/img/luke7-en.webp', './kalender/img/luke8-en.webp',
  './kalender/icons/icon-192.png', './kalender/icons/icon-512.png', './kalender/icons/icon-maskable-512.png',
];
const ROOT = new URL('./', self.location).pathname; // "/"
const OWN = new Set(ASSETS.map((a) => new URL(a, self.location).pathname));
const mine = (url) => url.origin === self.location.origin && (OWN.has(url.pathname) || url.pathname.startsWith(ROOT + 'kalender/'));

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(ASSETS.map((a) => c.add(new Request(a, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => (k.startsWith('kalender-') && k !== CACHE) || k.startsWith('bd91-')).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (!mine(url)) return; // the games and everything else: not ours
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
