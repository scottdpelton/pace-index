/* Pace Index, the Hevy reader (Dec 17). Loaded first in the app's shell, only in the reader build (tools/reader_build.js sets window.SP_READER).
   The shell's own scoring and Progress screens run unchanged. This file is everything the reader does differently:
   a phone with nothing on it goes to the first page; Hevy's sign-in returns here; the first pull runs and goes straight to scoring;
   the only menu is Hevy (sync, disconnect, clear). There is no logger, no food log, no import and no sign-in in this build, and nothing links to one. */
/* Hevy's logo (mark and wordmark), white on whatever it sits on; on the Connect buttons only (Dec 21). Hevy developer terms s.11: marks beyond naming Hevy need Hevy's written approval */
window.PI_HEVY = '<svg class="hvl" viewBox="0 0 820 235" role="img" aria-label="Hevy"><path fill="currentColor" d="M74 231C54 226 25 217 22 216C16 213 9 206 6 199L2 192L2 123C2 76 2 50 3 46C5 34 11 25 21 20C23 19 37 15 51 10C76 3 79 3 86 3C99 4 108 10 114 22L118 28L118 50C118 65 118 74 117 77C114 86 104 94 97 91C95 90 94 89 93 89C93 88 92 75 92 60C92 33 92 33 89 31C88 30 85 29 84 29C82 29 70 32 57 36C39 41 32 44 31 45C29 47 29 52 29 118L29 189L31 191C33 192 45 196 59 200C93 210 92 211 92 179C92 156 93 152 98 142C104 130 112 124 142 107C156 98 170 90 172 89C174 87 176 83 178 80C180 75 180 74 181 51C182 30 182 27 184 23C186 17 192 11 198 7C208 1 216 1 239 8C278 19 278 20 285 26C289 29 292 33 293 36L296 42L296 118L296 194L293 200C289 206 284 212 278 215C273 218 224 232 217 233C208 234 194 228 189 221C187 219 185 216 184 213C182 209 182 208 181 185C181 170 181 160 182 158C184 152 194 143 199 143C200 143 202 144 204 145L206 148L207 176C208 202 208 203 210 205C211 205 212 206 214 207C215 207 227 204 241 200C260 194 267 192 268 190C270 188 270 183 270 118L270 48L268 46C266 43 261 42 242 36C228 32 216 29 214 29C212 29 211 30 209 32C207 34 207 36 207 54C207 76 205 85 200 95C193 106 186 111 157 128C118 151 118 150 118 182C118 203 117 210 113 217C105 229 88 235 74 231ZM358 118L358 64L372 64L386 64L387 84L387 104L403 104L419 104L419 84L419 64L433 64L447 64L447 118L447 172L433 172L419 172L419 150L419 129L403 129L387 129L387 150L386 172L372 172L358 172L358 118ZM498 118L498 64L532 64L567 64L567 76L567 88L547 88L526 88L526 96L526 104L544 105L561 106L561 117L561 128L544 129L526 129L526 138L526 148L548 148L569 148L569 160L569 172L534 172L498 172L498 118ZM620 119C611 90 604 65 604 65C604 64 611 64 619 64L634 64L634 67C635 69 638 80 641 93C644 105 647 121 649 129C652 144 653 146 653 145C654 145 658 127 663 105C668 83 672 65 673 65C673 64 701 64 701 65C701 66 692 97 675 155L670 172L653 172L635 172L620 119ZM758 153L758 134L742 100C733 80 726 64 726 64C726 64 733 64 741 64L756 64L764 88C769 101 773 110 773 110C774 109 777 98 782 86L789 64L804 64C812 64 819 64 819 64C819 64 814 75 808 88C802 100 795 116 792 122L787 134L787 153L787 172L772 172L758 172L758 153Z"/></svg>';
/* Dec 21 (owner): the reading screen, as a picture. "That graphic should be center of the screen, taking most of the screen, showing you that it's building and doing
   the work ... make it graphical ... it should feel like an app, not like a report." PICer draws one ring and five steps (Hevy, Workouts, Engine, Exercises, Index) in
   the middle of #s-read. It only reads what the shell already writes there (#bar's width, the classes and text of #r1 #r2 #r3, #r-err), so the shell is unchanged;
   reader.js tells it when the Hevy pull starts, counts and ends. The ring creeps between the shell's milestones so it never sits still while work runs. */
