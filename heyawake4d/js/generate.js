// Make a 4D Heyawake puzzle with exactly one solution, in the browser, from a seed.
// The same seed always gives the same puzzle, so everyone in a race plays the same one.
// Same steps as tools/make-puzzle.mjs: random box-shaped rooms, a random valid set of
// black cells (R1, R2, R4), every room numbered, then numbers removed one at a time
// while the solution stays unique and at least `keep` of the rooms keep theirs.
import { createBoard, checkSolution } from './engine.js?v=202612230354';
import { countSolutions } from './solver.js?v=202612230354';

const PALETTE = [
  ['#FFB2FF', '#9E189E'], ['#B2FFCC', '#189E45'], ['#B2E5FF', '#18719E'], ['#FFE6B2', '#9E7118'],
  ['#CCB2FF', '#45189E'], ['#FFB2B2', '#9E1818'], ['#E6FFB2', '#719E18'], ['#B2FFFF', '#189E9E'],
  ['#FFCCB2', '#9E4518'], ['#B2B2FF', '#18189E'], ['#FFFFB2', '#9E9E18'], ['#FFB2CC', '#9E1845'],
  ['#B2FFE5', '#189E71'], ['#E6B2FF', '#71189E'], ['#CCFFB2', '#459E18'], ['#B2CCFF', '#18459E'],
];

export function generate({ id, size, keep, seed, maxVol, title }) {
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

  const makeRooms = () => {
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

  const attempt = () => {
    const boxes = makeRooms();
    boxes.sort((a, b) => a.min[3] - b.min[3] || a.min[2] - b.min[2] || a.min[1] - b.min[1] || a.min[0] - b.min[0]);
    if (boxes.length > 26) return null;
    const rooms = boxes.map((b, k) => ({
      id: String.fromCharCode(65 + k), min: b.min.map((v) => v + 1), max: b.max.map((v) => v + 1),
      fill: PALETTE[k % PALETTE.length][0], edge: PALETTE[k % PALETTE.length][1],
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
    return { id, title, size, rooms, solution };
  };

  for (let t = 0; t < 5000; t++) { const p = attempt(); if (p) return p; }
  return null;
}
