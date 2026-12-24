// A painted sky made of characters: clouds drift over it by day, stars twinkle at night.
// After the sky on https://unvalley.me by unvalley (https://github.com/unvalley/ascii-sky).
// The pictures in sky/ are unvalley's: sky.txt (the characters), sky-light / sky-dark (one
// pixel of color per character) and clouds-near / clouds-far (red: shade, green: where the cloud is).
(() => {
  const canvas = document.querySelector('#ascii canvas');
  if (!canvas) return;
  const base = new URL('sky/', document.currentScript.src).href;
  const CW = 6, CH = 9.75, COLS = 400, ROWS = 71, FPS = 20;
  const RAMP = '.:+*ox%#@', EDGE = ".,'`-_~():;", INSIDE = ' .:;o8%@';
  const GLYPHS = [...new Set([...RAMP, ...EDGE, ...INSIDE, '|'])], id = (c) => GLYPHS.indexOf(c);
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const TILE = ['#ffffff', '#f5f8fc', '#ebf1f8', '#dfe8f2'].map(rgb), INK = ['#b8cee0', '#a0bbd3', '#8aa8c6', '#7496b9'].map(rgb);
  const WASH = { light: [0.2, 0.5], dark: [0.18, 0.42] }; // how strong the color behind the characters is
  const STAR = [255, 246, 216], STARS = [...'.......++*'].map(id), SPARK = [[255, 255, 255], [253, 230, 138], [224, 247, 255]];
  const SPOTS = [[0.27, 0.2], [0.73, 0.2], [0.27, 0.5], [0.73, 0.5], [0.27, 0.8], [0.73, 0.8]]; // where a cell is looked at
  const mod = (a, n) => ((a % n) + n) % n, step = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mixer = (v) => { v = Math.imul(v ^ (v >>> 16), 0x7feb352d); v = Math.imul(v ^ (v >>> 15), 0x846ca68b); return v ^ (v >>> 16); };
  const hash = (a, b, c) => (mixer(mixer(mixer(c) ^ b) ^ a) >>> 0) / 4294967296;
  const blend = (list, t, out) => { const p = Math.min(list.length - 1.0001, Math.max(0, t) * (list.length - 1)), i = p | 0, f = p - i; for (let k = 0; k < 3; k++) out[k] = list[i][k] + (list[i + 1][k] - list[i][k]) * f; };
  const surface = (w = 1, h = 1) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };

  async function picture(name) {
    const bmp = await createImageBitmap(await (await fetch(base + name)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const [, x] = surface(bmp.width, bmp.height); x.drawImage(bmp, 0, 0);
    return { w: bmp.width, h: bmp.height, px: x.getImageData(0, 0, bmp.width, bmp.height).data };
  }
  // the cells a cloud could reach, so the empty sky costs nothing
  function reach(im, rx, ry) {
    const { w, h, px } = im, sum = new Int32Array((w + 2 * rx + 1) * (h + 1)), W = w + 2 * rx + 1, out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0, run = 0; x < W - 1; x++) { run += px[(y * w + mod(x - rx, w)) * 4 + 1] > 2 ? 1 : 0; sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + run; }
    for (let y = 0; y < h; y++) { const a = Math.max(0, y - ry) * W, b = Math.min(h, y + ry + 1) * W; for (let x = 0; x < w; x++) out[y * w + x] = sum[b + x + 2 * rx + 1] - sum[a + x + 2 * rx + 1] - sum[b + x] + sum[a + x] > 0 ? 1 : 0; }
    im.reach = out;
  }
  // every character, bold and white, as large as the cell allows
  function sheet(scale) {
    const gw = Math.ceil(CW * scale), gh = Math.ceil(CH * scale), [c, x] = surface(gw * GLYPHS.length, gh), F = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    x.font = 'bold 100px ' + F; let up = 0, down = 0, left = 0, right = 0;
    for (const g of GLYPHS) { const m = x.measureText(g); up = Math.max(up, m.actualBoundingBoxAscent); down = Math.max(down, m.actualBoundingBoxDescent); left = Math.max(left, m.actualBoundingBoxLeft); right = Math.max(right, m.actualBoundingBoxRight); }
    const k = Math.min((CW - 1.5) / (left + right), (CH - 1.5) / (up + down)), px = 1.25 + (CW - 1.5 - (left + right) * k) / 2 + left * k, py = 1.25 + (CH - 1.5 - (up + down) * k) / 2 + up * k;
    x.font = `bold ${100 * k * scale}px ${F}`; x.fillStyle = '#fff'; GLYPHS.forEach((g, i) => x.fillText(g, i * gw + Math.round(px * scale), Math.round(py * scale)));
    return { c, x, gw, gh };
  }
  // the shape of each character at the six spots, for the edges of the clouds
  function shapes() {
    const { x, c, gw, gh } = sheet(8), d = x.getImageData(0, 0, c.width, gh).data, r = 0.24 * gw;
    const all = GLYPHS.map((_, n) => SPOTS.map(([sx, sy]) => { let s = 0, m = 0; for (let y = Math.floor(sy * gh - r); y <= sy * gh + r; y++) for (let q = Math.floor(sx * gw - r); q <= sx * gw + r; q++) if ((q + 0.5 - sx * gw) ** 2 + (y + 0.5 - sy * gh) ** 2 <= r * r) { m++; if (q >= 0 && q < gw && y >= 0 && y < gh) s += d[(y * c.width + n * gw + q) * 4 + 3] / 255; } return s / m; }));
    const top = SPOTS.map((_, i) => Math.max(...all.map((a) => a[i])) || 1);
    return [...EDGE].map((g) => ({ n: id(g), extra: '~()'.includes(g) ? 0.06 : 0, v: all[id(g)].map((v, i) => v / top[i]) }));
  }
  // soft noise that repeats every 128, four values at a time: the clouds slowly change shape with it
  const NOISE = (() => {
    const out = new Float32Array(128 * 128 * 4), ease = (t) => t * t * t * (t * (6 * t - 15) + 10); let big = 0;
    [[8, 1], [16, 0.5]].forEach(([n, amp]) => { const size = 128 / n, at = (x, y, k) => 2 * hash(x % n, y % n, 900 + n * 10 + k) - 1;
      for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const i = (x / size) | 0, j = (y / size) | 0, u = ease(x / size - i), v = ease(y / size - j);
        for (let k = 0; k < 4; k++) { const a = at(i, j, k), b = at(i + 1, j, k), c = at(i, j + 1, k), d = at(i + 1, j + 1, k); out[(y * 128 + x) * 4 + k] += amp * (a + (b - a) * u + (c - a + (d - c - b + a) * u) * v); } } });
    for (const v of out) big = Math.max(big, Math.abs(v)); return out.map((v) => v / big);
  })();
  const n4 = new Float32Array(4);
  const noise = (x, y) => { x = mod(x, 128); y = mod(y, 128); const i = x | 0, j = y | 0, u = x - i, v = y - j, a = (j * 128 + i) * 4, b = (j * 128 + ((i + 1) & 127)) * 4, c = (((j + 1) & 127) * 128 + i) * 4, d = (((j + 1) & 127) * 128 + ((i + 1) & 127)) * 4;
    for (let k = 0; k < 4; k++) { const p = NOISE[a + k] + (NOISE[b + k] - NOISE[a + k]) * u, q = NOISE[c + k] + (NOISE[d + k] - NOISE[c + k]) * u; n4[k] = p + (q - p) * v; } };
  const warp = (x, y, t, k, seed, out) => { const s = 16 / k; noise(((x + 14 * t) * s) / 240 + seed, ((y - 3 * t) * s) / 120 + 0.7 * seed); const a = 28 * n4[0], b = 12 * n4[1], c = n4[2], d = n4[3];
    noise(((x - 16 * t) * s) / 90 + 61.3 + seed, ((y + 4 * t) * s) / 30 + 17.9 + seed); out[0] = (a + 8 * n4[0]) * k; out[1] = (b + 5 * n4[1]) * k; out[2] = 0.55 * Math.max(-1, Math.min(1, 0.6 * d + 0.7 * n4[2])); out[3] = 35.7 * c; };
  const drift = (t, speed, off) => { let s = t; for (const [a, n, p] of [[0.45, 23, 0], [0.25, 8.7, 1.1]]) { const w = (2 * Math.PI) / n; s += (a / w) * (Math.sin(w * (t - off) + p) - Math.sin(p)); } return s * speed; };

  (async () => {
    const [text, light, darkSky, near, far] = await Promise.all([fetch(base + 'sky.txt').then((r) => r.text()), ...['sky-light', 'sky-dark', 'clouds-near', 'clouds-far'].map((n) => picture(n + '.webp'))]);
    const depth = new Float32Array(COLS * ROWS); text.split('\n').slice(0, ROWS).forEach((l, y) => [...l].slice(0, COLS).forEach((c, x) => { depth[y * COLS + x] = Math.max(0, RAMP.indexOf(c)) / (RAMP.length - 1); }));
    reach(near, 24, 15); reach(far, 17, 12);
    const edges = shapes(), inside = [...INSIDE].map(id), rampId = [...RAMP].map(id);
    const night = matchMedia('(prefers-color-scheme: dark)'), calm = matchMedia('(prefers-reduced-motion: reduce)'), ctx = canvas.getContext('2d');
    const [mask, mx] = surface(), [ink, ix] = surface(), [gaps, gx] = surface(), [tint, tx] = surface(), [tile, lx] = surface();
    let g = null, atlas = null, time = 0, last = 0, raf = 0, seen = true, sparks = [], owed = 0;
    const wn = [0, 0, 0, 0], wf = [0, 0, 0, 0], tc = [0, 0, 0], ic = [0, 0, 0], cov = new Float32Array(6), smp = [0, 0];
    const look = (im, x, y) => { const px = mod(x / 2, im.w) - 0.5, py = Math.min(im.h - 1.001, Math.max(0, y / 2 - 0.5)), i = Math.floor(px), j = py | 0, u = px - i, v = py - j, a = mod(i, im.w), b = (a + 1) % im.w, p = im.px, r = j * im.w, q = r + im.w;
      for (let k = 0; k < 2; k++) smp[k] = (p[(r + a) * 4 + k] * (1 - u) + p[(r + b) * 4 + k] * u) * (1 - v) + (p[(q + a) * 4 + k] * (1 - u) + p[(q + b) * 4 + k] * u) * v; };
    const cover = (e, k) => { const l = e / 255; return step(0.2, 0.7, l + 4 * k * l * (1 - l)); }, shade = (e, k) => Math.max(0, Math.min(255, e + k)) / 255;
    const touches = (im, x, y) => im.reach[Math.min(im.h - 1, Math.max(0, (y / 2) | 0)) * im.w + Math.floor(mod(x / 2, im.w))];

    function size() {
      const b = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 3); if (b.width < 1 || (g && g.w === b.width && g.dpr === dpr)) return;
      const half = Math.floor(b.width / 2 / CW), x0 = b.width / 2 - half * CW, cols = half * 2, rows = Math.ceil(b.height / CH);
      g = { w: b.width, dpr, cols, rows, x0, sky: 1200 - b.width / 2, shown: new Int16Array(cols * rows).fill(-2), pace: new Float32Array(cols * rows * 2) };
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { g.pace[(r * cols + c) * 2] = hash(c, r, 23) * 6.2832; g.pace[(r * cols + c) * 2 + 1] = 0.25 + 0.9 * hash(c, r, 37); }
      for (const c of [canvas, mask, ink, gaps]) { c.width = Math.round(b.width * dpr); c.height = Math.round(b.height * dpr); }
      for (const c of [tint, tile]) { c.width = cols; c.height = rows; }
      ctx.imageSmoothingEnabled = ix.imageSmoothingEnabled = false;
      const line = Math.max(1, Math.round(dpr)); for (let c = 0; c <= cols; c++) gx.fillRect(Math.round((x0 + c * CW) * dpr), 0, line, gaps.height); for (let r = 0; r <= rows; r++) gx.fillRect(0, Math.round(r * CH * dpr), gaps.width, line);
      g.tint = tx.createImageData(cols, rows); g.tile = lx.createImageData(cols, rows); atlas = sheet(dpr); sparks = [];
    }
    // small stars that light up and go out again
    const BIG = [[['.']], [['+']], [['*'], ['-', -1], ['-', 1], ['|', 0, -1], ['|', 0, 1]], [['*'], ['-', -1], ['-', 1], ['.', -2], ['.', 2], ['|', 0, -1], ['|', 0, 1]], [['+'], ['-', -1], ['-', 1], ["'", 0, -1], ['.', 0, 1]], [['+']], [['.']]], SMALL = ['.', '+', '*', '+', '.'].map((c) => [[c]]);
    function twinkle(dt) {
      for (owed += dt; owed >= 0.09; owed -= 0.09) {
        sparks = sparks.filter((s) => ++s.age < s.steps.length);
        const add = (steps) => { for (let i = 0; i < 24; i++) { const c = 2 + Math.floor(Math.random() * (g.cols - 4)), r = 1 + Math.floor(Math.random() * (g.rows - 2)); if (hash(Math.floor((g.x0 + c * CW + g.sky) / CW), r, 101) < 0.03 && !sparks.some((s) => Math.abs(s.c - c) < 6 && Math.abs(s.r - r) < 3)) return sparks.push({ steps, c, r, age: 0, tint: SPARK[Math.floor(Math.random() * 3)] }); } };
        if (sparks.filter((s) => s.steps === BIG).length < 4 && Math.random() < 0.35) add(BIG);
        for (let i = 0; i < 2; i++) if (sparks.filter((s) => s.steps === SMALL).length < 12 && Math.random() < 0.6) add(SMALL);
      }
    }
    function draw(t) {
      const dark = night.matches, sky = (dark ? darkSky : light).px, wash = WASH[dark ? 'dark' : 'light'], { cols, rows, shown, pace } = g, ti = g.tint.data, bg = g.tile.data, dn = drift(t, 18, 0), df = drift(t, 8, 3), lit = new Map();
      if (dark) for (const s of sparks) for (const [ch, dx = 0, dy = 0] of s.steps[s.age]) if (s.c + dx >= 0 && s.c + dx < cols && s.r + dy < rows) lit.set((s.r + dy) * cols + s.c + dx, [id(ch), s.tint]);
      for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
        const x = g.x0 + c * CW + g.sky, y = r * CH, col = Math.floor((x + CW / 2) / CW), at = Math.min(ROWS - 1, r) * COLS + mod(col, COLS), d = depth[at], o = i * 4;
        let R = sky[at * 4], G = sky[at * 4 + 1], B = sky[at * 4 + 2], a = 1, w = wash[0] + (wash[1] - wash[0]) * d, tr = R, tg = G, tb = B, ch = -3;
        const mxp = x + CW / 2, myp = y + CH / 2, hasN = !dark && touches(near, mxp - dn, myp), hasF = !dark && touches(far, mxp - df, myp);
        if (hasN || hasF) {
          if (hasN) warp(mxp - dn, myp, t, 1, 0, wn); if (hasF) warp(mxp - df, myp, t, 0.6, 37.1, wf);
          let sum = 0, low = 1, top = 0, dim = 0, front = 0;
          for (let k = 0; k < 6; k++) { const px = x + SPOTS[k][0] * CW, py = y + SPOTS[k][1] * CH; let n = 0, f = 0, sn = 0, sf = 0;
            if (hasN) { look(near, px - dn + wn[0], py + wn[1]); n = cover(smp[1], wn[2]); sn = shade(smp[0], wn[3]); } if (hasF) { look(far, px - df + wf[0], py + wf[1]); f = cover(smp[1], wf[2]); sf = shade(smp[0], wf[3]); }
            const v = n + f * (1 - n); cov[k] = 0.7 * v; low = Math.min(low, v); top = Math.max(top, v); sum += v; front += n; dim += n * sn + f * (1 - n) * sf; }
          if (top >= 0.14) {
            const e = sum ? dim / sum : 0, mean = sum / 6, isNear = front >= 0.5 * sum, full = mean >= 0.6 && low >= 0.3; blend(TILE, e, tc);
            const m = (full ? step(0.55, 0.9, mean) : 0.8 * step(0.15, 0.9, mean)) * (isNear ? 1 : 0.85), W = m + (1 - m) * w;
            tr = (m * tc[0] + (1 - m) * w * R) / W; tg = (m * tc[1] + (1 - m) * w * G) / W; tb = (m * tc[2] + (1 - m) * w * B) / W; w = W;
            if (full) { const p = e ** 1.35 * (inside.length - 0.5) + (hash(Math.floor((mxp - (isNear ? dn : df)) / CW), r, isNear ? 3 : 5) - 0.5) * 1.5, was = inside.indexOf(shown[i]); ch = was >= 0 && Math.abs(was + 0.5 - p) < 0.8 ? shown[i] : inside[Math.min(inside.length - 1, Math.max(0, Math.floor(p)))]; }
            else { let best = 0, pick = -1, was = Infinity; for (const v of cov) best += v * v; if (shown[i] === -1) was = best; for (const s of edges) { let q = s.extra; for (let k = 0; k < 6; k++) q += (s.v[k] - cov[k]) ** 2; if (s.n === shown[i]) was = q; if (q < best) { best = q; pick = s.n; } } if (was <= best + 0.1) pick = shown[i]; ch = pick < 0 ? (cov[5] < 0.245 ? -3 : -1) : pick; }
            if (ch >= 0) { blend(INK, e, ic); [R, G, B] = ic; }
          }
        }
        if (ch === -3) { // plain sky: the characters breathe a little
          const wave = 0.93 + 0.07 * Math.sin(0.09 * c + 0.3 * t) * Math.sin(0.15 * r - 0.23 * t), p = pace[i * 2], v = pace[i * 2 + 1]; ch = rampId[Math.round(d * (RAMP.length - 1))]; a = (0.95 + 0.05 * Math.sin(t * v + p)) * wave; w *= wave;
          if (dark && hash(Math.floor(x / CW), r, 101) < 0.03) { ch = STARS[(hash(Math.floor(x / CW), r, 103) * STARS.length) | 0]; a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(2.2 * t * v + p)); [R, G, B] = STAR; }
          const s = lit.get(i); if (s) { ch = s[0]; [R, G, B] = s[1]; a = 1; }
        }
        ti[o] = R; ti[o + 1] = G; ti[o + 2] = B; ti[o + 3] = ch < 0 ? 0 : 255 * a; bg[o] = tr; bg[o + 1] = tg; bg[o + 2] = tb; bg[o + 3] = 255 * w;
        if (ch !== shown[i]) { shown[i] = ch; const X = Math.round((g.x0 + c * CW) * g.dpr), Y = Math.round(r * CH * g.dpr), wd = Math.round((g.x0 + (c + 1) * CW) * g.dpr) - X, hg = Math.round((r + 1) * CH * g.dpr) - Y; mx.clearRect(X, Y, wd, hg); if (ch >= 0) mx.drawImage(atlas.c, ch * atlas.gw, 0, wd, hg, X, Y, wd, hg); }
      }
      // the color behind the characters, thin gaps between the cells, then the characters
      const box = [0, 0, cols, rows, g.x0 * g.dpr, 0, cols * CW * g.dpr, rows * CH * g.dpr];
      lx.putImageData(g.tile, 0, 0); ctx.globalCompositeOperation = 'copy'; ctx.drawImage(tile, ...box); ctx.globalCompositeOperation = 'destination-out'; ctx.drawImage(gaps, 0, 0);
      tx.putImageData(g.tint, 0, 0); ix.globalCompositeOperation = 'copy'; ix.drawImage(mask, 0, 0); ix.globalCompositeOperation = 'source-in'; ix.drawImage(tint, ...box); ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(ink, 0, 0);
    }
    const tick = (now) => { raf = requestAnimationFrame(tick); if (now - last < 1000 / FPS - 2) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; time += dt; if (night.matches) twinkle(dt); draw(time); };
    const start = () => { cancelAnimationFrame(raf); if (calm.matches) return draw(time); if (seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    const still = () => { size(); if (g) draw(time); };
    new ResizeObserver(still).observe(canvas); new IntersectionObserver(([e]) => { seen = e.isIntersecting; start(); }).observe(canvas);
    night.addEventListener('change', () => { sparks = []; still(); }); calm.addEventListener('change', start); document.addEventListener('visibilitychange', start);
    still(); canvas.classList.add('ready'); start();
  })().catch(() => {}); // without the pictures the page is simply empty there
})();
