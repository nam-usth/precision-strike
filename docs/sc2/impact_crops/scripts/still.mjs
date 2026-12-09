// Are the small bright dots static? Count bright-dot pixels in f(a) that are also bright in f(b), and shifted versions.
import { decode, ref } from './png.mjs';
const [,, A, B, X0, Y0, X1, Y1] = process.argv.map((v, i) => i > 1 ? +v : v);
const a = decode(ref(A)), b = decode(ref(B)), w = a.w; const L = (d, x, y) => { const o = (y * w + x) * 4; return 0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2]; };
const dots = []; for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) { const v = L(a.data, x, y); let m = 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) m += L(a.data, x + dx, y + dy); m /= 49; if (v > m + 35 && v > 120) dots.push([x, y]); }
for (const [sx, sy] of [[0, 0], [0, -2], [0, -4], [-2, -2], [2, 0]]) { let hit = 0; for (const [x, y] of dots) { const v = L(b.data, x + sx, y + sy); let m = 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) m += L(b.data, x + sx + dx, y + sy + dy); m /= 49; if (v > m + 25) hit++; } console.log(`f${A}->f${B} shift(${sx},${sy}): ${hit}/${dots.length} dot pixels still bright`); }
