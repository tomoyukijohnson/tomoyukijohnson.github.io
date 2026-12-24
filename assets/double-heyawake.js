// Double Heyawake (double-heyawake/): two room divisions on one board, solved by one coloring.
// This file is the page: drawing, controls, messages. The puzzles come from
// assets/double-heyawake-engine.js, made in a Web Worker; seeds, icons and message layout are
// shared with Heyawake (assets/heyawake2d.js).
(() => {
  const { LEVELS, engineFor, puzzleFor, unpack, UNK, WHITE, BLACK } = globalThis.DoubleHeyawake;
  const { seedText, parseSeed, readSeed, randomSeed, phrases, balance, esc, fmt, LINK, barTools, setupMore, tuck, settled, menuRows, setupMenuRows, labelMenuRows, lockSize, SEEDS, hash, now, syncClock, clockText, raceSlot, setupTips } = globalThis.Heyawake2D;
  const D = 40, PAD = 20, CR = 13, M = 3; // whole numbers; M: room for the outer violet line
  const ENGINE = document.querySelector('script[src*="double-heyawake-engine.js"]').src;

  // "|" marks where a line may break; {r}: orange or violet rooms (see ROOM)
  const ROOM = { ja: ['オレンジの部屋', '紫の部屋'], en: ['orange room', 'violet room'] };
  const HINT = {
    ja: {
      wrong: '点線で囲んだマスが|正解と違います。|直してから|続けましょう。',
      done: 'もう決まっていない|マスは|ありません。',
      r1: '黒マスは|隣り合わないので、|点線の黒マスの隣は|白です。',
      zero: '太枠の{r}の|数字は 0 なので、|この部屋のマスは|すべて白です。',
      full: '太枠の{r}には|もう {k} 個の|黒マスがあるので、|残りのマスは|白です。',
      all: '太枠の{r}は、|残りのマスを|すべて黒にしないと|{k} 個に|届きません。',
      r4: '残る 1 マスまで|白だと、|白マスの直線が|{r}を 3 つ|またぎます。|このマスは|黒です。',
      waysB: '太枠の{r}に|黒マスを {k} 個|置く方法を|全部考えると、|黄色のマスは|いつも|黒になります。',
      waysW: '太枠の{r}に|黒マスを {k} 個|置く方法を|全部考えると、|黄色のマスは|いつも|白になります。',
      r2: '点線のマスを|黒にすると、|黄色く光った部分の|白マスが|閉じ込められます。|なので、|このマスは|白です。',
      tryB: '点線のマスを|黒と仮定すると、|{e}。|なので、|このマスは|白です。',
      tryW: '点線のマスを|白と仮定すると、|{e}。|なので、|このマスは|黒です。',
      give: '簡単な手がかりが|見つからないので、|1 マスだけ|答えを|入れました。',
      end: { touch: 'やがて|黒マスが|隣り合います', room: 'やがて|太枠の{r}の|数字が|合わなくなります', span: 'やがて|白マスの直線が|{r}を 3 つ|またぎます', cut: 'やがて|白マスが|分断されます' },
    },
    en: {
      wrong: 'The circled cells|do not match|the solution.|Fix them first.',
      done: 'Every cell|is decided.',
      r1: 'Black cells never touch,|so the cells|next to the circled|black cell|are white.',
      zero: 'The outlined {r}|has the number 0,|so all its cells|are white.',
      full: 'The outlined {r}|already has|its {k} black cells,|so the rest|are white.',
      all: 'The outlined {r}|needs all|its remaining cells|to be black|to reach {k}.',
      r4: 'With one more white cell,|a white line|would cross|3 {r}s.|So this cell|is black.',
      waysB: 'In every way|of placing {k} black cells|in the outlined {r},|the highlighted cells|are black.',
      waysW: 'In every way|of placing {k} black cells|in the outlined {r},|the highlighted cells|are white.',
      r2: 'If the circled cell|were black,|the white cells|in the flashing area|would be shut in.|So it is white.',
      tryB: 'If the circled cell|were black,|{e}.|So it is white.',
      tryW: 'If the circled cell|were white,|{e}.|So it is black.',
      give: 'No simple step left,|so one cell|of the solution|was filled in.',
      end: { touch: 'two black cells|would end up touching', room: 'the outlined {r}|would end up|with the wrong number', span: 'a white line|would end up|crossing 3 {r}s', cut: 'the white cells|would end up|cut apart' },
    },
  };
  const TEXT = {
    ja: { fresh: '新しい問題', good: 'ここまで|ルール違反は|ありません。', solvedIn: '正解です！|{t}', making: '問題を|作っています…',
      r1: '黒マスが|隣り合っています。', r2: '白マスが|分断されています。',
      r3: ['オレンジの部屋の数字と|黒マスの数が|合いません。', '紫の部屋の数字と|黒マスの数が|合いません。'],
      r4: ['白マスの直線が|オレンジの部屋を 3 つ|またいでいます。', '白マスの直線が|紫の部屋を 3 つ|またいでいます。'],
      saved: 'この盤面を|一時保存しました。', loaded: '保存した盤面に|戻しました。', noSave: 'まだ保存した|盤面がありません。',
      lv: { easy: 'かんたん', normal: 'ふつう', oni: '鬼' }, seedK: 'シード', seedPh: 'シード（例：あかいねこ42）', seedPlay: 'シードで遊ぶ', word: 'ことば', go: '遊ぶ',
      badSeed: 'シードが|読み取れません。', copied: 'コピーしました', link: 'この問題のリンクをコピー', resume: '再開', pause: '一時停止',
      race: '対戦', quit: '対戦をやめる', quitAsk: '対戦をやめますか？', invite: 'URL をコピー', raceReplay: 'この対戦は|もう始まっています。|今から|同じ問題を解きます。', result: '結果をコピー', startAt: '{t} に開始', raceOn: '対戦中は|ヒントを|使えません。',
      waitNote: '同じ難易度で|「対戦」を押した人は、|同じ問題で|同時に始まります。|この間に URL を送れば、|相手も同じ対戦に|入れます。', resultText: 'ダブルへやわけ 対戦（{lv}・{at} 開始）{t}',
      tip: { more: 'その他', undo: '取り消し', redo: 'やり直し', reset: 'リセット', hint: 'ヒント：次の\u20051\u2005手を表示', check: 'チェック', save: '保存する (S)', load: '保存に戻す (L)', race: '対戦をやめる' },
      top: { back: 'ブログに戻る', ascii: ['ASCII（絵を文字で表示）', 'ASCII をやめる'], lang: '言語', help: '遊び方' } },
    en: { fresh: 'New puzzle', good: 'No rule broken|so far.', solvedIn: 'Solved!|{t}', making: 'Making|a puzzle…',
      r1: 'Two black cells|touch.', r2: 'The white cells|are cut apart.',
      r3: ['An orange room|has the wrong number|of black cells.', 'A violet room|has the wrong number|of black cells.'],
      r4: ['A white line|crosses 3 orange rooms.', 'A white line|crosses 3 violet rooms.'],
      saved: 'Board saved.', loaded: 'Back to the|saved board.', noSave: 'No board|saved yet.',
      lv: { easy: 'Easy', normal: 'Normal', oni: 'Fiendish' }, seedK: 'Seed', seedPh: 'Seed, e.g. redcat42', seedPlay: 'Play a seed', word: 'word', go: 'Play',
      badSeed: 'That seed|cannot be read.', copied: 'Copied', link: 'Copy a link to this puzzle', resume: 'Resume', pause: 'Pause',
      race: 'Compete', quit: 'Quit the race', quitAsk: 'Quit the race?', invite: 'Copy link', raceReplay: 'This race|has already started.|You are solving|the same puzzle now.', result: 'Copy result', startAt: 'Starts at {t}', raceOn: 'Hints are off|while competing.',
      waitNote: 'Everyone who presses Compete|on the same level|gets the same puzzle,|at the same moment.|Send the link now|and they can join|this race too.', resultText: 'Double Heyawake race ({lv}, started {at}): {t}',
      tip: { more: 'More', undo: 'Undo', redo: 'Redo', reset: 'Reset', hint: 'Hint: show the next step', check: 'Check', save: 'Save (S)', load: 'Restore (L)', race: 'Quit the race' },
      top: { back: 'Back to the blog', ascii: ['ASCII: pictures as text', 'Leave ASCII'], lang: 'Language', help: 'How to play' } },
  };
  // no keyboard on phones: leave out the (S) and (L) of save and restore
  if (globalThis.matchMedia && !matchMedia('(pointer: fine)').matches) {
    for (const { tip } of Object.values(TEXT)) for (const k of ['save', 'load']) tip[k] = tip[k].replace(/ \([SL]\)$/, '');
  }
  const lang = () => (document.documentElement.lang.startsWith('en') ? 'en' : 'ja');
  // the words for the two colors are written in their color
  const paint = (html) => html.replace(/オレンジの部屋|orange rooms?/g, '<span class="dh-word-o">$&</span>').replace(/紫の部屋|violet rooms?/g, '<span class="dh-word-v">$&</span>');

  // puzzles are made in a worker, so the screen never freezes; without workers, right here
  let worker = null, asked = 0;
  const waiting = new Map();
  const here = (n) => { const w = waiting.get(n); if (!w) return; waiting.delete(n); setTimeout(() => w.done(puzzleFor(w.id, w.level)), 30); };
  const make = (id, level, done) => {
    const n = ++asked;
    // a newer request replaces the one still being made
    if (waiting.size && worker) { worker.terminate(); worker = null; }
    waiting.clear();
    waiting.set(n, { id, level, done });
    try {
      if (!worker) {
        worker = new Worker(ENGINE);
        worker.onmessage = (e) => { const w = waiting.get(e.data.n); if (w) { waiting.delete(e.data.n); w.done(unpack(e.data.pz)); } };
        worker.onerror = () => { worker = null; for (const k of [...waiting.keys()]) here(k); };
      }
      worker.postMessage({ n, id, level });
    } catch { worker = null; here(n); }
  };

  function run(el) {
    const root = document.body, q = (sel) => root.querySelector(sel);
    const params = new URLSearchParams(location.search);
    let level = LEVELS[params.get('d')] ? params.get('d') : 'easy';
    let pz = null, E = null, st = null, W = 6, H = 6, N = 36, seedId = 0, busy = false;
    let undo = [], redo = [], saved = null, msg = null, msgKind = '';
    let marks, bad, why, whyRoom, trap, cutOff, fresh, hintTimer = 0, hintFill = null; // set in clearMarks
    let cur = -1, showCur = false;
    let mode = 'solo', raceStart = 0, raceReady = false, raceToken = 0; // solo, wait (for the start) or race
    let startAt = now(), endAt = 0, paused = false, pausedAt = 0, counting = 0, shownCount = 0, copiedAt = 0;

    // the board is kept in this browser, so a reload carries on where it was
    const KEY = 'double-heyawake:game2'; // new name whenever the generator changes: the same seed is then another puzzle
    const keep = {
      get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } },
      set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
    };
    const enc = (a) => Array.from(a, (v) => v + 1).join('');
    const dec = (x, n) => (typeof x === 'string' && x.length === n && /^[012]+$/.test(x) ? Int8Array.from(x, (c) => Number(c) - 1) : null);
    const elapsed = () => Math.max(0, (paused ? pausedAt : endAt || now()) - startAt);
    const persist = () => {
      if (!pz || busy || mode !== 'solo') return; // a race is never kept
      keep.set({ v: 1, level, seed: seedId, s: enc(st), saved: saved ? enc(saved) : null, u: undo.slice(-300), r: redo.slice(-300), t: elapsed(), done: !!endAt });
    };

    el.innerHTML =
      '<div class="hw-levels" role="group">' + Object.keys(LEVELS).map((k) => `<button type="button" data-lv="${k}"></button>`).join('') + menuRows(true) + '</div>' +
      `<div class="hw-status"><button type="button" class="hw-seed" data-act="link"><span class="hw-seed-k"></span> <b></b><svg viewBox="0 0 24 24" aria-hidden="true">${LINK}</svg></button><span class="hw-clock"><span class="hw-timer">0:00.0</span><button type="button" class="hw-pause" data-act="pause"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.8 8.8v6.4M14.2 8.8v6.4"/></svg></button></span><button type="button" class="hw-race" data-act="race"></button></div>` +
      '<div class="hw-stage"><div class="hw-board"></div><button type="button" class="hw-start" data-act="start"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg><span></span></button><b class="hw-cd" aria-live="assertive"></b><div class="hw-cover" aria-live="polite"><b class="hw-count"></b><span class="hw-at"></span><span class="hw-note"></span><div class="hw-cover-btns"><button type="button" class="hw-invite" data-act="invite"></button><button type="button" class="hw-race hw-quit" data-act="race"></button></div></div></div>' +
      '<div class="hw-bar"><button type="button" class="hw-text" data-act="fresh"></button><button type="button" class="hw-text hw-result" data-act="result" hidden></button>' +
      barTools() + '</div>' +
      '<div class="hw-msgwrap"><p class="hw-msg" role="status" aria-live="polite"></p></div>' +
      '<form class="hw-code"><p class="hw-code-cap"></p><div class="hw-code-row"><div class="hw-code-boxes"><div class="w"></div><span class="sep"></span><div class="w"></div><span class="sep"></span><div class="d"></div><div class="d"></div><input type="text" name="seed" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go"></div><button type="submit" class="hw-code-go"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6.5 18.5 12 13 17.5"/></svg></button></div><div class="hw-code-sug"></div></form>';
    setupMore(el.querySelector('.hw-bar'));
    // the level menu and the clock go to the top bar, the seed boxes to the section below
    const lv = el.querySelector('.hw-levels'), lvBtn = document.createElement('button');
    lvBtn.type = 'button'; lvBtn.className = 'hw-lv-btn'; lvBtn.setAttribute('aria-haspopup', 'true');
    lvBtn.innerHTML = '<b></b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg>';
    q('.hw-top-lv').append(lvBtn, lv);
    setupMenuRows();
    lockSize();
    const openLv = (o) => { lv.classList.toggle('open', o); lvBtn.setAttribute('aria-expanded', String(o)); };
    openLv(false);
    lvBtn.addEventListener('click', (e) => { e.stopPropagation(); openLv(!lv.classList.contains('open')); });
    document.addEventListener('click', () => openLv(false));
    q('.hw-top-clock').append(el.querySelector('.hw-clock'));
    q('.hw-code-slot').append(el.querySelector('.hw-code'));
    const board = el.querySelector('.hw-board'), msgEl = el.querySelector('.hw-msg'), timerEl = q('.hw-timer');

    const message = () => {
      const l = lang(), t = TEXT[l], sep = l === 'en' ? ' |' : '|';
      if (!msg) return '';
      if (msg.hint) {
        const h = HINT[l], o = msg.hint;
        return h[o.kind].replace('{e}', o.end ? h.end[o.end] : '').replace('{r}', ROOM[l][o.layer] ?? '').replace('{k}', o.k);
      }
      return msg.keys.map((k) => (Array.isArray(k) ? t[k[0]][k[1]] : t[k])).join(sep).replace('{t}', msg.t);
    };
    const label = () => {
      const l = lang(), t = TEXT[l];
      const name = (b, v) => { if (b) { b.dataset.tip = v; b.setAttribute('aria-label', v); b.removeAttribute('title'); } };
      root.querySelectorAll('.hw-bar .hw-icon').forEach((b) => name(b, t.tip[b.dataset.act || 'more']));
      root.querySelectorAll('.hw-item').forEach((b) => { b.lastElementChild.textContent = t.tip[b.dataset.act]; });
      root.querySelectorAll('[data-act="fresh"]').forEach((b) => { b.textContent = t.fresh; });
      root.querySelectorAll('.hw-race').forEach((b) => { b.textContent = mode === 'solo' ? t.race : t.quit; });
      q('.hw-result').textContent = t.result;
      q('.hw-at').textContent = mode === 'wait' && raceReady ? t.startAt.replace('{t}', clockText(raceStart)) : '';
      q('.hw-invite').textContent = copiedAt ? t.copied : t.invite;
      q('.hw-note').innerHTML = phrases(t.waitNote, l);
      balance(q('.hw-note'));
      root.querySelectorAll('[data-lv]').forEach((b) => { b.textContent = t.lv[b.dataset.lv]; b.setAttribute('aria-pressed', b.dataset.lv === level); });
      lvBtn.firstChild.textContent = t.lv[level];
      labelMenuRows(t);
      q('.hw-seed-k').textContent = copiedAt ? t.copied : t.seedK;
      q('.hw-seed b').textContent = seedText(seedId, l);
      q('.hw-seed').dataset.tip = t.link;
      q('.hw-start span').textContent = t.resume;
      name(q('.hw-pause'), t.pause);
      q('.hw-code-cap').textContent = t.seedPlay;
      q('.hw-code-go').setAttribute('aria-label', t.go);
      q('.hw-code input').setAttribute('aria-label', t.seedPh);
      name(q('.hw-top a[href="../"]'), t.top.back); name(q('.hw-top a[href="#rules"]'), t.top.help); name(q('.hw-top .site-lang-btn'), t.top.lang); name(q('.hw-top .ascii-link'), t.top.ascii[+('ascii' in document.documentElement.dataset)]);
      drawCode();
      const text = message(), wrap = msgEl.parentElement;
      msgEl.innerHTML = paint(phrases(text, l));
      msgEl.className = 'hw-msg ' + msgKind;
      balance(msgEl);
      if (text && text !== wrap.dataset.text) { wrap.classList.remove('on'); void wrap.offsetWidth; }
      wrap.dataset.text = text;
      wrap.classList.toggle('on', !!text);
    };
    new MutationObserver(label).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    // a message stays long enough to read, then fades away together with its marks on the board.
    // The solved message stays
    const STAY = ['solved', 'shown', 'solvedIn', 'making'];
    let fadeTimer = 0;
    const fadeAway = () => {
      msgEl.parentElement.classList.add('gone'); board.classList.add('fading');
      fadeTimer = setTimeout(() => { clearMarks(); draw(); board.classList.remove('fading'); }, 600);
    };
    const keepReading = (stays) => {
      clearTimeout(fadeTimer);
      msgEl.parentElement.classList.remove('gone'); board.classList.remove('fading');
      const n = msgEl.textContent.length;
      if (n && !stays) fadeTimer = setTimeout(fadeAway, Math.min(14000, Math.max(/err|hint/.test(msgKind) ? 6000 : 3500, 2000 + n * (lang() === 'en' ? 80 : 160))));
    };
    const say = (m, kind = '') => { msg = m && (typeof m === 'string' ? { keys: [m] } : m); msgKind = kind; label(); keepReading(STAY.includes(msg?.keys?.[0])); };
    const clearMarks = () => { marks = new Set(); bad = [new Set(), new Set()]; why = new Set(); whyRoom = null; trap = []; cutOff = false; fresh = new Set(); clearTimeout(hintTimer); hintFill = null; };
    clearMarks();

    // nothing to undo or redo: the arrow is grayed out
    const grayArrows = () => {
      el.querySelector('.hw-bar [data-act="undo"]').disabled = !undo.length;
      el.querySelector('.hw-bar [data-act="redo"]').disabled = !redo.length;
    };
    const draw = () => {
      grayArrows();
      if (!pz) return;
      const at = (v) => M + PAD + v * D, edge = (v) => M + v * D;
      const [or, vi] = pz.layers;
      let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W * D + 2 * M} ${H * D + 2 * M}" role="grid" aria-label="Double Heyawake">`;
      const cls = (L, k) => (bad[L].has(k) ? ' bad' : '') + (whyRoom && whyRoom[0] === L && whyRoom[1] === k ? ' why' : '');
      const box = (r, c, inset, rx) => `<rect class="${c}" x="${edge(r.x0) + inset}" y="${edge(r.y0) + inset}" width="${(r.x1 - r.x0 + 1) * D - 2 * inset}" height="${(r.y1 - r.y0 + 1) * D - 2 * inset}" rx="${rx}"/>`;
      // orange rooms, violet rooms, cells, numbers; a marked violet room again on top of its neighbors' lines
      or.rooms.forEach((r, k) => { s += box(r, 'dh-o' + cls(0, k), 3.5, 8); });
      vi.rooms.forEach((r) => { s += box(r, 'dh-v', 0, 11); });
      s += '<g>' + vi.rooms.map((r, k) => (cls(1, k) ? box(r, 'dh-v' + cls(1, k), 0, 11) : '')).join('') + '</g>';
      // the area a black cell would wall off: one rounded shape, flashing in yellow
      s += '<g' + (trap.length ? ` class="hw-trap${cutOff ? ' still' : ''}"` : '') + '>';
      const set = new Set(trap), h = D / 2 - 4, inTrap = (x, y) => x < W && y < H && set.has(y * W + x);
      for (const i of trap) {
        const x = i % W, y = (i / W) | 0, X = at(x), Y = at(y);
        s += `<rect x="${X - h}" y="${Y - h}" width="${2 * h}" height="${2 * h}" rx="8"/>`;
        if (inTrap(x + 1, y)) s += `<rect x="${X}" y="${Y - h}" width="${D}" height="${2 * h}"/>`;
        if (inTrap(x, y + 1)) s += `<rect x="${X - h}" y="${Y}" width="${2 * h}" height="${D}"/>`;
        if (inTrap(x + 1, y) && inTrap(x, y + 1) && inTrap(x + 1, y + 1)) s += `<rect x="${X}" y="${Y}" width="${D}" height="${D}"/>`;
      }
      s += '</g>';
      for (let i = 0; i < N; i++) {
        const X = at(i % W), Y = at((i / W) | 0), a = or.rooms[or.roomOf[i]], b = vi.rooms[vi.roomOf[i]];
        const clue = a.clue !== null && a.cells[0] === i ? ['o', a.clue] : b.clue !== null && b.cells[b.cells.length - 1] === i ? ['v', b.clue] : null;
        const c = ['hw-cell', st[i] === BLACK ? 'black' : st[i] === WHITE ? 'white' : '', marks.has(i) ? 'err' : ''].filter(Boolean).join(' ');
        s += `<g class="${c}" data-i="${i}"><rect class="hw-hit" x="${X - D / 2}" y="${Y - D / 2}" width="${D}" height="${D}"/>` +
          (fresh.has(i) ? `<circle class="hw-halo" cx="${X}" cy="${Y}" r="${CR + 3}"/>` : '') +
          `<circle class="hw-disc" cx="${X}" cy="${Y}" r="${CR}"/>` +
          (why.has(i) ? `<circle class="hw-why" cx="${X}" cy="${Y}" r="${CR + 3}"/>` : '') +
          (showCur && cur === i ? `<circle class="hw-cur" cx="${X}" cy="${Y}" r="${CR + 4.5}"/>` : '') +
          (clue ? `<text class="dh-clue ${clue[0]}" x="${X}" y="${Y + 8}">${clue[1]}</text>` : '') + '</g>';
      }
      // replace only the parts that changed, so nothing near the mouse flickers
      const tpl = document.createElement('template');
      tpl.innerHTML = s + '</svg>';
      const next = tpl.content.firstElementChild, old = board.firstElementChild;
      if (old && old.getAttribute('viewBox') === next.getAttribute('viewBox') && old.children.length === next.children.length) {
        const a = [...old.children], b = [...next.children];
        for (let k = 0; k < a.length; k++) if (a[k].outerHTML !== b[k].outerHTML) old.replaceChild(b[k], a[k]);
      } else board.replaceChildren(next);
      persist();
    };

    const urlFor = (whole) => {
      const p = new URLSearchParams(location.search);
      p.set('d', level); p.delete('s'); p.delete('race');
      // in a race: a link that joins it, without giving the puzzle away before the start
      if (mode !== 'solo') p.set('race', String(raceStart / 30000)); else p.set('s', seedText(seedId, 'en'));
      return (whole ? location.origin : '') + location.pathname + '?' + p.toString();
    };
    const load = (id = randomSeed(), then) => {
      busy = true; seedId = id;
      root.classList.add('making'); root.classList.remove('paused', 'counting');
      if (root.classList.contains('solved')) glideNew(() => root.classList.remove('solved'));
      paused = false; counting = 0; endAt = 0; startAt = pausedAt = now();
      clearMarks(); say('making');
      make(id, level, (made) => {
        pz = made; ({ W, H, N } = pz); E = engineFor(W, H);
        if (cur >= N) cur = N - 1;
        st = E.blank(); undo = []; redo = []; saved = null;
        startAt = pausedAt = now();
        busy = false; root.classList.remove('making');
        history.replaceState(null, '', urlFor(false));
        say(null);
        then?.();
        draw(); tick();
        window.pageDrawn?.(); settled(); // the page can appear (assets/steady.js)
      });
    };
    const solved = () => E.full(st) && !E.breaks(pz, st).length;
    // the New puzzle button opens like the fit-to-screen icon of 4D Heyawake: its width grows from 0,
    // so the icons beside it move with it. A width in px is needed for that, only while it moves
    let glideTimer = 0;
    const glideNew = (change) => {
      const b = q('.hw-bar [data-act="fresh"]');
      b.style.cssText = 'transition: none; width: max-content';
      root.style.setProperty('--new-w', b.getBoundingClientRect().width + 'px');
      b.style.width = '';
      root.classList.add('gliding');
      void b.offsetWidth; // start from where it is now
      b.style.transition = '';
      change();
      clearTimeout(glideTimer);
      glideTimer = setTimeout(() => { root.classList.remove('gliding'); root.style.removeProperty('--new-w'); }, 300);
    };
    // back: the solved board of last time, opened again (the New puzzle button is simply there)
    const finish = (back = false) => { const show = () => root.classList.add('solved'); if (back) show(); else glideNew(show); endAt = now(); q('.hw-result').hidden = mode !== 'race'; say({ keys: ['solvedIn'], t: fmt(endAt - startAt) }, 'ok'); };
    const setMode = (m) => {
      mode = m;
      root.classList.toggle('racing', m !== 'solo');
      root.classList.toggle('waiting', m === 'wait');
      q('.hw-result').hidden = true;
      label();
    };
    // compete, as in Heyawake: everyone who presses it on the same level gets the same puzzle, starting
    // together when the clock next shows 0 or 30 seconds, at least 8 s away so the puzzle is ready in time.
    // keep: a level picked while waiting keeps the same start time
    // slot: joining from a link (the start time, counted in half minutes)
    const startRace = async (keepTime, slot) => {
      raceReady = false; setMode('wait');
      const token = ++raceToken;
      await syncClock();
      if (token !== raceToken || mode !== 'wait') return; // quit while the clock was checked
      if (slot && slot * 30000 <= now()) { // a link to a race that is over: the same puzzle, on one's own
        setMode('solo');
        load(hash(slot) % SEEDS, () => say('raceReplay'));
        return;
      }
      raceStart = slot ? slot * 30000 : keepTime && raceStart - now() > 4000 ? raceStart : Math.ceil((now() + 8000) / 30000) * 30000;
      load(hash(raceStart / 30000) % SEEDS, () => { startAt = raceStart; raceReady = true; label(); });
    };
    // one move: [[cell, new value], ...]; undo keeps the old values, and a new move ends redo
    const change = (list, stack = undo) => {
      const back = list.map(([i]) => [i, st[i]]);
      for (const [i, v] of list) st[i] = v;
      stack.push(back);
    };
    const move = (list) => { change(list); redo = []; };

    const pause = () => {
      if (paused || busy || !pz || endAt || mode !== 'solo') return;
      paused = true; pausedAt = now(); root.classList.add('paused'); tick();
    };
    const tick = () => {
      if (counting) {
        const left = counting - now();
        if (left <= 0) { startAt += now() - pausedAt; counting = 0; paused = false; root.classList.remove('counting', 'paused'); }
        else {
          const n = Math.ceil(left / 1000), cd = q('.hw-cd');
          if (n !== shownCount) { shownCount = n; cd.textContent = n; cd.classList.remove('go'); void cd.offsetWidth; cd.classList.add('go'); }
        }
      }
      tuck(q('.hw-pause'), paused || !!endAt || mode !== 'solo');
      if (mode === 'wait') {
        const left = raceStart - now();
        q('.hw-count').textContent = raceReady ? Math.max(1, Math.ceil(left / 1000)) : '…';
        if (raceReady && left <= 0) { setMode('race'); startAt = raceStart; say('raceOn'); }
      }
      timerEl.textContent = busy || mode === 'wait' ? '0:00.0' : fmt(elapsed());
      timerEl.classList.toggle('done', !!endAt);
      if (copiedAt && now() - copiedAt > 1500) { copiedAt = 0; label(); }
    };
    setInterval(tick, 100);
    window.addEventListener('pagehide', persist);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      if (counting) { counting = 0; root.classList.remove('counting'); }
      pause(); persist();
    });

    // undecided -> black -> white -> undecided
    const press = (i) => {
      if (busy || !pz || i < 0 || i >= N || endAt || paused || mode === 'wait') return;
      move([[i, st[i] === UNK ? BLACK : st[i] === BLACK ? WHITE : UNK]]);
      clearMarks(); say(null);
      if (solved()) finish();
      draw();
    };
    const cellAt = (e) => { const g = e.target.closest('.hw-cell'); return g ? Number(g.dataset.i) : -1; };
    board.addEventListener('click', (e) => { const i = cellAt(e); if (i >= 0) { cur = i; press(i); } });
    board.addEventListener('pointermove', (e) => {
      const i = e.pointerType === 'mouse' ? cellAt(e) : -1;
      if (i < 0 || i === cur) return;
      cur = i;
      if (showCur) draw();
    });
    board.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') showCur = false; });

    const tool = async (act) => {
      if (act === 'race') {
        if (mode === 'solo') return startRace();
        if (mode === 'race' && !endAt && !confirm(TEXT[lang()].quitAsk)) return; // easy to hit by mistake
        raceToken++; setMode('solo'); return load();
      }
      if (mode === 'wait' && (act !== 'invite' || !raceReady)) return;
      if (act === 'result') {
        const t = TEXT[lang()];
        const text = t.resultText.replace('{lv}', t.lv[level]).replace('{at}', clockText(raceStart).slice(0, 5)).replace('{t}', fmt(endAt - startAt)) + '\n' + urlFor(true);
        try { await navigator.clipboard.writeText(text); q('.hw-result').textContent = t.copied; setTimeout(label, 1500); } catch { /* no clipboard */ }
        return;
      }
      if (mode === 'race' && (act === 'fresh' || act === 'hint')) return;
      if (act === 'fresh') return load();
      if (act === 'link' || act === 'invite') {
        try { await navigator.clipboard.writeText(urlFor(true)); copiedAt = now(); label(); } catch { /* no clipboard */ }
        return;
      }
      if (act === 'pause') return pause();
      if (act === 'start') { if (!counting) { counting = now() + 3000; shownCount = 0; root.classList.add('counting'); tick(); } return; }
      if (busy || !pz || paused || endAt) return; // a solved board stays as it is
      const after = () => { if (solved()) finish(); draw(); };
      if (act === 'undo' && undo.length) { const l = undo.pop(); clearMarks(); say(null); change(l, redo); after(); }
      if (act === 'redo' && redo.length) { const l = redo.pop(); clearMarks(); say(null); change(l, undo); after(); }
      if (act === 'reset') { undo = []; redo = []; st.fill(UNK); clearMarks(); say(null); draw(); }
      if (act === 'save') { saved = Int8Array.from(st); clearMarks(); say('saved', 'ok'); draw(); }
      if (act === 'load') {
        clearMarks();
        if (!saved) { say('noSave'); draw(); return; }
        const diff = [];
        for (let i = 0; i < N; i++) if (st[i] !== saved[i]) diff.push([i, saved[i]]);
        if (diff.length) move(diff);
        say('loaded', 'ok'); after();
      }
      if (act === 'hint') {
        // first the reason (rings, the room in its color, the flashing area), then the cells it decides
        // pressed again before the cells were filled: fill them now and go on to the next hint
        if (hintFill) { hintFill(); if (endAt) return; }
        clearMarks();
        const h = E.findHint(pz, st);
        why = new Set(h.why); whyRoom = h.room; trap = h.trap;
        say({ hint: { kind: h.kind, k: h.k, layer: h.layer, end: h.end } }, h.kind === 'wrong' ? 'err' : 'hint');
        draw();
        if (h.cells.length) hintFill = () => {
          clearTimeout(hintTimer); hintFill = null;
          move(h.cells.map((i) => [i, h.to]));
          trap = []; fresh = new Set(h.cells);
          after();
        };
        if (hintFill) hintTimer = setTimeout(hintFill, h.trap.length ? 1500 : 700);
      }
      if (act === 'check') {
        clearMarks();
        // only certain mistakes: a room that is too full, or fully decided and wrong; a fully decided white line
        const res = E.breaks(pz, st).filter((r) => {
          if (r.rule === 3) {
            const room = pz.layers[r.layer].rooms[r.room];
            return room.cells.filter((c) => st[c] === BLACK).length > room.clue || room.cells.every((c) => st[c] !== UNK);
          }
          return r.rule !== 4 || r.cells.every((c) => st[c] !== UNK);
        });
        const keys = [];
        for (const r of res) {
          // (R2) the shut-in area turns yellow, with the black cells around it; the rest is marked red
          if (r.rule === 2) { trap = [...new Set(r.cells.flatMap((c) => [c, ...E.nbrs[c].filter((d) => st[d] === BLACK)]))]; cutOff = true; }
          else r.cells.forEach((c) => marks.add(c));
          if (r.rule === 3) bad[r.layer].add(r.room);
          const k = r.rule > 2 ? ['r' + r.rule, r.layer] : 'r' + r.rule;
          if (!keys.some((o) => String(o) === String(k))) keys.push(k);
        }
        keys.sort((a, b) => (String(a) < String(b) ? -1 : 1));
        // more than two kinds of mistakes: the first two in words, all of them marked on the board
        say({ keys: keys.length ? keys.slice(0, 2) : ['good'] }, keys.length ? 'err' : 'ok');
        draw();
      }
    };
    root.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) tool(b.dataset.act); });
    root.querySelectorAll('[data-lv]').forEach((b) => b.addEventListener('click', () => { 
      if (b.dataset.lv === level || mode === 'race') return;
      level = b.dataset.lv;
      if (mode === 'wait') startRace(true); // still waiting for the start: same race, this level
      else load();
     }));

    const MOVES = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    document.addEventListener('keydown', (e) => {
      const t = e.target, k = e.key.toLowerCase();
      if (!pz || busy || t.closest?.('input, textarea, select, [contenteditable]')) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const a = k === 'z' ? (e.shiftKey ? 'redo' : 'undo') : k === 'y' ? 'redo' : null;
        if (a) { e.preventDefault(); tool(a); }
        return;
      }
      if (e.altKey) return;
      const over = board.matches(':hover'), mv = MOVES[e.key];
      if (mv) {
        e.preventDefault();
        if (cur < 0) cur = 0;
        else if (showCur) cur = Math.min(H - 1, Math.max(0, ((cur / W) | 0) + mv[1])) * W + Math.min(W - 1, Math.max(0, (cur % W) + mv[0]));
        showCur = true; draw();
      } else if (e.key === ' ' || (e.key === 'Enter' && (showCur || over))) {
        if ((t.closest?.('button, a') && !over) || cur < 0) return;
        e.preventDefault(); press(cur);
      } else if (e.key === 'Escape') { openLv(false); if (showCur) { showCur = false; draw(); } }
      else if (k === 's' || k === 'l') { e.preventDefault(); tool(k === 's' ? 'save' : 'load'); }
    });

    // the seed boxes: one hidden input behind them (as in Heyawake)
    const codeIn = q('.hw-code input');
    let codeTimer = 0;
    function drawCode() {
      const r = readSeed(codeIn.value), on = document.activeElement === codeIn, t = TEXT[lang()], caret = '<span class="caret"></span>';
      const boxes = root.querySelectorAll('.hw-code .w, .hw-code .d');
      r.words.forEach((w, k) => {
        const b = boxes[k], act = on && r.active === k;
        b.className = 'w' + (w.done ? ' done' : '') + (act ? ' on' : '') + (act && r.bad ? ' bad' : '');
        b.innerHTML = w.done ? esc(w.text) : w.text ? esc(w.text) + (act ? caret : '') + (w.cands[0] ? `<span class="ghost">${esc(w.cands[0].slice(w.text.length))}</span>` : '') : act ? caret : `<span class="ph">${t.word}</span>`;
      });
      for (let k = 0; k < 2; k++) {
        const b = boxes[2 + k], act = on && r.active === 2 && r.num.length === k;
        b.className = 'd' + (r.num[k] ? ' done' : '') + (act ? ' on' : '') + (on && r.active === 2 && r.bad && k === Math.min(r.num.length, 1) ? ' bad' : '');
        b.innerHTML = r.num[k] || (act ? caret : '');
      }
      q('.hw-code-go').disabled = !r.complete;
      const w = r.words[r.active];
      q('.hw-code-sug').innerHTML = on && w && !w.done && w.text && w.cands.length > 1 ? w.cands.slice(0, 5).map((c) => `<button type="button" data-cand="${esc(c)}">${esc(c)}</button>`).join('') : '';
    }
    const canon = (r, upto) => r.words.slice(0, upto).filter((w) => w.done).map((w) => w.text).join(' ');
    const take = (word) => { const r = readSeed(codeIn.value); codeIn.value = (canon(r, r.active) + ' ' + word + ' ').trimStart(); drawCode(); };
    const playCode = () => {
      const r = readSeed(codeIn.value);
      if (!r.complete) return say('badSeed', 'err');
      codeIn.value = ''; codeIn.blur(); window.scrollTo({ top: 0 }); load(r.id);
    };
    codeIn.addEventListener('input', () => {
      drawCode(); clearTimeout(codeTimer);
      const r = readSeed(codeIn.value);
      if (r.complete && r.num.length === 2) codeTimer = setTimeout(playCode, 350);
    });
    codeIn.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      const r = readSeed(codeIn.value), w = r.words[r.active];
      if (e.key === 'Tab' && !e.shiftKey && w && !w.done && w.text && w.cands[0]) { e.preventDefault(); take(w.cands[0]); }
      if (e.key === 'Backspace' && r.active > 0 && (r.active === 2 ? !r.num : !w.text)) { e.preventDefault(); codeIn.value = canon(r, r.active - 1); drawCode(); }
    });
    for (const ev of ['focus', 'blur']) codeIn.addEventListener(ev, () => setTimeout(drawCode, 0));
    codeIn.addEventListener('select', () => { const n = codeIn.value.length; if (codeIn.selectionStart !== n) codeIn.setSelectionRange(n, n); });
    q('.hw-code').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(codeTimer); playCode(); });
    q('.hw-code-sug').addEventListener('pointerdown', (e) => { const c = e.target.closest('[data-cand]'); if (c) { e.preventDefault(); take(c.dataset.cand); } });

    // the kept board comes back, unless the address asks for another puzzle
    const first = params.get('s') !== null ? parseSeed(params.get('s')) : null, old = keep.get();
    const same = old && old.v === 1 && LEVELS[old.level] && Number.isInteger(old.seed) && (first === null || first === old.seed) && (!params.get('d') || params.get('d') === old.level);
    const slot = raceSlot(params);
    if (slot) { startRace(false, slot); window.pageDrawn?.(); settled(); }
    else if (same) {
      level = old.level;
      load(old.seed, () => {
        const cells = dec(old.s, N);
        if (!cells) return;
        st = cells; saved = dec(old.saved, N);
        undo = Array.isArray(old.u) ? old.u : []; redo = Array.isArray(old.r) ? old.r : [];
        startAt = now() - Math.max(0, Number(old.t) || 0);
        if (old.done && solved()) finish(true);
      });
    } else load(first ?? undefined);
  }

  setupTips();
  run(document.querySelector('[data-double-heyawake]'));
})();
