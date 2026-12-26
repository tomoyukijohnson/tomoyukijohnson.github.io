/* 勉強サイト(/exam/)の索引 exam/index.json を作る。

   使い方:  cd tools/exam_index && npm install --no-save pdfjs-dist@6 && node build.mjs <作業フォルダ>
   sources.txt の PDF を(まだなければ)作業フォルダに取り、文字を取り出し、1 問ずつに分け、
   exam/match.js で概念をつけて索引にする。PDF を足すときは sources.txt に 1 行足して、もう一度動かす。

   索引に入れるのは、冒頭の短い引用(最大 EXCERPT 字)、概念、キーワード、元 PDF のページだけ。問題の全文は入れない。 */
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
import { analyze, split, normalize, CONCEPTS } from '../../exam/match.js';

const EXCERPT = 70, work = path.resolve(process.argv[2] || 'work'), here = import.meta.dirname;
fs.mkdirSync(work, { recursive: true });
const sources = [...new Set(fs.readFileSync(here + '/sources.txt', 'utf8').split('\n').map(s => s.trim()).filter(s => s && s[0] !== '#'))];
const key = u => crypto.createHash('md5').update(u).digest('hex').slice(0, 10);

/* ---- PDF → ページごとの文 ---- */
async function textOf(url) {
    const cache = `${work}/${key(url)}.json`;
    if (fs.existsSync(cache)) return JSON.parse(fs.readFileSync(cache));
    const r = await fetch(url);
    const data = new Uint8Array(await r.arrayBuffer());
    if (!r.ok || String.fromCharCode(...data.slice(0, 5)) !== '%PDF-') { console.error('取れない', r.status, url); return null; }
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const dist = here + '/node_modules/pdfjs-dist/';
    const doc = await getDocument({ data, cMapUrl: dist + 'cmaps/', cMapPacked: true, standardFontDataUrl: dist + 'standard_fonts/', verbosity: 0 }).promise;
    const { pageText } = await import('../../exam/pdftext.js');
    const pages = [];
    for (let i = 1; i <= Math.min(doc.numPages, 260); i++) pages.push(pageText(await (await doc.getPage(i)).getTextContent()));
    fs.writeFileSync(cache, JSON.stringify(pages));
    return pages;
}

/* ---- PDF の題名、大学、種類 ---- */
const UNIV = [[/ms\.u-tokyo/, '東京大学'], [/yamanashi/, '山梨大学'], [/chuo-u/, '中央大学'], [/hiroshima/, '広島大学'], [/kyushu/, '九州大学'],
    [/meiji/, '明治大学'], [/shimane/, '島根大学'], [/hokudai/, '北海道大学'], [/saitama/, '埼玉大学'], [/kyoto-u/, '京都大学']];
