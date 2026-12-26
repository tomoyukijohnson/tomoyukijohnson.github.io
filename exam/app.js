/* 問題から逆引き: 問題文 → 概念 → 似た問題と解説。すべてブラウザの中で動く(サーバーなし)。
   索引 index.json は tools/exam_index/build.mjs が作る。判定と比較は match.js。 */
import { analyze, similar, split, CONCEPTS, RELATED } from './match.js';
import { pageText } from './pdftext.js';

const $ = id => document.getElementById(id);
const byId = Object.fromEntries(CONCEPTS.map(c => [c.id, c]));
const KIND = { exam: '過去問', quiz: '小テスト', ex: '演習', note: '解答例つき演習' };
const STEP = 10, MOST = 60; // 一度に出す問題の数と、出す上限
let now = 0; // いま動いている検索や読み込みの番号。古いものは結果を捨てる

const ready = fetch('index.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
const typed = fetch('tex.json').then(r => r.json()).catch(() => ({})); // TeX に打ち直した問題
ready.then(x => { $('size').textContent = `大学が公開している${x.docs.length}本のPDFから集めた${x.problems.length.toLocaleString()}問の索引です。`; }, () => {});

function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
}
function link(url, text, cls) {
    const a = el('a', cls, text);
    a.href = url; a.target = '_blank'; a.rel = 'noopener';
    return a;
}
function chip(text, on, act) {
    const b = el('button', '', text);
    b.type = 'button'; b.setAttribute('aria-pressed', on); b.addEventListener('click', act);
    return b;
}
const say = text => { $('status').textContent = text; };

/* 長い一覧を少しずつ出す */
function list(box, items, draw, step) {
    box.textContent = '';
    let shown = 0;
    const more = el('button', 'show-more', 'もっと見る');
    more.type = 'button';
    const add = () => {
        more.remove();
        items.slice(shown, shown + step).forEach(x => box.append(draw(x)));
        shown += step;
        if (shown < items.length) box.append(more);
    };
    more.addEventListener('click', () => { const n = shown; add(); box.querySelectorAll('.item')[n].querySelector('a').focus(); });
    add();
}

/* 問題や解説の本体: TeX に打ち直したものは文字と数式で、ほかは元の PDF から切り抜いた画像で出す */
let katex;
const math = () => katex ||= new Promise((ok, no) => { // 使うときだけ読む
    const css = el('link'); css.rel = 'stylesheet'; css.href = 'vendor/katex/katex.min.css'; document.head.append(css);
    import('./vendor/katex/katex.mjs').then(m => ok(m.default), no);
});
function typeset(K, tex) {
    const box = el('div', 'tex');
    // $$…$$ は独立した行、それ以外は 1 行が 1 段落
    tex.split(/(\$\$[^]*?\$\$)/).forEach(part => {
        if (part.startsWith('$$')) { const d = el('div', 'eq'); K.render(part.slice(2, -2), d, { displayMode: true }); box.append(d); return; }
        part.split('\n').filter(l => l.trim()).forEach(l => {
            const p = el('p', /^[(\da-f][\d*]*\)/.test(l) ? 'sub' : '');
            l.split(/\$([^$]+)\$/).forEach((t, i) => { if (i % 2) { const s = el('span'); K.render(t, s); p.append(s); } else p.append(t); });
            box.append(p);
        });
    });
    return box;
}
function body(d, p, alt) {
    const name = `${d.i}/${p.g}-${p.r}`, box = el('div', 'body');
    const picture = () => {
        if (!p.m) { box.append(el('p', '', alt)); return; }
        const a = link(`img/${name}.webp`, '', 'cut'), img = el('img');
        [img.width, img.height] = p.m; img.loading = 'lazy'; img.alt = alt; img.src = a.href;
        img.style.width = Math.round(p.m[0] * 0.85) + 'px';
        a.append(img); box.append(a);
    };
    typed.then(async t => {
        if (!t[name]) return picture();
        try { box.append(typeset(await math(), t[name])); } catch (e) { console.error(e); box.textContent = ''; picture(); }
    });
    return box;
}
/* 数式を選んでコピーすると LaTeX になる */
document.addEventListener('copy', e => {
    const sel = getSelection();
    if (!sel.rangeCount || sel.isCollapsed) return;
    const r = sel.getRangeAt(0).cloneRange(), at = n => (n.nodeType === 1 ? n : n.parentElement).closest('.katex');
    const a = at(r.startContainer), b = at(r.endContainer);
    if (a) r.setStartBefore(a);
    if (b) r.setEndAfter(b);
    const part = r.cloneContents();
    if (!part.querySelector('.katex')) return;
    part.querySelectorAll('.katex').forEach(k => {
        const m = k.closest('.katex-display') ? '$$' : '$';
        k.replaceWith(m + k.querySelector('annotation').textContent + m);
    });
    part.querySelectorAll('p, .eq').forEach(x => x.append('\n'));
    e.clipboardData.setData('text/plain', part.textContent.trim()); e.preventDefault();
});

