// 3D view drawn in the style of the LaTeX/TikZ diagram: flat discs, parallel
// projection, thick room-colored edges, thin dashed gray edges between rooms.
// Puzzle axes -> three.js: x -> +X (right), y -> -Y (down), z -> -Z (into the screen).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { BLACK, WHITE } from './engine.js?v=202612260813';

const R = 0.4; // disc radius (world units) for the front layer
const BASE = 1.5; // cell spacing at spread = 1
const DISC = 0.78; // fraction of the label texture taken by the disc (rest is halo room)
export const AXIS_COLORS = ['#0000b3', '#b30000', '#008000', '#d96c00']; // x, y, z, w (as in the diagram)
const AXIS_COLORS_DARK = ['#7f9cff', '#ff7a7a', '#5fd35f', '#ffa64d'];
const HILITE = '#f2b705';

// a cell look partway between a (k = 1) and b (k = 0): colors and widths blend, a halo fades
const hex = (c) => [1, 3, 5].map((j) => parseInt(c.slice(j, j + 2), 16));
const mixHex = (a, b, k) => (a === b ? a : '#' + hex(a).map((v, j) => Math.round(v * k + hex(b)[j] * (1 - k)).toString(16).padStart(2, '0')).join(''));
function mixLook(a, b, k) {
  if (k >= 1) return a;
  if (k <= 0) return b;
  const o = { ...b, fill: mixHex(a.fill, b.fill, k), stroke: mixHex(a.stroke, b.stroke, k), textColor: mixHex(a.textColor, b.textColor, k),
    strokeW: Math.round(a.strokeW * k + b.strokeW * (1 - k)) };
  if (a.halo && a.halo !== b.halo) {
    // the old halo fades; a halo that stays (the hint) stays as it is
    if (b.halo) { o.halo = mixHex(a.halo, b.halo, k); } else { o.halo = a.halo; o.haloA = k; }
  }
  return o;
}
const ERROR = '#e01b1b';
const UNDECIDED = '#cfe5f7'; // light blue: cells not yet marked black or white
const SELECT = '#1f6feb';
// LaTeX fonts (fonts/latex.css): Latin Modern = Computer Modern
const SERIF = "'LM Roman', 'Times New Roman', serif";
const SANS = "'LM Sans', 'Helvetica Neue', Arial, sans-serif";
const MATH = "'LM Math', 'LM Roman', 'Times New Roman', serif";
// math-italic letters, as LaTeX typesets $x$, $y$, $z$, $w$
export const MATH_LETTER = { x: '\u{1D465}', y: '\u{1D466}', z: '\u{1D467}', w: '\u{1D464}' };

// slightly above and to the right, like the diagram's oblique projection
const DEFAULT_DIR = new THREE.Vector3(0.42, 0.3, 0.86).normalize();
const FRONT_DIR = new THREE.Vector3(0, 0, 1);
const V = 10; // orthographic frustum half-height before zoom

export class View3D {
  constructor(container, board, handlers) {
    this.container = container;
    this.board = board;
    this.h = handlers; // { onTap(i|null), onHover(i|null), onLongPress(i|null) }
    this.opts = { spread: 1, focusW: null, xray: false, showLines: false, neighbors: false, dashes: true };
    this.states = new Uint8Array(board.n);
    this.feedback = { error: new Set(), overRooms: new Set(), groupColor: new Map() };
    this.hover = null;
    this.pinned = null;
    this.selected = null;
    this.colors = { fg: '#222', faint: '#999', box: '#c7c7c7', undecided: UNDECIDED, blackEdge: '#000000', dark: false };
    // the page's theme colors from the start, so the cell images are drawn once, not redrawn right away
    if (handlers.colors) Object.assign(this.colors, handlers.colors);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    // Cell and label images are drawn once, large (512 px), and the GPU scales
    // them down with mipmaps: sharp at every zoom level, and zooming never has
    // to redraw anything (no stutter).
    this.texRes = 512;
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setClearColor(0x000000, 0);
    const el = this.renderer.domElement;
    el.className = 'view3d-canvas';
    container.appendChild(el);
    // arrowheads of the hint arcs: flat triangles drawn over the canvas in
    // screen space, so they look like arrows from any angle (see drawHeads)
    this.headSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.headSvg.setAttribute('class', 'arc-heads');
    this.headSvg.setAttribute('aria-hidden', 'true');
    container.appendChild(this.headSvg);
    this.heads = [];

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-V, V, V, -V, 0.1, 1000);
    this.controls = new OrbitControls(this.camera, el);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.rotateSpeed = 0.8;
    this.controls.addEventListener('change', () => { this.cameraMoved = true; this.requestRender(); });

    this.texCache = new Map();
    this.lineMats = new Set();
    this.resolution = new THREE.Vector2(1, 1);

    this.frameGroup = new THREE.Group(); // boxes, edges, w labels
    this.cellGroup = new THREE.Group();
    this.hiliteGroup = new THREE.Group();
    this.linesGroup = new THREE.Group();
    this.scene.add(this.frameGroup, this.cellGroup, this.hiliteGroup, this.linesGroup);

