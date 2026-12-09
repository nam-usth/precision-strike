// Column metrics (SPEC.md Appendix A): the same algorithm on the SC2 GIF (525x329) and on our captures
// (any size, sampled at GIF resolution: the mean of each 2x2 block for a 1050-wide frame), printed side by side.
//
// Usage:
//   node tools/harness/measure.mjs --ours <dir> --prefix <p> --ref <16|36|54|67|95> [--times 0,40,80,...]
//        [--refdir tools/harness/ref] [--base <ms>|base] [--glowbase <ms>] [--shafts drop|keep] [--gate]
//        [--maskdir <dir>]
// - <p>_meta.json (written by capture.mjs) gives impactPx: aim k of the --strike k capture, in GIF px at the
//   capture camera.
// - Our baseline (judged round 1: a reticle-free scene before the click by default):
//     1. --base <ms>: the frame labelled <ms>; --base base: <p>_base.png;
//     2. otherwise the latest labelled frame before the click (meta frame tick <= 0; for strike 1, ms <= -1517);
//     3. otherwise <p>_base.png, which capture.mjs writes for every run (the scene just before the click, drawn with
//        dt 0, so it shifts no clock; byte-identical to a labelled pre-click frame);
//     4. otherwise (older captures) the earliest negative frame, with a warning: after the click it shows the five
//        reticles and may show a fighter. The fire mask then breaks where the frame's fire crosses a reticle arc
//        that the baseline has and the frame no longer has (the ring at the impact goes when the bomb lands), and
//        glow, core and smoke compare against a reticle-lit ground.
//   The GIF's baseline is frame ref - 3 (it shows the GIF's own reticle fill; the GIF has no earlier frame).
// - glow (the lit ground ring) is the exception: the 7.3 / 10.10 ring rows are "within +-15 of the GIF", and the
//   GIF's ring is read against its f(ref - 3), with its reticles and its fighter in it. So glow is read against our
//   latest labelled frame after the click and before the impact (sheet M1: -280, with the reticles and F1), as
//   before; --glowbase <ms> picks another; with neither such a frame nor --base, it uses our baseline and says so
//   (the other strikes' red rings then add to dR and take from dG / dB: M1 +200 (46, -8, -34) against (42, 7, -20)).
//   An explicit --base <ms> sets both baselines unless --glowbase is given (--base -280 --shafts keep reproduces
//   the numbers of every earlier step).
// - The GIF frame for ms is ref + round(ms / 40) (as compare.ps1); --times defaults to every ms >= 0 in the meta.
// - --shafts drop (default; judged round 1): light shafts (GLOW streaks) are taken out of the fire mask before the
//   component is grown, on the GIF and on ours alike: every horizontal run of mask px at most SHAFT_W (6) GIF px
//   wide is thin; thin runs that touch from row to row (x ranges overlapping or adjacent) form a strand; a strand at
//   least SHAFT_H (40) rows tall and steep (height >= 2 x its x extent) is removed. The column's own rows are wide
//   runs, so a shaft that crosses the column is cut there and each part is judged alone. The steepness test keeps
//   the GIF's diagonal ground glints (f16-f19: 40-42 rows over a 40 px x extent). --shafts keep: the old mask.
// - --gate: checks the rows of ABILITY_SPEC 10.10 (C1-C7 with OD1-OD2 of section 13) for --ref 16 (sheet M1:
//   --strike 1 --solo 1), plus the rows the round-1 judges added (litLo at +960 / +1200, the lower smokeRB bound at
//   +2000; for --ref 67, litRun at +1120: --strike 4 --solo 4). Prints PASS / FAIL / MISSING per row and exits 1
//   unless every row passes; a row whose frame is not in the capture is MISSING (a failure). The rows need the
//   frames 0, 120, 200, 360, 480, 720, 960, 1200, 1280, 1760, 2000, 2880, 3700 (sheet M1 plus 960 and 1200); OD2
//   and C4 read every captured frame from +0 to +1200, OD2 only where the GIF's top is >= 50 (see GATES). Not measured here:
//   the cap luminance SD and the ball grain of 7.3, and the SPEC 3.1 bars other than the tops.
// - --maskdir <dir>: writes <p>_mask_t<ms>.png and gif_mask_f<n>.png (525 x 329): the grown component (white px
//   white, the rest orange), other fire px dark red, removed shaft px blue, the lit axis rows green at the left.
// Writes <dir>/<p>_measure.json.
//
// Outputs per frame (GIF px): top (px above the impact of the first row with a run >= 8 px), bot (the same from
// below), baseW (widest run within +-10 rows of the impact), capW (widest run 50-80 px above), white (white px in
// the component), orange (component px with R >= 170 and R - B >= 60), comp (component size), glow (mean dRGB
// against the baseline on the ellipse ring 45-60 px, y divided by 0.86, white px skipped), shaftPx (fire px removed
// as shafts).
// Darkness outputs (ABILITY_SPEC 8.6, 10.10), luminance L = 0.299 R + 0.587 G + 0.114 B at GIF resolution:
// darkFrac (in each row of the fire component, every px from its leftmost to its rightmost component px is
// counted; the share of those with L < 80, pooled over the rows; null without a component), core (mean L over the
// disc r 8 px at the impact / the same on the baseline: soot) and smoke (mean L over x +-20, y -110..-60 px from
// the impact / the same on the baseline: dead smoke). Ratios of 1 mean no darkening; px outside the frame are
// skipped. Reference implementation: the design run's rev2/dark.mjs, whose values these reproduce.
// Dead-smoke hue (10.10 C7): smokeRB = mean R - B of the darkest quarter (by L) of the smoke box's px, in the frame
// as composited over the ground (not the sprite's own colour; the GIF's dense black smoke reads 13 at +2000 by it).
// Axis lit profile (judged round 1: does the column die from the bottom up, as the GIF's does?), from the frame
// alone at full resolution: for each row d = -10..170 GIF px above the impact (the exact impact point, not
// rounded), the mean colour of the px within x +-10 GIF px of the impact; a row is lit when R >= 170 and L >= 130.
// litLo / litHi: the lowest / highest lit row (null: none lit), litRun: the longest run of consecutive lit rows
// (the bright body), litRows: the number of lit rows. A bright ground can pass the test by itself (the GIF's sand
// above S1 from 121 px, around S4 nearly everywhere), so litHi and litRows also count the ground.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decode, encode } from './png.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// GIF strikes: impact frame -> screen point (GIF px), SPEC 0.4
export const STRIKES = { 16: [193, 170], 36: [237, 240], 54: [293, 170], 67: [324, 237], 95: [282, 85] };
const SHAFT_W = 6, SHAFT_H = 40;

