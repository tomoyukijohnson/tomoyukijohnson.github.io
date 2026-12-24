#!/usr/bin/env python3
"""Figures for the Double Heyawake part of the Heyawake article.

Rooms, numbers and cells look as in the game (assets/double-heyawake.css). As in the other
figures of the article, a whole board has a frame, and a piece cut out of a larger board
fades out at its edges.

The SVGs are standalone (fonts embedded, dark mode by media query), so they also show in
reader views. Run from the repo root:
    python3 tools/make_double_figs.py
Writes article/heyawake/figdh/*.svg and prints the <img> sizes.
"""
import os
from make_4d_figs import font_css

OUT = 'article/heyawake/figdh/'
SCALE = 0.7825  # css px per svg unit, as the other boards of the article
D, R = 40, 13

CSS = """.o{fill:#FBE3D6;stroke:#B0603A;stroke-width:1.4}.v{fill:none;stroke:#5a35ad;stroke-width:1.8}.f{fill:#FBE3D6;opacity:.45}
.g{fill:none;stroke:#9a9a9a;stroke-width:1.2}.d{stroke:#595959;stroke-width:.7}.u{fill:#cfe5f7}.w{fill:#fff}.b{fill:#1b1b1b;stroke:#000}
.r{fill:#fff;stroke:#e01b1b;stroke-width:2.5}.n{font-family:FgSans;font-size:23px;text-anchor:middle}.no{fill:#9a4a24}.nv{fill:#5a35ad}
.l{font-family:FgSans;font-size:18px;text-anchor:middle;fill:#111}.lb{fill:#fff}.s{stroke:#5a35ad;stroke-width:3;stroke-linecap:round}
.k{fill:none;stroke:#5a35ad;stroke-width:6;opacity:.55}.c{stroke:#777;stroke-width:1;stroke-dasharray:3 3}
.i{font-family:FgIt;font-size:20px;text-anchor:middle;fill:#111}.j{fill:none;stroke:#777;stroke-width:1.1}.e{fill:none;stroke:#3a3a3a;stroke-width:2.4}"""
DARK = """.o{fill:#5C3B2C;stroke:#E0956B}.v,.s,.k{stroke:#a98cf0}.f{fill:#5C3B2C}.g{stroke:#8a8a8a}.u{fill:#b7d2ea}.b{stroke:#888}
.i{fill:#f2f2f2}.c,.j{stroke:#a0a0a0}.e{stroke:#d8d8d8}"""


def rect(cls, x0, y0, x1, y1, inset, rx):
    return (f'<rect class="{cls}" x="{x0 * D + inset:g}" y="{y0 * D + inset:g}" width="{(x1 - x0 + 1) * D - 2 * inset:g}" '
            f'height="{(y1 - y0 + 1) * D - 2 * inset:g}" rx="{rx}"/>')


