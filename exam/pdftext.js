/* pdf.js の 1 ページ分の文字を、行に組み直す。サイトと索引作り(tools/exam_index)の両方が使う */
export function pageText(content, at) { // at: 渡すと、行ごとの位置 [x, y, 文字の高さ] を入れる
    let s = '', y0 = null, x0 = 0;
    for (const t of content.items) {
        const y = t.transform[5], h = Math.abs(t.transform[3]) || 10, ink = t.str.trim();
        if (y0 !== null && ink) {
            if (Math.abs(y - y0) > h * 1.1) { s += '\n'; if (at) at.push([t.transform[4], y, h]); }
            else if (t.transform[4] - x0 > h * 1.5) s += '  ';
        }
        if (ink && at && !at.length) at.push([t.transform[4], y, h]);
        if (ink) { y0 = y; x0 = t.transform[4] + t.width; }
        s += t.str;
    }
    return s;
}
