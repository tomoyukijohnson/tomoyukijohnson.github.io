#!/usr/bin/env python3
"""Figures for the 4D Heyawake rules in the Heyawake article.

Each figure shows one small 4D board twice, side by side: on the left as in the
game's 3D view (one cube per w), on the right as in its slices view (one xy
panel per (z, w): z across, w down). Colors, shapes and dark mode follow the
4D game (heyawake4d/style.css, js/generate.js, js/palette.js).

The SVGs are standalone (fonts embedded, dark mode by media query), so they
also show in reader views. Run from the repo root:
    python3 tools/make_4d_figs.py
Writes article/heyawake/fig4d/*.svg and prints the <img> sizes.
"""
import base64, colorsys, io, itertools, math, os
from fontTools import subset
from fontTools.ttLib import TTFont

OUT = 'article/heyawake/fig4d/'
SCALE = 0.82  # css px per svg unit

# ---- colors (as in the game) ----
PALETTE = [('#FFB2FF', '#9E189E'), ('#B2FFCC', '#189E45'), ('#B2E5FF', '#18719E'), ('#FFE6B2', '#9E7118'),
           ('#CCB2FF', '#45189E'), ('#FFB2B2', '#9E1818')]


def dark_room(fill):
    """js/palette.js darkRoomColors: same hue, deep fill and bright border."""
    r, g, b = (int(fill[i:i + 2], 16) / 255 for i in (1, 3, 5))
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    hx = lambda rgb: '#' + ''.join('%02X' % round(c * 255) for c in rgb)
    return hx(colorsys.hls_to_rgb(h, 0.27, 0.35)), hx(colorsys.hls_to_rgb(h, 0.65, 0.65))


LIGHT = dict(und='#cfe5f7', box='#bfc6cc', disc='#595959', blk='#1b1b1b', blke='#000000', fg='#111111',
             cube='#c2c2c2', ex='#8c8c8c', tagbg='#ffffff', lead='#555555', bg='#f9f9f9')
DARK = dict(und='#b7d2ea', box='#46505a', disc='#888888', blk='#1b1b1b', blke='#a0a0a0', fg='#f2f2f2',
            cube='#5a5a5a', ex='#8c8c8c', tagbg='#1e1e1e', lead='#b8b8b8', bg='#1e1e1e')
ERR, ERR_D, HL, NB = '#e01b1b', '#ff5a5a', '#f2b705', '#1f6feb'

# ---- fonts: embedded subsets of the site's Latin Modern ----
FONTS = {'FgSans': 'fonts/latin-modern/lmsans10-bold.woff2', 'FgRoman': 'fonts/latin-modern/lmroman10-regular.woff2',
         'FgIt': 'fonts/latin-modern/lmroman10-italic.woff2'}


def font_css(used):
    css = []
    for fam, chars in used.items():
        if not chars:
            continue
        f = TTFont(FONTS[fam])
        o = subset.Options(); o.flavor = 'woff2'; o.layout_features = []; o.hinting = False; o.name_IDs = []; o.notdef_outline = True
        s = subset.Subsetter(o); s.populate(text=''.join(sorted(chars))); s.subset(f)
        bio = io.BytesIO(); f.save(bio)
        css.append("@font-face{font-family:%s;src:url(data:font/woff2;base64,%s) format('woff2')}" % (fam, base64.b64encode(bio.getvalue()).decode()))
    return ''.join(css)


class Board:
    """size (sx, sy, sz, sw); rooms: list of (letter, (x0,x1), (y0,y1), (z0,z1), (w0,w1)) inclusive, 0-based."""

    def __init__(self, size, rooms):
        self.size = size
        self.rooms = rooms
        self.cells = list(itertools.product(*[range(n) for n in size]))
        self.room_of = {}
        for k, (_, *rg) in enumerate(rooms):
            for c in self.cells:
                if all(a <= c[d] <= b for d, (a, b) in enumerate(rg)):
                    self.room_of[c] = k

    def links(self):
        for c in self.cells:
            for d in range(4):
                n = list(c); n[d] += 1; n = tuple(n)
                if n[d] < self.size[d]:
                    yield c, n, self.room_of[c] == self.room_of[n]


