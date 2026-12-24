#!/usr/bin/env python3
"""The ASCII addresses: every page once more, with all its pictures drawn in characters.

    /heyawake4d/  ->  /heyawake4d/ascii/          /heyawake4d/en/  ->  /heyawake4d/en/ascii/

The copies are made from the normal pages, so edit only those. A copy is the same page with
assets/ascii.css and assets/ascii.js added (4D Heyawake also gets js/ascii3d.js); these turn
the drawings into characters in the browser, and the Latin text into typewriter letters. Equations are
typed here (tools/typed_math.py). Links to other pages lead to their ASCII copies,
and the language menu stays in ASCII too. Search engines are pointed at the normal pages.

Run from the repo root, after stamp_assets.py and make_en.py (the fonts workflow runs it on
every push to main):
    python3 tools/make_ascii.py          writes the ascii/ copies
    python3 tools/make_ascii.py --check  exits with 1 if anything is out of date
"""
import hashlib
import re
import sys
from urllib.parse import urlsplit

from make_en import PAGES, ROOT, from_root
from typed_math import typed_page

NOTE = '<!-- Made by tools/make_ascii.py from /{p}index.html: edit that page, not this one. -->\n'
KEYS = {p + en for p in PAGES for en in ('', 'en/')}


def stamp(path):
    return f'/{path}?v={hashlib.sha1((ROOT / path).read_bytes()).hexdigest()[:8]}'


def ascii_link(value):
    """an <a> to one of the pages: its ASCII address"""
    u = urlsplit(value)
    if u.scheme or u.netloc or not u.path.startswith('/') or u.path.lstrip('/') not in KEYS:
        return value
    return u.path + 'ascii/' + (f'?{u.query}' if u.query else '') + (f'#{u.fragment}' if u.fragment else '')


def in_ascii(html, p):
    """p: the page's folder ('heyawake/', 'heyawake/en/')"""
    html = typed_page(from_root(html, '/' + p, ascii_link))
    game = 'data-wait-board' in html[:400]
    # a normal page also waits (assets/steady.js) until its pictures are characters
    html = re.sub(r'<html ([^>]*)>', lambda m: f'<html {m.group(1)} data-ascii{" data-ascii-game" if game else " data-wait-board"}>', html, count=1)
    # the "ASCII" link is on here, and leads back to the normal page
    html, n = re.subn(r'<a( id="ascii-link")? class="ascii-link" href="[^"]*"( data-i18n-title="ascii)?[^>]*>',
                      lambda m: f'<a{m[1] or ""} class="ascii-link on" href="/{p}"' + (m[2] + 'Off"' if m[2] else '')
                      + ' aria-label="ASCII をやめる" data-en-aria-label="Leave ASCII">', html)
    assert n == 1, p
    # the language menu goes from one ASCII page to the other
    html = re.sub(r'(<link rel="alternate" hreflang="[^"]*" href="[^"]*)(">)', r'\1ascii/\2', html)
    # the text in typewriter letters (assets/ascii.css, fonts/japanese-typed.css): these are the fonts to fetch first
    for roman, mono in (('lmroman10-regular', 'lmmono10-regular'), ('lmroman10-bold', 'lmmonolt10-bold')):
        html = re.sub(rf'(<link rel="preload" href="/fonts/latin-modern/){roman}(\.woff2")', rf'\1{mono}\2', html)
    typed = (ROOT / 'fonts/japanese-typed.css').read_text(encoding='utf-8')
    jp = []
    for name, mono in (('mincho', 'regular'), ('gothic', 'medium')):
        url = re.search(rf"url\('(kiwi-maru/{mono}\.woff2\?v=\w+)'\)", typed).group(1)
        html = re.sub(rf'harano-aji-subset/{name}\.woff2(\?v=\w+)?', url, html)
        jp.append('/fonts/' + url)
    html = html.replace(' data-ascii', f' data-jp-fonts="{" ".join(jp)}" data-ascii', 1)  # for assets/site-lang.js
    html, n = re.subn(r'/fonts/japanese\.css\?v=\w+', stamp('fonts/japanese-typed.css'), html)
    assert n == 1, p
    html = re.sub(r'\n[ \t]*<link rel="preload" href="/fonts/latin-modern/lm(?:roman|sans)[^>]*>', '', html)
    i = re.search(r'\n([ \t]*)</head>', html)
    ind = re.search(r'\n([ \t]+)<meta charset', html).group(1)
    add = (f'\n{ind}<!-- every picture in characters -->'
           f'\n{ind}<link rel="stylesheet" href="{stamp("assets/ascii.css")}">')
    html = html[:i.start()] + add + html[i.start():]
    # before every other script that waits for the page: those may already use it
    k = re.search(r'\n[ \t]*<link rel="stylesheet"', html).start()
    html = html[:k] + f'\n{ind}<script defer src="{stamp("assets/ascii.js")}"></script>' + html[k:]
    if 'class="fish-tank' in html:
        # three.js may start before ascii.js is here, so this stands in the page itself
        html = html[:k] + (f'\n{ind}<!-- the tanks keep each picture they draw, so that it can be read and turned into characters -->'
                           f"\n{ind}<script>(function (C) {{ var get = C.getContext; C.getContext = function (kind, o) {{ return get.call(this, kind, /^webgl/.test(kind) ? Object.assign({{}}, o, {{ preserveDrawingBuffer: true }}) : o); }}; }})(HTMLCanvasElement.prototype);</script>") + html[k:]
    # the 3D view: its own last step, loaded before the game itself
    main = re.search(r'<script type="module" src="(/heyawake4d/js/)main\.js(\?v=\d+)"></script>', html)
    if main:
        html = html[:main.start()] + f'<script type="module" src="{main.group(1)}ascii3d.js{main.group(2)}"></script>\n  ' + html[main.start():]
    html = re.sub(r'<!-- Made by tools/make_en\.py[^\n]*\n', '', html)
    return re.sub(r'(<!DOCTYPE html>\n?)', lambda m: m.group(1) + NOTE.format(p=p), html, count=1, flags=re.I)


def main():
    check, stale = '--check' in sys.argv, []
    for p in sorted(KEYS):
        out = ROOT / p / 'ascii' / 'index.html'
        text = in_ascii((ROOT / p / 'index.html').read_text(encoding='utf-8'), p)
        if not out.exists() or out.read_text(encoding='utf-8') != text:
            stale.append(str(out.relative_to(ROOT)))
            if not check:
                out.parent.mkdir(parents=True, exist_ok=True)
                out.write_text(text, encoding='utf-8')
    if check and stale:
        print('out of date (run python3 tools/make_ascii.py):', ', '.join(stale))
        sys.exit(1)
    print('up to date' if not stale else 'wrote ' + ', '.join(stale))


if __name__ == '__main__':
    main()
