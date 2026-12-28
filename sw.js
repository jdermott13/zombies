const PREFIX = 'game-';
const CACHE = PREFIX + 'b28307cd9853';
const FILES = ["./","art/all-color.png","art/all-extra.png","art/all-form.png","art/camp-color.png","art/camp-extra.png","art/camp-form.png","art/landing-color.png","art/landing-extra.png","art/landing-form.png","art/station-color.png","art/station-extra.png","art/station-form.png","assets/bare-cktriIRd.png","assets/bare2-ni9CKVb3.png","assets/bare3-IHmjMA_O.png","assets/green-DDJKKtyt.png","assets/head-DAzNi_XC.png","assets/index-qB8d4RhJ.js","assets/index-uXoP-Gfb.css","assets/paper-DYgUDoW5.png","assets/stencil-DGiU4yBd.woff2","assets/tag-CEHAxa_C.png","assets/title-RtW_NPlp.png","assets/typed-DFDtNFVh.woff2","assets/wall-CEb5AniC.png","icon-180.png","icon-192.png","icon-512.png","index.html","manifest.webmanifest"];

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
