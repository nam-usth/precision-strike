// Per-frame statistics of one blast. node blast.mjs <impactFrame> <ix> <iy> <x0> <y0> <x1> <y1> [frames]
import { decode, ref } from './png.mjs';
const [,, F, IX, IY, X0, Y0, X1, Y1, N = '16'] = process.argv.map((v, i) => i > 1 ? +v : v);
const pre = decode(ref(F - 2)); const w = pre.w;
const px = (im, x, y) => { const o = (y * w + x) * 4; return [im.data[o], im.data[o + 1], im.data[o + 2]]; };
const lum = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;
const sat = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; };
const isWhite = (c) => Math.min(...c) >= 230;
const isHot = (c) => lum(c) >= 200 && c[0] >= 225;                       // white + pale yellow
const isOrange = (c) => c[0] >= 190 && c[1] >= 80 && c[1] <= 185 && c[2] <= 130 && c[0] - c[2] >= 110; // saturated orange
const isDark = (c) => lum(c) < 45;
function mask(im, fn) { const m = []; for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) if (fn(px(im, x, y))) m.push([x, y]); return m; }
function largest(m) { const S = new Set(m.map(([x, y]) => y * w + x)), seen = new Set(); let best = [];
  for (const [x, y] of m) { const k = y * w + x; if (seen.has(k)) continue; const c = [], st = [[x, y]]; seen.add(k);
    while (st.length) { const [a, b] = st.pop(); c.push([a, b]); for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const kk = (b + dy) * w + a + dx; if (S.has(kk) && !seen.has(kk)) { seen.add(kk); st.push([a + dx, b + dy]); } } }
    if (c.length > best.length) best = c; } return best; }
function box(m) { let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1, sx = 0, sy = 0; for (const [x, y] of m) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); sx += x; sy += y; } return m.length ? { x0, y0, x1, y1, W: x1 - x0 + 1, H: y1 - y0 + 1, cx: +(sx / m.length).toFixed(0), cy: +(sy / m.length).toFixed(0) } : null; }
const preDark = mask(pre, isDark).length, preOrange = mask(pre, isOrange).length;
for (let k = -2; k <= N; k++) {
  const f = F + k; if (f < 0 || f > 109) continue; const im = decode(ref(f));
  const wm = mask(im, isWhite), wl = largest(wm), hm = largest(mask(im, isHot)), om = mask(im, isOrange), dm = mask(im, isDark);
  const bw = box(wl), bh = box(hm), bo = box(om);
  // brightest: max of sum over 3x3
  let bl = -1, bx = 0, by = 0; for (let y = Y0 + 1; y < Y1 - 1; y++) for (let x = X0 + 1; x < X1 - 1; x++) { let s = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += lum(px(im, x + dx, y + dy)); if (s > bl) { bl = s; bx = x; by = y; } }
  // row width profile of hot blob (every 6 px)
  const rows = {}; for (const [x, y] of hm) { const r = Math.floor((y - (bh?.y0 ?? 0)) / 6); rows[r] = rows[r] || [1e9, -1]; rows[r][0] = Math.min(rows[r][0], x); rows[r][1] = Math.max(rows[r][1], x); }
  const prof = Object.keys(rows).sort((a, b) => a - b).map((r) => rows[r][1] - rows[r][0] + 1).join(',');
  // ground light: mean delta RGB in rings around impact, excluding hot and orange-blob pixels
  const ringR = [15, 30, 45, 60, 80, 100, 125, 150]; const acc = ringR.map(() => [0, 0, 0, 0]);
  const hotS = new Set(hm.map(([x, y]) => y * w + x));
  for (let y = 0; y < pre.h; y++) for (let x = 0; x < w; x++) { if (hotS.has(y * w + x)) continue; const d = Math.hypot(x - IX, (y - IY) * 1.35); let ri = ringR.findIndex((r) => d < r); if (ri < 0) continue; const a = px(im, x, y), b = px(pre, x, y); for (let c = 0; c < 3; c++) acc[ri][c] += a[c] - b[c]; acc[ri][3]++; }
  const rings = acc.map((a, i) => `${ringR[i]}:${(a[0] / a[3]).toFixed(0)}/${(a[1] / a[3]).toFixed(0)}/${(a[2] / a[3]).toFixed(0)}`).join(' ');
  console.log(`k=${k} (${k * 40}ms) f${f}`);
  console.log(`  white n=${wm.length} largest=${wl.length} ${bw ? `box ${bw.W}x${bw.H} [${bw.x0},${bw.y0}-${bw.x1},${bw.y1}] c=(${bw.cx},${bw.cy})` : ''}`);
  console.log(`  hot   n=${hm.length} ${bh ? `box ${bh.W}x${bh.H} [${bh.x0},${bh.y0}-${bh.x1},${bh.y1}] c=(${bh.cx},${bh.cy}) aspect H/W=${(bh.H / bh.W).toFixed(2)}` : ''}`);
  console.log(`  rowWidths(6px from top) ${prof}`);
  console.log(`  orange n=${om.length} (pre ${preOrange}) ${bo ? `box [${bo.x0},${bo.y0}-${bo.x1},${bo.y1}]` : ''}  dark n=${dm.length} (pre ${preDark})`);
  console.log(`  brightest3x3 at (${bx},${by}) mean lum ${(bl / 9).toFixed(0)}  rel impact (${bx - IX},${by - IY})`);
  console.log(`  ringDeltaRGB(r: dR/dG/dB, y scaled 1.35) ${rings}`);
}
