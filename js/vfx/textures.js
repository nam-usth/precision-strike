// textures.js — the procedural strike-VFX atlas and colour ramps (SPEC.md 2.7, 1.1.5, 1.1.6). Owner: TEXTURES.
// ============================================================================
// buildAtlas(renderer, { ramps }) bakes all 96 cells ONCE on the GPU into a 2048 x 3072 RGBA8 target, reads the
// bytes back into a DataTexture (mipmaps on, clamp, flipY false) and deletes the target, the programs and the
// buffers. The ramps are a 256 x 8 DataTexture built on the CPU from the stops the hub passes in
// (timeline.js RAMPS + the owner layers' overrides; DEFAULT_RAMPS for any missing row).
//
// Layout (SPEC 2.7): cell c at column c % 8, row floor(c / 8); "up" (+v) toward larger data rows; content
// inside a disc of radius 120 px about the cell centre; long cells (RAY, FIRESTREAK, SPARK, FLAME, GOURD)
// span v from 8 to 248 px.
// Channels: R = coverage; G = heat / tone (fire: 1 in lump centres, 0 in creases and in the rim crust;
// smoke and rock: baked shade lit from the upper left; glow cells: 1); B, A = two smooth noises for the boil
// (fire: B follows the lumps, A is a slow field). No colour is baked in: the ramps give the colour.
//
// The fire cells (EXPLO, FUME, GOURD) share one generator, "cauliflower on a body" (round 3; the round-2 version
// gave every lump the same size and a full dark ring, which read as bubble wrap; round 4 below):
//   - a macro body (a lobed ball for EXPLO/FUME, the vertical gourd for GOURD) carries the lumps and gives part
//     of the outline;
//   - the lumps of a flipbook are packed once, big ones first: radii vary 0.5-1.6x the mean (FUME ~7-8 across a
//     cell, EXPLO ~6-7), neighbours overlap instead of leaving pockets, a back layer of smaller lumps fills
//     the rest; each lump belongs to a floret (the nearest of a few jittered centres, ~3 across a cell: the
//     floret is what reads as one GIF lump, 5-8 GIF px on the column's 8-21 u sprites);
//   - heat: every lump is a hot dome b (1 - (d/r)^2)^p looked up through a static domain warp (irregular,
//     not round, outlines). Lumps of one floret merge (the saddle between them fills in), so a floret is one
//     bright blob; toward another floret the heat sags into a valley and ends in a narrow dark crease whose
//     depth varies per floret pair and along the seam. Floret brightness is bimodal (hot or cool) and each
//     floret is itself a dome (its middle lumps hottest, floEdge at its border), so a hot floret reads as one
//     rounded cream blob with lumpy sub-bumps on a salmon ground. Round 4 softened the contrast curve (con) so
//     the lump tops are rounded, not flat white "paving stones" cut by a dark crack net (round 3 at the close
//     camera), and made lumps and florets ~1.3x / ~1.6x larger so the blobs sit at the GIF's 5-10 px scale
//     instead of 2-3 px flecks. G = 0 only in the creases and in the rim crust (outer 3-6 % of the outline);
//     (round 4 let the coverage fall to 55 % over the crust; round 6 below);
//   - round 5 (EXPLO and FUME; GOURD keeps the round-4 field): the judges still saw "gravel" (1-2 GIF px white
//     specks on orange) and a dark ring around every sub-lump. So: lumps ~1/6 of the cell (rb 0.17 / 0.155,
//     radii 0.75-1.45x, back layer 0.85x: nothing smaller than ~1/10 of the cell), florets ~1/3 (gs 0.72 /
//     0.66); no fine mottle and no ridged detail (periods of 1/40 and 1/25 of the cell). A texel's heat is the
//     covering lumps' brightness averaged with weights that reach 1.4 radii (so it never steps where the top
//     lump changes) on soft sub-lump domes: a smooth max of the lump domes, sagging by at most 0.11-0.12 in a
//     saddle (0.2 of a crease between florets, 0.55-0.60). Lumps are ranked by dome height (base z + a
//     spherical cap), so seams are arcs around the lower lump; floret creases and valleys have widths in
//     texels. Per-lump brightness spread halved (own 0.91-1, back layer -7 %, big +-3 %, per-lump churn 0.06);
//     florets churn as a whole (0.10) and take evenly spaced heats by rank (every flipbook gets hot and cool
//     florets); floEdge 0.9; a linear contrast map (no flat white plateaus). Over the rim crust the heat keeps
//     35 % (round 5 also let the coverage fall to 25 % there);
//   - round 6 (EXPLO, FUME; GOURD gets the same boil noises): the judges saw thin pale seams (1-2 GIF px,
//     15-25 luminance above the lump beside them) crossing the florets: "crumpled paper / plastic wrap". They
//     were the BOIL, not the crust: the sprite shader adds boil x (0.25 sin 2pi(2B + 1.6t) + 0.25 sin 2pi(2A -
//     1.1t)) to T, and round 5's B jumped by up to 0.55 from one lump's id to the next while A was an fbm
//     stretched x2 and clipped to 0..1, so 2B and 2A swept one or two whole sine periods across 2-4 screen px
//     and every sine peak drew a bright contour line (double where two peaks fit), drifting with t. Now B and A
//     are gentle fields about 0.5 (B: lump id x 0.12 blended smoothly also into the pockets, plus fbm x 0.40;
//     A: fbm x 0.45, no stretch, no clip): at most ~half a period across a cell, so the boil is broad swells
//     that brighten and darken whole lumps. The rim crust is mostly opaque again (coverage 85 % at its outer
//     edge, heat 35 %): a sprite's rim is a soft darker-salmon crease over the fire behind, never a see-through
//     band that shows the hotter sprite behind it;
//   - coverage = the union of the frame-0 lumps plus the body, so the OUTER SILHOUETTE IS CONSTANT over
//     frames 0-20 while the lumps of later frames wander, pulse and churn in brightness (boil in place,
//     nothing translates as a whole);
//   - frames 21-31 erode: holes open in the pockets and in the weak lumps first, the rest thins to wisps.
// Calibration: the coverage-weighted mean G of EXPLO+FUME is ~0.42-0.45 (billows.js derives gRef = 0.68 x
// that, ~0.29-0.30; round 6: 0.422 / 0.287); keep it there when tuning, the column's colours are normalised to it.
// The lumps are computed on the CPU (a few thousand, a few ms) and passed per 64 px tile as uniform arrays;
// the noise is one fetch from a 256 x 256 tileable fbm texture made on the CPU. That keeps the bake shaders small: a first
// version hashed everything in GLSL and ANGLE's D3D compiler took 3-20 s on it.
//
// Deterministic: integer hash (lowbias32) and Math.sin/cos of fixed inputs only, no Math.random; two bakes on
// one machine are byte-identical. The only clock reads are performance.now() for the returned statistics.
// Self-contained (no imports); uses the global THREE (r128) only for the returned DataTextures; the bake
// itself uses raw WebGL2 calls on the renderer's context and then renderer.resetState().
// ============================================================================

const COLS = 8, ROWS = 12, PX = 256;
const W = COLS * PX, H = ROWS * PX;
const TMAX = 1.25, RAMP_W = 256, RAMP_ROWS = 8;
const TAU = Math.PI * 2;
const TILE = 128;          // fire cells are drawn in 2 x 2 tiles, each with its own lump list
const MAXL = 128;          // lumps per tile (uniform array length)

// GOURD cells are drawn as AXIS sprites w x h = 38 x 80 u (SPEC 1.1.4); the cell is laid out for that aspect
// so its lumps are round in the world (the ball spans the full content width, 0.47 of the length).
export const GOURD_ASPECT = 38 / 80;

// The default rows (SPEC 2.7 / 1.1.6), used for any row the hub does not pass. [T, r, g, b (0-255), brightness]
export const DEFAULT_RAMPS = [
    /* FIRE  */ [[0, 55, 50, 47, 1], [0.10, 80, 62, 54, 1], [0.25, 150, 90, 72, 1], [0.40, 213, 124, 80, 1], [0.55, 215, 150, 92, 1],
                 [0.70, 220, 170, 120, 1], [0.85, 231, 219, 185, 1], [0.95, 243, 237, 235, 1], [1.10, 255, 250, 240, 1.5], [1.25, 255, 250, 242, 2.2]],
    /* FUME  */ [[0, 40, 28, 22, 1], [0.2, 110, 50, 18, 1], [0.45, 205, 135, 95, 1], [0.6, 219, 150, 101, 1], [0.75, 235, 215, 175, 1],
                 [0.9, 243, 237, 235, 1], [1.1, 255, 248, 236, 1.4], [1.25, 255, 248, 236, 2.0]],
    /* SMOKE */ [[0, 20, 18, 16, 1], [0.5, 55, 50, 47, 1], [1, 96, 90, 84, 1]],
    /* SPARK */ [[0, 232, 117, 40, 1.5], [0.5, 255, 200, 140, 2.5], [1, 255, 245, 230, 3.5], [1.25, 255, 245, 230, 4]],
    /* PEARL */ [[0, 205, 160, 120, 1], [0.5, 236, 205, 160, 1.2], [1, 245, 225, 190, 1.5], [1.25, 245, 225, 190, 1.8]],
    /* WARP  */ [[0, 60, 70, 150, 1], [0.5, 180, 190, 240, 1.3], [1, 215, 218, 240, 1.8], [1.25, 255, 255, 255, 2.4]],
    /* TAIL  */ [[0, 210, 92, 56, 1.1], [0.6, 235, 200, 150, 1.3], [1, 245, 230, 200, 1.5]],
    /* EMBER */ [[0, 90, 40, 25, 1], [0.5, 175, 128, 102, 1], [1, 230, 170, 120, 1.4]],
];