def fig(name, board, state=None, clues=None, err=(), bad=(), focus=None, near=(), mark=None, path=()):
    """Writes name-3d.svg (the 3D view) and name-sl.svg (the slices view, with the mark).
    state: {cell: 'b'|'w'} (others undecided). clues: {cell: k}. err: cells with a red ring.
    bad: room letters with a red border. focus: the yellow cell, near: blue-ringed cells.
    path: cells joined by a thick blue line in the slices view (a connection to point out)."""
    state = state or {}; clues = clues or {}
    sx, sy, sz, sw = board.size
    letters = {k: r[0] for k, r in enumerate(board.rooms)}
    rcls = lambda k: f'r{k}'
    os.makedirs(OUT, exist_ok=True)
    sizes = []

    # ---------- 3D view: one cube per w, cells projected obliquely ----------
    used = {'FgSans': set(), 'FgRoman': set(), 'FgIt': set()}
    els = []
    EX, EY, EZ = (50, 8), (0, 50), (34, -30)
    mx, my, mz = 0.45, 0.45, 0.6           # cube margins, in cells
    GAPC = 36
    def raw(a, b, c):
        return (a * EX[0] + b * EY[0] + c * EZ[0], a * EX[1] + b * EY[1] + c * EZ[1])
    corners = [raw(a, b, c) for a in (-mx, sx - 1 + mx) for b in (-my, sy - 1 + my) for c in (-mz, sz - 1 + mz)]
    minx = min(p[0] for p in corners); maxx = max(p[0] for p in corners)
    miny = min(p[1] for p in corners); maxy = max(p[1] for p in corners)
    cw = maxx - minx
    LEG = 66  # room on the left for the axis legend
    def P3(a, b, c, w):
        x, y = raw(a, b, c)
        return (LEG + 8 - minx + w * (cw + GAPC) + x, 8 - miny + y)
    for w in range(sw):
        xs, ys, zs = (-mx, sx - 1 + mx), (-my, sy - 1 + my), (-mz, sz - 1 + mz)
        V = {(i, j, k): P3(xs[i], ys[j], zs[k], w) for i in (0, 1) for j in (0, 1) for k in (0, 1)}
        hidden = (0, 1, 1)  # back-bottom-left corner: its three edges are dashed
        for a, b in itertools.combinations(V, 2):
            if sum(p != q for p, q in zip(a, b)) != 1:
                continue
            (x1, y1), (x2, y2) = V[a], V[b]
            els.append(f'<line class="cb{" cbh" if hidden in (a, b) else ""}" x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}"/>')
    for c, n, same in board.links():
        if c[3] != n[3]:
            continue  # the cubes sit side by side: w links are not drawn
        (x1, y1), (x2, y2) = P3(*c), P3(*n)
        cls = f'e3 {rcls(board.room_of[c])}' if same else 'ex'
        els.append(f'<line class="{cls}" x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}"/>')
    for c in sorted(board.cells, key=lambda c: (c[3], -c[2], c[1], c[0])):
        x, y = P3(*c)
        r = 13 * (1 - 0.08 * c[2])
        k = board.room_of[c]
        els += cell_svg(c, x, y, r, state, clues, err, focus, near, used, ring_cls=f'd3 {rcls(k)}' + (' clue3' if c in clues else ''),
                        letter=letters[k] if c not in clues and state.get(c) != 'b' else None)
    lab_y = 8 + (maxy - miny) + 24
    for w in range(sw):
        els.append(math_label(LEG + 8 + w * (cw + GAPC) + cw / 2, lab_y, 'w', w + 1, used))
    # axis legend, as in the game: w to the right on top, then x, y, z from one point
    gy = 8 + (maxy - miny) / 2 - 22
    # (no w arrow: the cubes are already labeled w = 1, w = 2)
    ox, oy = 16, gy + 30
    for ax, (dx, dy), lab in ((2, EZ, 'z'), (0, EX, 'x'), (1, EY, 'y')):
        n = (dx * dx + dy * dy) ** 0.5
        ex, ey = ox + dx / n * 28, oy + dy / n * 28
        lx, ly = ex + dx / n * 11, ey + dy / n * 11 + 5
        els.append(arrow(ox, oy, ex, ey, ax, used, lab, (lx, ly)))
    W3, H3 = LEG + 16 + sw * cw + (sw - 1) * GAPC, lab_y + 8
    open(OUT + name + '-3d.svg', 'w').write(assemble(els, W3, H3, board, used))
    sizes.append((name + '-3d', round(W3 * SCALE), round(H3 * SCALE)))

    # ---------- slices view ----------
    used = {'FgSans': set(), 'FgRoman': set(), 'FgIt': set()}
    els = []
    D, PADC, RP, GAP = 40, 25, 16, 12
    PW, PH = (sx - 1) * D + 2 * PADC, (sy - 1) * D + 2 * PADC
    SX0, SY0 = 26, 30
    def P2(x, y, z, w):
        return (SX0 + z * (PW + GAP) + PADC + x * D, SY0 + w * (PH + GAP) + PADC + y * D)
    for z in range(sz):
        els.append(math_label(SX0 + z * (PW + GAP) + PW / 2, SY0 - 10, 'z', z + 1, used))
    for w in range(sw):
        yy = SY0 + w * (PH + GAP) + PH / 2
        els.append(math_label(SX0 - 12, yy + 4, 'w', w + 1, used, rotate=True))
    for w in range(sw):
        for z in range(sz):
            els.append(f'<rect class="pn" x="{SX0 + z * (PW + GAP)}" y="{SY0 + w * (PH + GAP)}" width="{PW}" height="{PH}" rx="7"/>')
    tags = []
    for w in range(sw):
        for z in range(sz):
            for k in range(len(board.rooms)):
                cs = [c for c in board.cells if c[2] == z and c[3] == w and board.room_of[c] == k]
                if not cs:
                    continue
                x0 = min(P2(*c)[0] for c in cs) - RP; x1 = max(P2(*c)[0] for c in cs) + RP
                y0 = min(P2(*c)[1] for c in cs) - RP; y1 = max(P2(*c)[1] for c in cs) + RP
                b = ' bad' if letters[k] in bad else ''
                els.append(f'<rect class="rm {rcls(k)}{b}" x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" rx="8"/>')
                tags.append((x0 + 3, y0 + 3, k))
    for c, n, same in board.links():
        if c[2] != n[2] or c[3] != n[3]:
            continue
        (x1, y1), (x2, y2) = P2(*c), P2(*n)
        cls = f'e2 {rcls(board.room_of[c])}' if same else 'ex'
        els.append(f'<line class="{cls}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}"/>')
    if path:
        # around the left of the panels, so the line never crosses other cells
        pts = [P2(*c) for c in path]
        d = f'M{pts[0][0]:.1f} {pts[0][1]:.1f}'
        for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
            if x1 == x2:
                bx = SX0 + 6
                d += f' C{bx:.1f} {y1:.1f} {bx:.1f} {y2:.1f} {x2:.1f} {y2:.1f}'
            else:
                d += f' L{x2:.1f} {y2:.1f}'
        els.append(f'<path class="pth" d="{d}"/>')
    for c in board.cells:
        x, y = P2(*c)
        els += cell_svg(c, x, y, 11.5, state, clues, err, focus, near, used, ring_cls='d2')
    for x, y, k in tags:
        used['FgSans'].add(letters[k])
        els.append(f'<g class="tg {rcls(k)}"><rect x="{x - 7}" y="{y - 6.5}" width="14" height="13" rx="2.5"/>'
                   f'<text x="{x}" y="{y + 4}">{letters[k]}</text></g>')
    W2 = SX0 + sz * (PW + GAP) - GAP + 4
    H2 = SY0 + sw * (PH + GAP) - GAP + 4
    # axis legend, as in the game: x right and y down, then z right and w down
    lx0 = W2 + 14
    def ell(y0, a, b):
        els.append(f'<path class="ax" d="M{lx0} {y0 + 30} V{y0} H{lx0 + 30}"/>'
                   f'<path class="ah" d="M{lx0 + 30} {y0 - 4} l7 4 l-7 4z M{lx0 - 4} {y0 + 30} l4 7 l4 -7z"/>')
        for t, x, y in ((a, lx0 + 46, y0 + 5), (b, lx0, y0 + 50)):
            used['FgIt'].add(t)
            els.append(f'<text class="ml it2" x="{x}" y="{y}">{t}</text>')
    if sw > 1:
        ell(SY0 + 8, 'x', 'y'); ell(SY0 + 8 + 62, 'z', 'w')
        H2 = max(H2, SY0 + 8 + 62 + 56)
    else:
        ell(SY0 + 8, 'x', 'y')
        els.append(f'<path class="ax" d="M{lx0 + 62} {SY0 + 8} H{lx0 + 92}"/><path class="ah" d="M{lx0 + 92} {SY0 + 4} l7 4 l-7 4z"/>')
        used['FgIt'].add('z')
        els.append(f'<text class="ml it2" x="{lx0 + 108}" y="{SY0 + 13}">z</text>')
        lx0 += 70
    W2 = lx0 + (48 if sw == 1 else 56)
    if mark:
        mxp, myp = W2 + 24, SY0 + (H2 - SY0) / 2
        els.append(f'<path class="mk" d="M{mxp - 9} {myp - 9} l18 18 M{mxp + 9} {myp - 9} l-18 18"/>' if mark == 'ng'
                   else f'<path class="mk" d="M{mxp - 11} {myp} l7 7 l15 -16"/>')
        W2 += 46
    open(OUT + name + '-sl.svg', 'w').write(assemble(els, W2, H2, board, used))
    sizes.append((name + '-sl', round(W2 * SCALE), round(H2 * SCALE)))
    return sizes


