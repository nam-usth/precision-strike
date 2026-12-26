// impactCore.js — strike-VFX layer 'core' (owner: CORE).
// ============================================================================
// Everything at the impact except the column body (SPEC.md 1.2–1.6):
//   - ground light: one pooled point light per impact (ctx.lights), plus a ring of soft GROUND discs
//     that carries the orange band to ~45 u and saturates the lit sand (a point light cannot
//     lower blue), a broken red-orange rim at the ball's lower edge and flanks and a few short red-orange
//     streaks (spray) for the first 180–240 ms, faint additive striae on the lit skirt (0–280 ms), and a
//     short white pop at the bomb point (0..50 ms, from the release event's impact); all on LIGHT_TRACK (full to +200,
//     gone by +1000). Nothing is drawn or lit before render time t0 (ABILITY_SPEC 1.3 item 5, 10.3 B2);
//   - vertical light shafts: thin peach-white AXIS streaks taller than the column, mostly on the
//     camera-left side, full from frame 0, gone by +320 ms;
//   - ground starburst: short blunt dark stubs rooted under the ball, on the camera side (5–6 within 75 deg of the
//     camera-down direction at 0 ms, 12–14 within 110 deg by +240 ms), at C.spokes(ev.seed)'s angles inside that
//     window (GROUND's decal spikes follow C.spokes) plus hashed fill-ins (spokeAngles()), gone by +1700;
//   - the soot collar: a dark brown band hugging the ball's lower rim and flanks from +200 ms (two puffs, darkest at
//     the rim), within SPEC 5.1 item 6;
//   - rim needles (m3 P7: short white needles poking out of the soot band along the lower rim, +80..+420 ms), short-lived pale sparks (m3 P4),
//     8 small dust-coloured rock chips (m3 P6), streaked along their motion and gone from the air by +500 ms,
//     4 of them hot (a tiny ember head and a dotted trail, m3 P9, to ~0.8 s), and static cinders (embers)
//     scattered on the ground from +280 ms.
// Per-strike sprites stay inside SPEC 2.9 (GROUND <= 24, GLOW <= 20, SPARK <= 500; LOW half).
// No screen flash, no exposure punch: the legacy 'flash' piece is taken and dropped.
//
// Sprites have no depth write, so the SPARK batch would draw over the column. Particles behind or
// inside the column's envelope (TL.COLUMN, while the column burns) are faded out analytically
// (occl()), and the needles are clipped to where they leave the envelope, so they poke out of the
// rim as in the GIF. Trail dots, sparks and young rock chips are also hidden IN FRONT of the column
// (occl(..., full)): nothing prints specks on the white body.
//
// Contract (SPEC.md 2.8, docs/sc2/integration.md): everything drawn is a closed form of render time
// t and ev.t0; per-particle constants are hashed from ev.seed in impact(). No Math.random, no wall
// clock, no GPU resource (this layer only puts sprites and borrows pooled lights).
// Widths in this file are VISIBLE widths (what the eye reads); the quad width is derived from the
// live atlas cell's measured half-max width (fill()), so the look survives atlas changes.
// ============================================================================
import { MODE, BATCH, CELL, RAMP, clamp, lerp, sstep, hash, key, dragPos, dragVel, firstHit, spokes as spokeSet } from './common.js';

export const RAMPS = {};   // TAIL, EMBER, SPARK: the SPEC 2.7 defaults (timeline.js RAMPS) are used as they are

const DEG = Math.PI / 180;

// ---- local tuning (CORE). Distances in u at FX_SCALE 1, times in ms after impact.
const LIGHT_TAG = 'core';
const DISC_VIS = 0.6;                                      // the no-cell soft disc's visible diameter / quad size (A >= ~0.4)
// Rework landing fix (ABILITY_SPEC 1.3 item 5, 10.3 B2): the release pre-light is gone. It lit the ground and put a white pop
// on the bomb from -40 ms (S4's f066, where the GIF's impact falls inside the frame before its first fire frame), so the
// frames labelled -40 and -17 ms showed a lit disc and a white dot where the dark bomb must read on its ring. A strike now
// draws and lights nothing before render time t0 (START_TOL_MS: float error in the render clock); the pop fades after t0.
const START_TOL_MS = 0.5;
const PRE_DOT_A = [[0, 1], [50, 0]];                       // the white pop at the bomb (S4 f66: 15 x 13 GIF px), from t0 only
// pull / soft keep the billboard glows off the ground plane: a billboard of half-size s at height y reaches down to
// y - 0.56 s in the sc2 view, and the terrain's depth test sliced it flat (the r2 "half-sun"); soft fades what is left.
const PRE_DOT = { size: 7, y: 3.5, rgb: [1.6, 1.55, 1.45], pullK: 0.62, soft: 2 };
// r2: the lit ground. GIF S1 (lower half, dRGB against the bare ground, GIF px from the impact): 45–60 +52/+21/−21,
// 60–80 +49/+22/−7, 80–100 +23/+10/0, 100–125 +4/+2/0, beyond ~0: the orange light is FLAT out to ~40 u and gone
// by ~55 u, and its colour is the light's own (dG ≈ 0.43 dR, dB < 0). A point light is centre-peaked whatever its
// height (and its centre is under the column), so it is turned down (LIGHT_LOCAL.k) and a ring of soft GROUND discs
// carries the flat band: n no-cell discs of radius r centred rc from the impact (ring turned by a hashed phase, each
// disc jittered by jit u, so the faint outer edge is not a regular flower). Their sum is flat from ~20 to ~40 u and
// gone by ~55 u (fitted to the ring targets, scratch fit4.mjs). One wide disc cannot do it: the engine's near fade
// (smoothstep(1 + 0.5 w, 2 + 1.6 w, depth)) dims a 150 u quad in the close camera. Colour: per unit of coverage it adds
// dR : dG : dB ≈ 1 : 0.4 : −0.35 on the desert sand (cover 0.6 takes the blue down, the light cannot), not v6's
// opaque orange "sticker" (cover 0.8) nor its narrow 44 u disc.
// r3: 6 discs (the GROUND budget, SPEC 2.9: core <= 24) at rc 29, r 27 (flat to ~36 u, ~0.25 at 46 u, gone by 53 u),
// light dist 58 -> 50 (the 80-125 GIF px rings were 10-15 too bright at S4), a colour with less blue at cover 0.7
// (the lit sand read pale: (225,154,109) at S4 vs the GIF's (217,136,68); cover 0.76 matched S4 better but pushed the
// close camera's 200-300 px ring to dG +1..+8 against the judged target of about +22: the "sticker" again).
// r5 (judges, refine round 3: "pale peach where the GIF's skirt is saturated orange"; target (215 +- 10, 140 +- 12,
// 65 +- 15) at 45–60 GIF px for 0..+400): the discs are a saturated tint, alpha-over at cover 1 (the blend is
// premultiplied, so a true multiply is not available: replacing half the sand with (0.9, 0.48, 0.06) takes its blue
// down by ~45 % and lifts red, the (1.45, 1.0, 0.55) tint the judge asked for). Radius and timing unchanged.
// r6 (judges, refine round 4: "the ground light changes the hue instead of brightening it: dG +4 where the GIF has +34,
// and the lit edge ends ~20 px short"): a paler tint (1.0, 0.62, 0.18) lifts G and B by ~15, and the ring is refitted
// (scratch fit2.mjs) so the sum is flat (0.52–0.56) from 22 to 34 u, 0.42 at 40 u, 0.23 at 46 u and gone by 52 u
// (r5: 0.29 at 40 u, 0.12 at 46 u). erode cuts the soft disc's long tail, so a wider disc still ends at 52 u.
// LOW draws 4 discs (its own fit: erodeLow, aLow).
// r7 (judges, refine round 5: "the ground light is ~2x too bright and too yellow and lasts too long: an orange fog disc
// that lowers the column's contrast"; "the 6-disc ring with erode 0.28 shows rounded scallops at 80-100 GIF px"): no
// erode (the plain soft-disc falloff, so the outer part is a smooth ramp, scallop <= +-0.04 at 46-50 u, scratch fit7.mjs),
// the ring refitted (rc 26, r 40 at a 0.38: coverage 0.60 at 18 u, 0.55 at 26, 0.47 at 34, 0.33 at 42, 0.16 at 50, 0.03 at
// 58 u, scallop <= +-0.02), alpha 0.55 -> 0.38 (not half: at 0.3 the GIF's 60-80 GIF px lower ring, dR +49, fell to +27), a
// redder tint (the column's bloom adds a neutral +(20..45) haze on top), the ring's centre 4 u toward the camera (the GIF's
// far side is lit less: upper ring dR +36 against +53 below), and LIGHT_TRACK's faster fade.
const GLOW_DISC = { n: 6, rc: 26, r: 40, erode: 0, jit: 1, nLow: 4, rcLow: 22, rLow: 42, erodeLow: 0, aLow: 0.48,
                    rgb: [0.9, 0.35, 0.05], cover: 1, a: 0.29, nearShift: 4 };
// joint pass (rework phase 1, ABILITY_SPEC 7.3): rgb (1, 0.5, 0.12) -> (0.9, 0.35, 0.05), a 0.38 -> 0.29: lit ring dR at +0 85 -> 55
// (GIF 46), dRGB at +200 (73, 41, -3) -> (46, 18, -12) (GIF (42, 20, -10)).
// r7: TL_OVERRIDE_LIGHT_TRACK. The GIF's lit ring (S1, lower 60-80 GIF px, dR against the bare ground) is 49 at +0, 44 at
// +200, 40 at +280, 32 at +360, 22 at +480, 11 at +640: full to +200, half by ~+560, gone by +1000 (judged track).
// TL.LIGHT.track holds full to +400. Used by the point light and the glow discs (TL.GROUND_GLOW is the same track).
// joint pass: faster after +280 (0.8 / 0.6 / 0.5 at +360 / 480 / 560 -> 0.72 / 0.42 / 0.32): at +480 the GIF's ring is already darker
// than the bare ground (7.3: dRGB (-3, -9, -22)); ours read (22, 12, -8)
const LIGHT_TRACK = [[0, 1], [200, 1], [280, 0.9], [360, 0.72], [480, 0.42], [560, 0.32], [640, 0.24], [800, 0.12], [1000, 0]];
// r6: the flank glow (GIF (208, 91, 55) on the ball's lower flanks for 0–120 ms; ours was 4–6x too small and gone by
// +80): a centred disc and the near-edge crescent below, in (0.85, 0.40, 0.15), held to +120 and gone by +240.
// The disc is wide (quad half-size r) and eroded, so it is flat-ish under the ball and still ~0.6–0.8 at the ball's
// visible edge (18–22 u), then falls off by 26–28 u: 0.78 at 18 u, 0.63 at 22 u, 0.47 at 24 u, 0.14 at 26 u, 0 at 28 u.
// r7: a lumpy SMOKE puff (cell 3, eroded) instead of the smooth analytic disc: a broken red-orange
// fringe at the ball's edge, not a neon ring beside it. cell -1 (no cell) uses r as the quad half-size (r6).
// It is a saturated rim: its visible radius is the ball's widest visible edge + out u, so it shows as a broken 0-3 u band
// right at the lower rim and the flanks (after the bloom's +20..40 it reads (230, 110, 70): R > 170, G < 120). out 3 gave
// 1078 RO px at S1 +0 (GIF 1269) but read as a flat salmon puddle round the ball; 0.5 gave 345.
const FLANK = { r: 44, out: 1.5, cell: 3, erode: 0.35, rgb: [0.80, 0.26, 0.12], cover: 1, a: 0.75 };   // GROUND disc centred on the impact
const FLANK_GLOW = [[0, 1], [120, 1], [240, 0]];                                // TL_OVERRIDE_FLANK_GLOW (TL: gone by +160)
// The red-orange crescent at the ball's near edge: a flat ellipse lying tangentially with its long axis ON the near
// edge (off = 0.98 x the edge), so its outer half shows as a band hugging the ball's lower rim and flanks (r5 put it
// 19.5 u out, a stripe 36–41 GIF px below the centre; the GIF's red-orange centroid is 13–24 px below).
// len: tangential, wid: radial (u).
// r7 (judges, refine round 5: "a smooth saturated neon arc under and outside the ball; the GIF's red-orange is a grainy
// fringe on the ball's lower flanks and the ground next to them, 3-5x as many px, centroid 13-15 px below the centre"):
// the long axis at 0.82 x the edge (half the band under the ball's rim), 60 x 18 u, SPEC 1.2's (0.82, 0.36, 0.22) at 0.7,
// drawn with a SMOKE cell eroded at 0.35 (lumpy, broken edge) instead of the smooth analytic disc. `cell` -1: no cell.
// Deviation: 46 x 16 u at 0.5, not 60 x 18 u at 0.7 (the 60 u band's ends reached past the ball's sides and read as a flat salmon plate).
const FLANK_BAND = { offK: 0.82, len: 40, wid: 14, rgb: [0.82, 0.36, 0.22], cover: 1, a: 0.35, cell: 2, erode: 0.4 };
// r7: the additive red-orange halo billboard on the flanks is off (a 0): it was the smooth neon arc up the ball's sides.
const HALO = { w: 50, h: 30, y: 9, rgb: [0.82 * 0.55, 0.36 * 0.55, 0.22 * 0.55], pull: 9, soft: 2, a: 0 };   // red-orange halo hugging the ball's flanks
// r7: the striated skirt (GIF +0..+280: fine radial orange striations on the lit ground near the ball): n faint additive
// RAY streaks lying on the ground between the spokes, from the ball's edge (at least r[0]) to r[1] u, within `win` deg of
// the camera-down direction, drawn in the SPARK batch (the GROUND budget is full) and only where the foot is clear of the
// column (occl), so they never print on the ball. Alpha track `track`.
const STRIA = { n: [12, 16], nLow: 0, r: [18, 40], w: [1.0, 1.5], rgb: [1.0, 0.70, 0.35], a: [0.07, 0.11], win: 105, gapDeg: 4,
                lenK: [0.7, 1.0], erode: 0.03, track: [[0, 1], [160, 1], [280, 0]] };