// ---------------------------------------------------------------- integer hash
function hu(n) {
    n = n >>> 0;
    n ^= n >>> 16; n = Math.imul(n, 0x7feb352d);
    n ^= n >>> 15; n = Math.imul(n, 0x846ca68b);
    n ^= n >>> 16;
    return n >>> 0;
}
const hf = n => (hu(n) >>> 8) / 16777216;
const ku = a => (a + 262144) >>> 0;
const h2 = (a, b, s) => hf((Math.imul(ku(a), 0x27d4eb2d) ^ Math.imul(ku(b), 0x165667b1) ^ hu(s)) >>> 0);
const h3 = (a, b, c, s) => hf((Math.imul(ku(a), 0x27d4eb2d) ^ Math.imul(ku(b), 0x165667b1) ^ Math.imul(ku(c), 0x9e3779b1) ^ hu(s)) >>> 0);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- fire cells: parameters, body, lumps
// Cauliflower, not bubble wrap (round 3): the lumps of one flipbook are PACKED once (big ones first, smaller
// ones filling the gaps), so their sizes vary 0.5-1.6x and they overlap their neighbours instead of leaving
// pockets; each lump belongs to a floret (the nearest of a few group centres). Neighbours of the same floret
// MERGE (their seam fills in, no dark line); neighbours of different florets meet in a narrow dark crease.
// Parameters (cluster: cell units, 128 px = 1; GOURD: length units):
//   rb: mean lump radius; rf: radius factor range; pack: neighbours keep >= pack * (r1 + r2) apart (overlap);
//   gs: floret spacing; aa: edge softness; crustW: rim crust width; creaseD: darkness of the crease between
//   florets; creaseW: its width (GOURD only, relative heat gap); mergeD: how much of the saddle between two
//   lumps of one floret fills in (GOURD only, 0..1); domeP: lump dome exponent; pocketG: the low end of the
//   contrast map (GOURD: also the heat where the body shows between lumps); warp: static domain warp (x rb)
//   that makes the lump outlines irregular; nl, outer, depth: the lobed cluster body; con: [contrast map low,
//   high, valley depth toward another floret, coverage left at the outer edge of the rim crust]; floLo /
//   floT: a cool floret's heat factor and the range (of its hash, or of its rank with floRank) over which
//   florets go from cool to hot; floR / floEdge: the floret dome (radius x gs, heat factor at its border;
//   1 = flat); lumpV: [own-brightness low end, back-layer cooling, big-lump boost, per-lump churn, per-floret
//   churn]; backR: back-layer lump radius factor; cw: [floret crease width, floret valley width (round 5,
//   cell units), heat left at the rim crust's outer edge, heat of a pocket]; fine: [crease-depth noise
//   frequency, heat of a lump edge facing a pocket].
//   Round 5 only (EXPLO, FUME): sub: [sub-lump sag depth, 1 - U at which it is reached]; wReach: how far the
//   brightness weights reach (x lump radius). See the header for what round 5 changed.
const FIRE = {
    EXPLO: { shape: 0, seed: 1103, rb: 0.19, rf: [0.75, 1.45], pack: 0.70, gs: 0.80, aa: 4 / 128, crustW: 0.10, domeP: 0.8,
             creaseD: 0.0, creaseW: 0.12, mergeD: 0.7, pocketG: 0.15, warp: 0.25, nl: 9, outer: 0.74, depth: 0.07,
             con: [0.0, 1.0, 0.12, 1.0], floLo: 0.4, floT: [0.2, 0.8], floRank: true, floR: 0.75, floEdge: 0.6,
             sub: [0.85, 0.7], uFloor: 0.3, cw: [0.14, 0.30, 0.85, 0.30], lumpV: [0.8, 0.07, 0.03, 0.06, 0.10], backR: 0.85, wReach: 1.15,
             fine: [0.9, 1.0], bgain: 0.8, grain: [0.3, 10, 0.6] },
    FUME:  { shape: 1, seed: 2311, rb: 0.18, rf: [0.75, 1.45], pack: 0.70, gs: 0.75, aa: 4 / 128, crustW: 0.10, domeP: 0.8,
             creaseD: 0.0, creaseW: 0.12, mergeD: 0.7, pocketG: 0.15, warp: 0.25, nl: 14, outer: 0.80, depth: 0.05,
             con: [0.0, 1.0, 0.12, 1.0], floLo: 0.4, floT: [0.2, 0.8], floRank: true, floR: 0.75, floEdge: 0.6,
             sub: [0.85, 0.7], uFloor: 0.3, cw: [0.14, 0.30, 0.85, 0.30], lumpV: [0.8, 0.07, 0.03, 0.06, 0.10], backR: 0.85, wReach: 1.15,
             fine: [0.9, 1.0], bgain: 0.8, grain: [0.3, 10, 0.6] },
    GOURD: { shape: 2, seed: 9401, rb: 0.034, rf: [0.5, 1.6], pack: 0.70, gs: 0.12, aa: 0.005, crustW: 0.020, domeP: 0.8,
             creaseD: 0.62, creaseW: 0.22, mergeD: 0.7, pocketG: 0.16, warp: 0.20,
             con: [0.26, 0.72, 0.36, 1.0], floLo: 0.42, floT: [0.08, 0.45], floR: 1e3, floEdge: 1,
             sub: [0, 1], cw: [0.05, 0.15, 0, 0.16], lumpV: [0.82, 0.15, 0.06, 0.12, 0], backR: 0.75, wReach: 1.0, fine: [2.2, 0.55], grain: [0, 1, 0.6] },
};
function fireParams(c) {
    if (c < 32) return { ...FIRE.EXPLO, k: c };
    if (c < 64) return { ...FIRE.FUME, k: c - 32 };
    const v = c - 94, seed = FIRE.GOURD.seed + v * 17;
    return { ...FIRE.GOURD, seed, k: 0, variant: v, lean: (h2(1, 9, seed) - 0.5) * 0.05 };
}
function bodyPhases(P) { return [TAU * h2(1, 1, P.seed), TAU * h2(2, 1, P.seed), TAU * h2(3, 1, P.seed)]; }
const sdCapsule = (x, y, y0, y1, r) => Math.hypot(x, y - clamp(y, y0, y1)) - r;
const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); };
// -> [H (front height, >= 0), sd (< 0 inside), facing 0..1]; the GLSL bodyAt() is the same function
function body(P, ph, x, y) {
    if (P.shape === 2) {
        const xn = x - P.lean * Math.max(y - 0.4, 0);
        const ball = Math.hypot(x, y - 0.225) - 0.200;                           // 0.02-0.43 of the length
        const neck = sdCapsule(xn, y, 0.47, 0.60, 0.112 + 0.008 * P.variant);
        const cap = sdCapsule(xn, y, 0.68, 0.86, 0.086 - 0.006 * P.variant);
        const sd = smin(smin(ball, neck, 0.03), cap, 0.025);                     // small blends: visible waists
        const r = lerp(0.200, 0.10, sstep(0.35, 0.65, y));
        const Hh = sd < 0 ? Math.sqrt(Math.max(0, -sd * (2 * r + sd))) : 0;
        return [Hh, sd, clamp(Hh / r, 0, 1)];
    }
    const r = Math.hypot(x, y), th = Math.atan2(y, x);
    const lobes = 1 - Math.pow(Math.abs(Math.cos(0.5 * P.nl * th + ph[0])), 0.6);
    const R = P.outer * (1 + 0.06 * Math.cos(2 * th + ph[1]) + 0.04 * Math.cos(3 * th + ph[2])) - P.depth * lobes;
    const t = R * R - r * r, Hh = t > 0 ? Math.sqrt(t) : 0;
    return [Hh, r - R, clamp(Hh / R, 0, 1)];
}
// The packed lump set of a flipbook (the same for all its frames): front layer by size, then a back layer of
// smaller lumps that fills what is left between them. -> [{ x, y, r, u, layer, group, h }]
const packCache = new Map();
function packLumps(P, ph) {
    const key = P.seed + ':' + P.shape + ':' + (P.variant || 0);
    if (packCache.has(key)) return packCache.get(key);
    const rg = P.shape === 2 ? [-0.27, 0.27, -0.06, 1.06] : [-1, 1, -1, 1];
    const rb = P.rb, rmax = rb * P.rf[1];
    // floret centres: a jittered grid on the body
    const flo = [];
    for (let gy = Math.floor(rg[2] / P.gs) - 1; gy <= Math.ceil(rg[3] / P.gs) + 1; gy++)
        for (let gx = Math.floor(rg[0] / P.gs) - 1; gx <= Math.ceil(rg[1] / P.gs) + 1; gx++) {
            const x = (gx + 0.15 + 0.7 * h3(gx, gy, 11, P.seed)) * P.gs, y = (gy + 0.15 + 0.7 * h3(gx, gy, 12, P.seed)) * P.gs;
            if (body(P, ph, x, y)[1] < 0.5 * P.gs) flo.push([x, y]);
        }
    const groupOf = (x, y) => { let b = 0, bd = 1e9; flo.forEach((f, i) => { const d = (x - f[0]) ** 2 + (y - f[1]) ** 2; if (d < bd) { bd = d; b = i; } }); return b; };
    // candidates: a jittered grid at half the mean radius, each with its own size (most mid-sized, few big)
    const g = 0.5 * rb, cand = [];
    for (let gy = Math.floor(rg[2] / g) - 2; gy <= Math.ceil(rg[3] / g) + 2; gy++)
        for (let gx = Math.floor(rg[0] / g) - 2; gx <= Math.ceil(rg[1] / g) + 2; gx++) {
            const x = (gx + 0.5 + 0.9 * (h3(gx, gy, 1, P.seed) - 0.5)) * g, y = (gy + 0.5 + 0.9 * (h3(gx, gy, 2, P.seed) - 0.5)) * g;
            const u = h3(gx, gy, 3, P.seed), r = rb * lerp(P.rf[0], P.rf[1], Math.pow(u, 1.35));
            const M = body(P, ph, x, y);
            if (M[1] > -0.3 * r) continue;                       // lumps live on the body; edge lumps protrude <= 0.7 r
            cand.push({ x, y, r, u, h: h3(gx, gy, 4, P.seed), gx, gy });
        }
    cand.sort((a, b) => b.r - a.r || a.h - b.h);
    const cs = 2 * rmax, grid = new Map(), out = [];
    const near = (x, y, fn) => {
        const ix = Math.floor(x / cs), iy = Math.floor(y / cs);
        for (let j = iy - 1; j <= iy + 1; j++) for (let i = ix - 1; i <= ix + 1; i++) {
            const L = grid.get(i * 4096 + j);
            if (L) for (const o of L) if (fn(o) === false) return false;
        }
        return true;
    };
    const add = (o) => { const k = Math.floor(o.x / cs) * 4096 + Math.floor(o.y / cs); (grid.get(k) || grid.set(k, []).get(k)).push(o); out.push(o); };
    for (const c of cand)
        if (near(c.x, c.y, o => Math.hypot(c.x - o.x, c.y - o.y) >= P.pack * (c.r + o.r)))
            add({ x: c.x, y: c.y, r: c.r, u: c.u, layer: 0, group: groupOf(c.x, c.y), gx: c.gx, gy: c.gy });
    // back layer: smaller lumps where the front leaves a gap (the point is not under a front lump's inner 80 %)
    const front = out.length;
    for (const c of cand) {
        const r = c.r * P.backR;
        let ok = near(c.x, c.y, o => !(o.layer === 0 && Math.hypot(c.x - o.x, c.y - o.y) < 0.8 * o.r) && !(o.layer === 1 && Math.hypot(c.x - o.x, c.y - o.y) < 0.9 * (r + o.r)));
        if (ok) add({ x: c.x, y: c.y, r, u: c.u, layer: 1, group: groupOf(c.x, c.y), gx: c.gx + 9001, gy: c.gy });
    }
    // floret heat rank (round 5, P.floRank): the florets that carry lumps, ordered by their hash, get evenly
    // spaced values in 0..1, so every flipbook has its share of hot and cool florets (a hash alone left one
    // EXPLO flipbook with all of its ~8 florets hot)
    const fu = flo.map((f, i) => h2(i, 3, P.seed));
    if (P.floRank) {
        const used = [...new Set(out.map(o => o.group))].sort((a, b) => fu[a] - fu[b] || a - b);
        used.forEach((g, r) => { fu[g] = (r + 0.5) / used.length; });
    }
    const res = { lumps: out, front, florets: flo.length, flo, fu };
    packCache.set(key, res);
    return res;
}
// All lumps of one cell at frame k: [c0x, c0y, rho0, layer | cx, cy, rho, z | brightness, id, surv, group]
function cellLumps(P, ph) {
    const out = [], k = P.k, ls = P.seed, { lumps, flo: fc, fu } = packLumps(P, ph);
    for (const L of lumps) {
        const { gx, gy } = L, c0x = L.x, c0y = L.y, rho0 = L.r, big = (L.r / P.rb - P.rf[0]) / (P.rf[1] - P.rf[0]);
        const M = body(P, ph, c0x, c0y);
        // boil: each lump wanders a little, pulses, churns in depth and brightness, smoothly in k
        const p4 = TAU * h3(gx, gy, 5, ls), w = lerp(0.09, 0.21, h3(gx, gy, 6, ls));
        const mob = 0.10 * rho0 * (0.35 + 0.65 * M[2]);         // lumps on the outline move least
        const cx = c0x + mob * (Math.cos(p4 + w * k) - Math.cos(p4)), cy = c0y + mob * (Math.sin(p4 + w * k) - Math.sin(p4));
        const rho = rho0 * (1 + 0.06 * (Math.sin(1.7 * p4 + 1.3 * w * k) - Math.sin(1.7 * p4)));
        // sunk into the body so it bulges 0.45-0.65 of its radius; big lumps stand out more; the back layer lower
        const z = M[0] - lerp(0.55, 0.35, big) * rho0 - 0.35 * rho0 * L.layer + 0.25 * rho0 * (Math.sin(2.3 * p4 + 0.8 * w * k) - Math.sin(2.3 * p4));
        // brightness: per lump (hot and cool lumps side by side, the GIF's mottle), per floret, churning in k;
        // the outline and the back layer cooler, big lumps a little hotter
        const V = P.lumpV;
        const own = lerp(V[0], 1.0, h3(gx, gy, 7, ls)), flo = lerp(P.floLo, 1.0, sstep(P.floT[0], P.floT[1], fu[L.group]));   // florets: hot or cool
        // each floret is one dome: its middle lumps hottest, the lumps toward its border cooler
        const F = fc[L.group], dF = Math.hypot(c0x - F[0], c0y - F[1]) / (P.floR * P.gs), fdome = lerp(P.floEdge, 1, clamp(1 - dF * dF, 0, 1));
        // boil: each lump churns a little (V[3]); with V[4] the whole floret (the GIF-sized lump) pulses too
        const pF = TAU * h2(L.group, 5, ls), wF = lerp(0.18, 0.40, h2(L.group, 6, ls));
        const churn = 1 + V[3] * (Math.sin(3.1 * p4 + lerp(0.22, 0.55, h3(gx, gy, 8, ls)) * k) - Math.sin(3.1 * p4))
                        + V[4] * (Math.sin(pF + wF * k) - Math.sin(pF));
        // round 7 (EXPLO, FUME): bgain < 1 lifts the lumps so a hot floret's lumps reach full heat (the dome, not the
        // product of the factors, now shapes each lump); GOURD keeps 1
        const bf = Math.min(1, own * flo * fdome * churn * lerp(0.85, 1, Math.sqrt(M[2])) * (1 - V[1] * L.layer) * lerp(1 - V[2], 1 + V[2], big) / (P.bgain || 1));
        out.push([c0x, c0y, rho0, L.layer, cx, cy, rho, z, bf, h3(gx, gy, 9, ls), h3(gx, gy, 10, ls), L.group]);
    }
    return out;
}
// cell px -> fire coordinates (cluster: cell units; gourd: length units)
function toQ(P, i, j) {
    return P.shape === 2 ? [(i / 128 - 1) * GOURD_ASPECT * 128 / 240, (j - 8) / 240] : [i / 128 - 1, j / 128 - 1];
}
function circleHitsRect(x, y, r, x0, y0, x1, y1) {
    const dx = Math.max(x0 - x, 0, x - x1), dy = Math.max(y0 - y, 0, y - y1);
    return dx * dx + dy * dy <= r * r;
}

