// LaTeX-style spacing between Japanese and Latin text (\xkanjiskip).
// pLaTeX and LuaLaTeX-ja put a quarter-width space wherever a kana / kanji
// meets a Latin letter or digit (but not next to Japanese punctuation such as
// 、。「」（）). This script finds those places and inserts an empty
// <span class="xks">; its width comes from assets/site.css.
//
// A single typed space in such a place is replaced by the same space.
// Inline maths and similar pieces (KaTeX, <var>, .tex) count as Latin.
// Code, SVG, canvases and form fields are left alone. Running it twice is safe.
// Call window.latexSpacing(element) after adding text to a page.
(function () {
  // kana, kanji, iteration marks and the long vowel mark; no punctuation
  const JP = /[\u3005-\u3007\u303B\u3041-\u3096\u309D-\u309F\u30A1-\u30FA\u30FC-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/;
  const LATIN = /[A-Za-z0-9\u00C0-\u024F]/;
  const SKIP = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'KBD', 'SAMP', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'SVG', 'MATH', 'CANVAS', 'NOSCRIPT', 'IFRAME', 'TEMPLATE']);
  const ATOM = '.tex-math, .katex, var, .tex, .math-inline, .cellchip, .roomchip, .mark-i';
  const BLOCK = new Set(['P', 'DIV', 'LI', 'UL', 'OL', 'DL', 'DT', 'DD', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BR', 'HR', 'TABLE', 'TR', 'TD', 'TH', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'NAV', 'MAIN', 'ASIDE', 'FIGURE', 'FIGCAPTION', 'BLOCKQUOTE', 'BUTTON', 'LABEL', 'DIALOG', 'IMG', 'PICTURE', 'VIDEO']);

  function tokens(root) {
    const out = [];
    const walk = (node) => {
      for (let n = node.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) {
          const s = n.nodeValue;
          for (let i = 0; i < s.length; i++) out.push({ node: n, i, c: s[i] });
        } else if (n.nodeType === 1) {
          const tag = n.tagName.toUpperCase();
          if (n.classList.contains('xks')) { out.push({ space: true }); continue; }
          // atoms first: the × and ✓ marks are SVGs but space like a digit
          if (n.matches(ATOM)) { out.push({ atom: n }); continue; }
          if (SKIP.has(tag)) { out.push({ space: true }); continue; }
          const block = BLOCK.has(tag);
          if (block) out.push({ space: true });
          walk(n);
          if (block) out.push({ space: true });
        }
      }
    };
    walk(root);
    return out;
  }
  const isJP = (t) => t.c !== undefined && JP.test(t.c);
  const isLatin = (t) => !!t.atom || (t.c !== undefined && LATIN.test(t.c));
  // as LaTeX's \xspcode: an opening bracket takes the space before it, a closing one after it
  const latinAfterJP = (t) => isLatin(t) || t.c === '(' || t.c === '[';
  const latinBeforeJP = (t) => isLatin(t) || t.c === ')' || t.c === ']' || t.c === '%';
  const pair = (a, b) => (isJP(a) && latinAfterJP(b)) || (latinBeforeJP(a) && isJP(b));

  function latexSpacing(root = document.body) {
    if (!root) return;
    const ts = tokens(root);
    const ops = []; // { t, del }: insert a space before token t; del = it replaces a typed space
    for (let k = 1; k < ts.length; k++) {
      const a = ts[k - 1], b = ts[k];
      if (pair(a, b)) ops.push({ t: b, del: false });
      // a single typed space between Japanese and Latin becomes \xkanjiskip too,
      // so "部屋 O" and "部屋O" come out the same, as in LaTeX
      const c = ts[k + 1];
      if (c && b.c === ' ' && pair(a, c)) { ops.push({ t: b, del: true }); k++; }
    }
    // apply from the end so earlier offsets in the same text node stay valid
    for (let k = ops.length - 1; k >= 0; k--) {
      const { t, del } = ops[k];
      const sp = document.createElement('span');
      sp.className = 'xks';
      sp.textContent = ' '; // a real space, narrowed in CSS, so link underlines run through it
      if (t.atom) { t.atom.parentNode.insertBefore(sp, t.atom); continue; }
      if (del) t.node.deleteData(t.i, 1);
      if (t.i >= t.node.length) { t.node.parentNode.insertBefore(sp, t.node.nextSibling); continue; }
      const rest = t.i > 0 ? t.node.splitText(t.i) : t.node;
      rest.parentNode.insertBefore(sp, rest);
    }
  }

  window.latexSpacing = latexSpacing;
  // straight away (the script is deferred, so the page is already parsed) to
  // avoid a visible shift, and once more after load for text added by scripts
  const run = () => latexSpacing(document.body);
  run();
  if (document.readyState !== 'complete') window.addEventListener('load', run);

  // Text that scripts add or change later (messages, tooltips, a language
  // switch, ...) gets the same spacing: changed blocks are re-processed once
  // per frame. Re-processing is idempotent, so our own insertions settle at once.
  const BLOCKS = 'p, li, dt, dd, h1, h2, h3, h4, h5, h6, td, th, figcaption, label, button, caption, blockquote, div, section, body';
  const pending = new Set();
  let queued = false;
  const flush = () => {
    queued = false;
    const roots = [...pending].filter((el) => el.isConnected);
    pending.clear();
    // skip roots inside another pending root
    for (const el of roots) if (!roots.some((o) => o !== el && o.contains(el))) latexSpacing(el);
  };
  new MutationObserver((records) => {
    for (const r of records) {
      const n = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      if (!n || n.closest('svg, script, style, code, pre, textarea')) continue;
      if (r.type === 'childList' && [...r.addedNodes].every((a) => a.nodeType === 1 && a.classList.contains('xks'))) continue;
      pending.add(n.closest(BLOCKS) || document.body);
    }
    if (pending.size && !queued) { queued = true; requestAnimationFrame(flush); }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
})();
