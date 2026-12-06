import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const root = 'dist';
const files = (await readdir(root, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile() && entry.name !== 'sw.js')
  .map(entry => join(entry.parentPath, entry.name).slice(root.length + 1).replaceAll('\\', '/'))
  .sort();
const hash = createHash('sha256');
for (const file of files) {
  hash.update(file);
  hash.update(await readFile(join(root, file)));
}
await writeFile(join(root, 'sw.js'), `
const key = 'kinetic-' + self.registration.scope + '-' + '${hash.digest('hex').slice(0, 20)}';
const assets = ${JSON.stringify(['./', ...files.map(file => './' + file)])};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(key).then(cache => cache.addAll(assets.map(url => new Request(url, {cache: 'reload'})))));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(name => name.startsWith('kinetic-' + self.registration.scope + '-') && name !== key)
    .map(name => caches.delete(name)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(key).then(async cache => {
    const match = await cache.match(event.request, { ignoreVary: true });
    if (match) {
      const range = event.request.headers.get('range');
      if (range && new URL(event.request.url).pathname.endsWith('/demo/motion.webm')) {
        const bytes = await match.arrayBuffer();
        const parts = /^bytes=([0-9]+)-([0-9]*)$/.exec(range);
        const start = parts ? Number(parts[1]) : bytes.byteLength;
        const end = parts && parts[2] ? Math.min(Number(parts[2]), bytes.byteLength - 1) : bytes.byteLength - 1;
        if (start > end) return new Response(null, {status: 416, headers: {'Content-Range': 'bytes */' + bytes.byteLength}});
        return new Response(bytes.slice(start, end + 1), {status: 206, headers: {
          'Accept-Ranges': 'bytes',
          'Content-Type': 'video/webm',
          'Content-Length': String(end - start + 1),
          'Content-Range': 'bytes ' + start + '-' + end + '/' + bytes.byteLength,
        }});
      }
      return match;
    }
    if (event.request.mode === 'navigate' && new URL(event.request.url).pathname === new URL(self.registration.scope).pathname) return cache.match('./', { ignoreVary: true });
    return fetch(event.request);
  }));
});
`);

