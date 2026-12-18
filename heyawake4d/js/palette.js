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

function hsl(h, s, l) {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return '#' + [0, 8, 4].map((n) => Math.round(f(n) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function darkRoomColors(fill) {
  const h = hue(fill);
  if (h === null) return { fill: '#3A3A3A', edge: '#B0B0B0' };
  return { fill: hsl(h, 0.35, 0.27), edge: hsl(h, 0.65, 0.65) };
}
