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
//   - It never waits long: the page shows after 3 seconds (a game after 2), or, while a stylesheet
//     is still on its way, after 10.
//   - If a stylesheet or script of the page fails to arrive (a moment without signal is enough), the
//     page would show in pieces: huge icons, no board. So it stays hidden, fetches that file again
//     until it comes, and then loads itself again, whole (at most twice a minute). After 6 seconds
//     a short note with a reload button stands there in the meantime.
(function () {
  var root = document.documentElement, board = root.hasAttribute('data-wait-board');
  var parsed = false, drawn = !board, shown = false, busy = false, loaded = false, mending = false;
  root.classList.add('steady-wait');
  var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if ((nav && nav.type === 'reload') || document.referrer.indexOf(location.origin + '/') === 0) {
    root.classList.add('steady-hold');
    setTimeout(function () { root.classList.remove('steady-hold'); }, 700);
  }
  // the stylesheets that have not arrived (yet)
  function missing() {
    return [].filter.call(document.querySelectorAll('link[rel="stylesheet"]'), function (l) { return !l.sheet && !l.disabled && !l.hasAttribute('data-jp-full'); });
  }
  function mayReload() {
    try {
      var past = JSON.parse(sessionStorage.getItem('steady-again') || '[]').filter(function (t) { return Date.now() - t < 60000; });
      if (past.length > 1) return false;
      sessionStorage.setItem('steady-again', JSON.stringify(past.concat(Date.now())));
      return true;
    } catch (e) { return false; }
  }
  function mend(url) {
    if (mending || loaded || !window.fetch) return;
    mending = true;
    root.style.visibility = 'hidden'; // here, because site.css itself may be the missing file
    var note = setTimeout(function () {
      var en = root.lang === 'en', d = document.createElement('div'), b = document.createElement('button');
      d.style.cssText = 'visibility:visible;position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;font:16px sans-serif';
      b.style.cssText = 'font:inherit;padding:8px 20px';
      d.textContent = en ? 'Waiting for the connection.' : '通信がつながるのを待っています。';
      b.textContent = en ? 'Reload' : '再読み込み';
      b.onclick = function () { location.reload(); };
      d.appendChild(b);
      root.appendChild(d);
      note = d;
    }, 6000);
    function open() {
      if (note.remove) note.remove(); else clearTimeout(note);
      mending = false; root.style.visibility = ''; show(true);
    }
    function get() {
      var stop = window.AbortController && new AbortController(), t = setTimeout(function () { if (stop) stop.abort(); }, 5000);
      fetch(url, { cache: 'reload', signal: stop ? stop.signal : undefined }).then(function (r) {
        if (!r.ok) throw r.status;
        return r.text();
      }).then(function () { clearTimeout(t); if (mayReload()) location.reload(); else open(); }, function () { clearTimeout(t); setTimeout(get, 1000); });
    }
    get();
  }
  addEventListener('error', function (e) {
    var t = e.target, url = t && (t.tagName === 'LINK' && t.rel === 'stylesheet' && !t.hasAttribute('data-jp-full') ? t.href : t.tagName === 'SCRIPT' ? t.src : '');
    if (url && url.indexOf(location.origin + '/') === 0) mend(url);
  }, true);
  addEventListener('load', function () { loaded = true; });
  function show(late) {
    if (shown || mending) return;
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
  var start = Date.now();
  setTimeout(function limit() {
    if (missing().length && Date.now() - start < 10000) setTimeout(limit, 200); else show(true);
  }, board ? 2000 : 3000);
})();
