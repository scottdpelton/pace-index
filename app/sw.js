const V = 'reader-08a3a178a1'; const VD = '2026.12.21';
/* Pace Index, the Hevy reader: the app's file-by-hash service worker (site/sw.js) without the parts that belong to the logger and the food log
   (no rest-timer push, no photo share target). Every file of the build with a short hash; a build is all-or-nothing. Written by tools/reader_build.js. */
const FILES = {"aliases.json":"07d18e2088","apple-touch-icon.png":"130b0ca9bc","building.js":"b41cfbb290","buildlocal.js":"cbd5f6fe7c","catalog.json":"5f2461d1d3","dash/d3.min.js":"eff69e600e","dash/fonts/geist-latin-400-normal.woff2":"706e33443d","dash/fonts/geist-latin-500-normal.woff2":"732d150fd9","dash/fonts/geist-latin-600-normal.woff2":"ab9fdd2f16","dash/fonts/geist-latin-700-normal.woff2":"9f0ee141fa","dash/icon.svg":"74e08841d0","dash/index.html":"14b4f3e813","dash/logo.svg":"6583b11122","dash/mark.svg":"51190d70ce","dash/mvshape.js":"fde52cb1ff","dash/reader-dash.css":"99bc9b5782","dash/reader-dash.js":"17ed246719","engine-worker.js":"adf55b1dfe","engine.json":"e287d54dfc","exercises.json":"7b74675d7c","explainer-poster.webp":"e2063bbab1","fonts/geist-var.woff2":"f49f83effe","gc.js":"ea34c64d97","hevysync.js":"7cbf1173ed","icon-192.png":"49833506e5","icon-512.png":"f22c4714ea","index.html":"0f9521611e","liftpage.js":"7b59fa0457","manifest.webmanifest":"ea16342812","moments.js":"73f96efb83","move-shape.webp":"8bdd719f88","movecount.js":"2764405a57","moves.json":"699ccf877e","privacy.html":"ad6c9d460b","pyodide/pyodide-lock.json":"c5cf239320","pyodide/pyodide.asm.js":"e5ff71fb2d","pyodide/pyodide.asm.wasm":"26be83bfc2","pyodide/pyodide.js":"0511a338d6","pyodide/python_stdlib.zip.wasm":"2e8c8781aa","reader.css":"a6bbee646a","reader.js":"ed28ac57ee","spicons.js":"f4f0edffb5","start.html":"32e3b5f344","swheal.js":"2e01324319","toastswipe.js":"4f57010681","units.js":"8ad42bf661","unlock.js":"d4e7300492","verdict.js":"47bb72f715","wheels/et_xmlfile.whl.wasm":"faedf5285b","wheels/openpyxl.whl.wasm":"36fc73575c"};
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
