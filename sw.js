// Muse Talk web: cache hanya kerangka aplikasi. Data chat selalu diambil langsung dari server.
var C = 'musetalk-shell-v2';
var SHELL = ['./', 'index.html', 'style.css', 'app.js', 'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(C).then(function (c) { return c.addAll(SHELL); })); self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x !== C; }).map(function (x) { return caches.delete(x); })); })); self.clients.claim(); });
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  e.respondWith(fetch(e.request).then(function (r) { var cp = r.clone(); caches.open(C).then(function (c) { c.put(e.request, cp); }); return r; })
    .catch(function () { return caches.match(e.request, { ignoreSearch: true }).then(function (r) { return r || caches.match('index.html'); }); }));
});

// Web Push (siap pakai, belum aktif sampai server punya pengirim + kunci VAPID).
// Isi kiriman yang diharapkan: {"title":"...","body":"...","room":"Muse Talk","tag":"..."}
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  var title = d.title || 'Muse Talk';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || 'Pesan baru',
    tag: d.tag || d.room || 'musetalk',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    data: { room: d.room || '' }
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var room = e.notification.data && e.notification.data.room;
  var url = new URL('./' + (room ? '?room=' + encodeURIComponent(room) : ''), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) { if ('focus' in cs[i]) { cs[i].postMessage({ openRoom: room }); return cs[i].focus(); } }
    return self.clients.openWindow(url);
  }));
});
