// Run with:  node --test tests/
// (or a single file: node tests/engine.test.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  createBoard, checkSolution, checkProgress, liveCheck, statesFromSolution, longRuns, whiteComponents,
  BLACK, WHITE, UNKNOWN,
} from '../js/engine.js';
import { createHints } from '../js/hint.js';
import { countSolutions } from '../js/solver.js';
import { generate } from '../js/generate.js';

const dir = fileURLToPath(new URL('../puzzles/', import.meta.url));
const load = (f) => JSON.parse(readFileSync(dir + f, 'utf8'));
const example = load('example-3333.json');

function blackSetOf(board, solution) {
  const s = new Set(solution.map((c) => board.index(c.map((v) => v - 1))));
  return s;
}

test('3x3x3x3 board: 81 cells, 216 adjacent pairs, 108 lines', () => {
  const b = createBoard(example);
  assert.equal(b.n, 81);
  assert.equal(b.pairs.length, 216);
  assert.equal(b.lines.length, 108);
  // every cell lies on exactly 4 lines and has between 4 and 8 neighbors
  const onLines = new Array(b.n).fill(0);
  b.lines.forEach((l) => l.cells.forEach((c) => onLines[c]++));
  assert.ok(onLines.every((k) => k === 4));
  assert.ok(b.neighbors.every((nb) => nb.length >= 4 && nb.length <= 8));
});

test('the same (x, y, z) in the neighboring cube is a neighbor; diagonals are not', () => {
  const b = createBoard(example);
  const i = b.index([1, 1, 1, 1]);
  assert.ok(b.neighbors[i].includes(b.index([1, 1, 1, 0])));
  assert.ok(b.neighbors[i].includes(b.index([1, 1, 1, 2])));
  assert.ok(!b.neighbors[i].includes(b.index([2, 2, 1, 1])));
  assert.ok(!b.neighbors[i].includes(b.index([1, 1, 2, 2])));
  assert.equal(b.neighbors[i].length, 8);
});

test('rooms partition the board', () => {
  const b = createBoard(example);
  const total = b.rooms.reduce((s, r) => s + r.cells.length, 0);
  assert.equal(total, b.n);
});

test('the given solution passes R1 to R4', () => {
  const b = createBoard(example);
  const black = blackSetOf(b, example.solution);
  const res = checkSolution(b, (i) => black.has(i));
  assert.deepEqual([res.r1.length, res.r2.length, res.r3.length, res.r4.length], [0, 0, 0, 0]);
  assert.ok(res.ok);
});

test('flipping any single cell of the solution makes it fail', () => {
  const b = createBoard(example);
  const black = blackSetOf(b, example.solution);
  for (let i = 0; i < b.n; i++) {
    const flipped = new Set(black);
    if (flipped.has(i)) flipped.delete(i);
    else flipped.add(i);
    const res = checkSolution(b, (j) => flipped.has(j));
    assert.ok(!res.ok, `flipping cell ${b.coords[i].map((v) => v + 1)} should fail`);
  }
});

test('live check on the solved state reports nothing', () => {
  const b = createBoard(example);
  const states = statesFromSolution(b, example.solution);
  const live = liveCheck(b, states);
  assert.equal(live.r1.length + live.overRooms.length + live.r4.length, 0);
});

test('R1: two adjacent black cells are reported', () => {
  const b = createBoard(example);
  const black = new Set([b.index([0, 0, 0, 0]), b.index([0, 0, 0, 1])]);
  const res = checkSolution(b, (i) => black.has(i));
  assert.equal(res.r1.length, 1);
});

test('R2: a white cell cut off by black cells is a separate group', () => {
  const b = createBoard(example);
  const corner = b.index([0, 0, 0, 0]);
  const black = new Set(b.neighbors[corner]);
  const groups = whiteComponents(b, (i) => black.has(i));
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[1], [corner]);
});

test('R4: an empty board has long runs; runs only count marked-white cells in live mode', () => {
  const b = createBoard(example);
  assert.ok(longRuns(b, () => true).length > 0);
  const states = new Uint8Array(b.n).fill(UNKNOWN);
  assert.equal(liveCheck(b, states).r4.length, 0);
  states.fill(WHITE);
  assert.ok(liveCheck(b, states).r4.length > 0);
});

test('R3: too many black cells in a clue room is reported live', () => {
  const p = structuredClone(example);
  p.rooms[1].clue = 0;
  const b = createBoard(p), states = new Uint8Array(b.n).fill(UNKNOWN);
  states[b.rooms[1].cells[0]] = BLACK;
  assert.deepEqual(liveCheck(b, states).overRooms, [1]);
});

