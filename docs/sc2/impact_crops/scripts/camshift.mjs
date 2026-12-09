// Frame-to-frame camera translation by brute-force search (robust L1 on luminance).
import { decode, ref } from './png.mjs';
const N = 110, R = 14;
const lum = (im) => { const L = new Float32Array(im.w * im.h); for (let i = 0; i < L.length; i++) L[i] = 0.299 * im.data[i * 4] + 0.587 * im.data[i * 4 + 1] + 0.114 * im.data[i * 4 + 2]; return L; };
let prev = null, w = 0, h = 0, cx = 0, cy = 0;
const rows = [];
for (let f = 0; f < N; f++) {
  const im = decode(ref(f)); w = im.w; h = im.h; const L = lum(im);
  if (prev) {
    let best = 1e18, bx = 0, by = 0, s0 = 0;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      let s = 0, n = 0;
      for (let y = 20; y < h - 20; y += 2) for (let x = 20; x < w - 20; x += 2) {
        const d = Math.abs(L[y * w + x] - prev[(y + dy) * w + (x + dx)]); s += Math.min(d, 30); n++;
      }
      s /= n; if (dx === 0 && dy === 0) s0 = s;
      if (s < best) { best = s; bx = dx; by = dy; }
    }
    cx += bx; cy += by;
    rows.push(`f${f}: shift(prev->cur content moved) dx=${-bx} dy=${-by}  err=${best.toFixed(2)} err0=${s0.toFixed(2)}  cum=(${-cx},${-cy})`);
  }
  prev = L;
}
console.log(rows.join('\n'));
