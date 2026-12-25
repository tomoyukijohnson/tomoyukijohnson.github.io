// Small figures for the help dialog, drawn with the same shapes and classes as
// the slices view (slices.js), so they look cut out of the game.
import { darkRoomColors } from './palette.js?v=202612251406';

const D = 28.35, CR = 6.5, RPAD = 8.5;
const ROOMS = {
  A: { fill: '#FFB2FF', edge: '#9E189E' },
  B: { fill: '#B2FFCC', edge: '#189E45' },
  C: { fill: '#B2E5FF', edge: '#18719E' },
};
// same colors as the game, dark mode included (style.css reads these variables)
const roomStyle = (r) => { const c = ROOMS[r], d = darkRoomColors(c.fill); return `--fill:${c.fill};--edge:${c.edge};--fill-d:${d.fill};--edge-d:${d.edge}`; };

// One straight line of cells. rooms: room id per cell; states: 'w' white, 'b' black, 'u' undecided.
// err: indices drawn with the red error ring. mark: 'ok' | 'ng' drawn at the right end.
function row(rooms, states, { err = [], mark = null } = {}) {
  const n = rooms.length, x0 = 16, y = 18;
  const cx = (k) => x0 + k * D;
  const width = cx(n - 1) + (mark ? 29.5 : 16), height = 36;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" class="slices-svg fig" viewBox="0 0 ${width} ${height}" width="${width * 1.7}" height="${height * 1.7}" aria-hidden="true">`;
  // room rectangles (one per run of equal ids)
  const runs = [];
  rooms.forEach((r, k) => { if (k && rooms[k - 1] === r) runs[runs.length - 1].b = k; else runs.push({ r, a: k, b: k }); });
  for (const { r, a, b } of runs) {
    s += `<rect class="room" x="${cx(a) - RPAD}" y="${y - RPAD}" width="${cx(b) - cx(a) + 2 * RPAD}" height="${2 * RPAD}" rx="5" style="${roomStyle(r)}"/>`;
  }
  for (let k = 0; k + 1 < n; k++) {
    const same = rooms[k] === rooms[k + 1];
    s += `<line class="${same ? 'edge' : 'edge-x'}"${same ? ` style="${roomStyle(rooms[k])}"` : ''} x1="${cx(k)}" y1="${y}" x2="${cx(k + 1)}" y2="${y}"/>`;
  }
  states.forEach((st, k) => {
    const cls = ['cell', st === 'w' ? 'white' : st === 'b' ? 'black' : '', err.includes(k) ? 'err' : ''].join(' ');
    s += `<g class="${cls}"><circle class="disc" cx="${cx(k)}" cy="${y}" r="${CR}"/></g>`;
  });
  for (const { r, a } of runs) {
    const tx = cx(a) - RPAD + 2.2, ty = y - RPAD + 2.2, w = 8.8;
    s += `<g class="tag"><rect x="${tx - w / 2}" y="${ty - 3.8}" width="${w}" height="7.6" rx="1.5" stroke="${ROOMS[r].edge}"/>` +
      `<text x="${tx}" y="${ty + 2.3}" text-anchor="middle" fill="${ROOMS[r].edge}">${r}</text></g>`;
  }
  if (mark) {
    const mx = cx(n - 1) + 19.5; // the same marks as in the other games
    s += mark === 'ok'
      ? `<path class="fig-mark" d="M${mx - 4.1} ${y} l2.8 2.8 l5.5 -6"/>`
      : `<path class="fig-mark ng" d="M${mx - 3.7} ${y - 3.7} l7.4 7.4 M${mx + 3.7} ${y - 3.7} l-7.4 7.4"/>`;
  }
  return s + '</svg>';
}

