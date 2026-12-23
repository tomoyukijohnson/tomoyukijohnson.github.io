// iPhone and iPad: two quick taps never zoom the page. Safari follows the CSS for this
// (touch-action) only on things that can be clicked, so tapping an empty part of a board
// twice still zoomed. Canceling the end of the second tap stops the zoom; it also cancels
// that tap's click, so the click is sent from here and quick tapping loses nothing.
// Pinching with two fingers is not touched. tools/stamp_assets.py puts this on every page.
(() => {
  if (!window.GestureEvent) return; // only Safari's engine has it; other browsers follow the CSS
  const QUICK = 500, SLOP = 12, HOLD = 500; // ms between taps, px a tap may move, ms of a long press
  let start = null, lastEnd = 0;
  document.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    start = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, at: e.timeStamp, quick: e.timeStamp - lastEnd < QUICK } : null;
  }, { passive: true });
  document.addEventListener('touchcancel', () => { start = null; lastEnd = 0; });
  document.addEventListener('touchend', (e) => {
    const s = start, t = e.changedTouches[0];
    if (e.touches.length) return; // another finger is still down
    start = null;
    if (!s || Math.hypot(t.clientX - s.x, t.clientY - s.y) > SLOP) { lastEnd = 0; return; } // a swipe or a pinch
    lastEnd = e.timeStamp;
    if (!s.quick || !e.cancelable || e.defaultPrevented) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return; // typing needs the real tap
    e.preventDefault();
    if (e.timeStamp - s.at > HOLD) return;
    const el = document.elementFromPoint(t.clientX, t.clientY);
    if (el && !el.closest(':disabled')) el.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, composed: true, view: window, detail: 1,
      clientX: t.clientX, clientY: t.clientY, pointerType: 'touch', isPrimary: true }));
  }, { passive: false });
})();
