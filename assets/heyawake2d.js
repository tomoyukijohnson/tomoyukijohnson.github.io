// A playable 2D Heyawake for the Heyawake article, drawn like the home page preview.
// Every "new puzzle" is generated here in the browser:
//   1. split a 6 x 6 board into rectangular rooms,
//   2. place black cells (never touching, white cells all connected, no white run across 3 rooms),
//   3. give the rooms their numbers, then drop some numbers while the puzzle can still be
//      solved with simple rules alone (no guessing). Solving by sound deductions only means the
//      solution is also the only one.
// Put <div data-heyawake2d></div> in a page, with assets/heyawake2d.css.
(() => {
  const W = 6, H = 6, N = W * H;
  const UNK = -1, WHITE = 0, BLACK = 1;
  const D = 40, PAD = 20, CR = 13, RPAD = 15, M = 8; // whole numbers: a 6 x 6 board is 256 x 256
  const NS = 'http://www.w3.org/2000/svg';

  const nbrs = Array.from({ length: N }, (_, i) => {
    const x = i % W, y = (i / W) | 0, out = [];
    if (x > 0) out.push(i - 1);
    if (x < W - 1) out.push(i + 1);
    if (y > 0) out.push(i - W);
    if (y < H - 1) out.push(i + W);
    return out;
  });
  const rnd = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---- rooms: rectangles, filled from the top left ----
  function makeRooms() {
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
        if (!free || w * h > 6 || (w * h === 1 && Math.random() < 0.6)) continue;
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

  // ---- the solver: simple rules only, each one a sure deduction ----
  // returns { st, steps } with st fully decided when solved, or null on a contradiction
  function solve(pz) {
    const { rooms, roomOf, spans } = pz;
    const st = new Int8Array(N).fill(UNK);
    let steps = 0;
    const set = (i, v) => { if (st[i] === v) return true; if (st[i] !== UNK) return false; st[i] = v; steps++; return true; };
    for (let round = 0; round < 200; round++) {
      const before = steps;
      // black cells: neighbors are white
      for (let i = 0; i < N; i++) if (st[i] === BLACK) for (const d of nbrs[i]) if (!set(d, WHITE)) return null;
      // numbered rooms: count, and every way the remaining black cells can go
      for (const r of rooms) {
        if (r.clue === null) continue;
        const unk = r.cells.filter((c) => st[c] === UNK);
        const need = r.clue - r.cells.filter((c) => st[c] === BLACK).length;
        if (need < 0 || need > unk.length) return null;
        if (!unk.length) continue;
        const always = unk.map(() => true), never = unk.map(() => true);
        let ways = 0;
        const pick = (k, left, chosen) => {
          if (left === 0) {
            ways++;
            unk.forEach((c, j) => { if (chosen.includes(c)) never[j] = false; else always[j] = false; });
            return;
          }
          for (let j = k; j <= unk.length - left; j++) {
            const c = unk[j];
            if (chosen.some((o) => nbrs[c].includes(o))) continue;
            chosen.push(c); pick(j + 1, left - 1, chosen); chosen.pop();
          }
        };
        pick(0, need, []);
        if (!ways) return null;
        for (let j = 0; j < unk.length; j++) {
          if (always[j] && !set(unk[j], BLACK)) return null;
          if (never[j] && !set(unk[j], WHITE)) return null;
        }
      }
      // a run that would cross 3 rooms needs a black cell: the last undecided one in it
      for (const sp of spans) {
        if (sp.some((c) => st[c] === BLACK)) continue;
        const unk = sp.filter((c) => st[c] === UNK);
        if (!unk.length) return null;
        if (unk.length === 1 && !set(unk[0], BLACK)) return null;
      }
      // white cells stay connected: a cell whose blackening would cut some white cell off is white
      if (!whitesConnected(st)) return null;
      if (steps === before) {
        for (let i = 0; i < N; i++) if (st[i] === UNK && !whitesConnected(st, i)) set(i, WHITE);
      }
      if (steps === before) break;
    }
    // a final check of the whole board, when it is fully decided
    if (st.every((v) => v !== UNK) && check(pz, st).length) return null;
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
  function generate() {
    for (let tries = 0; tries < 400; tries++) {
      const { rooms, roomOf } = makeRooms();
      if (rooms.length < 9 || rooms.length > 15) continue;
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
        for (const c of shuffle([...Array(N).keys()])) if (Math.random() < 0.45 && canBlack(s, c)) s[c] = BLACK;
        st = s;
      }
      if (!st) continue;
      const pz = { rooms, roomOf, spans };
      rooms.forEach((r) => { r.clue = r.cells.filter((c) => st[c] === BLACK).length; });
      if (check(pz, st).length) continue;
      const first = solve(pz);
      if (!first || first.st.some((v, i) => v !== st[i])) continue;
      // easy: drop up to a third of the numbers, only where the puzzle stays solvable
      let dropped = 0;
      for (const r of shuffle([...rooms])) {
        if (dropped >= Math.floor(rooms.length / 3)) break;
        const k = r.clue; r.clue = null;
        const res = solve(pz);
        if (res && res.st.every((v, i) => v === st[i])) dropped++;
        else r.clue = k;
      }
      return { ...pz, solution: st };
    }
    return null;
  }

  const TEXT = {
    ja: { fresh: '新しい問題', undo: '取り消し', reset: 'リセット', check: 'チェック', answer: '正解を表示', solved: '正解です！', good: 'ここまでルール違反はありません。',
      r1: '黒マスが隣り合っています。', r2: '白マスが分断されています。', r3: '部屋の数字と黒マスの数が合いません。', r4: '白マスの列が 3 つの部屋にまたがっています。', shown: '正解を表示しました。' },
    en: { fresh: 'New puzzle', undo: 'Undo', reset: 'Reset', check: 'Check', answer: 'Show solution', solved: 'Solved!', good: 'No rule broken so far.',
      r1: 'Two black cells touch.', r2: 'The white cells are cut apart.', r3: 'A room has the wrong number of black cells.', r4: 'A white run crosses 3 rooms.', shown: 'Solution shown.' },
  };
  const lang = () => (document.documentElement.lang.startsWith('en') ? 'en' : 'ja');

  function run(el) {
    let pz = null, st = null, undo = [], marks = new Set(), badRooms = new Set(), msg = '', msgKind = '';
    el.innerHTML = `<div class="hw-board"></div><p class="hw-msg" role="status" aria-live="polite"></p><div class="hw-bar">` +
      ['fresh', 'undo', 'reset', 'check', 'answer'].map((k) => `<button type="button" data-act="${k}"></button>`).join('') + '</div>';
    const board = el.querySelector('.hw-board'), msgEl = el.querySelector('.hw-msg');

    const label = () => {
      const t = TEXT[lang()];
      el.querySelectorAll('[data-act]').forEach((b) => { b.textContent = t[b.dataset.act]; });
      msgEl.textContent = msg ? (Array.isArray(msg) ? msg.map((k) => t[k]).join(' ') : t[msg]) : '';
      msgEl.className = 'hw-msg ' + msgKind;
    };
    new MutationObserver(label).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

    const draw = () => {
      const cx = (x) => M + PAD + x * D, cy = (y) => M + PAD + y * D;
      const PW = (W - 1) * D + 2 * PAD, PH = (H - 1) * D + 2 * PAD;
      let s = `<svg xmlns="${NS}" viewBox="0 0 ${PW + 2 * M} ${PH + 2 * M}" role="grid" aria-label="Heyawake">`;
      s += `<rect class="hw-panel" x="${M}" y="${M}" width="${PW}" height="${PH}" rx="6"/>`;
      pz.rooms.forEach((r, k) => {
        const x0 = cx(r.x0) - RPAD, y0 = cy(r.y0) - RPAD, x1 = cx(r.x1) + RPAD, y1 = cy(r.y1) + RPAD;
        s += `<rect class="hw-room${badRooms.has(k) ? ' bad' : ''}" x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="8"/>`;
      });
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          if (x + dx >= W || y + dy >= H) continue;
          const same = pz.roomOf[y * W + x] === pz.roomOf[(y + dy) * W + x + dx];
          s += `<line class="${same ? 'hw-edge' : 'hw-edge-x'}" x1="${cx(x)}" y1="${cy(y)}" x2="${cx(x + dx)}" y2="${cy(y + dy)}"/>`;
        }
      }
      for (let i = 0; i < N; i++) {
        const x = i % W, y = (i / W) | 0, r = pz.rooms[pz.roomOf[i]];
        const clue = r.clue !== null && r.cells[0] === i ? r.clue : null;
        const cls = ['hw-cell', st[i] === BLACK ? 'black' : st[i] === WHITE ? 'white' : '', marks.has(i) ? 'err' : ''].join(' ');
        s += `<g class="${cls}" data-i="${i}"><rect class="hw-hit" x="${cx(x) - D / 2}" y="${cy(y) - D / 2}" width="${D}" height="${D}"/>` +
          `<circle class="hw-disc" cx="${cx(x)}" cy="${cy(y)}" r="${CR}"/>` +
          (clue !== null ? `<text class="hw-clue" x="${cx(x)}" y="${cy(y) + 6}">${clue}</text>` : '') + '</g>';
      }
      board.innerHTML = s + '</svg>';
      label();
    };

    const say = (m, kind = '') => { msg = m; msgKind = kind; label(); };
    const clearMarks = () => { marks = new Set(); badRooms = new Set(); };
    const solvedNow = () => st.every((v) => v !== UNK) && !check(pz, st).length;

    const fresh = () => {
      pz = generate();
      st = new Int8Array(N).fill(UNK); undo = []; clearMarks(); say('');
      draw();
    };

    board.addEventListener('click', (e) => {
      const g = e.target.closest('.hw-cell');
      if (!g || !pz) return;
      const i = Number(g.dataset.i);
      // tap: undecided -> black -> white -> undecided, as in 4D Heyawake
      const next = st[i] === UNK ? BLACK : st[i] === BLACK ? WHITE : UNK;
      undo.push([i, st[i]]);
      st[i] = next;
      clearMarks();
      say(solvedNow() ? 'solved' : '', solvedNow() ? 'ok' : '');
      draw();
    });
    el.querySelector('.hw-bar').addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      if (act === 'fresh') fresh();
      if (act === 'undo' && undo.length) { const [i, v] = undo.pop(); st[i] = v; clearMarks(); say(''); draw(); }
      if (act === 'reset') { undo = []; st.fill(UNK); clearMarks(); say(''); draw(); }
      if (act === 'answer') { undo = []; st = Int8Array.from(pz.solution); clearMarks(); say('shown', 'ok'); draw(); }
      if (act === 'check') {
        clearMarks();
        // only decided cells are judged: an undecided cell is never counted as a mistake
        const decided = Int8Array.from(st, (v) => (v === UNK ? WHITE : v));
        const res = check(pz, decided).filter((r) => {
          if (r.rule === 3) return pz.rooms[r.room].cells.filter((c) => st[c] === BLACK).length > pz.rooms[r.room].clue
            || pz.rooms[r.room].cells.every((c) => st[c] !== UNK);
          if (r.rule === 2 || r.rule === 4) return r.cells.every((c) => st[c] !== UNK);
          return true;
        });
        for (const r of res) { r.cells.forEach((c) => marks.add(c)); if (r.rule === 3) badRooms.add(r.room); }
        const rules = [...new Set(res.map((r) => r.rule))].sort();
        if (solvedNow()) say('solved', 'ok');
        else say(rules.length ? rules.map((n) => 'r' + n) : 'good', rules.length ? 'err' : 'ok');
        draw();
      }
    });
    fresh();
  }

  for (const el of document.querySelectorAll('[data-heyawake2d]')) run(el);
})();