def cell_svg(c, x, y, r, state, clues, err, focus, near, used, ring_cls, letter=None):
    st = state.get(c, 'u')
    out = []
    if c == focus:
        out.append(f'<circle class="hl" cx="{x:.1f}" cy="{y:.1f}" r="{r + 4.5:.1f}"/>')
    if c in near:
        out.append(f'<circle class="nb" cx="{x:.1f}" cy="{y:.1f}" r="{r + 4:.1f}"/>')
    cls = {'b': 'cb_', 'w': 'cw_', 'u': 'cu_'}[st]
    e = ' er' if c in err else ''
    out.append(f'<circle class="{ring_cls} {cls}{e}" cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}"/>')
    if c in clues:
        t = str(clues[c]); used['FgRoman'].add(t)
        out.append(f'<text class="cl{" clb" if st == "b" else ""}" x="{x:.1f}" y="{y + r * 0.42:.1f}" font-size="{r * 1.35:.1f}">{t}</text>')
    elif letter:
        used['FgSans'].add(letter)
        out.append(f'<text class="lt {ring_cls.split()[1]}" x="{x:.1f}" y="{y + r * 0.36:.1f}" font-size="{r * 0.95:.1f}">{letter}</text>')
    return out



# ---------------- every cell labeled with its coordinates (the board figure) ----------------
LW, LH = 114, 19   # label box (svg units)