(function () {
  var NS = 'http://www.w3.org/2000/svg', R = 84, CIRC = 2 * Math.PI * R;
  var ICON = {
    hevy: '<path d="M10 13.5a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10.5a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>',
    wk: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
    eng: '<path d="M13 2.5 4.5 13.5h6.5l-1 8 8.5-11h-6.5z"/>',
    ex: '<path d="M10 6.5h10M10 12h10M10 17.5h10"/><path d="M3.5 6.5l1.3 1.3 2.2-2.6M3.5 12l1.3 1.3 2.2-2.6M3.5 17.5l1.3 1.3 2.2-2.6"/>',
    idx: '<path d="M4 16.5a8 8 0 1 1 16 0"/><path d="M12 16.5l4.2-5"/><circle cx="12" cy="16.5" r="1.2"/>'
  };
  var OK = '<path d="M5 12.5l4.5 4.5L19 7.5"/>';
  var STEPS = [['hevy', 'Hevy'], ['wk', 'Workouts'], ['eng', 'Engine'], ['ex', 'Exercises'], ['idx', 'Index']];
  var CAP = { wk: 'Getting your workouts from Hevy', eng: 'Starting the engine on your phone', ex: 'Recognizing your exercises', idx: 'Scoring your Index' };
  var S = { fetching: false, fetched: true, n: 0, cur: 0, tgt: 0, own: false }, root = null, arc, nEl, uEl, cEl, tEl, chip = {}, timer = null;
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { try { return Number(n).toLocaleString(); } catch (e) { return String(n); } };
  function st(id) { var e = $(id); return !e ? '' : /\bdone\b/.test(e.className) ? 'done' : /\brun\b/.test(e.className) ? 'run' : 'wait'; }
  function txt(id) { var e = $(id), s = e && e.querySelector('span'); return s ? s.textContent : ''; }
  function barPct() { var b = $('bar'); var p = b ? parseFloat(b.style.width) : 0; return isFinite(p) ? p : 0; }
  function svg(tag, at) { var e = document.createElementNS(NS, tag); Object.keys(at || {}).forEach(function (k) { e.setAttribute(k, at[k]); }); return e; }
  function mount() {
    var s = $('s-read'); if (!s || root) return;
    root = document.createElement('div'); root.className = 'pi-cer'; root.setAttribute('aria-live', 'polite'); root.setAttribute('data-pi-cer', '1');
    var ring = document.createElement('div'); ring.className = 'pi-ring';
    var g = svg('svg', { viewBox: '0 0 200 200', 'aria-hidden': 'true' });
    var defs = svg('defs'), lg = svg('linearGradient', { id: 'piG', x1: '0', y1: '0', x2: '1', y2: '1' });
    lg.appendChild(svg('stop', { offset: '0', 'stop-color': '#ffb27a' })); lg.appendChild(svg('stop', { offset: '1', 'stop-color': '#f07a40' })); defs.appendChild(lg); g.appendChild(defs);
    g.appendChild(svg('circle', { class: 'pi-glow', cx: 100, cy: 100, r: 70 }));
    for (var i = 0; i < 60; i++) { var a = i * 6 * Math.PI / 180, r0 = i % 5 ? 98 : 96; g.appendChild(svg('line', { class: 'pi-tk', x1: 100 + r0 * Math.sin(a), y1: 100 - r0 * Math.cos(a), x2: 100 + 100 * Math.sin(a), y2: 100 - 100 * Math.cos(a), opacity: i % 5 ? .5 : 1 })); }
    g.appendChild(svg('circle', { class: 'pi-trk', cx: 100, cy: 100, r: R }));
    var sp = svg('g', { class: 'pi-spin' }); sp.appendChild(svg('circle', { cx: 100, cy: 100, r: R - 12, 'stroke-dasharray': '18 ' + (2 * Math.PI * (R - 12)) })); g.appendChild(sp);
    arc = svg('circle', { class: 'pi-arc', cx: 100, cy: 100, r: R, transform: 'rotate(-90 100 100)', 'stroke-dasharray': CIRC, 'stroke-dashoffset': CIRC }); g.appendChild(arc);
    ring.appendChild(g);
    var mid = document.createElement('div'); mid.className = 'pi-mid';
    nEl = document.createElement('div'); nEl.className = 'pi-n'; uEl = document.createElement('div'); uEl.className = 'pi-u';
    var big = document.createElement('div'); big.className = 'pi-big'; big.innerHTML = '<svg viewBox="0 0 24 24">' + OK + '</svg>';
    mid.appendChild(nEl); mid.appendChild(uEl); mid.appendChild(big); ring.appendChild(mid); root.appendChild(ring);
    tEl = document.createElement('h2'); tEl.className = 'pi-t'; root.appendChild(tEl);
    cEl = document.createElement('div'); cEl.className = 'pi-c'; root.appendChild(cEl);
    var row = document.createElement('div'); row.className = 'pi-steps';
    STEPS.forEach(function (p) { var c = document.createElement('div'); c.className = 'pi-s'; c.setAttribute('data-pi-step', p[0]);
      c.innerHTML = '<div class="pi-d"><svg class="ic" viewBox="0 0 24 24">' + ICON[p[0]] + '</svg><svg class="ic-ok" viewBox="0 0 24 24">' + OK + '</svg></div><span>' + p[1] + '</span>';
      chip[p[0]] = c; row.appendChild(c); });
    root.appendChild(row);
    s.insertBefore(root, s.firstChild);
    var mo = new MutationObserver(render);
    ['r1', 'r2', 'r3', 'bar', 'r-err'].forEach(function (id) { var e = $(id); if (e) mo.observe(e, { attributes: true, childList: true, subtree: true, characterData: true }); });
    new MutationObserver(function () { if (!s.hidden) { if (!S.own) reset(true); S.own = false; tick(); } else stop(); }).observe(s, { attributes: true, attributeFilter: ['hidden'] });
    reset(true); if (!s.hidden) tick();
  }
  function set(k, v) { var c = chip[k]; if (!c) return; var was = c.getAttribute('data-st'); if (was === v) return; c.setAttribute('data-st', v); c.className = 'pi-s' + (v === 'wait' ? '' : ' ' + v); }
  function render() {
    if (!root) return;
    var r1 = st('r1'), r2 = st('r2'), r3 = st('r3'), p = barPct(), bad = !!($('r-err') && !$('r-err').hidden);
    var wk = S.fetched || r1 === 'done' || r2 === 'done' ? 'done' : 'run';
    var eng = r1 === 'done' ? 'done' : wk === 'done' ? 'run' : 'wait';
    var ex = r3 === 'done' ? 'done' : eng === 'done' ? 'run' : 'wait';
    var fin = r3 === 'done' && p >= 100 && !S.hold, idx = fin ? 'done' : ex === 'done' ? 'run' : 'wait';
    set('hevy', 'done'); set('wk', wk); set('eng', eng); set('ex', ex); set('idx', idx);
    /* the target the ring moves to: the Hevy pull fills the first 40%, then the shell's own bar */
    var t = S.fetching ? 8 + 32 * (S.n / (S.n + 60)) : Math.max(p, wk === 'done' ? 42 : 0); if (fin) t = 100; else if (S.hold) t = Math.min(t, 90); S.tgt = Math.max(S.tgt, Math.min(100, t));
    var m = /([\d,.]+)\s+sets/.exec(txt('r2'));
    if (m && r2 === 'done') { nEl.textContent = m[1]; uEl.textContent = 'sets read'; }
    else if (S.n) { nEl.textContent = fmt(S.n); uEl.textContent = S.fetching ? 'workouts from Hevy' : 'workouts read'; }
    else { nEl.textContent = Math.round(S.cur) + '%'; uEl.textContent = 'working'; }
    root.classList.toggle('fin', fin && !bad); root.classList.toggle('bad', bad);
    tEl.textContent = bad ? 'That didn\u2019t work.' : fin ? 'Your Index is ready' : 'Building your Index';
    var run = ['wk', 'eng', 'ex', 'idx'].filter(function (k) { return chip[k].getAttribute('data-st') === 'run'; })[0];
    cEl.textContent = bad ? '' : fin ? '' : (run ? CAP[run] : '') + (run === 'wk' && S.n ? ' (' + fmt(S.n) + ')' : '');
    draw();
  }
  function draw() { if (arc) arc.setAttribute('stroke-dashoffset', String(CIRC * (1 - Math.max(.02, Math.min(1, S.cur / 100))))); if (nEl && /%$/.test(nEl.textContent)) nEl.textContent = Math.round(S.cur) + '%'; }
  function tick() { stop(); timer = setInterval(function () {
    var cap = S.tgt >= 100 ? 100 : Math.min(97, S.tgt + 9);   /* creep a little past the last milestone while work runs, never to the end */
    S.cur = S.tgt >= 100 ? 100 : S.cur < S.tgt ? S.tgt : S.cur + (cap - S.cur) * 0.035; draw();
    if (S.cur >= 100 || ($('r-err') && !$('r-err').hidden)) stop(); }, 250); }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }
  function reset(fetched) { S.fetching = false; S.fetched = !!fetched; S.n = 0; S.cur = 4; S.tgt = 4; render(); }
  window.PICer = {
    mount: mount,
    begin: function (hold) { mount(); S.own = true; S.hold = !!hold; reset(false); S.fetching = true; render(); tick(); },   /* reader.js: the Hevy pull is starting; hold: the engine scores after the read, on this same screen, so the ring does not finish at the read */
    count: function (n) { S.n = n || 0; render(); },
    fetched: function () { S.fetching = false; S.fetched = true; render(); },
    /* Dec 21 (owner: one animation; the ring is the opening moment, so it closes): a picture of the ring stays on top while the Index opens under it, completes,
       says ready and fades, under a second. The Index never waits for it: it is already drawing. Nothing with reduced motion. */
    finish: function () {
      var s = $('s-read'); if (!root || !s || s.hidden || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
      var q = root.getBoundingClientRect(), o = document.createElement('div'), c = root.cloneNode(true); if (!q.width) return;
      o.className = 'pi-fin'; o.setAttribute('aria-hidden', 'true'); c.removeAttribute('data-pi-cer'); c.removeAttribute('aria-live');
      c.style.cssText = 'position:absolute;left:' + q.left + 'px;top:' + q.top + 'px;width:' + q.width + 'px'; o.appendChild(c); document.body.appendChild(o);
      c.getBoundingClientRect();   /* the ring as it was, then the change, so it moves */
      c.classList.add('fin'); c.querySelector('.pi-arc').setAttribute('stroke-dashoffset', '0'); c.querySelector('.pi-t').textContent = 'Your Index is ready'; c.querySelector('.pi-c').textContent = '\u00a0';
      [].forEach.call(c.querySelectorAll('.pi-s'), function (x) { x.className = 'pi-s done'; });
      setTimeout(function () { o.classList.add('out'); }, 650); setTimeout(function () { o.remove(); }, 950);
    }
  };
  document.addEventListener('DOMContentLoaded', mount);
})();
(function () {
  var ls = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; };
  var back = /^#hevy-oauth/.test(location.hash || '');
  if (!back && !ls('sp:hevyo') && !ls('thebuild:v1') && !ls('thebuild:cal')) { window.SPReader = { boot: function () {}, sheet: function () {} }; location.replace('start.html'); return; }   /* the rest of this page still runs until the browser leaves: it finds a reader that does nothing */
  window.SPFood = { reader: 1 };   /* there is no food log here: the shell's reader of it finds nothing and never asks for food.js */
  /* the dashboard's "open the logger" messages have nowhere to go here */
  window.addEventListener('message', function (e) { if (e.data && /^(open-log|open-wi|add-mf|intro-done|intro-signin|set-goal)$/.test(e.data.thebuild || '')) e.stopImmediatePropagation(); }, true);

  var $ = function (id) { return document.getElementById(id); };
  var el = function (tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  var COPY = { 'Reading your log...': 'Reading your workouts...', 'Nothing logged in Pace Index yet.': 'No workouts found in Hevy yet.' };

  /* ---- phases from Hevy body weight (Dec 19, owner: "Yes build phases"). Off unless the lifter turns it on (sp:bwok; Hevy developer terms §8).
     The engine finds a phase from the trend of body weight (28-day slope, cut or surplus past 0.125% of body weight a week, 3-week minimum).
     Here it only gets weigh-ins dense enough to trust: the latest unbroken stretch (no gap over 8 days) of 28 days or more, averaging 3 or more
     weigh-ins a week, with the last one inside 10 days. Audit on one lifter's year of daily weigh-ins, thinned to 4, 3, 2 and 1 a week (6 random
     schedules each): days filed in the same phase as daily weigh-ins 98.9%, 98.1%, 94.7% and 79.4%; at 1 a week a cut showed up 2 to 4 weeks late.
     Anything less and the reader keeps its one starting weight: no phases, as before. docs/PACE_INDEX_README.md, "How reliable is it". */
  var BWOK = 'sp:bwok', PH = 'sp:piph', B0 = 'sp:bw0';
  function bwOn() { return ls(BWOK) === '1'; }
  function dn(d) { return Math.round(Date.parse(d + 'T12:00:00Z') / 864e5); }
  function stretch(w) {
    w = (w || []).filter(function (x) { return x && /^\d{4}-\d\d-\d\d$/.test(x[0]) && x[1] > 0; }).sort(function (a, b) { return a[0] < b[0] ? -1 : 1; }); if (!w.length) return null;
    var t = new Date(), today = dn(t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0')), out = [w[w.length - 1]];
    if (today - dn(out[0][0]) > 10) return null;
    for (var i = w.length - 2; i >= 0; i--) { if (dn(out[0][0]) - dn(w[i][0]) > 8) break; out.unshift(w[i]); }
    var span = dn(out[out.length - 1][0]) - dn(out[0][0]);
    return span >= 28 && out.length >= 3 * span / 7 ? out : null;
  }
  /* Dec 21 (owner: his phases stayed off and he could not tell why): the Hevy menu says what Hevy gave and why phases are on or off. Count and dates only, no weights. */
  function bwWhy() {
    var w = HevySync.bodyKept().filter(function (x) { return x && /^\d{4}-\d\d-\d\d$/.test(x[0]); }).sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
    if (!w.length) return 'Body weight from Hevy: none found. Phases off: log weigh-ins in Hevy, 3 or more a week.';
    var fd = function (d) { return new Date(d + 'T12:00:00').toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }); }, t = new Date();
    var age = dn(t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0')) - dn(w[w.length - 1][0]);
    var head = 'Body weight from Hevy: ' + w.length + ' weigh-in' + (w.length === 1 ? '' : 's') + ', ' + (w.length === 1 ? fd(w[0][0]) : fd(w[0][0]) + ' to ' + fd(w[w.length - 1][0])) + '. ';
    if (stretch(w)) return head + 'Phases on.';
    if (age > 10) return head + 'Phases off: the latest is ' + age + ' days old, and phases need one in the last 10 days.';
    return head + 'Phases off: they need 3 or more a week for 4 weeks, with no gap over 8 days.';
  }
  /* the weigh-ins the engine gets: the trusted stretch, or the latest single weight (no phases) */
  function mixW(wi) {
    var s = bwOn() ? stretch(HevySync.bodyKept()) : null, w = (wi || []).slice().sort(function (a, b) { return a[0] < b[0] ? -1 : 1; }), own = null;
    try { own = JSON.parse(ls(B0) || 'null'); } catch (e) {}
    ls(PH, s ? '1' : null);
    if (s) { if (!own && w.length) ls(B0, JSON.stringify(w[w.length - 1])); return s.map(function (x) { return [x[0], x[1]]; }); }
    /* off: back to the weight the lifter entered, so no Hevy body weight stays behind (privacy page: turning phases off deletes them) */
    return own ? [own] : w.length ? [w[w.length - 1]] : w;
  }
  function applyW() { try { if (typeof ST !== 'undefined' && ST && ST.wi) { var n = mixW(ST.wi), was = JSON.stringify(ST.wi); ST.wi = n; saveST(); return was !== JSON.stringify(n); } } catch (e) {} return false; }
  function readBody() { if (!bwOn() || HevySync.key() !== 'oauth') return Promise.resolve(null); return HevySync.body().catch(function (e) { if (e && e.kind === 'scope') { ls(BWOK, null); HevySync.bodyForget(); toast('Hevy did not share body weight, so phases stay off. Workouts are unaffected.'); } return null; }); }
  function prefill() { try { var w = HevySync.bodyKept(), b = $('bw'); if (!w.length || !b || b.value) return; var lb = w[w.length - 1][1]; b.value = (typeof S !== 'undefined' && S.unit === 'kg') ? (lb / 2.2046226).toFixed(1) : lb.toFixed(1); b.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {} }

  function home() { location.replace('start.html'); }
  /* everything this reader keeps is on this phone: Hevy's workouts, the starting point and the score. Disconnect clears all of it. */
  function clearAll() {
    try { HevySync.forget(); } catch (e) {}
    var done = function () { try { Object.keys(localStorage).filter(function (k) { return /^(thebuild|sp:)/.test(k); }).forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {} home(); };
    try { BuildLocal.clear().then(done, done); } catch (e) { done(); }
  }

  /* first pull after Hevy says yes: the reading screen, then the app's own scoring of the sets now on this phone */
  /* Hevy developer terms, clause 9: when the connection ends, what came through it goes, without waiting to be asked. Hevy answers "no longer connected"
     when the lifter removes Pace Index under Apps and AI plugins in Hevy (the token is refused and cannot be renewed). A network failure is not that. */
  function gone(e) { return !!(e && e.kind === 'key' && !HevySync.key()); }
  function ended() { try { sessionStorage.setItem('pi:err', 'Hevy says Pace Index is no longer connected, so your workouts and numbers were cleared from this phone. They are still in Hevy. Connect again to bring them back.'); } catch (e) {} clearAll(); }
  /* Dec 21 (owner, incognito test: "after it finishes, it then prompts me to put in my weight, and then it goes back to the same old graphical interface
     where it shows building your index in simple copy"): the starting point is asked first, right after Hevy says yes; then one ring runs through the pull
     and the scoring, and the shell's own scoring screen (s-run) is never shown on the way. A returning lifter (a plan on this phone) is not asked again. */
  var PRE = null, bodyP = null;   /* PRE: 'ask' while the starting point shows before the pull; 'go' while the pull and the scoring run under the ring */
  function first() {
    if (typeof ST !== 'undefined' && ST) { PRE = 'go'; return pull(); }
    PRE = 'ask'; bodyP = readBody(); bodyP.then(prefill); var eb = document.querySelector('#s-plan .eyebrow'); if (eb && /last step/i.test(eb.textContent)) eb.textContent = 'First step'; show('s-plan');
  }
  function pull() {
    if (window.PICer) PICer.begin(true); show('s-read'); readReset(); var t = $('r2t'); if (t) t.textContent = 'Get your workouts from Hevy';
    HevySync.sync({ force: true, progress: function (n) { if (t) t.textContent = 'Getting your workouts from Hevy (' + n + ')'; if (window.PICer) PICer.count(n); } }).then(function () { return BuildLocal.all(); }).then(function (rows) {
      if (!(rows || []).length) return none('No workouts found in your Hevy account yet. Log a few in Hevy, then open this again.');
      if (window.PICer) PICer.fetched(); if (t) t.textContent = 'Read your Hevy workouts'; var bp = bodyP || readBody(); bodyP = null; return bp.then(function () { prefill(); applyW(); scoreLocal(); });
    }, function (e) { none((e && e.message) || 'Hevy is not answering right now.'); });
  }
  /* the locked screen's read found something new: score it under the same ring, so opening later looks like opening on the first day */
  function ringScore() { PRE = 'go'; if (window.PICer) { PICer.begin(true); PICer.fetched(); } show('s-read'); scoreLocal(); }
  function none(msg) { var x = $('r-err'); if (x) { x.hidden = false; x.textContent = msg; } var r = $('r-retry'); if (r) { r.hidden = false; r.textContent = 'Try again'; r.onclick = function () { x.hidden = true; r.hidden = true; PRE = 'go'; pull(); }; } }

  function ago(t) { var m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; var d = new Date(t); return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  /* the one menu: Hevy */
  function sheet() {
    var old = $('pi-sheet'); if (old) old.remove();
    var w = el('div'); w.id = 'pi-sheet'; var c = el('div', 'pi-card'); w.appendChild(c); w.onclick = function (e) { if (e.target === w) w.remove(); };
    var tk = null; try { tk = JSON.parse(ls('sp:hevyo') || 'null'); } catch (e) {} var st = HevySync.state(), on = HevySync.key() === 'oauth';
    c.appendChild(el('h2', null, 'Hevy connection'));
    c.appendChild(el('p', 'pi-st', on ? (tk && tk.u ? 'Connected as ' + tk.u + '. ' : 'Connected. ') + (st.at ? 'Last read ' + ago(st.at) + '.' : '') : 'Not connected. Your last numbers stay until you clear this phone.'));
    if (st.err && on) c.appendChild(el('p', 'pi-warn', st.err));
    c.appendChild(el('p', 'pi-fine', 'Read-only: nothing is written to Hevy. Your workouts and your numbers stay on this phone. Keep logging in Hevy and new workouts are read when you open this.'));
    if (on) {
      var bw = el('div', 'pi-bw'), lab = el('label', 'pi-sw'), cb = el('input'); cb.type = 'checkbox'; cb.checked = bwOn(); cb.setAttribute('data-pi-bw', '1'); lab.appendChild(cb); lab.appendChild(el('span', null, 'Phases from my Hevy body weight')); bw.appendChild(lab);
      var ph = ls(PH) === '1';
      if (bwOn()) bw.appendChild(el('p', ph ? 'pi-fine' : 'pi-warn', bwWhy())).setAttribute('data-pi-bwst', '1');
      bw.appendChild(el('p', 'pi-fine', bwOn() ? 'Reads only the weight and date of your Hevy body measurements, kept on this phone.' : 'Off. When on, Pace Index reads the weight and date of each body measurement in Hevy (nothing else is kept), keeps them on this phone and uses them only to find your phases. Turning it off clears them from this phone.'));
      cb.onchange = function () { cb.disabled = true; if (cb.checked) { ls(BWOK, '1'); try { window.spEvt && spEvt('pi-bw-on'); } catch (x) {} readBody().then(function () { w.remove(); applyW(); scoreLocal(); }); } else { ls(BWOK, null); HevySync.bodyForget(); w.remove(); applyW(); scoreLocal(); } };
      c.appendChild(bw);
    }
    if (on) { var s = el('button', 'pi-b pri', 'Read Hevy now'); s.setAttribute('data-pi-sync', '1'); s.onclick = function () { s.disabled = true; s.textContent = 'Reading Hevy...'; HevySync.sync({ force: true }).then(function (r) { return readBody().then(function () { return r; }); }).then(function (r) { var n = r && r.added ? r.added.length : 0; w.remove(); toast(n ? n + ' new sets from Hevy' : 'Hevy: up to date'); if (applyW() || n) scoreLocal(); }, function (e) { if (gone(e)) return ended(); s.disabled = false; s.textContent = 'Read Hevy now'; toast((e && e.message) || 'Hevy is not answering right now.'); }); }; c.appendChild(s); }
    else { var g = el('button', 'pi-b pri', 'Connect with Hevy'); g.innerHTML = 'Connect with ' + window.PI_HEVY; g.setAttribute('aria-label', 'Connect with Hevy'); g.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:8px'; g.setAttribute('data-pi-connect', '1'); g.onclick = function () { HevySync.start(); }; c.appendChild(g); }
    var d = el('button', 'pi-b warn', on ? 'Disconnect and clear this phone' : 'Clear this phone'); d.setAttribute('data-pi-clear', '1');
    d.onclick = function () { if (d.getAttribute('data-sure')) return clearAll(); d.setAttribute('data-sure', '1'); d.textContent = 'Tap again to clear everything here'; note.hidden = false; };
    c.appendChild(d); var note = el('p', 'pi-fine', 'This removes every workout and number from this phone. Nothing changes in Hevy, and connecting again brings it back.'); note.hidden = true; c.appendChild(note);
    var f = el('p', 'pi-links'); f.innerHTML = '<a href="privacy.html">Privacy</a> &middot; <a href="start.html#how">How it\'s calculated</a> &middot; <a href="mailto:strengthpace@gmail.com">Feedback</a>'; c.appendChild(f);
    var x = el('button', 'pi-b', 'Close'); x.onclick = function () { w.remove(); }; c.appendChild(x);
    document.body.appendChild(w);
  }

  function boot() {
    var b = window.HevySync && HevySync.back();
    try { if (/^#import$/.test(location.hash)) history.replaceState(null, '', location.pathname); } catch (e) {}
    if (b && b.err) { try { sessionStorage.setItem('pi:err', b.err); } catch (e) {} return home(); }
    if (b && b.ok) return first();
    if (ST) return goHome();
    var c = loadCal(); if (c) return showCal(c);
    if (HevySync.key()) return first();   /* connected, nothing scored yet (the page was closed mid-way) */
    home();
  }

  /* after the shell's own script has run: the header says what this is, and its one button opens the Hevy menu */
  document.addEventListener('DOMContentLoaded', function () {
    document.documentElement.classList.add('pi');
    /* the engine wants a goal; nobody is asked. Phases, when on, come from the weight trend (above), not from this field */
    var gm = document.querySelector('#goals [data-g=maintain]'); if (gm) gm.click();
    /* Dec 21 (owner: "leave the Hevy logo in the connect button and remove it from the upper right"): the menu button is a settings gear; Hevy's logo is only on Connect */
    var GEAR = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
    var a = $('b-acct'); if (a) { a.innerHTML = GEAR; a.setAttribute('aria-label', 'Hevy connection and settings'); a.onclick = sheet; a.setAttribute('data-pi-menu', '1'); }
    var cn = $('cal-new'); if (cn) { cn.innerHTML = GEAR; cn.setAttribute('aria-label', 'Hevy connection and settings'); cn.onclick = sheet; cn.setAttribute('data-pi-menu', '1'); }
    var cs = $('cal-start'); if (cs) { cs.textContent = 'Read Hevy now'; cs.onclick = function () { cs.disabled = true; HevySync.sync({ force: true }).then(function (r) { return readBody().then(function () { return r; }); }).then(function (r) { cs.disabled = false; var n = r && r.added ? r.added.length : 0; toast(n ? n + ' new sets from Hevy' : 'Hevy: up to date'); if (applyW() || n) ringScore(); }, function (e) { if (gone(e)) return ended(); cs.disabled = false; toast((e && e.message) || 'Hevy is not answering right now.'); }); }; }
    try { var t0 = toast; toast = function (m, o) { return t0(COPY[m] || m, o); }; } catch (e) {}
    /* the order above: Go on the starting point starts the pull; on the way, the shell's "s-plan" (asked already) scores at once and its "s-run" stays under the ring */
    var gp = $('go-plan'), g0 = gp && gp.onclick; if (gp) gp.onclick = function () { if (PRE === 'ask') { if (!planOk()) return; PRE = 'go'; return pull(); } return g0 && g0.apply(this, arguments); };
    try { var sh0 = show; show = function (id) {
      if (PRE === 'go') { if (id === 's-plan') { setTimeout(function () { runBuild(); }, 0); return; } if (id === 's-run') return; if (id === 's-res' && window.PICer) PICer.finish(); if (id !== 's-read') PRE = null; }
      return sh0.apply(this, arguments); }; } catch (e) {}
    var re = $('run-err'); if (re) new MutationObserver(function () { if (PRE === 'go' && !re.hidden) { PRE = null; sh0('s-run'); } }).observe(re, { attributes: true, attributeFilter: ['hidden'] });
    try { var e0 = engineRun; engineRun = function (plan, wi) { var m = mixW(wi), l = m[m.length - 1]; if (l) { plan = Object.assign({}, plan, { weight_lb: l[1], weigh_date: l[0] }); } return e0(plan, m); }; } catch (e) {}
  });
  window.SPReader = { boot: boot, sheet: sheet, clearAll: clearAll, ended: ended, stretch: stretch, mixW: mixW };
})();