/* ---- 検索 ---- */
async function search(text, only) {
    const me = ++now;
    say('');
    $('pick').hidden = !$('pick').querySelector('[aria-pressed="true"]');
    let index;
    try { index = await ready; } catch { say('索引を読み込めませんでした。ページを再読み込みしてください。'); return; }
    if (me !== now) return;
    const a = only ? pure(only) : analyze(text);
    $('start').hidden = true;
    if (!a.concepts.length) {
        $('results').hidden = true; $('start').hidden = false;
        say('概念を判定できませんでした。問題文の言葉（「固有値」「重積分」など）を足すか、下の「概念から探す」を使ってください。');
        return;
    }
    $('results').hidden = false;
    const main = a.concepts.slice(0, 4);
    const next = [...new Set(main.flatMap(c => RELATED[c] || []))].filter(c => !main.includes(c));
    concepts(main, next);
    problems(index, a);
    notes(index, [...main, ...next]);
    elsewhere(main);
}
function pure(id) { // 概念を 1 つだけ選んだときの、理想の問題
    const i = CONCEPTS.findIndex(c => c.id === id);
    return { features: byId[id].cues.map((c, j) => [i * 10 + j, c[1]]).filter(x => x[1] >= 2).map(x => x[0]), scores: { [id]: 3 }, concepts: [id], words: [], proof: false };
}

function concepts(main, next) {
    const box = $('concepts').querySelector('.list');
    box.textContent = '';
    main.forEach(id => {
        const c = byId[id], d = el('article', 'concept');
        d.append(el('h3', '', c.name), el('p', '', c.what));
        const how = el('p'); how.append(el('b', '', '解き方　'), c.how); d.append(how);
        if (main.length > 1) {
            const b = el('button', '', 'この概念だけで探す');
            b.type = 'button'; b.addEventListener('click', () => go('', id)); d.append(b);
        }
        box.append(d);
    });
    if (next.length) {
        const p = el('div', 'chips'); p.append(el('span', 'note', '関連'));
        next.forEach(id => p.append(chip(byId[id].name, false, () => go('', id))));
        p.firstChild.style.margin = 0; box.append(p);
    }
}

function problems(index, a) {
    const all = similar(index, a).filter((h, i, l) => h.score > Math.max(0.6, l[0].score * 0.35));
    // 毎年同じ形の試験ばかり並ばないように、同じ科目の 2 問目からは少しずつ下げる
    const times = {};
    all.slice(0, 200).forEach(h => {
        const d = index.docs[index.problems[h.i].d], k = d.s + d.t;
        times[k] = (times[k] || 0) + 1; h.score -= Math.min(times[k] - 1, 8) * 0.07;
    });
    all.sort((x, y) => y.score - x.score);
    const doc = h => index.docs[index.problems[h.i].d];
    const kinds = [['すべて', () => true], ['過去問', h => /exam|quiz/.test(doc(h).k)], ['演習', h => /ex$|note/.test(doc(h).k)], ['解答つき', h => !!doc(h).a]];
    const chips = $('problems').querySelector('.chips'), box = $('problems').querySelector('.list');
    chips.textContent = '';
    const show = (k, b) => {
        chips.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
        list(box, all.filter(kinds[k][1]).slice(0, MOST), problem, STEP);
    };
    const problem = h => {
        const p = index.problems[h.i], d = index.docs[p.d], e = el('article', 'item');
        e.append(el('p', 'by', [KIND[d.k], d.s, d.y && d.y + '年', d.t].filter(Boolean).join('　')));
        e.append(body(d, p, p.t));
        const l = el('div', 'links');
        l.append(link(d.u + '#page=' + p.g, p.m && p.m[2] ? '続きを元のPDFで読む' : '元のPDF'));
        if (typeof d.a === 'string') l.append(link(d.a, '解答'));
        else if (d.a) l.append(el('span', 'by', '同じPDFに解答あり'));
        e.append(l);
        return e;
    };
    kinds.forEach(([name, f], k) => {
        const n = Math.min(all.filter(f).length, MOST);
        if (n) chips.append(chip(`${name} ${n}`, false, ev => show(k, ev.currentTarget)));
    });
    if (chips.firstChild) show(0, chips.firstChild);
    else box.replaceChildren(el('p', 'note', '似た問題は見つかりませんでした。'));
}

