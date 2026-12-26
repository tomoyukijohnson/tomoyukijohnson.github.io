// A playable 2D Heyawake, drawn like the home page preview: the small game in the Heyawake
// article, and the full game on heyawake/ (levels, seeds, compete mode).
// Every puzzle is generated here in the browser, from a seed:
//   1. split the board into rectangular rooms,
//   2. place black cells (never touching, white cells all connected, no white run across 3 rooms),
//   3. give the rooms their numbers, then drop numbers while the puzzle can still be solved by
//      sure deductions (simple rules; on the normal level also a few short assumptions). Solving
//      by sure deductions only means the solution is also the only one.
// The same seed and level give the same puzzle on every device.
// Put <div data-heyawake2d></div> in a page (data-heyawake2d="page" for the full game),
// with assets/heyawake2d.css.
(() => {
  const UNK = -1, WHITE = 0, BLACK = 1;
  const D = 40, PAD = 20, CR = 13, RPAD = 15, M = 8; // whole numbers: a 6 x 6 board is 256 x 256
  const NS = 'http://www.w3.org/2000/svg';

  // the levels: board size, how many numbers may go, and whether solving may take assumptions
  const LEVELS = {
    easy: { W: 6, H: 6, drop: 1 / 3, trial: false, i: 0 },
    // it takes 1 to `most` assumptions, and each contradiction shows within `deep` cells
    normal: { W: 7, H: 7, drop: 1, trial: true, most: 6, deep: 12, i: 2 },
    // 鬼: as many numbers removed as the answer allows, bigger rooms, and it cannot be solved
    // with one assumption at a time: somewhere it needs an assumption inside an assumption
    oni: { W: 8, H: 8, oni: true, room: 9, i: 3 },
  };
  // a small seeded random number generator, so a seed always makes the same puzzle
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

  const engines = {};
  const engineFor = (W, H) => (engines[W + 'x' + H] ||= engine(W, H));
  function engine(W, H) {
  const N = W * H;
  let rng = Math.random;

  const nbrs = Array.from({ length: N }, (_, i) => {
    const x = i % W, y = (i / W) | 0, out = [];
    if (x > 0) out.push(i - 1);
    if (x < W - 1) out.push(i + 1);
    if (y > 0) out.push(i - W);
    if (y < H - 1) out.push(i + W);
    return out;
  });
  const rnd = (n) => Math.floor(rng() * n);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---- rooms: rectangles, filled from the top left ----
  function makeRooms(maxArea = 6) {
    const roomOf = new Int16Array(N).fill(-1), rooms = [];
    for (let i = 0; i < N; i++) {
      if (roomOf[i] >= 0) continue;
      const x = i % W, y = (i / W) | 0;
      // the widest it can go, then a random size (mostly small rooms)
      let maxW = 0;
      while (x + maxW < W && roomOf[y * W + x + maxW] < 0 && maxW < 4) maxW++;
      const sizes = [];
      for (let w = 1; w <= maxW; w++) for (let h = 1; h <= Math.min(4, H - y); h++) {
        let free = true;
        for (let yy = y; yy < y + h && free; yy++) for (let xx = x; xx < x + w; xx++) if (roomOf[yy * W + xx] >= 0) { free = false; break; }
        if (!free || w * h > maxArea || (w * h === 1 && rng() < 0.6)) continue;
        sizes.push([w, h]);
      }
      const [w, h] = sizes.length ? sizes[rnd(sizes.length)] : [1, 1];
      const cells = [];
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { roomOf[yy * W + xx] = rooms.length; cells.push(yy * W + xx); }
      rooms.push({ x0: x, y0: y, x1: x + w - 1, y1: y + h - 1, cells, clue: null });
    }
    return { rooms, roomOf };
  }

  // the runs that must hold a black cell: in a row or column, from the last cell of one room
  // to the first cell of the room after next (a white run there would cross 3 rooms)
  function makeSpans(roomOf) {
    const spans = [];
    const line = (cells) => {
      const segs = []; // [first, last] index into cells, one per room crossed
      cells.forEach((c, k) => {
        if (k && roomOf[c] === roomOf[cells[k - 1]]) segs[segs.length - 1][1] = k;
        else segs.push([k, k]);
      });
      for (let s = 0; s + 2 < segs.length; s++) spans.push(cells.slice(segs[s][1], segs[s + 2][0] + 1));
    };
    for (let y = 0; y < H; y++) line(Array.from({ length: W }, (_, x) => y * W + x));
    for (let x = 0; x < W; x++) line(Array.from({ length: H }, (_, y) => y * W + x));
    return spans;
  }

  // are all white cells connected, walking through cells that are not black?
  function whitesConnected(st, extraBlack = -1) {
    let start = -1, whites = 0;
    for (let i = 0; i < N; i++) if (st[i] === WHITE && i !== extraBlack) { whites++; if (start < 0) start = i; }
    if (whites <= 1) return true;
    const seen = new Uint8Array(N), stack = [start];
    seen[start] = 1;
    let found = 0;
    while (stack.length) {
      const c = stack.pop();
      if (st[c] === WHITE) found++;
      for (const d of nbrs[c]) if (!seen[d] && st[d] !== BLACK && d !== extraBlack) { seen[d] = 1; stack.push(d); }
    }
    return found === whites;
  }

  // the undecided cells whose blackening would wall white cells apart (cut vertices of the
  // not-black cells, found in one pass instead of one search per cell)
  const disc = new Int16Array(N), low = new Int16Array(N), sub = new Int16Array(N);
  function cutCells(st) {
    let start = -1, whites = 0;
    for (let i = 0; i < N; i++) if (st[i] === WHITE) { whites++; if (start < 0) start = i; }
    if (whites <= 1) return [];
    disc.fill(-1);
    let t = 0;
    const out = [];
    const dfs = (u, p) => {
      disc[u] = low[u] = t++;
      sub[u] = st[u] === WHITE ? 1 : 0;
      let cutsOff = 0, kidsWith = 0;
      for (const v of nbrs[u]) {
        if (st[v] === BLACK || v === p) continue;
        if (disc[v] >= 0) { if (disc[v] < low[u]) low[u] = disc[v]; continue; }
        dfs(v, u);
        sub[u] += sub[v];
        if (low[v] < low[u]) low[u] = low[v];
        if (low[v] >= disc[u] && sub[v] > 0) { cutsOff += sub[v]; kidsWith++; }
      }
      if (st[u] !== UNK || !kidsWith) return;
      // without u, a group of white cells hangs only on it, and other white cells lie elsewhere
      if (p < 0 ? kidsWith > 1 : whites - cutsOff > 0) out.push(u);
    };
    dfs(start, -1);
    return out;
  }

  // ---- the solver: simple rules only, each one a sure deduction ----
  // returns { st, steps } with st fully decided when solved, or null on a contradiction
  function solve(pz, trial = false, from = null) {
    const res = propagate(pz, from ? Int8Array.from(from) : new Int8Array(N).fill(UNK));
    if (!res || !trial) return res;
    // one assumption at a time: a cell whose color leads to a contradiction has the other color
    let st = res.st;
    for (let more = true; more && st.some((v) => v === UNK);) {
      more = false;
      for (let i = 0; i < N && !more; i++) {
        if (st[i] !== UNK) continue;
        for (const [v, other] of [[BLACK, WHITE], [WHITE, BLACK]]) {
          const t = Int8Array.from(st); t[i] = v;
          if (propagate(pz, t)) continue;
          const u = Int8Array.from(st); u[i] = other;
          const r = propagate(pz, u);
          if (!r) return null;
          st = r.st; more = true; break;
        }
      }
    }
    if (st.every((v) => v !== UNK) && check(pz, st).length) return null;
    return { st };
  }
  // the normal level: solved with a few short assumptions? Always takes the one whose
  // contradiction shows soonest, as a player would; null when it needs more than level.most
  function fewTrials(pz, from, level) {
    let st = from;
    for (let used = 0; st.some((v) => v === UNK); used++) {
      if (used >= level.most) return null;
      let best = -1, to = 0, len = level.deep + 1;
      for (let i = 0; i < N; i++) if (st[i] === UNK) for (const v of [BLACK, WHITE]) {
        const t = Int8Array.from(st); t[i] = v;
        if (propagate(pz, t)) continue;
        let d = 0;
        for (let c = 0; c < N; c++) if (t[c] !== st[c]) d++;
        if (d < len) { len = d; best = i; to = v === BLACK ? WHITE : BLACK; }
      }
      if (best < 0) return null;
      const u = Int8Array.from(st); u[best] = to;
      const r = propagate(pz, u);
      if (!r) return null;
      st = r.st;
    }
    return { st };
  }
  // how many answers (up to 2): the simple rules, then try both colors of an undecided cell
  function count(pz, st, budget) {
    const res = propagate(pz, st);
    if (!res) return 0;
    if (--budget.n < 0) return 2; // too much work: treat as not unique
    const i = res.st.indexOf(UNK);
    if (i < 0) return 1;
    let found = 0;
    for (const v of [BLACK, WHITE]) {
      const t = Int8Array.from(res.st); t[i] = v;
      found += count(pz, t, budget);
      if (found > 1) return 2;
    }
    return found;
  }
  const unique = (pz) => count(pz, new Int8Array(N).fill(UNK), { n: 400 }) === 1;
  // the simple rules, from the board st (changed in place); null on a contradiction, whose
  // kind is then in `fail`: { end: 'touch' | 'room' | 'span' | 'cut', room }
  let fail = null;
  const no = (end, room = -1) => { fail = { end, room }; return null; };
  function propagate(pz, st) {
    const { rooms, roomOf, spans } = pz;
    let steps = 0;
    const set = (i, v) => { if (st[i] === v) return true; if (st[i] !== UNK) return false; st[i] = v; steps++; return true; };
    for (let round = 0; round < 200; round++) {
      const before = steps;
      // black cells: neighbors are white
      for (let i = 0; i < N; i++) if (st[i] === BLACK) for (const d of nbrs[i]) if (!set(d, WHITE)) return no('touch');
      // numbered rooms: count, and every way the remaining black cells can go
      for (let k = 0; k < rooms.length; k++) {
        const r = rooms[k];
        if (r.clue === null) continue;
        const unk = r.cells.filter((c) => st[c] === UNK);
        const need = r.clue - r.cells.filter((c) => st[c] === BLACK).length;
        if (need < 0 || need > unk.length) return no('room', k);
        if (!unk.length) continue;
        const always = unk.map(() => true), never = unk.map(() => true);
        let ways = 0;
        const pick = (from, left, chosen) => {
          if (left === 0) {
            ways++;
            unk.forEach((c, j) => { if (chosen.includes(c)) never[j] = false; else always[j] = false; });
            return;
          }
          for (let j = from; j <= unk.length - left; j++) {
            const c = unk[j];
            if (chosen.some((o) => nbrs[c].includes(o))) continue;
            chosen.push(c); pick(j + 1, left - 1, chosen); chosen.pop();
          }
        };
        pick(0, need, []);
        if (!ways) return no('room', k);
        for (let j = 0; j < unk.length; j++) {
          if (always[j] && !set(unk[j], BLACK)) return no('room', k);
          if (never[j] && !set(unk[j], WHITE)) return no('room', k);
        }
      }
      // a run that would cross 3 rooms needs a black cell: the last undecided one in it
      for (const sp of spans) {
        if (sp.some((c) => st[c] === BLACK)) continue;
        const unk = sp.filter((c) => st[c] === UNK);
        if (!unk.length) return no('span');
        if (unk.length === 1 && !set(unk[0], BLACK)) return no('span');
      }
      // white cells stay connected: a cell whose blackening would cut some white cell off is white
      if (!whitesConnected(st)) return no('cut');
      if (steps === before) {
        for (const i of cutCells(st)) set(i, WHITE);
      }
      if (steps === before) break;
    }
    // a final check of the whole board, when it is fully decided
    const broken = st.every((v) => v !== UNK) && check(pz, st)[0];
    if (broken) return no(['', 'touch', 'cut', 'room', 'span'][broken.rule], broken.room);
    return { st, steps };
  }

  // rule breaks on a board: [{ rule, cells }] (undecided cells count as white)
  function check(pz, st) {
    const { rooms, roomOf, spans } = pz, out = [];
    const black = (i) => st[i] === BLACK;
    for (let i = 0; i < N; i++) for (const d of nbrs[i]) if (d > i && black(i) && black(d)) out.push({ rule: 1, cells: [i, d] });
    // white groups
    const seen = new Int8Array(N).fill(-1);
    let groups = 0;
    for (let i = 0; i < N; i++) {
      if (black(i) || seen[i] >= 0) continue;
      const stack = [i]; seen[i] = groups;
      while (stack.length) { const c = stack.pop(); for (const d of nbrs[c]) if (!black(d) && seen[d] < 0) { seen[d] = groups; stack.push(d); } }
      groups++;
    }
    if (groups > 1) {
      const sizes = Array(groups).fill(0);
      for (let i = 0; i < N; i++) if (seen[i] >= 0) sizes[seen[i]]++;
      const main = sizes.indexOf(Math.max(...sizes));
      out.push({ rule: 2, cells: [...Array(N).keys()].filter((i) => seen[i] >= 0 && seen[i] !== main) });
    }
    rooms.forEach((r, k) => {
      if (r.clue !== null && r.cells.filter(black).length !== r.clue) out.push({ rule: 3, cells: [], room: k });
    });
    for (const sp of spans) if (!sp.some(black)) out.push({ rule: 4, cells: sp });
    return out;
  }

  // ---- a new easy puzzle ----
  function generate(random, level) {
    rng = random;
    for (let tries = 0; tries < 400; tries++) {
      const { rooms, roomOf } = makeRooms(level.room);
      if (rooms.length < Math.ceil(N * 0.25) || rooms.length > Math.floor(N * 0.42)) continue;
      const spans = makeSpans(roomOf);
      // black cells: first one in every run that would cross 3 rooms, then some more at random,
      // never touching and never cutting the white cells apart (a few tries for these rooms)
      const canBlack = (st, c) => {
        if (st[c] === BLACK || nbrs[c].some((d) => st[d] === BLACK)) return false;
        st[c] = BLACK; const good = whitesConnected(st); st[c] = WHITE; return good;
      };
      let st = null;
      for (let a = 0; a < 30 && !st; a++) {
        const s = new Int8Array(N).fill(WHITE);
        let ok = true;
        for (const sp of shuffle([...spans])) {
          if (sp.some((c) => s[c] === BLACK)) continue;
          const c = shuffle([...sp]).find((c) => canBlack(s, c));
          if (c === undefined) { ok = false; break; }
          s[c] = BLACK;
        }
        if (!ok) continue;
        for (const c of shuffle([...Array(N).keys()])) if (rng() < 0.45 && canBlack(s, c)) s[c] = BLACK;
        st = s;
      }
      if (!st) continue;
      const pz = { rooms, roomOf, spans };
      rooms.forEach((r) => { r.clue = r.cells.filter((c) => st[c] === BLACK).length; });
      if (check(pz, st).length) continue;
      if (level.oni) {
        // the answer must be the only one; then drop every number it can do without, and keep
        // the puzzle only if one assumption at a time is not enough
        if (!unique(pz)) continue;
        for (const r of shuffle([...rooms])) { const k = r.clue; r.clue = null; if (!unique(pz)) r.clue = k; }
        const one = solve(pz, true);
        if (one && one.st.every((v) => v !== UNK)) continue;
        return { ...pz, W, H, N, solution: st };
      }
      const first = solve(pz);
      if (!first || first.st.some((v, i) => v !== st[i])) continue;
      // drop numbers (up to the level's share), only where the puzzle stays solvable
      let dropped = 0;
      for (const r of shuffle([...rooms])) {
        if (dropped >= Math.floor(rooms.length * level.drop)) break;
        const k = r.clue; r.clue = null;
        let res = solve(pz); // the simple rules first: much faster
        if (level.trial && res && res.st.some((v) => v === UNK)) res = fewTrials(pz, res.st, level);
        if (res && res.st.every((v, i) => v === st[i])) dropped++;
        else r.clue = k;
      }
      // the normal level needs at least one assumption
      if (level.trial && solve(pz).st.every((v) => v !== UNK)) continue;
      return { ...pz, W, H, N, solution: st };
    }
    return null;
  }

  // ---- hints: the next sure step from the player's board, with its reason ----
  // { kind, cells (to decide), to (BLACK / WHITE), why (cells to ring), room (to outline), trap (cells to flash), k }
  // the area a black cell at i would wall off, with its black walls and i itself (as on the home page)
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
    const { rooms, spans, solution } = pz;
    const wrong = [...Array(N).keys()].filter((i) => st[i] !== UNK && st[i] !== solution[i]);
    if (wrong.length) return { kind: 'wrong', cells: [], why: wrong, room: -1, trap: [] };
    if (st.every((v) => v !== UNK)) return { kind: 'done', cells: [], why: [], room: -1, trap: [] };
    const H0 = (o) => ({ cells: [], why: [], room: -1, trap: [], ...o });
    // 1. next to a black cell
    for (let i = 0; i < N; i++) if (st[i] === BLACK) {
      const u = nbrs[i].filter((d) => st[d] === UNK);
      if (u.length) return H0({ kind: 'r1', cells: u, to: WHITE, why: [i] });
    }
    // 2. a room that has its number already, or needs all its free cells
    for (let k = 0; k < rooms.length; k++) {
      const r = rooms[k]; if (r.clue === null) continue;
      const unk = r.cells.filter((c) => st[c] === UNK); if (!unk.length) continue;
      const need = r.clue - r.cells.filter((c) => st[c] === BLACK).length;
      if (need === 0) return H0({ kind: r.clue === 0 ? 'zero' : 'full', cells: unk, to: WHITE, room: k, k: r.clue });
      if (need === unk.length && unk.every((c) => !unk.some((o) => nbrs[c].includes(o)))) return H0({ kind: 'all', cells: unk, to: BLACK, room: k, k: r.clue });
    }
    // 3. a white run that would cross 3 rooms
    for (const sp of spans) {
      if (sp.some((c) => st[c] === BLACK)) continue;
      const unk = sp.filter((c) => st[c] === UNK);
      if (unk.length === 1) return H0({ kind: 'r4', cells: unk, to: BLACK, why: sp.filter((c) => c !== unk[0]) });
    }
    // 4. every way the room's black cells can go
    for (let k = 0; k < rooms.length; k++) {
      const r = rooms[k]; if (r.clue === null) continue;
      const unk = r.cells.filter((c) => st[c] === UNK); if (!unk.length) continue;
      const need = r.clue - r.cells.filter((c) => st[c] === BLACK).length;
      const always = unk.map(() => true), never = unk.map(() => true);
      const pick = (j0, left, chosen) => {
        if (left === 0) { unk.forEach((c, j) => { if (chosen.includes(c)) never[j] = false; else always[j] = false; }); return; }
        for (let j = j0; j <= unk.length - left; j++) {
          const c = unk[j];
          if (chosen.some((o) => nbrs[c].includes(o)) || nbrs[c].some((d) => st[d] === BLACK)) continue;
          chosen.push(c); pick(j + 1, left - 1, chosen); chosen.pop();
        }
      };
      pick(0, need, []);
      const b = unk.filter((c, j) => always[j]), w = unk.filter((c, j) => never[j]);
      if (b.length) return H0({ kind: 'waysB', cells: b, to: BLACK, room: k, k: r.clue });
      if (w.length) return H0({ kind: 'waysW', cells: w, to: WHITE, room: k, k: r.clue });
    }
    // 5. a black cell here would wall white cells off
    for (let i = 0; i < N; i++) if (st[i] === UNK && !whitesConnected(st, i)) return H0({ kind: 'r2', cells: [i], to: WHITE, why: [i], trap: trapOf(st, i) });
    // 6. one assumption: a color that leads to a contradiction
    for (let i = 0; i < N; i++) if (st[i] === UNK) {
      for (const v of [BLACK, WHITE]) {
        const t = Int8Array.from(st); t[i] = v;
        if (!propagate(pz, t)) return H0({ kind: v === BLACK ? 'tryB' : 'tryW', cells: [i], to: v === BLACK ? WHITE : BLACK, why: [i], ...fail });
      }
    }
    // 7. an assumption inside an assumption (the 鬼 level): a color where even one more
    // assumption at a time ends in a contradiction
    for (let i = 0; i < N; i++) if (st[i] === UNK) {
      for (const v of [BLACK, WHITE]) {
        const t = Int8Array.from(st); t[i] = v;
        if (!solve(pz, true, t)) return H0({ kind: v === BLACK ? 'try2B' : 'try2W', cells: [i], to: v === BLACK ? WHITE : BLACK, why: [i] });
      }
    }
    // nothing left: give one cell of the answer
    const i = st.findIndex((v) => v === UNK);
    return H0({ kind: 'give', cells: [i], to: solution[i] });
  }

  return { W, H, N, nbrs, generate, solve, check, findHint };
  }

  // a puzzle from a seed number and a level: the same on every device
  const puzzleFor = (id, lv) => {
    const L = LEVELS[lv], E = engineFor(L.W, L.H);
    for (let k = 0; ; k++) {
      const pz = E.generate(mulberry32(hash(id * 3 + L.i + k * 7919)), L);
      if (pz) return pz;
    }
  };

  // ---- seeds: an adjective, a noun and a number, in Japanese or English (the same puzzle) ----
  const ADJ = [['red', 'あかい'], ['blue', 'あおい'], ['white', 'しろい'], ['black', 'くろい'], ['big', 'おおきい'], ['small', 'ちいさい'],
    ['long', 'ながい'], ['short', 'みじかい'], ['new', 'あたらしい'], ['old', 'ふるい'], ['hot', 'あつい'], ['cold', 'つめたい'],
    ['sweet', 'あまい'], ['spicy', 'からい'], ['fast', 'はやい'], ['slow', 'おそい'], ['high', 'たかい'], ['low', 'ひくい'],
    ['bright', 'あかるい'], ['dark', 'くらい'], ['quiet', 'しずかな'], ['lively', 'にぎやかな'], ['round', 'まるい'], ['soft', 'やわらかい'],
    ['hard', 'かたい'], ['light', 'かるい'], ['heavy', 'おもい'], ['happy', 'たのしい'], ['cute', 'かわいい'], ['strong', 'つよい'],
    ['weak', 'よわい'], ['kind', 'やさしい']];
  const NOUN = [['cat', 'ねこ'], ['dog', 'いぬ'], ['bird', 'とり'], ['fish', 'さかな'], ['bear', 'くま'], ['fox', 'きつね'],
    ['rabbit', 'うさぎ'], ['frog', 'かえる'], ['turtle', 'かめ'], ['monkey', 'さる'], ['deer', 'しか'], ['horse', 'うま'],
    ['cow', 'うし'], ['mouse', 'ねずみ'], ['owl', 'ふくろう'], ['squid', 'いか'], ['octopus', 'たこ'], ['crab', 'かに'],
    ['bee', 'はち'], ['ant', 'あり'], ['moon', 'つき'], ['star', 'ほし'], ['sky', 'そら'], ['sea', 'うみ'],
    ['mountain', 'やま'], ['river', 'かわ'], ['flower', 'はな'], ['rain', 'あめ'], ['snow', 'ゆき'], ['wind', 'かぜ'],
    ['cloud', 'くも'], ['stone', 'いし']];
  const SEEDS = ADJ.length * NOUN.length * 100;
  const seedText = (id, l) => {
    const n = id % 100, w = Math.floor(id / 100), a = ADJ[Math.floor(w / NOUN.length)], b = NOUN[w % NOUN.length];
    return l === 'en' ? `${a[0]}-${b[0]}-${n}` : `${a[1]} ${b[1]} ${n}`;
  };
  // the words in kanji too (赤い猫 42 = あかい ねこ 42): full forms, then the bare kanji
  const KANJI = [['赤い', 'あかい'], ['青い', 'あおい'], ['白い', 'しろい'], ['黒い', 'くろい'], ['大きい', 'おおきい'], ['小さい', 'ちいさい'],
    ['長い', 'ながい'], ['短い', 'みじかい'], ['新しい', 'あたらしい'], ['古い', 'ふるい'], ['暑い', 'あつい'], ['熱い', 'あつい'], ['冷たい', 'つめたい'],
    ['甘い', 'あまい'], ['辛い', 'からい'], ['速い', 'はやい'], ['早い', 'はやい'], ['遅い', 'おそい'], ['高い', 'たかい'], ['低い', 'ひくい'],
    ['明るい', 'あかるい'], ['暗い', 'くらい'], ['静かな', 'しずかな'], ['賑やかな', 'にぎやかな'], ['丸い', 'まるい'], ['円い', 'まるい'],
    ['柔らかい', 'やわらかい'], ['軟らかい', 'やわらかい'], ['硬い', 'かたい'], ['固い', 'かたい'], ['堅い', 'かたい'], ['軽い', 'かるい'], ['重い', 'おもい'],
    ['楽しい', 'たのしい'], ['可愛い', 'かわいい'], ['強い', 'つよい'], ['弱い', 'よわい'], ['優しい', 'やさしい'], ['易しい', 'やさしい'],
    ['猫', 'ねこ'], ['犬', 'いぬ'], ['鳥', 'とり'], ['魚', 'さかな'], ['熊', 'くま'], ['狐', 'きつね'], ['兎', 'うさぎ'], ['蛙', 'かえる'], ['亀', 'かめ'],
    ['猿', 'さる'], ['鹿', 'しか'], ['馬', 'うま'], ['牛', 'うし'], ['鼠', 'ねずみ'], ['梟', 'ふくろう'], ['烏賊', 'いか'], ['蛸', 'たこ'], ['蟹', 'かに'],
    ['蜂', 'はち'], ['蟻', 'あり'], ['月', 'つき'], ['星', 'ほし'], ['空', 'そら'], ['海', 'うみ'], ['山', 'やま'], ['川', 'かわ'], ['河', 'かわ'],
    ['花', 'はな'], ['雨', 'あめ'], ['雪', 'ゆき'], ['風', 'かぜ'], ['雲', 'くも'], ['石', 'いし'],
    ['赤', 'あかい'], ['青', 'あおい'], ['白', 'しろい'], ['黒', 'くろい'], ['長', 'ながい'], ['短', 'みじかい'], ['新', 'あたらしい'], ['古', 'ふるい'],
    ['甘', 'あまい'], ['辛', 'からい'], ['遅', 'おそい'], ['高', 'たかい'], ['低', 'ひくい'], ['暗', 'くらい'], ['軽', 'かるい'], ['重', 'おもい'],
    ['強', 'つよい'], ['弱', 'よわい']];
  // the words in romaji too (akai neko 42 = あかい ねこ 42), in the usual spellings:
  // shi or si, chi or ti, tsu or tu, fu or hu; ookii or okii; fukurou or fukuro
  const KANA = {};
  'aiueo'.split('').forEach((v, i) => {
    for (const [c, row] of [['', 'あいうえお'], ['k', 'かきくけこ'], ['s', 'さしすせそ'], ['t', 'たちつてと'], ['n', 'なにぬねの'], ['h', 'はひふへほ'], ['m', 'まみむめも'],
      ['r', 'らりるれろ'], ['g', 'がぎぐげご'], ['z', 'ざじずぜぞ'], ['d', 'だぢづでど'], ['b', 'ばびぶべぼ']]) KANA[row[i]] = [c + v];
  });
  Object.assign(KANA, { や: ['ya'], ゆ: ['yu'], よ: ['yo'], わ: ['wa'], し: ['shi', 'si'], ち: ['chi', 'ti'], つ: ['tsu', 'tu'], ふ: ['fu', 'hu'], じ: ['ji', 'zi'] });
  const romaji = (kana) => {
    let all = [''];
    for (const c of kana) all = all.flatMap((a) => KANA[c].map((r) => a + r));
    // a long o may be written short
    return [...all, ...all.filter((a) => /oo|ou/.test(a)).map((a) => a.replace(/oo|ou/, 'o'))];
  };
  // every spelling in Latin letters: [English, romaji, romaji, ...]
  const LATIN = [ADJ, NOUN].map((list) => list.map(([en, ja]) => [en, ...romaji(ja)]));
  // read a seed as far as it goes: two words (English, romaji, hiragana, katakana or kanji, each word on its own) and a number.
  // Spaces, hyphens and full-width characters are fine. Used as you type, so it also says what is still missing.
  const readSeed = (str) => {
    let s = String(str).normalize('NFKC').toLowerCase()
      .replace(/[āīūēōôû]/g, (c) => ({ ā: 'aa', ī: 'ii', ū: 'uu', ē: 'ee', ō: 'o', ô: 'o', û: 'uu' })[c])
      .replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
    for (const [k, v] of KANJI) s = s.split(k).join(v);
    s = s.replace(/[\s\-_・、，,.。／/]+/g, '');
    const words = [];
    let rest = s, bad = false;
    // Latin letters: English and romaji are both tried, first the one the page (or the first word) is in
    let first = globalThis.document?.documentElement?.lang?.startsWith('ja') ? 1 : 0;
    for (const [n, list] of [ADJ, NOUN].entries()) {
      if (/^[a-z]/.test(rest)) {
        // the longest spelling that fits; romaji shows up as hiragana
        let hit = null;
        LATIN[n].forEach((sp, k) => sp.forEach((x, i) => { if (rest.startsWith(x) && (!hit || x.length > hit.x.length)) hit = { k, x, l: i ? 1 : 0 }; }));
        if (hit) { words.push({ done: true, k: hit.k, l: hit.l, text: list[hit.k][hit.l] }); rest = rest.slice(hit.x.length); first = hit.l; continue; }
        const en = [], ro = [];
        for (const [e, ...r] of LATIN[n]) {
          if (e.startsWith(rest)) en.push(e);
          const x = r.find((y) => y.startsWith(rest));
          if (x) ro.push(x);
        }
        const cands = first ? [...ro, ...en] : [...en, ...ro];
        if (!cands.length) bad = true;
        words.push({ done: false, text: rest, cands, l: 0 }); rest = null; break;
      }
      const k = rest ? list.findIndex((w) => rest.startsWith(w[1])) : -1;
      if (k >= 0) { words.push({ done: true, k, l: 1, text: list[k][1] }); rest = rest.slice(list[k][1].length); first = 1; continue; }
      const cands = rest ? list.filter((w) => w[1].startsWith(rest)).map((w) => w[1]) : [];
      if (rest && !cands.length) bad = true;
      words.push({ done: false, text: rest, cands, l: 1 }); rest = null; break;
    }
    while (words.length < 2) words.push({ done: false, text: '', cands: [] });
    let num = '';
    if (rest !== null) { num = (rest.match(/^\d{0,2}/) || [''])[0]; if (rest.length > num.length) bad = true; }
    const complete = words[0].done && words[1].done && num.length > 0 && !bad;
    return { words, num, bad, active: !words[0].done ? 0 : !words[1].done ? 1 : 2, complete,
      id: complete ? (words[0].k * NOUN.length + words[1].k) * 100 + Number(num) : null };
  };
  const parseSeed = (str) => readSeed(str).id;
  const randomSeed = () => Math.floor(Math.random() * SEEDS);

  // the messages: "|" marks where a line may break, so every line ends at a natural pause
  const HINT = {
    ja: {
      wrong: '点線で囲んだマスが|正解と違います。|直してから|続けましょう。',
      done: 'もう決まっていない|マスは|ありません。',
      r1: '黒マスは|隣り合わないので、|点線の黒マスの隣は|白です。',
      zero: '太枠の部屋の|数字は 0 なので、|この部屋のマスは|すべて白です。',
      full: '太枠の部屋には|もう {k} 個の|黒マスがあるので、|残りのマスは|白です。',
      all: '太枠の部屋は、|残りのマスを|すべて黒にしないと|{k} 個に|届きません。',
      r4: '点線のマスが|白なので、|残る 1 マスまで|白だと、|白マスの直線が|3 つの部屋に|またがります。|このマスは|黒です。',
      waysB: '太枠の部屋に|黒マスを {k} 個|置く方法を|全部考えると、|黄色のマスは|どの置き方でも|黒になります。',
      waysW: '太枠の部屋に|黒マスを {k} 個|置く方法を|全部考えると、|黄色のマスは|どの置き方でも|白になります。',
      r2: '点線のマスを|黒にすると、|黄色く光った部分の|白マスが|閉じ込められて|しまいます。|なので、|このマスは|白です。',
      tryB: '点線のマスを|黒と仮定すると、|{e}。|なので、|このマスは|白です。',
      tryW: '点線のマスを|白と仮定すると、|{e}。|なので、|このマスは|黒です。',
      try2B: '点線のマスを|黒と仮定し、|さらに|もう 1 つ|仮定を置いて|調べていくと、|どの場合も|矛盾が起きます。|なので、|このマスは|白です。',
      try2W: '点線のマスを|白と仮定し、|さらに|もう 1 つ|仮定を置いて|調べていくと、|どの場合も|矛盾が起きます。|なので、|このマスは|黒です。',
      end: { touch: 'やがて|黒マスが|隣り合います', room: 'やがて|太枠の部屋の|数字が|合わなくなります', span: 'やがて|白マスの直線が|3 つの部屋に|またがります', cut: 'やがて|白マスが|分断されます' },
      give: '簡単な手がかりが|見つからないので、|1 マスだけ|答えを|入れました。',
    },
    en: {
      wrong: 'The circled cells|do not match|the solution.|Fix them first.',
      done: 'Every cell|is decided.',
      r1: 'Black cells never touch,|so the cells|next to the circled|black cell|are white.',
      zero: 'The outlined room|has the number 0,|so all its cells|are white.',
      full: 'The outlined room|already has|its {k} black cells,|so the rest|are white.',
      all: 'The outlined room|needs all|its remaining cells|to be black|to reach {k}.',
      r4: 'With the circled cells white,|one more white cell|would make a white line|across 3 rooms.|So this cell|is black.',
      waysB: 'In every way|of placing {k} black cells|in the outlined room,|the highlighted cells|are black.',
      waysW: 'In every way|of placing {k} black cells|in the outlined room,|the highlighted cells|are white.',
      r2: 'If the circled cell|were black,|the white cells|in the flashing area|would be shut in.|So it is white.',
      tryB: 'If the circled cell|were black,|{e}.|So it is white.',
      tryW: 'If the circled cell|were white,|{e}.|So it is black.',
      try2B: 'If the circled cell|were black,|then even with|one more assumption|every way|leads to a contradiction.|So it is white.',
      try2W: 'If the circled cell|were white,|then even with|one more assumption|every way|leads to a contradiction.|So it is black.',
      end: { touch: 'two black cells|would end up touching', room: 'the outlined room|would end up|with the wrong number', span: 'a white line|would end up|crossing 3 rooms', cut: 'the white cells|would end up|cut apart' },
      give: 'No simple step left,|so one cell|of the solution|was filled in.',
    },
  };

  const TEXT = {
    ja: { fresh: '新しい問題', solved: '正解です！', good: 'ここまで|ルール違反は|ありません。', shown: '正解を|表示しました。',
      r1: '黒マスが|隣り合っています。', r2: '白マスが|分断されています。', r3: '部屋の数字と|黒マスの数が|合いません。', r4: '白マスの列が|3 つの部屋に|またがっています。',
      saved: 'この盤面を|一時保存しました。', loaded: '保存した盤面に|戻しました。', noSave: 'まだ保存した|盤面がありません。',
      // the icons: a name, and what the button does in a few words (shown on hover)
      undo: '取り消し', reset: 'リセット', hint: 'ヒント', check: 'チェック', save: '一時保存', load: '保存に戻す',
      // the full game (heyawake/): levels, seeds, compete mode
      lv: { easy: 'かんたん', normal: 'ふつう', oni: '鬼' }, making: '問題を|作っています…', solvedIn: '正解です！|{t}',
      seedK: 'シード', seedPh: 'シード（例：あかいねこ42）', seedPlay: 'シードで遊ぶ', word: 'ことば', go: '遊ぶ', badSeed: 'シードが|読み取れません。', copied: 'コピーしました',
      link: 'この問題のリンクをコピー', race: '対戦', quit: '対戦をやめる', quitAsk: '対戦をやめますか？', invite: 'URL をコピー', raceReplay: 'この対戦は|もう始まっています。|今から|同じ問題を解きます。', result: '結果をコピー', startAt: '{t} に開始',
      raceOn: '対戦中は|ヒントを|使えません。', resume: '再開', pause: '一時停止', start: 'スタート',
      resultText: 'へやわけ 対戦（{lv}・{at} 開始）{t}',
      tip: { more: 'その他', redo: 'やり直し', undo: '取り消し', reset: 'リセット', hint: 'ヒント：次の\u20051\u2005手を表示', check: 'チェック', save: '保存する (S)', load: '保存に戻す (L)', race: '対戦をやめる' },
      tipTop: { back: 'ブログに戻る', lang: '言語', help: '遊び方' } },
    en: { fresh: 'New puzzle', solved: 'Solved!', good: 'No rule broken|so far.', shown: 'Solution shown.',
      r1: 'Two black cells|touch.', r2: 'The white cells|are cut apart.', r3: 'A room has|the wrong number|of black cells.', r4: 'A white run|crosses 3 rooms.',
      saved: 'Board saved.', loaded: 'Back to the|saved board.', noSave: 'No board|saved yet.',
      undo: 'Undo', reset: 'Reset', hint: 'Hint', check: 'Check', save: 'Save', load: 'Restore',
      lv: { easy: 'Easy', normal: 'Normal', oni: 'Difficult' }, making: 'Making|a puzzle…', solvedIn: 'Solved!|{t}',
      seedK: 'Seed', seedPh: 'Seed, e.g. redcat42', seedPlay: 'Play a seed', word: 'word', go: 'Play', badSeed: 'That seed|cannot be read.', copied: 'Copied',
      link: 'Copy a link to this puzzle', race: 'Compete', quit: 'Quit the race', quitAsk: 'Quit the race?', invite: 'Copy link', raceReplay: 'This race|has already started.|You are solving|the same puzzle now.', result: 'Copy result', startAt: 'Starts at {t}',
      raceOn: 'Hints are off|while competing.', resume: 'Resume', pause: 'Pause', start: 'Start',
      resultText: 'Heyawake race ({lv}, started {at}): {t}',
      tip: { more: 'More', redo: 'Redo', undo: 'Undo', reset: 'Reset', hint: 'Hint: show the next step', check: 'Check', save: 'Save (S)', load: 'Restore (L)', race: 'Quit the race' },
      tipTop: { back: 'Back to the blog', lang: 'Language', help: 'How to play' } },
  };
  // no keyboard on phones: leave out the (S) and (L) of save and restore
  if (globalThis.matchMedia && !matchMedia('(pointer: fine)').matches) {
    for (const { tip } of Object.values(TEXT)) for (const k of ['save', 'load']) tip[k] = tip[k].replace(/ \([SL]\)$/, '');
  }
  // even out the lines of a message: the narrowest width that keeps the same number of lines.
  // Done here, not with CSS text-wrap: balance, because Safari's balance broke short
  // messages into too many narrow lines.
  // Line breaks for a message made of phrases (spans that never break inside).
  // The widest a line may be is 80% of the board (or the message box, if narrower).
  // 1. use as few lines as fit in that width;
  // 2. with that many lines, pick the breaks that make the lines most even,
  //    preferring breaks after 、。,.!? (the ends of clauses) to breaks inside a clause.
  const balance = (m, small) => {
    m.style.maxWidth = '';
    if (!small) m.classList.remove('hw-small');
    m.querySelectorAll('br').forEach((b) => b.remove());
    const ps = [...m.children];
    if (!ps.length || ps.some((x) => !x.classList.contains('ph'))) return;
    const svg = m.closest('.hw2d')?.querySelector('.hw-board svg');
    // the room the message has: its box's width limit (max-width), within its parent
    const cs = getComputedStyle(m), par = m.parentElement, pcs = getComputedStyle(par);
    let box = par.clientWidth - parseFloat(pcs.paddingLeft) - parseFloat(pcs.paddingRight);
    if (cs.maxWidth.endsWith('px')) box = Math.min(box, parseFloat(cs.maxWidth));
    let W = Math.min(box, svg ? svg.getBoundingClientRect().width * 0.8 : box);
    if (!W) return;
    const w = ps.map((x) => x.getBoundingClientRect().width);
    const en = m.textContent.includes(' ');
    const sp = en ? parseFloat(getComputedStyle(m).fontSize) * 0.33 : 0;
    const strong = ps.map((x) => /[、。，．,.!?！？:;]$/.test(x.textContent.trim()));
    const n = ps.length;
    // width of phrases a..b-1 on one line
    const lw = (a, b) => { let t = 0; for (let k = a; k < b; k++) t += w[k]; return t + sp * (b - a - 1); };
    const fits = (a, b) => b - a === 1 || lw(a, b) <= W + 0.5;
    // fewest lines: greedy fill is optimal for this
    const count = () => { let c = 0; for (let a = 0; a < n; c++) { let b = a + 1; while (b < n && fits(a, b + 1)) b++; a = b; } return c; };
    let lines = count();
    // more lines than the message area holds (3, or 2 on a wide screen): let lines use the whole box
    const most = parseInt(cs.getPropertyValue('--hw-lines'), 10) || 3;
    if (lines > most && W < box) { W = box; lines = count(); }
    // still more: a slightly smaller font, once
    if (lines > most && !small) { m.classList.add('hw-small'); return balance(m, true); }
    // best breaks with exactly that many lines (dynamic programming over break points)
    const total = lw(0, n), target = total / lines, weak = (W * 0.18) ** 2;
    const best = Array.from({ length: lines + 1 }, () => new Array(n + 1).fill(Infinity));
    const from = Array.from({ length: lines + 1 }, () => new Array(n + 1).fill(-1));
    best[0][0] = 0;
    for (let L = 1; L <= lines; L++) {
      for (let b = 1; b <= n; b++) {
        for (let a = L - 1; a < b; a++) {
          if (best[L - 1][a] === Infinity || !fits(a, b)) continue;
          let c = best[L - 1][a] + (lw(a, b) - target) ** 2;
          if (b < n && !strong[b - 1]) c += weak;
          if (c < best[L][b]) { best[L][b] = c; from[L][b] = a; }
        }
      }
    }
    if (best[lines][n] === Infinity) return;
    const cuts = [];
    for (let L = lines, b = n; L > 1; L--) { b = from[L][b]; cuts.push(b); }
    for (const c of cuts) ps[c].before(document.createElement('br'));
  };
  // a message as phrases that never break inside: lines break only between them
  const esc = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const phrases = (str, l) => str.split('|').map((x) => `<span class="ph">${esc(x)}</span>`).join(l === 'en' ? ' ' : '');
  const lang = () => (document.documentElement.lang.startsWith('en') ? 'en' : 'ja');

  // the icons of 4D Heyawake's toolbar
  const ICONS = {
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    reset: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    save: '<path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/>',
    load: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/><path d="M12 8v4.3l2.8 1.7"/>',
    hint: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.7 2.7L16.2 9.5"/>',
    race: '<path d="M9.5 4H5v16h4.5M14 8l4 4-4 4M18 12H9.5"/>',
    more: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
  };
  // the bar: undo, redo | save, restore, and the hint and the less used tools in the menu under "...".
  // In a race it is undo, redo | the way out, and save and restore are in the menu (.in-race).
  // hintOut: the hint is in the bar itself (the easy board in the article)
  const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;
  const barTools = (hintOut = false) => {
    const b = (k) => `<button type="button" class="hw-icon" data-act="${k}">${icon(k)}</button>`;
    return b('undo') + b('redo') + '<span class="hw-sep" aria-hidden="true"></span>' + (hintOut ? b('hint') : '') + b('save') + b('load') +
      b('race') +
      `<button type="button" class="hw-icon hw-more-btn" aria-haspopup="menu" aria-expanded="false">${icon('more')}</button>` +
      '<div class="hw-menu" role="menu" hidden>' +
      ['hint', 'check', 'reset', 'save', 'load'].filter((k) => !hintOut || k !== 'hint').map((k) => `<button type="button" class="hw-item${k === 'save' || k === 'load' ? ' in-race' : ''}" role="menuitem" data-act="${k}">${icon(k)}<span></span></button>`).join('') + '</div>';
  };
  const setupMore = (bar) => {
    const btn = bar.querySelector('.hw-more-btn'), menu = bar.querySelector('.hw-menu');
    const set = (open) => { menu.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };
    btn.addEventListener('click', () => set(menu.hidden));
    menu.addEventListener('click', (e) => { if (e.target.closest('.hw-item')) set(false); });
    document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) set(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) set(false); });
  };

  // the clock everyone races by: this device's clock, corrected by the server's when it is clearly off
  let clockOffset = 0, clockChecked = false;
  const now = () => Date.now() + clockOffset;
  const syncClock = async () => {
    if (clockChecked) return;
    clockChecked = true;
    try {
      const t0 = Date.now();
      const r = await fetch(location.pathname + '?clock=' + t0, { method: 'HEAD', cache: 'no-store' });
      const t1 = Date.now(), d = Date.parse(r.headers.get('date'));
      // the Date header counts whole seconds: only a clock more than 1.5 s off is corrected
      if (!isNaN(d) && Math.abs(d + 500 - (t0 + t1) / 2) > 1500) clockOffset = d + 500 - (t0 + t1) / 2;
    } catch (e) { /* offline: the device clock */ }
  };
  const fmt = (ms) => { const t = Math.max(0, Math.floor(ms / 100)); return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}`; };
  const clockText = (ms) => new Date(ms - clockOffset).toTimeString().slice(0, 8);
  // ?race=: the start time in half minutes (a race starts within the minute, so later ones are not real)
  const raceSlot = (params) => { const n = Number(params.get('race')); return Number.isInteger(n) && n > 0 && n * 30000 - now() < 6e5 ? n : 0; };
  const LINK = '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/>';

  // the rest of the level menu on a phone: play a seed, compete, a new puzzle. On a computer
  // these are in the page itself, and the new puzzle button sits beside the level
  const menuRows = (race) => '<div class="hw-lv-seed"><span></span><button type="button" class="hw-lv-play"></button></div>' +
    (race ? '<button type="button" class="hw-race hw-lv-race" data-act="race"></button>' : '') + '<button type="button" class="hw-new" data-act="fresh"></button>';
  const setupMenuRows = () => {
    const top = document.querySelector('.hw-top-lv');
    top.insertAdjacentHTML('afterend', '<button type="button" class="hw-new hw-topnew" data-act="fresh"></button>');
    // to the seed boxes below the game; the focus comes first, inside the tap, so the keyboard opens
    top.querySelector('.hw-lv-play').addEventListener('click', () => {
      const code = document.querySelector('.hw-code');
      code.querySelector('input').focus({ preventScroll: true });
      code.scrollIntoView({ block: 'center' });
    });
  };
  // touch screens: the game keeps the size it had at first. While scrolling, the browser's bars
  // slide away and the safe area under the page changes, which would resize the board mid-scroll.
  // Measured again only when the width changes (the phone was turned)
  const lockSize = () => {
    const app = document.querySelector('.hw-app');
    if (!app || !matchMedia('(pointer: coarse)').matches) return;
    let width = 0;
    const lock = () => {
      if (innerWidth === width) return;
      width = innerWidth;
      const top = app.querySelector('.hw-top');
      app.style.height = app.style.paddingBottom = top.style.paddingTop = '';
      const a = getComputedStyle(app), size = [a.height, a.paddingBottom, getComputedStyle(top).paddingTop];
      [app.style.height, app.style.paddingBottom, top.style.paddingTop] = size;
    };
    lock();
    addEventListener('resize', lock);
  };
  // once solved, a new puzzle (in a race: copy the result) stands beside the message
  const afterSolving = (el) => {
    const box = document.createElement('div');
    box.className = 'hw-after';
    box.append(el.querySelector('.hw-bar [data-act="fresh"]'), el.querySelector('.hw-bar .hw-result'));
    el.querySelector('.hw-msgwrap').append(box);
    el.querySelector('.hw-stage').insertAdjacentHTML('beforeend', '<span class="hw-making" role="status"></span>');
    document.querySelector('.hw-top-lv').insertAdjacentHTML('beforeend', '<span class="hw-lv-size" aria-hidden="true"></span>');
  };
  // a race starts: the countdown fades into the board
  const fadeStart = (root) => {
    root.classList.add('starting');
    setTimeout(() => root.classList.remove('starting'), 400);
  };
  const labelMenuRows = (t) => {
    document.querySelector('.hw-lv-size').innerHTML = Object.values(t.lv).map((x) => `<b>${x}</b>`).join('');
    document.querySelector('.hw-lv-seed span').textContent = t.seedK;
    document.querySelector('.hw-lv-play').textContent = t.go;
  };

  function run(el) {
    const page = el.dataset.heyawake2d === 'page';
    const params = new URLSearchParams(location.search);
    const dParam = params.get('d') === 'hard' ? 'normal' : params.get('d'); // old links: hard is now normal
    let level = page && LEVELS[dParam] ? dParam : 'easy';
    let pz = null, st = null, W = 6, H = 6, N = 36, E = null, seedId = 0;
    let undo = [], redo = [], marks = new Set(), badRooms = new Set(), msg = '', msgKind = '';
    let why = new Set(), whyRoom = -1, trap = [], cutOff = false, fresh = new Set(), hintTimer = 0, hintFill = null;
    let saved = null; // the board kept by Save (in this tab only), for Restore
    let making = 0; // set while another puzzle is on its way
    // The board is kept in this browser (localStorage, never sent anywhere), so a reload or a
    // closed tab carries on where it was: level, seed, cells, undo, Save, and the clock.
    const KEY = page ? 'heyawake:game' : 'heyawake:article';
    const keep = {
      get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } },
      set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
    };
    const enc = (a) => Array.from(a, (v) => v + 1).join(''); // -1 0 1 -> '012'
    const dec = (x, n) => (typeof x === 'string' && x.length === n && /^[012]+$/.test(x) ? Int8Array.from(x, (c) => Number(c) - 1) : null);
    let restoring = false;
    function persist() {
      if (!pz || restoring || making || mode !== 'solo') return; // a race is never kept
      keep.set({
        v: 1, level, seed: seedId, s: enc(st), saved: saved ? enc(saved) : null, u: undo.slice(-300), r: redo.slice(-300),
        t: page ? Math.max(0, (paused ? pausedAt : endAt || held || now()) - startAt) : 0, done: !!endAt,
      });
    }
    let cur = -1, showCur = false; // keyboard / mouse cursor: the cell Space acts on, and whether its ring shows
    let held = 0, paused = false, pausedAt = 0, counting = 0, resumed = false, mode = 'solo', startAt = 0, endAt = 0, shown = false, raceStart = 0, raceReady = false, raceToken = 0, copiedAt = 0;
    // on the game page the controls sit in the page's top bar and lower section, so look
    // things up (and set state classes) on the whole page
    const root = page ? document.body : el;
    el.innerHTML =
      (page ? '<div class="hw-levels" role="group">' + Object.keys(LEVELS).map((k) => `<button type="button" data-lv="${k}"></button>`).join('') + menuRows(true) + '</div>' +
        `<div class="hw-status"><button type="button" class="hw-seed" data-act="link"><span class="hw-seed-k"></span> <b></b><svg viewBox="0 0 24 24" aria-hidden="true">${LINK}</svg></button><span class="hw-clock"><span class="hw-timer">0:00.0</span><button type="button" class="hw-pause" data-act="pause"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path class="bars" d="M9.8 8.8v6.4M14.2 8.8v6.4"/><path class="play" d="M10.2 8.6v6.8l5.4-3.4z"/></svg></button></span></div>` : '') +
      '<div class="hw-stage"><div class="hw-board"></div>' +
      // a new puzzle stays blurred until Start: the timer starts with it
      (page ? '<button type="button" class="hw-start" data-act="start"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg><span></span></button>' : '') +
      (page ? '<b class="hw-cd" aria-live="assertive"></b>' : '') +
      (page ? '<div class="hw-cover" aria-live="polite"><b class="hw-count"></b><span class="hw-at"></span><div class="hw-cover-btns"><button type="button" class="hw-invite" data-act="invite"></button><button type="button" class="hw-race hw-quit" data-act="race"></button></div></div>' : '') + '</div>' +
      `<div class="hw-bar${page ? '' : ' hint-out'}"><button type="button" class="hw-text" data-act="fresh"></button>` +
      (page ? '<button type="button" class="hw-text hw-result" data-act="result" hidden></button>' : '') +
      barTools(!page) + '</div>' +
      // the message opens under the buttons, so the buttons never move
      '<div class="hw-msgwrap"><p class="hw-msg" role="status" aria-live="polite"></p></div>' +
      (page ? '<div class="hw-row2"><button type="button" class="hw-text hw-race" data-act="race"></button><form class="hw-code"><p class="hw-code-cap"></p><div class="hw-code-row"><div class="hw-code-boxes"><div class="w"></div><span class="sep"></span><div class="w"></div><span class="sep"></span><div class="d"></div><div class="d"></div><input type="text" name="seed" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go"></div><button type="submit" class="hw-code-go"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6.5 18.5 12 13 17.5"/></svg></button></div><div class="hw-code-sug"></div></form></div>' : '');
    setupMore(el.querySelector('.hw-bar'));
    // page layout (like 4D Heyawake): level menu and clock in the top bar, the compete button by
    // the seed, the seed boxes in the section below the game
    if (page) {
      const put = (sel, what) => { const slot = document.querySelector(sel); if (slot && what) slot.append(what); };
      const lv = el.querySelector('.hw-levels');
      if (document.querySelector('.hw-top-lv')) {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'hw-lv-btn'; btn.setAttribute('aria-haspopup', 'true'); btn.setAttribute('aria-expanded', 'false');
        btn.innerHTML = '<b></b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg>';
        put('.hw-top-lv', btn); put('.hw-top-lv', lv);
        setupMenuRows();
        lockSize();
        const close = () => { lv.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); };
        btn.addEventListener('click', (e) => { e.stopPropagation(); const o = !lv.classList.contains('open'); lv.classList.toggle('open', o); btn.setAttribute('aria-expanded', String(o)); });
        lv.addEventListener('click', close);
        document.addEventListener('click', (e) => { if (!e.target.closest('.hw-top-lv')) close(); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
      }
      put('.hw-top-clock', el.querySelector('.hw-clock'));
      el.querySelector('.hw-status').append(el.querySelector('.hw-row2 .hw-race'));
      put('.hw-code-slot', el.querySelector('.hw-code'));
      afterSolving(el);
    }
    const board = el.querySelector('.hw-board'), msgEl = el.querySelector('.hw-msg'), timerEl = root.querySelector('.hw-timer');
    const q = (sel) => root.querySelector(sel);

    const label = () => {
      const l = lang(), t = TEXT[l];
      root.querySelectorAll('.hw-bar [data-act], .hw-after [data-act], .hw-more-btn, .hw-race, .hw-new').forEach((b) => {
        const a = b.dataset.act || 'more';
        if (b.classList.contains('hw-item')) { b.lastElementChild.textContent = t.tip[a]; return; }
        if (b.classList.contains('hw-icon')) { b.dataset.tip = t.tip[a]; b.setAttribute('aria-label', t.tip[a]); }
        else b.textContent = a === 'race' && mode !== 'solo' ? t.quit : t[a];
      });
      if (page) {
        root.querySelectorAll('[data-lv]').forEach((b) => { b.textContent = t.lv[b.dataset.lv]; b.setAttribute('aria-pressed', b.dataset.lv === level); });
        if (q('.hw-lv-btn b')) { q('.hw-lv-btn b').textContent = t.lv[level]; labelMenuRows(t); }
        q('.hw-seed-k').textContent = Date.now() - copiedAt < 1500 ? t.copied : t.seedK;
        q('.hw-seed b').textContent = seedText(seedId, l);
        q('.hw-seed').dataset.tip = t.link; q('.hw-seed').removeAttribute('title');
        q('.hw-code-cap').textContent = t.seedPlay;
        q('.hw-start span').textContent = resumed ? t.resume : t.start;
        q('.hw-pause').dataset.tip = paused ? t.resume : t.pause; q('.hw-pause').setAttribute('aria-label', paused ? t.resume : t.pause);
        q('.hw-code-go').setAttribute('aria-label', t.go);
        // the top icons get the same hover labels as in 4D Heyawake
        const top = document.querySelector('.hw-top');
        if (top) {
          const set = (e, v) => { if (e) { e.dataset.tip = v; e.setAttribute('aria-label', v); e.removeAttribute('title'); } };
          set(top.querySelector('a.hw-ib[href="../"]'), t.tipTop.back);
          set(top.querySelector('a.hw-ib[href="#rules"]'), t.tipTop.help);
          set(top.querySelector('.site-lang-btn'), t.tipTop.lang);
        }
        q('.hw-code input').setAttribute('aria-label', t.seedPh);
        drawCode();
        q('.hw-at').textContent = mode === 'wait' && raceStart > now() ? t.startAt.replace('{t}', clockText(raceStart)) : '';
        q('.hw-invite').textContent = Date.now() - copiedAt < 1500 ? t.copied : t.invite;
      }
      const h = HINT[l];
      const text = !msg ? '' : msg.hint ? h[msg.hint].replace('{e}', msg.end ? h.end[msg.end] : '').replace('{k}', msg.k) : msg.key ? t[msg.key].replace('{t}', msg.t)
        : Array.isArray(msg) ? msg.map((k) => t[k]).join(l === 'en' ? ' |' : '|') : t[msg];
      msgEl.innerHTML = phrases(text, l);
      msgEl.className = 'hw-msg ' + msgKind;
      balance(msgEl);
      const wrap = msgEl.parentElement;
      if (text && text !== wrap.dataset.text) { wrap.classList.remove('on'); void wrap.offsetWidth; } // a new message opens again
      wrap.dataset.text = text;
      wrap.classList.toggle('on', !!text);
    };
    new MutationObserver(label).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

    // nothing to undo or redo: the arrow is grayed out
    const grayArrows = () => {
      if (window.HeyawakeLesson?.isOpen()) return; // they work on the lesson's board now
      el.querySelector('.hw-bar [data-act="undo"]').disabled = !undo.length;
      el.querySelector('.hw-bar [data-act="redo"]').disabled = !redo.length;
    };
    const draw = () => {
      grayArrows();
      const cx = (x) => M + PAD + x * D, cy = (y) => M + PAD + y * D;
      const PW = (W - 1) * D + 2 * PAD, PH = (H - 1) * D + 2 * PAD;
      let s = `<svg xmlns="${NS}" viewBox="0 0 ${PW + 2 * M} ${PH + 2 * M}" role="grid" aria-label="Heyawake">`;
      s += `<rect class="hw-panel" x="${M}" y="${M}" width="${PW}" height="${PH}" rx="6"/>`;
      pz.rooms.forEach((r, k) => {
        const x0 = cx(r.x0) - RPAD, y0 = cy(r.y0) - RPAD, x1 = cx(r.x1) + RPAD, y1 = cy(r.y1) + RPAD;
        s += `<rect class="hw-room${badRooms.has(k) ? ' bad' : ''}${whyRoom === k ? ' why' : ''}" x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="8"/>`;
      });
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          if (x + dx >= W || y + dy >= H) continue;
          const same = pz.roomOf[y * W + x] === pz.roomOf[(y + dy) * W + x + dx];
          s += `<line class="${same ? 'hw-edge' : 'hw-edge-x'}" x1="${cx(x)}" y1="${cy(y)}" x2="${cx(x + dx)}" y2="${cy(y + dy)}"/>`;
        }
      }
      // the area a black cell would wall off: one rounded shape, flashing in the highlight yellow
      if (trap.length) {
        const set = new Set(trap), h = D / 2 - 4, R = 8;
        const at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && set.has(y * W + x);
        s += `<g class="hw-trap${cutOff ? ' still' : ''}">`;
        for (const i of trap) {
          const x = i % W, y = (i / W) | 0, X = cx(x), Y = cy(y);
          s += `<rect x="${X - h}" y="${Y - h}" width="${2 * h}" height="${2 * h}" rx="${R}"/>`;
          if (at(x + 1, y)) s += `<rect x="${X}" y="${Y - h}" width="${D}" height="${2 * h}"/>`;
          if (at(x, y + 1)) s += `<rect x="${X - h}" y="${Y}" width="${2 * h}" height="${D}"/>`;
          if (at(x + 1, y) && at(x, y + 1) && at(x + 1, y + 1)) s += `<rect x="${X}" y="${Y}" width="${D}" height="${D}"/>`;
        }
        s += '</g>';
      }
      for (let i = 0; i < N; i++) {
        const x = i % W, y = (i / W) | 0, r = pz.rooms[pz.roomOf[i]];
        const clue = r.clue !== null && r.cells[0] === i ? r.clue : null;
        const cls = ['hw-cell', st[i] === BLACK ? 'black' : st[i] === WHITE ? 'white' : '', marks.has(i) ? 'err' : '', fresh.has(i) ? 'new' : ''].join(' ');
        s += `<g class="${cls}" data-i="${i}"><rect class="hw-hit" x="${cx(x) - D / 2}" y="${cy(y) - D / 2}" width="${D}" height="${D}"/>` +
          (fresh.has(i) ? `<circle class="hw-halo" cx="${cx(x)}" cy="${cy(y)}" r="${CR + 3}"/>` : '') +
          `<circle class="hw-disc" cx="${cx(x)}" cy="${cy(y)}" r="${CR}"/>` +
          (why.has(i) ? `<circle class="hw-why" cx="${cx(x)}" cy="${cy(y)}" r="${CR + 3}"/>` : '') +
          (showCur && cur === i ? `<circle class="hw-cur" cx="${cx(x)}" cy="${cy(y)}" r="${CR + 4.5}"/>` : '') +
          (clue !== null ? `<text class="hw-clue" x="${cx(x)}" y="${cy(y) + 6}">${clue}</text>` : '') + '</g>';
      }
      // Replace only the parts that changed (usually one cell), so the board is not
      // rebuilt on every move: rebuilding made the cells near the mouse flicker
      const tpl = document.createElement('template');
      tpl.innerHTML = s + '</svg>';
      const next = tpl.content.firstElementChild, old = board.firstElementChild;
      if (old && old.getAttribute('viewBox') === next.getAttribute('viewBox') && old.children.length === next.children.length) {
        const a = [...old.children], b = [...next.children];
        for (let k = 0; k < a.length; k++) if (a[k].outerHTML !== b[k].outerHTML) old.replaceChild(b[k], a[k]);
      } else board.replaceChildren(next);
      label();
      persist();
    };

    // a message stays long enough to read, then fades away together with its marks on the board.
    // The solved message stays
    const STAY = ['solved', 'shown', 'solvedIn'];
    let fadeTimer = 0;
    const fadeAway = () => {
      msgEl.parentElement.classList.add('gone'); board.classList.add('fading');
      fadeTimer = setTimeout(() => { clearMarks(); draw(); board.classList.remove('fading'); }, 600);
    };
    const keepReading = (stays) => {
      clearTimeout(fadeTimer);
      msgEl.parentElement.classList.remove('gone'); board.classList.remove('fading');
      const n = msgEl.textContent.length;
      if (n && !stays) fadeTimer = setTimeout(fadeAway, Math.min(14000, Math.max(/err|hint/.test(msgKind) ? 6000 : 3500, 2000 + n * (lang() === 'en' ? 80 : 160))));
    };
    const say = (m, kind = '') => { msg = m; msgKind = kind; label(); keepReading(STAY.includes(m?.key ?? m)); };
    const clearMarks = () => { marks = new Set(); badRooms = new Set(); why = new Set(); whyRoom = -1; trap = []; cutOff = false; fresh = new Set(); clearTimeout(hintTimer); hintFill = null; };
    const solvedNow = () => st.every((v) => v !== UNK) && !E.check(pz, st).length;
    // the link to a puzzle carries its level and seed (in English words: plain letters in the address)
    const urlFor = (full) => {
      const p = new URLSearchParams(location.search);
      p.set('d', level); p.delete('clock'); p.delete('s'); p.delete('race');
      // in a race: a link that joins it, without giving the puzzle away before the start
      if (mode !== 'solo') p.set('race', String(raceStart / 30000)); else p.set('s', seedText(seedId, 'en'));
      return (full ? location.origin : '') + location.pathname + '?' + p.toString();
    };
    const setMode = (m) => {
      mode = m;
      if (m !== 'solo') { paused = false; counting = 0; root.classList.remove('paused', 'counting'); }
      root.classList.toggle('racing', m !== 'solo');
      root.classList.toggle('waiting', m === 'wait');
      if (page) q('.hw-result').hidden = true;
    };

    const newPuzzle = (id = randomSeed()) => {
      seedId = id;
      pz = puzzleFor(id, level); ({ W, H, N } = pz); E = engineFor(W, H);
      if (cur >= N) cur = N - 1;
      st = new Int8Array(N).fill(UNK); undo = []; redo = []; root.classList.remove('solved'); saved = null; clearMarks(); say(''); shown = false; endAt = 0; startAt = now();
      // solo play starts right away (no Start cover); only a race waits
      paused = false; pausedAt = startAt; counting = 0; resumed = false;
      root.classList.toggle('paused', paused); root.classList.remove('counting');
      if (page) {
        el.style.setProperty('--hw-max', `${{ 6: 360, 7: 400 }[W] || 440}px`);
        history.replaceState(null, '', urlFor(false));
      }
      draw();
      if (page) window.pageDrawn?.(); // the page can appear (assets/steady.js)
    };
    // another puzzle: the old board fades out first (.making), then the level's name, the seed and the
    // new board come together. Making a hard one takes a moment: then "Making a puzzle" shows meanwhile
    const load = (id, then) => {
      const go = () => { making = 0; newPuzzle(id); then?.(); root.classList.remove('making'); };
      clearTimeout(making);
      if (!pz && !(LEVELS[level].trial || LEVELS[level].oni)) return go();
      const name = q('.hw-making');
      if (name) name.textContent = TEXT[lang()].making.replace(/\|/g, lang() === 'en' ? ' ' : '');
      root.classList.add('making');
      making = setTimeout(go, pz ? 180 : 30);
    };
    // one move: [[cell, new value], ...]; the old values go on the stack, and a new move ends redo
    const change = (list, stack) => {
      stack.push(list.map(([i]) => [i, st[i]]));
      for (const [i, v] of list) st[i] = v;
    };
    const move = (list) => { change(list, undo); redo = []; };
    const finish = () => {
      root.classList.add('solved');
      endAt = now();
      if (!page) return say(shown ? 'shown' : 'solved', 'ok');
      say(shown ? 'shown' : { key: 'solvedIn', t: fmt(endAt - startAt) }, 'ok');
      if (mode === 'race') q('.hw-result').hidden = false;
    };

    // compete: everyone who presses it on the same level gets the same puzzle, starting together
    // when the clock next shows 0 or 30 seconds, at least 8 s away so a slow phone has the
    // puzzle ready in time. keep: a level picked while waiting keeps the same start time.
    // slot: joining from a link (the start time, counted in half minutes)
    const startRace = async (keep, slot) => {
      raceReady = false;
      // the countdown is complete from its first moment; the checked clock below only corrects it
      const from = () => (slot ? slot * 30000 : keep && raceStart - now() > 4000 ? raceStart : Math.ceil((now() + 8000) / 30000) * 30000);
      raceStart = from();
      setMode('wait'); say(''); tick();
      const token = ++raceToken;
      await syncClock();
      if (token !== raceToken || mode !== 'wait') return; // quit while the clock was checked
      if (slot && slot * 30000 <= now()) { // a link to a race that is over: the same puzzle, on one's own
        setMode('solo');
        load(hash(slot) % SEEDS, () => say('raceReplay'));
        return;
      }
      raceStart = from();
      load(hash(raceStart / 30000) % SEEDS, () => { setMode('wait'); startAt = raceStart; raceReady = true; label(); tick(); });
    };
    // Start (or Resume): 3, 2, 1 over the still-blurred board, then the clock runs on
    const beginCount = () => {
      if (counting) return;
      counting = now() + 3000; root.classList.add('counting'); shownCount = 0; tick();
    };
    let shownCount = 0;
    const pause = () => {
      if (!page || !pz || paused || held || mode !== 'solo' || endAt) return;
      paused = true; pausedAt = now(); resumed = true; root.classList.add('paused'); label(); tick();
    };
    const tick = () => {
      if (!page || !pz) return;
      if (counting) {
        const left = counting - now();
        if (left <= 0) {
          startAt += now() - pausedAt; counting = 0; paused = false; root.classList.remove('counting', 'paused'); label();
        } else {
          const n = Math.ceil(left / 1000), cd = q('.hw-cd');
          if (n !== shownCount) { shownCount = n; cd.textContent = n; cd.classList.remove('go'); void cd.offsetWidth; cd.classList.add('go'); }
        }
      }
      q('.hw-pause').disabled = mode !== 'solo' || !!endAt;
      if (mode === 'wait') {
        const left = raceStart - now();
        q('.hw-count').textContent = left > 0 ? Math.ceil(left / 1000) : raceReady ? 1 : '…';
        if (raceReady && left <= 0) { fadeStart(root); setMode('race'); startAt = raceStart; say('raceOn'); label(); }
      }
      timerEl.textContent = mode === 'wait' ? '0:00.0' : fmt((paused ? pausedAt : endAt || held || now()) - startAt);
      if (copiedAt && Date.now() - copiedAt > 1500) { copiedAt = 0; label(); }
    };
    if (page) {
      setInterval(tick, 100);
      // the clock stands still while the first lesson is open (assets/lesson.js), except in a race
      document.addEventListener('lesson', (e) => {
        if (e.detail.open) {
          if (counting) { counting = 0; root.classList.remove('counting'); }
          held = pz && mode === 'solo' && !paused && !endAt ? now() : 0;
          return;
        }
        if (held) { startAt += now() - held; held = 0; }
        grayArrows();
      });
      // leaving the tab pauses the clock
      window.addEventListener('pagehide', persist);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) return;
        if (counting) { counting = 0; root.classList.remove('counting'); }
        pause();
      });
    }

    // tap, click or Space: undecided -> black -> white -> undecided, as in 4D Heyawake
    const act = (i) => {
      if (!pz || i < 0 || i >= N || mode === 'wait' || endAt || paused || making) return;
      const next = st[i] === UNK ? BLACK : st[i] === BLACK ? WHITE : UNK;
      move([[i, next]]);
      clearMarks();
      say('');
      if (solvedNow()) finish();
      draw();
    };
    board.addEventListener('click', (e) => {
      const g = e.target.closest('.hw-cell');
      if (g) { cur = Number(g.dataset.i); act(cur); }
    });
    // the mouse: the cell under it is the one Space acts on
    board.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const g = e.target.closest('.hw-cell');
      if (!g || Number(g.dataset.i) === cur) return;
      cur = Number(g.dataset.i);
      if (showCur) draw();
    });
    board.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' && showCur) { showCur = false; } });
    // the keyboard: arrows move the ring, Space or Enter changes the cell
    const MOVES = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    document.addEventListener('keydown', (e) => {
      if (!pz || e.altKey) return;
      const t = e.target;
      if (t.closest && t.closest('input, textarea, select, [contenteditable]') || document.querySelector('dialog[open]')) return;
      const over = board.matches(':hover'), inside = el.contains(document.activeElement);
      // the full game listens everywhere; the small one in the article only when in use
      if (!page && !over && !inside) return;
      if (e.ctrlKey || e.metaKey) { // Ctrl/Cmd+Z undoes; with Shift, or Ctrl+Y, redoes
        const k = e.key.toLowerCase(), a = k === 'z' ? (e.shiftKey ? 'redo' : 'undo') : k === 'y' && e.ctrlKey ? 'redo' : null;
        if (a) { e.preventDefault(); el.querySelector(`[data-act="${a}"]`).click(); }
        return;
      }
      const mv = MOVES[e.key];
      if (mv) {
        e.preventDefault();
        if (cur < 0) cur = 0;
        else if (showCur) {
          const x = Math.min(W - 1, Math.max(0, (cur % W) + mv[0])), y = Math.min(H - 1, Math.max(0, ((cur / W) | 0) + mv[1]));
          cur = y * W + x;
        }
        showCur = true;
        draw();
      } else if (e.key === ' ' || e.key === 'Spacebar' || (e.key === 'Enter' && (showCur || over))) {
        // Space on a focused button presses that button, unless the mouse is over the board
        if (t.closest && t.closest('button, a') && !over) return;
        if (cur < 0) return;
        e.preventDefault();
        act(cur);
      } else if (e.key === 'Escape' && showCur) { showCur = false; draw(); }
      else if (!e.shiftKey || e.key.length === 1) {
        // S saves the board, L brings back the saved one
        const k = e.key.toLowerCase(), b = k === 's' ? el.querySelector('[data-act="save"]') : k === 'l' ? el.querySelector('[data-act="load"]') : null;
        if (b) { e.preventDefault(); b.click(); }
      }
    });
    const copy = async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; } };
    root.querySelectorAll('[data-lv]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.lv === level || mode === 'race') return;
      level = b.dataset.lv;
      if (mode === 'wait') startRace(true); // still waiting for the start: same race, this level
      else load();
    }));
    // the seed boxes: one hidden input behind them; each word becomes a chip and the next box lights up
    const codeIn = q('.hw-code input');
    let codeTimer = 0;
    function drawCode() {
      if (!codeIn) return;
      const r = readSeed(codeIn.value), on = document.activeElement === codeIn, t = TEXT[lang()];
      const caret = '<span class="caret"></span>';
      const boxes = root.querySelectorAll('.hw-code .w, .hw-code .d');
      r.words.forEach((w, k) => {
        const b = boxes[k], here = on && r.active === k;
        b.className = 'w' + (w.done ? ' done' : '') + (here ? ' on' : '') + (here && r.bad ? ' bad' : '');
        b.innerHTML = w.done ? esc(w.text) : w.text ? esc(w.text) + (here ? caret : '') + (w.cands[0] ? `<span class="ghost">${esc(w.cands[0].slice(w.text.length))}</span>` : '')
          : here ? caret : `<span class="ph">${t.word}</span>`;
      });
      for (let k = 0; k < 2; k++) {
        const b = boxes[2 + k], here = on && r.active === 2 && r.num.length === k;
        b.className = 'd' + (r.num[k] ? ' done' : '') + (here ? ' on' : '') + (on && r.active === 2 && r.bad && k === Math.min(r.num.length, 1) ? ' bad' : '');
        b.innerHTML = r.num[k] || (here ? caret : '');
      }
      q('.hw-code-go').disabled = !r.complete;
      const w = r.words[r.active];
      q('.hw-code-sug').innerHTML = on && w && !w.done && w.text && w.cands.length > 1
        ? w.cands.slice(0, 5).map((c) => `<button type="button" data-cand="${esc(c)}">${esc(c)}</button>`).join('') : '';
    }
    const canon = (r, upto) => r.words.slice(0, upto).filter((w) => w.done).map((w) => w.text).join(' ');
    const playCode = () => {
      const r = readSeed(codeIn.value);
      if (!r.complete) return say('badSeed', 'err');
      codeIn.value = ''; codeIn.blur(); drawCode(); load(r.id);
    };
    if (codeIn) {
      codeIn.addEventListener('input', () => {
        drawCode();
        clearTimeout(codeTimer);
        // two digits fill the last box: play it right away
        const r = readSeed(codeIn.value);
        if (r.complete && r.num.length === 2) codeTimer = setTimeout(playCode, 350);
      });
      codeIn.addEventListener('keydown', (e) => {
        if (e.isComposing) return;
        // Tab: take the word shown in gray
        if (e.key === 'Tab' && !e.shiftKey) {
          const r = readSeed(codeIn.value), w = r.words[r.active];
          if (w && !w.done && w.text && w.cands[0]) {
            e.preventDefault();
            codeIn.value = (canon(r, r.active) + ' ' + w.cands[0] + ' ').trimStart();
            drawCode();
          }
          return;
        }
        if (e.key !== 'Backspace') return;
        // in an empty box, backspace goes back and clears the word before it
        const r = readSeed(codeIn.value);
        const empty = r.active === 2 ? !r.num : !r.words[r.active].text;
        if (empty && r.active > 0) { e.preventDefault(); codeIn.value = canon(r, r.active - 1); drawCode(); }
      });
      for (const ev of ['focus', 'blur']) codeIn.addEventListener(ev, () => setTimeout(drawCode, 0));
      // the caret always stays at the end
      codeIn.addEventListener('select', () => { const n = codeIn.value.length; if (codeIn.selectionStart !== n) codeIn.setSelectionRange(n, n); });
      q('.hw-code').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(codeTimer); playCode(); });
      q('.hw-code-sug').addEventListener('pointerdown', (e) => {
        const c = e.target.closest('[data-cand]');
        if (!c) return;
        e.preventDefault(); // keep the keyboard open
        const r = readSeed(codeIn.value);
        codeIn.value = (canon(r, r.active) + ' ' + c.dataset.cand + ' ').trimStart();
        drawCode();
      });
    }
    root.addEventListener('click', async (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act || mode === 'wait' && !['race', 'invite'].includes(act)) return;
      if (act === 'start') { beginCount(); return; }
      if (act === 'pause') { if (paused) beginCount(); else pause(); return; }
      if (making && !['fresh', 'race'].includes(act)) return;
      if (paused && !['fresh', 'race', 'link'].includes(act)) return;
      if (act === 'link' || act === 'invite') { if (act === 'invite' && !raceReady) return; if (await copy(urlFor(true))) { copiedAt = Date.now(); label(); } return; }
      if (act === 'race') { if (mode === 'solo') startRace(); else if (mode === 'wait' || endAt || confirm(TEXT[lang()].quitAsk)) { raceToken++; setMode('solo'); load(); } return; }
      if (act === 'result') {
        const t = TEXT[lang()];
        const text = t.resultText.replace('{lv}', t.lv[level]).replace('{at}', clockText(raceStart).slice(0, 5)).replace('{t}', fmt(endAt - startAt)) + '\n' + urlFor(true);
        if (await copy(text)) { e.target.textContent = t.copied; setTimeout(label, 1500); }
        return;
      }
      if (act === 'fresh') { load(); return; }
      if (endAt && act !== 'fresh') return; // a solved board stays as it is
      if ((act === 'undo' && undo.length) || (act === 'redo' && redo.length)) {
        const back = act === 'undo', u = (back ? undo : redo).pop();
        change(Array.isArray(u[0]) ? u : [u], back ? redo : undo); // [i, v]: boards kept by the older version
        clearMarks(); say('');
        if (solvedNow()) finish();
        draw();
      }
      if (act === 'hint' && mode === 'solo') {
        // first the reason (a dashed ring, a bold room outline, the flashing area), then the cells it decides
        // pressed again before the cells were filled: fill them now and go on to the next hint
        if (hintFill) { hintFill(); if (endAt) return; }
        clearMarks();
        const h = E.findHint(pz, st);
        why = new Set(h.why); whyRoom = h.room; trap = h.trap;
        say({ hint: h.kind, k: h.k, end: h.end }, h.kind === 'wrong' ? 'err' : 'hint');
        draw();
        if (h.cells.length) hintFill = () => {
          clearTimeout(hintTimer); hintFill = null;
          move(h.cells.map((i) => [i, h.to]));
          trap = []; fresh = new Set(h.cells);
          if (solvedNow()) finish();
          draw();
        };
        if (hintFill) hintTimer = setTimeout(hintFill, h.trap.length ? 1500 : 700);
      }
      if (act === 'reset') { undo = []; redo = []; st.fill(UNK); clearMarks(); say(''); draw(); }
      if (act === 'save') { saved = Int8Array.from(st); clearMarks(); say('saved', 'ok'); draw(); }
      if (act === 'load') {
        clearMarks();
        if (!saved) { say('noSave'); draw(); return; }
        // one undo step brings back the board as it was before Restore
        const diff = [];
        for (let i = 0; i < N; i++) if (st[i] !== saved[i]) diff.push([i, saved[i]]);
        if (diff.length) move(diff);
        say('loaded', 'ok');
        if (solvedNow()) finish();
        draw();
      }
      if (act === 'check') {
        clearMarks();
        // only decided cells are judged: an undecided cell is never counted as a mistake
        const decided = Int8Array.from(st, (v) => (v === UNK ? WHITE : v));
        const res = E.check(pz, decided).filter((r) => {
          if (r.rule === 3) return pz.rooms[r.room].cells.filter((c) => st[c] === BLACK).length > pz.rooms[r.room].clue
            || pz.rooms[r.room].cells.every((c) => st[c] !== UNK);
          // (R2) is always a real mistake: black cells never move, so an area they wall off
          // stays apart; filling it in cannot help either (a lone cell beside a black cell
          // cannot be black, and two neighbors cannot both be). So it counts even when undecided.
          if (r.rule === 4) return r.cells.every((c) => st[c] !== UNK);
          return true;
        });
        for (const r of res) {
          // (R2) the shut-in area turns yellow, with the black cells around it; the rest is marked red
          if (r.rule === 2) { trap = [...new Set(r.cells.flatMap((c) => [c, ...E.nbrs[c].filter((d) => st[d] === BLACK)]))]; cutOff = true; continue; }
          r.cells.forEach((c) => marks.add(c));
          if (r.rule === 3) badRooms.add(r.room);
        }
        const rules = [...new Set(res.map((r) => r.rule))].sort();
        say(rules.length ? rules.map((n) => 'r' + n) : 'good', rules.length ? 'err' : 'ok');
        draw();
      }
    });
    const first = page && params.get('s') !== null ? parseSeed(params.get('s')) : null;
    const old = keep.get();
    // the kept board comes back unless the address asks for another puzzle (a shared link, a race)
    const fits = old && old.v === 1 && LEVELS[old.level] && Number.isInteger(old.seed) && !params.get('race') &&
      (first === null ? !(page && params.get('d') && dParam !== old.level) : first === old.seed && (!params.get('d') || dParam === old.level));
    const slot = page ? raceSlot(params) : 0;
    if (slot) { const live = slot * 30000 > now(); startRace(false, slot); if (live) window.pageDrawn?.(); } // over: the page waits for its puzzle
    else if (fits) {
      level = old.level;
      restoring = true;
      load(old.seed, () => {
        const cells = dec(old.s, N);
        if (cells) {
          st = cells;
          saved = dec(old.saved, N);
          undo = Array.isArray(old.u) ? old.u : []; redo = Array.isArray(old.r) ? old.r : [];
          const t = Math.max(0, Number(old.t) || 0);
          startAt = now() - t; pausedAt = startAt;
          if (old.done && solvedNow()) finish(); // solved: the time stays as it was
        }
        restoring = false;
        draw(); tick();
      });
    } else if (page) load(first ?? undefined); else newPuzzle();
  }

  globalThis.Heyawake2D = { LEVELS, puzzleFor, seedText, parseSeed, engineFor, SEEDS }; // for tests
  // shared with Double Heyawake (assets/double-heyawake.js): seeds, messages, icons
  Object.assign(globalThis.Heyawake2D, { readSeed, randomSeed, phrases, balance, esc, fmt, barTools, setupMore, menuRows, setupMenuRows, labelMenuRows, afterSolving, fadeStart, lockSize, LINK, SEEDS, hash, now, syncClock, clockText, raceSlot, setupTips: () => setupTips() });
  // hover labels, the same as 4D Heyawake's: a small dark label after 0.25 s,
  // under the icons at the top of the screen and over the ones lower down (mouse only)
  const setupTips = () => {
    const tip = document.createElement('div');
    tip.className = 'hw-tipbox'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
    document.body.appendChild(tip);
    let timer = 0;
    const hide = () => { clearTimeout(timer); tip.hidden = true; };
    document.addEventListener('pointerover', (e) => {
      const el = e.target.closest?.('[data-tip]');
      if (!el || e.pointerType !== 'mouse') return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        tip.textContent = el.dataset.tip;
        tip.hidden = false;
        const r = el.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
        const below = r.top < window.innerHeight / 2;
        const x = Math.max(8, Math.min(window.innerWidth - tw - 8, r.left + r.width / 2 - tw / 2));
        tip.style.left = x + 'px';
        tip.style.top = (below ? r.bottom + 6 : r.top - th - 6) + 'px';
      }, 250);
    });
    document.addEventListener('pointerout', (e) => {
      const el = e.target.closest?.('[data-tip]');
      if (el && !el.contains(e.relatedTarget)) hide();
    });
    document.addEventListener('pointerdown', hide);
    window.addEventListener('scroll', hide, { passive: true });
  };
  if (document.querySelector('[data-heyawake2d]')) setupTips();
  for (const el of document.querySelectorAll('[data-heyawake2d]')) run(el);
})();
