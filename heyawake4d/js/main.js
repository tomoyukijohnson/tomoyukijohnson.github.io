import {
  createBoard, checkSolution, statesFromSolution, fmt, UNKNOWN, BLACK, WHITE,
} from './engine.js?v=202612180515';
import { View3D } from './view3d.js?v=202612180515';
import { SlicesView } from './slices.js?v=202612180515';
import { t } from './i18n.js?v=202612180515';
import { FIGURES } from './figures.js?v=202612180515';

// ---- storage (can throw in private browsing or sandboxed iframes) ----------
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
};

const $ = (sel) => document.querySelector(sel);
const params = new URLSearchParams(location.search);
// the language is shared with the rest of the site (assets/site-lang.js uses the same key)
let lang = params.get('lang') || store.get('site:lang') || store.get('heyawake4d:lang') ||
  (((navigator.languages && navigator.languages[0]) || navigator.language || '').startsWith('ja') ? 'ja' : 'en'); // the device language
if (!['ja', 'en'].includes(lang)) lang = 'en';

const GROUP_COLORS = ['#ff7f0e', '#9467bd', '#17becf', '#e377c2', '#8c564b', '#bcbd22'];
const coarse = window.matchMedia('(pointer: coarse)').matches;

async function fetchJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

// The 3D labels are drawn into canvases, so the LaTeX fonts must be loaded first.
function loadFonts() {
  const wanted = ['16px "LM Roman"', '700 16px "LM Sans"', '16px "LM Math"'].map((f) => document.fonts.load(f, '0w=\u{1D464}'));
  return Promise.race([Promise.allSettled(wanted), new Promise((r) => setTimeout(r, 2500))]);
}

// iPhone Safari ignores user-scalable=no; canceling its gesture events (and
// multi-finger touch moves outside the puzzle) keeps the page from zooming.
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener('touchmove', (e) => {
  if (e.touches.length > 1 && !e.target.closest('.slices-svg, .view3d-canvas')) e.preventDefault();
}, { passive: false });

async function main() {
  setupTooltips();
  fillHelp();
  applyLang();
  try {
    const list = await fetchJSON('puzzles/index.json');
    // ?p=<id> first, then the level played last time, else the first (easiest)
    const entry = list.find((e) => e.id === params.get('p')) ||
      list.find((e) => e.id === store.get('heyawake4d:puzzle')) || list[0];
    store.set('heyawake4d:puzzle', entry.id);
    setupLevels(list, entry);
    const puzzle = await fetchJSON('puzzles/' + entry.file);
    await loadFonts();
    start(puzzle);
  } catch (e) {
    console.error(e);
    setMessage('loadError', { e: e.message }, 'err');
  }
}

// ---------------------------------------------------------------------------
let message = null; // { key | parts, vars, kind } so it can be re-rendered on language change

function setMessage(key, vars = {}, kind = '') {
  message = { parts: [[key, vars]], kind };
  renderMessage();
}
let messageTimer = 0;
function setMessages(parts, kind) {
  message = { parts, kind };
  renderMessage();
  // check results fade out after 10 seconds
  clearTimeout(messageTimer);
  if (parts.length) messageTimer = setTimeout(() => { message = null; renderMessage(); }, 10000);
}
function renderMessage() {
  const el = $('#message');
  el.className = 'message ' + (message?.kind || '');
  el.textContent = message ? message.parts.map(([k, v]) => t(lang, k, v)).join(' ') : '';
}