function notes(index, ids) {
    // 概念ごとに濃い順に並べ、1 番目の概念から順に 1 つずつ取る
    const piles = ids.map(id => index.notes[id].map(n => ({ ...n, id }))), out = [], seen = new Set();
    for (let k = 0; piles.some(p => k < p.length); k++) {
        piles.forEach((p, j) => (j === 0 ? p.slice(k * 2, k * 2 + 2) : p.slice(k, k + 1)).forEach(n => {
            const key = n.d + '/' + n.g;
            if (!seen.has(key)) { seen.add(key); out.push(n); }
        }));
    }
    const box = $('notes').querySelector('.list');
    list(box, out.slice(0, 40), n => {
        const d = index.docs[n.d], e = el('article', 'item');
        e.append(el('h3', '', d.t), el('p', 'by', [d.s, byId[n.id].name].join('　')));
        e.append(body(d, n, n.h || byId[n.id].name + 'の解説'));
        const l = el('div', 'links'); l.append(link(d.u + '#page=' + n.g, '続きを元のPDFで読む')); e.append(l);
        return e;
    }, 15);
}

function elsewhere(ids) {
    const ul = $('more').querySelector('ul'), c = byId[ids[0]], e = encodeURIComponent;
    const word = ids.slice(0, 2).map(i => byId[i].name.replace(/（.*?）/g, '').split(/[・と]/)[0]).join(' ');
    ul.textContent = '';
    [['過去問のPDF（Google）', 'https://www.google.com/search?q=' + e(word + ' 過去問 解答 filetype:pdf')],
     ['解説のPDF（Google）', 'https://www.google.com/search?q=' + e(word + ' 講義ノート filetype:pdf')],
     ['解説動画（YouTube）', 'https://www.youtube.com/results?search_query=' + e(word + ' 大学数学 解説')],
     ['英語の無料教科書', 'en/?q=' + e(c.en)]
    ].forEach(([t, u]) => { const li = el('li'); li.append(link(u, t)); ul.append(li); });
}

