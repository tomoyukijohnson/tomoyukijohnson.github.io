// Article-list preview: a 2D version of the fish school from the article.
// Every fish swims at a constant speed and
//   - steers toward the summed direction of its 5 nearest fish:
//       v <- v + (v_near - v) * 0.05, then normalized;
//   - is pushed away from the walls by a force that fades smoothly to 0 at the
//     edge of its detection range, is capped, and is low-pass filtered
//     (the fixes from "Fixing the shaky view").
// Two small additions for a flat tank of only 30 fish: fish keep a little
// distance from each other (separation, the third classic boid rule), and each
// wanders slightly, so the school keeps roaming instead of clumping.
(() => {
  const COUNT = 30, NEAR = 5, ALIGN = 0.05;
  const SPEED = 38;      // px per second
  const RANGE = 44;      // wall detection range, px
  const WALL = 4;        // wall force at the wall itself
  const MAX_TURN = 3.2;  // cap on the wall force
  const SMOOTH = 0.2;    // low-pass filter: share of the new wall force per frame
  const LEN = 9;         // fish length, px
  const SEP = 15;        // fish closer than this push apart, px
  const SEP_K = 2.2;     // strength of that push
  const WANDER = 0.8;    // random turning, rad per second
  const BLUE = '#2563eb';

  function run(canvas) {
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0;
    const fit = () => {
      const r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    new ResizeObserver(fit).observe(canvas);

    const fish = Array.from({ length: COUNT }, () => {
      const a = Math.random() * Math.PI * 2;
      return {
        x: RANGE + Math.random() * Math.max(1, w - 2 * RANGE), y: RANGE + Math.random() * Math.max(1, h - 2 * RANGE),
        vx: Math.cos(a), vy: Math.sin(a), fx: 0, fy: 0, phase: Math.random() * 6.3, turn: 0,
      };
    });

    const step = (dt) => {
      // alignment with the 5 nearest (from the previous frame's velocities)
      const nv = fish.map((f) => {
        const near = fish.filter((g) => g !== f)
          .map((g) => [(g.x - f.x) ** 2 + (g.y - f.y) ** 2, g])
          .sort((a, b) => a[0] - b[0]).slice(0, NEAR);
        let sx = 0, sy = 0, px = 0, py = 0;
        for (const [d2, g] of near) {
          sx += g.vx; sy += g.vy;
          const d = Math.sqrt(d2);
          if (d < SEP && d > 0) { const k = (1 - d / SEP) / d; px += (f.x - g.x) * k; py += (f.y - g.y) * k; }
        }
        const l = Math.hypot(sx, sy) || 1;
        return [sx / l, sy / l, px, py];
      });
      fish.forEach((f, k) => {
        f.vx += (nv[k][0] - f.vx) * ALIGN;
        f.vy += (nv[k][1] - f.vy) * ALIGN;
        f.vx += nv[k][2] * SEP_K * dt; f.vy += nv[k][3] * SEP_K * dt;
        // wander: a slowly drifting turn
        f.turn += (Math.random() - 0.5) * 6 * dt; f.turn = Math.max(-1, Math.min(1, f.turn));
        const ta = f.turn * WANDER * dt, c = Math.cos(ta), sn = Math.sin(ta);
        [f.vx, f.vy] = [f.vx * c - f.vy * sn, f.vx * sn + f.vy * c];
        // walls: smooth push that is 0 at the edge of the range
        const push = (d) => (d < RANGE ? WALL * (1 - Math.max(d, 0) / RANGE) : 0);
        let gx = push(f.x) - push(w - f.x), gy = push(f.y) - push(h - f.y);
        const gl = Math.hypot(gx, gy);
        if (gl > MAX_TURN) { gx *= MAX_TURN / gl; gy *= MAX_TURN / gl; }
        f.fx += (gx - f.fx) * SMOOTH; f.fy += (gy - f.fy) * SMOOTH;
        f.vx += f.fx * dt * 3; f.vy += f.fy * dt * 3;
        const l = Math.hypot(f.vx, f.vy) || 1;
        f.vx /= l; f.vy /= l;
        f.x += f.vx * SPEED * dt; f.y += f.vy * SPEED * dt;
        // never leave the tank (after a resize, for example)
        f.x = Math.min(Math.max(f.x, 2), w - 2); f.y = Math.min(Math.max(f.y, 2), h - 2);
        f.phase += dt * 9;
      });
    };

    // a fish: a diamond body from the nose to the base of the tail, and a tail fin that swings
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = BLUE;
      for (const f of fish) {
        const a = Math.atan2(f.vy, f.vx);
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(a);
        const L = LEN, bw = L * 0.32;
        ctx.beginPath(); // body: nose at +0.6L, tail base at -0.3L
        ctx.moveTo(0.6 * L, 0); ctx.lineTo(0.05 * L, bw); ctx.lineTo(-0.3 * L, 0); ctx.lineTo(0.05 * L, -bw);
        ctx.closePath(); ctx.fill();
        ctx.rotate(Math.sin(f.phase) * 0.35);
        ctx.beginPath(); // tail, hinged at the tail base
        ctx.moveTo(-0.3 * L, 0); ctx.lineTo(-0.62 * L, bw * 0.95); ctx.lineTo(-0.52 * L, 0); ctx.lineTo(-0.62 * L, -bw * 0.95);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    };

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (let i = 0; i < 400; i++) step(1 / 30); // a settled school, drawn once
      draw();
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
