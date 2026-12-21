/* The Build local set log (IndexedDB). Source of truth for sets logged in-app. No network, no engine dependency.
   Rows are plain objects (see adapters/local_sets.py). Writes are per-row and awaited, so a crash loses at most the set in flight. */
(function (root) {
  'use strict';
  var DB = 'thebuild-log', VER = 1, STORE = 'sets';
  var dbp = null;

  /* Some browsers refuse IndexedDB outright (Firefox private tabs and Focus, cookies blocked for the site:
     "The user denied permission to access the database"). Rather than a dead "Log unavailable" screen, fall back
     to an in-memory store with the same transaction shape, mirrored to localStorage when that is allowed.
     BuildLocal.volatile says why, so the logger can tell the lifter their sets may not stay on this device. */
  var mems = {};
  function clone(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }
  function memDB(name, stores) {
    if (mems[name]) return mems[name];
    var data = {}, lsOk = true;
    Object.keys(stores).forEach(function (n) {
      data[n] = {};
      try { var j = localStorage.getItem('thebuild:mem:' + name + ':' + n); if (j) data[n] = JSON.parse(j) || {}; } catch (e) { lsOk = false; }
    });
    function save(n) { if (!lsOk) return; try { localStorage.setItem('thebuild:mem:' + name + ':' + n, JSON.stringify(data[n])); } catch (e) {} }
    var db = {
      memory: true,
      transaction: function (names, mode) {
        var t = { error: null, oncomplete: null, onerror: null, onabort: null }, reqs = [], dirty = {};
        function req(fn) { var r = { result: undefined, error: null, onsuccess: null, onerror: null }; r.result = fn(); reqs.push(r); return r; }
        t.objectStore = function (n) {
          var m = data[n], kp = stores[n] && stores[n].keyPath;
          function w() { if (mode !== 'readwrite') throw new Error('Read-only transaction'); dirty[n] = 1; }
          return {
            get: function (k) { return req(function () { return clone(m[k]); }); },
            getAll: function () { return req(function () { return Object.keys(m).map(function (k) { return clone(m[k]); }); }); },
            count: function () { return req(function () { return Object.keys(m).length; }); },
            put: function (v, k) { w(); return req(function () { var key = kp ? v[kp] : k; m[key] = clone(v); return key; }); },
            add: function (v, k) { w(); return req(function () { var key = kp ? v[kp] : k; m[key] = clone(v); return key; }); },
            'delete': function (k) { w(); return req(function () { delete m[k]; }); },
            clear: function () { w(); return req(function () { Object.keys(m).forEach(function (k) { delete m[k]; }); }); }
          };
        };
        setTimeout(function () {
          reqs.forEach(function (r) { if (r.onsuccess) r.onsuccess({ target: r }); });
          Object.keys(dirty).forEach(save);
          if (t.oncomplete) t.oncomplete({ target: t });
        }, 0);
        return t;
      },
      close: function () {}
    };
    return (mems[name] = db);
  }
  /* open a real IndexedDB, or the in-memory stand-in if the browser refuses. stores: {name: {keyPath}} */
  function idb(name, ver, upgrade, stores, blockedMsg) {
    return new Promise(function (res, rej) {
      function fallback(e) {
        if (!L.volatile) L.volatile = (e && e.message) || String(e || 'Storage blocked');
        res(memDB(name, stores));
      }
      var q;
      try { if (!root.indexedDB) throw new Error('This browser has no local storage for the log.'); q = root.indexedDB.open(name, ver); } catch (e) { fallback(e); return; }
      q.onupgradeneeded = function () { upgrade(q.result); };
      q.onsuccess = function () { res(q.result); };
      q.onerror = function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); fallback(q.error); };
      q.onblocked = function () { rej(new Error(blockedMsg || 'Pace Index is open in another tab. Close it and retry.')); };
    });
  }
  function open() {
    if (dbp) return dbp;
    dbp = idb(DB, VER, function (db) {
      var s = db.createObjectStore(STORE, { keyPath: 'id' });
      s.createIndex('date', 'date'); s.createIndex('start', 'start');
    }, { sets: { keyPath: 'id' } }, 'Local log is open in another tab. Close it and retry.').catch(function (e) { dbp = null; throw e; });
    return dbp;
  }
  /* the logger's small key-value DB (draft, routines, prefs); shared by ./ and sync.js so both see one store */
  var kvp = null;
  function kv() {
    if (kvp) return kvp;
    kvp = idb('thebuild-logger', 1, function (db) { db.createObjectStore('kv'); }, { kv: {} }, 'Logger is open in another tab.').catch(function (e) { kvp = null; throw e; });
    return kvp;
  }
  function tx(mode, fn) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(STORE, mode), s = t.objectStore(STORE), out = fn(s);
        t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); };
        t.onerror = t.onabort = function () { rej(t.error || new Error('Local log write failed')); };
      });
    });
  }
  function uid() { return (root.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)).replace(/-/g, '').slice(0, 16); }
  var L;
  L = {
    open: open,
    kv: kv,
    volatile: null,
    /* ask the browser not to evict this data; returns true/false (never throws) */
    persist: function () { try { return navigator.storage && navigator.storage.persist ? navigator.storage.persist() : Promise.resolve(false); } catch (e) { return Promise.resolve(false); } },
    add: function (row) { row = Object.assign({ id: uid() }, row); return tx('readwrite', function (s) { s.put(row); }).then(function () { return row; }); },
    put: function (row) { return tx('readwrite', function (s) { s.put(row); }).then(function () { return row; }); },
    /* bulk upsert in one transaction; same ids overwrite, so re-importing a file never duplicates */
    putMany: function (rows) { return tx('readwrite', function (s) { rows.forEach(function (r) { s.put(r); }); }).then(function () { return rows.length; }); },
    remove: function (id) { return tx('readwrite', function (s) { s.delete(id); }); },
    all: function () { return tx('readonly', function (s) { return s.getAll(); }); },
    count: function () { return tx('readonly', function (s) { return s.count(); }); },
    clear: function () { return tx('readwrite', function (s) { s.clear(); }); },
    /* JSON text the engine reads with app_flow.ingest('local', path) */
    toEngineJson: function () { return L.all().then(function (r) { return JSON.stringify(r); }); }
  };
  root.BuildLocal = L;
})(typeof self !== 'undefined' ? self : this);
