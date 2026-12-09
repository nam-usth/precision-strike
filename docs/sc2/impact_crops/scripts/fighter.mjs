// Measure dark fighter blob: largest connected component of lum<T in a box; report extent along PCA axes.
import { decode, ref } from './png.mjs';
const [,, f, x0, y0, x1, y1, T = '75'] = process.argv;
const im = decode(ref(+f)), w = im.w;
const L = (x, y) => { const o = (y * w + x) * 4; return 0.299 * im.data[o] + 0.587 * im.data[o + 1] + 0.114 * im.data[o + 2]; };
const seen = new Set(); let best = [];
for (let y = +y0; y < +y1; y++) for (let x = +x0; x < +x1; x++) {
  const k = y * w + x; if (seen.has(k) || L(x, y) >= +T) continue;
  const comp = [], st = [[x, y]]; seen.add(k);
  while (st.length) { const [a, b] = st.pop(); comp.push([a, b]);
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]) { const nx = a + dx, ny = b + dy; if (nx < +x0 || ny < +y0 || nx >= +x1 || ny >= +y1) continue; const kk = ny * w + nx; if (!seen.has(kk) && L(nx, ny) < +T) { seen.add(kk); st.push([nx, ny]); } } }
  if (comp.length > best.length) best = comp;
}
let mx = 0, my = 0; for (const [a, b] of best) { mx += a; my += b; } mx /= best.length; my /= best.length;
let sxx = 0, syy = 0, sxy = 0; for (const [a, b] of best) { sxx += (a - mx) ** 2; syy += (b - my) ** 2; sxy += (a - mx) * (b - my); }
const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(th), uy = Math.sin(th);
let pmin = 1e9, pmax = -1e9, qmin = 1e9, qmax = -1e9, bx0 = 1e9, bx1 = -1, by0 = 1e9, by1 = -1;
for (const [a, b] of best) { const p = (a - mx) * ux + (b - my) * uy, q = -(a - mx) * uy + (b - my) * ux; pmin = Math.min(pmin, p); pmax = Math.max(pmax, p); qmin = Math.min(qmin, q); qmax = Math.max(qmax, q); bx0 = Math.min(bx0, a); bx1 = Math.max(bx1, a); by0 = Math.min(by0, b); by1 = Math.max(by1, b); }
// max pairwise distance (diameter)
let dmax = 0, pa, pb; for (let i = 0; i < best.length; i += 1) for (let j = i + 1; j < best.length; j += 1) { const d = Math.hypot(best[i][0] - best[j][0], best[i][1] - best[j][1]); if (d > dmax) { dmax = d; pa = best[i]; pb = best[j]; } }
console.log(JSON.stringify({ f: +f, px: best.length, centroid: [mx.toFixed(1), my.toFixed(1)], bbox: [bx0, by0, bx1, by1], axisDeg: (th * 180 / Math.PI).toFixed(1), major: (pmax - pmin + 1).toFixed(1), minor: (qmax - qmin + 1).toFixed(1), diameter: dmax.toFixed(1), from: pa, to: pb }));
