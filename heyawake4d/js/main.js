import {
  createBoard, checkSolution, checkProgress, statesFromSolution, fmt, UNKNOWN, BLACK, WHITE,
} from './engine.js?v=202612251406';
import { createHints } from './hint.js?v=202612251406';
import { View3D } from './view3d.js?v=202612251406';
import { SlicesView } from './slices.js?v=202612251406';
import { hsl } from './palette.js?v=202612251406';
import { t } from './i18n.js?v=202612251406';
import { FIGURES } from './figures.js?v=202612251406';
import { seedText, readSeed, randomSeed } from './seeds.js?v=202612251406';

// ---- storage (can throw in private browsing or sandboxed iframes) ----------
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
};

const $ = (sel) => document.querySelector(sel);
const params = new URLSearchParams(location.search);
// the language is shared with the rest of the site (assets/site-lang.js uses the same key)
let lang = document.documentElement.getAttribute('data-lang-fixed') || params.get('lang') || store.get('site:lang') || store.get('heyawake4d:lang') ||
  // the device language; search engines' crawlers (which report English) get Japanese, the page's own
  ((/bot\b|crawl|spider|slurp|Google-InspectionTool|Mediapartners/i.test(navigator.userAgent) ? 'ja'
    : (navigator.languages && navigator.languages[0]) || navigator.language || '').startsWith('ja') ? 'ja' : 'en');
if (!['ja', 'en'].includes(lang)) lang = 'en';

const GROUP_COLORS = ['#ff7f0e', '#9467bd', '#17becf', '#e377c2', '#8c564b', '#bcbd22'];
const coarse = window.matchMedia('(pointer: coarse)').matches;

