// How many answers a puzzle has (stops at `limit`). Pure functions, no DOM.
// It fills in every cell that the rules force, and only then tries a color:
//   R1  next to a black cell: white
//   R3  a numbered room: only the ways its black cells can still go
//   R4  a line across 3 rooms with one open cell left: black
//   R2  a cell whose blackening would cut the white cells apart: white
// budget: give up after this many tries and return count -1. It counts tries, never time,
// so the same puzzle gives the same result on every device.
import { checkSolution } from './engine.js?v=202612250119';

const UNSET = -1, WHITE = 0, BLACK = 1;

// every way to put k black cells that do not touch in a room of this shape: bit masks, by k
const wayCache = new Map();
function waysFor(room, neighbors) {
  const key = room.max.map((m, a) => m - room.min[a] + 1).join('x');
  if (wayCache.has(key)) return wayCache.get(key);
  const cells = room.cells, touch = cells.map((c, i) => {
    let m = 0;
    for (let j = 0; j < i; j++) if (neighbors[c].includes(cells[j])) m |= 1 << j;
    return m;
  });
  const out = [];
  const go = (i, mask, k) => {
    if (i === cells.length) { (out[k] ||= []).push(mask); return; }
    go(i + 1, mask, k);
    if (!(mask & touch[i])) go(i + 1, mask | (1 << i), k + 1);
  };
  go(0, 0, 0);
  wayCache.set(key, out);
  return out;
}

export function countSolutions(board, limit = 2, budget = Infinity) {
  const { n, neighbors, roomOf, rooms } = board;
  const windows = [];
  for (const line of board.lines) {
    const segs = line.segments;
    for (let k = 0; k + 2 < segs.length; k++) windows.push(line.cells.slice(segs[k].to, segs[k + 2].from + 1));
  }
  const numbered = rooms.filter((r) => r.clue !== null && r.clue !== undefined);
  const ways = numbered.map((r) => (r.cells.length <= 20 ? waysFor(r, neighbors)[r.clue] || [] : null));

  // the cut cells of the not-black part (Tarjan): `cuts`, and whether all white cells hang together
  const disc = new Int16Array(n), low = new Int16Array(n), sub = new Int16Array(n), cuts = [];
  let clock = 0, whites = 0;
  const visit = (st, u, p) => {
    disc[u] = low[u] = clock++;
    sub[u] = st[u] === WHITE ? 1 : 0;
    let off = 0, kids = 0;
    for (const v of neighbors[u]) {
      if (v === p || st[v] === BLACK) continue;
      if (disc[v] >= 0) { if (disc[v] < low[u]) low[u] = disc[v]; continue; }
      visit(st, v, u);
      sub[u] += sub[v];
      if (low[v] < low[u]) low[u] = low[v];
      if (low[v] >= disc[u] && sub[v] > 0) { off += sub[v]; kids++; }
    }
    if (st[u] === UNSET && kids && (p < 0 ? kids > 1 : whites - off > 0)) cuts.push(u);
  };

  const stack = new Int16Array(n * 2);
  const propagate = (st) => {
    let top = 0;
    const set = (i, v) => {
      if (st[i] === v) return true;
      if (st[i] !== UNSET) return false;
      st[i] = v;
      if (v === BLACK) stack[top++] = i;
      return true;
    };
    for (let i = 0; i < n; i++) if (st[i] === BLACK) stack[top++] = i;
    for (;;) {
      while (top) for (const j of neighbors[stack[--top]]) if (!set(j, WHITE)) return false;
      let moved = false;
      for (const w of windows) {
        let open = -1, k = 0, hit = false;
        for (const c of w) { if (st[c] === BLACK) { hit = true; break; } if (st[c] === UNSET) { open = c; k++; } }
        if (hit) continue;
        if (!k) return false;
        if (k === 1) { set(open, BLACK); moved = true; break; }
      }
      if (moved) continue;
      for (let r = 0; r < numbered.length && !moved; r++) {
        const cells = numbered[r].cells;
        let yes = 0, no = 0;
        for (let i = 0; i < cells.length; i++) { if (st[cells[i]] === BLACK) yes |= 1 << i; else if (st[cells[i]] === WHITE) no |= 1 << i; }
        const all = (1 << cells.length) - 1;
        if ((yes | no) === all) { if (!ways[r].includes(yes)) return false; continue; }
        let every = all, some = 0;
        for (const m of ways[r]) if ((m & yes) === yes && !(m & no)) { every &= m; some |= m; }
        if (!some && !ways[r].some((m) => (m & yes) === yes && !(m & no))) return false;
        for (let i = 0; i < cells.length; i++) if (st[cells[i]] === UNSET) {
          if (every & (1 << i)) { set(cells[i], BLACK); moved = true; break; }
          if (!(some & (1 << i))) { set(cells[i], WHITE); moved = true; }
        }
      }
      if (moved) continue;
      whites = 0;
      let start = -1;
      for (let i = 0; i < n; i++) if (st[i] === WHITE) { whites++; if (start < 0) start = i; }
      if (start < 0) return true;
      disc.fill(-1); clock = 0; cuts.length = 0;
      visit(st, start, -1);
      if (sub[start] !== whites) return false;
      if (!cuts.length) return true;
      for (const c of cuts) set(c, WHITE);
    }
  };

  let found = 0, tries = 0;
  const solutions = [];
  const go = (st) => {
    if (!propagate(st)) return;
    // try where it matters most: the tightest line across 3 rooms without a black cell
    let at = -1, best = 99;
    for (const w of windows) {
      let u = -1, k = 0, hit = false;
      for (const c of w) { if (st[c] === BLACK) { hit = true; break; } if (st[c] === UNSET) { if (u < 0) u = c; k++; } }
      if (!hit && k < best) { best = k; at = u; }
    }
    if (at < 0) at = st.indexOf(UNSET);
    if (at < 0) {
      if (checkSolution(board, (c) => st[c] === BLACK).ok) { found++; solutions.push(Array.from(st, (v) => v === BLACK)); }
      return;
    }
    for (const v of [BLACK, WHITE]) {
      if (++tries > budget) return;
      const t = Int8Array.from(st);
      t[at] = v;
      go(t);
      if (found >= limit || tries > budget) return;
    }
  };
  go(new Int8Array(n).fill(UNSET));
  return { count: found < limit && tries > budget ? -1 : found, solutions, tries };
}
