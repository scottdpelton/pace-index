/* Nov 22 (owner): the unlock moment. v2 (owner: "goes a little fast", "not enough time to understand the four movements", "zero ceremony", "should
   feel like a reward ... a flash or something that's not cheesy"). One sequence for the app and the landing page, about 7 s, tap to skip:
   1 Read  (0.3 to 2.2 s): the "How fast" card with each movement's real state (Nov 22: the Index opens at two joined movements); Squat, Hinge, Push,
     Pull light in turn; the second movement's last segment fills with a glint and it shows Joined, 2 of 2.
   2 Charge (2.2 to 3.1 s): one soft light sweep across all twenty segments; the rows pulse once together.
   3 Unlock (3.1 to 4.1 s): the shackle lifts with a little overshoot, one ring of light expands from the lock, the card brightens briefly.
   4 Gauge (4.1 to 6.4 s): the twenty segments travel up into the gauge arc row by row and light all of it, then it backfills to where the lifter's gauge sits (opt.frac); the card gives way to the real gauge, whose
     number counts up to the engine's Index (no figure before the engine scored: the overlay itself never shows one) and whose caption fades in.
   5 Page  (5.7 to 7 s): the rest of the Progress page rises in, one card after another.
   Green and neutrals only, no confetti, no gold, no sound. Reduced motion: no overlay, the end state at once.
   Used by the app (dash/index.html, once per phone, the first time the scored Progress page opens) and the landing page (looped, sample values).
   API:
     SPUnlock.play({ host, gauge, stagger, bg, last, onDone }) -> { skip() }
       host: positioned element the overlay covers; gauge: element holding the gauge svg (its number counts up); stagger: elements risen in order;
       bg: overlay background colour; last: the movement that joins now (default Push); rows: counts before that session, e.g. {Squat:5,Hinge:3,Push:4,Pull:2}.
     SPUnlock.mock(host, values) -> { gauge, stagger }   the landing page's replica of the Progress page on unlock day: the settling gauge at 100.0,
       the Peak tile, the Early Index card, Best strength sessions, Training and Strength over time, as a lifter sees them the day it opens.
     SPUnlock.reduced() -> true when the person asked for less motion */
