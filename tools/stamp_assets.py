"""Add a version stamp to every link to the site's own CSS and JS files.

GitHub Pages lets browsers keep a file for 10 minutes, so right after a push a
phone can show the new page with the old site.css (and a broken layout). Each
link to assets/... or fonts/*.css gets ?v=<first 8 hex digits of the file's
SHA-1>: when a file changes, its address changes, and browsers fetch it fresh.

It also keeps the handwritten article titles (title*.svg) from making the page
jump while they load:
  - each <img src="title….svg"> gets width and height from the SVG itself, so the
    browser keeps the right space before the image arrives;
  - a page with title images gets a small <script data-title-preload> in its
    <head>, which starts downloading the one title the reader will see
    (language: titleJ / titleE, dark mode: …D) before anything else.
And it puts assets/steady.js into the <head> of every page (inline, before the
stylesheets), so each page appears in one piece, without text or buttons jumping (and
loads itself again if a stylesheet or script fails to arrive),
and links assets/tap.js, so two quick taps never zoom the page on an iPhone.
Nothing to do by hand: name the files titleJ.svg, titleE.svg, titleJD.svg,
titleED.svg (any subset) next to the article.

Run it before every push (check_site.py flags stale stamps, and the fonts
workflow runs it on every push to main as a safety net):
    python3 tools/stamp_assets.py
"""
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP_DIRS = {'node_modules', '.git', 'fonts', 'en', 'exam'}  # en/: made by tools/make_en.py; exam/: stands alone, links the shared CSS by full address
LINK = re.compile(r'((?:href|src|data-href)=")(/?(?:\.\./)*(?:assets/[^"?#]+\.(?:css|js)|fonts/[^"?#/]+\.css|(?:[\w-]+/)*(?:icon|favicon)[\w-]*\.(?:svg|png|ico)))(?:\?v=[0-9a-z]*)?(")')
# icons too (favicons, home-screen icons, the icons on the game cards): browsers keep
# them for a long time, so a new icon needs a new address


def pages():
    for p in sorted(ROOT.rglob('*.html')):
        copy = p.parent.name == 'ascii' and (p.parent.parent / 'index.html').exists()  # made by tools/make_ascii.py
        if not copy and not SKIP_DIRS.intersection(p.relative_to(ROOT).parts):
            yield p
    yield from (ROOT / 'exam/index.html', ROOT / 'exam/en/index.html')


def stamped(page, html):
    if 'exam' in page.relative_to(ROOT).parts:  # no stamps there, only the script that loads a broken page again
        return steady(html)
    def fix(m):
        # a path from the site root (/assets/...) is used where the page can show at any depth (404.html)
        f = (ROOT / m.group(2)[1:] if m.group(2).startswith('/') else page.parent / m.group(2)).resolve()
        if not f.exists():
            return m.group(0)
        v = hashlib.sha1(f.read_bytes()).hexdigest()[:8]
        return f'{m.group(1)}{m.group(2)}?v={v}{m.group(3)}'
    return steady(titled(page, LINK.sub(fix, tapped(html))))


STEADY = re.compile(r'[ \t]*<!-- the page appears in one piece[^\n]*-->\n[ \t]*<meta name="color-scheme"[^>]*>\n[ \t]*<script data-steady>.*?</script>\n', re.S)


SPACING = re.compile(r'^([ \t]*<script defer src="[^"]*assets/)latex-spacing\.js[^"]*("></script>)', re.M)


def tapped(html):
    """assets/tap.js (no zoom on a double tap, iPhone) after latex-spacing.js"""
    if 'assets/tap.js' in html:
        return html
    return SPACING.sub(lambda m: f'{m.group(0)}\n{m.group(1)}tap.js{m.group(2)}', html, count=1)


def steady(html):
    """assets/steady.js, without its comments, in front of the first stylesheet"""
    html = STEADY.sub('', html)
    m = re.search(r'^([ \t]*)<link rel="stylesheet"', html, re.M)
    if not m or 'assets/site.css' not in html:
        return html
    js = (ROOT / 'assets/steady.js').read_text(encoding='utf-8')
    js = ' '.join(re.sub(r'(^|\s)//.*', '', line).strip() for line in js.splitlines())
    js = re.sub(r'\s+', ' ', js).strip()
    i = m.group(1)
    return (html[:m.start()] + f'{i}<!-- the page appears in one piece: assets/steady.js, put here by tools/stamp_assets.py -->\n'
            f'{i}<meta name="color-scheme" content="light dark">\n{i}<script data-steady>{js}</script>\n' + html[m.start():])


TITLE_IMG = re.compile(r'<img\b[^>]*\bsrc="(title[^"/]*\.svg)"[^>]*>')
PRELOAD = re.compile(r'(?:\n[ \t]*<!-- start the handwritten title first[^\n]*-->)?\n?[ \t]*<script data-title-preload>.*?</script>', re.S)
LANG_SCRIPT = re.compile(r'<script[^>]*src="[^"]*assets/site-lang\.js[^"]*"[^>]*></script>')


def svg_size(f):
    head = re.search(r'<svg\b[^>]*>', f.read_text(encoding='utf-8', errors='replace'), re.S)
    if not head:
        return None
    tag = head.group(0)
    vb = re.search(r'viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)', tag)
    if vb:
        return round(float(vb.group(1))), round(float(vb.group(2)))
    w, h = re.search(r'\bwidth="([\d.]+)', tag), re.search(r'\bheight="([\d.]+)', tag)
    return (round(float(w.group(1))), round(float(h.group(1)))) if w and h else None


def titled(page, html):
    """width/height on title images, and the preload script for them"""
    def size(m):
        f = page.parent / m.group(1)
        wh = svg_size(f) if f.exists() else None
        if not wh:
            return m.group(0)
        tag = re.sub(r'\s(?:width|height)="[^"]*"', '', m.group(0))
        return tag.replace(f'src="{m.group(1)}"', f'src="{m.group(1)}" width="{wh[0]}" height="{wh[1]}"', 1)
    html = TITLE_IMG.sub(size, html)
    names = sorted({n for n in TITLE_IMG.findall(html) if (page.parent / n).exists()}
                   | {n.replace('.svg', 'D.svg') for n in TITLE_IMG.findall(html)
                      if (page.parent / n.replace('.svg', 'D.svg')).exists()})
    html = PRELOAD.sub('', html)
    lang = LANG_SCRIPT.search(html)
    if names and lang:
        js = ("(function(){var en=document.documentElement.lang==='en',"
              "dark=matchMedia('(prefers-color-scheme: dark)').matches,"
              "f='title'+(en?'E':'J')+(dark?'D':'')+'.svg';"
              f"if(' {' '.join(names)} '.indexOf(' '+f+' ')<0)return;"
              "var l=document.createElement('link');l.rel='preload';l.as='image';l.href=f;"
              "document.head.appendChild(l);})();")
        indent = re.search(r'[ \t]*$', html[:lang.start()]).group(0)
        html = (html[:lang.end()] + f'\n{indent}<!-- start the handwritten title first (added by tools/stamp_assets.py) -->'
                f'\n{indent}<script data-title-preload>{js}</script>' + html[lang.end():])
    return html


def main():
    check = '--check' in sys.argv
    stale = []
    for page in pages():
        html = page.read_text(encoding='utf-8')
        new = stamped(page, html)
        if new != html:
            stale.append(page.relative_to(ROOT))
            if not check:
                page.write_text(new, encoding='utf-8')
    for p in stale:
        print(('stale stamps: ' if check else 'stamped: ') + str(p))
    return 1 if (check and stale) else 0


if __name__ == '__main__':
    sys.exit(main())
