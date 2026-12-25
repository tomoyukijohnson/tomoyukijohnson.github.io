// The first lesson, "Learn by playing": one small puzzle, solved together from the first cell to the last.
//   <button data-lesson="plain | double | four"> opens it (Heyawake, Double Heyawake, 4D Heyawake);
//   4D Heyawake also opens it by itself on a first visit (heyawake4d/js/main.js).
// Every board has one answer, found by sure steps only. The same rules are checked in all three games,
// in 2 or 4 dimensions. While it is open the games stop their clock: they listen for the event
// 'lesson' on document.
(() => {
  const CLICK = matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click';
  const v = (c) => `<var>${{ x: '\u{1D465}', y: '\u{1D466}', z: '\u{1D467}', w: '\u{1D464}' }[c]}</var>`;
  const X = v('x'), Y = v('y'), Z = v('z'), W4 = v('w');

  // ---- the pages ----
  // Cells are written 'xy' or 'xyzw', counted from 1. rooms (and violet): [first cell, last cell, number];
  // in 4D they get the letters A, B, C... and a hue.
  // One whole puzzle, solved together. First how to press, then what a room is, then one rule at a
  // time: each is introduced on its own page (tag) and used at once; the list comes only at the end.
  // want: the cells to press and their colors. then: cells that follow by themselves. go: what to
  // press, in blue, only where the rest does not say it. half: a white cell is still black (after a
  // short rest; look: at once, it is meant to be tried). no: a wrong color, by cell or for all ('*').
  // line: the red line (layer 1: it counts the violet rooms). use: the rule a page uses again. own: the
  // cells are not marked. free, tap, near, same: any cell may be pressed
  // (colors, its room, its neighbors, where it is in 3D). solid: the 3D picture beside the slices.
  // only: 0, the orange rooms alone. In the texts | allows a line break, / makes one.
  const TAP = CLICK.toLowerCase();
  const TAGS = [['1 つ目のルール', 'First rule'], ['2 つ目のルール', 'Second rule'], ['3 つ目のルール', 'Third rule'], ['4 つ目のルール', 'Last rule']];
  const USE = { num: ['数字のルール', 'Number rule'], touch: ['隣のルール', 'Touching rule'], line: ['直線のルール', 'Line rule'], one: ['つながりのルール', 'Connection rule'] };
  const FREE = { b: ['1 回押すと黒。|もう 1 回押すと？', `1 ${TAP} makes it black.|And once more?`], w: ['2 回押すと白。', `2 ${TAP}s make it white.`], u: ['3 回押すと、|もとに戻る。', `3 ${TAP}s undo it.`] };
  const TOUCH = ['黒マスが隣り合った。|もう 1 回押すと白。', `Two black cells touch.|${CLICK} again for white.`];
  const CUT = ['白だと、直線が|3 部屋を通る。|もう 2 回押すと黒。', `White runs through 3 rooms.|${CLICK} twice more for black.`];
  const TRY = ['枠のマスを、|試しに黒にしてみよう。', 'Try making|the framed cell black.'];
  const TRY4 = ['青く囲んだマスを、|試しに黒にしてみよう。', 'Try making|the ringed cell black.'];
  const SHUT = ['黄色のマスが閉じ込められた。|もう 1 回押すと白。', `The yellow cells are shut in.|${CLICK} again for white.`];
  const FEW = ['ここが白だと、2 個置けない。|もう 2 回押すと黒。', `White here leaves no room for 2.|${CLICK} twice more for black.`];
  const ANY = ['好きなマスを|何回か押そう。', `${CLICK} any cell|a few times.`], ROOM = ['好きな部屋を|押してみよう。', `${CLICK} any room.`];
  const HERE = ['ここが 1 つの部屋。|マスは {n} 個。', 'This is one room,|with {n} cell{s}.'];
  const LAST = { h: ['4 つのルール', 'The 4 rules'] };
  const WALK = {
    plain: {
      size: '55',
      rooms: [['11', '32', 1], ['41', '43', 0], ['51', '51', 1], ['52', '53', 1], ['13', '15', 2], ['23', '35'], ['44', '55', 0]],
      steps: [
        {
          h: ['マスを押してみよう', 'Try the cells'],
          p: ['へやわけは、|どのマスも|黒か白に塗るパズル。/水色は、|まだ決めていないマス。', 'In Heyawake, every cell|ends up black or white./Light blue means|not decided yet.'],
          go: ANY, free: FREE,
        },
        {
          h: ['オレンジの枠は「部屋」', 'Orange boxes are rooms'],
          p: ['オレンジの枠で|囲まれたところを、|「部屋」という。/この盤面には、|部屋が 7 つある。', 'Each orange box|is called a room./This board has 7 rooms.'],
          go: ROOM, tap: HERE,
        },
        {
          tag: 0, h: ['数字は、部屋の黒マスの数', 'Numbers count black cells'],
          p: ['ルールは 4 つ。|1 つずつ見ていこう。/数字は、|その部屋に入る|黒マスの数。/右上の部屋は、|1 マスで数字が 1。', 'There are 4 rules in all./A number counts the black cells|in its room. This one has a 1.'],
          go: ['枠のマスを|黒にしよう。|（1 回押す）', `Make the framed cell black.|(1 ${TAP})`],
          want: '51b', frame: ['51', '51'],
          no: { '*': ['白だと、黒マスが 0 個。|もう 2 回押すと黒。', `White leaves 0 black cells.|${CLICK} twice more for black.`] },
          ok: ['数字どおり、|黒マスが 1 個になった。', 'Now the room has|its 1 black cell.'],
        },
        {
          use: 'num', h: ['この部屋の数字は 0', 'This room has a 0'],
          p: ['数字は黒マスの数だから、|ここの黒マスは 0 個。/黒がないなら、|3 マスとも白しかない。', 'The number counts black cells,|so this room has none:|its 3 cells can only be white.'],
          go: ['3 マスを白にしよう。|（2 回ずつ押す）', `Make all 3 white.|(2 ${TAP}s each)`],
          want: '41w 42w 43w', then: '44w 54w 45w 55w', frame: ['41', '43'],
          half: ['黒マスが 1 個になってしまう。|もう 1 回押すと白。', `That makes 1 black cell, not 0.|${CLICK} again for white.`],
          ok: ['右下の部屋も数字は 0。|黒マスがないので、白だけになる。', 'The bottom right room has a 0 too,|so it has only white cells.'],
        },
        {
          tag: 1, h: ['黒マスは隣り合わない', 'Black cells never touch'],
          p: ['黒マス同士は、|縦にも横にも|隣り合ってはいけない。/（斜めはよい）', 'Two black cells may not touch|across or down./(Diagonal is fine.)'],
          go: TRY, want: '52w', frame: ['52', '52'], look: true, half: TOUCH,
          ok: ['隣が黒だから、|ここは白しかない。', 'Its neighbor is black,|so this cell can only be white.'],
        },
        {
          use: 'touch', h: ['3 マスに黒が 2 個', '2 black cells out of 3'],
          p: ['左下の部屋は 3 マスで、|黒マスは 2 個。/隣り合わないように|置くには、|黒、白、黒と|並べるしかない。', 'This room has 3 cells,|2 of them black./They cannot touch, so it is|black, white, black.'],
          want: '13b 14w 15b', frame: ['13', '15'],
          half: ['真ん中が黒だと、2 個目を置けない。|もう 1 回押すと白。', `Then no 2nd black cell fits.|${CLICK} again for white.`],
          no: { '*': FEW },
          ok: ['黒マスが 2 個で、|隣り合っていない。', '2 black cells,|and they do not touch.'],
        },
        {
          use: 'touch', h: ['増えた黒マスの隣は？', 'Next to the new black cells'],
          p: ['黒マスが|2 つ増えた。/その隣を黒にすると、|黒マスが隣り合ってしまう。', 'There are 2 new black cells./Black beside them|would make black cells touch.'],
          want: '12w 23w 25w', frame: ['12', '12', '23', '23', '25', '25'], half: TOUCH,
          ok: ['だから、|隣はどれも白になる。', 'So all of their neighbors|are white.'],
        },
        {
          tag: 2, h: ['白い直線は 2 部屋まで', 'White lines: 2 rooms at most'],
          p: ['白マスがまっすぐ並んで、|3 つの部屋を|通ってはいけない。/赤い直線は、|3 つの部屋を通っている。', 'A straight line of white cells|may not run through 3 rooms./The red line does.'],
          go: ['枠のマスを黒にして、|直線を切ろう。', 'Make the framed cell black.'],
          want: '32b', then: '22w 31w 33w', frame: ['32', '32'], line: ['32', '52'], no: { '*': CUT },
          ok: ['直線が切れた。|黒マスの隣も白になる。', 'The line is cut, and|the neighbors turn white.'],
        },
        {
          use: 'line', h: ['もう一度、直線を切る', 'Cut another line'],
          p: ['ここも同じ。/左の 2 マスはもう白。|右のマスまで白だと、|直線が 3 つの部屋を|通ってしまう。', 'The same again./The 2 cells on the left|are already white,|so the last one|cannot be white too.'],
          want: '53b', frame: ['53', '53'], line: ['33', '53'], no: { '*': CUT },
          ok: ['この部屋の数字 1 も、|これでそろった。', 'That also completes|the 1 of this room.'],
        },
        {
          use: 'num', h: ['左上の部屋の残りは？', 'The rest of this room'],
          p: ['左上の部屋の数字は 1 で、|黒マスはもう 1 個ある。/もう 1 つ置くと、|2 個になってしまう。', 'The top left room has a 1,|and 1 black cell already./One more would make 2.'],
          want: '11w 21w', frame: ['11', '21'],
          half: ['黒マスが 2 個になった。|もう 1 回押すと白。', `That makes 2 black cells.|${CLICK} again for white.`],
          ok: ['上の 3 行が、|全部決まった。', 'The top 3 rows are done.'],
        },
        {
          tag: 3, h: ['白マスはひとつながり', 'White cells stay connected'],
          p: ['白マスは、|縦と横で|全部つながっていないと|いけない。/閉じ込められた白マスが|あってはいけない。', 'All white cells must|hang together,|across and down./None may be shut in.'],
          go: TRY, want: '24w', frame: ['24', '24'], look: true, path: ['14', '24', '23'],
          half: ['黄色のマスが閉じ込められた。|もう 1 回押すと白。', `The yellow cell is shut in.|${CLICK} again for white.`],
          ok: ['白なら、|左のマスも外とつながる。', 'White keeps|the left cell connected.'],
        },
        {
          h: ['残りの 2 マスは自分で', 'The last 2 cells are yours'],
          p: ['ルールはこれで全部。/下から 2 行目を見よう。|全部白だと、直線は|いくつの部屋を通る？', 'Those are all the rules./Look along the 4th row.|If it all stays white,|how many rooms|does it run through?'],
          want: '34b 35w',
          no: { 34: CUT, 35: ['ここが黒だと上は白になり、|直線が 3 部屋を通る。', 'Black here forces white above,|and the line runs through 3 rooms.'] },
          line: ['14', '44'], hide: true, both: TOUCH,
          ok: ['できた！|全部のマスが決まった。', 'Solved!|Every cell is decided.'],
        },
        {
          ...LAST,
          list: [['数字は、部屋の黒マスの数。', '黒マスは隣り合わない。', '白い直線は 2 部屋まで。', '白マスはひとつながり。'], ['Numbers count black cells.', 'Black cells never touch.', 'White lines: 2 rooms at most.', 'White cells stay connected.']],
        },
      ],
    },
    // orange and violet rooms over one board; the last cell needs the violet ones
    double: {
      size: '44',
      rooms: [['11', '13'], ['21', '23', 2], ['31', '43'], ['14', '24'], ['34', '44']],
      violet: [['11', '31'], ['41', '42', 0], ['12', '24', 1], ['32', '34'], ['43', '44']],
      steps: [
        {
          h: ['マスを押してみよう', 'Try the cells'],
          p: ['ダブルへやわけは、|どのマスも|黒か白に塗るパズル。/水色は、|まだ決めていないマス。', 'In Double Heyawake, every cell|ends up black or white./Light blue means|not decided yet.'],
          go: ANY, free: FREE, only: 0,
        },
        {
          h: ['オレンジの枠は「部屋」', 'Orange boxes are rooms'],
          p: ['オレンジの枠で|囲まれたところを、|「部屋」という。/この盤面には、|オレンジの部屋が|5 つある。', 'Each orange box|is called a room./This board has|5 orange rooms.'],
          go: ROOM, tap: HERE, only: 0,
        },
        {
          h: ['紫の枠も「部屋」', 'Violet boxes are rooms too'],
          p: ['同じ盤面が、|紫の枠でも|部屋に分かれている。/どのマスも、|オレンジの部屋と|紫の部屋の|両方に入っている。', 'Violet boxes split|the same board another way./Every cell lies in an orange room|and in a violet room.'],
          go: ['紫の部屋を|押してみよう。', `${CLICK} any violet room.`], tap: ['ここが 1 つの紫の部屋。|マスは {n} 個。', 'This is one violet room,|with {n} cell{s}.'], layer: 1,
        },
        {
          tag: 0, h: ['数字は、部屋の黒マスの数', 'Numbers count black cells'],
          p: ['数字は、|同じ色の部屋に入る|黒マスの数。/右上の紫の部屋は 0 個|だから、白しかない。', 'A number counts its own color./This violet room has no black cells,|so both can only be white.'],
          go: ['2 マスを白にしよう。|（2 回ずつ押す）', `Make both white.|(2 ${TAP}s each)`],
          want: '41w 42w', frame: ['41', '42'],
          half: ['黒マスが 1 個になってしまう。|もう 1 回押すと白。', `That makes 1 black cell, not 0.|${CLICK} again for white.`],
          ok: ['紫の部屋の黒マスが|0 個になった。', 'Now this violet room|has 0 black cells.'],
        },
        {
          tag: 1, h: ['黒マスは隣り合わない', 'Black cells never touch'],
          p: ['黒マス同士は、|縦にも横にも|隣り合ってはいけない。/この部屋に 2 個置くには？', 'Two black cells may not touch|across or down./How do 2 of them fit in here?'],
          go: ['3 マスを塗ろう。|（1 回で黒、2 回で白）', `1 ${TAP}: black, 2 ${TAP}s: white.`],
          want: '21b 22w 23b', frame: ['21', '23'],
          half: ['真ん中が黒だと、2 個目を置けない。|もう 1 回押すと白。', `Then no 2nd black cell fits.|${CLICK} again for white.`],
          no: { '*': FEW },
          ok: ['黒マスが 2 個で、|隣り合っていない。', '2 black cells,|and they do not touch.'],
        },
        {
          use: 'touch', h: ['黒マスの隣は？', 'Next to a black cell'],
          p: ['下の黒マスを見よう。/その隣を黒にすると、|黒マスが隣り合ってしまう。', 'Look at the lower black cell./Black beside it|would make black cells touch.'],
          want: '13w 33w 24w', then: '11w 31w', frame: ['13', '13', '33', '33', '24', '24'], half: TOUCH,
          ok: ['上の黒マスの隣も、|同じ理由で白。', 'The cells beside the upper one|are white for the same reason.'],
        },
        {
          use: 'num', h: ['今度は、紫の部屋を見る', 'Now look at the violet room'],
          p: ['左下の紫の部屋の|数字は 1 で、|黒マスはもう 1 個ある。/もう 1 つ置くと、|2 個になってしまう。', 'The violet room at the lower left|has a 1, and 1 black cell already./One more would make 2.'],
          want: '12w 14w', frame: ['12', '12', '14', '14'],
          half: ['紫の部屋の黒マスが|2 個になった。|もう 1 回押すと白。', `That makes 2 in the violet room.|${CLICK} again for white.`],
          ok: ['オレンジの部屋の黒マスが、|紫の部屋でも手がかりになった。', 'A black cell of the orange room|helped in the violet one.'],
        },
        {
          tag: 2, h: ['白い直線は 2 部屋まで', 'White lines: 2 rooms at most'],
          p: ['白い直線は、|同じ色の部屋を|3 つ通ってはいけない。/赤い直線は|オレンジを 3 つ通っている。', 'A straight line of white cells|may not run through|3 rooms of one color./The red line does.'],
          go: ['枠のマスを黒にして、|直線を切ろう。', 'Make the framed cell black.'],
          want: '32b', frame: ['32', '32'], line: ['12', '32'], no: { '*': CUT },
          ok: ['直線が切れた。', 'The line is cut.'],
        },
        {
          tag: 3, h: ['白マスはひとつながり', 'White cells stay connected'],
          p: ['白マスは、|縦と横で|全部つながっていないと|いけない。/閉じ込められた白マスが|あってはいけない。', 'All white cells must|hang together,|across and down./None may be shut in.'],
          go: TRY, want: '43w', frame: ['43', '43'], look: true, path: ['42', '43', '33'], half: SHUT,
          ok: ['白なら、|上の 3 マスも外とつながる。', 'White keeps|the 3 cells above connected.'],
        },
        {
          use: 'one', h: ['左と右をつなぐマス', 'The link in the middle'],
          p: ['ここが黒だと、|左の白マスと|右の白マスが|切り離されてしまう。', 'Black here would cut|the white cells on the left|off from those on the right.'],
          want: '34w', frame: ['34', '34'], path: ['24', '34', '33'],
          half: ['左の白マスが切り離された。|もう 1 回押すと白。', `The left side is cut off.|${CLICK} again for white.`],
          ok: ['白なら、|左と右がつながる。', 'White keeps|both sides connected.'],
        },
        {
          h: ['最後の 1 マスは自分で', 'The last cell is yours'],
          p: ['ルールはこれで全部。/一番下の行を見よう。|全部白だと、直線は|紫の部屋を|いくつ通る？', 'Those are all the rules./Look along the bottom row.|If it all stays white,|how many violet rooms|does it run through?'],
          want: '44b', own: true, line: ['14', '44'], layer: 1, hide: true,
          no: { '*': ['白だと、直線が|紫の 3 部屋を通る。|もう 2 回押すと黒。', `White runs through 3 violet rooms.|${CLICK} twice more for black.`] },
          ok: ['できた！|オレンジは 2 部屋でも、|紫は 3 部屋だった。', 'Solved! Only 2 orange rooms,|but 3 violet ones.'],
        },
        {
          ...LAST,
          list: [['数字は、同じ色の部屋の黒マスの数。', '黒マスは隣り合わない。', '白い直線は、どちらの色も 2 部屋まで。', '白マスはひとつながり。'], ['Numbers count black cells, by color.', 'Black cells never touch.', 'White lines: 2 rooms of each color.', 'White cells stay connected.']],
        },
      ],
    },
    // 2 x 2 x 3 x 2; rooms A, C, D reach over both w = 1 and w = 2
    four: {
      size: '2232',
      rooms: [['1111', '2122', 3], ['1211', '2221', 2], ['1131', '1232', 0], ['2131', '2232'], ['1212', '2212'], ['1222', '2222', 0]],
      steps: [
        {
          h: ['マスを押してみよう', 'Try the cells'],
          p: ['4 次元へやわけは、|どのマスも|黒か白に塗るパズル。/水色は、|まだ決めていないマス。', 'In 4D Heyawake, every cell|ends up black or white./Light blue means|not decided yet.'],
          go: ANY, free: FREE,
        },
        {
          h: ['隣のマスはどれ？', 'Which cells are neighbors?'],
          p: ['細い枠 1 つが、|1 枚のパネル。/隣のマスは、|同じパネルの上下左右と、|隣のパネルの|同じ場所。', 'Each thin frame is one panel./Neighbors are beside a cell|in its panel, or at the same place|in the next panel.'],
          go: ['好きなマスを|押してみよう。', `${CLICK} any cell.`], near: ['隣は {n} マス。|文字は、隣の方向。', 'It has {n} neighbors.|The letters show the direction.'],
        },
        {
          h: ['同じ文字は、同じ「部屋」', 'Same letter, same room'],
          p: ['色と文字が|同じところを、|「部屋」という。/分かれて見えても、|文字が同じなら|1 つの部屋。', 'Cells with the same color|and letter form a room./It can reach over|several panels.'],
          go: ROOM, tap: ['ここが部屋 {r}。|マスは {n} 個。', 'This is room {r},|with {n} cells.'],
        },
        {
          tag: 0, h: ['数字は、部屋の黒マスの数', 'Numbers count black cells'],
          p: ['部屋 C は 4 マスで、|数字は 0。/黒マスが 0 個なら、|4 マスとも白しかない。', 'Room C has 4 cells and a 0./With no black cells,|all 4 can only be white.'],
          go: ['4 マスを白にしよう。|（2 回ずつ押す）', `Make all 4 white.|(2 ${TAP}s each)`],
          want: '1131w 1231w 1132w 1232w', then: '1222w 2222w',
          half: ['黒マスが 1 個になってしまう。|もう 1 回押すと白。', `That makes 1 black cell, not 0.|${CLICK} again for white.`],
          ok: ['部屋 F も数字は 0。|黒マスがないので、白だけになる。', 'Room F has a 0 too,|so it has only white cells.'],
        },
        {
          tag: 1, h: ['白い直線は 2 部屋まで', 'White lines: 2 rooms at most'],
          p: ['白マスの直線は、|3 つの部屋を|通ってはいけない。/赤い直線は、|部屋 E, F, C を|通っている。', 'A straight line of white cells|may not run through 3 rooms./The red one does: E, F and C.'],
          go: ['青く囲んだマスを|黒にしよう。|（1 回押す）', `Make the ringed cell black.|(1 ${TAP})`],
          want: '1212b', line: ['1212', '1232'], no: { '*': CUT },
          ok: ['直線が切れた。', 'The line is cut.'],
        },
        {
          tag: 2, h: ['黒マスは隣り合わない', 'Black cells never touch'],
          p: ['隣のマス同士が、|両方とも黒になっては|いけない。/隣のパネルの|同じ場所も、|隣のマス。', 'Two neighbors may not|both be black./The same place in the next panel|is a neighbor too.'],
          go: TRY4, want: '1211w', then: '1112w 2212w', look: true,
          half: [`${W4} の方向で、|黒マスが隣り合った。|もう 1 回押すと白。`, `Black cells touch along ${W4}.|${CLICK} again for white.`],
          ok: ['黒マスの隣は、|ほかの 2 マスも白しかない。', 'The other 2 cells beside it|can only be white too.'],
        },
        {
          use: 'touch', h: ['部屋 B の黒マスは 2 個', 'Room B has 2 black cells'],
          p: ['部屋 B の|1 マスはもう白。/残りの 3 マスに|黒を 2 個、|隣り合わないように|置くには？', '1 cell of room B|is white already./How do 2 black cells|fit in the other 3|without touching?'],
          want: '2211b 1221b 2221w', then: '2111w 1121w',
          half: ['ここが黒だと、残りの 2 マスは|どちらも隣になる。', 'Then both of the other cells|would touch it.'], no: { '*': FEW },
          ok: ['新しい黒マスの隣も、|白になる。', 'The cells beside the new|black cells are white.'],
        },
        {
          use: 'line', h: ['もう一度、直線を切る', 'Cut another line'],
          p: ['左の 2 マスはもう白。/右のマスまで白だと、|直線が部屋 E, F, D の|3 つを通ってしまう。', 'The 2 cells on the left|are already white./If the last one is white too,|the line runs through E, F and D.'],
          want: '2232b', then: '2231w 2132w', line: ['2212', '2232'], no: { '*': CUT },
          ok: ['直線が切れた。|黒マスの隣も白になる。', 'The line is cut, and|the neighbors turn white.'],
        },
        {
          tag: 3, h: ['白マスはひとつながり', 'White cells stay connected'],
          p: ['白マスは、|隣から隣へ|全部つながっていないと|いけない。/隣のパネルを|通ってもよい。', 'All white cells must hang together,|from neighbor to neighbor./The way may lead|through other panels.'],
          go: TRY4, want: '1111w', look: true, path: ['1211', '1111', '1112'], half: ['黄色のマスが閉じ込められた。|もう 1 回押すと白。', `The yellow cell is shut in.|${CLICK} again for white.`],
          ok: ['白なら、|下のマスも外とつながる。', 'White keeps|the cell below connected.'],
        },
        {
          h: ['残りの 4 マスは自分で', 'The last 4 cells are yours'],
          p: ['ルールはこれで全部。/部屋 A の数字は 3。|水色の 4 マスのうち、|どの 3 マスなら|隣り合わない？', 'Those are all the rules./Room A needs 3 black cells.|Which 3 of the light blue ones|do not touch?'],
          want: '2121b 2112b 1122b 2122w', then: '2131w', own: true,
          no: { 2122: ['ここが黒だと、|ほかの 3 マスが全部隣になる。', 'Black here would touch|all 3 of the others.'], '*': ['ここが白だと、|黒マスが 3 個にならない。', 'White here leaves|fewer than 3 black cells.'] },
          ok: ['できた！|全部のマスが決まった。', 'Solved!|Every cell is decided.'],
        },
        {
          h: ['3D でも遊べる', 'You can play in 3D too'],
          p: ['2 つの図は、|同じ盤面。/ゲームでは、|上のボタンで|切り替えられる。', 'Both pictures show|the same board./In the game, a button|at the top switches between them.'],
          go: ['好きなマスを|押してみよう。', `${CLICK} any cell.`], solid: true, same: ['同じマスが、|両方の図で光る。', 'The same cell lights up|in both pictures.'],
        },
        {
          ...LAST,
          list: [['数字は、部屋の黒マスの数。', '白い直線は 2 部屋まで。', '黒マスは隣り合わない。', '白マスはひとつながり。'], ['Numbers count black cells.', 'White lines: 2 rooms at most.', 'Black cells never touch.', 'White cells stay connected.']],
        },
      ],
    },
  };
  const SAY = {
    in: ['青い枠の中を|押そう。', `${CLICK} inside|the blue frame.`], in4: ['青く囲んだマスを|押そう。', `${CLICK} a cell|with a blue ring.`], left: ['水色のマスを|押そう。', `${CLICK} a light blue cell.`],
    back: ['戻る', 'Back'], skip: ['とばす', 'Skip'], next: ['次へ', 'Next'], play: ['遊ぶ', 'Play'], close: ['閉じる', 'Close'],
    name: ['レッスン', 'Lesson'], slices: ['スライス', 'Slices'],
    cell: { u: ['未定', 'undecided'], b: ['黒', 'black'], w: ['白', 'white'] },
  };

  // ---- a position and its rules ----
  const HUES = [290, 141, 190, 38, 232, 338];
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
    const lines = [];
    for (let d = 0; d < 4; d++) for (const c of co) if (!c[d]) lines.push(Array.from({ length: size[d] }, (_, k) => { const e = [...c]; e[d] = k; return at(e); }));
    return { s, size, n, co, id, layers, roomOf, near, lines, st: co.map(() => 'u') };
  }
  // step k of the walk: everything the steps before it have decided
  const moves = (x) => (x ? x.split(' ').map((m) => [m.slice(0, -1), m.slice(-1)]) : []);
  function walk(kind, k) {
    const { steps, ...board } = WALK[kind], s = steps[k], p = setUp({ ...board, ...s });
    for (const q of steps.slice(0, k)) for (const [c, v] of [...moves(q.want), ...moves(q.then)]) p.st[p.id(c)] = v;
    p.want = new Map(moves(s.want).map(([c, v]) => [p.id(c), v]));
    p.any = !!(s.free || s.tap || s.near || s.same);
    return p;
  }
  // the first rule this board breaks. strict: undecided cells count as white. A page about the
  // numbers looks at them first, so it never points at a rule that has not come up yet
  function problem(p, strict) {
    const { st, n, near, layers, roomOf, lines } = p, white = (i) => st[i] === 'w' || (strict && st[i] === 'u');
    const touch = () => { for (let i = 0; i < n; i++) if (st[i] === 'b') for (const j of near[i]) if (j > i && st[j] === 'b') return { kind: 'adj', cells: [i, j] }; return null; };
    const numbers = p.s.use === 'num' || p.s.tag === 0, a1 = !numbers && touch();
    if (a1) return a1;
    for (let L = 0; L < layers.length; L++) for (let k = 0; k < layers[L].length; k++) {
      const r = layers[L][k]; if (r.num === null) continue;
      const b = r.cells.filter((i) => st[i] === 'b').length;
      if (b > r.num) return { kind: 'over', room: [L, k], n: r.num };
      if (b < r.num && r.cells.every((i) => st[i] === 'b' || white(i))) return { kind: 'few', room: [L, k], n: r.num };
    }
    const a2 = numbers && touch();
    if (a2) return a2;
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
  const finished = (p) => !problem(p, true);

  // ---- drawing: q.see is what to point out (a problem, or the red line at the start) ----
  const f1 = (x) => Math.round(x * 10) / 10;
  const mathLetter = (d) => ['\u{1D465}', '\u{1D466}', '\u{1D467}', '\u{1D464}'][d];
  function cellSVG(q, i, x, y, r, o = {}) {
    const { p, see } = q, st = p.st[i], err = see?.kind === 'adj' && see.cells.includes(i), shut = see?.kind === 'shut' && see.cells.includes(i);
    const pick = q.picked.get(i), open = p.any || (p.want.has(i) && !q.done);
    const cls = ['ls-cell', { b: 'black', w: 'white', u: '' }[st], err ? 'err' : '', open ? 'open' : ''].filter(Boolean).join(' ');
    const ring = i === q.center || shut ? 'yellow' : pick !== undefined || q.glow.has(i) ? 'blue' : '';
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
    const { p } = q, [sx, sy] = p.size, D = 40, two = p.layers.length > 1, all = p.s.only !== 0, M = two ? 4 : 3, X0 = M + D / 2;
    const cx = (i) => X0 + p.co[i][0] * D, cy = (i) => X0 + p.co[i][1] * D;
    let s = two ? '' : `<rect class="ls-panel" x="${M}" y="${M}" width="${sx * D}" height="${sy * D}" rx="6"/>`;
    const box = (r, cls, inset, rx) => `<rect class="${cls}" x="${M + r.lo[0] * D + inset}" y="${M + r.lo[1] * D + inset}" width="${(r.hi[0] - r.lo[0] + 1) * D - 2 * inset}" height="${(r.hi[1] - r.lo[1] + 1) * D - 2 * inset}" rx="${rx}"/>`;
    const l = lineCells(q), L = q.see?.layer || 0, crossed = new Set(l.map((i) => p.roomOf[L][i]));
    const mark = (at, k) => (at === L && crossed.has(k) ? ' cross' : isBad(q, at, k));
    p.layers[0].forEach((r, k) => { s += box(r, 'ls-room' + mark(0, k), two ? 3.5 : 5, 8); });
    if (two && all) p.layers[1].forEach((r) => { s += box(r, 'ls-violet', 0, 11); });
    if (two) s += `<g>${p.layers[1].map((r, k) => (mark(1, k) ? box(r, 'ls-violet' + mark(1, k), 0, 11) : '')).join('')}</g>`; // over the others
    else for (let i = 0; i < p.n; i++) for (const j of p.near[i]) if (j > i) s += `<line class="${p.roomOf[0][i] === p.roomOf[0][j] ? 'ls-edge' : 'ls-dash'}" x1="${cx(i)}" y1="${cy(i)}" x2="${cx(j)}" y2="${cy(j)}"/>`;
    for (let i = 0; i < p.n; i++) {
      const a = p.layers[0][p.roomOf[0][i]], b = two && all ? p.layers[1][p.roomOf[1][i]] : null;
      const text = a.num !== null && a.cells[0] === i ? `<text class="${two ? 'ls-num two o' : 'ls-num'}" x="${cx(i)}" y="${cy(i) + (two ? 8 : 6)}">${a.num}</text>`
        : b && b.num !== null && b.cells[b.cells.length - 1] === i ? `<text class="ls-num two v" x="${cx(i)}" y="${cy(i) + 8}">${b.num}</text>` : '';
      s += cellSVG(q, i, cx(i), cy(i), 13, { text, focus: true, label: o.label });
    }
    // the line goes over the cells, and the blue frames show where to press
    const way = l.length ? [l[0], l[l.length - 1]] : q.done && p.s.path ? p.s.path.map(p.id) : null;
    const num = (i) => { const r = p.layers[0][p.roomOf[0][i]]; return r.num !== null && r.cells[0] === i; };
    const pt = (i, k) => `${cx(i) - (l.length && k && num(i) ? 9 : 0)} ${cy(i)}`; // the red line stops before a number
    s += `<g class="ls-over">${way ? `<path class="${l.length ? 'ls-red' : 'ls-blue'}" d="M${way.map(pt).join('L')}"/>` : ''}</g>`;
    const fr = q.room ? [q.room.cells[0], q.room.cells[q.room.cells.length - 1]] : (p.s.frame || []).map(p.id);
    s += `<g class="ls-frames${q.done && !q.room ? ' off' : ''}">${fr.map((a, k) => (k % 2 ? '' : `<rect x="${M + p.co[a][0] * D + 1}" y="${M + p.co[a][1] * D + 1}" width="${(p.co[fr[k + 1]][0] - p.co[a][0] + 1) * D - 2}" height="${(p.co[fr[k + 1]][1] - p.co[a][1] + 1) * D - 2}" rx="11"/>`)).join('')}</g>`;
    return svgTag('flat', sx * D + 2 * M, sy * D + 2 * M, 309 / (sx * D + 2 * M), s, o.name);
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
    if (q.see?.kind === 'adj') join('ls-red', ...q.see.cells); // they may lie in two panels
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
        const cross = lineCells(q).some((i) => p.roomOf[0][i] === k && p.co[i][2] === z && p.co[i][3] === w);
        s += `<rect class="ls-hue${cross ? ' cross' : isBad(q, 0, k)}"${hueStyle(r)} x="${x0}" y="${y0}" width="${(r.hi[0] - r.lo[0]) * D + 2 * RP}" height="${(r.hi[1] - r.lo[1]) * D + 2 * RP}" rx="8"/>`;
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
    return svgTag('slices', ML + sz * (PW + G) - G + 3, MT + sw * (PH + G) - G + 3, 1.3, s + tags, o.name);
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
    return svgTag('cubes', sw * (x1 - x0 + G) - G + 8, y1 - y0 + 8 + 18, 0.8, s);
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
    const L = document.documentElement.lang === 'en' ? 1 : 0, steps = WALK[kind].steps, four = kind === 'four';
    const t = (x, o) => (typeof x === 'string' ? SAY[x] : x)[L].replace(/\{(\w+)\}/g, (_, k) => o[k]);
    // one line for each sentence. fit() cuts a sentence between its phrases only when it is too wide, into as few lines
    // as possible and of about the same length (text-wrap: balance also cuts sentences that fit, in Safari)
    const phrases = (x, mark = '') => x.replace(/([^<])\//g, '$1\n').split('\n').map((r, n) => `<span class="ln">${r.split('|').map((k, m) => `<span class="ph">${n || m ? '' : mark}${k}</span>`).join(L ? ' ' : '')}</span>`).join('');
    const fit = (box) => {
      const css = getComputedStyle(box), room = box.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      if (room <= 0) return;
      for (const ln of box.querySelectorAll('.ln')) {
        ln.querySelectorAll('br').forEach((b) => b.remove());
        const ph = [...ln.children], n = ph.length;
        ph.forEach((e) => e.classList.remove('long'));
        const from = ph.map((e) => e.offsetLeft), to = ph.map((e, k) => from[k] + e.offsetWidth), wide = (a, b) => to[b] - from[a];
        ph.forEach((e, k) => e.classList.toggle('long', wide(k, k) > room)); // a phrase longer than the window may break anywhere
        if (wide(0, n - 1) <= room) continue;
        // best[k]: how the phrases from k on are cut: [lines, sum of the squared widths, where the next line starts]
        const best = Array(n + 1); best[n] = [0, 0, n];
        for (let a = n - 1; a >= 0; a--) {
          for (let b = a; b < n && (b === a || wide(a, b) <= room); b++) {
            const c = [best[b + 1][0] + 1, best[b + 1][1] + wide(a, b) ** 2, b + 1];
            if (!best[a] || c[0] < best[a][0] || (c[0] === best[a][0] && c[1] < best[a][1])) best[a] = c;
          }
        }
        for (let k = best[0][2]; k < n; k = best[k][2]) ph[k].before(document.createElement('br'));
      }
    };
    dlg = document.createElement('dialog');
    const el = dlg;
    el.className = `ls ls-${kind}`; el.tabIndex = -1; el.setAttribute('aria-label', t('name'));
    el.innerHTML = '<div class="ls-head"><span class="ls-rule"></span><span class="ls-count"></span>' +
      `<button type="button" class="ls-x" aria-label="${t('close')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>` +
      '<div class="ls-in"><div class="ls-text"><p class="ls-new"></p><h2></h2><p></p><p class="ls-go"></p></div><div class="ls-stage"></div></div>' +
      '<p class="ls-msg" role="status"></p>' +
      `<div class="ls-foot"><button type="button" class="ls-back">${t('back')}</button><button type="button" class="ls-next"><span>${t('skip')}</span><span>${t('next')}</span><span>${t('play')}</span></button></div>`;
    document.body.append(el);
    const $ = (c) => el.querySelector(c), stage = $('.ls-stage'), next = $('.ls-next');
    let at = 0, q = null, timer = 0;

    const refit = () => ['h2', '.ls-text p:not(.ls-new)', '.ls-go', '.ls-msg'].forEach((c) => fit($(c)));
    const say = (kindOf, x, o = {}) => {
      const msg = $('.ls-msg'), html = x ? `<span class="ls-say">${phrases(t(x, o), kindOf ? `<svg class="mark-i" viewBox="0 0 24 24" role="img" aria-label="${kindOf === 'ok' ? '✓' : '×'}"><path d="${MARK[kindOf]}"/></svg> ` : '')}</span>` : '';
      if (msg.dataset.html === html) return;
      msg.dataset.html = html; msg.innerHTML = html;
      window.latexSpacing?.(msg); fit(msg);
      if (html) msg.animate([{ opacity: 0 }, { opacity: 1 }], 160);
    };
    const label = (i) => {
      const c = q.p.co[i].map((k) => k + 1).slice(0, four ? 4 : 2).join(', '), st = SAY.cell[q.p.st[i]][L];
      return `(${c}) ${st}`;
    };
    const draw = () => {
      const o = { label, name: t('name') }, focus = document.activeElement?.closest?.('.ls-stage .ls-cell')?.dataset.i;
      const parts = four ? (q.p.s.solid ? [['3D', cubes(q)], [t('slices'), slices(q, o)]] : [['', slices(q, o)]]) : [['', flat(q, o)]];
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
      const c = `${at + 1} / ${steps.length}`;
      if ($('.ls-count').textContent !== c) $('.ls-count').textContent = c;
    };
    // the red line of a step is there from the start
    const start = (p) => (p.s.line ? { kind: 'line', cells: between(p, p.s.line.map(p.id)), layer: p.s.layer || 0 } : null);
    const between = (p, [a, b]) => { const l = p.lines.find((x) => x.includes(a) && x.includes(b)); return l.slice(l.indexOf(a), l.indexOf(b) + 1); };
    const show = (k) => {
      clearTimeout(timer);
      at = k;
      const s = steps[at], p = walk(kind, at);
      q = { p, see: s.hide ? null : start(p), done: !s.want && !p.any, picked: new Map(), center: -1, glow: new Set(four && !s.own ? p.want.keys() : []) };
      $('h2').innerHTML = phrases(s.h[L]);
      $('.ls-text p:not(.ls-new)').innerHTML = s.list ? `<span class="ls-list">${s.list[L].map((x, n) => `<span data-n="${n + 1}">${x}</span>`).join('')}</span>` : phrases(s.p[L]);
      $('.ls-go').innerHTML = s.go ? phrases(s.go[L]) : '';
      $('.ls-new').textContent = s.tag === undefined ? '' : TAGS[s.tag][L];
      $('.ls-rule').textContent = s.use ? USE[s.use][L] : '';
      window.latexSpacing?.($('.ls-text')); refit();
      $('.ls-back').disabled = !at;
      say('ok', '');
      draw();
    };
    // only the marked cells count, and a cell that is right stays as it is
    const press = (i) => {
      const { p } = q, s = p.s, me = q, next1 = { u: 'b', b: 'w', w: 'u' };
      if (s.free) {
        p.st[i] = next1[p.st[i]];
        if (p.st[i] === 'w') q.done = true;
        say('', s.free[p.st[i]]); draw(); return;
      }
      if (s.tap) { // which room is this?
        const r = p.layers[s.layer || 0][p.roomOf[s.layer || 0][i]];
        q.room = r; q.done = true; if (four) q.glow = new Set(r.cells);
        say('', s.tap, { r: r.id, n: r.cells.length, s: r.cells.length > 1 ? 's' : '' }); draw(); return;
      }
      if (s.same) { q.glow = new Set([i]); q.done = true; say('', s.same); draw(); return; }
      if (s.near) { // which cells are next to this one?
        q.center = i; q.done = true;
        q.picked = new Map(p.near[i].map((j) => [j, p.co[i].findIndex((c, d) => c !== p.co[j][d])]));
        say('', s.near, { n: p.near[i].length }); draw(); return;
      }
      if (q.done || performance.now() < q.until) return;
      if (!p.want.has(i)) {
        say('', s.own ? 'left' : four ? 'in4' : 'in');
        stage.querySelectorAll('.ls-frames rect, .ls-ring.blue').forEach((r) => r.animate([{ opacity: 1 }, { opacity: 0.15 }, { opacity: 1 }], { duration: 320, iterations: 2 }));
        return;
      }
      if (p.st[i] === p.want.get(i)) return;
      clearTimeout(timer);
      p.st[i] = next1[p.st[i]];
      const wrong = [...p.want].filter(([c, v]) => p.st[c] !== v && p.st[c] !== 'u').map(([c]) => c);
      if ([...p.want].every(([c, v]) => p.st[c] === v)) {
        q.done = true; q.see = null; q.glow = new Set(); say('ok', s.ok); draw();
        // what follows from it, one cell after the other
        moves(s.then).forEach(([c, v], k) => setTimeout(() => { if (q === me && el.isConnected) { p.st[p.id(c)] = v; draw(); } }, 320 + 130 * k));
        return;
      }
      const line = s.line && !s.hide ? start(p) : null;
      if (!wrong.length) { q.see = line; say('', ''); draw(); return; }
      const w = wrong.includes(i) ? i : wrong[0], name = p.co[w].slice(0, four ? 4 : 2).map((c) => c + 1).join('');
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
    window.addEventListener('resize', refit);
    document.fonts?.addEventListener('loadingdone', refit);
    el.addEventListener('close', () => {
      for (const ev of ['wheel', 'touchmove']) window.removeEventListener(ev, still);
      window.removeEventListener('resize', refit); document.fonts?.removeEventListener('loadingdone', refit);
      clearTimeout(timer);
      dlg = null; el.remove();
      document.dispatchEvent(new CustomEvent('lesson', { detail: { open: false, play: el.dataset.end === 'play' } }));
      if (el.dataset.end === 'play' && !four) scrollTo({ top: 0, behavior: 'smooth' }); // up to the game
    });
    show(0);
    el.showModal(); refit(); el.focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent('lesson', { detail: { open: true } }));
    return el;
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-lesson]'); if (!b) return;
    b.closest('dialog')?.close();
    open(b.dataset.lesson);
  });
  window.HeyawakeLesson = { open, isOpen: () => !!dlg, _test: { WALK, walk, problem, finished } };
})();
