/* "Building your Index" (Nov 16): what a lifter sees before there is a scored Index, on the logger's finish screen and on the Progress tab.
   It is drawn in the everyday Pace Index gauge's own shape and light (geometry and glow copied from dash/index.html), so unlocking turns into that screen.
   - The big arc is reserved for the everyday gauge. Here it only warms up as a whole: no fill, no end dot, no tick, so it says nothing about pace.
   - Four short arcs around the lock are the progress, one per movement (push top left, pull top right, hinge bottom right, squat bottom left). Each fills a fifth per
     counted session of that movement's best lift (MoveCount, the engine's own gate). A full arc is a joined movement; two joined open the Index (Nov 22).
   - Each dot is one reading: the best working set of one lift in one workout, placed by date and by how it compares with that lift's first session.
     Three kinds: a lift's first session (a hollow ring, the starting point), sessions held back while the lift settles in (white), and sessions that count (green).
     A faint "start" line marks the starting level, so higher means stronger than where you started.
   - Tap a dot, an arc or the lock: a small label inside the picture says what it is and why. No sentence sits under the picture at rest, except to name a movement still missing.
   - The fog along the bottom is all the sets logged: the work the readings rise out of. It is atmosphere, not a measurement.
   - No number is shown. The early read ran far above the scored Index in both backtests (docs/BACKTEST_EARLY_PACE_NOV16.md, BACKTEST_NEW_LIFTER_SIM_NOV16.md).
   Contract and self-check: docs/BUILD_LOOP.md, scripts/selfcheck.sh. state() is pure. */
