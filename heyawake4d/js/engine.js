// Rule engine for 4D Heyawake. Pure logic, no DOM: runs in the browser and in Node.
//
// Internally coordinates are 0-indexed [x, y, z, w]; the puzzle JSON is 1-indexed.
// Cell index: i = x + sx*(y + sy*(z + sz*w)).

import { darkRoomColors } from './palette.js?v=202612230350';

export const UNKNOWN = 0;
export const BLACK = 1;
export const WHITE = 2;

export const MAX_AXIS = 4;

export function createBoard(puzzle) {
  const size = (puzzle.size || []).map(Number);
  if (size.length !== 4 || size.some((s) => !Number.isInteger(s) || s < 1 || s > MAX_AXIS)) {
    throw new Error(`size must be four integers between 1 and ${MAX_AXIS}`);
  }
  const [sx, sy, sz] = size;
  const stride = [1, sx, sx * sy, sx * sy * sz];
  const n = stride[3] * size[3];

  const coords = new Array(n);
  for (let i = 0; i < n; i++) {
    coords[i] = [0, 1, 2, 3].map((a) => Math.floor(i / stride[a]) % size[a]);
  }
  const index = (c) => c[0] + c[1] * stride[1] + c[2] * stride[2] + c[3] * stride[3];
  const inBounds = (c) => c.every((v, a) => Number.isInteger(v) && v >= 0 && v < size[a]);

  // Rooms: axis-aligned boxes that must partition the board.
  const roomOf = new Int16Array(n).fill(-1);
  const rooms = (puzzle.rooms || []).map((r, ri) => {
    const min = r.min.map((v) => v - 1);
    const max = r.max.map((v) => v - 1);
    if (!inBounds(min) || !inBounds(max) || min.some((v, a) => v > max[a])) {
      throw new Error(`room ${r.id}: min/max out of range`);
    }
    const cells = [];
    for (let w = min[3]; w <= max[3]; w++)
      for (let z = min[2]; z <= max[2]; z++)
        for (let y = min[1]; y <= max[1]; y++)
          for (let x = min[0]; x <= max[0]; x++) {
            const i = index([x, y, z, w]);
            if (roomOf[i] !== -1) {
              throw new Error(`room ${r.id} overlaps room ${puzzle.rooms[roomOf[i]].id}`);
            }
            roomOf[i] = ri;
            cells.push(i);
          }
    const clue = r.clue === undefined || r.clue === null ? null : Number(r.clue);
    return {
      id: String(r.id),
      min,
      max,
      fill: r.fill || '#dddddd',
      edge: r.edge || '#555555',
      dark: darkRoomColors(r.fill || '#dddddd'), // { fill, edge } in dark mode
      clue,
      cells,
      anchor: index(min), // the clue is displayed on this cell
    };
  });
  const uncovered = roomOf.indexOf(-1);
  if (uncovered !== -1) {
    throw new Error(`cell ${fmt(coords[uncovered])} is not in any room`);
  }

  // Adjacency: differ by exactly 1 in exactly one coordinate.
  const neighbors = Array.from({ length: n }, () => []);
  const pairs = []; // [i, j, axis] with j = i + stride[axis]
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < 4; a++) {
      if (coords[i][a] + 1 < size[a]) {
        const j = i + stride[a];
        pairs.push([i, j, a]);
        neighbors[i].push(j);
        neighbors[j].push(i);
      }
    }
  }

  // Lines: vary one coordinate, fix the other three.
  const lines = [];
  for (let a = 0; a < 4; a++) {
    for (let i = 0; i < n; i++) {
      if (coords[i][a] !== 0) continue;
      const cells = [];
      for (let k = 0; k < size[a]; k++) cells.push(i + k * stride[a]);
      // Consecutive runs of the same room along the line.
      const segments = [];
      cells.forEach((c, pos) => {
        const last = segments[segments.length - 1];
        if (last && last.room === roomOf[c]) last.to = pos;
        else segments.push({ room: roomOf[c], from: pos, to: pos });
      });
      lines.push({ axis: a, cells, segments });
    }
  }

  return { id: puzzle.id, size, stride, n, coords, index, roomOf, rooms, neighbors, pairs, lines };
}

export function fmt(c) {
  return `(${c.map((v) => v + 1).join(', ')})`;
}

// ---- individual rules -----------------------------------------------------
// `isBlack(i)` decides which cells count as shaded.

// R1: adjacent black pairs.
export function adjacentBlackPairs(board, isBlack) {
  return board.pairs.filter(([i, j]) => isBlack(i) && isBlack(j));
}

