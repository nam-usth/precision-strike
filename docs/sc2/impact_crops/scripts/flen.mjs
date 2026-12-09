// Extent of the dark fighter silhouette along / across a given screen direction.
import { decode, ref } from './png.mjs';
const [,, f, x0, y0, x1, y1, dx, dy, T = '80'] = process.argv;
const im = decode(ref(+f)), w = im.w; const L = (x, y) => { const o = (y * w + x) * 4; return 0.299 * im.data[o] + 0.587 * im.data[o + 1] + 0.114 * im.data[o + 2]; };
const seen = new Set(); let best = [];
for (let y = +y0; y < +y1; y++) for (let x = +x0; x < +x1; x++) { const k = y * w + x; if (seen.has(k) || L(x, y) >= +T) continue; const c = [], st = [[x, y]]; seen.add(k);
  while (st.length) { const [a, b] = st.pop(); c.push([a, b]); for (const [p, q] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]) { const nx = a + p, ny = b + q; if (nx < +x0 || ny < +y0 || nx >= +x1 || ny >= +y1) continue; const kk = ny * w + nx; if (!seen.has(kk) && L(nx, ny) < +T) { seen.add(kk); st.push([nx, ny]); } } }
  if (c.length > best.length) best = c; }
const n = Math.hypot(+dx, +dy), ux = dx / n, uy = dy / n; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
for (const [x, y] of best) { const a = x * ux + y * uy, b = -x * uy + y * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
console.log(`f${f} px=${best.length} along-flight=${(a1 - a0 + 1).toFixed(0)} across=${(b1 - b0 + 1).toFixed(0)}`);
