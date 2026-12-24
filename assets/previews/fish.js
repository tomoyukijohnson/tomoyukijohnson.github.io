// Home page preview for the fish article: a small koi pond.
// 40 koi in 6 small schools. Within its school a koi matches the heading of its 5 nearest
// schoolmates (the article's rule) and drifts toward them (cohesion); it keeps a little
// distance from every koi (separation),
// steer smoothly away from the walls, look ahead and turn before two rocks, and leave a short fading trail.
// Lotus pads float on top, so the koi swim under them.
(() => {
  const COUNT = 40, NEAR = 5;
  const LEN = 30;                 // koi length in px
  const SPEED = 46;               // px per second
  const ALIGN = 0.05;             // share of the way to the neighbors' heading, per frame
  const COH_R = 160, COH_K = 0.7; // cohesion radius and strength (toward koi of the same school)
  // this preview's own addition: the koi swim in 6 small schools. Each koi follows only its
  // own school (heading and cohesion) and just keeps its distance from the others
  const SCHOOLS = 6, APART = 60, APART_K = 1.8; // koi of other schools: keep this far apart
  const SEP = 36, SEP_K = 3.6;    // separation distance and strength
  const RANGE = 50, WALL = 4, MAX_TURN = 3.2, SMOOTH = 0.2;
  const WANDER = 0.7;
  const LOOK = 70, ROCK_TURN = 5; // how far ahead a koi watches for rocks (px), and its fastest turn away (rad/s)
  const TRAIL_N = 36, TRAIL_N_SMALL = 16, TRAIL_DT = 0.07; // trail samples (fewer in a narrow pond, like on a phone) and seconds between samples

  const KOI = [ // [body, patch, spots]
    ['#fbf7f0', '#e2492b', null],      // kohaku: white with red
    ['#f08a24', null, null],           // orange
    ['#fbf7f0', '#e2492b', '#2a2a2a'], // sanke: white, red and black
    ['#e2492b', null, null],           // red
  ];

  // a fixed pseudo-random sequence, so the rocks have the same shape every visit
  const rand = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  function run(canvas) {
    const ctx = canvas.getContext('2d');
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const theme = () => dark.matches
      ? { trail: 'rgba(200, 235, 225, ALPHA)', rock: '#4b4d48', rockEdge: '#33352f', pad: '#3f6b3a', padEdge: '#2c4d29', vein: '#55864e', petal: '#d98aa6', heart: '#e8c24a', outline: 'rgba(0, 0, 0, 0.35)' }
      : { trail: 'rgba(40, 95, 85, ALPHA)', rock: '#b9b3a8', rockEdge: '#958e82', pad: '#7fb069', padEdge: '#5f8f4e', vein: '#9cc788', petal: '#f4a6c0', heart: '#f7d35c', outline: 'rgba(0, 0, 0, 0.18)' };

    let w = 0, h = 0, rocks = [], pads = [];
    const layout = () => {
      // rocks the koi avoid, and lotus pads on top (positions as shares of the pond)
      const R = Math.min(h, 256) / 256;
      rocks = [[0.3, 0.6, 24], [0.7, 0.36, 19]].map(([fx, fy, r], k) => {
        const rnd = rand(17 + k * 31);
        const shape = Array.from({ length: 9 }, () => 0.82 + rnd() * 0.3);
        return { x: fx * w, y: fy * h, r: r * R, shape, out: r * R * Math.max(...shape) }; // out: the rock's widest reach
      });
      pads = [[0.1, 0.22, 26, 0.6, true], [0.47, 0.13, 19, 2.4, false], [0.56, 0.84, 30, 4.1, false], [0.9, 0.72, 24, 1.2, true], [0.83, 0.12, 17, 5.3, false]]
        .map(([fx, fy, r, a, flower]) => ({ x: fx * w, y: fy * h, r: r * R, a, flower }));
    };
    const fit = () => {
      const dpr = window.devicePixelRatio || 1;
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      layout();
    };
    fit();
    new ResizeObserver(fit).observe(canvas);

    const inRock = (x, y) => rocks.some((r) => Math.hypot(x - r.x, y - r.y) < r.out + LEN);
    const homes = Array.from({ length: SCHOOLS }, (_, k) => ({
      x: w * (k % 3 + 0.5) / 3, y: h * ((k / 3 | 0) + 0.5) / 2, a: Math.random() * Math.PI * 2,
    }));
    const fish = Array.from({ length: COUNT }, (_, i) => {
      // a school starts together, heading roughly the same way
      const sc = i % SCHOOLS, home = homes[sc];
      let x, y, tries = 0;
      do { x = home.x + (Math.random() - 0.5) * 70; y = home.y + (Math.random() - 0.5) * 50; } while (inRock(x, y) && ++tries < 50);
      x = Math.min(Math.max(x, 8), w - 8); y = Math.min(Math.max(y, 8), h - 8);
      const a = home.a + (Math.random() - 0.5) * 0.8;
      return {
        x, y, vx: Math.cos(a), vy: Math.sin(a), fx: 0, fy: 0, turn: 0, school: sc,
        phase: Math.random() * 6.3, look: KOI[Math.floor(i / SCHOOLS) % KOI.length], seed: Math.random(),
        trail: [], tt: 0,
      };
    });

    canvas.koi = fish; // for checking the schools in tests
    const step = (dt) => {
      const nv = fish.map((f) => {
        const near = fish.filter((g) => g !== f)
          .map((g) => [(g.x - f.x) ** 2 + (g.y - f.y) ** 2, g])
          .sort((a, b) => a[0] - b[0]);
        let ax = 0, ay = 0, px = 0, py = 0, cx = 0, cy = 0, cn = 0;
        let mates = 0;
        near.forEach(([d2, g]) => {
          const d = Math.sqrt(d2);
          if (d < SEP && d > 0) { const s = (1 - d / SEP) / d; px += (f.x - g.x) * s; py += (f.y - g.y) * s; }
          if (g.school !== f.school) {
            if (d < APART && d > 0) { const s = (1 - d / APART) / d * APART_K / SEP_K; px += (f.x - g.x) * s; py += (f.y - g.y) * s; }
            return;
          }
          if (mates++ < NEAR) { ax += g.vx; ay += g.vy; } // the 5 nearest of its own school
          if (d < COH_R) { cx += g.x; cy += g.y; cn++; }
        });
        const al = Math.hypot(ax, ay) || 1;
        let hx = 0, hy = 0;
        if (cn) { hx = cx / cn - f.x; hy = cy / cn - f.y; const l = Math.hypot(hx, hy) || 1; hx /= l; hy /= l; }
        return [ax / al, ay / al, px, py, hx, hy];
      });
      fish.forEach((f, k) => {
        const [ax, ay, px, py, hx, hy] = nv[k];
        f.vx += (ax - f.vx) * ALIGN; f.vy += (ay - f.vy) * ALIGN;
        f.vx += (px * SEP_K + hx * COH_K) * dt; f.vy += (py * SEP_K + hy * COH_K) * dt;
        f.turn += (Math.random() - 0.5) * 6 * dt; f.turn = Math.max(-1, Math.min(1, f.turn));
        const ta = f.turn * WANDER * dt, c = Math.cos(ta), sn = Math.sin(ta);
        [f.vx, f.vy] = [f.vx * c - f.vy * sn, f.vx * sn + f.vy * c];
        // rocks: look ahead along the heading; if the path would hit a rock, turn away from it,
        // harder the closer it is (applied straight to the heading, so it wins over the school)
        for (const r of rocks) {
          const dx = r.x - f.x, dy = r.y - f.y;
          const ahead = dx * f.vx + dy * f.vy;              // how far ahead the rock's center is
          const across = f.vx * dy - f.vy * dx;             // how far to the side (+ = left)
          const clear = r.out + LEN * 0.45;                 // the path must pass this far from the center
          if (ahead > -LEN * 0.3 && ahead < LOOK + clear && Math.abs(across) < clear) {
            const urgency = 1 - Math.max(ahead - clear * 0.5, 0) / LOOK;
            const ra = -(Math.sign(across) || 1) * ROCK_TURN * urgency * dt;
            const rc = Math.cos(ra), rs = Math.sin(ra);
            [f.vx, f.vy] = [f.vx * rc - f.vy * rs, f.vx * rs + f.vy * rc];
          }
        }
        // walls: a smooth push that is 0 at the edge of the range
        const push = (d) => (d < RANGE ? WALL * (1 - Math.max(d, 0) / RANGE) : 0);
        let gx = push(f.x) - push(w - f.x), gy = push(f.y) - push(h - f.y);
        const gl = Math.hypot(gx, gy);
        if (gl > MAX_TURN) { gx *= MAX_TURN / gl; gy *= MAX_TURN / gl; }
        f.fx += (gx - f.fx) * SMOOTH; f.fy += (gy - f.fy) * SMOOTH;
        f.vx += f.fx * dt * 3; f.vy += f.fy * dt * 3;
        const l = Math.hypot(f.vx, f.vy) || 1;
        f.vx /= l; f.vy /= l;
        f.x += f.vx * SPEED * dt; f.y += f.vy * SPEED * dt;
        f.x = Math.min(Math.max(f.x, 2), w - 2); f.y = Math.min(Math.max(f.y, 2), h - 2);
        for (const r of rocks) { // never overlapping a rock
          const dx = f.x - r.x, dy = f.y - r.y, d = Math.hypot(dx, dy) || 1, min = r.out + LEN * 0.2;
          if (d < min) { f.x = r.x + (dx / d) * min; f.y = r.y + (dy / d) * min; }
        }
        f.phase += dt * 7;
        f.tt += dt;
        if (f.tt >= TRAIL_DT) {
          f.tt = 0;
          f.trail.push(f.x - f.vx * LEN * 0.45, f.y - f.vy * LEN * 0.45); // from the tail
          const keep = (w < 600 ? TRAIL_N_SMALL : TRAIL_N) * 2;
          if (f.trail.length > keep) f.trail.splice(0, f.trail.length - keep);
        }
      });
    };

    const blob = (x, y, r, shape) => {
      ctx.beginPath();
      const n = shape.length;
      const pt = (i) => { const a = (i / n) * Math.PI * 2, q = r * shape[i % n]; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; };
      for (let i = 0; i <= n; i++) { // smooth closed curve through midpoints
        const [x1, y1] = pt(i), [x2, y2] = pt(i + 1), mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        if (i === 0) ctx.moveTo(mx, my); else ctx.quadraticCurveTo(x1, y1, mx, my);
      }
      ctx.closePath();
    };

    const koi = (f, th) => {
      const L = LEN, bw = L * 0.17;
      const [body, patch, spots] = f.look;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(Math.atan2(f.vy, f.vx));
      const wag = Math.sin(f.phase);
      ctx.fillStyle = body;
      // pectoral fins
      ctx.globalAlpha = 0.85;
      for (const s of [1, -1]) {
        ctx.beginPath(); ctx.ellipse(0.12 * L, s * bw * 1.05, L * 0.1, L * 0.045, s * (0.7 + wag * 0.15), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // tail fin, hinged at the tail base
      ctx.save();
      ctx.translate(-0.36 * L, 0); ctx.rotate(wag * 0.4);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.quadraticCurveTo(-0.12 * L, bw * 0.4, -0.24 * L, bw * 1.1);
      ctx.quadraticCurveTo(-0.17 * L, 0, -0.24 * L, -bw * 1.1); ctx.quadraticCurveTo(-0.12 * L, -bw * 0.4, 0, 0);
      ctx.fill(); ctx.restore();
      // body: a teardrop from the nose (+0.5L) to the tail base (-0.38L), bending a little with the tail
      const bend = wag * bw * 0.35;
      ctx.beginPath();
      ctx.moveTo(0.5 * L, 0);
      ctx.bezierCurveTo(0.45 * L, bw * 1.1, 0.05 * L, bw * 1.15, -0.38 * L, bend + bw * 0.22);
      ctx.lineTo(-0.38 * L, bend - bw * 0.22);
      ctx.bezierCurveTo(0.05 * L, -bw * 1.15, 0.45 * L, -bw * 1.1, 0.5 * L, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = th.outline; ctx.lineWidth = 0.6; ctx.stroke();
      if (patch || spots) {
        ctx.save(); ctx.clip();
        const s = f.seed;
        if (patch) {
          ctx.fillStyle = patch;
          ctx.beginPath(); ctx.ellipse(0.28 * L, (s - 0.5) * bw, L * 0.17, bw * 0.9, 0, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(-0.08 * L, (0.5 - s) * bw * 0.8, L * 0.14, bw * 0.8, 0, 0, Math.PI * 2); ctx.fill();
        }
        if (spots) {
          ctx.fillStyle = spots;
          ctx.beginPath(); ctx.arc(0.08 * L, bw * 0.45, bw * 0.3, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(-0.22 * L, -bw * 0.3, bw * 0.25, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    };

    const pad = (p, th) => {
      // a round leaf with a notch cut toward the center
      const notch = 0.32;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.arc(p.x, p.y, p.r, p.a + notch / 2, p.a + Math.PI * 2 - notch / 2);
      ctx.closePath();
      ctx.fillStyle = th.pad; ctx.fill();
      ctx.strokeStyle = th.padEdge; ctx.lineWidth = 1; ctx.stroke();
      ctx.strokeStyle = th.vein; ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let i = 1; i < 6; i++) {
        const a = p.a + notch / 2 + (i / 6) * (Math.PI * 2 - notch);
        ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + Math.cos(a) * p.r * 0.75, p.y + Math.sin(a) * p.r * 0.75);
      }
      ctx.stroke();
      if (p.flower) {
        const fx = p.x - Math.cos(p.a) * p.r * 0.2, fy = p.y - Math.sin(p.a) * p.r * 0.2, s = p.r * 0.42;
        ctx.fillStyle = th.petal;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + 0.2;
          ctx.beginPath(); ctx.ellipse(fx + Math.cos(a) * s * 0.55, fy + Math.sin(a) * s * 0.55, s * 0.55, s * 0.24, a, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = th.heart;
        ctx.beginPath(); ctx.arc(fx, fy, s * 0.28, 0, Math.PI * 2); ctx.fill();
      }
    };

    const draw = () => {
      if (window.ASCII) { window.ASCII.pond(ctx, { w, h, fish, rocks, pads, LEN }); return; } // the /ascii/ page
      const th = theme();
      ctx.clearRect(0, 0, w, h);
      // trails: older parts fainter, drawn in 4 shades
      ctx.lineWidth = 1.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let b = 0; b < 4; b++) {
        ctx.strokeStyle = th.trail.replace('ALPHA', ((b + 1) * 0.07).toFixed(2));
        ctx.beginPath();
        for (const f of fish) {
          const t = f.trail, n = t.length / 2;
          const i0 = Math.floor((b * n) / 4), i1 = Math.min(n - 1, Math.floor(((b + 1) * n) / 4));
          if (i1 <= i0) continue;
          ctx.moveTo(t[i0 * 2], t[i0 * 2 + 1]);
          for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(t[i * 2], t[i * 2 + 1]);
          if (b === 3) ctx.lineTo(f.x - f.vx * LEN * 0.45, f.y - f.vy * LEN * 0.45);
        }
        ctx.stroke();
      }
      for (const r of rocks) {
        blob(r.x, r.y, r.r, r.shape);
        ctx.fillStyle = th.rock; ctx.fill();
        ctx.strokeStyle = th.rockEdge; ctx.lineWidth = 1.2; ctx.stroke();
      }
      for (const f of fish) koi(f, th);
      for (const p of pads) pad(p, th);
    };

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (let i = 0; i < 400; i++) step(1 / 30); // a settled school, drawn once
      draw();
      dark.addEventListener('change', draw);
      return;
    }
    let raf = 0, prev = 0, visible = false;
    const frame = (t) => {
      raf = 0;
      if (!visible) return;
      const dt = Math.min((t - (prev || t)) / 1000, 1 / 20);
      prev = t;
      step(dt); draw();
      raf = requestAnimationFrame(frame);
    };
    // only animate while the card is on screen
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) { prev = 0; raf = requestAnimationFrame(frame); }
    }).observe(canvas);
  }

  for (const el of document.querySelectorAll('[data-preview="fish"]')) {
    const c = document.createElement('canvas');
    c.setAttribute('aria-hidden', 'true');
    el.appendChild(c);
    run(c);
  }
})();
