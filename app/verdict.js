/* The Build logger: last-time numbers and the post-workout verdict. Pure functions, no DOM, no engine, no network.
   Same estimator as the engine (adapters + build_data): best working set per session, 2+ working sets, singles and warm-ups out,
   Epley on reps + min(RIR, 2), reps past 10 earn half credit up to 16, blank effort earns zero credit.
   Verdict rule (Nov 4, approved; backtested in tests/early_value.py and two_in_row.py): up = beat the average of your last 3 sessions (or last time if fewer) by more than BAND percent,
   best = beat every earlier estimate AND is an up (Nov 5: unqualified bests are not shown), range = anything inside the band. There is no "weaker" here: early sessions swing too much (median 4.7%,
   p90 20%) and about half of early drops bounce back, so a drop is only called once the engine has noise bands (after the Index gate). */
(function (root) {
  'use strict';
  var ISO = /\b(curl|raise|fly|flye|kickback|pushdown|shrug|calf|face pull|pullover|crunch|pec deck)\b|\b(leg|triceps|tricep) extension|wrist/i, BAND = 5, GATE = 5, MVS = ['Squat', 'Hinge', 'Push', 'Pull'];
  function effn(n) { return n <= 10 ? n : 10 + 0.5 * (Math.min(n, 16) - 10); }
  function work(r) { return String(r.set_type || 'normal').toLowerCase().indexOf('warm') !== 0 && (r.weight_lb || 0) > 0 && (r.reps || 0) >= 2; }
  function est(r) { var rir = (r.rir === null || r.rir === undefined) ? 0 : r.rir; return r.weight_lb * (1 + effn(r.reps + Math.min(rir, 2)) / 30); }
  function byDay(rows, exercise) {
    var m = {};
    rows.forEach(function (r) { if (r.exercise === exercise && work(r)) (m[r.date] = m[r.date] || []).push(r); });
    return m;
  }
  /* one estimate per session (a day with 2+ working sets), oldest first */
  function sessions(rows, exercise) {
    var m = byDay(rows, exercise);
    return Object.keys(m).sort().filter(function (d) { return m[d].length >= 2; }).map(function (d) {
      return { date: d, e1rm: Math.max.apply(null, m[d].map(est)), sets: m[d].length };
    });
  }
  /* the sets of the most recent day before `before` (YYYY-MM-DD), for the LAST column; null when there is none */
  function lastTime(rows, exercise, before) {
    var m = byDay(rows, exercise), ds = Object.keys(m).filter(function (d) { return !before || d < before; }).sort();
    if (!ds.length) return null;
    var d = ds[ds.length - 1];
    return { date: d, sets: m[d].slice().sort(function (a, b) { return (a.set_index || 0) - (b.set_index || 0); }).map(function (r) { return { weight_lb: r.weight_lb, reps: r.reps, rir: r.rir }; }) };
  }
  /* the verdict for one finished workout day: one entry per exercise worked that day */
  function verdict(rows, date) {
    var names = {}, out = [], noEffort = 0;
    rows.forEach(function (r) { if (r.date === date && work(r)) { names[r.exercise] = 1; if (r.rir === null || r.rir === undefined) noEffort++; } });
    Object.keys(names).sort().forEach(function (ex) {
      var s = sessions(rows, ex), i = -1;
      for (var k = 0; k < s.length; k++) if (s[k].date === date) i = k;
      if (i < 0) { out.push({ exercise: ex, label: 'few', now: null }); return; }          // fewer than 2 working sets today: nothing to estimate
      if (i === 0) { out.push({ exercise: ex, label: 'first', now: s[0].e1rm, prev: null, pct: null, sessions: 1 }); return; }
      var prev = s[i - 1].e1rm, best = Math.max.apply(null, s.slice(0, i).map(function (x) { return x.e1rm; })), now = s[i].e1rm;
      var win = s.slice(Math.max(0, i - 3), i), base = win.reduce(function (a, x) { return a + x.e1rm; }, 0) / win.length, pct = (now / base - 1) * 100;   // Nov 5: compared with the average of your last 3 sessions (backtest: 65% of up calls real vs 56% against the last session alone)
      var label = now > best && pct > BAND ? 'best' : pct > BAND ? 'up' : 'range';
      // Nov 5: 'down' only for a lift with 6+ sessions, and only when today is below the average of the last 3 by more than that lift's own normal range (1.6 x its session-to-session SD, never under BAND). Early sessions swing too much to call a drop.
      if (label === 'range' && i + 1 >= 6) { var nz = noise(rows.filter(function (r) { return r.date < date; }), ex), lim = Math.max(BAND, 1.6 * (nz ? nz.sd : 0)); if (pct < -lim) label = 'down'; }   // 'best' only when it is a real one: above every earlier session AND clear of the recent average by more than the noise band
      out.push({ exercise: ex, label: label, now: now, prev: prev, pct: pct, sessions: i + 1 });
    });
    var c = { best: 0, up: 0, range: 0, down: 0, first: 0, few: 0 }; out.forEach(function (v) { c[v.label]++; });
    return { date: date, lifts: out, counts: c, noEffort: noEffort,
             headline: (function () { if ((c.best || c.up) && c.down) return 'Mixed session'; return c.best ? 'New best' : c.up > 0 ? 'Stronger than your recent sessions' : c.down ? 'Below your usual on ' + (c.down === 1 ? 'one lift' : c.down + ' lifts') : (c.range ? 'In your normal range' : (c.first ? 'Starting numbers saved' : 'Saved')); })() };
  }
  /* Early read (Nov 5): variations of a movement are pooled by comparing each lift with its OWN first session, so a leg press and a squat can share one trend.
     Noise is the typical session-to-session scatter (robust, from the lifts' own history); the band shrinks as sqrt(2/n). It "settles" when the band is under BAND. */
  function med(a) { var b = a.slice().sort(function (x, y) { return x - y; }), n = b.length; return n ? (n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2) : null; }
  function addDays(iso, d) { var t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + d); return t.toISOString().slice(0, 10); }
  function early(rows, moves, today) {
    today = today || new Date().toISOString().slice(0, 10);
    var names = {}, firstDay = null;
    (rows || []).forEach(function (r) { if (moves && moves[r.exercise] && !ISO.test(r.exercise)) names[r.exercise] = 1; if (work(r) && (!firstDay || r.date < firstDay)) firstDay = r.date; });
    var per = {}, chg = [], bnd = [];
    MVS.forEach(function (m) {
      var ex = Object.keys(names).filter(function (n) { return moves[n] === m; }).map(function (n) { return { n: n, s: sessions(rows, n) }; }).filter(function (x) { return x.s.length >= 1; });
      var dates = {}; ex.forEach(function (x) { x.s.forEach(function (q) { dates[q.date] = 1; }); });
      var ds = Object.keys(dates).sort(), n = ds.length; if (!n) return;
      var diffs = []; ex.forEach(function (x) { for (var i = 1; i < x.s.length; i++) diffs.push(100 * (x.s[i].e1rm / x.s[i - 1].e1rm - 1)); });
      var multi = ex.filter(function (x) { return x.s.length >= 2; });
      var cur = multi.map(function (x) { return 100 * (x.s[x.s.length - 1].e1rm / x.s[0].e1rm - 1); });
      var md = med(diffs), assumed = diffs.length < 3, sd = assumed ? 4 : 1.4826 * med(diffs.map(function (d) { return Math.abs(d - md); })) / Math.SQRT2;
      sd = Math.max(sd, 1.5);
      var band = 1.96 * sd * Math.sqrt(2 / Math.max(n, 2)), need = Math.max(GATE, Math.ceil(2 * Math.pow(1.96 * sd / BAND, 2)));
      var recent = ds.filter(function (d) { return d >= addDays(today, -28); }).length, rate = Math.max(recent / 4, 0.5);
      var left = Math.max(0, need - n), settle = left ? addDays(today, Math.ceil(left / rate * 7)) : null;
      per[m] = { sessions: n, change: cur.length ? med(cur) : null, band: band, sd: sd, assumed: assumed, settled: band <= BAND, need: need, settle: settle, variants: ex.length };
      if (cur.length && n >= 3) { chg.push(per[m].change); bnd.push(band); }
    });
    var settles = MVS.map(function (m) { return per[m] ? per[m].settle : null; }).filter(Boolean).sort();
    return { per: per, change: chg.length >= 2 ? med(chg) : null, band: bnd.length >= 2 ? med(bnd) : null,   /* one movement is not your strength: a headline needs two or more */ settle: settles.length ? settles[settles.length - 1] : null,
             indexDate: firstDay ? addDays(firstDay, 91) : null };
  }
  /* Normal range (Nov 5): how far this lift's estimate typically moves between two sessions, from its own history (robust SD of the session-to-session % changes).
     Literature check: formal 1RM test-retest CV has a median of about 4.2% (Grgic 2020), so about 6% between two sessions is normal. Needs 4+ sessions. */
  function noise(rows, exercise) {
    var s = sessions(rows, exercise); if (s.length < 4) return null;
    var d = []; for (var i = 1; i < s.length; i++) d.push(100 * (s[i].e1rm / s[i - 1].e1rm - 1));
    var m = med(d), sd = 1.4826 * med(d.map(function (x) { return Math.abs(x - m); }));
    return { sd: Math.max(sd, 1.5), n: s.length };
  }
  /* Record bar (Nov 17; Nov 22 one rule with the engine): a new best counts only when it beats the old best by more than the lift's noise band, in %.
     engineBand is the engine's own band for the lift (lifts[].band42), passed in once the Index has scored it, and then it is the bar.
     Before that the lift's own normal range stands in (noise, in %); lifts with fewer than 4 sessions have no range yet, so they use BAND. */
  function recordPct(rows, exercise, engineBand) { if (engineBand != null && isFinite(engineBand) && engineBand > 0) return +engineBand; var nz = noise(rows, exercise); return nz ? nz.sd : BAND; }
  /* Rep targets (Nov 5): the weight that would fit r reps with 2 in reserve, inverting the same estimator, from the average of your last 3 sessions. */
  function repTargets(rows, exercise, reps) {
    var s = sessions(rows, exercise); if (!s.length) return null;
    var win = s.slice(-3), e = win.reduce(function (a, x) { return a + x.e1rm; }, 0) / win.length;
    return { e1rm: e, sessions: s.length, targets: (reps || [5, 8, 10, 12]).map(function (r) { return { reps: r, w: e / (1 + effn(r + 2) / 30) }; }) };
  }
  root.BuildVerdict = { noise: noise, recordPct: recordPct, repTargets: repTargets, early: early, BAND: BAND, GATE: GATE, effn: effn, work: work, est: est, sessions: sessions, lastTime: lastTime, verdict: verdict };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.BuildVerdict;
})(typeof self !== 'undefined' ? self : this);
