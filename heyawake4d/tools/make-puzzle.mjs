// Generate a 4D Heyawake puzzle with exactly one solution.
//
//   deno run -A tools/make-puzzle.mjs <id> <x,y,z,w> <keep> <seed> "<title ja>" "<title en>" [max room size]
//   (or: node tools/make-puzzle.mjs ...)
//
// keep: the fraction of rooms that keep their number (higher = easier).
// The result is written to puzzles/<id>.json; add it to puzzles/index.json.
//
// Steps: random box-shaped rooms, a random valid set of black cells (R1, R2,
// R4), every room numbered, then numbers removed one at a time while the
// solution stays unique and at least `keep` of the rooms are still numbered.
import { createBoard, checkSolution } from '../js/engine.js';
import { countSolutions } from '../js/solver.js';

const args = typeof Deno !== 'undefined' ? Deno.args : process.argv.slice(2);
const [id, sizeArg, keepArg, seedArg, titleJa, titleEn, maxVolArg] = args;
const size = sizeArg.split(',').map(Number);
const keep = Number(keepArg);
let seed = Number(seedArg) || 1;
const rand = () => { // mulberry32: small, fast, reproducible for a given seed
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (a) => a[Math.floor(rand() * a.length)];
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const PALETTE = [
  ['#FFB2FF', '#9E189E'], ['#B2FFCC', '#189E45'], ['#B2E5FF', '#18719E'], ['#FFE6B2', '#9E7118'],
  ['#CCB2FF', '#45189E'], ['#FFB2B2', '#9E1818'], ['#E6FFB2', '#719E18'], ['#B2FFFF', '#189E9E'],
  ['#FFCCB2', '#9E4518'], ['#B2B2FF', '#18189E'], ['#FFFFB2', '#9E9E18'], ['#FFB2CC', '#9E1845'],
  ['#B2FFE5', '#189E71'], ['#E6B2FF', '#71189E'], ['#CCFFB2', '#459E18'], ['#B2CCFF', '#18459E'],
];

// rooms: split boxes until each is small (1 to maxVol cells)
function makeRooms(maxVol) {
  const boxes = [{ min: [0, 0, 0, 0], max: size.map((s) => s - 1) }];
  const out = [];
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
}

function attempt(maxVol) {
  const boxes = makeRooms(maxVol);
  // label rooms from the corner (1, 1, 1, 1): sort by the min corner, w first, then z, y, x
  boxes.sort((a, b) => a.min[3] - b.min[3] || a.min[2] - b.min[2] || a.min[1] - b.min[1] || a.min[0] - b.min[0]);
  const rooms = boxes.map((b, k) => ({
    id: String.fromCharCode(65 + k), min: b.min.map((v) => v + 1), max: b.max.map((v) => v + 1),
    fill: PALETTE[k % PALETTE.length][0], edge: PALETTE[k % PALETTE.length][1],
  }));
  if (rooms.length > 26) return null;
  const board = createBoard({ id, size, rooms });
  // a random valid solution: add black cells one by one (R1, R2), then make sure R4 holds
  const black = new Set();
  const isBlack = (i) => black.has(i);
  const canAdd = (i) => !black.has(i) && !board.neighbors[i].some(isBlack) &&
    checkSolution(board, (c) => c === i || black.has(c)).r2.length === 0;
  for (const i of shuffle([...Array(board.n).keys()])) if (rand() < 0.45 && canAdd(i)) black.add(i);
  for (let tries = 0; tries < 200; tries++) {
    const res = checkSolution(board, isBlack);
    if (res.ok) break;
    if (res.r1.length || res.r2.length) return null;
    const run = pick(res.r4);
    const options = run.cells.filter(canAdd);
    if (!options.length) return null;
    black.add(pick(options));
  }
  if (!checkSolution(board, isBlack).ok) return null;
  // number every room, check uniqueness, then remove numbers while it stays unique
  const counts = board.rooms.map((r) => r.cells.filter(isBlack).length);
  board.rooms.forEach((r, k) => { r.clue = counts[k]; });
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
  return { id, title: { ja: titleJa, en: titleEn }, size, rooms, solution };
}

// rooms are at most this many cells (optional last argument)
const maxVol = Number(maxVolArg) || Math.max(2, Math.round(size.reduce((p, v) => p * v, 1) / 7));
let puzzle = null;
for (let t = 0; t < 5000 && !puzzle; t++) puzzle = attempt(maxVol);
if (!puzzle) throw new Error('no puzzle found; try another seed');
const json = JSON.stringify(puzzle, null, 2).replace(/\[\n\s+(\d+),\n\s+(\d+),\n\s+(\d+),\n\s+(\d+)\n\s+\]/g, '[$1, $2, $3, $4]');
const url = new URL(`../puzzles/${id}.json`, import.meta.url);
if (typeof Deno !== 'undefined') Deno.writeTextFileSync(url, json + '\n');
else (await import('node:fs')).writeFileSync(url, json + '\n');
const clued = puzzle.rooms.filter((r) => 'clue' in r).length;
console.log(`${id}: ${puzzle.rooms.length} rooms, ${clued} numbered, ${puzzle.solution.length} black cells`);