// ---------------------------------------------------------------- noise texture (CPU, shader input)
// 256 x 256 tileable value-noise fbm in 4 channels (R, G: 5 octaves; B: 4; A: 2, smooth), base lattice period 8
// (32 px), each octave twice the frequency, normalised by the weight sum: range 0..1, mean 0.5, the statistics
// of a GLSL value-noise fbm. The shaders sample it with hardware bilinear filtering and REPEAT wrap, so a field
// of f lattice cells per unit is nz(x * f / 8). Uploaded as RGBA16F (filterable in WebGL2), so derivatives
// taken from it (the smoke shading) stay smooth.
const NOISE_N = 256, NOISE_OCT = [5, 5, 4, 2];
function noiseField() {
    const N = NOISE_N, out = new Float32Array(N * N * 4), fx = new Float32Array(N), ix = new Int32Array(N);
    for (let ch = 0; ch < 4; ch++) {
        let amp = 0.5, norm = 0;
        for (let o = 0; o < NOISE_OCT[ch]; o++) {
            const per = 8 << o, cpx = N / per, lat = new Float32Array(per * per), seed = 0x51ed + ch * 101 + o * 7;
            for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) lat[j * per + i] = h2(i, j, seed);
            for (let x = 0; x < N; x++) { const u = x / cpx, i = Math.floor(u), t = u - i; ix[x] = i; fx[x] = t * t * (3 - 2 * t); }
            for (let y = 0; y < N; y++) {
                const r0 = ix[y] * per, r1 = ((ix[y] + 1) % per) * per, ty = fx[y];
                for (let x = 0; x < N; x++) {
                    const i0 = ix[x], i1 = (i0 + 1) % per, tx = fx[x];
                    const a = lat[r0 + i0] + (lat[r0 + i1] - lat[r0 + i0]) * tx, b = lat[r1 + i0] + (lat[r1 + i1] - lat[r1 + i0]) * tx;
                    out[(y * N + x) * 4 + ch] += amp * (a + (b - a) * ty);
                }
            }
            norm += amp; amp *= 0.5;
        }
        for (let p = ch; p < out.length; p += 4) out[p] /= norm;
    }
    return out;
}

