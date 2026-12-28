const PREFIX = 'suishou-ledger-' + self.registration.scope;
const CACHE = PREFIX + 'v8';
const FILES = ['./', './index.html', './style.css?v=8', './app.js?v=7', './manifest.webmanifest?v=4', './icon-192.png?v=4', './icon-512.png?v=4', './kitty-portrait.png?v=8', './kitty-sticker.png?v=8'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope) || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('./index.html')));
  } else {
    event.respondWith(caches.match(event.request).then(hit => hit || fetch(event.request)));
  }
});
