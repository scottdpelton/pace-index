/* Pace Index's own copy (Dec 17: taken from the full app the day its Connect with Hevy was removed; the reader is now the one place it lives).
   HevySync (Dec 15, owner: "there should be a live sync option"): Hevy live sync for the logger.
   The phone calls Hevy directly with the lifter's own API key (header api-key). The key is the same one the Progress screen uses
   (localStorage thebuild:hk), saved on this phone only and never sent to our server. Raw sets only: weight, reps, RPE, set type, times.
   First sync pulls every workout (GET /v1/workouts, 10 a page); later syncs ask for what changed since the last one (GET /v1/workouts/events?since=).
   Rows get the same ids as a Hevy CSV import (SHA-1 of start, title, exercise, set index), so a file and the sync never double a set, and the
   one-source-per-calendar-day rule holds: a day already logged from somewhere else keeps that log. New sets re-score on the next Progress open,
   the same path as any other new sets. Not handled yet: a set edited or a workout deleted in Hevy after it synced stays as it was here.
   Dec 16 (owner: "enter it, build the fixes", "as long as it doesn't disrupt current users"), Hevy's developer terms (developers.hevy.com/terms, read Dec 16):
   sets that come in through Connect with Hevy (OAuth) carry src 'hevy'. They stay on this phone: sync.js never backs them up (Hevy holds them), so they are
   in no server copy, no combined totals and no reviewed backup, and a Year in review link leaves them out (year.js). Disconnect Hevy clears them from this phone
   after a confirm (§9). Sets from a personal API key (outside the terms, §1), a file import, or synced before Dec 16 are unchanged. */
