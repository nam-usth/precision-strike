// Angular scan on ground ellipses (ry = r*0.82) around impact: luminance per 5 deg, then count peaks (bright rays) and dips (dark spikes).
import { decode, ref } from './png.mjs';
const [,, F, IX, IY, ...R] = process.argv.map((v, i) => i > 1 ? +v : v);
const im = decode(ref(F)), w = im.w;
const px = (x, y) => { x = Math.round(x); y = Math.round(y); const o = (y * w + x) * 4; return [im.data[o], im.data[o + 1], im.data[o + 2]]; };
for (const r of R) {
  const vals = [];
  for (let a = 0; a < 360; a += 5) { const t = a * Math.PI / 180; const x = IX + r * Math.cos(t), y = IY + r * 0.82 * Math.sin(t); if (x < 1 || y < 1 || x >= w - 1 || y >= im.h - 1) { vals.push(null); continue; } const c = px(x, y); vals.push(c); }
  const L = vals.map((c) => c ? 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] : null);
  let peaks = 0, dips = 0; const s = [];
  for (let i = 0; i < L.length; i++) { const a = L[(i + L.length - 1) % L.length], b = L[i], c = L[(i + 1) % L.length]; if (a == null || b == null || c == null) continue; if (b > a + 12 && b > c + 12) peaks++; if (b < a - 12 && b < c - 12) dips++; }
  console.log(`f${F} r=${r}: peaks=${peaks} dips=${dips} | ` + vals.map((c, i) => c ? `${i * 5}:${Math.round(L[i])}` : '').filter(Boolean).join(' '));
}
