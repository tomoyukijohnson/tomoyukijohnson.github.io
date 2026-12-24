"""An equation as in a typed thesis of the 1960s to 80s, for the ASCII pages (tools/make_ascii.py).

Everything a typewriter has is typed: one size of letters, subscripts rolled half a line down,
x for the multiplication sign, vectors underlined (there was no bold). What it does not have
(sum, delta, arrows, the tilde relation) is drawn in by hand with a pen.
"""
import html as H
import re

VECTORS = set('vfa')           # velocities, forces, accelerations
POINTS = set('pq')             # cells: vectors when they stand alone, numbers with an index
W = 52.5                       # one typed character, in hundredths of an em
PEN = {  # name: (characters wide, above the line, below the line, strokes)
    'sum': (2, 84, 26, 'M89 -58 L86 -75 C62 -74 40 -77 15 -74 C28 -60 42 -45 55 -29 C41 -14 28 1 12 17 C40 14 64 18 91 14 L95 -3'),
    'delta': (1, 78, 6, 'M37 -61 C30 -73 14 -70 17 -58 C20 -48 41 -42 41 -21 C41 -6 31 1 22 0 C11 -1 7 -12 11 -23 C15 -34 25 -39 34 -36'),
    'arrow': (2, 50, 4, 'M8 -24 C35 -27 66 -22 96 -25 M79 -40 C84 -33 91 -28 97 -25 C91 -21 85 -16 81 -9'),
    'sim': (1, 50, 4, 'M5 -20 C11 -36 21 -35 27 -27 C33 -19 42 -19 47 -33'),
    'iff': (3, 58, 8, 'M23 -33 C60 -35 100 -31 135 -33 M23 -18 C60 -16 100 -20 135 -17 M36 -48 C27 -37 18 -30 7 -25 C18 -20 28 -12 36 -1 M122 -49 C130 -37 140 -30 151 -25 C140 -19 131 -12 123 -2'),
}
OPS = {'+': '+', '-': '-', '=': '=', r'\times': 'x', r'\sim': 'sim', r'\iff': 'iff', r'\rightarrow': 'arrow', r'\ge': '>_'}
TOKEN = re.compile(r'\\[a-zA-Z]+|\s+|[^\\\s]')


def pen(name):
    n, up, down, d = PEN[name]
    return (f'<svg class="tw-pen" viewBox="0 {-up} {n * W:g} {up + down}" style="width:{n * W / 100:g}em;height:{(up + down) / 100:g}em;'
            f'vertical-align:{-down / 100:g}em" aria-hidden="true"><path d="{d}"/></svg>')


def tokens(tex):
    """[(token, group)]: a group is the text of the braces that follow"""
    out, i = [], 0
    while i < len(tex):
        if tex[i] == '{':
            depth, j = 1, i + 1
            while depth:
                depth += {'{': 1, '}': -1}.get(tex[j], 0)
                j += 1
            out.append(('{}', tex[i + 1:j - 1]))
            i = j
            continue
        m = TOKEN.match(tex, i)
        if not m.group().isspace():
            out.append((m.group(), None))
        i = m.end()
    return out


class Typist:
    """hits the keys; no two letters sit at quite the same height"""

    def __init__(self):
        self.n = 0

    def key(self, c):
        self.n += 1
        k = (self.n * 7 + ord(c)) % 5
        return H.escape(c) if k < 2 or ord(c) > 126 else f'<i class="k{k - 1}">{H.escape(c)}</i>'

    def keys(self, s):
        return ''.join(self.key(c) for c in s)


def sign(t, op):
    if op in PEN:
        return pen(op)
    return f'<u>{t.key(op[0])}</u>' if op.endswith('_') else t.key(op)  # >_: a > with a line typed under it


def typed(tex):
    t, toks, units, cur, i = Typist(), tokens(tex), [], '', 0

    def end():  # a unit is never broken over two lines
        nonlocal cur
        if cur:
            units.append(f'<span class="tw-u">{cur}</span>')
        cur = ''

    while i < len(toks):
        tok, _ = toks[i]
        sub = None
        if i + 1 < len(toks) and toks[i + 1][0] == '_':
            sub = toks[i + 2][1] if toks[i + 2][0] == '{}' else toks[i + 2][0]
        name = re.sub(r'^\\mathrm\{(.*)\}$', r'\1', sub) if sub else ''
        if tok in OPS:
            end()
            units.append(f'<span class="tw-u">{sign(t, OPS[tok])}</span>')
        elif tok == r'\sum':
            end()
            # its index is typed under it
            cur = f'<span class="tw-sum">{pen("sum")}<span>{t.keys(name)}</span></span>' if sub else pen('sum')
            end()
        else:
            if tok == r'\delta':
                cur += pen('delta')
            elif tok.startswith('\\'):
                raise SystemExit(f'typed_math.py: {tok} in {tex!r} is not known yet: add it to PEN or OPS')
            elif tok in VECTORS or tok in POINTS and not sub:
                cur += f'<u>{t.key(tok)}</u>'
            else:
                cur += t.key(tok)
            if sub:
                cur += f'<span class="tw-sub">{t.keys(name)}</span>'
        i += 3 if sub else 1
    end()
    return '<span class="tw" aria-hidden="true">' + ' '.join(units) + '</span>'


def typed_page(page):
    """every equation of a page, and the italic x of the running text as a plain typed x"""
    page = re.sub(r'(<span class="tex-math" data-tex="([^"]*)"[^>]*>)<svg.*?</svg>(</span><!--/tex-math-->)',
                  lambda m: m.group(1) + typed(H.unescape(m.group(2))) + m.group(3), page, flags=re.S)
    return re.sub('[\U0001d400-\U0001d7ff]', lambda m: italic(m.group()), page)


def italic(c):
    import unicodedata
    return unicodedata.normalize('NFKC', c)