const early = new Map(); // files asked for ahead of time
function fetchJSON(url) {
  const p = early.get(url) || getJSON(url);
  early.delete(url);
  return p;
}
async function getJSON(url) {
  // from this file's folder, so the English address (/en/heyawake4d/) finds the same puzzles
  const r = await fetch(new URL('../' + url, import.meta.url), { cache: 'no-cache' });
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
// a trackpad pinch on a computer (ctrl + wheel) zooms the puzzle, never the whole page
// (the keyboard's ctrl + / ctrl - still zoom the page)
document.addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
document.addEventListener('touchmove', (e) => {
  if (e.touches.length > 1 && !e.target.closest('.slices-svg, .view3d-canvas')) e.preventDefault();
}, { passive: false });

const themeColors = () => {
  const cs = getComputedStyle(document.documentElement);
  return {
    fg: cs.getPropertyValue('--fg').trim(),
    faint: cs.getPropertyValue('--faint').trim(),
    box: cs.getPropertyValue('--box').trim(),
    undecided: cs.getPropertyValue('--undecided').trim(),
    blackEdge: cs.getPropertyValue('--black-edge').trim(),
    dark: cs.getPropertyValue('--dark').trim() === '1',
  };
};

// the 3D board of the first lesson (assets/lesson.js): this game's own 3D view on the lesson's puzzle.
// rooms: { id, lo, hi, num, hue }, st: 'u', 'b' or 'w' for each cell. on.onTurn: the player has turned it
window.HeyawakeLesson.view3d = (el, { size, rooms, st }, on) => {
  const board = createBoard({
    id: 'lesson', size,
    rooms: rooms.map((r) => ({ id: r.id, min: r.lo.map((c) => c + 1), max: r.hi.map((c) => c + 1), clue: r.num, fill: hsl(r.hue, 1, 0.85), edge: hsl(r.hue, 0.74, 0.36) })),
  });
  const none = () => {};
  const view = new View3D(el, board, { colors: themeColors(), onDrawn: on.onDrawn, onTap: none, onHover: none, onLongPress: none });
  view.setStates(Uint8Array.from(st, (c) => ({ u: UNKNOWN, b: BLACK, w: WHITE })[c]), { error: new Set(), overRooms: new Set(), groupColor: new Map() });
  view.fitTurned();
  const c = view.controls, from = [c.getAzimuthalAngle(), c.getPolarAngle()];
  c.addEventListener('change', () => { if (Math.hypot(c.getAzimuthalAngle() - from[0], c.getPolarAngle() - from[1]) > 0.35) on.onTurn(); });
  return view;
};

async function main() {
  // the list and (most likely) the puzzle played last, side by side rather than one after the other
  const likely = params.get('p') || store.get('heyawake4d:puzzle') || 'nyumon-2222';
  for (const f of ['index', ...(/^[\w-]+$/.test(likely) && !params.get('race') && !params.get('s') && !store.get('heyawake4d:seed:' + likely) ? [likely] : [])]) {
    const p = getJSON(`puzzles/${f}.json`);
    p.catch(() => {}); // reported where it is used
    early.set(`puzzles/${f}.json`, p);
  }
  setupTooltips();
  setupSeedDialog();
  fillHelp();
  applyLang();
  // first visit: the first lesson, straight away, before the puzzle and the 3D scene
  // are ready (once; the explanation behind the ? button opens it later). Not in a race.
  if (!/^\d{6,}$/.test(params.get('race') || '') && !store.get('heyawake4d:helpSeen')) {
    store.set('heyawake4d:helpSeen', '1');
    window.HeyawakeLesson.open('four');
  }
  try {
    const list = await fetchJSON('puzzles/index.json');
    // ?p=<id> first, then the level played last time, else the first (easiest)
    const entry = list.find((e) => e.id === params.get('p')) ||
      list.find((e) => e.id === store.get('heyawake4d:puzzle')) || list[0];
    store.set('heyawake4d:puzzle', entry.id);
    // ?race=<slot>: a race. Everyone who presses Compete on this level in the same half
    // minute gets the same puzzle (made from the slot) and starts at slot × 30 s.
    const slot = /^\d{6,}$/.test(params.get('race') || '') ? Number(params.get('race')) : null;
    const race = slot !== null && entry.gen ? { slot, start: slot * 30000, entry, level: () => levelName(entry) } : null;
    // ?s=<seed> (or the seed played last on this level): a new puzzle made from a word seed,
    // the same on every device. Without one, the level's own fixed puzzle.
    let seedId = null;
    if (!race && entry.gen) {
      const fromUrl = params.get('s') !== null ? readSeed(params.get('s')).id : null;
      seedId = fromUrl ?? (params.get('s') === null && params.get('p') === null ? numOrNull(store.get('heyawake4d:seed:' + entry.id)) : null);
      store.set('heyawake4d:seed:' + entry.id, seedId === null ? '' : String(seedId));
    }
    setupLevels(list, entry, race, seedId);
    if (seedId !== null) {
      setMessage('generating');
      const size = entry.size.split(/[×x]/).map(Number);
      const puzzle = await makePuzzle({
        // the layout is in the id: a board kept from before Standard changed is not put on a new puzzle
        id: `seed-${entry.id}${entry.gen.layout ? '-' + entry.gen.layout : ''}-${seedId}`, size, ...entry.gen,
        seed: hash(seedId * 7 + list.indexOf(entry) + 1) ^ 0x5EED5EED, title: { ja: 'シード', en: 'Seed' },
      });
      await loadFonts();
      message = null; renderMessage();
      start(puzzle);
    } else if (race) {
      const cover = raceCover(race);
      if (race.start > now()) window.pageDrawn?.(); // the page can appear (assets/steady.js)
      else cover.hide(); // already started: straight to the board
      checkClock();
      await new Promise((r) => setTimeout(r, 30)); // let the cover paint before the work
      const { generate } = await import('./generate.js?v=202612251406');
      const size = entry.size.split(/[×x]/).map(Number);
      const puzzle = generate({
        id: `race-${slot}-${entry.id}`, size, ...entry.gen,
        seed: hash(slot * 7 + list.indexOf(entry) + 1), title: { ja: '対戦', en: 'Race' },
      });
      await loadFonts();
      start(puzzle, race);
      cover.ready();
    } else {
      const puzzle = await fetchJSON('puzzles/' + entry.file);
      await loadFonts();
      start(puzzle);
    }
    await firstFrame; // the 3D board is on the screen, so the page appears with it
    window.pageDrawn?.();
  } catch (e) {
    console.error(e);
    setMessage('loadError', { e: e.message }, 'err');
    window.pageDrawn?.();
  }
}

const numOrNull = (v) => (v && /^\d+$/.test(v) ? Number(v) : null);
// a generated puzzle: in a worker when the browser has module workers, else here
function makePuzzle(opts) {
  return new Promise((resolve, reject) => {
    const here = () => import('./generate.js?v=202612251406').then((m) => resolve(m.generate(opts)), reject);
    let w;
    try { w = new Worker(new URL('./genworker.js?v=202612251406', import.meta.url), { type: 'module' }); } catch { here(); return; }
    w.onmessage = (e) => { w.terminate(); resolve(e.data); };
    w.onerror = (e) => { e.preventDefault?.(); w.terminate(); here(); };
    w.postMessage(opts);
  });
}
// the address of a seed puzzle (English words: plain letters in the address)
function seedURL(entry, id) {
  const u = new URL(location.href);
  const l = u.searchParams.get('lang');
  u.search = '';
  if (l) u.searchParams.set('lang', l);
  u.searchParams.set('p', entry.id);
  if (id !== null) u.searchParams.set('s', seedText(id, 'en'));
  return u.toString();
}

// ---- races ------------------------------------------------------------------
// a 32-bit integer hash, so neighboring slots give unrelated puzzles
function hash(n) {
  let x = (n ^ 0x9E3779B9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85EBCA6B) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xC2B2AE35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}
// the start is set by each device's clock; a clock more than 1.5 s off is corrected from
// the server's Date header (which counts whole seconds)
let clockOffset = 0;
const now = () => Date.now() + clockOffset;
async function checkClock() {
  try {
    const t0 = Date.now();
    const r = await fetch(location.pathname + '?clock=' + t0, { method: 'HEAD', cache: 'no-store' });
    const t1 = Date.now(), d = Date.parse(r.headers.get('date'));
    if (!isNaN(d) && Math.abs(d + 500 - (t0 + t1) / 2) > 1500) clockOffset = d + 500 - (t0 + t1) / 2;
  } catch { /* offline: keep the device's clock */ }
}
const clockText = (ms) => new Date(ms - clockOffset).toTimeString().slice(0, 8);
let levelName = (e) => e.id;
// keep: this page's ?lang= stays (moving between pages here); a shared link leaves it out,
// so the friend sees their own language
function raceURL(slot, entry, keep = false) {
  const u = new URL(location.href);
  const l = u.searchParams.get('lang');
  u.search = '';
  if (keep && l) u.searchParams.set('lang', l);
  u.searchParams.set('p', entry.id);
  if (slot !== null) u.searchParams.set('race', String(slot));
  return u.toString();
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
// before the start: a plain cover with a countdown in place of the board, as in Heyawake
function raceCover(race) {
  const el = document.createElement('div');
  el.className = 'race-cover';
  el.innerHTML = '<div class="race-card"><p class="race-cd"></p><p class="race-at"></p>' +
    '<div class="race-btns"><button type="button" class="race-btn race-invite"></button>' +
    '<button type="button" class="race-btn race-quit"></button></div></div>';
  document.body.appendChild(el);
  let ready = false, copied = 0, timer = 0;
  const q = (c) => el.querySelector(c);
  const draw = () => {
    const left = race.start - now();
    q('.race-cd').textContent = left > 0 ? String(Math.ceil(left / 1000)) : ready ? '1' : '…';
    q('.race-at').textContent = left > 0 || ready ? t(lang, 'raceAt', { t: clockText(race.start) }) : t(lang, 'racePrep');
    q('.race-invite').textContent = Date.now() - copied < 1500 ? t(lang, 'raceCopied') : t(lang, 'raceInvite');
    q('.race-quit').textContent = t(lang, 'raceQuit');
    window.latexSpacing?.(el);
    if (ready && left <= 0) { clearInterval(timer); document.body.classList.add('race-live'); el.classList.add('out'); setTimeout(() => el.remove(), 450); race.onStart?.(); }
  };
  q('.race-invite').onclick = async () => { if (await copyText(raceURL(race.slot, race.entry))) { copied = Date.now(); draw(); } };
  q('.race-quit').onclick = () => { location.href = raceURL(null, race.entry, true); };
  timer = setInterval(draw, 100);
  draw();
  return { ready() { ready = true; draw(); }, hide() { el.style.display = 'none'; }, redraw: draw };
}

// ---------------------------------------------------------------------------
let message = null; // { key | parts, vars, kind } so it can be re-rendered on language change

function setMessage(key, vars = {}, kind = '') {
  message = { parts: [[key, vars]], kind };
  renderMessage();
}
let messageTimer = 0;
let onMarksTimeout = () => {}; // set by the game: fades the check marks on the board
function setMessages(parts, kind, secs = 10) {
  message = parts.length ? { parts, kind } : null;
  renderMessage();
  // check results fade out after 10 seconds, together with the marks on the board
  clearTimeout(messageTimer);
  if (parts.length) messageTimer = setTimeout(() => { message = null; renderMessage(); onMarksTimeout(); }, secs * 1000);
}
// a room letter in the same chip as the slices view: white box, outline and letter in the room's color
function roomChip(r) {
  const w = r.id.length > 1 ? 15 : 10;
  return `<svg class="chip" viewBox="0 0 ${w} 10" width="${w * 0.12}em" height="1.2em" aria-label="${r.id}" role="img">` +
    `<rect x="0.5" y="0.5" width="${w - 1}" height="9" rx="1.8" stroke="${r.edge}"/>` +
    `<text x="${w / 2}" y="6" fill="${r.edge}">${r.id}</text></svg>`;
}
let messageFade = 0;
function renderMessage() {
  const el = $('#message');
  clearTimeout(messageFade);
  if (!message) {
    // fade the card out, then empty it (unless a new message came in meanwhile)
    el.classList.remove('show');
    messageFade = setTimeout(() => { if (!message) el.replaceChildren(); }, 500);
    return;
  }
  el.className = 'message show ' + (message.kind || '');
  el.replaceChildren(...message.parts.map(([k, v]) => {
    const line = document.createElement('div');
    if (k.startsWith('h_')) { // a hint: phrases that never break inside
      line.append(...t(lang, k, { ...v, list: '\u0000' }).split('|').flatMap((x, n) => {
        const ph = document.createElement('span');
        ph.className = 'ph';
        const [a, b] = x.split('\u0000');
        ph.append(a);
        if (b !== undefined) { ph.insertAdjacentHTML('beforeend', roomChip(v.rooms[0])); ph.append(b); }
        return n && lang === 'en' ? [' ', ph] : [ph];
      }));
    } else if (v.rooms) {
      // R3: the rooms as letter chips
      const [before, after] = t(lang, k, { ...v, list: '\u0000' }).split('\u0000');
      line.append(before);
      v.rooms.forEach((r, n) => { if (n) line.append(', '); line.insertAdjacentHTML('beforeend', roomChip(r)); });
      line.append(after);
    } else line.textContent = t(lang, k, v);
    return line;
  }));
  message.after?.(el); // e.g. the race result's copy button
  window.latexSpacing?.(el);
}

// ---- the seed popup: boxes like Heyawake's (assets/heyawake2d.js) ----------------
const escHTML = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
let seedEntry = null;
function openSeedDialog(entry) {
  seedEntry = entry;
  const dlg = $('#seed-dlg'), inp = dlg.querySelector('input');
  dlg.querySelector('.seed-dlg-t').textContent = t(lang, 'seedTitle', { lv: levelName(entry) });
  dlg.querySelector('.seed-err').hidden = true;
  inp.value = '';
  inp.setAttribute('aria-label', t(lang, 'seedPh'));
  dlg.showModal();
  inp.focus();
  drawSeedBoxes();
}
function drawSeedBoxes() {
  const dlg = $('#seed-dlg'), inp = dlg.querySelector('input');
  const r = readSeed(inp.value), on = document.activeElement === inp;
  const caret = '<span class="caret"></span>';
  const boxes = dlg.querySelectorAll('.w, .d');
  r.words.forEach((w, k) => {
    const b = boxes[k], here = on && r.active === k;
    b.className = 'w' + (w.done ? ' done' : '') + (here ? ' on' : '') + (here && r.bad ? ' bad' : '');
    b.innerHTML = w.done ? escHTML(w.text) : w.text ? escHTML(w.text) + (here ? caret : '') + (w.cands[0] ? `<span class="ghost">${escHTML(w.cands[0].slice(w.text.length))}</span>` : '')
      : here ? caret : `<span class="ph">${t(lang, 'seedWord')}</span>`;
  });
  for (let k = 0; k < 2; k++) {
    const b = boxes[2 + k], here = on && r.active === 2 && r.num.length === k;
    b.className = 'd' + (r.num[k] ? ' done' : '') + (here ? ' on' : '') + (on && r.active === 2 && r.bad && k === Math.min(r.num.length, 1) ? ' bad' : '');
    b.innerHTML = r.num[k] || (here ? caret : '');
  }
  dlg.querySelector('.hw-code-go').disabled = !r.complete;
  const w = r.words[r.active];
  dlg.querySelector('.hw-code-sug').innerHTML = on && w && !w.done && w.text && w.cands.length > 1
    ? w.cands.slice(0, 5).map((c) => `<button type="button" data-cand="${escHTML(c)}">${escHTML(c)}</button>`).join('') : '';
}
function setupSeedDialog() {
  const dlg = $('#seed-dlg'), inp = dlg.querySelector('input'), form = dlg.querySelector('form');
  let timer = 0;
  const canon = (r, upto) => r.words.slice(0, upto).filter((w) => w.done).map((w) => w.text).join(' ');
  const play = () => {
    const r = readSeed(inp.value);
    if (!r.complete) { const e = dlg.querySelector('.seed-err'); e.textContent = t(lang, 'seedBad'); e.hidden = false; return; }
    if (seedEntry) { dlg.close(); location.href = seedURL(seedEntry, r.id); }
  };
  inp.addEventListener('input', () => {
    dlg.querySelector('.seed-err').hidden = true;
    drawSeedBoxes();
    clearTimeout(timer);
    // two digits fill the last box: play it right away
    const r = readSeed(inp.value);
    if (r.complete && r.num.length === 2) timer = setTimeout(play, 350);
  });
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation(); // typing is not a game key
    if (e.isComposing) return;
    // Tab: take the word shown in gray
    if (e.key === 'Tab' && !e.shiftKey) {
      const r = readSeed(inp.value), w = r.words[r.active];
      if (w && !w.done && w.text && w.cands[0]) {
        e.preventDefault();
        inp.value = (canon(r, r.active) + ' ' + w.cands[0] + ' ').trimStart();
        drawSeedBoxes();
      }
      return;
    }
    if (e.key !== 'Backspace') return;
    // in an empty box, backspace goes back and clears the word before it
    const r = readSeed(inp.value);
    const empty = r.active === 2 ? !r.num : !r.words[r.active].text;
    if (empty && r.active > 0) { e.preventDefault(); inp.value = canon(r, r.active - 1); drawSeedBoxes(); }
  });
  for (const ev of ['focus', 'blur']) inp.addEventListener(ev, () => setTimeout(drawSeedBoxes, 0));
  // the caret always stays at the end
  inp.addEventListener('select', () => { const n = inp.value.length; if (inp.selectionStart !== n) inp.setSelectionRange(n, n); });
  form.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(timer); play(); });
  dlg.querySelector('.hw-code-sug').addEventListener('pointerdown', (e) => {
    const c = e.target.closest('[data-cand]');
    if (!c) return;
    e.preventDefault(); // keep the keyboard open
    const r = readSeed(inp.value);
    inp.value = (canon(r, r.active) + ' ' + c.dataset.cand + ' ').trimStart();
    drawSeedBoxes();
  });
  $('#seed-close').onclick = () => dlg.close();
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
}

