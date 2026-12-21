/* Pace Index, the Hevy reader (Dec 19): phases only when the lifter turned on "Phases from my Hevy body weight" and the weigh-ins passed the gate
   (reader.js sets sp:piph). Read before the dashboard's own scripts, so its phase views, names and words follow it; a change reloads the page. */
(function () {
  var on = false; try { on = localStorage.getItem('sp:piph') === '1'; } catch (e) {}
  /* Dec 21 (owner: "two animations for unlocking that might be confusing and unnecessary"): the ring on the reading screen is the one moment. The app's own
     7-second unlock (unlock.js) looks for this flag further down the page, finds none and does not play. */
  try { localStorage.removeItem('sp:unlock:play'); localStorage.removeItem('sp:unlock:last'); } catch (e) {}
  window.PI_PH = on; if (on) document.documentElement.classList.add('pi-ph-on');
  window.addEventListener('storage', function (e) { if (e.key === 'sp:piph' || e.key === null) { var n = false; try { n = localStorage.getItem('sp:piph') === '1'; } catch (x) {} if (n !== on) location.reload(); } });
})();

/* Pace Index, the Hevy reader (Dec 17): the dashboard runs as it does in the app; the reader only closes the doors that led to the logger, the food log
   and the weigh-in. The app's plan page (weight target, weigh-ins) and its About slides are not part of the reader. */
(function () {
  document.addEventListener('DOMContentLoaded', function () {
    var t = 0, wrap = function () { if (!(window.SX && SX.show)) { if (t++ < 200) setTimeout(wrap, 50); return; } if (SX.show.pi) return; var s0 = SX.show; SX.show = function (k) { return s0.apply(this, [k === 'plan' || k === 'about' ? 'progress' : k].concat([].slice.call(arguments, 1))); }; SX.show.pi = 1; if (/^#(plan|about)$/.test(location.hash)) { try { history.replaceState(null, '', '#progress'); } catch (e) {} SX.show('progress'); } };
    wrap();
  });
})();
