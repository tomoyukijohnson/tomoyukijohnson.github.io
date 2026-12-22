// 2D "slices" view drawn like the TikZ diagram: one x-by-y panel per (z, w),
// z across and w down. Rooms are rounded rectangles, cells are small circles,
// thick room-colored edges inside a room and thin dashed gray edges between rooms.
import { BLACK, WHITE } from './engine.js?v=202612220732';

const D = 28.35; // cell spacing (1 cm in the diagram, in pt)
const PAD = 14.17; // panel padding around the outer cells
const GAP = 6; // gap between panels
const CR = 6.5; // cell radius
const RPAD = 8.5; // room rectangle padding around its cells
const ML = 30, MT = 24; // margins for the w / z headers
const HILITE = '#f2b705';
const ERROR = '#e01b1b';
const SELECT = '#1f6feb';
const W_ = '\u{1D464}', X_ = '\u{1D465}', Y_ = '\u{1D466}', Z_ = '\u{1D467}'; // math italic

const NS = 'http://www.w3.org/2000/svg';

// Room colors as CSS variables, so style.css can switch them for dark mode.
const roomStyle = (r) => `--fill:${r.fill};--edge:${r.edge};--fill-d:${r.dark.fill};--edge-d:${r.dark.edge}`;

export class SlicesView {
  constructor(container, board, handlers) {
    this.board = board;
    this.h = handlers; // { onTap(i), onHover(i|null) }
    const { size, coords, roomOf, rooms, index, pairs, n } = board;
    const [sx, sy, sz, sw] = size;
    const PW = (sx - 1) * D + 2 * PAD, PH = (sy - 1) * D + 2 * PAD;
    const px = (z) => ML + z * (PW + GAP) + PAD; // x of the first cell in column z
    const py = (w) => MT + w * (PH + GAP) + PAD;
    this.cx = (i) => px(coords[i][2]) + coords[i][0] * D;
    this.cy = (i) => py(coords[i][3]) + coords[i][1] * D;
    // axis key on the right-hand side; everything fits one screen (no scrolling)
    const AL = 22; // all four key arrows have the same length
    const keyX = ML + sz * (PW + GAP) + 10;
    const width = keyX + AL + 22;
    const height = MT + sw * (PH + GAP);

    let svg = `<svg xmlns="${NS}" viewBox="0 0 ${width} ${height}" class="slices-svg" role="img">`;
    // headers
    for (let z = 0; z < sz; z++) {
      svg += `<text class="math" x="${px(z) + ((sx - 1) * D) / 2}" y="${MT - 9}" text-anchor="middle">${Z_} = ${z + 1}</text>`;
    }
    for (let w = 0; w < sw; w++) {
      const yy = py(w) + ((sy - 1) * D) / 2;
      svg += `<text class="math" x="${ML - 12}" y="${yy}" text-anchor="middle" transform="rotate(-90 ${ML - 12} ${yy})">${W_} = ${w + 1}</text>`;
    }
    // panels
    for (let w = 0; w < sw; w++) for (let z = 0; z < sz; z++) {
      svg += `<rect class="panel" x="${px(z) - PAD}" y="${py(w) - PAD}" width="${PW}" height="${PH}" rx="4"/>`;
    }
    // rooms: the room box intersected with each slice is a rectangle
    const tags = [];
    rooms.forEach((r) => {
      for (let w = r.min[3]; w <= r.max[3]; w++) for (let z = r.min[2]; z <= r.max[2]; z++) {
        const a = index([r.min[0], r.min[1], z, w]), b = index([r.max[0], r.max[1], z, w]);
        const x0 = this.cx(a) - RPAD, y0 = this.cy(a) - RPAD;
        const x1 = this.cx(b) + RPAD, y1 = this.cy(b) + RPAD;
        svg += `<rect class="room" data-r="${rooms.indexOf(r)}" x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="5" style="${roomStyle(r)}"/>`;
        tags.push({ x: x0 + 2.2, y: y0 + 2.2, r });
      }
    });
    // edges inside each slice (x and y only): thick in the room's color within
    // a room, thin dashed gray between rooms (as in the 3D view)
    for (const [i, j, axis] of pairs) {
      if (axis > 1) continue;
      const same = roomOf[i] === roomOf[j];
      const cls = same ? 'edge' : 'edge-x';
      const stroke = same ? ` style="${roomStyle(rooms[roomOf[i]])}"` : '';
      svg += `<line class="${cls}"${stroke} x1="${this.cx(i)}" y1="${this.cy(i)}" x2="${this.cx(j)}" y2="${this.cy(j)}"/>`;
    }
    // cells
    for (let i = 0; i < n; i++) {
      const room = rooms[roomOf[i]];
      const isClue = room.clue !== null && room.anchor === i;
      svg += `<g class="cell" data-i="${i}">`;
      svg += `<circle class="halo" cx="${this.cx(i)}" cy="${this.cy(i)}" r="${CR + 3.4}"/>`;
      svg += `<circle class="disc" cx="${this.cx(i)}" cy="${this.cy(i)}" r="${CR}"/>`;
      if (isClue) svg += `<text class="clue" x="${this.cx(i)}" y="${this.cy(i) + 3.2}" text-anchor="middle">${room.clue}</text>`;
      svg += `<circle class="sel" cx="${this.cx(i)}" cy="${this.cy(i)}" r="${CR + 2.2}"/>`;
      // generous invisible hit area (the whole grid square) for fingers
      svg += `<rect class="hit" x="${this.cx(i) - D / 2}" y="${this.cy(i) - D / 2}" width="${D}" height="${D}"/>`;
      svg += `<title>(${coords[i].map((v) => v + 1).join(', ')}) ${room.id}</title></g>`;
    }
    // room letter tags on top
    for (const t of tags) {
      const wdt = 4.2 + 4.6 * t.r.id.length;
      svg += `<g class="tag"><rect x="${t.x - wdt / 2}" y="${t.y - 3.8}" width="${wdt}" height="7.6" rx="1.5" stroke="${t.r.edge}"/>` +
        `<text x="${t.x}" y="${t.y + 2.2}" text-anchor="middle" fill="${t.r.edge}">${t.r.id}</text></g>`;
    }
    // axis keys: x, y (within a slice) and z, w (between slices), drawn the same way.
    // Each L is one path with a mitred corner, so the joint is a clean square corner,
    // and the arrowheads are solid triangles at the ends.
    const k1 = MT + 2, k2 = MT + 2 + AL + 34;
    const HL = 5, HW = 2.4; // arrowhead length and half width
    const key = (y0, a, b) => {
      const x0 = keyX;
      return `<path class="leg" d="M${x0 + AL - HL} ${y0} H${x0} V${y0 + AL - HL}"/>` +
        `<path class="leg-head" d="M${x0 + AL} ${y0} L${x0 + AL - HL} ${y0 - HW} L${x0 + AL - HL} ${y0 + HW} Z"/>` +
        `<path class="leg-head" d="M${x0} ${y0 + AL} L${x0 - HW} ${y0 + AL - HL} L${x0 + HW} ${y0 + AL - HL} Z"/>` +
        `<text class="math" x="${x0 + AL + 4}" y="${y0 + 3.5}">${a}</text>` +
        `<text class="math" x="${x0}" y="${y0 + AL + 11}" text-anchor="middle">${b}</text>`;
    };
    svg += key(k1, X_, Y_) + key(k2, Z_, W_);
    svg += '</svg>';

    const wrap = document.createElement('div');
    wrap.className = 'slices';
    wrap.innerHTML = svg;
    container.appendChild(wrap);
    this.svg = wrap.firstChild;
    this.cells = [...this.svg.querySelectorAll('.cell')];
    this.roomRects = [...this.svg.querySelectorAll('.room')];

    this.wrapEl = container;
    this.base = { x: 0, y: 0, w: width, h: height };
    this.panel = { w: PW + 2 * GAP, h: PH + 2 * GAP }; // one slice and a little room around it
    this.vb = { ...this.base };
    this.initZoom();

    this.svg.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse' || this.gesture) return;
      const c = e.target.closest('.cell');
      this.h.onHover(c ? Number(c.dataset.i) : null);
    });
    this.svg.addEventListener('pointerleave', () => this.h.onHover(null));
  }

  // ---- zoom and pan (only the diagram moves; the page itself never zooms) ----
  // Wheel or pinch zooms around the pointer, dragging pans. A press that does
  // not move is a tap and marks the cell under it, as in the 3D view.

  get zoom() { return this.base.w / this.vb.w; }

  // where the viewBox sits on screen (the SVG keeps its aspect ratio, centered)
  frame(vb = this.vb) {
    const r = this.box();
    const k = Math.min(r.width / vb.w, r.height / vb.h);
    return { k, ox: r.left + (r.width - vb.w * k) / 2, oy: r.top + (r.height - vb.h * k) / 2 };
  }

  toSvg(cx, cy, vb = this.vb) {
    const { k, ox, oy } = this.frame(vb);
    return { x: vb.x + (cx - ox) / k, y: vb.y + (cy - oy) / k };
  }

  // viewBox of zoom z that puts svg point P under screen point (cx, cy)
  // the closest zoom: one slice fills the screen
  maxZoom() {
    const r = this.box();
    const k0 = Math.min(r.width / this.base.w, r.height / this.base.h);
    return Math.max(1, Math.min(r.width / (k0 * this.panel.w), r.height / (k0 * this.panel.h)));
  }

  place(P, cx, cy, z) {
    z = Math.min(this.maxZoom(), Math.max(1, z));
    const w = this.base.w / z, h = this.base.h / z;
    const { k, ox, oy } = this.frame({ x: 0, y: 0, w, h });
    let x = P.x - (cx - ox) / k, y = P.y - (cy - oy) / k;
    // keep the diagram on screen
    const b = this.base;
    x = Math.min(b.x + b.w - w, Math.max(b.x, x));
    y = Math.min(b.y + b.h - h, Math.max(b.y, y));
    this.setVB({ x, y, w, h });
  }

  // the SVG's place on screen, without the live zoom's transform
  box() { return this.rect0 || this.svg.getBoundingClientRect(); }

  // While a pinch, pan or wheel goes on, the drawing is only moved and scaled as a
  // picture (a CSS transform), which is instant. Redrawing the SVG at every step
  // made Safari show it half drawn. When the gesture ends, the viewBox takes over
  // and the drawing is sharp again.
  goLive() {
    if (this.rect0) return;
    this.rect0 = this.svg.getBoundingClientRect();
    this.cvb = { ...this.vb };
    this.svg.style.transformOrigin = '0 0';
    this.svg.style.willChange = 'transform';
  }
  settle() {
    if (!this.rect0) return;
    this.rect0 = null;
    const vb = this.vb;
    this.svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    this.svg.style.transform = '';
    this.svg.style.willChange = '';
  }

  setVB(vb) {
    this.vb = vb;
    if (this.rect0) {
      // the committed view C on screen, and where the new view V puts the same drawing
      const C = this.cvb, r = this.rect0;
      const s0 = Math.min(r.width / C.w, r.height / C.h);
      const mx = (r.width - C.w * s0) / 2, my = (r.height - C.h * s0) / 2;
      const k = C.w / vb.w;
      const tx = mx * (1 - k) + (C.x - vb.x) * s0 * k, ty = my * (1 - k) + (C.y - vb.y) * s0 * k;
      this.svg.style.transform = `translate(${tx}px, ${ty}px) scale(${k})`;
    } else {
      this.svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    }
    const zoomed = this.zoom > 1.001;
    this.wrapEl.classList.toggle('zoomed', zoomed);
    this.h.onZoom?.(zoomed);
  }

  // where a Safari pinch is: the fingers' midpoint, or the middle of the diagram
  gPoint(e) {
    if (Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) return [e.clientX, e.clientY];
    const r = this.box();
    return [r.left + r.width / 2, r.top + r.height / 2];
  }

  resetZoom() { this.settle(); this.setVB({ ...this.base }); }

  // zoom in or out around the middle of what is on screen (the + and - buttons)
  zoomBy(f) {
    const r = this.box();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    this.place(this.toSvg(cx, cy), cx, cy, this.zoom * f);
  }

  initZoom() {
    const svg = this.svg;
    const pts = new Map(); // pointerId -> { x, y }
    let start = null; // gesture start: { vb, pts, moved, multi, type }

    const begin = () => {
      const p = [...pts.values()];
      const mid = p.length > 1 ? { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 } : p[0];
      const dist = p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0;
      start = { ...start, vb: { ...this.vb }, mid, dist, P: this.toSvg(mid.x, mid.y) };
    };

    svg.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      svg.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) start = { moved: false, multi: false, long: false, type: e.pointerType, down: { x: e.clientX, y: e.clientY } };
      else start.multi = true;
      begin();
      // long press: hold still for 450 ms (touch and pen) to pin the cell, as in the 3D view
      clearTimeout(this.lpTimer);
      if (pts.size === 1 && e.pointerType !== 'mouse') {
        const g = start;
        this.lpTimer = setTimeout(() => {
          if (g !== start || g.moved || g.multi || pts.size !== 1) return;
          const el = document.elementFromPoint(g.down.x, g.down.y);
          const c = el && el.closest && el.closest('.cell');
          g.long = true;
          this.h.onLongPress?.(c ? Number(c.dataset.i) : null);
        }, 450);
      }
    });
    svg.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const tol = start.type === 'mouse' ? 4 : 10;
      if (!start.moved && Math.hypot(e.clientX - start.down.x, e.clientY - start.down.y) > tol) start.moved = true;
      if (!start.moved && !start.multi) return;
      this.gesture = true;
      this.goLive();
      const p = [...pts.values()];
      if (this.gZoom) return; // Safari: its own pinch events below do the zooming
      if (p.length > 1) {
        const mid = { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 };
        const dist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        const z0 = this.base.w / start.vb.w;
        this.place(start.P, mid.x, mid.y, z0 * (dist / Math.max(start.dist, 1)));
      } else if (this.zoom > 1.001) {
        this.place(start.P, p[0].x, p[0].y, this.zoom);
      }
    });
    const end = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      clearTimeout(this.lpTimer);
      if (e.type === 'pointerup' && pts.size === 0 && !start.moved && !start.multi && !start.long) {
        // a tap: the cell under the finger (generous hit areas in the SVG)
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const c = el && el.closest && el.closest('.cell');
        if (c) this.h.onTap(Number(c.dataset.i));
      }
      if (pts.size) begin(); // one finger left after a pinch: keep panning from here
      else { this.gesture = false; if (!this.gZoom) this.settle(); }
    };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);

    // Safari on iPhone and iPad: pinch with its own gesture events (scale and the
    // fingers' midpoint), which it sends even where two-finger pointer events fall short
    let g0 = null;
    svg.addEventListener('gesturestart', (e) => {
      e.preventDefault();
      this.gZoom = true; this.gesture = true;
      this.goLive();
      g0 = { z: this.zoom, P: this.toSvg(...this.gPoint(e)) };
    }, { passive: false });
    svg.addEventListener('gesturechange', (e) => {
      e.preventDefault();
      if (!g0) return;
      this.place(g0.P, ...this.gPoint(e), g0.z * e.scale);
    }, { passive: false });
    svg.addEventListener('gestureend', (e) => {
      e.preventDefault();
      g0 = null; this.gZoom = false;
      if (start) start.multi = true; // not a tap
      if (!pts.size) { this.gesture = false; this.settle(); }
    }, { passive: false });

    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      // trackpad pinch arrives as ctrl + wheel with small deltas
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      // a wheel or trackpad: live while it turns, sharp 150 ms after the last step
      this.goLive();
      clearTimeout(this.wheelTimer);
      this.wheelTimer = setTimeout(() => this.settle(), 150);
      this.place(this.toSvg(e.clientX, e.clientY), e.clientX, e.clientY, this.zoom * f);
    }, { passive: false });
  }

  render(states, feedback, target, selected) {
    for (const r of this.roomRects) r.classList.toggle('bad', feedback.overRooms.has(Number(r.dataset.r)));
    const nb = new Set(target === null ? [] : this.board.neighbors[target]);
    const { roomOf } = this.board;
    this.cells.forEach((g, i) => {
      const st = states[i];
      const err = feedback.error.has(i);
      g.classList.toggle('black', st === BLACK);
      g.classList.toggle('white', st === WHITE);
      g.classList.toggle('err', err);
      g.classList.toggle('over', feedback.overRooms.has(roomOf[i]));
      g.classList.toggle('is-sel', i === selected);
      let halo = null;
      if (feedback.groupColor.has(i)) halo = feedback.groupColor.get(i);
      else if (i === target || nb.has(i)) halo = HILITE;
      if (err && st === BLACK) halo = ERROR;
      const h = g.querySelector('.halo');
      if (halo) h.style.fill = halo; // when it goes away only the opacity changes, so it can fade
      h.style.opacity = halo ? 0.65 : 0;
      g.querySelector('.sel').style.stroke = i === selected ? SELECT : 'none';
    });
  }
}
