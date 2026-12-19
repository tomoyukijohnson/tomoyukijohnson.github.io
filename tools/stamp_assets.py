"""Add a version stamp to every link to the site's own CSS and JS files.

GitHub Pages lets browsers keep a file for 10 minutes, so right after a push a
phone can show the new page with the old site.css (and a broken layout). Each
link to assets/... or fonts/*.css gets ?v=<first 8 hex digits of the file's
SHA-1>: when a file changes, its address changes, and browsers fetch it fresh.

Run it before every push (check_site.py flags stale stamps, and the fonts
workflow runs it on every push to main as a safety net):
    python3 tools/stamp_assets.py
"""
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP_DIRS = {'node_modules', '.git', 'fonts'}
LINK = re.compile(r'((?:href|src)=")(/?(?:\.\./)*(?:assets/[^"?#]+\.(?:css|js)|fonts/[^"?#/]+\.css))(?:\?v=[0-9a-f]*)?(")')


def pages():
    for p in sorted(ROOT.rglob('*.html')):
        if not SKIP_DIRS.intersection(p.relative_to(ROOT).parts):
            yield p


def stamped(page, html):
    def fix(m):
        # a path from the site root (/assets/...) is used where the page can show at any depth (404.html)
        f = (ROOT / m.group(2)[1:] if m.group(2).startswith('/') else page.parent / m.group(2)).resolve()
        if not f.exists():
            return m.group(0)
        v = hashlib.sha1(f.read_bytes()).hexdigest()[:8]
        return f'{m.group(1)}{m.group(2)}?v={v}{m.group(3)}'
    return LINK.sub(fix, html)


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
