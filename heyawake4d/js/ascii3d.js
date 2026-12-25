// The 3D view in characters (the /ascii/ page; assets/ascii.js draws everything else).
// View3D keeps doing all the work: the camera, taps, hints, checks. This file only replaces
// its last step: instead of sending the scene to the graphics card, it draws the same cells
// and lines on a grid of characters, on a canvas that lies over the (unseen) original.
import * as THREE from 'three';
import { View3D } from './view3d.js?v=202612251337';

const A = window.ASCII, P = View3D.prototype;
const R = 0.4; // a cell's radius, as in view3d.js
const keep = (name, after) => { const old = P[name]; P[name] = function (...a) { return after.call(this, old.bind(this), ...a); }; };

// cells and labels stay descriptions (color, text) instead of becoming images
P.cellTexture = (look) => look;
P.textTexture = (text, color) => ({ label: text.normalize('NFKC'), color });
P.refreshTextures = function () { this.requestRender(); };
keep('segments', (old, points, ...a) => { const l = old(points, ...a); l.userData.points = points; return l; });
keep('layout', function (old) {
  if (!this.asc) {
    this.renderer.compile = this.renderer.initTexture = () => {};
    this.renderer.render = () => draw(this);
    const c = document.createElement('canvas'); c.className = 'asc3d'; c.setAttribute('aria-hidden', 'true');
    this.container.insertBefore(c, this.headSvg);
    this.asc = c;
    document.fonts.load(`20px ${A.FONT}`).then(() => this.requestRender());
  }
  old();
});
// the arrows between the cubes: view3d.js works out their curves; then everything is drawn once
keep('drawHeads', function (old) { old(); draw(this, true); });

const v = new THREE.Vector3();
const css = (mat) => A.alpha(rgbOf(mat.color), mat.opacity);
const rgbOf = (c) => { const h = c.getHex(); return `rgb(${h >> 16}, ${(h >> 8) & 255}, ${h & 255})`; };

