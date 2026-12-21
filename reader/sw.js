const V = '__V__'; const VD = '__VD__';
/* Pace Index, the Hevy reader: the app's file-by-hash service worker (site/sw.js) without the parts that belong to the logger and the food log
   (no rest-timer push, no photo share target). Every file of the build with a short hash; a build is all-or-nothing. Written by tools/reader_build.js. */
const FILES = __FILES__;
const STORE = 'pi-files-1', RUN = 'pi-run-' + V, SCOPE = new URL(self.registration.scope).pathname;
const keyOf = rel => new URL(rel + '?h=' + FILES[rel], self.registration.scope).href;
const relOf = url => { const p = new URL(url).pathname; if (p.indexOf(SCOPE) !== 0) return null; const r = decodeURIComponent(p.slice(SCOPE.length));
  return r === '' ? 'index.html' : FILES[r] ? r : FILES[r + '.html'] ? r + '.html' : /\/$/.test(r) && FILES[r + 'index.html'] ? r + 'index.html' : r; };
const plain = async x => new Response(await x.blob(), { status: x.status, statusText: x.statusText, headers: x.headers });
async function getOne(store, rel) {
  if (await store.match(keyOf(rel))) return;
  const x = await fetch(new URL(rel, self.registration.scope).href, { cache: 'no-cache' }); if (!x.ok) throw new Error(rel + ' ' + x.status);
  await store.put(keyOf(rel), await plain(x));
}
self.addEventListener('install', e => { e.waitUntil((async () => { const store = await caches.open(STORE), todo = Object.keys(FILES);
  for (let i = 0; i < todo.length; i += 6) await Promise.all(todo.slice(i, i + 6).map(rel => getOne(store, rel)));
  await self.skipWaiting(); })()); });
self.addEventListener('activate', e => { e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== STORE && k !== RUN) await caches.delete(k);
  const store = await caches.open(STORE), want = new Set(Object.keys(FILES).map(keyOf)); for (const q of await store.keys()) if (!want.has(q.url)) await store.delete(q);
  await self.clients.claim(); })()); });
self.addEventListener('message', e => { if (e.ports && e.ports[0]) e.ports[0].postMessage(e.data === 'version' ? { v: V, d: VD } : V); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin || /^\/api\//.test(new URL(r.url).pathname)) return;
  const rel = relOf(r.url);
  if (rel && FILES[rel]) e.respondWith(caches.open(STORE).then(c => c.match(keyOf(rel))).then(m => m || fetch(r)));
});
