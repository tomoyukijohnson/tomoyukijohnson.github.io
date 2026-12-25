// Dark mode room colors. Each room keeps its hue: in light mode a pale fill
// with a dark border, in dark mode a deep fill with a bright border, so the
// rooms sit quietly on the dark page and their borders stay easy to see.
// (Fill: hue at 27% lightness, 35% saturation. Border: 65% / 65%.)

function hue(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return null; // gray: no hue
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

export function hsl(h, s, l) {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return '#' + [0, 8, 4].map((n) => Math.round(f(n) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function darkRoomColors(fill) {
  const h = hue(fill);
  if (h === null) return { fill: '#3A3A3A', edge: '#B0B0B0' };
  return { fill: hsl(h, 0.35, 0.27), edge: hsl(h, 0.65, 0.65) };
}

// The 16 room colors, [fill, border], once around the color wheel. The steps look equally
// large (the hues themselves are not evenly spaced: greens look alike over a wide range).
const ROOM_COLORS = [
  ['#FFB3B3', '#9E1818'], ['#FFCBB3', '#9E4218'], ['#FFE0B3', '#9E6718'], ['#FFF4B3', '#9E8B18'],
  ['#F2FFB3', '#879E18'], ['#C6FFB3', '#3A9E18'], ['#B3FFD4', '#189E52'], ['#B3FFF9', '#189E93'],
  ['#B3F0FF', '#18849E'], ['#B3DFFF', '#18669E'], ['#B3CCFF', '#18449E'], ['#B3B8FF', '#18219E'],
  ['#CDB3FF', '#46189E'], ['#E9B3FF', '#77189E'], ['#FFB3F7', '#9E1890'], ['#FFB3D7', '#9E1858'],
];

// How different two room colors look (0: the same, about 1: a middling pair). Distances in OKLab,
// where equal steps look equal; the closest of light fill, light border, dark fill, dark border counts.
function oklab(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.41222 * r + 0.53633 * g + 0.05145 * b);
  const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b);
  const s = Math.cbrt(0.0883 * r + 0.28172 * g + 0.62998 * b);
  return [0.21045 * l + 0.79362 * m - 0.00407 * s, 1.978 * l - 2.42859 * m + 0.45059 * s, 0.0259 * l + 0.78277 * m - 0.80868 * s];
}
const looks = ROOM_COLORS.map(([fill, edge]) => {
  const dark = darkRoomColors(fill);
  return [fill, edge, dark.fill, dark.edge].map(oklab);
});
const MIDDLING = [0.144, 0.261, 0.108, 0.225]; // the middle distance of each of the four
const difference = (a, b) => Math.min(...MIDDLING.map((m, v) => Math.hypot(...looks[a][v].map((x, i) => x - looks[b][v][i])) / m));

// Give each room { min, max } its fill and edge so that rooms that touch look clearly different.
// Rooms that do not touch count a little too, so a color is used twice only when there are more
// rooms than colors, and then not close by. Changes nothing but the colors, and the same rooms always get the same ones.
export function colorRooms(rooms) {
  const n = rooms.length, K = ROOM_COLORS.length;
  const weight = rooms.map((a) => rooms.map((b) => {
    if (a === b) return 0;
    const gap = a.min.reduce((s, v, k) => s + Math.max(v - b.max[k], b.min[k] - a.max[k], 0), 0);
    return gap === 1 ? 1 : gap === 2 ? 0.1 : 0.05; // 1: they share a side, 2: one cell further
  }));
  const clash = looks.map((_, a) => looks.map((_, b) => 1 / Math.max(difference(a, b), 0.1) ** 3));
  let seed = 1, best = null, least = Infinity;
  for (let t = 0; t < 12; t++) { // a few starts, each improved until no single change or swap helps
    const c = rooms.map(() => (seed = (seed * 48271) % 2147483647) % K);
    const cost = (i, k) => { let v = 0; for (let j = 0; j < n; j++) v += weight[i][j] * clash[k][c[j]]; return v; };
    for (let changed = true; changed;) {
      changed = false;
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < K; k++) if (cost(i, k) < cost(i, c[i]) - 1e-6) { c[i] = k; changed = true; }
        for (let j = 0; j < i; j++) {
          const before = cost(i, c[i]) + cost(j, c[j]);
          [c[i], c[j]] = [c[j], c[i]];
          if (cost(i, c[i]) + cost(j, c[j]) < before - 1e-6) changed = true;
          else [c[i], c[j]] = [c[j], c[i]];
        }
      }
    }
    const total = c.reduce((v, k, i) => v + cost(i, k), 0);
    if (total < least - 1e-6) { least = total; best = c; }
  }
  rooms.forEach((r, i) => { [r.fill, r.edge] = ROOM_COLORS[best[i]]; });
  return rooms;
}