def figure(name, cells, orange, violet, *, frame=False, numbers=(), letters=(), links=(), bars=(), parts=(), foot=0):
    """cells: rows of text (# black, o white, . undecided, x white in red); numbers: (x, y, n, 'o' or 'v');
    letters: (x, y, letter); links: lines across rooms, as a band behind the cells (x0, x1, y);
    bars: the same, drawn under the board (x0, x1); parts: (x0, x1, letter) under the board; foot: room for those"""
    W, H, used = len(cells[0]) * D, len(cells) * D, {}
    out = []
    at = lambda v: v * D + D / 2
    if not frame:  # the cells around, fading out
        fade = lambda k, size: ''.join(
            f'<stop offset="{p / size:.3f}" stop-color="#fff" stop-opacity="{o}"/>' for p, o in ((13.4, 0), (30, 1), (size - 30, 1), (size - 13.4, 0)))
        w, h = W + 60, H + 60
        out.append(f'<defs><linearGradient id="gx">{fade("x", w)}</linearGradient><linearGradient id="gy" x2="0" y2="1">{fade("y", h)}</linearGradient>'
                   + ''.join(f'<mask id="m{a}" maskUnits="userSpaceOnUse" x="-30" y="-30" width="{w}" height="{h}"><rect x="-30" y="-30" width="{w}" height="{h}" fill="url(#g{a})"/></mask>' for a in 'xy')
                   + '</defs>')
        ring = [(x, y) for y in range(-1, H // D + 1) for x in range(-1, W // D + 1) if not (0 <= x < W // D and 0 <= y < H // D)]
        out.append(f'<g mask="url(#mx)"><g mask="url(#my)"><rect class="f" x="-30" y="-30" width="{w}" height="{h}"/>'
                   + ''.join(f'<circle class="g" cx="{at(x):g}" cy="{at(y):g}" r="{R}"/>' for x, y in ring) + '</g></g>')
    out += [rect('o', *r, 3.5, 8) for r in orange] + [rect('v', *r, 0, 11) for r in violet]
    out += [f'<path class="k" d="M{at(a):g} {at(y):g}H{at(b):g}"/>' for a, b, y in links]
    known = {(x, y): (c, kind) for x, y, c, kind in numbers}
    named = {(x, y): c for x, y, c in letters}
    for y, row in enumerate(cells):
        for x, c in enumerate(row):
            cls = {'#': 'd b', 'o': 'd w', '.': 'd u', 'x': 'r'}[c]
            out.append(f'<circle class="{cls}" cx="{at(x):g}" cy="{at(y):g}" r="{R}"/>')
            if (x, y) in known:
                n, kind = known[x, y]
                used.setdefault('FgSans', set()).add(str(n))
                dark = {'o': '#ffb48e', 'v': '#c9b3ff'}[kind]
                out.append(f'<text class="n n{kind}" x="{at(x):g}" y="{at(y) + 8:g}"' + (f' style="fill:{dark}"' if c == '#' else '') + f'>{n}</text>')
            if (x, y) in named:
                used.setdefault('FgSans', set()).add(named[x, y])
                out.append(f'<text class="l{" lb" if c == "#" else ""}" x="{at(x):g}" y="{at(y) + 6.5:g}">{named[x, y]}</text>')
    for k, (a, b) in enumerate(bars):
        out.append(f'<path class="s" d="M{at(a):g} {H + 37 + 10 * k:g}H{at(b):g}"/>')
    if bars:  # the cell that all of them share
        x = at(sum(a + b for a, b in bars) / (2 * len(bars)))
        out.insert(-len(bars), f'<path class="c" d="M{x:g} {H + 2}V{H + 37 + 10 * len(bars)}"/>')
    for a, b, c in parts:
        x0, x1 = a * D + 5, (b + 1) * D - 5
        used.setdefault('FgIt', set()).add(c)
        out.append(f'<path class="j" d="M{x0} {H + 34}v5H{x1}v-5"/><text class="i" x="{(x0 + x1) / 2:g}" y="{H + 58}">{c}</text>')
    if frame:
        out.append(f'<rect class="e" x="-8" y="-8" width="{W + 16}" height="{H + 16}" rx="15"/>')
    pad = 10 if frame else 17
    vw, vh = W + 2 * pad, H + 2 * pad + foot
    css = (font_css(used) + CSS + '@media (prefers-color-scheme:dark){' + DARK + '}').replace('\n', '')
    w, h = round(vw * SCALE), round(vh * SCALE)
    with open(OUT + name + '.svg', 'w') as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-pad} {-pad} {vw} {vh}" width="{w}" height="{h}"><style>{css}</style>{"".join(out)}</svg>\n')
    print(f'{name}: width="{w}" height="{h}"')


# the board without numbers: 43 colorings for the orange rooms alone, 68 for the violet ones alone, 1 for both
ORANGE = [(0, 0, 1, 2), (2, 0, 3, 0), (4, 0, 4, 1), (2, 1, 2, 3), (3, 1, 3, 3), (4, 2, 4, 4), (0, 3, 0, 4), (1, 3, 1, 4), (2, 4, 3, 4)]
VIOLET = [(0, 0, 0, 2), (1, 0, 3, 1), (4, 0, 4, 2), (1, 2, 3, 2), (0, 3, 3, 3), (4, 3, 4, 4), (0, 4, 1, 4), (2, 4, 3, 4)]


def main():
    os.makedirs(OUT, exist_ok=True)
    figure('inside', ['o...o', 'o...o'], [(0, 0, 4, 1)], [(0, 0, 1, 1), (2, 0, 2, 1), (3, 0, 4, 1)],
           numbers=[(0, 0, 2, 'o')], links=[(1, 3, 0), (1, 3, 1)])
    figure('shared', ['oo#oo'], [(0, 0, 4, 0)], [(x, 0, x, 0) for x in range(5)],
           numbers=[(0, 0, 1, 'o')], bars=[(0, 2), (1, 3), (2, 4)], foot=48)
    figure('minus-2', ['...o', '...o'], [(0, 0, 2, 1)], [(1, 0, 3, 1)],
           numbers=[(0, 0, 2, 'o'), (3, 1, 1, 'v')], parts=[(0, 0, 's'), (1, 2, 'u'), (3, 3, 't')], foot=48)
    figure('minus-3', ['#o.o', 'o.oo', '#o.o'], [(0, 0, 2, 2)], [(1, 0, 3, 2)],
           numbers=[(0, 0, 4, 'o'), (3, 2, 2, 'v')], parts=[(0, 0, 's'), (1, 2, 'u'), (3, 3, 't')], foot=48)
    figure('zero', ['.....'] * 5, ORANGE, VIOLET, frame=True, letters=[(0, 3, 'A')])
    figure('chain', ['.ooo.', 'oo#o.', 'o#xxx', '#oo#o', 'oo#oo'], ORANGE, VIOLET, frame=True,
           letters=[(0, 3, 'A'), (1, 2, 'B'), (2, 4, 'C'), (2, 1, 'D'), (3, 3, 'E')])
    figure('answer', ['o#ooo', 'ooo#o', 'o#oo#', 'oo#oo', '#oo#o'], ORANGE, VIOLET, frame=True, letters=[(0, 1, 'P'), (4, 0, 'Q')])


if __name__ == '__main__':
    main()
