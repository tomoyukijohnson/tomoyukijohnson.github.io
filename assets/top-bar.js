// Phones: a bar fixed to the top of every article. It always holds the "<"
// back button (a.back-top in the page); once the article's own title has
// scrolled away, a small copy of the (handwritten) title fades in beside it
// on a frosted background, like an app's navigation bar.
(function () {
  function init() {
    const back = document.querySelector('a.back-top');
    if (!back) return;
    // only once the matching site.css is in: with an old copy of it, the bar
    // would show the title at full size (the page keeps its plain link instead)
    if (!getComputedStyle(document.documentElement).getPropertyValue('--top-bar').trim()) return;
    const bar = document.createElement('div');
    bar.className = 'top-bar';
    back.replaceWith(bar);
    bar.appendChild(back);

    const header = document.querySelector('.container header') || document.querySelector('header');
    const title = document.createElement('span');
    title.className = 'top-title';
    title.setAttribute('aria-hidden', 'true');
    const pics = header ? [...header.querySelectorAll('picture')] : [];
    if (pics.length) {
      for (const p of pics) {
        const c = p.cloneNode(true);
        c.querySelectorAll('img').forEach((img) => { img.removeAttribute('style'); img.alt = ''; });
        title.appendChild(c);
      }
    } else {
      const h = header && header.querySelector('h1, .title-text');
      if (h) title.innerHTML = h.innerHTML;
    }
    if (title.childNodes.length) bar.appendChild(title);

    // show the small title once the big one is out of sight
    const watch = header; // the whole header (a hidden other-language picture never intersects)
    if (watch && 'IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => {
        bar.classList.toggle('scrolled', !e.isIntersecting && e.boundingClientRect.top < 0);
      }, { rootMargin: '-60px 0px 0px 0px' }).observe(watch);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
