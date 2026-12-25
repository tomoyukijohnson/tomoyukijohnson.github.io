#!/usr/bin/env python3
"""The English addresses: <page>/en/index.html for each page, made from the Japanese page.

Every page holds both languages (data-l="ja" / data-l="en"). The Japanese address
(/article/heyawake/) shows the language the reader chose; the English address
(/article/heyawake/en/) always shows English, so search engines can list it on its own.
This tool writes the English copies, so edit only the Japanese pages:
  - <html lang="en" data-lang-fixed="en">, the English title and description,
    canonical and og:url at .../en/,
  - every relative link turned into an address from the site's root (the copy sits
    one folder deeper), and links to other pages pointed at their English addresses,
and in both versions the hreflang links that tie the two addresses together.
It also lists the English addresses in sitemap.xml, and sets each page's date there: the
day its text last changed (remembered in tools/page_dates.json).

Run from the repo root (the fonts workflow runs it on every push to main):
    python3 tools/make_en.py          writes the en/ copies and updates the pages and the sitemap
    python3 tools/make_en.py --check  exits with 1 if anything is out of date
"""
import hashlib
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from posixpath import normpath
from urllib.parse import urljoin, urlsplit

ROOT = Path(__file__).resolve().parent.parent
SITE = 'https://tomowj.com'
# page folder -> (English title, English description)
PAGES = {
    '': ('Articles', 'Puzzles and simulations to play in the browser: Heyawake, 4D Heyawake, and a school of fish.'),
    'article/heyawake/': ('The “Heyawake” Game',
                          'Heyawake: its rules, solving with assumptions, and its extension to four dimensions (4D Heyawake), playable in the browser.'),
    'article/fish/': ('Fish Herd Simulation',
                      'Simulating a school of fish from one simple rule: each fish turns to match the fish around it.'),
    'heyawake/': ('Heyawake',
                  'Play Heyawake, a logic puzzle, free in the browser: three levels, seeds to share the same puzzle, and a compete mode.'),
    'double-heyawake/': ('Double Heyawake',
                         'Double Heyawake: one coloring solves two Heyawake puzzles at once, with orange and violet rooms on the same board. Play free in the browser.'),
    'heyawake4d/': ('4D Heyawake (4次元へやわけ)',
                    '4D Heyawake: the logic puzzle Heyawake on a four-dimensional board. Play free in the browser, as 3D cubes or as slices.'),
}
SKIP = ('#', 'http:', 'https:', '//', '/', 'data:', 'mailto:', 'javascript:', 'tel:', '$', '{')
MOVED = ('<!DOCTYPE html>\n<!-- Made by tools/make_en.py: the English page moved here. -->\n'
         '<html lang="en"><head><meta charset="UTF-8"><title>Moved</title>'
         '<meta name="robots" content="noindex"><link rel="canonical" href="{url}">'
         '<meta http-equiv="refresh" content="0; url={to}">'
         '<meta name="color-scheme" content="light dark"><style>html {{ background: #f9f9f9; }} @media (prefers-color-scheme: dark) {{ html {{ background: #1e1e1e; }} }}</style>'
         '<script>location.replace("{to}" + location.search + location.hash);</script>'
         '</head><body><noscript><p><a href="{to}">{url}</a></p></noscript></body></html>\n')
NOTE = '<!-- Made by tools/make_en.py from /{p}index.html: edit that page, not this one. -->\n'


def esc(s):
    return s.replace('&', '&amp;').replace('"', '&quot;').replace('<', '&lt;')


def alternates(p):
    ja, en = f'{SITE}/{p}', f'{SITE}/{p}en/'
    return (f'<link rel="alternate" hreflang="ja" href="{ja}">'
            f'<link rel="alternate" hreflang="en" href="{en}">'
            f'<link rel="alternate" hreflang="x-default" href="{ja}">')


def with_alternates(html, p, canonical):
    """the hreflang links (and the canonical address), once, right after <title>"""
    html = re.sub(r'\s*<link rel="alternate" hreflang="[^"]*" href="[^"]*">', '', html)
    html = re.sub(r'\s*<link rel="canonical" href="[^"]*">', '', html)
    m = re.search(r'\n([ \t]*)<title>[^<]*</title>', html)
    ind = m.group(1)
    block = f'\n{ind}<link rel="canonical" href="{canonical}">\n{ind}' + alternates(p).replace('><', f'>\n{ind}<')
    return html[:m.end()] + block + html[m.end():]


def absolute(value, base):
    """a relative address, written from the site's root (query and fragment kept)"""
    if not value or value.startswith(SKIP):
        return value
    u = urlsplit(urljoin(base, value))
    path = normpath(u.path) + ('/' if u.path.endswith('/') and u.path != '/' else '')
    return path + (f'?{u.query}' if u.query else '') + (f'#{u.fragment}' if u.fragment else '')


def english_link(value):
    """an <a> to one of the pages: its English address (not when it asks for Japanese)"""
    u = urlsplit(value)
    if 'lang=ja' in u.query.split('&'):
        return value
    if u.scheme or u.netloc or not u.path.startswith('/') or u.path.endswith('/en/'):
        return value
    key, ascii_ = u.path.lstrip('/'), ''
    if key.endswith('ascii/'):  # the "ASCII" link of the page
        key, ascii_ = key[:-len('ascii/')], 'ascii/'
    if key not in PAGES:
        return value
    return '/' + key + 'en/' + ascii_ + (f'?{u.query}' if u.query else '') + (f'#{u.fragment}' if u.fragment else '')