// ---- level switch (top left): one entry per puzzle in puzzles/index.json ----
let renderLevels = () => {};
function setupLevels(list, current) {
  const btn = $('#level-btn'), menu = $('#level-menu');
  const name = (e) => (e.level && (e.level[lang] || e.level.ja)) || e.id;
  renderLevels = () => {
    btn.textContent = name(current);
    menu.innerHTML = '';
    for (const e of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitemradio');
      b.setAttribute('aria-checked', String(e.id === current.id));
      b.append(name(e));
      const size = document.createElement('span');
      size.className = 'size';
      size.textContent = e.size || '';
      b.append(size);
      b.onclick = () => {
        if (e.id === current.id) { open(false); return; }
        store.set('heyawake4d:puzzle', e.id);
        const u = new URL(location.href);
        u.searchParams.set('p', e.id);
        location.href = u.toString();
      };
      menu.append(b);
    }
  };
  const open = (o) => { menu.hidden = !o; btn.setAttribute('aria-expanded', String(o)); };
  btn.onclick = (ev) => { ev.stopPropagation(); open(menu.hidden); };
  document.addEventListener('pointerdown', (ev) => { if (!menu.hidden && !menu.contains(ev.target) && !btn.contains(ev.target)) open(false); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') open(false); });
  renderLevels();
}

function applyLang() {
  document.documentElement.lang = lang;
  document.title = t(lang, 'title');
  renderLevels();
  // a missing translation never shows its key: the element keeps its own text
  for (const el of document.querySelectorAll('[data-i18n]')) {
    const v = t(lang, el.dataset.i18n);
    if (v !== el.dataset.i18n) el.textContent = v;
  }
  // buttons get a label for screen readers and a short explanation shown on hover (see tooltips below)
  for (const el of document.querySelectorAll('[data-i18n-title]')) {
    el.removeAttribute('title');
    el.setAttribute('aria-label', t(lang, el.dataset.i18nTitle));
    el.dataset.tip = t(lang, 'tip_' + el.dataset.i18nTitle);
  }
  renderMessage();
}

// ---- tooltips: hovering a button explains it, in the current language ----
function setupTooltips() {
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.appendChild(tip);
  let timer = 0;
  const hide = () => { clearTimeout(timer); tip.hidden = true; };
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.('[data-tip]');
    if (!el || e.pointerType !== 'mouse') return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      tip.textContent = el.dataset.tip;
      tip.hidden = false;
      const r = el.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
      const below = r.top < window.innerHeight / 2; // top icons: below; bottom toolbar: above
      const x = Math.max(8, Math.min(window.innerWidth - tw - 8, r.left + r.width / 2 - tw / 2));
      tip.style.left = x + 'px';
      tip.style.top = (below ? r.bottom + 6 : r.top - th - 6) + 'px';
    }, 250);
  });
  document.addEventListener('pointerout', (e) => {
    const el = e.target.closest?.('[data-tip]');
    if (el && !el.contains(e.relatedTarget)) hide();
  });
  document.addEventListener('pointerdown', hide);
}

// help dialog: game figures and the toolbar's own icons
// The 3D gestures, as white icons on a dark card. Fades out after 10 s; a tap
// anywhere closes it sooner (and is not passed on to the puzzle).
const TOUCH_ICONS = {
  // one finger, circling arrow
  rotate: '<circle cx="24" cy="24" r="4.5" class="dot"/><path d="M37 24a13 13 0 1 1-3.8-9.2"/><path d="M34.8 8.6l-1.6 6.2-6.2-1.6"/>',
  // two fingers, arrows in four directions
  move: '<circle cx="19" cy="24" r="4" class="dot"/><circle cx="29" cy="24" r="4" class="dot"/>' +
    '<path d="M24 14V5M20.5 8.5L24 5l3.5 3.5M24 34v9M20.5 39.5L24 43l3.5-3.5M10 24H3M6.5 20.5L3 24l3.5 3.5M38 24h7M41.5 20.5L45 24l-3.5 3.5"/>',
  // two fingers spreading apart
  zoom: '<circle cx="19" cy="29" r="4" class="dot"/><circle cx="29" cy="19" r="4" class="dot"/>' +
    '<path d="M14 34l-8 8M6 36v6h6M34 14l8-8M36 6h6v6"/>',
  // a tap with a ripple
  tap: '<circle cx="24" cy="24" r="4.5" class="dot"/><circle cx="24" cy="24" r="10"/><circle cx="24" cy="24" r="16" class="faint"/>',
};
function showTouchTip() {
  const el = document.createElement('div');
  el.className = 'touch-tip';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', t(lang, 'tt_label'));
  const rows = ['rotate', 'move', 'zoom', 'tap'].map((k) =>
    `<li><svg viewBox="0 0 48 48" aria-hidden="true">${TOUCH_ICONS[k]}</svg><span>${t(lang, 'tt_' + k)}</span></li>`).join('');
  el.innerHTML = `<div class="touch-tip-card"><ul>${rows}</ul></div>`;
  document.body.appendChild(el);
  let gone = false;
  const close = () => {
    if (gone) return;
    gone = true;
    clearTimeout(timer);
    el.classList.add('out'); // still catches the rest of this tap while it fades
    setTimeout(() => el.remove(), 500);
  };
  const timer = setTimeout(close, 10000);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); close(); });
}

