// Equations copy as LaTeX.
// - Click an equation: it is selected and its LaTeX ($...$) goes to the clipboard, with a short note.
// - Copy any selection (Ctrl/Cmd + C): equations in it come out as $...$, the text around them as text.
// The LaTeX source is the data-tex attribute that tools/prerender_math.py puts on each equation.
(() => {
  const tex = (el) => `$${el.dataset.tex}$`;

  // the selected text, with every equation (whole or partly selected) written as its LaTeX
  const selectionText = (sel) => {
    const out = [];
    for (let r = 0; r < sel.rangeCount; r++) {
      const range = sel.getRangeAt(r);
      // a selection that starts or ends inside an equation takes the whole equation
      for (const end of ['start', 'end']) {
        const m = range[end + 'Container'].parentElement?.closest?.('.tex-math')
          || (range[end + 'Container'].closest && range[end + 'Container'].closest('.tex-math'));
        if (m) end === 'start' ? range.setStartBefore(m) : range.setEndAfter(m);
      }
      const box = document.createElement('div');
      box.appendChild(range.cloneContents());
      for (const m of box.querySelectorAll('.tex-math')) m.replaceWith(tex(m));
      for (const s of box.querySelectorAll('svg, style, script')) s.remove();
      out.push(box.textContent);
    }
    return out.join('\n');
  };

  document.addEventListener('copy', (e) => {
    const sel = document.getSelection();
    if (!sel || sel.isCollapsed) return;
    const anchor = sel.getRangeAt(0).commonAncestorContainer;
    const root = anchor.nodeType === 1 ? anchor : anchor.parentElement;
    const hasMath = root.closest('.tex-math') || root.querySelector('.tex-math');
    if (!hasMath) return; // plain text: the browser's own copy
    e.preventDefault();
    e.clipboardData.setData('text/plain', selectionText(sel));
  });

  let note = null, noteTimer = 0;
  const showNote = (x, y) => {
    if (!note) {
      note = document.createElement('div');
      note.className = 'tex-copied';
      note.setAttribute('role', 'status');
      document.body.appendChild(note);
    }
    note.textContent = document.documentElement.lang.startsWith('ja') ? 'LaTeX をコピーしました' : 'LaTeX copied';
    note.style.left = `${x}px`;
    note.style.top = `${y}px`;
    note.classList.add('show');
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => note.classList.remove('show'), 1200);
  };

  document.addEventListener('click', (e) => {
    const m = e.target.closest?.('.tex-math');
    if (!m) return;
    // select the equation, so it is plain what was taken
    const sel = document.getSelection();
    const range = document.createRange();
    range.selectNode(m);
    sel.removeAllRanges();
    sel.addRange(range);
    for (const o of document.querySelectorAll('.tex-math.copied')) o.classList.remove('copied');
    m.classList.add('copied');
    document.addEventListener('selectionchange', function off() {
      if (!document.getSelection().containsNode(m, true)) { m.classList.remove('copied'); document.removeEventListener('selectionchange', off); }
    });
    const r = m.getBoundingClientRect();
    const done = () => showNote(r.left + r.width / 2, r.top);
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(tex(m)).then(done, () => {});
    else if (document.execCommand('copy')) done(); // goes through the copy handler above
  });
})();
