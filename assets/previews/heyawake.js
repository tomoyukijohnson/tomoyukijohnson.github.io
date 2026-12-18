// Article-list preview: a small 2D Heyawake being solved, drawn like the
// slices view of 4D Heyawake (heyawake4d/js/slices.js). The puzzle has one
// solution; each step marks cells that follow logically from the ones before.
(() => {
  const PUZZLE = {
    size: [6, 6],
    // [id, x0, y0, x1, y1, fill, edge, clue]
    rooms: [
      ['A', 0, 0, 1, 2, '#FFB2FF', '#9E189E', 1], ['B', 2, 0, 2, 2, '#B2FFCC', '#189E45', 1],
      ['C', 3, 0, 3, 0, '#B2E5FF', '#18719E', null], ['D', 4, 0, 5, 2, '#FFE6B2', '#9E7118', 2],
      ['E', 3, 1, 3, 1, '#CCB2FF', '#45189E', null], ['F', 3, 2, 3, 2, '#FFB2B2', '#9E1818', 0],
      ['G', 0, 3, 1, 5, '#E6FFB2', '#719E18', 1], ['H', 2, 3, 4, 3, '#B2FFFF', '#189E9E', null],
      ['I', 5, 3, 5, 5, '#FFCCB2', '#9E4518', null], ['J', 2, 4, 2, 5, '#B2B2FF', '#18189E', null],
      ['K', 3, 4, 3, 5, '#FFFFB2', '#9E9E18', null], ['L', 4, 4, 4, 5, '#FFB2CC', '#9E1845', 1],
    ],
    // each step: cells decided together, [x, y, 1 black | 0 white]
    steps: [[[3,2,0]],[[0,0,0]],[[0,1,0]],[[4,1,0]],[[1,1,0]],[[0,2,0]],[[4,3,0]],[[4,2,1]],[[5,2,0]],[[5,4,0]],[[3,0,0]],[[3,1,1]],[[2,1,0]],[[1,0,0]],[[1,2,1],[2,0,1]],[[2,2,0],[1,3,0],[4,0,0],[5,1,0],[5,3,0]],[[5,0,1]],[[2,3,1]],[[3,3,0],[2,4,0]],[[3,4,1]],[[4,4,0],[3,5,0]],[[4,5,1]],[[5,5,0],[0,3,0],[2,5,0]],[[1,5,1]],[[0,5,0],[1,4,0],[0,4,0]]],
  };

  const D = 28.35, PAD = 14.17, CR = 6.5, RPAD = 8.5; // as in slices.js
  const [W, H] = PUZZLE.size;
  const NS = 'http://www.w3.org/2000/svg';
  const STEP_MS = 520, HOLD_MS = 2600, CLEAR_MS = 900;

  function build(el) {
    const PW = (W - 1) * D + 2 * PAD, PH = (H - 1) * D + 2 * PAD, M = 6;
    const cx = (x) => M + PAD + x * D, cy = (y) => M + PAD + y * D;
    const roomAt = [];
    PUZZLE.rooms.forEach((r, k) => {
      for (let y = r[2]; y <= r[4]; y++) for (let x = r[1]; x <= r[3]; x++) roomAt[y * W + x] = k;
    });
    let s = `<svg xmlns="${NS}" viewBox="0 0 ${PW + 2 * M} ${PH + 2 * M}" aria-hidden="true">`;
    s += `<rect class="hp-panel" x="${M}" y="${M}" width="${PW}" height="${PH}" rx="4"/>`;
    for (const r of PUZZLE.rooms) {
      const x0 = cx(r[1]) - RPAD, y0 = cy(r[2]) - RPAD, x1 = cx(r[3]) + RPAD, y1 = cy(r[4]) + RPAD;
      s += `<rect class="hp-room" x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="5" fill="${r[5]}" stroke="${r[6]}"/>`;
    }
    // edges: thick in the room's color inside a room, thin dashed gray between rooms
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        if (x + dx >= W || y + dy >= H) continue;
        const a = roomAt[y * W + x], b = roomAt[(y + dy) * W + x + dx];
        const same = a === b;
        s += `<line class="${same ? 'hp-edge' : 'hp-edge-x'}"${same ? ` stroke="${PUZZLE.rooms[a][6]}"` : ''} x1="${cx(x)}" y1="${cy(y)}" x2="${cx(x + dx)}" y2="${cy(y + dy)}"/>`;
      }
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const r = PUZZLE.rooms[roomAt[y * W + x]];
      const clue = r[7] !== null && r[1] === x && r[2] === y ? r[7] : null;
      s += `<g class="hp-cell" data-i="${y * W + x}"><circle class="hp-halo" cx="${cx(x)}" cy="${cy(y)}" r="${CR + 3.4}"/>` +
        `<circle class="hp-disc" cx="${cx(x)}" cy="${cy(y)}" r="${CR}"/>` +
        (clue !== null ? `<text class="hp-clue" x="${cx(x)}" y="${cy(y) + 3.2}" text-anchor="middle">${clue}</text>` : '') + '</g>';
    }
    for (const r of PUZZLE.rooms) {
      const tx = cx(r[1]) - RPAD + 2.2, ty = cy(r[2]) - RPAD + 2.2, w = 4.2 + 4.6 * r[0].length;
      s += `<g class="hp-tag"><rect x="${tx - w / 2}" y="${ty - 3.8}" width="${w}" height="7.6" rx="1.5" stroke="${r[6]}"/>` +
        `<text x="${tx}" y="${ty + 2.3}" text-anchor="middle" fill="${r[6]}">${r[0]}</text></g>`;
    }
    el.innerHTML = s + '</svg>';
    return [...el.querySelectorAll('.hp-cell')];
  }

  function run(el) {
    const cells = build(el);
    const set = (i, cls) => { cells[i].classList.remove('black', 'white', 'new'); if (cls) cells[i].classList.add(...cls.split(' ')); };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const st of PUZZLE.steps) for (const [x, y, b] of st) set(y * W + x, b ? 'black' : 'white');
      return;
    }
    let k = 0, timer = null, visible = false, last = [];
    const tick = () => {
      timer = null;
      if (!visible) return;
      for (const i of last) cells[i].classList.remove('new');
      if (k < PUZZLE.steps.length) {
        last = PUZZLE.steps[k].map(([x, y, b]) => { const i = y * W + x; set(i, (b ? 'black' : 'white') + ' new'); return i; });
        k++;
        timer = setTimeout(tick, k === PUZZLE.steps.length ? HOLD_MS : STEP_MS);
      } else {
        last = [];
        for (let i = 0; i < cells.length; i++) set(i, '');
        k = 0;
        timer = setTimeout(tick, CLEAR_MS);
      }
    };
    // only animate while the card is on screen
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !timer) timer = setTimeout(tick, STEP_MS);
    }).observe(el);
  }

  for (const el of document.querySelectorAll('[data-preview="heyawake"]')) run(el);
})();
