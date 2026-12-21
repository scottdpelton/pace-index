/* Nov 30: the scoring engine runs here, off the page's thread, so the screen keeps painting and taking taps while Python starts and re-scores.
   index.html talks to it through a proxy shaped like the Pyodide calls it always made (S.py.globals.set, S.py.FS.writeFile/unlink/mkdirTree, S.py.runPythonAsync).
   Messages are {id, op, ...}; they run strictly in arrival order, so a value set before a run is always there when it runs. Replies: {id, ok, value} or {id, ok: false, error}.
   Same Pyodide, same engine files, same inputs: results are byte-identical to the main-thread path (tests/engine_worker_parity_test.js). Plan: docs/PLAN_ENGINE_WORKER.md */
let py = null, chain = Promise.resolve();
const base = new URL('./', self.location.href).href;
const get = async (p) => { const r = await fetch(base + p); if (!r.ok) throw new Error('Could not load ' + p); return new Uint8Array(await r.arrayBuffer()); };
const plain = (v) => { if (v && typeof v.toJs === 'function') { const j = v.toJs({ dict_converter: Object.fromEntries }); try { v.destroy(); } catch (e) {} return j; } return v; };
const OPS = {
  async load() { importScripts(base + 'pyodide/pyodide.js'); py = await loadPyodide({ indexURL: base + 'pyodide/', stdLibURL: base + 'pyodide/python_stdlib.zip.wasm' }); },
  async setup() {   /* the same files and wheels the main-thread boot wrote (index.html boot0) */
    for (const d of ['/w', '/w/tools', '/w/tools/adapters', '/w/data', '/w/out', '/w/wheels']) py.FS.mkdirTree(d);
    const engine = JSON.parse(new TextDecoder().decode(await get('engine.json')));
    for (const [f, text] of Object.entries(engine)) py.FS.writeFile('/w/tools/' + f, text);
    for (const w of ['openpyxl.whl.wasm', 'et_xmlfile.whl.wasm']) py.FS.writeFile('/w/wheels/' + w, await get('wheels/' + w));
    await py.runPythonAsync(`import zipfile, glob, site\nsp = site.getsitepackages()[0]\nfor w in glob.glob('/w/wheels/*.wasm'): zipfile.ZipFile(w).extractall(sp)`);
  },
  set(m) { py.globals.set(m.name, m.value); },
  write(m) { py.FS.writeFile(m.path, m.data); },
  unlink(m) { try { py.FS.unlink(m.path); } catch (e) {} },   /* a file that is not there: the callers ignored this before too */
  mkdir(m) { py.FS.mkdirTree(m.path); },
  async run(m) { return plain(await py.runPythonAsync(m.code)); },
};
self.onmessage = (e) => {
  const m = e.data || {};
  chain = chain.then(async () => {
    try { const value = await OPS[m.op](m); self.postMessage({ id: m.id, ok: true, value: value === undefined ? null : value }); }
    catch (err) { self.postMessage({ id: m.id, ok: false, error: String((err && err.message) || err) }); }
  });
};
