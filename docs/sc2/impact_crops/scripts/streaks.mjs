// Vertical light streaks: per column x in box, count rows where lum exceeds mean of x±5 by >=22 and exceeds the same pixel 2 frames before by >=25.
// node streaks.mjs <f0> <f1> <x0> <y0> <x1> <y1> <impactFrame>
import { decode, ref } from './png.mjs';
const [,, A, B, X0, Y0, X1, Y1, IF] = process.argv.map((v, i) => i > 1 ? +v : v);
const L = (im, x, y) => { const o = (y * im.w + x) * 4; return 0.299 * im.data[o] + 0.587 * im.data[o + 1] + 0.114 * im.data[o + 2]; };
const base = decode(ref(IF - 2));
for (let f = A; f <= B; f++) {
  const im = decode(ref(f)); const out = [];
  for (let x = X0; x < X1; x++) {
    let n = 0, ymin = 1e9, ymax = -1, s = [0, 0, 0];
    for (let y = Y0; y < Y1; y++) {
      const v = L(im, x, y), side = (L(im, x - 5, y) + L(im, x + 5, y) + L(im, x - 4, y) + L(im, x + 4, y)) / 4;
      if (v - side >= 22 && v - L(base, x, y) >= 25) { n++; ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); const o = (y * im.w + x) * 4; s[0] += im.data[o]; s[1] += im.data[o + 1]; s[2] += im.data[o + 2]; }
    }
    if (n >= 12) out.push(`x${x}:${n}rows y${ymin}-${ymax} rgb${s.map((c) => Math.round(c / n)).join('/')}`);
  }
  console.log(`f${f} (${(f - IF) * 40}ms) ` + (out.join('  ') || '-'));
}
