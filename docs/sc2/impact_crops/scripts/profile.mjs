// Line profiles: node profile.mjs <frames a,b,c> <x0> <y0> <x1> <y1> <step>  (3x3 mean RGB along a line)
import { decode, ref } from './png.mjs';
const [,, FR, X0, Y0, X1, Y1, ST = '5'] = process.argv;
const hex = (c) => c.map((v) => v.toString(16).padStart(2, '0')).join('');
for (const f of FR.split(',').map(Number)) {
  const im = decode(ref(f)), w = im.w;
  const n = Math.max(Math.abs(X1 - X0), Math.abs(Y1 - Y0)) / +ST;
  const out = [];
  for (let i = 0; i <= n; i++) {
    const x = Math.round(+X0 + (X1 - X0) * i / n), y = Math.round(+Y0 + (Y1 - Y0) * i / n);
    const s = [0, 0, 0]; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const o = ((y + dy) * w + x + dx) * 4; s[0] += im.data[o]; s[1] += im.data[o + 1]; s[2] += im.data[o + 2]; }
    out.push(`${X0 === X1 ? y : x}:${s.map((v) => Math.round(v / 9)).join('/')}`);
  }
  console.log(`f${f} ` + out.join(' '));
}
