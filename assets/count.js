/* Visitor counts with GoatCounter (goatcounter.com): free, no cookies, no personal data.
 *
 * Off until CODE is set. To turn it on:
 *   1. Make a free account at https://www.goatcounter.com/signup and pick a code
 *      (for example "tomoyukijohnson": the dashboard is then tomoyukijohnson.goatcounter.com).
 *   2. Put that code below and push.
 *   3. For the count shown on the home page: in GoatCounter, Settings, turn on
 *      "Allow adding visitor counts on your website".
 *
 * Only visits on the real site count: pages opened from a local copy or a preview don't.
 */
(function () {
  var CODE = '';
  if (!CODE || location.hostname !== 'tomoyukijohnson.github.io') return;
  var base = 'https://' + CODE + '.goatcounter.com';
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.setAttribute('data-goatcounter', base + '/count');
  document.head.appendChild(s);
  // the home page shows the total: <p class="visits" hidden><span class="visits-n"></span></p>
  addEventListener('DOMContentLoaded', function () {
    var el = document.querySelector('.visits');
    if (!el) return;
    fetch(base + '/counter/TOTAL.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !d.count) return;
      el.querySelectorAll('.visits-n').forEach(function (n) { n.textContent = d.count; });
      el.hidden = false;
    }).catch(function () {});
  });
})();