const NOTES = [ // 解説として見せる資料: [URL の一部, 題名]
    [/n-linear_algebra-0/, '線形代数の講義資料（沼田）'], [/n-linear_algebra-3/, '線形代数の講義資料 3（沼田）'], [/skks4main/, '数学基礎IV（線形代数学）講義ノート（中西）'],
    [/tshun\/matome/, '線形代数のまとめ'], [/note_calculus/, '講義ノート 微分積分学（石本）'], [/bibunsekibungakuB/, '微分積分学B 講義ノート（京大OCW）'],
    [/K_chap4/, '微分積分学A 演習プリント（偏微分）'], [/c1_2026\/lecture/, '微分積分学I 講義ノート（柿澤）'], [/c3_2026\/lecture/, '微分積分学III 講義ノート（柿澤）'],
    [/biseki01b\.pdf/, '微分積分学・同演習B 講義ノート（原）'], [/biseki19a\.pdf/, '微分積分学・同演習A 講義ノート（原）'], [/biseki19b\.pdf/, '微分積分学・同演習B 講義ノート 2018年度別クラス（原）'],
    [/realnumbers/, '実数の構成に関するノート（原）'], [/biseki4-0507/, '微分積分学A 講義プリント（原）'], [/biseki\w+-daily/, '微分積分学 レポート問題と解答例（原）'],
    [/la01a-(fin|mid)|la07a-fin|LA03-1/, '線形代数 試験の解答例と解説（原）'], [/KaisekiJo/, '常微分方程式 講義ノート（福井）'], [/snii/, '常微分方程式 講義スライド'],
    [/exercise060614answer/, '常微分方程式 小テストの解答例（坪井）'], [/final-exam-ans/, '線形代数 期末試験の解答例（宮部）'], [/final-test-ans/, '基礎微分積分2 期末試験の解答例（宮部）'],
    [/linalg-2016-final-sol/, '線形代数学A 期末試験の解答（雪江）'], [/\/(1904|1905|1906|1907)\d\d\.pdf/, '数学演習IA 問題と略解（2019年）'],
];
function about(url, pages) {
    const file = url.split('/').pop(), head = normalize(pages[0]).slice(0, 400);
    const univ = (UNIV.find(([re]) => re.test(url)) || [0, ''])[1];
    let y = (head.match(/((?:19|20)\d\d) ?(?:年|\/)/) || [])[1];
    if (!y && /平成 ?(\d+)/.test(head)) y = 1988 + +RegExp.$1;
    if (!y && /ensyuu\/(\d\d)/.test(url)) y = 2000 + +RegExp.$1;
    if (!y && /(20\d\d)-Exam/.test(file)) y = RegExp.$1;
    const note = NOTES.find(([re]) => re.test(url));
    const type = /小テスト|quiz/i.test(head + file) ? 'quiz' : /試験(?!.{0,6}範囲)|期末|中間試験|テスト|Exam|-end-|-mid-|final|chukan/i.test(head.slice(0, 160) + file) ? 'exam' : 'ex';
    let title = '';
    if (/chuo-u/.test(url)) {
        const c = { Basic_Math_A1: '基礎数学A1', Basic_Math_A2: '基礎数学A2', Basic_Math_B1: '基礎数学B1', Basic_Math_B2: '基礎数学B2', Calculus_I: '微分積分I', Calculus1: '微分積分I', Calculus_II: '微分積分II' }[url.split('/').slice(-2)[0]];
        const topic = type === 'ex' && (head.match(/^\d+ ?\S ?(.{2,24}?) ?20\d\d年度/) || [])[1];
        title = c + (type === 'ex' ? ' 演習' + (topic ? '「' + topic + '」' : '') : ' 期末試験');
    } else {
        title = head.replace(/^(20\d\d|平成 ?\d+) ?年度?/, '').split(/氏 ?名|学籍番号|担当|\(|20\d\d ?\/|平成|[A-Z][a-z]+ \d+, 20|問 ?\d|問題 ?\d|\[1\]| \d+\. |ふりがな|雪江|柿澤|原隆|∗/)[0].replace(/^1 (?=微)/, '').trim().slice(0, 34) || '演習問題';
        if (type !== 'ex' && !/試験|テスト/.test(title)) title += type === 'quiz' ? ' 小テスト' : ' 試験';
    }
    if (note) title = note[1];
    // 解答の PDF が別にあるか、同じ PDF の中に解答があるか
    const ans = [url.replace(/-Exam\.pdf/, '-Exam-ans.pdf'), url.replace(/-b4\.pdf/, '-ans-b4.pdf'), url.replace(/final\.pdf/, 'final-sol.pdf'), url.replace(/report1\.pdf/, 'report1-a.pdf')]
        .find(a => a !== url && sources.includes(a));
    const inside = pages.some(p => /(^|\n)[ \[【(]*(解 ?答 ?例?|略 ?解)[\]】):：.．]?[ \n]/.test(p.normalize('NFKC'))) || (!!note && /解答|略解/.test(note[1]));
    return { u: url, i: key(url), t: title, s: univ, y: +y || 0, k: note && !/1904|1905|1906|1907/.test(file) ? 'note' : type, a: ans ? ans : inside ? 1 : 0, n: !!note };
}

/* ---- 冒頭の短い引用 ---- */
function excerpt(text, label) {
    let t = text.split('\n').filter(l => /[ぁ-んァ-ヶ一-龥]|[=∫∑]|lim/.test(l) && !/^[BC@A0-9\s]+$/.test(l)).join(' ');
    t = normalize(t).replace(/[\u0000-\u001f\ue000-\uf8ff\ufffd]/g, '').replace(/(?:[0-9] ?)?[BC@]{2,}[A@]?/g, ' ').replace(/[∣⎛⎜⎝⎞⎟⎠⎡⎢⎣⎤⎥⎦]+/g, ' ')
        .replace(/^(問題|問|例題|演習問題|練習問題)? ?\[?[0-9.\-]*\]? ?[.)]? ?/, '').replace(/^\((各)?\d+点.{0,3}\) ?/, '').replace(/ +/g, ' ').trim();
    return t.length > EXCERPT ? t.slice(0, EXCERPT) + '…' : t;
}
const fixChuo = s => s.replace(/\.([^.\/\n]{1,14})\//g, '($1)').replace(/ D /g, ' = ').replace(/ C /g, ' + ').replace(/(^|[\s(])Z(?=[\s\d])/gm, '$1∫'); // この大学の数式フォントの読みかえ

/* ---- 本体 ---- */
const docs = [], problems = [], notes = {}, seen = new Set(), raw = [];
CONCEPTS.forEach(c => { notes[c.id] = []; });
for (const url of sources) {
    if (/-ans(-b4)?\.pdf|final-sol|report1-a|content\.pdf/.test(url) && !/meiji|final-sol/.test(url)) continue; // 解答だけの PDF は、問題のほうから結ぶ
    let pages = await textOf(url).catch(e => (console.error('読めない', url, e.message), null));
    if (!pages || (pages.join('').match(/[ぁ-んァ-ヶ一-龥]/g) || []).length < 30) continue;
    if (/chuo-u/.test(url)) pages = pages.map(fixChuo);
    const d = about(url, pages), at = docs.length; let used = false;

    if (d.n) { // 解説: 概念ごとに、手がかりがいちばん濃いページを選ぶ
        const texts = pages.map(p => normalize(p));
        CONCEPTS.forEach(c => {
            const best = [];
            texts.forEach((t, i) => {
                if (/目 ?次|(\. ){6}|参考文献|索引/.test(t)) return;
                let s = 0;
                c.cues.forEach(([re, w]) => { if (w >= 2) s += w * Math.min((t.match(new RegExp(re, re.flags + 'g')) || []).length, 6); });
                if (/定義|定理|例題?|解答|証明/.test(t)) s *= 1.25;
                if (s >= 7) best.push({ d: at, g: i + 1, s: Math.round(s) });
            });
            best.sort((a, b) => b.s - a.s);
            const keep = [];
            best.forEach(b => { if (keep.length < 4 && keep.every(k => Math.abs(k.g - b.g) > 2)) keep.push(b); }); // 離れたページだけ
            keep.forEach(b => {
                const hit = pages[b.g - 1].split('\n').map(l => normalize(l).trim()).find(l => l.length < 60 && /^(第|定義|定理|命題|例|補題|系|[0-9]+\.[0-9]|[0-9]+ ?第)/.test(l) && c.cues.some(([re, w]) => w >= 2 && re.test(l)));
                // 切り抜きを始める行: その見出し、なければ手がかりの語が最初に出る行
                const ls = pages[b.g - 1].split('\n').map(l => normalize(l).trim());
                b.r = Math.max(0, hit ? ls.indexOf(hit) : ls.findIndex(l => c.cues.some(([re, w]) => w >= 2 && re.test(l))));
                if (hit) b.h = hit.replace(/[\u0000-\u001f\ue000-\uf8ff]/g, '').slice(0, 44);
                notes[c.id].push(b); used = true;
            });
        });
    }
    if (d.k !== 'note' || /daily|fin-|mid-|final|LA03|answer/.test(url)) split(pages).forEach(p => {
        const a = analyze(p.text), t = excerpt(p.text, p.label);
        if (!a.concepts.length || t.length < 12 || /アンケート|フィロス|利用頻度/.test(t)) return;
        // グラフの目盛りの数字を問題番号と取り違えたもの
        if (/^\d(\s+\d){2,}$/.test(pages[p.page - 1].split('\n')[p.from].trim())) return;
        // 問いかけの言葉がないもの(採点の講評、解答の断片、注意書き)は問題ではない
        if (!/せよ|求め|示せ|示しなさい|答え[よな]|述べ[よな]|解[けき](?!方)|調べ[よな]|書[けき]な?|描け|挙げよ|確かめよ|選[べび]|表せ|証明し|埋め|なさい|ください|[かだ]ろうか|どうか|何か/.test(normalize(p.text)) || /の主張を確かめよ/.test(t)) return;
        const same = normalize(p.text).replace(/[\s\d.,()]/g, '').slice(0, 70); // 年度をまたいだ同じ問題は 1 つにする
        if (seen.has(same)) return;
        seen.add(same); used = true;
        problems.push({ d: at, g: p.page, r: p.from, e: p.to, l: p.label, t, c: a.concepts.slice(0, 5), f: a.features, p: a.proof ? 1 : 0 }); raw.push(a.words);
    });
    if (used) docs.push(d);
    else CONCEPTS.forEach(c => { notes[c.id] = notes[c.id].filter(n => n.d !== at); });
}
Object.values(notes).forEach(l => l.sort((a, b) => b.s - a.s));

/* 手がかりと語の珍しさ(めずらしいほど重い) */
const N = problems.length, df = {}, wf = {};
problems.forEach(p => p.f.forEach(f => { df[f] = (df[f] || 0) + 1; }));
raw.forEach(ws => ws.forEach(w => { wf[w] = (wf[w] || 0) + 1; }));
const vocab = Object.keys(wf).filter(w => wf[w] >= 3 && wf[w] < N * 0.08), num = new Map(vocab.map((w, i) => [w, i]));
problems.forEach((p, i) => { p.w = raw[i].map(w => num.get(w)).filter(x => x !== undefined).slice(0, 14); });
const r2 = x => Math.round(x * 100) / 100;
const fidf = Object.fromEntries(Object.entries(df).map(([f, n]) => [f, r2(1 + Math.log(N / n) / 4)]));
docs.forEach(d => { delete d.n; });
const out = { made: new Date().toISOString().slice(0, 10), docs, problems, notes, fidf, vocab, widf: vocab.map(w => r2(Math.log(N / wf[w]))) };
fs.writeFileSync(here + '/../../exam/index.json', JSON.stringify(out));

const count = {}; problems.forEach(p => p.c.forEach(c => { count[c] = (count[c] || 0) + 1; }));
console.log(`${docs.length} 本の PDF、${N} 問、${Math.round(JSON.stringify(out).length / 1024)} KB`);
console.log(CONCEPTS.map(c => `${c.name}: ${count[c.id] || 0}問 / 解説${notes[c.id].length}`).join('\n'));
