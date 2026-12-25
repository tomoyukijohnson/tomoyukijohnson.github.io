// Site language (日本語 / English), shared by every page and the puzzle.
//
// Load it as a normal (not deferred) script in <head>: it sets <html lang>
// before the page is drawn, so the other language never flashes.
//   - Content: give each block data-l="ja" or data-l="en"; site.css hides
//     the one that is not current.
//   - Title: <meta name="title-en" content="..."> (and title-ja) replace <title>.
//   - Attributes: data-en-alt, data-en-aria-label (and data-ja-...) are swapped in.
//   - Menu: an element with id="site-lang" becomes the globe drop-down.
// The choice is kept in localStorage under "site:lang" (?lang=ja|en overrides).
(function () {
  const KEY = 'site:lang';
  const store = {
    get() { try { return localStorage.getItem(KEY); } catch { return null; } },
    set(v) { try { localStorage.setItem(KEY, v); } catch { /* storage blocked */ } },
  };
  const valid = (v) => v === 'ja' || v === 'en';
  const q = new URLSearchParams(location.search).get('lang');
  // Search engines' crawlers report English, but the site is first of all Japanese:
  // they get the page's own language (<html lang>), so searches in Japanese find it
  const bot = /bot\b|crawl|spider|slurp|Google-InspectionTool|Mediapartners/i.test(navigator.userAgent);
  const device = bot ? document.documentElement.lang : ((navigator.languages && navigator.languages[0]) || navigator.language || '');
  // an English address (/en/..., made by tools/make_en.py) is always English
  const fixed = document.documentElement.getAttribute('data-lang-fixed');
  let lang = valid(fixed) ? fixed : valid(q) ? q : valid(store.get()) ? store.get() : (device.startsWith('ja') ? 'ja' : 'en'); // the device language
  document.documentElement.lang = lang;
  // the tab title too, right away (the title-ja/en metas come before this script)
  const t0 = document.querySelector(`meta[name="title-${lang}"]`);
  if (t0) document.title = t0.content;

  // Japanese readers get the Japanese fonts early; English readers skip them.
  // (The ?v= part is kept in step with fonts/japanese.css by tools/subset_fonts.py.)
  if (lang === 'ja' && document.currentScript) {
    // (the ASCII pages name their own: tools/make_ascii.py)
    const typed = document.documentElement.getAttribute('data-jp-fonts');
    for (const href of typed ? typed.split(' ') : ['../fonts/harano-aji-subset/mincho.woff2?v=de63c0ca89', '../fonts/harano-aji-subset/gothic.woff2?v=5118582597']) {
      const l = document.createElement('link');
      Object.assign(l, { rel: 'preload', as: 'font', type: 'font/woff2', crossOrigin: 'anonymous', href: new URL(href, document.currentScript.src).href });
      document.head.appendChild(l);
    }
  }

  const original = new Map(); // element -> { attr: value in the page's own language }
  function apply() {
    document.documentElement.lang = lang;
    const t = document.querySelector(`meta[name="title-${lang}"]`);
    if (t) document.title = t.content;
    for (const el of document.querySelectorAll('[data-en-alt], [data-en-aria-label], [data-ja-alt], [data-ja-aria-label]')) {
      for (const attr of ['alt', 'aria-label']) {
        const v = el.getAttribute(`data-${lang}-${attr}`);
        if (!original.has(el)) original.set(el, {});
        const o = original.get(el);
        if (!(attr in o)) o[attr] = el.getAttribute(attr);
        if (v !== null) el.setAttribute(attr, v);
        else if (o[attr] !== null) el.setAttribute(attr, o[attr]);
      }
    }
    for (const b of document.querySelectorAll('.site-lang [data-pick]')) b.setAttribute('aria-checked', String(b.dataset.pick === lang));
    document.dispatchEvent(new CustomEvent('site:lang', { detail: lang }));
  }

  // the page's address in a language (its hreflang link), on this same site
  function addressIn(v) {
    const a = document.querySelector(`link[rel="alternate"][hreflang="${v}"]`);
    if (!a) return null;
    const q = new URLSearchParams(location.search);
    q.delete('lang');
    return new URL(a.href).pathname + (q.toString() ? '?' + q : '') + location.hash;
  }
  function setLang(v) {
    if (!valid(v) || v === lang) return;
    store.set(v);
    // each language has its own address: go there (the same page, the other language)
    const to = addressIn(v);
    if (to && to !== location.pathname + location.search + location.hash) { location.href = to; return; }
    lang = v;
    apply();
  }

  function buildMenu(host) {
    host.classList.add('site-lang');
    host.innerHTML =
      '<button type="button" class="site-lang-btn" aria-haspopup="menu" aria-expanded="false" aria-label="言語 / Language">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.5 3.9 5.5 3.9 9s-1.3 6.5-3.9 9c-2.6-2.5-3.9-5.5-3.9-9S9.4 5.5 12 3z"/></svg></button>' +
      '<div class="site-lang-menu" role="menu" hidden>' +
      '<button type="button" role="menuitemradio" data-pick="ja" lang="ja">日本語</button>' +
      '<button type="button" role="menuitemradio" data-pick="en" lang="en">English</button></div>';
    const btn = host.querySelector('.site-lang-btn'), menu = host.querySelector('.site-lang-menu');
    const open = (o) => { menu.hidden = !o; btn.setAttribute('aria-expanded', String(o)); };
    btn.addEventListener('click', (e) => { e.stopPropagation(); open(menu.hidden); });
    menu.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pick]');
      if (b) { setLang(b.dataset.pick); open(false); }
    });
    // the letters of 日本語 ready before the menu opens: an English page may not have needed the Japanese font yet
    const warm = () => { const s = getComputedStyle(menu.querySelector('[lang="ja"]')); document.fonts?.load(`${s.fontWeight} 16px ${s.fontFamily}`, '日本語').catch(() => {}); };
    btn.addEventListener('pointerenter', warm, { once: true });
    if (document.readyState === 'complete') setTimeout(warm, 800); else window.addEventListener('load', () => setTimeout(warm, 800), { once: true });
    document.addEventListener('pointerdown', (e) => { if (!host.contains(e.target)) open(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false); });
  }

  window.siteLang = { get: () => lang, set: setLang, addressIn };
  const ready = () => {
    const host = document.getElementById('site-lang');
    if (host) buildMenu(host);
    // "ASCII" leads to this very page, so a race or a place in the text (?race=..., #...) comes along
    const ascii = document.querySelector('.ascii-link');
    for (const ev of ['pointerdown', 'focus', 'click']) ascii?.addEventListener(ev, () => { ascii.search = location.search; ascii.hash = location.hash; });
    apply();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