// ---------------------------------------------------------------- misc cells: CPU-side geometry (uniforms)
const LIGHT = (() => { const l = [-0.6, 0.6, 0.6], n = Math.hypot(...l); return l.map(v => v / n); })();
const R0J = 0.9375;
// ROCK k: a 6-9-gon (counter-clockwise), facets fanned from an apex toward the light; -> 16 vec4 + count
function rockGeometry(k) {
    const sides = 6 + (k % 4), rot = k * 0.7 + 0.3, st = TAU / sides, V = new Float32Array(64);
    const ang = i => i * st + rot + 0.35 * st * (h2(i, k, 78) - 0.5);
    const vert = i => { const a = ang(i % sides), r = lerp(0.55, 0.82, h2(i % sides, k, 77)) * R0J; return [r * Math.cos(a), r * Math.sin(a)]; };
    const A = [-0.10 + 0.05 * (h2(k, 1, 79) - 0.5), 0.09 + 0.05 * (h2(k, 2, 79) - 0.5)];
    for (let i = 0; i < sides; i++) {
        const vi = vert(i), vj = vert(i + 1);
        let mx = 0.5 * (vi[0] + vj[0]) - A[0], my = 0.5 * (vi[1] + vj[1]) - A[1];
        const ml = Math.hypot(mx, my) || 1, g = lerp(0.5, 1.3, h2(i, k, 76));
        mx = mx / ml * g; my = my / ml * g;
        const nl = Math.hypot(mx, my, 1), shade = 0.22 + 0.78 * Math.max(0, (mx * LIGHT[0] + my * LIGHT[1] + LIGHT[2]) / nl);
        V.set([vi[0], vi[1], shade, 0], i * 4);
    }
    V.set([A[0], A[1], 0, 0], 60);
    return { V, n: sides };
}
// WARP: 9 small 4-point stars (cx, cy, size) and 6 broken arcs (radius, start angle, length, index)
function warpGeometry() {
    const V = new Float32Array(64);
    for (let i = 0; i < 9; i++) V.set([(h2(i, 1, 90) * 2 - 1) * 0.60, (h2(i, 2, 90) * 2 - 1) * 0.60, lerp(0.05, 0.11, h2(i, 3, 90)), 0], i * 4);
    for (let i = 0; i < 6; i++) V.set([lerp(0.35, 0.78, h2(i, 4, 90)), TAU * h2(i, 5, 90), lerp(0.5, 1.5, h2(i, 6, 90)), i], (9 + i) * 4);
    return { V, n: 15 };
}

// ---------------------------------------------------------------- bake shaders (GLSL ES 3.00)
// Kept small on purpose: ANGLE's D3D11 back end (fxc) spends ~100-300 ms per noise loop or hashed loop in a
// fragment shader. Noise is one texture fetch; per-lump and per-vertex data come in as uniforms.
const VS = `#version 300 es
in vec2 position;
void main() { gl_Position = vec4( position, 0.0, 1.0 ); }`;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D uFbm;     // 256 x 256 tileable fbm (REPEAT, LINEAR): R, G 5 octaves, B 4, A 2 (smooth)
uniform vec2 uOrigin;             // the cell's lower-left pixel in the target
uniform int uCell;
uniform int uZ;                   // always 0: added to loop bounds so the D3D compiler keeps real loops
out vec4 oColor;
#define PI  3.14159265359
#define TAU 6.28318530718
const float R0 = 0.9375;          // content disc radius (120 px) in cell units (128 px = 1)
const float PXU = 1.0 / 128.0;    // one texel in cell units
vec4 nz( vec2 uv ) { return textureLod( uFbm, uv, 0.0 ); }
float st( float n, float g ) { return clamp( ( n - 0.5 ) * g + 0.5, 0.0, 1.0 ); }   // stretch an fbm value about 0.5
float along( vec2 lp ) { return clamp( ( lp.y - 8.0 ) / 240.0, 0.0, 1.0 ); }       // long cells: 0 at the foot, 1 at the top
`;

// ---- fire: EXPLO, FUME, GOURD (drawn per tile; the lumps come in as uniforms)
const FS_FIRE = HEAD + `
#define MAXL ${MAXL}
uniform vec4 uLs[ MAXL ];   // frame-0 centre xy, frame-0 radius, layer (0 front, 1 back)
uniform vec4 uLa[ MAXL ];   // this frame's centre xy, radius, base height z
uniform vec4 uLb[ MAXL ];   // brightness factor, id, survival, floret (group) index
uniform int uNL;
uniform vec4 uP0;           // rb (mean lump radius), aa, crustW, dome exponent
uniform vec4 uP1;           // creaseD, round 7: crevice floor of the lump domes (EXPLO, FUME), frame k, shape (0 / 1 cluster, 2 gourd)
uniform vec4 uP2;           // creaseW, merge (saddle fill within a floret, 0..1), pocketG, warp
uniform vec4 uP3;           // contrast curve low / high, valley depth, coverage left at the outer edge of the rim crust
uniform vec4 uP4;           // round 5: sub-lump sag depth, 1 - U where it is reached, reach of the brightness weights (x radius)
uniform vec4 uP5;           // crease-depth noise frequency, heat of a lump edge facing a pocket
uniform vec4 uP6;           // floret crease width, floret valley width (round 5, cell units), heat left at the rim crust's edge, pocket heat
uniform vec4 uB0;          // cluster: lobes, outer, depth; gourd: lean in w
uniform vec4 uB1;           // cluster phases xyz; gourd variant in w
uniform vec2 uSeedOff;      // per cell type noise offset
uniform float uAspect;

float sdCapsule( vec2 p, float y0, float y1, float r ) { return length( vec2( p.x, p.y - clamp( p.y, y0, y1 ) ) ) - r; }
float smin( float a, float b, float k ) { float h = clamp( 0.5 + 0.5 * ( b - a ) / k, 0.0, 1.0 ); return mix( b, a, h ) - k * h * ( 1.0 - h ); }
// = body() in JS: front height, signed distance, facing
vec3 bodyGourd( vec2 q ) {
  vec3 o;
  {
    vec2 qn = vec2( q.x - uB0.w * max( q.y - 0.4, 0.0 ), q.y );
    float ball = length( q - vec2( 0.0, 0.225 ) ) - 0.200;
    float neck = sdCapsule( qn, 0.47, 0.60, 0.112 + 0.008 * uB1.w );
    float cap  = sdCapsule( qn, 0.68, 0.86, 0.086 - 0.006 * uB1.w );
    float sd = smin( smin( ball, neck, 0.03 ), cap, 0.025 );
    float r = mix( 0.200, 0.10, smoothstep( 0.35, 0.65, q.y ) );
    float Hh = sd < 0.0 ? sqrt( max( 0.0, -sd * ( 2.0 * r + sd ) ) ) : 0.0;
    o = vec3( Hh, sd, clamp( Hh / r, 0.0, 1.0 ) );
  }
  return o;
}
vec3 bodyCluster( vec2 q ) {
  vec3 o;
  {
    float r = length( q ), th = atan( q.y, q.x );
    float lobes = 1.0 - pow( abs( cos( 0.5 * uB0.x * th + uB1.x ) ), 0.6 );
    float R = uB0.y * ( 1.0 + 0.06 * cos( 2.0 * th + uB1.y ) + 0.04 * cos( 3.0 * th + uB1.z ) ) - uB0.z * lobes;
    float t = R * R - r * r, Hh = t > 0.0 ? sqrt( t ) : 0.0;
    o = vec3( Hh, r - R, clamp( Hh / R, 0.0, 1.0 ) );
  }
  return o;
}
#if defined( GOURD )
  #define IS_GOURD true
  vec3 bodyAt( vec2 q ) { return bodyGourd( q ); }
#elif defined( CLUSTER )
  #define IS_GOURD false
  vec3 bodyAt( vec2 q ) { return bodyCluster( q ); }
#else
  #define IS_GOURD ( uP1.w > 1.5 )
  vec3 bodyAt( vec2 q ) { return IS_GOURD ? bodyGourd( q ) : bodyCluster( q ); }
#endif