// r2: thin warm-white hairlines (GIF: 1–4 GIF px, peak (223–239, 186–219, 160–195)), gone by +300 (GIF: by +240).
// rgb max 1.0 and a <= 0.7 per sprite, so a shaft alone does not bloom.
// r7 (judges, refine round 5: "the shafts start dim (+0 is 65 % of +40) and light ~40 % of the GIF's shaft px at +40..+80;
// none crosses the column's left flank, where the GIF's brightest band is"): bright shafts at full alpha from frame 0 (no
// ramp; only the late one fades in), 0.8-1.0 (rgb max stays 1.0), 2 of them 3.5-4.5 u wide (`wide`), and `near` more
// bright shafts with feet at r `nearRing` u on the camera-left side, over the column's left flank. Faint shafts 8 -> 4 to
// stay inside the GLOW budget (SPEC 2.9: <= 20).
// Joint pass (rework phase 1, ABILITY_SPEC 7.3): the feet start 12-18 u up the column (y0 2-8 u), one wide shaft (was 2), paler
// (1, 0.92, 0.82) -> (1, 0.96, 0.9): the feet lit a wide halo at the base (baseW); the shafts still carry the +200 top (146 GIF px).
// Rework landing fix 1 (SPEC 3.3: 2-6 GIF px wide streaks, tops 125-165 GIF px above the impact): the shafts on the camera-left
// merged into one pale beam ~10 GIF px wide that passed measure.mjs's fire mask over the tan ground up to the frame top (top
// 170 at +0..+240, so the column's own height was never measured). Now no wide shaft, and every shaft stands on its own
// screen-x slot (`slots`, camera-right offset in u, 3.5 u ~ 6 GIF px apart, at a hashed depth): separate hairlines with gaps,
// none merging into a run >= 8 px. Shorter (len 100-120 -> 95-110 u): their tops end ~10-20 u above the taller column's (~95 u).
// Counts 5 / 2 / 4 -> 5 / 1 / 2 (eight slots).
// Judged round 1 (scary lens: 'the shafts read as laser lines': eight crisp full-alpha hairlines, taller than the column, the
// later ones drawn over an older column): 3 shafts (LOW 2), 1.4-2.0 u wide (was 0.9-1.6) with the RAY cell's soft wings (no erode,
// no SPARK body), peak alpha 0.4-0.55, feet 32-40 u up beside the column (slots 13-17.5 u off the axis), len 55-65 u (tops ~1.1-1.2 x
// the column's), gone by +240 (RAYS_A); a shaft over an older strike's standing column is not drawn (drawStrike: occlusion by the
// older strikes' envelopes x SHAFT.occK). They stay narrower than measure.mjs's shaft width (6 GIF px), so its --shafts drop
// keeps them out of the fire mask.
const SHAFT = {
    bright: 2, near: 1, faint: 0, rgb: [1.0, 0.94, 0.86],
    wBright: [1.4, 2.0], wWide: [3.5, 4.5], wide: [], wFaint: [0.5, 0.8], aBright: [0.4, 0.55], aFaint: 0.15,
    body: 0, bodyW: 0.4,
    slots: { left: [-13, -17.5], right: [14], jit: 0.5, depth: [2, 10] },
    ring: [6, 14], spread: 110, nearRing: [9, 13], nearSpread: 40, y0: [32, 40], len: [55, 65], rise: [35, 50], narrow: [0.6, 0.7], leftShare: 0.5,
    erode: 0, occK: 1.15,
};
// TL_OVERRIDE_RAYS_A (r7: back to TL.RAYS_A's 0.85 at +160, 0.4 at +240, 0 at +320, as judged; r3-r6 had 0.75 / 0.3 / 0 at 300).
const RAYS_A = [[0, 1], [100, 1], [170, 0.5], [240, 0]];   // judged round 1: gone by +240 (was 0 at +320)
// r5: needles (GIF +280: "10–25 px long, 1 px wide, 5–10 visible, white or pale yellow, mostly on the right and
// bottom rim", +160..+480). Each is born on the column's surface (the envelope at height y) between tb[0] and tb[1],
// shoots out along its own radial direction (elevation el, deg) at v u/s, shows at most len u and is dead by
// `dead` ms. `bias` of them leave toward the camera-right/near quadrant. Plain HDR pale yellow, additive.
// r3 had 16 SPARK-ramp capsules from 0 ms clipped to 2–4 u by the envelope: "fat rice grains", alive to +640.
// r6 (GIF: pale needles 1–2 x 5–12 px, (235, 215, 175), at the rim between the dark spikes from +80 to +400): born from
// +80 (r5 +160), all dead by +420, lower on the rim (y from 1.5 u), a paler, less hot colour.
// r7 (judges, refine round 5: "2-3 pale lines of ~17 GIF px, all lower right, outside the dark ring; the GIF's are 5-7
// white needles of 6-12 x 1 px poking out of the black band all along the lower rim"): 8 needles, 3-6 u, spread
// evenly (stratified, hashed jitter) over +-`win` deg of the camera-down direction (no camera-right bias), rooted on the
// ground at rIn x the ball's visible edge (inside the soot band), low (y 0.4-2.5 u, elevation 0-12 deg) and slow (they
// grow out of the rim rather than fly off). Born +80..+300, all dead by +420.
const NEEDLE = { n: 8, nLow: 4, tb: [80, 300], life: [150, 220], dead: 420, y: [0.4, 2.5], el: [0, 12],
                 v: [45, 75], drag: 3, len: [3, 6], w: [0.3, 0.45], rgb: [1.0, 0.92, 0.75], win: 100, rIn: 1.0 };
// r2: the radial spray at the base, 0–240 ms (GIF S1 f16–f18: red-orange streaks, darker and redder than the lit
// sand, fanning out from the ball's lower rim to 60–80 GIF px from the impact; S4 f67: the same red in a band).
// The RAY cell on the ground (bright foot, soft wispy fading top), foot `in` u under the ball's edge, `len` u beyond
// it, mostly on the camera side; half alpha-over (a soft red-orange stain, not an additive beam).
// r3: 5 narrow orange-red streaks (16 broad pink wedges broke the GROUND budget and read as pink rays), none on LOW.
// r5: 3 streaks, gone by +200 (the soot collar starts there; GROUND budget).
// r7: the spray carries the grainy red-orange fringe (GIF f16: red-orange radial streaks from under the lower rim, (208, 91,
// 55)): 6 streaks in SPEC 1.2's flank colour, rooted 3 u under the edge, 6-12 u past it, all on the camera side, gone by +180
// (GROUND budget: the spokes are still being born then).
const SPRAY = { n: 5, nLow: 0, in: 3, len: [3, 7], w: [1.2, 2.2], rgb: [0.82, 0.36, 0.22],
                cover: 0.8, a: [[0, 1], [100, 1], [180, 0]], alpha: [0.35, 0.55], near: 1, gapDeg: 5, erode: 0.03 };
// r5: sparks (m3 P4) are brief pale specks (GIF: no sparks besides the needles): <= 2 GIF px, (250, 235, 200), each
// gone within `life` ms, never landing (r3's 0.5–2.5 s sparks hopped and lay as orange dots: "rice grains").
const SPARK_P = { n: 12, y0: 1, cone: 72, v: [150, 180], drag: 5.5, g: 144, life: [70, 150],
                  w: [0.3, 0.45], blur: 0.02, rgb: [1.0, 0.92, 0.78] };
// r2: sizes spread (most small chips, a few chunks), fast chips stretched along their motion (blurK u per u/s),
// trailed chips (trails) at least `trailGap` degrees apart, at most 2 on either side of the camera's view line.
// r3: chips smaller than `dust` u crumbled to dust in the air (r6: every chip leaves the air by `airFade`).
// r5: the chips are dark sun-lit stone from the first frame (GIF: "no flying debris of 3 px or more", airborne rocks
// are small dark specks; r3's chips glowed salmon to +833 ms and read as confetti). A warm tint for `glowMs` only,
// never additive; 0.4–1.5 u (<= 3 GIF px); hidden in front of the white column while it is young (`frontMs`).
// r6 (judges, refine round 4: "flying chips read as pepper: 10–15 dark specks around the column top at +200..+360 and
// above it in the side view to +1200"; GIF: no flying debris of 3 px or more): 8 chips (r5 25), 0.3–0.7 u, a dust colour
// (lum ~100, not dark stone), faded out between +250 and +500 while airborne (they show again, dim, once they have
// landed: `landA`). A fast chip trails a smear of its own colour, blurK u per u/s long (one 33 ms frame of travel).
// `trails` of them are hot: a tiny HDR ember head (`head`, alpha track `head.ms`) with a dotted trail (TRAIL) for the first 0.8 s.
const ROCK = { n: 8, y0: 1.2, cone: 22, theta: [18, 26], v: [250, 350], drag: 1.5, g: 200, life: [4000, 7000],
               size: [0.3, 0.7], sizePow: 1, airFade: [250, 500], landA: 0.6, landMs: 250,
               rgb: [0.45, 0.38, 0.31], shade: 0.3, glow: [0.35, 0.12, 0.02], glowK: 1, glowMs: 60, frontMs: 600, frontK: 1.1,
               bounce: 0.39, friction: 0.56, trails: 4, trailGap: 60, trailMs: 560, blurK: 0.033, blurA: 0.55,
               head: { size: 0.35, rgb: [2.0, 1.33, 0.7], ms: [[0, 1], [500, 0.8], [760, 0]] } };
