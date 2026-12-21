#!/usr/bin/env python3
"""Pre-render inline maths in an article with real LaTeX.

Every \\( ... \\) in the page body is compiled in \\displaystyle with upLaTeX (jsarticle:
Latin Modern for maths, Harano Aji for Japanese, as in the rest of the site)
and replaced by inline SVG, so the page needs no maths library at all.

Line breaking: like TeX's inline maths, a formula may break after a relation
or binary operator (=, ->, +, -, x, ...). Each formula is cut at those points
into pieces rendered separately (each keeps the space after its operator), and
the browser may wrap between pieces but never inside one.

The output keeps the TeX source in data-tex, so running the script again
re-renders everything (e.g. after editing a formula in data-tex).

Glyph sharing: each formula's SVG would carry its own copy of every glyph it
uses, so the same letter is stored many times. After rendering, identical glyph
shapes are kept once, in one hidden SVG right after <body> (class="tex-glyphs"),
and every formula points to that copy. The page looks the same, and is much smaller.

Usage: python3 tools/prerender_math.py article/fish/index.html
       python3 tools/prerender_math.py --share-only article/fish/index.html
         (only the glyph sharing, on formulas already rendered; needs no TeX)
Needs: uplatex, dvisvgm and Ghostscript (TeX Live), except for --share-only.
"""
import html
import re
import subprocess
import sys
import tempfile
from pathlib import Path

PT_PER_EM = 10.0  # ltjsarticle 10pt: 1 Latin em = 10pt; the page's em is the same Latin em
BREAK_AFTER = [r'\rightarrow', r'\leftarrow', r'\to', r'\times', r'\cdot', '=', '+', '-', '<', '>']

# upLaTeX + jsarticle: Computer Modern for maths, Harano Aji for Japanese,
# Japanese scaled by 0.924715 (the same \Cjascale as assets/site.css)
PREAMBLE = r"""\documentclass[uplatex]{jsarticle}
\usepackage{amsmath}
\begin{document}
"""


def split_formula(tex):
    """Cut after top-level relations / binary operators (not inside braces)."""
    pieces, depth, start, i = [], 0, 0, 0
    while i < len(tex):
        ch = tex[i]
        if ch == '{':
            depth += 1
        elif ch == '}':
            depth -= 1
        elif depth == 0:
            for op in BREAK_AFTER:
                if tex.startswith(op, i) and not (op[0] == '\\' and tex[i + len(op):i + len(op) + 1].isalpha()):
                    j = i + len(op)
                    before = tex[start:i].strip()
                    if before:  # an operator with something before it (not a unary minus)
                        pieces.append(tex[start:j])
                        start = j
                    i = j - 1
                    break
        i += 1
    pieces.append(tex[start:])
    return [p.strip() for p in pieces if p.strip()]


def render(pieces, work):
    """Render all pieces in one document, one preview page each."""
    body = []
    for k, p in enumerate(pieces):
        last = k == len(pieces) - 1
        # '{}' after an operator keeps TeX's space after it inside this piece
        # one page per piece: the bare box, with its size written to the log
        # always \displaystyle (full-size sums, limits under the sign, ...)
        body.append(r'\setbox0\hbox{$\displaystyle ' + p + ('' if last else '{}') + r'$}\typeout{MATHDIM:\the\ht0,\the\dp0,\the\wd0}\shipout\box0')
    tex = PREAMBLE + '\n'.join(body) + '\n\\end{document}\n'
    (work / 'm.tex').write_text(tex, encoding='utf-8')
    r = subprocess.run(['uplatex', '-interaction=nonstopmode', '-halt-on-error', 'm.tex'], cwd=work, capture_output=True, text=True)
    if r.returncode:
        sys.exit('uplatex failed:\n' + r.stdout[-3000:])
    log = (work / 'm.log').read_text(encoding='utf-8', errors='replace')
    dims = [tuple(float(x) for x in m) for m in re.findall(r'MATHDIM:([-\d.]+)pt,([-\d.]+)pt,([-\d.]+)pt', log)]
    assert len(dims) == len(pieces), (len(dims), len(pieces))
    # kanjix.map tells dvisvgm which OpenType font (Harano Aji) each Japanese TFM uses
    subprocess.run(['dvisvgm', '--page=1-', '--no-fonts', '--fontmap=+kanjix.map', '--precision=4',
                    '--output=p%p.svg', 'm.dvi'], cwd=work, capture_output=True, check=True)
    out = []
    files = sorted(work.glob('p*.svg'), key=lambda f: int(re.sub(r'\D', '', f.stem)))  # p01.svg, p02.svg, ...
    assert len(files) == len(dims), (len(files), len(dims))
    for f, (h, d, w) in zip(files, dims):
        svg = f.read_text(encoding='utf-8')
        out.append((svg, h, d, w))
    return out