// ---- level switch (top left): one entry per puzzle in puzzles/index.json ----
let renderLevels = () => {};
function setupLevels(list, current, race, seedId = null) {
  const btn = $('#level-btn'), menu = $('#level-menu');
  const name = (e) => (e.level && (e.level[lang] || e.level.ja)) || e.id;
  levelName = name;
  renderLevels = () => {
    // in a race "Race · Easy"; a phone's header only has room for the level
    if (race) btn.innerHTML = `<span><span class="lv-pre">${t(lang, 'raceLevel', { lv: '' })}</span>${name(current)}</span>`;
    else btn.textContent = name(current);
    $('#lv-size').replaceChildren(...(race ? [] : list.map((e) => Object.assign(document.createElement('span'), { textContent: name(e) }))));
    menu.innerHTML = '';
    if (race) {
      // before the start, another level can still be picked: it joins the same start time
      // (or the next one, when too little time is left to get the puzzle ready)
      if (race.start - now() > 0) {
        for (const e of list.filter((x) => x.gen)) {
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
            const slot = race.start - now() > 4000 ? race.slot : Math.ceil((now() + 8000) / 30000);
            store.set('heyawake4d:puzzle', e.id);
            open(false); location.href = raceURL(slot, e, true);
          };
          menu.append(b);
        }
      }
      return;
    }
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
        // a level: its own fixed puzzle (also the way back from a seed puzzle)
        if (e.id === current.id && seedId === null) { open(false); return; }
        store.set('heyawake4d:puzzle', e.id);
        store.set('heyawake4d:seed:' + e.id, '');
        open(false); location.href = seedURL(e, null);
      };
      menu.append(b);
    }
    if (current.gen) {
      // seeds: the current one (tap to copy its link), a new puzzle, or a seed typed in (a popup)
      const box = document.createElement('div');
      box.className = 'seed-box';
      if (seedId !== null) {
        const cur = document.createElement('button');
        cur.type = 'button';
        cur.className = 'seed-cur';
        cur.setAttribute('role', 'menuitem');
        cur.innerHTML = '<span><small></small><strong></strong></span>';
        cur.querySelector('small').textContent = t(lang, 'seedNow');
        cur.querySelector('strong').textContent = seedText(seedId, lang);
        cur.onclick = async () => {
          if (await copyText(seedURL(current, seedId))) {
            cur.querySelector('small').textContent = t(lang, 'seedCopied');
            setTimeout(() => { cur.querySelector('small').textContent = t(lang, 'seedNow'); }, 1500);
          }
        };
        box.append(cur);
      } else {
        const k = document.createElement('span');
        k.className = 'seed-k';
        k.textContent = t(lang, 'seedK');
        box.append(k);
      }
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = 'seed-chip';
      tb.setAttribute('role', 'menuitem');
      tb.setAttribute('aria-label', t(lang, 'seedType'));
      tb.textContent = t(lang, 'seedPlay');
      tb.onclick = () => { open(false); openSeedDialog(current); };
      box.append(tb);
      menu.append(box);
    }
    if (current.gen) {
      // compete: everyone who presses this in the same half minute starts together at
      // the next :00 or :30 (at least 8 s away, so the puzzle is ready in time)
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.className = 'race-item';
      b.innerHTML = `<span><strong></strong></span>`;
      b.querySelector('strong').textContent = t(lang, 'raceMenu');
      b.onclick = () => { open(false); location.href = raceURL(Math.ceil((now() + 8000) / 30000), current, true); };
      menu.append(b);
      // a new puzzle: the last row on a phone; on a computer it is beside the level instead (#new-btn)
      const nb = document.createElement('button');
      nb.type = 'button';
      nb.className = 'seed-new';
      nb.setAttribute('role', 'menuitem');
      nb.textContent = t(lang, 'seedNew');
      nb.onclick = newPuzzle;
      menu.append(nb);
    }
  };
  const newPuzzle = () => { open(false); location.href = seedURL(current, randomSeed()); };
  $('#new-btn').onclick = newPuzzle;
  $('#fresh-btn').onclick = newPuzzle;
  $('#new-btn').hidden = !!race || !current.gen;
  const open = (o) => { menu.hidden = !o; btn.setAttribute('aria-expanded', String(o)); };
  btn.onclick = (ev) => { ev.stopPropagation(); if (race && race.start <= now()) { open(false); return; } if (menu.hidden) renderLevels(); open(menu.hidden); };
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
  // buttons get a label for screen readers, also shown on hover (see tooltips below),
  // except where the button already says what it is (data-no-tip)
  for (const el of document.querySelectorAll('[data-i18n-title]')) {
    el.removeAttribute('title');
    el.setAttribute('aria-label', t(lang, el.dataset.i18nTitle));
    if (!el.hasAttribute('data-no-tip')) el.dataset.tip = t(lang, el.dataset.i18nTitle);
  }
  renderMessage();
  document.documentElement.classList.remove('i18n-wait');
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
  rotate: '<circle cx="24" cy="24" r="4.5" class="dot"/><path d="M24 11a13 13 0 1 1-12.4 9.1"/><path d="M7.5 22.5l4-7.5 4.5 7"/>',
  // two fingers, arrows in four directions
  move: '<circle cx="19" cy="24" r="4" class="dot"/><circle cx="29" cy="24" r="4" class="dot"/>' +
    '<path d="M24 14V5M20.5 8.5L24 5l3.5 3.5M24 34v9M20.5 39.5L24 43l3.5-3.5M10 24H3M6.5 20.5L3 24l3.5 3.5M38 24h7M41.5 20.5L45 24l-3.5 3.5"/>',
  // two fingers spreading apart
  zoom: '<circle cx="19" cy="29" r="4" class="dot"/><circle cx="29" cy="19" r="4" class="dot"/>' +
    '<path d="M14 34l-8 8M6 36v6h6M34 14l8-8M36 6h6v6"/>',
  // a tap with a ripple
  tap: '<circle cx="24" cy="24" r="4.5" class="dot"/><circle cx="24" cy="24" r="10"/><circle cx="24" cy="24" r="16" class="faint"/>',
};
// the same for a mouse or trackpad: which button, and what it does
const MOUSE = '<rect x="6" y="12" width="17" height="27" rx="8.5"/><path d="M6 21h17"/>';
const MOUSE_ICONS = {
  // left button, circling arrow
  rotate: MOUSE + '<path d="M14.5 12v9"/><path d="M14.5 12.6a8 8 0 0 0-7.9 8.1h7.9z" class="dot"/><path d="M37.5 16.9a8.1 8.1 0 1 1-7.7 5.6"/><path d="M27.3 24.1l2.5-4.7 2.8 4.3"/>',
  // right button, arrows in four directions
  move: MOUSE + '<path d="M14.5 12v9"/><path d="M14.5 12.6a8 8 0 0 1 7.9 8.1h-7.9z" class="dot"/><path d="M37 16v19M34 19l3-3 3 3M34 32l3 3 3-3M29 25.5h16M32 22.5l-3 3 3 3M42 22.5l3 3-3 3"/>',
  // the wheel, arrows up and down
  zoom: MOUSE + '<rect x="12.5" y="14" width="4" height="7" rx="2" class="dot"/><path d="M35 11v10M31.5 14.5L35 11l3.5 3.5M35 31v10M31.5 37.5L35 41l3.5-3.5"/>',
  // a click with the left button
  tap: '<rect x="15.5" y="12" width="17" height="27" rx="8.5"/><path d="M15.5 21h17M24 12v9"/><path d="M24 12.6a8 8 0 0 0-7.9 8.1H24z" class="dot"/>',
};
// touch screen or mouse: the icons and the words for this device
const ICONS = coarse ? TOUCH_ICONS : MOUSE_ICONS, ICON_KEY = coarse ? 'tt_' : 'mt_';