// A small slices-style board (panels: z across, w down) for the help, with no
// rooms. cells: Map index -> 'b' | 'w' | 'u'. Returns the SVG and a helper
// giving each cell's position, so callers can draw on top.
const W_ = '\u{1D464}', Z_ = '\u{1D467}';
function board4(size, state, extra) {
  const [sx, sy, sz, sw] = size;
  const d = 17, pad = 10, gap = 9, r = 5.6, ML = 22, MT = 18;
  const PW = (sx - 1) * d + 2 * pad, PH = (sy - 1) * d + 2 * pad;
  const pos = (x, y, z, w) => [ML + z * (PW + gap) + pad + x * d, MT + w * (PH + gap) + pad + y * d];
  const width = ML + sz * (PW + gap) - gap + 4, height = MT + sw * (PH + gap) - gap + 4;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" class="slices-svg fig fig-board" viewBox="0 0 ${width} ${height}" width="${width * 1.5}" height="${height * 1.5}" aria-hidden="true">`;
  for (let z = 0; z < sz; z++) s += `<text class="math" x="${ML + z * (PW + gap) + PW / 2}" y="${MT - 6}" text-anchor="middle" font-size="8">${Z_} = ${z + 1}</text>`;
  for (let w = 0; w < sw; w++) {
    const yy = MT + w * (PH + gap) + PH / 2;
    s += `<text class="math" x="${ML - 8}" y="${yy}" text-anchor="middle" font-size="8" transform="rotate(-90 ${ML - 8} ${yy})">${W_} = ${w + 1}</text>`;
  }
  for (let w = 0; w < sw; w++) for (let z = 0; z < sz; z++) {
    s += `<rect class="panel" x="${ML + z * (PW + gap)}" y="${MT + w * (PH + gap)}" width="${PW}" height="${PH}" rx="3"/>`;
  }
  const under = extra.under ? extra.under(pos, r) : '';
  s += under;
  for (let w = 0; w < sw; w++) for (let z = 0; z < sz; z++) for (let y = 0; y < sy; y++) for (let x = 0; x < sx; x++) {
    const st = state([x, y, z, w]);
    const [cx, cy] = pos(x, y, z, w);
    s += `<g class="cell ${st === 'b' ? 'black' : st === 'w' ? 'white' : ''}"><circle class="disc" cx="${cx}" cy="${cy}" r="${r}"/></g>`;
  }
  s += extra.over ? extra.over(pos, r) : '';
  return s + '</svg>';
}
const HL = '#f2b705', OKC = '#1f6feb';
// a gentle arc from p to q (so lines between panels do not run through other cells)
const arc = (p, q, bend, cls, stroke) => {
  const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
  const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1;
  const cx = mx - (dy / L) * bend, cy = my + (dx / L) * bend;
  return `<path class="${cls}" d="M${p[0]} ${p[1]} Q${cx} ${cy} ${q[0]} ${q[1]}" stroke="${stroke}"/>`;
};

