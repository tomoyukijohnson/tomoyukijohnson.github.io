// Small figures for the help dialog, drawn with the same shapes and classes as
// the slices view (slices.js), so they look cut out of the game.
const D = 28.35, CR = 6.5, RPAD = 8.5;
const ROOMS = {
  A: { fill: '#FFB2FF', edge: '#9E189E' },
  B: { fill: '#B2FFCC', edge: '#189E45' },
  C: { fill: '#B2E5FF', edge: '#18719E' },
};

// One straight line of cells. rooms: room id per cell; states: 'w' white, 'b' black, 'u' undecided.
// err: indices drawn with the red error ring. mark: 'ok' | 'ng' drawn at the right end.
function row(rooms, states, { err = [], mark = null } = {}) {
  const n = rooms.length, x0 = 16, y = 18;
  const cx = (k) => x0 + k * D;
  const width = cx(n - 1) + 16 + (mark ? 30 : 0), height = 36;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" class="slices-svg fig" viewBox="0 0 ${width} ${height}" width="${width * 1.7}" height="${height * 1.7}" aria-hidden="true">`;
  // room rectangles (one per run of equal ids)
  const runs = [];
  rooms.forEach((r, k) => { if (k && rooms[k - 1] === r) runs[runs.length - 1].b = k; else runs.push({ r, a: k, b: k }); });
  for (const { r, a, b } of runs) {
    const c = ROOMS[r];
    s += `<rect class="room" x="${cx(a) - RPAD}" y="${y - RPAD}" width="${cx(b) - cx(a) + 2 * RPAD}" height="${2 * RPAD}" rx="5" fill="${c.fill}" stroke="${c.edge}"/>`;
  }
  for (let k = 0; k + 1 < n; k++) {
    const same = rooms[k] === rooms[k + 1];
    s += `<line class="${same ? 'edge' : 'edge-x'}"${same ? ` stroke="${ROOMS[rooms[k]].edge}"` : ''} x1="${cx(k)}" y1="${y}" x2="${cx(k + 1)}" y2="${y}"/>`;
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
    const mx = cx(n - 1) + 30;
    s += mark === 'ok'
      ? `<path class="fig-mark" d="M${mx - 6} ${y} l4 4 l8 -9"/>`
      : `<path class="fig-mark ng" d="M${mx - 5} ${y - 5} l10 10 M${mx + 5} ${y - 5} l-10 10"/>`;
  }
  return s + '</svg>';
}

export const FIGURES = {
  // R4: a white run A B B C crosses three rooms (wrong); a black cell in B splits it (fine)
  r4: () =>
    `<div class="fig-pair">${row(['A', 'B', 'B', 'C'], ['w', 'w', 'w', 'w'], { err: [0, 1, 2, 3], mark: 'ng' })}` +
    `${row(['A', 'B', 'B', 'C'], ['w', 'b', 'w', 'w'], { mark: 'ok' })}</div>`,
  // R1: two black neighbours (wrong)
  r1: () => `<div class="fig-pair">${row(['A', 'A', 'B'], ['b', 'b', 'w'], { err: [0, 1], mark: 'ng' })}${row(['A', 'A', 'B'], ['b', 'w', 'b'], { mark: 'ok' })}</div>`,
  // the three cell states
  // the cycle a tap goes through, each circle labelled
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
