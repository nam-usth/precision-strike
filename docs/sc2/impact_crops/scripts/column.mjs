// Fire column extent per frame. node column.mjs <impactFrame> <ix> <iy> <x0> <y0> <x1> <y1> [n]
// fire = lum>=185 && R>=200 (white core + bright orange skin); component grown from the pixel set nearest (ix, iy-20).
import { decode, ref } from './png.mjs';
const [,, F, IX, IY, X0, Y0, X1, Y1, N = 16] = process.argv.map((v, i) => i > 1 ? +v : v);
const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
for (let k = 0; k <= N; k++) {
  const f = F + k; if (f > 109) break; const im = decode(ref(f)), w = im.w, d = im.data;
  const fire = (x, y) => { const o = (y * w + x) * 4; return lum(d[o], d[o + 1], d[o + 2]) >= 185 && d[o] >= 200; };
  // seed: nearest fire pixel to (IX, IY-20)
  let seed = null, bd = 1e9; for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) if (fire(x, y)) { const dd = Math.hypot(x - IX, y - IY + 20); if (dd < bd) { bd = dd; seed = [x, y]; } }
  if (!seed || bd > 30) { console.log(`k=${k} f${f} no fire near seed`); continue; }
  const seen = new Uint8Array(w * im.h), st = [seed], comp = []; seen[seed[1] * w + seed[0]] = 1;
  while (st.length) { const [a, b] = st.pop(); comp.push([a, b]); for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const nx = a + dx, ny = b + dy; if (nx < X0 || ny < Y0 || nx >= X1 || ny >= Y1) continue; const kk = ny * w + nx; if (!seen[kk] && fire(nx, ny)) { seen[kk] = 1; st.push([nx, ny]); } } }
  let top = 1e9, bot = -1; const rows = new Map();
  for (const [x, y] of comp) { top = Math.min(top, y); bot = Math.max(bot, y); const r = rows.get(y) || [1e9, -1, 0, 0, 0]; r[0] = Math.min(r[0], x); r[1] = Math.max(r[1], x); const o = (y * w + x) * 4; if (Math.min(d[o], d[o + 1], d[o + 2]) >= 225) r[2]++; else if (d[o] - d[o + 2] >= 60) r[3]++; r[4]++; rows.set(y, r); }
  // bands of 10 px, measured as height above impact y (screen px)
  const bands = [];
  for (let y0 = top; y0 <= bot; y0 += 10) { let wmax = 0, wh = 0, or = 0, n = 0; for (let y = y0; y < y0 + 10; y++) { const r = rows.get(y); if (!r) continue; wmax = Math.max(wmax, r[1] - r[0] + 1); wh += r[2]; or += r[3]; n += r[4]; } bands.push(`${IY - y0}:${wmax}w ${n ? Math.round(100 * wh / n) : 0}%W ${n ? Math.round(100 * or / n) : 0}%O`); }
  console.log(`k=${k} (${k * 40}ms) f${f} n=${comp.length} top y=${top} (rise ${IY - top}px) bottom y=${bot} (${bot - IY}px below impact)`);
  console.log('   bands [rise above impact: max width, % white, % orange] ' + bands.join(' | '));
}