def coord_text(c):
    return '(' + ', '.join(str(v + 1) for v in c) + ')'


def seg_cross(p1, p2, p3, p4):
    d = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    return d(p1, p2, p3) * d(p1, p2, p4) < 0 and d(p3, p4, p1) * d(p3, p4, p2) < 0


def seg_dist(p, a, b):
    ax, ay = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((p[0] - a[0]) * ax + (p[1] - a[1]) * ay) / (ax * ax + ay * ay)))
    return math.hypot(a[0] + t * ax - p[0], a[1] + t * ay - p[1])


def box_edge(L, toward):
    """The point where the ray from the label's center toward `toward` leaves the label box."""
    dx, dy = toward[0] - L[0], toward[1] - L[1]
    t = min((LW / 2 + 3) / abs(dx) if dx else 1e9, (LH / 2 + 2) / abs(dy) if dy else 1e9)
    return (L[0] + dx * t, L[1] + dy * t)


def leader(L, C, r, pull, start=None):
    """A smooth arrow from the label at L to the cell at C (radius r): it leaves the label along `pull`
    (a unit vector) and arrives along the line to the cell's center, so the head points at the center."""
    S = start or box_edge(L, (L[0] + pull[0] * 100, L[1] + pull[1] * 100))
    ux, uy = S[0] - C[0], S[1] - C[1]
    n = math.hypot(ux, uy); ux, uy = ux / n, uy / n
    # the last stretch heads straight at the center: tangent at the end = toward C
    # blend the start direction and the straight line so the curve stays gentle
    tip = (C[0] + ux * (r + 2.5), C[1] + uy * (r + 2.5))
    h = 7.5
    base = (tip[0] + ux * h, tip[1] + uy * h)
    dist = math.hypot(base[0] - S[0], base[1] - S[1])
    c1 = (S[0] + pull[0] * dist * 0.3, S[1] + pull[1] * dist * 0.3)
    c2 = (base[0] + ux * dist * 0.3, base[1] + uy * dist * 0.3)
    px, py = -uy, ux
    head = (f'M{tip[0]:.1f} {tip[1]:.1f} L{base[0] + px * 4:.1f} {base[1] + py * 4:.1f} '
            f'L{base[0] - px * 4:.1f} {base[1] - py * 4:.1f}z')
    return (f'<path class="ld" d="M{S[0]:.1f} {S[1]:.1f} C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {base[0]:.1f} {base[1]:.1f}"/>'
            f'<path class="ldh" d="{head}"/>')


def label_svg(L, c, used):
    t = coord_text(c); used['FgRoman'].update(t)
    return f'<text class="co" x="{L[0]:.1f}" y="{L[1] + 5.4:.1f}">{t}</text>'


def place(cells_xy, slots, avoid):
    """Assigns each cell a label slot: shortest leaders, no two crossing, none passing over another cell."""
    best = None
    n = len(cells_xy)
    for perm in itertools.permutations(range(len(slots)), n):
        cost = 0
        segs = [(slots[perm[i]], cells_xy[i][1]) for i in range(n)]
        for i, (a, b) in enumerate(segs):
            cost += math.hypot(a[0] - b[0], a[1] - b[1])
            for q, rr in avoid:
                if q != b and seg_dist(q, a, b) < rr + 3:
                    cost += 400
            for a2, b2 in segs[:i]:
                if seg_cross(a, b, a2, b2):
                    cost += 1000
        if best is None or cost < best[0]:
            best = (cost, perm)
    return best[0], [slots[k] for k in best[1]]


