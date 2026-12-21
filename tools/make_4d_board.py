#!/usr/bin/env python3
"""The first figure of the 4D Heyawake rules (the 2x2x2x2 board, every cell labeled with its coordinates),
drawn in LaTeX/TikZ from tools/tex/board4d.tex. Needs latex (with TikZ) and dvisvgm.
Run from the repo root:
    python3 tools/make_4d_board.py
Writes article/heyawake/fig4d/board-3d.svg (cubes side by side), board-3d-v.svg (stacked, for phones) and board-sl.svg (text as outlines, dark mode by media query)
and prints the <img> sizes. The other 4D figures come from tools/make_4d_figs.py."""
import os, re, shutil, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from make_4d_figs import PALETTE, dark_room, AXC, AXC_D

SCALE = 1.45   # css px per pt
LETTERS = 'ABCDE'
# light color (as TikZ writes it) -> dark mode color, as in the other 4D figures
DARK = {'111111': 'f2f2f2', '555555': 'b8b8b8', 'c2c2c2': '5a5a5a', '8c8c8c': '8c8c8c', 'bfc6cc': '46505a',
        'cfe5f7': 'b7d2ea', 'ffffff': '1e1e1e'}
for k in range(len(LETTERS)):
    fill, edge = PALETTE[k]
    df, de = dark_room(fill)
    DARK[fill[1:].lower()] = df[1:].lower(); DARK[edge[1:].lower()] = de[1:].lower()
for a, b in zip(AXC, AXC_D):
    DARK[a[1:].lower()] = b[1:].lower()


def full(c):
    c = c.lower()
    return ''.join(ch * 2 for ch in c) if len(c) == 3 else c


def build(view, name, tmp, stack=False):
    src = os.path.abspath('tools/tex/board4d.tex')
    subprocess.run(['latex', '-interaction=nonstopmode', '-halt-on-error', f'-jobname=b{view}{"s" if stack else ""}',
                    (r'\def\stack{1}' if stack else '') + r'\def\view{%d}\input{%s}' % (view, src)], cwd=tmp, check=True, stdout=subprocess.DEVNULL)
    job = f'b{view}{"s" if stack else ""}'
    out = os.path.join(tmp, job + '.svg')
    subprocess.run(['dvisvgm', '--no-fonts', '--exact-bbox', '--optimize', '-o', out, job + '.dvi'],
                   cwd=tmp, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    svg = open(out).read()
    svg = re.sub(r'<\?xml[^>]*>\s*|<!--.*?-->\s*', '', svg, flags=re.S)
    m = re.search(r"width='([\d.]+)pt' height='([\d.]+)pt'", svg)
    w, h = float(m.group(1)) * SCALE, float(m.group(2)) * SCALE
    svg = svg.replace(m.group(0), f"width='{w:.0f}' height='{h:.0f}'")
    used = {full(c) for c in re.findall(r"(?:fill|stroke)='#([0-9a-fA-F]{3,6})'", svg)}
    missing = used - set(DARK)
    if missing:
        sys.exit(f'no dark color for {sorted(missing)}')
    def forms(c):  # as written: '#111' or '#111111'
        return {c, c[::2]} if c[0::2] == c[1::2] else {c}
    css = ''.join(','.join(f"[{a}='#{f}']" for f in sorted(forms(c))) + f"{{{a}:#{DARK[c]}}}"
                  for c in sorted(used) for a in ('fill', 'stroke'))
    svg = re.sub(r'(<svg[^>]*>)', r'\1<style>@media (prefers-color-scheme:dark){' + css.replace('\\', '\\\\') + '}</style>', svg, count=1)
    open(f'article/heyawake/fig4d/{name}.svg', 'w').write(svg)
    print(name, round(w), round(h))


if __name__ == '__main__':
    tmp = tempfile.mkdtemp()
    try:
        build(1, 'board-3d', tmp)
        build(1, 'board-3d-v', tmp, stack=True)   # phones: the cubes stacked
        build(2, 'board-sl', tmp)
    finally:
        shutil.rmtree(tmp)