/* ---- 写真と PDF の読み込み ---- */
const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js';
async function readImage(source, me) { // 写真 → 文字(tesseract.js。使うときだけ取りに行く)
    say('文字認識の準備をしています（初回は少し時間がかかります）。');
    const T = (await import(TESS)).default;
    const worker = await T.createWorker('jpn', 1, { logger: m => { if (me === now && m.status === 'recognizing text') say(`写真の文字を読んでいます… ${Math.round(m.progress * 100)}%`); } });
    try { return (await worker.recognize(source)).data.text; } finally { worker.terminate(); }
}
async function shrink(file) { // 大きすぎる写真を縮める
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 2400 / Math.max(img.width, img.height));
    const c = el('canvas'); c.width = img.width * k; c.height = img.height * k;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return c;
}
async function readPDF(file, me) {
    say('PDFを読んでいます…');
    const pdf = await import('./vendor/pdf.min.mjs'), base = new URL('vendor/', import.meta.url).href;
    pdf.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
    const doc = await pdf.getDocument({ data: await file.arrayBuffer(), cMapUrl: base + 'cmaps/', cMapPacked: true }).promise;
    const pages = [];
    for (let i = 1; i <= Math.min(doc.numPages, 30) && me === now; i++) pages.push(pageText(await (await doc.getPage(i)).getTextContent()));
    if (pages.join('').replace(/\s/g, '').length >= 30) return pages;
    // 文字の入っていない PDF(スキャン)は、最初の 3 ページを画像にして読む
    const out = [];
    for (let i = 1; i <= Math.min(doc.numPages, 3) && me === now; i++) {
        const page = await doc.getPage(i), view = page.getViewport({ scale: 2.5 }), c = el('canvas');
        c.width = view.width; c.height = view.height;
        await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: view }).promise;
        out.push(await readImage(c, me));
    }
    return out;
}
async function load(file) {
    const me = ++now;
    $('pick').hidden = true; $('results').hidden = true; $('start').hidden = true;
    try {
        const isPDF = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
        const pages = isPDF ? await readPDF(file, me) : [await readImage(await shrink(file), me)];
        if (me !== now) return;
        const found = split(pages).map(p => ({ ...p, text: p.text.trim() })).filter(p => p.text);
        if (!found.length) { $('start').hidden = false; say('文字を読み取れませんでした。問題文を入力してください。'); return; }
        choose(found);
    } catch (e) {
        console.error(e);
        if (me === now) { $('start').hidden = false; say('ファイルを読み込めませんでした。別のファイルにするか、問題文を入力してください。'); }
    }
}
const clean = t => t.replace(/[\u0000-\u0009\u000b-\u001f\ue000-\uf8ff\ufffd]/g, '') // 文字化けと、文字認識が日本語の間に入れる空白を取る
    .replace(/([ぁ-んァ-ヶー一-龥、。]) +(?=[ぁ-んァ-ヶー一-龥、。])/g, '$1');
function choose(found) { // 問題が 2 つ以上あれば選んでもらう
    const box = $('pick').querySelector('.chips');
    box.textContent = '';
    const take = (p, b) => {
        box.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
        $('q').value = clean(p.text).slice(0, 1500);
        go($('q').value);
    };
    if (found.length > 1) found.slice(0, 40).forEach((p, i) => box.append(chip('問題 ' + (p.label || i + 1), false, ev => take(p, ev.currentTarget))));
    take(found[0], box.firstChild);
}

/* ---- 検索の内容はアドレスに入れる(?q= / ?c=)。共有でき、戻るボタンも使える ---- */
function go(text, only) {
    const p = new URLSearchParams();
    if (only) p.set('c', only); else if (text.length <= 600) p.set('q', text);
    history.pushState({ text, only }, '', p.size ? '?' + p : './');
    if (only) { $('q').value = ''; clearPick(); scrollTo(0, 0); }
    search(text, only);
}
function clearPick() { $('pick').querySelector('.chips').textContent = ''; }
function open() {
    const p = new URLSearchParams(location.search), s = history.state || {};
    const only = byId[p.get('c')] && p.get('c'), text = p.get('q') || s.text || '';
    $('q').value = text;
    clearPick();
    if (only || text.trim()) search(text, only);
    else { now++; say(''); $('results').hidden = true; $('pick').hidden = true; $('start').hidden = false; }
}

$('form').addEventListener('submit', e => { e.preventDefault(); const t = $('q').value.trim(); if (t) { clearPick(); go(t); } });
$('file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) load(f); });
$('examples').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { $('q').value = b.textContent; go(b.textContent); } });
addEventListener('paste', e => { const f = [...e.clipboardData.files].find(f => /^image\/|pdf$/.test(f.type)); if (f) { e.preventDefault(); load(f); } });
addEventListener('dragover', e => { e.preventDefault(); $('form').classList.add('drop'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) $('form').classList.remove('drop'); });
addEventListener('drop', e => { e.preventDefault(); $('form').classList.remove('drop'); const f = e.dataTransfer.files[0]; if (f) load(f); });
addEventListener('popstate', open);

['線形代数', '微分積分', '微分方程式'].forEach(field => {
    const box = el('div', 'chips');
    CONCEPTS.filter(c => c.field === field).forEach(c => box.append(chip(c.name, false, () => go('', c.id))));
    $('all').append(el('h3', '', field), box);
});
open();