def fig_coords(name, board):
    """The board, larger, with every cell's coordinates. 3D: the cubes one above the other."""
    sx, sy, sz, sw = board.size
    letters = {k: r[0] for k, r in enumerate(board.rooms)}
    sizes = []

    # ---------- 3D ----------
    used = {'FgSans': set(), 'FgRoman': set(), 'FgIt': set()}
    K = 1.5
    EX, EY, EZ = (50 * K, 8 * K), (0, 50 * K), (34 * K, -30 * K)
    mx, my, mz = 0.45, 0.45, 0.6
    raw = lambda a, b, c: (a * EX[0] + b * EY[0] + c * EZ[0], a * EX[1] + b * EY[1] + c * EZ[1])
    corners = [raw(a, b, c) for a in (-mx, sx - 1 + mx) for b in (-my, sy - 1 + my) for c in (-mz, sz - 1 + mz)]
    minx = min(p[0] for p in corners); maxx = max(p[0] for p in corners)
    miny = min(p[1] for p in corners); maxy = max(p[1] for p in corners)
    cw, chh = maxx - minx, maxy - miny
    LEG, PADL, PADT = 66, 92, 40           # legend column, room for labels left and above
    RX, RY = cw / 2 + 74, chh / 2 + 30      # label ellipse around each cube
    CUBE_H = chh + 2 * 26 + 2 * LH + 10
    ox0 = LEG + PADL
    def P3(a, b, c, w):
        x, y = raw(a, b, c)
        return (ox0 - minx + x, PADT - miny + w * CUBE_H + y)
    els, leaders, labels, Ls = [], [], [], []
    for w in range(sw):
        xs, ys, zs = (-mx, sx - 1 + mx), (-my, sy - 1 + my), (-mz, sz - 1 + mz)
        V = {(i, j, k): P3(xs[i], ys[j], zs[k], w) for i in (0, 1) for j in (0, 1) for k in (0, 1)}
        for a, b in itertools.combinations(V, 2):
            if sum(p != q for p, q in zip(a, b)) != 1:
                continue
            (x1, y1), (x2, y2) = V[a], V[b]
            els.append(f'<line class="cb{" cbh" if (0, 1, 1) in (a, b) else ""}" x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}"/>')
        cs = [c for c in board.cells if c[3] == w]
        cx = sum(P3(*c)[0] for c in cs) / len(cs); cy = sum(P3(*c)[1] for c in cs) / len(cs)
        rr = lambda c: 13 * K * (1 - 0.08 * c[2])
        pts = [(c, P3(*c)) for c in cs]
        tries = []
        for off in (0, 11.25, 22.5, 33.75):
            slots = [(cx + RX * math.cos(math.radians(-90 + 45 * k + off)), cy + RY * math.sin(math.radians(-90 + 45 * k + off)))
                     for k in range(8)]
            tries.append(place(pts, slots, [(p, rr(c)) for c, p in pts]))
        where = min(tries)[1]
        for (c, p), L in zip(pts, where):
            pull = (cx - L[0], cy - L[1]); n = math.hypot(*pull); pull = (pull[0] / n, pull[1] / n)
            start = None
            dx, dy = L[0] - p[0], L[1] - p[1]
            if abs(dx) > 1.5 * abs(dy):
                # a label beside the cube: the arrow starts at its corner that faces the cell,
                # and the label comes in close, so the arrow stays short
                sgx, sgy = (-1 if dx > 0 else 1), (1 if dy < 0 else -1)
                n = math.hypot(dx, dy); u = (dx / n, dy / n)
                d = rr(c) + 2.5 + 7.5 + 50
                start = (p[0] + u[0] * d, p[1] + u[1] * d)
                L = (start[0] - sgx * LW / 2, start[1] - sgy * LH / 2)
                pull = (-u[0], -u[1])
            leaders.append(leader(L, p, rr(c), pull, start)); labels.append(label_svg(L, c, used)); Ls.append(L)
        els.append(math_label(34, cy - RY + 6, 'w', w + 1, used))
    for c, n, same in board.links():
        if c[3] != n[3]:
            continue
        (x1, y1), (x2, y2) = P3(*c), P3(*n)
        cls = f'e3 r{board.room_of[c]}' if same else 'ex'
        els.append(f'<line class="{cls}" x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}"/>')
    for c in sorted(board.cells, key=lambda c: (c[3], -c[2], c[1], c[0])):
        x, y = P3(*c); k = board.room_of[c]
        els += cell_svg(c, x, y, 13 * K * (1 - 0.08 * c[2]), {}, {}, (), None, (), used, ring_cls=f'd3 r{k}', letter=letters[k])
    els += leaders + labels
    # axis legend at the bottom left
    oxl, oyl = 16, PADT + sw * CUBE_H - 92
    for ax, (dx, dy), lab in ((2, EZ, 'z'), (0, EX, 'x'), (1, EY, 'y')):
        n = math.hypot(dx, dy)
        ex, ey = oxl + dx / n * 28, oyl + dy / n * 28
        els.append(arrow(oxl, oyl, ex, ey, ax, used, lab, (ex + dx / n * 11, ey + dy / n * 11 + 5)))
    W3 = max(L[0] for L in Ls) + LW / 2 + 8
    H3 = PADT + sw * CUBE_H - 20
    open(OUT + name + '-3d.svg', 'w').write(assemble(els, W3, H3, board, used))
    sizes.append((name + '-3d', round(W3 * SCALE), round(H3 * SCALE)))

    # ---------- slices ----------
    used = {'FgSans': set(), 'FgRoman': set(), 'FgIt': set()}
    els, leaders, labels = [], [], []
    D, PADC, RP = 104, 25, 16
    GX = 60
    GY = 2 * (LH + 30)                         # gap down w: two rows of labels
    PW, PH = (sx - 1) * D + 2 * PADC, (sy - 1) * D + 2 * PADC
    SX0, SY0 = 30, 34 + LH + 30
    def P2(x, y, z, w):
        return (SX0 + z * (PW + GX) + PADC + x * D, SY0 + w * (PH + GY) + PADC + y * D)
    for z in range(sz):
        els.append(math_label(SX0 + z * (PW + GX) + PW / 2, 20, 'z', z + 1, used))
    for w in range(sw):
        els.append(math_label(SX0 - 14, SY0 + w * (PH + GY) + PH / 2 + 4, 'w', w + 1, used, rotate=True))
        for z in range(sz):
            els.append(f'<rect class="pn" x="{SX0 + z * (PW + GX)}" y="{SY0 + w * (PH + GY)}" width="{PW}" height="{PH}" rx="7"/>')
    tags = []
    for w in range(sw):
        for z in range(sz):
            for k in range(len(board.rooms)):
                cs = [c for c in board.cells if c[2] == z and c[3] == w and board.room_of[c] == k]
                if not cs:
                    continue
                x0 = min(P2(*c)[0] for c in cs) - RP; x1 = max(P2(*c)[0] for c in cs) + RP
                y0 = min(P2(*c)[1] for c in cs) - RP; y1 = max(P2(*c)[1] for c in cs) + RP
                els.append(f'<rect class="rm r{k}" x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" rx="8"/>')
                tags.append((x0 + 3, y0 + 3, k))
    for c, n, same in board.links():
        if c[2] != n[2] or c[3] != n[3]:
            continue
        (x1, y1), (x2, y2) = P2(*c), P2(*n)
        els.append(f'<line class="{f"e2 r{board.room_of[c]}" if same else "ex"}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}"/>')
    for c in board.cells:
        x, y = P2(*c)
        els += cell_svg(c, x, y, 11.5, {}, {}, (), None, (), used, ring_cls='d2')
        # the label sits above the panel for the top row, below it for the bottom row,
        # nudged outward a little so the leader curves gently
        top = c[1] == 0
        py0 = SY0 + c[3] * (PH + GY)
        L = (x + (-12 if c[0] == 0 else 12), py0 - LH / 2 - 14 if top else py0 + PH + LH / 2 + 14)
        leaders.append(leader(L, (x, y), 11.5, (0, 1) if top else (0, -1))); labels.append(label_svg(L, c, used))
    for x, y, k in tags:
        used['FgSans'].add(letters[k])
        els.append(f'<g class="tg r{k}"><rect x="{x - 7}" y="{y - 6.5}" width="14" height="13" rx="2.5"/><text x="{x}" y="{y + 4}">{letters[k]}</text></g>')
    els += leaders + labels
    W2 = SX0 + sz * (PW + GX) - GX + 8
    H2 = SY0 + sw * (PH + GY) - GY + LH + 34
    lx0 = W2 + 14
    def ell(y0, a, b):
        els.append(f'<path class="ax" d="M{lx0} {y0 + 30} V{y0} H{lx0 + 30}"/>'
                   f'<path class="ah" d="M{lx0 + 30} {y0 - 4} l7 4 l-7 4z M{lx0 - 4} {y0 + 30} l4 7 l4 -7z"/>')
        for t, x, y in ((a, lx0 + 46, y0 + 5), (b, lx0, y0 + 50)):
            used['FgIt'].add(t)
            els.append(f'<text class="ml it2" x="{x}" y="{y}">{t}</text>')
    ell(SY0 + 8, 'x', 'y'); ell(SY0 + 8 + 62, 'z', 'w')
    W2 = lx0 + 56
    open(OUT + name + '-sl.svg', 'w').write(assemble(els, W2, H2, board, used))
    sizes.append((name + '-sl', round(W2 * SCALE), round(H2 * SCALE)))
    return sizes

