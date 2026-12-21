/* Lift page: one lift's progress for the period you pick (share cards retired Nov 30, owner).
   Opened from the Lifts card on the dashboard: LiftPage.open({ lift, win, status, pattern, v, each, details, why }).
   Numbers come from the engine's own series (res.all.lifts[].series): the smoothed estimated max that the Lifts bars use,
   so this page and the bars always agree. A "new best" beats every earlier session by more than the lift's noise band. */
(function () {
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], NS = 'http://www.w3.org/2000/svg';
  var WINS = [['6w', '6 weeks'], ['phase', 'This phase'], ['all', 'All time']];
  var ST0 = { lift: null, win: '6w', scroll: 0 };
  var CSS = '#s-lift .lp{display:flex;flex-direction:column;gap:12px}#s-lift .lp.lp-in{animation:lpin .28s ease-out both}@keyframes lpin{from{opacity:0}to{opacity:1}}@media (prefers-reduced-motion:reduce){#s-lift .lp.lp-in{animation:none}}'
    + '#s-lift .lp{padding-bottom:84px}#s-lift .lp-dock{position:fixed;left:12px;right:12px;bottom:calc(10px + env(safe-area-inset-bottom) * .6);max-width:406px;margin:0 auto;z-index:40;display:flex;padding:8px;border-radius:30px;background:rgba(24,25,28,.9);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border:1px solid var(--line);box-shadow:0 -8px 24px rgba(0,0,0,.45)}#s-lift .lp-dock .back{flex:1;min-height:50px;margin:0;padding:0 18px;border:1px solid var(--line);border-radius:22px;background:#1c1d20;color:var(--fg);font:600 15px var(--sans);text-align:center}'
    + '#s-lift .lp h1{margin:0;font:600 30px/1.1 var(--sans);letter-spacing:-.025em}#s-lift .lp .sub{color:var(--muted);font-size:15px;margin-top:4px}'
    + '#s-lift .lp .pl{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}#s-lift .lp .pl span{font:600 11px var(--sans);letter-spacing:.06em;text-transform:uppercase;color:var(--muted);background:#1c1d20;padding:5px 9px;border-radius:7px}#s-lift .lp .pl span.ok{color:var(--green);background:rgba(63,174,122,.12)}#s-lift .lp .pl span.hold{color:var(--warn);background:rgba(233,162,59,.12)}'
    + '#s-lift .lp-tabs{position:sticky;top:env(safe-area-inset-top,0px);z-index:6;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 -20px;padding:8px 20px 10px;background:var(--bg);box-shadow:0 8px 10px -8px rgba(0,0,0,.6)}'
    + '#s-lift .lp-tabs button{min-height:60px;border:1px solid var(--line);border-radius:14px;background:#1c1d20;color:inherit;font:inherit;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;cursor:pointer}#s-lift .lp-tabs button[aria-selected=true]{border-color:#e0662f;background:#2a1d17}#s-lift .lp-tabs b{font:600 17px var(--sans);font-variant-numeric:tabular-nums}#s-lift .lp-tabs span{font-size:12px;color:var(--muted)}#s-lift .lp-tabs button[aria-selected=true] span{color:#cfcfca}'
    + '#s-lift .lp-rn{display:inline-block;margin:8px 0 0;min-height:32px;line-height:32px;font-size:13px;color:var(--muted);text-decoration:underline}'
    + '#s-lift .lp-h{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}#s-lift .lp-pct{font:600 48px/1 var(--sans);letter-spacing:-.04em;font-variant-numeric:tabular-nums;color:var(--green)}#s-lift .lp-pct.neg{color:var(--warn)}#s-lift .lp-per{color:#cfcfca;font-size:16px}'
    + '#s-lift .lp-em{margin-top:8px;color:#cfcfca;font-size:15px;font-variant-numeric:tabular-nums}#s-lift .lp-em b{color:var(--fg);font-weight:600}'
    + '#s-lift .lp-card{background:var(--panel);border:1px solid var(--line);border-radius:20px;padding:14px 10px 12px}'
    + '#s-lift .lp-read{font-size:12.5px;color:var(--muted);padding:0 8px 8px;min-height:18px;font-variant-numeric:tabular-nums}#s-lift .lp-read.on{color:var(--ink,#f2f1ee)}#s-lift .lp-chart{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}'
    + '#s-lift .lp-leg{display:flex;flex-wrap:wrap;gap:6px 14px;padding:8px 8px 0;font-size:12px;color:var(--muted)}#s-lift .lp-leg span{display:flex;align-items:center;gap:6px}'
    + '#s-lift .lp-st{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));background:var(--panel);border:1px solid var(--line);border-radius:20px}#s-lift .lp-st div{padding:14px 0 14px 16px;border-left:1px solid var(--line)}#s-lift .lp-st div:first-child{border-left:0}#s-lift .lp-st b{display:block;font:600 22px var(--sans);font-variant-numeric:tabular-nums}#s-lift .lp-st span{display:block;font:600 10px var(--sans);letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin-top:2px}'
    + '#s-lift .lp-bs{background:var(--panel);border:1px solid var(--line);border-radius:20px;padding:16px 18px}#s-lift .lp-bs .k{display:flex;justify-content:space-between;font:600 10.5px var(--sans);letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}#s-lift .lp-bs .k i{font:400 12.5px var(--sans);letter-spacing:0;text-transform:none;font-style:normal}#s-lift .lp-bs b{display:block;font:600 26px var(--sans);font-variant-numeric:tabular-nums;margin-top:6px}'
    + '#s-lift .lp-bs button b{font:600 15px var(--sans);margin:0}#s-lift .lp-mv{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px;align-items:center;width:100%;min-height:52px;padding:11px 0;background:none;border:0;border-top:1px solid var(--line);color:inherit;font:inherit;text-align:left;cursor:pointer;font-variant-numeric:tabular-nums}#s-lift .lp-mv .nm{font:500 15px/1.3 var(--sans);min-width:0}#s-lift .lp-mv small{display:block;font:400 13px/1.35 var(--sans);color:var(--muted);margin-top:3px}#s-lift .lp-mv b{text-align:right;white-space:nowrap}'
    + '#s-lift .lp-meta{margin-top:4px;color:var(--muted);font-size:13px;font-variant-numeric:tabular-nums}#s-lift .lp-note{color:#cfcfca;font-size:14.5px;line-height:1.45}#s-lift .lp-lr{display:grid;grid-template-columns:minmax(0,1fr) 64px auto;gap:12px;align-items:center;width:100%;min-height:56px;padding:10px 0;background:none;border:0;border-top:1px solid var(--line);color:inherit;font:inherit;text-align:left;cursor:pointer;font-variant-numeric:tabular-nums}#s-lift .lp-lr .nm{font:500 15px/1.3 var(--sans);min-width:0}#s-lift .lp-lr[data-rk]{padding-left:26px;position:relative}#s-lift .lp-lr[data-rk]::before{content:attr(data-rk);position:absolute;left:0;top:11px;width:18px;font:600 13px/1.5 var(--sans);color:var(--muted);text-align:left}#s-lift .lp-bs.top{margin-top:4px}#s-lift .lp-lr.off{grid-template-columns:minmax(0,1fr);min-height:44px;padding:8px 0}#s-lift .lp-lr.off .sp,#s-lift .lp-lr.off>b{display:none}#s-lift .lp-lr.off .nm{color:var(--muted);font-size:14px}#s-lift .lp-lr.off small{margin-top:1px}#s-lift .lp-lr small{display:block;font:400 13px/1.35 var(--sans);color:var(--muted);margin-top:3px}#s-lift .lp-lr .sp svg{display:block}#s-lift .lp-lr b{font:600 15px var(--sans);text-align:right;white-space:nowrap}'
    + '#s-lift .lp-asof{display:flex;align-items:center;gap:10px;margin:12px 0 2px;color:var(--muted)}#s-lift .lp-asof:not(.past) .d{border-color:var(--line)}#s-lift .lp-asof .d{flex:1;display:flex;align-items:center;gap:8px;min-height:36px;padding:0 14px;border:1px solid currentColor;border-radius:18px;font:600 13.5px var(--sans);font-variant-numeric:tabular-nums}#s-lift .lp-asof .d i{width:8px;height:8px;border-radius:50%;background:currentColor;flex:none}#s-lift .lp-asof .now{min-height:36px;padding:0 14px;border-radius:18px;border:1px solid var(--line);background:none;color:var(--fg);font:500 13.5px var(--sans);cursor:pointer}'
    + '#s-lift .lp-hero{padding:16px 14px 12px}#s-lift .lp-h2{padding:0 4px;gap:8px}#s-lift .lp-pct2{font:600 34px/1 var(--sans);letter-spacing:-.03em;color:var(--fg)}#s-lift .lp-pct2.neg{color:var(--fg)}#s-lift .lp-hero .lp-em{padding:0 4px;margin:8px 0 6px;font-size:14px;color:var(--muted)}#s-lift .lp-chip{margin-left:auto;font:600 12px var(--sans);padding:5px 10px;border-radius:999px;background:#1c1d20;border:1px solid var(--line);color:var(--muted)}#s-lift .lp-chip.up{color:var(--green)}#s-lift .lp-chip.dn{color:var(--warn)}'
    + '#s-lift .lp-sm{text-align:center;font-size:12.5px;color:var(--muted);margin-top:-4px}'
    + '#s-lift .lp-pill{min-height:44px;padding:0 14px;border:1px solid var(--line);border-radius:999px;background:#1c1d20;color:var(--fg);font:600 14px var(--sans);display:flex;align-items:center;gap:8px;cursor:pointer}'
    + '#s-lift .lp-ghost{opacity:.6}#s-lift .lp-ghost svg{display:block;width:100%;height:auto}#s-lift .lp-ghost .lp-st b,#s-lift .lp-st.lp-ghost b{color:#8e9095}'
    + '#s-lift .lp-thin{background:var(--panel);border:1px dashed #3a3b3f;border-radius:16px;padding:16px;color:#cfcfca;font-size:14px;line-height:1.5}'
    + '#s-lift details{background:var(--panel);border:1px solid var(--line);border-radius:20px;padding:0 18px}#s-lift summary{min-height:52px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;list-style:none;font-size:15px}#s-lift summary::-webkit-details-marker{display:none}#s-lift summary:after{content:"›";color:var(--muted)}'
    + '#s-lift dl.kv{margin:0 0 12px;display:grid;grid-template-columns:auto 1fr;gap:6px 14px;font-size:13.5px}#s-lift dl.kv dt{color:var(--muted)}#s-lift dl.kv dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}#s-lift dl.kv dd.up{color:var(--green)}#s-lift dl.kv dd.dn{color:var(--warn)}'
    + '#s-lift .lp-why{color:#cfcfca;font-size:13.5px;line-height:1.45;margin:0 0 10px}#s-lift .lp-pz{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 14px;color:var(--muted);font-size:13px}#s-lift .lp-pz button{min-height:36px;border:1px solid var(--line);background:#111214;color:#cfcfca;border-radius:999px;padding:0 12px;font:500 13px var(--sans);cursor:pointer}'
    + '#s-lift .lp-fx{background:var(--panel);border:1px solid var(--line);border-radius:20px;padding:16px 18px;display:flex;flex-direction:column;gap:10px}#s-lift .lp-fx .fh{display:flex;align-items:center;justify-content:space-between}#s-lift .lp-fx .k,#s-lift .lp-rs .k{font:600 10.5px var(--sans);letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}#s-lift .lp-fx p{margin:0;color:#cfcfca;font-size:14.5px;line-height:1.5}#s-lift .lp-fx .fp{font:600 12px var(--sans);padding:4px 10px;border-radius:999px;border:1px solid #e9a23b;color:#e9a23b}#s-lift .lp-fx .fp.rebuilding,#s-lift .lp-fx .fp.joining,#s-lift .lp-fx .fp.settling{border-color:#5aa0e6;color:#5aa0e6}#s-lift .lp-fx .ft{display:flex;align-items:center;justify-content:space-between;background:#0f1011;border:1px solid rgba(63,174,122,.5);border-radius:14px;padding:12px 14px}#s-lift .lp-fx .ft b{font:700 20px var(--sans);font-variant-numeric:tabular-nums}'
    + '#s-lift .lp-rs{background:var(--panel);border:1px solid var(--line);border-radius:20px;padding:16px 18px}#s-lift .lp-rs .k{margin-bottom:6px}#s-lift .lp-rs .r{display:grid;grid-template-columns:64px 1fr auto;gap:10px;padding:9px 0;border-top:1px solid var(--line);font-size:14px;font-variant-numeric:tabular-nums}#s-lift .lp-rs .k+.r{border-top:0}#s-lift .lp-rs .d{color:var(--muted)}#s-lift .lp-rs .v{color:#cfcfca}#s-lift .lp-rs .v.pr{color:var(--green)}#s-lift .lp-rs .ft{margin-top:6px;font-size:12px;color:var(--muted)}';

  function pd(s) { return Date.parse(s + 'T00:00:00Z'); }
  function dd(a, b) { return Math.round((pd(b) - pd(a)) / 864e5); }
  function lab(s, yr) { var a = s.split('-'); return MON[+a[1] - 1] + ' ' + (+a[2]) + (yr ? " '" + a[0].slice(2) : ''); }
  function rd(n) { return Math.round(n); }
  function num(n) { return String(rd(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  /* Nov 25 kilograms: the engine's pounds, shown in the lifter's unit */
  function KK() { return window.SPU && SPU.kg() ? SPU.KG : 1; }
  function UL() { return KK() > 1 ? 'kg' : 'lb'; }
  function wv(n) { return n / KK(); }
  /* Nov 22 (owner): every page renders in full, even before it has data. The chart frame and figure tiles sit in place, greyed, under a note that says
     what fills them; no figure is shown that the engine did not produce. */
  function ghost(tiles, best) {
    var cd = el('div', 'lp-card lp-ghost'); cd.setAttribute('data-ghost', 'chart');
    cd.innerHTML = '<svg viewBox="0 0 300 150" aria-hidden="true"><g stroke="#2a2b2e" stroke-width="1"><line x1="8" y1="20" x2="292" y2="20"/><line x1="8" y1="65" x2="292" y2="65"/><line x1="8" y1="110" x2="292" y2="110" stroke-dasharray="4 5"/></g><text x="150" y="140" text-anchor="middle" font-size="11" fill="#8e9095">Your chart fills in here</text></svg>';
    host.appendChild(cd);
    var st = el('div', 'lp-st lp-ghost'); st.setAttribute('data-ghost', 'tiles'); tiles.forEach(function (t) { var d = el('div'); d.appendChild(el('b', '', '\u2014')); d.appendChild(el('span', '', t)); st.appendChild(d); }); host.appendChild(st);
    if (best) { var bs = el('div', 'lp-bs lp-ghost'), k = el('div', 'k'); k.appendChild(el('span', '', 'Best set')); bs.appendChild(k); bs.appendChild(el('b', '', '\u2014')); host.appendChild(bs); }
  }
  /* sessions of this lift in your log (a session = date + workout, the unlock rule) */
  function logged(lift) {
    if (!window.BuildLocal) return Promise.resolve(null);
    return Promise.all([fetch('exercises.json').then(function (r) { return r.json(); }).catch(function () { return {}; }), BuildLocal.all()]).then(function (v) {
      var seen = {}; (v[1] || []).forEach(function (r) { if (r.deleted) return; var m = v[0][r.exercise]; if (r.exercise === lift || (m && m.key === lift)) seen[r.date + '|' + (r.workout || '')] = 1; }); return Object.keys(seen).length;
    }).catch(function () { return null; });
  }
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  var GID = 0;
  function mkS(t, a, tx) { var e = document.createElementNS(NS, t); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); if (tx != null) e.textContent = tx; return e; }
  function all() { try { return window.getAll(); } catch (e) { return null; } }
  function nameParts(n) { var m = /^(.*?)\s*\((.*)\)\s*$/.exec(n); return m ? [m[1], m[2]] : [n, '']; }

  /* the points for one lift and one period, in the same terms the Lifts bars use: the change runs from the last counted session
     before the period starts to the latest one; before that, from the first counted session */
  /* Nov 22 (CONS-01): one record rule everywhere, the product rule: a new best beats the old best by more than that lift's noise band. The engine marks it per session
     when it sends series[i][6] (true or false); until then the page applies the engine's own band for the lift (band42, %) to the plotted max. Never a fixed 1%.
     Dec 12 (owner, hammer curl 110 x 10 after 110 x 8): a best set that plainly beats the last record's (no lighter, no fewer reps, no fewer reps to failure, and heavier
     or more reps to failure) is a record inside the band too, while the max still plots above it. series[i][7] is the best set's reps in reserve. */
  function rtf(p) { return p.r + Math.min(Math.max(p.i || 0, 0), 2); }   /* reps to failure, reps in reserve capped at 2 as the estimate caps them (engine _dominates, Dec 12 audit) */
  function dominates(a, b) { return !!(a && b && a.w != null && b.w != null && a.r != null && b.r != null) && a.w >= b.w && a.r >= b.r && rtf(a) >= rtf(b) && (a.w > b.w || rtf(a) > rtf(b)); }
  function model(series, start, end, band) {
    var run = 0, rp = null, bf = band != null && isFinite(band) && band > 0 ? 1 + band / 100 : null, pts = series.map(function (r) {
      var p = { d: r[0], raw: r[1], v: r[2], w: r[3], r: r[4], c: r[5], i: r[7], pr: false };
      if (p.v != null) { p.pr = typeof r[6] === 'boolean' ? r[6] : (run > 0 && ((bf != null && p.v > run * bf) || (p.v > run && dominates(p, rp)))); if (!run || p.pr) { run = p.v; rp = p; } }   /* Nov 28: the bar is the last record, as the engine's _pr_days */
      return p;
    });
    var counted = pts.filter(function (p) { return p.c; }), lastPr = null; pts.forEach(function (p) { if (p.pr) lastPr = p; });
    if (!counted.length) return null;
    var before = counted.filter(function (p) { return p.d < start; }), anchor = before.length ? before[before.length - 1] : counted[0];
    var inside = counted.filter(function (p) { return p.d >= start && p.d > anchor.d; });
    if (!inside.length) return { thin: true, anchor: anchor };
    var cp = [anchor].concat(inside), last = inside[inside.length - 1], best = null;
    inside.forEach(function (p) { if (p.raw != null && (!best || p.raw > best.raw)) best = p; });
    var span = Math.max(7, dd(before.length ? start : anchor.d, end) + (before.length ? 1 : 0));
    return { cp: cp, anchor: anchor, last: last, inside: inside, best: best, prs: inside.filter(function (p) { return p.pr; }), perWk: inside.length / (span / 7), lastPr: lastPr };
  }

  function chart(m, u) {
    var SS = u && u.sess, W = 340, H = SS ? 244 : 200, L = 38, R = 332, T = 12, B = 176, vs = m.cp.map(function (p) { return p.v; }).concat(m.shade && m.shade.bar && !u ? [m.shade.bar] : []), K = u ? 1 : KK(), mn = Math.min.apply(null, vs) / K, mx = Math.max.apply(null, vs) / K;
    var step = u ? ((mx - mn) < 6 ? 1 : (mx - mn) < 14 ? 2 : (mx - mn) < 30 ? 5 : 10) : (mx - mn) < 24 ? 5 : 10, lo = Math.floor(mn / step) * step, hi = Math.ceil(mx / step) * step; if (hi === lo) hi = lo + step; if (Math.round((hi - lo) / step) % 2) hi += step;   /* even number of steps, so the middle line is a round number too */
    var t0 = pd(m.cp[0].d), t1 = pd(m.gapTo || m.last.d), X = function (d) { return L + (R - L) * (pd(d) - t0) / Math.max(1, t1 - t0); }, Y = function (v) { return B - (B - T) * (v / K - lo) / (hi - lo); };
    var svg = mkS('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img', 'aria-label': u ? u.aria : 'Estimated max, ' + rd(wv(m.anchor.v)) + ' to ' + rd(wv(m.last.v)) + (K > 1 ? ' kilograms, ' : ' pounds, ') + lab(m.cp[0].d) + ' to ' + lab(m.last.d) });
    [lo, (lo + hi) / 2, hi].forEach(function (v) { var yv = Y(v * K); svg.appendChild(mkS('line', { x1: L, x2: R, y1: yv, y2: yv, stroke: '#26272a', 'stroke-width': 1 })); svg.appendChild(mkS('text', { x: L - 6, y: yv + 4, 'text-anchor': 'end', fill: '#9a9a96', 'font-size': 10.5 }, u ? (u.fmt ? u.fmt(v) : (v > 0 ? '+' : '') + rd(v) + '%') : rd(v))); });
    if (m.shade && !u) { var sx = Math.max(L, Math.min(R, X(m.shade.from))); svg.appendChild(mkS('rect', { x: sx, y: T, width: Math.max(0, R - sx), height: B - T, fill: '#e9a23b', opacity: '.10', 'data-shade': '1' })); svg.appendChild(mkS('line', { x1: sx, x2: sx, y1: T, y2: B, stroke: '#e9a23b', 'stroke-width': 1, 'stroke-dasharray': '3 3', opacity: '.7' })); svg.appendChild(mkS('text', { x: R - 4, y: T + 12, 'text-anchor': 'end', fill: '#e9a23b', 'font-size': 10.5, 'font-weight': 600 }, m.shade.label));
      if (m.shade.bar && m.shade.bar <= hi + (hi - lo)) { var by = Math.max(T, Y(m.shade.bar)); svg.appendChild(mkS('line', { x1: L, x2: R, y1: by, y2: by, stroke: '#3fae7a', 'stroke-width': 1.2, 'stroke-dasharray': '5 4', 'data-bar': '1' })); svg.appendChild(mkS('text', { x: L + 4, y: by - 5, fill: '#3fae7a', 'font-size': 10.5, 'font-weight': 600 }, 'New best above ' + (Math.ceil(m.shade.bar * 10) / 10).toFixed(1))); } }
    var d = m.cp.map(function (p, i) { return (i ? 'L' : 'M') + X(p.d).toFixed(1) + ' ' + Y(p.v).toFixed(1); }).join(' ');
    /* Dec 12 (owner: "muted, dull... I don't feel I'm learning much from it"): the fill fades from the line down instead of a flat tint */
    var gid = 'lpg' + (++GID), df = mkS('defs', {}), gr = mkS('linearGradient', { id: gid, x1: 0, x2: 0, y1: 0, y2: 1 }); gr.appendChild(mkS('stop', { offset: 0, 'stop-color': '#e0662f', 'stop-opacity': .24 })); gr.appendChild(mkS('stop', { offset: 1, 'stop-color': '#e0662f', 'stop-opacity': 0 })); df.appendChild(gr); svg.appendChild(df);
    svg.appendChild(mkS('path', { d: d + ' L' + X(m.last.d).toFixed(1) + ' ' + Y(lo) + ' L' + X(m.cp[0].d).toFixed(1) + ' ' + Y(lo) + ' Z', fill: 'url(#' + gid + ')' }));
    var bars = [], LN = { fill: 'none', stroke: '#e0662f', 'stroke-width': 2.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
    if (SS) {   /* a workout: breaks of 10+ days are dashed and named, this workout's step is drawn in its own color, and a strip under the chart shows what each workout added */
      var pt = function (p) { return X(p.d).toFixed(1) + ' ' + Y(p.v).toFixed(1); }, sol = '', on = false, n1 = m.cp.length - 1;
      for (var i = 1; i <= n1; i++) { var a = m.cp[i - 1], b = m.cp[i], gd = Math.round((pd(b.d) - pd(a.d)) / 864e5);
        if (i === n1) { var o = Object.assign({}, LN, { d: 'M' + pt(a) + ' L' + pt(b), stroke: b.g < -0.005 ? '#e9a23b' : '#3fae7a', 'stroke-width': 3.2, 'data-this': '1' }); svg.appendChild(mkS('path', o)); on = false; }
        else if (gd >= 10) { svg.appendChild(mkS('path', Object.assign({}, LN, { d: 'M' + pt(a) + ' L' + pt(b), 'stroke-dasharray': '1 6', 'data-gap': gd }))); on = false;
          if (X(b.d) - X(a.d) >= 64) svg.appendChild(mkS('text', { x: ((X(a.d) + X(b.d)) / 2).toFixed(1), y: (Math.min(Y(a.v), Y(b.v)) - 9).toFixed(1), 'text-anchor': 'middle', fill: '#9a9a96', 'font-size': 10.5 }, gd + ' days off')); }
        else { if (!on) sol += ' M' + pt(a); sol += ' L' + pt(b); on = true; } }
      if (sol) svg.appendChild(mkS('path', Object.assign({}, LN, { d: sol.trim() })));
      var mg = Math.max(0.2, Math.max.apply(null, m.cp.map(function (p) { return Math.abs(p.g || 0); }))), y0 = 212;
      svg.appendChild(mkS('line', { x1: L, x2: R, y1: y0, y2: y0, stroke: '#26272a', 'stroke-width': 1 }));
      m.cp.forEach(function (p, i) { if (!i || p.g == null) return; var hh = Math.max(2, 20 * Math.abs(p.g) / mg), up = p.g >= 0;
        bars[i] = mkS('rect', { x: (X(p.d) - 2.5).toFixed(1), y: (up ? y0 - hh : y0).toFixed(1), width: 5, height: hh.toFixed(1), rx: 1.5, fill: up ? '#3fae7a' : '#e9a23b', opacity: i === n1 ? 1 : .6, 'data-gbar': p.d }); svg.appendChild(bars[i]); });
    } else {
      svg.appendChild(mkS('path', Object.assign({ d: d }, LN)));
      m.cp.forEach(function (p, i) { if (i === 0 || !p.pr) svg.appendChild(mkS('circle', { cx: X(p.d), cy: Y(p.v), r: i === 0 ? 3 : 2.6, fill: '#8e9095' })); });
    }
    m.prs.forEach(function (p) { svg.appendChild(mkS('circle', { cx: X(p.d), cy: Y(p.v), r: 4.4, fill: '#0f1011', stroke: '#3fae7a', 'stroke-width': 2.2 })); });
    var yr = m.cp[0].d.slice(0, 4) !== m.last.d.slice(0, 4);
    svg.appendChild(mkS('text', { x: L, y: H - 4, fill: '#9a9a96', 'font-size': 10.5 }, lab(m.cp[0].d, yr))); svg.appendChild(mkS('text', { x: R, y: H - 4, 'text-anchor': 'end', fill: '#9a9a96', 'font-size': 10.5 }, m.gapTo ? 'Today' : lab(m.last.d, yr)));
    /* Nov 18 (owner): touch and slide along any of these charts to read each session: a line follows your finger, the nearest dot is ringed,
       and the line above the chart says the date and the value (for a lift, the set behind it too) */
    var vl = mkS('line', { x1: 0, x2: 0, y1: T, y2: SS ? 224 : B, stroke: '#f2f1ee', 'stroke-width': 1, opacity: '.35', visibility: 'hidden' }), ring = mkS('circle', { r: 5.5, fill: 'none', stroke: '#f2f1ee', 'stroke-width': 2, visibility: 'hidden' });
    svg.appendChild(vl); svg.appendChild(ring);
    var wrap = document.createElement('div'), rd0 = el('div', 'lp-read', 'Touch to read a ' + (u && u.fmt ? 'workout' : 'session')); wrap.className = 'lp-chart';
    if (SS && m.cp.length > 2) { var tp = (m.last.v / m.cp[0].v - 1) * 100, nw = m.cp.length - 1, bb0 = el('b', '', (tp > 0 ? '+' : tp < 0 ? '\u2212' : '') + Math.abs(tp).toFixed(1) + '%'); bb0.style.color = tp < -0.05 ? '#e9a23b' : '#3fae7a'; rd0.textContent = ''; rd0.appendChild(bb0); rd0.appendChild(document.createTextNode(' over ' + nw + ' workouts since ' + lab(m.cp[1].d) + '  \u00b7  touch to read one')); }
    wrap.appendChild(rd0); wrap.appendChild(svg);
    var sg = function (v) { return (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(v).toFixed(1) + '%'; };
    var say = function (p, i) {
      var dt = new Date(pd(p.d)).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }), t;
      if (u && u.fmt) t = i === 0 ? 'Start of the 6 weeks · ' + (+p.v).toFixed(1) : (+p.v).toFixed(1) + (i ? ' · ' + sg((p.v / m.cp[i - 1].v - 1) * 100) + ' that workout' : '');
      else if (u) t = sg(p.v) + (i === 0 ? ' · the starting point' : '');
      else t = 'est. max ' + rd(wv(p.v)) + ' ' + UL() + (p.w != null && p.r != null ? ' · best set ' + (window.SPU ? SPU.num(p.w) : Math.round(p.w * 2) / 2) + ' \u00d7 ' + rd(p.r) : '') + (p.pr ? ' · record' : '') + (i === 0 ? ' · the starting point' : '');
      rd0.textContent = dt + '  \u00b7  ' + t; rd0.className = 'lp-read on'; rd0.setAttribute('data-read-day', p.d);
    };
    var at = function (cx) {
      var bb = svg.getBoundingClientRect(); if (!bb.width) return; var vx = (cx - bb.left) / bb.width * W, bi = 0, bd = 1e9;
      m.cp.forEach(function (p, i) { var dx = Math.abs(X(p.d) - vx); if (dx < bd) { bd = dx; bi = i; } });
      var p = m.cp[bi], x = X(p.d).toFixed(1); vl.setAttribute('x1', x); vl.setAttribute('x2', x); vl.setAttribute('visibility', 'visible'); ring.setAttribute('cx', x); ring.setAttribute('cy', Y(p.v).toFixed(1)); ring.setAttribute('visibility', 'visible'); say(p, bi); bars.forEach(function (r, j) { r.setAttribute('opacity', j === bi || j === m.cp.length - 1 ? 1 : .6); });
    };
    svg.style.touchAction = 'pan-y'; svg.style.cursor = 'crosshair';
    svg.addEventListener('pointerdown', function (e) { svg._d = true; at(e.clientX); });
    svg.addEventListener('pointermove', function (e) { if (svg._d || e.pointerType === 'mouse') at(e.clientX); });
    ['pointerup', 'pointercancel'].forEach(function (k) { svg.addEventListener(k, function () { svg._d = false; }); });
    svg.addEventListener('touchmove', function (e) { if (e.touches[0]) { if (e.cancelable) e.preventDefault(); at(e.touches[0].clientX); } }, { passive: false });
    wrap._at = at;
    return wrap;
  }

  function periodWords(win, m) {
    if (win === '6w') return { page: 'in 6 weeks', card: 'last 6 weeks', text: 'in the last 6 weeks' };
    if (win === 'phase') return { page: 'this phase', card: 'this phase', text: 'this phase' };
    var yr = m.cp[0].d.slice(0, 4) !== m.last.d.slice(0, 4), since = lab(m.cp[0].d, yr);
    return { page: 'since ' + since, card: 'since ' + since, text: 'since ' + since };
  }

  function starts() {
    var a = all(), g = a && a.goals && a.goals[0], w = g && g.mus_win || {}, meta = a && a.meta && a.meta[0] || {}, end = (meta.through || '').slice(0, 10);
    return { s: { '6w': w['6w'] && w['6w'].start, phase: w.phase && w.phase.start, all: w.all && w.all.start }, end: end, phaseOk: !!(w.phase && meta.phase && !meta.phase_provisional && meta.phase_state !== 'thin') };
  }

  /* the exercise you actually log for this lift, named the way the log names it ("Squat (Smith Machine)") */
  /* a scored lift is shown under its own name (lname, from the engine); `lift` stays the id */
  function LNm(o) { return (o && (o.lname || o.lift)) || ''; }
  function LNk(k) { var a = all(), m = a && a.labels; return (m && m[k]) || k; }
  var NAMES = {};
  /* Dec 12: the exercise to log for this lift is the one you logged last (the variation you do now), named as the log stores it */
  var RAW = {};
  function rawName(lift) {
    if (RAW[lift]) return Promise.resolve(RAW[lift]);
    return Promise.all([fetch('exercises.json').then(function (r) { return r.json(); }), window.BuildLocal ? BuildLocal.all() : []]).then(function (v) {
      var best = '', at = ''; (v[1] || []).forEach(function (r) { var m = v[0][r.exercise]; if (!r.deleted && m && m.key === lift && String(r.date || '') >= at) { at = String(r.date || ''); best = r.exercise; } });
      return best ? (RAW[lift] = best) : '';
    }).catch(function () { return ''; });
  }
  function resolveName(lift) {
    if (NAMES[lift]) return Promise.resolve(NAMES[lift]);
    return Promise.all([fetch('exercises.json').then(function (r) { return r.json(); }), fetch('aliases.json').then(function (r) { return r.json(); }), window.BuildLocal ? BuildLocal.all() : []]).then(function (v) { return window.MoveCount && MoveCount.loadAuto ? MoveCount.loadAuto(v[2], v[1]).then(function () { return v; }, function () { return v; }) : v; }).then(function (v) {
      var al = window.MoveCount && MoveCount.alias ? MoveCount.alias(Object.assign({}, v[1]), v[2]) : v[1], cnt = {}; (v[2] || []).forEach(function (r) { var m = v[0][r.exercise] || (window.MoveCount && MoveCount.base ? v[0][MoveCount.base(r.exercise)] : null); if (m && m.key === lift) cnt[r.exercise] = (cnt[r.exercise] || 0) + 1; });
      var best = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; })[0]; return (NAMES[lift] = best ? (al[best] || best) : lift);
    }).catch(function () { return lift; });
  }

  /* the engine's own change for this lift and period (what the Lifts bars show), and why it has none when it has none */
  function eng(win, lift) {
    var a = all(), g = a && a.goals && a.goals[0], w = g && g.mus_win && g.mus_win[win], r = w && (w.lifts || []).filter(function (x) { return x.lift === lift; })[0];
    return r ? { v: r.v == null ? null : +r.v, why: r.why || '' } : null;
  }

  var host = null, args = null;
  /* Dec 18 (owner: "the one at the top has an old look... the three at the bottom have the new look... a rail so that when you scroll down it stays at the top"): one period rail for every page.
     Each period shows its own change in green (amber when down), the picked one is outlined, and it sticks to the top while the page scrolls. */
  function rail(wins, per, cur, pick) {
    var tabs = el('div', 'lp-tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Period'); tabs.style.gridTemplateColumns = 'repeat(' + wins.length + ',minmax(0,1fr))';
    wins.forEach(function (w) { var v = per[w[0]], b = el('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(w[0] === cur)); b.onclick = function () { pick(w[0]); };
      var pv = el('b', '', v == null ? 'n/a' : (v > 0 ? '+' : '') + v.toFixed(1) + '%'); pv.style.color = v == null ? 'var(--muted)' : v < 0 ? 'var(--warn)' : 'var(--green)'; b.appendChild(pv); b.appendChild(el('span', '', w[1])); tabs.appendChild(b); });
    return tabs;
  }
  /* a lift's change in one period: the engine's own number when it scored the lift, else the plotted ratio; null when the lift is left out of that period */
  function liftPer(L, S, win, lift) {
    var m = L && L.series && S.s[win] ? model(L.series, S.s[win], S.end || L.series[L.series.length - 1][0], L.band42) : null; if (!m || m.thin) return null;
    var en = eng(win, lift); if (en) return en.v; return (m.last.v / m.anchor.v - 1) * 100;
  }
  /* Dec 19 (owner: the top navigation "takes up a bunch of room"): Back rides in a bottom dock like the logger's, not in a row above the title */
  function backBar(label) { var d = el('div', 'lp-dock'), b = el('button', 'back', label); b.type = 'button'; b.onclick = close; d.appendChild(b); host.appendChild(d); }
  function render() {
    if (args && args.session) return renderSession();
    if (args && (args.muscle || args.mpattern)) return renderMuscle();
    host.textContent = ''; var a = all(), L = a && (a.lifts || []).filter(function (x) { return x.lift === args.lift; })[0], S = starts();
    backBar('‹ Lifts');
    var nm0 = args.display || args.lname || args.lift, np = nameParts(nm0), hd = el('div'); hd.appendChild(el('h1', '', np[0])); if (np[1]) hd.appendChild(el('div', 'sub', np[1])); var pl = el('div', 'pl');
    var stx = args.focus ? args.focus.label : args.status; if (stx) pl.appendChild(el('span', stx === 'On track' || stx === 'Rising' ? 'ok' : /Stalled|Cold|Overdue|Behind/.test(stx) ? 'hold' : '', stx));
    if (args.pattern && args.pattern !== 'Accessory') pl.appendChild(el('span', '', args.pattern + ' pattern')); hd.appendChild(pl); host.appendChild(hd);
    if (args.focus) { var fx = el('div', 'lp-fx'); fx.setAttribute('data-focus', args.focus.chip); var fh = el('div', 'fh'); fh.appendChild(el('span', 'k', 'Why it\u2019s here')); fx.appendChild(fh); if (args.focus.why) fx.appendChild(el('p', '', args.focus.why));
      if (args.focus.target) { var ft = el('div', 'ft'); ft.appendChild(el('span', 'k', /^Beat /.test(args.focus.target) ? 'Next target' : 'Where it stands')); ft.appendChild(el('b', '', args.focus.target.replace(/^Beat /, ''))); fx.appendChild(ft); } host.appendChild(fx); }
    var phOk = args.phaseOk != null ? args.phaseOk && !!S.s.phase : S.phaseOk, wins = WINS.filter(function (w) { return w[0] !== 'phase' || phOk; });
    if (!wins.some(function (w) { return w[0] === args.win; })) args.win = '6w';
    var perL = {}; wins.forEach(function (w) { perL[w[0]] = liftPer(L, S, w[0], args.lift); }); host.appendChild(rail(wins, perL, args.win, function (k) { args.win = k; render(); }));
    var m = L && L.series && S.s[args.win] ? model(L.series, S.s[args.win], S.end || L.series[L.series.length - 1][0], L.band42) : null;
    var en = eng(args.win, args.lift);
    /* Dec 12: a lift the engine leaves out of this period (back after a break, settling, a held jump) still shows its sessions; only the change is marked not counted */
    var exc = m && !m.thin && en && en.v == null ? (en.why || 'not scored yet') : null;
    if (!m || m.thin) {
      var th = el('div', 'lp-thin', m && m.why ? 'Not counted in this period (' + m.why.replace(': ', '; ') + '). Pick another period to see this lift.' : L ? 'Not enough sessions in this period yet. Pick a longer period, or log this lift once more.' : 'This lift counts from its fifth session. Its chart, estimated max and best set fill in here then.'); th.setAttribute('data-thin', L ? 'period' : 'new'); host.appendChild(th);
      if (!L) { var lk = args.lift; logged(lk).then(function (n) { if (n == null || !args || args.lift !== lk || !th.parentNode) return; th.textContent = (n >= 5 ? 'Logged in ' + n + ' sessions. It joins once the engine scores it.' : 'Logged in ' + n + ' of 5 sessions. This lift counts from its fifth session.') + ' Its chart, estimated max and best set fill in here then.'; }); }
      ghost(['Sessions', 'New bests', 'Per week'], true);
    } else {
      var ratio = (m.last.v / m.anchor.v - 1) * 100, off = en && en.v != null && Math.abs(en.v - ratio) > 1, pc = en && en.v != null ? en.v : ratio, pw = periodWords(args.win, m);
      if (exc) { var xn = el('div', 'lp-thin', 'Change not counted toward your Index ' + pw.page + ' (' + exc.replace(': ', '; ') + '). Your sessions are below.'); xn.setAttribute('data-excluded', '1'); host.appendChild(xn); }
      var cd = el('div', 'lp-card lp-hero');
      if (!exc) { var clearL = L && L.band42 > 0 && Math.abs(pc) > L.band42, h = el('div', 'lp-h lp-h2'), pe = el('span', 'lp-pct lp-pct2' + (pc < 0 ? ' neg' : ''), (pc > 0 ? '+' : '') + pc.toFixed(1) + '%'); h.appendChild(pe); h.appendChild(el('span', 'lp-per', pw.page));
        if (L && L.band42 > 0) h.appendChild(el('span', 'lp-chip ' + (clearL ? (pc > 0 ? 'up' : 'dn') : 'flat'), clearL ? (pc > 0 ? '\u25b2 Gaining' : '\u25bc Slipping') : '\u25cf Holding steady')); cd.appendChild(h); }   /* Dec 18 (owner: lift pages "still have the old design"): same hero as the movement page, white number in the chart card, color on a chip */
      var em = el('div', 'lp-em'); if (off) em.textContent = 'A setup or rep-range change moved this lift\'s raw estimate; only the counted change is shown.'; else { em.appendChild(document.createTextNode('Estimated max ')); em.appendChild(el('b', '', num(wv(m.anchor.v)) + ' → ' + num(wv(m.last.v)) + ' ' + UL())); } cd.appendChild(em);
      if (args.focus && args.focus.chip === 'stalled') { var lp0 = m.lastPr; if (L && L.stall && L.stall.since) { var sr = (L.series || []).filter(function (r) { return r[0] === L.stall.since && r[2] != null; })[0]; if (sr) lp0 = { d: sr[0], v: sr[2] }; }   /* the engine's own stall date, so the card and the chart agree */ if (!lp0 || lp0.d < m.cp[0].d) m.shade = { from: m.cp[0].d, label: lp0 ? 'No new best since ' + lab(lp0.d, lp0.d.slice(0, 4) !== m.last.d.slice(0, 4)) : 'No new best yet' }; else if (lp0.d < m.last.d) m.shade = { from: lp0.d, label: 'No new best since ' + lab(lp0.d) }; if (m.shade) { var pk = lp0 ? lp0.v : Math.max.apply(null, m.cp.map(function (p) { return p.v; }).concat((L.series || []).filter(function (r) { return r[2] != null && r[0] < m.cp[0].d; }).map(function (r) { return r[2]; }))), bb = L && L.band42 > 0 ? L.band42 : null; if (bb != null && isFinite(pk)) m.shade.bar = pk * (1 + bb / 100); } }   /* the line a new best must clear: the old best plus the lift's noise band (CONS-01) */
      if (args.focus && args.focus.chip === 'cold' && args.focus.off) { var td = new Date(pd(m.last.d) + args.focus.off * 864e5).toISOString().slice(0, 10); if (td > m.last.d) { m.gapTo = td; m.shade = { from: m.last.d, label: 'Not trained · ' + args.focus.off + ' days' }; } }
      cd.appendChild(chart(m)); var lg = el('div', 'lp-leg');
      [['', 'Estimated max'], ['d', 'A session'], ['r', 'New best']].forEach(function (x) { var s = el('span'), i = el('i'); i.style.cssText = x[0] === '' ? 'width:16px;height:3px;border-radius:2px;background:#e0662f;display:inline-block' : x[0] === 'd' ? 'width:7px;height:7px;border-radius:9px;background:#8e9095;display:inline-block' : 'width:8px;height:8px;border-radius:9px;box-shadow:inset 0 0 0 2px #3fae7a;display:inline-block'; s.appendChild(i); s.appendChild(document.createTextNode(x[1])); lg.appendChild(s); }); cd.appendChild(lg); host.appendChild(cd);
      host.appendChild(el('div', 'lp-meta', m.inside.length + ' session' + (m.inside.length === 1 ? '' : 's') + ' counted \u00b7 last trained ' + lab(m.last.d)));
      var st = el('div', 'lp-st'); [[m.inside.length, 'Sessions counted', ''], [m.prs.length, 'New bests', 'color:var(--green)'], [m.perWk.toFixed(1), 'Sessions a week', '']].forEach(function (x) { var d = el('div'), b = el('b', '', String(x[0])); if (x[2]) b.style.cssText = x[2]; d.appendChild(b); d.appendChild(el('span', '', x[1])); st.appendChild(d); }); host.appendChild(st);
      if (m.best) { var bs = el('div', 'lp-bs'), k = el('div', 'k'); k.appendChild(el('span', '', 'Best set')); k.appendChild(el('i', '', lab(m.best.d))); bs.appendChild(k); var each = !!args.each; bs.appendChild(el('b', '', (window.SPU ? SPU.num(each ? m.best.w / 2 : m.best.w) : num(each ? m.best.w / 2 : m.best.w)) + (each ? ' ea' : '') + ' × ' + m.best.r)); host.appendChild(bs); }
      if (args.focus && L && L.series) { var ss = L.series.filter(function (r) { return r[5]; }).slice(-6).reverse(), all0 = model(L.series, L.series[0][0], L.series[L.series.length - 1][0], L.band42), prD = {}; if (all0 && all0.cp) all0.cp.forEach(function (p) { if (p.pr) prD[p.d] = 1; });
        if (ss.length) { var rs = el('div', 'lp-rs'); rs.setAttribute('data-recent', '1'); rs.appendChild(el('div', 'k', 'Recent sessions')); var each = !!args.each; ss.forEach(function (r) { var row = el('div', 'r'); row.appendChild(el('span', 'd', lab(r[0]))); row.appendChild(el('span', 's', r[3] != null && r[4] != null ? (window.SPU ? SPU.num(each ? r[3] / 2 : r[3]) : num(each ? r[3] / 2 : r[3])) + (each ? ' ea' : '') + ' \u00d7 ' + rd(r[4]) : '')); row.appendChild(el('span', 'v' + (prD[r[0]] ? ' pr' : ''), r[2] != null ? (+r[2]).toFixed(1) + (prD[r[0]] ? ' \u2605' : '') : '')); rs.appendChild(row); }); rs.appendChild(el('div', 'ft', 'Estimated max on the right. \u2605 a new best.')); host.appendChild(rs); } }
    }
    if ((args.details && args.details.length) || args.why || args.canPause) {
      var dt = el('details'), sm = el('summary', '', 'Details'); dt.appendChild(sm);
      if (args.why) dt.appendChild(el('p', 'lp-why', args.why));
      var dl = el('dl', 'kv'); (args.details || []).forEach(function (x) { dl.appendChild(el('dt', '', x[0])); dl.appendChild(el('dd', x[2] === 'up' ? 'up' : x[2] === 'down' ? 'dn' : '', x[1])); }); dt.appendChild(dl);
      if (window.setPause && args.canPause) { var pz = el('div', 'lp-pz'); if (args.status === 'Paused') { var rb = el('button', '', 'Resume this lift'); rb.type = 'button'; rb.onclick = function () { close(); window.setPause(args.lift, false); }; pz.appendChild(rb); } else { pz.appendChild(el('span', '', 'Pause it:')); ['Injury', 'Equipment', 'Program change', 'Other'].forEach(function (t) { var b = el('button', '', t); b.type = 'button'; b.onclick = function () { close(); window.setPause(args.lift, true, t === 'Other' ? '' : t.toLowerCase()); }; pz.appendChild(b); }); } dt.appendChild(pz); }
      host.appendChild(dt);
    }
  }

  /* Dec 20 (owner: "smooth and shift", not a page flip; then "underwhelming ... a little more organic"): opening a movement from the dashboard grows the page out of the
     tapped cell's own outline. The dashboard is held where it is, the page sits in place under it, and a clip that starts as the cell's 132-point outline (dash/mvshape.js)
     stretches point for point to the screen's edges while the cell's dark body and rim give way to the page. Back runs the same morph in reverse into the cell. No pause, no
     blank screen; about 0.45 s. Without the outline (other entry points) the page fades in; reduced motion is instant. */
  var morphing = false;
  function reduced() { try { return !!(matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
  function soft() { if (!host) return; host.classList.remove('lp-in'); void host.offsetWidth; host.classList.add('lp-in'); }
  function pageBg() { try { return getComputedStyle(document.body).backgroundColor || 'rgb(15,16,17)'; } catch (e) { return 'rgb(15,16,17)'; } }
  function rgb(c) { var m = String(c).match(/[\d.]+/g) || [15, 16, 17]; return [+m[0], +m[1], +m[2]]; }
  function mixC(a, b, t) { return 'rgb(' + [0, 1, 2].map(function (i) { return Math.round(a[i] + (b[i] - a[i]) * t); }).join(',') + ')'; }
  function sstep(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function easeIO(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  /* each outline point slides out along its own direction from the cell's centre to the edge of a frame a little past the screen, so the blob swells into the screen and no corner is cut */
  function edgePts(pts) { var cx = 0, cy = 0; pts.forEach(function (p) { cx += p[0]; cy += p[1]; }); cx /= pts.length; cy /= pts.length; var P = 60, L = -P, T = -P, R = innerWidth + P, B = innerHeight + P;
    return pts.map(function (p) { var dx = p[0] - cx, dy = p[1] - cy, t = Infinity; if (!dx && !dy) return [cx, T]; if (dx > 0) t = Math.min(t, (R - cx) / dx); if (dx < 0) t = Math.min(t, (L - cx) / dx); if (dy > 0) t = Math.min(t, (B - cy) / dy); if (dy < 0) t = Math.min(t, (T - cy) / dy); return [cx + dx * t, cy + dy * t]; }); }
  function blend(A, B, e) { return A.map(function (p, i) { return [p[0] + (B[i][0] - p[0]) * e, p[1] + (B[i][1] - p[1]) * e]; }); }
  function poly(pts, ox, oy) { return 'polygon(' + pts.map(function (p) { return (p[0] - ox).toFixed(1) + 'px ' + (p[1] - oy).toFixed(1) + 'px'; }).join(',') + ')'; }
  function rimSvg(color) { var NS = 'http://www.w3.org/2000/svg', v = document.createElementNS(NS, 'svg'), pa = document.createElementNS(NS, 'path'); v.setAttribute('data-lp-morph', '1'); v.setAttribute('aria-hidden', 'true');
    v.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:1001;pointer-events:none;overflow:visible'; pa.setAttribute('fill', 'none'); pa.setAttribute('stroke', color || '#9b8fd6'); pa.setAttribute('stroke-width', '4.5'); pa.setAttribute('stroke-linejoin', 'round'); v.appendChild(pa); document.body.appendChild(v); return { v: v, p: pa }; }
  function dPath(pts) { return 'M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L') + 'Z'; }
  /* run f(x) for x 0..1 on animation frames; a timer finishes it if the browser stops painting (a hidden tab) */
  function tween(ms, f, done) { var t0 = null, fin = false, end = function () { if (fin) return; fin = true; f(1); done(); };
    var st = function (now) { if (fin) return; if (t0 == null) t0 = now; var x = Math.min(1, (now - t0) / ms); if (x >= 1) return end(); f(x); requestAnimationFrame(st); }; requestAnimationFrame(st); setTimeout(end, ms + 400); return { stop: function () { fin = true; } }; }
  /* a morph still running when the person moves on (Back mid-open, a tap mid-close) is cut short to its end state first, so its own ending never undoes the new move */
  var cut = null; function cutShort() { if (cut) { var c = cut; cut = null; c(); } }
  var BODY = [29, 30, 34];   /* the cell's dark body (#1d1e22), what the page starts out as */
  function morphOpen(from, commit) {
    cutShort();
    var lift = document.getElementById('s-lift'), res = document.getElementById('s-res');
    if (morphing || reduced() || !from || !from.pts || from.pts.length < 12 || !lift || !res || res.hidden) { commit(); show('s-lift'); scrollTo(0, 0); soft(); return; }
    morphing = true; var bg = rgb(pageBg()), rr = res.getBoundingClientRect(), resStyle = res.getAttribute('style');
    commit();   /* the page is drawn now, under the dashboard, so it is there inside the cell from the first frame */
    res.style.cssText = (resStyle || '') + ';position:fixed;left:' + rr.left + 'px;top:' + rr.top + 'px;width:' + rr.width + 'px;height:' + rr.height + 'px;margin:0;z-index:0';   /* the dashboard holds still while the page takes the flow */
    lift.hidden = false; scrollTo(0, 0); var lr = lift.getBoundingClientRect(), A = from.pts, Bp = edgePts(A), rim = rimSvg(from.color);
    lift.style.cssText = 'position:relative;z-index:1000;min-height:' + Math.max(0, innerHeight - lr.top) + 'px;background:' + mixC(BODY, bg, 0);
    var frame = function (x) { var e = easeIO(x), q = blend(A, Bp, e); lift.style.clipPath = poly(q, lr.left, lr.top); lift.style.background = mixC(BODY, bg, sstep(.25, .9, x)); host.style.opacity = String(sstep(.18, .8, x)); rim.p.setAttribute('d', dPath(q)); rim.v.style.opacity = String(1 - sstep(.15, .75, x)); };
    frame(0);
    var fin = function () { cut = null; lift.style.cssText = ''; host.style.opacity = ''; rim.v.remove(); if (resStyle == null) res.removeAttribute('style'); else res.setAttribute('style', resStyle); show('s-lift'); scrollTo(0, 0); morphing = false; };
    var tw = tween(460, frame, fin); cut = function () { tw.stop(); fin(); };
  }
  function morphClose(go, pattern, color, settle) {
    var lift = document.getElementById('s-lift'), res = document.getElementById('s-res');
    if (morphing || reduced() || !lift || !res || lift.hidden) { go(); return; }
    morphing = true; var bg = rgb(pageBg()), lr = lift.getBoundingClientRect();
    lift.style.cssText = 'position:fixed;left:' + lr.left + 'px;top:' + lr.top + 'px;width:' + lr.width + 'px;height:' + Math.max(lr.height, innerHeight - lr.top) + 'px;margin:0;z-index:1000;background:' + mixC(BODY, bg, 1) + ';clip-path:inset(0)';   /* the page holds still on top */
    show('s-res'); lift.hidden = false; settle();   /* the dashboard comes back in full (header, banners, scroll) under the page before anything moves */
    var over = false, rim = null, tw = null, done = function () { if (over) return; over = true; cut = null; if (tw) tw.stop(); if (rim) rim.v.remove(); lift.hidden = true; lift.style.cssText = ''; host.style.opacity = ''; morphing = false; try { window.dispatchEvent(new Event('resize')); } catch (e) {} };
    cut = done;
    requestAnimationFrame(function () { requestAnimationFrame(function () { if (over) return;
      var to = null; try { var w = document.getElementById('dash-f').contentWindow; to = w && w.__mvFrom ? w.__mvFrom(pattern) : null; } catch (e) {}
      if (!to || !to.pts || to.pts.length < 12) { tw = tween(200, function (x) { lift.style.opacity = String(1 - x); }, done); return; }
      var A = to.pts, Bp = edgePts(A); rim = rimSvg(to.color || color);
      var frame = function (x) { var y = 1 - x, e = easeIO(y), q = blend(A, Bp, e); lift.style.clipPath = poly(q, lr.left, lr.top); lift.style.background = mixC(BODY, bg, sstep(.25, .9, y)); host.style.opacity = String(sstep(.3, .85, y)); rim.p.setAttribute('d', dPath(q)); rim.v.style.opacity = String((1 - sstep(.3, .8, y)) * sstep(0, .22, y)); lift.style.opacity = String(sstep(0, .22, y)); };
      frame(0); tw = tween(420, frame, done); }); });
  }

  function close() {
    cutShort();
    var mf = ST0.mvFrom; ST0.mvFrom = null;
    var go = function () { show('s-res'); var y = ST0.scroll || 0, dy = ST0.dashY || 0; requestAnimationFrame(function () { scrollTo(0, y); try { var w = document.getElementById('dash-f').contentWindow; if (dy) w.scrollTo(0, dy); } catch (e) {} try { window.dispatchEvent(new Event('resize')); } catch (e) {} }); };
    var settle = function () { scrollTo(0, ST0.scroll || 0); try { var w = document.getElementById('dash-f').contentWindow; if (ST0.dashY) w.scrollTo(0, ST0.dashY); } catch (e) {} };
    if (mf) morphClose(go, mf.pattern, mf.color, settle); else go();
  }

  function open(a) {
    cutShort();
    if (!host) { var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); host = document.getElementById('lp-body'); }
    if (window.spUse) spUse('lift-page'); args = a; args.openWin = a.win; args.win = a.win || '6w'; args.display = NAMES[a.lift] || null; ST0.scroll = window.scrollY; ST0.mvFrom = null; render(); show('s-lift'); soft();
    resolveName(a.lift).then(function (n) { if (args && args.lift === a.lift && n !== args.lift) { args.display = n; render(); } });
  }
  /* true when this lift has enough history for the page (accessories and brand-new lifts keep the old drop-down) */
  /* Nov 22 (owner): every page renders whatever the data, so a known lift, muscle or movement always opens its own page (greyed until it fills) */
  function can(lift) { return !!lift; }

  /* ---- Strength by muscle: the same page, one muscle. The history is the engine's own (it ends on the bar's number). ---- */
  function mrow(win, muscle, isP) { var a = all(), g = a && a.goals && a.goals[0], w = g && g.mus_win && g.mus_win[win]; return w ? { w: w, r: isP ? (w.patterns || []).filter(function (x) { return x.pattern === muscle; })[0] : (w.rows || []).filter(function (x) { return x.muscle === muscle; })[0] } : null; }
  function parseLifts(str) { return String(str || '').split(', ').map(function (t) { var i = t.lastIndexOf(' '); return [t.slice(0, i), Number(t.slice(i + 1))]; }).filter(function (x) { return x[0] && x[1] >= 0.5; }); }
  /* Dec 20 (owner: "pause on whatever date and phase it is ... click one of the movement tiles and see all of the exercises that are ranked within that date"; then "reconsider
     the tabs themselves so that you don't have to have two different user experiences"): one movement page. Its periods count back from an end date: today, or the day
     held on the Progress graph. Read from the engine's lift_steps and pattern_level, the same sums as today's numbers (tests/engine_audit_check.py holds them together). */
  function dAdd(d, n) { return new Date(pd(d) + n * 864e5).toISOString().slice(0, 10); }
  var IDLE = 'not trained in this window';   /* the engine's reason for a lift with no session in the period (_why_none, tools/build_data.py); tests/movement_page_test.js holds the two together */
  function mrowAt(win, p, day) {
    var a = all(), g = a && a.goals && a.goals[0], v = g && g.v3, LS = v && v.lift_steps, PL = v && v.pattern_level && v.pattern_level[p], MW = g && g.mus_win; if (!LS || !PL || !PL.length || !MW || !MW.all) return null;
    var a0; if (win === '6w') a0 = dAdd(day, -42); else if (win === 'all') a0 = dAdd(MW.all.start, -1);
    else { var sg = ((a && a.segments) || []).filter(function (x) { return x.start <= day && day <= x.end; })[0]; if (!sg) return null; a0 = dAdd(sg.start > MW.all.start ? sg.start : MW.all.start, -1); }
    if (a0 >= day) return null;
    var at = function (d) { var y = PL[0][1]; PL.forEach(function (q) { if (q[0] <= d) y = q[1]; }); return y; }, l0 = at(a0), l1 = at(day); if (!l0) return null;
    var ser = [[dAdd(a0, 1), 0]]; PL.forEach(function (q) { if (q[0] > a0 && q[0] <= day) ser.push([q[0], Math.round((q[1] / l0 - 1) * 1000) / 10]); });
    var b6 = (MW['6w'].patterns || []).filter(function (x) { return x.pattern === p; })[0], days = (pd(day) - pd(a0)) / 864e5, band = b6 && b6.band != null ? Math.round(b6.band * (days <= 42 ? 1 : 1.2) * 10) / 10 : null;
    var LV = (a && a.level_daily) || [], lv = function (d) { var y = null; LV.forEach(function (q) { if (q.day <= d) y = q.level; }); return y; }, r0 = lv(a0) || (LV[0] && LV[0].level), r1 = lv(day);
    var lifts = Object.keys(LS).map(function (k) { var xs = LS[k].filter(function (q) { return q[0] > a0 && q[0] <= day; }); return { lift: k, v: xs.length ? Math.round((Math.exp(xs.reduce(function (t, q) { return t + q[1]; }, 0)) - 1) * 1000) / 10 : null, why: xs.length ? null : 'No counted change in these weeks' }; });
    return { w: { start: dAdd(a0, 1), ref: r0 && r1 ? Math.round((r1 / r0 - 1) * 1000) / 10 : null, lifts: lifts }, r: { pattern: p, v: Math.round((l1 / l0 - 1) * 1000) / 10, band: band, series: ser.length > 1 ? ser : null } };
  }
  function renderMuscle() {
    host.textContent = ''; var S = starts(), isP = !!args.mpattern, muscle = args.mpattern || args.muscle, nm2 = isP ? muscle + ' movement' : muscle + ' strength';
    backBar('‹ ' + (isP ? 'Progress' : 'Lifts'));
    var hd = el('div'); hd.appendChild(el('h1', '', muscle)); hd.appendChild(el('div', 'sub', isP ? 'Strength by movement' : 'Strength by muscle')); host.appendChild(hd);
    var asof = isP && args.asof ? args.asof : null, MR = function (w) { return asof ? mrowAt(w, muscle, asof) : mrow(w, muscle, isP); };
    if (isP) { var yr0 = asof && asof.slice(0, 4) !== new Date().toISOString().slice(0, 4), bar = el('div', 'lp-asof' + (asof ? ' past' : '')); bar.setAttribute('data-lp-asof', asof || 'today'); var dl = el('span', 'd'); dl.appendChild(el('i'));
      dl.appendChild(document.createTextNode(asof ? 'Up to ' + lab(asof, yr0) + (args.asofPh ? ' \u00b7 ' + args.asofPh : '') : 'Up to today')); if (asof && args.asofC) bar.style.color = args.asofC; bar.appendChild(dl);
      if (asof) { var tb = el('button', 'now', 'Today'); tb.type = 'button'; tb.setAttribute('data-lp-today', ''); tb.onclick = function () { args.asof = null; renderMuscle(); scrollTo(0, 0); }; bar.appendChild(tb); } host.appendChild(bar); }
    var phOk = args.phaseOk != null ? args.phaseOk && !!S.s.phase : S.phaseOk, wins = WINS.filter(function (w) { return w[0] !== 'phase' || phOk; });
    if (!wins.some(function (w) { return w[0] === args.win; })) args.win = '6w';
    if (asof) wins = wins.map(function (w) { return w[0] === 'phase' ? [w[0], 'That phase'] : w; });
    var perM = {}; wins.forEach(function (w) { var Y = MR(w[0]), y = Y && Y.r; perM[w[0]] = y && y.v != null ? +y.v : null; }); host.appendChild(rail(wins, perM, args.win, function (k) { args.win = k; renderMuscle(); }));
    var X = MR(args.win), r = X && X.r, ser = r && r.series;
    if (!r || r.v == null || !ser || ser.length < 2) {
      var ga0 = all(), vp0 = isP && ga0 && ga0.goals && ga0.goals[0] && ga0.goals[0].v3 ? (ga0.goals[0].v3.patterns || []).filter(function (x) { return x.pattern === muscle; })[0] : null, out = vp0 && vp0.available === false;
      var th2 = el('div', 'lp-thin', out ? muscle + ' joins your Index when one of its lifts has five sessions' + (vp0.best_n ? ' (the closest has ' + Math.min(5, vp0.best_n) + ')' : '') + '. Its chart and numbers fill in here then.' : asof && !(ga0 && ga0.goals && ga0.goals[0] && ga0.goals[0].v3 && ga0.goals[0].v3.lift_steps) ? 'Past dates are still being worked out on this phone. Give it a minute, then open this again.' : 'Not enough counted sessions for this ' + (isP ? 'movement' : 'muscle') + ' in this period yet. Pick a longer period.'); th2.setAttribute('data-thin', out ? 'new' : 'period'); host.appendChild(th2);
      ghost(['Lifts counting', 'Overall strength', 'Vs overall'], false); return; }
    var pc = +r.v, cp = ser.map(function (x) { return { d: x[0], v: +x[1] }; }), last = cp[cp.length - 1], m = { cp: cp, anchor: cp[0], last: last, prs: [] };
    var yr = cp[0].d.slice(0, 4) !== last.d.slice(0, 4), since = lab(X.w.start, yr), pw = asof && args.win === '6w' ? { page: 'in 6 weeks', card: 'the 6 weeks to ' + lab(asof), text: 'in the 6 weeks to ' + lab(asof) } : asof && args.win === 'phase' ? { page: 'that phase', card: 'that phase', text: 'in that phase' } : args.win === '6w' ? { page: 'in 6 weeks', card: 'last 6 weeks', text: 'in the last 6 weeks' } : args.win === 'phase' ? { page: 'this phase', card: 'this phase', text: 'this phase' } : { page: 'since ' + since, card: 'since ' + since, text: 'since ' + since };
    var clear = r.band != null && Math.abs(pc) > +r.band, single = r.ev === 'single' || r.ev === 'partial';
    var cd = el('div', 'lp-card lp-hero'), h = el('div', 'lp-h lp-h2'), pe = el('span', 'lp-pct lp-pct2' + (pc < 0 ? ' neg' : ''), (pc > 0 ? '+' : '') + pc.toFixed(1) + '%'); h.appendChild(pe); h.appendChild(el('span', 'lp-per', pw.page)); var tr = el('span', 'lp-chip ' + (clear ? (pc > 0 ? 'up' : 'dn') : 'flat'), clear ? (pc > 0 ? '\u25b2 Gaining' : '\u25bc Slipping') : '\u25cf Holding steady'); h.appendChild(tr); cd.appendChild(h);   /* Dec 18 (owner: the big green number "feels external" to the design): the number is white type inside the chart card, color lives on a small chip */
    var em = el('div', 'lp-em'); em.textContent = (clear ? (pc > 0 ? 'A clear gain' : 'A clear dip') + ', past the normal session-to-session swing' : 'Inside the normal session-to-session swing, too small to call either way') + (r.band != null ? ' (\u00b1' + (+r.band).toFixed(1) + '%)' : '') + (single && !isP ? '. Only one lift works it directly.' : '.'); if (isP && args.win === '6w') { var ga = all(), gv = ga && ga.goals && ga.goals[0] && ga.goals[0].v3, vp = gv && (gv.patterns || []).filter(function (x) { return x.pattern === muscle; })[0]; if (asof) { var hr = ((gv && gv.pattern_days) || []).filter(function (x) { return x.day === asof; })[0]; vp = hr && hr.pace && hr.pace[muscle] != null ? { pace42: hr.pace[muscle] } : null; } if (vp && vp.pace42 != null) em.textContent += ' Weekly pace ' + sg2(vp.pace42) + ' a week, the number on its Progress tile.'; } cd.appendChild(em);
    cd.appendChild(chart(m, { aria: nm2 + ', ' + (pc > 0 ? '+' : '') + pc.toFixed(1) + ' percent, ' + lab(cp[0].d) + ' to ' + lab(last.d) })); var lg = el('div', 'lp-leg');
    [['', 'Strength change'], ['d', 'A session that counted']].forEach(function (x) { var sp = el('span'), i = el('i'); i.style.cssText = x[0] === '' ? 'width:16px;height:3px;border-radius:2px;background:#e0662f;display:inline-block' : 'width:7px;height:7px;border-radius:9px;background:#8e9095;display:inline-block'; sp.appendChild(i); sp.appendChild(document.createTextNode(' ' + x[1])); lg.appendChild(sp); }); cd.appendChild(lg); host.appendChild(cd);
    /* Dec 18 (owner: "one-dimensional ... a bit depressing ... a lift counter, I don't know what it's counting"): the tiles say what they count, a lift trained this period with no change says why (instead of the page reading 0 lifts), and the same movement across all three periods sits under the chart.
       Dec 20 (owner: "having all of these dormant exercises is confusing ... they weren't exercised at all, so why would we show them in this period?"): a lift not trained in the period is left off the list and out of the tile's "of N"; a longer period brings it back. */
    var A0 = all(), AL = (A0 && A0.lifts) || [], wl = {}; (X.w.lifts || []).forEach(function (x) { wl[x.lift] = x; });
    var ls = isP ? AL.filter(function (y) { return y.pattern === muscle; }).map(function (y) { return [y.lift, 1]; }) : parseLifts(r.lifts), ref = X.w.ref, gap = ref != null ? pc - ref : null, bnd = +r.band || 0;
    var byL = {}; AL.forEach(function (y) { byL[y.lift] = y; });
    var d0 = X.w.start, d1 = asof || S.end || last.d;
    if (isP) ls = ls.filter(function (x) { var w1 = wl[x[0]], Ly = byL[x[0]]; if (w1 && w1.v != null) return true; return asof ? ((Ly && Ly.series) || []).some(function (q) { return q[0] >= d0 && q[0] <= asof; }) : !(w1 && w1.why === IDLE); });   /* today: the engine says which lifts had no session in the period; a held day has no such reason, so it reads the lift's own sessions (which also drops a lift first trained after that day) */
    ls.sort(function (a, b) { var va = wl[a[0]] && wl[a[0]].v, vb = wl[b[0]] && wl[b[0]].v; return (vb == null ? -1e9 : vb) - (va == null ? -1e9 : va); });
    var cnt = ls.filter(function (x) { return wl[x[0]] && wl[x[0]].v != null; });
    var days = {}, lastD = ''; ls.forEach(function (x) { var Ly = byL[x[0]]; ((Ly && Ly.series) || []).forEach(function (q) { if (!q[5]) return; if (q[0] >= d0 && q[0] <= d1) days[q[0]] = 1; if (q[0] > lastD && q[0] <= d1) lastD = q[0]; }); });
    var nd = Object.keys(days).length; if (nd) host.appendChild(el('div', 'lp-meta', nd + ' session' + (nd === 1 ? '' : 's') + ' counted' + (lastD ? ' \u00b7 last trained ' + lab(lastD) : '')));
    var st = el('div', 'lp-st'); [[cnt.length + (ls.length > cnt.length ? ' of ' + ls.length : ''), 'Lifts counting', ''], [ref == null ? '' : (ref > 0 ? '+' : '') + (+ref).toFixed(1) + '%', 'Overall strength', ''], [gap == null ? '' : (gap > 0 ? '+' : '') + gap.toFixed(1), 'Vs overall', gap != null && gap < -bnd ? 'color:var(--warn)' : gap != null && gap > bnd ? 'color:var(--green)' : '']].forEach(function (x) { var d = el('div'), b = el('b', '', String(x[0])); if (x[2]) b.style.cssText = x[2]; if (x[1] === 'Vs overall' && x[0] !== '') { var u = el('em', '', ' pts'); u.style.cssText = 'font:400 13px var(--sans);font-style:normal;color:var(--muted)'; b.appendChild(u); } d.appendChild(b); d.appendChild(el('span', '', x[1])); st.appendChild(d); }); host.appendChild(st);
    if (gap != null) { var low = cnt.filter(function (x) { return wl[x[0]].v < 0; }).slice(-1)[0], top = cnt[0], gt = Math.abs(gap) <= bnd ? muscle + ' is moving with your overall strength ' + pw.text + '.' : gap > 0 ? muscle + ' is out in front of your overall strength by ' + gap.toFixed(1) + ' points ' + pw.text + (top ? ', led by ' + LNk(top[0]) + '.' : '.') : muscle + ' is trailing your overall strength by ' + Math.abs(gap).toFixed(1) + ' points ' + pw.text + (low ? '. ' + LNk(low[0]) + ' is the one holding it back (' + wl[low[0]].v.toFixed(1) + '%).' : '.'); host.appendChild(el('div', 'lp-note', gt)); }
    if (ls.length) {
      /* Dec 20 (owner: "the order of the exercises that impact the given percentage on the given date are then reflected once you click on the tile"): on a movement page the
         ranked lifts lead, right under the periods, numbered, and the header names the weeks they are ranked over (to today or to the held day). Today's status words
         (Rebuilding, Retired) stay off a past day: they describe now, not then. */
      var box = el('div', 'lp-bs' + (isP ? ' top' : '')), k = el('div', 'k'); k.appendChild(el('span', '', isP ? 'Ranked by change' : 'What moved it')); var kp = el('i', '', isP ? pw.card.replace(/^the /, '') : 'tap a lift'); if (isP) { kp.setAttribute('data-lp-rank', asof || 'today'); if (asof && args.asofC) kp.style.color = args.asofC; } k.appendChild(kp); box.appendChild(k);
      var rk = 0; ls.forEach(function (x) {
        var Ly = byL[x[0]] || {}, w1 = wl[x[0]] || {}, v = w1.v, row = el('button', 'lp-lr'); row.type = 'button'; if (isP && v != null) row.setAttribute('data-rk', String(++rk)); if (isP && v == null) row.className += ' off';   /* a lift with no counted change is one quiet line under the ranked ones: no blank sparkline, no n/a */
        var nmb = el('span', 'nm', LNk(x[0]) + (x[1] < 0.8 ? ' (helps)' : '')), pts = ((Ly.series) || []).filter(function (q) { return q[2] != null && q[0] >= d0 && q[0] <= d1; }), ns = pts.filter(function (q) { return q[5]; }).length;
        nmb.appendChild(el('small', '', v == null ? (w1.why || 'Not counted this period') : ns + ' session' + (ns === 1 ? '' : 's') + ' counted' + (!asof && Ly.status && Ly.status !== 'On track' ? ' \u00b7 ' + Ly.status : ''))); row.appendChild(nmb);
        var sp = el('span', 'sp'); if (v != null && pts.length > 1) { var vs = pts.map(function (q) { return +q[2]; }), mn = Math.min.apply(null, vs), mx = Math.max.apply(null, vs), rg = Math.max(mx - mn, 1e-6), sv = mkS('svg', { viewBox: '0 0 64 24', width: 64, height: 24, 'aria-hidden': 'true' }), t0 = pd(pts[0][0]), t1 = Math.max(pd(pts[pts.length - 1][0]), t0 + 1), PX = function (q) { return (2 + 60 * (pd(q[0]) - t0) / (t1 - t0)).toFixed(1); }, PY = function (q) { return (21 - 18 * (q[2] - mn) / rg).toFixed(1); };
          sv.appendChild(mkS('polyline', { points: pts.map(function (q) { return PX(q) + ',' + PY(q); }).join(' '), fill: 'none', stroke: v < 0 ? '#e9a23b' : '#3fae7a', 'stroke-width': 1.8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })); var lq = pts[pts.length - 1]; sv.appendChild(mkS('circle', { cx: PX(lq), cy: PY(lq), r: 2.4, fill: v < 0 ? '#e9a23b' : '#3fae7a' })); sp.appendChild(sv); }
        row.appendChild(sp);
        var vv = el('b', '', v == null ? 'n/a' : (v > 0 ? '+' : '') + (+v).toFixed(1) + '%'); vv.style.color = v == null ? 'var(--muted)' : v < 0 ? 'var(--warn)' : 'var(--green)'; row.appendChild(vv);
        row.onclick = function () { if (can(x[0])) { var a = all(), L = a && (a.lifts || []).filter(function (y) { return y.lift === x[0]; })[0] || {}; open({ lift: x[0], lname: LNk(x[0]), win: args.win, status: L.status, pattern: L.pattern, each: false, details: [], why: '', canPause: false }); } };
        box.appendChild(row);
      }); if (isP) host.insertBefore(box, cd); else host.appendChild(box);
    }
  }
  function openMuscle(a) {
    cutShort();
    if (!host) { var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); host = document.getElementById('lp-body'); }
    if (window.spUse) spUse(a.pattern ? 'movement-page' : 'muscle-page'); ST0.scroll = window.scrollY; ST0.dashY = 0; try { ST0.dashY = document.getElementById('dash-f').contentWindow.scrollY || 0; } catch (e) {}   /* the dashboard scrolls inside its frame: Back puts it where it was */
    var commit = function () { args = { muscle: a.muscle, mpattern: a.pattern, win: a.win || '6w', phaseOk: a.phaseOk, asof: a.pattern && a.asof ? String(a.asof).slice(0, 10) : null, asofPh: a.asofPh || '', asofC: a.asofC || '' }; renderMuscle(); };   /* draws the page; morphOpen decides how it comes in */
    if (a.from && a.pattern) { ST0.mvFrom = { pattern: a.pattern, color: a.from.color }; morphOpen(a.from, commit); } else { ST0.mvFrom = null; commit(); show('s-lift'); scrollTo(0, 0); soft(); }
  }
  function openMovement(a) { openMuscle({ pattern: a.pattern, win: a.win, phaseOk: a.phaseOk, from: a.from, asof: a.asof, asofPh: a.asofPh, asofC: a.asofC }); }
  function canMovement(p) { return ['Squat', 'Hinge', 'Push', 'Pull'].indexOf(p) >= 0; }
  var MUS19 = ['Quads', 'Upper back', 'Adductors', 'Glutes', 'Lats', 'Biceps', 'Chest', 'Upper traps', 'Front delts', 'Hamstrings', 'Rear delts', 'Forearms', 'Triceps', 'Abs', 'Side delts', 'Lower back', 'Calves', 'Obliques', 'Serratus'];   /* the engine's 19-muscle map */
  function canMuscle(muscle) { var X = mrow('6w', muscle) || {}, Y = mrow('all', muscle) || {}; return MUS19.indexOf(muscle) >= 0 || !!(X.r || Y.r); }

  /* ---- One workout: what it did to the Pace Index, which lifts moved it, which did not count and why. ---- */
  function sessions() { var a = all(), g = a && a.goals && a.goals[0]; return (g && g.sessions) || []; }
  function dayLong(s) { var d = new Date(pd(s)); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()] + ' ' + lab(s); }
  function setTxt(t) { return t ? (+t.wt).toLocaleString('en-US', { maximumFractionDigits: 1 }) + (t.each ? ' ea' : '') + ' × ' + t.reps : ''; }
  function sg2(v) { return (v > 0 ? '+' : '') + (+v).toFixed(2) + '%'; }
  function renderSession() {
    host.textContent = ''; var S = sessions(), i = -1; S.forEach(function (x, j) { if (x.day === args.session) i = j; }); var s = S[i];
    backBar('‹ ' + (args.backLabel || 'Back'));
    if (!s) { host.appendChild(el('div', 'lp-thin', 'That workout is not in your history.')); return; }
    var hd = el('div'); hd.appendChild(el('h1', '', dayLong(s.day))); hd.appendChild(el('div', 'sub', 'Pace Index')); var pl = el('div', 'pl');
    var ga = all(), bd = (ga && ga.goals && ga.goals[0] && ga.goals[0].v3 && ga.goals[0].v3.best_days) || [], rk = 0; bd.forEach(function (x, j) { if (x.day === s.day) rk = j + 1; }); if (rk) pl.appendChild(el('span', 'ok', '#' + rk + ' best day')); hd.appendChild(pl); host.appendChild(hd);
    var before = s.level / (1 + s.gain / 100), cd = el('div', 'lp-card lp-hero'), h = el('div', 'lp-h lp-h2'), up = s.gain > 0.005, dn = s.gain < -0.005; h.appendChild(el('span', 'lp-pct lp-pct2' + (dn ? ' neg' : ''), sg2(s.gain))); h.appendChild(el('span', 'lp-per', 'this workout')); h.appendChild(el('span', 'lp-chip ' + (up ? 'up' : dn ? 'dn' : 'flat'), up ? '\u25b2 Moved up' : dn ? '\u25bc Moved down' : '\u25cf Held flat')); cd.appendChild(h);   /* Dec 19 (owner: the big green number "just doesn't fit"): the same hero as the movement and lift pages */
    var em = el('div', 'lp-em'); em.appendChild(document.createTextNode('Pace Index ')); em.appendChild(el('b', '', before.toFixed(1) + ' → ' + (+s.level).toFixed(1))); cd.appendChild(em);
    /* the 6 weeks up to this workout, this day ringed */
    var from = pd(s.day) - 42 * 864e5, win = S.filter(function (x, j) { return j <= i && pd(x.day) >= from; }), f0 = win[0];
    var cp = [{ d: lab0(f0.day), v: f0.level / (1 + f0.gain / 100) }].concat(win.map(function (x) { return { d: x.day, v: +x.level, g: +x.gain }; }));
    function lab0(d) { var t = new Date(pd(d) - 864e5); return t.toISOString().slice(0, 10); }
    var me = cp[cp.length - 1], m = { cp: cp, anchor: cp[0], last: me, prs: s.gain > 0.005 ? [me] : [] };
    cd.appendChild(chart(m, { sess: 1, fmt: function (v) { return rd(v); }, aria: 'Pace Index over the 6 weeks to ' + lab(s.day) + ', ending at ' + (+s.level).toFixed(1) })); var lg = el('div', 'lp-leg');
    [['', 'Pace Index'], ['d', 'Each workout\u2019s change'], ['r', 'This workout']].forEach(function (x) { var sp = el('span'), ii = el('i'); ii.style.cssText = x[0] === '' ? 'width:16px;height:3px;border-radius:2px;background:#e0662f;display:inline-block' : x[0] === 'd' ? 'width:4px;height:11px;border-radius:1.5px;background:#3fae7a;opacity:.6;display:inline-block' : 'width:9px;height:9px;border-radius:9px;border:2px solid #3fae7a;display:inline-block;box-sizing:border-box'; sp.appendChild(ii); sp.appendChild(document.createTextNode(' ' + x[1])); lg.appendChild(sp); }); cd.appendChild(lg); host.appendChild(cd);
    var st = el('div', 'lp-st'); [[s.lifts.length, 'Moved it', ''], [(s.idle || []).length, 'Not counted', ''], [s.n, 'Lifts counting', '']].forEach(function (x) { var d = el('div'), b = el('b', '', String(x[0])); if (x[2]) b.style.cssText = x[2]; d.appendChild(b); d.appendChild(el('span', '', x[1])); st.appendChild(d); }); host.appendChild(st);
    var box = el('div', 'lp-bs'), k = el('div', 'k'); k.appendChild(el('span', '', 'What moved it')); if (s.lifts.length) k.appendChild(el('i', '', 'tap a lift')); box.appendChild(k);
    if (!s.lifts.length) box.appendChild(el('div', 'lp-why', 'No lift moved the Index this day.'));
    function mvSub(set, note) { var a = [setTxt(set), note].filter(Boolean).join(' \u00b7 '); return a; }
    function mvNote(t) { var m = /^half weight: session (\d+) of (\d+) while you learn the lift$/.exec(t || ''); t = m ? 'half credit while learning, ' + m[1] + ' of ' + m[2] : t; return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; }
    s.lifts.forEach(function (l) {
      var row = el('button', 'lp-mv'); row.type = 'button';
      var nmL = el('span', 'nm', LNm(l)), sub = mvSub(l.set, mvNote(l.note)); if (sub) nmL.appendChild(el('small', '', sub)); row.appendChild(nmL); var vv = el('b', '', sg2(l.pct)); vv.style.color = l.pct < -0.005 ? 'var(--warn)' : l.pct > 0.005 ? 'var(--green)' : 'inherit'; row.appendChild(vv);
      row.onclick = function () { if (can(l.lift)) { var a = all(), L = a && (a.lifts || []).filter(function (y) { return y.lift === l.lift; })[0] || {}; open({ lift: l.lift, lname: LNm(l), win: '6w', status: L.status, pattern: L.pattern, each: false, details: [], why: '', canPause: false }); } };
      box.appendChild(row);
    }); host.appendChild(box);
    if ((s.idle || []).length) { var ib = el('div', 'lp-bs'), ik = el('div', 'k'); ik.appendChild(el('span', '', 'Trained, not counted')); ib.appendChild(ik); s.idle.forEach(function (q) { var r = el('div', 'lp-mv'), n = el('span', 'nm', LNm(q)); r.style.cursor = 'default'; n.appendChild(el('small', '', mvSub(q.set, mvNote(q.why)))); r.appendChild(n); ib.appendChild(r); }); host.appendChild(ib); }
    if (s.n < 6) host.appendChild(el('div', 'lp-sm', 'Only ' + s.n + ' lift' + (s.n === 1 ? ' was' : 's were') + ' counting that day, so one lift could swing the whole Index.'));
  }
  function openSession(a) {
    if (!host) { var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); host = document.getElementById('lp-body'); }
    if (window.spUse) spUse('workout-page'); args = { session: a.day, backLabel: a.backLabel }; ST0.scroll = window.scrollY; renderSession(); show('s-lift'); scrollTo(0, 0);
  }
  function phName(k) { return /surplus/i.test(k || '') ? 'Bulk' : String(k || ''); }   /* Nov 24 (owner): the phase reads Bulk; the data key stays Surplus */
  window.LiftPage = { open: open, can: can, rawName: rawName, model: model, openMuscle: openMuscle, canMuscle: canMuscle, openSession: openSession, openMovement: openMovement, canMovement: canMovement };
})();
