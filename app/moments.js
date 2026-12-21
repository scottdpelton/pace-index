/* Moments: the few well-timed alerts that help people find features and read their reports (Nov 26, owner: "more alerts or reports ... not busy").
   One queue shared by Train (./), Fuel (./) and the dashboard (dash/index.html). Rules:
   - Each moment has an id, a priority and a trigger the page computes from data on the phone. Nothing here talks to a server.
   - At most ONE alert per app open: the first page that has a candidate claims the open, highest priority wins, and every page then shows that one or none.
     An open is a browser session (sessionStorage), the same test the beta ask uses.
   - Done (opened or closed with x) = never again. "Not now" = hidden for 3 days. At most one moment a day.
   - Graph pulses (the dashboard's "How to read this" hint) are quieter than an alert: at most one per open, never in an open that showed an alert, once per chart.
   Priorities: Index unlock 100 > weekly report 80 > a feature first 60s > graph pulse (no number: it never competes with an alert). */
(function () {
  var P = 'sp:mom:';
  function lg(k) { try { return localStorage.getItem(P + k); } catch (e) { return null; } }
  function ls(k, v) { try { localStorage.setItem(P + k, v); } catch (e) {} }
  function sg(k) { try { return sessionStorage.getItem(P + k); } catch (e) { return null; } }
  function ss(k, v) { try { sessionStorage.setItem(P + k, v); } catch (e) {} }
  /* the open counter: +1 the first time any page asks in a new browser session */
  function openNo() {
    var n = +sg('o'); if (n) return n;
    n = (+lg('opens') || 0) + 1; ls('opens', String(n)); ss('o', String(n)); return n;
  }
  function isDone(id) { return lg('d:' + id) === '1'; }
  function ymdOf(t) { return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2); }
  /* Not now holds a moment for 3 days (owner, Nov 26: value without being too much) */
  function laterHeld(id) { var v = lg('l:' + id) || ''; return v.indexOf('-') > 0 && ymdOf(new Date()) < v; }
  /* anonymous counts only (GoatCounter events, like the funnel): which moments show, get opened, closed or put off. No ids, no data. */
  function kind(id) { var iv = /^inv:([a-z]+)/.exec(id); if (iv) return 'inv' + iv[1]; return /^week:/.test(id) ? 'week' : String(id).replace(/^f:/, '').replace(/[^a-z0-9]/gi, ''); }
  function ev(what, id) { try { var f = window.spEvt || (window.parent && window.parent !== window && window.parent.spEvt); if (f) f('m-' + what + '-' + kind(id)); } catch (e) {} }
  function eligible(c) { return c && c.ok && !isDone(c.id) && !laterHeld(c.id); }
  /* Dec 20 (owner: a phone that ignored one card on every one of 11 opens a day for 12 days): a moment shows on at most 3 opens in a row without a tap.
     Then it rests 3 days; after a second rest it is done for good. Opened, x and Not now work as before. */
  var IGN_SHOWS = 3, IGN_RESTS = 2;
  function restIgnored(c) {
    var n = +lg('sh:' + c.id) || 0; if (n < IGN_SHOWS) return false;
    ls('sh:' + c.id, '0'); var r = (+lg('sr:' + c.id) || 0) + 1; ls('sr:' + c.id, String(r));
    if (r >= IGN_RESTS) ls('d:' + c.id, '1'); else { var t = new Date(); t.setDate(t.getDate() + 3); ls('l:' + c.id, ymdOf(t)); }
    ev('rest', c.id); return true;
  }
  /* cands: [{ id, pri, ok }]. Returns the one to show on this page now, or null. */
  function pick(cands) {
    var o = openNo(), claimed = sg('a');
    if (claimed) { if (claimed === '-') return null; var m = (cands || []).filter(function (c) { return c.id === claimed; })[0]; return eligible(m) ? m : null; }
    var ok = (cands || []).filter(eligible).filter(function (c) { return !restIgnored(c); }).sort(function (a, b) { return b.pri - a.pri; }), dy = (lg('day') || '').split('|'), td = ymdOf(new Date());
    /* one moment a day at most: a later open the same day may show the same one again (until it is opened), never a second one */
    var best = dy[0] === td ? ok.filter(function (c) { return c.id === dy[1]; })[0] : ok[0];
    if (!best) return null;
    ss('a', best.id); ls('sh:' + best.id, String((+lg('sh:' + best.id) || 0) + 1)); ls('last', best.id + '@' + o); if (dy[0] !== td || dy[1] !== best.id) { ls('day', td + '|' + best.id); } ev('show', best.id); return best;
  }
  function done(id) { ls('d:' + id, '1'); if (sg('a') === id) ss('a', '-'); }
  function later(id) { var t = new Date(); t.setDate(t.getDate() + 3); ls('l:' + id, ymdOf(t)); if (sg('a') === id) ss('a', '-'); ev('later', id); }
  /* a chart's first-time pulse: once per chart, one per open, never beside an alert */
  function pulseOk(key) { openNo(); return !sg('a') && !sg('p') && !isDone('how:' + key); }
  function pulsed(key) { ss('p', key); done('how:' + key); }
  /* the first day this phone had a scored Index, so "a week after the unlock" is real time, not a guess. Set by any page that sees the Index. */
  function indexSince(has) { var d = lg('idx0'); if (!d && has) { var t = new Date(); d = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2); ls('idx0', d); } return d; }
  /* a milestone one page sees and another shows (a new high at the end of a workout, shown on Train afterwards) */
  function note(k, v) { ls('n:' + k, JSON.stringify(v)); }
  function noted(k) { try { return JSON.parse(lg('n:' + k) || 'null'); } catch (e) { return null; } }

  /* ---------- the card: one look on every page ----------
     tone 'data' is the weekly report (jade, alert style like Train's orange unlock banner); 'quiet' is a feature first (panel, jade icon, no glow). */
  var CSS = '.mom{position:relative;display:flex;flex-direction:column;gap:12px;padding:14px 14px 14px 16px;border-radius:18px;color:#f2f1ee;font-family:inherit}'
    + '.mom.data{border:1px solid rgba(63,174,122,.55);background:linear-gradient(135deg,rgba(63,174,122,.22),rgba(63,174,122,.06) 70%);box-shadow:0 10px 30px -16px rgba(63,174,122,.5)}'
    + '.mom.quiet{border:1px solid #34363a;background:#18191b}'
    + '.mom-r{display:flex;gap:12px;align-items:flex-start}.mom-ic{flex:none;width:40px;height:40px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center}'
    + '.mom.data .mom-ic{background:#3fae7a;color:#08130d}.mom.quiet .mom-ic{background:rgba(63,174,122,.14);color:#3fae7a}'
    + '.mom-c{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}.mom-k{font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#6fcf9f}'
    + '.mom-t{font-size:17px;font-weight:700;line-height:1.25}.mom-t .n{font-variant-numeric:tabular-nums}.mom-l{font-size:14px;line-height:1.45;color:#c9d6cf}.mom.quiet .mom-l{color:#a9aaa6}'
    + '.mom-x{flex:none;width:36px;height:36px;margin:-6px -6px 0 0;border:0;border-radius:50%;background:transparent;color:#9a9a96;font-size:20px;line-height:1;cursor:pointer}'
    + '.mom-b{display:flex;gap:8px;align-items:center;margin-left:52px;flex-wrap:wrap}'
    + '.mom-go{display:inline-flex;align-items:center;min-height:42px;padding:0 16px;border-radius:12px;border:1px solid #3fae7a;background:#3fae7a;color:#08130d;font:700 15px/1 inherit;font-family:inherit;cursor:pointer;text-decoration:none}'
    + '.mom.quiet .mom-go{background:transparent;color:#3fae7a}'
    + '.mom-no{min-height:42px;padding:0 10px;border:0;background:transparent;color:#9a9a96;font:600 14px/1 inherit;font-family:inherit;cursor:pointer}'
    + '@media (prefers-reduced-motion:no-preference){.mom{animation:momIn .45s cubic-bezier(.2,.8,.2,1) both}@keyframes momIn{from{opacity:0;transform:translateY(-6px)}}}';
  var ICONS = {
    week: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 15.5l2.5 2 5-5"/></svg>',
    trend: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/></svg>',
    star: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/></svg>',
    pace: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4.5 16a8 8 0 1 1 15 0"/><path d="M12 14l4-5"/><circle cx="12" cy="14.5" r="1.4" fill="currentColor"/></svg>',
    mail: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7l8.5 6 8.5-6"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
    scale: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 10a3.5 3.5 0 0 1 6 0"/><path d="M12 10l1.5-2"/></svg>'
  };
  function css() { if (document.getElementById('mom-css')) return; var s = document.createElement('style'); s.id = 'mom-css'; s.textContent = CSS; document.head.appendChild(s); }
  function el(t, cls, txt) { var e = document.createElement(t); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  /* o: { id, tone, icon, kicker, title, num (optional: the one number, set apart in the title), line, go, onGo, later (true: show "Not now"), no (a label: an explicit
     answer, e.g. "No thanks", which ends it like x and calls onNo), onClose } */
  function card(o) {
    css(); var c = el('div', 'mom ' + (o.tone || 'quiet')); c.setAttribute('role', 'status'); c.setAttribute('data-moment', o.id);
    var r = el('div', 'mom-r'), ic = el('span', 'mom-ic'); ic.innerHTML = ICONS[o.icon] || ICONS.trend; r.appendChild(ic);
    var tx = el('div', 'mom-c'); tx.appendChild(el('span', 'mom-k', o.kicker));
    var t = el('b', 'mom-t'); if (o.num != null) { var n = el('span', 'n', o.num); n.setAttribute('data-moment-num', o.num); t.appendChild(n); t.appendChild(document.createTextNode(' ')); } t.appendChild(document.createTextNode(o.title)); tx.appendChild(t);
    if (o.line) tx.appendChild(el('span', 'mom-l', o.line)); r.appendChild(tx);
    var x = el('button', 'mom-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.setAttribute('data-moment-x', '1');
    x.onclick = function () { ev('close', o.id); done(o.id); c.remove(); o.onClose && o.onClose(); }; r.appendChild(x); c.appendChild(r);
    var b = el('div', 'mom-b'), g = el('button', 'mom-go', o.go + ' ›'); g.type = 'button'; g.setAttribute('data-moment-go', '1');
    g.onclick = function () { ev('open', o.id); done(o.id); o.onGo && o.onGo(); }; b.appendChild(g);
    if (o.later) { var nn = el('button', 'mom-no', 'Not now'); nn.type = 'button'; nn.setAttribute('data-moment-later', '1'); nn.onclick = function () { later(o.id); c.remove(); o.onClose && o.onClose(); }; b.appendChild(nn); }
    if (o.no) { var nb = el('button', 'mom-no', o.no); nb.type = 'button'; nb.setAttribute('data-moment-no', '1'); nb.onclick = function () { ev('no', o.id); done(o.id); c.remove(); o.onNo && o.onNo(); o.onClose && o.onClose(); }; b.appendChild(nb); }
    c.appendChild(b); return c;
  }
  /* Nov 26 (owner: "only ping people that haven't looked at the reports or sections we're pushing them to"): pages record visits to each destination
     (count and the last few days); a moment is skipped for someone who already goes there on their own. */
  function today() { var t = new Date(); return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2); }
  function vget(k) { try { return JSON.parse(lg('v:' + k) || 'null') || { n: 0, days: [] }; } catch (e) { return { n: 0, days: [] }; } }
  function visit(k) { var v = vget(k), d = today(); v.n++; if (v.days[v.days.length - 1] !== d) { v.days.push(d); v.days = v.days.slice(-12); } ls('v:' + k, JSON.stringify(v)); }
  /* how many times, and on how many days since `since` (YYYY-MM-DD, optional) */
  function visits(k, since) { var v = vget(k); return { n: v.n, days: since ? v.days.filter(function (d) { return d >= since; }).length : v.days.length, last: v.days[v.days.length - 1] || null }; }
  window.SPMoments = { pick: pick, done: done, later: later, isDone: isDone, openNo: openNo, pulseOk: pulseOk, pulsed: pulsed, indexSince: indexSince, note: note, noted: noted, card: card, visit: visit, visits: visits };
})();
