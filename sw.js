// Service worker: lets the app open quickly and show its page when offline.
// Station data and audio always come from the network (radio needs the internet anyway).
const CACHE = 'taranga-v5';
const SHELL = ['./', 'index.html', 'filters.js', 'app.js?v=2', 'extra_stations.json', 'analytics.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // only the app's own page files; never audio streams or the radio directory
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('stations.json')) return;
  // network first, so updates appear straight away; cached copy when offline
  e.respondWith(fetch(e.request)
    .then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request)));
});
