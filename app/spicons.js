/* Pace Index icons: generated, never hand-drawn per exercise.
   exercise(info) -> 40px tile: movement glyph on a movement color, equipment badge in the corner.
   body(side, data) -> front or back figure; each muscle region carries data-muscle, fill = sets this week, color = strength trend. */
(function () {
  var MOVE = {
    Squat: { c: '#4f9bd9', g: '<path d="M12 4v9M8 9.5l4 4 4-4M5 19h14"/>' },
    Hinge: { c: '#a07ad6', g: '<path d="M5 6l7 8h8"/><circle cx="12" cy="14" r="1.6"/><path d="M5 19h14"/>' },
    Push: { c: '#e0793f', g: '<path d="M4 12h11M11 8l4 4-4 4M19.5 5v14"/>' },
    Pull: { c: '#2fb5a3', g: '<path d="M20 12H9M13 8l-4 4 4 4M4.5 5v14"/>' },
    Core: { c: '#d4a72c', g: '<rect x="8" y="4" width="8" height="16" rx="3"/><path d="M8 9.5h8M8 14.5h8M12 4v16"/>' },
    Carry: { c: '#8a8f98', g: '<rect x="5" y="9" width="14" height="10" rx="2"/><path d="M9 9V6.5h6V9"/>' },
    Cardio: { c: '#d9586b', g: '<path d="M3 12h4l2-5 4 10 2-5h6"/>' },
    Power: { c: '#c98a3a', g: '<path d="M13 3L6 13h5l-1 8 7-10h-5z"/>' }
  };
  var EQ = {
    Barbell: '<path d="M1.5 6h9M3 3.5v5M9 3.5v5"/>', Dumbbell: '<path d="M3.5 6h5M2.5 4v4M9.5 4v4"/>', Cable: '<circle cx="6" cy="3.8" r="2.2"/><path d="M6 6v4.5"/>',
    Machine: '<rect x="2" y="2" width="8" height="8" rx="1.5"/><path d="M2 6h8"/>', 'Smith Machine': '<path d="M2.5 1.5v9M9.5 1.5v9M1.5 5h9"/>',
    Kettlebell: '<circle cx="6" cy="7" r="3"/><path d="M4.3 4.3a2 2 0 0 1 3.4 0"/>', Bodyweight: '<circle cx="6" cy="3.2" r="1.7"/><path d="M6 5v3.5M3.5 10.5L6 8.5l2.5 2"/>',
    Plate: '<circle cx="6" cy="6" r="4.2"/><circle cx="6" cy="6" r="1"/>', Cardio: '<path d="M2 6h2l1.3-2.5 2 5 1.2-2.5H10"/>'
  };
  function moveOf(i) {
    var mv = i.movement || '', g = (i.m && i.m[0]) || '', k = i.k || '', n = i.name || '';
    if (g === 'Cardio' || k === 'dt') return 'Cardio';
    if (k === 'wd') return 'Carry';
    if (/clean|snatch|jerk|thruster|swing|slam|jump|burpee|get up|man maker|tire/i.test(n)) return 'Power';
    if (mv && MOVE[mv]) return mv;
    if (g === 'Abs') return 'Core';
    if (/Quads|Glutes|Calves/.test(g)) return 'Squat';
    if (/Hamstrings/.test(g)) return 'Hinge';
    if (/Back|Biceps|Forearms/.test(g)) return 'Pull';
    return 'Push';
  }
  /* exercise tile: a small body with the muscles it works lit up (front or back view, cropped to the area). Cardio keeps a pulse glyph. */
  var COARSE = { Chest: ['Chest'], Back: ['Lats', 'Upper back'], Shoulders: ['Front delts', 'Side delts'], Biceps: ['Biceps'], Triceps: ['Triceps'], Forearms: ['Forearms'], Quads: ['Quads'], Hamstrings: ['Hamstrings'], Glutes: ['Glutes'], Calves: ['Calves'], Abs: ['Abs', 'Obliques'] };
  var BACKONLY = { Lats: 1, 'Upper back': 1, 'Upper traps': 1, 'Lower back': 1, 'Rear delts': 1, Triceps: 1, Glutes: 1, Hamstrings: 1, Abductors: 1 };
  var LEGS = { Quads: 1, Hamstrings: 1, Glutes: 1, Calves: 1, Adductors: 1, Abductors: 1 }, CORE = { Abs: 1, Obliques: 1, Serratus: 1, 'Lower back': 1 };
  function lit(i) {
    var fm = i.fm, out = {};
    if (fm && Object.keys(fm).length) { Object.keys(fm).forEach(function (k) { out[k] = fm[k] >= 1 ? 1 : 0.5; }); return out; }
    ((i.m || []).slice(0, 2)).forEach(function (g, n) { (COARSE[g] || []).forEach(function (k) { out[k] = n ? 0.5 : 1; }); });
    return out;
  }
  /* opt: { tone: 'up' (jade instead of orange), focus: a muscle to light when the catalog does not know the lift } (Nov 22 muscle sheet) */
  function exercise(i, size, opt) {
    i = i || {}; opt = opt || {}; var s = size || 40, mv = moveOf(i), M = MOVE[mv], g0 = (i.m && i.m[0]) || '';
    var L = lit(i), keys = Object.keys(L); if (opt.focus) { if (!keys.length) L[opt.focus] = 1; else { keys.forEach(function (k) { if (L[k] >= 1 && k !== opt.focus) L[k] = 0.5; }); L[opt.focus] = 1; } keys = Object.keys(L); }
    if (mv === 'Cardio' || !keys.length) {
      return '<svg class="spi" width="' + s + '" height="' + s + '" viewBox="0 0 40 40" aria-hidden="true"><rect x="0.5" y="0.5" width="39" height="39" rx="11" fill="' + M.c + '" fill-opacity=".16" stroke="' + M.c + '" stroke-opacity=".45"/><g transform="translate(6.5 6.5) scale(1.05)" fill="none" stroke="' + M.c + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + M.g + '</g></svg>';
    }
    var prim = keys.filter(function (k) { return L[k] >= 1; }); if (!prim.length) prim = keys;
    var back = prim.filter(function (k) { return BACKONLY[k]; }).length > prim.length / 2 ? 'back' : 'front';
    var area = prim.every(function (k) { return LEGS[k]; }) ? '18 126 84 108' : prim.every(function (k) { return CORE[k]; }) ? '15 58 90 90' : prim.some(function (k) { return LEGS[k]; }) && prim.some(function (k) { return !LEGS[k]; }) ? '-65 0 250 250' : '8 36 104 104';
    var hot = opt.tone === 'up' ? 'up' : 'hot', warm = opt.tone === 'up' ? 'up' : 'warm'; var data = {}; keys.forEach(function (k) { data[k] = { fill: L[k] >= 1 ? 1 : 0.15, tone: L[k] >= 1 ? hot : warm }; });
    var inner = body(back, data, { inner: true }).replace('fill="#2c2723"', 'fill="#47423d"');
    return '<svg class="spi" width="' + s + '" height="' + s + '" viewBox="0 0 40 40" aria-hidden="true"><rect x="0.5" y="0.5" width="39" height="39" rx="11" fill="#1b1c1e" stroke="#ffffff" stroke-opacity=".12"/><svg x="2" y="2" width="36" height="36" viewBox="' + area + '" preserveAspectRatio="xMidYMid meet">' + inner + '</svg></svg>';
  }
  /* body regions, viewBox 0 0 120 250; mirrored pairs share a muscle name.
     Nov 22 v2 (owner sent a classic anatomy chart as the reference; the first redraw was rejected): a full figure in a dark warm skin tone, each muscle an
     anatomically shaped plate with light tendon edges, fiber hatching that follows the muscle's direction and soft volume shading, like a muscle chart
     redrawn for a dark app. Left side drawn by hand and mirrored. Same 19 keys, same data-muscle regions, same fills. */
  var E = function (cx, cy, rx, ry, rot) { return { e: [cx, cy, rx, ry, rot || 0] }; };
  var P = function (d, a) { return { d: d, a: a == null ? 0 : a }; };
  function MR(d) { var i = 0; return d.replace(/-?\d+(\.\d+)?/g, function (n) { var v = (i++ % 2 === 0) ? 120 - parseFloat(n) : parseFloat(n); return String(Math.round(v * 10) / 10); }); }
  var LR = function (d, a) { a = a || 0; return [P(d, a), P(MR(d), -a)]; };   /* a: fiber angle, mirrored on the right side */
  var cat = function () { var o = []; for (var i = 0; i < arguments.length; i++) o = o.concat(arguments[i]); return o; };
  var FRONT = {
    'Side delts': LR('M26.4 57.6C22.6 60.6 20.4 66.4 20.8 73.6C23.4 72 25.6 68.2 26.8 63.8C27 61.6 26.8 59.6 26.4 57.6Z', 0),
    'Front delts': LR('M38.6 54.8C32.6 52.8 27.4 55.8 25.6 61.6C25.1 66.6 26.6 70.8 29.2 74.2C31.4 67.8 34.8 61.2 39 57.8Z', 12),
    Chest: LR('M59.2 53.2C50.6 51.2 43 52 37.8 55.8C34.4 59 33.8 65.2 35.8 70.2C39.4 76.4 49.2 79.2 59.2 76.6Z', 72),
    Serratus: LR('M37.2 72.6C35.8 77.4 35.9 83.2 37.4 88.6L40.8 86.6L39.4 83.8L42.8 81.8L41 78.8L44.4 77.2C41.8 75.8 39.4 74.2 37.2 72.6Z', 60),
    Biceps: LR('M29.6 76.8C25 79.8 22 86.8 21.8 94.8C21.9 100.6 24.4 103.8 27 102.8C29.6 96.4 30.9 88.4 30.9 81Z', 4),
    Forearms: LR('M21.4 105.2C17.4 111.2 15.4 120.2 15 130C15.5 134 18 134.6 19.6 131.2C21.6 123.2 24.1 115.2 26.1 108.2C24.9 105.2 23 104.2 21.4 105.2Z', 14),
    Obliques: LR('M52.4 88.4C47 88.4 43 90.4 40.6 93.8C39 100.2 39.3 108.2 41 115.2C43 122.2 47 127.4 52.8 130.6C53 117.4 52.6 101.4 52.4 88.4Z', -38),
    Abs: [P('M54 79H66C67 92 67.1 106 66.3 118C65.1 127 62.6 132 60 133.6C57.4 132 54.9 127 53.7 118C52.9 106 53 92 54 79Z', 0)],
    Quads: LR('M42 138C37.4 148 36.4 163 37.8 177C39.2 189 42.6 197 46.6 201C50.6 201.6 53.6 198.6 55.6 193C57 183 57 168 55 156C53 148 48.6 141 42 138Z', 8),
    Adductors: LR('M54 145C57.5 150 59.3 160 59.4 170C59.2 177 58 182 56.6 185.5C56.6 172 55.8 157 54 145Z', -10),
    Calves: cat(LR('M41.4 207C38.7 214 38.4 224 41 233C43.2 234 45.2 227 45.4 219C45.3 213 43.8 208.5 41.4 207Z', 4), LR('M53 207C55.5 213 56 222 54.2 231C52 232 50.6 225 50.6 218C50.8 212.5 51.6 208.8 53 207Z', -4))
  };
  var BACK = {
    'Upper traps': LR('M60 33C58.4 39 55.4 43 50.4 46C44.4 49 38.4 51 34.6 55C42.4 56.6 50.4 60.2 56.2 66.2L60 70.4Z', 58),
    'Upper back': LR('M60 72.6C55 67 48 62.4 41.2 61.4C41.6 68.4 45 76.2 50.6 83.2C54.6 88.2 58 93.2 60 99.2Z', 80),
    'Rear delts': LR('M39 56C33 55 28 57 25.8 63C25.3 68 26.8 72 29 75.5C32 69.5 35.6 63.8 40.5 60.5Z', 32),
    'Side delts': LR('M26.4 57.6C22.6 60.6 20.4 66.4 20.8 73.6C23.4 72 25.6 68.2 26.8 63.8C27 61.6 26.8 59.6 26.4 57.6Z', 0),
    Lats: LR('M40.5 64C37.5 72 36.5 83 37.5 94C38.8 105 42.5 113 48.5 119C53 113 56 105 58.4 97C53 90 47 83 44 75C42.6 71 41.4 67 40.5 64Z', -48),
    'Lower back': LR('M57.6 100.6C55.2 108.6 54.4 117.6 55.2 126.2C56.8 128.2 58.3 128.8 59.4 127.8L59.4 101.6Z', 0),
    Triceps: LR('M28.5 76C23.6 79 20.6 87 20.6 96C21 102 23.8 105 27 103.5C29.2 97.5 30.4 88 30.4 80Z', 0),
    Forearms: LR('M21.4 105.2C17.4 111.2 15.4 120.2 15 130C15.5 134 18 134.6 19.6 131.2C21.6 123.2 24.1 115.2 26.1 108.2C24.9 105.2 23 104.2 21.4 105.2Z', -14),
    Abductors: LR('M38.5 125C36.5 129 36 134 37 138.5C39.2 133.5 43 129.2 48 127C44.2 124.6 40.6 124.2 38.5 125Z', 70),
    Glutes: LR('M59.4 127.4C52 125.8 44 127.8 39 133.8C36 139.8 36.8 148.2 40.8 153.6C46 158.2 53.6 158.4 59.4 154.2Z', -58),
    Hamstrings: LR('M40.5 159C37.8 169 38 183 41 194.5C43 200.5 46 203.5 49 204.5C52.4 200.5 55.2 192.5 56.2 182.5C57.2 172.5 56.6 164.5 55.4 158.5C50.4 160.3 45.4 160.3 40.5 159Z', 0),
    Calves: cat(LR('M42.4 208C38.6 214 38.2 226 42 234C44.2 236.2 47 234.4 48 228.4C49 220.4 48.2 212.4 46.4 208.2C45.2 207.2 43.6 207.2 42.4 208Z', 0), LR('M50 208.2C53.2 212 55.8 220 55.2 228.2C54.2 234.2 51.2 236.2 49.2 232.2C48.2 224.4 48.4 214.4 50 208.2Z', 0))
  };
  /* the figure: athletic proportions, arms clear of the torso, hands, knees and feet, in a dark warm skin tone */
  var SKIN = '#2c2723', SKINL = '#3e3731';
  var HALF = 'M60 39.5L54.5 39.5C54.4 43.6 52.4 45.8 48 47C40 49 32 51 28 55C23 59 21 66 20.8 74C20 84 19 92 18 100C17 110 15 120 14 130C13 136 12.2 142 12.8 148C13.8 152.6 18 152.6 19 148.4C20 142 21 136 22 130C24 120 26 110 27.2 100C28 94 29 88 30.6 83.6C31.6 81.8 32.8 80.6 34 80C35 92 36 104 38 116C38.4 124 36.4 130 36 136C35 150 35.8 165 37.6 180C38.8 192 40.2 200 40.8 208C39.6 216 38.4 226 41 236L43.6 243.6C45 248 52 248.4 53.2 244L54.4 236.4C55.8 226 56.6 214 55.6 206C56.2 196 57.2 186 58.2 176L60 159Z';
  var SHAPE = '<path d="' + HALF + '"/><path d="' + MR(HALF) + '"/><path d="M54 30C54.6 35 54.6 39 54.2 42H65.8C65.4 39 65.4 35 66 30Z"/><ellipse cx="60" cy="21.5" rx="10.6" ry="12.8"/>';
  var SIL = '<g fill="' + SKIN + '" stroke="' + SKINL + '" stroke-width="1.2" stroke-linejoin="round">' + SHAPE + '</g><g fill="' + SKIN + '">' + SHAPE + '</g>';   /* outline drawn under the fill, so the mirror seam never shows */
  /* skin-side detail: collarbones, knees, wrists, ankles; muscle-side detail: the six-pack, linea alba, spine, hamstring seams */
  var SK = ' fill="none" stroke="' + SKINL + '" stroke-width=".8" stroke-linecap="round" pointer-events="none"', GAP = ' fill="none" stroke="' + SKIN + '" stroke-opacity=".85" stroke-width="1" stroke-linecap="round" pointer-events="none"';
  var DETAIL = {
    front: '<g' + SK + '><path d="M58.6 50.4C52 49.6 45 50.4 38.6 53.4"/><path d="' + MR('M58.6 50.4C52 49.6 45 50.4 38.6 53.4') + '"/><path d="M42.4 202.6C44.6 205.8 48.6 206.2 51.2 203.6"/><path d="' + MR('M42.4 202.6C44.6 205.8 48.6 206.2 51.2 203.6') + '"/><path d="M14.6 136.4L19.6 137.4"/><path d="' + MR('M14.6 136.4L19.6 137.4') + '"/><path d="M42.6 239.6L52.6 239.8"/><path d="' + MR('M42.6 239.6L52.6 239.8') + '"/></g>'
      + '<g' + GAP + '><path d="M60 79.6V132"/><path d="M54.2 89.4C57.4 90.6 62.6 90.6 65.8 89.4M53.8 100.4C57.4 101.6 62.6 101.6 66.2 100.4M53.8 111.2C57.4 112.4 62.6 112.4 66.2 111.2"/><path d="M46.8 150C48.6 162 49.8 176 50 190"/><path d="' + MR('M46.8 150C48.6 162 49.8 176 50 190') + '"/></g>',
    back: '<g' + SK + '><path d="M42.4 204.4C44.8 206.4 48 206.6 50.6 205"/><path d="' + MR('M42.4 204.4C44.8 206.4 48 206.6 50.6 205') + '"/><path d="M14.6 136.4L19.6 137.4"/><path d="' + MR('M14.6 136.4L19.6 137.4') + '"/><path d="M43.4 240.4C46 241.4 50 241.4 52.4 240.4"/><path d="' + MR('M43.4 240.4C46 241.4 50 241.4 52.4 240.4') + '"/></g>'
      + '<g' + GAP + '><path d="M60 46V128"/><path d="M48.2 162.6C48.6 174 48.8 186 48.4 198.4"/><path d="' + MR('M48.2 162.6C48.6 174 48.8 186 48.4 198.4') + '"/></g>'
  };
  var TONE = { up: '#3fae7a', flat: '#8f949b', down: '#e06a30', hot: '#ff8a3d', warm: '#d9a066' };
  var UID = 0;
  function body(side, data, opts) {
    var R = side === 'back' ? BACK : FRONT, out = '', fib = '', d = data || {}, inner = !!(opts && opts.inner), u = 'spb' + (++UID), angles = {};
    Object.keys(R).forEach(function (m) {
      var am = (opts && opts.alias && opts.alias[m]) || m;   /* Dec 15: a region can stand in for another muscle (the trapezius reads as Upper back in the program builder) */
      var x = d[am] || {}, has = x.fill != null || x.tone, col = x.tone ? TONE[x.tone] : '#5b5f66', op = has ? (0.34 + 0.66 * Math.max(0, Math.min(1, x.fill == null ? 0.5 : x.fill))) : 0.22;
      if (x.dim) { col = '#5b5f66'; op = 0.1; }   /* Nov 22: its movement is not in the Index yet */
      var sel = opts && opts.sel === am;
      R[m].forEach(function (s) {
        var a = ' data-muscle="' + am + '" fill="' + col + '" fill-opacity="' + op.toFixed(2) + '"' + (sel ? ' stroke="#f4f1ec" stroke-width="1.4"' : x.dim ? ' stroke="#6a6e75" stroke-width=".6" stroke-dasharray="2 2" data-dim="1"' : ' stroke="#d8d2c8" stroke-opacity=".38" stroke-width=".8"');
        out += s.e ? '<ellipse cx="' + s.e[0] + '" cy="' + s.e[1] + '" rx="' + s.e[2] + '" ry="' + s.e[3] + '" transform="rotate(' + s.e[4] + ' ' + s.e[0] + ' ' + s.e[1] + ')"' + a + '/>' : '<path d="' + s.d + '"' + a + '/>';
        if (!inner && s.d && !x.dim) { var k = String(s.a || 0).replace('-', 'm'); angles[k] = s.a || 0; fib += '<path d="' + s.d + '" fill="url(#' + u + 'f' + k + ')" pointer-events="none"/><path d="' + s.d + '" fill="url(#' + u + 'sh)" pointer-events="none"/>'; }
      });
    });
    if (inner) return SIL + out;
    /* fiber hatching (thin light lines along the muscle) and volume (lit from above) over any fill */
    var defs = '<defs><radialGradient id="' + u + 'sh" cx=".35" cy=".25" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></radialGradient>';
    Object.keys(angles).forEach(function (k) { defs += '<pattern id="' + u + 'f' + k + '" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(' + angles[k] + ')"><path d="M.4 0V1.6" stroke="#fff" stroke-opacity=".13" stroke-width=".32"/></pattern>'; });
    defs += '</defs>';
    var det = DETAIL[side === 'back' ? 'back' : 'front'];
    return '<svg class="spbody" viewBox="0 0 120 250" role="img" aria-label="' + (side === 'back' ? 'Back' : 'Front') + ' muscles">' + defs + SIL + out + fib + det + '</svg>';
  }
  window.SPIcon = { exercise: exercise, body: body, moveOf: moveOf, MOVE: MOVE, FRONT: Object.keys(FRONT), BACK: Object.keys(BACK) };
})();