// R2: connected groups of non-black cells. One group (or none) means R2 holds.
export function whiteComponents(board, isBlack) {
  const seen = new Uint8Array(board.n);
  const groups = [];
  for (let s = 0; s < board.n; s++) {
    if (seen[s] || isBlack(s)) continue;
    const group = [s];
    seen[s] = 1;
    for (let q = 0; q < group.length; q++) {
      for (const j of board.neighbors[group[q]]) {
        if (!seen[j] && !isBlack(j)) {
          seen[j] = 1;
          group.push(j);
        }
      }
    }
    groups.push(group);
  }
  groups.sort((a, b) => b.length - a.length);
  return groups;
}

export function roomBlackCounts(board, isBlack) {
  return board.rooms.map((r) => r.cells.reduce((s, i) => s + (isBlack(i) ? 1 : 0), 0));
}

// R4: for every three consecutive rooms A, B, C along a line, the cells from the
// last cell of A to the first cell of C must contain a black cell.
// `isOpen(i)` says which cells count as not black (for live feedback that is
// "marked white"; for the full check it is "not black").
export function longRuns(board, isOpen) {
  const runs = [];
  board.lines.forEach((line, li) => {
    const segs = line.segments;
    for (let k = 0; k + 2 < segs.length; k++) {
      const cells = line.cells.slice(segs[k].to, segs[k + 2].from + 1);
      if (cells.every(isOpen)) runs.push({ line: li, axis: line.axis, cells });
    }
  });
  return runs;
}

// ---- combined checks ------------------------------------------------------

// Full check of a set of black cells. Unknown cells count as not black.
export function checkSolution(board, isBlack) {
  const r1 = adjacentBlackPairs(board, isBlack);
  const groups = whiteComponents(board, isBlack);
  const r2 = groups.length > 1 ? groups : [];
  const counts = roomBlackCounts(board, isBlack);
  const r3 = board.rooms
    .map((r, ri) => ({ room: ri, count: counts[ri], clue: r.clue }))
    .filter((x) => x.clue !== null && x.count !== x.clue);
  const r4 = longRuns(board, (i) => !isBlack(i));
  return { ok: !r1.length && !r2.length && !r3.length && !r4.length, r1, r2, r3, r4 };
}

// The Check button: only mistakes that are already certain. Undecided cells are not
// counted as white:
//  R1  two black cells side by side.
//  R2  the not-black cells (white and undecided) fall apart: no filling-in can join them.
//  R3  a room with more black cells than its number, or too few black and undecided
//      cells left to reach it (so a finished room with the wrong count is caught too).
//  R4  a run of cells already marked white across 3 or more rooms.
// done: no undecided cell is left (then this is the same as checkSolution).
export function checkProgress(board, states) {
  const isBlack = (i) => states[i] === BLACK;
  const r1 = adjacentBlackPairs(board, isBlack);
  const groups = whiteComponents(board, isBlack);
  const r2 = groups.length > 1 ? groups : [];
  const counts = roomBlackCounts(board, isBlack);
  const open = new Array(board.rooms.length).fill(0);
  for (let i = 0; i < board.n; i++) if (states[i] === UNKNOWN) open[board.roomOf[i]]++;
  const r3 = board.rooms
    .map((r, ri) => ({ room: ri, count: counts[ri], clue: r.clue }))
    .filter((x) => x.clue !== null && (x.count > x.clue || x.count + open[x.room] < x.clue));
  const r4 = longRuns(board, (i) => states[i] === WHITE);
  const done = open.every((k) => k === 0);
  return { ok: !r1.length && !r2.length && !r3.length && !r4.length, done, r1, r2, r3, r4 };
}

// Live feedback while playing: only definite mistakes.
export function liveCheck(board, states) {
  const isBlack = (i) => states[i] === BLACK;
  const counts = roomBlackCounts(board, isBlack);
  return {
    r1: adjacentBlackPairs(board, isBlack),
    overRooms: board.rooms
      .map((r, ri) => ri)
      .filter((ri) => board.rooms[ri].clue !== null && counts[ri] > board.rooms[ri].clue),
    r4: longRuns(board, (i) => states[i] === WHITE),
    counts,
  };
}

export function statesFromSolution(board, solution) {
  const states = new Uint8Array(board.n).fill(WHITE);
  for (const c of solution) states[board.index(c.map((v) => v - 1))] = BLACK;
  return states;
}
