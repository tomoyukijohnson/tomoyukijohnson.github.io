#!/usr/bin/env python3
"""crop.mjs の切り抜きを仕上げる: <作業フォルダ>/cut/ → exam/img/ (webp)

解答欄などの大きな余白を詰め、ページ番号と飾りの枠を除き、長い問題は MAXH で切り、
SHRINK 倍、4 段階の灰色にして小さくする。索引にもう無い画像は消す。画像の大きさは index.json に書く。
検索結果としての小さな引用にとどめるため、長い問題の続きは元の PDF にまかせる。
使い方: python3 pack.py <作業フォルダ>
"""
import json, sys
from multiprocessing import Pool
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2] / 'exam'
CUT = Path(sys.argv[1]) / 'cut'
GAP, KEEP, MAXH, SHRINK = 40, 22, 640, 0.8  # これより広い余白を KEEP まで詰める。高さの上限


def blocks(ink):
    """インクのある行のかたまり [(始め, 終わり)]。GAP 未満のすき間はつなぐ"""
    ys = np.flatnonzero(ink)
    if not len(ys):
        return []
    cut = np.flatnonzero(np.diff(ys) > GAP)
    return list(zip(ys[np.r_[0, cut + 1]], ys[np.r_[cut, len(ys) - 1]] + 1))


def pack(name):
    src, dst = CUT / f'{name}.png', ROOT / 'img' / f'{name}.webp'
    if not src.exists():
        return name, None
    a = np.asarray(Image.open(src).convert('L')).copy()
    dark = a < 170
    # 採点欄の四角: 左端にある縦線 2 本の枠。右に文字があれば、枠ごと落とす
    seen = a < 215  # 細い線は薄い
    cols = np.flatnonzero(seen.any(0))
    if len(cols):
        left = cols[0]
        edge = [x for x in range(left + 45, min(left + 110, a.shape[1])) if seen[:, x].sum() >= 45]
        if edge and seen[:, left:left + 3].any(1).sum() >= 45:
            right = edge[-1] + 3
            inside = seen[:, left + 5:edge[0] - 2].any(1).sum()
            if inside <= 8 and seen[:, right:].any() and not seen[:, right:right + 5].any():
                a = a[:, right:]
                dark = a < 170
    # 最後の行に小さな数字だけがあれば、ページ番号
    rows = np.flatnonzero(dark.any(1))
    gaps = np.flatnonzero(np.diff(rows) > 5)
    if len(gaps):
        y = rows[gaps[-1] + 1]
        x = np.flatnonzero(dark[y:].any(0))
        if rows[-1] - y < 24 and x[-1] - x[0] < 45 and abs((x[0] + x[-1]) / 2 / a.shape[1] - 0.5) < 0.12:
            dark = dark.copy()
            dark[y:] = False
    parts = blocks(dark.any(1))
    if not parts or dark.sum() < 700:
        return name, None
    out, h, more = [], 0, 0
    for i, (y1, y2) in enumerate(parts):
        if h + (y2 - y1) > MAXH:
            room = MAXH - h
            if room > 120 or not out:  # かたまりの途中なら、空白の行までもどって切る
                y = y1 + room
                while y > y1 + room // 3 and dark[max(0, y - 3):y].any():
                    y -= 1
                if y <= y1 + room // 3:
                    y = y1 + room
                out.append(a[y1:y])
            more = 1
            break
        out.append(a[y1:y2])
        h += y2 - y1 + KEEP
        out.append(np.full((KEEP, a.shape[1]), 255, np.uint8))
    a = np.vstack([np.full((8, a.shape[1]), 255, np.uint8)] + out)
    x = np.flatnonzero((a < 170).any(0))
    a = a[:, max(0, x[0] - 8):x[-1] + 9]
    im = Image.fromarray(a)
    a = np.asarray(im.resize((round(im.width * SHRINK), round(im.height * SHRINK)), Image.LANCZOS))
    a = (np.round(a / 255 * 3) * 85).astype(np.uint8)
    dst.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(a).convert('RGB').save(dst, lossless=True, quality=70, method=4)
    return name, [a.shape[1], a.shape[0], more]


if __name__ == '__main__':
    index = json.loads((ROOT / 'index.json').read_text())
    rows = index['problems'] + [n for l in index['notes'].values() for n in l]
    name = lambda r: f"{index['docs'][r['d']]['i']}/{r['g']}-{r['r']}"
    with Pool() as pool:
        size = dict(pool.imap_unordered(pack, sorted({name(r) for r in rows}), 16))
    for r in rows:
        if size[name(r)]:
            r['m'] = size[name(r)]
        else:
            r.pop('m', None)
    (ROOT / 'index.json').write_text(json.dumps(index, ensure_ascii=False, separators=(',', ':')))
    for f in (ROOT / 'img').rglob('*.webp'):
        if not size.get(f'{f.parent.name}/{f.stem}'):
            f.unlink()
    files = list((ROOT / 'img').rglob('*.webp'))
    print(len(files), '枚', round(sum(f.stat().st_size for f in files) / 1e6, 1), 'MB、画像なし', [k for k, v in size.items() if not v][:20])