void main() {
  vec2 lp = gl_FragCoord.xy - uOrigin, p = lp / 128.0 - 1.0;
  bool gd = IS_GOURD;
  vec2 q = gd ? vec2( p.x * uAspect * 128.0 / 240.0, ( lp.y - 8.0 ) / 240.0 ) : p;
  float s = uP0.x, aa = uP0.y, crustW = uP0.z, domeP = uP0.w, creaseD = uP1.x, k = uP1.z;
  float creaseW = uP2.x, mergeD = uP2.y, pocketG = uP2.z;
  vec2 qs = q / ( 12.0 * s ) + uSeedOff;                    // one lump spacing (~1.5 rb) = one base lattice cell of the noise
  // a static domain warp: lump outlines become irregular blobs (the same in every frame, so the outline holds)
  vec2 wn = vec2( nz( qs * 1.0 + vec2( 0.31, 0.77 ) ).a, nz( qs * 1.0 + vec2( 0.69, 0.13 ) ).a );   // smooth (2 octaves)
  vec2 qw = q + ( uP2.w * s ) * 2.0 * ( vec2( st( wn.x, 2.2 ), st( wn.y, 2.2 ) ) - 0.5 );
  float e = clamp( ( k - 20.0 ) / 11.0, 0.0, 1.0 );        // erosion over frames 21-31
  // the heat field: every lump is a hot dome b (1 - (d / r)^2)^p. One pass keeps the hottest lump (v1, its
  // floret f1), the runner-up (vs, fs) and the hottest lump of ANY OTHER floret (v2; exact: a stale value of
  // f1 can never beat the old top it was compared with). Lumps of one floret merge (their saddle fills in);
  // where another floret is as hot (v2 ~ v1) there is a narrow dark crease. (GOURD: round 4 as it was.)
  float v1 = 0.0, vs = 0.0, v2 = 0.0, f1 = -1.0, fs = -2.0, f2 = -3.0, inS = -1e3, inA = -1e3;
#ifndef GOURD
  // round 5 (EXPLO, FUME): brightness and id averaged with weights that reach past the lump edge (ws, wb, wi),
  // a smooth max of the lump domes (su), and a ranking by dome height (the lump's base z + a spherical cap):
  // d1 the top lump, its floret g1; d2 the top lump of any OTHER floret, g2. A lump lower on the body is
  // overlapped by its higher neighbour, so a seam is an arc around the lower one (cauliflower), not the
  // straight bisector of two equal discs; the floret creases get a width in texels.
  float ws = 0.0, wb = 0.0, wi = 0.0, su = 0.0, d1 = -1e3, d2 = -1e3, g1 = -1.0, g2 = -3.0;
#endif
  int best = -1;
  for ( int i = 0; i < uNL; i++ ) {
    vec4 ls = uLs[ i ], la = uLa[ i ], lb = uLb[ i ];
    inS = max( inS, ls.z - length( qw - ls.xy ) );
    vec2 dv = qw - la.xy;
    float t2 = dot( dv, dv ) / ( la.z * la.z ), fl = lb.w;
    inA = max( inA, la.z * ( 1.0 - sqrt( t2 ) ) );
#ifndef GOURD
    float hi = la.w + la.z * ( t2 < 1.0 ? sqrt( 1.0 - t2 ) : 1.0 - sqrt( t2 ) );
    if ( hi > d1 ) {
      if ( fl != g1 && d1 > d2 ) { d2 = d1; g2 = g1; }
      d1 = hi; g1 = fl;
    } else if ( fl != g1 && hi > d2 ) { d2 = hi; g2 = fl; }
    float tk = t2 / ( uP4.z * uP4.z );   // the weights reach uP4.z x the radius: a hot floret fades into a cool one
    if ( tk < 1.0 ) { float wk = ( 1.0 - tk ) * ( 1.0 - tk ); ws += wk; wb += wk * lb.x; wi += wk * lb.y; }
#endif
    if ( t2 < 1.0 ) {
      float sh = pow( 1.0 - t2, domeP ), v = lb.x * sh;
#ifndef GOURD
      float cd = cos( 1.5707963 * sqrt( t2 ) ); cd *= cd;   // round 7: every lump a cos^2 dome (1 at its centre, 0 at its edge)
      su += cd * cd * cd * cd;
#endif
      if ( v > v1 ) {
        if ( fl != f1 && v1 > v2 ) { v2 = v1; f2 = f1; }
        vs = v1; fs = f1; v1 = v; f1 = fl; best = i;
      } else {
        if ( fl != f1 && v > v2 ) { v2 = v; f2 = fl; }
        if ( v > vs ) { vs = v; fs = fl; }
      }
    }
  }
  bool any = best >= 0;
  vec4 lbB = uLb[ max( best, 0 ) ];
  vec3 Mp = bodyAt( q );
  float inside = max( inS, -Mp.y - 0.01 );                  // the outline: frame-0 lumps plus the body
  float cov = smoothstep( -aa, aa, inside );
  vec4 n1 = nz( qs * 0.7 + k * vec2( 0.006, 0.004 ) );      // slow fields that drift over the frames (2-3 lumps across)
  vec4 n2 = nz( qs * 1.1 + 0.37 + k * vec2( -0.008, 0.012 ) );
  float G = uP6.w, R = 0.72, idB = 0.5, surv = 0.0, dm = 0.0;   // default: the body shows between the lumps
#ifndef GOURD
  idB = ( wi + 0.05 ) / ( ws + 0.1 );   // the lumps' id (boil phase), blended into 0.5 where no lump reaches: no step at a pocket
#endif
  if ( any ) {
    surv = lbB.z;
    float same = fs == f1 ? 1.0 : 0.0;
    dm = 1.0 - ( 1.0 - v1 ) * ( 1.0 - mergeD * same * vs );                        // a floret is one blob
#ifdef GOURD
    idB = lbB.y;
    // toward another floret (v2 -> v1) the heat sags (a broad valley: each floret reads domed) and ends in a
    // narrow dark crease where the two meet
    float rel = ( v1 - v2 ) / max( v1, 1e-3 ), h = dm;
    float crease = 1.0 - smoothstep( 0.0, creaseW, rel ), valley = 1.0 - smoothstep( 0.0, 0.75, rel );
    // creases are not a uniform net: each floret pair gets its own depth (some seams almost merge) and the
    // depth wanders along the seam
    float pr = fract( ( f1 + f2 ) * 0.6180339 + f1 * f2 * 0.0137 );
    crease *= mix( 0.15, 1.0, smoothstep( 0.25, 0.6, pr ) ) * mix( 0.45, 1.0, st( nz( qs * uP5.x + vec2( 0.17, 0.59 ) ).b, 2.2 ) );
    float x = h * ( 1.0 - uP3.z * valley );
    // a hard contrast curve: hot cream tops and salmon valleys, few mid tones
    G = mix( pocketG, 1.0, smoothstep( uP3.x, uP3.y, x ) ) * ( 1.0 - creaseD * crease );
    R = mix( 0.86, 1.0, dm );
#endif
  }
#ifndef GOURD
  {
    R = 1.0;   // round 7: the pockets are opaque too (at 72 % they showed the sprite behind as specks and holes)
    // round 7 (EXPLO, FUME): a mottled field of soft lump domes, no outlines. Every lump is a cos^2 dome; U, a
    // smooth max of the domes, is 1 at a lump centre and falls over the whole radius into the crevice between
    // lumps (no step, no ring). The heat of the lumps (hot and cool lumps and florets side by side) is averaged
    // with weights that reach uP4.z radii, so it changes inside the crevices, where the dome is already low. The
    // same formula runs in the pockets (U = 0 there), so a lump edge never steps into a pocket.
    // the floor uP1.y keeps U from reaching 0 along a narrow gap between two lumps (a thin dark line on screen):
    // the crevices become broad, flat-bottomed salmon valleys between the cream dome tops
    float U = min( 1.0, sqrt( sqrt( su + uP1.y * uP1.y * uP1.y * uP1.y ) ) );
    float hw = ( wb + uP6.w * 0.02 ) / ( ws + 0.02 );          // far from every lump: the pocket heat
    float h = hw * ( 1.0 - uP4.x * ( 1.0 - pow( U, uP4.y ) ) );
    // between florets: a broad, shallow valley and a faint, wide crease (no contour line)
    float crease = 1.0 - smoothstep( 0.0, uP6.x, d1 - d2 ), valley = 1.0 - smoothstep( 0.0, uP6.y, d1 - d2 );
    float pr = fract( ( g1 + g2 ) * 0.6180339 + g1 * g2 * 0.0137 );
    crease *= mix( 0.15, 1.0, smoothstep( 0.25, 0.6, pr ) ) * mix( 0.45, 1.0, st( nz( qs * uP5.x + vec2( 0.17, 0.59 ) ).b, 2.2 ) );
    float x = h * ( 1.0 - uP3.z * valley );
    G = mix( pocketG, 1.0, clamp( ( x - uP3.x ) / ( uP3.y - uP3.x ), 0.0, 1.0 ) ) * ( 1.0 - creaseD * crease );
  }
#endif
  G *= mix( 0.80, 1.0, st( n1.a, 2.2 ) );                    // hot and cool patches that drift
#ifdef GOURD
  G *= mix( 0.84, 1.0, st( nz( qs * 4.0 + k * vec2( 0.021, -0.017 ) ).g, 1.9 ) );   // fine mottling
  // rim crust: G -> uP6.z over the outer band of the outline; a lump edge facing a pocket darkens a little
  G *= mix( uP6.z, 1.0, smoothstep( 0.30 * crustW, crustW, inside ) ) * mix( uP5.y, 1.0, smoothstep( 0.0, 0.5 * crustW, inA ) );
#else
  // round 7: fine grain, 2 octaves of smooth value noise (uP5.w lattice cells per cell unit, the second octave at
  // twice that and half the amplitude): +-uP4.w * 0.67 and +-uP4.w * 0.33 of heat, drifting slowly over the frames
  G += uP4.w * 2.0 * ( nz( p * ( uP5.w / 8.0 ) + 0.29 * uSeedOff + k * vec2( 0.013, -0.009 ) * uP5.z ).a - 0.5 );
  // the rim: a soft heat gradient over the outer crustW (at most 1 - uP6.z darker at the very edge); the dark
  // outline of the column is COLUMN's CRUST group, not every sprite's rim
  G *= mix( uP6.z, 1.0, smoothstep( 0.0, crustW, inside ) );
#endif
  // frames 21-31: holes open in the pockets and the weak lumps first, then the rest thins to ragged wisps
  if ( e > 0.0 ) {
    float n = st( n2.r, 2.6 );
    float S = any ? 0.30 * surv + 0.20 * dm + 0.50 * n : 0.5 * n;
    float thr = e * 0.97;
    cov *= smoothstep( thr - 0.10, thr + 0.04, S );
    R *= 1.0 - 0.55 * e * e;                                // what remains thins to smoke
    G *= 1.0 - 0.6 * e;
  }
  // the boil noises (round 6): the sprite shader adds boil x (0.25 sin 2pi(2B + 1.6t) + 0.25 sin 2pi(2A - 1.1t))
  // to T, so B and A must change gently: a sweep of a whole period over a few texels draws a bright contour
  // line at every sine peak (round 5's pale "plastic wrap" seams). Both stay within 0.5 +- 0.25, no clip.
  float B = 0.5 + 0.12 * ( idB - 0.5 ) + 0.40 * ( nz( qs * 0.7 ).a - 0.5 );
  float A = 0.5 + 0.45 * ( nz( qs * 0.55 + vec2( 0.53, 0.21 ) ).a - 0.5 );
  // the rim crust stays mostly opaque (uP3.w at its outer edge): a soft darker rim over the fire behind, not a
  // see-through band that shows the hotter sprite behind it as a pale line
  R *= cov * mix( uP3.w, 1.0, smoothstep( 0.0, crustW, inside ) );
  if ( gd ) R *= ( 1.0 - smoothstep( R0 - 0.02, R0, abs( p.x ) ) ) * smoothstep( -0.012, 0.0, q.y ) * ( 1.0 - smoothstep( 1.0, 1.012, q.y ) );
  else R *= 1.0 - smoothstep( R0 - 0.02, R0, length( p ) );
  oColor = clamp( vec4( R, G, B, A ), 0.0, 1.0 );
}`;

// ---- smoke puffs 64-67: fbm(3p)(1 - r^2), shade lit from the upper left
const FS_SMOKE = HEAD + `
float smokeH( vec2 p, vec2 o ) { return nz( p * ( 2.7 / 8.0 ) + o ).r * ( 1.0 - dot( p, p ) / ( R0 * R0 ) ) * 1.7; }
void main() {
  vec2 lp = gl_FragCoord.xy - uOrigin, p = lp / 128.0 - 1.0;
  float ci = float( uCell - 64 );
  vec2 o = vec2( 0.13 + ci * 0.29, 0.41 + ci * 0.53 );
  float r = length( p ) / R0, e = 2.0 * PXU;
  float h = smokeH( p, o );
  float hx = smokeH( p + vec2( e, 0.0 ), o ) - smokeH( p - vec2( e, 0.0 ), o );
  float hy = smokeH( p + vec2( 0.0, e ), o ) - smokeH( p - vec2( 0.0, e ), o );
  vec3 n = normalize( vec3( -hx / ( 2.0 * e ) * 0.25, -hy / ( 2.0 * e ) * 0.25, 1.0 ) );
  vec3 L = normalize( vec3( -0.6, 0.6, 0.55 ) );
  float shade = ( 0.42 + 0.58 * max( 0.0, dot( n, L ) ) ) * mix( 0.78, 1.0, smoothstep( 0.15, 0.7, h ) );
  float cov = smoothstep( 0.16, 0.52, h ) * ( 1.0 - smoothstep( 0.96, 1.0, r ) );
  oColor = clamp( vec4( cov, shade, st( nz( p * 0.6 + o ).a, 2.0 ), st( nz( p * 0.6 + o + 0.5 ).a, 2.0 ) ), 0.0, 1.0 );
}`;

// ---- the other cells 68-93 (uV / uN: per-cell geometry from the CPU for ROCK and WARP)
const FS_MISC = HEAD + `
uniform vec4 uV[ 16 ];
uniform int uN;
float cross2( vec2 a, vec2 b ) { return a.x * b.y - a.y * b.x; }
#ifdef MISC_A
vec4 starCell( vec2 p, int n ) {            // n-spike flare with a small core
  float r = length( p ) / R0, v = exp( -pow( r / 0.07, 2.0 ) ) + 0.35 * exp( -pow( r / 0.22, 2.0 ) );
  for ( int i = 0; i < 6 + uZ; i++ ) {
    if ( i >= n / 2 ) break;
    float a = float( i ) * PI / float( n / 2 ) + PI * 0.5;
    vec2 u = vec2( cos( a ), sin( a ) );
    float al = abs( dot( p, u ) ) / R0, perp = abs( cross2( p, u ) ) / R0;
    v = max( v, exp( -pow( perp / mix( 0.022, 0.006, al ), 2.0 ) ) * pow( max( 0.0, 1.0 - al ), 2.2 ) );
  }
  return vec4( clamp( v, 0.0, 1.0 ) * ( 1.0 - smoothstep( 0.96, 1.0, r ) ), 1.0, 0.0, 0.0 );
}
vec4 rayCell( vec2 p, vec2 lp ) {           // thin streak along +v: bright foot, soft wispy top, exp(-(u/0.22)^2) across
  float t = along( lp );
  float x = p.x - 0.06 * ( st( nz( vec2( 0.05, t * 0.375 ) ).a, 2.0 ) - 0.5 ) * t;
  float across = exp( -pow( x / 0.22, 2.0 ) );
  float foot = smoothstep( 0.0, 0.04, t ) * pow( 1.0 - t, 0.6 );
  float wisp = mix( 1.0, smoothstep( 0.25, 0.75, st( nz( vec2( x * 3.0, t * 7.0 ) / 8.0 + 0.31 ).b, 1.6 ) ), smoothstep( 0.45, 1.0, t ) );
  float a = across * foot * wisp * ( 0.82 + 0.3 * st( nz( vec2( x * 2.0, t * 12.0 ) / 8.0 + 0.63 ).g, 1.6 ) ) * ( 1.0 - smoothstep( 0.9, 1.0, abs( p.x ) / R0 ) );
  return vec4( clamp( a, 0.0, 1.0 ), 1.0, 0.0, 0.0 );
}
vec4 fireStreakCell( vec2 p, vec2 lp ) {    // FireStreak7: wide at the foot, half-width 0.35 (1 - v)^0.7; G: white core, orange edge
  float t = along( lp ), u = abs( p.x ) / R0;
  float w = 0.35 * pow( 1.0 - t, 0.7 ) + 0.012;
  float fl = 0.85 + 0.3 * st( nz( vec2( 0.11, t * 1.2 ) ).g, 1.8 );
  float a = smoothstep( w, 0.3 * w, u ) * smoothstep( 0.0, 0.04, t ) * fl;
  float core = smoothstep( 0.5 * w, 0.0, u );
  return vec4( clamp( a, 0.0, 1.0 ), clamp( mix( 0.18, 1.0, core ) * fl, 0.0, 1.0 ), 0.0, 0.0 );
}
vec4 ringCell( vec2 p ) {                   // thin bright rim at r 0.88
  float r = length( p ) / R0, th = atan( p.y, p.x );
  float a = exp( -pow( ( r - 0.88 ) / 0.045, 2.0 ) ) + 0.4 * smoothstep( 0.45, 0.85, r ) * ( 1.0 - smoothstep( 0.88, 0.95, r ) );
  a *= 0.6 + 0.4 * st( nz( vec2( cos( th ), sin( th ) ) * 0.45 + r * 0.06 + 0.2 ).b, 2.0 );
  return vec4( clamp( a, 0.0, 1.0 ) * ( 1.0 - smoothstep( 0.97, 1.0, r ) ), 1.0, 0.0, 0.0 );
}
#endif
#ifdef MISC_B
vec4 rockCell( vec2 p, int k ) {            // a 6-9-gon chip (vertices and facet shades from the CPU), lit from the upper left
  vec2 A = uV[ 15 ].xy;
  float sd = -1e3, shade = 0.5;
  for ( int i = 0; i < 9 + uZ; i++ ) {
    if ( i >= uN ) break;
    int j = i + 1 < uN ? i + 1 : 0;
    vec2 vi = uV[ i ].xy, vj = uV[ j ].xy, ed = vj - vi;
    sd = max( sd, dot( p - vi, normalize( vec2( ed.y, -ed.x ) ) ) );
    if ( cross2( vi - A, p - A ) >= 0.0 && cross2( ed, p - vi ) >= 0.0 && cross2( A - vj, p - vj ) >= 0.0 ) shade = uV[ i ].z;
  }
  float cov = smoothstep( 1.2 * PXU, -1.2 * PXU, sd );
  shade *= 0.9 + 0.2 * st( nz( p * 1.75 + float( k ) * 0.23 ).r, 2.0 );
  return vec4( cov, clamp( shade, 0.0, 1.0 ), 0.0, 0.0 );
}
vec4 pearlCell( vec2 p, int f ) {           // a hot puff that swells a little and cools over 8 frames (core <= 0.3, halo to 0.5)
  float ff = float( f ) / 7.0, r = length( p ), th = atan( p.y, p.x );
  float wob = 1.0 + 0.10 * ( st( nz( vec2( cos( th ), sin( th ) ) * 0.12 + ff * 0.05 + 0.4 ).a, 2.0 ) - 0.5 );
  float rc = ( 0.22 + 0.08 * ff ) * wob;
  float a = max( 1.0 - smoothstep( rc - 0.05, rc + 0.02, r ), 0.55 * ( 1.0 - smoothstep( rc, 0.5, r ) ) ) * ( 1.0 - 0.45 * ff );
  float heat = ( 0.45 + 0.55 * exp( -pow( r / max( rc, 0.05 ), 2.0 ) ) ) * ( 1.0 - 0.62 * ff );
  return vec4( clamp( a, 0.0, 1.0 ), clamp( heat, 0.0, 1.0 ), 0.0, 0.0 );
}
vec4 flameCell( vec2 p, vec2 lp, int k ) {  // teardrop tongue along +v: hot base, cooler tip
  float t = along( lp ), x = p.x / R0, fk = float( k );
  float wdt = 0.45 * ( 1.1 - t ) * ( 0.85 + 0.1 * fk );
  float qn = length( vec2( x / max( wdt, 0.02 ), ( t - 0.25 ) * 1.6 ) ) + 0.3 * ( st( nz( vec2( x * 3.0, t * 2.0 - fk * 1.7 ) / 8.0 + fk * 0.17 ).r, 1.8 ) - 0.5 );
  float a = ( 1.0 - smoothstep( 0.6, 1.0, qn ) ) * smoothstep( 0.0, 0.08, t ) * ( 1.0 - smoothstep( 0.92, 1.0, t ) );
  return vec4( clamp( a, 0.0, 1.0 ), clamp( 1.0 - 0.9 * qn, 0.0, 1.0 ) * mix( 1.0, 0.45, t ), 0.0, 0.0 );
}
vec4 warpCell( vec2 p ) {                   // small 4-point stars and broken jagged arcs: the blue-white crackle
  float r = length( p ) / R0, v = exp( -30.0 * r * r );
  for ( int i = 0; i < 9 + uZ; i++ ) {
    vec4 S = uV[ i ];
    vec2 d = p - S.xy;
    float sz = S.z;
    v = max( v, exp( -dot( d, d ) / ( sz * sz * 0.04 ) )
              + 0.7 * ( exp( -pow( d.x / ( sz * 0.10 ), 2.0 ) - pow( d.y / sz, 2.0 ) ) + exp( -pow( d.y / ( sz * 0.10 ), 2.0 ) - pow( d.x / sz, 2.0 ) ) ) );
  }
  float th = atan( p.y, p.x );
  for ( int i = 9; i < 15 + uZ; i++ ) {
    vec4 Ar = uV[ i ];
    float a = mod( th - Ar.y, TAU );
    float on = smoothstep( 0.0, 0.12, a ) * ( 1.0 - smoothstep( Ar.z - 0.12, Ar.z, a ) );
    float jag = Ar.x + 0.05 * ( st( nz( vec2( a * 0.875, Ar.w * 0.39 ) ).a, 2.0 ) - 0.5 );
    v = max( v, on * exp( -pow( ( r - jag ) / 0.012, 2.0 ) ) );
  }
  return vec4( clamp( v, 0.0, 1.0 ) * ( 1.0 - smoothstep( 0.95, 1.0, r ) ), 1.0, 0.0, 0.0 );
}
#endif
#ifdef MISC_A
vec4 sparkCell( vec2 p, vec2 lp ) {         // capsule along +v, hot head at v 0.85
  float t = along( lp );
  float wdt = 0.22 * mix( 0.45, 1.0, smoothstep( 0.0, 0.8, t ) );
  float a = exp( -pow( p.x / wdt, 2.0 ) ) * smoothstep( 0.0, 0.10, t ) * ( 1.0 - smoothstep( 0.90, 0.99, t ) );
  float heat = max( exp( -pow( ( t - 0.85 ) / 0.16, 2.0 ) ), 0.35 * t ) * exp( -pow( p.x / ( 0.7 * wdt ), 2.0 ) );
  return vec4( clamp( a, 0.0, 1.0 ), clamp( heat, 0.0, 1.0 ), 0.0, 0.0 );
}
#endif
void main() {
  vec2 lp = gl_FragCoord.xy - uOrigin, p = lp / 128.0 - 1.0;
  int c = uCell;
  vec4 o = vec4( 0.0 );
  float r = length( p ) / R0;
#ifdef MISC_A
  if ( c == 68 ) o = vec4( exp( -6.0 * r * r ) * ( 1.0 - smoothstep( 0.95, 1.0, r ) ), 1.0, 0.0, 0.0 );          // GLOW
  else if ( c == 69 ) o = starCell( p, 4 );                                                               // STAR4
  else if ( c == 70 ) o = starCell( p, 6 );                                                               // STAR6
  else if ( c == 71 ) o = rayCell( p, lp );                                                               // RAY
  else if ( c == 72 ) o = fireStreakCell( p, lp );                                                        // FIRESTREAK
  else if ( c == 73 ) o = ringCell( p );                                                                  // RING
  else if ( c == 91 ) {                                                                                   // DOT: hard 25 px core, soft halo to 120 px
    float d = length( p );
    o = vec4( max( 1.0 - smoothstep( 0.18, 0.205, d ), 0.35 * exp( -8.0 * r * r ) * ( 1.0 - smoothstep( 0.9, 1.0, r ) ) ), 1.0, 0.0, 0.0 );
  }
  else if ( c == 92 ) o = nz( lp / 256.0 );                                                               // NOISE: the tileable fbm itself
  else if ( c == 93 ) o = sparkCell( p, lp );                                                             // SPARK
#endif
#ifdef MISC_B
  if ( c < 78 ) o = rockCell( p, c - 74 );                                                           // ROCK 74-77
  else if ( c < 86 ) o = pearlCell( p, c - 78 );                                                          // PEARL 78-85
  else if ( c < 90 ) o = flameCell( p, lp, c - 86 );                                                      // FLAME 86-89
  else if ( c == 90 ) o = warpCell( p );                                                                  // WARP
#endif
  oColor = clamp( o, 0.0, 1.0 );
}`;


// ---------------------------------------------------------------- ramps (CPU)
function rampData(rows) {
    const data = new Uint8Array(RAMP_W * RAMP_ROWS * 4);
    const cl = (x) => (x < 0 ? 0 : x > 255 ? 255 : Math.round(x));
    for (let row = 0; row < RAMP_ROWS; row++) {
        const given = rows && rows[row] && rows[row].length ? rows[row] : null;
        const stops = (given || DEFAULT_RAMPS[row]).slice().sort((a, b) => a[0] - b[0]);
        for (let i = 0; i < RAMP_W; i++) {
            const T = i / (RAMP_W - 1) * TMAX;   // texel i is sampled at u = (i + 0.5) / 256 <=> T = i / 255 * 1.25
            let a = stops[0], b = stops[0], f = 0;
            if (T >= stops[stops.length - 1][0]) a = b = stops[stops.length - 1];
            else if (T > stops[0][0]) {
                let k = 1;
                while (stops[k][0] < T) k++;
                a = stops[k - 1]; b = stops[k]; f = (T - a[0]) / Math.max(1e-9, b[0] - a[0]);
            }
            const L = (j, d) => (a[j] ?? d) + ((b[j] ?? d) - (a[j] ?? d)) * f;
            const o = (row * RAMP_W + i) * 4;
            data[o] = cl(L(1, 255)); data[o + 1] = cl(L(2, 255)); data[o + 2] = cl(L(3, 255));
            data[o + 3] = cl(L(4, 1) / 4 * 255);   // A = brightness / 4
        }
    }
    return data;
}
function rampTexture(data) {
    const t = new THREE.DataTexture(data, RAMP_W, RAMP_ROWS, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = false; t.flipY = false;
    t.needsUpdate = true;
    return t;
}

// ---------------------------------------------------------------- the bake (raw WebGL2 on the renderer's context)
// Five small programs (fire, gourd, smoke, misc A, misc B) compile in parallel (KHR_parallel_shader_compile; ANGLE
// runs them on worker threads) while the CPU builds the noise texture and the lump lists; then 66 x 4 fire tiles
// and 30 cells are drawn and the target is read back.
const withDefs = (src, ...defs) => src.replace('#version 300 es\n', '#version 300 es\n' + defs.map(d => `#define ${d}\n`).join(''));
const PROGRAMS = [['fire', withDefs(FS_FIRE, 'CLUSTER')], ['gourd', withDefs(FS_FIRE, 'GOURD')], ['smoke', FS_SMOKE], ['miscA', withDefs(FS_MISC, 'MISC_A')], ['miscB', withDefs(FS_MISC, 'MISC_B')]];
const UNIFORMS = ['uFbm', 'uOrigin', 'uCell', 'uZ', 'uLs', 'uLa', 'uLb', 'uNL', 'uP0', 'uP1', 'uP2', 'uP3', 'uP4', 'uP5', 'uP6', 'uB0', 'uB1', 'uSeedOff', 'uAspect', 'uV', 'uN'];
let info_gourd = null;
function fireTiles() {
    const fire = [];
    info_gourd = null;
    let maxPerTile = 0, truncated = 0, total = 0;
    for (const c of [...Array(64).keys(), 94, 95]) {
        const P = fireParams(c), ph = P.shape === 2 ? [0, 0, 0] : bodyPhases(P), L = cellLumps(P, ph);
        total += L.length;
        if (P.shape === 2) (info_gourd || (info_gourd = [])).push(L.filter(l => l[3] === 0).length + '+' + L.filter(l => l[3] === 1).length);
        const m = P.crustW + 2 * P.aa + 0.004 + 1.5 * P.warp * P.rb;    // the lumps are looked up at warped positions
        const tiles = [];
        for (let ty = 0; ty < PX / TILE; ty++) for (let tx = 0; tx < PX / TILE; tx++) {
            const a = toQ(P, tx * TILE, ty * TILE), b = toQ(P, (tx + 1) * TILE, (ty + 1) * TILE);
            const sel = L.filter(l => circleHitsRect(l[0], l[1], l[2] + m, a[0], a[1], b[0], b[1]) || circleHitsRect(l[4], l[5], l[6] * P.wReach + m, a[0], a[1], b[0], b[1]));   // (the brightness weights reach wReach x r)
            maxPerTile = Math.max(maxPerTile, sel.length);
            if (sel.length > MAXL) { truncated += sel.length - MAXL; sel.length = MAXL; }
            const ls = new Float32Array(MAXL * 4), la = new Float32Array(MAXL * 4), lb = new Float32Array(MAXL * 4);
            sel.forEach((l, i) => { ls.set(l.slice(0, 4), i * 4); la.set(l.slice(4, 8), i * 4); lb.set(l.slice(8, 12), i * 4); });
            tiles.push({ tx, ty, n: sel.length, ls, la, lb });
        }
        fire.push({ c, P, ph, tiles });
    }
    return { fire, maxPerTile, truncated, total, gourdLumps: info_gourd };
}
function bake(renderer, pixels, info) {
    const gl = renderer.getContext();
    if (typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) throw new Error('textures: the atlas bake needs WebGL2');
    const par = gl.getExtension('KHR_parallel_shader_compile');
    if (par && par.maxShaderCompilerThreadsKHR) par.maxShaderCompilerThreadsKHR(0xFFFFFFFF);   // as many compiler threads as the driver allows
    const made = { shaders: [], programs: [], textures: [], buffers: [], fbos: [], vaos: [] };
    const dither = gl.isEnabled(gl.DITHER);
    try {
        // 1. start the compiles; the CPU work below overlaps them
        const t0 = performance.now();
        const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); made.shaders.push(s); return s; };
        const vs = sh(gl.VERTEX_SHADER, VS);
        const progs = {};
        for (const [name, src] of PROGRAMS) {
            const fs = sh(gl.FRAGMENT_SHADER, src), p = gl.createProgram();
            gl.attachShader(p, vs); gl.attachShader(p, fs); gl.bindAttribLocation(p, 0, 'position'); gl.linkProgram(p);
            made.programs.push(p);
            progs[name] = { p, fs };
        }
        gl.flush();   // hand the compiles to the GPU process now, so they run while the CPU works
        // 2. CPU: the noise texture, the ROCK / WARP geometry and every fire cell's lumps in tile lists
        const t1 = performance.now();
        const noise = noiseField();
        info.noiseMs = performance.now() - t1;
        const rocks = [0, 1, 2, 3].map(rockGeometry), warp = warpGeometry();
        const { fire, maxPerTile, truncated, total, gourdLumps } = fireTiles();
        info.cpuMs = performance.now() - t1;
        Object.assign(info, { lumps: total, maxPerTile, truncated, gourdLumps });
        // 3. GPU objects
        const target = gl.createTexture(); made.textures.push(target);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, target);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H);
        const fbo = gl.createFramebuffer(); made.fbos.push(fbo);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
        const ntex = gl.createTexture(); made.textures.push(ntex);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, ntex);
        gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, NOISE_N, NOISE_N, 0, gl.RGBA, gl.FLOAT, noise);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        const vao = gl.createVertexArray(); made.vaos.push(vao);
        gl.bindVertexArray(vao);
        const vb = gl.createBuffer(); made.buffers.push(vb);
        gl.bindBuffer(gl.ARRAY_BUFFER, vb);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        for (const cap of [gl.BLEND, gl.DEPTH_TEST, gl.STENCIL_TEST, gl.SCISSOR_TEST, gl.CULL_FACE, gl.DITHER, gl.POLYGON_OFFSET_FILL, gl.SAMPLE_ALPHA_TO_COVERAGE, gl.SAMPLE_COVERAGE, gl.RASTERIZER_DISCARD]) gl.disable(cap);
        gl.colorMask(true, true, true, true);
        gl.viewport(0, 0, W, H);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        // 4 + 5. draw the cells program by program, cheapest compile first; the link query blocks only until that
        // program is ready, so the draws of the early programs overlap the compiles of the later ones
        const ready = (name) => {
            const pr = progs[name];
            if (pr.U) return pr;
            if (!gl.getProgramParameter(pr.p, gl.LINK_STATUS))
                throw new Error(`textures: bake program '${name}' failed: ${gl.getProgramInfoLog(pr.p)} ${gl.getShaderInfoLog(pr.fs)} ${gl.getShaderInfoLog(vs)}`);
            pr.U = {};
            for (const u of UNIFORMS) pr.U[u] = gl.getUniformLocation(pr.p, u);
            return pr;
        };
        const use = (pr, c, x, y) => {
            gl.useProgram(pr.p);
            gl.uniform1i(pr.U.uFbm, 1); gl.uniform1i(pr.U.uZ, 0); gl.uniform1i(pr.U.uCell, c);
            gl.uniform2f(pr.U.uOrigin, x, y);
        };
        const drawCell = (name, c) => {
            const pr = ready(name), x0 = (c % COLS) * PX, y0 = Math.floor(c / COLS) * PX;
            use(pr, c, x0, y0);
            const g = c >= 74 && c < 78 ? rocks[c - 74] : c === 90 ? warp : null;
            if (g && pr.U.uV) { gl.uniform4fv(pr.U.uV, g.V); gl.uniform1i(pr.U.uN, g.n); }
            gl.viewport(x0, y0, PX, PX);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        };
        const drawFire = ({ c, P, ph, tiles }) => {
            const F = ready(P.shape === 2 && progs.gourd ? 'gourd' : 'fire'), x0 = (c % COLS) * PX, y0 = Math.floor(c / COLS) * PX;
            use(F, c, x0, y0);
            gl.uniform4f(F.U.uP0, P.rb, P.aa, P.crustW, P.domeP);
            gl.uniform4f(F.U.uP1, P.creaseD, P.uFloor || 0, P.k, P.shape);
            gl.uniform4f(F.U.uP2, P.creaseW, P.mergeD, P.pocketG, P.warp);
            gl.uniform4f(F.U.uP3, P.con[0], P.con[1], P.con[2], P.con[3]);
            gl.uniform4f(F.U.uP4, P.sub[0], P.sub[1], P.wReach, P.grain[0]);
            gl.uniform4f(F.U.uP5, P.fine[0], P.fine[1], P.grain[2], P.grain[1]);
            gl.uniform4f(F.U.uP6, P.cw[0], P.cw[1], P.cw[2], P.cw[3]);
            if (P.shape === 2) { gl.uniform4f(F.U.uB0, 0, 0, 0, P.lean); gl.uniform4f(F.U.uB1, 0, 0, 0, P.variant); }
            else { gl.uniform4f(F.U.uB0, P.nl, P.outer, P.depth, 0); gl.uniform4f(F.U.uB1, ph[0], ph[1], ph[2], 0); }
            gl.uniform2f(F.U.uSeedOff, h2(P.seed, 1, 5) * 8, h2(P.seed, 2, 5) * 8);
            gl.uniform1f(F.U.uAspect, GOURD_ASPECT);
            for (const t of tiles) {
                gl.uniform1i(F.U.uNL, t.n);
                if (t.n) { gl.uniform4fv(F.U.uLs, t.ls, 0, t.n * 4); gl.uniform4fv(F.U.uLa, t.la, 0, t.n * 4); gl.uniform4fv(F.U.uLb, t.lb, 0, t.n * 4); }
                gl.viewport(x0 + t.tx * TILE, y0 + t.ty * TILE, TILE, TILE);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            }
        };
        const t3 = performance.now();
        for (let c = 64; c < 68; c++) drawCell('smoke', c);
        for (let c = 68; c < 94; c++) if (!(c >= 74 && c <= 90)) drawCell('miscA', c);
        for (let c = 74; c <= 90; c++) drawCell('miscB', c);
        for (const fc of fire) if (fc.P.shape === 2) drawFire(fc);
        for (const fc of fire) if (fc.P.shape !== 2) drawFire(fc);
        gl.flush();
        const sync = new Uint8Array(4);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        gl.pixelStorei(gl.PACK_ALIGNMENT, 4); gl.pixelStorei(gl.PACK_ROW_LENGTH, 0); gl.pixelStorei(gl.PACK_SKIP_ROWS, 0); gl.pixelStorei(gl.PACK_SKIP_PIXELS, 0);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, sync);   // waits for the draws (timing split only)
        info.drawMs = performance.now() - t3; info.compileMs = t3 - t0;
        // 6. read back
        const t4 = performance.now();
        gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        info.readMs = performance.now() - t4;
    } finally {
        gl.bindVertexArray(null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.useProgram(null);
        for (const v of made.vaos) gl.deleteVertexArray(v);
        for (const b of made.buffers) gl.deleteBuffer(b);
        for (const f of made.fbos) gl.deleteFramebuffer(f);
        for (const t of made.textures) gl.deleteTexture(t);
        for (const p of made.programs) gl.deleteProgram(p);
        for (const s of made.shaders) gl.deleteShader(s);
        if (dither) gl.enable(gl.DITHER);
        renderer.resetState();   // three.js re-binds everything it needs on its next draw
    }
    // sanity: a failed bake leaves zeros; throw so the hub falls back to the stub
    const at = (c, i, j) => pixels[(((Math.floor(c / COLS) * PX) + j) * W + (c % COLS) * PX + i) * 4];
    if (at(68, 128, 128) < 200 || at(91, 128, 128) < 200 || at(40, 128, 128) < 100 || at(94, 128, 60) < 100)
        throw new Error('textures: the atlas bake produced no content');
}


