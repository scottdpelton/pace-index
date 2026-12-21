/* Dec 11 (owner: "make all toasts so I can swipe them left or right so I can remove them from the screen"). One handler for every page: drag a toast
   (.toast, or the dashboard's .sx-toast) sideways and let go past 60 px, and it slides off and is gone. A tap on its button (Undo) still works; a mostly
   vertical drag is left to the page. Pages that redraw toasts from their own state listen for 'sp:toastgone' and forget it. */
(function () {
  if (window.SPToastSwipe) return;
  var st = document.createElement('style');
  st.textContent = '.toast,.sx-toast.on{touch-action:pan-y;pointer-events:auto;cursor:grab;user-select:none;-webkit-user-select:none}';
  (document.head || document.documentElement).appendChild(st);
  var t = null, x0 = 0, y0 = 0, dx = 0, on = false;
  function pick(e) { return e.target && e.target.closest ? e.target.closest('.toast,.sx-toast.on') : null; }
  function ease(el) { el.style.transition = 'translate .18s ease,opacity .18s ease'; }
  document.addEventListener('pointerdown', function (e) { var el = pick(e); if (!el || e.target.closest('button,a,input')) return; t = el; x0 = e.clientX; y0 = e.clientY; dx = 0; on = false; }, true);
  document.addEventListener('pointermove', function (e) {
    if (!t) return; dx = e.clientX - x0; var dy = e.clientY - y0;
    if (!on) { if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) on = true; else { if (Math.abs(dy) > 12) t = null; return; } }
    t.style.transition = 'none'; t.style.translate = dx + 'px 0'; t.style.opacity = String(Math.max(0.15, 1 - Math.abs(dx) / 220));
  }, true);
  function end() {
    if (!t) return; var el = t; t = null; ease(el);
    if (on && Math.abs(dx) > 60) { el.style.translate = (dx > 0 ? 1 : -1) * window.innerWidth + 'px 0'; el.style.opacity = '0'; el.setAttribute('data-swiped', '1');
      setTimeout(function () { if (el.classList.contains('sx-toast')) { el.classList.remove('on'); el.style.translate = ''; el.style.opacity = ''; el.style.transition = ''; } else el.remove(); }, 180);
      try { document.dispatchEvent(new CustomEvent('sp:toastgone')); } catch (x) {} try { window.spEvt && spEvt('toast-swipe'); } catch (x) {} }
    else { el.style.translate = ''; el.style.opacity = ''; }
  }
  document.addEventListener('pointerup', end, true); document.addEventListener('pointercancel', end, true);
  window.SPToastSwipe = true;
})();

/* Dec 12 (owner: every menu in the app is the app's own, never the phone's). In the installed app, a long press on a link, button or picture opens
   the system's link menu (Open in Chrome, Copy link, Share); here it does nothing. Text fields keep theirs (paste), and a browser tab is left alone. */
(function () {
  if (window.SPNoSysMenu) return; window.SPNoSysMenu = true;
  var app = false; try { app = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) {}
  if (!app) return;
  var st = document.createElement('style'); st.textContent = 'a,img,svg,button{-webkit-touch-callout:none}';
  (document.head || document.documentElement).appendChild(st);
  document.addEventListener('contextmenu', function (e) { var t = e.target; if (!t || !t.closest || t.closest('input,textarea,[contenteditable="true"]')) return; if (t.closest('a,img,svg,button,[role="button"],[role="tab"]')) e.preventDefault(); }, true);
})();