AXC = ['#0000b3', '#b30000', '#008000', '#d96c00']          # x, y, z, w (heyawake4d/js/view3d.js)
AXC_D = ['#7f9cff', '#ff7a7a', '#5fd35f', '#ffa64d']


def arrow(x1, y1, x2, y2, ax, used, label, at):
    import math
    a = math.atan2(y2 - y1, x2 - x1); h = 7
    p1 = (x2 - h * math.cos(a - 0.45), y2 - h * math.sin(a - 0.45)); p2 = (x2 - h * math.cos(a + 0.45), y2 - h * math.sin(a + 0.45))
    used['FgIt'].add(label)
    return (f'<line class="a{ax}" x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2 - 4 * math.cos(a):.1f}" y2="{y2 - 4 * math.sin(a):.1f}"/>'
            f'<path class="h{ax}" d="M{x2:.1f} {y2:.1f} L{p1[0]:.1f} {p1[1]:.1f} L{p2[0]:.1f} {p2[1]:.1f}z"/>'
            f'<text class="ml it2 t{ax}" x="{at[0]:.1f}" y="{at[1]:.1f}">{label}</text>')


def math_label(x, y, var, val, used, rotate=False):
    used['FgIt'].add(var); used['FgRoman'].update(f'= {val}')
    t = f'<text class="ml" x="{x:.1f}" y="{y:.1f}"><tspan class="it">{var}</tspan> = {val}</text>'
    if rotate:
        t = f'<g transform="rotate(-90 {x:.1f} {y - 4:.1f})">{t}</g>'
    return t


