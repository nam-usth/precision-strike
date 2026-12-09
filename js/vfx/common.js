// common.js — constants and pure helpers shared by every strike-VFX layer (SPEC.md 2.4).
// ============================================================================
// FROZEN after phase 0 (owner: INTEGRATION). Pure and stateless: no THREE, no
// DOM, no Math.random, no clock. Layers import it as './common.js'; the hub
// passes the same module as ctx.C.
// ============================================================================

export const TAU = Math.PI * 2;

// Sprite modes and batches (sprites.js). Batch index = array index of BATCH_CAP.
export const MODE = { BILLBOARD: 0, GROUND: 1, AXIS: 2 };
export const BATCH = { GROUND: 0, VOLUME: 1, GLOW: 2, SPARK: 3 };
export const BATCH_CAP = [256, 2048, 1024, 4096];

// Legacy effect pieces a layer may take over through its `replaces` list (SPEC 2.8).
export const PIECE = {
    EXPLOSION: 'explosion',     // vfx.explosion                                  (column)
    DEBRIS: 'debris',           // vfx.strikeDebris                               (core)
    FLASH: 'flash',             // hud.flash, the CSS screen flash                (core, dropped)
    SHAKE: 'shake',             // stage.addShake                                 (camera)
    RELEASE: 'releaseFlash',    // vfx.releaseFlash                               (aircraft)
    EXHAUST: 'exhaust',         // vfx.engineExhaust + engine and bomb streaks    (aircraft)
    BOMB_TRAIL: 'bombTrail',    // vfx.flameTrail                                 (aircraft)
    NAPALM: 'napalmFx',         // vfx.napalmTail/Ignite/Burn/Smoulder, burnLight (column)
    DECAL: 'decal',             // GroundDecals meshes (hidden; they keep ageing)  (ground)
};

// Atlas cells: 8 x 12 cells, cell c at column c % 8, row floor(c / 8) (SPEC 2.7).
export const CELL = {
    EXPLO: 0, EXPLO_N: 32,      // flipbook, P0 main body
    FUME: 32, FUME_N: 32,       // flipbook, P3/P8/P10 cauliflower billows
    SMOKE: 64, SMOKE_N: 4,      // smoke puffs 64–67
    GLOW: 68, STAR4: 69, STAR6: 70, RAY: 71, FIRESTREAK: 72, RING: 73,
    ROCK: 74, ROCK_N: 4,        // rock chips 74–77
    PEARL: 78, PEARL_N: 8,      // flipbook 78–85, engine pearls
    FLAME: 86, FLAME_N: 4,      // napalm flame tongues 86–89
    WARP: 90, DOT: 91, NOISE: 92, SPARK: 93,
    GOURD: 94, GOURD_N: 2,      // vertical gourd silhouettes 94–95
};
export const ATLAS_COLS = 8, ATLAS_ROWS = 12;

// Colour ramp rows (ramps texture row index) and the layer allowed to override each row.
export const RAMP = { FIRE: 0, FUME: 1, SMOKE: 2, SPARK: 3, PEARL: 4, WARP: 5, TAIL: 6, EMBER: 7 };
export const RAMP_OWNER = ['column', 'column', 'column', 'core', 'aircraft', 'aircraft', 'core', 'core'];
export const RAMP_TMAX = 1.25;   // temperature T in [0, 1.25] maps to u = T / 1.25

// ---------------------------------------------------------------- scalar helpers
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };   // smoothstep
export const fract = x => x - Math.floor(x);

// uint32 integer hash (lowbias32). No sin(): identical in JS and on every GPU.
export function hashInt(n) {
    n = n >>> 0;
    n ^= n >>> 16; n = Math.imul(n, 0x7feb352d);
    n ^= n >>> 15; n = Math.imul(n, 0x846ca68b);
    n ^= n >>> 16;
    return n >>> 0;
}

// [0, 1) from two integers, e.g. hash(ev.seed, i). Non-integers are truncated.
export function hash(i, salt = 0) {
    return hashInt((i >>> 0) ^ hashInt(((salt >>> 0) + 0x9e3779b9) >>> 0)) / 4294967296;
}

// Piecewise-linear key track [[ms, v], ...] (ms ascending), held at both ends.
export function key(track, ms) {
    const n = track.length;
    if (!n) return 0;
    if (ms <= track[0][0]) return track[0][1];
    if (ms >= track[n - 1][0]) return track[n - 1][1];
    let i = 1;
    while (track[i][0] < ms) i++;
    const a = track[i - 1], b = track[i], span = b[0] - a[0];
    return span > 0 ? a[1] + (b[1] - a[1]) * (ms - a[0]) / span : b[1];
}

