// billows.js — strike-VFX layer 'column' (owner: COLUMN). The headline layer: the SC2 fire column.
// ============================================================================
// What it draws (SPEC.md 1.1, 1.7.1, 1.7.2; notes and measurements in docs/sc2/column.md):
//   - the whole fire column from 0 ms to its death: a world-vertical gourd / bottle (ground ball 42 -> 46 u wide,
//     a waist ~14 u, head 16 -> 18 u, top ~71 u at FX_SCALE 1; TL.COLUMN / COLUMN.late, refine round 4) standing on the impact point, at >= 90 % of its
//     size in the first frame, clipped HDR white for ~0.25–0.32 s with an orange skin and cap from
//     frame 0 (a burnt-orange crown and shadow flank), then cream -> peach -> saturated orange to ~1.3 s with a near-black
//     crust on the head's top and shadow-side outline (+560..+1100), dying bottom-up (the ball darkens
//     0.3–0.4 s before the cap), red-brown at ~1.44 s, dark by ~1.6 s;
//   - the dead-column smoke it leaves (grey DEAD.rgb, alpha from DEAD.cover, torn away by DEAD.clear, gone by ~2.6 s);
//   - the white-hot glow of the first ~300 ms (a few additive GLOW sprites: the white blooms);
//   - the dark base ring (m3 P1, secondary).
//
// How: immediate-mode sprites, every one a closed form of (render time t, ev.t0) and per-sprite
// constants drawn from hash(ev.seed, i) in impact(). The column lives in the VOLUME batch (one
// sorted alpha-over batch). Inside one strike the order is set with sortBias (+ = drawn earlier,
// i.e. behind): an orange SKIN SHELL first, a hot BACKING on the axis next, then the hot INTERIOR
// lumps, the CAP and the right-FLANK billows on top. The shell pokes 0–1.5 u out of the hot body,
// which gives the thin white -> orange rim; the backing keeps one continuous solid silhouette.
// Colour is the FIRE ramp driven by a temperature T (SPEC 1.1.3):
//     T = lerp(HEAT_BASE(ms), HEAT_CAP(ms), h) - skin * SKIN(ms) + core bonus + jitter
// and heatK = HEATK(T) multiplies the atlas heat (G) in: creases, salmon valleys, the rim crust. The
// contrast follows the sprite's own temperature (GIF fit, column.md): ~0 while clipped white, ~1 by T 0.5.
// The fire never turns transparent while it burns: it darkens (T -> 0 is the FIRE ramp's smoke
// colour) and erodes; only the dead smoke clears.
// Newer columns draw over older ones (a strike-age sortBias), as in the GIF.
//
// Contract (SPEC.md 2.8, docs/sc2/integration.md): export createLayer(ctx); imports './common.js'
// only; timeline values are read through ctx.TL at run time.
// Rules: no Math.random, no wall clock, no GPU resource after createLayer(), nothing sized by ev.scale.
// ============================================================================
import { TAU, MODE, BATCH, CELL, RAMP, PIECE, clamp, lerp, sstep, key, hash } from './common.js';

// FIRE row (RAMP 0) retuned from the GIF's luminance-decile colours (column.md): the orange of the dying
// column is redder and less blue than SPEC 1.1.6's (GIF (215,120,82), (219,136,74), (223,152,81) at +1120),
// the cream at T 0.8 is yellower ((226,203,140) at +400). Stops: [T, r, g, b, brightness].
// Refine round 5: the white end is neutral (T 0.95-1.25; GIF S1 core (243,238,236) at +0, R-B 7; ours was (254,244,228), R-B 26).
// Joint pass (rework phase 1, ABILITY_SPEC 7.3): the HDR stops 1.8 / 3.0 -> 1.2 / 1.5: the clipped white bloomed into a wide
// halo at the base (with the narrower ball and the raised shaft feet: baseW at +0 116 -> 62 GIF px, orange px 7717 -> 4087).
// Rework landing fix 1: the 0.95 stop (242,238,229) -> (242,237,220), so a texel reads clipped white (measure.mjs: min(R,G,B) >= 215)
// from T ~0.94 instead of ~0.93: the cream lumps' tips on the peach column stop counting as white (white px at +640 / +720
// 96 / 24 -> 86 / 18, 7.3 / SPEC 3.1: <= 100 / <= 20; +360 / +400 1304 / 909 -> 1075 / 730, HEAT_BASE +400 then gives them back).
export const RAMPS = {
    0: [[0, 46, 39, 36, 1], [0.10, 90, 63, 52, 1], [0.25, 156, 92, 68, 1], [0.40, 212, 118, 76, 1], [0.50, 218, 138, 78, 1],
        [0.60, 221, 156, 92, 1], [0.70, 222, 173, 112, 1], [0.80, 227, 203, 150, 1], [0.88, 234, 219, 184, 1],
        [0.95, 242, 237, 220, 1], [1.02, 250, 249, 246, 1], [1.10, 255, 254, 252, 1.2], [1.25, 255, 255, 255, 1.5]],
};

// ---------------------------------------------------------------- sprite groups
const G = { BACK: 0, SHELL_BALL: 1, SHELL_COL: 2, BALL: 3, CORE: 4, BODY: 5, CAP: 6, CROWN: 7, FLANK: 8, RING: 9, CRUST: 10, BALLC: 11 };
// [group, HIGH count, cell base, cells, base sortBias (u; + = drawn earlier, i.e. behind)]
// Refine round 3: the skin groups are fewer and about twice as wide (8-12 u -> 15-21 u) on the EXPLO cells, whose lumps
// are bigger: the atlas lumps now land at 5-8 GIF px (the 8-12 u FUME skins read as popcorn / bubble-wrap, 2-3 px).
// BALLC: a few big hot sprites inside the ball, so no ground shows through it before it is dark.
const GROUPS = [
    [G.BACK, 8, CELL.EXPLO, CELL.EXPLO_N, 12],
    [G.SHELL_BALL, 22, CELL.EXPLO, CELL.EXPLO_N, 22],
    [G.SHELL_COL, 18, CELL.EXPLO, CELL.EXPLO_N, 22],
    [G.BALLC, 8, CELL.EXPLO, CELL.EXPLO_N, 1],
    [G.BALL, 22, CELL.EXPLO, CELL.EXPLO_N, 0],
    [G.CORE, 14, CELL.FUME, CELL.FUME_N, -1],
    [G.BODY, 26, CELL.EXPLO, CELL.EXPLO_N, 0],
    [G.CAP, 12, CELL.EXPLO, CELL.EXPLO_N, -1],
    [G.CROWN, 14, CELL.EXPLO, CELL.EXPLO_N, 14],   // round 3: 4 -> 14, behind the cap: only its top 4-8 u and outline show (no hat)
    [G.FLANK, 10, CELL.EXPLO, CELL.EXPLO_N, 6],   // round 3: 2 -> 6, the wide flank discs stay behind the white core
    [G.RING, 32, CELL.SMOKE, CELL.SMOKE_N, 34],   // round 5: 24 -> 32, one continuous band on the near arc
    [G.CRUST, 46, CELL.FUME, CELL.FUME_N, 28],   // behind everything: only the 2-4 u that poke out show (round 4: 26 -> 36, dome + shadow flank; round 5: 46, 24 on the flank)
];
const END_MS = 3000;          // a strike is forgotten after this (the dead smoke is gone by 2880)
const START_TOL_MS = 0.5;     // a strike draws from render time t0 (minus this, for float error in the render clock) on
const EFF = 0.42;             // the visible radius of a fire cell's content, as a fraction of the sprite width
const DRAG = 12;              // 1/s: the first outward / upward slide (95 % done by 250 ms)
const FRAME_HOT = 20;         // flipbook frames 0..20 keep the silhouette (SPEC 1.1.5); 21..31 erode
const CHURN_MS = 700;         // round 4: one back-and-forth pass over frames 0..20 (~57 frames/s)
const WOB = 0.12;             // round 4: rad, the lumps' rotational wobble
const tri = u => 1 - Math.abs(1 - 2 * (u - Math.floor(u)));   // 0 -> 1 -> 0 over each unit of u
// The column's vertical stretch (TL.COLUMN.tall, landing fix 1): design height y (u) -> drawn height, C1-smooth around y0
// (the slope goes 1 -> k over y0 +- w). Identity without the field (the frozen timeline stub).
let liftK = 1;   // this strike's TL.liftAt(ms) while putStrike runs
let baseY = 0;   // the height this strike burst at (ev.y: a roof): putStrike works above it, the camera lowered as much
function tallY(y, T) {
    if (!T || !(T.k > 1)) return y;
    const w = T.w || 0.001, a = T.y0 - w;
    if (y <= a) return y;
    if (y >= T.y0 + w) return T.y0 + T.k * (y - T.y0);
    const u = y - a;
    return y + (T.k - 1) * u * u / (4 * w);
}
// vertical elongation of a sprite at design height y (1 at the ball, 1 + aspect (k - 1) up the stretched column)
const tallAsp = (y, T) => (T && T.k > 1 ? 1 + (T.k - 1) * (T.aspect || 0) * sstep(T.y0 - (T.w || 0), T.y0 + (T.w || 0), y) : 1);
// The ramp input is divided by (1 - heatK * (1 - gRef)), so a fire texel of the atlas's mean heat gRef shows
// the HEAT track's colour (the tracks are band means measured on the GIF); hotter lump centres come out
// paler, creases and the rim crust darker. gRef is measured from the atlas in createLayer (the real atlas
// has a mean heat of ~0.48, the stub ~0.72), so the colours do not depend on which atlas loaded.
const GREF_DEFAULT = 0.5, VISIBLE_G = 0.68, G_LUMP = 0.5;
const DEAD_DEPTH = 3;         // dead-smoke sprites overlap about this deep: each gets 1 - (1 - cover)^(1/depth)
// C10 (ABILITY_SPEC 10.10 C7: the dead smoke's R - B <= 8 at +2000, measure.mjs smokeRB, the darkest quarter of the smoke box as
// composited over the ground). Landing fix 2: a fully dead sprite is TL.DEAD.rgb, flat: its ramp temperature and its boil go to 0
// with the dead fraction, and its colour multiplier takes the FIRE ramp's T 0 stop to DEAD.rgb. (Phase 1 only tinted the ramp's
// dead end, (0.9, 1.0, 1.3): the boil still drew warm-brown texels at T 0.1-0.2, and a 20 % cover of near-black smoke over the
// tan ground could not read below R - B ~34: smokeRB 39.8.) The tint and the cooling follow the dead fraction squared, so the dying
// column stays dark red-brown and only the dead smoke turns grey.
const DEAD_RAMP0 = RAMPS[0][0];   // the FIRE ramp's T 0 stop [T, r, g, b, brightness]
// Landing fix 2: the dead smoke clears by tearing, not by fading. Its alpha follows clear^0.35 while erode opens holes along the
// creases up to 1 (nothing left). The scene target is R11F_G11F_B10F (post.js): a dozen nearly transparent layers moved R and G
// toward the smoke's colour but left B stuck on the ground's (B has a 5-bit mantissa, steps of 2/255 near 0.33): cleared by
// alpha, the faint tail read olive over the decal (green-hue px at +2560: 2661; torn: 0). It also clears on the GIF's clock (box luminance ratio
// 0.83 / 0.90 / 0.96 / 0.99 at +2000 / +2240 / +2400 / +2560 against the GIF's 0.60 / 0.86 / 0.92 / 0.96).
const DEAD_CLEAR_POW = 0.35, DEAD_ERODE_END = 1.0;

