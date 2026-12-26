// Writes dist/sw.js with the exact list of built files, so the whole game is stored for offline play.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name !== 'sw.js')
  .map((e) => `${e.parentPath}/${e.name}`.replace(/^dist\//, ''))
  .sort();
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(`dist/${f}`));
const version = hash.digest('hex').slice(0, 12);

writeFileSync('dist/sw.js', `const PREFIX = 'game-';
const CACHE = PREFIX + '${version}';
const FILES = ${JSON.stringify(['./', ...files])};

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
`);
console.log(`sw.js: ${files.length} files, version ${version}`);
