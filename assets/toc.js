// Table of contents beside an article (wide screens only, see assets/article.css).
// It lists the article's <h2> / <h3> headings in .content (only the ones in
// the current language), highlights the section being read as you scroll,
// and scrolls smoothly when an entry is clicked. Nothing shows when the
// article has fewer than two headings.
(function () {
  const nav = document.createElement('nav');
  nav.className = 'toc';
  nav.setAttribute('aria-label', '目次 / Contents');
  document.body.appendChild(nav);
  let items = [];

  const visible = (el) => el.offsetParent !== null || el.getClientRects().length > 0;
  function build() {
    const heads = [...document.querySelectorAll('.content h2, .content h3')].filter(visible);
    nav.innerHTML = '';
    items = [];
    nav.classList.toggle('has-items', heads.length >= 2);
    if (heads.length < 2) return;
    const ol = document.createElement('ol');
    heads.forEach((h, k) => {
      if (!h.id) h.id = 'sec-' + (k + 1) + '-' + (document.documentElement.lang || 'x');
      const li = document.createElement('li');
      if (h.tagName === 'H3') li.className = 'sub';
      const a = document.createElement('a');
      a.href = '#' + h.id;
      a.textContent = h.textContent.trim();
      a.addEventListener('click', (e) => {
        e.preventDefault();
        h.scrollIntoView({ behavior: 'smooth', block: 'start' });
        history.replaceState(null, '', '#' + h.id);
      });
      li.appendChild(a);
      ol.appendChild(li);
      items.push({ h, a });
    });
    nav.appendChild(ol);
    update();
  }

  // the current section: the last heading above the upper third of the window
  function update() {
    if (!items.length) return;
    const line = window.innerHeight * 0.3;
    let cur = items[0];
    for (const it of items) if (it.h.getBoundingClientRect().top <= line) cur = it;
    // near the bottom, the last section is the current one (its heading may never reach the line)
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 80) cur = items[items.length - 1];
    for (const it of items) it.a.classList.toggle('current', it === cur);
  }

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; update(); });
  }, { passive: true });
  window.addEventListener('resize', update);
  document.addEventListener('site:lang', build); // the language switch changes which headings show
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