// White-hot glow of the first ~300 ms: [y (u), width (u), peak alpha]; GLOW batch, additive.
// refine 2b: the cap glow 0.42 -> 0.2 (it lifted the GIF's peach-orange top, R 204-219, to R 245+); round 4: 0.2 -> 0.07 (it washed
// the head's burnt-orange crown and shadow flank to salmon: GIF (175-189,100-114,57-62))
// joint pass: the low glow 74 -> 44 u wide (it lit a disc wider than the ball at the base)
// judged round 1: the low glow 44 -> 38 u wide (with the fatter ball its rim lit an orange fringe past the ball at the ground rows, C1 baseW)
const GLOWS = [[11, 38, 0.85], [32, 52, 0.15], [56, 44, 0.07]];   // round 4: the neck glow 0.6 -> 0.15, y 34 -> 32 u, 56 -> 52 u wide (same reason)
const GLOW_A = [[0, 1], [160, 1], [260, 0.55], [380, 0]];
// Judged round 1 (scary lens: from +0 to +240 the hit read as a lumpy cream cloud with puff lobes and crisp outlines, not a blinding
// flash; the GIF's column is featureless clipped white with a soft glow bleeding into the ground): over FLASH_A the inside of the
// silhouette (the interior groups and the camera-facing skin shells) burns at FLASH_T, past the FIRE ramp's top (1.5 linear), so the
// lumps clip flat; the rim, the crown and the shadow flank keep their skin.
const FLASH_T = 1.32;
const FLASH_A = [[0, 1], [40, 0.45], [80, 0.12], [130, 0]];
// Judged round 1: the ball's side-on shells below ~9 u (on screen the rows around the impact) cool to soot over BALL_SOOT, the GIF's
// dark ring hugging the base from ~+160 (orange px at +480 6017 -> 5965 with it, SPEC 3.1 3500-6000; C1 baseW at +200 74 -> 71)
const BALL_SOOT = [[80, 0], [180, 1], [700, 1], [900, 0]];
const BALL_SOOT_T = 0.2;
// ... and a soft additive halo hugging the silhouette: [design y (u), quad width as a multiple of the envelope's diameter there,
// peak alpha]. The GLOW cell falls off as exp(-6 r^2): a quad 2.2 x the diameter puts ~0.3 of its peak on the silhouette and
// ~0.15 at 1.25 x its width. Warm white grading to orange (HALO_RGB), gone by +260 (HALO_A).
const HALO = [[30, 2.1, 0.24], [46, 2.3, 0.26], [60, 2.3, 0.22]];
const HALO_RGB = [1.0, 0.78, 0.5];
const HALO_A = [[0, 1], [120, 1], [200, 0.3], [260, 0]];
// dark crust weight on the cap's top / upper-right skin (GIF +560..+1000, merged back by +1120); TL.CRUST wins
const CRUST = [[480, 0], [620, 1], [960, 1], [1120, 0]];

// The column's envelope radius (u) at height y (u), FX_SCALE 1, at +250 ms: three stacked lobes
// (ball, neck, cap) joined by a smooth max (SPEC 1.1.1 / TL.COLUMN; neck and cap widened to the
// GIF's capW, see column.md).
function lobe(y, yc, r, ry) { const q = (y - yc) / ry; return q * q >= 1 ? 0 : r * Math.sqrt(1 - q * q); }
function smax(a, b, k) { const h = clamp(0.5 + 0.5 * (a - b) / k, 0, 1); return b + (a - b) * h + k * h * (1 - h); }
// Refine round 2: a squat ball (ballRy < ballR) centred low, a short neck lobe, a thinner spine joining the ball
// to the cap (so the column never breaks) and the cap lobe: the GIF's snowman, with a pinch above the ball.
function envR(y, E) {
    const spine = E.spineR > 0 && y >= E.ballY && y <= E.capY ? E.spineR : 0;
    return smax(smax(smax(lobe(y, E.ballY, E.ballR, E.ballRy), lobe(y, E.neckY, E.neckR, E.neckRy), 2.5), spine, 2),
                lobe(y, E.capY, E.capR, E.capRy), 2.5);
}
// Does a round sprite (content radius c) at radial offset r and height y stay inside the envelope + poke at
// every height its disc covers? (The silhouette is the union of the sprites' discs, so a big disc at the
// ball's shoulder would otherwise fill the neck.)
function fits(r, y, c, poke, E) {
    for (let f = -0.9; f < 0.95; f += 0.3) if (r + c * Math.sqrt(1 - f * f) > envR(y + f * c, E) + poke + 1e-6) return false;
    return true;
}
// Skin placement: the content edge sits `poke` outside the envelope at height y. Where the disc does not fit
// (the ball's shoulders, the neck), it shrinks a little (to 70 %, never below 3.5 u) and is then pulled in
// toward the axis: a skin billow must always overlap the hot body. (Round-2 shells shrank to 35 % at the
// envelope's edge instead and floated as detached beads around the ball from +300 ms, column.md.)
function place(y, c0, poke, E, minF = 0.7) {
    const cMin = Math.min(c0, Math.max(minF * c0, 3.5 * E.k));
    let c = c0, r = Math.max(0, envR(y, E) - c + poke);
    for (let it = 0; it < 6 && !fits(r, y, c, poke, E); it++) {
        c = Math.max(cMin, c * 0.92);
        r = Math.max(0, envR(y, E) - c + poke);
    }
    for (let it = 0; it < 16 && r > 0 && !fits(r, y, c, poke, E); it++) r = Math.max(0, r - 0.75 * E.k);
    return [r, c];
}
// Interior placement: keep r, shrink the disc until it fits (at most to 35 %), then pull it in.
function fitIn(r, y, c0, poke, E) {
    let c = c0;
    for (let it = 0; it < 10 && !fits(r, y, c, poke, E); it++) c *= 0.9;
    for (let it = 0; it < 8 && r > 0 && !fits(r, y, c, poke, E); it++) r *= 0.7;
    return [r, c];
}
// azimuth warped so skin billows sit 60/40 on the +x side (away from the sun, as S1 shows)
const warpAz = a => a - 0.42 * Math.sin(a);

// Coverage-weighted mean heat (G) of the EXPLO and FUME cells, sampled sparsely from the atlas bytes.
function atlasHeatMean(atlas) {
    const px = atlas && atlas.pixels, P = atlas && atlas.cellPx, cols = (atlas && atlas.cols) || 8;
    if (!px || !P) return GREF_DEFAULT;
    const W = cols * P, step = Math.max(1, P >> 5);
    let sw = 0, sg = 0;
    for (let c = CELL.EXPLO; c < CELL.FUME + CELL.FUME_N; c++) {
        const x0 = (c % cols) * P, y0 = Math.floor(c / cols) * P;
        for (let y = 0; y < P; y += step) for (let x = 0; x < P; x += step) {
            const o = ((y0 + y) * W + x0 + x) * 4, r = px[o] / 255;
            if (r < 0.5) continue;
            sw += r; sg += r * px[o + 1] / 255;
        }
    }
    return sw > 0 ? clamp(sg / sw, 0.2, 0.95) : GREF_DEFAULT;
}