function showTouchTip() {
  const el = document.createElement('div');
  el.className = 'touch-tip';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', t(lang, 'tt_label'));
  const rows = ['rotate', 'move', 'zoom', 'tap'].map((k) =>
    `<li><svg viewBox="0 0 48 48" aria-hidden="true">${ICONS[k]}</svg><span>${t(lang, ICON_KEY + k)}</span></li>`).join('');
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
  // a wheel or a trackpad pinch over the tip closes it too, and never zooms the whole page
  el.addEventListener('wheel', (e) => { e.preventDefault(); close(); }, { passive: false });
  el.addEventListener('gesturestart', (e) => { e.preventDefault(); close(); }, { passive: false });
}

function fillHelp() {
  for (const el of document.querySelectorAll('.help [data-fig]')) {
    el.innerHTML = FIGURES[el.dataset.fig](el.closest('[data-lang]')?.dataset.lang || 'ja');
  }
  for (const el of document.querySelectorAll('.help [data-ico]')) {
    const src = document.querySelector(el.dataset.ico);
    if (src) el.appendChild(src.cloneNode(true));
  }
  // the 3D gestures get the same icons as the 3D view's first-time tip (touch or mouse)
  {
    for (const li of document.querySelectorAll('.help .ctl-more .gestures')) {
      const l = li.closest('[data-lang]').dataset.lang;
      const dl = document.createElement('dl');
      dl.className = 'ctl-btns ctl-touch';
      dl.innerHTML = ['rotate', 'move', 'zoom'].map((k) => {
        const [name, what] = t(l, ICON_KEY + k).split(/[：:]\s*/);
        return `<dt><i class="ico touch-ico"><svg viewBox="0 0 48 48" aria-hidden="true">${ICONS[k]}</svg></i></dt>` +
          `<dd><strong>${name}</strong>${what[0].toUpperCase() + what.slice(1)}</dd>`; // a phrase, not a sentence: no period
      }).join('');
      li.closest('.ctl-more').before(dl);
      li.remove();
    }
  }
}

