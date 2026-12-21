/* Strength by movement, drawn as one shape (owner, Dec 20). Four cells, one per movement, in fixed seats: Squat top left, Pull top right, Hinge bottom left,
   Push bottom right. A cell's size comes from its pace against the other three (their mean, over their spread, with a floor on the spread so near-equal paces
   draw near-equal cells), so the whole shape reflows when any one moves. The seams are weighted bisectors between the seats, the outline is their soft union,
   and every corner is a true arc. Pure maths, no DOM: the dashboard draws what this returns and tests run it in Node. No pace, band or Index number reads it. */
(function (root) {
  var W = 326, H = 284, N = 132, SEATS = ['Squat', 'Pull', 'Hinge', 'Push'];
  function shape(cells, step) {
    var h = step || 2, g = 2.75, rimw = 5.5, K = 48, TAU = 0.45, TR = 140, RK = 0.5, RLO = 12, RHI = 28, BIAS = 8;
    var BASE = [[102, 104], [214, 112], [140, 206], [240, 208]];
    var live = cells.filter(function (c) { return c.pace != null; });
    var mean = 0, lo = Infinity, hi = -Infinity;
    live.forEach(function (c) { mean += c.pace / live.length; lo = Math.min(lo, c.pace); hi = Math.max(hi, c.pace); });
    var spread = Math.max(hi - lo, 0.6);
    var r = cells.map(function (c) { return c.pace != null ? Math.max(49, 59 * (1 + 0.4 * (c.pace - mean) / spread)) : c.kind === 'out' ? 48 : 56; });
    // seats: springs between neighbours, from the same start every time, so the layout is a smooth function of the sizes
    var p = BASE.map(function (b) { return [b[0], b[1]]; });
    var side = [[0, 1, 0.80], [0, 2, 0.86], [1, 3, 0.85], [2, 3, 1.0], [0, 3, -1], [1, 2, -1]];
    for (var it = 0; it < 300; it++) {
      var f = [[0, 0], [0, 0], [0, 0], [0, 0]];
      side.forEach(function (s) {
        var i = s[0], j = s[1], dx = p[j][0] - p[i][0], dy = p[j][1] - p[i][1], L = Math.hypot(dx, dy), t = (s[2] < 0 ? 1 : s[2]) * (r[i] + r[j]);
        if (s[2] < 0 && L >= t) return;
        var q = (L - t) * 0.25 / L; f[i][0] += dx * q; f[i][1] += dy * q; f[j][0] -= dx * q; f[j][1] -= dy * q;
      });
      for (var i = 0; i < 4; i++) { p[i][0] += f[i][0]; p[i][1] += f[i][1]; }
    }
    var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (var i = 0; i < 4; i++) { x0 = Math.min(x0, p[i][0] - r[i]); x1 = Math.max(x1, p[i][0] + r[i]); y0 = Math.min(y0, p[i][1] - r[i]); y1 = Math.max(y1, p[i][1] + r[i]); }
    var sx = W / 2 - 4 - (x0 + x1) / 2, sy = H / 2 + 4 - (y0 + y1) / 2, tx = 0, ty = 10;
    for (var i = 0; i < 4; i++) { p[i][0] += sx; p[i][1] += sy; tx += p[i][0] / 4; ty += p[i][1] / 4; }
    // seams: weighted bisector between two seats is a circle (or a line when sizes match)
    var PAIRS = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
    var seam = PAIRS.map(function (pr) {
      var a = pr[0], b = pr[1], flip = 1; if (r[a] > r[b]) { a = pr[1]; b = pr[0]; flip = -1; }
      var k = r[a] / r[b], k2 = k * k, A = p[a], B = p[b], d = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (1 - k2 < 1e-5) return { line: 1, flip: flip, mx: (A[0] + B[0]) / 2, my: (A[1] + B[1]) / 2, nx: (B[0] - A[0]) / d, ny: (B[1] - A[1]) / d };
      return { line: 0, flip: flip, cx: (A[0] - k2 * B[0]) / (1 - k2), cy: (A[1] - k2 * B[1]) / (1 - k2), R: k * d / (1 - k2) };
    });
    var nx = W / h + 1, ny = Math.round(H / h) + 1, n = nx * ny, fo = new Float32Array(n), fgx = new Float32Array(n), fgy = new Float32Array(n), cs = PAIRS.map(function () { return new Float32Array(n); }), cgx = PAIRS.map(function () { return new Float32Array(n); }), cgy = PAIRS.map(function () { return new Float32Array(n); });
    for (var jy = 0; jy < ny; jy++) for (var ix = 0; ix < nx; ix++) {
      var X = ix * h, Y = jy * h, id = jy * nx + ix;
      if (ix === 0 || jy === 0 || ix === nx - 1 || jy === ny - 1) { fo[id] = 99; continue; }
      // outline: soft union of the four seats, normalised to a distance
      var e = [0, 0, 0, 0], se = 0, gx = 0, gy = 0, mn = Infinity, dd = [0, 0, 0, 0];
      for (var i = 0; i < 4; i++) { dd[i] = Math.hypot(X - p[i][0], Y - p[i][1]) || 1e-6; mn = Math.min(mn, dd[i] - r[i]); }
      for (var i = 0; i < 4; i++) { e[i] = Math.exp(-(dd[i] - r[i] - mn) / K); se += e[i]; }
      for (var i = 0; i < 4; i++) { gx += e[i] / se * (X - p[i][0]) / dd[i]; gy += e[i] / se * (Y - p[i][1]) / dd[i]; }
      var gl = Math.hypot(gx, gy) || 1e-6; fo[id] = (mn - K * Math.log(se) + BIAS) / Math.max(0.35, gl); fgx[id] = gx / gl; fgy[id] = gy / gl;
      // gentle twist so seams fold instead of running straight
      var dx = X - tx, dy = Y - ty, rho = Math.hypot(dx, dy) || 1e-6, a = TAU * (rho / TR - 0.5), ca = Math.cos(a), sa = Math.sin(a);
      var wx = dx * ca - dy * sa, wy = dx * sa + dy * ca, Xw = tx + wx, Yw = ty + wy, q = TAU / (TR * rho);
      for (var s = 0; s < 6; s++) {
        var S = seam[s], c, ux, uy;
        if (S.line) { ux = S.nx; uy = S.ny; c = (Xw - S.mx) * ux + (Yw - S.my) * uy; }
        else { var ex = Xw - S.cx, ey = Yw - S.cy, el = Math.hypot(ex, ey) || 1e-6; ux = ex / el; uy = ey / el; c = el - S.R; }
        var pn = -wy * ux + wx * uy, jx = ca * ux + sa * uy + q * dx * pn, jy2 = -sa * ux + ca * uy + q * dy * pn;
        var jl = Math.hypot(jx, jy2) || 1e-6; cs[s][id] = S.flip * c / Math.max(0.35, jl); cgx[s][id] = S.flip * jx / jl; cgy[s][id] = S.flip * jy2 / jl;
      }
    }
    var SIGN = [[[0, 1], [1, 1], [2, 1]], [[0, -1], [3, 1], [4, 1]], [[1, -1], [3, -1], [5, 1]], [[2, -1], [4, -1], [5, -1]]];
    function loop(F, lv) {
      var nb = new Map(), pt = new Map();
      function cross(k, i0, j0, i1, j1) {
        if (!pt.has(k)) { var a = F[j0 * nx + i0] - lv, b = F[j1 * nx + i1] - lv, t = a / (a - b); pt.set(k, [(i0 + (i1 - i0) * t) * h, (j0 + (j1 - j0) * t) * h]); }
        return k;
      }
      function link(a, b) { (nb.get(a) || nb.set(a, []).get(a)).push(b); (nb.get(b) || nb.set(b, []).get(b)).push(a); }
      for (var j = 0; j < ny - 1; j++) for (var i = 0; i < nx - 1; i++) {
        var A = F[j * nx + i] < lv, B = F[j * nx + i + 1] < lv, C = F[(j + 1) * nx + i + 1] < lv, D = F[(j + 1) * nx + i] < lv;
        if (A === B && B === C && C === D) continue;
        var E = [];
        if (A !== B) E.push(cross((j * nx + i) * 2, i, j, i + 1, j));
        if (B !== C) E.push(cross((j * nx + i + 1) * 2 + 1, i + 1, j, i + 1, j + 1));
        if (D !== C) E.push(cross(((j + 1) * nx + i) * 2, i, j + 1, i + 1, j + 1));
        if (A !== D) E.push(cross((j * nx + i) * 2 + 1, i, j, i, j + 1));
        if (E.length === 2) link(E[0], E[1]); else if (A) { link(E[0], E[1]); link(E[2], E[3]); } else { link(E[0], E[3]); link(E[1], E[2]); }
      }
      var best = [], seen = new Set();
      nb.forEach(function (_, k0) {
        if (seen.has(k0)) return; var out = [], prev = -1, k = k0;
        while (k != null && !seen.has(k)) { seen.add(k); out.push(pt.get(k)); var m = nb.get(k), nxt = m[0] !== prev && !seen.has(m[0]) ? m[0] : m[1]; prev = k; k = nxt; }
        if (out.length > best.length) best = out;
      });
      return best;
    }
    return cells.map(function (cell, i) {
      var sg = SIGN[i], F = new Float32Array(n), raw = 0;
      for (var id = 0; id < n; id++) { var m = Math.max(fo[id], sg[0][1] * cs[sg[0][0]][id], sg[1][1] * cs[sg[1][0]][id], sg[2][1] * cs[sg[2][0]][id]); F[id] = m; if (-m > raw) raw = -m; }
      var rh = Math.min(RHI, Math.max(RLO, RK * raw)), off = g + rh, best = 0;
      for (var id = 0; id < n; id++) {
        if (F[id] > 20) { F[id] = 20; continue; }
        var U = [fo[id] + off, sg[0][1] * cs[sg[0][0]][id] + off, sg[1][1] * cs[sg[1][0]][id] + off, sg[2][1] * cs[sg[2][0]][id] + off];
        var GX = [fgx[id], sg[0][1] * cgx[sg[0][0]][id], sg[1][1] * cgx[sg[1][0]][id], sg[2][1] * cgx[sg[2][0]][id]];
        var GY = [fgy[id], sg[0][1] * cgy[sg[0][0]][id], sg[1][1] * cgy[sg[1][0]][id], sg[2][1] * cgy[sg[2][0]][id]];
        var v = Math.max(U[0], U[1], U[2], U[3]);
        /* a corner is two edges meeting: the distance to it is exact, so rounding it gives a circular arc at any angle */
        if (v > -rh - 2) for (var a = 0; a < 3; a++) for (var b = a + 1; b < 4; b++) {
          var c = GX[a] * GX[b] + GY[a] * GY[b], ua = U[a], ub = U[b];
          if (c > -0.985 && c < 0.985 && ua - c * ub > 0 && ub - c * ua > 0) { var dq = Math.sqrt((ua * ua + ub * ub - 2 * c * ua * ub) / (1 - c * c)); if (dq > v) v = dq; }
        }
        v -= rh; F[id] = v; if (-v > best) best = -v;
      }
      var sw = 0, sxx = 0, syy = 0;
      for (var id = 0; id < n; id++) { var w = -F[id] - (best - 5); if (w > 0) { sw += w; sxx += w * (id % nx) * h; syy += w * Math.floor(id / nx) * h; } }
      return { outer: even(loop(F, 0)), inner: even(loop(F, -rimw)), mid: even(loop(F, -1.2)), x: sxx / sw, y: syy / sw, inr: best - rimw, r: r[i] };
    });
  }
  /* the same N points on every outline, clockwise from the top, so two shapes can be blended point for point */
  function even(pts) {
    if (!pts || pts.length < 3) return [];
    var a = 0, cx = 0, cy = 0, i, m = pts.length;
    for (i = 0; i < m; i++) { var p = pts[i], q = pts[(i + 1) % m]; a += p[0] * q[1] - q[0] * p[1]; cx += p[0] / m; cy += p[1] / m; }
    if (a < 0) pts = pts.slice().reverse();
    var s0 = 0, best = Infinity;
    for (i = 0; i < m; i++) { var dx = pts[i][0] - cx, dy = pts[i][1] - cy; if (dy < 0) { var k = Math.abs(dx) / -dy; if (k < best) { best = k; s0 = i; } } }
    var L = [0], tot = 0;
    for (i = 0; i < m; i++) { var u = pts[(s0 + i) % m], w = pts[(s0 + i + 1) % m]; tot += Math.hypot(w[0] - u[0], w[1] - u[1]); L.push(tot); }
    var out = [], j = 0;
    for (i = 0; i < N; i++) { var t = tot * i / N; while (j < m - 1 && L[j + 1] < t) j++; var f = (t - L[j]) / ((L[j + 1] - L[j]) || 1), u2 = pts[(s0 + j) % m], w2 = pts[(s0 + j + 1) % m]; out.push([u2[0] + (w2[0] - u2[0]) * f, u2[1] + (w2[1] - u2[1]) * f]); }
    return out;
  }
  function path(pts) {
    if (!pts || !pts.length) return 'M0 0';
    var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (var i = 1; i < pts.length; i++) d += 'L' + pts[i][0].toFixed(1) + ' ' + pts[i][1].toFixed(1);
    return d + 'Z';
  }
  /* blend two results of shape(): t = 0 is a, t = 1 is b */
  function mix(a, b, t) {
    var L = function (p, q) { return p.length !== q.length ? (t < 0.5 ? p : q) : p.map(function (u, i) { return [u[0] + (q[i][0] - u[0]) * t, u[1] + (q[i][1] - u[1]) * t]; }); };
    return a.map(function (c, i) { var d = b[i]; return { outer: L(c.outer, d.outer), inner: L(c.inner, d.inner), mid: L(c.mid, d.mid), x: c.x + (d.x - c.x) * t, y: c.y + (d.y - c.y) * t, inr: c.inr + (d.inr - c.inr) * t, r: c.r + (d.r - c.r) * t }; });
  }
  var api = { W: W, H: H, N: N, SEATS: SEATS, shape: shape, path: path, mix: mix };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SPMove = api;
})(typeof window !== 'undefined' ? window : this);
