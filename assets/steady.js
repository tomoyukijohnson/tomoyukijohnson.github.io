// Every page appears in one piece: nothing shows until the fonts are in, the Japanese-Latin
// spacing is set, and the pictures on the first screen are ready. So a load or a reload never
// shows text that jumps when a font arrives, or buttons that pop in one by one.
// On a reload, or coming from another page of the site, the browser keeps the old page on screen
// (Chrome: up to half a second) until the new one paints anything, even only its background. So
// then the background waits too (html.steady-hold), and there is no blank moment in between.
//
// tools/stamp_assets.py puts this script into the <head> of every page, in front of the
// stylesheets (inline, so it costs no extra download). assets/site.css hides html.steady-wait.
//   - <html data-wait-board>: a game; it also waits for window.pageDrawn() (the first board).
//   - It never waits long: the page shows after 3 seconds (a game after 2) no matter what.
(function () {
  var root = document.documentElement, board = root.hasAttribute('data-wait-board');
  var parsed = false, drawn = !board, shown = false, busy = false;
  root.classList.add('steady-wait');
  var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if ((nav && nav.type === 'reload') || document.referrer.indexOf(location.origin + '/') === 0) {
    root.classList.add('steady-hold');
    setTimeout(function () { root.classList.remove('steady-hold'); }, 700);
  }
  function show(late) {
    if (shown) return;
    shown = true;
    if (late === true && !drawn) root.classList.add('steady-late'); // the board fades in when it comes
    root.classList.remove('steady-wait', 'steady-hold');
  }
  // the fonts the text on this page uses: laying it out starts them, ready waits for them
  function fonts(n) {
    if (!document.fonts) return Promise.resolve();
    document.body.getBoundingClientRect();
    return document.fonts.ready.then(function () { if (document.fonts.status === 'loading' && n < 5) return fonts(n + 1); });
  }
  function pictures() {
    return Promise.all([].filter.call(document.images, function (i) {
      var r = i.getBoundingClientRect();
      return r.width && r.top < innerHeight && r.bottom > 0;
    }).map(function (i) { return i.decode ? i.decode().catch(function () {}) : 0; }));
  }
  function settle() {
    if (!parsed || !drawn || busy || shown) return;
    busy = true;
    fonts(0).then(pictures).then(show, show);
  }
  window.pageDrawn = function () {
    if (drawn) return;
    drawn = true;
    if (shown) requestAnimationFrame(function () { root.classList.remove('steady-late'); }); // it fades in now
    Promise.resolve().then(settle);
  };
  document.addEventListener('DOMContentLoaded', function () { parsed = true; setTimeout(settle, 0); });
  setTimeout(function () { show(true); }, board ? 2000 : 3000);
})();