let firstFrame = null; // resolved once the board has been drawn
function start(puzzle, race = null) {
  const board = createBoard(puzzle);
  // rev: a new number when a puzzle file changes, so a board kept from the old one is not put on it
  const key = `heyawake4d:${board.id}${puzzle.rev ? '-' + puzzle.rev : ''}`;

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

  // the board kept with the Save button (restored with Restore), as in Heyawake
  let savedBoard = null;
  try {
    const sv = JSON.parse(store.get(key) || 'null')?.sv;
    if (typeof sv === 'string' && sv.length === board.n) savedBoard = Uint8Array.from(sv, (ch) => Number(ch) % 3);
  } catch { /* nothing kept */ }
  const save = () => {
    store.set(key, JSON.stringify({
      v: 1, s: game.states.join(''), e: elapsedNow(), solved: game.solved,
      revealed: game.revealed, active: game.active, sv: savedBoard ? savedBoard.join('') : undefined,
    }));
  };

  // ---- clock ----
  // in a race the clock runs from the common start, whatever the player does
  const elapsedNow = () => race ? (game.solved ? game.elapsed : Math.max(0, now() - race.start))
    : game.elapsed + (game.runStart ? performance.now() - game.runStart : 0);
  const fmtTime = (ms) => {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  let paused = false;
  const lessonOpen = () => window.HeyawakeLesson.isOpen(); // the clock stands still during the lesson
  const clockRun = () => {
    if (race) return;
    if (game.active && !paused && !game.runStart && !document.hidden && !lessonOpen()) game.runStart = performance.now();
  };
  const clockStop = () => {
    if (race) return;
    if (game.runStart) {
      game.elapsed += performance.now() - game.runStart;
      game.runStart = null;
    }
  };
  // New puzzle beside the bar once the board is solved, as in Heyawake
  const showFresh = (on) => $('#fresh-btn').classList.toggle('off', !on);
  const showClock = () => {
    const ms = elapsedNow();
    $('#timer').textContent = fmtTime(ms);
    $('#pause-btn').disabled = !!race || game.solved;
    showFresh(game.solved && !race && !$('#new-btn').hidden); // a level that can make new puzzles
  };
  setInterval(showClock, 250);
  showClock();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clockStop(); save(); } else clockRun();
  });
  window.addEventListener('pagehide', save);
  clockRun();

  // ---- pause, as in Heyawake: the board is blurred and the clock stops; Resume counts 3, 2, 1 ----
  let counting = 0;
  const setPaused = (on) => {
    clearInterval(counting);
    counting = 0;
    paused = on;
    document.body.classList.toggle('paused', on);
    const name = t(lang, on ? 'resume' : 'pause');
    $('#pause-btn').dataset.tip = name;
    $('#pause-btn').setAttribute('aria-label', name);
    document.body.classList.remove('counting');
    if (on) { clockStop(); save(); } else clockRun();
    showClock();
  };
  $('#pause-btn').onclick = () => {
    if (paused) return $('#resume-btn').click();
    setPaused(true);
    $('#resume-btn').focus({ preventScroll: true });
  };
  $('#resume-btn').onclick = () => {
    if (counting) return;
    const cd = $('#count-down'), end = performance.now() + 3000;
    let shown = 0;
    const tick = () => {
      const n = Math.ceil((end - performance.now()) / 1000);
      if (n <= 0) { setPaused(false); return; }
      if (n !== shown) { shown = n; cd.textContent = n; cd.classList.remove('go'); void cd.offsetWidth; cd.classList.add('go'); }
    };
    counting = setInterval(tick, 50);
    document.body.classList.add('counting');
    tick();
  };
  // no shortcuts reach the board while it is paused
  window.addEventListener('keydown', (e) => { if (paused && !$('#help').open && !lessonOpen()) e.stopImmediatePropagation(); }, true);

  // ---- views ----
  let drawn;
  firstFrame = new Promise((r) => { drawn = r; });
  const view = new View3D($('#stage'), board, {
    colors: themeColors(),
    onDrawn: () => drawn(),
    onLost: (lost) => showLost(lost),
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
  // "light up neighbors" on, its neighbors
  function longPress(i) {
    pinned = i === pinned ? null : i;
    if (i !== null) select(i);
    view.setPinned(pinned);
    showCellInfo(pinned);
    renderSlices();
    if (i !== null && navigator.vibrate) navigator.vibrate(12);
  }
  let slices = null;
  let neighborsOn = false;
  const renderSlices = () => slices && slices.render(game.states, currentFeedback, neighborsOn ? hover ?? pinned : null, selected);

  function setHover(i) {
    hover = i;
    view.setHover(i);
    showCellInfo(i ?? pinned);
    renderSlices();
  }
  function select(i) {
    selected = i;
    view.setSelected(i);
    showChip();
  }
  // phones: the ringed cell's coordinates, in a chip under the 3D | slices switch
  function showChip() {
    const chip = $('#cellchip');
    if (selected !== null) chip.textContent = fmt(board.coords[selected]); // kept while it fades out
    chip.classList.toggle('on', selected !== null);
  }
  showChip(); // a new puzzle starts without one

  // ---- hint state (see the #hint button) ----
  const findHint = puzzle.solution ? createHints(board, statesFromSolution(board, puzzle.solution)) : null;
  let hintMarks = null, hintFill = null, hintTimer = 0, hintFlash = 0;
  function clearHint() {
    clearTimeout(hintTimer);
    clearInterval(hintFlash);
    hintMarks = hintFill = null;
  }

  // ---- moves ----
  function cycle(i) {
    const next = [BLACK, WHITE, UNKNOWN][game.states[i]];
    apply([[i, game.states[i], next]], true);
    select(i);
    // touch screens have no hover: the last tapped cell is pinned, so "light up
    // neighbors" shows its neighbors right away (a long press pins a cell too)
    if (coarse && pinned !== i) { pinned = i; view.setPinned(i); renderSlices(); }
    showCellInfo(i);
  }

  function apply(changes, record) {
    if (!changes.length) return;
    clearHint();
    for (const [i, , to] of changes) game.states[i] = to;
    if (record) {
      game.undo.push(changes);
      game.redo.length = 0;
    }
    if (game.solved) { game.solved = false; showClock(); }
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
  onMarksTimeout = () => { if (game.checkMarks || hintMarks) { game.checkMarks = null; clearHint(); refresh(false); } };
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
      : { error: new Set(), overRooms: new Set(), groupColor: new Map(), hint: hintMarks };
    // marks going away fade out (in step with the check card), they never just vanish
    const was = currentFeedback;
    const fade = !cm && (was.error.size || was.overRooms.size || was.groupColor.size) > 0;
    currentFeedback = fb;
    view.setStates(game.states, fb, fade);
    if (fade) {
      const sw = $('#slices-wrap');
      sw.classList.add('marks-fading');
      clearTimeout(refresh.fadeTimer);
      refresh.fadeTimer = setTimeout(() => sw.classList.remove('marks-fading'), 600);
    }
    renderSlices();

    grayArrows();
  }
  // nothing to undo or redo: the arrow is gray (during the lesson they work on its board)
  function grayArrows() {
    if (lessonOpen()) return;
    $('#undo').disabled = !game.undo.length;
    $('#redo').disabled = !game.redo.length;
  }

  // auto: the board was just filled in. A correct board is announced as solved;
  // a wrong one is not revealed (the player can press check).
  function fullCheck(auto) {
    if (!auto) clearHint();
    // the button: only certain mistakes (undecided cells are not taken as white)
    const res = auto ? checkSolution(board, (i) => game.states[i] === BLACK) : checkProgress(board, game.states);
    if (!res.ok && auto) { setMessages([], ''); return; }
    if (res.ok && !auto && !res.done) {
      game.checkMarks = null;
      setMessages([['soFar', {}]], 'ok');
      refresh(false);
      return;
    }
    if (res.ok) {
      game.checkMarks = null;
      if (game.revealed) {
        setMessages([['revealed', {}]], 'ok');
      } else {
        clockStop();
        if (race && !game.solved) game.elapsed = Math.max(0, now() - race.start);
        game.solved = true;
        game.active = false;
        showClock(); // New puzzle comes at once, not at the clock's next step
        setMessages([['solved', { t: fmtTime(game.elapsed) }]], 'ok solved');
        if (race) showRaceResult();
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
      parts.push(['r3', { rooms: res.r3.map((x) => board.rooms[x.room]).map((r) => ({ id: r.id, edge: r.edge })) }]);
    }
    if (res.r4.length) {
      res.r4.forEach((r) => r.cells.forEach((c) => marks.error.add(c)));
      parts.push(['r4', {}]);
    }
    game.checkMarks = marks;
    setMessages(parts, 'err');
    if (!auto) refresh(false);
  }

  // a race solved: the time plus a button that copies it with a link to the same puzzle
  function showRaceResult() {
    clearTimeout(messageTimer);
    if (!message) return;
    message.after = (el) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'race-btn race-copy';
    b.textContent = t(lang, 'raceCopy');
    b.onclick = async () => {
      const text = t(lang, 'raceText', { lv: race.level(), at: clockText(race.start).slice(0, 5), t: fmtTime(game.elapsed) }) + '\n' + raceURL(race.slot, race.entry);
      if (await copyText(text)) { b.textContent = t(lang, 'raceCopied'); setTimeout(() => { b.textContent = t(lang, 'raceCopy'); }, 1500); }
    };
    const line = document.createElement('div');
    line.append(b);
    el.append(line);
    };
    renderMessage();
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
  // Save and Restore: keep the board as it is, and go back to it later
  // (try an assumption, then return); Restore can itself be undone
  const saveBoard = () => {
    savedBoard = Uint8Array.from(game.states);
    save();
    if (hintMarks) { clearHint(); refresh(false); }
    setMessages([['saved', {}]], 'ok', 4);
  };
  const loadBoard = () => {
    if (!savedBoard) { setMessages([['noSave', {}]], '', 4); return; }
    setAll(savedBoard);
    setMessages([['loaded', {}]], 'ok', 4);
  };
  $('#save-board').onclick = $('#save-race').onclick = saveBoard;
  $('#load-board').onclick = $('#load-race').onclick = loadBoard;
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable], dialog') || document.querySelector('dialog[open]')) return;
    if (document.querySelector('.race-cover:not(.out)')) return;
    const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); saveBoard(); }
    else if (k === 'l') { e.preventDefault(); loadBoard(); }
  });
  $('#reset-view').onclick = () => view.resetView();
  // the board went off screen ('off') or is too small to read ('far'): offer to reset the view, under the 3D | slices switch
  function showLost(lost) {
    const el = $('#lost-view'), text = el.querySelector('span');
    if (lost) { text.dataset.i18n = lost === 'far' ? 'farText' : 'lostText'; text.textContent = t(lang, text.dataset.i18n); }
    el.classList.toggle('on', !!lost && viewMode === '3d');
    el.inert = !el.classList.contains('on');
  }
  $('#lost-reset').onclick = () => { view.resetView(); showLost(false); };
  $('#lost-close').onclick = () => showLost(false);
  // ⋯: the less used tools in a small menu above the toolbar
  const more = $('#more-menu'), moreBtn = $('#more-btn');
  const setMore = (open) => { more.hidden = !open; moreBtn.setAttribute('aria-expanded', String(open)); };
  moreBtn.onclick = (e) => { e.stopPropagation(); setMore(more.hidden); };
  document.addEventListener('pointerdown', (e) => {
    if (!more.hidden && !more.contains(e.target) && !moreBtn.contains(e.target)) setMore(false);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMore(false); });
  // a pick closes the menu (zoom stays open, to press it again)
  more.addEventListener('click', (e) => {
    const b = e.target.closest('.menuitem');
    if (b && b.id !== 'zoom-in' && b.id !== 'zoom-out') setMore(false);
  });
  // view options popover: takes the menu's place
  const opts = $('#opts'), optsBtn = $('#opts-btn');
  const setOpts = (open) => { opts.hidden = !open; optsBtn.setAttribute('aria-expanded', String(open)); };
  optsBtn.onclick = (e) => { e.stopPropagation(); setMore(false); setOpts(true); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpts(false); });
  document.addEventListener('pointerdown', (e) => {
    if (!opts.hidden && !opts.contains(e.target) && !optsBtn.contains(e.target)) setOpts(false);
  });
  $('#front-view').onclick = () => view.frontView();

  // light up the neighbors of the hovered / last tapped cell (in the ⋯ menu; off in a race)
  const setNeighbors = (on) => {
    neighborsOn = on;
    $('#nb-btn').setAttribute('aria-checked', String(on));
    if (!race) store.set('heyawake4d:hint', on ? '1' : '0');
    view.setOption('neighbors', on);
    renderSlices();
  };
  $('#nb-btn').onclick = () => setNeighbors(!neighborsOn);
  setNeighbors(!race && store.get('heyawake4d:hint') === '1');

  // hint, as in Heyawake: first the reason (dashed rings, the room, the flashing area) and the
  // glowing cells it decides, then those cells are filled in. Pressed again: fills now, goes on
  $('#hint').onclick = () => {
    if (race || !findHint) return;
    if (hintFill) { hintFill(); if (game.solved) return; }
    game.checkMarks = null;
    clearHint();
    const h = findHint(game.states);
    const parts = [['h_' + h.kind, { k: h.k, rooms: h.room < 0 ? [] : [board.rooms[h.room]] }]];
    const show = (glow) => { hintMarks = { why: new Set(h.why), room: h.room, glow: new Set(glow) }; refresh(false); };
    // bring the cells into view: all cubes in focus, and the whole board if some are off screen
    const cells = [...h.why, ...h.cells];
    if (viewMode === '3d') {
      const w = view.opts.focusW;
      if (w !== null && cells.some((i) => board.coords[i][3] !== w)) focusBox.querySelector('button').click();
      if (!view.sees(cells)) view.resetView();
    } else if (slices && !slices.sees(cells)) slices.resetZoom();
    setMessages(parts, h.kind === 'wrong' ? 'err hint' : 'hint', 20);
    show(h.trap.length ? h.trap : h.cells);
    if (!h.cells.length) return;
    if (h.trap.length) { let on = true; hintFlash = setInterval(() => { on = !on; show(on ? h.trap : []); }, 330); }
    hintFill = () => {
      apply(h.cells.map((i) => [i, game.states[i], h.to]), true); // also ends the hint's first part
      if (game.solved) return;
      setMessages(parts, 'hint', 20);
      show(h.cells);
    };
    hintTimer = setTimeout(hintFill, h.trap.length ? 2000 : 1300);
  };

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
  const showView = () => { for (const b of document.querySelectorAll('[data-view-pick]')) b.setAttribute('aria-pressed', String(b.dataset.viewPick === viewMode)); };
  const setViewMode = (mode) => {
    $('#stage-wrap').hidden = mode !== '3d';
    $('#slices-wrap').hidden = mode !== 'slices';
    document.body.dataset.view = mode;
    viewMode = mode;
    showView();
    setOpts(false);
    if (mode !== '3d') showLost(false);
    if (mode === 'slices' && !slices) {
      slices = new SlicesView($('#slices-wrap'), board, {
        onTap: (i) => cycle(i), onHover: setHover, onLongPress: (i) => longPress(i),
        onZoom: (z) => { $('#zoom-out').disabled = !z; const f = $('#slices-fit'); f.classList.toggle('off', !z); f.tabIndex = z ? 0 : -1; f.setAttribute('aria-hidden', String(!z)); },
      });
    }
    renderSlices();
    store.set('heyawake4d:view', mode);
    maybeTouchTip();
  };
  let viewMode = '3d', started = false;
  // first time in the 3D view on a touch screen: show the gestures once
  const tipSeen = coarse ? 'heyawake4d:touchTipSeen' : 'heyawake4d:mouseTipSeen';
  const maybeTouchTip = () => {
    if (!started || viewMode !== '3d' || $('#help').open || lessonOpen() || store.get(tipSeen)) return;
    store.set(tipSeen, '1');
    showTouchTip();
  };
  $('#slices-fit').onclick = () => slices && slices.resetZoom();
  $('#zoom-in').onclick = () => slices && slices.zoomBy(1.4);
  $('#zoom-out').onclick = () => slices && slices.zoomBy(1 / 1.4);
  for (const b of document.querySelectorAll('[data-view-pick]')) b.onclick = () => setViewMode(b.dataset.viewPick);
  setViewMode(store.get('heyawake4d:view') === 'slices' ? 'slices' : '3d');
  if (viewMode === 'slices') drawn();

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
    store.set('site:lang', b.dataset.langPick);
    // each language has its own address (/en/... for English): go there
    const alt = document.querySelector(`link[rel="alternate"][hreflang="${b.dataset.langPick}"]`);
    if (alt) {
      const q = new URLSearchParams(location.search);
      q.delete('lang');
      const to = new URL(alt.href).pathname + (q.toString() ? '?' + q : '');
      if (to !== location.pathname + location.search) { location.href = to; return; }
    }
    lang = b.dataset.langPick;
    applyLang();
    view.setLegend($('#axes'));
    refresh(false);
    showCellInfo(hover ?? pinned ?? selected);
  };
  $('#help-btn').onclick = () => $('#help').showModal();
  $('#help-close').onclick = () => $('#help').close();
  $('#help').addEventListener('click', (e) => { if (e.target === $('#help')) $('#help').close(); });

  // slices view on the keyboard, as in (2D) Heyawake: the arrow keys move the
  // selection ring (across a slice, then on into the next slice in z or w),
  // Space or Enter changes the cell, Escape hides the ring. With the mouse over
  // a cell, Space changes that cell.
  let kbCur = null;
  const kbMove = (dir) => {
    const [sx, sy, sz, sw] = board.size;
    if (kbCur === null) kbCur = selected ?? hover;
    if (kbCur === null) { kbCur = 0; select(0); setHover(0); return; } // the first press shows the ring on the first cell
    const c = [...board.coords[kbCur]];
    const step = (a, b, na, nb, d) => {
      c[a] += d;
      if (c[a] < 0 || c[a] >= na) {
        if (c[b] + d < 0 || c[b] + d >= nb) { c[a] -= d; return; } // the edge of the whole board
        c[b] += d; c[a] = d > 0 ? 0 : na - 1;
      }
    };
    if (dir === 'ArrowRight') step(0, 2, sx, sz, 1);
    else if (dir === 'ArrowLeft') step(0, 2, sx, sz, -1);
    else if (dir === 'ArrowDown') step(1, 3, sy, sw, 1);
    else step(1, 3, sy, sw, -1);
    kbCur = board.index(c);
    select(kbCur);
    setHover(kbCur); // the lit neighbors and the coordinates follow the ring
  };
  // 3D view: Space changes the cell under the mouse pointer
  document.addEventListener('keydown', (e) => {
    if (viewMode === 'slices' || e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable], dialog')) return;
    if ($('#help').open || document.querySelector('.race-cover:not(.out)')) return;
    if (hover === null || !document.querySelector('#stage:hover')) return;
    e.preventDefault();
    cycle(hover);
    setHover(hover);
  });
  document.addEventListener('keydown', (e) => {
    if (viewMode !== 'slices' || e.ctrlKey || e.metaKey || e.altKey) return;
    const tg = e.target;
    if (tg.closest?.('input, textarea, select, [contenteditable], dialog')) return;
    if ($('#help').open || document.querySelector('.race-cover:not(.out)')) return;
    const overCell = hover !== null && document.querySelector('.slices-svg .cell:hover');
    if (e.key.startsWith('Arrow')) { e.preventDefault(); kbMove(e.key); return; }
    if (e.key === ' ' || e.key === 'Enter') {
      // a focused button keeps its own Space and Enter, unless the mouse is over a cell
      if (tg.closest?.('button, a') && !overCell) return;
      const i = overCell ? hover : kbCur ?? (selected !== null ? selected : null);
      if (i === null) return;
      e.preventDefault();
      kbCur = i;
      cycle(i);
      setHover(i);
      return;
    }
    if (e.key === 'Escape' && kbCur !== null) { kbCur = null; select(null); setHover(null); }
  });

  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
  });

  // theme colors for the 3D scene
  // (already in place from the start: only a later light/dark switch redraws)
  const readTheme = () => view.setThemeColors(themeColors());
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readTheme);

  applyLang();
  refresh(false);
  if (game.solved) setMessages([['solved', { t: fmtTime(game.elapsed) }]], 'ok solved');
  else setMessages([], '');

  // if the LaTeX fonts arrive after the images were drawn (slow first visit),
  // draw them again with the right fonts
  // (only then: when every font was already in, the images are right as they are)
  document.fonts.addEventListener('loadingdone', () => view.refreshFonts());
  document.fonts.ready.then(() => view.refreshFonts());

  // the touch tip waits until the explanation (opened on a first visit) is closed
  started = true;
  if ($('#help').open) $('#help').addEventListener('close', maybeTouchTip, { once: true });
  else maybeTouchTip();
  document.addEventListener('lesson', (e) => {
    if (e.detail.open) {
      if (counting) setPaused(true);
      clockStop();
      return;
    }
    // back to this puzzle: the buttons show its state again
    grayArrows();
    showView();
    if (e.detail.turned) store.set(tipSeen, '1'); // the lesson has shown how to turn it
    clockRun();
    maybeTouchTip();
  });

  if (race) {
    document.body.classList.add('racing');
    $('#race-quit').hidden = false;
    $('#race-quit').onclick = () => { if (game.solved || window.confirm(t(lang, 'raceQuitAsk'))) location.href = raceURL(null, race.entry, true); };
    if (race.start <= now() && !game.solved && !game.active) setMessage('raceReplay', {}, 'ok');
    if (game.solved) showRaceResult();
  }

  // for debugging in the console
  window.heyawake = { board, game, view, setAll, puzzle };
}

main();
