/**
 * Service worker: lưu giao diện app trên máy để mở ngay cả khi mạng chậm.
 * Chỉ cache file của app (cùng domain); lệnh gọi Google Apps Script và ảnh QR luôn đi thẳng ra mạng.
 * Chiến lược: trả bản đã lưu ngay, đồng thời tải bản mới về cho lần mở sau.
 */
const CACHE = 'ban-hang-v8';
const FILES = ['./', 'index.html', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }).then(cu => {
    const moi = fetch(e.request, { cache: 'no-cache' }) // bỏ qua cache HTTP 10 phút của GitHub Pages.then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => cu);
    return cu || moi;
  })));
});
