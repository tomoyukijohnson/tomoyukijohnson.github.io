// Make a 4D Heyawake puzzle with exactly one solution, in the browser, from a seed.
// The same seed always gives the same puzzle, so everyone in a race plays the same one.
// Same steps as tools/make-puzzle.mjs: random box-shaped rooms, a random valid set of
// black cells (R1, R2, R4), every room numbered, then numbers removed one at a time
// while the solution stays unique and at least `keep` of the rooms keep theirs.
import { createBoard, checkSolution } from './engine.js?v=202612250315';
import { countSolutions } from './solver.js?v=202612250315';
import { colorRooms } from './palette.js?v=202612250315';

// layout: 'joined' for rooms of very different sizes (Standard), else rooms cut from the whole board
export function generate({ id, size, keep, seed, maxVol, title, layout = 'cut' }) {
  let s = seed | 0 || 1;
  const rand = () => { // mulberry32
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  maxVol = maxVol || Math.max(2, Math.round(size.reduce((p, v) => p * v, 1) / 7));

  const cutRooms = () => {
    const boxes = [{ min: [0, 0, 0, 0], max: size.map((v) => v - 1) }], out = [];
    while (boxes.length) {
      const b = boxes.pop();
      const ext = b.max.map((v, a) => v - b.min[a] + 1);
      const vol = ext.reduce((p, v) => p * v, 1);
      const axes = ext.map((e, a) => a).filter((a) => ext[a] > 1);
      if (!axes.length || (vol <= maxVol && rand() < 0.75)) { out.push(b); continue; }
      const a = pick(axes), cut = b.min[a] + 1 + Math.floor(rand() * (ext[a] - 1));
      const lo = { min: [...b.min], max: [...b.max] }, hi = { min: [...b.min], max: [...b.max] };
      lo.max[a] = cut - 1; hi.min[a] = cut;
      boxes.push(lo, hi);
    }
    return out;
  };

  // Start from single squares and keep joining two rooms that make a box together. Shapes that
  // are not on the board yet are more likely, so big blocks and small rooms end up side by side.
  // A room that is one square wide inside every slice looks like a single square there:
  // joining those comes first, and only a few such squares may be left.
  const joinRooms = () => {
    const step = [1, size[0], size[0] * size[1], size[0] * size[1] * size[2]], n = step[3] * size[3];
    // a room is written down at its first cell, as its four lengths in one number (3 bits each)
    const at = new Int16Array(n), count = new Int16Array(4096);
    const len = (code, d) => (code >> (3 * d)) & 7;
    const vol = (code) => len(code, 0) * len(code, 1) * len(code, 2) * len(code, 3);
    const thin = (code) => (code & 63) === 9; // 1 by 1 inside a slice
    at.fill(585); count[585] = n; // 585: 1 by 1 by 1 by 1
    const goal = 19 + Math.floor(rand() * 5);
    let rooms = n, lone = n;
    while (rooms > goal || lone > 3) {
      const pairs = [];
      let total = 0;
      for (let c = 0; c < n; c++) {
        const a = at[c];
        if (!a) continue;
        for (let d = 0; d < 4; d++) {
          const l = len(a, d);
          if (Math.floor(c / step[d]) % size[d] + l >= size[d]) continue;
          const c2 = c + l * step[d], b = at[c2]; // the room right after this one, if it starts there
          if (!b || (a ^ b) & ~(7 << (3 * d))) continue; // the other three lengths must be the same
          const u = a + (len(b, d) << (3 * d));
          if (vol(u) > 12) continue;
          const like = (thin(a) ? (thin(u) ? 0.6 : 6) : 1) / (1 + 2 * count[u]);
          total += like; pairs.push([c, c2, u, like]);
        }
      }
      if (!pairs.length) return null;
      let r = rand() * total, k = 0;
      while (k < pairs.length - 1 && (r -= pairs[k][3]) > 0) k++;
      const [c, c2, u] = pairs[k], a = at[c], b = at[c2];
      count[a]--; count[b]--; count[u]++; rooms--;
      at[c] = u; at[c2] = 0;
      lone += (thin(u) ? vol(u) : 0) - (thin(a) ? vol(a) : 0) - (thin(b) ? vol(b) : 0);
    }
    const out = [];
    for (let c = 0; c < n; c++) if (at[c]) {
      const min = step.map((s, d) => Math.floor(c / s) % size[d]);
      out.push({ min, max: min.map((v, d) => v + len(at[c], d) - 1) });
    }
    return out;
  };
  const makeRooms = layout === 'joined' ? joinRooms : cutRooms;

  const attempt = () => {
    const boxes = makeRooms();
    if (!boxes) return null;
    boxes.sort((a, b) => a.min[3] - b.min[3] || a.min[2] - b.min[2] || a.min[1] - b.min[1] || a.min[0] - b.min[0]);
    if (boxes.length > 26) return null;
    const rooms = boxes.map((b, k) => ({
      id: String.fromCharCode(65 + k), min: b.min.map((v) => v + 1), max: b.max.map((v) => v + 1),
    }));
    const board = createBoard({ id, size, rooms });
    const black = new Set(), isBlack = (i) => black.has(i);
    const canAdd = (i) => !black.has(i) && !board.neighbors[i].some(isBlack) &&
      checkSolution(board, (c) => c === i || black.has(c)).r2.length === 0;
    for (const i of shuffle([...Array(board.n).keys()])) if (rand() < 0.45 && canAdd(i)) black.add(i);
    // repair white lines across 3 rooms (R4): add a black cell in the line, or, when every cell
    // there is blocked by a black neighbor, move that neighbor into the line
    for (let tries = 0; tries < 400; tries++) {
      const res = checkSolution(board, isBlack);
      if (res.ok) break;
      if (res.r1.length || res.r2.length) return null;
      const run = pick(res.r4).cells;
      const options = run.filter(canAdd);
      if (options.length) { black.add(pick(options)); continue; }
      const c = pick(run.filter((i) => !black.has(i)));
      const was = board.neighbors[c].filter(isBlack);
      was.forEach((i) => black.delete(i));
      if (canAdd(c)) black.add(c); else was.forEach((i) => black.add(i));
    }
    if (!checkSolution(board, isBlack).ok) return null;
    board.rooms.forEach((r) => { r.clue = r.cells.filter(isBlack).length; });
    if (countSolutions(board, 2).count !== 1) return null;
    const minKeep = Math.ceil(keep * rooms.length);
    for (const k of shuffle([...rooms.keys()])) {
      if (board.rooms.filter((r) => r.clue !== null).length <= minKeep) break;
      const c = board.rooms[k].clue;
      board.rooms[k].clue = null;
      if (countSolutions(board, 2).count !== 1) board.rooms[k].clue = c;
    }
    rooms.forEach((r, k) => { if (board.rooms[k].clue !== null) r.clue = board.rooms[k].clue; });
    const solution = [...black].sort((a, b) => a - b).map((i) => board.coords[i].map((v) => v + 1));
    return { id, title, size, rooms: colorRooms(rooms), solution };
  };

  for (let t = 0; t < 5000; t++) { const p = attempt(); if (p) return p; }
  return null;
}