(function () {
  var HK = 'thebuild:hk', SK = 'sp:hevy', API = 'https://api.hevyapp.com/v1/', GAP = 10 * 60 * 1000, SLACK = 10 * 60 * 1000;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  /* Connect with Hevy (OAuth, Dec 15): test mode only, switched on per phone by opening log.html#hevy-test (Hevy allows 10 test accounts before review).
     Tokens { a: access, r: refresh (works once), e: expiry ms, u: username } live on this phone (sp:hevyo); /api/hevy-callback adds the client secret. */
  var OK = 'sp:hevyo', ON = 'sp:hevyoauth', CID = '61c1589abb88df1af82a1937a2d0f43d', ST = 'sp:hevyst';
  function tok() { try { return JSON.parse(ls(OK) || 'null'); } catch (e) { return null; } }
  var OAUTH_ALL = true;   /* Dec 15 (owner: "Can't they just access it through the regular app?"): on for everyone; Hevy caps unreviewed apps at 10 connected accounts. Set false to go back to test phones only (log.html#hevy-test) */
  function oauthOn() { return OAUTH_ALL || ls(ON) === '1'; }
  function key() { return ls(HK) || (tok() ? 'oauth' : ''); }
  /* o.next 'score' (the /hevy page, Dec 16): after Hevy says yes and the workouts come in, the logger sends the lifter on to scoring (account.js hevyAuto) */
  function start(o) {
    if (o && o.next === 'score') ls('sp:hevynext', 'score');
    var a = new Uint8Array(16); crypto.getRandomValues(a); var st = Array.prototype.map.call(a, function (x) { return x.toString(16).padStart(2, '0'); }).join(''); ls(ST, st);
    location.href = 'https://hevy.com/oauth/authorize?client_id=' + CID + '&redirect_uri=' + encodeURIComponent(location.origin + '/api/hevy-callback') + '&state=' + st;
  }
  /* back from Hevy: /api/hevy-callback sends #hevy-oauth=<tokens> or #hevy-oauth-err=<why>; checked against our state, then the address is cleaned */
  var BACK = null;
  (function () {
    try {
      var hs = location.hash || '', m = /^#hevy-oauth=([A-Za-z0-9_-]+)$/.exec(hs), e = /^#hevy-oauth-err=([\w%.-]*)$/.exec(hs);
      if (hs === '#hevy-test') { ls(ON, '1'); history.replaceState(null, '', location.pathname + '#import'); return; }
      if (!m && !e) return; history.replaceState(null, '', location.pathname + '#import');
      if (e) { BACK = { err: decodeURIComponent(e[1]) === 'access_denied' ? 'You did not allow access in Hevy.' : 'Hevy could not connect right now. A Hevy Pro API key works too.' }; return; }
      var j = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (!j.s || j.s !== ls(ST) || !j.a || !j.r) { BACK = { err: 'Hevy did not connect. Try again.' }; return; }
      ls(ST, null); ls(OK, JSON.stringify({ a: j.a, r: j.r, e: j.e, u: j.u || null })); BACK = { ok: true };
    } catch (x) { BACK = { err: 'Hevy did not connect. Try again.' }; }
  })();
  var REF = null;
  function bearer(f) {
    var t = tok(); if (!t) return Promise.reject(err('key', MSG.gone));
    if (t.e - Date.now() > 60000) return Promise.resolve(t.a);
    if (REF) return REF;   /* a refresh token works once: never two refreshes at a time */
    REF = (f || fetch)('/api/hevy-callback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh: t.r }) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (r.ok && j.a && j.r) { ls(OK, JSON.stringify({ a: j.a, r: j.r, e: j.e, u: t.u })); return j.a; } if (r.status === 400) { ls(OK, null); throw err('key', MSG.gone); } throw err('down', MSG.down); });
    }, function () { throw err('net', MSG.net); }).then(function (a) { REF = null; return a; }, function (x) { REF = null; throw x; });
    return REF;
  }
  function state() { try { return JSON.parse(ls(SK) || '{}') || {}; } catch (e) { return {}; } }
  function put(o) { var s = Object.assign(state(), o); ls(SK, JSON.stringify(s)); return s; }
  function forget() { GEN++; RUN = null; ls(HK, null); ls(SK, null); ls(OK, null); }   /* Dec 17: a pull still in flight belongs to the connection that just ended: sync() drops what it brings (GEN) */
  var SRC = 'hevy';
  function isHevy(r) { return !!r && r.src === SRC; }
  /* Connect with Hevy's sets on this phone; removed without joining the phone's delete list, so connecting again brings them back */
  function hevyIds(store) { store = store || window.BuildLocal; return store.all().then(function (a) { return (a || []).filter(isHevy).map(function (r) { return r.id; }); }); }
  function purge(store) { store = store || window.BuildLocal; var tb = window.TBSync, rm = tb && tb.quietRemove ? tb.quietRemove : function (id) { return store.remove(id); };
    return hevyIds(store).then(function (ids) { return ids.reduce(function (p, id) { return p.then(function () { return rm(id); }); }, Promise.resolve()).then(function () { return ids; }); }); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function skey(iso) { var d = new Date(iso); if (isNaN(d)) return null; return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function sha16(s) { return crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0'); }).join('').slice(0, 16); }); }
  function fin(v) { var x = Number(v); return v != null && isFinite(x) ? x : null; }
  /* Hevy API workouts -> set rows, the shape Importers.hevy gives a CSV */
  function rows(workouts) {
    var recs = [], seq = 0;
    (workouts || []).forEach(function (w) {
      var start = w && skey(w.start_time); if (!start) return; var end = w.end_time ? skey(w.end_time) : null, title = String(w.title || 'Workout').trim() || 'Workout';
      (w.exercises || []).forEach(function (ex) {
        var name = String(ex.title || '').trim(); if (!name) return;
        (ex.sets || []).forEach(function (s, j) {
          var si = fin(s.index) != null ? Math.max(0, Math.round(s.index)) : j, kg = fin(s.weight_kg), reps = fin(s.reps), rpe = fin(s.rpe), dm = fin(s.distance_meters), du = fin(s.duration_seconds), lb = kg != null && kg > 0 ? Math.round(kg * 2.20462262 * 4) / 4 : (reps > 0 ? 0 : null);
          recs.push({ key: [start, title, name, si].join('\0'), row: { start: start, end: end, date: start.slice(0, 10), workout: title, exercise: name, set_index: si, set_type: String(s.type || 'normal').toLowerCase(), weight_lb: lb, reps: reps > 0 ? reps : null, rir: rpe >= 1 && rpe <= 10 ? Math.max(0, 10 - rpe) : null, duration_s: du > 0 ? du : null, dist_mi: dm > 0 ? dm / 1609.344 : null, superset_id: ex.superset_id != null ? String(ex.superset_id) : null, notes: ex.notes ? String(ex.notes) : null, seq: seq++ } });
        });
      });
    });
    var seen = {}; recs.forEach(function (x) { var n = seen[x.key] = seen[x.key] == null ? 0 : seen[x.key] + 1; x.idKey = n ? x.key + '\0#' + n : x.key; });   /* as the CSV import: a lift twice in one workout keeps both */
    return Promise.all(recs.map(function (x) { return sha16(x.idKey); })).then(function (ids) { return recs.map(function (x, i) { x.row.id = ids[i]; return x.row; }); });
  }
  /* which incoming sets are new: not already here (by id or by workout, start, lift and set), not deleted on this phone, and not on a day some other source already logged */
  function merge(had, inc, deleted) {
    var k = function (r) { return [r.start, r.workout, r.exercise, r.set_index].join('\0'); };
    var hid = {}, hk = {}, days = {}, mine = {}; (deleted || []).forEach(function (id) { hid[id] = 1; }); had.forEach(function (r) { hid[r.id] = 1; hk[k(r)] = 1; if (!isHevy(r)) days[r.date] = 1; });   /* Dec 17: a day that holds only Connect with Hevy's sets is Hevy's day, so a second Hevy workout that day joins it (it was dropped as another source's day when it arrived in a later pull) */
    inc.forEach(function (r) { if (hid[r.id] || hk[k(r)]) mine[r.date] = 1; });
    var seen = {}; return inc.filter(function (r) { if (seen[r.id] || hid[r.id] || hk[k(r)] || (days[r.date] && !mine[r.date])) return false; seen[r.id] = 1; return true; });
  }
  function err(kind, msg) { var e = new Error(msg); e.kind = kind; return e; }
  var MSG = { key: 'Hevy did not accept your key. Check it in Hevy (Settings, Developer). The API needs Hevy Pro.', net: 'Could not reach Hevy. Check your connection.', down: 'Hevy is not answering right now. It will try again later.', busy: 'Hevy asked us to slow down. It will try again later.', gone: 'Hevy disconnected. Connect again.' };
  /* Dec 17 (Pace Index, Hevy terms §9): Hevy refusing a sign-in token that has not expired means access was removed in Hevy (Apps and AI plugins).
     One renewal is tried first (a token can be refused early); if that fails or is refused again, the tokens go and the connection has ended. */
  function get(path, k, f, again) {
    return (k === 'oauth' ? bearer(f).then(function (a) { return { Authorization: 'Bearer ' + a, accept: 'application/json' }; }) : Promise.resolve({ 'api-key': k, accept: 'application/json' })).then(function (hd) { return (f || fetch)(API + path, { headers: hd }); }).then(function (r) {
      if ((r.status === 401 || r.status === 403) && k === 'oauth') { var t = tok(); if (!again && t) { t.e = 0; ls(OK, JSON.stringify(t)); return get(path, k, f, true); } ls(OK, null); throw err('key', MSG.gone); }
      if (r.status === 401 || r.status === 403) throw err('key', MSG.key);
      if (r.status === 429) throw err('busy', MSG.busy);
      if (!r.ok) throw err('down', MSG.down);
      return r.json();
    }, function (x) { throw x && x.kind ? x : err('net', MSG.net); });
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  /* every workout (first sync), or the workouts updated since the last sync. Returns { workouts, deleted } (deleted: Hevy workout ids, counted, not applied) */
  function pull(k, since, o) {
    o = o || {}; var out = [], byId = {}, del = 0, page = 1, count = 1, ms = o.pause == null ? 200 : o.pause;
    var step = function () {
      var path = since ? 'workouts/events?page=' + page + '&pageSize=10&since=' + encodeURIComponent(since) : 'workouts?page=' + page + '&pageSize=10';
      return get(path, k, o.fetch).then(function (b) {
        count = (b && b.page_count) || 1;
        if (since) (b.events || []).forEach(function (e) { if (e.type === 'deleted') del++; else if (e.workout && !byId[e.workout.id]) { byId[e.workout.id] = 1; out.push(e.workout); } });   /* newest first: the first copy of a workout is its latest */
        else (b.workouts || []).forEach(function (w) { out.push(w); });
        if (o.progress) o.progress(out.length);
        if (++page > count || page > 400) return { workouts: out, deleted: del };
        return wait(ms).then(step);
      }, function (e) { if (since && e.kind === 'down' && page === 1) { since = null; return step(); } throw e; });   /* an events error on the first page: fall back to the full list */
    };
    return step();
  }
  /* Dec 19 (owner: "Yes build phases"): body weight from Hevy, only after the lifter turns it on (Hevy developer terms §8: body measurements are health data,
     explicit consent first). GET /v1/body_measurements, 10 a page. Hevy sends the whole entry (body fat, tape measures); only the date and the weight are kept,
     in pounds like every weight here, on this phone (sp:hevybw). A refusal of this one call never touches the sign-in: an app without the body-weight
     permission is answered 401 or 403 here, and that means "no body weight", not "disconnected". */
  var BW = 'sp:hevybw';
  function body(o) {
    o = o || {}; var out = {}, page = 1, count = 1, ms = o.pause == null ? 200 : o.pause, g = GEN;
    var step = function () {
      return (bearer(o.fetch).then(function (a) { return (o.fetch || fetch)(API + 'body_measurements?page=' + page + '&pageSize=10', { headers: { Authorization: 'Bearer ' + a, accept: 'application/json' } }); }, function (e) { throw e; })).then(function (r) {
        if (r.status === 401 || r.status === 403) throw err('scope', 'Hevy did not share body weight with Pace Index.');
        if (r.status === 429) throw err('busy', MSG.busy);
        if (!r.ok) throw err('down', MSG.down);
        return r.json();
      }, function (x) { throw x && x.kind ? x : err('net', MSG.net); }).then(function (b) {
        count = (b && b.page_count) || 1;
        (b.body_measurements || []).forEach(function (m) { var kg = fin(m && m.weight_kg), d = m && String(m.date || '').slice(0, 10); if (kg > 20 && kg < 400 && /^\d{4}-\d\d-\d\d$/.test(d)) out[d] = Math.round(kg * 2.20462262 * 10) / 10; });
        if (++page > count || page > 400) { if (g !== GEN) return null; var w = Object.keys(out).sort().map(function (d) { return [d, out[d]]; }); ls(BW, JSON.stringify(w)); return w; }
        return wait(ms).then(step);
      });
    };
    return step();
  }
  function bodyKept() { try { return JSON.parse(ls(BW) || '[]') || []; } catch (e) { return []; } }
  function bodyForget() { ls(BW, null); }
  var RUN = null, GEN = 0;
  /* o: { force, key (a new key to try; saved only if Hevy accepts it), store (BuildLocal), deleted (ids removed here), fetch, progress, pause } */
  function sync(o) {
    o = o || {}; if (RUN) return RUN; var k = o.key || key(), st = state();
    if (!k) return Promise.resolve({ skipped: 'nokey' });
    if (!o.force && !o.key && st.at && Date.now() - st.at < GAP) return Promise.resolve({ skipped: 'recent' });
    var t0 = new Date().toISOString(), since = o.key || st.kf !== k.slice(-6) ? null : st.since || null, store = o.store || window.BuildLocal;
    var g = GEN, gone = function () { return { added: [], workouts: 0, deleted: 0, skipped: 'gone' }; }, me;
    me = RUN = pull(k, since, o).then(function (p) { return rows(p.workouts).then(function (inc) { return store.all().then(function (had) {
      if (g !== GEN) return gone();   /* disconnected (or the key forgotten) while Hevy was answering: nothing is saved, no state is written */
      var add = merge(had || [], inc, o.deleted || (window.TBSync && TBSync.deleted ? TBSync.deleted() : []));
      if (k === 'oauth') add.forEach(function (r) { r.src = SRC; });
      return (add.length ? store.putMany(add) : Promise.resolve()).then(function () {
        if (g !== GEN) return (k === 'oauth' ? purge(store) : Promise.resolve()).then(gone, gone);   /* disconnected during the save: Connect with Hevy's sets are cleared again (developer terms §9) */
        if (o.key) ls(HK, o.key);
        try { if (add.length && window.TBSync && TBSync.noteImport) TBSync.noteImport('hevy-sync', 'sets', add.length); } catch (x) {}   /* Dec 17: import_events, first pull only (sync.js keeps it to once) */
        put({ kf: k.slice(-6), at: Date.now(), since: new Date(Date.parse(t0) - SLACK).toISOString(), added: add.length, err: null, ek: null, own: k !== 'oauth' || (had || []).some(function (r) { return !isHevy(r); }) });   /* own: false = every set here came from Connect with Hevy, so nudge.js does not offer a backup that would hold none of them */
        return { added: add, workouts: p.workouts.length, deleted: p.deleted };
      });
    }); }); }).catch(function (e) { if (g !== GEN) return gone(); if (!o.key) put({ err: e.message || MSG.down, ek: e.kind || 'down', et: Date.now() }); try { if (window.spErr) { if (e.kind === 'key') window.spErr('hevy-key'); else if (e.kind === 'net') { if (navigator.onLine !== false) window.spErr('hevy-net'); } else if (e.kind === 'down') window.spErr('hevy-down'); } } catch (x) {} throw e; }).then(function (r) { if (RUN === me) RUN = null; return r; }, function (e) { if (RUN === me) RUN = null; throw e; });
    return RUN;
  }
  function busy() { return !!RUN; }
  /* the logger's card: o = { h, render, say, added(rows), mode: 'import'|'account' } */
  var UI = { open: false, val: '', busy: false, msg: '', n: 0, ask: null };
  function ago(t) { var m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; var d = new Date(t), td = new Date(); return (d.toDateString() === td.toDateString() ? 'today ' : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ') + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  function card(o) {
    var h = o.h, k = key(), st = state(), c = h('div', { class: 'card', 'data-hevy-card': k ? 'on' : 'off', style: 'display:flex;flex-direction:column;gap:10px' });
    var go = function (opt) {
      UI.busy = true; UI.msg = ''; UI.n = 0; o.render();
      sync(Object.assign({ force: true, progress: function (n) { UI.n = n; var p = document.querySelector('[data-hevy-prog]'); if (p) p.textContent = 'Getting your workouts from Hevy (' + n + ')'; } }, opt)).then(function (r) {
        UI.busy = false; UI.open = false; UI.val = ''; if (opt && opt.key && window.spEvt) spEvt('hevy-connect');
        if (r && r.added && r.added.length && o.added) o.added(r.added);
        o.say(r && r.added && r.added.length ? 'Hevy: ' + r.added.length + ' new sets added' : 'Hevy: up to date'); o.render();
      }, function (e) { UI.busy = false; UI.msg = (e && e.message) || MSG.down; o.render(); });
    };
    var head = function (tag, col) { return h('div', { class: 'row', style: 'gap:8px;align-items:baseline;justify-content:space-between' }, h('span', { style: 'font-weight:600', text: 'Hevy live sync' }), h('span', { class: 'small', 'data-hevy-state': tag, style: 'color:' + col, text: tag === 'pro' ? (oauthOn() && !UI.open ? '' : 'Needs Hevy Pro') : tag === 'err' ? (k === 'oauth' ? 'Disconnected' : 'Key not accepted') : (k === 'oauth' && tok() && tok().u ? 'Connected as ' + tok().u : 'Connected') })); };
    if (!k) {
      c.appendChild(head('pro', 'var(--mute)'));
      if (BACK && BACK.err && !UI.msg) { UI.msg = BACK.err; BACK = null; }
      if (oauthOn() && !UI.open) { c.appendChild(h('div', { class: 'small mute', 'data-hevy-what': '1', style: 'line-height:1.45', text: 'Reads your Hevy workouts, username and picture, only to score your strength and pace. Kept on this phone, not backed up or shared.' }));   /* Dec 16: Hevy terms §7, what, why and where before connecting */ var cb = h('button', { class: 'btn pri', 'data-hevy-oauth': '1', 'aria-label': 'Connect with Hevy', style: 'min-height:48px;display:flex;align-items:center;justify-content:center;gap:8px', text: 'Connect with Hevy', onclick: start }); if (window.PI_HEVY) cb.innerHTML = 'Connect with ' + window.PI_HEVY; c.appendChild(cb);
        if (UI.msg) c.appendChild(h('div', { class: 'small warn', 'data-hevy-err': '1', text: UI.msg }));
        c.appendChild(h('button', { class: 'linkbtn small mute', 'data-hevy-connect': '1', style: 'background:none;border:0;padding:0;color:var(--mute);text-decoration:underline;font:inherit;font-size:13px;align-self:flex-start;cursor:pointer', text: 'Use a Hevy Pro API key instead', onclick: function () { UI.open = true; UI.msg = ''; o.render(); } })); return c; }
      if (!UI.open) { c.appendChild(h('div', { class: 'small mute', text: 'New Hevy workouts come in on their own.' })); c.appendChild(h('button', { class: 'btn', 'data-hevy-connect': '1', style: 'min-height:48px', text: 'Connect Hevy', onclick: function () { UI.open = true; UI.msg = ''; o.render(); } })); return c; }
      var n = function (t) { return h('span', { 'aria-hidden': 'true', style: 'flex:none;width:22px;height:22px;border-radius:50%;border:1px solid var(--line);display:inline-flex;align-items:center;justify-content:center;font-size:12px', text: t }); };
      c.appendChild(h('a', { class: 'btn', 'data-hevy-how': '1', href: 'https://hevy.com/settings?developer', target: '_blank', rel: 'noopener noreferrer', style: 'min-height:48px;display:flex;align-items:center;gap:10px;text-decoration:none;color:inherit' }, n('1'), h('span', { style: 'flex:1;text-align:left', text: 'Copy key in Hevy', style: 'white-space:nowrap' }), h('span', { class: 'small mute', text: 'Settings › Developer' })));
      var inp = h('input', { class: 'inp', type: 'text', 'data-hevy-key': '1', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Hevy API key', placeholder: 'Paste key', value: UI.val, style: 'box-sizing:border-box;color:var(--ink);flex:1;min-width:0', oninput: function () { UI.val = this.value; } });
      var paste = navigator.clipboard && navigator.clipboard.readText ? h('button', { class: 'btn', 'data-hevy-paste': '1', style: 'flex:none', text: 'Paste', onclick: function () { navigator.clipboard.readText().then(function (t) { UI.val = inp.value = String(t || '').trim(); }, function () { inp.focus(); }); } }) : null;
      c.appendChild(h('div', { class: 'row', style: 'gap:8px;align-items:center' }, n('2'), inp, paste));
      c.appendChild(h('div', { class: 'row', style: 'gap:8px' }, h('button', { class: 'btn pri', 'data-hevy-go': '1', style: 'flex:1', disabled: UI.busy, text: UI.busy ? 'Connecting...' : 'Connect', onclick: function () { var v = String(inp.value || '').trim(); if (!v) { UI.msg = 'Paste your key first.'; o.render(); return; } go({ key: v }); } }), h('button', { class: 'btn', disabled: UI.busy, text: 'Cancel', onclick: function () { UI.open = false; UI.msg = ''; o.render(); } })));
      if (UI.busy) c.appendChild(h('div', { class: 'small mute', 'data-hevy-prog': '1', text: 'Getting your workouts from Hevy' + (UI.n ? ' (' + UI.n + ')' : '') }));
      if (UI.msg) c.appendChild(h('div', { class: 'small warn', 'data-hevy-err': '1', style: 'line-height:1.45', text: UI.msg }));
      c.appendChild(h('div', { class: 'small mute', text: 'Your key stays on this phone.' }));
      return c;
    }
    c.appendChild(head(st.ek === 'key' ? 'err' : 'ok', st.ek === 'key' ? 'var(--warn)' : 'var(--jade, #3fb08f)'));
    c.appendChild(h('div', { class: 'small mute', 'data-hevy-last': '1', style: 'line-height:1.45', text: UI.busy ? 'Syncing...' : busy() ? (st.at ? 'Syncing...' : 'Getting your workouts from Hevy...') : st.at ? 'Last synced ' + ago(st.at) : 'Not synced yet.' }));
    if (UI.busy) c.appendChild(h('div', { class: 'small mute', 'data-hevy-prog': '1', text: 'Getting your workouts from Hevy' + (UI.n ? ' (' + UI.n + ')' : '') }));
    var em = UI.msg || st.err; if (em) c.appendChild(h('div', { class: 'small warn', 'data-hevy-err': '1', style: 'line-height:1.45', text: em }));
    c.appendChild(h('div', { class: 'row', style: 'gap:8px' }, h('button', { class: 'btn pri', 'data-hevy-sync': '1', style: 'flex:1;white-space:nowrap;padding-left:12px;padding-right:12px', disabled: UI.busy, text: 'Sync now', onclick: function () { go(null); } }),
      h('button', { class: 'btn', 'data-hevy-forget': '1', style: 'flex:none;white-space:nowrap;padding-left:14px;padding-right:14px', disabled: UI.busy || UI.ask, text: k === 'oauth' ? 'Disconnect Hevy' : 'Forget my Hevy key', onclick: function () {
        if (k !== 'oauth') { forget(); UI.msg = ''; o.say('Hevy key removed from this phone. Your synced workouts stay.'); o.render(); return; }
        hevyIds().then(function (ids) { UI.ask = { n: ids.length }; o.render(); }, function () { UI.ask = { n: 0 }; o.render(); }); } })));
    if (UI.ask && k === 'oauth') {
      var n0 = UI.ask.n, sets = n0 === 1 ? '1 set' : n0 + ' sets';
      c.appendChild(h('div', { class: 'small', 'data-hevy-ask': '1', style: 'line-height:1.45', text: n0 ? 'Disconnecting clears the ' + sets + ' that came in from Hevy from this phone. ' + (n0 === 1 ? 'It stays in Hevy, and connecting again brings it back.' : 'They stay in Hevy, and connecting again brings them back.') + ' Your own logs and imported files stay.' : 'Disconnect Hevy from this phone? Your own logs and imported files stay.' }));
      c.appendChild(h('div', { class: 'row', style: 'gap:8px' }, h('button', { class: 'btn', 'data-hevy-ask-yes': '1', style: 'flex:1;color:var(--warn)', text: n0 ? 'Disconnect and clear' : 'Disconnect', onclick: function () {
        UI.ask = null; forget(); UI.msg = '';
        purge().then(function (ids) { if (ids.length && o.removed) o.removed(ids); o.say(ids.length ? 'Hevy disconnected. ' + ids.length + (ids.length === 1 ? ' set' : ' sets') + ' from Hevy cleared from this phone.' : 'Hevy disconnected on this phone.'); o.render(); },
          function () { o.say('Hevy disconnected on this phone.'); o.render(); }); } }),
        h('button', { class: 'btn', 'data-hevy-ask-no': '1', style: 'flex:none', text: 'Cancel', onclick: function () { UI.ask = null; o.render(); } })));
    }
    return c;
  }
  window.HevySync = { body: body, bodyKept: bodyKept, bodyForget: bodyForget, start: start, back: function () { var b = BACK; if (b && b.ok) BACK = null; return b; }, oauthOn: oauthOn, key: key, state: state, forget: forget, purge: purge, isHevy: isHevy, SRC: SRC, rows: rows, merge: merge, pull: pull, sync: sync, busy: busy, card: card, GAP: GAP };
})();
