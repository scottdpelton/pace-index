/* Weight units (Nov 25, owner: lifters can stay in kilograms).
   Pounds stay the stored unit everywhere (sets.weight_lb, sync, the engine). Kilograms are a display and entry unit only:
   convert what is typed on the way in, what is shown on the way out, and never compare or score in kilograms.
   One preference drives body weight and lifting: plan.unit ('lb' | 'kg') in thebuild:v1. */
(function () {
  var KG = 2.20462262, cache = null;
  function read() { try { var st = JSON.parse(localStorage.getItem('thebuild:v1') || 'null'), pu = st && st.plan && st.plan.unit; if (!pu) pu = localStorage.getItem('sp:unit'); return pu === 'kg' ? 'kg' : 'lb'; } catch (e) { return 'lb'; } }
  function u() { if (cache == null) cache = read(); return cache; }
  function kg() { return u() === 'kg'; }
  /* a number in the lifter's unit. Kilograms that sit on a quarter (100, 102.5, 101.25) read back exactly; a pound history read in kg shows one decimal (225 lb = 102.1 kg) */
  function w(lb) { if (lb == null || lb === '') return null; var x = +lb; if (!isFinite(x)) return null; if (!kg()) return Math.round(x * 100) / 100; var k = x / KG, q = Math.round(k * 4) / 4; return Math.abs(k - q) < 0.02 ? q : Math.round(k * 10) / 10; }
  function num(lb) { var v = w(lb); return v == null ? '' : String(v); }
  function lab() { return u(); }
  function fmt(lb) { var v = num(lb); return v === '' ? '' : v + ' ' + u(); }
  /* typed in the lifter's unit, stored in pounds; a typed kilogram value is kept exact to 0.01 kg so it reads back as typed */
  function toLb(v) { var x = +v || 0; return kg() ? x * KG : x; }
  /* pounds snapped to the lifter's grid: 0.01 lb, or the pound value of a weight that is a whole 0.01 kg */
  function snap(lb) { var x = +lb || 0; return kg() ? Math.round(x / KG * 100) / 100 * KG : Math.round(x * 100) / 100; }
  /* a load constant in pounds: the pound figure, or the pound value of the kilogram figure (steps, bars, plates) */
  function L(lbv, kgv) { return kg() ? kgv * KG : lbv; }
  /* a weight difference in the lifter's unit (no quarter snapping) */
  function d(lb) { var x = +lb || 0; return kg() ? Math.round(x / KG * 10) / 10 : Math.round(x * 10) / 10; }
  function set(unit) {
    var nu = unit === 'kg' ? 'kg' : 'lb';
    try { var st = JSON.parse(localStorage.getItem('thebuild:v1') || 'null'); if (st) { st.plan = st.plan || {}; st.plan.unit = nu; localStorage.setItem('thebuild:v1', JSON.stringify(st)); } else localStorage.setItem('sp:unit', nu); } catch (e) {}
    cache = nu; try { window.dispatchEvent(new CustomEvent('sp:unit', { detail: nu })); } catch (e) {}
    return nu;
  }
  /* before setup exists (a first import), a choice waits in sp:unit and setup picks it up */
  function pending() { try { return localStorage.getItem('sp:unit'); } catch (e) { return null; } }
  function reset() { cache = null; }
  window.addEventListener && window.addEventListener('storage', function (e) { if (e.key === 'thebuild:v1') cache = null; });
  window.SPU = { KG: KG, u: u, kg: kg, w: w, num: num, lab: lab, fmt: fmt, toLb: toLb, snap: snap, L: L, d: d, set: set, pending: pending, reset: reset };
})();
