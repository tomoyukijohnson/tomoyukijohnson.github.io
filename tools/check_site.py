#!/usr/bin/env python3
"""Check that every page of the site uses the shared LaTeX typography.

Each HTML page must
  - link assets/site.css (Latin Modern + Harano Aji, Japanese scaled like LaTeX),
  - link folders, not index.html (../../, not ../../index.html), and pages without .html
    (each article is its folder's index.html, linked as article/fish/),
  - load assets/latex-spacing.js (the quarter-width Japanese-Latin space),
and no stylesheet may set a font-family outside the LaTeX fonts.

Usage: python3 tools/check_site.py      (exits with 1 if anything is wrong)
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP_DIRS = {'node_modules', '.git', 'fonts', 'en', 'exam'}  # en/: made by tools/make_en.py; exam/: stands alone, links the shared CSS by full address
# font-family values that are fine: the shared stack, inheritance, and the
# Latin Modern families used for maths, numbers, room letters and the word "ASCII"
OK_FONT = re.compile(r"""^\s*(inherit|var\(--[\w-]+\)|'LaTeX Latin'|"LaTeX Latin"|'LM (Roman|Sans|Math)'|"LM (Roman|Sans|Math)"|'LaTeX JP'|'ASCII Word')""")
CODE_OK = re.compile(r'monospace')  # code blocks may use a monospace font


def pages():
    for p in sorted(ROOT.rglob('*.html')):
        copy = p.parent.name == 'ascii' and (p.parent.parent / 'index.html').exists()  # made by tools/make_ascii.py
        if not copy and not SKIP_DIRS.intersection(p.relative_to(ROOT).parts):
            yield p


def css_sources(page, html):
    yield page, '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', html, flags=re.S))
    for href in re.findall(r'<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"', html):
        f = (page.parent / href.split('?')[0]).resolve()
        if f.exists() and f.suffix == '.css' and 'fonts' not in f.parts:
            yield f, f.read_text(encoding='utf-8')


def main():
    problems, checked = [], 0
    for page in pages():
        html = page.read_text(encoding='utf-8')
        if '<html' not in html.lower():
            continue  # fragments and test stubs
        if 'http-equiv="refresh"' in html:
            continue  # redirect stubs left at old addresses
        checked += 1
        rel = page.relative_to(ROOT)
        if not re.search(r'href="[./]*assets/site\.css(\?v=\w+)?"', html):
            problems.append(f'{rel}: does not link assets/site.css')
        # links point at a folder (../../), never at its index.html, so addresses stay clean
        for m in re.finditer(r'href="([^"]*index\.html[^"]*)"', html):
            problems.append(f'{rel}: link to {m.group(1)}: link the folder instead (drop index.html)')
        # other pages are linked without .html, so the address bar shows no .html either
        for m in re.finditer(r'href="(?!https?:|//)([^"]*\.html(?:[?#][^"]*)?)"', html):
            if 'index.html' not in m.group(1):
                problems.append(f'{rel}: link to {m.group(1)}: drop the .html (GitHub Pages finds the page without it)')
        for css in ('latin-modern', 'japanese', 'japanese-full'):
            if not re.search(rf'(?:data-)?href="/?[./]*fonts/{css}\.css(\?v=\w+)?"', html):
                problems.append(f'{rel}: does not link fonts/{css}.css')
        if not re.search(r'src="[./]*assets/latex-spacing\.js(\?v=\w+)?"', html):
            problems.append(f'{rel}: does not load assets/latex-spacing.js')
        for src, css in css_sources(page, html):
            for m in re.finditer(r'font-family\s*:\s*([^;}]+)', css):
                v = m.group(1).strip()
                if not OK_FONT.match(v) and not CODE_OK.search(v):
                    problems.append(f'{src.relative_to(ROOT)}: font-family: {v}')
    # links to the site's CSS / JS carry a stamp of the file's content, and title images carry
    # their size plus a preload script (all three kept up to date by tools/stamp_assets.py)
    sys.path.insert(0, str(ROOT / 'tools'))
    import stamp_assets
    for page in pages():
        html = page.read_text(encoding='utf-8')
        if stamp_assets.stamped(page, html) != html:
            problems.append(f'{page.relative_to(ROOT)}: CSS/JS version stamps or title image sizes are out of date: run tools/stamp_assets.py')
    for p in problems:
        print('  ' + p)
    print(f'{checked} pages checked, {len(problems)} problem(s)')
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