def assemble(els, width, height, board, used):
    rooms_css, rooms_dark = [], []
    for k in range(len(board.rooms)):
        fill, edge = PALETTE[k % len(PALETTE)]
        df, de = dark_room(fill)
        rooms_css.append(f'.rm.r{k}{{fill:{fill};stroke:{edge}}}.e2.r{k},.e3.r{k}{{stroke:{edge}}}.d3.r{k}{{stroke:{edge}}}'
                         f'.lt.r{k},.tg.r{k} text{{fill:{edge}}}.tg.r{k} rect{{stroke:{edge}}}')
        rooms_dark.append(f'.rm.r{k}{{fill:{df};stroke:{de}}}.e2.r{k},.e3.r{k}{{stroke:{de}}}.d3.r{k}{{stroke:{de}}}'
                          f'.lt.r{k},.tg.r{k} text{{fill:{de}}}.tg.r{k} rect{{stroke:{de}}}')

    def base(p):
        return (f'.cb{{stroke:{p["cube"]};stroke-width:1;fill:none}}.cbh{{stroke-dasharray:3 3}}'
                f'.ex{{stroke:{p["ex"]};stroke-width:1;stroke-dasharray:3 3}}'
                f'.pn{{fill:none;stroke:{p["box"]};stroke-width:1.2}}'
                f'.d2{{stroke:{p["disc"]};stroke-width:1}}'
                f'.cu_{{fill:{p["und"]}}}.cw_{{fill:#fff}}.cb_{{fill:{p["blk"]}}}.d2.cb_{{stroke:{p["blke"]}}}'
                f'.co{{fill:{p["fg"]};stroke:{p["bg"]}}}.ld{{stroke:{p["lead"]}}}.ldh{{fill:{p["lead"]}}}.ax{{stroke:{p["fg"]}}}.ah{{fill:{p["fg"]}}}.ml,.cl{{fill:{p["fg"]}}}.mk{{stroke:{p["fg"]}}}.sep{{stroke:{p["box"]}}}.tg rect{{fill:{p["tagbg"]}}}')
    css = (font_css(used) +
           '.rm{stroke-width:1.4}.e2{stroke-width:3.2;stroke-linecap:round}.e3{stroke-width:2.6;stroke-linecap:round}'
           '.d3{stroke-width:1.6}.clue3{stroke-width:3.2}'
           f'.er{{stroke:{ERR}!important;stroke-width:3!important}}.rm.bad{{stroke:{ERR}!important;stroke-width:3}}'
           f'.hl{{fill:none;stroke:{HL};stroke-width:3.5}}.nb{{fill:none;stroke:{NB};stroke-width:3}}'
           f'.pth{{fill:none;stroke:{NB};stroke-width:4;stroke-linecap:round;stroke-linejoin:round;opacity:.75}}'
           '.ml{font-family:FgRoman;font-size:15px;text-anchor:middle}.ml .it{font-family:FgIt}'
           '.cl{font-family:FgRoman;text-anchor:middle}.clb{fill:#fff!important}'
           '.lt,.tg text{font-family:FgSans;text-anchor:middle;font-weight:700}.tg text{font-size:10px}.tg rect{stroke-width:1}'
           '.co{font-family:FgRoman;font-size:15px;paint-order:stroke;stroke-width:5px;stroke-linejoin:round;text-anchor:middle}.ld{fill:none;stroke-width:1.3}'
           '.mk{fill:none;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}.sep{stroke-width:1;stroke-dasharray:2 4}'
           '.it2{font-family:FgIt;font-size:16px}.ax{fill:none;stroke-width:2.4}'
           + ''.join(f'.a{i}{{stroke:{c};stroke-width:2}}.h{i},.t{i}{{fill:{c}}}' for i, c in enumerate(AXC))
           + base(LIGHT) + ''.join(rooms_css) +
           '@media (prefers-color-scheme:dark){' + base(DARK) + ''.join(rooms_dark) +
           ''.join(f'.a{i}{{stroke:{c}}}.h{i},.t{i}{{fill:{c}}}' for i, c in enumerate(AXC_D)) + f'.d3.cb_{{fill:#000;stroke:#a0a0a0}}.er{{stroke:{ERR_D}!important}}.rm.bad{{stroke:{ERR_D}!important}}}}')
    body = els
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width:.0f} {height:.0f}" width="{width * SCALE:.0f}" height="{height * SCALE:.0f}">'
            f'<style>{css}</style>' + ''.join(body) + '</svg>')