// Metrics of one frame against its baseline; ix, iy: the impact in GIF px.
// opts: { shafts: 'drop' | 'keep' (default 'drop'), mask: path of a PNG to write the mask to (optional),
//         glowBase: baseline frame for glow only (default basePath) }
export function measure(framePath, basePath, ix, iy, opts = {}) {
  const fx = ix, fy = iy;   // the exact point (axis lit profile)
  ix = Math.round(ix); iy = Math.round(iy);
  const F = decode(framePath), B = decode(basePath), GB = opts.glowBase && opts.glowBase !== basePath ? decode(opts.glowBase) : B;
  const W = 525, H = 329;
  const sampler = img => {
    const sx = img.w / W, sy = img.h / H, kx = Math.max(1, Math.round(sx)), ky = Math.max(1, Math.round(sy));
    return (x, y) => {
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = 0; dy < ky; dy++) for (let dx = 0; dx < kx; dx++) {
        const X = Math.min(img.w - 1, Math.floor(x * sx) + dx), Y = Math.min(img.h - 1, Math.floor(y * sy) + dy), o = (Y * img.w + X) * 4;
        r += img.data[o]; g += img.data[o + 1]; b += img.data[o + 2]; n++;
      }
      return [r / n, g / n, b / n];
    };
  };
  const pf = sampler(F), pb = sampler(B), pg = GB === B ? pb : sampler(GB);
  const m = new Uint8Array(W * H), C = new Array(W * H);
  const x0 = Math.max(0, ix - 70), x1 = Math.min(W - 1, ix + 70), y0 = Math.max(0, iy - 190), y1 = Math.min(H - 1, iy + 60);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const [r, g, b] = pf(x, y), [R, G, Bb] = pb(x, y), d = (r + g + b) - (R + G + Bb);
    const white = Math.min(r, g, b) >= 215, fire = white || (r >= 170 && r - b >= 30 && d >= 50);
    m[y * W + x] = fire ? (white ? 2 : 1) : 0; C[y * W + x] = [r, g, b, d];
  }
  // light shafts out of the mask (--shafts drop): thin runs chained row to row into strands, tall steep strands removed
  const shaft = new Uint8Array(W * H);
  let shaftPx = 0;
  if (opts.shafts !== 'keep') {
    const parent = [], seg = [];   // seg[i] = { y, a, b }: one thin run
    const find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    let prev = [];
    for (let y = y0; y <= y1; y++) {
      const cur = [];
      for (let x = x0; x <= x1;) {
        if (!m[y * W + x]) { x++; continue; }
        const a = x; while (x <= x1 && m[y * W + x]) x++;
        const b = x - 1;
        if (b - a + 1 > SHAFT_W) continue;
        const id = seg.length; seg.push({ y, a, b }); parent.push(id); cur.push(id);
        for (const p of prev) if (seg[p].a <= b + 1 && seg[p].b >= a - 1) { const ra = find(p), rb = find(id); if (ra !== rb) parent[rb] = ra; }
      }
      prev = cur;
    }
    const box = new Map();
    for (let i = 0; i < seg.length; i++) {
      const r = find(i), s = seg[i], k = box.get(r);
      if (!k) box.set(r, { ya: s.y, yb: s.y, xa: s.a, xb: s.b });
      else { k.ya = Math.min(k.ya, s.y); k.yb = Math.max(k.yb, s.y); k.xa = Math.min(k.xa, s.a); k.xb = Math.max(k.xb, s.b); }
    }
    for (let i = 0; i < seg.length; i++) {
      const k = box.get(find(i)), h = k.yb - k.ya + 1;
      if (h < SHAFT_H || h < 2 * (k.xb - k.xa + 1)) continue;
      const s = seg[i];
      for (let x = s.a; x <= s.b; x++) { const p = s.y * W + x; m[p] = 0; shaft[p] = 1; shaftPx++; }
    }
  }
  // 4-connected component seeded by every fire pixel within x +-12, y -25..+5 of the impact
  const st = [], seen = new Uint8Array(W * H);
  for (let y = Math.max(y0, iy - 25); y <= Math.min(y1, iy + 5); y++) for (let x = Math.max(x0, ix - 12); x <= Math.min(x1, ix + 12); x++) {
    const p = y * W + x; if (m[p] && !seen[p]) { st.push(p); seen[p] = 1; }
  }
  const rows = new Map(); let white = 0, orange = 0, comp = 0;
  while (st.length) {
    const p = st.pop(), y = (p / W) | 0, x = p % W; comp++;
    if (m[p] === 2) white++; else { const [r, , b] = C[p]; if (r >= 170 && r - b >= 60) orange++; }
    if (!rows.has(y)) rows.set(y, []); rows.get(y).push(x);
    for (const q of [p - 1, p + 1, p - W, p + W]) {
      const qx = q % W, qy = (q / W) | 0;
      if (qx < x0 || qx > x1 || qy < y0 || qy > y1 || seen[q] || !m[q]) continue;
      if ((q === p - 1 || q === p + 1) && qy !== y) continue;   // no wrap across rows
      seen[q] = 1; st.push(q);
    }
  }
  const run = xs => { xs.sort((a, b) => a - b); let best = xs.length ? 1 : 0, cur = 1; for (let i = 1; i < xs.length; i++) { cur = xs[i] === xs[i - 1] + 1 ? cur + 1 : 1; best = Math.max(best, cur); } return best; };
  let top = null, bot = null, baseW = 0, capW = 0;
  for (const [y, xs] of [...rows.entries()].sort((a, b) => a[0] - b[0])) {
    const w = run(xs.slice());
    if (w >= 8 && top === null) top = iy - y;
    if (w >= 8) bot = y - iy;
    if (Math.abs(y - iy) <= 10) baseW = Math.max(baseW, w);
    if (iy - y >= 50 && iy - y <= 80) capW = Math.max(capW, w);
  }
  const gr = [0, 0, 0]; let gn = 0;
  for (let y = iy - 60; y <= iy + 60; y++) for (let x = ix - 60; x <= ix + 60; x++) {
    const d = Math.hypot(x - ix, (y - iy) / 0.86);
    if (d < 45 || d > 60 || x < 0 || y < 0 || x >= W || y >= H) continue;
    const [r, g, b] = pf(x, y), [R, G, Bb] = pg(x, y);
    if (Math.min(r, g, b) >= 215) continue;
    gr[0] += r - R; gr[1] += g - G; gr[2] += b - Bb; gn++;
  }
  // darkness: luminance sampled as the colour (the mean of each block), summed in the same order as rev2/dark.mjs
  const lumSampler = img => {
    const sx = img.w / W, sy = img.h / H, kx = Math.max(1, Math.round(sx)), ky = Math.max(1, Math.round(sy));
    return (x, y) => {
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = 0; dy < ky; dy++) for (let dx = 0; dx < kx; dx++) {
        const X = Math.min(img.w - 1, Math.floor(x * sx) + dx), Y = Math.min(img.h - 1, Math.floor(y * sy) + dy), o = (Y * img.w + X) * 4;
        r += img.data[o]; g += img.data[o + 1]; b += img.data[o + 2]; n++;
      }
      return 0.299 * r / n + 0.587 * g / n + 0.114 * b / n;
    };
  };
  const lf = lumSampler(F), lb = lumSampler(B);
  let dn = 0, dk = 0;
  for (const [y, xs] of rows) {
    let a = Infinity, b = -Infinity;
    for (const x of xs) { if (x < a) a = x; if (x > b) b = x; }
    for (let x = a; x <= b; x++) { dn++; if (lf(x, y) < 80) dk++; }
  }
  const inFrame = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  let cf = 0, cb = 0, sf = 0, sb = 0;
  const box = [];   // smoke box px of the frame: [L, R - B]
  for (let y = iy - 8; y <= iy + 8; y++) for (let x = ix - 8; x <= ix + 8; x++)
    if (Math.hypot(x - ix, y - iy) <= 8 && inFrame(x, y)) { cf += lf(x, y); cb += lb(x, y); }
  for (let y = iy - 110; y <= iy - 60; y++) for (let x = ix - 20; x <= ix + 20; x++)
    if (inFrame(x, y)) { const L = lf(x, y), [r, , b] = pf(x, y); sf += L; sb += lb(x, y); box.push([L, r - b]); }
  // smokeRB (10.10 C7, composite): mean R - B of the darkest quarter of the smoke box by L (the densest smoke)
  box.sort((a, b) => a[0] - b[0]);
  const dq = box.slice(0, Math.floor(box.length / 4));
  const ratio = (a, b) => (b > 0 ? +(a / b).toFixed(3) : null);
  // axis lit profile: full-resolution px in x +-10 GIF px of the exact impact, rows d = -10..170 above it
  const s = F.w / W, lit = [];
  let litLo = null, litHi = null, litRun = 0, litRows = 0, curRun = 0;
  for (let d = -10; d <= 170; d++) {
    const y = fy - d;
    let r = 0, g = 0, b = 0, n = 0;
    for (let yy = Math.round(y * s); yy < Math.round((y + 1) * s); yy++)
      for (let x = Math.round((fx - 10) * s); x < Math.round((fx + 10) * s); x++) {
        if (x < 0 || yy < 0 || x >= F.w || yy >= F.h) continue;
        const o = (yy * F.w + x) * 4; r += F.data[o]; g += F.data[o + 1]; b += F.data[o + 2]; n++;
      }
    const on = n > 0 && r / n >= 170 && 0.299 * r / n + 0.587 * g / n + 0.114 * b / n >= 130;
    if (on) { if (litLo === null) litLo = d; litHi = d; litRows++; curRun++; litRun = Math.max(litRun, curRun); lit.push(d); }
    else curRun = 0;
  }
  if (opts.mask) {
    const o = new Uint8Array(W * H * 4);
    for (let p = 0; p < W * H; p++) {
      const c = seen[p] && m[p] ? (m[p] === 2 ? [255, 255, 255] : [255, 150, 40]) : m[p] ? [110, 20, 20] : shaft[p] ? [40, 120, 255] : [0, 0, 0];
      o.set([...c, 255], p * 4);
    }
    for (const d of lit) { const y = Math.round(fy - d); if (y >= 0 && y < H) for (let x = 0; x < 6; x++) o.set([0, 220, 0, 255], (y * W + x) * 4); }
    encode(opts.mask, W, H, o);
  }
  return { top, bot, baseW, capW, white, orange, comp, glow: gr.map(v => Math.round(v / Math.max(1, gn))),
           darkFrac: dn ? +(dk / dn).toFixed(3) : null, core: ratio(cf, cb), smoke: ratio(sf, sb),
           smokeRB: dq.length ? +(dq.reduce((t, p) => t + p[1], 0) / dq.length).toFixed(1) : null,
           litLo, litHi, litRun, litRows, shaftPx };
}

