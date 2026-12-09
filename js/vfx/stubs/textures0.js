// stubs/textures0.js — the phase-0 placeholder atlas and colour ramps (SPEC.md 2.7).
// ============================================================================
// FROZEN reference stub (owner: INTEGRATION). js/vfx/textures.js started as a
// copy of this file; TEXTURES replaces that copy. The hub falls back to this
// file when textures.js fails to import or its buildAtlas() throws, and any
// builder can test against it with --swap js/vfx/textures.js=js/vfx/stubs/textures0.js.
//
// Self-contained on purpose (no imports: it must work when served at either
// URL); uses the global THREE. Every one of the 96 cells gets a CPU
// placeholder of the right class at 64 px. Layout and channels as the real
// atlas: cell c at column c % 8, row floor(c / 8); +v ("up") toward larger
// rows; content inside a disc of radius 120/128 of the half cell; long cells
// span v from 8 to 248 px of 256. R = coverage, G = heat / tone, B and A =
// two static noises. Deterministic (integer hash), no Math.random.
// ============================================================================

const COLS = 8, ROWS = 12, PX = 64, R0 = 120 / 128;
const TMAX = 1.25, RAMP_W = 256, RAMP_ROWS = 8;

// ---------------------------------------------------------------- hash noise
function hashInt(n) {
    n = n >>> 0;
    n ^= n >>> 16; n = Math.imul(n, 0x7feb352d);
    n ^= n >>> 15; n = Math.imul(n, 0x846ca68b);
    n ^= n >>> 16;
    return n >>> 0;
}
const h2 = (x, y, s) => hashInt(Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ hashInt(s)) / 4294967296;
const sm = t => t * t * (3 - 2 * t);
function vnoise(x, y, s) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = sm(x - ix), fy = sm(y - iy);
    const a = h2(ix, iy, s), b = h2(ix + 1, iy, s), c = h2(ix, iy + 1, s), d = h2(ix + 1, iy + 1, s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(x, y, s, oct = 4) {
    let v = 0, amp = 0.5, n = 0;
    for (let i = 0; i < oct; i++) { v += amp * vnoise(x, y, s + i * 101); n += amp; x = x * 2.03 + 17.1; y = y * 2.03 + 5.3; amp *= 0.5; }
    return v / n;
}
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ss = (a, b, x) => sm(clamp((x - a) / (b - a), 0, 1));

// ---------------------------------------------------------------- cell recipes
// Each returns [R, G, B, A] in 0..1 for a pixel at (x, y) in -1..1 (y up).
function fireBall(x, y, frame, s, lumps, crust) {
    const r = Math.hypot(x, y) / R0, ang = Math.atan2(y, x);
    // scalloped outline, constant over frames 0–20 (no growth phase), then eroding (21–31)
    const edge = 0.80 + 0.12 * fbm(Math.cos(ang) * 1.6 + 3, Math.sin(ang) * 1.6 + 3, s, 3);
    let cov = 1 - ss(edge - 0.07, edge, r);
    const boil = frame * 0.06;   // lumps evolve in place from frame to frame
    const lump = vnoise(x * lumps + boil, y * lumps - boil * 0.7, s + 7);
    const er = Math.max(0, (frame - 20) / 11);
    if (er > 0) cov *= ss(er * 0.7, er * 0.7 + 0.2, fbm(x * 3 + 9, y * 3 + 9, s + 13, 3) * (1.1 - 0.4 * r));
    const heat = clamp((0.35 + 0.75 * lump) * (1 - ss(edge - crust, edge - crust * 0.3, r)) * (1 - 0.45 * er), 0, 1);
    return [cov, heat, vnoise(x * 6, y * 6, s + 21), vnoise(x * 6, y * 6, s + 22)];
}
function smoke(x, y, s) {
    const r = Math.hypot(x, y) / R0;
    const cov = clamp((0.45 + 0.9 * fbm(x * 3 + 2, y * 3 + 2, s, 4)) * (1 - r * r) * 1.2 - 0.15, 0, 1);
    const shade = clamp(0.55 + 0.35 * (-x * 0.7 + y * 0.7) + 0.2 * (fbm(x * 5, y * 5, s + 3, 3) - 0.5), 0, 1);
    return [r < 1 ? cov : 0, shade, vnoise(x * 6, y * 6, s + 21), vnoise(x * 6, y * 6, s + 22)];
}
function star(x, y, n) {
    const r = Math.hypot(x, y) / R0, a = Math.atan2(y, x);
    const spike = Math.pow(Math.abs(Math.cos(a * n / 2)), 60) * Math.max(0, 1 - r);
    return [clamp(Math.max(Math.exp(-25 * r * r), spike), 0, 1), 1, 0, 0];
}
const along = y => clamp((y + R0) / (2 * R0), 0, 1);   // long cells: 0 at the foot, 1 at the top
function rock(x, y, k) {
    const sides = 6 + (k % 4), rot = k * 0.7, a = Math.atan2(y, x) - rot;
    const sector = 2 * Math.PI / sides, ap = ((a % sector) + sector) % sector - sector / 2;
    const rad = (0.62 + 0.18 * h2(Math.floor((a + 10 * Math.PI) / sector), k, 77)) * R0;
    const edge = rad * Math.cos(sector / 2) / Math.cos(ap);
    const cov = 1 - ss(edge - 0.04, edge, Math.hypot(x, y));
    return [cov, clamp(0.5 + 0.45 * (-x * 0.7 + y * 0.7) / R0, 0, 1), 0, 0];
}
function gourd(x, y, s) {
    // vertical gourd along +v: ball 45 % of the length (0.48 L wide), neck 0.30 L, cap 0.24 L
    const L = 2 * R0, y0 = -R0;
    const d = (cx, cy, r) => Math.hypot(x - cx, y - cy) - r;
    const smin = (a, b, k) => { const hh = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * hh - k * hh * (1 - hh); };
    let sdf = d(0, y0 + 0.225 * L, 0.24 * L);
    sdf = smin(sdf, d(0, y0 + 0.52 * L, 0.15 * L), 0.12);
    sdf = smin(sdf, d(0, y0 + 0.80 * L, 0.12 * L), 0.12);
    sdf -= 0.06 * (fbm(x * 4 + s, y * 4, s, 3) - 0.5);   // scalloped lobes
    const cov = 1 - ss(-0.02, 0.02, sdf);
    const lump = vnoise(x * 9, y * 9, s + 5);
    return [cov, clamp((0.4 + 0.7 * lump) * ss(0, 0.07, -sdf), 0, 1), vnoise(x * 6, y * 6, s + 21), vnoise(x * 6, y * 6, s + 22)];
}

function texel(c, x, y) {
    const r = Math.hypot(x, y) / R0;
    if (c < 32) return fireBall(x, y, c, 11, 4, 0.06);                          // EXPLO 0–31
    if (c < 64) return fireBall(x, y, c - 32, 23, 8, 0.05);                     // FUME 32–63
    if (c < 68) return smoke(x, y, 31 + c);                                     // SMOKE 64–67
    switch (c) {
        case 68: return [Math.exp(-6 * r * r), 1, 0, 0];                        // GLOW
        case 69: return star(x, y, 4);                                          // STAR4
        case 70: return star(x, y, 6);                                          // STAR6
        case 71: { const t = along(y);                                          // RAY: bright foot, wispy top
            return [Math.exp(-((x / 0.22) ** 2)) * Math.pow(1 - t, 0.6) * ss(0, 0.04, t) * (1 - ss(0.85, 1, t)) * (0.8 + 0.4 * vnoise(x * 3, y * 8, 5)), 1, 0, 0]; }
        case 72: { const t = along(y), w = 0.35 * (1 - 0.8 * t);              // FIRESTREAK
            return [Math.exp(-((x / w) ** 2)) * ss(0, 0.08, t) * (1 - ss(0.9, 1, t)), Math.exp(-((x / (0.4 * w)) ** 2)), 0, 0]; }
        case 73: return [Math.exp(-(((r - 0.88) / 0.04) ** 2)), 1, 0, 0];      // RING
        case 90: { let v = 0;                                                   // WARP: small stars and arcs
            for (let i = 0; i < 9; i++) { const px = (h2(i, 1, 90) * 2 - 1) * 0.6, py = (h2(i, 2, 90) * 2 - 1) * 0.6;
                v = Math.max(v, Math.exp(-((x - px) ** 2 + (y - py) ** 2) * 180)); }
            v = Math.max(v, Math.exp(-(((r - 0.55) / 0.03) ** 2)) * ss(0.4, 0.9, vnoise(Math.atan2(y, x) * 3, 0, 91)));
            return [Math.max(v, Math.exp(-30 * r * r)), 1, 0, 0]; }
        case 91: return [Math.max(1 - ss(0.17, 0.21, r * R0), 0.35 * Math.exp(-8 * r * r) * (r < 1 ? 1 : 0)), 1, 0, 0];   // DOT
        case 92: return [vnoise(x * 4 + 4, y * 4 + 4, 1), vnoise(x * 4 + 4, y * 4 + 4, 2), vnoise(x * 4 + 4, y * 4 + 4, 3), vnoise(x * 4 + 4, y * 4 + 4, 4)];   // NOISE
        case 93: { const t = along(y);                                          // SPARK: capsule, hot head at v 0.85
            return [Math.exp(-((x / 0.25) ** 2)) * ss(0, 0.1, t) * (1 - ss(0.92, 1, t)), Math.exp(-(((t - 0.85) / 0.15) ** 2)), 0, 0]; }
    }
    if (c >= 74 && c < 78) return rock(x, y, c - 74);                           // ROCK 74–77
    if (c >= 78 && c < 86) { const f = (c - 78) / 7, rr = Math.hypot(x, y);    // PEARL 78–85, cooling
        return [Math.max(1 - ss(0.25, 0.32, rr), 0.5 * (1 - ss(0.3, 0.5, rr))) * (1 - 0.5 * f), 1 - 0.6 * f, 0, 0]; }
    if (c >= 86 && c < 90) { const t = along(y), w = (0.9 - 0.7 * Math.pow(t, 1.1)) * R0 * (0.85 + 0.1 * (c - 86));   // FLAME
        return [(1 - ss(0.7, 1, Math.abs(x) / w)) * ss(0, 0.15, t) * (1 - ss(0.75, 1, t)), clamp(1 - Math.hypot(x / w, (t - 0.3) * 2.6), 0, 1), 0, 0]; }
    if (c >= 94 && c < 96) return gourd(x, y, 41 + (c - 94) * 17);             // GOURD 94–95
    return [0, 0, 0, 0];
}

// ---------------------------------------------------------------- ramps
function rampTexture(rows) {
    const data = new Uint8Array(RAMP_W * RAMP_ROWS * 4);
    for (let row = 0; row < RAMP_ROWS; row++) {
        const stops = (rows && rows[row] && rows[row].length) ? rows[row] : [[0, 255, 255, 255, 1], [TMAX, 255, 255, 255, 1]];
        for (let i = 0; i < RAMP_W; i++) {
            const T = i / (RAMP_W - 1) * TMAX;
            let a = stops[0], b = stops[0], f = 0;
            if (T >= stops[stops.length - 1][0]) a = b = stops[stops.length - 1];
            else if (T > stops[0][0]) {
                let k = 1;
                while (stops[k][0] < T) k++;
                a = stops[k - 1]; b = stops[k]; f = (T - a[0]) / Math.max(1e-9, b[0] - a[0]);
            }
            const L = (j, d) => (a[j] ?? d) + ((b[j] ?? d) - (a[j] ?? d)) * f;
            const o = (row * RAMP_W + i) * 4;
            data[o] = clamp(Math.round(L(1, 255)), 0, 255);
            data[o + 1] = clamp(Math.round(L(2, 255)), 0, 255);
            data[o + 2] = clamp(Math.round(L(3, 255)), 0, 255);
            data[o + 3] = clamp(Math.round(L(4, 1) / 4 * 255), 0, 255);   // A = brightness / 4
        }
    }
    const t = new THREE.DataTexture(data, RAMP_W, RAMP_ROWS, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = false; t.flipY = false;
    t.needsUpdate = true;
    return t;
}

// -> { texture, ramps, cols: 8, rows: 12, cellPx, pixels, ms, stub: true }
export async function buildAtlas(renderer, { ramps } = {}) {
    const t0 = performance.now();   // (timing for stats only)
    const W = COLS * PX, H = ROWS * PX, pixels = new Uint8Array(W * H * 4);
    for (let c = 0; c < COLS * ROWS; c++) {
        const cx = (c % COLS) * PX, cy = Math.floor(c / COLS) * PX;
        for (let j = 0; j < PX; j++) {
            const y = (j + 0.5) / PX * 2 - 1;
            for (let i = 0; i < PX; i++) {
                const x = (i + 0.5) / PX * 2 - 1;
                const v = texel(c, x, y), o = ((cy + j) * W + cx + i) * 4;
                for (let k = 0; k < 4; k++) pixels[o + k] = clamp(Math.round(v[k] * 255), 0, 255);
            }
        }
    }
    const texture = new THREE.DataTexture(pixels, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
    texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter;
    texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.generateMipmaps = true; texture.flipY = false; texture.premultiplyAlpha = false;
    texture.needsUpdate = true;
    return { texture, ramps: rampTexture(ramps), cols: COLS, rows: ROWS, cellPx: PX, pixels, ms: performance.now() - t0, stub: true };
}

// Debug view: an HTMLCanvasElement of the atlas (channel 'rgba' | 'r' | 'g' | 'b' | 'a'), optionally only `cells`.
export function atlasCanvas(atlas, { channel = 'rgba', cells = null } = {}) {
    const W = atlas.cols * atlas.cellPx, H = atlas.rows * atlas.cellPx, P = atlas.cellPx;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), img = g.createImageData(W, H), src = atlas.pixels, ch = { r: 0, g: 1, b: 2, a: 3 }[channel];
    const keep = cells ? new Set(cells) : null;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const c = Math.floor(y / P) * atlas.cols + Math.floor(x / P);
        if (keep && !keep.has(c)) continue;
        const so = (y * W + x) * 4, d = ((H - 1 - y) * W + x) * 4;   // rows flipped so "up" is up on screen
        if (ch === undefined) { img.data[d] = src[so]; img.data[d + 1] = src[so + 1]; img.data[d + 2] = src[so + 2]; img.data[d + 3] = 255; }
        else { img.data[d] = img.data[d + 1] = img.data[d + 2] = src[so + ch]; img.data[d + 3] = 255; }
    }
    g.putImageData(img, 0, 0);
    return cv;
}
