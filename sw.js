const PREFIX = 'game-';
const CACHE = PREFIX + '1c50b79d1cec';
const FILES = ["./","art/color.png","art/extra.png","art/form.png","assets/bare-B1LxHRTn.png","assets/bare2-GSpDoBpw.png","assets/bare3-BmFEyq7e.png","assets/head-C1rPRis8.png","assets/index-DJ7OOf-P.js","assets/index-DWp0EBDt.css","assets/lime-B7IdpnwV.png","assets/paper-B8z6QhJn.png","assets/stencil-DGiU4yBd.woff2","assets/tag-PjpbwZI-.png","assets/title-DYMtEkjg.png","assets/typed-DFDtNFVh.woff2","assets/wall-DITIrJXA.png","icon-180.png","icon-192.png","icon-512.png","index.html","manifest.webmanifest"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE)
    .then((c) => c.match(e.request, { ignoreSearch: true, ignoreVary: true }))
    .then((hit) => hit || fetch(e.request)));
});