test('invalid rooms are rejected', () => {
  const overlap = { ...example, rooms: [...example.rooms, { id: 'Z', min: [1, 1, 1, 1], max: [1, 1, 1, 1] }] };
  assert.throws(() => createBoard(overlap), /overlaps/);
  const missing = { ...example, rooms: example.rooms.slice(1) };
  assert.throws(() => createBoard(missing), /not in any room/);
  assert.throws(() => createBoard({ ...example, size: [5, 3, 3, 3] }), /size/);
});

test('every puzzle in puzzles/ loads and its solution (if any) is valid', () => {
  const index = load('index.json');
  for (const entry of index) {
    const p = load(entry.file);
    assert.equal(p.id, entry.id);
    const b = createBoard(p);
    if (p.solution) {
      const black = blackSetOf(b, p.solution);
      assert.ok(checkSolution(b, (i) => black.has(i)).ok, `${p.id} solution`);
    }
  }
  // no stray puzzle files missing from index.json
  const files = readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json');
  assert.deepEqual(files.sort(), index.map((e) => e.file).sort());
});

test('every puzzle has exactly one solution, and it is the one in the file', () => {
  for (const entry of load('index.json')) {
    const p = load(entry.file);
    const b = createBoard(p);
    const res = countSolutions(b, 2);
    assert.equal(res.count, 1, `${p.id}: ${res.count} solutions`);
    if (p.solution) {
      const black = blackSetOf(b, p.solution);
      assert.ok(res.solutions[0].every((v, i) => v === black.has(i)), `${p.id}: solver finds a different solution`);
    }
  }
});

test('solver: removing every number from a puzzle leaves more than one solution', () => {
  const p = load('nyumon-2222.json');
  const b = createBoard({ ...p, rooms: p.rooms.map(({ clue, ...r }) => r) });
  assert.ok(countSolutions(b, 2).count > 1);
});

test('Check button: undecided cells are not white, and room counts are caught when certain', () => {
  const p = load('nyumon-2222.json');
  const b = createBoard(p);
  const st = new Uint8Array(b.n); // all undecided
  let res = checkProgress(b, st);
  assert.ok(res.ok && !res.done, 'an empty board breaks no rule yet');
  // a numbered room with every cell white: too few black cells, certain
  const ri = b.rooms.findIndex((r) => r.clue > 0);
  for (let i = 0; i < b.n; i++) if (b.roomOf[i] === ri) st[i] = 2;
  res = checkProgress(b, st);
  assert.ok(res.r3.some((x) => x.room === ri), 'a finished room with too few black cells is flagged');
  // the solved board passes and is done
  const sol = statesFromSolution(b, p.solution);
  res = checkProgress(b, sol);
  assert.ok(res.ok && res.done);
});

test('hints: every step is right, and they solve each puzzle from an empty board', () => {
  for (const f of ['nyumon-2222.json', 'shokyu-3332.json', 'example-3333.json']) {
    const p = load(f), b = createBoard(p), sol = statesFromSolution(b, p.solution);
    const find = createHints(b, sol), st = new Uint8Array(b.n);
    for (let guard = 0; st.includes(0); guard++) {
      assert.ok(guard <= b.n, f + ': the hints stop moving on');
      const h = find(st);
      assert.ok(h.cells.length, f + ': ' + h.kind);
      for (const c of h.cells) { assert.equal(h.to, sol[c], `${f}: ${h.kind} at ${b.coords[c]}`); st[c] = h.to; }
    }
    assert.equal(find(st).kind, 'done');
    st[0] = sol[0] === 1 ? 2 : 1;
    const h = find(st);
    assert.ok(h.kind === 'wrong' && h.why.length === 1 && h.why[0] === 0);
  }
});

test('Standard generator: one answer, rooms of many shapes, the same puzzle from the same seed', () => {
  const make = (seed) => generate({ id: 't', size: [3, 3, 3, 3], keep: 0.25, layout: 'joined', seed, title: {} });
  for (let seed = 1; seed <= 12; seed++) {
    const p = make(seed), b = createBoard(p), sol = blackSetOf(b, p.solution);
    assert.ok(checkSolution(b, (i) => sol.has(i)).ok);
    assert.equal(countSolutions(b, 2).count, 1);
    const len = p.rooms.map((r) => r.max.map((v, a) => v - r.min[a] + 1));
    const alone = len.filter((e) => e[0] * e[1] === 1).reduce((n, e) => n + e[2] * e[3], 0);
    assert.ok(alone <= 3, 'squares that look alone in a slice: ' + alone);
    assert.ok(Math.max(...len.map((e) => e[0] * e[1] * e[2] * e[3])) <= 12);
    assert.deepEqual(make(seed), p);
  }
});

test('the answer count gives up at its budget, and says so', () => {
  const p = JSON.parse(JSON.stringify(example));
  p.rooms.forEach((r) => { delete r.clue; });
  assert.equal(countSolutions(createBoard(p), Infinity, 5).count, -1);
});
