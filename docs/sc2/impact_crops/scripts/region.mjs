// Count pixels by class in a box over a frame range. node region.mjs <f0> <f1> <x0> <y0> <x1> <y1> <impactFrame>
import { decode, ref } from './png.mjs';
const [,, A, B, X0, Y0, X1, Y1, IF] = process.argv.map((v, i) => i > 1 ? +v : v);
for (let f = A; f <= B; f++) {
  const im = decode(ref(f)), w = im.w; let wh = 0, br = 0, dk = 0, n = 0, sr = 0, sg = 0, sb = 0, cols = new Set();
  for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) { const o = (y * w + x) * 4, r = im.data[o], g = im.data[o + 1], b = im.data[o + 2], L = 0.299 * r + 0.587 * g + 0.114 * b; n++; sr += r; sg += g; sb += b;
    if (L > 190 && r - b < 70) { wh++; cols.add(x); } if (L > 170) br++; if (L < 50) dk++; }
  console.log(`f${f} (${(f - IF) * 40}ms) whitish=${wh} cols=${cols.size} bright=${br} dark=${dk} mean=${(sr / n).toFixed(0)}/${(sg / n).toFixed(0)}/${(sb / n).toFixed(0)}`);
}