def clean_svg(svg, prefix, h, d, w):
    svg = re.sub(r'<\?xml[^>]*\?>\s*', '', svg)
    svg = re.sub(r'<!--.*?-->\s*', '', svg, flags=re.S)
    # unique ids per piece, so several SVGs can live in one page
    svg = re.sub(r"id='([^']+)'", lambda m: f"id='{prefix}{m.group(1)}'", svg)
    svg = re.sub(r"href='#([^']+)'", lambda m: f"href='#{prefix}{m.group(1)}'", svg)
    # draw in the text color (dark mode)
    svg = re.sub(r"fill='#000'|fill='#000000'|fill='black'", "fill='currentColor'", svg)
    svg = re.sub(r"stroke='#000'|stroke='#000000'|stroke='black'", "stroke='currentColor'", svg)
    em = lambda pt: f'{pt / PT_PER_EM:.4f}em'
    bp = lambda pt: f'{pt * 72 / 72.27:.4f}'
    # frame = TeX's box (so spacing around operators is kept); the shipped box's
    # reference point is at the page origin, with the baseline one box height down
    svg = re.sub(r"<svg ([^>]*?)width='[^']*' height='[^']*' viewBox='[^']*'",
                 lambda m: f"<svg {m.group(1)}width='{em(w)}' height='{em(h + d)}' viewBox='0 0 {bp(w)} {bp(h + d)}' "
                           f"fill='currentColor' style='vertical-align:-{em(d)};overflow:visible' aria-hidden='true' focusable='false'",
                 svg, count=1)
    return svg.strip().replace('\n', '')


GLYPHS_RE = re.compile(r'<svg class="tex-glyphs".*?</svg><!--/tex-glyphs-->\n?', re.S)


def share_glyphs(src):
    """Keep each glyph shape once, in a hidden SVG after <body>; formulas point to it."""
    shared = {}  # glyph outline -> shared id
    old = {}  # glyph id -> outline, from the hidden SVG of an earlier run
    m = GLYPHS_RE.search(src)
    if m:
        for gid, d in re.findall(r"<path id='([^']+)' d='([^']*)'/>", m.group(0)):
            old[gid] = d
        src = GLYPHS_RE.sub('', src)

    def one_svg(m):
        svg = m.group(0)
        ids = {}
        for defs in re.findall(r'<defs>(.*?)</defs>', svg, flags=re.S):
            for gid, d in re.findall(r"<path id='([^']+)' d='([^']*)'/>", defs):
                ids[gid] = shared.setdefault(d, f'tg{len(shared)}')
        svg = re.sub(r'<defs>.*?</defs>', '', svg, flags=re.S)

        def ref(m):
            gid = m.group(1)
            if gid in ids:
                return f"href='#{ids[gid]}'"
            if gid in old:  # already shared by an earlier run: renumber
                return f"href='#{shared.setdefault(old[gid], f'tg{len(shared)}')}'"
            return m.group(0)
        return re.sub(r"href='#([^']+)'", ref, svg)

    src = re.sub(r'(?<=<span class="tex-math")[^>]*>.*?</span><!--/tex-math-->',
                 lambda m: re.sub(r'<svg.*?</svg>', one_svg, m.group(0), flags=re.S), src, flags=re.S)
    if shared:
        paths = ''.join(f"<path id='{gid}' d='{d}'/>" for d, gid in shared.items())
        sprite = ('<svg class="tex-glyphs" xmlns="http://www.w3.org/2000/svg" width="0" height="0" '
                  'style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false">'
                  f'<defs>{paths}</defs></svg><!--/tex-glyphs-->\n')
        src = re.sub(r'(<body\b[^>]*>\n?)', lambda m: m.group(1) + sprite, src, count=1)
    return src, len(shared)


def main(path):
    page = Path(path)
    src = page.read_text(encoding='utf-8')
    # previously rendered formulas: render again from data-tex
    src = re.sub(r'<span class="tex-math" data-tex="([^"]*)"[^>]*>.*?</span><!--/tex-math-->',
                 lambda m: '\\(' + html.unescape(m.group(1)) + '\\)', src, flags=re.S)
    # \( ... \) outside <script> / <style>
    parts = re.split(r'(<script\b.*?</script>|<style\b.*?</style>)', src, flags=re.S)
    formulas = []
    for k in range(0, len(parts), 2):
        formulas += re.findall(r'\\\((.+?)\\\)', parts[k], flags=re.S)
    if not formulas:
        print('no formulas found')
        return
    pieces_of = [split_formula(f.strip()) for f in formulas]
    flat = [p for ps in pieces_of for p in ps]
    with tempfile.TemporaryDirectory() as tmp:
        rendered = render(flat, Path(tmp))
    spans, n = [], 0
    for fi, (f, ps) in enumerate(zip(formulas, pieces_of)):
        svgs = []
        for pi, _ in enumerate(ps):
            svg, h, d, w = rendered[n]
            n += 1
            svgs.append(clean_svg(svg, f'm{fi}-{pi}-', h, d, w))
        label = html.escape(f.strip(), quote=True)
        spans.append(f'<span class="tex-math" data-tex="{label}" role="img" aria-label="{label}">' + '<wbr>'.join(svgs) + '</span><!--/tex-math-->')
    it = iter(spans)
    for k in range(0, len(parts), 2):
        parts[k] = re.sub(r'\\\((.+?)\\\)', lambda m: next(it), parts[k], flags=re.S)
    out, n_glyphs = share_glyphs(''.join(parts))
    page.write_text(out, encoding='utf-8')
    print(f'rendered {len(formulas)} formulas ({len(flat)} pieces), {n_glyphs} shared glyphs')


def share_only(path):
    page = Path(path)
    out, n_glyphs = share_glyphs(page.read_text(encoding='utf-8'))
    page.write_text(out, encoding='utf-8')
    print(f'{n_glyphs} shared glyphs')


if __name__ == '__main__':
    if sys.argv[1] == '--share-only':
        share_only(sys.argv[2])
    else:
        main(sys.argv[1])