export function createLayer(ctx) {
    const sprites = ctx.sprites;
    const s = sprites.spec();
    // The heat of the texels that end up visible in the dense column is lower than the atlas mean (the crust
    // and creases of the front sprites dominate where they overlap); 0.68 x mean was measured on v5 (column.md).
    const gRef = VISIBLE_G * atlasHeatMean(ctx.atlas);
    const live = [];                         // { ev, E, P }
    let lastPut = 0, lastStrikes = 0;
    const cam = { x: 0, y: 0, z: 0, uy: 1, rx: 1, rz: 0 };

    // late = 1: the settled shape (TL.COLUMN.late overrides, from ~+760 ms): the GIF's ball top sinks and the head
    // widens and drops as the column cools (S1 / S4 at +400..+640); the sprites morph between the two placements.
    function envelope(TL, late = 0) {
        const C0 = TL.COLUMN, k = TL.FX_SCALE || 1, L = (late && C0.late) || {};
        const C = { ...C0, ball: { ...C0.ball, ...L.ball }, neck: { ...C0.neck, ...L.neck }, cap: { ...C0.cap, ...L.cap } };
        // older timelines have no ry / spine fields: fall back to the round-1 shape
        const capRy = C.cap.ry ? C.cap.ry * k : (C.top - C.cap.y - 2) * k;
        return {
            k,
            ballY: C.ball.y * k, ballR: C.ball.d * 0.5 * k, ballRy: (C.ball.ry || C.ball.d * 0.5) * k,
            neckY: C.neck.y * k, neckR: C.neck.d * 0.5 * k, neckRy: (C.neck.ry || 13) * k,
            spineR: (C.neck.spine || 0) * 0.5 * k,
            capY: C.cap.ry ? C.cap.y * k : (C.cap.y + 2) * k, capR: C.cap.d * 0.5 * k, capRy,
            top: C.top * k, whiteTop: (C.whiteTop || 64) * k,
        };
    }

    // ---- per-strike constants (impact) -----------------------------------------
    // Sprite record: g, x, z (offset at +250 ms), dx, dz (the outward slide still to come at 0 ms), y, up
    // (upward slide), w, rot, rotV, cell, frames, life (ms: the fire's flipbook length), skin, core,
    // tj (T jitter), msj (cooling-time jitter, ms), hf (h floor), bias, keepLow (LOW keeps every other).
    function build(ev, late = 0) {
        const TL = ctx.TL, E = envelope(TL, late), k = E.k, P = [];
        let i = 0;
        const H = (salt) => hash(ev.seed, i * 64 + salt);
        for (const [g, n, cell0, ncell, bias] of GROUPS) {
            for (let j = 0; j < n; j++, i++) {
                const p = { g, x: 0, z: 0, dx: 0, dz: 0, y: 0, up: 0, w: 10, rot: H(1) * TAU,
                            rotV: (H(2) * 2 - 1) * 0.35, cell: cell0, frames: ncell, life: 1400,
                            skin: 0, core: 0, tj: (H(3) * 2 - 1) * 0.05, msj: (H(4) * 2 - 1) * 70, hf: 0, dead: 0, crust: 0, old: H(13) < 0.32 ? 100 + 150 * H(14) : 0,
                            bias, keepLow: (j & 1) === 0, fr0: H(5) * 2.5, nx: 0, nz: 0, face: 0, late: 0, rim: 0, ny: 0, ez: 0 };
                const az = (j + 0.5 + (H(6) - 0.5) * 0.8) / n * TAU;
                const wa = warpAz(az), ca = Math.cos(wa), sa = Math.sin(wa);
                switch (g) {
                    case G.BACK: {   // big hot sprites on the axis: one continuous silhouette, sized to the envelope
                        const B = [[0, E.ballY + 1, 0], [-5, E.ballY, 2], [5, E.ballY, -2], [0, 23 * k, 0],
                                   [0, 35 * k, 0], [0, 47 * k, 0], [0, E.capY, 0], [0, E.capY + 0.55 * E.capRy, 0]][j];
                        const r0 = Math.hypot(B[0], B[2]) * k;
                        // the ball's backing stops 4 u inside the envelope: the outer skin grades white -> cream -> orange
                        // round 3: 4 -> 7 u (the white ball was ~20 % too wide: GIF white run 56 px of a 75 px ball at h 10)
                        // round 4: above y 40 u the backing stays 3 u inside (the head's skin band is 3-4 u deep)
                        const inset = (j < 3 ? 7 : B[1] > 40 * k ? 3 : 1.5) * k;
                        const [, c] = fitIn(r0, B[1], Math.max(4 * k, envR(B[1], E) - inset - r0), -inset + 1 * k, E);
                        p.x = B[0] * k; p.y = B[1]; p.z = B[2] * k; p.w = c / EFF; p.bias -= j * 0.5;
                        p.life = 1500; p.dead = 1; p.ball = j < 3 ? 1 : 0;
                        break;
                    }
                    case G.SHELL_BALL: {   // the ball's skin: edges 0.5–2.5 u outside the hot body
                        // y from 1 u to 85 % up the ball (round 2b: a fixed 1-22 u left full-size shells above the settled
                        // ball's top, which widened the pinch at h 25-35 GIF px)
                        p.y = 1 * k + (E.ballY + 0.85 * E.ballRy - 1 * k) * H(7);
                        // round 3: 15-21 u wide (was 9-14), never below 85 % of that, slide <= 1.5 u, so neighbours overlap
                        // by far more than 40 % and no shell reads as a disc apart from the mass
                        const [r, c] = place(p.y, (18 + 6 * H(8)) * k * EFF, (0.5 + 1.5 * H(9)) * k, E, 0.85);
                        p.w = c / EFF;
                        const slide = (0.8 + 0.7 * H(10)) * k;
                        p.x = ca * r; p.z = sa * r; p.dx = ca * slide; p.dz = sa * slide;
                        p.skin = 1.25; p.life = 1300; p.dead = 0.6; p.nx = ca; p.nz = sa; p.face = 1; p.ball = 1;
                        break;
                    }
                    case G.SHELL_COL: {   // the neck and cap skin, billowing out 2–4 u and up 3–6 u
                        p.up = (3 + 3 * H(11)) * k;
                        p.y = (22 + 40 * H(7)) * k;   // round 4: 22-66 -> 22-62 u (the head's top is ~70 u)
                        const yf = p.y + p.up;                                  // where it sits from +250 ms
                        // the neck (y 20-40) keeps its skin within 10 u of the axis; at y 22-50 only 1 u pokes out
                        // before +240, the rest billows out by +400 (pokeLate)
                        let poke = (0.5 + 2.0 * H(9)) * k;
                        const neckZ = sstep(18 * k, 21 * k, yf) * (1 - sstep(40 * k, 43 * k, yf));
                        const early = sstep(20 * k, 23 * k, yf) * (1 - sstep(49 * k, 52 * k, yf));
                        // round 4: 9-14 u wide above y 40 u (15-20 u made the head as wide as the ball)
                        const [r, c] = place(yf, lerp(15 + 5 * H(8), 9 + 5 * H(8), sstep(36 * k, 44 * k, yf)) * k * EFF, lerp(poke, Math.min(poke, 1 * k), early), E, 0.85);
                        let rr = r;
                        if (neckZ > 0) rr = Math.min(rr, Math.max(0, lerp(rr, 10 * k - c, neckZ)));
                        p.late = early > 0 ? Math.max(0, poke - 1 * k) * early * (1 - neckZ) : 0;
                        p.ez = early;                                           // white rim until ~+240 (GIF neck band)
                        p.w = c / EFF;
                        const slide = (1 + 1 * H(10)) * k;
                        p.x = ca * rr; p.z = sa * rr; p.dx = ca * slide; p.dz = sa * slide;
                        p.skin = 1; p.life = 1550; p.dead = 0.7; p.nx = ca; p.nz = sa; p.face = 1;
                        p.crust = sstep(0.62, 0.9, yf / E.top);
                        break;
                    }
                    case G.BALL: {   // m3 P10: the hot interior of the ball
                        p.y = 3 * k + (E.ballY + 0.45 * E.ballRy - 3 * k) * H(7);   // round 5: follows the ball (was a fixed 3-17 u)
                        const c0 = (14 + 7 * H(8)) * k * EFF;
                        // round 3: its edge stays 6 u inside the envelope (was 3): the outer ball is skin, not white
                        const [r, c] = fitIn(Math.max(0, envR(p.y, E) - 7 * k - c0) * Math.sqrt(0.15 + 0.85 * H(9)), p.y, c0, -6 * k, E);
                        p.w = c / EFF;
                        const slide = (1.0 + 0.5 * H(10)) * k * clamp(r / (4 * k), 0, 1);
                        p.x = Math.cos(az) * r; p.z = Math.sin(az) * r;
                        p.dx = Math.cos(az) * slide; p.dz = Math.sin(az) * slide;
                        p.life = 1300; p.dead = 0.6; p.ball = 1;
                        break;
                    }
                    case G.BALLC: {   // round 3: big hot sprites filling the ball's middle (20-24 u, y 4-12, r <= 6)
                        p.y = E.ballY + (-4 + 8 * (j + H(7)) / n) * k;   // round 5: around the ball's centre (was a fixed 4-12 u)
                        const r = 6 * k * Math.sqrt(H(9));
                        p.w = (20 + 4 * H(8)) * k;
                        p.x = Math.cos(az) * r; p.z = Math.sin(az) * r;
                        p.life = 1300; p.dead = 0.6; p.ball = 1;
                        break;
                    }
                    case G.CORE: {   // m3 P8: the hottest middle of the lower column; dies first
                        p.y = (6 + 20 * H(7)) * k;
                        p.w = (12 + 4 * H(8)) * k;
                        const r = 2 * k * Math.sqrt(H(9));
                        p.x = Math.cos(az) * r; p.z = Math.sin(az) * r;
                        p.up = (6 + 3 * H(11)) * k;
                        p.core = 1; p.life = 380 + 160 * H(12);
                        break;
                    }
                    case G.BODY: {   // m3 P0: the white body up the axis
                        p.y = (8 + 54 * (j + H(7)) / n) * k;
                        const c0 = lerp(16 + 6 * H(8), 9 + 5 * H(8), sstep(36 * k, 44 * k, p.y)) * k * EFF;   // round 4: 9-14 u above y 40 u
                        // round 3: above the neck the hot body stays 3.5 u inside the envelope (was 0.5), so the cap's skin
                        // (cream on the lit side, orange on the shadow side) is 3-4 u deep, around a narrow white core
                        const ins = (0.5 + 3 * sstep(40 * k, 50 * k, p.y)) * k;
                        // round 4: at least 0-2.5 u off the axis (the narrow head left them all on it: a regular ladder of crease arcs)
                        const [r, c] = fitIn(Math.max(2.5 * k * H(10), Math.min(5 * k, Math.max(0, envR(p.y, E) - 1.5 * k - ins - c0)) * Math.sqrt(H(9))), p.y, c0, -ins, E);
                        p.w = c / EFF;
                        p.x = Math.cos(az) * r; p.z = Math.sin(az) * r;
                        p.hf = 0.3; p.life = 1650; p.dead = 0.7;
                        break;
                    }
                    case G.CAP: {   // m3 P0 cap: whitest on its centre line, orange on top from frame 0
                        p.y = E.capY + (-8 + 12 * H(7)) * k;
                        const c0 = (9 + 5 * H(8)) * k * EFF;   // round 4: 15-21 -> 9-14 u, 3.5 u inside the envelope
                        const [r, c] = fitIn(Math.max(2.5 * k * H(10), Math.min(5 * k, Math.max(0, envR(p.y, E) - 5 * k - c0)) * Math.sqrt(H(9))), p.y, c0, -3.5 * k, E);
                        p.w = c / EFF;
                        p.x = ca * r; p.z = sa * r;
                        p.life = 1650; p.dead = 0.7;
                        break;
                    }
                    case G.CROWN: {   // the orange crown of billows over the cap, from frame 0
                        const th = 0.1 + 1.0 * Math.sqrt(H(7));                 // polar angle from the top (rad)
                        p.w = (9 + 4 * H(8)) * k;   // round 4: 13-17 -> 9-13 u
                        const ex = E.capR - EFF * p.w + 1.2 * k, ey = E.capRy - EFF * p.w + 1.2 * k;
                        p.x = Math.sin(th) * ex * ca; p.z = Math.sin(th) * ex * sa;
                        p.y = E.capY + Math.cos(th) * ey;
                        p.skin = 0.25 + 0.65 * sstep(0.55, 0.95, Math.cos(th));
                        // full (rim) skin only on the crown whose top is within 6 u of the column's top
                        p.rim = sstep(E.top - 12 * k, E.top - 6 * k, p.y + EFF * p.w);
                        p.life = 1650; p.dead = 0.6; p.nx = ca * Math.sin(th); p.nz = sa * Math.sin(th); p.ny = Math.cos(th);
                        p.crust = 0.7 + 0.3 * sstep(0.3, 0.9, Math.cos(th));
                        break;
                    }
                    case G.FLANK: {   // orange cauliflower billows on the right (shadow) flank, from frame 0
                        const a = -0.75 + 1.4 * (j + H(6)) / n;    // around +x (the default view's right side)
                        p.y = (44 + 20 * H(7)) * k;                // above the neck (GIF neck band 10-18 % orange); round 4: 46-72 -> 44-64 u (head top ~70 u)
                        const neckZ = sstep(18 * k, 21 * k, p.y) * (1 - sstep(40 * k, 43 * k, p.y));
                        const [r, c] = place(p.y, (9 + 5 * H(8)) * k * EFF, (1 + 1.5 * H(9)) * k, E, 0.85);   // round 4: 15-20 -> 9-14 u, poke 1-2.5 u
                        const rr = neckZ > 0 ? Math.min(r, Math.max(0, lerp(r, 10 * k - c, neckZ))) : r;
                        p.w = c / EFF;
                        p.x = Math.cos(a) * rr; p.z = Math.sin(a) * rr;
                        p.skin = 0.8; p.life = 1550; p.dead = 0.5; p.nx = Math.cos(a); p.nz = Math.sin(a); p.face = 1;
                        p.crust = 0.8 * sstep(0.55, 0.9, p.y / E.top);
                        break;
                    }
                    case G.CRUST: {   // the dark crust on the head's top and shadow-side outline (GIF +560..+1100)
                        // stored in the CAMERA frame (ar: screen-right, af: away from the camera), placed at run time
                        // round 4: 22 on the dome (top and upper left / right), 14 down the right (shadow) outline to the neck
                        // (GIF S1 +640: 6-10 px of near-black across the top and down the right side; ours was 1/6 of the outline)
                        p.w = (5 + 5 * H(8)) * k;
                        // past the envelope (the skin pokes 0.5-2.5 u): a lumpy edge (round 5: 2.5-6 -> 3-7 u; 55 % of that on the top face,
                        // which is the outline only in a low side view, where full pokes floated above the head)
                        const th0 = 0.1 + 1.3 * Math.sqrt(H(7));
                        const poke = (3 + 4 * H(9)) * k * (0.55 + 0.45 * sstep(0.2, 0.7, th0));
                        if (j < 22) {
                            const th = th0;                                    // polar angle from the cap's top
                            const ph = -0.45 + 2.45 * (j + H(6)) / 22;         // 0 = screen-right, pi/2 = far side (screen-up)
                            const ex = E.capR + poke - EFF * p.w, ey = E.capRy + poke - EFF * p.w;
                            p.ar = Math.sin(th) * ex * Math.cos(ph); p.af = Math.sin(th) * ex * Math.sin(ph);
                            p.y = E.capY + Math.cos(th) * ey;
                        } else {
                            // round 5: 24 sprites (was 14) from the ball's shoulder (was the neck + 4 u) to the cap (GIF S1 +640: 6-10 px of
                            // near-black down the whole right outline to the neck)
                            const y = lerp(E.ballY + 0.7 * E.ballRy, E.capY, (j - 22 + H(7)) / (n - 22));
                            // the flank crust is thinner and more broken (30 % gaps): a solid strip read as a dark pillar in the side view
                            const pk = (2.5 + 3 * H(9)) * k;                   // round 5: 2-4.5 -> 2.5-5.5 u
                            const ph = -0.35 + 0.8 * H(6), r = Math.max(0, envR(y, E) + pk - EFF * p.w);
                            p.ar = r * Math.cos(ph); p.af = r * Math.sin(ph); p.y = y;
                        }
                        p.gap = H(12) < (j < 22 ? 0.2 : 0.3) ? 1 : 0;         // ~20 % gaps (flank 30 %; round 4: 25 / 40 %): the peach skin shows through
                        p.life = 1650; p.dead = 0.5;
                        break;
                    }
                    case G.RING: {   // m3 P1 dark base ring (secondary): one near-black band hugging the ball's lower and side rim
                        // round 5: placed in the CAMERA frame at run time (like the crust), on the near arc only (TL.SMOKE_RING.arc, none
                        // behind the column), at the ball's silhouette: r[0] on the camera side (the ball's ground footprint), r[1] at the
                        // sides (its widest radius), rising a little at the sides; 32 puffs overlapping >= 70 % read as one band (the round-3
                        // ring was 24 separate petals 22-28 u out, a rosette with a lit gap between it and the ball)
                        const SR = TL.SMOKE_RING, RR = SR.r || [17.5, 22], arc = (SR.arc || 200) * Math.PI / 180;
                        const ph = (-0.5 + (j + 0.5 + (H(6) - 0.5) * 0.7) / n) * arc + (SR.arc0 || 0) * Math.PI / 180;   // 0 = toward the camera, + = screen-right
                        const sn = Math.sin(ph) ** 2;
                        p.rph = ph; p.R = (lerp(RR[0], RR[1], sn) + (H(9) - 0.5) * 2) * k;
                        p.y = (lerp(1.5, 5, sn) + 1.5 * H(10)) * k; p.up = 2 * k;
                        p.w = 0.85 + 0.3 * H(8);     // x SMOKE_RING.w (u)
                        p.cell = CELL.SMOKE + (j % CELL.SMOKE_N); p.frames = 1;
                        p.life = 2500;
                        break;
                    }
                }
                // round 4: the column is self-lit (SPEC 1.1.1): its interior never cools before its skin. Only the skin keeps
                // the early-cooling 'old' lumps; the interior's cooling jitter is smaller (a dark-brown 'eye' sat in the
                // middle of the dying ball (+800) and head (+1200) in the side and close views)
                if (g === G.BACK || g === G.BALL || g === G.BALLC || g === G.CORE || g === G.BODY || g === G.CAP) { p.old = 0; p.msj *= 0.4; p.inner = 1; }
                p.fq = 7 + 4 * H(15); p.fph = TAU * H(16);              // heat flicker (round 4)
                P.push(p);
            }
        }
        return { E, P };
    }

    // ---- per-frame evaluation (update) -------------------------------------------
    function putStrike(rec, ms) {
        const TL = ctx.TL, ev = rec.ev, E = rec.E, k = E.k;
        const low = ctx.quality === 'LOW';
        const sizeK = low ? 1.25 : 1;
        const sec = ms / 1000;
        const slideLeft = Math.exp(-DRAG * sec);                       // 1 at 0 ms -> 0.05 at 250 ms
        const grow = key(TL.COLUMN.grow, ms);
        liftK = TL.liftAt ? TL.liftAt(ms, TL.COLUMN) : 1;
        const rise = key(TL.COLUMN.rise, ms) * k;
        const skinK = key(TL.SKIN, ms), skinRimK = key(TL.SKIN_RIM || TL.SKIN, ms);
        const lateK = sstep(240, 400, ms);                             // the neck skin billows out after the white
        const mo = TL.COLUMN.morph ? key(TL.COLUMN.morph, ms) : 0;     // early -> settled shape
        const crustK = key(TL.CRUST || CRUST, ms);
        // judged round 1: the late axis strand is gone (the column dies bottom-up: TL.heatAt). The ball's near side sits
        // TL.COLUMN.ballFwd u nearer the camera (its bottom bulges below the impact on screen, as the GIF's fat ground ball)
        const ballFwd = (TL.COLUMN.ballFwd || 0) * k;
        const flashK = key(FLASH_A, ms);
        // judged round 1: the dead column collapses into a low, wide, ragged mass (TL.DEAD.collapse)
        const DC = TL.DEAD.collapse;
        // landing fix 2: the dead smoke's colour multiplier (FIRE ramp T 0 stop x deadM = TL.DEAD.rgb)
        const DR = TL.DEAD.rgb, deadM = [DR[0] * 255 / DEAD_RAMP0[1], DR[1] * 255 / DEAD_RAMP0[2], DR[2] * 255 / DEAD_RAMP0[3]];
        // LOW keeps fewer sprites: its dead smoke overlaps about 0.7 x as deep (smoke at +1760 0.855 -> 0.834, smokeRB 14.0 -> 2.4 on LOW)
        const clear = key(TL.DEAD.clear, ms), deadA = 1 - Math.pow(1 - TL.DEAD.cover, 1 / (low ? DEAD_DEPTH * 0.7 : DEAD_DEPTH));
        const young = -80 * (1 - sstep(400, 1100, ms));                // newer columns draw over older ones
        const ringA = key(TL.SMOKE_RING.a, ms), ringW = key(TL.SMOKE_RING.w, ms);
        // the stretch, at FX_SCALE; landing fix 2: its k follows TL.COLUMN.tall.kT (landing fix 3: over the column's whole life)
        const TT = TL.COLUMN.tall, tk = TT ? { ...TT, k: TT.kT ? key(TT.kT, ms) : TT.k, y0: TT.y0 * k, w: (TT.w || 0) * k } : null;
        // the skin shows at the silhouette and mostly on the right (shadow) side, as in the GIF: shell
        // sprites facing the camera or on the left take less of it
        let vx = cam.x - ev.x, vz = cam.z - ev.z;
        const vl = Math.hypot(vx, vz) || 1; vx /= vl; vz /= vl;
        let n = 0;
        s.mode = MODE.BILLBOARD;
        for (const p of rec.P) {
            if (low && !p.keepLow) continue;
            if (p.g === G.RING) {
                if (low || ringA <= 0.003) continue;
                const out = 1 - Math.exp(-8 * sec);                     // 0.85 R -> R, 92 % by +200 ms
                const R = p.R * (0.85 + 0.15 * out), cph = Math.cos(p.rph), sph = Math.sin(p.rph);
                const rdx = cph * vx + sph * cam.rx, rdz = cph * vz + sph * cam.rz;   // its radial direction on the ground
                s.x = ev.x + rdx * R; s.z = ev.z + rdz * R;
                s.y = p.y + p.up * Math.min(1, sec / 2);
                // oriented on screen by its radial direction (round 5: wider along the band than across it, so neighbours merge)
                const qx = cam.x - s.x, qy = cam.y - s.y, qz = cam.z - s.z, ql = Math.hypot(qx, qy, qz) || 1;
                const sxr = rdx * cam.rx + rdz * cam.rz, syr = -(rdx * vx + rdz * vz) * (qy / ql);
                s.w = p.w * ringW * 1.3; s.h = p.w * ringW * 1.15;
                s.rot = Math.atan2(syr, sxr) - Math.PI / 2 + 0.25 * p.rotV;
                s.cell = p.cell; s.frames = 1; s.frame = 0;
                s.ramp = -1; s.temp = 0; s.heatK = 0.5;
                const c = TL.SMOKE_RING.rgb; s.r = c[0]; s.g = c[1]; s.b = c[2];
                // a little erosion turns the puffs' soft fall-off into a ragged edge (round 5)
                // heavier on the screen-left (GIF S1: the band is darkest on the ball's lower-left rim; CORE's collar and spokes
                // already darken the lower right)
                s.a = Math.min(1, ringA * lerp(1.35, 0.75, sstep(-0.9, 0.9, p.rph))); s.cover = 1; s.erode = 0.35; s.boil = 0;
                s.sortBias = p.bias;
                s.soft = 2 * k;
                if (pullAndPut(s)) n++;
                continue;
            }
            if (p.g === G.CRUST) {   // dark crust: camera-frame placement, alpha by CRUST, behind the column
                if (crustK <= 0.003 || p.gap) continue;
                const ar = lerp(p.ar, p.ar1, mo), af = lerp(p.af, p.af1, mo), cy = lerp(p.y, p.y1, mo);
                const ox = ar * cam.rx - af * vx, oz = ar * cam.rz - af * vz;
                s.x = ev.x + ox; s.z = ev.z + oz; s.y = tallY(cy + rise * clamp(cy / E.top, 0, 1), tk);
                s.w = lerp(p.w, p.w1, mo) * sizeK; s.h = s.w * tallAsp(cy, tk);
                s.rot = p.rot + p.rotV * sec + WOB * Math.sin(TAU * 0.4 * p.fq * sec + p.fph);
                // round 4: near-black (GIF (67-76,41-58,33-40)) to +940, then back to the cap's red-orange by +1100 (GIF)
                // round 5: it forms by cooling, not by fading in: opaque within the first quarter of the CRUST ramp, its temperature
                // going from the cap's orange to near-black over the ramp (a half-transparent dark crust over the ground read as a
                // grey-blue patch at the ball's shoulder at +480)
                const back = sstep(940, 1100, ms), dk = sstep(0.1, 1, crustK) * (1 - back);
                s.ramp = RAMP.FIRE; s.temp = lerp(0.85 * TL.heatAt(ms, 1), 0.10 + 0.5 * p.tj, dk); s.heatK = lerp(0.45, 0.8, dk); s.r = s.g = s.b = 1;
                s.a = Math.min(1, 4 * crustK); s.cover = 1; s.erode = 0.1;
                s.cell = p.cell; s.frames = p.frames; s.frame = FRAME_HOT * tri(ms / CHURN_MS + p.fr0 * 0.4);
                s.boil = 0.16; s.sortBias = p.bias + young; s.soft = 2 * k;
                if (pullAndPut(s)) n++;
                continue;
            }
            // 'old' sprites cool early (holes and dark lumps); the upper column holds its orange evenly to ~+1240
            // and then crashes (GIF), so it takes little of that
            const hOld = clamp((p.y / k - 8) / 52, 0, 1);
            const age = Math.max(0, ms + p.msj + p.old * sstep(300, 700, ms) * (1 - 0.8 * sstep(0.4, 0.75, hOld)));
            // position: the outward / upward slide (drag), then the slow rise in proportion to height
            const yb = lerp(p.y, p.y1, mo) + p.up * (1 - slideLeft);
            let lo = lerp(p.late, p.late1, mo) * lateK;
            // round 4: the round-3 all-round flank swell (2-5 u above y 40 u) is gone (it made the young head as wide as the ball);
            // only the shadow (screen-right) side swells 2.5 u in the white phase, under its burnt-orange band (GIF S1 +80, h 55-70 px:
            // white core dx -15..+9, orange band dx +12..+30), settled by +360
            if ((p.face && p.g !== G.SHELL_BALL) || p.g === G.CROWN)
                lo += 2.5 * k * sstep(0.1, 0.6, p.nx * cam.rx + p.nz * cam.rz) * (1 - sstep(200, 360, ms)) * sstep(40 * k, 48 * k, p.y);
            s.x = ev.x + (lerp(p.x, p.x1, mo) + p.nx * lo - p.dx * slideLeft) * grow;
            s.z = ev.z + (lerp(p.z, p.z1, mo) + p.nz * lo - p.dz * slideLeft) * grow;
            s.y = tallY(yb + rise * clamp(yb / E.top, 0, 1), tk) * grow;
            s.w = s.h = lerp(p.w, p.w1, mo) * grow * sizeK;
            if (p.ball && ballFwd > 0) {
                // 0.35..1 of ballFwd by the sprite's bearing toward the camera, the lower half of the ball the most
                const rr = Math.hypot(p.x, p.z), nr = rr > 0.5 ? (p.x * vx + p.z * vz) / rr : 0;
                const f = ballFwd * (0.35 + 0.65 * sstep(-0.3, 0.8, nr)) * (1 - 0.5 * sstep(E.ballY, E.ballY + E.ballRy, p.y));
                s.x += vx * f * grow; s.z += vz * f * grow;
            }
            // round 4: a small rotational wobble (+-0.12 rad, 2.8-4.4 Hz, no net drift) reshapes the lumps in place (churn)
            s.rot = p.rot + p.rotV * sec + WOB * Math.sin(TAU * 0.4 * p.fq * sec + p.fph) * sstep(200, 320, ms);
            // temperature (SPEC 1.1.3); h from the sprite's own height
            // (judged round 1: the body's h floor, p.hf, only while the column is young: the base dies first, R1 litLo at +960)
            const h = Math.max(p.hf * (1 - sstep(600, 800, ms)), clamp((p.y / k - 8) / 52, 0, 1));
            const side = p.nx * cam.rx + p.nz * cam.rz;
            // |facing|: shells facing the camera or facing away (whose pokes show above the body, e.g. at the
            // ball's top) both sit inside the silhouette; only the sideways ones are the rim
            const facing = Math.abs(p.nx * vx + p.nz * vz);
            // the right-side (shadow) boost: below the cap (y < 45 u) only after the white (GIF neck band 16-18 %
            // orange at +0..+80, its right flank turns orange at the cap first)
            // round 3: 0.6 from frame 0 at every height (the GIF's shadow flank is orange from f0; round 2 held 0.15 below
            // y 45 u until +240 and left the young column uniform cream-white)
            // (the neck below y 42 u starts at 0.3: the GIF S1 neck band is 75 % white, 10-18 % orange at +0..+120)
            const sideB = p.y < 42 * k ? lerp(0.3, 0.6, lateK) : 0.6;

            // full (rim) skin only on the silhouette rim (outer 2-4 u), the ball's bottom rim and the crown's top
            // silhouette; the rest takes the lighter SKIN track, so the young column reads as one white pillar
            let rim = p.face ? sstep(0.35, 0.8, 1 - facing) : 0;
            // the ball's shoulders (y > 9-15 u: on screen the band under the neck, GIF S1 h 25-45 px, 75 % white at +0..+120)
            // keep a third of their skin until the white tears (+240..+400); the judges' 'full skin from 0' made that band
            // 45 % orange against the GIF's 10-18 %
            const shoulder = p.g === G.SHELL_BALL ? 1 - 0.67 * sstep(9 * k, 15 * k, p.y) * (1 - lateK) : 1;
            if (p.ez > 0) rim *= 1 - p.ez * (1 - sstep(200, 360, ms));   // the neck's rim turns orange only after the white
            let silhC = 0;
            if (p.g === G.CROWN) {   // the crown's silhouette: normal ~perpendicular to the view, or turned away
                const dx = cam.x - s.x, dy = cam.y - s.y, dz = cam.z - s.z, dl = Math.hypot(dx, dy, dz) || 1;
                silhC = sstep(0.55, 0.15, (p.nx * dx + p.ny * dy + p.nz * dz) / dl);
                rim = p.rim * silhC;
            }
            let skinT = p.g === G.CROWN ? lerp(0.6 * skinK, skinRimK, rim) : lerp(skinK, skinRimK, rim);
            // round 3: the lit (left) side loses half as much (0.3 x side, was 0.6): the GIF's upper column has ~20 px of
            // cream-tan skin on its lit side around the white core (h 65 px at +80: (221,210,176)..(219,173,113))
            // round 4: the lit (left) side keeps less skin until the white tears (GIF S1 +0..+200: white to the left outline)
            const sideL = lerp(0.55, 0.3, sstep(200, 320, ms));
            let skinWW = p.face ? clamp(0.3 + 0.7 * (1 - facing) + (side > 0 ? sideB : sideL) * side, 0.1, 1.5) : clamp(1 + 0.4 * side, 0.4, 1.3);
            if (p.g === G.SHELL_BALL) {
                // round 3: the ball's shells show only outside the white interior (it is drawn over them), so every one is
                // rim: peach-orange from frame 0, oranger on the shadow (right) side, cream on the lit side; SKIN_BALL
                // falls fast after the white so the body is one even cream at +320..+560 (no white core in orange beads)
                skinT = key(TL.SKIN_BALL || TL.SKIN_RIM, ms);
                // side-on shells (the ball's left / right outline) and the bottom row are rim; shells facing the camera or
                // away (the ball's front and shoulders) take a third of it, so the ball reads white to a thin rim (GIF)
                const rimB = Math.max(1 - facing, sstep(6 * k, 2 * k, p.y));
                skinWW = clamp(0.8 + 0.45 * side, 0.35, 1.25) * (0.33 + 0.67 * rimB);
            }
            const skinW = skinWW;
            // the young column is white on its left and orange on its right flank and crown (GIF +0..+280):
            // a cross-column gradient on every fire sprite, by its screen-right offset over the envelope radius
            // (above the ball only: the GIF's ball is white to its rim for the first ~300 ms)
            const px = ((s.x - ev.x) * cam.rx + (s.z - ev.z) * cam.rz) / Math.max(1, envR(yb, E));
            // refine round 2: only above the neck (y >= ~40 u), only the outer right part (round 3: px 0.3 -> 0.55, the wide
            // body sprites centred right of the axis turned half the cap orange), and the all-round top
            // term only above whiteTop, so the cap's centre stays white (GIF capBox (205,171,155) at +0)
            const grad = skinRimK * sstep(36 * k, 50 * k, yb) * (0.9 * sstep(0.55, 1.0, px) + 0.35 * sstep(E.whiteTop - 2 * k, E.whiteTop + 4 * k, yb));
            const heat = TL.heatAt(age, h);
            // skin + gradient never take more than 62 % of the heat: the young skin is orange, never dead smoke
            // (round 3: the crown and the upper skin take at most 50 %: they read tan-orange (GIF (204-221,153,102)), not a
            // salmon hat or slab; GIF S4 shows no strong orange flank at all)
            let T0 = heat - Math.min((p.g === G.CROWN || p.g === G.FLANK || p.g === G.SHELL_COL ? 0.5 : 0.62) * heat, p.skin * skinW * skinT * shoulder + grad);   // jitter-free: decides death
            // judged round 1: the flash (FLASH_A): the interior and the camera-facing shells clip flat white; side-on shells (the rim),
            // the crown and the shadow flank keep their skin
            if (flashK > 0 && p.g !== G.CROWN && p.g !== G.FLANK) {
                const inside = p.inner ? 1 : 1 - sstep(0.3, 0.75, 1 - facing);
                if (inside > 0) T0 = lerp(T0, Math.max(T0, FLASH_T), flashK * inside);
            }
            if (p.g === G.SHELL_BALL) {
                const sk = key(BALL_SOOT, ms) * sstep(0.35, 0.75, 1 - facing) * (1 - sstep(6 * k, 11 * k, p.y));
                if (sk > 0) T0 = lerp(T0, Math.min(T0, BALL_SOOT_T + p.tj), sk);
            }
            // the dark crust on the cap's top and upper-right edge (GIF +560..+1000, gone by +1120)
            // round 3: only on the silhouette (crown: its rim; shells: side-on), never on the cap's top face, where it made
            // dark-brown islands (a rosette) instead of the GIF's dark outline
            // the wide skin sprites near the axis cover the cap's top face, so their normal says nothing about where they
            // show: only those centred on the right outline (screen offset > 0.55 of the radius) take it; the dark outline
            // on the top comes from the CRUST group behind the column
            const silh = p.g === G.CROWN ? silhC * sstep(0.3, 0.7, px) : sstep(0.6, 0.95, px);
            const crust = p.crust > 0 ? p.crust * crustK * clamp(0.6 + 0.7 * side, 0, 1) * silh : 0;
            if (crust > 0) T0 *= 1 - 0.45 * crust;
            // round 4: a vertical heat gradient over the head's top 14 u (T 1.0 at y 61 u, 0.68 at 68 u, 0.5 from 75 u) until +320 (then it fades by +640): the GIF's white
            // body stops 70-80 px above the impact under a 20-30 px cream -> orange cauliflower crown ((231,219,185) ->
            // (215,150,92)); ours was clipped white to the very top. By the sprite's upper content edge, not a skin (a
            // uniform crown skin made the rejected salmon hat).
            const yT = (yb + 0.4 * EFF * lerp(p.w, p.w1, mo)) / k;
            if (yT > 61) {
                const tm = (yT < 68 ? lerp(1.0, 0.68, (yT - 61) / 7) : lerp(0.68, 0.5, Math.min(1, (yT - 68) / 7))) + 0.5 * sstep(320, 640, ms);
                T0 = Math.min(T0, tm);
            }
            // round 4: after +600 the top of the head runs 0.05 cooler than the body (the GIF's cap is its most saturated part)
            // (landing fix 1 made it 0.11 from +1100.) Judged round 1: gone by +1100, so the floating cap (TL.HEAT_CAP) is the last part
            // to burn (S4 lit run at +1280 0 -> see notes_explosion.md); the re-stretch that made the dying cap too tall is gone
            T0 -= 0.05 * sstep(560, 680, ms) * sstep(59, 65, yT) * (1 - sstep(1000, 1100, ms));
            // round 4: the white phase's shadow flank: side-on skin billows on the screen-right of the upper column (y 32-62 u) are
            // a burnt-orange cauliflower band (GIF S1 f16/f18 right flank (175-189,100-114,57-62), brown spots), so the white
            // body pops as the heat source; front-facing shells and the neck stay white (column.md 7.5)
            if ((p.face && (p.g === G.SHELL_COL || p.g === G.FLANK)) || p.g === G.CROWN) {
                const wS = sstep(0.1, 0.5, side) * sstep(0.0, 0.45, 1 - facing) * sstep(30 * k, 34 * k, p.y) * (1 - sstep(60 * k, 64 * k, p.y))
                    * (1 - sstep(200, 340, ms));
                if (wS > 0) T0 = lerp(T0, Math.min(T0, 0.36 + 1.2 * p.tj), wS);
            }
            // landing fix 1: the neck core (TL.COLUMN.neckCore): BODY sprites in the neck band burn at least NC.T over +480..+900,
            // with less crease contrast (heatK), narrower and drawn in front (below)
            const NC = TL.COLUMN.neckCore;
            const nb = NC && p.g === G.BODY ? sstep(NC.y[0] * k, NC.y[1] * k, p.y) * (1 - sstep(NC.y[2] * k, NC.y[3] * k, p.y))
                * sstep(NC.ms[0], NC.ms[1], ms) * (1 - sstep(NC.ms[2], NC.ms[3], ms)) : 0;
            if (nb > 0) T0 = lerp(T0, Math.max(T0, NC.T), nb);
            // round 4: self-lit: the interior burns a little hotter than the skin as the column cools (no dark 'eye')
            // (it fades with the heat, so a dead inner sprite is fully dead smoke and clears with TL.DEAD)
            if (p.inner) T0 += (p.ball ? 0.03 * (1 - sstep(800, 900, ms)) : 0.015) * sstep(500, 800, ms) * sstep(0, 0.1, heat);   // (judged round 1: the ball's bonus ends by +900, its base dies first)
            // landing fix 1 (7.3 / SPEC 3.1 white px at +640 / +720 <= 100 / <= 20; they were 209 / 75 on the taller column): over
            // +480..+880 the body and the cap run 0.08 / 0.11 cooler. The late white specks were their lump peaks (only these two
            // groups cooled by 0.06: white px at +720 75 -> 5; the ball's groups or the skin shells: 69 / 58); the neck core keeps the
            // column joined through the cooler neck. The one white lump left in the cap box at +720 is a FLANK sprite's.
            if (p.g === G.BODY || p.g === G.CAP) T0 -= (p.g === G.CAP ? 0.11 : 0.08) * sstep(480, 580, ms) * (1 - sstep(800, 880, ms));
            // round 4: heat flicker (the GIF's lumps churn frame to frame): a pure function of t, no translation
            const flick = 0.06 * Math.sin(TAU * p.fq * sec + p.fph) * sstep(300, 420, ms) * (1 - sstep(1250, 1350, ms));
            const T = T0 + p.core * 0.1 + p.tj + flick;
            let a = 1, erode = 0, dTint = 0;
            // judged round 1 (column / scary lenses: the dead smoke stood as the column's full-height silhouette, a 'ghost pillar';
            // the GIF's column breaks up from ~+900 and its soot spreads wide): from DC.die (by height: the base first) over DC.ms every
            // sprite sinks to DC.keep of its height (+ DC.lift) and moves out (x 1 + DC.spread, + DC.push u along a hashed bearing, the
            // upper puffs more); the dead ones also grow (DC.grow) and their top clears DC.topLead ms ahead of the base
            let col = 0, hU = 0;
            if (DC) {
                hU = clamp(yb / E.top, 0, 1);
                const die = lerp(DC.die[0], DC.die[1], sstep(0.05, 0.75, h));
                col = sstep(die, die + DC.ms, ms);
                if (col > 0) {
                    const ox = s.x - ev.x, oz = s.z - ev.z, sp = 1 + DC.spread * col, push = lerp(DC.push[0], DC.push[1], hU) * k * col;
                    s.x = ev.x + ox * sp + Math.cos(p.rot) * push;
                    s.z = ev.z + oz * sp + Math.sin(p.rot) * push;
                    s.y = lerp(s.y, s.y * DC.keep + DC.lift * k, col);
                }
            }
            if (p.g === G.CORE) a = 1 - sstep(p.life - 120, p.life, ms);
            if (a <= 0.003) continue;
            const dd = sstep(0.12, 0, T0);                                    // 0 burning .. 1 dead
            // the dying column tears along its creases; the ball darkens first and opens holes only below T 0.30 (round 3:
            // SPEC 1.1.3 'darken, do not open holes'; it read as grapes with ground between them from +360)
            const eT = p.ball ? 0.30 : 0.42;
            if (T0 < eT) erode = 0.45 * clamp((eT - T0) / 0.3, 0, 1) * (1 - dd);
            if (T0 < 0.12) {   // the dead column: smoke that settles low and wide and is torn away by DEAD.clear (nothing is left at +2880)
                const d = dd;
                let cl = clear;
                if (DC) {
                    cl = key(TL.DEAD.clear, ms + DC.topLead * hU);
                    s.w = s.h = s.w * (1 + (0.15 + DC.grow * col) * d);
                } else {
                    s.w = s.h = s.w * (1 + (0.2 + 0.25 * (1 - clear)) * d);
                    s.y += 3 * k * (1 - clear);
                }
                a *= lerp(1, deadA * p.dead, d) * Math.pow(cl, DEAD_CLEAR_POW);
                dTint = d * d;
                // it tears along the creases: erode 0.3 -> 0.7 as it clears, then up to DEAD_ERODE_END (no faint tail, see DEAD_CLEAR_POW)
                erode = Math.max(erode, d * (0.3 + 0.4 * sstep(0.85, 0.3, cl) + (DEAD_ERODE_END - 0.7) * sstep(0.35, 0, cl)));
                if (a <= 0.003) continue;
            }
            // atlas heat contrast: by temperature (TL.HEATK), softer on the young skin (the GIF's early orange
            // billows are smooth, lit by the white), full on the crust (its rim crust and creases go dark)
            let heatK = key(TL.HEATK, T0);
            if (p.skin > 0) heatK *= 0.75 + 0.25 * sstep(200, 450, ms);
            // round 3: the young orange skin (the shadow flank and the crown, T0 < 0.75) is a cauliflower of tan lumps with
            // dark creases in the GIF (f16-f22: (204-221,136-153,85-102) lumps, (153-176,85-103,33-49) creases), not a flat
            // salmon slab: full crease contrast on it until the white tears
            if (p.skin > 0 && T0 < 0.75) heatK = lerp(heatK, 0.62, (1 - sstep(240, 420, ms)) * sstep(0.75, 0.6, T0));
            if (nb > 0) heatK *= 1 - (1 - NC.heatK) * nb;
            if (crust > 0) heatK = lerp(heatK, 0.9, crust);
            // round 4: as the column cools (T0 0.8 -> 1.0), the colour track anchors at the lump heat (G_LUMP) instead of the visible mean:
            // a higher contrast then darkens the creases (GIF (150,95,70) at +800, (120,80,62) at +1000) instead of pushing the
            // lumps to white (GIF lumps (215,150,92)); the white phase keeps the mean anchor its timing was fitted with
            const gA = lerp(gRef, G_LUMP, sstep(1.0, 0.8, T0));
            const tempK = 1 / (1 - heatK * (1 - gA));
            s.ramp = RAMP.FIRE; s.temp = Math.max(0, T) * tempK; s.heatK = heatK;
            s.r = s.g = s.b = 1;
            if (dTint > 0) {
                s.temp *= 1 - dTint; s.r = lerp(1, deadM[0], dTint); s.g = lerp(1, deadM[1], dTint); s.b = lerp(1, deadM[2], dTint);
                // judged round 1: the settled smoke takes the atlas shading (ramp off: DEAD.rgb x mix(1, texel heat, heatK), divided
                // by the atlas mean so its mean colour stays DEAD.rgb), so it reads as lumpy smoke and not as a flat tube
                if (DC && dd >= 0.95) {
                    const hk = DC.tex * col * sstep(0.95, 1, dd), m = 1 / (1 - hk * (1 - gRef));
                    s.ramp = -1; s.temp = 0; s.heatK = hk;
                    s.r = TL.DEAD.rgb[0] * m; s.g = TL.DEAD.rgb[1] * m; s.b = TL.DEAD.rgb[2] * m;
                }
            }
            s.a = a; s.cover = 1; s.erode = erode;
            s.cell = p.cell; s.frames = p.frames;
            // flipbook: frames 0..20 churn in place over the fire's life, 21..24 as it dies (never the
            // fully eroded tail: the dead smoke stays a mass and clears by alpha and erode)
            // round 4: the hot frames (0..20, silhouette kept) play back and forth at ~57 frames/s (31 frames per 0.9 s; they ran
            // over the sprite's whole life, 1.3-1.65 s, and the fire looked frozen: MAD 6 per 80 ms against the GIF's 19-21)
            const fHot = FRAME_HOT * tri(age / CHURN_MS + p.fr0 * 0.4);
            s.frame = Math.min(p.frames - 1, fHot + 4 * clamp((0.3 - T) / 0.3, 0, 1));
            // round 4: 0.10 -> 0.16 once it is orange (SPEC 1.1.2: 0.12-0.18); round 5: 0.30 (the GIF's fine dark grain; cap SD 20-23 -> 24-31); the cream phase keeps 0.10 (at T ~0.95 a stronger
            // boil draws glossy white veins through the cream lumps)
            // landing fix 1: 0.30 -> 0.22 in the orange phase, 0.34 over +700..+880: the boil's peaks printed white specks on the
            // taller peach column (white px at +640 / +720 218 / 80 at 0.22, 186 / 66 at 0.16), and over +700..+880, with the cooler
            // body, the grain is what holds the cap's contrast (cap luminance SD at +720 26.8 / 27.5 / 28.0 at 0.30 / 0.32 / 0.34,
            // 7.3: >= 27; ball grain 11.1 -> 11.4, >= 11)
            // landing fix 3: 0.34 -> 0.38 over +700..+880: on the shorter column (TL.COLUMN.tall.kT) the cap box (h 60-80 GIF px) sits
            // higher up the head, where it is more even (cap SD at +720 26.1 -> 27.6, >= 27; white px at +720 13 -> 15, <= 20; grain 11.7;
            // 0.39 gave SD 28.0 but white px 19)
            s.boil = lerp(0.22 + 0.16 * sstep(600, 700, ms) * (1 - sstep(880, 960, ms)), 0.10, sstep(0.8, 0.92, T0));
            if (dTint > 0) s.boil *= 1 - dTint;   // landing fix 2: no boil on the dead smoke (its warm texels made it brown)
            s.sortBias = p.bias + young - (nb > 0 ? NC.bias * nb : 0);
            s.soft = 2 * k;
            if (nb > 0) s.w *= 1 - NC.w * nb;
            s.h = s.w * tallAsp(yb, tk);
            if (pullAndPut(s)) n++;
        }
        // the white-hot glow: additive, over the column, gone by ~380 ms
        const gA = key(GLOW_A, ms);
        if (gA > 0.003) {
            for (let j = 0; j < GLOWS.length; j++) {
                if (low && j === 1) continue;
                const [gy, gw, ga] = GLOWS[j];
                s.x = ev.x; s.z = ev.z; s.y = tallY(gy * k, tk) * grow;
                s.w = gw * k * grow; s.h = s.w * tallAsp(gy * k, tk); s.rot = 0;
                s.cell = CELL.GLOW; s.frames = 1; s.frame = 0;
                s.ramp = -1; s.temp = 0; s.heatK = 0; s.r = 1.0; s.g = 0.97; s.b = 0.93;   // round 5: was (1, 0.93, 0.80), a cream cast
                s.a = ga * gA; s.cover = 0; s.erode = 0; s.boil = 0; s.sortBias = 0; s.soft = 0; s.pull = 0;
                if (pullAndPut(s, BATCH.GLOW)) n++;
            }
        }
        // judged round 1: the halo hugging the silhouette (HALO)
        const hA = key(HALO_A, ms);
        if (hA > 0.003) {
            for (let j = 0; j < HALO.length; j++) {
                const [hy, hw, ha] = HALO[j], yy = hy * k;
                s.x = ev.x; s.z = ev.z; s.y = tallY(yy, tk) * grow;
                s.w = hw * 2 * envR(yy, E) * grow; s.h = s.w * tallAsp(yy, tk) * 1.25; s.rot = 0;
                s.cell = CELL.GLOW; s.frames = 1; s.frame = 0;
                s.ramp = -1; s.temp = 0; s.heatK = 0; s.r = HALO_RGB[0]; s.g = HALO_RGB[1]; s.b = HALO_RGB[2];
                s.a = ha * hA; s.cover = 0; s.erode = 0; s.boil = 0; s.sortBias = 0; s.soft = 0; s.pull = 0;
                if (pullAndPut(s, BATCH.GLOW)) n++;
            }
        }
        return n;
    }

    // pull done here (not by the engine), so the order inside the column does not depend on the engine:
    // a sprite whose camera-facing quad would cross y = 0 moves toward the camera along the view ray and
    // shrinks so its screen footprint is unchanged; sortBias gets the same distance back.
    function pullAndPut(sp, batch = BATCH.VOLUME) {
        sp.y *= liftK;   // the column rises from the ground and stands lower (TL.COLUMN.lift)
        const need = EFF * 1.12 * Math.max(sp.w, sp.h || 0) * cam.uy - sp.y + 0.4;    // how far below y = 0.4 its content reaches
        let pull = 0;
        if (need > 0) {
            const dx = cam.x - sp.x, dy = cam.y - sp.y, dz = cam.z - sp.z, L = Math.hypot(dx, dy, dz);
            const ry = dy / L;
            if (ry > 0.05) {
                pull = Math.min(14, need / ry);
                const kk = (L - pull) / L;
                sp.x += dx / L * pull; sp.y += dy / L * pull; sp.z += dz / L * pull;
                sp.w *= kk; sp.h = (sp.h || sp.w / kk) * kk;   // round 5: keeps a stretched sprite's aspect (was h = w)
            }
        }
        sp.y += baseY;
        sp.sortBias += pull;
        sp.pull = 0;
        return sprites.put(batch, sp);
    }

    return {
        replaces: [PIECE.EXPLOSION, PIECE.NAPALM],   // both stay owned: the hub hides a legacy piece only while a layer owns it (ABILITY_SPEC 7.4)

        impact(ev) {
            const r = build(ev, 0), r1 = build(ev, 1);
            for (let i = 0; i < r.P.length; i++) {   // the same sprite (same hashes) in the settled shape
                const p = r.P[i], q = r1.P[i];
                p.x1 = q.x; p.y1 = q.y; p.z1 = q.z; p.w1 = q.w; p.late1 = q.late; p.ar1 = q.ar; p.af1 = q.af;
            }
            live.push({ ev, E: r.E, P: r.P });
        },

        update(t, frame) {
            const e = frame.camera.matrixWorld.elements;
            cam.x = e[12]; cam.y = e[13]; cam.z = e[14]; cam.uy = e[5];
            const rl = Math.hypot(e[0], e[2]) || 1;
            cam.rx = e[0] / rl; cam.rz = e[2] / rl;
            s.ax = 0; s.ay = 1; s.az = 0;
            let n = 0;
            for (let i = live.length - 1; i >= 0; i--) {
                const rec = live[i];
                const msRaw = (t - rec.ev.t0) * 1000;
                if (msRaw > END_MS) { live.splice(i, 1); continue; }
                // ABILITY_SPEC 1.3 item 5 / 10.3 B2: the column starts at render time t0. The impact event arrives in tick I_k, so
                // the frame drawn after that tick (render time t0 - 1/60) still shows the falling bomb on its ring: no fire yet.
                if (msRaw < -START_TOL_MS) continue;
                baseY = rec.ev.y || 0; cam.y -= baseY;
                n += putStrike(rec, Math.max(0, msRaw));
                cam.y += baseY; baseY = 0;
            }
            lastPut = n; lastStrikes = live.length;
        },

        warmUp() {
            // one sprite per cell family (one program; this only makes the atlas resident)
            s.mode = MODE.BILLBOARD; s.x = 0; s.y = 10; s.z = 0; s.w = s.h = 1; s.a = 0.01; s.cover = 1;
            s.ramp = RAMP.FIRE; s.temp = 1; s.heatK = 0.5; s.erode = 0; s.boil = 0.15; s.sortBias = 0; s.pull = 0;
            for (const c of [CELL.EXPLO, CELL.FUME, CELL.SMOKE]) { s.cell = c; s.frames = 1; s.frame = 0; sprites.put(BATCH.VOLUME, s); }
            s.cell = CELL.GLOW; s.cover = 0; s.ramp = -1; sprites.put(BATCH.GLOW, s);
        },

        clear() { live.length = 0; },
        setQuality() {},
        disable() {},
        stats() { return { strikes: lastStrikes, sprites: lastPut, gRef: +gRef.toFixed(3) }; },
    };
}