def rewrite_tags(html, base, link=english_link):
    def tag(m):
        name, attrs = m.group(1).lower(), m.group(2)
        def attr(a):
            key, q, val = a.group(1), a.group(2), a.group(3)
            if key == 'srcset':
                val = ', '.join(' '.join([absolute(part.split()[0], base)] + part.split()[1:]) for part in val.split(','))
            else:
                val = absolute(val, base)
                if name == 'a' and key == 'href':
                    val = link(val)
            return f' {key}={q}{val}{q}'
        attrs = re.sub(r'\s(href|src|data-href|srcset|poster)=(["\'])(.*?)\2', attr, attrs)
        return f'<{m.group(1)}{attrs}>'
    return re.sub(r'<([a-zA-Z][\w-]*)(\s[^<>]*?)?>', lambda m: tag(m) if m.group(2) else m.group(0), html)


def from_root(html, base, link):
    """every relative address written from the site's root, so the page can move to another folder;
    links to other pages go through link()"""
    # tags outside <script> and <style>; inside scripts only plain '../' strings
    parts = re.split(r'(<script\b[^>]*>.*?</script>|<style\b[^>]*>.*?</style>)', html, flags=re.S)
    out = []
    for k, part in enumerate(parts):
        if k % 2 == 0:
            out.append(rewrite_tags(part, base, link))
        elif part.startswith('<script'):
            head = re.match(r'<script\b[^>]*>', part).group(0)
            body = re.sub(r"""(['"])((?:\.\./)+[\w\-./?=&]+)\1""", lambda m: m.group(1) + absolute(m.group(2), base) + m.group(1), part[len(head):])
            out.append(rewrite_tags(head, base, link) + body)
        else:
            out.append(part)
    html = ''.join(out)
    # the handwritten title's preload (tools/stamp_assets.py) names the file alone
    html = html.replace("l.href=f;", f"l.href='{base}'+f;")
    return html


def english(html, p):
    base = '/' + p
    title, desc = PAGES[p]
    html = from_root(html, base, english_link)
    html = re.sub(r'<html lang="[^"]*"', '<html lang="en" data-lang-fixed="en"', html, count=1)
    html = re.sub(r'<title>[^<]*</title>', f'<title>{esc(title)}</title>', html, count=1)
    html = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m.group(1) + esc(desc), html, count=1)
    html = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m.group(1) + esc(title), html, count=1)
    html = re.sub(r'(<meta property="og:description" content=")[^"]*', lambda m: m.group(1) + esc(desc), html, count=1)
    html = re.sub(r'(<meta property="og:url" content=")[^"]*', lambda m: m.group(1) + f'{SITE}/{p}en/', html, count=1)
    html = html.replace('<meta property="og:locale" content="ja_JP">', '<meta property="og:locale" content="en_US">')
    html = html.replace('<meta property="og:locale:alternate" content="en_US">', '<meta property="og:locale:alternate" content="ja_JP">')
    html = with_alternates(html, p, f'{SITE}/{p}en/')
    return re.sub(r'(<!DOCTYPE html>\n?)', lambda m: m.group(1) + NOTE.format(p=p), html, count=1, flags=re.I)


def page_dates(old):
    """{page: [fingerprint, day]}: a new day only when the page itself changed, not just the ?v= on its links"""
    today = datetime.now(timezone(timedelta(hours=9))).date().isoformat()  # Japan
    new = {}
    for p in PAGES:
        html = re.sub(r'\?v=\w+', '', (ROOT / p / 'index.html').read_text(encoding='utf-8'))
        mark = hashlib.sha256(html.encode()).hexdigest()[:12]
        new[p] = old[p] if p in old and old[p][0] == mark else [mark, today]
    return new


def sitemap(text, dates):
    text = re.sub(r'\s*<url><loc>https://tomowj\.com/(?:en/[^<]*|[^<]*/en/)</loc>(<lastmod>[^<]*</lastmod>)?</url>', '', text)
    adds = ''
    for m in re.finditer(r'<url><loc>https://tomowj\.com/([^<]*)</loc>(<lastmod>[^<]*</lastmod>)?</url>', text):
        if m.group(1) in PAGES:
            day = f'<lastmod>{dates[m.group(1)][1]}</lastmod>'
            text = text.replace(m.group(0), f'<url><loc>{SITE}/{m.group(1)}</loc>{day}</url>')
            adds += f'\n  <url><loc>{SITE}/{m.group(1)}en/</loc>{day}</url>'
    return text.replace('\n</urlset>', adds + '\n</urlset>')


def main():
    check = '--check' in sys.argv
    stale = []
    def put(path, text):
        if not path.exists() or path.read_text(encoding='utf-8') != text:
            stale.append(str(path.relative_to(ROOT)))
            if not check:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(text, encoding='utf-8')
    for p in PAGES:
        src = ROOT / p / 'index.html'
        ja = with_alternates(src.read_text(encoding='utf-8'), p, f'{SITE}/{p}')
        put(src, ja)
        put(ROOT / p / 'en' / 'index.html', english(ja, p))
        if p:
            # the first English addresses (/en/<page>/): a page that sends readers on
            put(ROOT / 'en' / p / 'index.html', MOVED.format(to=f'/{p}en/', url=f'{SITE}/{p}en/'))
    known = ROOT / 'tools' / 'page_dates.json'
    dates = page_dates(json.loads(known.read_text(encoding='utf-8')) if known.exists() else {})
    put(known, json.dumps(dates, indent=1) + '\n')
    sm = ROOT / 'sitemap.xml'
    put(sm, sitemap(sm.read_text(encoding='utf-8'), dates))
    if check and stale:
        print('out of date (run python3 tools/make_en.py):', ', '.join(stale))
        sys.exit(1)
    print(('up to date' if not stale else 'wrote ' + ', '.join(stale)))


if __name__ == '__main__':
    main()
