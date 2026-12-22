// Double Heyawake: the two known puzzles, and many seeds of every level.
// node tools/tests/double-heyawake.test.mjs [seeds per level, 100] [level] [first seed, 0]
import '../../assets/double-heyawake-engine.js';
const { LEVELS, engineFor, puzzleFor, pack, unpack } = globalThis.DoubleHeyawake;
const n = null;
const KNOWN = [
  { orange: [[0,0,1,1,n],[2,0,3,1,2],[4,0,5,1,n],[6,0,9,2,n],[0,2,2,3,n],[3,2,4,2,n],[5,2,5,4,n],[3,3,4,5,n],[6,3,7,6,n],[8,3,9,4,n],[0,4,1,6,1],[2,4,2,5,n],[5,5,5,6,n],[8,5,9,6,n],[2,6,3,8,n],[4,6,4,8,n],[0,7,1,9,n],[5,7,7,8,n],[8,7,9,8,n],[2,9,4,9,2],[5,9,8,9,n],[9,9,9,9,1]],
    violet: [[0,0,2,0,n],[3,0,5,3,n],[6,0,7,0,n],[8,0,9,3,n],[0,1,0,2,n],[1,1,2,3,n],[6,1,7,2,n],[0,3,0,5,0],[6,3,7,3,0],[1,4,3,6,n],[4,4,6,5,n],[7,4,9,6,n],[0,6,0,8,n],[4,6,5,8,n],[6,6,6,7,n],[1,7,3,9,2],[7,7,9,8,2],[6,8,6,9,n],[0,9,0,9,n],[4,9,4,9,n],[5,9,5,9,n],[7,9,9,9,n]],
    solution: ["..#...#...","#..#....#.","..#..#.#..",".#..#...#.","...#..#..#","..#..#....","#..#..#.#.","....#..#.#",".#...#....","..#.#..#.#"] },
  { orange: [[0,0,3,1,n],[4,0,7,1,n],[8,0,9,3,n],[0,2,0,4,n],[1,2,4,3,n],[5,2,7,4,n],[1,4,3,5,2],[4,4,4,7,n],[8,4,9,6,n],[0,5,0,6,n],[5,5,6,5,n],[7,5,7,6,n],[1,6,3,9,n],[5,6,6,9,3],[0,7,0,7,n],[7,7,8,9,n],[9,7,9,9,2],[0,8,0,9,n],[4,8,4,9,0]],
    violet: [[0,0,2,0,n],[3,0,3,2,n],[4,0,6,0,1],[7,0,9,1,n],[0,1,2,1,n],[4,1,5,2,n],[6,1,6,3,n],[0,2,2,2,1],[7,2,9,4,1],[0,3,2,4,n],[3,3,4,4,n],[5,3,5,6,n],[6,4,6,5,0],[0,5,2,8,n],[3,5,4,7,n],[7,5,9,6,n],[6,6,6,9,n],[5,7,5,9,n],[7,7,8,9,n],[9,7,9,8,n],[3,8,4,9,n],[0,9,1,9,n],[2,9,2,9,n],[9,9,9,9,n]],
    solution: ["#..#..#...",".#..#..#.#","..#..#....","#..#..#...","..#..#..#.",".#..#..#..","...#..#...","#...#..#.#","...#..#...",".#...#...#"] },
];
let bad = 0;
const ok = (c, what) => { if (!c) { bad++; console.log('FAIL', what); } };
KNOWN.forEach((k, j) => {
  const E = engineFor(10, 10), sol = Int8Array.from([...k.solution.join('')], (c) => (c === '#' ? 1 : 0));
  const pz = E.puzzle(k.orange, k.violet, sol);
  ok(!E.breaks(pz, sol).length, `known ${j + 1}: the solution keeps every rule`);
  const found = [], c = E.count(pz, { found });
  ok(c === 1 && found[0].every((v, i) => v === sol[i]), `known ${j + 1}: exactly one answer (${c})`);
  const st = E.blank(); E.propagate(pz, st);
  const r = E.solve(pz, { fine: true });
  console.log(`known ${j + 1}: answers ${c}; basic techniques decide ${st.filter((v) => v >= 0).length} cells; assumptions ${r.trials}, solved ${E.full(r.st)}`);
});
const M = Number(process.argv[2] ?? 100);
if (!M) process.exit(bad ? 1 : 0);
for (const lv of (process.argv[3] ? [process.argv[3]] : Object.keys(LEVELS))) {
  const L = LEVELS[lv], E = engineFor(L.W, L.H), ms = [], trials = [], clues = [], longest = [], alone = [];
  const S0 = Number(process.argv[4] ?? 0);
  for (let s = S0; s < S0 + M; s++) {
    const id = (s * 9973 + 17) % 102400, t0 = performance.now(), pz = puzzleFor(id, lv);
    ms.push(performance.now() - t0);
    trials.push(pz.rate.trials); longest.push(pz.rate.longest);
    const name = `${lv} seed ${id}: `, num = pz.layers.map((l) => l.rooms.filter((r) => r.clue !== null).length);
    clues.push(num[0] + num[1]);
    ok(!E.breaks(pz, pz.solution).length, name + 'solution');
    ok(E.count(pz) === 1, name + 'one answer');
    ok(num[0] > 0 && num[1] > 0, name + 'numbers of both colors');
    for (const only of [0, 1]) {
      const d = E.decided(pz, only) / (L.W * L.H); alone.push(d * 100);
      ok(d <= 0.4 && E.count(pz, { only, limit: 20 }) === 20, name + 'one color alone is not enough');
    }
    const own = new Set(pz.layers[0].rooms.map((r) => r.cells.join())), tl = new Set(pz.layers[0].rooms.filter((r) => r.clue !== null).map((r) => r.cells[0]));
    ok(pz.layers[1].rooms.filter((r) => own.has(r.cells.join())).length <= 1, name + 'at most one shared room');
    ok(!pz.layers[1].rooms.some((r) => r.clue !== null && tl.has(r.cells.at(-1))), name + 'no two numbers in one cell');
    if (M <= 100) ok(JSON.stringify(pack(puzzleFor(id, lv))) === JSON.stringify(pack(pz)), name + 'same seed, same puzzle');
    ok(JSON.stringify(pack(unpack(pack(pz)))) === JSON.stringify(pack(pz)), name + 'pack');
    // the hints alone lead to the answer, without ever giving a cell away
    const st = E.blank(); let guard = 0, gave = 0;
    while (!E.full(st) && guard++ < 200) { const h = E.findHint(pz, st); if (h.kind === 'give') gave++; for (const c of h.cells) st[c] = h.to; }
    ok(!gave && st.every((v, i) => v === pz.solution[i]), name + 'hints');
  }
  const q = (a, p) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))];
  const say = (a, d = 0) => `median ${q(a, 0.5).toFixed(d)}, range ${q(a, 0).toFixed(d)} to ${q(a, 1).toFixed(d)}`;
  if (process.env.RAW) console.log('RAW ' + JSON.stringify({ ms, clues, trials, longest }));
  console.log(`${lv} ${L.W}x${L.H}, ${M} seeds\n  ms: ${say(ms)}, 90% under ${q(ms, 0.9).toFixed(0)}\n  numbers: ${say(clues)}\n  assumptions: ${say(trials)}\n  longest contradiction: ${say(longest)} cells\n  % of cells one color alone settles: ${say(alone)}`);
}
console.log(bad ? bad + ' failed' : 'all passed');
process.exit(bad ? 1 : 0);