// r5: trail dots are tiny HDR white-yellow heat specks (r3: 0.6 u salmon-pink discs that crossed the ball in a row),
// hidden over the column (in front or behind) until `frontMs`.
// r6: dots ~3 u apart, each fading over 100–160 ms (5–8 visible behind a chip once it has slowed), HDR warm white.
const TRAIL = { gap: [2.6, 3.4], life: [100, 160], size: [0.3, 0.08], rgb: [1.3, 1.0, 0.65], k: 0.8, frontMs: 800, frontK: 1.15 };
// r5 spokes were the no-cell soft disc stretched along the spoke (lens-shaped blades, up to 14 all round but the far side);
// r3's were SPARK bars with the wide end outward (a comb of blunt bars). r6 below.
// r6 (judges, refine round 4: "a fan of ~14 glossy black lens-shaped blades pointed at both ends, two side blades almost
// horizontal"; "a regular comb of jet-black spikes from frame 0"; GIF: 3–4 short blunt soft brown stubs under the ball at
// +0..+40, growing to 11–14 by +240, 4–6 px wide, ending 15–25 px past the ball edge, (42–83, 32–60, 21–47)):
//   - only on the camera side: spokes more than `win` deg off the camera-down direction are not drawn (no side blades);
//   - angles: C.spokes(seed) inside the window (so GROUND's decal spikes line up with them), plus fill-ins placed in the
//     widest gaps (weighted by a hash) at 0.3–0.7 of the gap, so the spacing is uneven; n by hash, LOW nLow;
//   - shape: the SPARK capsule turned round, its wide end at the root under the ball, its narrow end (0.45 of the root
//     width, faded over the last 10 % of the length) as a blunt soft tip: no lens taper, no point;
//   - length past the edge lerp(len, h^1.2) x 0.6–1.4 by hash, x `sideL` toward the window edge, growing x `grow` by
//     `growMs`, each spoke also growing out from 0.55 of its length over `bornMs` after its birth; tips end <= `tipMax`
//     u from the centre (GIF: the r 50 px arc crosses at most 1–3 dark runs at S1 +200);
//   - birth: `born0` (3–4) nearest the camera-down direction (by a rank mixing a hash and the offset) at 0 ms, the rest
//     between `tb` in rank order; each fades in over `fadeMs`;
//   - alpha `aRamp` (0.5 at 0, under the flank glow, -> 0.85 by +240) x lerp(a) x the window-edge fade; colour `rgb`
//     brown, not black (the column's bloom adds ~+30 near the ball);
//   - `track` (TL_OVERRIDE_SPOKES_A): gone by +1700, so GROUND's decal (full at +1900) is alone late (no double starburst).
// r7 (judges, refine round 5: "the starburst is effectively missing: 3 thin vertical posts at 0-120 ms; the GIF has 5-6
// stubs 3-4 px wide and 8-15 px long fanned from 7 to 5 o'clock from frame 0, thickening into a spiky crown of 11-14 by
// +240"; targets on the r 38 GIF px arc: >= 5 dark runs with min lum <= 75 at 0 ms, >= 8 with min <= 45 at +280):
//   - born0 5-6 at 0 ms, picked evenly across the spokes within `win0` deg of camera-down (not the 3-4 nearest the centre);
//     the rest are born over `tb` in rank order, out to `win` deg (the window widens from +-80 to +-110 by +240);
//   - n 12-14 (LOW 7); length past the edge lerp(len) x lenK (hashed) = 4-11 u at 0 ms, x `grow` by `growMs` (8-13 u typical);
//     tips soft-capped with tanh at `tipMax` u from the centre (r6's exp cap shortened every spoke);
//   - root 3.2-4.4 u nominal (~2.5-3.5 u visible), alpha 0.85-0.95 from frame 0; colour (0.08, 0.05, 0.03): the column's
//     bloom adds ~+40 per channel next to the ball, so this reads (55-75) in the composite;
//   - `track` still ends by +1700 (r4: no double starburst with GROUND's decal, full at +1900).
// Judged round 1 (scary lens: hard black spoke stubs from frame 0, where the GIF shows only the blinding flash and its spray):
// aRamp 0 until +200, full by +320; erode 0.06 softens the tips.
const SPOKE = { cell: 'SPARK', discEnd: 0.12, rgb: [0.08, 0.05, 0.03], rootK: 0.85, n: [12, 14], nLow: 7, win: 110, win0: 75, len: [4, 7], lenPow: 1,
                lenK: [0.6, 1.3], sideL: 0.8, sideAt: [70, 110], grow: 1.3, growMs: 240, bornK: 0.55, bornMs: 100, tipMax: 34,
                w: [2.0, 2.8], wGrow: 1.3, a: [0.8, 0.95], sideA: 0.8, aRamp: [[0, 0], [200, 0], [320, 0.95]], erode: 0.06, born0: [6, 7],
                tb: [40, 240], fadeMs: 40, nearFirst: 0.6, edge: 20, lowW: 1.2,
                track: [[0, 1], [1000, 0.8], [1300, 0.5], [1700, 0]] };
// r5 fat dark blobs at the rim: r6 drops them (n 0; the judges asked for fewer, softer, browner marks at the base).
const BLOB = { n: 0, nLow: 0, rad: [3, 5], tan: [4, 5.5], a: [0.75, 0.9], erode: 0.12, minNd: 0.15, fadeMs: 40 };
// r5: the soot collar (GIF +240: "a black soot ring starts to hug the base: (62–85, 42–66, 30–47) just outside the
// rim"; +360/+400: "soot band 6–20 px wide, 43–62 px from the base centre"). One SMOKE puff under the column, its
// lumpy edge `out` u past the ball's late edge (growing over `outMs`), so only the band outside the ball shows; the
// spokes cross it. Alpha `a`, handed to GROUND's decal by +2000.
// r6 (judges, refine round 4: "a ~110 GIF px brown-black splat from +480 to +1600, darker than the GIF; tuned on S4 whose
// ground is already S3's soot"; SPEC 5.1 item 6: at most half the GIF's darkness): peak alpha 0.92 -> 0.45, a greyer
// (0.33, 0.27, 0.22), the edge only 1.5 -> 3 u past the ball (r5: 8 u), and gone by +1600.
// r7 (judges, refine round 5: "the dark spiky soot halo that frames the GIF's white ball is missing: the GIF has a ring of
// (62-85, 42-66, 30-47), 5-10 GIF px wide from +160-240 and 10-20 px by +400-560; ours is hidden under the ball"; target:
// from +240 to +640 the 5-10 u band outside the ball at ~0.65 of the lit sand's luminance, ~(135, 100, 68), SPEC 5.1 item 6):
// a darker (0.20, 0.15, 0.11), alpha 0.55 from +200 (r6: 0.45 from +280), its edge 4 -> 9 u past the ball's widest
// visible edge (r6: 1.5 -> 3 u past the near edge, all of it hidden under the ball's billows).
// An inner puff (COLLAR.inner: its own edge, alpha and cell) darkens the band next to the rim: the GIF's band is darkest
// at the ball and fades outward.
const COLLAR = { rgb: [0.20, 0.15, 0.11], a: [[160, 0], [240, 0.2], [360, 0.25], [1000, 0.25], [1600, 0]],
                 out: [[160, 2.5], [200, 4], [560, 9]], fill: 0.42, erode: 0.08, cell: 1,
                 inner: { a: [[160, 0], [240, 0.4], [360, 0.45], [1000, 0.45], [1600, 0]], out: [[160, 1.5], [300, 3.5], [560, 6]], cell: 0, erode: 0.1 } };
// r5: the cinders lie IN the soot (GIF: "static glowing speckles in the soot", 1–3 px, (210, 150, 140) / (217, 179, 142)):
// r 16–30 u instead of TL.CINDERS.r (15–40, on the lit sand where they read as stray orange dots), a little dimmer.
// r6 (judges, refine round 4: "too bright, on a narrow ring at the collar's edge like a necklace"; GIF cinders (175, 128, 102)
// to (200–230, 130–160, 100–130)): area-uniform over r 12–40 u, 60 % on the near half, 0.6–1.2 u, drawn part alpha-over
// (cover) in a dim pink-peach so they read about (200, 140, 105) over soot or sand, not additive white-peach; the survivors
// past +1200 at 0.7.
const EMBER = { r: [12, 40], size: [0.6, 1.2], rgb: [0.62, 0.42, 0.32], cool: 0.55, cover: 0.6, nearBias: 0.6, late: [[1100, 1], [1300, 0.7]] };
// Column envelope used for occlusion (fraction of TL.COLUMN's radii, so the rim stays readable), and
// how long the column is opaque enough to hide what is behind it.
const ENV = { k: 0.9, soft: 1.5, opaque: [[0, 1], [900, 1], [1500, 0]] };

// Development hook: window.__coreTune = { 'SHAFT.aBright': [0.5, 0.7], ... } (read at each impact) overrides
// the tuning objects above, so the harness can sweep a value with --eval without editing this file.
// Local scale on TL.LIGHT.peak (the PointLight's share of the ground light; the disc adds the saturation).
// TL_OVERRIDE_LIGHT (r2): dist 45 -> 58 u so the light reaches the GIF's ~40 u flat band (y 0: TL.LIGHT.y); r3: 50 u.
// r7: k 0.22 -> 0.115 (the judged TL.LIGHT.peak 2.5 -> 1.3) and a redder colour 0xff6c00 -> 0xff4a10 (G rises ~20, not ~56).
const LIGHT_LOCAL = { k: 0.115, dist: 50, y: 0, color: 0xff4a10 };
const TUNABLE = { LIGHT_LOCAL, GLOW_DISC, FLANK, FLANK_BAND, HALO, SHAFT, NEEDLE, SPARK_P, ROCK, TRAIL, SPOKE, BLOB, COLLAR, EMBER, ENV, SPRAY, PRE_DOT, STRIA };
function applyTune(tu) {
    for (const path of Object.keys(tu)) {
        const [obj, field] = path.split('.');
        if (TUNABLE[obj] && field in TUNABLE[obj]) TUNABLE[obj][field] = tu[path];
    }
}