(function (root) {
  'use strict';
  var MV = ['Squat', 'Hinge', 'Push', 'Pull'], NEED = 5, JADE = '#3fae7a', INK = '#f2f1ee', NS = 'http://www.w3.org/2000/svg', SEQ = 0;
  var QUAD = [{ k: 'Push', a: -180 }, { k: 'Pull', a: -90 }, { k: 'Hinge', a: 0 }, { k: 'Squat', a: 90 }], GAP = 16, SPAN4 = 90 - GAP;
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function gap(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }

  /* A comeback: after a gap of 21 days or more (and well past the lift's usual gap) the engine only counts strength above the pre-break level (docs/SPEC_PACE_INDEX_MASTER.md, "Break").
     Before there is a score the engine has not run, so this is a plain mirror of that rule: the sessions after the gap, until the lift passes its old level,
     or has had 6 sessions and as many weeks as the break lasted (12 at most). It is close, not exact (docs/HANDOFF_NOV13_SHARE.md, Nov 16 dot categories), so the label says what the rule is and nothing more. */
  /* Dec 9 (owner, backtested): a gap is a break at 21+ days only when it is also 1.5 times the lift's usual gap (median of its last 4), or 6+ weeks; the engine's _usual / BREAK_REL */
  function isBreak(list, i) {
    var g = list[i].d - list[i - 1].d, iv = [], j; if (g < 21) return false; if (g >= 42) return true;
    for (j = i - 1; j > 0 && iv.length < 4; j--) iv.push(list[j].d - list[j - 1].d); iv.sort(function (a, b) { return a - b; });
    return g >= 1.5 * (iv.length ? iv[Math.floor((iv.length - 1) / 2)] : 0);
  }
  function markBreaks(dots) {
    var by = {}; dots.forEach(function (d) { (by[d.lift] = by[d.lift] || []).push(d); });
    Object.keys(by).forEach(function (k) {
      var list = by[k].slice().sort(function (a, b) { return a.d - b.d; }), s = null;
      list.forEach(function (d, i) {
        if (i && isBreak(list, i)) s = { pre: Math.max.apply(null, list.slice(Math.max(0, i - 3), i).map(function (x) { return x.pct; })), n: 0, start: d.d, wk: Math.min(12, Math.floor((d.d - list[i - 1].d) / 7)) };
        d.brk = false;
        if (s) { s.n++; if (d.pct >= s.pre || (s.n > 6 && Math.floor((d.d - s.start) / 7) >= s.wk)) s = null; else d.brk = true; }
      });
    });
  }

  /* o: { rows, moves, today, verdict (BuildVerdict), movecount (MoveCount) }  or, with no rows to hand, { patterns } for the arcs alone */
  var NEED_MOVES = 2;   /* keep equal to movecount.js and the engine (GATE_MOVES) */
  function state(o) {
    o = o || {}; var V = o.verdict || root.BuildVerdict, MC = o.movecount || root.MoveCount, rows = o.rows || [], today = o.today || ymd(new Date()), moves = o.moves || {};
    var pat = o.patterns || null, days = 0;
    if (rows.length && MC) { var mv2 = {}; Object.keys(moves).forEach(function (k) { mv2[k] = moves[k]; }); moves = MC.fill(rows, mv2); var c = MC.compute(rows, moves); pat = c.patterns; days = c.session_days; }
    /* Nov 22: each row is the movement's best single lift toward its own 5 sessions; a row at 5 has JOINED; the Index opens at NEED_MOVES joined */
    var done = 0, total = 0, joined = 0, ring = MV.map(function (k) { var P = pat && pat[k], need = (P && P.need) || NEED, n = Math.max(0, Math.min((P && P.sessions) || 0, need)), j = n >= need; done += n; total += need; if (j) joined++; return { k: k, n: n, need: need, lift: (P && P.lift) || null, joined: j }; });
    var missing = days >= 3 ? ring.filter(function (m) { return m.n === 0; }).map(function (m) { return m.k; }) : [];
    var dots = [], work = {}, first = null;
    rows.forEach(function (r) { if (r.date && (!first || r.date < first)) first = r.date; });
    if (rows.length && V && first) {
      rows.forEach(function (r) { var d = gap(first, r.date); work[d] = (work[d] || 0) + 1; });
      var names = {}; rows.forEach(function (r) { if (moves[r.exercise]) names[r.exercise] = 1; });
      Object.keys(names).sort().forEach(function (n) {
        var s = V.sessions(rows, n); s.forEach(function (q, i) {
          var best = null; rows.forEach(function (r) { if (r.exercise === n && r.date === q.date && V.work(r) && (!best || V.est(r) > V.est(best))) best = r; });
          dots.push({ lift: n, mv: moves[n] || null, date: q.date, d: gap(first, q.date), ord: i + 1, pct: i ? 100 * (q.e1rm / s[0].e1rm - 1) : 0, w: best ? best.weight_lb : null, reps: best ? best.reps : null, today: q.date === today });
        });
      });
      markBreaks(dots);
      dots.forEach(function (p) { p.cat = p.ord === 1 ? 'start' : p.brk ? 'brk' : p.ord <= NEED ? 'held' : 'count'; p.counts = p.cat === 'count'; });
      dots.sort(function (a, b) { return a.d - b.d || (a.lift < b.lift ? -1 : 1); });
    }
    return { ring: { done: done, total: total, moves: ring, joined: joined, needMoves: NEED_MOVES }, missing: missing, dots: dots, work: work, first: first, today: today, span: Math.max(21, first ? gap(first, today) : 0), days: days, eta: eta(ring, joined, work, first, today) };
  }
  /* Nov 21 (owner): when the Index opens and which movement holds it back. Each movement's pace is its counted sessions over the weeks since the
     first workout (a week at least); the slowest unfinished one sets the date. A date needs 2+ workout days, and every unfinished movement trained at
     least once; otherwise only the count is given. 'lag' is the slowest movement when it trails the others. An estimate, labeled as one. */
  /* Nov 22: when the Index opens and which movement to train next. Each unjoined movement's pace is its best lift's sessions over the weeks since the
     first workout (a week at least); the Index opens when the SECOND movement joins, so the date is the second-earliest finish. 'left' = sessions on that
     shortest path. 'lag' (kept as the field name) = the unjoined movement nearest to joining, the one to train next; 'lagN' its count. An estimate, labeled as one. */
  function eta(ring, joined, work, first, today) {
    var out = { left: 0, date: null, lag: null, lagN: null, joined: joined, open: joined >= NEED_MOVES };
    var un = ring.filter(function (m) { return !m.joined; });
    var need = ring.map(function (m) { return m.joined ? 0 : m.need - m.n; }).sort(function (a, b) { return a - b; });
    out.left = need.slice(0, NEED_MOVES).reduce(function (a, b) { return a + b; }, 0);
    /* Nov 30 (owner: "7 more sessions to go" read as seven workouts): one workout can move both movements, so the fewest workouts left is the larger of the two counts */
    out.workouts = need.length >= NEED_MOVES ? need[NEED_MOVES - 1] : 0;
    /* Dec 7 (owner: "offer more context"): the nearest path in words. The NEED_MOVES movements closest to joining (a tie goes to the one in the same half
       as the first pick, so an upper/lower plan reads as one kind of day), each with its best lift. 'half' is 'upper' or 'lower' when both sit in one half:
       one upper day moves push and pull together, so the count is days of that kind. */
    var HALF = { Push: 'upper', Pull: 'upper', Squat: 'lower', Hinge: 'lower' }, left = function (m) { return m.joined ? 0 : m.need - m.n; }, rest = ring.slice(), path = [];
    while (path.length < NEED_MOVES && rest.length) {
      rest.sort(function (a, b) { return left(a) - left(b) || (path.length && ((HALF[a.k] === HALF[path[0].k] ? 0 : 1) - (HALF[b.k] === HALF[path[0].k] ? 0 : 1))) || (b.n - a.n) || (MV.indexOf(b.k) - MV.indexOf(a.k)); });
      path.push(rest.shift());
    }
    out.path = path.map(function (m) { return { k: m.k, n: m.n, need: m.need, lift: m.lift, joined: m.joined }; });
    out.half = path.length === NEED_MOVES && path.every(function (m) { return HALF[m.k] === HALF[path[0].k]; }) ? HALF[path[0].k] : null;
    if (un.length) { var nx = un.slice().sort(function (a, b) { return (b.n - a.n) || (MV.indexOf(a.k) - MV.indexOf(b.k)); })[0]; out.lag = nx.k; out.lagN = nx.n; }
    if (out.open || !first) return out;
    var wk = Math.max(7, gap(first, today) + 1) / 7, nd = Object.keys(work || {}).length;
    var fin = ring.map(function (m) { if (m.joined) return 0; var r = m.n / wk; return r > 0 ? (m.need - m.n) / r : Infinity; }).sort(function (a, b) { return a - b; });
    var w = fin[NEED_MOVES - 1];
    if (nd >= 2 && isFinite(w)) { var d = new Date(Date.parse(today + 'T12:00:00')); d.setDate(d.getDate() + Math.max(1, Math.ceil(w * 7))); out.date = ymd(d); }
    return out;
  }
  /* what a tapped dot says: a title line and one explanation. Worded as "not yet" and "held back", never as "did not count". */
  function describe(dot, name) {
    var nm = name || dot.lift;
    if (dot.cat === 'start') return { kind: 'start', title: nm + ' · first session', body: 'Where this lift starts. Strength is measured from here.' };
    if (dot.cat === 'brk') return { kind: 'brk', title: nm + ' · back after a break', body: 'Catching up to your old best does not count. Only strength beyond it does.' };
    if (dot.cat === 'held') return { kind: 'held', title: nm + ' · session ' + dot.ord + ' of ' + NEED, body: 'Held back for now. The first five sessions of a lift jump around while you learn it. Counting starts at session ' + (NEED + 1) + '.' };
    return { kind: 'count', title: nm + ' · session ' + dot.ord, body: 'Counts toward your Index.' };
  }

  var CSS = '.bld{position:relative;border-radius:22px;background:#18191b;border:1px solid rgba(255,255,255,.075);padding:14px 0 8px;overflow:hidden;color:' + INK + ';-webkit-tap-highlight-color:transparent}'
    + '.bld-t{position:relative;z-index:2;padding:0 18px;font-size:15px;font-weight:500;color:#a3a39e}'
    + '.bld-w{position:relative;margin-top:-8px}.bld-w svg{display:block;width:100%;height:auto;touch-action:manipulation}'
    + '.bld-m,.bld-h{position:relative;z-index:1;margin:0 18px 8px;font-size:13.5px;line-height:1.45;color:#b9b9b4}.bld-h.off{visibility:hidden}'
    + '.bld-bub{position:absolute;bottom:6px;width:min(300px,calc(100% - 16px));box-sizing:border-box;padding:8px 12px 9px;border-radius:12px;background:rgba(12,13,14,.94);border:1px solid rgba(255,255,255,.12);box-shadow:0 10px 26px rgba(0,0,0,.55);font-size:12.5px;line-height:1.42;color:#c9c9c4;z-index:3}'
    + '.bld-bub[hidden]{display:none}.bld-bub b{display:block;color:' + INK + ';font-weight:600;margin-bottom:2px}.bld-link{position:absolute;width:1px;background:rgba(255,255,255,.4);pointer-events:none;z-index:2}'
    + '.bld-dot{cursor:pointer}.bld-dot.hl .bld-core{stroke:' + INK + ';stroke-width:1}.bld-selr{pointer-events:none}'
    + '.bld-wait{opacity:0}.bld-fly{position:fixed;z-index:9999;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;border-radius:50%;background:#fffdf6;box-shadow:0 0 12px 3px rgba(255,248,230,.55);pointer-events:none}'
    + '.bld-rowdot{display:inline-block;flex:none;width:7px;height:7px;border-radius:50%;background:#fffdf6;box-shadow:0 0 8px 2px rgba(255,248,230,.45);margin-right:10px;vertical-align:middle}'
    + '@media (prefers-reduced-motion:no-preference){.bld-ringp{transition:stroke-dasharray 1s cubic-bezier(.22,.9,.24,1)}.bld-dot{transition:opacity .45s ease-out}.bld-pop .bld-core{animation:bld-pop .6s cubic-bezier(.2,1.7,.4,1) both}}'
    + '@keyframes bld-pop{0%{transform:scale(.3)}60%{transform:scale(1.5)}100%{transform:scale(1)}}.bld-core{transform-box:fill-box;transform-origin:center}'
    /* Nov 18: a little life. Sparks carry a landed dot to its movement's arc, the arc pulses as it grows, the lock breathes, and a "how it works" tour */
    + '.bld-spark{position:fixed;z-index:9999;width:7px;height:7px;margin:-3.5px 0 0 -3.5px;border-radius:50%;background:#9ff5c8;box-shadow:0 0 10px 3px rgba(95,224,160,.65);pointer-events:none}'
    + '.bld-pulse{pointer-events:none;opacity:0}.bld-gain{color:#9fd9bb}.bld-q{position:absolute;top:8px;right:10px;z-index:4;width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#c9c9c4;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer}'
    + '@media (prefers-reduced-motion:no-preference){.bld-pulse.go{animation:bld-pulse 1.1s ease-out both}.bld-aura{animation:bld-breathe 3.6s ease-in-out infinite}.bld-gain{animation:bld-in .6s ease-out 1.7s both}}'
    + '@keyframes bld-pulse{0%{opacity:0}25%{opacity:.95}100%{opacity:0}}@keyframes bld-breathe{0%,100%{opacity:.75}50%{opacity:1}}@keyframes bld-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}'
    + '.bld-tour{position:fixed;inset:0;z-index:10000;touch-action:none}.bld-spot{position:fixed;border-radius:16px;box-shadow:0 0 0 200vmax rgba(5,6,7,.72),0 0 0 1.5px rgba(127,240,180,.75),0 0 22px 4px rgba(63,174,122,.35);pointer-events:none}'
    + '.bld-tip{position:fixed;left:16px;right:16px;max-width:420px;margin:0 auto;box-sizing:border-box;padding:14px 16px 12px;border-radius:18px;background:#202225;border:1px solid rgba(255,255,255,.12);box-shadow:0 14px 34px rgba(0,0,0,.6);color:#c9c9c4;font:14.5px/1.45 system-ui,-apple-system,sans-serif}'
    + '.bld-tip b{display:block;color:' + INK + ';font-size:16.5px;font-weight:650;margin-bottom:4px}.bld-tip .bld-tr{display:flex;align-items:center;gap:10px;margin-top:12px}.bld-tip .bld-tn{flex:1;font-size:12.5px;color:#8f908c;font-variant-numeric:tabular-nums}'
    + '.bld-tip button{min-height:40px;border-radius:12px;font:inherit;font-weight:600;padding:0 16px;cursor:pointer}.bld-tip .bld-skip{background:none;border:0;color:#a3a39e}.bld-tip .bld-next{background:' + JADE + ';border:0;color:#0c0d0e}'
    + '@media (prefers-reduced-motion:no-preference){.bld-spot{transition:left .35s ease,top .35s ease,width .35s ease,height .35s ease}.bld-tip{transition:top .35s ease}}';
  function css(doc) { if (doc.getElementById('bld-css')) return; var s = doc.createElement('style'); s.id = 'bld-css'; s.textContent = CSS; doc.head.appendChild(s); }
  function sv(doc, tag, a, par) { var e = doc.createElementNS(NS, tag); Object.keys(a || {}).forEach(function (k) { e.setAttribute(k, a[k]); }); if (par) par.appendChild(e); return e; }
  function ht(doc, tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function stops(doc, g, list) { list.forEach(function (s) { sv(doc, 'stop', { offset: s[0], 'stop-color': s[1], 'stop-opacity': s[2] == null ? 1 : s[2] }, g); }); return g; }
  function pol(r, deg, x0, y0) { var a = deg * Math.PI / 180; return [x0 + r * Math.cos(a), y0 + r * Math.sin(a)]; }
  function arcP(r, a0, a1, x0, y0) { var p0 = pol(r, a0, x0, y0), p1 = pol(r, a1, x0, y0); return 'M' + p0[0].toFixed(2) + ' ' + p0[1].toFixed(2) + ' A' + r + ' ' + r + ' 0 ' + (a1 - a0 > 180 ? 1 : 0) + ' 1 ' + p1[0].toFixed(2) + ' ' + p1[1].toFixed(2); }

  /* host: element to fill. st: state(). opts: { name(lift) -> display name, was: the engine's pattern counts before today's workout (animates the arcs), hint: show the one-line hint } */
  function render(host, st, opts) {
    opts = opts || {}; var doc = host.ownerDocument, win = doc.defaultView || root; css(doc); host.textContent = '';
    var name = opts.name || function (n) { return n; }, id = 'bld' + (++SEQ), frac = st.ring.total ? st.ring.done / st.ring.total : 0;
    var card = ht(doc, 'div', 'bld'); card.setAttribute('data-building', '1'); card.setAttribute('data-ring', String(st.ring.done)); card.setAttribute('data-ring-total', String(st.ring.total)); card.setAttribute('data-dots', String(st.dots.length));
    card.appendChild(ht(doc, 'div', 'bld-t', 'Building your Index'));
    /* same geometry as the everyday gauge: viewBox 320 wide, centre 160, radius 128, thickness 12, scaled 1.0625 to the card */
    var W = 392, H = 338, k = 1.0625, cx = 196, cy = 190, R = 128 * k, T = 12 * k, mid = R - T / 2, ri = R - T - 5;
    var label = 'Building your Index: ' + st.ring.done + ' of ' + st.ring.total + ' counted sessions across squat, hinge, push and pull. ' + st.dots.length + (st.dots.length === 1 ? ' reading' : ' readings') + ' so far.';
    var svg = sv(doc, 'svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': label }), defs = sv(doc, 'defs', {}, svg), wrap = ht(doc, 'div', 'bld-w');
    [['a', 7], ['b', 16], ['c', 3], ['f', 13], ['s', 1.8]].forEach(function (f) { sv(doc, 'feGaussianBlur', { stdDeviation: f[1] }, sv(doc, 'filter', { id: id + f[0], x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs)); });
    stops(doc, sv(doc, 'radialGradient', { id: id + 'halo', gradientUnits: 'userSpaceOnUse', cx: cx, cy: cy, r: R + 8 * k }, defs), [[0.5, JADE, 0], [0.88, JADE, 0.05 + 0.1 * frac], [1, JADE, 0]]);
    stops(doc, sv(doc, 'radialGradient', { id: id + 'bloom' }, defs), [[0, '#fff8e6', 0.32], [1, '#fff8e6', 0]]);
    stops(doc, sv(doc, 'radialGradient', { id: id + 'bloomg' }, defs), [[0, '#5fe0a0', 0.7], [1, '#5fe0a0', 0]]);
    stops(doc, sv(doc, 'linearGradient', { id: id + 'steel', x1: 0, y1: 0, x2: 0, y2: 1 }, defs), [[0, '#f4f3ef'], [0.55, '#c9c9c4'], [1, '#8f908c']]);
    stops(doc, sv(doc, 'linearGradient', { id: id + 'body', x1: 0, y1: 0, x2: 0, y2: 1 }, defs), [[0, '#4a4d52'], [0.5, '#34363a'], [1, '#232427']]);
    stops(doc, sv(doc, 'linearGradient', { id: id + 'edge', x1: 0, y1: 0, x2: 0, y2: 1 }, defs), [[0, '#ffffff', 0.5], [1, '#ffffff', 0.12]]);
    stops(doc, sv(doc, 'radialGradient', { id: id + 'aura' }, defs), [[0, JADE, 0.1 + 0.22 * frac], [1, JADE, 0]]);
    stops(doc, sv(doc, 'radialGradient', { id: id + 'back' }, defs), [[0, '#18191b', 0.92], [0.62, '#18191b', 0.74], [1, '#18191b', 0]]);
    stops(doc, sv(doc, 'linearGradient', { id: id + 'shaft', x1: 0, y1: 0, x2: 0, y2: 1 }, defs), [[0, '#fffaee', 0], [0.7, '#fffaee', 0.045], [1, '#fffaee', 0]]);
    sv(doc, 'path', { d: 'M' + (cx - ri) + ' ' + cy + ' A' + ri + ' ' + ri + ' 0 0 1 ' + (cx + ri) + ' ' + cy + ' L' + (W + 20) + ' ' + cy + ' L' + (W + 20) + ' ' + (H + 20) + ' L-20 ' + (H + 20) + ' L-20 ' + cy + ' Z' }, sv(doc, 'clipPath', { id: id + 'bowl' }, defs));
    sv(doc, 'path', { d: 'M' + (cx - R - 8 * k) + ' ' + cy + ' A' + (R + 8 * k) + ' ' + (R + 8 * k) + ' 0 0 1 ' + (cx + R + 8 * k) + ' ' + cy + ' Z', fill: 'url(#' + id + 'halo)' }, svg);

    /* inside the bowl: the work (fog), the start line, then the readings rising out of it */
    var span = st.span, xL = cx - (ri - 30), xR = cx + (ri - 30), X = function (d) { return xL + (xR - xL) * Math.min(1, d / span); }, base = cy + 50, y0 = cy + 24;
    /* the readings live in a band below the lock. A reading can rise at most 36 above its start line however big the change, which keeps the highest possible dot 21 clear of the arcs (their bottom edge is cy - 30). Contract line C20.
       The curve is gentle so a beginner's +20% and +40% still sit at different heights instead of piling up at the cap. */
    var Y = function (v) { return y0 - (v >= 0 ? 36 * Math.tanh(v / 45) : -16 * Math.tanh(-v / 20)); };
    var bowl = sv(doc, 'g', { 'clip-path': 'url(#' + id + 'bowl)' }, svg), wd = Object.keys(st.work).map(Number);
    if (wd.length) {
      var lo = Math.min.apply(null, wd), hi = Math.max.apply(null, wd), xa = X(lo), xb = X(hi), wmid = (xa + xb) / 2, half = Math.max(46, (xb - xa) / 2 + 30);
      var rx = Math.max(26, Math.min(48, (xR - xL) / Math.max(4, wd.length) * 2.2)), dens = Math.max(1, wd.length * 2 * rx / Math.max(92, xb - xa + 60)), fog = sv(doc, 'g', { filter: 'url(#' + id + 'f)', 'data-fog': String(wd.length) }, bowl);
      sv(doc, 'ellipse', { cx: wmid.toFixed(1), cy: H + 16, rx: half.toFixed(1), ry: 40, fill: '#f7f3ea', opacity: 0.25 }, fog);
      wd.forEach(function (d) { var n = st.work[d]; sv(doc, 'ellipse', { cx: X(d).toFixed(1), cy: H + 18, rx: rx.toFixed(1), ry: (30 + Math.min(26, n * 1.1)).toFixed(1), fill: '#f7f3ea', opacity: (0.16 / dens + 0.02).toFixed(3) }, fog); });
    }
    if (st.dots.length) {
      sv(doc, 'line', { x1: xL - 22, x2: xR + 22, y1: y0, y2: y0, stroke: INK, 'stroke-opacity': 0.17, 'stroke-width': 1, 'stroke-dasharray': '1 5', 'stroke-linecap': 'round', 'data-startline': '1' }, bowl);
      var sl0 = sv(doc, 'text', { x: xL - 24, y: y0 + 3.4, 'text-anchor': 'end', 'font-size': 9.5, fill: INK, 'fill-opacity': 0.34, 'letter-spacing': '.04em', 'data-startlabel': '1' }, bowl); sl0.textContent = 'start';
    }
    var recent = st.dots.filter(function (p) { return p.ord > 1 && span - p.d <= 21; }).slice(-40), shafts = sv(doc, 'g', { filter: 'url(#' + id + 's)' }, bowl);
    recent.forEach(function (p) { var x = X(p.d), y = Y(p.pct); sv(doc, 'rect', { x: (x - 1.3).toFixed(1), y: y.toFixed(1), width: 2.6, height: Math.max(1, base + 14 - y).toFixed(1), fill: 'url(#' + id + 'shaft)' }, shafts); });
    var dotsG = sv(doc, 'g', { 'data-dots': '1' }, bowl), els = [];
    /* Nov 18: the lifts of one workout stack into a column instead of piling into one dot. The highest dot keeps its true height; a dot is only ever
       pushed down to make room, never up, so a column never shows more strength than there is. Contract line C23. */
    var pos = {}, byDay = {}; st.dots.forEach(function (p, i) { (byDay[p.d] = byDay[p.d] || []).push(i); });
    Object.keys(byDay).forEach(function (d) {
      var ids = byDay[d].slice().sort(function (a, b) { return Y(st.dots[a].pct) - Y(st.dots[b].pct) || a - b; }), n = ids.length, top = Y(st.dots[ids[0]].pct), bot = H - 14, gapY = n > 1 ? Math.min(7, (bot - top) / (n - 1)) : 0, prev = -1e9;
      ids.forEach(function (i, j) { var y = Math.max(Y(st.dots[i].pct), prev + gapY); y = Math.min(y, bot); prev = y; pos[i] = { x: X(st.dots[i].d) + (n > 1 ? 0 : (((i * 9301 + 49297) % 233280) / 233280 - 0.5) * 4), y: y }; });
    });
    st.dots.forEach(function (p, i) {
      var x = pos[i].x, y = pos[i].y, rec = Math.max(0, 1 - (span - p.d) / Math.max(70, span * 0.8)), a = p.today ? 1 : 0.5 + 0.45 * rec, g;
      g = sv(doc, 'g', { 'class': 'bld-dot', 'data-dot': String(i), 'data-lift': p.lift, 'data-mv': p.mv || '', 'data-date': p.date, 'data-ord': String(p.ord), 'data-cat': p.cat, 'data-today': p.today ? '1' : '0', 'data-counts': p.counts ? '1' : '0', 'data-x': x.toFixed(1), 'data-y': y.toFixed(1) }, dotsG);
      if (p.cat === 'start') {
        sv(doc, 'circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 9, fill: 'url(#' + id + 'bloom)', opacity: 0.4 }, g);
        sv(doc, 'circle', { 'class': 'bld-core', cx: x.toFixed(1), cy: y.toFixed(1), r: p.today ? 3.2 : 2.7, fill: 'none', stroke: '#fffdf6', 'stroke-opacity': p.today ? 0.9 : 0.5, 'stroke-width': 1 }, g);
      } else if (p.cat === 'count') {
        sv(doc, 'circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: (9 + 5 * rec).toFixed(1), fill: 'url(#' + id + 'bloomg)', opacity: (0.3 + 0.3 * rec).toFixed(2) }, g);
        sv(doc, 'circle', { 'class': 'bld-core', cx: x.toFixed(1), cy: y.toFixed(1), r: (p.today ? 3.2 : 2.3 + 0.7 * rec).toFixed(2), fill: '#7ff0b4', stroke: '#18191b', 'stroke-opacity': 0.55, 'stroke-width': 0.7, opacity: Math.min(1, a + 0.2).toFixed(2) }, g);
      } else {   /* held back, and back after a break: white */
        sv(doc, 'circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: (8 + 4 * rec).toFixed(1), fill: 'url(#' + id + 'bloom)', opacity: (0.25 + 0.3 * rec).toFixed(2) }, g);
        sv(doc, 'circle', { 'class': 'bld-core', cx: x.toFixed(1), cy: y.toFixed(1), r: (p.today ? 3 : 1.5 + 0.8 * rec).toFixed(2), fill: '#fffdf6', stroke: '#18191b', 'stroke-opacity': 0.5, 'stroke-width': 0.6, opacity: Math.min(1, a + 0.1).toFixed(2) }, g);
      }
      els.push({ p: p, g: g, x: x, y: y });
    });

    /* the gauge: the everyday track, and the whole arc warming as the arcs fill. Never part-filled. */
    var arcD = 'M' + (cx - mid) + ' ' + cy + ' A' + mid + ' ' + mid + ' 0 0 1 ' + (cx + mid) + ' ' + cy, warm = 0.1 + 0.36 * frac;
    sv(doc, 'path', { d: arcD, fill: 'none', stroke: INK, 'stroke-opacity': 0.07, 'stroke-width': T, 'stroke-linecap': 'round', 'data-arc': 'track' }, svg);
    sv(doc, 'path', { d: arcD, fill: 'none', stroke: JADE, 'stroke-opacity': (0.75 * warm).toFixed(3), 'stroke-width': T + 16, 'stroke-linecap': 'round', filter: 'url(#' + id + 'b)', 'data-arc': 'warm' }, svg);
    sv(doc, 'path', { d: arcD, fill: 'none', stroke: JADE, 'stroke-opacity': (0.7 * warm).toFixed(3), 'stroke-width': T, 'stroke-linecap': 'round', filter: 'url(#' + id + 'a)', 'data-arc': 'warm' }, svg);

    /* the middle: the lock where the number will be, and four arcs around it, one per movement */
    var lx = cx, ly = cy - 74, rr = 41, still = !win || !win.setTimeout || (win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
    sv(doc, 'ellipse', { cx: lx, cy: ly, rx: 66, ry: 60, fill: 'url(#' + id + 'back)' }, svg);
    var aura = sv(doc, 'circle', { cx: lx, cy: ly, r: rr - 5, fill: 'url(#' + id + 'aura)', 'class': 'bld-aura' }, svg);   /* the lock charges as the arcs fill, and breathes */
    sv(doc, 'circle', { cx: lx, cy: ly, r: rr, fill: 'none', stroke: 'none', 'data-ring-geom': '1' }, svg);
    var arcEls = [], hl = {}, pulse = {}, mid4 = {};
    QUAD.forEach(function (q) {
      var m = st.ring.moves.filter(function (x) { return x.k === q.k; })[0] || { n: 0, need: NEED }, n = m.n, full = n >= m.need, a0 = q.a + GAP / 2, d = arcP(rr, a0, a0 + SPAN4, lx, ly), f = m.need ? n / m.need : 0;
      var wasN = opts.was && opts.was[q.k] != null && !still ? Math.min(opts.was[q.k].sessions, m.need) : null, f0 = wasN != null && wasN < n ? wasN / m.need : f;
      sv(doc, 'path', { d: d, fill: 'none', stroke: INK, 'stroke-opacity': 0.11, 'stroke-width': 6, 'stroke-linecap': 'round', 'data-seg-track': q.k }, svg);
      mid4[q.k] = pol(rr, a0 + SPAN4 / 2, lx, ly); pulse[q.k] = sv(doc, 'path', { d: d, fill: 'none', stroke: '#b8f5d6', 'stroke-width': 9, 'stroke-linecap': 'round', filter: 'url(#' + id + 'c)', 'class': 'bld-pulse', 'data-pulse': q.k }, svg);
      hl[q.k] = sv(doc, 'path', { d: arcP(rr + 7, a0, a0 + SPAN4, lx, ly), fill: 'none', stroke: '#fff', 'stroke-opacity': 0, 'stroke-width': 1.1, 'stroke-linecap': 'round', 'class': 'bld-selr' }, svg);
      if (n > 0 || f0 > 0) {
        [[full ? 13 : 11, JADE, full ? 0.9 : 0.75, 'url(#' + id + 'c)', false], [6, full ? '#a4ecc8' : '#6fc29b', 1, null, true]].forEach(function (z) {
          var a = { d: d, pathLength: 100, fill: 'none', stroke: z[1], 'stroke-opacity': z[2], 'stroke-width': z[0], 'stroke-linecap': 'round', 'stroke-dasharray': (Math.max(0.01, f0 * 100)).toFixed(2) + ' 100', 'class': 'bld-ringp' }; if (z[3]) a.filter = z[3];
          var e = sv(doc, 'path', a, svg); if (z[4]) { e.setAttribute('data-seg', q.k); e.setAttribute('data-n', String(n)); e.setAttribute('data-need', String(m.need)); e.setAttribute('data-frac', f.toFixed(3)); e.setAttribute('data-full', full ? '1' : '0'); }
          if (f0 <= 0) e.setAttribute('visibility', 'hidden'); arcEls.push({ e: e, f: f, k: q.k });
        });
      } else sv(doc, 'path', { d: d, fill: 'none', stroke: 'none', 'data-seg': q.k, 'data-n': '0', 'data-need': String(m.need), 'data-frac': '0', 'data-full': '0' }, svg);
    });
    /* the lock is the focal point, so it is drawn as an object, not an outline icon: a steel shackle, a solid body with a lit edge, and a keyhole that glows as the arcs fill */
    var lk = sv(doc, 'g', { 'data-lock': '1' }, svg), bw = 36, bh = 28, bx = lx - bw / 2, by = ly - 5, sr = 10.5;
    sv(doc, 'ellipse', { cx: lx, cy: by + bh + 3, rx: 19, ry: 4.5, fill: '#000', opacity: 0.45, filter: 'url(#' + id + 'c)' }, lk);
    sv(doc, 'path', { d: 'M' + (lx - sr) + ' ' + (by + 3) + ' V' + (by - 9) + ' A' + sr + ' ' + sr + ' 0 0 1 ' + (lx + sr) + ' ' + (by - 9) + ' V' + (by + 3), fill: 'none', stroke: 'url(#' + id + 'steel)', 'stroke-width': 5.4, 'stroke-linecap': 'round' }, lk);
    sv(doc, 'path', { d: 'M' + (lx - sr + 1.6) + ' ' + (by - 8) + ' A' + (sr - 1.6) + ' ' + (sr - 1.6) + ' 0 0 1 ' + (lx + 1) + ' ' + (by - 9 - sr + 1.6), fill: 'none', stroke: '#fff', 'stroke-opacity': 0.5, 'stroke-width': 1.1, 'stroke-linecap': 'round' }, lk);
    sv(doc, 'rect', { x: bx, y: by, width: bw, height: bh, rx: 7.5, fill: 'url(#' + id + 'body)', stroke: 'url(#' + id + 'edge)', 'stroke-width': 1.3 }, lk);
    sv(doc, 'rect', { x: bx + 3, y: by + 1.6, width: bw - 6, height: 1.4, rx: 0.7, fill: '#fff', opacity: 0.22 }, lk);
    sv(doc, 'circle', { cx: lx, cy: by + 11.5, r: 6.4, fill: JADE, opacity: (0.16 + 0.5 * frac).toFixed(2), filter: 'url(#' + id + 'c)' }, lk);
    sv(doc, 'circle', { cx: lx, cy: by + 11, r: 3.5, fill: '#0c0d0e' }, lk); sv(doc, 'path', { d: 'M' + (lx - 1.7) + ' ' + (by + 12.5) + ' h3.4 l1.1 7.2 h-5.6 z', fill: '#0c0d0e' }, lk);
    wrap.appendChild(svg); card.appendChild(wrap);

    /* the tap label lives inside the picture, at its foot, so nothing moves when it opens. A dot's own shaft is extended down to it. */
    var bub = ht(doc, 'div', 'bld-bub'); bub.setAttribute('data-bld-info', ''); bub.setAttribute('aria-live', 'polite'); bub.hidden = true; wrap.appendChild(bub);
    var LIKE = { Squat: 'a squat or leg press', Hinge: 'a deadlift or hip thrust', Push: 'a bench press or shoulder press', Pull: 'a row or pulldown' };
    if (st.missing.length) { var ms = st.missing.map(function (m) { return m.toLowerCase(); }), line = ms.length === 1 ? 'Still needed: a ' + ms[0] + ' lift, like ' + LIKE[st.missing[0]] + '.' : 'Still needed: ' + ms.slice(0, -1).join(', ') + ' and ' + ms[ms.length - 1] + ' lifts.';
      var sl = ht(doc, 'div', 'bld-m', line); sl.setAttribute('data-bld-missing', st.missing.join(',')); sl.setAttribute('data-bld-status', '1'); card.appendChild(sl); }
    /* what today moved, said once on the finish screen (no figure: C2) */
    if (opts.was) { var up = st.ring.moves.filter(function (m) { var w = opts.was[m.k]; return m.n > Math.min(w ? w.sessions : 0, m.need); }).map(function (m) { return m.k.toLowerCase(); });
      if (up.length) { var ug = up.length === 1 ? up[0] : up.slice(0, -1).join(', ') + ' and ' + up[up.length - 1], gl = ht(doc, 'div', 'bld-m bld-gain', ug.charAt(0).toUpperCase() + ug.slice(1) + (up.length === 1 ? ' moved' : ' each moved') + ' a step closer today.'); gl.setAttribute('data-bld-gain', up.join(',')); card.appendChild(gl); } }
    var qb = doc.createElement('button'); qb.type = 'button'; qb.className = 'bld-q'; qb.setAttribute('data-bld-tour-btn', '1'); qb.setAttribute('aria-label', 'How this works');
    qb.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.2 9a3 3 0 0 1 5.6 1c0 2-3 2.6-3 4.6"/><circle cx="11.9" cy="18.4" r=".6" fill="currentColor"/></svg>';
    qb.onclick = function (ev) { ev.stopPropagation(); tour(card); }; card.appendChild(qb);
    if (opts.hint && st.dots.length) { var hn = ht(doc, 'div', 'bld-h', 'Tap a dot or an arc to see what it means.'); hn.setAttribute('data-bld-hint', '1'); card.appendChild(hn); }
    var link = null;
    function clear() { els.forEach(function (e) { e.g.classList.remove('hl'); e.g.removeAttribute('data-sel'); }); Object.keys(hl).forEach(function (q) { hl[q].setAttribute('stroke-opacity', 0); }); if (link && link.parentNode) link.parentNode.removeChild(link); link = null; }
    function show(kind, title, bodyText, xpx, o) {
      var hh = card.querySelector('[data-bld-hint]'); if (hh) hh.classList.add('off'); bub.textContent = ''; var b = doc.createElement('b'); b.textContent = title; bub.appendChild(b);
      var sp = ht(doc, 'span', null, bodyText); sp.setAttribute('data-bld-reason', kind); bub.appendChild(sp); bub.hidden = false;
      var wr = wrap.getBoundingClientRect(), bwid = bub.offsetWidth, left = Math.max(8, Math.min(wr.width - bwid - 8, xpx - bwid / 2)); bub.style.left = left + 'px';
      if (o) { var sc = wr.width / W, top = o.y * sc + 7, bt = bub.offsetTop; if (bt > top + 6) { link = ht(doc, 'div', 'bld-link'); link.style.left = (o.x * sc) + 'px'; link.style.top = top + 'px'; link.style.height = (bt - top) + 'px'; wrap.insertBefore(link, bub); } }
    }
    function pickNone() { clear(); bub.hidden = true; bub.textContent = ''; var hh = card.querySelector('[data-bld-hint]'); if (hh) hh.classList.remove('off'); }
    function pickDot(o) { clear(); o.g.setAttribute('data-sel', '1'); var ds = describe(o.p, name(o.p.lift)); show(ds.kind, ds.title, ds.body, o.x * (wrap.getBoundingClientRect().width / W), o); }
    function pickArc(q) { clear(); hl[q].setAttribute('stroke-opacity', 0.6); var m = st.ring.moves.filter(function (x) { return x.k === q; })[0]; show('arc', q + ' · ' + m.n + ' of ' + m.need + ' sessions', 'A movement joins when one of its lifts has five sessions. Two open your Index.', lx * (wrap.getBoundingClientRect().width / W)); }
    function pickLock() { clear(); show('lock', 'Building your Index', 'Two movements open it: five sessions of one lift in each.', lx * (wrap.getBoundingClientRect().width / W)); }
    svg.addEventListener('click', function (ev) {
      var m = svg.getScreenCTM(); if (!m) return; var px = (ev.clientX - m.e) / m.a, py = (ev.clientY - m.f) / m.d, best = null, bd = 15 * 15;
      els.forEach(function (e) { var dd = (e.x - px) * (e.x - px) + (e.y - py) * (e.y - py) - (e.p.today ? 40 : 0); if (dd < bd) { bd = dd; best = e; } });
      if (best) { pickDot(best); return; }
      var dx = px - lx, dy = py - ly, r = Math.sqrt(dx * dx + dy * dy), ang = Math.atan2(dy, dx) * 180 / Math.PI;
      if (r <= rr + 10 && r >= rr - 11) { for (var i = 0; i < QUAD.length; i++) { var a0 = QUAD[i].a + GAP / 2; if (ang >= a0 - 3 && ang <= a0 + SPAN4 + 3) { pickArc(QUAD[i].k); return; } } }
      if (r < rr + 10 && py < ly + 40) { pickLock(); return; }
      pickNone();
    });
    card.__pick = function (i) { if (els[i]) pickDot(els[i]); else pickNone(); };
    card.__arc = function (q) { if (hl[q]) pickArc(q); else pickNone(); };
    /* a row for a lift (finish screen, "Your lifts so far") lights that lift's dots and explains the latest one */
    card.__lift = function (lift) { var mine = els.filter(function (e) { return e.p.lift === lift; }); if (!mine.length) { pickNone(); return 0; } pickDot(mine[mine.length - 1]); mine.forEach(function (e) { e.g.classList.add('hl'); }); return mine.length; };
    host.appendChild(card);
    var grow = function (k) { arcEls.forEach(function (z) { if (k && z.k !== k) return; z.e.setAttribute('stroke-dasharray', (Math.max(0.01, z.f * 100)).toFixed(2) + ' 100'); z.e.removeAttribute('visibility'); }); }, go = function () { grow(null); };
    /* a spark from a landed dot reaches its movement: that arc grows (if today moved it) and pulses, and the lock flares */
    card.__grow = function (k) { grow(k); var pe = pulse[k]; if (pe) { pe.classList.remove('go'); void pe.getBoundingClientRect(); pe.classList.add('go'); } };
    card.__mid = function (k) { return mid4[k] || null; };
    if (opts.was && !still && arcEls.some(function (z) { return z.e.getAttribute('stroke-dasharray') !== (Math.max(0.01, z.f * 100)).toFixed(2) + ' 100' || z.e.getAttribute('visibility') === 'hidden'; })) win.setTimeout(go, opts.hold ? 1900 : 500);   /* hold: the fly-in grows each arc as its spark lands; this is the backstop */
    return card;
  }

  /* Finish screen: the rows under "What you did" are the legend. Each row's dot flies up and becomes that lift's reading in the card.
     pairs: [{ el: the row's dot marker, lift: exercise name }]. Does nothing with reduced motion on, or where the browser cannot animate. */
  function fly(card, pairs) {
    var doc = card.ownerDocument, win = doc.defaultView; if (!win || !pairs || !pairs.length) return 0;
    if ((win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches) || !doc.body.animate) return 0;
    var n = 0; pairs.forEach(function (pr, i) {
      var dot = null; Array.prototype.forEach.call(card.querySelectorAll('.bld-dot[data-today="1"]'), function (g) { if (g.getAttribute('data-lift') === pr.lift) dot = g; }); if (!dot || !pr.el) return;
      var a = pr.el.getBoundingClientRect(), b = dot.querySelector('.bld-core').getBoundingClientRect(); if (!a.width || !b.width) return;
      var f = doc.createElement('div'); f.className = 'bld-fly'; f.style.left = (a.left + a.width / 2) + 'px'; f.style.top = (a.top + a.height / 2) + 'px'; doc.body.appendChild(f); dot.classList.add('bld-wait'); n++;
      var an = f.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: 'translate(' + ((b.left + b.width / 2) - (a.left + a.width / 2)) + 'px,' + ((b.top + b.height / 2) - (a.top + a.height / 2)) + 'px) scale(.8)', opacity: 0.9 }], { duration: 760, delay: 350 + 110 * i, easing: 'cubic-bezier(.3,.1,.2,1)', fill: 'both' });
      var mv = dot.getAttribute('data-mv'), end = function () { if (f.parentNode) f.parentNode.removeChild(f); dot.classList.remove('bld-wait'); dot.classList.add('bld-pop'); spark(card, dot, mv); }; an.onfinish = end; an.oncancel = end;
    });
    return n;
  }
  /* the landed dot sends a spark up to its movement's arc; on arrival the arc grows and pulses (a light tap on phones that have one) */
  function spark(card, dot, mv) {
    var doc = card.ownerDocument, win = doc.defaultView, svg = card.querySelector('svg'), m = svg && svg.getScreenCTM && svg.getScreenCTM(), tgt = card.__mid && card.__mid(mv);
    if (!mv || !m || !tgt || !card.isConnected) { if (mv && card.__grow) card.__grow(mv); return; }
    var c = dot.querySelector('.bld-core').getBoundingClientRect(), x0 = c.left + c.width / 2, y0 = c.top + c.height / 2, x1 = m.a * tgt[0] + m.e, y1 = m.d * tgt[1] + m.f;
    var s = doc.createElement('div'); s.className = 'bld-spark'; s.style.left = x0 + 'px'; s.style.top = y0 + 'px'; doc.body.appendChild(s);
    var a = s.animate([{ transform: 'translate(0,0) scale(.6)', opacity: 0.2 }, { transform: 'translate(' + (x1 - x0) * 0.45 + 'px,' + ((y1 - y0) * 0.55 - 14) + 'px) scale(1)', opacity: 1, offset: 0.5 }, { transform: 'translate(' + (x1 - x0) + 'px,' + (y1 - y0) + 'px) scale(.7)', opacity: 0.9 }], { duration: 520, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' });
    var fin = function () { if (s.parentNode) s.parentNode.removeChild(s); if (card.__grow) card.__grow(mv); try { if (win.navigator.vibrate) win.navigator.vibrate(8); } catch (e) {} }; a.onfinish = fin; a.oncancel = fin;
  }

  /* Nov 18: a short guided tour of the card, one element at a time with Next, the way apps teach a new screen. Shown once on its own (finish screen or
     Progress tab, whichever comes first), any time from the card's ? button. Steps that have nothing to point at are left out. */
  var TOUR_KEY = 'sp:bldtour';
  function tourSeen() { try { return !!localStorage.getItem(TOUR_KEY); } catch (e) { return true; } }
  function steps(card) {
    var q = function (s) { return Array.prototype.slice.call(card.querySelectorAll(s)); }, today = q('.bld-dot[data-today="1"] .bld-core'), all = q('.bld-dot');
    if (!today.length && all.length) { var last = all[all.length - 1].getAttribute('data-date'); today = q('.bld-dot[data-date="' + last + '"] .bld-core'); }
    var out = [];
    if (today.length) out.push({ els: today, pad: 12, t: today.length > 1 ? 'Each dot is one lift' : 'This dot is one lift', b: today.length > 1 ? 'One dot for every lift you logged. A workout stacks into a column, and each new workout adds a column to the right.' : 'One dot for every lift you log. More lifts in a workout stack into a column, and each new workout adds a column to the right.' });
    if (q('[data-startline]').length) out.push({ els: q('[data-startline],[data-startlabel]'), pad: 10, t: 'The start line', b: 'A lift\u2019s first session is a hollow ring on this line. Later sessions sit higher as that lift gets stronger. Tap any dot to see what it is.' });
    out.push({ els: q('[data-seg-track]'), pad: 10, t: 'Four arcs, four movements', b: 'Push, pull, hinge and squat. Each session of a movement\u2019s best lift fills a fifth of its arc; a full arc joins that movement.' });
    out.push({ els: q('[data-lock]'), pad: 14, round: true, t: 'Your Index is locked', b: 'Two movements open it, each with five sessions of one lift: one number for how much stronger you are across every lift you train, and how fast you\u2019re getting stronger.' });
    out.push({ els: [card], pad: 4, t: 'Why it matters', b: 'Then you see whether your training is working: your pace week to week, every lift and muscle ranked by real progress, and the lift that stalled with the one thing to change. Until then, every workout fills the arcs.' });
    return out;
  }
  function tour(card, o) {
    o = o || {}; var doc = card.ownerDocument, win = doc.defaultView; if (!win || doc.querySelector('.bld-tour')) return false;
    try { localStorage.setItem(TOUR_KEY, '1'); } catch (e) {}
    var list = steps(card), i = 0, ov = doc.createElement('div'); ov.className = 'bld-tour'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'How Building your Index works'); ov.setAttribute('data-bld-tour', '1');
    var spot = doc.createElement('div'); spot.className = 'bld-spot'; var tip = doc.createElement('div'); tip.className = 'bld-tip'; tip.setAttribute('aria-live', 'polite');
    ov.appendChild(spot); ov.appendChild(tip); doc.body.appendChild(ov);
    var watch = null, close = function () { if (watch) win.clearInterval(watch); win.removeEventListener('resize', place); if (ov.parentNode) ov.parentNode.removeChild(ov); if (o.done) o.done(); };
    /* Nov 20 (owner: after an import the tour stayed on top of the profile setup that opened next): if the card leaves the screen, the tour closes
       and is not marked seen, so it plays the next time the card is shown */
    watch = win.setInterval(function () { var r = card.isConnected ? card.getBoundingClientRect() : null; if (!r || (!r.width && !r.height) || (card.closest && card.closest('[hidden]'))) { try { localStorage.removeItem(TOUR_KEY); } catch (e) {} close(); } }, 200);
    function box(st) { var l = 1e9, t = 1e9, r = -1e9, b = -1e9; st.els.forEach(function (e) { var x = e.getBoundingClientRect(); if (!x.width && !x.height) return; l = Math.min(l, x.left); t = Math.min(t, x.top); r = Math.max(r, x.right); b = Math.max(b, x.bottom); }); return l > r ? card.getBoundingClientRect() : { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t }; }
    function place() {
      var st = list[i], x = box(st), p = st.pad, vh = win.innerHeight, w = Math.max(x.width + 2 * p, 44), hh = Math.max(x.height + 2 * p, 34);
      spot.style.left = (x.left + x.width / 2 - w / 2) + 'px'; spot.style.top = (x.top + x.height / 2 - hh / 2) + 'px'; spot.style.width = w + 'px'; spot.style.height = hh + 'px'; spot.style.borderRadius = st.round ? '50%' : '16px';
      var th = tip.offsetHeight || 150, below = x.top + x.height / 2 + hh / 2 + 14, above = x.top + x.height / 2 - hh / 2 - 14 - th;
      tip.style.top = Math.max(12, Math.min(vh - th - 12, below + th <= vh - 12 ? below : above >= 12 ? above : vh - th - 12)) + 'px';
    }
    function show() {
      var st = list[i]; tip.textContent = ''; var b = doc.createElement('b'); b.textContent = st.t; tip.appendChild(b); var sp = doc.createElement('div'); sp.textContent = st.b; tip.appendChild(sp);
      var row = doc.createElement('div'); row.className = 'bld-tr'; var n = doc.createElement('span'); n.className = 'bld-tn'; n.textContent = (i + 1) + ' of ' + list.length; row.appendChild(n);
      if (i < list.length - 1) { var sk = doc.createElement('button'); sk.type = 'button'; sk.className = 'bld-skip'; sk.textContent = 'Skip'; sk.onclick = close; row.appendChild(sk); }
      var nx = doc.createElement('button'); nx.type = 'button'; nx.className = 'bld-next'; nx.setAttribute('data-bld-next', '1'); nx.textContent = i < list.length - 1 ? 'Next' : 'Got it'; nx.onclick = function () { if (i < list.length - 1) { i++; show(); } else close(); }; row.appendChild(nx);
      tip.appendChild(row); place(); try { nx.focus({ preventScroll: true }); } catch (e) {}
    }
    var r0 = card.getBoundingClientRect(); if (r0.top < 0 || r0.bottom > win.innerHeight) { try { win.scrollBy(0, r0.top - 12); } catch (e) {} }
    win.addEventListener('resize', place); show(); return true;
  }
  /* first time only, and never under automation (the self-check and suites drive the card with taps; they open the tour on purpose with tour()) */
  function autoTour(card, delay) {
    var win = card.ownerDocument.defaultView; if (!win || tourSeen() || (win.navigator && win.navigator.webdriver)) return false;
    win.setTimeout(function () { if (card.isConnected && card.getBoundingClientRect().height) tour(card); }, delay || 0); return true;
  }

  /* Nov 20 (owner: the dots are "too random and obscure"): the unlock as four movement rows of five segments, like /get, under a shaded
     preview of the gauge it opens. Same counts as the ring (state().ring). Today's new segments glow on the finish screen. */
  var RCSS = '.bldr-r .k{display:flex;flex-direction:column;line-height:1.15}.bldr-r .k .ln{font-size:11px;font-weight:500;color:var(--muted,#9a9a96);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:96px}.bldr-r[data-joined] .n{color:#3fae7a;font-weight:650}' + '.bldr-e{margin:-4px 0 0;font-size:14px;color:var(--muted,#9a9a96);text-align:center}.bldr-p{margin:-6px 0 0;font:400 13px/1.45 var(--sans,system-ui);color:#cfcfca;text-align:center}.bldr-p.bldr-t2{margin:0;text-align:left;color:#9fd9bb}.bldr-e b{color:var(--fg,#f2f1ee)}.bldr-r.lag .k{text-decoration:underline;text-decoration-color:rgba(242,241,238,.45);text-underline-offset:4px}.bldr-lag{display:flex;flex-direction:column;gap:10px}.bldr-lag p{margin:0;font-size:14px;line-height:1.45;color:var(--muted,#9a9a96)}.bldr-lag b{color:var(--fg,#f2f1ee)}.bldr-lb{min-height:44px;border-radius:12px;border:1px solid #3fae7a;background:rgba(63,174,122,.12);color:#3fae7a;font:700 15px inherit;font-family:inherit;cursor:pointer}' + '.bldr{background:var(--panel,#18191b);border:1px solid var(--line,#26272a);border-radius:22px;padding:16px 16px 14px;display:flex;flex-direction:column;gap:12px}'
    + '.bldr-h{display:flex;align-items:baseline;justify-content:space-between;gap:10px}.bldr-h .bld-t{padding:0;margin:0;font:650 18px/1.2 var(--sans,system-ui);letter-spacing:-.01em;color:#f2f1ee}.bldr-h .bldr-c{font:600 13px var(--sans,system-ui);color:#9a9a96;font-variant-numeric:tabular-nums}'
    + '.bldr-g{position:relative;display:flex;flex-direction:column;align-items:center;margin:2px 0 0}.bldr-g svg{display:block;width:72%;max-width:250px;height:auto}.bldr-g .cap{margin-top:-8px;font:500 12.5px var(--sans,system-ui);color:#9a9a96;text-align:center}'
    + '.bldr-r{display:grid;grid-template-columns:96px 1fr 46px;align-items:center;gap:10px}.bldr-r .k{font:600 14px var(--sans,system-ui);color:#f2f1ee}.bldr-r .n{font:600 13px var(--sans,system-ui);color:#9a9a96;text-align:right;font-variant-numeric:tabular-nums}.bldr-r.full .n{color:#3fae7a}'
    + '.bldr-s{display:grid;grid-template-columns:repeat(5,1fr);gap:4px}.bldr-s i{height:10px;border-radius:3px;background:#2a2b2e}.bldr-s i.on{background:#3fae7a}.bldr-s i.new{background:#6fe0a8;box-shadow:0 0 10px rgba(111,224,168,.6);animation:bldrIn .6s ease-out both}'
    + '@keyframes bldrIn{from{transform:scaleX(.2);opacity:.2}to{transform:none;opacity:1}}@media (prefers-reduced-motion:reduce){.bldr-s i.new{animation:none}}'
    + '.bldr-f{margin:2px 0 0;font:400 13px/1.45 var(--sans,system-ui);color:#9a9a96}.bldr-f b{color:#cfcfca;font-weight:600}.bldr-x{font:400 13px/1.45 var(--sans,system-ui);color:#cfcfca;margin:0}.bldr-m{font:600 13px var(--sans,system-ui);color:#f2f1ee;margin:0}'
    + '.bldr-i{width:28px;height:28px;border-radius:50%;border:1px solid #3a3b3f;background:none;color:#9a9a96;font:italic 600 13px Georgia,serif;cursor:pointer;flex:none}';
  /* Dec 7: "Bench Press 3 of 5 \u00B7 Lat Pulldown (Cable) 2 of 5". A movement with no lift yet is named by kind; a joined one says so. */
  function pathLine(E, name) {
    if (!E || !E.path || !E.path.length || E.open) return '';
    var nm = name || function (n) { return n; };
    return E.path.map(function (m) { return m.joined ? nm(m.lift) + '\u00A0joined' : (m.lift ? nm(m.lift) : 'A ' + m.k.toLowerCase() + ' lift') + '\u00A0' + m.n + '\u00A0of\u00A0' + m.need; }).join(' \u00B7 ');   /* no-break spaces keep a count on its lift's line */
  }
  /* c: { after, before } MoveCount.compute results with and without this workout, and names: the lifts logged in it (raw names). Pure, for the tests. */
  function counted(after, before, names, canon) {
    var cn = canon || function (n) { return n; }, up = [], short = [], seen = {};
    (names || []).forEach(function (raw) {
      var k = cn(raw); if (seen[k]) return; seen[k] = 1; var a = after && after.lifts && after.lifts[k]; if (!a) return;
      var b = before && before.lifts && before.lifts[k], was = b ? b.sessions : 0;
      if (a.sessions > was) { if (was < NEED) up.push({ lift: a.name || raw, n: Math.min(a.sessions, NEED), need: NEED }); } else short.push({ lift: a.name || raw });
    });
    return { up: up, short: short };
  }
  function countedLine(c, name) {
    var nm = name || function (n) { return n; }, s = '';
    if (c.up.length) s = 'Counted today: ' + c.up.map(function (x) { return nm(x.lift); }).join(', ') + '.';   /* the counts sit in the path line and the rows just above */
    if (c.short.length) s += (s ? ' ' : '') + 'Not counted yet: ' + c.short.map(function (x) { return nm(x.lift); }).join(', ') + '. A session needs two working sets.';
    return s;
  }
  function renderRows(host, st, opts) {
    opts = opts || {}; var doc = host.ownerDocument; css(doc); var LIKE = { Squat: 'a squat or leg press', Hinge: 'a deadlift or hip thrust', Push: 'a bench press or shoulder press', Pull: 'a row or pulldown' };
    if (!doc.getElementById('bldr-css')) { var cs = doc.createElement('style'); cs.id = 'bldr-css'; cs.textContent = RCSS; doc.head.appendChild(cs); }
    host.textContent = '';
    var card = ht(doc, 'div', 'bldr'); card.setAttribute('data-building', '1'); card.setAttribute('data-rows', '1'); card.setAttribute('role', 'group'); card.setAttribute('aria-label', 'How fast: ' + (st.ring.joined || 0) + ' of ' + (st.ring.needMoves || 2) + ' movements joined. Your Index opens when two movements each have a lift with five sessions.');
    card.setAttribute('data-ring', String(st.ring.done)); card.setAttribute('data-ring-total', String(st.ring.total)); card.setAttribute('data-dots', String(st.dots.length));
    var hd = ht(doc, 'div', 'bldr-h'), ti = ht(doc, 'span', 'bld-t', opts.title || 'How fast'); hd.appendChild(ti);
    var right = ht(doc, 'span'); right.style.cssText = 'display:flex;align-items:center;gap:10px'; right.appendChild(ht(doc, 'span', 'bldr-c', (st.ring.joined || 0) + ' of ' + (st.ring.needMoves || 2) + ' joined'));
    var ib = ht(doc, 'button', 'bldr-i', 'i'); ib.type = 'button'; ib.setAttribute('aria-label', 'Why it unlocks'); ib.setAttribute('aria-expanded', 'false'); right.appendChild(ib); hd.appendChild(right); card.appendChild(hd);
    /* the gauge it opens, shaded, with the lock in the middle */
    var g = ht(doc, 'div', 'bldr-g'), svg = sv(doc, 'svg', { viewBox: '0 0 240 140', role: 'img', 'aria-label': 'Your Pace Index, locked until two movements have joined' }, g);
    sv(doc, 'path', { d: 'M 24 124 A 96 96 0 0 1 216 124', fill: 'none', stroke: '#26272a', 'stroke-width': 16, 'stroke-linecap': 'round' }, svg);
    var fr = Math.min(1, ((st.ring.moves || []).map(function (m) { return m.n; }).sort(function (a, b) { return b - a; }).slice(0, 2).reduce(function (a, b) { return a + b; }, 0)) / (2 * NEED));   /* the two leading movements' progress toward opening */ if (fr > 0) { var a = Math.PI * (1 - fr), x = 120 + 96 * Math.cos(a), y = 124 - 96 * Math.sin(a); sv(doc, 'path', { d: 'M 24 124 A 96 96 0 0 1 ' + x.toFixed(1) + ' ' + y.toFixed(1), fill: 'none', stroke: 'rgba(63,174,122,.35)', 'stroke-width': 16, 'stroke-linecap': 'round', 'data-gfill': '1' }, svg); }
    sv(doc, 'rect', { x: 104, y: 84, width: 32, height: 26, rx: 6, fill: '#3a3b3f', 'data-lock': '1' }, svg); sv(doc, 'path', { d: 'M 111 84 v -7 a 9 9 0 0 1 18 0 v 7', fill: 'none', stroke: '#3a3b3f', 'stroke-width': 4 }, svg);
    g.appendChild(ht(doc, 'div', 'cap', 'Your Index opens here')); card.appendChild(g);
    var E = st.eta || { left: 0 };
    if (E.left > 0) { var MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], et = ht(doc, 'p', 'bldr-e'); et.setAttribute('data-bld-eta', E.date || '');
      var wl = E.workouts || E.left, unit = E.half ? E.half + ' day' : 'workout'; et.appendChild(ht(doc, 'b', null, 'At least ' + wl + ' more ' + unit + (wl === 1 ? '' : 's'))); if (E.date) { var dd = new Date(Date.parse(E.date + 'T12:00:00')); et.appendChild(doc.createTextNode(' \u00B7 opens about ' + MO[dd.getMonth()] + ' ' + dd.getDate() + ' at your pace')); }
      card.appendChild(et);
      var pl = pathLine(E, opts.name); if (pl) { var pe = ht(doc, 'p', 'bldr-p', pl); pe.setAttribute('data-bld-path', E.path.map(function (m) { return m.k; }).join(',')); card.appendChild(pe); } }
    /* Dec 7: on the finish screen, which of today's lifts added a session, and any that fell short of the two working sets a session needs */
    if (opts.counted) { var tl = countedLine(opts.counted, opts.name); if (tl) { var te = ht(doc, 'p', 'bldr-p bldr-t2', tl); te.setAttribute('data-bld-today', '1'); card.appendChild(te); } }
    /* today's new segments, for the finish screen */
    var todayBy = {}; if (opts.today) st.dots.forEach(function (d) { if (d.today && d.mv) todayBy[d.mv] = 1; });
    st.ring.moves.forEach(function (m) {
      var r = ht(doc, 'div', 'bldr-r' + (m.n >= m.need ? ' full' : '') + (E.lag === m.k && !E.open ? ' lag' : '')); r.setAttribute('data-move', m.k); r.setAttribute('data-n', String(m.n)); if (m.joined) r.setAttribute('data-joined', '1');
      var kk = ht(doc, 'span', 'k'); kk.appendChild(doc.createTextNode(m.k)); if (m.lift) { var ln = ht(doc, 'small', 'ln', (opts.name ? opts.name(m.lift) : m.lift)); ln.setAttribute('data-lift', m.lift); kk.appendChild(ln); } r.appendChild(kk); var sg = ht(doc, 'div', 'bldr-s');
      for (var i = 0; i < m.need; i++) { var cl = i < m.n ? (todayBy[m.k] && i === m.n - 1 ? 'on new' : 'on') : ''; var seg = ht(doc, 'i', cl); sg.appendChild(seg); }
      r.appendChild(sg); r.appendChild(ht(doc, 'span', 'n', m.joined ? 'Joined' : m.n + '/' + m.need)); card.appendChild(r);
    });
    /* Nov 22: the next movement to join (nearest to its 5), and a way to add a lift of it. Green and neutrals only (C10). A movement never trained keeps
       the 'Still needed' sentence (C8) when nothing is next. The button appears only where the page can act on it. */
    var lagAdd = function (into) { if (!(opts.onLag && E.lag)) return; var lb = ht(doc, 'button', 'bldr-lb', 'Add a ' + E.lag.toLowerCase() + ' lift \u203A'); lb.type = 'button'; lb.setAttribute('data-bld-lag-add', E.lag); lb.onclick = function () { opts.onLag(E.lag); }; into.appendChild(lb); };
    if (E.lag && E.lagN > 0 && !E.open) { var lg = ht(doc, 'div', 'bldr-lag'); lg.setAttribute('data-bld-lag', E.lag); var lp = ht(doc, 'p'); lp.innerHTML = '<b>' + E.lag + ' is next.</b> Each session of the same ' + E.lag.toLowerCase() + ' lift fills a segment.'; lg.appendChild(lp); lagAdd(lg); card.appendChild(lg); }
    else if (st.missing.length) { var ms = st.missing.map(function (x) { return x.toLowerCase(); }); var mm = ht(doc, 'p', 'bldr-m', ms.length === 1 ? 'Still needed: a ' + ms[0] + ' lift, like ' + LIKE[st.missing[0]] + '.' : 'Still needed: ' + ms.slice(0, -1).join(', ') + ' and ' + ms[ms.length - 1] + ' lifts.'); mm.setAttribute('data-bld-missing', '1'); card.appendChild(mm); if (E.lag && opts.onLag && !E.open) { var lg2 = ht(doc, 'div', 'bldr-lag'); lg2.setAttribute('data-bld-lag', E.lag); lagAdd(lg2); card.appendChild(lg2); } }
    /* Nov 30 (owner: "too much wording and it's not intuitive"): the rule paragraph moved behind the (i); at rest the card is the gauge, the rows and one line */
    var x = ht(doc, 'p', 'bldr-x', 'Why wait: your first sessions of a new lift are mostly you learning it. By the fifth, your real strength shows, so your Index starts true. Keep your main lifts the same and it opens sooner. Your Index opens at 100 once two movements have one, and moves as each lift settles in. Two movements open it; each one you add after that makes it a truer picture of full-body strength.'); x.hidden = true; x.setAttribute('data-bld-why', '1'); card.appendChild(x);
    ib.onclick = function () { x.hidden = !x.hidden; ib.setAttribute('aria-expanded', String(!x.hidden)); };
    host.appendChild(card); return card;
  }
  root.SPBuilding = { state: state, render: render, renderRows: renderRows, pathLine: pathLine, counted: counted, countedLine: countedLine, fly: fly, describe: describe, tour: tour, autoTour: autoTour, tourSeen: tourSeen, NEED: NEED };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.SPBuilding;
})(typeof self !== 'undefined' ? self : this);