// ABILITY_SPEC 10.10 gates (C1-C7, OD1-OD2 of section 13) and the rows the round-1 judges added (judged round 1,
// pending in the spec). ms: a time, or [a, b] for every captured frame in that range; check(v, gif) -> true | false,
// with v / gif the frame's outputs (gif: the GIF frame at the same time, or null).
const inR = (v, a, b) => v !== null && v !== undefined && v >= a && v <= b;
export const GATES = {
  16: [
    { id: 'C1 top', ms: 200, bound: '>= 130', check: v => inR(v.top, 130, Infinity) },
    { id: 'C1 baseW', ms: 0, bound: '<= 80', check: v => v.baseW <= 80 },
    { id: 'C1 baseW', ms: 200, bound: '<= 60', check: v => v.baseW <= 60 },
    { id: 'C1 top/baseW', ms: 120, bound: '>= 1.9', value: v => (v.top !== null && v.baseW ? +(v.top / v.baseW).toFixed(3) : null), check: v => v.top !== null && v.baseW > 0 && v.top / v.baseW >= 1.9 },
    // OD2 is skipped where the GIF's component stops below the cap band (GIF top < 50: at +960 / +1040 its base
    // has died, litLo 16, so the component grown from the impact ends at 41-42 px while its column burns to 108+)
    { id: 'OD2 top <= 1.25 x GIF', ms: [0, 1200], bound: '<= 1.25 x GIF top (where the GIF top >= 50)', key: 'top', check: (v, g) => !g || g.top === null || g.top < 50 || v.top === null || v.top <= 1.25 * g.top },
    { id: 'C2 orange', ms: 0, bound: '<= 4500', check: v => v.orange <= 4500 },
    { id: 'C2 orange', ms: 200, bound: '<= 5000', check: v => v.orange <= 5000 },
    { id: 'C2 orange', ms: 1280, bound: '250-700', check: v => inR(v.orange, 250, 700) },
    { id: 'C3 white', ms: 360, bound: '1000-1500', check: v => inR(v.white, 1000, 1500) },
    { id: 'C3 white', ms: 480, bound: '250-450', check: v => inR(v.white, 250, 450) },
    { id: 'C3 white', ms: 720, bound: '<= 20', check: v => v.white <= 20 },
    { id: 'C3 ring dR', ms: 0, bound: '30-60', key: 'glow', value: v => v.glow[0], check: v => inR(v.glow[0], 30, 60) },
    { id: 'C3 ring dRGB', ms: 200, bound: 'GIF +-15', key: 'glow', check: (v, g) => !!g && v.glow.every((c, i) => Math.abs(c - g.glow[i]) <= 15) },
    { id: 'C3 ring dRGB', ms: 480, bound: 'GIF +-15', key: 'glow', check: (v, g) => !!g && v.glow.every((c, i) => Math.abs(c - g.glow[i]) <= 15) },
    { id: 'C4 darkFrac', ms: [0, 1200], bound: '<= 0.10', key: 'darkFrac', check: v => v.darkFrac === null || v.darkFrac <= 0.10 },
    { id: 'C5 core', ms: 3700, bound: '0.76-0.90', check: v => inR(v.core, 0.76, 0.90) },
    { id: 'C6 smoke', ms: 1760, bound: '0.76-0.92', check: v => inR(v.smoke, 0.76, 0.92) },
    { id: 'C6 smoke', ms: 2880, bound: '>= 0.97', check: v => inR(v.smoke, 0.97, Infinity) },
    { id: 'C7 smokeRB (OD1; judged round 1: >= 5)', ms: 2000, bound: '5-20', key: 'smokeRB', check: v => inR(v.smokeRB, 5, 20) },
    { id: 'R1 litLo (judged round 1)', ms: 960, bound: '>= 16', key: 'litLo', check: v => v.litLo === null || v.litLo >= 16 },
    { id: 'R1 litLo (judged round 1)', ms: 1200, bound: '>= 24', key: 'litLo', check: v => v.litLo === null || v.litLo >= 24 },
  ],
  67: [
    { id: 'R1 litRun (judged round 1)', ms: 1120, bound: '<= 60', key: 'litRun', check: v => v.litRun <= 60 },
  ],
};
const gateKey = g => g.key || (g.id.match(/ (\w+)/) || [])[1];

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const dir = arg('ours'), prefix = arg('prefix', 'ours'), refF = Number(arg('ref', 16));
  const refDir = path.resolve(arg('refdir', path.join(HERE, 'ref')));
  const shafts = arg('shafts', 'drop'), gate = process.argv.includes('--gate'), maskDir = arg('maskdir');
  if (!dir || !STRIKES[refF] || !['drop', 'keep'].includes(shafts)) { console.error('usage: measure.mjs --ours <dir> --prefix <p> --ref <16|36|54|67|95> [--times ...] [--base <ms>|base] [--shafts drop|keep] [--gate] [--maskdir <dir>]'); process.exit(2); }
  const meta = JSON.parse(fs.readFileSync(path.join(dir, `${prefix}_meta.json`), 'utf8'));
  if (!meta.impactPx) { console.error(`${prefix}_meta.json has no impactPx (capture it with the current capture.mjs)`); process.exit(2); }
  // army mode of the capture (meta.army.mode '1' | '0' | 'none'; older metas: meta.garrison)
  const armyShown = meta.army ? meta.army.mode === '1' : meta.garrison !== false;
  if (armyShown) console.log('note: the army is visible in this capture; its units and bars can pass the fire mask. For column metrics capture with --army 0 (the default with --strike).');
  const tag = ms => (ms < 0 ? 'm' + (-ms) : String(ms));
  const ourFile = ms => path.join(dir, `${prefix}_t${tag(ms)}.png`);
  const refFile = f => path.join(refDir, `f${String(f).padStart(3, '0')}.png`);
  // our baseline (see the header): --base, a labelled frame before the click, <p>_base.png, the earliest negative frame
  const baseFile = path.join(dir, meta.base && meta.base.file ? meta.base.file : `${prefix}_base.png`);
  const preClick = meta.frames.filter(f => Number.isFinite(f.tick) && f.tick <= 0).map(f => f.ms).sort((a, b) => b - a);
  const neg = meta.frames.map(f => f.ms).filter(ms => ms < 0).sort((a, b) => a - b);
  let ourBase, baseLabel, baseWarn = null;
  const given = arg('base');
  if (given === 'base') { ourBase = baseFile; baseLabel = path.basename(baseFile) + ' (before the click)'; }
  else if (given !== undefined) {
    ourBase = ourFile(Number(given)); baseLabel = `t${tag(Number(given))}`;
    const f = meta.frames.find(fr => fr.ms === Number(given));
    if (f && Number.isFinite(f.tick) && f.tick > 0) baseWarn = `the baseline t${tag(Number(given))} is after the click (tick ${f.tick}): it shows the reticles`;
  } else if (preClick.length) { ourBase = ourFile(preClick[0]); baseLabel = `t${tag(preClick[0])} (before the click)`; }
  else if (fs.existsSync(baseFile)) { ourBase = baseFile; baseLabel = path.basename(baseFile) + ' (before the click)'; }
  else if (neg.length) {
    ourBase = ourFile(neg[0]); baseLabel = `t${tag(neg[0])}`;
    baseWarn = `no frame before the click and no ${path.basename(baseFile)} (an older capture): the baseline t${tag(neg[0])} shows the reticles; re-capture with the current capture.mjs`;
  } else { console.error(`no baseline: ${path.basename(baseFile)} is missing and the capture has no negative frame`); process.exit(2); }
  if (!fs.existsSync(ourBase)) { console.error(`no baseline frame ${ourBase}`); process.exit(2); }
  if (baseWarn) console.log('WARNING: ' + baseWarn);
  // glow's baseline (see the header): --glowbase <ms>, else the latest labelled frame after the click and before the
  // impact (the GIF's f(ref - 3) is one: reticles and the fighter in it), else our baseline
  const postClick = meta.frames.filter(f => f.ms < 0 && (!Number.isFinite(f.tick) || f.tick > 0)).map(f => f.ms).sort((a, b) => b - a);
  const glowGiven = arg('glowbase');
  const glowMs = glowGiven !== undefined ? Number(glowGiven) : given !== undefined ? null : postClick.length ? postClick[0] : null;
  const glowBase = glowMs !== null ? ourFile(glowMs) : ourBase, glowLabel = glowMs !== null ? `t${tag(glowMs)}` : baseLabel;
  if (!fs.existsSync(glowBase)) { console.error(`no glow baseline frame ${glowBase}`); process.exit(2); }
  if (glowMs === null && given === undefined) console.log('note: no labelled frame after the click and before the impact (e.g. -280): glow is measured against the baseline before the click, so the other strikes\' reticles count in its ring (the GIF\'s baseline f(ref - 3) holds its reticles)');
  const refBase = refFile(refF - 3);
  const times = arg('times') ? arg('times').split(',').map(Number) : meta.frames.map(f => f.ms).filter(ms => ms >= 0);
  const [ix, iy] = meta.impactPx, [gx, gy] = STRIKES[refF];
  const rows = [];
  const fmt = r => (r ? `top ${String(r.top ?? '-').padStart(4)} white ${String(r.white).padStart(5)} orange ${String(r.orange).padStart(5)} comp ${String(r.comp).padStart(5)} capW ${String(r.capW).padStart(3)} baseW ${String(r.baseW).padStart(3)} glow ${r.glow.join(',')}` +
                     ` darkFrac ${r.darkFrac ?? '-'} core ${r.core ?? '-'} smoke ${r.smoke ?? '-'} smokeRB ${r.smokeRB ?? '-'}` +
                     ` lit ${r.litLo ?? '-'}..${r.litHi ?? '-'} run ${r.litRun} shaftPx ${r.shaftPx}` : '(no frame)');
  if (maskDir) fs.mkdirSync(maskDir, { recursive: true });
  console.log(`ours ${prefix} (impact ${ix.toFixed(1)}, ${iy.toFixed(1)}; baseline ${baseLabel}, glow baseline ${glowLabel})  vs  GIF f${refF} (impact ${gx}, ${gy}; baseline f${refF - 3}); shafts ${shafts}`);
  for (const ms of times) {
    const f = refF + Math.round(ms / 40);
    const opts = mask => ({ shafts, mask: maskDir ? path.join(maskDir, mask) : undefined });
    const ours = fs.existsSync(ourFile(ms)) ? measure(ourFile(ms), ourBase, ix, iy, { ...opts(`${prefix}_mask_t${tag(ms)}.png`), glowBase }) : null;
    const gif = f <= 109 && fs.existsSync(refFile(f)) ? measure(refFile(f), refBase, gx, gy, opts(`gif_mask_f${String(f).padStart(3, '0')}.png`)) : null;
    rows.push({ ms, gifFrame: f, ours, gif });
    console.log(`${String(ms).padStart(5)} ms  ours ${fmt(ours)}\n${' '.repeat(10)}GIF  ${fmt(gif)}`);
  }
  let gates = null;
  if (gate) {
    const G = GATES[refF];
    if (!G) { console.error(`--gate: no gate rows for --ref ${refF} (rows exist for ${Object.keys(GATES).join(', ')})`); process.exit(2); }
    const wantSolo = refF === 16 ? 1 : refF === 67 ? 4 : null;
    if (wantSolo && meta.solo !== wantSolo) console.log(`note: the gates are defined on --strike ${wantSolo} --solo ${wantSolo}; this capture has solo ${meta.solo ?? 'off'}`);
    if (!/before the click/.test(baseLabel)) console.log('note: the gates assume a baseline before the click');
    gates = [];
    for (const g of G) {
      const sel = Array.isArray(g.ms) ? rows.filter(r => r.ms >= g.ms[0] && r.ms <= g.ms[1] && r.ours) : rows.filter(r => r.ms === g.ms && r.ours);
      const val = r => (g.value ? g.value(r.ours) : r.ours[gateKey(g)]);
      const show = v => (Array.isArray(v) ? v.join(',') : v ?? '-');
      if (!sel.length) { gates.push({ id: g.id, ms: g.ms, bound: g.bound, result: 'MISSING' }); continue; }
      const bad = sel.filter(r => !g.check(r.ours, r.gif));
      const detail = Array.isArray(g.ms) ? (bad.length ? bad.map(r => `+${r.ms}: ${show(val(r))}${r.gif ? ` (GIF ${show(g.value ? g.value(r.gif) : r.gif[gateKey(g)])})` : ''}`).join('; ') : `${sel.length} frames`)
                                         : `${show(val(sel[0]))}${sel[0].gif ? ` (GIF ${show(g.value ? g.value(sel[0].gif) : sel[0].gif[gateKey(g)])})` : ''}`;
      gates.push({ id: g.id, ms: g.ms, bound: g.bound, result: bad.length ? 'FAIL' : 'PASS', detail });
    }
    console.log(`gates (--ref ${refF}):`);
    for (const g of gates) console.log(`  ${g.result.padEnd(7)} ${g.id} ${Array.isArray(g.ms) ? `+${g.ms[0]}..+${g.ms[1]}` : '+' + g.ms} ${g.bound}: ${g.detail ?? 'frame not captured'}`);
    const failed = gates.filter(g => g.result !== 'PASS');
    console.log(failed.length ? `GATES FAIL: ${failed.length} of ${gates.length}` : `gates: all ${gates.length} pass`);
  }
  const out = path.join(dir, `${prefix}_measure.json`);
  fs.writeFileSync(out, JSON.stringify({ prefix, ref: refF, impactPx: meta.impactPx, gifImpact: [gx, gy], ourBaseline: baseLabel, glowBaseline: glowLabel, gifBaseline: refF - 3,
                                         shafts, rows, ...(gates ? { gates } : {}) }, null, 2));
  console.log('wrote ' + out);
  if (gates && gates.some(g => g.result !== 'PASS')) process.exit(1);
}