(function (root) {
  var MV = ['Squat', 'Hinge', 'Push', 'Pull'], GREEN = '#3fae7a';
  var CSS = '@property --spul-a{syntax:"<angle>";inherits:false;initial-value:0deg}'
    + '.spul{position:absolute;inset:0;z-index:50;display:flex;align-items:flex-start;justify-content:center;padding:6px 0 0;transition:opacity .45s ease;cursor:pointer;-webkit-tap-highlight-color:transparent;overflow:hidden}'
    + '.spul.out{opacity:0;pointer-events:none}'
    + '.spul-card{position:relative;width:100%;box-sizing:border-box;background:#18191b;border:1px solid #26272a;border-radius:22px;padding:16px 16px 14px;display:flex;flex-direction:column;gap:12px;font-family:inherit;color:#f2f1ee;transition:border-color .5s,opacity .45s}'
    + '.spul-card::after{content:"";position:absolute;inset:-1px;border-radius:22px;pointer-events:none;opacity:0;background:radial-gradient(60% 45% at 50% 30%,rgba(127,224,176,.22),rgba(63,174,122,.06) 60%,transparent 80%)}'
    + '.spul.flash .spul-card::after{animation:spulf .9s ease-out both}@keyframes spulf{0%{opacity:0}30%{opacity:1}100%{opacity:0}}.spul.flash .spul-card{border-color:rgba(63,174,122,.55)}'
    + '.spul-h{display:flex;justify-content:space-between;align-items:baseline}.spul-h b{font-size:17px;font-weight:650}.spul-h span{font-size:13px;color:#9a9a96;font-variant-numeric:tabular-nums;transition:color .4s}'
    + '.spul-g{position:relative;display:flex;justify-content:center;height:124px}.spul-g svg{position:relative;width:220px;height:124px;overflow:visible}'
    /* Nov 22 v3 (owner: the handoff looked "clip art"; wanted a richer ceremony that shows the movements are part of the gauge) */
    + '.spul-g svg{transition:transform .95s cubic-bezier(.65,0,.25,1)}.spul-tk line{opacity:.1;transition:opacity .5s ease,stroke .5s ease}.spul-tk line.on{opacity:.38;stroke:#9ff0c8}.spul.sheen .spul-tk line.on{animation:spultk .9s ease both}@keyframes spultk{40%{opacity:.85}100%{opacity:.38}}'
    + '.spul-glw{opacity:.75}.spul.sheen .spul-glw{animation:spulsh 1s ease both}@keyframes spulsh{35%{opacity:1;stroke-width:20px}100%{opacity:.75}}'
    + '.spul-bloom{position:absolute;left:50%;top:84px;width:300px;height:220px;margin:-110px 0 0 -150px;border-radius:50%;background:radial-gradient(closest-side,rgba(63,174,122,.30),rgba(63,174,122,.08) 60%,transparent);opacity:0;pointer-events:none;transition:opacity 1.4s ease}.spul.open .spul-bloom{opacity:1}.spul.melt .spul-bloom{opacity:0;transition-duration:.6s}'
    + '.spul-sh{transform-box:fill-box;transform-origin:100% 100%;transition:transform .7s cubic-bezier(.3,1.7,.45,1),stroke .4s}.spul.open .spul-sh{transform:translateY(-7px) rotate(-28deg);stroke:#7fe0b0}'
    + '.spul-bd{transition:stroke .4s}.spul.open .spul-bd{stroke:rgba(127,224,176,.55)}.spul-kh{fill:#101112;transition:fill .35s}.spul.open .spul-kh{fill:#c9f7df;filter:drop-shadow(0 0 3px #7fe0b0)}'
    + '.spul-lk{transform-box:fill-box;transform-origin:50% 60%;transition:opacity .5s ease,transform .6s cubic-bezier(.5,0,.75,0)}.spul.gone .spul-lk{opacity:0;transform:scale(.7)}'
    + '.spul-ring{position:absolute;left:50%;top:86px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:1.5px solid rgba(159,240,200,.9);opacity:0;pointer-events:none}'
    + '.spul.open .spul-ring{animation:spulring 1.1s cubic-bezier(.15,.7,.3,1) both}.spul.open .spul-ring.r2{animation-delay:.18s;border-color:rgba(63,174,122,.6)}@keyframes spulring{0%{opacity:.95;transform:scale(.6)}100%{opacity:0;transform:scale(8)}}'
    + '.spul-msg{font-size:13.5px;color:#9a9a96;text-align:center;margin:-2px 0 0;min-height:19px;transition:opacity .18s,color .3s,transform .18s}.spul-msg.swap{opacity:0;transform:translateY(3px)}'
    + '.spul-bead{position:absolute;left:0;top:0;z-index:4;width:10px;height:10px;border-radius:50%;background:#dfffee;box-shadow:0 0 0 3px rgba(63,174,122,.35),0 0 16px 4px rgba(127,224,176,.8);pointer-events:none;transition:opacity .25s}'
    + '.spul-r{transition:opacity .5s}.spul-r.wait{opacity:.45}.spul-r.feed .k{color:#9ff0c8}.spul-r.fed .spul-s i.on{background:#2f7d58;transition:background .5s}'
    + '.spul-card{transition:background .6s ease,border-color .6s ease}.spul.melt .spul-card{background:transparent;border-color:transparent}.spul.melt .spul-h,.spul.melt .spul-msg{opacity:0;transition:opacity .35s}'
    + '.spul.melt .spul-tk{opacity:0;transition:opacity .4s}.spul.melt{background:transparent!important;transition:background .6s ease,opacity .45s ease}'
    + '.spul-r.flown{opacity:0;transition:opacity .3s}.spul-chip{position:absolute;z-index:5;box-sizing:border-box;margin:0;transition:transform .8s cubic-bezier(.5,0,.2,1),opacity .35s ease .2s}'
    + '.spul-gh{opacity:0}'
    + '.spul-rows{position:relative;display:flex;flex-direction:column;gap:12px}'
    + '.spul-r.jn .n{color:#3fae7a;font-weight:650}.spm-mvh{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.spm-pat .sm{font-size:11px;line-height:14px;font-weight:500;color:#9a9a96}.spm-pat .pips{display:flex;justify-content:center;gap:4px;margin:5px 0 3px}.spm-pat .pips i{width:5px;height:5px;border-radius:50%;background:#2a2b2e}.spm-pat .pips i.on{background:#9a9a96}.spm-pat .n5{font-size:10.5px;line-height:13px;color:#9a9a96}.spm-pat .add{margin-top:2px;font-size:11.5px;line-height:14px;font-weight:600;color:#f2f1ee;white-space:nowrap}.spm-cov{margin-top:8px;display:flex;flex-direction:column;gap:6px}.spm-cov-r{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}.spm-cov-c{display:flex;align-items:center;justify-content:center;gap:2px;min-height:24px;box-sizing:border-box;white-space:nowrap;font-size:11px;font-weight:600;padding:0 4px;border-radius:999px;border:1px solid #2a2b2e;color:#9a9a96}.spm-cov-c small{font-weight:500}.spm-cov-c.on{color:#3fae7a;border-color:rgba(63,174,122,.45);background:rgba(63,174,122,.1)}.spm-cov-l{margin:0;font-size:11.5px;color:#9a9a96}'
    + '.spul-r{display:grid;grid-template-columns:54px 1fr 50px;gap:10px;align-items:center;font-size:14px;font-weight:600}'
    + '.spul-r .k{color:#6f6f6b;transition:color .3s,text-shadow .3s}.spul-r.lit .k{color:#f2f1ee;text-shadow:0 0 12px rgba(63,174,122,.55)}'
    + '.spul-r .n{text-align:right;color:#9a9a96;font-weight:500;font-variant-numeric:tabular-nums}.spul-s{display:flex;gap:4px}'
    + '.spul-s i{position:relative;flex:1;height:8px;border-radius:4px;background:#2a2b2e;transition:background .25s,opacity .3s;overflow:hidden}.spul-s i.on{background:#2f7d58}.spul-r.lit .spul-s i.on{background:' + GREEN + '}'
    + '.spul-s i.new{animation:spulnew .7s cubic-bezier(.2,.8,.2,1) both}@keyframes spulnew{0%{transform:scaleX(.1);background:#2a2b2e}60%{background:#9ff0c8;box-shadow:0 0 14px rgba(127,224,176,.9)}100%{transform:scaleX(1);background:' + GREEN + '}}'
    + '.spul-sw{position:absolute;top:-6px;bottom:-6px;left:64px;right:44px;pointer-events:none;overflow:hidden;border-radius:6px}.spul-sw::before{content:"";position:absolute;top:0;bottom:0;width:38%;left:-40%;background:linear-gradient(90deg,transparent,rgba(210,255,232,.38),transparent)}'
    + '.spul.charge .spul-sw::before{animation:spulsw .85s cubic-bezier(.45,0,.3,1) both}@keyframes spulsw{to{left:102%}}'
    + '.spul.pulse .spul-s i.on{animation:spulp .55s ease both}@keyframes spulp{50%{background:#7fe0b0;box-shadow:0 0 10px rgba(63,174,122,.6)}}'
    + '.spul-in{transition:opacity .55s ease,transform .55s cubic-bezier(.2,.8,.2,1)}.spul-hide{opacity:0;transform:translateY(14px)}'
    + '.spul-gin{transition:opacity .45s ease}.spul-glow{animation:spulgl 1.2s ease-out both}@keyframes spulgl{0%{filter:brightness(1.35) drop-shadow(0 0 10px rgba(63,174,122,.55))}100%{filter:none}}'
    + '.spul-cap{transition:opacity .5s ease}.spul-cap.off{opacity:0}'
    /* Nov 25 (owner: "the unlock animation will have to change"): the Strength arch rises around the counting number, then the Pace core pops in last. Both ride the gauge's own glow class, so reduced motion (no overlay at all) and a skipped animation land on the plain end state. */
    + '.spul-glow [data-shape="strength"]{transform-box:fill-box;transform-origin:50% 100%;animation:spuld1 .8s cubic-bezier(.2,.8,.2,1) both}@keyframes spuld1{0%{opacity:0;transform:translateY(12px) scale(.95)}100%{opacity:1;transform:none}}'
    + '.spul-glow [data-shape="pace"]{transform-box:fill-box;transform-origin:50% 50%;animation:spuld2 .65s cubic-bezier(.3,1.5,.5,1) .55s both}@keyframes spuld2{0%{opacity:0;transform:scale(.55)}100%{opacity:1;transform:none}}'
    /* the landing replica of the top of the Progress page (the app's own CSS values) */
    + '.spm{display:flex;flex-direction:column;gap:12px;color:#f2f1ee;font-family:inherit}'
    + '.spm-hero{background:#18191b;border:1px solid #2a2b2e;border-radius:20px;padding:16px 14px 12px;display:flex;flex-direction:column;gap:6px}'
    + '.spm-top{display:flex;justify-content:space-between;align-items:center}.spm-cap{font-size:13px;font-weight:500;color:#9a9a96}.spm-chip{font-size:11.5px;font-weight:600;color:' + GREEN + ';border:1px solid rgba(63,174,122,.4);border-radius:999px;padding:3px 9px}'
    + '.spm-g svg{display:block;width:100%;height:auto}'
    + '.spm-strip{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:6px}.spm-strip>div{background:#0f1011;border:1px solid #2a2b2e;border-radius:12px;padding:8px 4px;text-align:center}'
    + '.spm-strip span{display:block;font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:#9a9a96;white-space:nowrap}.spm-strip b{display:block;margin-top:2px;font-size:15px;font-weight:650;font-variant-numeric:tabular-nums}.spm-strip b.dim{color:#9a9a96}'
    + '.spm-card{background:#18191b;border:1px solid #2a2b2e;border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:10px}.spm-card h4{margin:0;font-size:15px;font-weight:650}.spm-card small{font-size:11.5px;color:#9a9a96;font-weight:500}'
    /* Dec 20 (owner): Strength by movement is one shape of four cells, as on the dashboard (dash/mvshape.js); the labels sit on the cells */
    + '.spm-mvw{position:relative;width:326px;height:284px;margin:0 auto}.spm-mvw svg{position:absolute;left:0;top:0;width:326px;height:284px;overflow:visible}'
    + '.spm-pat{position:absolute;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}'
    + '.spm-pat .hd{font-size:12.5px;line-height:16px;font-weight:600;color:#9a9a96}.spm-pat.in .hd{font-size:15px;line-height:19px;font-weight:650;color:#f2f1ee}.spm-pat.live .hd{font-size:12.5px;line-height:16px;font-weight:600;color:#9a9a96}'
    + '.spm-pat .v{line-height:1.12;font-weight:650;letter-spacing:-.03em;font-variant-numeric:tabular-nums;color:#f2f1ee}.spm-pat .v.up{color:#79c6a2}'
    + '.spm-mvl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 8px;padding:6px 0}.spm-mvl .spm-pat{position:static}'
    + '.spm-btn{min-height:40px;border-radius:12px;border:1px solid rgba(63,174,122,.45);background:rgba(63,174,122,.1);color:' + GREEN + ';font-size:13px;font-weight:650;display:flex;align-items:center;justify-content:center}'
    + '.spm-sec{font-size:11px;font-weight:650;letter-spacing:.12em;text-transform:uppercase;color:#9a9a96;margin:4px 2px 8px}.spm-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}'
    + '.spm-tile{background:#18191b;border:1px solid #2a2b2e;border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:6px}.spm-tile span{font-size:12px;color:#9a9a96;line-height:1.3}.spm-tile b{font-size:22px;font-weight:650;font-variant-numeric:tabular-nums}.spm-tile b small{font-size:12px;color:#9a9a96;font-weight:500}';
  function css(doc) { if (doc.getElementById('spul-css')) return; var s = doc.createElement('style'); s.id = 'spul-css'; s.textContent = CSS; doc.head.appendChild(s); }
  function el(doc, tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function reduced() { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
  var NS = 'http://www.w3.org/2000/svg';

  /* the overlay: the "How fast" card one session before the second movement joins, with the shaded gauge and its lock; `last` is the movement whose fifth session lands */
  /* Nov 22: the rows show real state just before the session that joins the SECOND movement (opt.rows {Squat:5,...}, counts before it; opt.last the movement joining) */
  function jlab(n) { return n <= 2 ? n + ' of 2 joined' : n + ' of 4 joined'; }   /* two open it; past two (an import), count toward full body */
  var UID = 0, AL = 301.6;   /* the overlay arc: centre 110,116, radius 96, half a circle */
  function card(doc, last, ns) {
    ns = ns || { Squat: 5, Hinge: 3, Push: 4, Pull: 2 }; var jn = MV.filter(function (k) { return k !== last && (ns[k] || 0) >= 5; }).length;   /* the joining movement counts once it fills */
    var o = el(doc, 'div', 'spul'); o.setAttribute('data-unlock', 'overlay'); o.setAttribute('role', 'button'); o.setAttribute('aria-label', 'Your Index is open. Tap to continue.');
    var c = el(doc, 'div', 'spul-card'), hd = el(doc, 'div', 'spul-h'), cnt = el(doc, 'span', null, jlab(jn)); hd.appendChild(el(doc, 'b', null, 'How fast')); hd.appendChild(cnt); c.appendChild(hd);
    var u = 'spu' + (++UID), d = 'M 14 116 A 96 96 0 0 1 206 116', tk = '';
    for (var i = 0; i <= 24; i++) { var a = Math.PI * (1 - i / 24), cs = Math.cos(a), sn = Math.sin(a); tk += '<line data-f="' + (i / 24) + '" x1="' + (110 + 107 * cs).toFixed(1) + '" y1="' + (116 - 107 * sn).toFixed(1) + '" x2="' + (110 + (i % 6 ? 111 : 114) * cs).toFixed(1) + '" y2="' + (116 - (i % 6 ? 111 : 114) * sn).toFixed(1) + '"/>'; }
    var g = el(doc, 'div', 'spul-g'); g.innerHTML = '<i class="spul-bloom"></i><svg viewBox="0 0 220 124" aria-hidden="true"><defs>'
      + '<linearGradient id="' + u + 'L" gradientUnits="userSpaceOnUse" x1="14" x2="206" y1="0" y2="0"><stop offset="0" stop-color="#36885f"/><stop offset="1" stop-color="#79c6a2"/></linearGradient>'
      + '<linearGradient id="' + u + 'M" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4b50"/><stop offset="1" stop-color="#2c2d31"/></linearGradient>'
      + '<filter id="' + u + 'B" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>'
      + '<radialGradient id="' + u + 'K"><stop offset="0" stop-color="#9ff0c8" stop-opacity=".75"/><stop offset="1" stop-color="#3fae7a" stop-opacity="0"/></radialGradient></defs>'
      + '<g class="spul-tk" stroke="#f2f1ee" stroke-width="1.4" stroke-linecap="round">' + tk + '</g>'
      + '<path d="' + d + '" fill="none" stroke="#26272a" stroke-width="14" stroke-linecap="round"/>'
      + '<path class="spul-glw" d="' + d + '" fill="none" stroke="url(#' + u + 'L)" stroke-width="14" stroke-linecap="round" filter="url(#' + u + 'B)" stroke-dasharray="' + AL + '" stroke-dashoffset="' + AL + '"/>'
      + '<path class="spul-sweep" d="' + d + '" fill="none" stroke="url(#' + u + 'L)" stroke-width="14" stroke-linecap="round" stroke-dasharray="' + AL + '" stroke-dashoffset="' + AL + '"/>'
      + '<g class="spul-lk"><path class="spul-sh" d="M 101 74 v -8 a 9 9 0 0 1 18 0 v 8" fill="none" stroke="#55565b" stroke-width="3.6" stroke-linecap="round"/><rect class="spul-bd" x="93" y="73" width="34" height="27" rx="7" fill="url(#' + u + 'M)" stroke="rgba(255,255,255,.09)"/><line x1="97" y1="75.5" x2="123" y2="75.5" stroke="rgba(255,255,255,.12)" stroke-linecap="round"/>'
      + '<g class="spul-kh"><circle cx="110" cy="84.5" r="3.2"/><rect x="108.6" y="85" width="2.8" height="7" rx="1.4"/></g></g>'
      + '<g class="spul-cm" opacity="0"><circle r="13" fill="url(#' + u + 'K)"/><circle r="4.6" fill="#fff"/></g></svg>';
    var ring = el(doc, 'i', 'spul-ring'), ring2 = el(doc, 'i', 'spul-ring r2'); g.appendChild(ring); g.appendChild(ring2);
    c.appendChild(g); var msg = el(doc, 'p', 'spul-msg', 'Two movements open your Index'); c.appendChild(msg);
    var box = el(doc, 'div', 'spul-rows'), li = MV.indexOf(last); if (li < 0) li = 2;
    var rows = MV.map(function (k, m) { var r = el(doc, 'div', 'spul-r'), sg = el(doc, 'div', 'spul-s'), full = m === li ? Math.min(4, ns[k] == null ? 4 : ns[k]) : Math.max(0, Math.min(5, ns[k] || 0)), n = el(doc, 'span', 'n', full >= 5 ? 'Joined' : full + '/5'); if (full >= 5) r.classList.add('jn'); r.setAttribute('data-mv', k); r.appendChild(el(doc, 'span', 'k', k));
      for (var q = 0; q < 5; q++) sg.appendChild(el(doc, 'i', q < full ? 'on' : '')); r.appendChild(sg); r.appendChild(n); box.appendChild(r); return r; });
    box.appendChild(el(doc, 'div', 'spul-sw')); c.appendChild(box);
    o.appendChild(c); var Q = function (s) { return g.querySelector(s); };
    return { o: o, c: c, hd: hd, cnt: cnt, rows: rows, msg: msg, li: li, g: g, svg: Q('svg'), sweep: Q('.spul-sweep'), glw: Q('.spul-glw'), cm: Q('.spul-cm'), lk: Q('.spul-lk'), ticks: [].slice.call(g.querySelectorAll('.spul-tk line')), jn: jn, from: Math.min(4, ns[MV[li]] == null ? 4 : ns[MV[li]]) };
  }

  function scl(C) { var ob = C.o.getBoundingClientRect(); return C.o.offsetWidth ? ob.width / C.o.offsetWidth : 1; }
  /* a rect in the overlay's own pixels (the landing page shows the app scaled down inside a phone) */
  function rel(C, e) { var z = scl(C), ob = C.o.getBoundingClientRect(), r = e.getBoundingClientRect(); return { left: (r.left - ob.left) / z, top: (r.top - ob.top) / z, width: r.width / z, height: r.height / z }; }
  /* a point on the overlay arc, fraction 0..1 left to right: svg units and overlay pixels */
  function arcSv(f) { var a = Math.PI * (1 - f); return [110 + 96 * Math.cos(a), 116 - 96 * Math.sin(a)]; }
  function arcPx(C, f) { var s = rel(C, C.svg), k = s.width / 220, p = arcSv(f); return [s.left + p[0] * k, s.top + p[1] * k]; }

  function countUp(doc, gauge, ms) {
    var texts = [].slice.call(gauge.querySelectorAll('svg text')), num = texts.filter(function (t) { return /^\d{1,3}\.\d$/.test((t.textContent || '').trim()); })[0];
    var caps = texts.filter(function (t) { return t !== num; }); caps.forEach(function (t) { t.classList.add('spul-cap', 'off'); });
    if (!num) { caps.forEach(function (t) { t.classList.remove('off'); }); return function () {}; }
    var end = parseFloat(num.textContent), t0 = null, raf = root.requestAnimationFrame || function (f) { return setTimeout(function () { f(Date.now()); }, 16); }, stop = false;
    var tick = function (now) { if (stop) return; if (t0 == null) t0 = now; var x = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - x, 4); num.textContent = (end * e).toFixed(1); if (x < 1) raf(tick); else { num.textContent = end.toFixed(1); caps.forEach(function (t) { t.classList.remove('off'); }); } };
    num.textContent = (0).toFixed(1); raf(tick);
    return function () { stop = true; num.textContent = end.toFixed(1); caps.forEach(function (t) { t.classList.remove('off'); }); };
  }
  var EIO = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }, EO = function (t) { return 1 - Math.pow(1 - t, 3); };

  function play(opt) {
    opt = opt || {}; var host = opt.host, doc = host.ownerDocument, stag = (opt.stagger || []).filter(function (e) { return e && e !== opt.chips; }), gauge = opt.gauge, chips = opt.chips || null, timers = [], done = false, C = null, stopCount = null, fl = [];
    css(doc);
    var raf = root.requestAnimationFrame ? root.requestAnimationFrame.bind(root) : function (f) { return setTimeout(function () { f(Date.now()); }, 16); };
    var finish = function () { if (done) return; done = true; timers.forEach(clearTimeout); if (C && C.o.parentNode) C.o.parentNode.removeChild(C.o); if (stopCount) stopCount();
      stag.forEach(function (e) { e.classList.remove('spul-hide'); e.style.transitionDelay = ''; }); [gauge, chips].forEach(function (e) { if (e) e.classList.remove('spul-hide', 'spul-gh', 'spul-glow'); });
      [].forEach.call(host.querySelectorAll('.spul-cap.off'), function (t) { t.classList.remove('off'); }); if (opt.onDone) opt.onDone(); };
    if (reduced()) { finish(); return { skip: function () {} }; }
    stag.forEach(function (e) { e.classList.add('spul-in', 'spul-hide'); });
    [gauge, chips].forEach(function (e) { if (e) e.classList.add('spul-gin', 'spul-gh'); });
    C = card(doc, opt.last || 'Push', opt.rows); if (opt.bg) { C.o.style.background = opt.bg; } host.appendChild(C.o);
    C.o.addEventListener('click', function () { finish(); });
    var at = function (ms, f) { timers.push(setTimeout(function () { if (!done) f(); }, ms)); };
    var tween = function (ms, fn, ease, then) { var t0 = null; var st = function (now) { if (done) return; if (t0 == null) t0 = now; var x = Math.min(1, (now - t0) / ms); fn((ease || EIO)(x)); if (x < 1) raf(st); else if (then) then(); }; raf(st); };
    var lit = 0, setArc = function (f) { var o = String(AL * (1 - f)); C.sweep.setAttribute('stroke-dashoffset', o); C.glw.setAttribute('stroke-dashoffset', o); var p = arcSv(Math.max(0, f)); C.cm.setAttribute('transform', 'translate(' + p[0].toFixed(1) + ',' + p[1].toFixed(1) + ')');
      C.ticks.forEach(function (t) { var on = Number(t.getAttribute('data-f')) <= f + 1e-6; if (on !== t.classList.contains('on')) t.classList.toggle('on', on); }); };
    /* 1 read: each movement lights in turn, then its fifth session lands */
    C.rows.forEach(function (r, m) { at(300 + m * 350, function () { r.classList.add('lit'); }); });
    at(1750, function () { var ss = C.rows[C.li].querySelectorAll('.spul-s i'); for (var q = C.from; q < 5; q++) ss[q].className = 'on new'; C.rows[C.li].querySelector('.n').textContent = 'Joined'; C.rows[C.li].classList.add('jn'); C.cnt.textContent = jlab(C.jn + 1); C.cnt.style.color = GREEN; C.msg.textContent = MV[C.li] + (C.jn + 1 <= 2 ? ' joined. Two movements are in' : ' joined. ' + ['', '', '', 'Three', 'All four'][C.jn + 1] + ' movements are in'); C.msg.style.color = '#f2f1ee'; });
    /* 2 charge: one light across the rows, one pulse */
    at(2250, function () { C.o.classList.add('charge'); });
    at(2900, function () { C.o.classList.add('pulse'); });
    /* 3 unlock: the shackle springs, the keyhole lights, two rings and a slow bloom */
    at(3150, function () { C.o.classList.add('open', 'flash'); C.msg.textContent = 'Your Index is open'; C.msg.style.color = GREEN; });
    at(3800, function () { C.o.classList.add('gone'); });
    /* 4 fill: every joined movement sends its light into the gauge and fills its share of the arc, in turn; a movement not joined yet stays dim (owner, Nov 22: show that the four movements are part of the gauge) */
    var J = C.rows.filter(function (r) { return r.classList.contains('jn'); }), FILL = 3950 + 450, per = Math.round(1300 / Math.max(1, J.length));
    at(3950, function () { C.msg.classList.add('swap'); at(180, function () { C.msg.textContent = J.length >= 4 ? 'All four movements fill your gauge' : 'Each joined movement fills your gauge'; C.msg.style.color = '#f2f1ee'; C.msg.classList.remove('swap'); });
      C.rows.forEach(function (r) { if (!r.classList.contains('jn')) r.classList.add('wait'); }); });
    J.forEach(function (r, k) { var f0 = k / J.length, f1 = (k + 1) / J.length;
      at(FILL + k * per - 450, function () { var bar = r.querySelector('.spul-s'), b = rel(C, bar), s = [b.left + b.width / 2, b.top + b.height / 2], e = arcPx(C, f0), bd = el(doc, 'i', 'spul-bead'); C.o.appendChild(bd); fl.push(bd); r.classList.add('feed');
        var cx2 = s[0] + (e[0] - s[0]) * 0.15, cy2 = Math.min(s[1], e[1]) - 26;
        tween(450, function (x) { var u = 1 - x, X = u * u * s[0] + 2 * u * x * cx2 + x * x * e[0], Y = u * u * s[1] + 2 * u * x * cy2 + x * x * e[1]; bd.style.transform = 'translate(' + (X - 5).toFixed(1) + 'px,' + (Y - 5).toFixed(1) + 'px) scale(' + (1 + 0.4 * Math.sin(Math.PI * x)).toFixed(2) + ')'; }, EIO, function () { bd.style.opacity = '0'; r.classList.add('fed'); }); });
      at(FILL + k * per, function () { C.cm.setAttribute('opacity', '1'); tween(per, function (x) { setArc(f0 + (f1 - f0) * x); }, k === J.length - 1 ? EO : function (t) { return t; }); }); });
    var FULL = FILL + J.length * per;
    at(FULL + 40, function () { C.o.classList.add('sheen'); });
    /* the whole arc is lit; it eases back to where this lifter's gauge sits (opt.frac) */
    var fr = opt.frac == null ? 0.75 : Math.max(0.02, Math.min(1, opt.frac));
    at(FULL + 520, function () { tween(720, function (x) { setArc(1 - (1 - fr) * x); }, EIO); });
    /* 5 handoff: the card melts away, the arc glides and grows into the real gauge, and the four rows become the four chips under it */
    var HO = FULL + 1360;
    at(HO, function () {
      C.o.classList.add('melt'); C.cm.setAttribute('opacity', '0');
      var rg = gauge && gauge.querySelector('svg');
      if (rg) { var S = rel(C, C.svg), R = rel(C, rg), vb = (rg.getAttribute('viewBox') || '0 0 320 176').split(/[\s,]+/).map(Number), ko = S.width / 220, kr = R.width / (vb[2] || 320);
        var mid = Number(rg.getAttribute('data-mid')) || 122, s = (mid * kr) / (96 * ko), tx = R.left + (160 - vb[0]) * kr - S.left - s * 110 * ko, ty = R.top + (150 - vb[1]) * kr - S.top - s * 116 * ko;
        C.svg.style.transformOrigin = '0 0'; C.svg.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + s.toFixed(3) + ')';
        /* the band thickens to the real gauge's (23 units in dash/index.html) as it lands, so the arc becomes the gauge instead of sitting inside it */
        var sw = (23 * kr / (ko * s)).toFixed(2); [].forEach.call(C.svg.querySelectorAll('path[stroke-width="14"]'), function (p) { p.style.transition = 'stroke-width .95s cubic-bezier(.65,0,.25,1)'; p.style.strokeWidth = sw; }); }
      if (chips) C.rows.forEach(function (r) { var mv = r.getAttribute('data-mv'), tg = chips.querySelector('[data-cov="' + mv + '"]'); if (!tg) return; var T = rel(C, tg), cp = tg.cloneNode(true);
        cp.classList.remove('glow'); cp.classList.add('spul-chip'); cp.style.position = 'absolute'; cp.style.margin = '0';   /* Dec 19 (owner: the unlock arc lands off to the left, a ghost): the tile's own class set position:relative, so each clone joined the overlay's flex row, squeezed the card and slid its arc left before it could land */ cp.style.left = T.left + 'px'; cp.style.top = T.top + 'px'; cp.style.width = T.width + 'px'; cp.style.height = T.height + 'px';
        var Rw = rel(C, r); cp.style.transformOrigin = '0 0'; var k0 = 0.6; cp.style.transform = 'translate(' + (Rw.left + 52 - T.left).toFixed(1) + 'px,' + (Rw.top + Rw.height / 2 - T.top - T.height * k0 / 2).toFixed(1) + 'px) scale(' + k0 + ')';   /* starts small at its row, never squashed */ cp.style.opacity = '0'; C.o.appendChild(cp); fl.push(cp);
        raf(function () { raf(function () { cp.style.transitionDelay = (MV.indexOf(mv) * 70) + 'ms'; cp.style.transform = 'none'; cp.style.opacity = '1'; }); }); r.classList.add('flown'); });
    });
    /* the real gauge takes over: its number counts up to the engine's Index, its caption follows; the overlay never shows a figure */
    at(HO + 650, function () { if (chips) chips.classList.remove('spul-gh'); });   /* the movement card's frame arrives as its four cards land in it */
    at(HO + 1000, function () { if (gauge) { gauge.classList.remove('spul-gh'); gauge.classList.add('spul-glow'); stopCount = countUp(doc, gauge, 1000); } C.o.classList.add('out'); });
    at(HO + 1500, function () { if (C.o.parentNode) C.o.parentNode.removeChild(C.o); });
    /* 6 the page arrives */
    stag.forEach(function (e, i) { e.style.transitionDelay = (i * 150) + 'ms'; });
    at(HO + 1250, function () { stag.forEach(function (e) { e.classList.remove('spul-hide'); }); });
    at(HO + 1250 + 600 + stag.length * 150 + 900, function () { finish(); });
    return { skip: finish };
  }

  /* Nov 25: the app's gauge on unlock day (settling: soft arc, no dot, no tick), with the Strength arch and the Pace core. Numbers are dash/index.html's own (face 146, band 104 by 23, centre 160,150,
     arch 84 to 32 spanning 70 degrees, core 26.5, gaps 5.5), so the replica and the app read as one object. The core says "soon" because there is no pace yet. */
  function dialSvg(v) {
    var R = 104, T = 23, RF = 146, tr = R - T / 2, to = R + T / 2, AR = 84, Ai = 32, SPAN = 70, CR = Ai - 5.5, frac = v.frac == null ? 0.75 : v.frac, id = 'spd', f = function (n) { return (+n).toFixed(2); };
    var ang = function (x) { return -Math.PI / 2 + Math.PI * x; }, pol = function (r, d) { return [r * Math.cos(d * Math.PI / 180), r * Math.sin(d * Math.PI / 180)]; };
    /* a plain annular sector (no d3 on the landing page); corner rounding is skipped, which a 17 unit band does not show at phone size */
    var band = function (r0, r1, a0, a1) { var p = function (r, a) { return f(r * Math.sin(a)) + ' ' + f(-r * Math.cos(a)); }, big = a1 - a0 > Math.PI ? 1 : 0; return 'M' + p(r1, a0) + 'A' + r1 + ' ' + r1 + ' 0 ' + big + ' 1 ' + p(r1, a1) + 'L' + p(r0, a1) + 'A' + r0 + ' ' + r0 + ' 0 ' + big + ' 0 ' + p(r0, a0) + 'Z'; };
    var half = [-Math.PI / 2, Math.PI / 2], a1 = ang(frac), tk = '';
    for (var i = 0; i <= 40; i++) { var a = -Math.PI / 2 + Math.PI * i / 40, r1 = to + 8, r2 = r1 + (i % 5 === 0 ? 8 : 4); tk += 'M' + f(r1 * Math.sin(a)) + ' ' + f(-r1 * Math.cos(a)) + 'L' + f(r2 * Math.sin(a)) + ' ' + f(-r2 * Math.cos(a)); }
    var oL = pol(AR, -90 - SPAN), oR = pol(AR, -90 + SPAN), iL = pol(Ai, -90 - SPAN), iR = pol(Ai, -90 + SPAN);
    var archD = 'M' + f(oL[0]) + ' ' + f(oL[1]) + 'A' + AR + ' ' + AR + ' 0 0 1 ' + f(oR[0]) + ' ' + f(oR[1]) + 'A26 26 0 0 1 ' + f(iR[0]) + ' ' + f(iR[1]) + 'A' + Ai + ' ' + Ai + ' 0 0 0 ' + f(iL[0]) + ' ' + f(iL[1]) + 'A26 26 0 0 1 ' + f(oL[0]) + ' ' + f(oL[1]) + 'Z';
    var coreD = 'M' + (-CR) + ' 0A' + CR + ' ' + CR + ' 0 1 1 ' + CR + ' 0A' + CR + ' ' + CR + ' 0 1 1 ' + (-CR) + ' 0Z';
    var hp = pol(AR - 10.5, -90 - (SPAN - 6)), hq = pol(AR - 10.5, -90 + (SPAN - 6));
    var shape = function (key, d, bez, tint) { return '<g data-shape="' + key + '"><path d="' + d + '" fill="#000" opacity=".55" transform="translate(0 5)" filter="url(#' + id + 'sd)"/><path d="' + d + '" fill="url(#' + id + 'sf)"/>' + (tint ? '<path d="' + d + '" fill="#8a8a86" fill-opacity=".16"/>' : '')
      + '<path d="' + d + '" fill="url(#' + id + 'ss)"/><path d="' + d + '" fill="none" stroke="#fff" stroke-opacity=".055" stroke-width="6" clip-path="url(#' + id + 'c' + key + ')"/><path d="' + d + '" fill="none" stroke="url(#' + id + bez + ')" stroke-width="3.4" stroke-linejoin="round" data-bezel="' + key + '"/>'; };
    var ix = v.index || '100.0', sub = v.sub || 'Your starting line is set', subFs = Math.min(12.5, 160 / (sub.length * 0.54)), TN = ' style="font-variant-numeric:tabular-nums"';
    return '<svg viewBox="4 -4 312 230" data-mid="' + R + '" style="overflow:visible" role="img" aria-label="Strength ' + ix + ', ' + sub + ', pace still settling"><defs>'
      + '<linearGradient id="' + id + 'l" gradientUnits="userSpaceOnUse" x1="' + (-R) + '" x2="' + R + '" y1="0" y2="0"><stop offset="0" stop-color="#379067"/><stop offset="1" stop-color="#79c6a2"/></linearGradient>'
      + '<filter id="' + id + 'b" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="5"/></filter>'
      + '<linearGradient id="' + id + 'm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a6c73"/><stop offset=".3" stop-color="#34353a"/><stop offset="1" stop-color="#1f2024"/></linearGradient>'
      + '<radialGradient id="' + id + 'f" gradientUnits="userSpaceOnUse" cx="0" cy="14" r="' + (RF + 8) + '"><stop offset="0" stop-color="#202226"/><stop offset="1" stop-color="#0e0f11"/></radialGradient>'
      + '<linearGradient id="' + id + 'sf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c2e33"/><stop offset=".6" stop-color="#1c1d20"/><stop offset="1" stop-color="#151618"/></linearGradient>'
      + '<linearGradient id="' + id + 'so" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#ffa468"/><stop offset=".5" stop-color="#e0662f"/><stop offset="1" stop-color="#8f3a14"/></linearGradient>'
      + '<linearGradient id="' + id + 'sp" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#b6b6b4"/><stop offset=".5" stop-color="#8a8a86"/><stop offset="1" stop-color="#4c4c4a"/></linearGradient>'
      + '<radialGradient id="' + id + 'ss" cx=".4" cy="0" r=".85"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'
      + '<filter id="' + id + 'sd" filterUnits="userSpaceOnUse" x="-130" y="-120" width="260" height="260"><feGaussianBlur stdDeviation="5.5"/></filter>'
      + '<clipPath id="' + id + 'cstrength"><path d="' + archD + '"/></clipPath><clipPath id="' + id + 'cpace"><path d="' + coreD + '"/></clipPath>'
      + '<path id="' + id + 'sh" d="M' + f(hp[0]) + ' ' + f(hp[1]) + 'A' + (AR - 10.5) + ' ' + (AR - 10.5) + ' 0 0 1 ' + f(hq[0]) + ' ' + f(hq[1]) + '"/></defs>'
      + '<g transform="translate(160,150)"><path d="M' + (-(RF + 5)) + ' 0A' + (RF + 5) + ' ' + (RF + 5) + ' 0 0 1 ' + (RF + 5) + ' 0Z" fill="url(#' + id + 'm)"/>'
      + '<path d="M' + (-RF) + ' 0A' + RF + ' ' + RF + ' 0 0 1 ' + RF + ' 0Z" fill="url(#' + id + 'f)"/>'
      + '<path d="M' + (-(RF + 4.4)) + ' 0A' + (RF + 4.4) + ' ' + (RF + 4.4) + ' 0 0 1 ' + (RF + 4.4) + ' 0L' + (RF + 3.4) + ' 0A' + (RF + 3.4) + ' ' + (RF + 3.4) + ' 0 0 0 ' + (-(RF + 3.4)) + ' 0Z" fill="#fff" opacity=".2"/>'
      + '<path d="' + tk + '" fill="none" stroke="#f2f1ee" stroke-opacity=".28" stroke-width="1.2" stroke-linecap="round"/>'
      + '<path d="' + band(tr - 2, to + 2, half[0], half[1]) + '" fill="#000" opacity=".8"/><path d="' + band(tr, to, half[0], half[1]) + '" fill="#1b1c1f"/>'
      + '<circle cx="' + f(R * Math.sin(a1)) + '" cy="' + f(-R * Math.cos(a1)) + '" r="17" fill="#3fae7a" opacity=".45" filter="url(#' + id + 'b)"/>'
      + '<path d="M' + (-R) + ' 0A' + R + ' ' + R + ' 0 0 1 ' + f(R * Math.sin(a1)) + ' ' + f(-R * Math.cos(a1)) + '" fill="none" stroke="url(#' + id + 'l)" stroke-width="17" stroke-linecap="round" opacity=".8" filter="url(#' + id + 'b)"/><path d="M' + (-R) + ' 0A' + R + ' ' + R + ' 0 0 1 ' + f(R * Math.sin(a1)) + ' ' + f(-R * Math.cos(a1)) + '" fill="none" stroke="url(#' + id + 'l)" stroke-width="17" stroke-linecap="round" opacity=".62"/>'
      + '<g data-dial="1">' + shape('strength', archD, 'so')
      + '<text data-sv="1" x="0" y="-38.5" text-anchor="middle" font-size="33" font-weight="700" letter-spacing="-1.3" fill="#f2f1ee"' + TN + '>' + ix + '</text>'
      + '<text text-anchor="middle" font-size="7.2" font-weight="700" letter-spacing="2.4" fill="#f07a40"><textPath href="#' + id + 'sh" startOffset="50%">STRENGTH</textPath></text></g>'
      + shape('pace', coreD, 'sp', 1) + '<text x="0" y="-8" text-anchor="middle" font-size="6.4" font-weight="700" letter-spacing="1.8" fill="#909090">PACE</text><text data-pn="1" x="0" y="7" text-anchor="middle" font-size="11" font-weight="700" letter-spacing=".2" fill="#989894">soon</text></g></g></g>'
      + '<text x="0" y="' + (CR + 22) + '" text-anchor="middle" font-size="' + f(subFs) + '" font-weight="500" fill="#9a9a96" transform="translate(160,150)">' + sub + '</text>'
      + '<text x="0" y="' + (CR + 38) + '" text-anchor="middle" font-size="11.5" font-weight="500" fill="#9a9a96" opacity=".9" transform="translate(160,150)">Pace still settling</text></svg>';
  }

  /* Dec 20 (owner): the movement card as the dashboard draws it: one shape, each movement in its own seat, sized against the other three (dash/mvshape.js does the maths; without it the labels fall back to a plain grid).
     items by movement: { k: 'out', n: sessions of 5 } | { k: 'in' } | { k: 'live', v: '+1.20', up: true } */
  var MVN = 0;
  function mvShape(doc, items) {
    var M = root.SPMove, seats = M ? M.SEATS : MV, wrap = el(doc, 'div', M ? 'spm-mvw' : 'spm-mvl'), id = 'spmv' + (++MVN), geo = null;
    if (M) { geo = M.shape(seats.map(function (n) { var it = items[n] || { k: 'out', n: 0 }; return it.k === 'live' ? { pace: parseFloat(it.v) } : { pace: null, kind: it.k === 'out' ? 'out' : 'soon' }; }));
      var h = '<svg viewBox="0 0 ' + M.W + ' ' + M.H + '" aria-hidden="true"><defs><linearGradient id="' + id + 'u" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#9bd5ba"/><stop offset="1" stop-color="#2c7a55"/></linearGradient>'
        + '<linearGradient id="' + id + 'd" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#3c6957"/><stop offset="1" stop-color="#264639"/></linearGradient>'
        + '<linearGradient id="' + id + 'b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26272c"/><stop offset="1" stop-color="#131415"/></linearGradient></defs>';
      seats.forEach(function (n, i) { var c = geo[i], it = items[n] || { k: 'out' };
        h += it.k === 'out' ? '<path d="' + M.path(c.outer) + '" fill="#141516"/><path d="' + M.path(c.mid) + '" fill="none" stroke="#63646c" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="3 6"/>'
          : '<path d="' + M.path(c.outer) + '" fill="url(#' + id + (it.k === 'live' && it.up ? 'u' : 'd') + ')"/><path d="' + M.path(c.inner) + '" fill="url(#' + id + 'b)"/>'; });
      wrap.innerHTML = h + '</svg>'; }
    seats.forEach(function (n, i) { var it = items[n] || { k: 'out', n: 0 }, d = el(doc, 'div', 'spm-pat ' + (it.k === 'out' ? 'out' : it.k === 'live' ? 'in live' : 'in')); d.setAttribute('data-cov', n); d.appendChild(el(doc, 'span', 'hd', n));
      if (it.k === 'out') { var pp = el(doc, 'span', 'pips'); for (var q = 0; q < 5; q++) pp.appendChild(el(doc, 'i', q < it.n ? 'on' : '')); d.appendChild(pp); d.appendChild(el(doc, 'span', 'n5', it.n + ' of 5')); d.appendChild(el(doc, 'span', 'add', 'Add a lift \u203A')); }
      else if (it.k === 'live') { var val = el(doc, 'span', 'v' + (it.up ? ' up' : ''), it.v); val.style.fontSize = (geo ? Math.max(19, Math.min(36, geo[i].inr * 0.5)) : 22).toFixed(1) + 'px'; d.appendChild(val); }
      else d.appendChild(el(doc, 'span', 'sm', 'In your Index'));
      if (geo) { var c = geo[i], w = Math.max(40, 2 * c.inr - 6); d.style.left = (c.x - w / 2).toFixed(1) + 'px'; d.style.top = (c.y - w / 2).toFixed(1) + 'px'; d.style.width = d.style.height = w.toFixed(1) + 'px'; }
      wrap.appendChild(d); });
    return wrap;
  }

  /* landing only: the top of the Progress page, drawn the way the dashboard draws it (gauge geometry from dash/index.html: R 128, thickness 12, centre 160,150) */
  function mock(host, v) {
    v = v || {}; var doc = host.ownerDocument; css(doc); host.textContent = '';
    var svg = dialSvg(v);
    var root2 = el(doc, 'div', 'spm'), hero = el(doc, 'div', 'spm-hero'), top = el(doc, 'div', 'spm-top'); top.appendChild(el(doc, 'span', 'spm-cap', 'Pace Index')); top.appendChild(el(doc, 'span', 'spm-chip', v.chip || 'Opened today')); hero.appendChild(top);
    var g = el(doc, 'div', 'spm-g'); g.innerHTML = svg; hero.appendChild(g);
    var strip = el(doc, 'div', 'spm-strip'); if (!v.strip) strip.style.display = 'none'; (v.strip || []).forEach(function (x) { var d = el(doc, 'div'); d.appendChild(el(doc, 'span', null, x[0])); d.appendChild(el(doc, 'b', x[2] || null, x[1])); strip.appendChild(d); }); hero.appendChild(strip);
    /* Nov 22 (owner): what is in the Index shows on the movement cards right under the gauge, lit or greyed (no chip row) */
    var cov = el(doc, 'div', 'spm-card spm-mv'), cvh = el(doc, 'div', 'spm-mvh'); cvh.appendChild(el(doc, 'h4', null, 'Strength by movement')); cvh.appendChild(el(doc, 'small', null, 'Lit ones count in your Index')); cov.appendChild(cvh);
    var ci = {}; (v.cov || [['Squat', 1], ['Hinge', 0, 3], ['Push', 1], ['Pull', 0, 2]]).forEach(function (x) { ci[x[0]] = x[1] ? { k: 'in' } : { k: 'out', n: x[2] || 0 }; }); cov.appendChild(mvShape(doc, ci));
    var cd = el(doc, 'div', 'spm-card'); if (!v.pats) { cd.appendChild(el(doc, 'h4', null, 'Early Index')); cd.appendChild(el(doc, 'small', null, v.paceOn ? 'Your early pace starts ' + v.paceOn + '.' : 'Your early pace starts six weeks after your first workout.'));
      /* the rest of the unlock-day Progress page, as dash/index.html draws it (owner: no dead space under the gauge) */
      var best = el(doc, 'div', 'spm-card'); best.appendChild(el(doc, 'h4', null, 'Best strength sessions')); var bb = el(doc, 'div', 'spm-btn', 'See every session \u203A'); best.appendChild(bb);
      var trh = el(doc, 'div', 'spm-sec', 'Training'), tr = el(doc, 'div', 'spm-tiles'); (v.tiles || [['New bests, last 4 weeks', '3', 'of 9 lifts']]).forEach(function (x) { var d = el(doc, 'div', 'spm-tile'); d.appendChild(el(doc, 'span', null, x[0])); var bv = el(doc, 'b', null, x[1]); bv.appendChild(el(doc, 'small', null, ' ' + x[2])); d.appendChild(bv); tr.appendChild(d); });
      var trw = el(doc, 'div'); trw.appendChild(trh); trw.appendChild(tr);
      var lv = el(doc, 'div', 'spm-card'); lv.appendChild(el(doc, 'h4', null, 'Strength over time')); lv.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 300 90" style="display:block;width:100%;height:auto"><line x1="0" y1="70" x2="300" y2="70" stroke="#2a2b2e" stroke-dasharray="3 4"/><polyline points="4,70 40,70 80,69 120,70 160,68 200,69 240,67 280,66 296,66" fill="none" stroke="' + GREEN + '" stroke-width="2.2" stroke-linejoin="round"/><circle cx="296" cy="66" r="4" fill="' + GREEN + '"/><text x="4" y="86" font-size="10" fill="#9a9a96">First workout</text><text x="296" y="86" font-size="10" fill="#9a9a96" text-anchor="end">Today · 100.0</text></svg>');
      root2.appendChild(hero); root2.appendChild(cov); root2.appendChild(cd); root2.appendChild(best); root2.appendChild(trw); root2.appendChild(lv); host.appendChild(root2); return { gauge: g, chips: cov, stagger: [strip, cd, best, trw, lv] }; }
    var h = el(doc, 'h4', null, 'Strength by movement'); cd.appendChild(h); cd.appendChild(el(doc, 'small', null, '% a week, last 6 weeks'));
    var pi = {}; (v.pats || [['Squat', '+1.20', '0.45'], ['Hinge', '+0.62', '0.50'], ['Push', '+0.94', '0.40'], ['Pull', '+0.41', '0.38']]).forEach(function (p) { pi[p[0]] = { k: 'live', v: p[1], up: parseFloat(p[1]) > parseFloat(p[2]) }; }); cd.appendChild(mvShape(doc, pi));
    root2.appendChild(hero); root2.appendChild(cd); host.appendChild(root2);
    return { gauge: g, stagger: [strip, cd] };
  }
  root.SPUnlock = { play: play, mock: mock, reduced: reduced };
})(typeof self !== 'undefined' ? self : this);