function draw(view, last) {
  if (!last) return; // drawHeads comes right after render, so one picture is enough
  const { asc: canvas, camera } = view, W = canvas.clientWidth, H = canvas.clientHeight;
  if (!W || !H) return;
  const pr = view.pixelRatio(), ctx = canvas.getContext('2d');
  if (canvas.width !== Math.round(W * pr) || canvas.height !== Math.round(H * pr)) { canvas.width = Math.round(W * pr); canvas.height = Math.round(H * pr); }
  ctx.setTransform(pr, 0, 0, pr, 0, 0); ctx.clearRect(0, 0, W, H);

  // the size of a character follows the size of the cells: a cell is 3, 5 or 7 rows tall;
  // one row, (2), only when the whole board has to fit on a small screen
  const unit = (H * camera.zoom) / (camera.top - camera.bottom), d = 2 * R * 0.9 * unit, tall = d < 21 ? 1 : d < 38 ? 3 : d < 56 ? 5 : 7, tiny = tall === 1;
  const cw = Math.round(4 * (tiny ? Math.max(2.4, d / 2.7) : Math.min(7, d / (1.62 * tall)))) / 4, rh = cw * 1.6;
  const project = (p) => { v.copy(p).project(camera); return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H }; };
  const depthOf = (p) => -v.copy(p).applyMatrix4(camera.matrixWorldInverse).z;
  // the grid moves with the board, so moving the view never makes the characters flicker
  const o = project(view.controls.target), x0 = (o.x % cw) - cw, y0 = (o.y % rh) - rh;
  const g = new A.Grid(Math.ceil(W / cw) + 2, Math.ceil(H / rh) + 2), X = (x) => (x - x0) / cw, Y = (y) => (y - y0) / rh;
  const items = [];

  // where a line leaves a cell: lines start at the edge of the circle
  const cells = view.sprites.map((s, i) => {
    const p = project(view.pos[i]), r = R * view.depthScale[i] * view.cellScale[i] * unit;
    let rows = tiny ? 1 : Math.max(3, 2 * Math.round((2 * r / rh - 1) / 2) + 1);
    return { i, p, r, rows, look: s.material.map, op: s.material.opacity, z: depthOf(view.pos[i]) };
  });
  const at = new Map(cells.map((c) => [view.pos[c.i].toArray().map((q) => q.toFixed(3)).join(), c]));
  const cellAt = (a, k) => at.get(`${a[k].toFixed(3)},${a[k + 1].toFixed(3)},${a[k + 2].toFixed(3)}`);

  const lines = (l, isBox) => {
    const pts = l.userData.points, mat = l.material; if (!pts || !l.visible) return;
    const gray = isBox || mat.dashed, color = gray ? A.firm(css(mat)) : css(mat);
    for (let k = 0; k + 5 < pts.length; k += 6) {
      const a = new THREE.Vector3(pts[k], pts[k + 1], pts[k + 2]), b = new THREE.Vector3(pts[k + 3], pts[k + 4], pts[k + 5]);
      let p = project(a), q = project(b); const L = Math.hypot(q.x - p.x, q.y - p.y);
      const ca = cellAt(pts, k), cb = cellAt(pts, k + 3), cut = (c) => (c ? Math.min(0.5, (c.r + cw * 0.3) / Math.max(L, 1)) : 0), ta = cut(ca), tb = cut(cb);
      if (ta + tb >= 0.98) continue; // hidden behind its own cells
      const mix = (t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
      [p, q] = [mix(ta), mix(1 - tb)];
      items.push({ z: (depthOf(a) + depthOf(b)) / 2 + (gray ? 1000 : 0), draw: () => g.line(X(p.x), Y(p.y), X(q.x), Y(q.y), color, { dots: mat.dashed, soft: gray, heavy: mat.linewidth > 4 }) });
    }
  };
  for (const l of view.frameGroup.children) {
    const t = l.material?.map;
    if (t?.label) {
      const p = project(l.position), s = t.label;
      items.push({ z: -1e6, draw: () => { const x = Math.round(X(p.x) - s.length / 2), y = Math.floor(Y(p.y)); g.clear(x, y, x + s.length, y); words.push({ s, x: p.x, y: p.y, color: A.alpha(t.color, l.material.opacity) }); } });
    } else lines(l, view.boxes.some((b) => b.solid === l || b.dashed === l));
  }
  for (const l of view.linesGroup.children) lines(l, false);

  const labels = new Map(), words = [];
  for (const c of cells) items.push({ z: c.z - R, draw: () => cell(c) });
  function cell({ p, r, rows, look, op }) {
    const gx = Math.floor(X(p.x)), gy = Math.floor(Y(p.y)), h = (rows - 1) / 2, wide = Math.max(...A.discShape(rows).map((s) => s[0]));
    for (const k of labels.keys()) { const x = k % g.cols, y = Math.floor(k / g.cols); if (Math.abs(x - gx) <= wide && Math.abs(y - gy) <= h) labels.delete(k); }
    const dark = view.colors.dark, state = look.fill === '#1b1b1b' || look.fill === '#9b1010' ? 'black' : look.fill === '#ffffff' ? 'white' : 'undecided';
    const solid = A.alpha, tone = (c) => solid(hexRgb(c), op);
    if (look.halo) outline(gx, gy, rows, tone(look.halo), A.alpha(hexRgb(look.halo), 0.45 * op * (look.haloA ?? 1)));
    if (look.sel) outline(gx, gy, rows, tone(dark ? '#7fb2ff' : '#1a6fe0'), '');
    const wrong = look.strokeW === 10 || look.fill === '#9b1010';
    g.disc(gx, gy, rows, {
      state, firm: true, color: wrong ? tone(look.fill === '#9b1010' ? '#ff9a9a' : look.stroke) : tone(rim(look.stroke, dark)), fill: tone(wrong ? '#ff9a9a' : dark ? '#8d8d8d' : '#8a8a8a'),
      bg: tone(state === 'black' ? look.fill === '#9b1010' ? '#9b1010' : dark ? '#000000' : '#1b1b1b' : A.discPaper(state)),
    });
    // the number or the room's letter, in the middle, larger than the other characters
    const i = g.at(gx, gy); if (i < 0) return;
    if (state === 'black') for (let x = -1; x <= 1; x++) g.set(gx + x, gy, ' ', '');
    labels.set(i, { s: look.text, color: tone(look.textColor), size: Math.max(tiny ? (cw / A.ADV) * 1.12 : 9, 2 * r * (look.serif ? 0.72 : 0.5)) });
  }
  function outline(gx, gy, rows, color, bg) {
    const R2 = rows === 1 ? 3 : rows + 2, S = A.discShape(R2), h = (R2 - 1) / 2;
    S.forEach(([half, l, r, edge], k) => {
      for (let x = -half; x <= half; x++) {
        const y = gy - h + k, corner = Math.abs(x) === half && (k === 0 || k === R2 - 1), c = x === -half ? l : x === half ? r : edge;
        if (bg && !corner) g.tint(gx + x, y, gx + x, y, bg);
        g.set(gx + x, y, c || ' ', color);
      }
    });
  }

  items.sort((a, b) => b.z - a.z).forEach((t) => t.draw());

  // the arrows between the cubes, over everything
  for (const path of view.headSvg.children) {
    const n = (path.getAttribute('d').match(/-?[\d.]+/g) || []).map(Number), stroke = path.getAttribute('stroke');
    if (stroke) {
      for (let k = 0; k + 3 < n.length; k += 2) for (const [x, y, c] of A.trace(X(n[k]), Y(n[k + 1]), X(n[k + 2]), Y(n[k + 3]), true)) { g.set(x, y, c, arrow(stroke, view.colors.dark)); labels.delete(g.at(x, y)); }
    } else {
      const [tx, ty, ax, ay, bx, by] = n, dx = tx - (ax + bx) / 2, dy = ty - (ay + by) / 2;
      g.set(Math.floor(X(tx - dx * 0.4)), Math.floor(Y(ty - dy * 0.4)), Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '>' : '<') : dy > 0 ? 'v' : '^', arrow(path.getAttribute('fill'), view.colors.dark));
    }
  }

  for (const i of labels.keys()) g.ch[i] = ' ';
  A.onCanvas(ctx, g, cw, rh, x0, y0);
  ctx.textAlign = 'center';
  for (const [i, t] of labels) {
    ctx.font = `${t.size}px ${A.FONT}`; ctx.fillStyle = t.color;
    ctx.fillText(t.s, x0 + ((i % g.cols) + 0.5) * cw, y0 + (Math.floor(i / g.cols) + 0.5) * rh + t.size * 0.305);
  }
  for (const t of words) { ctx.font = `15px ${A.FONT}`; ctx.fillStyle = t.color; ctx.fillText(t.s, t.x, t.y + 4); }
}
const hexRgb = (c) => (c[0] === '#' ? `rgb(${[1, 3, 5].map((k) => parseInt((c.length === 4 ? c.replace(/[^#]/g, '$&$&') : c).slice(k, k + 2), 16)).join(', ')})` : c);
const rim = (c, dark) => (dark ? shade(c, 0.42) : c); // on the pale paper of a cell
const shade = (c, k) => { const p = A.rgb(hexRgb(c)); return `rgb(${p.slice(0, 3).map((q) => Math.round(q * k)).join(', ')})`; };
const arrow = (c, dark) => (dark || c !== '#f2b705' ? c : '#b07f00'); // the yellow needs to be darker when it is thin

// the axes in the corner
keep('drawLegend', function (old) {
  old();
  const el = this.legendEl; if (!el) return;
  const w = el.clientWidth || 100, h = Number(el.getAttribute('height')) || 100, cw = 5.6, sc = { kx: 1 / cw, ky: 1 / (cw * 1.6), r: 0.01, D: 40, slanted: true, cells: [{ x: 0, y: 0, r: 0 }] };
  const g = A.compose(A.shapesOf(el), { x: 0, y: 0, w, h }, { scale: sc });
  if (g) el.append(A.make('g', { class: 'asc' }, A.markup(g, g)));
});