// -> { texture, ramps, cols: 8, rows: 12, cellPx: 256, pixels, ms, rampPixels, gourdAspect, bake }
export async function buildAtlas(renderer, { ramps } = {}) {
    const t0 = performance.now();   // (statistic only)
    const pixels = new Uint8Array(W * H * 4), info = {};
    bake(renderer, pixels, info);
    const texture = new THREE.DataTexture(pixels, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
    texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter;
    texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.generateMipmaps = true; texture.flipY = false; texture.premultiplyAlpha = false;
    texture.needsUpdate = true;
    const rampPixels = rampData(ramps);
    return { texture, ramps: rampTexture(rampPixels), cols: COLS, rows: ROWS, cellPx: PX, pixels,
             ms: performance.now() - t0, rampPixels, gourdAspect: GOURD_ASPECT, bake: info };
}

// Debug view: an HTMLCanvasElement of the atlas (channel 'rgba' | 'r' | 'g' | 'b' | 'a'), optionally only `cells`.
// Rows are flipped so "up" is up on screen.
export function atlasCanvas(atlas, { channel = 'rgba', cells = null } = {}) {
    const Wd = atlas.cols * atlas.cellPx, Hd = atlas.rows * atlas.cellPx, P = atlas.cellPx;
    const cv = document.createElement('canvas');
    cv.width = Wd; cv.height = Hd;
    const g = cv.getContext('2d'), img = g.createImageData(Wd, Hd), src = atlas.pixels, ch = { r: 0, g: 1, b: 2, a: 3 }[channel];
    const keep = cells ? new Set(cells) : null;
    for (let y = 0; y < Hd; y++) for (let x = 0; x < Wd; x++) {
        const c = Math.floor(y / P) * atlas.cols + Math.floor(x / P);
        if (keep && !keep.has(c)) continue;
        const so = (y * Wd + x) * 4, d = ((Hd - 1 - y) * Wd + x) * 4;
        if (ch === undefined) { img.data[d] = src[so]; img.data[d + 1] = src[so + 1]; img.data[d + 2] = src[so + 2]; img.data[d + 3] = 255; }
        else { img.data[d] = img.data[d + 1] = img.data[d + 2] = src[so + ch]; img.data[d + 3] = 255; }
    }
    g.putImageData(img, 0, 0);
    return cv;
}

// (tools only) the bake shader sources, for the compile-time probe in tools/atlas-view.html
export const _BAKE_SOURCES = { VS, ...Object.fromEntries(PROGRAMS) };