// Colour key track [[ms, r, g, b], ...] -> out {r, g, b}, held at both ends.
export function keyColor(track, ms, out = { r: 0, g: 0, b: 0 }) {
    const n = track.length;
    if (!n) { out.r = out.g = out.b = 0; return out; }
    let a = track[0], b = track[0], f = 0;
    if (ms >= track[n - 1][0]) a = b = track[n - 1];
    else if (ms > track[0][0]) {
        let i = 1;
        while (track[i][0] < ms) i++;
        a = track[i - 1]; b = track[i];
        f = b[0] > a[0] ? (ms - a[0]) / (b[0] - a[0]) : 1;
    }
    out.r = a[1] + (b[1] - a[1]) * f; out.g = a[2] + (b[2] - a[2]) * f; out.b = a[3] + (b[3] - a[3]) * f;
    return out;
}

// Birth times (ms) from a rate track [[ms, births per second], ...], integrated in steps of stepMs
// from the first key to the last. Deterministic; call once (in createLayer or impact), not per frame.
export function births(rateTrack, stepMs = 5) {
    const out = [];
    if (!rateTrack.length) return out;
    const t0 = rateTrack[0][0], t1 = rateTrack[rateTrack.length - 1][0];
    let acc = 0;
    for (let t = t0; t < t1; t += stepMs) {
        const r0 = key(rateTrack, t), r1 = key(rateTrack, Math.min(t + stepMs, t1));
        const dn = 0.5 * (r0 + r1) * Math.min(stepMs, t1 - t) / 1000;
        if (dn <= 0) continue;
        let k = Math.floor(acc) + 1;
        while (k <= acc + dn) { out.push(t + (k - acc) / dn * Math.min(stepMs, t1 - t)); k++; }
        acc += dn;
    }
    return out;
}

// out = ev.pos + ev.fwd * f + ev.side * s + (0, u, 0). (The column is world-vertical: use f = s = 0 for it.)
export function local(ev, f, s, u, out = { x: 0, y: 0, z: 0 }) {
    out.x = ev.x + ev.fwd.x * f + ev.side.x * s;
    out.y = u;
    out.z = ev.z + ev.fwd.z * f + ev.side.z * s;
    return out;
}

// 1-D closed form of dv/dt = a − k·v (drag k in 1/s, acceleration a in u/s²; gravity is a < 0 on y).
export function dragPos(p0, v0, k, a, t) {
    if (k <= 1e-9) return p0 + v0 * t + 0.5 * a * t * t;
    const vt = a / k;
    return p0 + (v0 - vt) * (1 - Math.exp(-k * t)) / k + vt * t;
}
export function dragVel(v0, k, a, t) {
    if (k <= 1e-9) return v0 + a * t;
    const vt = a / k;
    return vt + (v0 - vt) * Math.exp(-k * t);
}

// Seconds until y crosses 0 under dragPos (bisection to 1e-4 s); 0 if y0 <= 0; Infinity if it never
// does within 1e4 s. Call it in impact(), never per frame.
export function firstHit(y0, vy0, k, a) {
    if (y0 <= 0) return 0;
    let lo = 0, hi = 0.01;
    while (dragPos(y0, vy0, k, a, hi) > 0) { lo = hi; hi *= 2; if (hi > 1e4) return Infinity; }
    while (hi - lo > 1e-4) { const m = 0.5 * (lo + hi); if (dragPos(y0, vy0, k, a, m) > 0) lo = m; else hi = m; }
    return hi;
}

// Seeded generator () -> [0, 1). For gameplay code that must not consume Math.random (the squadron).
export function mulberry32(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// The ground starburst: n spokes (clamped 1..30) at least 12° apart, from the impact's seed.
// a: angle in rad (world xz, atan2(z, x) convention); len, w: 0..1 (each layer maps them to its own
// length/width range). CORE's spokes and GROUND's decal spikes both use it, so they line up.
export function spokes(seed, n = 18) {
    n = clamp(Math.round(n), 1, 30);
    const step = TAU / n, MIN = 12 * Math.PI / 180;
    const jit = Math.max(0, (step - MIN) / 2);
    const rot = hash(seed, 7001) * TAU, out = [];
    for (let i = 0; i < n; i++) {
        const a = rot + i * step + (hash(seed, 7100 + i) * 2 - 1) * jit;
        out.push({ a: ((a % TAU) + TAU) % TAU, len: hash(seed, 7200 + i), w: hash(seed, 7300 + i) });
    }
    return out;
}

// 0xRRGGBB -> {r, g, b} in 0..1.
export function hexRGB(hex, out = { r: 0, g: 0, b: 0 }) {
    out.r = ((hex >> 16) & 255) / 255; out.g = ((hex >> 8) & 255) / 255; out.b = (hex & 255) / 255;
    return out;
}
