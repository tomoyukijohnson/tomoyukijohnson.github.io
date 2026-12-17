#!/usr/bin/env python3
"""Stamp a new version on the 4D Heyawake files before publishing.

Browsers (and GitHub Pages) cache JavaScript and CSS for a while. After an
update, a visitor could otherwise run a new page with old cached scripts,
for example a new index.html with an old i18n.js, and see broken labels.
Every local link to a script or stylesheet in heyawake4d/ carries ?v=<version>;
this script replaces that version everywhere, so each update loads a matching
set of files.

Usage: python3 tools/bump_version.py      (run before each push)
"""
import re
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / 'heyawake4d'
version = time.strftime('%Y%m%d%H%M')

# relative .js / .css references: in HTML attributes and in JS imports
pattern = re.compile(r"""((?:src|href)="(?!https?:|//|\.\./)[^"?#]+\.(?:js|css)|from '\./[^'?#]+\.js|import\('\./[^'?#]+\.js)(\?v=\d+)?""")

changed = 0
for f in [ROOT / 'index.html', *sorted((ROOT / 'js').glob('*.js'))]:
    s = f.read_text(encoding='utf-8')
    new = pattern.sub(lambda m: m.group(1) + '?v=' + version, s)
    if new != s:
        f.write_text(new, encoding='utf-8')
        changed += 1
print(f'version {version} stamped in {changed} files')
