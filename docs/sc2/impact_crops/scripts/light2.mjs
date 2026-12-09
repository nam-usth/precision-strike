// Ground light on ring r 60-100 (ellipse y*1.35) excluding pixels darker now than lum 70 (soot) and fire pixels.
import { decode, ref } from './png.mjs';
const [,, F, IX, IY, N] = process.argv.map((v, i) => i > 1 ? +v : v);
const pre = decode(ref(F - 2)), w = pre.w;
const L = (d, o) => 0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2];
const out = [];
for (let k = 0; k <= N; k += 2) { const im = decode(ref(F + k)); let s = [0, 0, 0], n = 0;
  for (let y = 0; y < pre.h; y++) for (let x = 0; x < w; x++) { const d = Math.hypot(x - IX, (y - IY) * 1.35); if (d < 60 || d > 100) continue; const o = (y * w + x) * 4; const l = L(im.data, o); if (l < 70 || l > 200) continue; for (let c = 0; c < 3; c++) s[c] += im.data[o + c] - pre.data[o + c]; n++; }
  out.push(`+${k * 40}:${s.map((v) => Math.round(v / n)).join('/')}`); }
console.log(`F${F} ` + out.join(' '));