export function createLayer(ctx) {
    const SP = ctx.sprites;
    const s = SP.spec();
    const DEF = { ...s };
    const strikes = [];            // live impacts
    const pending = [];            // release events' impact points: { x, z, t0 } (the pop after t0)
    let putCount = 0;
    const perB = [0, 0, 0, 0], peakB = [0, 0, 0, 0];   // sprites put per batch this frame / the peak so far (SPEC 2.9 budgets)

    // Visible half-max width of a cell, as a fraction of the cell width: the widest row between heights v0 and v1
    // (0..1 of the cell). A row counts only when its peak is at least half the band's peak, so faint tails and
    // rounded ends do not decide the width. With two bands it also reports which band is wider (for tapered cells).
    function rowWidth(px, W, cx, P, y) {
        const row = (y * W + cx) * 4;
        let mx = 0;
        for (let i = 0; i < P; i++) mx = Math.max(mx, px[row + i * 4]);
        let n = 0;
        if (mx >= 8) for (let i = 0; i < P; i++) if (px[row + i * 4] >= mx * 0.5) n++;
        return { mx, w: n / P };
    }
    function band(cell, v0, v1) {
        const A = ctx.atlas, px = A && A.pixels;
        if (!px || !A.cellPx || !A.cols) return null;
        const P = A.cellPx, W = A.cols * P, cx = (cell % A.cols) * P, cy = Math.floor(cell / A.cols) * P;
        const j0 = clamp(Math.round(v0 * P), 0, P - 1), j1 = clamp(Math.round(v1 * P), j0, P - 1);
        const step = Math.max(1, Math.round(P / 64)), rows = [];
        let peak = 0;
        for (let j = j0; j <= j1; j += step) { const r = rowWidth(px, W, cx, P, cy + j); rows.push(r); peak = Math.max(peak, r.mx); }
        if (peak < 8) return null;
        let w = 0, sum = 0, n = 0;
        for (const r of rows) if (r.mx >= peak * 0.5) { w = Math.max(w, r.w); sum += r.w; n++; }
        return { w, mean: n ? sum / n : 0, peak };
    }
    function fill(cell, v0, v1, fallback) {
        const b = band(cell, v0, v1);
        return b && b.w > 0 ? clamp(b.w, 0.03, 1) : fallback;
    }
    // A tapered cell may taper either way (SPEC m3: FIRESTREAK wide at the foot; an atlas may put the wide end at the
    // head). Spokes want the wide end at the root, so the cell is drawn flipped when its upper half is the wider one.
    function cellFlip(cell) {
        const lo = band(cell, 0.04, 0.5), hi = band(cell, 0.5, 0.96);
        if (!lo || !hi) return false;
        return hi.mean * Math.min(1, hi.peak / lo.peak) > lo.mean * Math.min(1, lo.peak / hi.peak) * 1.15;
    }
    // Visible width profile of a cell along v (32 rows), for the spoke width solve.
    const PROF_N = 32;
    function cellProfile(cell) {
        const A = ctx.atlas, px = A && A.pixels, out = new Float32Array(PROF_N);
        if (px && A.cellPx && A.cols) {
            const P = A.cellPx, W = A.cols * P, cx = (cell % A.cols) * P, cy = Math.floor(cell / A.cols) * P;
            const rows = [];
            let peak = 0;
            for (let k = 0; k < PROF_N; k++) { const r = rowWidth(px, W, cx, P, cy + clamp(Math.round((k + 0.5) / PROF_N * P - 0.5), 0, P - 1)); rows.push(r); peak = Math.max(peak, r.mx); }
            if (peak >= 8) { for (let k = 0; k < PROF_N; k++) out[k] = rows[k].mx >= 0.25 * peak ? rows[k].w : 0; return out; }
        }
        for (let k = 0; k < PROF_N; k++) { const t = (k + 0.5) / PROF_N; out[k] = 0.28 * (1 - 0.8 * t) * sstep(0, 0.08, t) * (1 - sstep(0.9, 1, t)); }
        return out;
    }
    // The spoke cell's extent along v (rows with any width), its widest row and which end is wide: { v0, v1, w, flip }.
    const spkCache = {};
    function spokeCell() {
        const name = SPOKE.cell in CELL || SPOKE.cell === 'DISC' ? SPOKE.cell : 'FIRESTREAK';
        if (spkCache[name]) return spkCache[name];
        // DISC: the no-cell soft disc stretched along the spoke, its centre at the root, its visible end where the alpha falls to SPOKE.discEnd
        if (name === 'DISC') {
            // alpha along a radius rho (0 centre, 1 quad edge) as the shader computes it, with the spoke's erode
            const A = rho => { const r = 1 - sstep(0.15, 1, rho); return r * sstep(SPOKE.erode, SPOKE.erode + 0.2, r); };
            let rEnd = 1, rHalf = 1;
            for (let r = 1; r >= 0; r -= 0.005) { if (A(r) < SPOKE.discEnd) rEnd = r; if (A(r) < 0.5) rHalf = r; }
            return (spkCache[name] = { cell: -1, v0: 0.5, v1: 0.5 + 0.5 * rEnd, w: rHalf, flip: false });
        }
        const cell = CELL[name], prof = cellProfile(cell);
        let k0 = -1, k1 = -1, wMax = 0;
        for (let k = 0; k < PROF_N; k++) if (prof[k] > 0) { if (k0 < 0) k0 = k; k1 = k; wMax = Math.max(wMax, prof[k]); }
        return (spkCache[name] = { cell, v0: k0 < 0 ? 0.06 : (k0 + 0.25) / PROF_N, v1: k1 < 0 ? 0.97 : (k1 + 0.75) / PROF_N,
                                   w: wMax > 0.02 ? wMax : 0.22, flip: cellFlip(cell) });
    }
    let F = null;
    function measure() {
        F = {
            ray: fill(CELL.RAY, 0.08, 0.4, 0.18),
            spark: fill(CELL.SPARK, 0.1, 0.9, 0.2),
            dot: fill(CELL.DOT, 0.45, 0.55, 0.2),
            rock: fill(CELL.ROCK, 0.4, 0.6, 0.7),
            smoke: fill(CELL.SMOKE + COLLAR.cell, 0.3, 0.7, 2 * COLLAR.fill),   // the collar puff's diameter / cell
        };
    }
    measure();

    const lod = () => (ctx.quality === 'LOW' ? 0.5 : 1);

    // Column envelope radius (u, FX_SCALE 1) at height y, from the shared TL.COLUMN shape.
    let envKeys = null;
    function envR(y) {
        if (!envKeys) {
            // the ball is an ellipsoid (horizontal radius d/2, vertical ry, default d/2) centred at ball.y
            const Cc = ctx.TL.COLUMN, bR = Cc.ball.d / 2, ry = Cc.ball.ry || bR, yc = Cc.ball.y, k = ENV.k;
            const at = y => bR * Math.sqrt(Math.max(0, 1 - ((y - yc) / ry) ** 2)) * k;
            const yTop = Math.min(yc + 0.65 * ry, Cc.neck.y - 1);
            envKeys = [[Math.min(-0.5, yc - 0.75 * ry), 0], [0, Math.max(at(0), 0.5 * bR * k)], [Math.max(0.5, yc), bR * k], [yTop, at(yTop)],
                       [Cc.neck.y, Cc.neck.d / 2 * k], [Cc.cap.y, Cc.cap.d / 2 * k], [Cc.top - 6, Cc.cap.d / 2 * 0.7 * k], [Cc.top, 0]];
            for (let i = 1; i < envKeys.length; i++) if (envKeys[i][0] <= envKeys[i - 1][0]) envKeys[i][0] = envKeys[i - 1][0] + 0.01;
        }
        // the drawn column is stretched above TL.COLUMN.tall.y0 (landing fix 1): read the design height back (kinked inverse)
        const T = ctx.TL.COLUMN.tall;
        if (T && T.k > 1 && y > T.y0) y = T.y0 + (y - T.y0) / T.k;
        return y < envKeys[0][0] || y > envKeys[envKeys.length - 1][0] ? 0 : key(envKeys, y);
    }

    // ------------------------------------------------------------------ per-impact constants
    function build(ev) {
        const TL = ctx.TL, S = TL.FX_SCALE ?? 1, seed = ev.seed >>> 0, low = ctx.quality === 'LOW';
        const sz = low ? 1.25 : 1;
        const H = i => hash(seed, i);
        if (typeof window !== 'undefined' && window.__coreTune) applyTune(window.__coreTune);
        // camera frame on the ground: right and toward-the-camera
        const e = ctx.camera.matrixWorld.elements;
        let rx = e[0], rz = e[2]; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
        let bx = e[8], bz = e[10]; const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
        const leftA = Math.atan2(-rz, -rx), rightA = Math.atan2(rz, rx), nearA = Math.atan2(bz, bx);

        const st = { ev, t0: ev.t0, x: ev.x, z: ev.z, S, sz, light: null, end: 0, nearA, low };

        // light shafts
        st.shafts = [];
        // nB regular bright shafts (ring SHAFT.ring, mostly camera-left), nNear near ones over the column's left flank, nF faint
        const nB = low ? 1 : SHAFT.bright, nNear = low ? 1 : SHAFT.near, nF = low ? 0 : SHAFT.faint;
        const SL = SHAFT.slots;
        let li = Math.floor(H(98) * SL.left.length), ri = Math.floor(H(99) * SL.right.length);   // the slot order turns per strike
        for (let i = 0; i < nB + nNear + nF; i++) {
            const faint = i >= nB + nNear, near = !faint && i >= nB, j = faint ? i - nB - nNear : near ? i - nB : i, n = faint ? nF : near ? nNear : nB;
            const left = near || j < Math.round(n * SHAFT.leftShare);
            // its own screen-x slot (camera-right offset), jittered, at a hashed depth toward or away from the camera
            const xs = (left ? SL.left[li++ % SL.left.length] : SL.right[ri++ % SL.right.length]) + (H(100 + i) - 0.5) * 2 * SL.jit;
            const ds = lerp(SL.depth[0], SL.depth[1], H(120 + i)) * (H(125 + i) < 0.5 ? -1 : 1);
            const wide = !faint && !near && SHAFT.wide.includes(j);
            st.shafts.push({
                faint, fx: rx * xs + bx * ds, fz: rz * xs + bz * ds,
                y0: lerp(SHAFT.y0[0], SHAFT.y0[1], H(140 + i)),
                len: lerp(SHAFT.len[0], SHAFT.len[1], H(160 + i)),
                w: faint ? lerp(SHAFT.wFaint[0], SHAFT.wFaint[1], H(180 + i))
                   : wide ? lerp(SHAFT.wWide[0], SHAFT.wWide[1], H(180 + i)) : lerp(SHAFT.wBright[0], SHAFT.wBright[1], H(180 + i)),
                a: faint ? SHAFT.aFaint * (0.7 + 0.6 * H(200 + i)) : lerp(SHAFT.aBright[0], SHAFT.aBright[1], H(200 + i)),
                v: lerp(SHAFT.rise[0], SHAFT.rise[1], H(220 + i)),
                narrow: lerp(SHAFT.narrow[0], SHAFT.narrow[1], H(240 + i)),
                delay: (!faint && !near && j === n - 1 && n > 2) ? 40 + 40 * H(260 + i) : 0,   // one late shaft (S2 starts at +80)
            });
        }

        // spokes: pointed dark wedges rooted under the ball. The ball's visible edge: on the near side, where camera
        // rays from the ground first clear the ball (TL.COLUMN's ellipsoid, at its +80 ms size), at the sides its
        // footprint radius.
        const SPK = TL.SPOKES;
        const nDecal = low ? 10 : Math.round(lerp(SPK.n[0], SPK.n[1], H(300)));   // GROUND's decal spike count (same rule)
        const nSp = low ? SPOKE.nLow : SPOKE.n[0] + Math.min(SPOKE.n[1] - SPOKE.n[0], Math.floor(H(301) * (SPOKE.n[1] - SPOKE.n[0] + 1)));
        const [edgeNear, edgeSide] = ballEdges(TL, Math.max(0.2, e[9]));
        const nx = Math.cos(nearA), nz = Math.sin(nearA);
        st.edgeNear = edgeNear; st.edgeSide = edgeSide;
        st.spokes = [];
        const winR = SPOKE.win * DEG;
        spokeAngles(seed, nDecal, nSp, nearA).forEach((o, i) => {
            const off = Math.abs(o.off), nd = Math.cos(o.off);              // 1: toward the camera
            const edge = lerp(edgeSide, edgeNear, Math.max(0, nd));
            const side = sstep(SPOKE.sideAt[0] * DEG, SPOKE.sideAt[1] * DEG, off);
            const L0 = lerp(SPOKE.len[0], SPOKE.len[1], Math.pow(o.len, SPOKE.lenPow)) * lerp(SPOKE.lenK[0], SPOKE.lenK[1], H(340 + i))
                       * lerp(1, SPOKE.sideL, side);
            const rootW = lerp(SPOKE.w[0], SPOKE.w[1], o.w) * (low ? SPOKE.lowW : 1);
            st.spokes.push({ a: o.a, off: o.off, nd, edge, rIn: SPOKE.rootK * edge, L0, qw: rootW / spokeCell().w,
                             rank: lerp(H(360 + i), off / winR, SPOKE.nearFirst), tb: 0, first: false,
                             alpha: lerp(SPOKE.a[0], SPOKE.a[1], H(370 + i)) * lerp(1, SPOKE.sideA, side) });
        });
        // r7: born0 (5–6, by hash) are there at 0 ms, picked evenly across the spokes within SPOKE.win0 of the camera-down
        // direction (sorted by angle: the GIF's first stubs fan from 7 to 5 o'clock); the others are born over SPOKE.tb in
        // rank order (a hashed jitter of +-0.3 slot keeps the cadence irregular), so the window widens to SPOKE.win by +240.
        {
            const k0 = Math.min(st.spokes.length, SPOKE.born0[0] + (H(380) < 0.5 ? 0 : SPOKE.born0[1] - SPOKE.born0[0]));
            const w0 = (SPOKE.win0 ?? SPOKE.win) * DEG;
            let cand = st.spokes.filter(k => Math.abs(k.off) <= w0).sort((p, q) => p.off - q.off);
            if (cand.length < k0) cand = st.spokes.slice().sort((p, q) => Math.abs(p.off) - Math.abs(q.off)).slice(0, k0).sort((p, q) => p.off - q.off);
            for (let m = 0; m < k0; m++) cand[Math.min(cand.length - 1, Math.round((m + 0.5) * cand.length / k0 - 0.5))].first = true;
            const rest = st.spokes.filter(k => !k.first).sort((p, q) => p.rank - q.rank);
            const nR = Math.max(1, rest.length);
            rest.forEach((k, j) => { k.tb = lerp(SPOKE.tb[0], SPOKE.tb[1], clamp((j + 0.5 + (H(390 + j) - 0.5) * 0.6) / nR, 0, 1)); });
        }
        // fat blobs at the rim, on near-side spokes (never a later-born one: the GIF's darkest stubs are there at 0)
        st.blobs = [];
        {
            const cand = st.spokes.filter(k => k.nd >= BLOB.minNd && k.tb === 0).sort((p, q) => hash(seed, 380 + Math.round(p.a * 1000)) - hash(seed, 380 + Math.round(q.a * 1000)));
            const nB = Math.min(cand.length, low ? BLOB.nLow : BLOB.n);
            for (let j = 0; j < nB; j++) {
                const k = cand[j], h1 = H(390 + j), h2 = H(395 + j);
                st.blobs.push({ a: k.a, r: k.edge + 0.3, rad: lerp(BLOB.rad[0], BLOB.rad[1], h1), tan: lerp(BLOB.tan[0], BLOB.tan[1], h2),
                                alpha: lerp(BLOB.a[0], BLOB.a[1], H(398 + j)) });
            }
        }
        // the soot collar: one SMOKE puff, turned by a hashed angle, sized from the late ball's footprint
        {
            const LB = (TL.COLUMN && TL.COLUMN.late && TL.COLUMN.late.ball) || (TL.COLUMN && TL.COLUMN.ball) || { d: 2 * SPOKE.edge, y: 0, ry: SPOKE.edge };
            const a = 0.5 * LB.d, ry = LB.ry || a;
            st.collarR = a * Math.sqrt(Math.max(0.36, 1 - (LB.y / ry) ** 2));   // the late ball's footprint radius (u)
            st.collarRot = H(450) * 2 * Math.PI;
        }

        // ground spray: soft radial RAY streaks, mostly on the camera side, never on top of a spoke
        st.spray = [];
        const nSpr = low ? SPRAY.nLow : SPRAY.n, spokeA = st.spokes.map(k => k.a), gap = SPRAY.gapDeg * DEG;
        for (let i = 0; i < nSpr; i++) {
            let ang = H(400 + i) < SPRAY.near ? nearA + (H(410 + i) - 0.5) * Math.PI : H(410 + i) * Math.PI * 2;
            for (const sa of spokeA) {
                let dd = ((ang - sa) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
                if (Math.abs(dd) < gap) { ang = sa + (dd < 0 ? -1 : 1) * gap * 1.6; break; }
            }
            const edge = lerp(edgeSide, edgeNear, Math.max(0, Math.cos(ang) * nx + Math.sin(ang) * nz));
            // RAY: bright foot at v ~0.03 (at r0), fading and wisping toward the top (r1)
            const r0 = edge - SPRAY.in, r1 = edge + lerp(SPRAY.len[0], SPRAY.len[1], H(420 + i)), len = (r1 - r0) / 0.94;
            const w = lerp(SPRAY.w[0], SPRAY.w[1], H(430 + i)) * (low ? 1.3 : 1);
            st.spray.push({ a: ang, rm: r0 + 0.47 * len, len, qw: w / F.ray, alpha: lerp(SPRAY.alpha[0], SPRAY.alpha[1], H(440 + i)) });
        }

        // r7: striae, faint additive radial streaks on the lit ground between the spokes (stratified over the window, nudged off
        // any spoke); each runs from max(the visible edge + 0.5 u, STRIA.r[0]) outward, its length x lenK
        st.stria = [];
        const nSt = low ? STRIA.nLow : Math.round(lerp(STRIA.n[0], STRIA.n[1] + 0.999, H(470)) - 0.499);
        const sW = STRIA.win * DEG, sGap = STRIA.gapDeg * DEG;
        for (let i = 0; i < nSt; i++) {
            let off = -sW + 2 * sW * (i + 0.1 + 0.8 * H(480 + i)) / nSt, ang = nearA + off;
            for (const sa of spokeA) {
                const dd = ((ang - sa) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
                if (Math.abs(dd) < sGap) { ang = sa + (dd < 0 ? -1 : 1) * sGap * 1.5; break; }
            }
            off = ((ang - nearA) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
            const edge = lerp(edgeSide, edgeNear, Math.max(0, Math.cos(off)));
            const r0 = Math.max(STRIA.r[0], edge + 0.5), r1 = Math.max(r0 + 4, r0 + (STRIA.r[1] - r0) * lerp(STRIA.lenK[0], STRIA.lenK[1], H(490 + i)));
            const len = (r1 - r0) / 0.94;   // RAY: bright foot at v ~0.03, visible to ~0.97
            st.stria.push({ a: ang, r0, rm: r0 + 0.47 * len, len, qw: lerp(STRIA.w[0], STRIA.w[1], H(500 + i)) / F.ray,
                            alpha: lerp(STRIA.a[0], STRIA.a[1], H(510 + i)) });
        }

        // rim needles (m3 P7): born on the column's surface at height y, along their own radial direction;
        // (r7: rooted on the ground at the visible edge, stratified over +-NEEDLE.win of the camera-down direction)
        st.needles = [];
        const nN = low ? NEEDLE.nLow : NEEDLE.n, nW = NEEDLE.win * DEG;
        for (let i = 0; i < nN; i++) {
            // r7: stratified over +-NEEDLE.win of the camera-down direction (slot i, hashed within it), rooted at the visible edge
            const off = -nW + 2 * nW * (i + 0.15 + 0.7 * H(1100 + i)) / nN, az = nearA + off;
            const el = lerp(NEEDLE.el[0], NEEDLE.el[1], H(1000 + i)) * DEG, ce = Math.cos(el);
            const y0 = lerp(NEEDLE.y[0], NEEDLE.y[1], H(1050 + i));
            const tb = lerp(NEEDLE.tb[0], NEEDLE.tb[1], H(1200 + i));
            const life = Math.min(lerp(NEEDLE.life[0], NEEDLE.life[1], H(1400 + i)), NEEDLE.dead - tb);
            st.needles.push({
                d: { x: Math.cos(az) * ce, y: Math.sin(el), z: Math.sin(az) * ce }, hd: ce, y0, tb, life,
                r0: NEEDLE.rIn * lerp(edgeSide, edgeNear, Math.max(0, Math.cos(off))),   // the ball's visible edge on the ground
                v: lerp(NEEDLE.v[0], NEEDLE.v[1], H(1300 + i)),
                w: lerp(NEEDLE.w[0], NEEDLE.w[1], H(1500 + i)) * sz,
                len: lerp(NEEDLE.len[0], NEEDLE.len[1], H(1600 + i)),
            });
        }

        // sparks (m3 P4): brief pale specks, never landing
        st.sparks = [];
        const nS = Math.round(SPARK_P.n * lod());
        for (let i = 0; i < nS; i++) {
            const d = dirInCone(H(2000 + i), H(2100 + i), SPARK_P.cone);
            const v = lerp(SPARK_P.v[0], SPARK_P.v[1], H(2200 + i));
            const p = ballistic(d, v, SPARK_P.y0, SPARK_P.drag, SPARK_P.g, 0, 1);
            p.life = lerp(SPARK_P.life[0], SPARK_P.life[1], H(2300 + i));
            p.w = lerp(SPARK_P.w[0], SPARK_P.w[1], H(2400 + i)) * sz;
            st.sparks.push(p);
        }

        // rocks (m3 P6) and their trails (m3 P9)
        st.rocks = [];
        const nR = low ? 0 : ROCK.n;
        // trailed chips: the first ROCK.trails, spread evenly from the far side (that one hides behind the column),
        // so neighbours are >= trailGap apart and at most 2 lie on either side of the camera's view line
        const farA = nearA + Math.PI, nT = Math.min(ROCK.trails, nR), step = nT ? 360 / nT : 0;
        const jit = Math.max(0, step - ROCK.trailGap) * 0.5;
        for (let i = 0; i < nR; i++) {
            // on the 22° cone's surface (±4°), so first hits land 50–85 u out as in m3 / SPEC 3.5
            const az = i < nT ? (farA / (2 * Math.PI) + (i * step + (H(3100 + i) - 0.5) * 2 * jit * 0.9) / 360) : H(3100 + i);
            const d = dirAtTheta(lerp(ROCK.theta[0], ROCK.theta[1], H(3000 + i)), az);
            const v = lerp(ROCK.v[0], ROCK.v[1], H(3200 + i));
            const p = ballistic(d, v, ROCK.y0, ROCK.drag, ROCK.g, ROCK.bounce, ROCK.friction);
            p.life = lerp(ROCK.life[0], ROCK.life[1], H(3300 + i));
            p.size = lerp(ROCK.size[0], ROCK.size[1], Math.pow(H(3400 + i), ROCK.sizePow));
            p.cell = CELL.ROCK + Math.floor(H(3500 + i) * CELL.ROCK_N) % CELL.ROCK_N;
            p.rot0 = H(3600 + i) * Math.PI * 2;
            p.spin = (H(3700 + i) - 0.5) * 16;
            p.dots = i < nT ? trailDots(p, seed, 10000 + i * 128) : null;
            st.rocks.push(p);
        }

        // embers: static cinders on the ground, more on the near side
        st.embers = [];
        const CI = TL.CINDERS;
        const nE = Math.round(lerp(CI.count[0], CI.count[1] + 0.999, H(5000)) * lod());
        const nLong = Math.round(lerp(CI.long[0], CI.long[1] + 0.999, H(5001)) * (low ? 0.6 : 1));
        for (let i = 0; i < nE; i++) {
            let ang = H(5100 + i) * Math.PI * 2;
            if (H(5200 + i) < EMBER.nearBias) ang = nearA + (H(5100 + i) - 0.5) * Math.PI;   // near half-plane
            const r = Math.sqrt(lerp(EMBER.r[0] ** 2, EMBER.r[1] ** 2, H(5300 + i)));   // area-uniform over the annulus
            const tin1 = CI.from + 80 * H(5400 + i);
            const long = i < nLong;
            const fade = lerp(CI.fade[0], CI.fade[1], H(5500 + i));
            const tout1 = long ? lerp(CI.longMs[0], CI.longMs[1], H(5600 + i)) : tin1 + 150 * H(5700 + i) + fade;
            st.embers.push({
                fx: Math.cos(ang) * r, fz: Math.sin(ang) * r,
                size: lerp(EMBER.size[0], EMBER.size[1], H(5800 + i)) * sz,
                tin0: tin1 - 60, tin1, tout0: tout1 - fade, tout1,
            });
        }

        st.end = Math.max(3000, ...st.rocks.map(r => r.life), ...st.embers.map(e => e.tout1), ...st.sparks.map(p => p.life), COLLAR.a[COLLAR.a.length - 1][0]);
        return st;
    }

    // CORE's spoke angles (r6): the spokes of C.spokes(seed, nDecal) (GROUND's decal spikes) that lie within SPOKE.win of
    // the camera-down direction nearA, then fill-ins up to n: each goes into the widest remaining gap (gap width x a hashed
    // 0.6–1.4 weight; the window's ends count as gap ends) at 0.3–0.7 of it. Returns { a, off (signed, rad), len, w }.
    function spokeAngles(seed, nDecal, n, nearA) {
        const W = SPOKE.win * DEG, TAU = 2 * Math.PI;
        const offOf = a => ((((a - nearA) % TAU) + 3 * Math.PI) % TAU) - Math.PI;
        const set = spokeSet(seed, nDecal).map(o => ({ off: offOf(o.a), len: o.len, w: o.w })).filter(o => Math.abs(o.off) <= W);
        // too many decal angles in the window (narrow window, large nDecal): keep the n nearest the centre
        if (set.length > n) set.sort((p, q) => Math.abs(p.off) - Math.abs(q.off)).splice(n);
        for (let k = 0; set.length < n && k < 64; k++) {
            const offs = set.map(o => o.off).sort((p, q) => p - q), ends = [-W, ...offs, W];
            let best = -1, bestV = -1;
            for (let j = 0; j + 1 < ends.length; j++) {
                const v = (ends[j + 1] - ends[j]) * lerp(0.6, 1.4, hash(seed, 7400 + 16 * k + j));
                if (v > bestV) { bestV = v; best = j; }
            }
            // a gap that ends at the window's edge takes its fill-in nearer its inner end (no spoke right on the edge)
            const lo = ends[best], hi = ends[best + 1], f = lerp(0.3, 0.7, hash(seed, 7500 + k));
            const fe = !set.length ? f : best === 0 ? 0.5 + 0.5 * f : best === ends.length - 2 ? 0.5 * f : f;
            set.push({ off: lerp(lo, hi, fe), len: hash(seed, 7600 + k), w: hash(seed, 7700 + k) });
        }
        for (const o of set) o.a = (((nearA + o.off) % TAU) + TAU) % TAU;
        return set;
    }

    // The ball's visible edge on the ground (u, FX_SCALE 1): [near side, sides]. sinE = the camera's elevation sine.
    function ballEdges(TL, sinE) {
        const B = TL.COLUMN && TL.COLUMN.ball;
        if (!B || !B.d) return [SPOKE.edge, SPOKE.edge];
        const g = key(TL.COLUMN.grow || [[0, 1]], 80), a = 0.5 * B.d * g, ry = (B.ry || 0.5 * B.d) * g, yc = B.y;
        const cE = Math.sqrt(1 - sinE * sinE), A = cE * cE / (a * a) + sinE * sinE / (ry * ry);
        // ground point r toward the camera (near) or r to the side; its camera ray (0, sinE, cE) t hits the ellipsoid?
        const hidden = (r, near) => {
            const Bq = 2 * ((near ? r * cE : 0) / (a * a) - yc * sinE / (ry * ry)), Cq = r * r / (a * a) + yc * yc / (ry * ry) - 1;
            return Cq < 0 || (Bq < 0 && Bq * Bq - 4 * A * Cq >= 0);
        };
        const solve = near => {
            let lo = 0, hi = 3 * a;
            for (let i = 0; i < 30; i++) { const m = 0.5 * (lo + hi); if (hidden(m, near)) lo = m; else hi = m; }
            return hi;
        };
        // judged round 1: the ball's near side sits TL.COLUMN.ballFwd u nearer the camera (billows.js)
        return [solve(true) + (TL.COLUMN.ballFwd || 0), solve(false)];
    }

    // Unit direction inside a cone of half-angle coneDeg about +y (uniform over the spherical cap).
    function dirAtTheta(thetaDeg, u2) {
        const cy = Math.cos(thetaDeg * DEG), sr = Math.sin(thetaDeg * DEG), az = u2 * Math.PI * 2;
        return { x: Math.cos(az) * sr, y: cy, z: Math.sin(az) * sr, hx: Math.cos(az), hz: Math.sin(az) };
    }
    function dirInCone(u1, u2, coneDeg) {
        const c0 = Math.cos(coneDeg * DEG), cy = lerp(c0, 1, u1), sr = Math.sqrt(Math.max(0, 1 - cy * cy)), az = u2 * Math.PI * 2;
        return { x: Math.cos(az) * sr, y: cy, z: Math.sin(az) * sr, hx: Math.cos(az), hz: Math.sin(az) };
    }

    // Ballistic flight with drag k and gravity g, one bounce (vertical × bounce, horizontal × (1 − friction)),
    // then lying on the ground. All closed forms; the hit times are solved here once.
    function ballistic(d, v, y0, k, g, bounce, friction) {
        const vh = v * Math.hypot(d.x, d.z), vy = v * d.y;
        const t1 = firstHit(y0, vy, k, -g);
        const h1 = dragPos(0, vh, k, 0, t1);
        const vh1 = dragVel(vh, k, 0, t1), vy1 = dragVel(vy, k, -g, t1);
        const vh2 = vh1 * (1 - friction), vy2 = Math.abs(vy1) * bounce;
        const t2 = vy2 > 0.5 ? firstHit(1e-4, vy2, k, -g) : 0;
        const h2 = dragPos(0, vh2, k, 0, t2);
        return { hx: d.hx, hz: d.hz, vh, vy, y0, k, g, t1, h1, vh2, vy2, t2, h2 };
    }

    // Position at time tt (s) into out {h, y, vh, vy, phase 0 flying, 1 hop, 2 lying}.
    function fly(p, tt, out) {
        if (tt < p.t1) {
            out.h = dragPos(0, p.vh, p.k, 0, tt); out.y = dragPos(p.y0, p.vy, p.k, -p.g, tt);
            out.vh = dragVel(p.vh, p.k, 0, tt); out.vy = dragVel(p.vy, p.k, -p.g, tt); out.phase = 0;
        } else if (tt < p.t1 + p.t2) {
            const u = tt - p.t1;
            out.h = p.h1 + dragPos(0, p.vh2, p.k, 0, u); out.y = Math.max(0, dragPos(0, p.vy2, p.k, -p.g, u));
            out.vh = dragVel(p.vh2, p.k, 0, u); out.vy = dragVel(p.vy2, p.k, -p.g, u); out.phase = 1;
        } else {
            out.h = p.h1 + p.h2; out.y = 0; out.vh = 0; out.vy = 0; out.phase = 2;
        }
        return out;
    }

    // Trail dots of one rock: placed every 2.5–4 u along its path until ROCK.trailMs, each living 0.2–0.4 s.
    function trailDots(p, seed, salt) {
        const dots = [], o = { h: 0, y: 0, vh: 0, vy: 0, phase: 0 };
        let dist = 0, next = lerp(TRAIL.gap[0], TRAIL.gap[1], hash(seed, salt)), px = 0, py = p.y0, k = 0;
        for (let ms = 2; ms <= ROCK.trailMs; ms += 2) {
            fly(p, ms / 1000, o);
            dist += Math.hypot(o.h - px, o.y - py); px = o.h; py = o.y;
            if (dist >= next && o.phase === 0) {
                k++;
                dots.push({ tb: ms, h: o.h, y: o.y, life: lerp(TRAIL.life[0], TRAIL.life[1], hash(seed, salt + 1 + 2 * k)) });
                next = dist + lerp(TRAIL.gap[0], TRAIL.gap[1], hash(seed, salt + 2 + 2 * k));
            }
        }
        return dots;
    }

    // ------------------------------------------------------------------ drawing helpers
    function begin() { Object.assign(s, DEF); return s; }
    let liftK = 1;   // the column's height multiplier (TL.liftAt) for the sprites that stand on the column
    let baseY = 0;   // the height this strike burst at (ev.y: a roof); the pieces on the ground stay there
    function put(batch) { if (liftK !== 1) s.y *= liftK; if (baseY && s.mode !== MODE.GROUND) s.y += baseY; if (SP.put(batch, s)) { putCount++; perB[batch]++; } }

    function lightFlash(x, z, t0, base) {
        const TL = ctx.TL, L = TL.LIGHT, S = TL.FX_SCALE ?? 1;
        if (typeof window !== 'undefined' && window.__coreTune) applyTune(window.__coreTune);
        const LT = LIGHT_TRACK || L.track;
        const track = [[-START_TOL_MS, 0], ...LT];   // dark until t0 (the light is allocated in tick I_k, one frame before)
        return ctx.lights.flash({ x, y: base + (LIGHT_LOCAL.y || L.y) * S, z, color: LIGHT_LOCAL.color ?? L.color, peak: L.peak * LIGHT_LOCAL.k,
                                  dist: (LIGHT_LOCAL.dist || L.dist) * S, t0, track, tag: LIGHT_TAG });
    }

    // Visibility (0..1) of a world point given the burning column of strike st: 0 when the camera ray to it
    // passes through the column envelope before reaching it, or when it is inside the envelope. full: also 0 when
    // the ray meets the envelope (scaled by kk) BEYOND the point, i.e. the point is in front of the column (a bright or
    // dark speck there would print on the white body).
    const cam = { x: 0, y: 0, z: 0 };
    let envOpaque = 0, nowT = 0;   // nowT: the render time of this update (s), for the older strikes' ages
    function occl(st, px, py, pz, full = false, kk = 1) {
        if (envOpaque <= 0) return 1;
        const S = st.S, dx = px - cam.x, dy = py - cam.y, dz = pz - cam.z, hh = dx * dx + dz * dz;
        let sR = hh > 1e-9 ? ((st.x - cam.x) * dx + (st.z - cam.z) * dz) / hh : 1;
        sR = full ? Math.max(0, sR) : clamp(sR, 0, 1);
        if (sR > 1 && cam.y + sR * dy < 0) return 1;   // the ray meets the ground before it gets to the column
        const hx = cam.x + sR * dx - st.x, hz = cam.z + sR * dz - st.z;
        const r = envR((cam.y + sR * dy) / S) * S * envOpaque * kk;
        if (r <= 0) return 1;
        return sstep(r - ENV.soft * S, r + ENV.soft * S, Math.hypot(hx, hz));
    }

    const _o = { h: 0, y: 0, vh: 0, vy: 0, phase: 0 };

    function drawStrike(st, msRaw) {
        const TL = ctx.TL, ms = Math.max(0, msRaw), S = st.S, X = st.x, Z = st.z, tt = ms / 1000;
        liftK = 1;
        envOpaque = key(ENV.opaque, ms);

        // ---- GROUND: the lit band, flank glow, spray, spokes (lights first, darks over them)
        const aL = key(LIGHT_TRACK || TL.GROUND_GLOW, ms);
        if (aL > 0.003) drawGlow(X, Z, aL, S, st.low);
        const aF = key(FLANK_GLOW || TL.FLANK_GLOW, ms);
        if (aF > 0.003) {
            begin(); s.mode = MODE.GROUND; s.x = X; s.y = 0.07; s.z = Z; s.rot = st.collarRot + 1.3;
            s.w = s.h = (FLANK.cell >= 0 ? 2 * (Math.max(st.edgeNear, st.edgeSide) + FLANK.out) / F.smoke : 2 * FLANK.r) * S;
            if (FLANK.cell >= 0) s.cell = CELL.SMOKE + FLANK.cell;
            [s.r, s.g, s.b] = FLANK.rgb; s.a = aF * FLANK.a; s.cover = FLANK.cover; s.erode = FLANK.erode;
            if (!st.low) put(BATCH.GROUND);   // LOW keeps the band only (GROUND budget 12)
            const B = FLANK_BAND, c = Math.cos(st.nearA), sn = Math.sin(st.nearA), off = B.offK * st.edgeNear;
            begin(); s.mode = MODE.GROUND; s.rot = st.nearA + 0.5 * Math.PI; s.y = 0.075;
            // r7: a SMOKE puff cell (its visible diameter is F.smoke of the quad) eroded into a lumpy, broken band
            const kq = B.cell >= 0 ? 1 / F.smoke : 1;
            s.x = X + c * off * S; s.z = Z + sn * off * S; s.h = B.len * kq * S; s.w = B.wid * kq * S;
            if (B.cell >= 0) { s.cell = CELL.SMOKE + B.cell; s.erode = B.erode; }
            [s.r, s.g, s.b] = B.rgb; s.a = aF * B.a; s.cover = B.cover;
            put(BATCH.GROUND);
        }
        const aSp = key(SPRAY.a, ms);
        if (aSp > 0.003) {
            for (const k of st.spray) {
                begin(); s.mode = MODE.GROUND; s.rot = k.a;   // +v (the RAY's fading top) outward
                s.x = X + Math.cos(k.a) * k.rm * S; s.y = 0.078; s.z = Z + Math.sin(k.a) * k.rm * S;
                s.w = k.qw * S; s.h = k.len * S;
                s.cell = CELL.RAY; [s.r, s.g, s.b] = SPRAY.rgb; s.a = aSp * k.alpha; s.cover = SPRAY.cover; s.erode = SPRAY.erode;
                put(BATCH.GROUND);
            }
        }
        // the soot collar (under the spokes: their roots cross it)
        const aC = key(COLLAR.a, ms);
        if (aC > 0.003) {
            // r7: from the ball's widest visible edge (the sides), so the band shows all along the lower rim and the flanks
            const eM = Math.max(st.edgeNear, st.edgeSide);
            const R = lerp(eM, Math.max(st.collarR, eM), sstep(240, 440, ms)) + key(COLLAR.out, ms), Q = 2 * R / F.smoke;
            begin(); s.mode = MODE.GROUND; s.rot = st.collarRot; s.x = X; s.y = 0.082; s.z = Z; s.w = s.h = Q * S;
            s.cell = CELL.SMOKE + COLLAR.cell; [s.r, s.g, s.b] = COLLAR.rgb; s.a = aC; s.cover = 1; s.erode = COLLAR.erode;
            put(BATCH.GROUND);
            // r7: the inner puff, darkest next to the rim
            const CI = COLLAR.inner, aI = CI ? key(CI.a, ms) : 0;
            if (aI > 0.003) {
                const RI = lerp(eM, Math.max(st.collarR, eM), sstep(240, 440, ms)) + key(CI.out, ms);
                begin(); s.mode = MODE.GROUND; s.rot = st.collarRot + 2.1; s.x = X; s.y = 0.083; s.z = Z; s.w = s.h = 2 * RI / F.smoke * S;
                s.cell = CELL.SMOKE + CI.cell; [s.r, s.g, s.b] = COLLAR.rgb; s.a = aI; s.cover = 1; s.erode = CI.erode;
                put(BATCH.GROUND);
            }
        }
        const aS = key(SPOKE.track || TL.SPOKES.a, ms) * key(SPOKE.aRamp, ms);
        if (aS > 0.003) {
            // the wide root at v0 (or v1 when the cell is wide at the top), the narrow blunt tip at the other end
            const SC = spokeCell(), flip = SC.flip, vR = flip ? SC.v1 : SC.v0, vT = flip ? SC.v0 : SC.v1, sg = flip ? -1 : 1;
            const ease = u => 1 - (1 - clamp(u, 0, 1)) ** 2;
            const g = 1 + (SPOKE.grow - 1) * ease(ms / SPOKE.growMs);   // ease-out growth
            for (const k of st.spokes) {
                const af = k.tb > 0 ? clamp((ms - k.tb) / SPOKE.fadeMs, 0, 1) : 1;
                if (af <= 0) continue;
                const gb = k.first ? 1 : lerp(SPOKE.bornK, 1, ease((ms - k.tb) / SPOKE.bornMs));   // a new spoke grows out from the rim (r7: not the first ones)
                // soft cap: past the edge L -> M tanh(L / M), M = tipMax - edge, so no tip passes tipMax and long spokes
                // do not all end on the same circle (r7: tanh; r6's 1 - exp(-L / M) shortened the short ones too)
                const M = Math.max(1, SPOKE.tipMax - k.edge), rOut = k.edge + Math.max(0.8, M * Math.tanh(k.L0 * g * gb / M));
                const Q = (rOut - k.rIn) / (sg * (vT - vR)), c = k.rIn + sg * (0.5 - vR) * Q;
                begin(); s.mode = MODE.GROUND; s.rot = flip ? k.a + Math.PI : k.a;
                s.x = X + Math.cos(k.a) * c * S; s.y = 0.084; s.z = Z + Math.sin(k.a) * c * S;
                s.w = k.qw * lerp(1, SPOKE.wGrow ?? 1, ease(ms / SPOKE.growMs)) * S; s.h = Q * S;
                s.cell = SC.cell; [s.r, s.g, s.b] = SPOKE.rgb; s.a = aS * af * k.alpha; s.cover = 1; s.erode = SPOKE.erode;
                put(BATCH.GROUND);
            }
            // fat dark blobs straddling the ball's edge at a few spoke roots
            const aB = aS * clamp(ms / BLOB.fadeMs + 0.5, 0, 1);
            for (const b of st.blobs) {
                begin(); s.mode = MODE.GROUND; s.rot = b.a;   // h along the radius
                s.x = X + Math.cos(b.a) * b.r * S; s.y = 0.086; s.z = Z + Math.sin(b.a) * b.r * S;
                s.h = b.rad / DISC_VIS * S; s.w = b.tan / DISC_VIS * S;
                [s.r, s.g, s.b] = SPOKE.rgb; s.a = aB * b.alpha; s.cover = 1; s.erode = BLOB.erode;
                put(BATCH.GROUND);
            }
        }

        // ---- GLOW: red-orange halo on the ball's flanks, light shafts (these and the needles rise with the column)
        liftK = TL.liftAt ? TL.liftAt(ms, TL.COLUMN) : 1;
        if (aF * (HALO.a ?? 1) > 0.003) {
            begin(); s.mode = MODE.BILLBOARD; s.x = X; s.y = HALO.y * S; s.z = Z; s.w = HALO.w * S; s.h = HALO.h * S;
            s.cell = CELL.GLOW; [s.r, s.g, s.b] = HALO.rgb; s.a = aF * (HALO.a ?? 1); s.cover = 0; s.pull = HALO.pull * S; s.soft = HALO.soft * S;
            put(BATCH.GLOW);
        }
        if (ms < 250) {
            const eo = envOpaque;
            for (const sh of st.shafts) {
                const m = ms - sh.delay;
                if (m < 0) continue;
                // the late shaft starts later but fades on the same clock (none left at +240)
                let a = key(RAYS_A, ms) * (sh.delay > 0 ? Math.min(1, m / 30) : 1) * sh.a;   // r7: full from frame 0
                if (a < 0.003) continue;
                const rise = dragPos(0, sh.v, 1.5, 0, m / 1000);
                // judged round 1: not drawn over an older strike's standing column (its envelope, SHAFT.occK x, at its own age)
                for (const o of strikes) {
                    if (o === st || o.t0 >= st.t0) continue;
                    envOpaque = key(ENV.opaque, (nowT - o.t0) * 1000);
                    for (let q = 0; q < 4 && a >= 0.003; q++)
                        a *= occl(o, X + sh.fx * S, (sh.y0 + rise + sh.len * q / 3) * S, Z + sh.fz * S, true, SHAFT.occK);
                }
                envOpaque = eo;
                if (a < 0.003) continue;
                const w = sh.w * lerp(1, sh.narrow, clamp(m / 320, 0, 1)) * st.sz;
                begin(); s.mode = MODE.AXIS; s.ax = 0; s.ay = 1; s.az = 0;
                s.x = X + sh.fx * S; s.y = (sh.y0 + rise + 0.5 * sh.len) * S; s.z = Z + sh.fz * S;
                s.w = w / F.ray * S; s.h = sh.len * S;
                s.cell = CELL.RAY; [s.r, s.g, s.b] = SHAFT.rgb; s.a = a; s.cover = 0; s.erode = SHAFT.erode;
                put(BATCH.GLOW);
                if (!sh.faint && SHAFT.body > 0) {
                    s.cell = CELL.SPARK; s.w = w * SHAFT.bodyW / F.spark * S; s.a = a * SHAFT.body; s.erode = 0;
                    put(BATCH.GLOW);
                }
            }
        }

        // ---- SPARK: striae (faint additive streaks on the lit ground; SPARK draws after the column, so a streak whose foot
        // is hidden by the column is skipped)
        const aSt = key(STRIA.track, ms);
        if (aSt > 0.003) {
            for (const k of st.stria) {
                const c = Math.cos(k.a), sn = Math.sin(k.a);
                const vis = occl(st, X + c * k.r0 * S, 0.2 * S, Z + sn * k.r0 * S);
                if (vis < 0.5) continue;
                begin(); s.mode = MODE.GROUND; s.rot = k.a;   // +v (the RAY's fading top) outward
                s.x = X + c * k.rm * S; s.y = 0.09; s.z = Z + sn * k.rm * S;
                s.w = k.qw * S; s.h = k.len * S;
                s.cell = CELL.RAY; [s.r, s.g, s.b] = STRIA.rgb; s.a = aSt * k.alpha * vis; s.cover = 0; s.erode = STRIA.erode;
                put(BATCH.SPARK);
            }
        }

        // ---- SPARK: needles, born on the column's surface, clipped to the part outside it
        if (ms >= NEEDLE.tb[0] && ms < NEEDLE.dead) {
            for (const n of st.needles) {
                const age = ms - n.tb;
                if (age <= 0 || age >= n.life) continue;
                const u = age / n.life;
                let a = Math.min(1, age / 25) * (u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4);
                if (a < 0.003) continue;
                const head = n.r0 + dragPos(0, n.v, NEEDLE.drag, 0, age / 1000), tail = Math.max(n.r0, head - n.len);
                const len = head - tail;
                if (len < 0.4) continue;
                const c = 0.5 * (head + tail), d = n.d;
                const px = X + d.x * c * S, py = (n.y0 + d.y * (c - n.r0)) * S, pz = Z + d.z * c * S;
                a *= occl(st, px, py, pz);
                if (a < 0.003) continue;
                begin(); s.mode = MODE.AXIS; s.ax = d.x; s.ay = d.y; s.az = d.z;
                s.x = px; s.y = py; s.z = pz;
                s.w = n.w / F.spark * S; s.h = len / 0.85 * S;
                s.cell = CELL.SPARK; [s.r, s.g, s.b] = NEEDLE.rgb; s.a = a; s.cover = 0;
                put(BATCH.SPARK);
            }
        }

        liftK = 1;
        // ---- SPARK: sparks (brief pale specks; hidden over the column, in front of it too)
        for (const p of st.sparks) {
            if (ms >= p.life) continue;
            const u = ms / p.life;
            let a = u < 0.4 ? 1 : 1 - (u - 0.4) / 0.6;
            if (a < 0.003) continue;
            fly(p, tt, _o);
            if (_o.phase > 0) continue;
            const px = X + p.hx * _o.h * S, pz = Z + p.hz * _o.h * S, py = Math.max(0.25, _o.y) * S;
            a *= occl(st, px, py, pz, true, ROCK.frontK);
            if (a < 0.003) continue;
            const sp = Math.max(1, Math.hypot(_o.vh, _o.vy));
            const ax = p.hx * _o.vh / sp, ay = _o.vy / sp, az = p.hz * _o.vh / sp, len = 2 * p.w + sp * SPARK_P.blur;
            begin(); s.mode = MODE.AXIS; s.ax = ax; s.ay = ay; s.az = az; s.cell = CELL.SPARK;
            s.x = px - ax * 0.5 * len * S; s.y = Math.max(0.2 * S, py - ay * 0.5 * len * S); s.z = pz - az * 0.5 * len * S;
            s.w = p.w / F.spark * S; s.h = len * S;
            [s.r, s.g, s.b] = SPARK_P.rgb; s.a = a; s.cover = 0;
            put(BATCH.SPARK);
        }

        // ---- SPARK: rocks and their trail dots
        const glow = Math.max(0, 1 - ms / ROCK.glowMs) * ROCK.glowK;
        const tFull = ms < TRAIL.frontMs, rFull = ms < ROCK.frontMs;
        for (const p of st.rocks) {
            if (p.dots && ms < ROCK.trailMs + TRAIL.life[1]) {
                for (const d of p.dots) {
                    const age = ms - d.tb;
                    if (age < 0 || age >= d.life) continue;
                    const u = age / d.life;
                    const px = X + p.hx * d.h * S, py = d.y * S, pz = Z + p.hz * d.h * S;
                    const a = (1 - u) * TRAIL.k * occl(st, px, py, pz, tFull, TRAIL.frontK);
                    if (a < 0.003) continue;
                    begin(); s.mode = MODE.BILLBOARD; s.cell = CELL.DOT; s.x = px; s.y = py; s.z = pz;
                    s.w = s.h = lerp(TRAIL.size[0], TRAIL.size[1], u) / F.dot * S;
                    [s.r, s.g, s.b] = TRAIL.rgb; s.a = a; s.cover = 0;
                    put(BATCH.SPARK);
                }
            }
            if (ms >= p.life) continue;
            const u = ms / p.life, tLand = 1000 * p.t1;
            // airborne: gone between ROCK.airFade (no pepper hanging over the column); landed: back, dim, as lying grit
            const air = ms < tLand ? 1 - sstep(ROCK.airFade[0], ROCK.airFade[1], ms) : 0;
            const land = ms >= tLand ? ROCK.landA * sstep(tLand, tLand + ROCK.landMs, ms) : 0;
            const hd = p.dots && ROCK.head ? key(ROCK.head.ms, ms) : 0;
            let a = (u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3) * Math.max(air, land);
            if (a < 0.003 && hd < 0.003) continue;
            fly(p, tt, _o);
            const px = X + p.hx * _o.h * S, py = (Math.max(0, _o.y) + 0.45 * p.size) * S, pz = Z + p.hz * _o.h * S;
            const vis = occl(st, px, py, pz, rFull || (hd > 0 && tFull), ROCK.frontK);
            // the hot chips' ember head: a tiny additive HDR dot riding the chip for the first ~0.8 s
            if (hd * vis > 0.003 && _o.phase === 0) {
                begin(); s.mode = MODE.BILLBOARD; s.cell = CELL.DOT; s.x = px; s.y = py; s.z = pz;
                s.w = s.h = ROCK.head.size / F.dot * S;
                [s.r, s.g, s.b] = ROCK.head.rgb; s.a = hd * vis; s.cover = 0;
                put(BATCH.SPARK);
            }
            a *= vis;
            if (a < 0.003) continue;
            // dark stone from the first frame, a brief warm tint at most (never additive: no glowing chips)
            const cr = ROCK.rgb[0] + ROCK.glow[0] * glow, cg = ROCK.rgb[1] + ROCK.glow[1] * glow, cb = ROCK.rgb[2] + ROCK.glow[2] * glow;
            const cov = 1;
            // motion smear while it flies fast: a soft streak of the chip's own colour behind it (speed, not sparkle)
            const sp = Math.hypot(_o.vh, _o.vy), sm = _o.phase === 0 ? sp * ROCK.blurK : 0;
            if (sm > 0.6 * p.size) {
                const ax = p.hx * _o.vh / sp, ay = _o.vy / sp, az = p.hz * _o.vh / sp, len = sm + p.size;
                begin(); s.mode = MODE.AXIS; s.ax = ax; s.ay = ay; s.az = az; s.cell = CELL.SPARK;
                s.x = px - ax * 0.5 * sm * S; s.y = py - ay * 0.5 * sm * S; s.z = pz - az * 0.5 * sm * S;
                s.w = 0.8 * p.size / F.spark * st.sz * S; s.h = len * S;
                s.r = cr; s.g = cg; s.b = cb; s.a = a * ROCK.blurA * sstep(0.6 * p.size, 1.5 * p.size, sm); s.cover = cov;
                put(BATCH.SPARK);
            }
            begin(); s.mode = MODE.BILLBOARD; s.cell = p.cell; s.x = px; s.y = py; s.z = pz;
            s.rot = p.rot0 + p.spin * Math.min(tt, p.t1 + p.t2);
            s.w = s.h = p.size / F.rock * st.sz * S;
            s.r = cr; s.g = cg; s.b = cb;
            s.heatK = ROCK.shade; s.a = a; s.cover = cov;
            put(BATCH.SPARK);
        }

        // ---- SPARK: embers (static cinders)
        for (const e of st.embers) {
            if (ms < e.tin0 || ms >= e.tout1) continue;
            const aOut = 1 - sstep(e.tout0, e.tout1, ms);
            const px = X + e.fx * S, py = 0.3 * S, pz = Z + e.fz * S;
            const a = sstep(e.tin0, e.tin1, ms) * aOut * occl(st, px, py, pz);
            if (a < 0.003) continue;
            const k = lerp(EMBER.cool, 1, aOut) * key(EMBER.late, ms);   // cooling dims it; the late survivors at 0.7
            begin(); s.mode = MODE.BILLBOARD; s.cell = CELL.DOT; s.x = px; s.y = py; s.z = pz;
            s.w = s.h = e.size / F.dot * S;
            s.r = EMBER.rgb[0] * k; s.g = EMBER.rgb[1] * k; s.b = EMBER.rgb[2] * k; s.a = a; s.cover = EMBER.cover;
            put(BATCH.SPARK);
        }
    }

    // The lit band: GLOW_DISC.n soft discs on a ring (see GLOW_DISC), alpha a (0..1) on top of GLOW_DISC.a.
    function drawGlow(x, z, a, S, low) {
        const G = GLOW_DISC, n = low ? G.nLow : G.n, rc = (low ? G.rcLow : G.rc) * S, R = (low ? G.rLow : G.r) * S;
        // phase and jitter hashed from the position: the release prediction's pre-light and the impact draw the same ring
        const key0 = (Math.round(x * 8) * 7919 + Math.round(z * 8)) >>> 0, ph0 = hash(key0, 900) * 2 * Math.PI / n;
        // r7: the ring's centre nearShift u toward the camera (its ground direction from the camera's matrix)
        const e = ctx.camera.matrixWorld.elements, bl = Math.hypot(e[8], e[10]) || 1, sh = (G.nearShift || 0) * S;
        const sx = e[8] / bl * sh, sz = e[10] / bl * sh;
        for (let i = 0; i < n; i++) {
            const ph = ph0 + (i + 0.5) / n * 2 * Math.PI, rr = rc + (hash(key0, 910 + i) - 0.5) * 2 * G.jit * S;
            const R1 = R + (hash(key0, 930 + i) - 0.5) * 2 * G.jit * S;
            begin(); s.mode = MODE.GROUND; s.x = x + Math.cos(ph) * rr + sx; s.y = 0.06; s.z = z + Math.sin(ph) * rr + sz; s.w = s.h = 2 * R1;
            [s.r, s.g, s.b] = G.rgb; s.a = a * (low ? G.aLow : G.a); s.cover = G.cover; s.erode = low ? G.erodeLow : G.erode;
            put(BATCH.GROUND);
        }
    }

    function drawPre(p, msRaw) {
        const S = ctx.TL.FX_SCALE ?? 1;
        const a = key(PRE_DOT_A, msRaw);
        if (a < 0.003) return;
        begin(); s.mode = MODE.BILLBOARD; s.cell = CELL.DOT;
        s.x = p.x; s.y = PRE_DOT.y * S; s.z = p.z; s.w = s.h = PRE_DOT.size / F.dot * S;
        s.pull = PRE_DOT.pullK * 0.5 * s.w; s.soft = PRE_DOT.soft * S;
        [s.r, s.g, s.b] = PRE_DOT.rgb; s.a = a; s.cover = 0;
        put(BATCH.GLOW);
    }

    return {
        replaces: ['debris', 'flash'],

        impact(ev) {
            const st = build(ev);
            st.light = lightFlash(ev.x, ev.z, ev.t0, ev.y || 0);
            strikes.push(st);
        },

        release(ev) {
            if (ev.impact) pending.push({ x: ev.impact.x, z: ev.impact.z, t0: ev.impact.t0 });
        },

        update(t, frame) {
            putCount = 0; perB.fill(0); nowT = t;
            if (!F) measure();
            const e = (frame && frame.camera ? frame.camera : ctx.camera).matrixWorld.elements;
            cam.x = e[12]; cam.y = e[13]; cam.z = e[14];
            for (let i = pending.length - 1; i >= 0; i--) {
                const p = pending[i], msRaw = (t - p.t0) * 1000;
                if (msRaw > 100) { pending.splice(i, 1); continue; }
                if (msRaw >= -START_TOL_MS) drawPre(p, msRaw);
            }
            for (let i = strikes.length - 1; i >= 0; i--) {
                const st = strikes[i], msRaw = (t - st.t0) * 1000;
                if (msRaw > st.end) { strikes.splice(i, 1); continue; }
                if (msRaw < -START_TOL_MS) continue;   // the impact arrives in tick I_k; its first frame is render time t0
                baseY = st.ev.y || 0; cam.y -= baseY;
                drawStrike(st, msRaw);
                cam.y += baseY; baseY = 0;
            }
            for (let b = 0; b < 4; b++) peakB[b] = Math.max(peakB[b], perB[b]);
        },

        warmUp() {
            // the hub already puts one sprite per batch (one shared program); this checks the ramp path too
            begin(); s.x = 0; s.y = 5; s.z = 0; s.w = 1; s.a = 0.01; s.cell = CELL.DOT; s.ramp = RAMP.EMBER; s.temp = 0.5;
            put(BATCH.SPARK);
        },

        clear() {
            strikes.length = 0; pending.length = 0;
            ctx.lights.stop(LIGHT_TAG);
        },

        setQuality() { envKeys = null; },

        disable() {
            strikes.length = 0; pending.length = 0;
            ctx.lights.stop(LIGHT_TAG);
        },

        stats() {
            return { strikes: strikes.length, pending: pending.length, sprites: putCount, batch: perB.slice(), peak: peakB.slice(), fill: F };
        },
    };
}
