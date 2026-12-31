// Red primero; si no hay internet, usa la última copia guardada.
const C = 'conteo-v4', A = ['./', 'vendor/xlsx.full.min.js', 'vendor/html5-qrcode.min.js', 'vendor/peerjs.min.js', 'comun.js?v=4'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(A)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
