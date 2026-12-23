// Double Heyawake: the puzzle engine (solver, checker, hints, generator).
// One board carries two room divisions, orange (layer 0) and violet (layer 1), and one
// coloring must satisfy both. The page (assets/double-heyawake.js) loads this file, and also
// starts it as a Web Worker, so making a hard puzzle never freezes the screen.
// The same seed and level give the same puzzle on every device: everything here depends only
// on the seeded random numbers, never on time.
(() => {
  const UNK = -1, WHITE = 0, BLACK = 1;

  // the levels. trials: how many assumptions the puzzle needs, [least, most], always taking the
  // shortest contradiction. most: how many the quick solver may use while numbers are taken away.
  // numbers: at most this many are shown (two: one orange, one violet)
  const LEVELS = {
    easy: { W: 6, H: 6, room: 6, trials: [0, 0], drop: 0.6, alone: 0.4, i: 0 },
    normal: { W: 7, H: 7, room: 7, trials: [1, 6], most: 3, drop: 1, alone: 0.4, i: 1 },
    oni: { W: 7, H: 7, room: 8, trials: [18, 99], most: 99, numbers: 2, drop: 1, alone: 0.4, i: 2 },
  };

  const mulberry32 = (a) => () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const hash = (n) => {
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return (n ^ (n >>> 16)) >>> 0;
  };

  // every way to put black cells in a w x h room so that none touch: bit masks (bit = y * w + x), by count
  const wayCache = {};
  const waysFor = (w, h) => {
    const key = w + 'x' + h;
    if (wayCache[key]) return wayCache[key];
    const out = [];
    const go = (c, mask, n) => {
      if (c === w * h) { (out[n] ||= []).push(mask); return; }
      go(c + 1, mask, n);
      if (c % w && mask & (1 << (c - 1))) return;
      if (c >= w && mask & (1 << (c - w))) return;
      go(c + 1, mask | (1 << c), n + 1);
    };
    go(0, 0, 0);
    return (wayCache[key] = out);
  };

  const engines = {};
  const engineFor = (W, H) => (engines[W + 'x' + H] ||= engine(W, H));
  function engine(W, H) {
    const N = W * H;
    const nbrs = Array.from({ length: N }, (_, i) => {
      const x = i % W, y = (i / W) | 0, out = [];
      if (x > 0) out.push(i - 1);
      if (x < W - 1) out.push(i + 1);
      if (y > 0) out.push(i - W);
      if (y < H - 1) out.push(i + W);
      return out;
    });

    // ---- rooms ----
    const room = (x0, y0, x1, y1, clue = null) => {
      const cells = [];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cells.push(y * W + x);
      return { x0, y0, x1, y1, cells, clue };
    };
    // the runs that must hold a black cell: from the last cell of one room to the first cell of
    // the room after next (a white run there would cross 3 rooms of that color)
    function spansOf(roomOf, layer) {
      const spans = [];
      const line = (cells) => {
        const segs = [];
        cells.forEach((c, k) => {
          if (k && roomOf[c] === roomOf[cells[k - 1]]) segs[segs.length - 1][1] = k;
          else segs.push([k, k]);
        });
        for (let s = 0; s + 2 < segs.length; s++) {
          const run = cells.slice(segs[s][1], segs[s + 2][0] + 1);
          spans.push({ layer, cells: run, rooms: [0, 1, 2].map((d) => roomOf[cells[segs[s + d][0]]]) });
        }
      };
      for (let y = 0; y < H; y++) line(Array.from({ length: W }, (_, x) => y * W + x));
      for (let x = 0; x < W; x++) line(Array.from({ length: H }, (_, y) => y * W + x));
      return spans;
    }
    // a puzzle from its two room lists; rooms: [x0, y0, x1, y1, number or null]
    function puzzle(orange, violet, solution = null) {
      const layers = [orange, violet].map((list, layer) => {
        const rooms = list.map((r) => room(...r)), roomOf = new Int16Array(N).fill(-1);
        rooms.forEach((r, k) => r.cells.forEach((c) => {
          if (roomOf[c] >= 0) throw new Error('rooms overlap');
          roomOf[c] = k;
        }));
        if (roomOf.includes(-1)) throw new Error('rooms do not cover the board');
        return { rooms, roomOf, spans: spansOf(roomOf, layer) };
      });
      return { W, H, N, layers, spans: [...layers[0].spans, ...layers[1].spans], solution };
    }

    // ---- the four basic techniques ----
    // changes st in place; false on a contradiction, whose reason is then in `fail`:
    // { kind: 'touch' | 'room' | 'span' | 'cut', layer, room, cells }
    // `steps` counts the cells decided (the length of the reasoning)
    let fail = null, steps = 0;
    const queue = new Int16Array(N * 2);
    const disc = new Int16Array(N), low = new Int16Array(N), sub = new Int16Array(N), cuts = [];
    let clock = 0, whites = 0;
    function dfs(st, u, p) {
      disc[u] = low[u] = clock++;
      sub[u] = st[u] === WHITE ? 1 : 0;
      let off = 0, kids = 0;
      for (const v of nbrs[u]) {
        if (v === p || st[v] === BLACK) continue;
        if (disc[v] >= 0) { if (disc[v] < low[u]) low[u] = disc[v]; continue; }
        dfs(st, v, u);
        sub[u] += sub[v];
        if (low[v] < low[u]) low[u] = low[v];
        if (low[v] >= disc[u] && sub[v] > 0) { off += sub[v]; kids++; }
      }
      // without u, a group of white cells hangs only on it, and other white cells lie elsewhere
      if (st[u] === UNK && kids && (p < 0 ? kids > 1 : whites - off > 0)) cuts.push(u);
    }
    // layers: which room divisions count (both, or one alone for the "not one alone" test)
    function propagate(pz, st, only = -1) {
      let head = 0, tail = 0;
      fail = null; steps = 0;
      const set = (i, v) => {
        if (st[i] === v) return true;
        if (st[i] !== UNK) return false;
        st[i] = v; steps++;
        if (v === BLACK) queue[tail++] = i;
        return true;
      };
      for (let i = 0; i < N; i++) if (st[i] === BLACK) queue[tail++] = i;
      for (;;) {
        // 1. next to a black cell: white
        while (head < tail) {
          const b = queue[head++];
          for (const d of nbrs[b]) if (!set(d, WHITE)) { fail = { kind: 'touch', cells: [b, d] }; return false; }
        }
        const before = steps;
        // 2. a room's number: every way its black cells can go
        for (let L = 0; L < 2; L++) {
          if (only >= 0 && L !== only) continue;
          const rooms = pz.layers[L].rooms;
          for (let k = 0; k < rooms.length; k++) {
            const r = rooms[k];
            if (r.clue === null) continue;
            const cells = r.cells;
            let b = 0, w = 0, u = 0;
            for (let j = 0; j < cells.length; j++) { const v = st[cells[j]]; if (v === BLACK) b |= 1 << j; else if (v === WHITE) w |= 1 << j; else u |= 1 << j; }
            const ways = waysFor(r.x1 - r.x0 + 1, r.y1 - r.y0 + 1)[r.clue];
            let all = -1, any = 0;
            if (ways) for (const m of ways) if ((m & b) === b && !(m & w)) { all &= m; any |= m; }
            if (all === -1) { fail = { kind: 'room', layer: L, room: k, cells: [] }; return false; }
            if (!u) continue;
            for (let j = 0; j < cells.length; j++) if (u & (1 << j)) {
              if (all & (1 << j)) set(cells[j], BLACK);
              else if (!(any & (1 << j))) set(cells[j], WHITE);
            }
          }
        }
        // 3. a line that would cross 3 rooms: its last undecided cell is black
        for (const sp of pz.spans) {
          if (only >= 0 && sp.layer !== only) continue;
          let u = -1, n = 0, b = false;
          for (const c of sp.cells) { if (st[c] === BLACK) { b = true; break; } if (st[c] === UNK) { u = c; n++; } }
          if (b || n > 1) continue;
          if (!n) { fail = { kind: 'span', layer: sp.layer, cells: sp.cells }; return false; }
          set(u, BLACK);
        }
        if (steps !== before) continue;
        // 4. white cells stay connected: a cell whose blackening would cut them apart is white
        let start = -1; whites = 0;
        for (let i = 0; i < N; i++) if (st[i] === WHITE) { whites++; if (start < 0) start = i; }
        if (whites > 1) {
          disc.fill(-1); clock = 0; cuts.length = 0;
          dfs(st, start, -1);
          if (sub[start] < whites) {
            const cells = []; for (let i = 0; i < N; i++) if (st[i] === WHITE && disc[i] < 0) cells.push(i);
            fail = { kind: 'cut', cells }; return false;
          }
          for (const i of cuts) set(i, WHITE);
        }
        if (steps === before) return true;
      }
    }
    const blank = () => new Int8Array(N).fill(UNK);
    const full = (st) => !st.includes(UNK);

    // ---- one assumption at a time ----
    // Solves with the basic techniques, and where they stop, looks for a cell whose one color
    // leads to a contradiction by those techniques alone. Every step is certain, so a full board
    // here also proves that there is no other answer. Returns { st, trials, len } or null.
    // most: stop once more assumptions than this are needed. fine: always take the shortest
    // contradiction (as a person would look for), to rate the difficulty.
    function solve(pz, { from = null, most = Infinity, fine = false, only = -1 } = {}) {
      const st = from ? Int8Array.from(from) : blank(), t = blank();
      let trials = 0, len = 0, longest = 0;
      if (!propagate(pz, st, only)) return null;
      while (!full(st)) {
        let best = null;
        for (let i = 0; i < N && !(best && !fine); i++) {
          if (st[i] !== UNK) continue;
          for (const v of [BLACK, WHITE]) {
            t.set(st); t[i] = v;
            if (propagate(pz, t, only)) continue;
            if (!best || steps < best.steps) best = { i, to: 1 - v, steps };
            if (!fine) break;
          }
        }
        if (!best || trials >= most) break;
        trials++; len += best.steps; longest = Math.max(longest, best.steps);
        st[best.i] = best.to;
        if (!propagate(pz, st, only)) return null;
      }
      return { st, trials, len, longest };
    }

    // how many cells one color's rooms and numbers settle without the other color
    const decided = (pz, only) => solve(pz, { only }).st.reduce((n, v) => n + (v !== UNK), 0);

    // how many answers, up to `limit` (with the budget used up: -1)
    function count(pz, { only = -1, limit = 2, nodes = 200000, found = null } = {}) {
      let left = nodes, n = 0;
      const go = (st) => {
        if (!propagate(pz, st, only)) return;
        if (left-- <= 0) return;
        // branch where it matters most: in the tightest line without a black cell yet
        let pick = -1, size = 99;
        for (const sp of pz.spans) {
          if (only >= 0 && sp.layer !== only) continue;
          let u = -1, k = 0, b = false;
          for (const c of sp.cells) { if (st[c] === BLACK) { b = true; break; } if (st[c] === UNK) { if (u < 0) u = c; k++; } }
          if (!b && k < size) { size = k; pick = u; }
        }
        if (pick < 0) pick = st.indexOf(UNK);
        if (pick < 0) { if (!breaks(pz, st, only).length) { n++; found?.push(Int8Array.from(st)); } return; }
        for (const v of [BLACK, WHITE]) {
          const t = Int8Array.from(st); t[pick] = v;
          go(t);
          if (n >= limit || left <= 0) return;
        }
      };
      go(blank());
      return n < limit && left <= 0 ? -1 : n;
    }

    // ---- the rules, checked directly (undecided cells count as white) ----
    // [{ rule, cells, layer, room }]
    function breaks(pz, st, only = -1) {
      const out = [], black = (i) => st[i] === BLACK;
      for (let i = 0; i < N; i++) for (const d of nbrs[i]) if (d > i && black(i) && black(d)) out.push({ rule: 1, cells: [i, d] });
      const seen = new Int16Array(N).fill(-1), sizes = [];
      for (let i = 0; i < N; i++) {
        if (black(i) || seen[i] >= 0) continue;
        const g = sizes.length, stack = [i]; seen[i] = g; sizes.push(0);
        while (stack.length) { const c = stack.pop(); sizes[g]++; for (const d of nbrs[c]) if (!black(d) && seen[d] < 0) { seen[d] = g; stack.push(d); } }
      }
      if (sizes.length > 1) {
        const main = sizes.indexOf(Math.max(...sizes));
        out.push({ rule: 2, cells: [...Array(N).keys()].filter((i) => seen[i] >= 0 && seen[i] !== main) });
      }
      pz.layers.forEach((l, layer) => {
        if (only >= 0 && layer !== only) return;
        l.rooms.forEach((r, k) => { if (r.clue !== null && r.cells.filter(black).length !== r.clue) out.push({ rule: 3, layer, room: k, cells: [] }); });
        for (const sp of l.spans) if (!sp.cells.some(black)) out.push({ rule: 4, layer, cells: sp.cells });
      });
      return out;
    }

    // ---- making a puzzle ----
    function generate(rng, level) {
      const rnd = (n) => Math.floor(rng() * n);
      const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      const makeRooms = () => {
        const roomOf = new Int16Array(N).fill(-1), list = [];
        for (let i = 0; i < N; i++) {
          if (roomOf[i] >= 0) continue;
          const x = i % W, y = (i / W) | 0;
          let maxW = 0;
          while (x + maxW < W && maxW < 4 && roomOf[i + maxW] < 0) maxW++;
          const sizes = [];
          for (let w = 1; w <= maxW; w++) for (let h = 1; h <= Math.min(4, H - y); h++) {
            if (w * h > level.room || (w * h === 1 && rng() < 0.7)) continue;
            sizes.push([w, h]); // the cells below are always free: rooms are filled from the top left
          }
          const [w, h] = sizes.length ? sizes[rnd(sizes.length)] : [1, 1];
          for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) roomOf[yy * W + xx] = list.length;
          list.push([x, y, x + w - 1, y + h - 1, null]);
        }
        return list;
      };
      const flip = (list) => list.map(([a, b, c, d]) => [W - 1 - c, H - 1 - d, W - 1 - a, H - 1 - b, null]).sort((p, q) => p[1] - q[1] || p[0] - q[0]);
      for (let tries = 0; tries < 3000; tries++) {
        // 1. two divisions, made apart; the violet one is filled from the bottom right, so the
        //    two do not lean the same way. At most one room may be in both.
        const orange = makeRooms(), violet = flip(makeRooms());
        const least = N * 0.18, most = N * 0.34;
        if ([orange, violet].some((l) => l.length < least || l.length > most)) continue;
        const own = new Set(orange.map(String));
        if (violet.filter((r) => own.has(String(r))).length > 1) continue;
        const pz = puzzle(orange, violet);
        // 2. black cells: one in every run that would cross 3 rooms, then some more
        //    (the rooms have no numbers yet, so the techniques only know rules 1, 2 and 4)
        let nodes = 120;
        const place = (s) => {
          if (nodes-- <= 0 || !propagate(pz, s)) return null;
          const open = pz.spans.filter((sp) => !sp.cells.some((c) => s[c] === BLACK));
          if (!open.length) return s;
          const least = Math.min(...open.map((sp) => sp.cells.filter((c) => s[c] === UNK).length));
          const tight = open.filter((sp) => sp.cells.filter((c) => s[c] === UNK).length === least);
          for (const c of shuffle(tight[rnd(tight.length)].cells.filter((x) => s[x] === UNK))) {
            const t = Int8Array.from(s); t[c] = BLACK;
            const r = place(t);
            if (r) return r;
          }
          return null;
        };
        const st = place(blank());
        if (st) {
          for (const c of shuffle([...Array(N).keys()])) {
            if (st[c] !== UNK) continue;
            const t = Int8Array.from(st); t[c] = rng() < 0.6 ? BLACK : WHITE;
            if (propagate(pz, t)) st.set(t); else st[c] = 1 - t[c];
          }
        }
        if (!st || !full(st) || breaks(pz, st).length) continue;
        // 3. the numbers. An orange number sits in its room's top left cell, a violet one in its
        //    bottom right cell: where both would share a cell, the violet one is left out
        const corner = new Set(pz.layers[0].rooms.map((r) => r.cells[0]));
        const shown = [];
        pz.layers.forEach((l, L) => l.rooms.forEach((r) => {
          if (L === 1 && corner.has(r.cells[r.cells.length - 1])) return;
          r.clue = r.cells.filter((c) => st[c] === BLACK).length;
          shown.push({ r, L });
        }));
        // 4. take numbers away, one by one, while the puzzle can still be solved with the
        //    level's techniques (which also means its answer stays the only one)
        const [lo, hi] = level.trials;
        const solves = () => {
          const s = blank();
          if (!propagate(pz, s)) return false;
          if (full(s)) return true;
          if (!hi) return false;
          const res = solve(pz, { from: s, most: level.most });
          return !!res && full(res.st);
        };
        if (!solves()) continue;
        const left = [shown.filter((o) => o.L === 0).length, shown.filter((o) => o.L === 1).length];
        let dropped = 0;
        for (const { r, L } of shuffle(shown)) {
          if (dropped >= level.drop * shown.length || left[L] <= 1) continue;
          const k = r.clue; r.clue = null;
          if (solves()) { dropped++; left[L]--; } else r.clue = k;
        }
        if (level.numbers && left[0] + left[1] > level.numbers) continue;
        // 5. the difficulty: how many assumptions, always taking the shortest contradiction
        const rate = solve(pz, { fine: true });
        if (!rate || !full(rate.st) || rate.trials < lo || rate.trials > hi) continue;
        // and both colors are needed: looking at one color alone, even with assumptions, must
        // leave most of the board open and many answers possible
        if ([0, 1].some((only) => decided(pz, only) > level.alone * N || count(pz, { only, limit: 20 }) !== 20)) continue;
        pz.solution = st;
        pz.rate = { trials: rate.trials, len: rate.len, longest: rate.longest, tries: tries + 1 };
        return pz;
      }
      return null;
    }

    // ---- hints: the next certain step from the player's board, with its reason ----
    // { kind, cells (to decide), to, why (cells to ring), room: [layer, k] (to outline), layer, trap (cells to flash), k }
    function trapOf(st, i) {
      const seen = new Set([i]), groups = [];
      for (const s0 of nbrs[i]) {
        if (seen.has(s0) || st[s0] === BLACK) continue;
        const g = [s0]; seen.add(s0);
        for (let q = 0; q < g.length; q++) for (const d of nbrs[g[q]]) if (!seen.has(d) && st[d] !== BLACK) { seen.add(d); g.push(d); }
        if (g.some((c) => st[c] === WHITE)) groups.push(g);
      }
      groups.sort((a, b) => b.length - a.length);
      const area = groups.slice(1).flat(), walls = new Set();
      for (const c of area) for (const d of nbrs[c]) if (st[d] === BLACK) walls.add(d);
      return [...area, ...walls, i];
    }
    function findHint(pz, st) {
      const { layers, spans, solution } = pz;
      const H0 = (o) => ({ cells: [], why: [], room: null, layer: -1, trap: [], ...o });
      const wrong = [...Array(N).keys()].filter((i) => st[i] !== UNK && st[i] !== solution[i]);
      if (wrong.length) return H0({ kind: 'wrong', why: wrong });
      if (full(st)) return H0({ kind: 'done' });
      for (let i = 0; i < N; i++) if (st[i] === BLACK) {
        const u = nbrs[i].filter((d) => st[d] === UNK);
        if (u.length) return H0({ kind: 'r1', cells: u, to: WHITE, why: [i] });
      }
      // rooms: first the plain counts, then every way the black cells can go
      for (const deep of [false, true]) {
        for (let L = 0; L < 2; L++) for (let k = 0; k < layers[L].rooms.length; k++) {
          const r = layers[L].rooms[k];
          if (r.clue === null) continue;
          const u = r.cells.filter((c) => st[c] === UNK);
          if (!u.length) continue;
          const need = r.clue - r.cells.filter((c) => st[c] === BLACK).length;
          const at = { room: [L, k], layer: L, k: r.clue };
          if (!deep) {
            if (need === 0) return H0({ kind: r.clue === 0 ? 'zero' : 'full', cells: u, to: WHITE, ...at });
            if (need === u.length) return H0({ kind: 'all', cells: u, to: BLACK, ...at });
            continue;
          }
          let all = -1, any = 0;
          for (const m of waysFor(r.x1 - r.x0 + 1, r.y1 - r.y0 + 1)[r.clue] || []) {
            if (r.cells.every((c, j) => (st[c] === UNK || (st[c] === BLACK) === !!(m & (1 << j))))) { all &= m; any |= m; }
          }
          const b = u.filter((c) => all & (1 << r.cells.indexOf(c))), w = u.filter((c) => !(any & (1 << r.cells.indexOf(c))));
          if (b.length) return H0({ kind: 'waysB', cells: b, to: BLACK, ...at });
          if (w.length) return H0({ kind: 'waysW', cells: w, to: WHITE, ...at });
        }
        if (deep) break;
        for (const sp of spans) {
          if (sp.cells.some((c) => st[c] === BLACK)) continue;
          const u = sp.cells.filter((c) => st[c] === UNK);
          if (u.length === 1) return H0({ kind: 'r4', cells: u, to: BLACK, why: sp.cells.filter((c) => c !== u[0]), layer: sp.layer, rooms: sp.rooms });
        }
      }
      // white cells must stay connected (only these are left for the basic techniques)
      const s = Int8Array.from(st);
      if (propagate(pz, s) && steps) {
        for (let i = 0; i < N; i++) if (st[i] === UNK && s[i] === WHITE) {
          const trap = trapOf(st, i);
          if (trap.length > 1) return H0({ kind: 'r2', cells: [i], to: WHITE, why: [i], trap });
        }
      }
      // one assumption: the color with the shortest way to a contradiction, and what breaks there
      let best = null;
      for (let i = 0; i < N; i++) if (st[i] === UNK) for (const v of [BLACK, WHITE]) {
        const t = Int8Array.from(st); t[i] = v;
        if (!propagate(pz, t) && (!best || steps < best.steps)) best = { i, v, steps, fail };
      }
      if (best) {
        const f = best.fail;
        return H0({ kind: best.v === BLACK ? 'tryB' : 'tryW', cells: [best.i], to: 1 - best.v, why: [best.i], end: f.kind,
          layer: f.layer ?? -1, room: f.kind === 'room' ? [f.layer, f.room] : null });
      }
      const i = st.indexOf(UNK);
      return H0({ kind: 'give', cells: [i], to: solution[i] });
    }

    return { W, H, N, nbrs, puzzle, propagate, solve, count, decided, breaks, generate, findHint, blank, full };
  }

  // a puzzle from a seed number and a level: the same on every device
  const puzzleFor = (id, lv) => {
    const L = LEVELS[lv], E = engineFor(L.W, L.H);
    for (let k = 0; ; k++) {
      const pz = E.generate(mulberry32(hash(id * 3 + L.i + k * 7919 + 0x2d0b1e)), L);
      if (pz) return pz;
    }
  };
  // plain lists, to pass a puzzle between the worker and the page
  const pack = (pz) => ({ W: pz.W, H: pz.H, layers: pz.layers.map((l) => l.rooms.map((r) => [r.x0, r.y0, r.x1, r.y1, r.clue])), solution: Array.from(pz.solution), rate: pz.rate });
  const unpack = (o) => { const pz = engineFor(o.W, o.H).puzzle(o.layers[0], o.layers[1], Int8Array.from(o.solution)); pz.rate = o.rate; return pz; };

  globalThis.DoubleHeyawake = { LEVELS, engineFor, puzzleFor, pack, unpack, UNK, WHITE, BLACK };
  // as a Web Worker: { n, id, level } in, { n, pz } out
  if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) {
    onmessage = (e) => { const { n, id, level } = e.data; postMessage({ n, pz: pack(puzzleFor(id, level)) }); };
  }
})();
