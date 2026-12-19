// Article-list preview: a small 2D Heyawake being solved, drawn like the
// slices view of 4D Heyawake (heyawake4d/js/slices.js). An easy puzzle with
// one solution (five of them, in turn), solved with simple rules only: each step has one visible
// reason (highlighted briefly), and the next step is the one nearest the last.
(() => {
  // Five easy 6x6 puzzles, shown one after another. Each has one solution.
  // rooms: [x0, y0, x1, y1, clue (null: none)]
  // steps, one reason each: [rule, room that is the reason (-1: none), cells that are the reason,
  //   cells decided [x, y, 1 black | 0 white]]. Rules: 0 room with 0, 1 next to a black cell,
  //   2 room count, 3 a white run may not span 3 rooms, 4 the white cells must stay connected,
  //   5 the only ways the room's black cells fit
  const PUZZLES = [
    {
      rooms: [[0,0,0,0,null], [1,0,3,1,null], [4,0,5,0,1], [0,1,0,1,1], [4,1,5,1,null], [0,2,2,2,0], [3,2,3,2,null], [4,2,5,4,null], [0,3,1,5,2], [2,3,2,5,1], [3,3,3,5,2], [4,5,5,5,1]],
      steps: [[0,5,[],[[0,2,0],[1,2,0],[2,2,0]]],[2,3,[],[[0,1,1]]],[1,-1,[[0,1]],[[1,1,0],[0,0,0]]],[4,-1,[],[[1,0,0]]],[3,-1,[[1,1],[1,2]],[[1,3,1]]],[1,-1,[[1,3]],[[2,3,0],[0,3,0],[1,4,0]]],[5,10,[],[[3,3,1],[3,5,1],[3,4,0]]],[1,-1,[[3,3]],[[4,3,0],[3,2,0]]],[1,-1,[[3,5]],[[4,5,0],[2,5,0]]],[2,9,[],[[2,4,1]]],[4,-1,[],[[0,4,0]]],[4,-1,[],[[1,5,0]]],[2,8,[],[[0,5,1]]],[2,11,[],[[5,5,1]]],[1,-1,[[5,5]],[[5,4,0]]],[4,-1,[],[[4,4,0]]],[3,-1,[[2,2],[3,2]],[[4,2,1]]],[1,-1,[[4,2]],[[5,2,0],[4,1,0]]],[4,-1,[],[[5,1,0]]],[3,-1,[[5,1],[5,2]],[[5,0,1]]],[1,-1,[[5,0]],[[4,0,0]]],[3,-1,[[2,2],[2,3]],[[2,1,1]]],[1,-1,[[2,1]],[[3,1,0],[2,0,0]]],[3,-1,[[0,0],[1,0],[2,0],[4,0]],[[3,0,1]]],[4,-1,[],[[5,3,0]]]],
    },
    {
      rooms: [[0,0,2,1,2], [3,0,5,0,null], [3,1,5,1,null], [0,2,2,3,null], [3,2,4,2,null], [5,2,5,2,1], [3,3,4,4,2], [5,3,5,4,null], [0,4,2,4,0], [0,5,0,5,0], [1,5,2,5,1], [3,5,5,5,0]],
      steps: [[0,8,[],[[0,4,0],[1,4,0],[2,4,0]]],[0,9,[],[[0,5,0]]],[3,-1,[[0,4],[0,5]],[[0,3,1]]],[1,-1,[[0,3]],[[1,3,0],[0,2,0]]],[3,-1,[[1,3],[1,4]],[[1,5,1]]],[1,-1,[[1,5]],[[2,5,0]]],[0,11,[],[[3,5,0],[4,5,0],[5,5,0]]],[2,5,[],[[5,2,1]]],[1,-1,[[5,2]],[[4,2,0],[5,3,0],[5,1,0]]],[3,-1,[[2,4],[2,5]],[[2,3,1]]],[1,-1,[[2,3]],[[3,3,0],[2,2,0]]],[5,6,[],[[4,3,1],[3,4,1],[4,4,0]]],[4,-1,[],[[5,4,0]]],[4,-1,[],[[3,2,0]]],[3,-1,[[3,2],[3,3]],[[3,1,1]]],[1,-1,[[3,1]],[[4,1,0],[2,1,0],[3,0,0]]],[3,-1,[[4,1],[4,2]],[[4,0,1]]],[1,-1,[[4,0]],[[5,0,0]]],[4,-1,[],[[2,0,0]]],[4,-1,[],[[1,2,0]]],[3,-1,[[1,2],[1,3],[1,4]],[[1,1,1]]],[1,-1,[[1,1]],[[0,1,0],[1,0,0]]],[2,0,[],[[0,0,1]]]],
    },
    {
      rooms: [[0,0,1,0,0], [2,0,2,0,null], [3,0,3,0,1], [4,0,5,1,null], [0,1,1,2,2], [2,1,3,2,0], [4,2,5,2,1], [0,3,0,3,0], [1,3,1,3,null], [2,3,2,3,null], [3,3,3,3,0], [4,3,5,3,0], [0,4,0,5,null], [1,4,2,5,1], [3,4,5,5,null]],
      steps: [[0,0,[],[[0,0,0],[1,0,0]]],[0,5,[],[[2,1,0],[3,1,0],[2,2,0],[3,2,0]]],[0,10,[],[[3,3,0]]],[0,11,[],[[4,3,0],[5,3,0]]],[3,-1,[[3,3],[4,3]],[[2,3,1]]],[1,-1,[[2,3]],[[1,3,0],[2,4,0]]],[0,7,[],[[0,3,0]]],[3,-1,[[3,2],[3,3]],[[3,4,1]]],[1,-1,[[3,4]],[[4,4,0],[3,5,0]]],[3,-1,[[4,3],[4,4]],[[4,2,1]]],[1,-1,[[4,2]],[[5,2,0],[4,1,0]]],[3,-1,[[5,2],[5,3]],[[5,1,1]]],[1,-1,[[5,1]],[[5,0,0]]],[4,-1,[],[[4,0,0]]],[2,2,[],[[3,0,1]]],[1,-1,[[3,0]],[[2,0,0]]],[3,-1,[[2,1],[3,1],[4,1]],[[1,1,1]]],[1,-1,[[1,1]],[[0,1,0],[1,2,0]]],[2,4,[],[[0,2,1]]],[3,-1,[[1,2],[1,3]],[[1,4,1]]],[1,-1,[[1,4]],[[0,4,0],[1,5,0]]],[2,13,[],[[2,5,0]]],[3,-1,[[1,5],[2,5],[3,5]],[[0,5,1]]],[4,-1,[],[[4,5,0]]],[3,-1,[[5,2],[5,3]],[[5,4,1]]],[1,-1,[[5,4]],[[5,5,0]]]],
    },
    {
      rooms: [[0,0,1,2,1], [2,0,2,2,null], [3,0,3,2,0], [4,0,5,1,null], [4,2,4,2,0], [5,2,5,2,null], [0,3,1,4,2], [2,3,3,4,0], [4,3,5,4,null], [0,5,1,5,null], [2,5,2,5,0], [3,5,3,5,null], [4,5,5,5,1]],
      steps: [[0,2,[],[[3,0,0],[3,1,0],[3,2,0]]],[0,4,[],[[4,2,0]]],[3,-1,[[3,2],[4,2]],[[5,2,1]]],[1,-1,[[5,2]],[[5,3,0],[5,1,0]]],[0,7,[],[[2,3,0],[3,3,0],[2,4,0],[3,4,0]]],[0,10,[],[[2,5,0]]],[3,-1,[[3,2],[3,3],[3,4]],[[3,5,1]]],[1,-1,[[3,5]],[[4,5,0]]],[2,12,[],[[5,5,1]]],[1,-1,[[5,5]],[[5,4,0]]],[4,-1,[],[[4,4,0]]],[3,-1,[[4,2],[4,4],[4,5]],[[4,3,1]]],[3,-1,[[3,2],[4,2]],[[2,2,1]]],[1,-1,[[2,2]],[[1,2,0],[2,1,0]]],[3,-1,[[2,1],[3,1]],[[1,1,1]]],[1,-1,[[1,1]],[[0,1,0],[1,0,0]]],[2,0,[],[[0,0,0],[0,2,0]]],[3,-1,[[1,0],[3,0]],[[2,0,1]]],[3,-1,[[2,1],[3,1]],[[4,1,1]]],[1,-1,[[4,1]],[[4,0,0]]],[4,-1,[],[[5,0,0]]],[3,-1,[[2,4],[3,4],[4,4]],[[1,4,1]]],[1,-1,[[1,4]],[[0,4,0],[1,5,0],[1,3,0]]],[2,6,[],[[0,3,1]]],[4,-1,[],[[0,5,0]]]],
    },
    {
      rooms: [[0,0,2,0,null], [3,0,3,0,0], [4,0,4,0,null], [5,0,5,1,0], [0,1,2,1,1], [3,1,4,1,0], [0,2,1,3,null], [2,2,4,2,null], [5,2,5,3,0], [2,3,3,5,null], [4,3,4,4,null], [0,4,1,5,1], [5,4,5,5,1], [4,5,4,5,0]],
      steps: [[0,1,[],[[3,0,0]]],[0,5,[],[[3,1,0],[4,1,0]]],[0,3,[],[[5,0,0],[5,1,0]]],[0,8,[],[[5,2,0],[5,3,0]]],[3,-1,[[5,1],[5,2],[5,3]],[[5,4,1]]],[1,-1,[[5,4]],[[4,4,0],[5,5,0]]],[0,13,[],[[4,5,0]]],[3,-1,[[4,5],[5,5]],[[3,5,1]]],[1,-1,[[3,5]],[[2,5,0],[3,4,0]]],[3,-1,[[3,0],[3,1]],[[3,2,1]]],[1,-1,[[3,2]],[[4,2,0],[2,2,0],[3,3,0]]],[3,-1,[[3,3],[5,3]],[[4,3,1]]],[3,-1,[[3,0],[5,0]],[[4,0,1]]],[3,-1,[[3,1],[4,1],[5,1]],[[2,1,1]]],[1,-1,[[2,1]],[[1,1,0],[2,0,0]]],[4,-1,[],[[1,0,0]]],[2,4,[],[[0,1,0]]],[3,-1,[[1,0],[1,1]],[[1,2,1]]],[1,-1,[[1,2]],[[0,2,0],[1,3,0]]],[4,-1,[],[[0,3,0]]],[3,-1,[[0,1],[0,2],[0,3]],[[0,4,1]]],[1,-1,[[0,4]],[[1,4,0],[0,5,0]]],[2,11,[],[[1,5,0]]],[3,-1,[[1,4],[3,4],[4,4]],[[2,4,1]]],[1,-1,[[2,4]],[[2,3,0]]],[3,-1,[[0,1],[0,2]],[[0,0,1]]]],
    }
  ];

  // whole numbers: cells 40 apart, so a 6 x 6 board is exactly 256 x 256, drawn at 1 px per unit
  // (the same proportions as the game's slices view)
  const D = 40, PAD = 20, CR = 9, RPAD = 12, M = 8;
  const W = 6, H = 6;
  const NS = 'http://www.w3.org/2000/svg';
  const WHY_MS = 450, TRAP_MS = 1600, STEP_MS = 650, HOLD_MS = 2800, FADE_MS = 400; // reason shown, then the cells

  function build(el, PUZZLE) {
    const PW = (W - 1) * D + 2 * PAD, PH = (H - 1) * D + 2 * PAD;
    const cx = (x) => M + PAD + x * D, cy = (y) => M + PAD + y * D;
    const roomAt = [];
    PUZZLE.rooms.forEach((r, k) => {
      for (let y = r[1]; y <= r[3]; y++) for (let x = r[0]; x <= r[2]; x++) roomAt[y * W + x] = k;
    });
    let s = `<svg xmlns="${NS}" viewBox="0 0 ${PW + 2 * M} ${PH + 2 * M}" aria-hidden="true">`;
    s += `<rect class="hp-panel" x="${M}" y="${M}" width="${PW}" height="${PH}" rx="6"/>`;
    for (const r of PUZZLE.rooms) {
      const x0 = cx(r[0]) - RPAD, y0 = cy(r[1]) - RPAD, x1 = cx(r[2]) + RPAD, y1 = cy(r[3]) + RPAD;
      s += `<rect class="hp-room" x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="7"/>`;
    }
    // edges: thick in the room's color inside a room, thin dashed gray between rooms
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        if (x + dx >= W || y + dy >= H) continue;
        const a = roomAt[y * W + x], b = roomAt[(y + dy) * W + x + dx];
        const same = a === b;
        s += `<line class="${same ? 'hp-edge' : 'hp-edge-x'}" x1="${cx(x)}" y1="${cy(y)}" x2="${cx(x + dx)}" y2="${cy(y + dy)}"/>`;
      }
    }
    s += '<g class="hp-trap"></g>'; // the area a black cell would cut off (drawn when needed)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const r = PUZZLE.rooms[roomAt[y * W + x]];
      const clue = r[4] !== null && r[0] === x && r[1] === y ? r[4] : null;
      s += `<g class="hp-cell" data-i="${y * W + x}"><circle class="hp-halo" cx="${cx(x)}" cy="${cy(y)}" r="${CR + 5}"/>` +
        `<circle class="hp-why" cx="${cx(x)}" cy="${cy(y)}" r="${CR + 3}"/>` +
        `<circle class="hp-disc" cx="${cx(x)}" cy="${cy(y)}" r="${CR}"/>` +
        (clue !== null ? `<text class="hp-clue" x="${cx(x)}" y="${cy(y) + 5}" text-anchor="middle">${clue}</text>` : '') + '</g>';
    }
    el.innerHTML = s + '</svg>';
    // one shape for a group of cells, with rounded outer corners: a rounded square
    // per cell, joined to its neighbors by plain rectangles
    const trapLayer = el.querySelector('.hp-trap');
    const drawTrap = (ids) => {
      const set = new Set(ids), h = D / 2 - 4, R = 8;
      const at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && set.has(y * W + x);
      let t = '';
      for (const i of ids) {
        const x = i % W, y = (i / W) | 0, X = cx(x), Y = cy(y);
        t += `<rect x="${X - h}" y="${Y - h}" width="${2 * h}" height="${2 * h}" rx="${R}"/>`;
        if (at(x + 1, y)) t += `<rect x="${X}" y="${Y - h}" width="${D}" height="${2 * h}"/>`;
        if (at(x, y + 1)) t += `<rect x="${X - h}" y="${Y}" width="${2 * h}" height="${D}"/>`;
        if (at(x + 1, y) && at(x, y + 1) && at(x + 1, y + 1)) t += `<rect x="${X}" y="${Y}" width="${D}" height="${D}"/>`;
      }
      trapLayer.innerHTML = t;
      trapLayer.classList.toggle('on', ids.length > 0);
    };
    return [[...el.querySelectorAll('.hp-cell')], [...el.querySelectorAll('.hp-room')], drawTrap];
  }

  function run(el) {
    let p = 0, cells, rooms, drawTrap;
    const show = () => { [cells, rooms, drawTrap] = build(el, PUZZLES[p]); };
    show();
    const set = (i, cls) => { cells[i].classList.remove('black', 'white', 'new'); if (cls) cells[i].classList.add(...cls.split(' ')); };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const st of PUZZLES[0].steps) for (const [x, y, b] of st[3]) set(y * W + x, b ? 'black' : 'white');
      return;
    }
    let why = [];
    // the cells a black cell at i would wall off: every group of non-black cells
    // around i that holds a white cell, except the biggest one
    const isBlack = (j) => cells[j].classList.contains('black');
    const cutOff = (i) => {
      const seen = new Set([i]), groups = [];
      const x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, s = ny * W + nx;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen.has(s) || isBlack(s)) continue;
        const g = [s]; seen.add(s);
        for (let q = 0; q < g.length; q++) {
          const c = g[q], cx = c % W, cy = (c / W) | 0;
          for (const [ex, ey] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const mx = cx + ex, my = cy + ey, d = my * W + mx;
            if (mx < 0 || my < 0 || mx >= W || my >= H || seen.has(d) || isBlack(d)) continue;
            seen.add(d); g.push(d);
          }
        }
        if (g.some((c) => cells[c].classList.contains('white'))) groups.push(g);
      }
      groups.sort((a, b) => b.length - a.length);
      return groups.slice(1).flat();
    };
    const clearWhy = () => { for (const e of why) e.classList.remove('why'); why = []; };

    // ---- a fixed timeline, read off the clock ----
    // Every puzzle runs: fade in and pause, then per step its reason and then its
    // cells, then a hold and a fade out. The whole loop has a fixed length, so
    // the current time says where it is: a reload picks up the same spot.
    const whyMs = (st) => st[0] === 4 ? TRAP_MS : st[1] >= 0 || st[2].length ? WHY_MS : 0;
    const plan = PUZZLES.map((P) => {
      const ev = [{ t: 0, kind: 'in' }];
      let t = FADE_MS + STEP_MS;
      P.steps.forEach((st, k) => {
        ev.push({ t, kind: 'why', k });
        t += whyMs(st);
        ev.push({ t, kind: 'cells', k });
        t += k === P.steps.length - 1 ? HOLD_MS : STEP_MS;
      });
      ev.push({ t, kind: 'out' });
      return { ev, len: t + FADE_MS };
    });
    const LOOP = plan.reduce((a, q) => a + q.len, 0);

    let start = 0, e = 0, timer = null, visible = false, last = []; // start: when puzzle p began (ms since 1970)
    const showReason = (k) => {
      const [rule, room, cause, decided] = PUZZLES[p].steps[k];
      if (room >= 0) why.push(rooms[room]);
      for (const [x, y] of cause) why.push(cells[y * W + x]);
      if (rule === 4) {
        // "the white cells must stay connected": ring the cell, and flash the area a
        // black cell there would have cut off, together with its wall of black cells
        const [x, y] = decided[0], i = y * W + x;
        why.push(cells[i]);
        const area = cutOff(i), wall = new Set([i]);
        for (const j of area) {
          const jx = j % W, jy = (j / W) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = jx + dx, ny = jy + dy;
            if (nx >= 0 && ny >= 0 && nx < W && ny < H && isBlack(ny * W + nx)) wall.add(ny * W + nx);
          }
        }
        drawTrap([...area, ...wall]);
      }
      for (const x of why) x.classList.add('why');
    };
    const decide = (k, fresh) => PUZZLES[p].steps[k][3].map(([x, y, b]) => {
      const i = y * W + x; set(i, (b ? 'black' : 'white') + (fresh ? ' new' : '')); return i;
    });
    const fire = (ev) => {
      for (const i of last) cells[i].classList.remove('new');
      clearWhy(); drawTrap([]);
      if (ev.kind === 'in') el.style.opacity = '1';
      if (ev.kind === 'why') showReason(ev.k);
      if (ev.kind === 'cells') last = decide(ev.k, true);
      if (ev.kind === 'out') el.style.opacity = '0';
    };
    const next = () => {
      timer = null;
      if (!visible) return;
      const q = plan[p];
      // far behind the clock (the tab was in the background, so timers were held back):
      // jump straight there instead of playing the missed steps quickly to catch up
      const due = e < q.ev.length ? start + q.ev[e].t : start + q.len;
      if (Date.now() - due > 1000) return seek();
      if (e < q.ev.length) {
        timer = setTimeout(() => { fire(q.ev[e++]); next(); }, Math.max(0, start + q.ev[e].t - Date.now()));
      } else {
        // this puzzle is over: on to the next one
        timer = setTimeout(() => {
          start += q.len; p = (p + 1) % PUZZLES.length; e = 0;
          show(); last = []; why = [];
          next();
        }, Math.max(0, start + q.len - Date.now()));
      }
    };
    // jump to where the clock says, with no animation on the way
    const seek = () => {
      const now = Date.now();
      let u = now % LOOP;
      p = 0;
      while (u >= plan[p].len) { u -= plan[p].len; p++; }
      start = now - u;
      show(); last = []; why = [];
      const q = plan[p];
      e = 0;
      while (e < q.ev.length && q.ev[e].t <= u) {
        if (q.ev[e].kind === 'cells') decide(q.ev[e].k, false);
        e++;
      }
      // the event we are in the middle of: a reason still showing, or the fade out
      const cur = q.ev[e - 1];
      el.style.transition = 'none';
      el.style.opacity = cur && cur.kind === 'out' ? '0' : '1';
      void el.offsetWidth; // apply that before the transition comes back
      el.style.transition = `opacity ${FADE_MS}ms`;
      if (cur && cur.kind === 'why') showReason(cur.k);
      next();
    };
    let onScreen = false;
    const update = () => {
      visible = onScreen && !document.hidden;
      clearTimeout(timer); timer = null;
      if (visible) seek();
    };
    new IntersectionObserver(([en]) => { onScreen = en.isIntersecting; update(); }).observe(el);
    // a background tab pauses; coming back picks up where the clock is now
    document.addEventListener('visibilitychange', update);
  }

  for (const el of document.querySelectorAll('[data-preview="heyawake"]')) run(el);
})();
