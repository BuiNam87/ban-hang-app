/**
 * Service worker: lÆ°u giao diá»‡n app trÃªn mÃ¡y Ä‘á»ƒ má»Ÿ ngay cáº£ khi máº¡ng cháº­m.
 * Chá»‰ cache file cá»§a app (cÃ¹ng domain); lá»‡nh gá»i Google Apps Script vÃ  áº£nh QR luÃ´n Ä‘i tháº³ng ra máº¡ng.
 * Chiáº¿n lÆ°á»£c: tráº£ báº£n Ä‘Ã£ lÆ°u ngay, Ä‘á»“ng thá»i táº£i báº£n má»›i vá» cho láº§n má»Ÿ sau.
 */
const CACHE = 'ban-hang-v18';
const FILES = ['./', 'index.html', 'app.js', 'kho.js', 'kho-tim-phieu-va-popup-ket-qua.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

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
    const moi = fetch(e.request, { cache: 'no-cache' }) // bá» qua cache HTTP 10 phÃºt cá»§a GitHub Pages.then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => cu);
    return cu || moi;
  })));
});