# ---------------- the figures ----------------
if __name__ == '__main__':
    # 2x2x2x2: A spans w = 1 and w = 2; B, C are rows; D, E fill the z = 2 panels
    B4 = Board((2, 2, 2, 2), [('A', (0, 1), (0, 0), (0, 0), (0, 1)), ('B', (0, 1), (1, 1), (0, 0), (0, 0)),
                              ('C', (0, 1), (1, 1), (0, 0), (1, 1)), ('D', (0, 1), (0, 1), (1, 1), (0, 0)),
                              ('E', (0, 1), (0, 1), (1, 1), (1, 1))])
    o = (0, 0, 0, 0)
    nb = [(1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)]
    allw = lambda blacks: {c: ('b' if c in blacks else 'w') for c in B4.cells}
    out = []
    out.append(fig_coords('board', B4))
    out.append(fig('adj', B4, focus=o, near=nb))
    out.append(fig('r1-ng', B4, state={o: 'b', (0, 0, 1, 0): 'b'}, err=[o, (0, 0, 1, 0)], mark='ng'))
    out.append(fig('r1-ok', B4, state={o: 'b', (1, 0, 1, 0): 'b'}, mark='ok'))
    out.append(fig('r2-ng', B4, state=allw(nb), err=[o], mark='ng'))
    out.append(fig('r2-ok', B4, state=allw(nb[:3]), path=[o, (0, 0, 0, 1), (1, 0, 0, 1)], mark='ok'))
    out.append(fig('r3-ng', B4, state={o: 'b', (1, 0, 0, 0): 'w', (0, 0, 0, 1): 'w', (1, 0, 0, 1): 'w'}, clues={o: 2}, bad='A', mark='ng'))
    out.append(fig('r3-ok', B4, state={o: 'b', (1, 0, 0, 0): 'w', (0, 0, 0, 1): 'w', (1, 0, 0, 1): 'b'}, clues={o: 2}, mark='ok'))
    # 2x2x3x1: one room per z; the line along z at (1, 1) crosses all three
    L3 = Board((2, 2, 3, 1), [('A', (0, 1), (0, 1), (0, 0), (0, 0)), ('B', (0, 1), (0, 1), (1, 1), (0, 0)),
                              ('C', (0, 1), (0, 1), (2, 2), (0, 0))])
    line = [(0, 0, z, 0) for z in range(3)]
    out.append(fig('r4-ng', L3, state={c: 'w' for c in line}, err=line, mark='ng'))
    out.append(fig('r4-ok', L3, state={line[0]: 'w', line[1]: 'b', line[2]: 'w'}, mark='ok'))
    for sz_ in out:
        for n, w, h in sz_:
            print(n, w, h)