function fillHelp() {
  for (const el of document.querySelectorAll('.help [data-fig]')) {
    el.innerHTML = FIGURES[el.dataset.fig](el.closest('[data-lang]')?.dataset.lang || 'ja');
  }
  for (const el of document.querySelectorAll('.help [data-ico]')) {
    const src = document.querySelector(el.dataset.ico);
    if (src) el.appendChild(src.cloneNode(true));
  }
  // on a touch screen, the gestures get the same icons as the 3D view's first-time tip
  if (coarse) {
    for (const li of document.querySelectorAll('.help .ctl-more .gestures')) {
      const l = li.closest('[data-lang]').dataset.lang;
      const dl = document.createElement('dl');
      dl.className = 'ctl-btns ctl-touch';
      dl.innerHTML = ['rotate', 'move', 'zoom'].map((k) => {
        const [name, what] = t(l, 'tt_' + k).split(/[：:]\s*/);
        return `<dt><i class="ico touch-ico"><svg viewBox="0 0 48 48" aria-hidden="true">${TOUCH_ICONS[k]}</svg></i></dt>` +
          `<dd><strong>${name}</strong>${what[0].toUpperCase() + what.slice(1)}</dd>`; // a phrase, not a sentence: no period
      }).join('');
      li.closest('.ctl-more').before(dl);
      li.remove();
    }
  }
}

