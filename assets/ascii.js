// ASCII mode: every picture on the page drawn with keyboard characters.
//
// Only the /ascii/ pages load this file (tools/make_ascii.py makes them from the normal
// pages, so there is nothing to keep up to date by hand). It has three parts:
//   1. a grid of characters (Grid), with the few shapes the site is made of: cells, rooms,
//      lines, arrows, numbers,
//   2. a reader for the site's drawings (SVG): boards, rule figures, slices. It reads the
//      shapes and their colors and draws the same thing on the grid. A live board stays in
//      place, invisible, and keeps handling taps, the mouse and the keyboard; the characters
//      on top of it are redrawn whenever it changes,
//   3. a reader for pictures made of pixels (the handwritten titles, the fish tanks): each
//      character is chosen by its shape.
// 4D Heyawake's 3D view has its own file, heyawake4d/js/ascii3d.js.
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const FONT = "'LM Mono', ui-monospace, Menlo, Consolas, monospace";
  const ADV = 0.525; // a character's width, in font sizes
  const dark = matchMedia('(prefers-color-scheme: dark)');

  // ---- 1. the grid ------------------------------------------------------------------

  class Grid {
    constructor(cols, rows) {
      this.cols = cols; this.rows = rows;
      this.ch = new Array(cols * rows).fill(' ');
      this.color = new Array(cols * rows).fill('');
      this.bg = new Array(cols * rows).fill('');
      this.flash = []; // areas that flash yellow: [x0, y0, x1, y1]
      this.free = []; // text that is not on the grid (Japanese words): { x, y, s, color }
    }
    at(x, y) { return x >= 0 && y >= 0 && x < this.cols && y < this.rows ? y * this.cols + x : -1; }
    set(x, y, ch, color) { const i = this.at(x, y); if (i >= 0) { this.ch[i] = ch; this.color[i] = color; } }
    get(x, y) { const i = this.at(x, y); return i < 0 ? ' ' : this.ch[i]; }
    text(x, y, s, color) { [...s].forEach((c, k) => this.set(x + k, y, c, color)); }
    tint(x0, y0, x1, y1, bg) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = this.at(x, y); if (i >= 0) this.bg[i] = bg; } }
    clear(x0, y0, x1, y1) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, ' ', ''); }

    // a room or a frame; its corners are +
    box(x0, y0, x1, y1, color, [h, v, c] = ['-', '|', '+']) {
      for (let x = x0 + 1; x < x1; x++) { this.set(x, y0, h, color); this.set(x, y1, h, color); }
      for (let y = y0 + 1; y < y1; y++) { this.set(x0, y, v, color); this.set(x1, y, v, color); }
      for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) this.set(x, y, c, color);
    }

    // A cell: a circle of characters centered on (cx, cy), `rows` tall (odd).
    //   undecided: a dotted ring   white: a solid ring   black: filled in
    disc(cx, cy, rows, { state, color, bg, fill, label, labelColor, firm: solid }) {
      const shape = discShape(rows), h = (rows - 1) / 2;
      shape.forEach(([half, l, r, edge], k) => {
        const y = cy - h + k;
        for (let x = -half; x <= half; x++) {
          const rim = x === -half ? l : x === half ? r : edge;
          let c = rim || ' ';
          if (state === 'black') c = Math.abs(x) === half && (k === 0 || k === rows - 1) && rows > 1 ? (k ? "'" : '.') : '#';
          else if (state === 'undecided' && !solid) c = rim ? (k === 0 || k === rows - 1 ? (k ? "'" : '.') : ':') : ' ';
          const corner = rows > 1 && rows < 5 && Math.abs(x) === half && (k === 0 || k === rows - 1);
          if (corner && bg && state === 'black') continue;
          this.set(cx + x, y, c, state === 'black' ? fill || color : color);
          if (bg && !corner) { const i = this.at(cx + x, y); if (i >= 0) this.bg[i] = bg; }
        }
      });
      if (label) {
        const x0 = cx - Math.floor((label.length - 1) / 2);
        if (state === 'black') for (let x = x0 - 1; x <= x0 + label.length; x++) this.set(x, cy, ' ', '');
        this.text(x0, cy, label, labelColor || color);
      }
    }

    // a ring around a 3-row cell: selected, highlighted, or a reason for a hint
    ring(cx, cy, color, bg) {
      const L = [' .---. ', '/     \\', '|     |', '\\     /', " '---' "];
      L.forEach((s, k) => [...s].forEach((c, j) => {
        const x = cx - 3 + j, y = cy - 2 + k;
        if (bg && c !== ' ' + '') { const i = this.at(x, y); if (i >= 0 && !(k % 4 === 0 && (j === 0 || j === 6))) this.bg[i] = bg; }
        if (c !== ' ') this.set(x, y, c, color);
      }));
    }

    // a line between two points (in characters, not rounded). soft: only on empty places
    line(x1, y1, x2, y2, color, { dots = false, soft = false, heavy = false } = {}) {
      const dx = x2 - x1, dy = y2 - y1, put = (x, y, c) => { if (!soft || this.get(x, y) === ' ') this.set(x, y, c, color); };
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
      for (const [x, y, c, k] of trace(x1, y1, x2, y2, heavy)) {
        if (dots) { if (k % 2 === 0) put(x, y, Math.abs(dy) * 1.6 > Math.abs(dx) * 2 ? ':' : '.'); } else put(x, y, c);
      }
      return n;
    }
  }

  // the rows of a circle: [half width, left character, right character, top/bottom edge]
  const shapes = new Map();
  function discShape(rows) {
    if (shapes.has(rows)) return shapes.get(rows);
    let out;
    if (rows === 1) out = [[1, '(', ')', '']];
    else if (rows === 3) out = [[2, '.', '.', '-'], [2, '(', ')', ''], [2, "'", "'", '-']];
    else if (rows === 5) out = [[2, '.', '.', '-'], [3, '/', '\\', ''], [4, '|', '|', ''], [3, '\\', '/', ''], [2, "'", "'", '-']];
    else {
      const h = (rows - 1) / 2, R = rows * 0.8;
      out = [];
      for (let k = -h; k <= h; k++) {
        const half = Math.max(1, Math.round(R * Math.sqrt(1 - (k / (h + 0.55)) ** 2)));
        out.push([half, '', '', '']);
      }
      out.forEach((r, k) => {
        if (k === 0) Object.assign(r, { 1: '.', 2: '.', 3: '-' });
        else if (k === rows - 1) Object.assign(r, { 1: "'", 2: "'", 3: '-' });
        else if (k < h && out[k + 1][0] !== r[0]) Object.assign(r, { 1: '/', 2: '\\' });
        else if (k > h && out[k - 1][0] !== r[0]) Object.assign(r, { 1: '\\', 2: '/' });
        else Object.assign(r, { 1: '|', 2: '|' });
      });
    }
    shapes.set(rows, out);
    return out;
  }

  // the characters along a straight line: [x, y, character, step]
  function* trace(x1, y1, x2, y2, heavy) {
    const dx = x2 - x1, dy = y2 - y1, slope = Math.abs(dy * 1.6) / Math.max(1e-6, Math.abs(dx)); // as it looks on screen
    if (Math.abs(dx) >= Math.abs(dy)) {
      const s = Math.sign(dx) || 1, a = Math.floor(x1), b = Math.floor(x2);
      for (let x = a, k = 0; s > 0 ? x <= b : x >= b; x += s, k++) {
        const f = Math.min(1, Math.max(0, (x + 0.5 - x1) / (dx || 1))), y = y1 + dy * f, row = Math.floor(y), q = y - row;
        const down = dy / (dx || 1) > 0;
        const c = slope < 0.12 ? (heavy ? '=' : '-') : slope > 1.15 ? (down ? '\\' : '/') : slope < 0.5 ? (q < 0.25 ? "'" : q > 0.8 ? '_' : '-') : (q < 0.33 ? "'" : q > 0.66 ? '.' : '-');
        yield [x, row, c, k];
      }
    } else {
      const s = Math.sign(dy) || 1, a = Math.floor(y1), b = Math.floor(y2);
      for (let y = a, k = 0; s > 0 ? y <= b : y >= b; y += s, k++) {
        const f = Math.min(1, Math.max(0, (y + 0.5 - y1) / dy)), x = x1 + dx * f;
        yield [Math.floor(x), y, slope > 4.5 ? '|' : dx / dy > 0 ? '\\' : '/', k];
      }
    }
  }

  // The grid as SVG: one <text> per row and color, every character at its own place, so the
  // picture stays exact whatever font the device ends up using.
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const r2 = (v) => Math.round(v * 100) / 100;
  function markup(g, { x0 = 0, y0 = 0, cw = ADV * 10, rh = 8.4, from = 0, to = g.cols - 1 } = {}) {
    const size = cw / ADV;
    let bgs = '', txt = '', open = new Map(); // open: backgrounds that may go on in the next row
    for (let y = 0; y <= g.rows; y++) {
      const now = new Map(), lines = new Map();
      for (let x = from; x <= to && y < g.rows; ) {
        const b = g.bg[y * g.cols + x]; let n = 1;
        while (x + n <= to && g.bg[y * g.cols + x + n] === b) n++;
        if (b) { const k = `${x},${n},${b}`; now.set(k, open.get(k) || { x, y, n, b }); }
        x += n;
      }
      for (const [k, r] of open) if (now.get(k) !== r) bgs += `<rect x="${r2(x0 + r.x * cw)}" y="${r2(y0 + r.y * rh)}" width="${r2(r.n * cw)}" height="${r2((y - r.y) * rh)}" fill="${r.b}"/>`;
      open = now;
      for (let x = from; x <= to && y < g.rows; x++) {
        const i = y * g.cols + x; if (g.ch[i] === ' ') continue;
        const c = g.color[i]; if (!lines.has(c)) lines.set(c, [[], '']);
        const l = lines.get(c); l[0].push(r2(x0 + (x + 0.5) * cw)); l[1] += g.ch[i];
      }
      for (const [c, [xs, t]] of lines) txt += `<text y="${r2(y0 + (y + 0.5) * rh + 0.25 * size)}" fill="${c}" x="${xs.join(' ')}">${esc(t)}</text>`;
    }
    for (const f of g.free) txt += `<text class="asc-word" x="${f.x}" y="${f.y}" fill="${f.color}" font-size="${f.size}" text-anchor="${f.anchor}">${esc(f.s)}</text>`;
    const flash = g.flash.length ? `<g class="asc-flash">${g.flash.map(([a, b, c, d]) => `<rect x="${r2(x0 + a * cw)}" y="${r2(y0 + b * rh)}" width="${r2((c - a + 1) * cw)}" height="${r2((d - b + 1) * rh)}"/>`).join('')}</g>` : '';
    return `<g class="asc-bg">${bgs}</g>${flash}<g class="asc-ch" font-size="${r2(size)}">${txt}</g>`;
  }

  // ---- 2. drawings (SVG) --------------------------------------------------------------

  const rgb = (c) => { const m = /rgba?\(([^)]*)\)/.exec(c); if (m) return m[1].split(/[ ,/]+/).filter(Boolean).map(Number); const k = /color\(srgb ([^)]*)\)/.exec(c); return k ? k[1].split(/[ /]+/).map((v, i) => (i < 3 ? Number(v) * 255 : Number(v))) : null; };
  const lum = (c) => { const p = rgb(c); return p ? (p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11) / 255 : 1; };
  const none = (c) => !c || c === 'none' || c === 'transparent' || /^rgba\(.*, 0\)$/.test(c);
  const alpha = (c, a) => { if (a >= 0.99) return c; const p = rgb(c); return p ? `rgba(${p[0] | 0}, ${p[1] | 0}, ${p[2] | 0}, ${r2((p[3] ?? 1) * a)})` : c; };

  // thin gray lines need more contrast once they are made of characters
  const firm = (c) => { const p = rgb(c); if (!p || Math.max(...p.slice(0, 3)) - Math.min(...p.slice(0, 3)) > 14) return c; const l = lum(c); return !dark.matches && l > 0.62 ? '#949aa0' : dark.matches && l < 0.5 ? '#8a8f94' : c; };

  // the shapes of a drawing with their real places and colors
  function shapesOf(svg) {
    const out = [], I = svg.createSVGMatrix();
    const walk = (el, m, op) => {
      if (el.classList.contains('asc')) return;
      const tag = el.localName;
      if (tag === 'defs' || tag === 'style' || tag === 'title' || tag === 'mask' || tag === 'clipPath') return;
      const cs = getComputedStyle(el);
      if (cs.display === 'none') return;
      if (el !== svg) op *= Number(cs.opacity === '' ? 1 : cs.opacity); // (a live board itself is unseen)
      const flash = el.classList.contains('hw-trap') || el.classList.contains('hp-trap');
      if (op < 0.05 && !flash) return;
      const own = el.transform?.baseVal?.numberOfItems ? el.transform.baseVal.consolidate()?.matrix : null;
      if (own) m = m.multiply(own);
      const n = (a) => Number(el.getAttribute(a)) || 0, P = (x, y) => ({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f });
      const st = { fill: cs.fill, stroke: cs.stroke, sw: parseFloat(cs.strokeWidth) || 0, dash: cs.strokeDasharray !== 'none', op, cls: el.classList, group: el.parentNode.classList || el.classList, turned: Math.abs(m.b) > 0.5 };
      if (tag === 'rect') { const p = P(n('x'), n('y')); out.push({ k: tag, ...st, x: p.x, y: p.y, w: n('width'), h: n('height') }); }
      else if (tag === 'circle') { const p = P(n('cx'), n('cy')); out.push({ k: tag, ...st, x: p.x, y: p.y, r: n('r') }); }
      else if (tag === 'line') { const p = P(n('x1'), n('y1')), q = P(n('x2'), n('y2')); out.push({ k: tag, ...st, x1: p.x, y1: p.y, x2: q.x, y2: q.y }); }
      else if (tag === 'path') out.push({ k: tag, ...st, parts: flat(el, P) });
      else if (tag === 'text') { const p = P(n('x'), n('y')); out.push({ k: tag, ...st, x: p.x, y: p.y, s: el.textContent.normalize('NFKC'), anchor: cs.textAnchor, size: parseFloat(cs.fontSize) || 10 }); return; }
      if (tag === 'g' || tag === 'svg') for (const c of el.children) walk(c, m, op);
    };
    walk(svg, I, 1);
    return out;
  }
  // a path as straight pieces: [[point, point, …], …]
  function flat(el, P) {
    const parts = [];
    for (const d of (el.getAttribute('d') || '').split(/(?=M)/)) {
      if (!d.trim()) continue;
      const pts = [];
      if (/[CQAcqaSsTt]/.test(d)) {
        const one = document.createElementNS(NS, 'path'); one.setAttribute('d', d);
        const L = one.getTotalLength(), n = Math.max(2, Math.ceil(L / 4));
        for (let k = 0; k <= n; k++) { const p = one.getPointAtLength((L * k) / n); pts.push(P(p.x, p.y)); }
      } else {
        let x = 0, y = 0, sx = 0, sy = 0;
        for (const [, c, a] of d.matchAll(/([MLHVZmlhvz])([^MLHVZmlhvz]*)/g)) {
          const v = (a.match(/-?[\d.]+(?:e-?\d+)?/g) || []).map(Number), rel = c === c.toLowerCase();
          const go = (nx, ny) => { x = nx; y = ny; pts.push(P(x, y)); };
          if (/[ml]/i.test(c)) for (let k = 0; k < v.length; k += 2) { if (c === 'm' && k === 0 && pts.length) { parts.push([...pts]); pts.length = 0; } go((rel ? x : 0) + v[k], (rel ? y : 0) + v[k + 1]); if (/m/i.test(c) && k === 0) { sx = x; sy = y; } }
          else if (/h/i.test(c)) for (const q of v) go((rel ? x : 0) + q, y);
          else if (/v/i.test(c)) for (const q of v) go(x, (rel ? y : 0) + q);
          else go(sx, sy);
        }
      }
      parts.push(pts);
    }
    return parts;
  }

  // How many characters a unit of the drawing gets, so that a cell is 5 x 3 characters and
  // the characters keep their natural shape. A flat board: 8 x 5 per square (10 x 6 with two
  // layers of rooms). A cube (slanted lines): by the size of its cells.
  function scaleOf(list, double) {
    const cells = list.filter((s) => s.k === 'circle' && !none(s.fill) && s.r > 3);
    if (!cells.length) return null;
    const rs = cells.map((c) => c.r).sort((a, b) => a - b), r = rs[0];
    const slanted = list.some((s) => s.k === 'line' && Math.abs(s.x1 - s.x2) > 4 && Math.abs(s.y1 - s.y2) > 4);
    let D = Infinity;
    for (const a of cells) for (const b of cells) if (Math.abs(a.y - b.y) < 0.5 && b.x - a.x > r) D = Math.min(D, b.x - a.x);
    if (!Number.isFinite(D)) for (const a of cells) for (const b of cells) if (Math.abs(a.x - b.x) < 0.5 && b.y - a.y > r) D = Math.min(D, b.y - a.y);
    if (!Number.isFinite(D)) D = r * 3;
    const [kx, ky] = slanted ? [2.75 / r, 1.72 / r] : double ? [10 / D, 6 / D] : [8 / D, 5 / D];
    return { kx, ky, r, D, slanted, cells };
  }

  // draw the shapes on a grid that covers the drawing's own area (vb)
  function compose(list, vb, opts = {}) {
    const double = list.some((s) => s.cls.contains('dh-v'));
    const sc = opts.scale || scaleOf(list, double);
    if (!sc) return null;
    const { kx, ky, r, D, slanted } = sc;
    // the first cell sits exactly in the middle of a character
    const c0 = sc.cells[0], px = c0.x * kx - 0.5, py = c0.y * ky - 0.5;
    const ox = Math.floor(vb.x * kx - px) + px, oy = Math.floor(vb.y * ky - py) + py; // characters left of / above the grid
    const cols = Math.ceil((vb.x + vb.w) * kx - ox), rows = Math.ceil((vb.y + vb.h) * ky - oy);
    const g = new Grid(cols, rows), X = (x) => x * kx - ox, Y = (y) => y * ky - oy, cx = (x) => Math.floor(X(x) + 1e-6), cy = (y) => Math.floor(Y(y) + 1e-6);
    Object.assign(g, { x0: ox / kx, y0: oy / ky, cw: 1 / kx, rh: 1 / ky, sc });
    const ink = opts.ink || (dark.matches ? '#e8e8e8' : '#111');
    const inside = (q) => sc.cells.filter((c) => c.x > q.x && c.x < q.x + q.w && c.y > q.y && c.y < q.y + q.h);
    const rooms = list.some((s) => s.k === 'rect' && !none(s.fill) && s.w > D * 0.7 && inside(s).length);
    const tags = [], corners = [];

    list.forEach((s) => {
      const stroke = none(s.stroke) || !s.sw ? null : alpha(s.k === 'line' || s.k === 'path' || (s.k === 'rect' && none(s.fill)) ? firm(s.stroke) : s.stroke, s.op), fill = none(s.fill) ? null : alpha(s.fill, s.op);
      if (s.k === 'rect') {
        if (!stroke && !fill) return;
        const cs = inside(s);
        if (s.group.contains('hw-trap') || s.group.contains('hp-trap')) {
          const area = [Math.round(X(s.x)), Math.round(Y(s.y)), Math.round(X(s.x + s.w)) - 1, Math.round(Y(s.y + s.h)) - 1];
          if (s.op < 0.05 || s.group.contains('hw-trap') && !s.group.contains('still')) g.flash.push(area); else g.tint(...area, alpha(s.fill, 0.6));
          return;
        }
        if (!cs.length) { if (s.w < D * 0.7 && stroke) tags.push(s); return; }
        const xs = cs.map((c) => cx(c.x)), ys = cs.map((c) => cy(c.y)), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        if (!fill) { // a frame around a whole board
          if (double && s.cls.contains('dh-v')) g.box(x0 - 5, y0 - 3, x1 + 5, y1 + 3, stroke, s.sw > 3 ? ['#', '#', '#'] : ['=', '!', '*']);
          else if (!rooms || s.sw >= 1.8) g.box(x0 - 5, y0 - 3, x1 + 5, y1 + 3, stroke, s.sw >= 1.8 ? ['=', '|', '#'] : undefined);
          return;
        }
        const strong = s.sw >= 2.4;
        g.clear(x0 - 3, y0 - 2, x1 + 3, y1 + 2);
        corners.push([x0 - 3, y0 - 2]);
        g.tint(x0 - 3, y0 - 2, x1 + 3, y1 + 2, fill);
        if (stroke) g.box(x0 - 3, y0 - 2, x1 + 3, y1 + 2, stroke, strong ? ['=', '|', '#'] : undefined);
      } else if (s.k === 'line') {
        if (!stroke) return;
        if (slanted) g.line(X(s.x1), Y(s.y1), X(s.x2), Y(s.y2), stroke, { dots: s.dash, soft: s.dash });
        else {
          const a = { x: cx(s.x1), y: cy(s.y1) }, b = { x: cx(s.x2), y: cy(s.y2) };
          if (a.y === b.y) for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) { if (!s.dash) g.set(x, a.y, s.sw > 3.4 ? '=' : '-', stroke); else if (g.get(x, a.y) === ' ') g.set(x, a.y, '.', stroke); }
          else if (a.x === b.x) for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) { if (!s.dash) g.set(a.x, y, '|', stroke); else if (g.get(a.x, y) === ' ') g.set(a.x, y, ':', stroke); }
          else g.line(X(s.x1), Y(s.y1), X(s.x2), Y(s.y2), stroke, { dots: s.dash, soft: s.dash });
        }
      } else if (s.k === 'circle') {
        const x = cx(s.x), y = cy(s.y);
        if (!fill) { if (stroke && s.r > r * 1.1) g.ring(x, y, stroke); else if (stroke) g.disc(x, y, 3, { state: 'white', color: stroke }); return; }
        if (s.r > r * 1.15) { g.ring(x, y, fill, alpha(s.fill, 0.35)); return; } // a halo
        const p = rgb(s.fill), black = s.group.contains('black') || (!s.group.contains('hw-cell') && lum(s.fill) < 0.2 && !(dark.matches && p && p[0] - p[2] > 8));
        const state = black ? 'black' : s.group.contains('white') || (p && Math.abs(p[2] - p[0]) < 12) || (p && p[0] > p[2]) ? 'white' : 'undecided';
        const wrong = s.sw >= 2.2 && stroke && /^rgba?\((2[0-9]{2}|1[5-9]\d), (\d|[1-9]\d|1[01]\d), (\d|[1-9]\d|1[01]\d)[,)]/.test(stroke);
        g.disc(x, y, 3, { state, color: wrong ? stroke : discInk(state, stroke), fill: wrong ? stroke : discInk('black'), bg: discPaper(state) });
      } else if (s.k === 'text') {
        const word = s.s.trim(); if (!word) return;
        const color = none(s.fill) ? ink : alpha(s.fill, s.op);
        if (/[^\x20-\x7e×−]/.test(word)) { g.free.push({ x: s.x, y: s.y, s: word, color, size: s.size, anchor: s.anchor }); return; }
        const t = word.replace(/×/g, 'x').replace(/−/g, '-').replace(/\s+/g, ' ');
        const y = cy(s.turned ? s.y : s.y - s.size * 0.33), x = cx(s.x);
        const cell = sc.cells.find((c) => Math.abs(c.x - s.x) < r * 0.7 && Math.abs(c.y - (s.y - s.size * 0.33)) < r * 0.8);
        if (cell) {
          const black = g.get(cx(cell.x) - 2, cy(cell.y)) === '#';
          if (black) for (let q = -1; q <= 1; q++) g.set(cx(cell.x) + q, cy(cell.y), ' ', '');
          g.text(cx(cell.x) - Math.floor((t.length - 1) / 2), cy(cell.y), t, black ? discInk('black') : lum(color) > 0.8 && !dark.matches ? ink : readable(color)); return;
        }
        // a room's name in its corner
        const corner = t.length === 1 && corners.find(([a, b]) => Math.abs(a - x) <= 2 && Math.abs(b - y) <= 1);
        if (corner) { g.set(corner[0], corner[1], t, color); return; }
        const tag = tags.find((q) => s.x > q.x && s.x < q.x + q.w && s.y > q.y && s.y < q.y + q.h + 2);
        if (tag) { // a room's name, on the corner of its box
          const u = cx(s.x), v = cy(s.y - s.size * 0.33), k = g.at(u, v);
          // a room's letter in its corner: the color of its border, which is made to stand out
          g.text(u, v, t, dark.matches && t.length === 1 && g.ch[k] === '+' ? g.color[k] : color); return;
        }
        const x0 = s.turned ? Math.round(X(s.x)) - t.length + 1 : s.anchor === 'middle' ? Math.round(X(s.x) - t.length / 2) : s.anchor === 'end' ? Math.round(X(s.x)) - t.length : Math.round(X(s.x));
        g.text(Math.max(0, Math.min(cols - t.length, x0)), y, t, color);
      } else if (s.k === 'path') path(g, s, stroke, fill, X, Y, D);
    });
    return g;
  }

  // the colors of a cell: characters that stand out on the paper color of the cell
  const discInk = (state, stroke) => (state === 'black' ? (dark.matches ? '#9a9a9a' : '#111') : state === 'white' ? (dark.matches ? '#1b1b1b' : '#333') : dark.matches ? '#24506f' : '#2f6c9c');
  const discPaper = (state) => (state === 'black' ? (dark.matches ? '#000' : '') : state === 'white' ? (dark.matches ? '#f4f4f4' : '#fff') : dark.matches ? '#a9c6de' : '#dcecf9');
  const readable = (c) => (dark.matches && lum(c) > 0.55 ? '#111' : c); // letters on the light paper of a cell

  function path(g, s, stroke, fill, X, Y, D) {
    const all = s.parts.flat(), xs = all.map((p) => p.x), ys = all.map((p) => p.y);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    const slanting = s.parts.every((p) => p.every((q, k) => !k || (Math.abs(q.x - p[k - 1].x) > 1 && Math.abs(q.y - p[k - 1].y) > 1)));
    if (s.cls.contains('fig-arrow')) { // a line and its open head
      for (const p of s.parts) {
        if (p.length < 3) { g.line(X(p[0].x), Y(p[0].y), X(p[1].x), Y(p[1].y), stroke); continue; }
        const dx = p[1].x - (p[0].x + p[2].x) / 2, dy = p[1].y - (p[0].y + p[2].y) / 2;
        g.set(Math.floor(X(p[1].x - dx * 0.4)), Math.floor(Y(p[1].y)), Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '>' : '<') : dy > 0 ? 'v' : '^', stroke);
      }
      return;
    }
    if (stroke && !fill && slanting && w < D * 0.6 && h < D * 0.6 && (s.cls.contains('mk') || s.cls.contains('fig-mark') || s.parts.length === 2 || all.length === 3)) {
      mark(g, Math.floor(X((Math.max(...xs) + Math.min(...xs)) / 2)), Math.floor(Y((Math.max(...ys) + Math.min(...ys)) / 2)), s.parts.length === 2, stroke);
      return;
    }
    if (fill && (!stroke || (w < D * 0.4 && h < D * 0.4))) { // arrowheads: the tip faces the shortest side
      for (const q of s.parts) {
        const p = q.slice(0, 3); if (p.length < 3) continue;
        const side = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), len = [side(p[1], p[2]), side(p[0], p[2]), side(p[0], p[1])];
        const k = len.indexOf(Math.min(...len)), tip = p[k], a = p[(k + 1) % 3], b = p[(k + 2) % 3];
        const dx = tip.x - (a.x + b.x) / 2, dy = tip.y - (a.y + b.y) / 2;
        const c = Math.abs(dx) > Math.abs(dy) * 1.5 ? (dx > 0 ? '>' : '<') : Math.abs(dy) > Math.abs(dx) * 1.5 ? (dy > 0 ? 'v' : '^') : (dx > 0) === (dy > 0) ? '\\' : '/';
        g.set(Math.floor(X(tip.x - dx * 0.4)), Math.floor(Y(tip.y - dy * 0.4)), c, fill);
      }
      return;
    }
    if (!stroke) return;
    for (const p of s.parts) for (let k = 0; k + 1 < p.length; k++) g.line(X(p[k].x), Y(p[k].y), X(p[k + 1].x), Y(p[k + 1].y), stroke, { dots: s.dash && k % 2 === 1, soft: s.dash });
  }

  // right and wrong, three rows tall
  const MARK = { bad: ['\\ /', ' X ', '/ \\'], good: ['   /', '\\ / ', ' V  '] };
  function mark(g, x, y, bad, color) {
    const m = bad ? MARK.bad : MARK.good;
    g.clear(x - 2, y - 1, x + 2, y + 1);
    m.forEach((row, k) => [...row].forEach((c, j) => { if (c !== ' ') g.set(x - 1 + j, y - 1 + k, c, color); }));
  }

  // The two figures of the 4D board with every coordinate (their originals come from LaTeX,
  // as outlines): the same board, drawn right on the grid, with room for the numbers.
  const FOUR = { A: ['#9e189e', '#ffb2ff'], B: ['#189e45', '#b2ffcc'], C: ['#18719e', '#b2e5ff'], D: ['#9e7118', '#ffe5b2'], E: ['#45189e', '#ccb2ff'] };
  const FOUR_D = { A: ['#e06ce0', '#5c2b5c'], B: ['#6ce093', '#2b5c3b'], C: ['#6cb9e0', '#2b4c5c'], D: ['#e0ba6c', '#5c4c2b'], E: ['#936ce0', '#3b2b5c'] };
  const AXES = () => (dark.matches ? { x: '#7f9cff', y: '#ff7a7a', z: '#5fd35f', w: '#ffa64d' } : { x: '#0000b3', y: '#b30000', z: '#008000', w: '#c25f00' });
  const roomAt = (x, y, z, w) => (z === 2 ? (w === 1 ? 'D' : 'E') : y === 1 ? 'A' : w === 1 ? 'B' : 'C');
  function board3d(stacked) {
    const PX = 26, PY = 14, ZX = 13, ZY = -6, W = 68, H = 32, col = dark.matches ? FOUR_D : FOUR, ink = dark.matches ? '#e8e8e8' : '#111', gray = dark.matches ? '#8a8f94' : '#949aa0';
    const g = new Grid(stacked ? W : 2 * W, stacked ? 2 * H : H + 1);
    for (let w = 1; w <= 2; w++) {
      const ox = 15 + (stacked ? 0 : (w - 1) * W), oy = 11 + (stacked ? (w - 1) * H : 0);
      const at = (x, y, z) => [ox + (x - 1) * PX + (z - 1) * ZX, oy + (y - 1) * PY + (z - 1) * ZY];
      // the cube around the cells: its hidden edges dotted
      const b = (x, y, z) => { const [u, v] = at(x ? 2 : 1, y ? 2 : 1, z ? 2 : 1); return [u + (x ? 1 : -1) * 6 + (z ? 5 : -5) + 0.5, v + (y ? 1 : -1) * 2.6 + (z ? -2.3 : 2.3) + 0.5]; };
      for (let i = 0; i < 8; i++) for (const k of [1, 2, 4]) if (!(i & k)) {
        const p = b(i & 1, i & 2, i & 4), q = b((i | k) & 1, (i | k) & 2, (i | k) & 4), hidden = i === 6 || (i | k) === 6; // the corner at the back, left, below
        g.line(...p, ...q, gray, { dots: hidden, soft: hidden });
      }
      // edges between cells: a room's own in its color, others dotted
      const all = []; for (const z of [2, 1]) for (const y of [1, 2]) for (const x of [1, 2]) all.push([x, y, z]);
      for (const same of [false, true]) for (const p of all) for (let k = 0; k < 3; k++) if (p[k] === 1) {
        const q = [...p]; q[k] = 2; const r = roomAt(...p, w), one = r === roomAt(...q, w); if (one !== same) continue;
        const [a, c] = at(...p), [d, e] = at(...q); g.line(a + 0.5, c + 0.5, d + 0.5, e + 0.5, one ? col[r][0] : gray, { dots: !one, soft: !one });
      }
      for (const [x, y, z] of all) {
        const [u, v] = at(x, y, z), r = roomAt(x, y, z, w), t = `(${x},${y},${z},${w})`;
        g.disc(u, v, 3, { state: 'undecided', color: discInk('undecided'), bg: discPaper('undecided'), label: r, labelColor: FOUR[r][0] });
        // in front: at the left (above, below); at the back: at the right, above
        const tx = z === 1 ? u - 10 : u + 2, ty = z === 1 && y === 2 ? v + 2 : v - 2;
        g.clear(tx, ty, tx + 8, ty); g.text(tx, ty, t, col[r][0]);
      }
      g.text(ox + 17, oy + 20, `w = ${w}`, ink);
    }
    axes3(g, 60, g.rows - (stacked ? 5 : 6));
    return Object.assign(g, { x0: 0, y0: 0, cw: 1, rh: 1.6 });
  }
  function axes3(g, x, y) {
    const c = AXES();
    g.text(x, y, '+----> x', c.x); g.set(x, y, '+', dark.matches ? '#e8e8e8' : '#111');
    g.set(x + 1, y - 1, '/', c.z); g.set(x + 2, y - 2, '/', c.z); g.set(x + 4, y - 3, 'z', c.z);
    g.set(x, y + 1, '|', c.y); g.set(x, y + 2, '|', c.y); g.set(x, y + 3, 'v', c.y); g.set(x, y + 4, 'y', c.y);
  }
  function boardSlices() {
    const PX = 12, PW = 27, PH = 19, ink = dark.matches ? '#e8e8e8' : '#111', col = dark.matches ? FOUR_D : FOUR;
    const g = new Grid(7 + 2 * PW + 11, 2 + 2 * PH);
    for (const z of [1, 2]) g.text(7 + (z - 1) * PW + 9, 0, `z = ${z}`, ink);
    for (const w of [1, 2]) {
      g.text(0, 2 + (w - 1) * PH + 8, `w = ${w}`, ink);
      for (const z of [1, 2]) {
        const ox = 7 + (z - 1) * PW + 5, oy = 2 + (w - 1) * PH + 4, rows = z === 1 ? [[1, 1], [2, 2]] : [[1, 2]], Y = (y) => oy + (y - 1) * 8;
        for (const [a, b] of rows) {
          const r = roomAt(1, a, z, w), [edge, fill] = col[r];
          g.tint(ox - 4, Y(a) - 2, ox + PX + 4, Y(b) + 2, fill); g.box(ox - 4, Y(a) - 2, ox + PX + 4, Y(b) + 2, edge); g.set(ox - 4, Y(a) - 2, r, edge);
          for (let y = a; y <= b; y++) for (let x = ox; x < ox + PX; x++) g.set(x, Y(y), '-', edge);
          if (b > a) for (const x of [ox, ox + PX]) for (let y = Y(a); y < Y(b); y++) g.set(x, y, '|', edge);
          for (let y = a; y <= b; y++) for (const x of [1, 2]) {
            const u = ox + (x - 1) * PX, v = Y(y);
            g.disc(u, v, 3, { state: 'undecided', color: discInk('undecided'), bg: discPaper('undecided') });
            g.text(u - 4, y === 1 ? v - 3 : v + 3, `(${x},${y},${z},${w})`, ink); g.set(u, y === 1 ? v - 2 : v + 2, y === 1 ? 'v' : '^', ink);
          }
        }
      }
    }
    const kx = 7 + 2 * PW + 1; let ky = 5;
    for (const [a, b] of ['xy', 'zw']) { g.text(kx, ky, `+----> ${a}`, ink); g.set(kx, ky + 1, '|', ink); g.set(kx, ky + 2, '|', ink); g.set(kx, ky + 3, 'v', ink); g.set(kx, ky + 4, b, ink); ky += 8; }
    return Object.assign(g, { x0: 0, y0: 0, cw: 1, rh: 1.6 });
  }

  // ---- 3. pictures made of pixels ---------------------------------------------------------

  // How much ink each character has in six places of its cell (2 across, 3 down): a part of a
  // picture becomes the character whose ink lies in the same places.
  const EDGE = " .,'`-_~:;\"^|/\\()<>+=xvLJTYVoO7", RAMP = ' .:-=+*#%@';
  // a color, darker (on a light background) or lighter, so that its characters stand out
  const stand = (c, back) => { const p = rgb(c), k = (back[0] * 0.3 + back[1] * 0.59 + back[2] * 0.11) / 255 > 0.45; return `rgb(${p.slice(0, 3).map((q) => Math.round(k ? q * 0.62 : q + (255 - q) * 0.35)).join(', ')})`; };
  let glyphs = null;
  function shapesOfGlyphs() {
    if (glyphs) return glyphs;
    const w = 24, h = 38, c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    glyphs = [...EDGE].map((ch) => {
      x.clearRect(0, 0, w, h); x.font = `${w / ADV}px ${FONT}`; x.textAlign = 'center'; x.fillText(ch, w / 2, h / 2 + (0.25 * w) / ADV);
      const d = x.getImageData(0, 0, w, h).data, v = [0, 0, 0, 0, 0, 0];
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) v[((j * 3 / h) | 0) * 2 + ((i * 2 / w) | 0)] += d[(j * w + i) * 4 + 3] / 255;
      return { ch, v: v.map((q) => q / ((w * h) / 6) / 0.42) }; // 0.42: a character's ink is never a full block
    });
    return glyphs;
  }
  // draw(ctx, width, height): paints the picture. back: its background color, or null when it is
  // transparent. shade: solid parts by brightness (a ball), else with one full character.
  // keep: a moving picture's memory ({ mix } at first). Each frame is mixed with the one before (mix: how much of the new one), and a
  // character stays until another one fits clearly better: without it they flicker.
  function fromPixels(draw, cols, rows, { back = null, shade = false, color = null, solid = '#', wash = 0, scratch = {}, fine = true, keep = null } = {}) {
    const u = fine ? 6 : 4, v = fine ? 9 : 6, w = cols * u, h = rows * v, G = shapesOfGlyphs().filter((p) => fine || !/[A-Za-z0-9]/.test(p.ch));
    const c = scratch.c || (scratch.c = document.createElement('canvas'));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; scratch.x = null; }
    const x = scratch.x || (scratch.x = c.getContext('2d', { willReadFrequently: true }));
    const key = `${cols} ${rows} ${back}`, old = keep?.key === key;
    if (keep && !old) Object.assign(keep, { key, ch: new Array(cols * rows).fill(' '), solid: new Uint8Array(cols * rows), by: new Map(G.map((p) => [p.ch, p])) });
    if (old) x.globalAlpha = keep.mix; else { x.clearRect(0, 0, w, h); if (back) { x.fillStyle = `rgb(${back})`; x.fillRect(0, 0, w, h); } }
    draw(x, w, h); x.globalAlpha = 1;
    const d = x.getImageData(0, 0, w, h).data, g = new Grid(cols, rows), cov = new Float32Array(6);
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      cov.fill(0); let R = 0, Gr = 0, B = 0, A = 0;
      for (let j = 0; j < v; j++) for (let i = 0; i < u; i++) {
        const o = ((r * v + j) * w + q * u + i) * 4;
        let a = d[o + 3] / 255;
        if (back) a = Math.min(1, (Math.abs(d[o] - back[0]) + Math.abs(d[o + 1] - back[1]) + Math.abs(d[o + 2] - back[2])) / 90);
        if (a < 0.04) continue;
        cov[((j * 3 / v) | 0) * 2 + ((i * 2 / u) | 0)] += (a * 6) / (u * v); R += d[o] * a; Gr += d[o + 1] * a; B += d[o + 2] * a; A += a;
      }
      const full = A / (u * v), at = r * cols + q, was = old ? keep.ch[at] : null, solidWas = old && keep.solid[at];
      const isSolid = full > (!old ? 0.8 : solidWas ? 0.68 : 0.86);
      if (keep) { keep.ch[at] = ' '; keep.solid[at] = isSolid ? 1 : 0; }
      if (full < (!old ? 0.03 : was === ' ' ? 0.06 : 0.025)) continue;
      const ink = color || `rgb(${(R / A) | 0},${(Gr / A) | 0},${(B / A) | 0})`;
      let ch;
      if (isSolid) {
        const level = 11.5 - (Math.max(R, Gr, B) / A / 255) * 9;
        ch = !shade ? solid : solidWas && Math.abs(Math.max(2, Math.min(9, level)) - RAMP.indexOf(was)) < 0.9 ? was : RAMP[Math.max(2, Math.min(9, Math.round(level)))];
      }
      else {
        // a moving picture: an even, faint veil (the bowl's glass) is a quiet dot, and what swims behind it is drawn without it
        const veil = keep ? Math.min(...cov) : 0;
        if (veil > 0.03 && full < 0.5 && Math.max(...cov) - veil < (was === '.' ? 0.22 : 0.14)) { keep.ch[at] = '.'; g.set(q, r, '.', wash ? stand(ink, back) : ink); continue; }
        if (veil < 0.5) for (let k = 0; k < 6; k++) cov[k] -= veil;
        const miss = (p) => { let e = 0; for (let k = 0; k < 6; k++) e += (p.v[k] - cov[k]) ** 2; return e; };
        let best = Infinity;
        for (const p of G) { const e = miss(p); if (e < best) { best = e; ch = p.ch; } }
        if (old && was !== ' ' && !solidWas && miss(keep.by.get(was)) < best + 0.25) ch = was;
      }
      if (keep) keep.ch[at] = ch;
      if (ch !== ' ') g.set(q, r, ch, wash ? stand(ink, back) : ink);
      if (wash && isSolid) g.bg[r * cols + q] = alpha(ink, wash);
    }
    return g;
  }

  // the grid on a canvas (moving pictures): cells of cw x rh pixels from (x0, y0)
  function onCanvas(ctx, g, cw, rh, x0 = 0, y0 = 0) {
    const size = cw / ADV, pr = ctx.getTransform().a || 1, px = (v) => Math.round(v * pr) / pr; // whole pixels: no seams
    ctx.font = `${size}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    for (let y = 0; y < g.rows; y++) {
      const Y = y0 + (y + 0.5) * rh + 0.25 * size;
      for (let x = 0; x < g.cols; ) {
        const i = y * g.cols + x, b = g.bg[i];
        let n = 1; while (x + n < g.cols && g.bg[i + n] === b) n++;
        if (b) { ctx.fillStyle = b; const l = px(x0 + x * cw), t = px(y0 + y * rh); ctx.fillRect(l, t, px(x0 + (x + n) * cw) - l, px(y0 + (y + 1) * rh) - t); }
        x += n;
      }
      for (let x = 0; x < g.cols; ) {
        const i = y * g.cols + x;
        if (g.ch[i] === ' ') { x++; continue; }
        let n = 1; while (x + n < g.cols && g.ch[i + n] !== ' ' && g.color[i + n] === g.color[i]) n++;
        ctx.fillStyle = g.color[i]; ctx.fillText(g.ch.slice(i, i + n).join(''), x0 + x * cw, Y);
        x += n;
      }
    }
  }

  // ---- the koi pond on the home page (assets/previews/fish.js moves the fish) ----------

  const noise = (a, b) => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return q - Math.floor(q); };
  const soft = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (noise(i, j) * (1 - a) + noise(i + 1, j) * a) * (1 - b) + (noise(i, j + 1) * (1 - a) + noise(i + 1, j + 1) * a) * b; };
  function pond(ctx, { w, h, fish, rocks, pads, LEN }) {
    const CW = w < 500 ? 5.4 : 6.4, RH = CW * 1.6, cols = Math.ceil(w / CW), rows = Math.ceil(h / RH), g = new Grid(cols, rows), night = dark.matches;
    const T = performance.now() / 1000, water = night ? ['#28504a', '#316058', '#3d7369'] : ['#b9d8cb', '#a3c9ba', '#86b5a3'];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const v = soft(x * 0.09 + T * 0.18, y * 0.22) * 0.7 + 0.3 * soft(x * 0.23, y * 0.5 - T * 0.12) + 0.06 * Math.sin(x * 0.2 - T * 0.9 + y * 0.6);
      if (v > 0.36) g.set(x, y, v < 0.46 ? '.' : v < 0.56 ? '-' : v < 0.68 ? '~' : '=', water[v < 0.46 ? 0 : v < 0.6 ? 1 : 2]);
    }
    const each = (cx, cy, r, f) => { for (let y = Math.max(0, Math.floor((cy - r) / RH)); y <= Math.min(rows - 1, (cy + r) / RH); y++) for (let x = Math.max(0, Math.floor((cx - r) / CW)); x <= Math.min(cols - 1, (cx + r) / CW); x++) f(x, y, (x + 0.5) * CW - cx, (y + 0.5) * RH - cy); };
    for (const r of rocks) each(r.x, r.y, r.out, (x, y, dx, dy) => {
      const a = Math.atan2(dy, dx) / (2 * Math.PI) * r.shape.length, i = Math.floor(a), f = a - i, n = r.shape.length, R = r.r * (r.shape[(i + n) % n] * (1 - f) + r.shape[(i + 1 + n) % n] * f), q = Math.hypot(dx, dy) / R;
      if (q < 1) { g.set(x, y, q > 0.8 ? '%' : dx + dy < -R * 0.35 ? ':' : dx + dy < R * 0.3 ? 'o' : '8', night ? '#8b8d85' : '#7d766a'); g.tint(x, y, x, y, night ? '#383a35' : '#d2cdc3'); }
    });
    // one koi in four, twice as large, and gently kept apart, so that each one can be seen
    const L = LEN * 2, some = fish.filter((f, k) => k % 4 === 0).map((f) => ({ ...f }));
    for (let k = 0; k < 12; k++) for (let i = 0; i < some.length; i++) for (let j = i + 1; j < some.length; j++) {
      const a = some[i], b = some[j], dx = b.x - a.x || 0.01, dy = b.y - a.y, q = Math.hypot(dx, dy) || 0.01, m = Math.max(0, L * 0.95 - q) * 0.3;
      a.x -= (dx / q) * m; a.y -= (dy / q) * m; b.x += (dx / q) * m; b.y += (dy / q) * m;
    }
    for (const f of some) {
      const th = Math.atan2(f.vy, f.vx), c = Math.cos(th), n = Math.sin(th), wag = Math.sin(f.phase), [body, patch, spots] = f.look;
      each(f.x, f.y, L * 0.72, (x, y, dx, dy) => {
        const u = (dx * c + dy * n) / (L / 2), v = (-dx * n + dy * c) / (L * 0.13) - 0.5 * wag * Math.max(0, 0.4 - u); // u: tail -1 to nose 1; v: across
        const wide = u > 1 || u < -1.4 ? 0 : u > -0.72 ? Math.pow(Math.max(0, 1 - Math.abs(u * 0.93) ** 2.6), 0.6) + 0.12 : 0.3 + (-0.72 - u) * 1.9;
        const fin = u > 0 && u < 0.36 && Math.abs(v) >= wide && Math.abs(v) < 1.75;
        if (Math.abs(v) >= wide && !fin) { if (Math.abs(v) < wide + 0.55 && wide > 0) { g.set(x, y, ' ', ''); g.tint(x, y, x, y, ''); } return; } // clear water around it
        const s = f.seed, red = patch && (Math.hypot((u - 0.56) / 0.36, v - (s - 0.5)) < 1 || Math.hypot((u + 0.16) / 0.32, v - (0.5 - s)) < 1), spot = spots && (Math.hypot((u - 0.16) / 0.2, v - 0.5) < 0.9 || Math.hypot((u + 0.44) / 0.2, v + 0.4) < 0.9);
        const ink = fin || u < -0.72 ? (patch ? '#e58a6d' : body) : spot ? (night ? '#111' : '#2a2a2a') : red ? patch : body, pale = ink === '#fbf7f0';
        g.set(x, y, fin ? (v > 0) === (c > 0) ? '\\' : '/' : u < -0.72 ? (Math.abs(n) > 0.8 ? 'v' : c > 0 ? '>' : '<') : u > 0.72 ? '@' : red || spot ? '#' : pale ? 'o' : '8', pale ? '#a08873' : ink);
        g.tint(x, y, x, y, fin || u < -0.72 ? '' : pale ? '#fffaf0' : alpha(`rgb(${[1, 3, 5].map((k) => parseInt(ink.slice(k, k + 2), 16)).join(', ')})`, night ? 0.35 : 0.25));
      });
    }
    for (const p of pads) each(p.x, p.y, p.r, (x, y, dx, dy) => {
      const q = Math.hypot(dx, dy) / p.r; if (q > 1) return;
      let a = Math.atan2(dy, dx) - p.a; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) < 0.24 && q > 0.1) return;
      const fx = Math.hypot(dx + Math.cos(p.a) * p.r * 0.2, dy + Math.sin(p.a) * p.r * 0.2) / (p.r * 0.46);
      if (p.flower && fx < 1) { g.set(x, y, fx < 0.4 ? '*' : '@', fx < 0.4 ? '#c99a1c' : night ? '#f0a3bd' : '#d8638c'); g.tint(x, y, x, y, night ? '#6b3b4b' : '#fbdde7'); return; }
      g.set(x, y, q > 0.82 ? 'o' : Math.abs(((a / 0.55 + 20) % 1) - 0.5) < 0.16 ? '-' : '%', night ? '#8cc27e' : '#3f7a35'); g.tint(x, y, x, y, night ? '#24452a' : '#bfe0ae');
    });
    ctx.clearRect(0, 0, w, h); onCanvas(ctx, g, CW, RH);
  }

  // ---- on the page --------------------------------------------------------------------

  // icons and marks: the drawing's first path -> the characters that stand for it
  const ICONS = [['M19 12H5M11', '<-'], ['M9 14L4', '<-'], ['M15 14l5', '->'], ['M6.5 3.5h11', '[v]'], ['M4 12a8', '[^]'], ['M4 7h16', '|_|'], ['M9 18h6', '(!)'], ['M8 12.3', '(v)'], ['M9.5 4H5', '[>'], ['M9.8 8.8', '||'],
    ['M3 12h18', '(@)'], ['M9.6 9.4', '(?)'], ['M8 5.5v13', '|>'], ['M6 6l12', 'X'], ['M4 9V4', '[ ]'], ['M4 6h9', '-o-'], ['M15.5 15.5L20 20M7.5 10.5h6M10.5', '(+)'], ['M15.5 15.5L20 20M7.5', '(-)'],
    ['M5 12h13', '->'], ['M6 9.5l6', 'v'], ['M10 14a4.5', 'o-o'], ['M15 4.5 7.5', '<'], ['M9 6l6', '>']];
  const BOARD = ['# o #', 'o o o', 'o # o'];
  const SMALL = { // the games' icons: a 3 x 3 board; two frames; three boards in a row
    'heyawake/icon.svg': () => icon3([['+-----+', ...BOARD.map((r) => `|${r}|`), '+-----+']], ['#b0603a', '#e0956b']),
    'double-heyawake/icon.svg': () => icon3([['*==+==*', ...BOARD.map((r) => `!${r}!`), '*==+==*']], ['#5a35ad', '#a98cf0']),
    'heyawake4d/icon.svg': () => icon3([['  +-----+', ' +-----+|', '+-----+||', '|# o #||+', '|o o o|+ ', '|o # o|  ', '+-----+  ']], ['#111', '#f2f2f2']),
  };
  // the gestures (4D Heyawake): fingers are o, a mouse's button is #
  const MOUSE = (a, b) => ['+-+-+' + a[0], b + a[1], '|   |' + a[2], '+---+' + (a[3] || '    ')];
  const GESTURES = [['M24 11a13', [' .---> ', '(  o  )', " '---' "]], ['M24 14V5', ['   ^   ', '< o o >', '   v   ']], ['M14 34l-8', ['    o->', '       ', '<-o    ']], ['r="16"', ['  .-.  ', ' ( o ) ', "  '-'  "]],
    ['M37.5 16.9', MOUSE([' .->', '(   ', " '-'"], '|#| |')], ['M37 16v19', MOUSE(['  ^ ', ' <+>', '  v '], '| |#|')], ['M35 11v10', MOUSE(['  ^ ', '  | ', '  v '], '| : |')], ['x="15.5"', ['+-+-+', '|#| |', '|   |', '+---+']]];
  function gesture(svg) {
    const html = svg.innerHTML, hit = GESTURES.find(([d]) => html.includes(d)); if (!hit) return;
    const rows = hit[1], cols = rows[0].length, g = new Grid(cols, rows.length), cw = cols > 7 ? 5.33 : cols > 5 ? 6.6 : 5.8, rh = cw * 1.6;
    rows.forEach((r, y) => g.text(0, y, r, 'currentColor'));
    svg.append(make('g', { class: 'asc' }, markup(g, { x0: 24 - (cols * cw) / 2, y0: 24 - (rows.length * rh) / 2, cw, rh })));
  }
  function missing(svg) { // 404: a room for each digit
    svg.querySelector(':scope > .asc')?.remove();
    const g = new Grid(43, 12), line = dark.matches ? '#e0956b' : '#b0603a', cw = 226 / 43, rh = cw * 1.6;
    [['# #', '# #', '###', '  #', '  #'], ['###', '# #', '# #', '# #', '###'], ['# #', '# #', '###', '  #', '  #']].forEach((rows, d) => {
      const x = d * 15;
      g.tint(x, 0, x + 12, 11, dark.matches ? '#5c3b2c' : '#fbe3d6');
      for (const y of [0, 11]) g.text(x, y, '+-----------+', line);
      for (let y = 1; y < 11; y++) { g.set(x, y, '|', line); g.set(x + 12, y, '|', line); }
      rows.forEach((r, y) => [...r].forEach((c, i) => { for (const q of [1, 2]) g.text(x + 1 + i * 4, y * 2 + q, c === '#' ? '###' : q === 1 ? ' . ' : '   ', c === '#' ? (dark.matches ? '#fff' : '#111') : line); }));
    });
    svg.append(make('g', { class: 'asc' }, markup(g, { x0: 4, y0: 59 - 6 * rh, cw, rh })));
  }
  function icon3([rows], line) {
    const g = new Grid(Math.max(...rows.map((r) => r.length)), rows.length), d = dark.matches ? 1 : 0;
    rows.forEach((r, y) => [...r].forEach((c, x) => { if (c !== ' ') g.set(x, y, c, c === '#' ? ['#111', '#f2f2f2'][d] : c === 'o' ? ['#2f6c9c', '#9cc4e4'][d] : line[d]); }));
    return Object.assign(g, { x0: 0, y0: 0, cw: 1, rh: 1.6 });
  }
  const make = (name, attrs = {}, html = '') => { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.innerHTML = html; return e; };
  const art = (g, from = 0, to = g.cols - 1, tight = false) => {
    let top = 0, end = g.rows - 1; // tight: without the blank rows above and below
    const blank = (y) => { for (let x = from; x <= to; x++) if (g.ch[y * g.cols + x] !== ' ' || g.bg[y * g.cols + x]) return false; return true; };
    if (tight) { while (top < end && blank(top)) top++; while (end > top && blank(end)) end--; }
    const e = make('svg', { class: 'asc', viewBox: `${r2(g.x0 + from * g.cw)} ${r2(g.y0 + top * g.rh)} ${r2((to - from + 1) * g.cw)} ${r2((end - top + 1) * g.rh)}`, 'aria-hidden': 'true' }, markup(g, { ...g, from, to })); e.dataset.cols = to - from + 1; return e;
  };

  function markSvg(svg) { // × and ✓ in the text and beside a figure
    const v = svg.viewBox.baseVal, bad = (svg.querySelector('path')?.getAttribute('d') || '').split(/M/).length > 2, g = new Grid(5, 3), rh = v.height / 3, cw = rh / 1.6;
    mark(g, 2, 1, bad, 'currentColor');
    svg.append(make('g', { class: 'asc' }, markup(g, { x0: v.x + v.width / 2 - 2.5 * cw, y0: v.y, cw, rh })));
  }
  function iconSvg(svg) {
    const html = svg.innerHTML, hit = ICONS.find(([d]) => html.includes(`d="${d}`)), t = hit ? hit[1] : html.includes('cx="5.5"') ? '...' : html.includes('r="1.6"') ? '.:.' : null;
    if (!t) return;
    const size = t.length > 2 ? 15 : t.length > 1 ? 18 : 20;
    svg.append(make('g', { class: 'asc' }, `<text x="12" y="${12 + size * 0.25}" font-size="${size}" fill="currentColor">${esc(t)}</text>`));
  }
  // a figure keeps its place and size: the characters go into the same drawing
  function figure(svg, still = false) {
    svg.querySelector(':scope > .asc')?.remove();
    const vb = svg.vb0 || (svg.vb0 = (({ x, y, width, height }) => ({ x, y, w: width, h: height }))(svg.viewBox.baseVal));
    const g = compose(shapesOf(svg), vb);
    if (!g) return false;
    svg.append(make('g', { class: 'asc' }, markup(g, g)));
    if (still) Object.assign(svg.style, { width: `${Math.round((vb.w / g.cw) * 6.8)}px`, height: 'auto', maxWidth: '100%' }); // an example: large enough to read
    return true;
  }
  // a live board: a second drawing exactly over the first, redrawn when the first changes
  function live(host) {
    const draw = () => {
      const svg = host.querySelector(':scope > svg:not(.asc)');
      host.querySelector(':scope > .asc')?.remove();
      if (!svg) return;
      const v = svg.viewBox.baseVal, g = compose(shapesOf(svg), { x: v.x, y: v.y, w: v.width, h: v.height });
      if (g) host.append(make('svg', { class: 'asc', viewBox: svg.getAttribute('viewBox'), 'aria-hidden': 'true' }, markup(g, g)));
    };
    watch(host, draw);
  }
  const redraws = new Set(); // everything that depends on the colors (light / dark)
  function watch(el, draw) {
    const o = new MutationObserver(() => { draw(); o.takeRecords(); });
    draw();
    o.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style'] });
    redraws.add(() => { draw(); o.takeRecords(); });
  }

  // One picture: 7 to 8.4 px per character, the whole width at most. If the characters would get
  // too small (a phone), the picture is cut where nothing is drawn and the parts are stacked.
  function hang(img, make1) {
    const box = document.createElement('span');
    box.className = `asc-fig ${img.className}`; box.setAttribute('role', 'img'); box.setAttribute('aria-label', img.alt || '');
    const big = Number(img.dataset.ch) || 8;
    let shown = 0;
    const draw = (force) => {
      const W = column.clientWidth - pad; // 0 while hidden (a closed help window): drawn once it opens
      if (W < 40 || (!force && Math.abs(W - shown) < 2)) return;
      shown = W;
      const g = make1(W); if (!g) return;
      const cuts = W / g.cols < 5 && !g.whole ? cutsOf(g, Math.floor(W / 5.2)) : [[0, g.cols - 1]];
      const cw = Math.min(big, ...cuts.map(([a, b]) => W / (b - a + 1)));
      box.replaceChildren(...cuts.map(([a, b]) => { const e = art(g, a, b, cuts.length > 1); e.style.width = `${r2(cw * (b - a + 1))}px`; return e; }));
    };
    img.replaceWith(box);
    const column = columnOf(box), cs = getComputedStyle(column), pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    draw(true); redraws.add(() => draw(true));
    new ResizeObserver(() => draw(false)).observe(column);
  }
  // the width a picture may take: its column's
  const columnOf = (el) => { let p = el.parentElement; while (p && !/^(block|flex|grid|list-item)$/.test(getComputedStyle(p).display)) p = p.parentElement; for (; p && p.matches('.f4-pair, .hw-rulefig, figure, .fig-pair, .rf, .assume-step, .assume-fig'); p = p.parentElement); return p; };
  function cutsOf(g, max) { // blank columns, widest gap first
    const blank = (x) => { for (let y = 0; y < g.rows; y++) if (g.ch[y * g.cols + x] !== ' ' || g.bg[y * g.cols + x]) return false; return true; };
    const out = [];
    const split = (a, b) => {
      while (a < b && blank(a)) a++; while (b > a && blank(b)) b--;
      if (b - a + 1 <= max) { out.push([a, b]); return; }
      let best = null;
      for (let x = a + 1, s = -1; x < b; x++) { if (blank(x)) { if (s < 0) s = x; const len = x - s + 1, mid = (s + x) / 2, score = Math.min(len, 6) - Math.abs(mid - (a + b) / 2) / 12; if (len >= 2 && (!best || score > best[0])) best = [score, s, x]; } else s = -1; }
      if (!best) { out.push([a, b]); return; }
      split(a, best[1] - 1); split(best[2] + 1, b);
    };
    split(0, g.cols - 1);
    return out;
  }
  // a drawing in a file: read, put (unseen) into a corner of its own, turned into characters
  const files = new Map();
  const source = (url) => { if (!files.has(url)) files.set(url, fetch(url).then((r) => r.text()).then((t) => t.slice(t.indexOf('<svg')))); return files.get(url); };
  async function picture(img) {
    const src = img.getAttribute('src').split('?')[0], name = src.split('/').pop(), small = Object.keys(SMALL).find((k) => src.endsWith('/' + k) || src === k);
    if (small) { const e = document.createElement('span'); e.className = 'asc-icon'; const draw = () => e.replaceChildren(art(SMALL[small]())); draw(); redraws.add(draw); img.replaceWith(e); return; }
    if (name.startsWith('board-3d')) { hang(img, (W) => board3d(W < 640)); return; }
    if (name === 'board-sl.svg') { hang(img, () => boardSlices()); return; }
    // a drawing with a stacked copy for phones: the wide one is enough here, hang() stacks its parts itself
    if (img.closest('picture')?.querySelector('source[media*="max-width"]')) img.closest('picture').replaceWith(img);
    if (img.closest('picture') || /^(title|alignment|wall)/.test(name)) { // handwriting and balls: from their pixels
      const pic = img.closest('picture') || img, title = name.startsWith('title'), night = pic.querySelector?.('source')?.getAttribute('srcset');
      const load = (u) => { const i = new Image(); i.src = u; return i.decode().then(() => i); };
      const [day, eve] = [await load(img.src), night ? await load(night.split(' ')[0]) : null];
      Object.assign(img.dataset, { ch: title ? 5.2 : 7 }); pic.dataset.ch = img.dataset.ch; pic.alt = img.alt; 
      const ratio = (i) => { const w = Number(img.getAttribute('width')), h = Number(img.getAttribute('height')); return w && h && title ? h / w : i.naturalHeight / i.naturalWidth; };
      hang(pic, (W) => {
        const i = (dark.matches && eve) || day, cols = title ? Math.min(150, Math.round(W / (W < 500 ? 2.9 : 4.6))) : Math.min(96, Math.floor(W / 4.6));
        const g = fromPixels((x, w, h) => x.drawImage(i, 0, 0, w, h), cols, Math.round((cols * ratio(i)) / 1.6), title ? { color: dark.matches ? '#f2f2f2' : '#111' } : { shade: true });
        return Object.assign(g, { x0: 0, y0: 0, cw: 1, rh: 1.6, whole: true });
      });
      return;
    }
    const text = await source(img.src), host = document.createElement('div');
    host.className = 'asc-read'; host.setAttribute('aria-hidden', 'true'); document.body.append(host);
    const root = host.attachShadow({ mode: 'open' }); root.innerHTML = text;
    const svg = root.querySelector('svg');
    hang(img, () => { const v = svg.viewBox.baseVal; return compose(shapesOf(svg), { x: v.x, y: v.y, w: v.width, h: v.height }); });
  }

  // The fish tanks (three.js): the picture of each frame, turned into characters. The canvas
  // has to keep its picture for that: a line in the page's <head> (tools/make_ascii.py) asks for it.
  function tank(canvas) {
    const over = document.createElement('canvas'), ctx = over.getContext('2d'), scratch = {}, keep = {}, probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    over.className = 'asc-tank'; over.setAttribute('aria-hidden', 'true'); probe.canvas.width = probe.canvas.height = 1;
    canvas.after(over); canvas.classList.add('asc-under');
    let on = false, last = 0;
    const frame = (t) => {
      if (!on) return;
      requestAnimationFrame(frame);
      const W = canvas.clientWidth, H = canvas.clientHeight;
      if (t - last < 48 || !W || !canvas.width) return;
      keep.mix = 1 - Math.exp((last - t) / 65); // half and half at full speed; on a slow device nearly all new, so that nothing leaves a trail
      last = t;
      const pr = Math.min(devicePixelRatio || 1, 2), cw = Math.min(7, Math.max(3.5, W / 120)), rh = cw * 1.6, cols = Math.ceil(W / cw), rows = Math.ceil(H / rh);
      if (over.width !== Math.round(W * pr) || over.height !== Math.round(H * pr)) { over.width = Math.round(W * pr); over.height = Math.round(H * pr); }
      // the color behind everything: the page says which one (a corner of the picture may show a fish or the sand)
      const water = canvas.parentElement.dataset.back;
      if (!water) probe.drawImage(canvas, 3, 3, 1, 1, 0, 0, 1, 1);
      const back = water ? [1, 3, 5].map((k) => parseInt(water.slice(k, k + 2), 16)) : [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)];
      const g = fromPixels((x, w, h) => x.drawImage(canvas, 0, 0, w * (W / (cols * cw)), h * (H / (rows * rh))), cols, rows, { back, shade: true, wash: 0.4, scratch, fine: false, keep });
      ctx.setTransform(pr, 0, 0, pr, 0, 0); ctx.fillStyle = `rgb(${back})`; ctx.fillRect(0, 0, W, H);
      onCanvas(ctx, g, cw, rh);
    };
    new IntersectionObserver(([e]) => { const was = on; on = e.isIntersecting; if (on && !was) requestAnimationFrame(frame); }).observe(canvas);
  }

  const done = new WeakSet();
  function dress(svg) {
    if (done.has(svg) || svg.classList.contains('asc') || svg.closest('.asc, .math, .tex, [data-tex], .katex, .arc-heads')) return;
    const host = svg.parentElement;
    if (host?.matches('.hw-board, .preview')) { if (!done.has(host)) { done.add(host); live(host); } return; }
    done.add(svg);
    if (svg.matches('.mark-i, .mk')) { markSvg(svg); return; }
    const v = svg.getAttribute('viewBox');
    if (v === '0 0 24 24') { iconSvg(svg); return; }
    if (v === '0 0 48 48') { gesture(svg); return; }
    if (svg.matches('.four')) { missing(svg); redraws.add(() => missing(svg)); return; }
    if (svg.matches('.axes') || !svg.querySelector('circle')) return;
    if (svg.matches('.slices-svg:not(.fig)')) watch(svg, () => figure(svg));
    else { figure(svg, true); redraws.add(() => figure(svg, true)); }
  }
  const all = (root) => root.querySelectorAll('svg');

  async function start() {
    const font = document.fonts.load(`20px 'LM Mono'`).catch(() => {});
    all(document).forEach(dress);
    document.querySelectorAll('.fish-tank canvas:not(.asc-tank)').forEach(tank); // made before this script came
    // boards, icons and figures that the page adds later
    new MutationObserver((rs) => { for (const r of rs) for (const n of r.addedNodes) if (n.nodeType === 1) { if (n.localName === 'svg') dress(n); else if (n.localName === 'canvas' && n.closest('.fish-tank') && !n.matches('.asc-tank')) tank(n); else if (n.childElementCount) all(n).forEach(dress); } }).observe(document.body, { childList: true, subtree: true });
    await font;
    await Promise.all([...document.images].filter((i) => /\.svg(\?|$)/.test(i.getAttribute('src') || '')).map((i) => picture(i).catch((e) => console.warn('ascii:', i.src, e))));
    if (!document.documentElement.hasAttribute('data-ascii-game')) window.pageDrawn?.();
    dark.addEventListener('change', () => requestAnimationFrame(() => redraws.forEach((f) => f())));
  }

  window.ASCII = { ADV, FONT, Grid, discShape, trace, markup, shapesOf, scaleOf, compose, discInk, discPaper, mark, board3d, boardSlices, fromPixels, lum, rgb, alpha, onCanvas, pond, watch, redraws, make, firm, dark, NS };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
