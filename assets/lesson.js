// The first lesson: tiny boards that teach one rule at a time, by pressing cells.
//   <button data-lesson="plain | double | four"> opens it (Heyawake, Double Heyawake, 4D Heyawake);
//   4D Heyawake also opens it by itself on a first visit (heyawake4d/js/main.js).
// In Heyawake it is one 5 x 5 puzzle, solved together from the first cell to the last (WALK).
// In the other two every step is a small position. Only the blue cells can be pressed. A step is done when the
// board follows all the rules, so the same checks run in all three games, in 2 or 4 dimensions.
// While it is open the games stop their clock: they listen for the event 'lesson' on document.
(() => {
  const CLICK = matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click';
  const v = (c) => `<var>${{ x: '\u{1D465}', y: '\u{1D466}', z: '\u{1D467}', w: '\u{1D464}' }[c]}</var>`;
  const X = v('x'), Y = v('y'), Z = v('z'), W4 = v('w');

  // ---- the steps ----
  // Cells are written 'xy' or 'xyzw', counted from 1. rooms: [first cell, last cell, number], with
  // the letters A, B, C... and a hue in 4D. b: black from the start, open: blue, the rest is white.
  // white: this cell must be made white to finish. blacks: how many black cells to finish.
  // center + picks: find these neighbors. line: the red line to stop. In the texts a line may
  // break only at a |.
  const R1 = {
    h: ['黒マスは|隣り合わない', 'Black cells|never touch'],
    p: ['この部屋の|黒マスは 2 個。|もう 1 個は|どこだろう。', 'This room has|2 black cells.|Where is|the other one?'],
    ok: ['斜めなら|隣ではない。', 'A diagonal cell|is not a neighbor.'],
    size: '33', b: ['11'], open: ['21', '12', '22'],
  };
  const R2 = {
    h: ['白マスは|ひとつながり', 'White cells|stay connected'],
    p: ['青いマスは|黒だろうか、|白だろうか。|試してみよう。', 'Is the blue cell|black or white?|Try it.'],
    shut: ['黄色のマスが閉じ込められた。|もう一度押すと白。', `The yellow cell is shut in.|${CLICK} again for white.`],
    ok: ['白なら、|どの白マスも|つながっている。', 'Now every white cell|is connected.'],
    size: '33', b: ['21'], open: ['12'], white: ['12'],
  };
  // Heyawake: one whole puzzle, solved together. Every step says why, frames the cells to press and
  // what to make of them. want: the cells to press and their colors. then: cells that follow by
  // themselves. half: a white cell is still black (after a short rest). no: a wrong color, by cell
  // or for all ('*'). line: the red line. rule: its number in the rules on the page.
  const TAP = CLICK.toLowerCase();
  const WALK = {
    size: '55', b: [], open: 'all',
    rooms: [['11', '32', 1], ['41', '43', 0], ['51', '51', 1], ['52', '53', 1], ['13', '15', 2], ['23', '35'], ['44', '55', 0]],
    steps: [
      {
        h: ['マスを押してみよう', 'Try the cells'],
        p: ['へやわけは、|どのマスも|黒か白に塗るパズル。|水色は、|まだ決めていないマス。', 'In Heyawake, every cell|ends up black or white.|Light blue means|not decided yet.'],
        go: ['好きなマスを|何回か押そう。', `${CLICK} any cell|a few times.`],
        free: { b: ['1 回押すと黒。|もう 1 回押すと？', `1 ${TAP} makes it black.|And once more?`], w: ['2 回押すと白。', `2 ${TAP}s make it white.`], u: ['3 回押すと、|もとに戻る。', `3 ${TAP}s undo it.`] },
      },
      {
        h: ['ルールは 4 つ', 'There are 4 rules'],
        list: [['黒マスは隣り合わない。', '白マスはひとつながり。', '数字は、部屋の黒マスの数。', '白い直線は 2 部屋まで。'], ['Black cells never touch.', 'White cells stay connected.', 'Numbers count black cells.', 'White lines cross at most 2 rooms.']],
        go: ['覚えなくて大丈夫。|1 つずつ使っていこう。', 'We will use them one by one.'],
      },
      {
        rule: 3, h: ['0 の部屋は全部白', 'A 0 room is all white'],
        p: ['オレンジの枠 1 つが|「部屋」。|数字は、|その部屋の黒マスの数。|0 なら、|黒マスは 1 つもない。', 'Each orange box is a room.|Its number counts|the black cells inside.|0 means there are none.'],
        go: ['青い枠の 3 マスを|白にしよう。|（2 回ずつ押す）', `Make the 3 framed cells white.|(2 ${TAP}s each)`],
        want: '41w 42w 43w', then: '44w 54w 45w 55w', frame: ['41', '43'],
        half: ['0 の部屋に黒は置けない。|もう 1 回押すと白。', `No black in a 0 room.|${CLICK} again for white.`],
        ok: ['右下の 0 の部屋も、|同じように全部白。', 'The other 0 room|is all white too.'],
      },
      {
        rule: 3, h: ['1 マスだけの部屋に 1', 'A 1 in a single cell'],
        p: ['右上の部屋は|1 マスしかない。|数字は 1 なので、|このマスが黒に決まる。', 'The top right room|has just one cell,|and its number is 1.|So that cell must be black.'],
        go: ['枠のマスを|黒にしよう。|（1 回押す）', `Make the framed cell black.|(1 ${TAP})`],
        want: '51b', frame: ['51', '51'],
        no: { '*': ['白だと、黒マスが 0 個。|もう 2 回押すと黒。', `White leaves 0 black cells.|${CLICK} twice more for black.`] },
        ok: ['数字どおり、|黒マスが 1 個になった。', 'Now the room has|its 1 black cell.'],
      },
      {
        rule: 1, h: ['黒マスの隣は白', 'Next to black is white'],
        p: ['黒マスは、|縦にも横にも|隣り合わない。|だから、黒マスの|上下左右は必ず白。', 'Black cells never touch,|across or down.|So every neighbor|of a black cell is white.'],
        go: ['枠のマスを|白にしよう。', 'Make the framed cell white.'],
        want: '52w', frame: ['52', '52'],
        half: ['黒マスが隣り合った。|もう 1 回押すと白。', `Two black cells touch.|${CLICK} again for white.`],
        ok: ['左のマスは、|もう白になっている。', 'The cell on the left|is already white.'],
      },
      {
        rule: 3, h: ['3 マスに黒が 2 個', '2 black cells out of 3'],
        p: ['左下の部屋は 3 マスで、|黒マスは 2 個。|隣り合わないように|置くには、|黒、白、黒と|並べるしかない。', 'This room has 3 cells,|2 of them black.|They cannot touch, so it is|black, white, black.'],
        go: ['上と下を黒、|真ん中を白にしよう。', 'Top and bottom black,|middle white.'],
        want: '13b 14w 15b', frame: ['13', '15'],
        half: ['真ん中が黒だと、2 個目を置けない。|もう 1 回押すと白。', `Then no 2nd black cell fits.|${CLICK} again for white.`],
        no: { '*': ['ここが白だと、2 個置けない。|もう 2 回押すと黒。', `White here leaves no room for 2.|${CLICK} twice more for black.`] },
        ok: ['3 マスに 2 個なら、|いつもこの形になる。', '2 in a row of 3|always looks like this.'],
      },
      {
        rule: 1, h: ['増えた黒マスの隣も白', 'Next to the new black cells'],
        p: ['黒マスが|2 つ増えた。|さっきと同じで、|その隣は|全部白になる。', 'There are 2 new black cells.|As before, all their neighbors|must be white.'],
        go: ['枠の 3 マスを|白にしよう。', 'Make the 3 framed cells white.'],
        want: '12w 23w 25w', frame: ['12', '12', '23', '23', '25', '25'],
        half: ['黒マスが隣り合った。|もう 1 回押すと白。', `Two black cells touch.|${CLICK} again for white.`],
        ok: ['黒マスを置いたら、|すぐに隣を白にするとよい。', 'A good habit: after each black cell,|make its neighbors white.'],
      },
      {
        rule: 4, h: ['白い直線は 2 部屋まで', 'White lines: 2 rooms at most'],
        p: ['白マスがまっすぐ並んで、|3 つの部屋を|またいではいけない。|赤い直線のうち、|右の 2 部屋は|もう白になっている。', 'A straight line of white cells|may not run through 3 rooms.|On the red line,|2 rooms are already white.'],
        go: ['枠のマスを黒にして、|直線を切ろう。', 'Make the framed cell black.'],
        want: '32b', then: '22w 31w 33w', frame: ['32', '32'], line: ['32', '52'],
        no: { '*': ['白だと、3 部屋をまたぐ。|もう 2 回押すと黒。', `White runs through 3 rooms.|${CLICK} twice more for black.`] },
        ok: ['直線が切れた。|黒マスの隣も白になる。', 'The line is cut, and|the neighbors turn white.'],
      },
      {
        rule: 4, h: ['もう一度、直線を切る', 'Cut another line'],
        p: ['上から 3 行目も同じ形。|左の 2 部屋が|もう白なので、|右の部屋まで白だと、|3 部屋をまたいでしまう。', 'Row 3 is the same:|the 2 rooms on the left|are already white,|so the last cell|cannot be white too.'],
        go: ['枠のマスを|黒にしよう。', 'Make the framed cell black.'],
        want: '53b', frame: ['53', '53'], line: ['33', '53'],
        no: { '*': ['白だと、3 部屋をまたぐ。|もう 2 回押すと黒。', `White runs through 3 rooms.|${CLICK} twice more for black.`] },
        ok: ['この部屋の数字 1 も、|これでそろった。', 'That also completes|the 1 of this room.'],
      },
      {
        rule: 3, h: ['数がそろったら残りは白', 'The rest is white'],
        p: ['左上の部屋の数字は 1。|黒マスはもう 1 個あるので、|これ以上は置けない。', 'The top left room|has the number 1|and already 1 black cell.|No more can go in.'],
        go: ['残りの 2 マスを|白にしよう。', 'Make the other 2 cells white.'],
        want: '11w 21w', frame: ['11', '21'],
        half: ['黒マスが 2 個になった。|もう 1 回押すと白。', `That makes 2 black cells.|${CLICK} again for white.`],
        ok: ['上の 3 行が、|全部決まった。', 'The top 3 rows are done.'],
      },
      {
        rule: 2, h: ['白マスはひとつながり', 'White cells stay connected'],
        p: ['どの白マスからも、|縦と横に白をたどって、|ほかの全部の白マスへ|行けないといけない。', 'From any white cell,|you must be able to reach|all the others,|moving across and down.'],
        go: ['枠のマスを、|試しに黒にしてみよう。', 'Try making|the framed cell black.'],
        want: '24w', frame: ['24', '24'], look: true, path: ['14', '24', '23'],
        half: ['黄色のマスが閉じ込められた。|もう 1 回押すと白。', `The yellow cell is shut in.|${CLICK} again for white.`],
        ok: ['白なら、|左のマスも外とつながる。', 'White keeps|the left cell connected.'],
      },
      {
        rule: 4, h: ['残りの 2 マスは自分で', 'The last 2 cells are yours'],
        p: ['下から 2 行目を|左から見ていこう。|白のままだと、|いくつの部屋を|またぐだろうか。', 'Look along the 4th row.|If it all stays white,|how many rooms|does it run through?'],
        go: ['2 マスを|黒と白に塗ろう。', 'Color the 2 cells.'],
        want: '34b 35w',
        no: { 34: ['白だと、3 部屋をまたぐ。|もう 2 回押すと黒。', `White runs through 3 rooms.|${CLICK} twice more for black.`], 35: ['ここが黒だと上は白になり、|直線が 3 部屋をまたぐ。', 'Black here forces white above,|and the line crosses 3 rooms.'] },
        line: ['14', '44'], hide: true, both: ['黒マスが隣り合った。|もう 1 回押すと白。', `Two black cells touch.|${CLICK} again for white.`],
        ok: ['できた！|全部のマスが決まった。', 'Solved!|Every cell is decided.'],
      },
      {
        h: ['迷ったら、この順に見る', 'Stuck? Check in this order'],
        list: [['0 の部屋は全部白。', '黒マスの隣は白。', '3 部屋をまたぎそうなら黒。', '閉じ込めそうなら白。'], ['A 0 room is all white.', 'Next to black is white.', 'About to cross 3 rooms? Black.', 'About to shut a cell in? White.']],
        go: ['それでも迷ったら、|ヒントを使おう。', 'Still stuck?|Use a hint.'],
      },
    ],
  };
  const STEPS = {
    plain: WALK.steps,
    double: [
      {
        h: ['数字は|同じ色の部屋のもの', 'Each number|belongs to|its own color'],
        p: ['オレンジの部屋と|紫の部屋が|重なっている。|オレンジの 1 と|紫の 0 を|両方満たそう。', 'Orange and violet rooms|overlap. Satisfy|the orange 1|and the violet 0.'],
        ok: ['紫の部屋の外に|黒マスを置けた。', 'The black cell is|outside the violet 0.'],
        size: '31', rooms: [['11', '21', 1], ['31', '31']], violet: [['11', '11'], ['21', '31', 0]], b: [], open: 'all',
      },
      { ...R1, p: ['オレンジの部屋の|黒マスは 2 個。|もう 1 個は|どこだろう。', 'The orange room has|2 black cells.|Where is|the other one?'], rooms: [['11', '22', 2], ['31', '32'], ['13', '33']], violet: [['11', '31'], ['12', '33']] },
      { ...R2, rooms: [['11', '31'], ['12', '33']], violet: [['11', '23'], ['31', '33']] },
      {
        h: ['直線は|色ごとに数える', 'Lines are counted|for each color'],
        p: ['赤い直線は、|オレンジなら 2 部屋。|でも紫は 3 部屋。|どこか 1 マスを|黒にして止めよう。', 'The red line crosses|2 orange rooms (fine)|but 3 violet ones.|Stop it with|one black cell.'],
        ok: ['直線が切れた。', 'The line is stopped.'],
        size: '42', rooms: [['11', '22'], ['31', '42']], violet: [['11', '11'], ['21', '31'], ['41', '41'], ['12', '42']], b: [], open: ['11', '21', '31', '41'], line: ['11', '41'],
      },
      {
        h: ['仕上げ', 'Put it together'],
        p: ['両方の色を使って|全部塗ろう。|紫の 2 から|考えるとよい。', 'Use both colors.|The violet 2|is a good start.'],
        ok: ['できた！|これで遊べる。', 'Solved!|You are ready to play.'],
        size: '33', rooms: [['11', '12'], ['21', '22'], ['31', '32'], ['13', '33']], violet: [['11', '13', 2], ['21', '32'], ['23', '33']], b: [], open: 'all',
      },
    ],
    four: [
      {
        h: [`隣のマス：|${X} と ${Y}`, `Neighbors:|${X} and ${Y}`],
        p: ['2 つの図は|同じ盤面。|黄色のマスと|同じ面で隣り合う|2 マスを押そう。', `Both pictures show|the same board.|${CLICK} the 2 neighbors|in the same panel|as the yellow cell.`],
        ok: ['押したマスは、|両方の図で光る。', 'Each cell lights up|in both pictures.'],
        size: '2222', b: [], open: 'all', center: '1111', picks: ['2111', '1211'],
      },
      {
        h: [`隣のマス：|${Z} と ${W4}`, `Neighbors:|${Z} and ${W4}`],
        p: ['ほかの面の|同じ位置も隣になる。|右の面と下の面で|1 マスずつ押そう。', `The same position|in the next panel|is a neighbor too.|${CLICK} one to the right|and one below.`],
        ok: ['隣は、座標が|1 つだけ|1 違うマス。', 'Neighbors differ by 1|in exactly|one coordinate.'],
        size: '2222', b: [], open: 'all', center: '1111', picks: ['1121', '1112'], lit: ['2111', '1211'],
      },
      {
        h: R1.h,
        p: ['黒マスと|隣り合わない場所に、|黒マスを|もう 1 つ置こう。', 'Add one more|black cell that|does not touch|the first one.'],
        ok: ['2 つ以上の座標が|違えば、|隣ではない。', 'Two or more coordinates|differ, so they|are not neighbors.'],
        size: '2222', b: ['1111'], open: 'all', blacks: 2,
      },
      {
        h: ['数字は|黒マスの数', 'Numbers count|black cells'],
        p: [`部屋 A は|${W4} = 1 と|${W4} = 2 にまたがる。|合わせて|黒マスは 2 個。|もう 1 個は|どこだろう。`, `Room A spans|${W4} = 1 and ${W4} = 2,|with 2 black cells|in all. Where is|the other one?`],
        ok: ['両方の面を|合わせて 2 個。', 'That makes 2|over both panels.'],
        size: '2222', rooms: [['1111', '2112', 2], ['1211', '2212'], ['1121', '2221'], ['1122', '2222']], b: ['1111'], open: ['1112', '2112'],
      },
      {
        h: R2.h, p: R2.p, shut: R2.shut,
        ok: [`${W4} = 2 を通って|つながっている。`, `It is connected|through ${W4} = 2.`],
        size: '2222', b: ['2111', '1211', '1121'], open: ['1112'], white: ['1112'], path: ['1111', '1112', '2112'],
      },
      {
        h: ['白い直線は|2 部屋まで', 'White lines cross|at most 2 rooms'],
        p: [`赤い直線は、|${Z} の方向に|部屋 A, B, C を|またいでいる。|1 マスを黒にして|止めよう。`, `The red line runs|along ${Z} through|rooms A, B and C.|Turn one cell black|to stop it.`],
        ok: ['できた！|これでルールは全部。', 'Solved! Those are|all the rules.'],
        size: '2231', rooms: [['1111', '2211'], ['1121', '2221'], ['1131', '2231']], b: ['2111', '1211', '2231'], open: ['1111', '1121', '1131'], line: ['1111', '1131'],
      },
    ],
  };
  const SAY = {
    adj: ['黒マスが|隣り合っている。', 'Two black cells touch.'],
    adj4: [`{a} だけが 1 違うので、|隣り合っている。`, 'Only {a} differs, by 1:|they are neighbors.'],
    pick: ['{a} が違うので、|隣ではない。', '{a} differ,|so it is not a neighbor.'],
    other: ['それも隣だけど、|今は {a} の方向。', 'Also a neighbor, but now|look along {a}.'],
    over: ['この部屋の|数字は {n}。|黒マスが多すぎる。', 'This room’s number is {n}.|Too many black cells.'],
    few: ['この部屋の|数字は {n}。|黒マスが足りない。', 'This room’s number is {n}.|Not enough black cells.'],
    shut: ['黄色のマスが|閉じ込められた。', 'The yellow cells|are shut in.'],
    line: ['赤い直線が|3 つの部屋を|またいでいる。', 'The red line|crosses 3 rooms.'],
    in: ['青い枠の中を|押そう。', `${CLICK} inside|the blue frame.`], left: ['水色のマスを|押そう。', `${CLICK} a light blue cell.`],
    rule: ['ルール {k}', 'Rule {k}'],
    back: ['戻る', 'Back'], skip: ['とばす', 'Skip'], next: ['次へ', 'Next'], play: ['遊ぶ', 'Play'], close: ['閉じる', 'Close'],
    name: ['レッスン', 'Lesson'], slices: ['スライス', 'Slices'], step: ['{k} / {n}', 'Step {k} of {n}'],
    cell: { u: ['未定', 'undecided'], b: ['黒', 'black'], w: ['白', 'white'] },
    and: [' と ', ' and '],
  };
  const COLORS = [['オレンジの', 'orange '], ['紫の', 'violet ']];

  // ---- a position and its rules ----
  const HUES = [300, 141, 200, 40];
  function setUp(s) {
    const size = [...s.size.padEnd(4, '1')].map(Number), [sx, sy, sz, sw] = size;
    const n = sx * sy * sz * sw, co = [];
    for (let w = 0; w < sw; w++) for (let z = 0; z < sz; z++) for (let y = 0; y < sy; y++) for (let x = 0; x < sx; x++) co.push([x, y, z, w]);
    const at = (c) => c[0] + sx * (c[1] + sy * (c[2] + sz * c[3]));
    const id = (t) => at([...t.padEnd(4, '1')].map((d) => d - 1));
    const layer = (list) => (list || []).map(([a, b, num], k) => {
      const lo = co[id(a)], hi = co[id(b)];
      return { lo, hi, num: num ?? null, id: 'ABCDEF'[k], hue: HUES[k], cells: co.map((c, i) => i).filter((i) => co[i].every((q, d) => q >= lo[d] && q <= hi[d])) };
    });
    const layers = [layer(s.rooms), layer(s.violet)].filter((l) => l.length);
    const roomOf = layers.map((l) => co.map((_, i) => l.findIndex((r) => r.cells.includes(i))));
    const near = co.map((c) => {
      const out = [];
      for (let d = 0; d < 4; d++) for (const q of [-1, 1]) if (c[d] + q >= 0 && c[d] + q < size[d]) { const e = [...c]; e[d] += q; out.push(at(e)); }
      return out;
    });
    const open = new Set(s.open === 'all' ? co.map((_, i) => i).filter((i) => !s.b.some((t) => id(t) === i)) : s.open.map(id));
    const lines = [];
    for (let d = 0; d < 4; d++) for (const c of co) if (!c[d]) lines.push(Array.from({ length: size[d] }, (_, k) => { const e = [...c]; e[d] = k; return at(e); }));
    const st = co.map((_, i) => (open.has(i) ? 'u' : s.b.some((t) => id(t) === i) ? 'b' : 'w'));
    return { s, size, n, co, id, layers, roomOf, near, open, lines, st };
  }
  // step k of the walk: everything the steps before it have decided
  const moves = (x) => (x ? x.split(' ').map((m) => [m.slice(0, -1), m.slice(-1)]) : []);
  function walk(k) {
    const { steps, ...board } = WALK, s = steps[k], p = setUp({ ...board, ...s, b: [] });
    for (const q of steps.slice(0, k)) for (const [c, v] of [...moves(q.want), ...moves(q.then)]) p.st[p.id(c)] = v;
    p.want = new Map(moves(s.want).map(([c, v]) => [p.id(c), v]));
    if (!s.free) p.open = new Set(p.want.keys());
    return p;
  }
  // the first rule this board breaks. strict: undecided cells count as white
  function problem(p, strict) {
    const { st, n, near, layers, roomOf, lines } = p, white = (i) => st[i] === 'w' || (strict && st[i] === 'u');
    for (let i = 0; i < n; i++) if (st[i] === 'b') for (const j of near[i]) if (j > i && st[j] === 'b') return { kind: 'adj', cells: [i, j] };
    for (let L = 0; L < layers.length; L++) for (let k = 0; k < layers[L].length; k++) {
      const r = layers[L][k]; if (r.num === null) continue;
      const b = r.cells.filter((i) => st[i] === 'b').length;
      if (b > r.num) return { kind: 'over', room: [L, k], n: r.num };
      if (b < r.num && r.cells.every((i) => st[i] === 'b' || white(i))) return { kind: 'few', room: [L, k], n: r.num };
    }
    const seen = new Set(), groups = [];
    for (let i = 0; i < n; i++) {
      if (st[i] === 'b' || seen.has(i)) continue;
      const g = [i]; seen.add(i);
      for (const a of g) for (const j of near[a]) if (st[j] !== 'b' && !seen.has(j)) { seen.add(j); g.push(j); }
      groups.push(g);
    }
    if (groups.length > 1) return { kind: 'shut', cells: groups.sort((a, b) => a.length - b.length)[0] };
    for (let L = 0; L < layers.length; L++) for (const l of lines) {
      let run = [];
      for (const i of [...l, -1]) {
        if (i >= 0 && white(i)) { run.push(i); continue; }
        if (new Set(run.map((c) => roomOf[L][c])).size > 2) return { kind: 'line', cells: run, layer: L };
        run = [];
      }
    }
    return null;
  }
  const finished = (p) => !problem(p, true) && (p.s.white || []).every((t) => p.st[p.id(t)] === 'w') &&
    p.st.filter((x) => x === 'b').length >= (p.s.blacks || p.s.b.length);

  // ---- drawing: q.see is what to point out (a problem, or the red line at the start) ----
  const f1 = (x) => Math.round(x * 10) / 10;
  const mathLetter = (d) => ['\u{1D465}', '\u{1D466}', '\u{1D467}', '\u{1D464}'][d];
  function cellSVG(q, i, x, y, r, o = {}) {
    const { p, see } = q, st = p.st[i], err = see?.kind === 'adj' && see.cells.includes(i), shut = see?.kind === 'shut' && see.cells.includes(i);
    const pick = q.picked.get(i), open = p.open.has(i) && !q.done && pick === undefined && i !== q.center;
    const cls = ['ls-cell', { b: 'black', w: 'white', u: '' }[st], err || q.miss === i ? 'err' : '', open ? 'open' : ''].filter(Boolean).join(' ');
    const ring = i === q.center || shut ? 'yellow' : pick !== undefined ? 'blue' : '';
    const text = pick !== undefined ? `<text class="ls-axis" x="${f1(x)}" y="${f1(y + r * 0.42)}" font-size="${f1(r * 1.55)}">${mathLetter(pick)}</text>` : o.text || '';
    const key = o.focus ? ` tabindex="${open ? 0 : -1}" role="button" aria-label="${o.label(i)}"` : '';
    return `<g class="${cls}" data-i="${i}"${key}><circle class="ls-ring ${ring}" cx="${f1(x)}" cy="${f1(y)}" r="${r + 3.5}"/><circle class="ls-disc" cx="${f1(x)}" cy="${f1(y)}" r="${r}"${o.style || ''}/>${text}</g>`;
  }
  const lineCells = (q) => (q.see?.kind === 'line' ? q.see.cells : []);
  const svgTag = (cls, w, h, scale, body, label) =>
    `<svg xmlns="http://www.w3.org/2000/svg" class="ls-svg ${cls}" viewBox="0 0 ${f1(w)} ${f1(h)}" style="--w:${f1(w * scale)}px;--h:${f1(h * scale)}px"${label ? ` role="group" aria-label="${label}"` : ' aria-hidden="true"'}>${body}</svg>`;
  const isBad = (q, L, k) => (q.see?.room && q.see.room[0] === L && q.see.room[1] === k ? ' bad' : '');

  // one flat board, as in Heyawake (orange rooms) or Double Heyawake (orange and violet rooms)
  function flat(q, o) {
    const { p } = q, [sx, sy] = p.size, D = 40, two = p.layers.length > 1, M = two ? 4 : 3, X0 = M + D / 2;
    const cx = (i) => X0 + p.co[i][0] * D, cy = (i) => X0 + p.co[i][1] * D;
    let s = two ? '' : `<rect class="ls-panel" x="${M}" y="${M}" width="${sx * D}" height="${sy * D}" rx="6"/>`;
    const box = (r, cls, inset, rx) => `<rect class="${cls}" x="${M + r.lo[0] * D + inset}" y="${M + r.lo[1] * D + inset}" width="${(r.hi[0] - r.lo[0] + 1) * D - 2 * inset}" height="${(r.hi[1] - r.lo[1] + 1) * D - 2 * inset}" rx="${rx}"/>`;
    const crossed = new Set(p.want ? lineCells(q).map((i) => p.roomOf[0][i]) : []);
    p.layers[0].forEach((r, k) => { s += box(r, 'ls-room' + (crossed.has(k) ? ' cross' : isBad(q, 0, k)), two ? 3.5 : 5, 8); });
    if (two) p.layers[1].forEach((r) => { s += box(r, 'ls-violet', 0, 11); });
    if (two) s += `<g>${p.layers[1].map((r, k) => (isBad(q, 1, k) ? box(r, 'ls-violet bad', 0, 11) : '')).join('')}</g>`;
    else for (let i = 0; i < p.n; i++) for (const j of p.near[i]) if (j > i) s += `<line class="${p.roomOf[0][i] === p.roomOf[0][j] ? 'ls-edge' : 'ls-dash'}" x1="${cx(i)}" y1="${cy(i)}" x2="${cx(j)}" y2="${cy(j)}"/>`;
    const l = lineCells(q), tour = p.want;
    s += `<g>${l.length && !tour ? `<line class="ls-red" x1="${cx(l[0])}" y1="${cy(l[0])}" x2="${cx(l[l.length - 1])}" y2="${cy(l[l.length - 1])}"/>` : ''}</g>`;
    for (let i = 0; i < p.n; i++) {
      const a = p.layers[0][p.roomOf[0][i]], b = two ? p.layers[1][p.roomOf[1][i]] : null;
      const text = a.num !== null && a.cells[0] === i ? `<text class="${two ? 'ls-num two o' : 'ls-num'}" x="${cx(i)}" y="${cy(i) + (two ? 8 : 6)}">${a.num}</text>`
        : b && b.num !== null && b.cells[b.cells.length - 1] === i ? `<text class="ls-num two v" x="${cx(i)}" y="${cy(i) + 8}">${b.num}</text>` : '';
      s += cellSVG(q, i, cx(i), cy(i), 13, { text, focus: true, label: o.label });
    }
    if (tour) { // the line goes over the cells, and the blue frames show where to press
      const way = l.length ? [l[0], l[l.length - 1]] : q.done && p.s.path ? p.s.path.map(p.id) : null;
      const num = (i) => { const r = p.layers[0][p.roomOf[0][i]]; return r.num !== null && r.cells[0] === i; };
      const pt = (i, k) => `${cx(i) - (l.length && k && num(i) ? 9 : 0)} ${cy(i)}`; // the red line stops before a number
      s += `<g class="ls-over">${way ? `<path class="${l.length ? 'ls-red' : 'ls-blue'}" d="M${way.map(pt).join('L')}"/>` : ''}</g>`;
      const fr = (p.s.frame || []).map(p.id);
      s += `<g class="ls-frames${q.done ? ' off' : ''}">${fr.map((a, k) => (k % 2 ? '' : `<rect x="${M + p.co[a][0] * D + 1}" y="${M + p.co[a][1] * D + 1}" width="${(p.co[fr[k + 1]][0] - p.co[a][0] + 1) * D - 2}" height="${(p.co[fr[k + 1]][1] - p.co[a][1] + 1) * D - 2}" rx="11"/>`)).join('')}</g>`;
    }
    return svgTag('flat', sx * D + 2 * M, sy * D + 2 * M, 1.5, s, o.name);
  }

  const hueStyle = (r) => ` style="--hue:${r.hue}"`;
  const arc = (cls, a, b, bend) => { // a gentle arc between two cells, around the ones in between
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    return `<path class="${cls}" d="M${f1(a[0])} ${f1(a[1])}Q${f1((a[0] + b[0]) / 2 + (dy / L) * bend)} ${f1((a[1] + b[1]) / 2 - (dx / L) * bend)} ${f1(b[0])} ${f1(b[1])}"/>`;
  };
  // the lines to point out in 4D: center to neighbor, the connection found, the red line
  function links(q, pos, bend) {
    const { p } = q, out = [];
    const join = (cls, i, j) => {
      const d = p.co[i].findIndex((c, k) => c !== p.co[j][k]), up = p.co[i][d] < p.co[j][d];
      out.push(arc(cls, pos(up ? i : j), pos(up ? j : i), bend[d]));
    };
    for (const i of q.picked.keys()) join('ls-blue', q.center, i);
    if (q.done && p.s.path) p.s.path.map(p.id).forEach((i, k, a) => { if (k) join('ls-blue', a[k - 1], i); });
    const l = lineCells(q);
    l.forEach((i, k) => { if (k) join('ls-red', l[k - 1], i); });
    return `<g>${out.join('')}</g>`;
  }
  const roomAt = (p, i) => (p.layers.length ? p.layers[0][p.roomOf[0][i]] : null);

  // the slices view: one panel for each (z, w)
  function slices(q, o) {
    const { p } = q, [sx, sy, sz, sw] = p.size, D = 42, G = 9, ML = 24, MT = 21, R = 11, RP = 15.5;
    const PW = sx * D, PH = sy * D, px = (z) => ML + z * (PW + G), py = (w) => MT + w * (PH + G);
    const cx = (i) => px(p.co[i][2]) + (p.co[i][0] + 0.5) * D, cy = (i) => py(p.co[i][3]) + (p.co[i][1] + 0.5) * D;
    let s = '', tags = '';
    for (let z = 0; z < sz; z++) s += `<text class="ls-m" x="${px(z) + PW / 2}" y="${MT - 7}">\u{1D467} = ${z + 1}</text>`;
    for (let w = 0; w < sw; w++) { const y = py(w) + PH / 2; s += `<text class="ls-m" x="${ML - 9}" y="${y}" transform="rotate(-90 ${ML - 9} ${y})">\u{1D464} = ${w + 1}</text>`; }
    for (let w = 0; w < sw; w++) for (let z = 0; z < sz; z++) s += `<rect class="ls-panel" x="${px(z)}" y="${py(w)}" width="${PW}" height="${PH}" rx="6"/>`;
    (p.layers[0] || []).forEach((r, k) => {
      for (let w = r.lo[3]; w <= r.hi[3]; w++) for (let z = r.lo[2]; z <= r.hi[2]; z++) {
        const x0 = px(z) + (r.lo[0] + 0.5) * D - RP, y0 = py(w) + (r.lo[1] + 0.5) * D - RP;
        s += `<rect class="ls-hue${isBad(q, 0, k)}"${hueStyle(r)} x="${x0}" y="${y0}" width="${(r.hi[0] - r.lo[0]) * D + 2 * RP}" height="${(r.hi[1] - r.lo[1]) * D + 2 * RP}" rx="8"/>`;
        tags += `<g class="ls-tag"${hueStyle(r)}><rect x="${x0 - 4}" y="${y0 - 4}" width="13" height="12" rx="2.5"/><text x="${x0 + 2.5}" y="${y0 + 5.6}">${r.id}</text></g>`;
      }
    });
    for (let i = 0; i < p.n; i++) for (const j of p.near[i]) {
      if (j < i || p.co[i][2] !== p.co[j][2] || p.co[i][3] !== p.co[j][3]) continue;
      const r = roomAt(p, i), same = r && r === roomAt(p, j);
      s += `<line class="${same ? 'ls-hedge' : 'ls-dash'}"${same ? hueStyle(r) : ''} x1="${cx(i)}" y1="${cy(i)}" x2="${cx(j)}" y2="${cy(j)}"/>`;
    }
    s += links(q, (i) => [cx(i), cy(i)], [0, 0, 44, -44]);
    for (let i = 0; i < p.n; i++) {
      const r = roomAt(p, i), text = r && r.num !== null && r.cells[0] === i ? `<text class="ls-num" x="${cx(i)}" y="${cy(i) + 5.5}">${r.num}</text>` : '';
      s += cellSVG(q, i, cx(i), cy(i), R, { text, focus: true, label: o.label });
    }
    return svgTag('slices', ML + sz * (PW + G) - G + 3, MT + sw * (PH + G) - G + 3, 1, s + tags, o.name);
  }

  // the 3D view: one cube for each w, seen as in the figures of the article
  function cubes(q) {
    const { p } = q, [sx, sy, sz, sw] = p.size, E = 56, K = 19.8, R = 11, m = 0.35, mz = 0.5, G = 34;
    const x0 = -m * E - mz * K, y1 = (sy - 1 + m) * E + mz * K, x1 = (sx - 1 + m) * E + (sz - 1 + mz) * K, y0 = -m * E - (sz - 1 + mz) * K;
    const at = (x, y, z, w) => [4 - x0 + w * (x1 - x0 + G) + x * E + z * K, 4 - y0 + y * E - z * K], pos = (i) => at(...p.co[i]);
    let s = '';
    for (let w = 0; w < sw; w++) {
      const c = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => at(k & 1 ? sx - 1 + m : -m, k & 2 ? sy - 1 + m : -m, k & 4 ? sz - 1 + mz : -mz, w));
      for (let a = 0; a < 8; a++) for (const d of [1, 2, 4]) if (!(a & d)) { const b = a | d; s += `<line class="ls-box${a === 6 || b === 6 ? ' far' : ''}" x1="${f1(c[a][0])}" y1="${f1(c[a][1])}" x2="${f1(c[b][0])}" y2="${f1(c[b][1])}"/>`; }
      s += `<text class="ls-m" x="${f1(4 - x0 + w * (x1 - x0 + G) + (x0 + x1) / 2)}" y="${f1(4 - y0 + y1 + 16)}">\u{1D464} = ${w + 1}</text>`;
    }
    for (let i = 0; i < p.n; i++) for (const j of p.near[i]) {
      if (j < i || p.co[i][3] !== p.co[j][3]) continue;
      const a = pos(i), b = pos(j), r = roomAt(p, i), same = r && r === roomAt(p, j);
      s += `<line class="${same ? 'ls-hedge' : 'ls-dash'}"${same ? hueStyle(r) : ''} x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}"/>`;
    }
    s += links(q, pos, [0, 0, 0, -40]);
    const order = p.co.map((_, i) => i).sort((a, b) => p.co[b][2] - p.co[a][2] || a - b); // the ones at the back first
    for (const i of order) {
      const r = roomAt(p, i), [x, y] = pos(i), num = r && r.num !== null && r.cells[0] === i;
      const text = !r ? '' : num ? `<text class="ls-num" x="${f1(x)}" y="${f1(y + 5.5)}">${r.num}</text>` : `<text class="ls-letter"${hueStyle(r)} x="${f1(x)}" y="${f1(y + 4)}">${r.id}</text>`;
      s += cellSVG(q, i, x, y, R, { text, style: r ? ` style="--hue:${r.hue}"` : '' });
    }
    return svgTag('cubes', sw * (x1 - x0 + G) - G + 8, y1 - y0 + 8 + 18, 1, s);
  }

  // change what differs and leave the rest, so colors fade and nothing flickers
  function morph(a, b) {
    if (a.nodeName !== b.nodeName || a.childNodes.length !== b.childNodes.length) { a.replaceWith(b); return; }
    if (a.nodeType === 3) { if (a.data !== b.data) a.data = b.data; return; }
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
    for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
    const y = [...b.childNodes];
    [...a.childNodes].forEach((c, k) => morph(c, y[k]));
  }

  // ---- the window ----
  const MARK = { ok: 'M3.5 12.5l6 6L21 5.5', no: 'M5 5l14 14M19 5L5 19' };
  let dlg = null;
  function open(kind) {
    if (dlg) return dlg;
    const L = document.documentElement.lang === 'en' ? 1 : 0, steps = STEPS[kind], four = kind === 'four', tour = kind === 'plain';
    const t = (x, o) => (typeof x === 'string' ? SAY[x] : x)[L].replace(/\{(\w+)\}/g, (_, k) => o[k]);
    const phrases = (x) => x.split('|').map((k) => `<span class="ph">${k}</span>`).join(L ? ' ' : '<wbr>');
    dlg = document.createElement('dialog');
    const el = dlg;
    el.className = `ls ls-${kind}`; el.tabIndex = -1; el.setAttribute('aria-label', t('name'));
    el.innerHTML = '<div class="ls-head">' + (tour ? '<span class="ls-rule"></span><span class="ls-dots ls-count"></span>' : '<span class="ls-dots" role="img">' + steps.map(() => '<i></i>').join('') + '</span>') +
      `<button type="button" class="ls-x" aria-label="${t('close')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>` +
      '<div class="ls-in"><div class="ls-text"><h2></h2><p></p>' + (tour ? '<p class="ls-go"></p>' : '') + '</div><div class="ls-stage"></div></div>' +
      '<p class="ls-msg" role="status"></p>' +
      `<div class="ls-foot"><button type="button" class="ls-back">${t('back')}</button><button type="button" class="ls-next"><span>${t('skip')}</span><span>${t('next')}</span><span>${t('play')}</span></button></div>`;
    document.body.append(el);
    const $ = (c) => el.querySelector(c), stage = $('.ls-stage'), next = $('.ls-next');
    let at = 0, q = null, timer = 0;

    const say = (kindOf, x, o = {}) => {
      const msg = $('.ls-msg'), html = x ? `<span class="ls-say">${kindOf ? `<svg class="mark-i" viewBox="0 0 24 24" role="img" aria-label="${kindOf === 'ok' ? '✓' : '×'}"><path d="${MARK[kindOf]}"/></svg> ` : ''}${phrases(t(x, o))}</span>` : '';
      if (msg.dataset.html === html) return;
      msg.dataset.html = html; msg.innerHTML = html;
      window.latexSpacing?.(msg);
      if (html) msg.animate([{ opacity: 0 }, { opacity: 1 }], 160);
    };
    const label = (i) => {
      const c = q.p.co[i].map((k) => k + 1).slice(0, four ? 4 : 2).join(', '), st = SAY.cell[q.p.st[i]][L];
      return `(${c}) ${st}`;
    };
    const draw = () => {
      const o = { label, name: t('name') }, focus = document.activeElement?.closest?.('.ls-stage .ls-cell')?.dataset.i;
      const parts = four ? [['3D', cubes(q)], [t('slices'), slices(q, o)]] : [['', flat(q, o)]];
      const tpl = document.createElement('template');
      tpl.innerHTML = parts.map(([name, svg]) => `<figure>${name ? `<figcaption>${name}</figcaption>` : ''}${svg}</figure>`).join('');
      const figs = [...tpl.content.children], old = [...stage.children];
      const typed = 'ascii' in document.documentElement.dataset; // ASCII pages draw every new picture in characters
      if (old.length !== figs.length || old[0].dataset.at !== String(at)) { figs.forEach((f) => { f.dataset.at = at; }); stage.replaceChildren(...figs); }
      else figs.forEach((f, k) => { const a = old[k].querySelector('.ls-svg'), b = f.querySelector('.ls-svg'); if (typed) a.replaceWith(b); else morph(a, b); });
      if (focus !== undefined) stage.querySelector(`.slices [data-i="${focus}"], .flat [data-i="${focus}"]`)?.focus();
      el.classList.toggle('done', q.done);
      next.dataset.is = !q.done ? 'skip' : at === steps.length - 1 ? 'play' : 'next';
      next.setAttribute('aria-label', t(next.dataset.is));
      if (tour) { const c = `${at + 1} / ${steps.length}`; if ($('.ls-count').textContent !== c) $('.ls-count').textContent = c; } else
      $('.ls-dots').setAttribute('aria-label', t('step', { k: at + 1, n: steps.length }));
      el.querySelectorAll('.ls-dots i').forEach((d, k) => { d.className = k < at || (k === at && q.done) ? 'full' : k === at ? 'now' : ''; });
    };
    // the red line of a step is there from the start
    const start = (p) => (p.s.line ? { kind: 'line', cells: between(p, p.s.line.map(p.id)) } : null);
    const between = (p, [a, b]) => { const l = p.lines.find((x) => x.includes(a) && x.includes(b)); return l.slice(l.indexOf(a), l.indexOf(b) + 1); };
    const show = (k) => {
      clearTimeout(timer);
      at = k;
      const s = steps[at], p = tour ? walk(at) : setUp(s);
      q = { p, see: s.hide ? null : start(p), done: tour && !s.want && !s.free, picked: new Map((s.lit || []).map((c) => [p.id(c), 0])), center: s.center ? p.id(s.center) : -1, miss: -1, wrong: -1 };
      for (const i of q.picked.keys()) q.picked.set(i, p.co[i].findIndex((c, d) => c !== p.co[q.center][d]));
      $('h2').innerHTML = phrases(s.h[L]);
      $('.ls-text p').innerHTML = s.list ? `<span class="ls-list">${s.list[L].map((x, n) => `<span data-n="${n + 1}">${x}</span>`).join('')}</span>` : phrases(s.p[L]);
      if (tour) { $('.ls-go').innerHTML = phrases(s.go[L]); $('.ls-rule').textContent = s.rule ? t('rule', { k: s.rule }) : ''; }
      window.latexSpacing?.($('.ls-text'));
      $('.ls-back').disabled = !at;
      say('ok', '');
      draw();
    };
    const finish = () => {
      const { p } = q;
      q.done = true; q.see = null;
      if (p.layers.length) p.st = p.st.map((x) => (x === 'u' ? 'w' : x)); // the rest is white
      say('ok', p.s.ok);
      draw();
    };
    const pick = (i) => {
      const { p } = q, s = p.s, dims = p.co[i].map((c, d) => d).filter((d) => p.co[i][d] !== p.co[q.center][d]);
      if (i === q.center || q.picked.has(i)) return;
      clearTimeout(timer); q.miss = -1;
      if (s.picks.map(p.id).includes(i)) {
        q.picked.set(i, dims[0]);
        if (s.picks.every((c) => q.picked.has(p.id(c)))) { finish(); return; }
        say('ok', '');
      } else {
        const names = (ds) => ds.map((d) => `<var>${mathLetter(d)}</var>`).join(ds.length > 2 ? ', ' : t('and'));
        q.miss = i;
        if (dims.length === 1) say('no', 'other', { a: names(s.picks.map((c) => p.co[p.id(c)].findIndex((v2, d) => v2 !== p.co[q.center][d]))) });
        else say('no', 'pick', { a: names(dims) });
        timer = setTimeout(() => { q.miss = -1; draw(); }, 1600);
      }
      draw();
    };
    // the walk: only the framed cells count, and a cell that is right stays as it is
    const turn = (i) => {
      const { p } = q, s = p.s, me = q, next1 = { u: 'b', b: 'w', w: 'u' };
      if (s.free) {
        p.st[i] = next1[p.st[i]];
        if (p.st[i] === 'w') q.done = true;
        say('', s.free[p.st[i]]); draw(); return;
      }
      if (q.done || performance.now() < q.until) return;
      if (!p.want.has(i)) {
        say('', s.frame ? 'in' : 'left');
        stage.querySelectorAll('.ls-frames rect').forEach((r) => r.animate([{ opacity: 1 }, { opacity: 0.15 }, { opacity: 1 }], { duration: 320, iterations: 2 }));
        return;
      }
      if (p.st[i] === p.want.get(i)) return;
      clearTimeout(timer);
      p.st[i] = next1[p.st[i]];
      const wrong = [...p.want].filter(([c, v]) => p.st[c] !== v && p.st[c] !== 'u').map(([c]) => c);
      if ([...p.want].every(([c, v]) => p.st[c] === v)) {
        q.done = true; q.see = null; say('ok', s.ok); draw();
        // what follows from it, one cell after the other
        moves(s.then).forEach(([c, v], k) => setTimeout(() => { if (q === me && el.isConnected) { p.st[p.id(c)] = v; draw(); } }, 320 + 130 * k));
        return;
      }
      const line = s.line && !s.hide ? start(p) : null;
      if (!wrong.length) { q.see = line; say('', ''); draw(); return; }
      const w = wrong.includes(i) ? i : wrong[0], name = p.co[w].slice(0, 2).map((c) => c + 1).join('');
      const tell = () => {
        const seen = problem(p), black = p.st[w] === 'b';
        const x = seen?.kind === 'adj' && s.both ? s.both : black && s.half ? s.half : s.no?.[name] || s.no?.['*'];
        q.see = x === s.both ? seen : s.line ? start(p) : seen;
        say('no', x); draw();
      };
      q.see = line;
      // black on the way to white is no mistake: wait a moment before saying why it cannot stay
      if (p.st[w] === 'b' && !s.look) { say('', ''); draw(); timer = setTimeout(() => { if (q === me) tell(); }, 480); } else { tell(); if (s.look) q.until = performance.now() + 500; }
    };
    const press = (i) => {
      if (tour) { turn(i); return; }
      const { p } = q, s = p.s;
      if (q.done || !p.open.has(i)) return;
      if (s.center) { pick(i); return; }
      if (q.wrong >= 0 && q.wrong !== i) p.st[q.wrong] = 'u'; // a cell that broke a rule goes back
      q.wrong = -1;
      p.st[i] = { u: 'b', b: 'w', w: 'u' }[p.st[i]];
      if (finished(p)) { finish(); return; }
      const mine = [...p.open].some((j) => p.st[j] === 'b');
      q.see = problem(p, s.line && mine) || (s.line ? start(p) : null);
      if (s.calm) { q.see = null; if (p.st[p.id(s.white[0])] === 'b') say('ok', s.calm); else say('ok', ''); draw(); return; }
      if (q.see && (mine || q.see.kind !== 'line' || !s.line)) {
        if (p.st[i] === 'b') q.wrong = i;
        const { kind: kd, room, n, cells } = q.see;
        if (kd === 'adj' && four) say('no', 'adj4', { a: `<var>${mathLetter(p.co[cells[0]].findIndex((c, d) => c !== p.co[cells[1]][d]))}</var>` });
        else if (kd === 'shut' && s.shut) say('no', s.shut);
        else if (room && p.layers.length > 1) say('no', SAY[kd].map((x, l) => (l ? x.replace('This room', `This ${COLORS[room[0]][1]}room`) : x.replace('この部屋', `この${COLORS[room[0]][0]}部屋`))), { n });
        else say('no', kd, { n });
      } else say('ok', '');
      draw();
    };

    // the nearest cell to the finger, so small circles are easy to hit
    stage.addEventListener('click', (e) => {
      const svg = e.target.closest('.ls-svg'); if (!svg) return;
      const m = svg.getScreenCTM().inverse(), P = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
      let best = -1, bd = 26;
      for (const g of svg.querySelectorAll('.ls-cell')) {
        const c = g.querySelector('.ls-disc'), d = Math.hypot(c.cx.baseVal.value - P.x, c.cy.baseVal.value - P.y);
        if (d < bd) { bd = d; best = Number(g.dataset.i); }
      }
      if (best >= 0) press(best);
    });
    el.addEventListener('keydown', (e) => {
      const g = e.target.closest?.('.ls-cell');
      if (g && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); press(Number(g.dataset.i)); }
      else if (/^(Page|Home|End|Arrow)/.test(e.key)) e.preventDefault();
      e.stopPropagation(); // the game behind it hears nothing
    });
    // to another step: what is there fades out, the next one fades in, nothing moves
    let busy = false;
    const go = (k) => {
      if (busy) return;
      busy = true;
      const parts = [$('.ls-in'), $('.ls-msg')], out = { duration: 110, fill: 'forwards' };
      Promise.all(parts.map((x) => x.animate([{ opacity: 1 }, { opacity: 0 }], out).finished)).then(() => {
        show(k);
        for (const x of parts) { x.getAnimations().forEach((a) => a.cancel()); x.animate([{ opacity: 0 }, { opacity: 1 }], 190); }
        busy = false;
      });
    };
    $('.ls-back').onclick = () => { if (at) go(at - 1); };
    next.onclick = () => { if (at < steps.length - 1) go(at + 1); else { el.dataset.end = q.done ? 'play' : ''; el.close(); } };
    $('.ls-x').onclick = () => el.close();
    // the page behind stays where it is
    const still = (e) => e.preventDefault();
    for (const ev of ['wheel', 'touchmove']) window.addEventListener(ev, still, { passive: false });
    el.addEventListener('close', () => {
      for (const ev of ['wheel', 'touchmove']) window.removeEventListener(ev, still);
      clearTimeout(timer);
      dlg = null; el.remove();
      document.dispatchEvent(new CustomEvent('lesson', { detail: { open: false, play: el.dataset.end === 'play' } }));
      if (el.dataset.end === 'play' && !four) scrollTo({ top: 0, behavior: 'smooth' }); // up to the game
    });
    show(0);
    el.showModal(); el.focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent('lesson', { detail: { open: true } }));
    return el;
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-lesson]'); if (!b) return;
    b.closest('dialog')?.close();
    open(b.dataset.lesson);
  });
  window.HeyawakeLesson = { open, isOpen: () => !!dlg, _test: { STEPS, WALK, setUp, walk, problem, finished } };
})();
