/* 索引の問題を、元の PDF から 1 問ずつ画像に切り抜く → <作業フォルダ>/cut/<PDF>/<ページ>-<行>.png
   使い方: node crop.mjs <作業フォルダ> [k n]   (n 個に分けた k 番目だけ。並べて動かすとき)
   build.mjs のあとに動かし、最後に pack.py で余白を詰めて exam/img/ に入れる。 */
import fs from 'fs'; import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { pageText } from '../../exam/pdftext.js';
const [, , w = 'work', k = 0, n = 1] = process.argv, here = import.meta.dirname, work = path.resolve(w);
const SCALE = 2, NOTE = 0.33; // 画像の細かさ、解説 1 つの高さ(1 ページに対して)
const index = JSON.parse(fs.readFileSync(here + '/../../exam/index.json')), out = work + '/cut/';
const dist = path.dirname(new URL(import.meta.resolve('pdfjs-dist/package.json')).pathname) + '/';
const jobs = {}; index.problems.forEach(p => { (jobs[p.d] ||= []).push(p); });
Object.values(index.notes).flat().forEach(m => { (jobs[m.d] ||= []).push({ g: m.g, r: m.r, e: null, note: 1 }); });
const list = Object.keys(jobs).filter((_, i) => i % n == k); let made = 0, bytes = 0;
for (const d of list) {
    const doc = index.docs[d], file = `${work}/${doc.i}.pdf`;
    if (jobs[d].every(p => fs.existsSync(`${out}${doc.i}/${p.g}-${p.r}.png`))) continue;
    if (!fs.existsSync(file)) fs.writeFileSync(file, Buffer.from(await (await fetch(doc.u)).arrayBuffer()));
    const pdf = await getDocument({ data: new Uint8Array(fs.readFileSync(file)), cMapUrl: dist + 'cmaps/', cMapPacked: true, standardFontDataUrl: dist + 'standard_fonts/', wasmUrl: dist + 'wasm/', verbosity: 0 }).promise;
    const pages = {};
    for (const p of jobs[d]) (pages[p.g] ||= []).push(p);
    fs.mkdirSync(out + doc.i, { recursive: true });
    for (const g in pages) {
        const page = await pdf.getPage(+g), view = page.getViewport({ scale: SCALE }), at = [];
        const text = pageText(await page.getTextContent(), at).split('\n');
        const c = createCanvas(Math.ceil(view.width), Math.ceil(view.height)), x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        await page.render({ canvas: c, canvasContext: x, viewport: view }).promise;
        // メールアドレスのある行は写さない
        text.forEach((t, i) => { if (/[\w.]\s*@\s*\w/.test(t) && at[i]) { const [, Y] = view.convertToViewportPoint(at[i][0], at[i][1]), h = at[i][2] * SCALE; x.fillStyle = '#fff'; x.fillRect(0, Y - h * 1.1, c.width, h * 1.5); } });
        const px = x.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height;
        // 横長の紙と、まん中に長い縦線のある紙は 2 段組み
        let mid = W >> 1, two = W > H * 1.2;
        for (let i = Math.round(W * 0.42); i < W * 0.58; i++) { let run = 0, most = 0; for (let y = 0; y < H; y++) { if (px[(y * W + i) * 4 + 1] < 215) most = Math.max(most, ++run); else run = 0; } if (most > H * 0.4) { mid = i; two = true; break; } }
        const pos = i => { const [a, b, h] = at[i] || at[0]; const [X, Y] = view.convertToViewportPoint(a, b); return { x: X, y: Y, h: h * SCALE }; };
        const ink = (y, l, r) => { for (let i = l; i < r; i++) if (px[(y * W + i) * 4 + 1] < 170) return true; return false; };
        // 行の上にある、いちばん近い空白の横線。そこで切ると、文字や行列を途中で切らない
        const top = (q, l, r) => { let y = Math.max(0, Math.min(H - 1, Math.round(q.y - q.h * 0.75))); const stop = Math.max(0, y - q.h * 5); while (y > stop && [0, 1, 2].some(j => y - j >= 0 && ink(y - j, l, r))) y--; return Math.max(0, y); };
        for (const p of pages[g]) {
            const a = pos(p.r), side = two ? (a.x > mid ? 1 : 0) : 0, l = two && side ? mid + 5 : 0, r = two && !side ? mid - 4 : W;
            let y1 = top(a, l, r), y2 = H;
            if (p.e != null) { const b = pos(p.e); if ((!two || (b.x > mid ? 1 : 0) === side) && b.y > a.y + a.h * 0.5) y2 = top(b, l, r); }
            else if (!two) y2 = Math.round(H * 0.955); // ページ番号をのぞく
            if (p.note && y2 - y1 > H * NOTE) { y2 = Math.round(y1 + H * NOTE); while (y2 > y1 + 40 && ink(y2, l, r)) y2--; }
            while (y1 < y2 && !ink(y1, l, r)) y1++;
            while (y2 > y1 && !ink(y2 - 1, l, r)) y2--;
            let x1 = r, x2 = l;
            for (let y = y1; y < y2; y++) { for (let i = l; i < x1; i++) if (px[(y * W + i) * 4 + 1] < 170) { x1 = i; break; } for (let i = r - 1; i > x2; i--) if (px[(y * W + i) * 4 + 1] < 170) { x2 = i; break; } }
            if (y2 - y1 < 12 || x2 - x1 < 40) continue;
            const m = 8, o = createCanvas(x2 - x1 + m * 2, y2 - y1 + m * 2), z = o.getContext('2d');
            z.fillStyle = '#fff'; z.fillRect(0, 0, o.width, o.height);
            z.drawImage(c, x1, y1, x2 - x1, y2 - y1, m, m, x2 - x1, y2 - y1);
            const buf = await o.encode('png'); fs.writeFileSync(`${out}${doc.i}/${p.g}-${p.r}.png`, buf); made++; bytes += buf.length;
        }
    }
    await pdf.loadingTask.destroy();
}
console.log(k, '切り抜き', made, Math.round(bytes / 1024), 'KB');
