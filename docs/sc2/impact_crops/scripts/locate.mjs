// For each frame, where are NEW white-hot pixels (min(R,G,B)>=230 now, lum < 200 in previous frame)?
import { decode, ref } from './png.mjs';
const from = +(process.argv[2] ?? 1), to = +(process.argv[3] ?? 109);
let prev = decode(ref(from - 1));
for (let f = from; f <= to; f++) {
  const im = decode(ref(f)), w = im.w, h = im.h;
  let n = 0, sx = 0, sy = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1, nw = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4, r = im.data[o], g = im.data[o + 1], b = im.data[o + 2];
    const white = Math.min(r, g, b) >= 230; if (white) nw++;
    const pl = 0.299 * prev.data[o] + 0.587 * prev.data[o + 1] + 0.114 * prev.data[o + 2];
    if (white && pl < 200) { n++; sx += x; sy += y; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  console.log(`f${f}: white=${nw} newWhite=${n}` + (n > 30 ? ` centroid=(${(sx / n).toFixed(0)},${(sy / n).toFixed(0)}) bbox=[${x0},${y0}-${x1},${y1}]` : ''));
  prev = im;
}
