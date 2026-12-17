// Solution counter for 4D Heyawake (pure, no DOM). Used by the tests to make
// sure every puzzle has exactly one solution, and by tools/make-puzzle.mjs.
//
// Depth-first search over the cells, black or white, with pruning:
//   R1  a black cell never gets a black neighbour;
//   R2  the cells that are not black must stay connected;
//   R3  a room's black count stays within reach of its number;
//   R4  every "window" (from the last cell of one room to the first cell of
//       the room after next, along a line) needs at least one black cell.
import { checkSolution } from './engine.js?v=202612180853';

const UNSET = -1, WHITE = 0, BLACK = 1;

export function countSolutions(board, limit = 2) {
  const { n, neighbours, roomOf, rooms } = board;
  const st = new Int8Array(n).fill(UNSET);
  const blacks = new Int16Array(rooms.length);
  const open = rooms.map((r) => r.cells.length); // cells of the room not yet white or black

  // R4 windows and, per cell, the windows it belongs to
  const windows = [];
  for (const line of board.lines) {
    const segs = line.segments;
    for (let k = 0; k + 2 < segs.length; k++) windows.push(line.cells.slice(segs[k].to, segs[k + 2].from + 1));
  }
  const winOf = Array.from({ length: n }, () => []);
  windows.forEach((w, wi) => w.forEach((c) => winOf[c].push(wi)));
  const winOpen = windows.map((w) => w.length); // cells not yet white
  const winHit = new Int16Array(windows.length); // black cells in the window

  // R2: are all not-black cells still connected?
  const seen = new Uint8Array(n);
  const connected = () => {
    seen.fill(0);
    let start = -1, total = 0;
    for (let i = 0; i < n; i++) if (st[i] !== BLACK) { total++; if (start < 0) start = i; }
    if (start < 0) return true;
    const stack = [start];
    seen[start] = 1;
    let reached = 1;
    while (stack.length) {
      const i = stack.pop();
      for (const j of neighbours[i]) if (!seen[j] && st[j] !== BLACK) { seen[j] = 1; reached++; stack.push(j); }
    }
    return reached === total;
  };

  let found = 0;
  const solutions = [];
  const set = (i, v) => {
    st[i] = v;
    const r = roomOf[i];
    open[r]--;
    if (v === BLACK) { blacks[r]++; for (const w of winOf[i]) winHit[w]++; }
    else for (const w of winOf[i]) winOpen[w]--;
  };
  const unset = (i) => {
    const v = st[i], r = roomOf[i];
    open[r]++;
    if (v === BLACK) { blacks[r]--; for (const w of winOf[i]) winHit[w]--; }
    else for (const w of winOf[i]) winOpen[w]++;
    st[i] = UNSET;
  };
  const ok = (i) => {
    const r = roomOf[i], clue = rooms[r].clue;
    if (clue !== null && (blacks[r] > clue || blacks[r] + open[r] < clue)) return false;
    for (const w of winOf[i]) if (!winHit[w] && winOpen[w] - winHit[w] <= 0) return false; // window all white
    return true;
  };

  const dfs = (i) => {
    if (found >= limit) return;
    if (i === n) {
      if (checkSolution(board, (c) => st[c] === BLACK).ok) {
        found++;
        solutions.push(Array.from(st, (v) => v === BLACK));
      }
      return;
    }
    // try black
    if (!neighbours[i].some((j) => st[j] === BLACK)) {
      set(i, BLACK);
      if (ok(i) && connected()) dfs(i + 1);
      unset(i);
    }
    if (found >= limit) return;
    // try white
    set(i, WHITE);
    if (ok(i)) dfs(i + 1);
    unset(i);
  };
  dfs(0);
  return { count: found, solutions };
}
