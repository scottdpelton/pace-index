/* Dec 19 (owner: "How many other people did this affect? And how do we know no one else is stuck?"). An Android phone kept an old build for hours:
   its worker was active, nothing waiting, no error, and Chrome never fetched the new one; unregistering fixed it. Nothing recorded which build a phone ran.
   Once a Pacific day, online and under a worker, this page:
   1. sends v-<build> (the first 6 hex of the build id: no account, no person), so the usage counts show phones per build and a stuck phone is a count on an old one;
   2. compares that build with the live sw.js; behind, it asks for an update; still on the same old build the next day, it re-installs the worker
      (unregister, then register again while online, so the phone is never left without its offline copy) and reports err-sw-stuck.
   Workouts, food and settings are not in the worker's files and are never touched. tests/sw_heal_test.js */
(function () {
  if (!('serviceWorker' in navigator)) return;
  var K = 'sp:swh', DAY = 20 * 36e5;
  function day() { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); } catch (e) { return ''; } }
  function load() { try { return JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) { return {}; } }
  function save(s) { try { localStorage.setItem(K, JSON.stringify(s)); } catch (e) {} }
  function heal() {
    var sw = navigator.serviceWorker;
    return sw.getRegistration().then(function (r) { return r ? r.unregister() : null; }).then(function () { return sw.register('sw.js'); }).then(function () {
      try { window.spErr && spErr('sw-stuck'); } catch (e) {}
    }).catch(function () {});
  }
  function run() {
    if (navigator.onLine === false || document.visibilityState === 'hidden') return;
    var c = navigator.serviceWorker.controller, d = day(), st = load(); if (!c || !d || st.d === d) return;
    st.d = d; save(st);
    var ch = new MessageChannel();
    ch.port1.onmessage = function (m) {
      var v = (m.data && m.data.v) || ''; if (!/^reader-[0-9a-f]{10}$/.test(v)) return;
      try { window.spEvt && spEvt('v-' + v.slice(7, 13)); } catch (e) {}
      fetch('sw.js', { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
        var mm = /const V = '(reader-[0-9a-f]{10})'/.exec(t || ''); if (!mm) return;
        var s = load();
        if (mm[1] === v) { delete s.since; delete s.run; save(s); return; }
        if (!s.since || s.run !== v) { s.since = Date.now(); s.run = v; save(s); navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update(); }).catch(function () {}); return; }
        if (Date.now() - s.since >= DAY) { delete s.since; delete s.run; save(s); heal(); }
      }).catch(function () {});
    };
    try { c.postMessage('version', [ch.port2]); } catch (e) {}
  }
  /* Dec 19 (owner: the Push page still had the old top pill right after the phone updated): Chrome keeps a page you left in memory and shows that copy,
     old code and all, when you come back to it. A page brought back that way asks which build is serving now and reloads if it is not the one it was built from. */
  function ask(cb) { var c = navigator.serviceWorker.controller; if (!c) return; var ch = new MessageChannel(); ch.port1.onmessage = function (m) { var v = (m.data && m.data.v) || ''; if (/^reader-[0-9a-f]{10}$/.test(v)) cb(v); }; try { c.postMessage('version', [ch.port2]); } catch (e) {} }
  var mine = null; ask(function (v) { if (!mine) mine = v; });
  addEventListener('pageshow', function (e) { if (!e.persisted) return; ask(function (v) { if (mine && v !== mine) { try { location.reload(); } catch (x) {} } }); });
  setTimeout(run, 4000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') setTimeout(run, 1500); });
})();
