// The next sure step from the player's board, with its reason (pure, no DOM).
// The same ideas, in the same order, as the hints of Heyawake (assets/heyawake2d.js).
//   { kind, cells (to decide), to (BLACK / WHITE), why (cells to ring), room (index or -1), trap (cells to flash), k }
import { UNKNOWN, BLACK, WHITE } from './engine.js?v=202612250716';

export function createHints(board, solution) {
  const { n, neighbors: nbrs, rooms } = board;

  // R4: from the last cell of one room to the first cell of the room after next, along a line
  const spans = [];
  for (const { cells, segments: g } of board.lines) {
    for (let k = 0; k + 2 < g.length; k++) {
      const sp = cells.slice(g[k].to, g[k + 2].from + 1);
      spans.push(sp);
    }
  }
  const numbered = rooms.map((r, k) => ({ k, clue: r.clue, cells: r.cells })).filter((r) => r.clue !== null);

  // would every white cell still be joined to the others with a black cell at i?
  function connected(st, i = -1) {
    let start = -1;
    for (let c = 0; c < n && start < 0; c++) if (st[c] === WHITE && c !== i) start = c;
    if (start < 0) return true;
    const seen = new Uint8Array(n), q = [start];
    seen[start] = 1;
    for (let h = 0; h < q.length; h++) for (const d of nbrs[q[h]]) if (!seen[d] && d !== i && st[d] !== BLACK) { seen[d] = 1; q.push(d); }
    for (let c = 0; c < n; c++) if (st[c] === WHITE && c !== i && !seen[c]) return false;
    return true;
  }

  // fill in what the rules force, in place; false when they contradict each other
  function propagate(st) {
    const set = (c, v) => {
      if (st[c] === v) return true;
      if (st[c] !== UNKNOWN) return false;
      st[c] = v;
      changed = true;
      return v !== BLACK || nbrs[c].every((d) => set(d, WHITE));
    };
    let changed = true;
    for (let c = 0; c < n; c++) if (st[c] === BLACK && !nbrs[c].every((d) => set(d, WHITE))) return false;
    while (changed) {
      changed = false;
      for (const r of numbered) {
        const unk = r.cells.filter((c) => st[c] === UNKNOWN);
        const need = r.clue - r.cells.filter((c) => st[c] === BLACK).length;
        if (need < 0 || need > unk.length) return false;
        if (unk.length && need === 0) { for (const c of unk) if (!set(c, WHITE)) return false; }
        else if (unk.length && need === unk.length) { for (const c of unk) if (!set(c, BLACK)) return false; }
      }
      for (const sp of spans) {
        let free = -1, count = 0;
        if (sp.some((c) => { if (st[c] === UNKNOWN) { free = c; count++; } return st[c] === BLACK; })) continue;
        if (!count || (count === 1 && !set(free, BLACK))) return false;
      }
      if (changed) continue; // the slower check only when the quick ones are done
      if (!connected(st)) return false;
      for (let c = 0; c < n; c++) if (st[c] === UNKNOWN && !connected(st, c) && !set(c, WHITE)) return false;
    }
    return true;
  }

  // propagate, plus one assumption at a time; false when even that ends in a contradiction
  function probe(st, until) {
    if (!propagate(st)) return false;
    for (let again = true; again;) {
      again = false;
      for (let c = 0; c < n; c++) {
        if (st[c] !== UNKNOWN) continue;
        if (performance.now() > until) return true;
        for (const v of [BLACK, WHITE]) {
          const t = st.slice();
          t[c] = v;
          if (propagate(t)) continue;
          st[c] = v === BLACK ? WHITE : BLACK;
          if (!propagate(st)) return false;
          again = true;
          break;
        }
      }
    }
    return true;
  }

  // the area a black cell at i would wall off, with its black walls and i itself
  function trapOf(st, i) {
    const seen = new Set([i]), groups = [];
    for (const s of nbrs[i]) {
      if (seen.has(s) || st[s] === BLACK) continue;
      const g = [s];
      seen.add(s);
      for (let h = 0; h < g.length; h++) for (const d of nbrs[g[h]]) if (!seen.has(d) && st[d] !== BLACK) { seen.add(d); g.push(d); }
      if (g.some((c) => st[c] === WHITE)) groups.push(g);
    }
    groups.sort((a, b) => b.length - a.length);
    const area = groups.slice(1).flat(), walls = new Set();
    for (const c of area) for (const d of nbrs[c]) if (st[d] === BLACK) walls.add(d);
    return [...area, ...walls, i];
  }

  return function findHint(st) {
    const H = (o) => ({ cells: [], why: [], room: -1, trap: [], ...o });
    const all = [...Array(n).keys()];
    const wrong = all.filter((c) => st[c] !== UNKNOWN && st[c] !== solution[c]);
    if (wrong.length) return H({ kind: 'wrong', why: wrong });
    const open = all.filter((c) => st[c] === UNKNOWN);
    if (!open.length) return H({ kind: 'done' });
    // 1. next to a black cell
    for (const i of all) if (st[i] === BLACK) {
      const u = nbrs[i].filter((d) => st[d] === UNKNOWN);
      if (u.length) return H({ kind: 'r1', cells: u, to: WHITE, why: [i] });
    }
    // 2. a room that has its number already, or needs all its free cells
    const left = numbered.map((r) => ({ ...r, unk: r.cells.filter((c) => st[c] === UNKNOWN), need: r.clue - r.cells.filter((c) => st[c] === BLACK).length })).filter((r) => r.unk.length);
    for (const r of left) {
      if (r.need === 0) return H({ kind: r.clue === 0 ? 'zero' : 'full', cells: r.unk, to: WHITE, room: r.k, k: r.clue });
      if (r.need === r.unk.length) return H({ kind: 'all', cells: r.unk, to: BLACK, room: r.k, k: r.clue });
    }
    // 3. a white line that would cross 3 rooms
    for (const sp of spans) {
      if (sp.some((c) => st[c] === BLACK)) continue;
      const u = sp.filter((c) => st[c] === UNKNOWN);
      if (u.length === 1) return H({ kind: 'r4', cells: u, to: BLACK, why: sp.filter((c) => c !== u[0]) });
    }
    // 4. every way the room's black cells can go
    for (const r of left) {
      const always = new Set(r.unk), ever = new Set();
      let budget = 20000;
      const pick = (from, need, chosen) => {
        if (--budget < 0) return;
        if (!need) { for (const c of r.unk) if (chosen.includes(c)) ever.add(c); else always.delete(c); return; }
        for (let j = from; j <= r.unk.length - need; j++) {
          if (!chosen.some((o) => nbrs[o].includes(r.unk[j]))) pick(j + 1, need - 1, [...chosen, r.unk[j]]);
        }
      };
      pick(0, r.need, []);
      if (budget < 0) continue;
      const w = r.unk.filter((c) => !ever.has(c));
      if (always.size) return H({ kind: 'waysB', cells: [...always], to: BLACK, room: r.k, k: r.clue });
      if (w.length) return H({ kind: 'waysW', cells: w, to: WHITE, room: r.k, k: r.clue });
    }
    // 5. a black cell here would wall white cells off
    for (const i of open) if (!connected(st, i)) return H({ kind: 'r2', cells: [i], to: WHITE, why: [i], trap: trapOf(st, i) });
    // 6. one assumption, then 7. an assumption inside it (given up after a moment)
    const until = performance.now() + 700;
    for (const [kind, bad] of [['try', propagate], ['try2', (t) => probe(t, until)]]) {
      for (const i of open) for (const v of [BLACK, WHITE]) {
        if (kind === 'try2' && performance.now() > until) break;
        const t = Uint8Array.from(st);
        t[i] = v;
        if (!bad(t)) return H({ kind: kind + (v === BLACK ? 'B' : 'W'), cells: [i], to: v === BLACK ? WHITE : BLACK, why: [i] });
      }
    }
    // nothing left: give one cell of the answer
    return H({ kind: 'give', cells: [open[0]], to: solution[open[0]] });
  };
}