function start(puzzle) {
  const board = createBoard(puzzle);
  const key = `heyawake4d:${board.id}`;

  const game = {
    states: new Uint8Array(board.n),
    undo: [],
    redo: [],
    elapsed: 0, // ms, accumulated
    runStart: null, // ms timestamp while the clock runs
    active: false, // a move has been made and the puzzle is not solved
    solved: false,
    revealed: false,
    checkMarks: null, // highlights from the last full check
  };
  let hover = null, pinned = null, selected = null;

  // restore
  try {
    const saved = JSON.parse(store.get(key) || 'null');
    if (saved && saved.v === 1 && saved.s.length === board.n) {
      game.states = Uint8Array.from(saved.s, (ch) => Number(ch) % 3);
      game.elapsed = saved.e || 0;
      game.solved = !!saved.solved;
      game.revealed = !!saved.revealed;
      game.active = !!saved.active && !game.solved;
    }
  } catch { /* corrupted save: start fresh */ }

  const save = () => {
    store.set(key, JSON.stringify({
      v: 1, s: game.states.join(''), e: elapsedNow(), solved: game.solved,
      revealed: game.revealed, active: game.active,
    }));
  };

  // ---- clock ----
  const elapsedNow = () => game.elapsed + (game.runStart ? performance.now() - game.runStart : 0);
  const fmtTime = (ms) => {
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  };
  const clockRun = () => {
    if (game.active && !game.runStart && !document.hidden) game.runStart = performance.now();
  };
  const clockStop = () => {
    if (game.runStart) {
      game.elapsed += performance.now() - game.runStart;
      game.runStart = null;
    }
  };
  setInterval(() => { $('#timer').textContent = fmtTime(elapsedNow()); }, 500);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clockStop(); save(); } else clockRun();
  });
  window.addEventListener('pagehide', save);
  clockRun();

  // ---- views ----
  const view = new View3D($('#stage'), board, {
    onTap(i) {
      if (i === null) {
        if (pinned !== null) { pinned = null; view.setPinned(null); renderSlices(); }
        return;
      }
      cycle(i);
    },
    onHover(i) { setHover(i); },
    onLongPress: (i) => longPress(i),
  });
  // long press (both views): pin the cell, showing its coordinates and, with
  // the hint on, its neighbors
  function longPress(i) {
    pinned = i === pinned ? null : i;
    if (i !== null) select(i);
    view.setPinned(pinned);
    showCellInfo(pinned);
    renderSlices();
    if (i !== null && navigator.vibrate) navigator.vibrate(12);
  }
  let slices = null;
  const renderSlices = () => slices && slices.render(game.states, currentFeedback, hint ? hover ?? pinned : null, selected);

  function setHover(i) {
    hover = i;
    view.setHover(i);
    showCellInfo(i ?? pinned);
    renderSlices();
  }
  function select(i) {
    selected = i;
    view.setSelected(i);
  }

  // ---- moves ----
  function cycle(i) {
    const next = [BLACK, WHITE, UNKNOWN][game.states[i]];
    apply([[i, game.states[i], next]], true);
    select(i);
    // touch screens have no hover: the last tapped cell is pinned, so the hint
    // shows its neighbors right away (a long press pins a cell too)
    if (coarse && pinned !== i) { pinned = i; view.setPinned(i); renderSlices(); }
    showCellInfo(i);
  }

  function apply(changes, record) {
    if (!changes.length) return;
    for (const [i, , to] of changes) game.states[i] = to;
    if (record) {
      game.undo.push(changes);
      game.redo.length = 0;
    }
    if (game.solved) game.solved = false;
    game.active = true;
    game.checkMarks = null;
    clockRun();
    refresh(true);
    save();
  }

  function undo() {
    const ch = game.undo.pop();
    if (!ch) return;
    game.redo.push(ch);
    apply(ch.map(([i, from, to]) => [i, to, from]).reverse(), false);
  }
  function redo() {
    const ch = game.redo.pop();
    if (!ch) return;
    game.undo.push(ch);
    apply(ch, false);
  }
  function setAll(target) {
    const changes = [];
    for (let i = 0; i < board.n; i++) if (game.states[i] !== target[i]) changes.push([i, game.states[i], target[i]]);
    apply(changes, true);
  }

  // ---- feedback ----
  let currentFeedback = { error: new Set(), overRooms: new Set(), groupColor: new Map() };

  function refresh(fromMove) {
    const unknown = game.states.reduce((s, v) => s + (v === UNKNOWN ? 1 : 0), 0);
    if (fromMove) {
      if (unknown === 0 && !game.solved) fullCheck(true);
      else setMessages([], ''); // a move clears the last check message
    }
    // It is a puzzle: rule violations are shown only after the player presses
    // the check button (game.checkMarks), never live while playing. Any move
    // clears them again.
    const cm = game.checkMarks;
    const fb = cm
      ? { error: new Set(cm.error), overRooms: new Set(cm.overRooms), groupColor: cm.groupColor }
      : { error: new Set(), overRooms: new Set(), groupColor: new Map() };
    currentFeedback = fb;
    view.setStates(game.states, fb);
    renderSlices();

    $('#undo').disabled = !game.undo.length;
    $('#redo').disabled = !game.redo.length;
  }

  // auto: the board was just filled in. A correct board is announced as solved;
  // a wrong one is not revealed (the player can press check).
  function fullCheck(auto) {
    const res = checkSolution(board, (i) => game.states[i] === BLACK);
    const unknown = game.states.some((v) => v === UNKNOWN);
    if (!res.ok && auto) { setMessages([], ''); return; }
    if (res.ok) {
      game.checkMarks = null;
      if (game.revealed) {
        setMessages([['revealed', {}]], 'ok');
      } else {
        clockStop();
        game.solved = true;
        game.active = false;
        setMessages([['solved', { t: fmtTime(game.elapsed) }]], 'ok solved');
      }
      save();
      return;
    }
    const marks = { error: new Set(), overRooms: new Set(), groupColor: new Map() };
    const parts = [];
    if (res.r1.length) {
      res.r1.forEach(([i, j]) => { marks.error.add(i); marks.error.add(j); });
      parts.push(['r1', {}]);
    }
    if (res.r2.length) {
      res.r2.slice(1).forEach((g, k) => g.forEach((i) => marks.groupColor.set(i, GROUP_COLORS[k % GROUP_COLORS.length])));
      parts.push(['r2', { k: res.r2.length }]);
    }
    if (res.r3.length) {
      res.r3.forEach((x) => marks.overRooms.add(x.room));
      parts.push(['r3', { list: res.r3.map((x) => board.rooms[x.room].id).join(', ') }]);
    }
    if (res.r4.length) {
      res.r4.forEach((r) => r.cells.forEach((c) => marks.error.add(c)));
      parts.push(['r4', {}]);
    }
    if (unknown) parts.push(['unknownNote', {}]);
    game.checkMarks = marks;
    setMessages(parts, 'err');
    if (!auto) refresh(false);
  }

  // bottom-right: coordinates in Computer Modern and the room as the same
  // letter badge the slices view uses, e.g. (1, 1, 2, 3) 部屋 [O]（数字 2）
  function showCellInfo(i) {
    const el = $('#cellinfo');
    el.textContent = '';
    if (i === null || i === undefined) return;
    const room = board.rooms[board.roomOf[i]];
    const tag = document.createElement('span');
    tag.className = 'room-tag';
    tag.textContent = room.id;
    tag.style.color = tag.style.borderColor = room.edge;
    const [before, after] = t(lang, 'cellInfo', { c: fmt(board.coords[i]), r: '\u0000' }).split('\u0000');
    el.append(before, tag, after);
    if (room.clue !== null) el.append(t(lang, 'cellClue', { k: room.clue }));
    window.latexSpacing?.(el);
  }

  // ---- toolbar ----
  $('#undo').onclick = undo;
  $('#redo').onclick = redo;
  $('#reset').onclick = () => {
    setAll(new Uint8Array(board.n));
    game.elapsed = 0;
    game.runStart = null;
    game.active = false;
    game.revealed = false;
    save();
  };
  $('#check').onclick = () => fullCheck(false);
  $('#reset-view').onclick = () => view.resetView();
  // view options popover
  const opts = $('#opts'), optsBtn = $('#opts-btn');
  const setOpts = (open) => { opts.hidden = !open; optsBtn.setAttribute('aria-expanded', String(open)); };
  optsBtn.onclick = (e) => { e.stopPropagation(); setOpts(opts.hidden); };
  document.addEventListener('pointerdown', (e) => {
    if (!opts.hidden && !opts.contains(e.target) && !optsBtn.contains(e.target)) setOpts(false);
  });
  $('#front-view').onclick = () => view.frontView();
  if (puzzle.solution) {
    $('#show-solution').onclick = () => {
      if (!window.confirm(t(lang, 'confirmSolution'))) return;
      game.revealed = true;
      setAll(statesFromSolution(board, puzzle.solution));
    };
  } else {
    $('#show-solution').hidden = true;
  }

  // hint: light up the neighbors of the hovered / long-pressed cell
  let hint = store.get('heyawake4d:hint') === '1';
  const setHint = (on) => {
    hint = on;
    $('#hint').setAttribute('aria-pressed', String(on));
    store.set('heyawake4d:hint', on ? '1' : '0');
    view.setOption('hint', on);
    renderSlices();
  };
  $('#hint').onclick = () => setHint(!hint);
  setHint(hint);

  $('#opt-lines').onchange = (e) => view.setOption('showLines', e.target.checked);
  $('#opt-xray').onchange = (e) => view.setOption('xray', e.target.checked);
  // dashed lines between rooms in the 3D view: on by default, remembered
  const dashesOn = store.get('heyawake4d:dashes') !== '0';
  $('#opt-dashes').checked = dashesOn;
  view.setOption('dashes', dashesOn);
  $('#opt-dashes').onchange = (e) => {
    view.setOption('dashes', e.target.checked);
    store.set('heyawake4d:dashes', e.target.checked ? '1' : '0');
  };
  $('#opt-spread').oninput = (e) => view.setOption('spread', Number(e.target.value));

  const focusBox = $('#focus');
  // w = 1, 2, ... typeset like LaTeX's $w = 1$: math-italic w, roman digits, spaced =
  const focusOpts = [[null, null], ...Array.from({ length: board.size[3] }, (_, w) => [w, `<var>\u{1D464}</var><span class="tex">\u2005=\u2005${w + 1}</span>`])];
  for (const [w, label] of focusOpts) {
    const b = document.createElement('button');
    b.type = 'button';
    if (label) { b.innerHTML = label; b.setAttribute('aria-label', `w = ${w + 1}`); }
    else b.dataset.i18n = 'focusAll';
    b.setAttribute('aria-pressed', String(w === null));
    b.onclick = () => {
      focusBox.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
      b.setAttribute('aria-pressed', 'true');
      view.setOption('focusW', w);
    };
    focusBox.appendChild(b);
  }

  // axis legend (also the color key for "show lines")
  view.setLegend($('#axes'));

  // 3D / slices tabs
  const setViewMode = (mode) => {
    $('#stage-wrap').hidden = mode !== '3d';
    $('#slices-wrap').hidden = mode !== 'slices';
    document.body.dataset.view = mode;
    viewMode = mode;
    for (const b of document.querySelectorAll('[data-view-pick]')) b.setAttribute('aria-pressed', String(b.dataset.viewPick === mode));
    setOpts(false);
    if (mode === 'slices' && !slices) {
      slices = new SlicesView($('#slices-wrap'), board, {
        onTap: (i) => cycle(i), onHover: setHover, onLongPress: (i) => longPress(i),
        onZoom: (z) => { $('#slices-fit').hidden = !z; },
      });
    }
    renderSlices();
    store.set('heyawake4d:view', mode);
    maybeTouchTip();
  };
  let viewMode = '3d', started = false;
  // first time in the 3D view on a touch screen: show the gestures once
  const maybeTouchTip = () => {
    if (!started || !coarse || viewMode !== '3d' || $('#help').open || store.get('heyawake4d:touchTipSeen')) return;
    store.set('heyawake4d:touchTipSeen', '1');
    showTouchTip();
  };
  $('#slices-fit').onclick = () => slices && slices.resetZoom();
  for (const b of document.querySelectorAll('[data-view-pick]')) b.onclick = () => setViewMode(b.dataset.viewPick);
  setViewMode(store.get('heyawake4d:view') === 'slices' ? 'slices' : '3d');

  // language, help
  // language: a small drop-down under the globe icon
  const langMenu = $('#lang-menu'), langBtn = $('#lang');
  const setLangMenu = (open) => {
    langMenu.hidden = !open;
    langBtn.setAttribute('aria-expanded', String(open));
    langMenu.querySelectorAll('[data-lang-pick]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.langPick === lang)));
  };
  langBtn.onclick = (e) => { e.stopPropagation(); setLangMenu(langMenu.hidden); };
  document.addEventListener('pointerdown', (e) => {
    if (!langMenu.hidden && !langMenu.contains(e.target) && !langBtn.contains(e.target)) setLangMenu(false);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setLangMenu(false); });
  langMenu.onclick = (e) => {
    const b = e.target.closest('[data-lang-pick]');
    if (!b) return;
    setLangMenu(false);
    if (b.dataset.langPick === lang) return;
    lang = b.dataset.langPick;
    store.set('site:lang', lang);
    applyLang();
    view.setLegend($('#axes'));
    refresh(false);
    showCellInfo(hover ?? pinned ?? selected);
  };
  $('#help-btn').onclick = () => $('#help').showModal();
  $('#help-close').onclick = () => $('#help').close();
  $('#help').addEventListener('click', (e) => { if (e.target === $('#help')) $('#help').close(); });

  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
  });

  // theme colors for the 3D scene
  const readTheme = () => {
    const cs = getComputedStyle(document.documentElement);
    view.setThemeColors({
      fg: cs.getPropertyValue('--fg').trim(),
      faint: cs.getPropertyValue('--faint').trim(),
      box: cs.getPropertyValue('--box').trim(),
      undecided: cs.getPropertyValue('--undecided').trim(),
      blackEdge: cs.getPropertyValue('--black-edge').trim(),
      dark: cs.getPropertyValue('--dark').trim() === '1',
    });
  };
  readTheme();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readTheme);

  applyLang();
  refresh(false);
  if (game.solved) setMessages([['solved', { t: fmtTime(game.elapsed) }]], 'ok solved');
  else setMessages([], '');

  // if the LaTeX fonts arrive after the images were drawn (slow first visit),
  // draw them again with the right fonts
  document.fonts.addEventListener('loadingdone', () => view.refreshTextures());
  document.fonts.ready.then(() => view.refreshTextures());

  // first visit: open the explanation straight away (once; the ? button opens it later)
  if (!store.get('heyawake4d:helpSeen')) {
    store.set('heyawake4d:helpSeen', '1');
    $('#help').showModal();
  }
  // the touch tip waits until the explanation is closed
  started = true;
  if ($('#help').open) $('#help').addEventListener('close', maybeTouchTip, { once: true });
  else maybeTouchTip();

  // for debugging in the console
  window.heyawake = { board, game, view };
}

main();
