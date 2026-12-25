// The scrolling entrance to Heyawake (heyawake-intro/). One set of 36 circles from start to end:
// a sunflower, a 6 x 6 board, a wall of boards, the four rules, the one answer, then the same 36
// cells as 4 x 3 x 3 and as 3 x 3 x 2 x 2. Everything is SVG and is a function of the scroll
// position alone (plus a slow drift over time at the start and the end), so it also runs backwards.
//
// The numbers are exact, counted by computer for this board (all four rules added one by one):
const LEFT = [2 ** 36, 5598861, 1646096, 1033, 1];
(() => {
  const stage = document.querySelector('.in-stage'), track = document.querySelector('.in-track'), svg = document.querySelector('.in-svg');
  if (!stage) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- the board: a puzzle with exactly one answer, and one position for each step of the story ----
  const ROOMS = [[0, 0, 2, 1, 2], [3, 0, 5, 0], [3, 1, 5, 1], [0, 2, 2, 3], [3, 2, 4, 2], [5, 2, 5, 2, 1], [3, 3, 4, 4, 2], [5, 3, 5, 4], [0, 4, 2, 4, 0], [0, 5, 0, 5, 0], [1, 5, 2, 5, 1], [3, 5, 5, 5, 0]];
  const board = (s) => [...s.replace(/\//g, '')].map((c) => (c === '#' ? 1 : 0));
  const TOUCH = board('###.../.###../.#...#/#.###./.#..../..##..'); // black cells touch
  const SHUT = board('#...../.#.#../.....#/#.#.#./.#..../..#...'); // they do not, but three white cells are shut in
  const JOINED = board('#...../.#.#../.....#/#.#.#./.#..../......'); // connected, but three numbers are wrong
  const NEARLY = board('#...../.#.#../.....#/#.#.#./...#../.#....'); // the numbers are right, one line is too long
  const ANSWER = board('#...#./.#.#../.....#/#.#.#./...#../.#....');
  const LAST = 4; // the cell that cuts it
  const DIM3 = [4, 3, 3], INK3 = board('000001010010010110000100100000100001'.replace(/1/g, '#'));
  const DIM4 = [3, 3, 2, 2], INK4 = board('000100001001010100010001100100000010'.replace(/1/g, '#'));
  const N = 36, X = (i) => i % 6, Y = (i) => Math.floor(i / 6);
  const near = Array.from({ length: N }, (_, i) => [X(i) && i - 1, X(i) < 5 && i + 1, Y(i) && i - 6, Y(i) < 5 && i + 6].filter((j) => j !== false && j !== 0 || (j === 0 && (i === 1 || i === 6))));
  const roomAt = Array.from({ length: N }, (_, i) => ROOMS.findIndex(([a, b, c, d]) => X(i) >= a && X(i) <= c && Y(i) >= b && Y(i) <= d));

  // ---- small tools ----
  const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), at = (t, a, b) => clamp((t - a) / (b - a));
  const ease = (x) => x * x * (3 - 2 * x), glide = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
  const step = (t, a, b) => ease(at(t, a, b)), mix = (a, b, u) => a + (b - a) * u, bump = (t, a, b) => Math.sin(Math.PI * at(t, a, b));
  const rand = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.append(e); return e; };
  const set = (e, k, v) => { const c = e.seen || (e.seen = {}); if (c[k] !== v) { c[k] = v; e.setAttribute(k, v); } };
  const f = (x) => Math.round(x * 100) / 100, show = (e, o) => { set(e, 'opacity', f(o)); set(e, 'visibility', o > 0.004 ? 'visible' : 'hidden'); };

  // ---- when things happen (in screens of scrolling, times PACE) ----
  const PACE = 0.8, END = 15.7;
  const GATHER = [0.4, 1.0], LIGHT = [1.02, 2.06], COLORINGS = [2.3, 2.47, 2.64, 2.81], TO_TOUCH = 3.0;
  const inkKeys = Array.from({ length: N }, () => []); // [from, to, black (1) or white (0)]
  const turn = (t0, len, to, spread = 0) => to.forEach((v, i) => { const s = t0 + spread * rand(i * 7 + Math.round(t0 * 100)); inkKeys[i].push([s, s + len, v]); });
  const lit = (k) => mix(LIGHT[0], LIGHT[1], k / (N - 1)); // the cells light up one by one, row by row
  for (let i = 0; i < N; i++) inkKeys[i].push([lit(i), lit(i) + 0.08, +(rand(i + 3) < 0.45)]);
  COLORINGS.forEach((t, k) => turn(t, 0.1, Array.from({ length: N }, (_, i) => +(rand(i + 100 * k + 11) < 0.42)), 0.05));
  turn(TO_TOUCH, 0.14, TOUCH, 0.06);
  turn(5.35, 0.22, SHUT, 0.12);
  turn(7.15, 0.15, JOINED);
  turn(8.82, 0.2, NEARLY, 0.04);
  turn(10.76, 0.14, ANSWER);
  turn(12.6, 0.4, Array(N).fill(0)); // (then the inks of the 3D and the 4D board, below)
  const CAPS = [[-1, 0.36], [0.72, 2.1], [2.4, 4.25], [4.55, 5.9], [6.15, 7.65], [7.9, 9.3], [9.55, 11.1], [11.35, 12.4], [12.75, 13.85], [14.15, 99]];

  // ---- the same 36 cells in 3 and 4 dimensions ----
  const lattice = (dim) => {
    const co = Array.from({ length: N }, (_, i) => { let q = i; return dim.map((n) => { const c = q % n; q = Math.floor(q / n); return c; }); });
    const edges = [];
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const d = co[i].map((c, k) => Math.abs(c - co[j][k])); if (d.reduce((a, b) => a + b) === 1) edges.push([i, j, d.indexOf(1)]); }
    return { co, edges };
  };
  const L3 = lattice(DIM3), L4 = lattice(DIM4);
  const spin = (p, i, j, a) => { const c = Math.cos(a), s = Math.sin(a), u = p[i], v = p[j]; p[i] = u * c - v * s; p[j] = u * s + v * c; };
  // -> [x, y, size, depth], in units of about half the picture
  const see3 = (c, a, b) => { const p = [(c[0] - 1.5) * 0.98, (c[1] - 1) * 1.08, (c[2] - 1) * 1.08]; spin(p, 0, 2, a); spin(p, 1, 2, b); const k = 1 / (1 + p[2] * 0.13); return [p[0] * k * 0.5, p[1] * k * 0.5, k, p[2]]; };
  const see4 = (c, a, b, g, h) => {
    const p = [(c[0] - 1) * 1.02, (c[1] - 1) * 1.02, (c[2] - 0.5) * 1.6, (c[3] - 0.5) * 1.9];
    spin(p, 0, 3, g); spin(p, 1, 2, h); const q = 1 / (1 + p[3] * 0.3); for (let k = 0; k < 3; k++) p[k] *= q;
    spin(p, 0, 2, a); spin(p, 1, 2, b); const k = 1 / (1 + p[2] * 0.13); return [p[0] * k * 0.5, p[1] * k * 0.5, k * q, p[2] + p[3] * 0.4];
  };
  const A3 = 0.62, B3 = -0.42, A4 = 0.5, B4 = -0.38;
  // which cell goes where: swap pairs as long as that makes the paths shorter
  const match = (from, to) => {
    const m = from.map((_, i) => i), d = (i, j) => (from[i][0] - to[j][0]) ** 2 + (from[i][1] - to[j][1]) ** 2;
    for (let go = true, n = 0; go && n < 40; n++) { go = false; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (d(i, m[j]) + d(j, m[i]) < d(i, m[i]) + d(j, m[j]) - 1e-9) { [m[i], m[j]] = [m[j], m[i]]; go = true; } }
    return m;
  };
  const flat = Array.from({ length: N }, (_, i) => [(X(i) - 2.5) / 6, (Y(i) - 2.5) / 6]);
  const to3 = match(flat, L3.co.map((c) => see3(c, A3, B3)));
  const to4 = match(to3.map((j) => see3(L3.co[j], A3 + 0.8, B3)), L4.co.map((c) => see4(c, A4, B4, 0.35, 0.2)));
  inkKeys.forEach((k, i) => { k.pop(); k.push([12.75, 13.05, INK3[to3[i]]], [14.2, 14.5, INK4[to4[i]]]); });

  // the sunflower: which of its seeds each cell comes from
  const TURN = 2.399963, seed = match(flat, Array.from({ length: N }, (_, n) => { const th = n * TURN + 0.6, r = 0.107 * Math.sqrt(n + 0.5); return [r * Math.cos(th), r * Math.sin(th)]; }));

  // ---- the drawing (units: one cell of the board = 1, so everything scales with it) ----
  const R = 0.34, B = make('g', {}, svg); // B: everything that lies flat on the board
  const wall = make('g', {}, B), waves = [], tiles = [];
  const panel = make('rect', { class: 'in-panel', x: -3.2, y: -3.2, width: 6.4, height: 6.4, rx: 0.35 }, B);
  const gRooms = make('g', {}, B), gFlow = make('g', {}, B), gBond = make('g', {}, B);
  const px = (i) => X(i) - 2.5, py = (i) => Y(i) - 2.5;
  const rooms = ROOMS.map(([a, b, c, d, num], k) => {
    const g = make('g', {}, gRooms), at0 = { x: f(a - 3 + 0.07), y: f(b - 3 + 0.07), width: f(c - a + 0.86), height: f(d - b + 0.86), rx: 0.26 };
    return { fill: make('rect', { class: 'in-room', ...at0 }, g), line: make('rect', { class: 'in-roomline', ...at0, pathLength: 1 }, g), t: 7.92 + 0.04 * (a + b) + 0.02 * rand(k), num, first: b * 6 + a, bad: ROOMS[k][4] !== undefined && JOINED.reduce((s, v, i) => s + (roomAt[i] === k ? v : 0), 0) !== num };
  });
  // the water: from the corner at the lower right through every white cell it can reach
  const reach = (from, ink, seen = Array(N).fill(-1)) => { const q = [from]; seen[from] = 0; for (const i of q) for (const j of near[i]) if (!ink[j] && seen[j] < 0) { seen[j] = seen[i] + 1; q.push(j); } return seen; };
  const wet1 = reach(35, SHUT), far = Math.max(...wet1), pocket = SHUT.map((v, i) => !v && wet1[i] < 0), wet2 = reach(32, JOINED.map((v, i) => +(i !== 32 && !pocket[i])));
  const wetAt = wet1.map((d, i) => (d >= 0 ? 6.3 + (0.62 * d) / far : wet2[i] >= 0 ? 7.28 + 0.06 * wet2[i] : 99));
  const flow = [];
  for (let i = 0; i < N; i++) for (const j of near[i]) if (wetAt[i] < 90 && wetAt[j] < 90 && wetAt[i] < wetAt[j]) flow.push({ i, j, e: make('line', { class: 'in-flow', x1: px(i), y1: py(i) }, gFlow) });
  const bonds = [];
  for (let i = 0; i < N; i++) for (const j of near[i]) if (j > i && TOUCH[i] && TOUCH[j]) bonds.push({ i, j, t: 4.98 + 0.22 * rand(i * 3 + j), e: make('line', { class: 'in-bond', x1: px(i), y1: py(i) }, gBond) });
  const gE3 = make('g', {}, svg), gE4 = make('g', {}, svg);
  const lines = (L, g, dim) => L.edges.map(([i, j, d]) => ({ i, j, e: make('line', { class: d === dim ? 'in-edge new' : 'in-edge' }, g) }));
  const e3 = lines(L3, gE3, 2), e4 = lines(L4, gE4, 3);
  const gCells = make('g', {}, svg);
  const cells = Array.from({ length: N }, (_, i) => {
    const g = make('g', {}, gCells), r = roomAt[i], room = rooms[r];
    make('circle', { class: 'in-cell', r: R }, g);
    return {
      g, water: make('circle', { class: 'in-water' }, g), ink: make('circle', { class: 'in-ink' }, g), ring: make('circle', { class: 'in-ring', r: R }, g), edge: make('circle', { class: 'in-rim', r: R }, g),
      num: room.first === i && room.num !== undefined ? make('text', { class: 'in-num', y: 0.17 }, g) : null, n: room.num,
    };
  });
  cells.forEach((c) => { if (c.num) c.num.textContent = c.n; });
  const over = make('g', {}, svg), splash = make('circle', { class: 'in-splash', cx: px(LAST), cy: py(LAST) }, over);
  const gNums = make('g', {}, svg);
  cells.forEach((c) => { if (c.num) gNums.append(c.num); });
  // the straight lines of white cells, rows first, then columns
  const runs = [];
  for (const down of [0, 1]) for (let r = 0; r < 6; r++) {
    let run = [];
    for (let k = 0; k <= 6; k++) {
      const i = down ? k * 6 + r : r * 6 + k;
      if (k < 6 && !NEARLY[i]) { run.push(i); continue; }
      if (run.length > 1) { const seen = []; let bad = 0; for (const c of run) if (!seen.includes(roomAt[c])) { seen.push(roomAt[c]); if (seen.length === 3) bad = down ? Y(c) : X(c); } runs.push({ down, r, a: down ? Y(run[0]) : X(run[0]), b: down ? Y(run[run.length - 1]) : X(run[run.length - 1]), bad, long: seen.length > 2, e: make('line', { class: 'in-run' }, over) }); }
      run = [];
    }
  }
  const beam = [make('line', { class: 'in-beam', y1: -3.2, y2: 3.2 }, over), make('line', { class: 'in-beam', x1: -3.2, x2: 3.2 }, over)];

  // ---- the counter: always the same width, the zeros in front only pale ----
  const box = document.querySelector('.in-count'), digits = box.querySelector('.in-digits'), dot = box.querySelector('.in-dot'), bar = box.querySelector('.in-bar'), ticks = box.querySelector('.in-ticks');
  const chars = [...'00,000,000,000'].map((c) => { const e = digits.appendChild(document.createElement('span')); e.textContent = c; return e; }), TOP = Math.log10(LEFT[0]);
  for (let k = 0; k <= 10; k++) { const s = ticks.appendChild(document.createElement('i')); s.style.left = `${(k / TOP) * 100}%`; if (k % 2 === 0) s.innerHTML = k ? `<b>10<sup>${k}</sup></b>` : '<b>1</b>'; }
  let shown = -1;
  const count = (n) => {
    const v = Math.round(n);
    if (v !== shown) {
      shown = v;
      const s = String(v).padStart(11, '0'), text = `${s.slice(0, 2)},${s.slice(2, 5)},${s.slice(5, 8)},${s.slice(8)}`, first = text.search(/[1-9]/);
      chars.forEach((c, k) => { if (c.textContent !== text[k]) c.textContent = text[k]; c.className = k < first ? 'zero' : ''; });
    }
    const u = Math.log10(Math.max(1, n)) / TOP;
    dot.style.transform = `translateX(${f(u * box.wide)}px)`; bar.style.transform = `scaleX(${u.toFixed(4)})`;
  };
  const falls = [[5.02, 5.7], [7.02, 7.55], [8.62, 9.06], [10.72, 10.92]]; // when each rule takes its share
  const left = (t) => {
    if (t < 2.25) { let n = 0; for (let k = 0; k < N; k++) if (t >= lit(k) + 0.03) n++; return 2 ** n; }
    let v = Math.log(LEFT[0]);
    falls.forEach(([a, b], k) => { v = mix(v, Math.log(LEFT[k + 1]), step(t, a, b)); });
    for (const n of LEFT) if (Math.abs(v - Math.log(n)) < 1e-9) return n;
    return Math.exp(v);
  };

  // ---- sizes ----
  let W = 0, H = 0, cx = 0, cy = 0, D = 0, zoomOut = 0.15, sun = 0, sunY = 0, screen = 1;
  const caps = [...document.querySelectorAll('.in-cap')], fog = document.querySelector('.in-fog'), slot = document.querySelector('.in-caps'), top = document.querySelector('.in-top');
  function layout() {
    W = stage.clientWidth; H = stage.clientHeight; screen = H * PACE;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    track.style.height = `${Math.round(END * screen + H)}px`;
    box.wide = ticks.clientWidth;
    const s = stage.getBoundingClientRect(), c = box.getBoundingClientRect(), p = slot.getBoundingClientRect(), side = getComputedStyle(stage).getPropertyValue('--side').trim() === '1';
    let size;
    if (side) { const x0 = c.right - s.left + W * 0.03; size = Math.min(W - x0 - W * 0.05, H - 2 * top.clientHeight - 8, 620); cx = (x0 + W - W * 0.03) / 2; cy = H / 2 + 4; }
    else { const y0 = c.bottom - s.top + 10, y1 = p.top - s.top - 6; size = Math.min(W - 40, y1 - y0); cx = W / 2; cy = (y0 + y1) / 2; }
    D = size / 6.5; sun = Math.min((side ? 0.585 : 0.56) * D, (W - cx - 12 - R * D * 1.1) / 5.96); sunY = side ? cy : cy - 0.95 * D;
    // the wall: enough boards to fill the screen when it is far away
    const pitch = side ? Math.max(76, W * 0.062) : 58;
    zoomOut = pitch / (7.3 * D);
    const nx = Math.ceil(Math.max(cx, W - cx) / pitch) + 1, ny = Math.ceil(H / 2 / pitch) + 1, key = `${nx},${ny}`;
    if (wall.key !== key) {
      wall.key = key; wall.replaceChildren(); waves.length = tiles.length = 0;
      // one small path per board and color, in 12 groups that leave one after the other (a few huge paths would be slow to draw)
      const parts = Array.from({ length: 12 }, () => make('g', {}, wall)), ring = (x, y) => `M${f(x - R)} ${f(y)}a${R} ${R} 0 1 0 ${2 * R} 0a${R} ${R} 0 1 0 ${-2 * R} 0`;
      for (let a = -nx; a <= nx; a++) for (let b = -ny; b <= ny; b++) {
        if (!a && !b) continue;
        const id = (a + 50) * 101 + b + 50, k = Math.floor(rand(id) * 12), d = ['', ''];
        for (let i = 0; i < N; i++) d[+(rand(id * 40 + i) < 0.42)] += ring(px(i), py(i));
        const g = make('g', { transform: `translate(${f(a * 7.3)} ${f(b * 7.3)})` }, parts[k]);
        make('rect', { class: 'in-panel', x: -3.2, y: -3.2, width: 6.4, height: 6.4, rx: 0.35 }, g); make('path', { class: 'in-cell', d: d[0] }, g); make('path', { class: 'in-ink', d: d[1] }, g);
        tiles.push({ g, a: Math.abs(a), b: Math.abs(b), left: a < 0 });
      }
      waves.push(...parts);
    }
  }

  // ---- one moment of the story: t in screens, now in seconds ----
  let order = '';
  function draw(t, now) {
    const time = still ? 0 : now, zoom = Math.exp(Math.log(zoomOut) * (glide(at(t, 3.2, 3.95)) - glide(at(t, 4.5, 5.0)))) * (1 + 0.05 * step(t, 11.25, 11.6));
    const S = D * zoom, up = step(t, 12.45, 12.6), flatOn = t < 12.65;
    set(B, 'transform', `translate(${f(cx)} ${f(cy)}) scale(${S.toFixed(3)})`); set(over, 'transform', B.seen.transform);
    show(B, flatOn ? 1 : 0);
    show(panel, step(t, 2.0, 2.2) * (1 - up));
    show(wall, t > 3.2 && t < 5 ? 1 : 0);
    if (t > 3.2 && t < 5) {
      const w = 7.3 * S, right = (W - cx) / w + 0.5, left = cx / w + 0.5, high = Math.max(cy, H - cy) / w + 0.5; // only the boards on the screen
      for (const q of tiles) set(q.g, 'display', q.a < (q.left ? left : right) && q.b < high ? 'inline' : 'none');
    }
    if (t > 3.2 && t < 5) waves.forEach((g, k) => show(g, step(t, 3.2, 3.35) * (1 - step(t, 4.36 + k * 0.025, 4.42 + k * 0.025))));
    fog.style.opacity = f(step(t, 3.2, 3.4) * (1 - step(t, 4.6, 4.8)));

    // rule 1: the black cells that touch
    show(gBond, t > 4.9 && t < 5.8 ? 1 : 0);
    if (t > 4.9 && t < 5.8) for (const b of bonds) { const u = step(t, b.t, b.t + 0.1), v = step(t, 5.38, 5.55); set(b.e, 'x2', f(mix(px(b.i), px(b.j), u))); set(b.e, 'y2', f(mix(py(b.i), py(b.j), u))); show(b.e, u > 0 ? 1 - v : 0); }
    // rule 2: the water
    const dry = 1 - step(t, 7.68, 7.86), wet = t > 6.2 && t < 7.9;
    show(gFlow, wet ? dry : 0);
    if (wet) for (const w of flow) { const u = at(t, wetAt[w.i], wetAt[w.j]); set(w.e, 'x2', f(mix(px(w.i), px(w.j), u))); set(w.e, 'y2', f(mix(py(w.i), py(w.j), u))); show(w.e, u > 0 ? 1 : 0); }
    // rule 3: the rooms
    show(gRooms, t > 7.85 ? 1 - up : 0);
    if (t > 7.85 && flatOn) for (const r of rooms) {
      const red = r.bad ? step(t, 8.6, 8.68) * (1 - step(t, 8.95, 9.05)) : 0;
      set(r.line, 'stroke-dashoffset', f(1 - step(t, r.t, r.t + 0.3))); set(r.line, 'stroke-dasharray', t > r.t + 0.3 ? 'none' : '1 1'); show(r.line, t > r.t ? 1 : 0); show(r.fill, step(t, r.t + 0.14, r.t + 0.36));
      set(r.line, 'class', red > 0.5 ? 'in-roomline bad' : 'in-roomline');
    }
    // rule 4: the straight lines
    const lined = t > 9.5 && t < 11.3;
    show(over, lined ? 1 : 0);
    if (lined) {
      const p = [mix(-0.7, 5.7, at(t, 9.6, 10.05)), mix(-0.7, 5.7, at(t, 10.1, 10.55))], cut = step(t, 10.8, 10.92);
      beam.forEach((b, k) => { const v = p[k] - 2.5; set(b, k ? 'y1' : 'x1', f(v)); set(b, k ? 'y2' : 'x2', f(v)); show(b, bump(t, k ? 10.1 : 9.6, k ? 10.55 : 10.05) ** 0.4); });
      for (const r of runs) {
        const q = Math.min(p[r.down], r.b + 0.2), a = r.long ? mix(r.a - 0.2, r.a + 0.8, cut) : r.a - 0.2, grow = q > a, u = r.r - 2.5;
        set(r.e, r.down ? 'x1' : 'y1', u); set(r.e, r.down ? 'x2' : 'y2', u); set(r.e, r.down ? 'y1' : 'x1', f(a - 2.5)); set(r.e, r.down ? 'y2' : 'x2', f(Math.max(a, q) - 2.5));
        const red = r.long && q >= r.bad - 0.2 && cut < 0.5;
        set(r.e, 'class', red ? 'in-run bad' : 'in-run'); show(r.e, grow ? (r.long ? 1 - step(t, 10.95, 11.1) : (1 - step(t, 10.05, 10.12) * (r.down ? 0 : 0.75)) * (1 - step(t, 10.56, 10.68))) : 0);
      }
      const w = at(t, 10.8, 11.15); set(splash, 'r', f(R + ease(w) * 1.5)); show(splash, w > 0 && w < 1 ? (1 - w) * 0.8 : 0);
    }

    // where the 36 cells are
    const a3 = A3 + (t - 13.3) * 0.75 + time * 0.12, a4 = A4 + (t - 14.7) * 0.3 + time * 0.07, g4 = 0.35 + (t - 14.7) * 0.9 + time * 0.16, h4 = 0.2 + (t - 14.7) * 0.4 + time * 0.05;
    const S3 = D * 3.15, S4 = D * 2.8, place = [], P3 = t > 12.4 && t < 14.9 ? L3.co.map((c) => see3(c, a3, B3)) : null, P4 = t > 13.9 ? L4.co.map((c) => see4(c, a4, B4, g4, h4)) : null;
    const turnSun = time * 0.05 + 0.6 * step(t, 0, 1);
    for (let i = 0; i < N; i++) {
      let x = cx + px(i) * S, y = cy + py(i) * S, s = S, z = 0;
      const from = GATHER[0] + 0.16 * rand(i + 9), u = at(t, from, from + GATHER[1] - GATHER[0] - 0.16);
      if (u < 1) { // still on the way from the sunflower
        const n = seed[i], th = n * TURN + turnSun, r = sun * Math.sqrt(n + 0.5), sx = cx + r * Math.cos(th), sy = sunY + r * Math.sin(th), e = glide(u), arc = Math.sin(Math.PI * e) * 0.12;
        const dx = x - sx, dy = y - sy, s0 = (sun / 0.6) * (0.8 + 0.34 * Math.sqrt(n / (N - 1)));
        x = sx + dx * e - dy * arc; y = sy + dy * e + dx * arc; s = mix(s0, S, e);
      }
      s *= 1 + 0.16 * bump(t, lit(i), lit(i) + 0.16);
      const d = Math.hypot(X(i) - X(LAST), Y(i) - Y(LAST));
      s *= 1 + 0.15 * bump(t, 10.88 + d * 0.05, 11.06 + d * 0.05);
      if (P3) { const p = P3[to3[i]], e = glide(at(t, 12.5 + 0.12 * rand(i), 13.02 + 0.12 * rand(i))); x = mix(x, cx + p[0] * S3, e); y = mix(y, cy + p[1] * S3, e); s = mix(s, D * 0.78 * p[2], e); z = p[3] * e; }
      if (P4) { const p = P4[to4[i]], e = glide(at(t, 14.0 + 0.12 * rand(i + 60), 14.55 + 0.12 * rand(i + 60))); x = mix(x, cx + p[0] * S4, e); y = mix(y, cy + p[1] * S4, e); s = mix(s, D * 0.66 * p[2], e); z = mix(z, p[3], e); }
      place.push([x, y, s, z]);
    }
    // the edges in 3D and 4D
    const o3 = step(t, 12.98, 13.2) * (1 - step(t, 13.92, 14.08)), o4 = step(t, 14.5, 14.75);
    show(gE3, o3); show(gE4, o4);
    const join = (list, to) => { const back = []; to.forEach((j, i) => { back[j] = i; }); for (const l of list) { const a = place[back[l.i]], b = place[back[l.j]]; set(l.e, 'x1', f(a[0])); set(l.e, 'y1', f(a[1])); set(l.e, 'x2', f(b[0])); set(l.e, 'y2', f(b[1])); set(l.e, 'stroke-opacity', f(0.85 - 0.28 * Math.max(-1, Math.min(1.8, (a[3] + b[3]) / 2)))); } };
    if (o3 > 0) join(e3, to3);
    if (o4 > 0) join(e4, to4);
    // the ones at the back first
    const now3 = t > 12.4 ? place.map((_, i) => i).sort((a, b) => place[b][3] - place[a][3] || a - b) : place.map((_, i) => i), k3 = now3.join();
    if (k3 !== order) { order = k3; gCells.append(...now3.map((i) => cells[i].g)); }

    const wave = 1 - step(t, 0.3, 0.75), pale = step(t, 0.4, 0.75);
    for (let i = 0; i < N; i++) {
      const c = cells[i], [x, y, s] = place[i], n = seed[i];
      let ink = 0;
      if (wave > 0) ink = ease(clamp(0.5 + 1.5 * Math.sin((n * 2 * Math.PI) / 5 + Math.sqrt(n) * 0.5 - time * 0.55 - t * 2.4) - 0.35)) * wave;
      for (const [a, b, v] of inkKeys[i]) { if (t <= a) break; ink = mix(ink, v, step(t, a, b)); }
      set(c.g, 'transform', `translate(${f(x)} ${f(y)}) scale(${s.toFixed(3)})`);
      set(c.g, 'opacity', f(1 - 0.72 * pale * (1 - step(t, lit(i), lit(i) + 0.05))));
      set(c.ink, 'r', f(ink * R)); show(c.ink, ink > 0.01 ? 1 : 0);
      const w = wet ? step(t, wetAt[i], wetAt[i] + 0.09) * dry : 0;
      set(c.water, 'r', f(w * R)); show(c.water, w > 0.01 ? 1 : 0);
      show(c.ring, pocket[i] ? step(t, 6.95, 7.05) * (1 - step(t, wetAt[i], wetAt[i] + 0.09)) : 0);
      if (c.num) { show(c.num, step(t, 8.36, 8.56) * (1 - up)); set(c.num, 'class', ink > 0.6 ? 'in-num on' : 'in-num'); set(c.num, 'transform', c.g.seen.transform); }
    }

    // the words and the counter
    caps.forEach((e, k) => {
      const [a, b] = CAPS[k], u = k ? step(t, a, a + 0.22) : 1, v = step(t, b, b + 0.2), o = u * (1 - v);
      const key = f(o); if (e.o === key) return; e.o = key;
      e.style.opacity = key; e.style.visibility = o > 0.004 ? 'visible' : 'hidden'; e.style.transform = `translateY(${f((1 - u) * 22 - v * 22)}px)`;
    });
    const c = step(t, 0.72, 0.9) * (1 - step(t, 12.42, 12.6)); box.style.opacity = f(c); box.style.visibility = c > 0.004 ? 'visible' : 'hidden';
    if (c > 0) count(left(t));
  }

  // ---- the loop: runs while something moves ----
  let cur = null, last = 0, asked = 0;
  const goal = () => Math.min(END, Math.max(0, (scrollY - track.offsetTop) / screen));
  function frame(ms) {
    asked = 0;
    const to = goal(), dt = Math.min(64, ms - last); last = ms;
    cur = cur === null || still ? to : cur + (to - cur) * (1 - Math.exp(-dt / 85));
    if (Math.abs(to - cur) < 0.0006) cur = to;
    draw(cur, ms / 1000);
    const drift = !still && (cur < 2.3 || cur > 12.4) && scrollY < track.offsetTop + track.offsetHeight;
    if (cur !== to || (drift && !document.hidden)) ask();
  }
  const ask = () => { if (!asked) asked = requestAnimationFrame(frame); };
  const fit = () => { layout(); draw(cur = goal(), performance.now() / 1000); ask(); };
  addEventListener('scroll', ask, { passive: true });
  document.addEventListener('visibilitychange', ask);
  let wide = 0;
  new ResizeObserver(() => { const k = stage.clientWidth * 1e4 + stage.clientHeight; if (k !== wide) { wide = k; fit(); } }).observe(stage);
  document.addEventListener('site:lang', fit);
  fit();
  window.heyawakeIntro = { draw: (t) => { cur = t; draw(t, 0); }, END, screen: () => screen };
})();