    this.pos = Array.from({ length: board.n }, () => new THREE.Vector3());
    this.depthScale = new Float32Array(board.n).fill(1);
    this.cellScale = new Float32Array(board.n).fill(1);
    this.sprites = [];
    for (let i = 0; i < board.n; i++) {
      // Discs are depth-tested against the lines. Each disc sits on the
      // camera-facing surface of an imaginary sphere around its cell (see
      // placeCells), so lines leaving a cell tuck under that cell's disc, and
      // a line only covers a disc when it really is in front of it.
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: true, depthWrite: true, alphaTest: 0.5 }));
      this.sprites.push(s);
      this.cellGroup.add(s);
    }

    this.warming = true; // no frame until the GPU work below is done
    this.drewWithFonts = this.fontsIn();
    this.legendEl = null;
    this.layout();
    this.updateCells();
    this.setupPointer(el);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    // browser zoom / phone pinch zoom change the pixel density: re-render sharply
    window.visualViewport?.addEventListener('resize', () => this.requestRender());
    window.addEventListener('resize', () => this.requestRender());
    this.resizeObserver.observe(container);
    this.resize();
    this.resetView();
    // Before the first frame, send the cell images to the GPU a few at a time and
    // build the shaders, each in its own short task, so opening the page does not
    // freeze in one long block (taps and scrolling get a turn in between).
    const list = [...this.texCache.values()];
    const step = () => {
      const t0 = performance.now();
      while (list.length && performance.now() - t0 < 30) this.renderer.initTexture(list.shift());
      if (list.length) return setTimeout(step, 0);
      setTimeout(() => {
        try { this.renderer.compile(this.scene, this.camera); } catch { /* the first frame builds them */ }
        this.warming = false;
        this.requestRender();
      }, 0);
    };
    setTimeout(step, 0);
  }

  // ---- public API ---------------------------------------------------------

  setThemeColors(colors) {
    this.colors = { ...this.colors, ...colors };
    this.layout();
    this.updateHilite();
    this.updateLines();
    this.updateCells();
    this.drawLegend();
  }

  setLegend(el) {
    this.legendEl = el;
    this.drawLegend();
  }

  // fade: the old marks (check results) fade out over half a second instead of vanishing
  setStates(states, feedback, fade = false) {
    this.states = states;
    clearTimeout(this.fadeTimer);
    this.fadeFrom = fade ? this.feedback : null;
    this.fadeK = 1;
    const arcs = !!this.feedback?.hint !== !!feedback.hint;
    this.feedback = feedback;
    if (arcs) this.updateHilite();
    this.updateCells();
    if (fade) {
      // 5 steps, so only a few extra textures are drawn
      const step = () => {
        this.fadeK = Math.round((this.fadeK - 0.2) * 10) / 10;
        if (this.fadeK <= 0) this.fadeFrom = null;
        this.updateCells();
        if (this.fadeFrom) this.fadeTimer = setTimeout(step, 100);
      };
      this.fadeTimer = setTimeout(step, 100);
    }
  }

  setOption(name, value) {
    this.opts[name] = value;
    if (name === 'spread') {
      this.layout();
      this.updateHilite();
      this.updateLines();
    }
    if (name === 'showLines') this.updateLines();
    if (name === 'neighbors') this.updateHilite();
    if (name === 'dashes') { for (const l of this.dashLines || []) l.visible = value; this.requestRender(); }
    this.updateCells();
  }

  setHover(i) {
    if (this.hover === i) return;
    this.hover = i;
    this.updateHilite();
    this.updateCells();
  }

  setPinned(i) {
    this.pinned = i;
    this.updateHilite();
    this.updateCells();
  }

  setSelected(i) {
    this.selected = i;
    this.updateLines();
    this.updateCells();
  }

  // the view is no longer needed (the one of the first lesson)
  dispose() {
    this.gone = true;
    cancelAnimationFrame(this.frame);
    clearTimeout(this.fadeTimer); clearTimeout(this.lostTimer);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    for (const x of this.texCache.values()) x.dispose?.();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.container.replaceChildren();
  }

  // so far away that nothing leaves the picture, however the board is turned
  fitTurned() {
    const r = this.box.getSize(new THREE.Vector3()).length() / 2;
    this.camera.zoom = Math.min(this.camera.zoom, (Math.min(this.aspect, 1) * V * 0.98) / r);
    this.camera.updateProjectionMatrix();
    this.cameraMoved = true;
    this.requestRender();
  }

  resetView() { this.aimCamera(DEFAULT_DIR); }
  frontView() { this.aimCamera(FRONT_DIR); }

  // ---- layout ---------------------------------------------------------------

  layout() {
    const { size, coords, n } = this.board;
    const [sx, sy, sz, sw] = size;
    const s = BASE * this.opts.spread;
    this.spacing = s;
    const cubeW = (sx - 1) * s;
    const gap = Math.max(3.4, 2.5 * s);
    const totalW = sw * cubeW + (sw - 1) * gap;
    this.cubeX = (w) => -totalW / 2 + w * (cubeW + gap);
    for (let i = 0; i < n; i++) {
      const [x, y, z, w] = coords[i];
      this.pos[i].set(this.cubeX(w) + x * s, ((sy - 1) / 2 - y) * s, ((sz - 1) / 2 - z) * s);
      this.sprites[i].position.copy(this.pos[i]);
    }
    this.pad = R * 1.7;
    this.boxTop = ((sy - 1) / 2) * s + this.pad;
    this.buildFrame(s, cubeW);
    const box = new THREE.Box3().setFromPoints(this.pos).expandByScalar(this.pad);
    box.min.y -= 1.1; // "w = k" labels
    box.max.y += 1.2 * s; // room for the arcs over the cubes
    this.box = box;
    this.cameraMoved = true;
    this.requestRender();
  }

  lineMat({ color, width = 1, dashed = false, opacity = 1, dash = 0.07 }) {
    const m = new LineMaterial({
      color: new THREE.Color(color).getHex(),
      linewidth: width,
      worldUnits: false,
      dashed,
      dashSize: dash,
      gapSize: dash,
      transparent: true,
      opacity,
      depthTest: true,
      depthWrite: opacity >= 1,
    });
    m.resolution.copy(this.resolution);
    this.lineMats.add(m);
    return m;
  }

  segments(points, mat, order = 0) {
    const g = new LineSegmentsGeometry().setPositions(points);
    const l = new LineSegments2(g, mat);
    l.computeLineDistances();
    l.renderOrder = order;
    return l;
  }

  polyline(points, mat, order = 0) {
    const g = new LineGeometry().setPositions(points.flatMap((p) => [p.x, p.y, p.z]));
    const l = new Line2(g, mat);
    l.computeLineDistances();
    l.renderOrder = order;
    return l;
  }

  buildFrame(s, cubeW) {
    this.disposeGroup(this.frameGroup);
    const { size, pairs, roomOf, rooms, coords } = this.board;
    const [, sy, sz, sw] = size;
    const pad = this.pad;
    this.cubeParts = Array.from({ length: sw }, () => []); // [material, baseOpacity] per cube (focus dimming)
    this.boxes = [];

    for (let w = 0; w < sw; w++) {
      const hx = cubeW / 2 + pad, hy = ((sy - 1) * s) / 2 + pad, hz = ((sz - 1) * s) / 2 + pad;
      const c = new THREE.Vector3(this.cubeX(w) + cubeW / 2, 0, 0);
      const corners = [];
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) for (const dz of [-1, 1])
        corners.push(new THREE.Vector3(c.x + dx * hx, c.y + dy * hy, c.z + dz * hz));
      const edges = [];
      for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) {
        const diff = (a ^ b);
        if (diff === 1 || diff === 2 || diff === 4) edges.push([a, b]);
      }
      // solid and dashed (hidden) box edges; which are hidden depends on the camera
      const solid = this.lineMat({ color: this.colors.box, width: 1 });
      const dashed = this.lineMat({ color: this.colors.box, width: 1, dashed: true, dash: 0.08 });
      const box = { corners, edges, solid: null, dashed: null, solidMat: solid, dashedMat: dashed, hiddenCorner: -1 };
      this.boxes.push(box);
      this.cubeParts[w].push([solid, 1], [dashed, 1]);

      const lm = new THREE.SpriteMaterial({
        map: this.textTexture(`${MATH_LETTER.w} = ${w + 1}`, this.colors.fg), transparent: true, depthTest: false, depthWrite: false,
      });
      const label = new THREE.Sprite(lm);
      label.scale.set(2.4, 0.6, 1);
      label.position.set(c.x, -hy - 0.55, hz);
      label.renderOrder = 3;
      box.label = label; // moved under the cube's on-screen outline in updateBoxes
      this.frameGroup.add(label);
      this.cubeParts[w].push([lm, 1]);
    }

    // edges inside each cube
    const same = new Map(); // "room:w" -> positions
    const cross = Array.from({ length: sw }, () => []);
    for (const [i, j, a] of pairs) {
      if (a === 3) continue;
      const w = coords[i][3];
      const p = this.pos[i], q = this.pos[j];
      if (roomOf[i] === roomOf[j]) {
        const key = roomOf[i] + ':' + w;
        if (!same.has(key)) same.set(key, []);
        same.get(key).push(p.x, p.y, p.z, q.x, q.y, q.z);
      } else {
        cross[w].push(p.x, p.y, p.z, q.x, q.y, q.z);
      }
    }
    this.roomMats = new Map(); // room -> its line materials (red when its count is wrong)
    for (const [key, pts] of same) {
      const [ri, w] = key.split(':').map(Number);
      const m = this.lineMat({ color: this.colors.dark ? rooms[ri].dark.edge : rooms[ri].edge, width: 3 });
      if (!this.roomMats.has(ri)) this.roomMats.set(ri, []);
      this.roomMats.get(ri).push(m);
      this.frameGroup.add(this.segments(pts, m));
      this.cubeParts[w].push([m, 1]);
    }
    // thin dashed gray lines between neighbors in different rooms (can be hidden: opts.dashes)
    this.dashLines = [];
    for (let w = 0; w < sw; w++) {
      if (!cross[w].length) continue;
      const m = this.lineMat({ color: this.colors.faint, width: 1, dashed: true, dash: 0.06 });
      const l = this.segments(cross[w], m);
      l.visible = this.opts.dashes;
      this.dashLines.push(l);
      this.frameGroup.add(l);
      this.cubeParts[w].push([m, 1]);
    }
  }

  // the three box edges meeting at the corner farthest from the camera are hidden
  updateBoxes() {
    const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target).normalize();
    this.camera.updateMatrixWorld();
    const toView = this.camera.matrixWorldInverse, v = new THREE.Vector3();
    for (const b of this.boxes) {
      // keep the "w = k" label just below the cube as it appears on screen,
      // so it never sits on top of the cells whatever the viewing angle
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxZ = -Infinity;
      for (const c of b.corners) {
        v.copy(c).applyMatrix4(toView);
        minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
        minY = Math.min(minY, v.y); maxZ = Math.max(maxZ, v.z);
      }
      b.label.position.set((minX + maxX) / 2, minY - 0.45, maxZ).applyMatrix4(this.camera.matrixWorld);
      let far = 0, best = Infinity;
      b.corners.forEach((c, k) => { const d = c.dot(dir); if (d < best) { best = d; far = k; } });
      if (far === b.hiddenCorner) continue;
      b.hiddenCorner = far;
      const solid = [], dashed = [];
      for (const [a, c] of b.edges) {
        const arr = a === far || c === far ? dashed : solid;
        arr.push(...b.corners[a].toArray(), ...b.corners[c].toArray());
      }
      for (const key of ['solid', 'dashed']) {
        if (b[key]) { this.frameGroup.remove(b[key]); b[key].geometry.dispose(); }
        b[key] = this.segments(key === 'solid' ? solid : dashed, b[key + 'Mat']);
        this.frameGroup.add(b[key]);
      }
    }
  }

  // ---- per-cell appearance --------------------------------------------------

  updateCells() {
    const { n, rooms, roomOf, coords, neighbors } = this.board;
    const { focusW, xray } = this.opts;
    const target = this.hover ?? this.pinned;
    // the neighbor highlight is the "neighbors" option; without it only the cell itself reacts
    const nb = new Set(target === null || !this.opts.neighbors || this.feedback.hint ? [] : neighbors[target]);
    const lookFor = (i, fb) => {
      const room = rooms[roomOf[i]];
      const st = this.states[i];
      const isClue = room.clue !== null && room.anchor === i;
      const over = fb.overRooms.has(roomOf[i]);
      const err = fb.error.has(i);

      const look = {
        // in dark mode the outline is the bright border color; the letter keeps the darker one, which reads better on the pale disc
        fill: this.colors.undecided || UNDECIDED, stroke: this.colors.dark ? room.dark.edge : room.edge, strokeW: 4, text: room.id, textColor: room.edge,
        serif: false, halo: null, sel: fb.hint ? fb.hint.why.has(i) : i === this.selected, // a hint rings its reason
      };
      if (isClue) {
        Object.assign(look, { strokeW: 9, text: String(room.clue), textColor: '#000000', serif: true });
        if (over) { look.stroke = ERROR; look.textColor = ERROR; }
      }
      if (st === BLACK) {
        Object.assign(look, { fill: '#1b1b1b', stroke: this.colors.blackEdge, textColor: isClue ? '#ffffff' : '#c8c8c8' });
        if (err) look.fill = '#9b1010';
      } else if (st === WHITE) {
        look.fill = '#ffffff'; // white: same thin room-colored outline as an undecided cell
      }
      if (err && st !== BLACK) { look.stroke = ERROR; look.strokeW = 10; }
      if (fb.groupColor.has(i)) look.halo = fb.groupColor.get(i);
      else if (fb.hint ? fb.hint.glow.has(i) : this.opts.neighbors && (i === target || nb.has(i))) look.halo = HILITE;
      if (err && st === BLACK) look.halo = ERROR;
      return look;
    };

    for (let i = 0; i < n; i++) {
      let look = lookFor(i, this.feedback);
      if (this.fadeFrom) look = mixLook(lookFor(i, this.fadeFrom), look, this.fadeK);
      const sp = this.sprites[i];
      sp.material.map = this.cellTexture(look);
      let op = 1;
      if (focusW !== null && coords[i][3] !== focusW) op = 0.12;
      if (xray) op = Math.min(op, i === target ? 0.95 : 0.55);
      sp.material.opacity = op;
      sp.material.depthWrite = op === 1;
      this.cellScale[i] = (xray ? 0.7 : 1) * (i === target ? 1.25 : nb.has(i) ? 1.1 : 1);
    }

    // a room with the wrong number of black cells: its lines in red (thicker)
    for (const [ri, mats] of this.roomMats || []) {
      const bad = this.feedback.overRooms.has(ri);
      for (const m of mats) {
        m.color.set(bad ? ERROR : this.colors.dark ? rooms[ri].dark.edge : rooms[ri].edge);
        m.linewidth = bad ? 5 : this.feedback.hint?.room === ri ? 7 : 3;
      }
    }
    for (let w = 0; w < this.cubeParts.length; w++) {
      const f = focusW !== null && w !== focusW ? 0.15 : 1;
      for (const [mat, base] of this.cubeParts[w]) mat.opacity = base * f * (xray ? 0.6 : 1);
    }
    this.requestRender();
  }

  // neighbor highlight: arcs over the cubes to the same (x, y, z) in the neighboring cubes
  updateHilite() {
    this.disposeGroup(this.hiliteGroup);
    const t = this.hover ?? this.pinned;
    this.heads = [];
    if (t !== null && this.opts.neighbors && !this.feedback.hint) {
      const { neighbors, coords } = this.board;
      for (const j of neighbors[t]) {
        if (coords[j][3] !== coords[t][3]) this.arc(this.hiliteGroup, t, j, HILITE, 3);
      }
    }
    this.requestRender();
  }

  updateLines() {
    this.disposeGroup(this.linesGroup);
    const t = this.selected;
    if (this.opts.showLines && t !== null) {
      for (const line of this.board.lines) {
        if (!line.cells.includes(t)) continue;
        const color = AXIS_COLORS[line.axis];
        const c = line.cells;
        if (line.axis < 3) {
          if (c.length > 1) {
            const m = this.lineMat({ color, width: 9, opacity: 0.4 });
            this.linesGroup.add(this.segments([...this.pos[c[0]].toArray(), ...this.pos[c[c.length - 1]].toArray()], m, 1));
          }
        } else {
          for (let k = 0; k + 1 < c.length; k++) this.arc(this.linesGroup, c[k], c[k + 1], color, 3.5);
        }
      }
    }
    this.requestRender();
  }

  // Outward normal (world space) of the cube face that cell i sits on, chosen
  // for an arc heading in world direction `toward` (+1 = +X, -1 = -X).
  // A cell on several faces (edge or corner) uses the face that points at
  // the other cube, else the top face, else the front/back/bottom face.
  // A cell inside the cube is on no face: it leaves through the top.
  faceNormal(i, toward) {
    const [sx, sy, sz] = this.board.size;
    const [x, y, z] = this.board.coords[i];
    const faces = [];
    if (x === 0) faces.push(new THREE.Vector3(-1, 0, 0));
    if (x === sx - 1) faces.push(new THREE.Vector3(1, 0, 0));
    if (y === 0) faces.push(new THREE.Vector3(0, 1, 0)); // y = 1 is the top row
    if (y === sy - 1) faces.push(new THREE.Vector3(0, -1, 0));
    if (z === 0) faces.push(new THREE.Vector3(0, 0, 1)); // z = 1 is the front
    if (z === sz - 1) faces.push(new THREE.Vector3(0, 0, -1));
    if (!faces.length) return { n: new THREE.Vector3(0, 1, 0), inside: true };
    const score = (n) => 2 * n.x * toward + 1 * n.y + 0.4 * n.z;
    faces.sort((a, b) => score(b) - score(a));
    return { n: faces[0], inside: false };
  }

  insideCube(pt, margin = 0) {
    const e = 1e-3 - margin;
    return this.boxes.some((b) => {
      const lo = b.corners[0], hi = b.corners[7];
      return pt.x > lo.x + e && pt.x < hi.x - e && pt.y > lo.y + e && pt.y < hi.y - e && pt.z > lo.z + e && pt.z < hi.z - e;
    });
  }

  // Arc from cell i to cell j (same x, y, z in a neighboring cube), drawn as
  // one smooth curve (two cubic Beziers joined with a matching tangent).
  // It leaves i perpendicular to the face i sits on, swings out past that face
  // of the cubes (over the top, under the bottom, or in front / behind) at the
  // gap between the two cubes, and comes back in perpendicular to j's face.
  // When the two cells sit on facing sides of neighboring cubes it is a single
  // short curve across the gap. A cell with no usable face (inside the cube,
  // or on the side facing away) leaves straight up through the top.
  arcPoints(i, j) {
    const p = this.pos[i], q = this.pos[j];
    const sp = this.spacing;
    const [, sy, sz] = this.board.size;
    const toward = Math.sign(q.x - p.x) || 1;
    const UP = new THREE.Vector3(0, 1, 0);
    const exit = (c, f, dirX) => {
      const away = !f.inside && f.n.x === -dirX;
      if (f.inside || away) return { n: UP, a: this.boxTop - c.y + 0.35 * sp, out: UP };
      return { n: f.n, a: this.pad + 0.55 * sp, out: f.n.x ? null : f.n };
    };
    const ei = exit(p, this.faceNormal(i, toward), toward);
    const ej = exit(q, this.faceNormal(j, -toward), -toward);
    const dist = p.distanceTo(q);

    if (!ei.out && !ej.out) {
      // facing sides: straight across the gap with a gentle bow
      const k = 0.35 * dist;
      return new THREE.CubicBezierCurve3(p, p.clone().addScaledVector(ei.n, k), q.clone().addScaledVector(ej.n, k), q).getPoints(48);
    }
    // the side of the cubes the arch passes (both cells share x, y, z, so one of them decides)
    const out = (ei.out || ej.out).clone();
    const halfY = ((sy - 1) / 2) * sp + this.pad, halfZ = ((sz - 1) / 2) * sp + this.pad;
    const clear = 0.75 * sp;
    const M = new THREE.Vector3((p.x + q.x) / 2, p.y, p.z);
    if (out.y) M.y = out.y * (halfY + clear);
    if (out.z) M.z = out.z * (halfZ + clear);
    const t = new THREE.Vector3(toward, 0, 0);
    const b = 0.45 * Math.abs(M.x - p.x);
    const c1 = new THREE.CubicBezierCurve3(p, p.clone().addScaledVector(ei.n, ei.a), M.clone().addScaledVector(t, -b), M);
    const c2 = new THREE.CubicBezierCurve3(M, M.clone().addScaledVector(t, b), q.clone().addScaledVector(ej.n, ej.a), q);
    return [...c1.getPoints(40), ...c2.getPoints(40).slice(1)];
  }

  arc(group, i, j, color, width) {
    const q = this.pos[j];
    const pts = this.arcPoints(i, j);
    // drawn as a flat screen-space curve with an arrowhead (drawHeads), trimmed
    // at the highlight around both cells, so it always reads as a clean arrow
    this.heads.push({ pts, i, j, color, width });
  }

  // Hint arcs in screen space: the 3D curve (perpendicular to both faces) is
  // projected, cut where it enters the highlight around each cell, and ends in
  // a flat arrowhead at the target's highlight. Drawn over the canvas so the
  // arrow is never hidden inside a disc or squashed when it comes at the viewer.
  drawHeads() {
    if (!this.heads.length) {
      if (this.headSvg.firstChild) this.headSvg.textContent = '';
      return;
    }
    const rect = this.renderer.domElement.getBoundingClientRect();
    const pxPerUnit = (rect.height * this.camera.zoom) / (this.camera.top - this.camera.bottom);
    const v = new THREE.Vector3();
    const toScreen = (p) => { v.copy(p).project(this.camera); return [((v.x + 1) / 2) * rect.width, ((1 - v.y) / 2) * rect.height]; };
    const halo = (c) => (R * this.depthScale[c] * this.cellScale[c] * pxPerUnit) / DISC; // radius of the highlight ring
    const LEN = 11, HALF = 4.6;
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    // point where the polyline (from its start) first gets farther than r from c
    const exitAt = (P, c, r) => {
      for (let k = 1; k < P.length; k++) {
        const d0 = dist(P[k - 1], c), d1 = dist(P[k], c);
        if (d0 < r && d1 >= r) { const t = (r - d0) / Math.max(d1 - d0, 1e-6); return { k, p: [P[k - 1][0] + (P[k][0] - P[k - 1][0]) * t, P[k - 1][1] + (P[k][1] - P[k - 1][1]) * t] }; }
        if (d0 >= r) return { k: k - 1, p: P[k - 1] };
      }
      return null;
    };
    let out = '';
    for (const { pts, i, j, color, width } of this.heads) {
      const P = pts.map(toScreen);
      const a = toScreen(this.pos[i]), q = toScreen(this.pos[j]);
      const start = exitAt(P, a, halo(i) + 1);
      const R2 = [...P].reverse();
      const tipHit = exitAt(R2, q, halo(j) + 1);
      if (!start || !tipHit) continue;
      const tip = tipHit.p;
      // the arrow's base: LEN back along the curve from the tip
      const baseHit = exitAt(R2.slice(tipHit.k).map((p) => p), tip, LEN) || { k: R2.length - 1 - tipHit.k, p: R2[R2.length - 1] };
      const baseIdx = R2.length - 1 - (tipHit.k + baseHit.k); // index in P
      const base = baseHit.p;
      if (baseIdx <= start.k) continue; // too short to draw
      const line = [start.p, ...P.slice(start.k + 1, baseIdx), base];
      let ux = tip[0] - base[0], uy = tip[1] - base[1];
      const L = Math.hypot(ux, uy) || 1;
      ux /= L; uy /= L;
      const bx = tip[0] - ux * LEN, by = tip[1] - uy * LEN;
      out += `<path d="M${line.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
      out += `<path d="M${tip[0].toFixed(1)} ${tip[1].toFixed(1)} L${(bx - uy * HALF).toFixed(1)} ${(by + ux * HALF).toFixed(1)} ` +
        `L${(bx + uy * HALF).toFixed(1)} ${(by - ux * HALF).toFixed(1)} Z" fill="${color}"/>`;
    }
    this.headSvg.innerHTML = out;
  }

  // ---- textures ------------------------------------------------------------

  cellTexture(o) {
    const key = JSON.stringify(o);
    if (this.texCache.has(key)) return this.texCache.get(key);
    // drawn in 128-unit coordinates, scaled up to the current texture size
    const S = 128, c = S / 2, r = (S / 2) * DISC;
    const cv = document.createElement('canvas');
    cv.width = cv.height = this.texRes;
    const g = cv.getContext('2d');
    g.scale(this.texRes / S, this.texRes / S);
    if (o.halo) {
      g.beginPath();
      g.arc(c, c, S / 2 - 1, 0, Math.PI * 2);
      g.fillStyle = o.halo;
      g.globalAlpha = 0.6 * (o.haloA ?? 1);
      g.fill();
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(c, c, r - o.strokeW / 2, 0, Math.PI * 2);
    g.fillStyle = o.fill;
    g.fill();
    g.lineWidth = o.strokeW;
    g.strokeStyle = o.stroke;
    g.stroke();
    if (o.sel) {
      g.beginPath();
      g.arc(c, c, S / 2 - 4, 0, Math.PI * 2);
      g.lineWidth = 5;
      g.setLineDash([11, 8]);
      g.strokeStyle = SELECT;
      g.stroke();
      g.setLineDash([]);
    }
    g.fillStyle = o.textColor;
    g.font = o.serif ? `400 70px ${SERIF}` : `700 42px ${SANS}`;
    fillCentered(g, o.text, c, c);
    return this.cacheTex(key, cv);
  }

  textTexture(text, color) {
    const key = `T|${text}|${color}`;
    if (this.texCache.has(key)) return this.texCache.get(key);
    const cv = document.createElement('canvas');
    const k = this.texRes / 128;
    cv.width = 256 * k;
    cv.height = 64 * k;
    const g = cv.getContext('2d');
    g.scale(k, k);
    g.fillStyle = color;
    g.font = `400 42px ${MATH}`;
    fillCentered(g, text, 128, 32);
    return this.cacheTex(key, cv);
  }

  // Redraw every cell / label image, e.g. once the LaTeX fonts have arrived
  // (images drawn before that used a fallback font).
  fontsIn() {
    try { return [SERIF, SANS, MATH].every((f) => document.fonts.check(`16px ${f}`)); } catch { return true; }
  }
  // only when the images' fonts were missing when they were drawn and are in now
  // (other fonts of the page arriving change nothing here)
  refreshFonts() {
    if (this.drewWithFonts || !this.fontsIn()) return;
    this.refreshTextures();
  }
  refreshTextures() {
    this.drewWithFonts = this.fontsIn();
    for (const tex of this.texCache.values()) tex.dispose();
    this.texCache.clear();
    this.layout();
    this.updateCells();
  }

  cacheTex(key, cv) {
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.texCache.set(key, tex);
    return tex;
  }

  // ---- axis legend (an SVG overlay that follows the camera) -------------------

  drawLegend() {
    const el = this.legendEl;
    if (!el) return;
    const { r, u } = this.cameraAxes();
    const AX = this.colors.dark ? AXIS_COLORS_DARK : AXIS_COLORS; // lighter on a dark background
    // smaller and tighter to the corner on phones; the origin is always just
    // far enough from the edges that a label never clips (L + gap + half a letter)
    const small = (this.container.clientWidth || innerWidth) < 640;
    const L = small ? 26 : 34, GAP = 8, ox = L + GAP + 9;
    // the w arrow sits on top, then the x, y, z axes below it
    const wy = 12, oy = wy + L + 6;
    el.setAttribute('height', String(Math.round(oy + L + GAP + 12)));
    this.legendL = L;
    const toScreen = (v) => [v.dot(r) * L, -v.dot(u) * L];
    const { dir } = this.cameraAxes();
    const axes = [
      [MATH_LETTER.x, new THREE.Vector3(1, 0, 0), AX[0]],
      [MATH_LETTER.y, new THREE.Vector3(0, -1, 0), AX[1]],
      [MATH_LETTER.z, new THREE.Vector3(0, 0, -1), AX[2]],
    ];
    // axes pointing away from the viewer first (and lighter), so nearer ones sit on top
    axes.sort((p, q) => p[1].dot(dir) - q[1].dot(dir));
    let svg = '';
    for (const [name, v, color] of axes) {
      const [dx, dy] = toScreen(v);
      const len = Math.hypot(dx, dy);
      const away = v.dot(dir) < 0;
      const op = away ? 0.7 : 1;
      if (len < 4) {
        // pointing straight at / away from the viewer: just a dot
        svg += `<circle cx="${ox}" cy="${oy}" r="2.6" fill="${color}" opacity="${op}"/>`;
        svg += `<text x="${ox + 9}" y="${oy + 4}" fill="${color}" opacity="${op}" class="axis-name">${name}</text>`;
        continue;
      }
      const ux = dx / len, uy = dy / len;
      // the head shrinks with the axis, so a foreshortened axis never looks odd
      const h = Math.min(7, len * 0.45), hw = h * 0.42;
      const tx = ox + dx, ty = oy + dy, bx = tx - ux * h, by = ty - uy * h;
      svg += `<g opacity="${op}">` +
        `<line x1="${ox}" y1="${oy}" x2="${bx}" y2="${by}" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/>` +
        `<path d="M${tx} ${ty} L${bx - uy * hw} ${by + ux * hw} L${bx + uy * hw} ${by - ux * hw} Z" fill="${color}"/>` +
        `<text x="${tx + ux * GAP}" y="${ty + uy * GAP + 4}" fill="${color}" text-anchor="middle" class="axis-name">${name}</text></g>`;
    }
    // w (above the others): the cubes go along world x, so the arrow simply points
    // the way +x currently points on screen (right, or left when the view is turned round)
    const wSign = r.x >= 0 ? 1 : -1, WL = small ? 36 : 46;
    const wa = ox - WL / 2, wb = wa + WL; // centered over the x, y, z origin
    const [w0, w1] = wSign > 0 ? [wa, wb] : [wb, wa];
    const wu = wSign, wh = 7, whw = 3;
    svg += `<line x1="${w0}" y1="${wy}" x2="${w1 - wu * wh}" y2="${wy}" stroke="${AX[3]}" stroke-width="2"/>` +
      `<path d="M${w1} ${wy} L${w1 - wu * wh} ${wy - whw} L${w1 - wu * wh} ${wy + whw} Z" fill="${AX[3]}"/>`;
    svg += `<text x="${wb + 8}" y="${wy + 4}" fill="${AX[3]}" class="axis-name">${MATH_LETTER.w}</text>`;
    el.innerHTML = svg;
  }

  cameraAxes() {
    const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target).normalize();
    const u = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    const r = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    return { dir, r, u };
  }

  // ---- camera & rendering ---------------------------------------------------

  aimCamera(dir) {
    const center = this.box.getCenter(new THREE.Vector3());
    this.controls.target.copy(center);
    this.camera.position.copy(center).addScaledVector(dir, 100);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(center);
    this.camera.updateMatrixWorld();
    const { r, u } = this.cameraAxes();
    let halfW = 0, halfH = 0;
    const b = this.box;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
      const p = new THREE.Vector3(x, y, z).sub(center);
      halfW = Math.max(halfW, Math.abs(p.dot(r)));
      halfH = Math.max(halfH, Math.abs(p.dot(u)));
    }
    const aspect = this.aspect || 1;
    this.camera.zoom = Math.min((V * aspect) / halfW, V / halfH) * 0.95;
    this.camera.updateProjectionMatrix();
    this.fitZoom = this.camera.zoom;
    this.controls.minZoom = this.camera.zoom * 0.5;
    this.controls.maxZoom = this.camera.zoom * 8;
    this.controls.update();
    this.cameraMoved = true;
    this.requestRender();
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.aspect = w / h;
    Object.assign(this.camera, { left: -V * this.aspect, right: V * this.aspect, top: V, bottom: -V });
    this.camera.updateProjectionMatrix();
    this.resolution.set(w, h);
    for (const m of this.lineMats) m.resolution.set(w, h);
    this.drawLegend(); // phone / desktop size
    this.requestRender();
  }

  // Device pixels per CSS pixel, including browser zoom and pinch zoom on
  // phones (visualViewport.scale), so the canvas stays sharp when zoomed.
  pixelRatio() {
    // at most 2x normally (3x phone screens would cost over twice the pixels
    // for little visible gain); more only while the page itself is pinch-zoomed
    const vv = window.visualViewport ? window.visualViewport.scale : 1;
    return Math.min(Math.min(window.devicePixelRatio || 1, 2) * Math.max(1, vv), 3);
  }

  // keep the canvas at the screen's real pixel density (browser / pinch zoom)
  sharpTextures() {
    const pr = this.pixelRatio();
    if (Math.abs(pr - this.renderer.getPixelRatio()) > 1e-3) {
      this.renderer.setPixelRatio(pr);
      this.resize();
    }
  }

  requestRender() {
    if (this.frame || this.warming || this.gone) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.controls.update(); // keeps damping going; emits 'change' while moving
      this.sharpTextures();
      if (this.cameraMoved) {
        this.cameraMoved = false;
        this.updateBoxes();
        this.drawLegend();
      }
      this.placeCells();
      this.renderer.render(this.scene, this.camera);
      this.drawHeads();
      this.checkOnScreen();
      this.h.onDrawn?.(); // the board is on the screen
    });
  }

  // tells opts.onLost('off') once no cell has been on screen for a moment (panned or zoomed
  // away), opts.onLost('far') once the board is too small to read, and opts.onLost(null) as
  // soon as it can be seen again. Only when a reset would really help: 'far' compares with
  // the size a reset gives, so a big board on a small phone does not count by itself
  checkOnScreen() {
    const v = new THREE.Vector3();
    const on = this.sprites.some((s) => { v.copy(s.position).project(this.camera); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1; });
    const cell = 2 * R * this.renderer.domElement.clientHeight * this.camera.zoom / (this.camera.top - this.camera.bottom); // px across
    const part = this.camera.zoom / this.fitZoom;
    const lost = !on ? 'off' : part < 0.6 || (part < 0.8 && cell < 14) ? 'far' : null;
    if (lost === this.lostNext) return; // already told, or waiting to (redraws must not restart the wait)
    this.lostNext = lost;
    clearTimeout(this.lostTimer);
    if (lost) this.lostTimer = setTimeout(() => this.h.onLost?.(lost), 700); else this.h.onLost?.(null);
  }

  // is each of these cells on screen?
  sees(cells) {
    const v = new THREE.Vector3();
    return cells.every((i) => { v.copy(this.sprites[i].position).project(this.camera); return Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.98; });
  }

  // disc size shrinks with depth inside each cube (front 100%, back 80%), as in the diagram
  placeCells() {
    const { coords, size, n } = this.board;
    const view = this.camera.matrixWorldInverse;
    const depth = new Float32Array(n);
    const v = new THREE.Vector3();
    const lo = new Array(size[3]).fill(Infinity), hi = new Array(size[3]).fill(-Infinity);
    for (let i = 0; i < n; i++) {
      depth[i] = -v.copy(this.pos[i]).applyMatrix4(view).z;
      const w = coords[i][3];
      lo[w] = Math.min(lo[w], depth[i]);
      hi[w] = Math.max(hi[w], depth[i]);
    }
    const toCam = new THREE.Vector3().subVectors(this.camera.position, this.controls.target).normalize();
    for (let i = 0; i < n; i++) {
      const w = coords[i][3];
      const t = hi[w] > lo[w] + 1e-6 ? (depth[i] - lo[w]) / (hi[w] - lo[w]) : 0;
      this.depthScale[i] = 1 - 0.2 * t;
      const r = R * this.depthScale[i] * this.cellScale[i];
      const size2 = ((2 * r) / DISC);
      this.sprites[i].scale.set(size2, size2, 1);
      this.sprites[i].position.copy(this.pos[i]).addScaledVector(toCam, r);
    }
  }

  // ---- picking & gestures -------------------------------------------------

  pickable(i) {
    return this.opts.focusW === null || this.board.coords[i][3] === this.opts.focusW;
  }

  // Screen-space picking: the front-most disc under the point, else the nearest
  // disc within a finger-sized tolerance.
  pick(clientX, clientY, touch) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const px = clientX - rect.left, py = clientY - rect.top;
    const pxPerUnit = (rect.height * this.camera.zoom) / (this.camera.top - this.camera.bottom);
    const v = new THREE.Vector3();
    let best = null, bestDepth = Infinity, near = null, nearD = Infinity;
    for (let i = 0; i < this.board.n; i++) {
      if (!this.pickable(i)) continue;
      v.copy(this.pos[i]).project(this.camera);
      const sx = ((v.x + 1) / 2) * rect.width, sy = ((1 - v.y) / 2) * rect.height;
      const rad = R * this.depthScale[i] * this.cellScale[i] * pxPerUnit;
      const d = Math.hypot(sx - px, sy - py);
      if (d <= rad) {
        if (v.z < bestDepth) { bestDepth = v.z; best = i; }
      } else if (d - rad < nearD) {
        nearD = d - rad;
        near = i;
      }
    }
    if (best !== null) return best;
    return nearD <= (touch ? 18 : 5) ? near : null;
  }

  setupPointer(el) {
    // trackpad pinch on a computer: Chrome, Edge and Firefox send it as ctrl + wheel
    // (many small steps), Safari as its own gesture events. Both zoom smoothly here.
    const zoomTo = (z) => {
      const c = this.controls;
      this.camera.zoom = Math.min(c.maxZoom, Math.max(c.minZoom, z));
      this.camera.updateProjectionMatrix();
      this.cameraMoved = true;
      this.requestRender();
    };
    el.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return; // a plain wheel: OrbitControls
      e.preventDefault();
      e.stopImmediatePropagation();
      zoomTo(this.camera.zoom * Math.exp(-e.deltaY * 0.01));
    }, { passive: false, capture: true });
    // (on iPhone and iPad the fingers already zoom through OrbitControls: no second zoom)
    let gz = null, touches = 0;
    el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') touches++; }, true);
    for (const ev of ['pointerup', 'pointercancel']) el.addEventListener(ev, (e) => { if (e.pointerType === 'touch') touches = Math.max(0, touches - 1); }, true);
    el.addEventListener('gesturestart', (e) => { e.preventDefault(); gz = touches ? null : this.camera.zoom; }, { passive: false });
    el.addEventListener('gesturechange', (e) => { e.preventDefault(); if (gz !== null) zoomTo(gz * e.scale); }, { passive: false });
    el.addEventListener('gestureend', (e) => { e.preventDefault(); gz = null; }, { passive: false });
    const pointers = new Set();
    let g = null;
    let hoverQueued = null;

    const cancel = () => {
      if (g) clearTimeout(g.timer);
      g = null;
    };

    el.addEventListener('pointerdown', (e) => {
      pointers.add(e.pointerId);
      if (pointers.size > 1) return cancel(); // pinch / two-finger pan
      g = { id: e.pointerId, x: e.clientX, y: e.clientY, type: e.pointerType, moved: false, long: false };
      if (e.pointerType !== 'mouse') {
        g.timer = setTimeout(() => {
          if (!g || g.moved) return;
          g.long = true;
          this.h.onLongPress(this.pick(g.x, g.y, true));
        }, 450);
      }
    });

    el.addEventListener('pointermove', (e) => {
      if (g && e.pointerId === g.id && !g.moved) {
        const tol = g.type === 'mouse' ? 5 : 10;
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > tol) {
          g.moved = true;
          clearTimeout(g.timer);
        }
      }
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        const pt = [e.clientX, e.clientY];
        if (hoverQueued) { hoverQueued = pt; return; }
        hoverQueued = pt;
        requestAnimationFrame(() => {
          const [x, y] = hoverQueued;
          hoverQueued = null;
          this.h.onHover(this.pick(x, y, false));
        });
      }
    });

    const end = (e) => {
      pointers.delete(e.pointerId);
      if (!g || e.pointerId !== g.id) return;
      clearTimeout(g.timer);
      const tap = e.type === 'pointerup' && !g.moved && !g.long && (g.type !== 'mouse' || e.button === 0);
      const touch = g.type !== 'mouse';
      g = null;
      if (tap) this.h.onTap(this.pick(e.clientX, e.clientY, touch));
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse') this.h.onHover(null);
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  disposeGroup(group) {
    for (const o of [...group.children]) {
      group.remove(o);
      o.traverse((c) => {
        if (c.geometry) c.geometry.dispose();
        if (c.material) {
          this.lineMats.delete(c.material);
          c.material.dispose();
        }
      });
    }
  }
}

// Draw text with its ink (not its font box) centered on (cx, cy), so numbers and
// letters sit exactly in the middle of the disc whatever font metrics are used.
function fillCentered(g, text, cx, cy) {
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  const m = g.measureText(text);
  const x = cx + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2;
  const y = cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  g.fillText(text, x, y);
}
