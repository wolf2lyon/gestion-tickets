// Red primero; si no hay internet, usa la última copia guardada.
const C = 'conteo-v5', A = ['./', 'vendor/xlsx.full.min.js', 'vendor/zxing_reader.js', 'vendor/zxing_reader.wasm', 'camara.js?v=5', 'vendor/peerjs.min.js', 'comun.js?v=4'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(A)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