export const FIGURES = {
  // A: the 8 cells touching the center cell of a 3x3x3x3 board
  neighbors: () => {
    const C = [1, 1, 1, 1];
    const nbs = [];
    for (let a = 0; a < 4; a++) for (const dlt of [-1, 1]) { const c = [...C]; c[a] += dlt; nbs.push([c, a]); }
    return board4([3, 3, 3, 3], () => 'u', {
      under: (pos, r) => {
        let s = `<circle cx="${pos(...C)[0]}" cy="${pos(...C)[1]}" r="${r + 3.2}" fill="${HL}" opacity="0.9"/>`;
        for (const [c, a] of nbs) {
          const [x, y] = pos(...c);
          s += `<circle cx="${x}" cy="${y}" r="${r + 2.6}" fill="${HL}" opacity="0.45"/>`;
          // cells in another panel: dashed arc from the center cell
          if (a >= 2) s += arc(pos(...C), [x, y], a === 2 ? -10 : 10, 'fig-link-x', HL);
        }
        return s;
      },
      over: (pos, r) => nbs.map(([c]) => { const [x, y] = pos(...c); return `<circle class="fig-ring" cx="${x}" cy="${y}" r="${r + 2.6}"/>`; }).join('') +
        `<circle class="fig-ring" cx="${pos(...C)[0]}" cy="${pos(...C)[1]}" r="${r + 3.2}" stroke-width="1.4"/>`,
    });
  },
  // C: looks cut off in the w = 1 row, but connects through the w = 2 row
  r2ok: () => {
    // black: (1,1,2,1), (2,2,2,1), (2,1,1,1) in 1-indexed x, y, z, w (checked: no two touch, whites connect)
    const black = new Set(['0,0,1,0', '1,1,1,0', '1,0,0,0']); // 0-indexed
    const st = (c) => (black.has(c.join()) ? 'b' : 'w');
    const all = [];
    for (let w = 0; w < 2; w++) for (let z = 0; z < 2; z++) for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) all.push([x, y, z, w]);
    const C = [1, 0, 1, 0]; // top-right of the panel z = 2, w = 1
    return board4([2, 2, 2, 2], st, {
      under: (pos) => {
        let s = '';
        // every pair of touching white cells, joined: the white cells form one network
        for (const p of all) for (let a = 0; a < 4; a++) {
          if (p[a] !== 0) continue;
          const q = [...p]; q[a] = 1;
          if (st(p) !== 'w' || st(q) !== 'w') continue;
          const hot = q.join() === C.join() || p.join() === C.join();
          s += a < 2
            ? `<line class="fig-link" x1="${pos(...p)[0]}" y1="${pos(...p)[1]}" x2="${pos(...q)[0]}" y2="${pos(...q)[1]}" stroke="${hot ? OKC : '#8aa9c4'}"${hot ? ' stroke-width="2.2"' : ''}/>`
            // links to another panel bend outward, around the panel's edge, so they
            // never seem to pass through a black cell: z links over the top / under
            // the bottom row, w links past the left / right column
            : arc(pos(...p), pos(...q), a === 2 ? (p[1] === 0 ? -9 : 9) : (p[0] === 1 ? -11 : 11),
              hot ? 'fig-link hot' : 'fig-link', hot ? OKC : '#8aa9c4');
        }
        return s;
      },
      over: (pos, r) => `<circle class="fig-ring" cx="${pos(...C)[0]}" cy="${pos(...C)[1]}" r="${r + 2.6}" style="stroke: ${OKC}; stroke-width: 1.8"/>`, // inline style: the CSS ring color would win over an attribute
    });
  },

  // R4: a white run A B B C crosses three rooms (wrong); a black cell in B splits it (fine)
  r4: () =>
    `<div class="fig-pair">${row(['A', 'B', 'B', 'C'], ['w', 'w', 'w', 'w'], { err: [0, 1, 2, 3], mark: 'ng' })}` +
    `${row(['A', 'B', 'B', 'C'], ['w', 'b', 'w', 'w'], { mark: 'ok' })}</div>`,
  // R1: two black neighbors (wrong)
  r1: () => `<div class="fig-pair">${row(['A', 'A', 'B'], ['b', 'b', 'w'], { err: [0, 1], mark: 'ng' })}${row(['A', 'A', 'B'], ['b', 'w', 'b'], { mark: 'ok' })}</div>`,
  // the three cell states
  // the cycle a tap goes through, each circle labeled
  states: (lang = 'ja') => {
    const names = lang === 'en' ? ['undecided', 'black', 'white', 'undecided'] : ['未定', '黒', '白', '未定'];
    const step = lang === 'en' ? 58 : 44, x0 = 26, y = 13, cls = ['', 'black', 'white', ''];
    const w = x0 * 2 + step * 3;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" class="slices-svg fig fig-states" viewBox="0 0 ${w} 40" width="${w * 1.6}" height="64" aria-hidden="true">`;
    names.forEach((name, k) => {
      const x = x0 + k * step;
      s += `<g class="cell ${cls[k]}"><circle class="disc" cx="${x}" cy="${y}" r="${CR + 1.5}"/></g>`;
      s += `<text class="fig-label" x="${x}" y="${y + 23}" text-anchor="middle">${name}</text>`;
      if (k < 3) {
        const a = x + CR + 7, b = x + step - CR - 7;
        s += `<path class="fig-arrow" d="M${a} ${y} H${b} m-3.5 -3.5 l3.5 3.5 l-3.5 3.5"/>`;
      }
    });
    return s + '</svg>';
  },
};
