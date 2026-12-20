/* Backup Japanese fonts, loaded only when a page needs them.
   The trimmed fonts (fonts/japanese.css) hold every character in the site's
   files. A character outside them can still appear: typed into a box, in an
   address on the 404 page, or in text pushed before the font workflow ran.
   This reads which characters the trimmed fonts cover (their unicode-range),
   watches the page's text, and adds fonts/japanese-full.css (68 KB) the first
   time a Japanese character they lack shows up. Most visits never load it.
   The page names the stylesheet in <link data-jp-full data-href="...">. */
(() => {
  const tag = document.querySelector('link[data-jp-full]');
  if (!tag) return;
  const CJK = /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]|[\uD840-\uD87F][\uDC00-\uDFFF]/gu;
  let covered = null, done = false, observer = null;
  const load = () => {
    if (done) return;
    done = true;
    observer?.disconnect();
    document.removeEventListener('input', onInput, true);
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = tag.dataset.href;
    tag.after(l);
  };
  // the code points the trimmed fonts hold, as a Set (about 800 of them)
  const readCoverage = () => {
    const set = new Set();
    for (const f of document.fonts) {
      if (f.family.replace(/["']/g, '') !== 'LaTeX JP') continue;
      for (const part of f.unicodeRange.split(',')) {
        const m = part.trim().match(/^U\+([0-9A-F]+)(?:-([0-9A-F]+))?$/i);
        if (!m) continue;
        for (let cp = parseInt(m[1], 16), hi = parseInt(m[2] || m[1], 16); cp <= hi; cp++) set.add(cp);
      }
    }
    return set.size ? set : null;
  };
  // true once a Japanese character the trimmed fonts lack has been seen
  const check = (text) => {
    if (done || !text) return done;
    if (!covered) covered = readCoverage();
    if (!covered) { load(); return true; } // could not read it: play safe
    for (const m of text.matchAll(CJK)) if (!covered.has(m[0].codePointAt(0))) { load(); return true; }
    return false;
  };
  // only what changed is read again, so pages that update often stay cheap
  const onMutations = (records) => {
    for (const r of records) {
      if (r.type === 'characterData') { if (check(r.target.data)) return; continue; }
      for (const n of r.addedNodes) if (check(n.textContent)) return;
    }
  };
  const onInput = (e) => { if (e.target && 'value' in e.target) check(e.target.value); };
  const begin = () => {
    let text = document.body ? document.body.textContent : '';
    for (const el of document.querySelectorAll('input, textarea')) text += el.value;
    if (check(text)) return;
    observer = new MutationObserver(onMutations);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    document.addEventListener('input', onInput, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
  else begin();
})();
