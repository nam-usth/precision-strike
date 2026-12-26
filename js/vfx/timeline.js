// timeline.js — the SC2 key tracks that more than one layer must agree on (SPEC.md 2.5).
// ============================================================================
// Seeded by INTEGRATION in phase 0 from SPEC.md; owned by COLUMN afterwards
// (the orchestrator tunes FX_SCALE, LIGHT.peak and SOOT.ratio through it).
// Builders read these values and never copy them. To change one, write a
// request to COLUMN; meanwhile use a local `TL_OVERRIDE_<NAME>` constant.
//
// Units: ms after impact, sizes in game units (u) at FX_SCALE 1, colours as
// display values (GIF RGB / 255). Tracks are [[ms, value], ...] for key().
// A frozen copy of this seed lives in stubs/timeline0.js: the hub falls back
// to it (and logs an error) if this file stops loading.
// ============================================================================
import { key, lerp, sstep } from './common.js';

export const FX_SCALE = 1.0;
// The fighter and its bomb at this fraction of their SC2 size (owner, 2026-12-03: "make the plane and the bomb small"):
// the model, the nozzle / wingtip / pylon-side effects and the bomb's mesh and lobes all scale with it. The flight
// (strikePlan: lanes, altitude, the bomb's fall) and the impact are unchanged.
export const CRAFT_SCALE = 0.4;                       // every impact size/distance × this; durations unchanged
export const CAMERA = { pitchDeg: 56, fovDeg: 27, dist: 340 };   // SC2 default game camera (SPEC 0.3)

// ---- the fire column (COLUMN)
export const COLUMN = {
    // u. Snowman (refine round 2, column.md): a squat ball centred low (ry = vertical radius), a short neck
    // lobe over a thinner spine (spine = radius of the column between ball and cap), and a cap lobe whose
    // top is `top`. The GIF's ball bottom is 29-38 px below the impact (centre ~0 +/- 4 px).
    // Refine round 4: a gourd / bottle, not two stacked balls. The head is 0.45-0.65 x the ball's width in the GIF
    // (S4 f69 at +80: 33 px at h 50 against our 66; capW 41-73 against our 72-80), so the neck 18 -> 14 u, the cap
    // 22 -> 16 u (settled 27 -> 18 u, SPEC 1.1.1: 18 u, 14-22), cap ry 19 -> 16 u centred at y 54 u.
    // Joint pass (rework phase 1, ABILITY_SPEC 7.3): a column, not a ball: ball d 38 -> 30, y 12 -> 16, ry 20 -> 18 u, settled
    // d 40 -> 34, y 10 -> 14, ry 18 -> 17 u (top / baseW at +120 1.41 -> 2.33, GIF 2.38; baseW at +200 77 -> 60 GIF px, GIF 45)
    // Judged round 1 (column lens: "a rod on a pedestal, not the GIF's gourd"; GIF ball 73-80 px at +80, its bottom 20-35 px below the
    // impact): ball d 30 -> 37, y 16 -> 11 u, and its near-side sprites ballFwd u toward the camera (billows; impactCore's ball edges).
    ball: { d: 37, y: 11, ry: 18 }, neck: { d: 18, y: 31, ry: 8, spine: 17 }, cap: { d: 16, y: 54, ry: 16 },
    whiteTop: 62, top: 71, ballFwd: 4,
    // Owner, 2026-12-03: "lower the column a bit" and "the fire must rise up from the ground". Every drawn height of the
    // column (billows) and of what stands on it (impactCore's halo, shafts and needles) is multiplied by
    // liftAt(ms) = k * (from + (1 - from) * (1 - exp(-ms / tauMs))): at the impact a squat fireball on the ground
    // (from x the height), 63 % up by tauMs, ~95 % by 3 tauMs, settling at k x the old height (top ~100 u -> ~70 u).
    lift: { k: 0.7, from: 0.22, tauMs: 170 },
    // the settled shape (round 2-3: morph +240..+440; round 4: from frame 0): the ball settles lower and spreads (GIF S1 row widths 88 / 79 / 73 px
    // at h 5 px, +400 / 560 / 640), the pinch drops to y ~23 u (GIF h 35-45 px: 49 / 44 / 43 / 34 px wide), the
    // head widens a little and drops; a 30 u head read wider than the ball by +560 (column.md, refine round 2b)
    // Refine round 4: the settled shape is there from frame 0 (morph 0.85 at 0, 1 at +160), so the outline holds from
    // +80 instead of changing from a taper into two balls at +240..+440 (judges, GIF outline steady from +80).
    // Rework phase 2 (sheet M1, ABILITY_SPEC 7.3): settled ball y 14 -> 16 u (its bottom still touches the ground): baseW at
    // +200 63 -> 60 GIF px (target <= 60; its widest rows sat just inside the +-10 px band around the impact).
    // Rework landing fix 1: neck d 14 -> 18 u and spine 14 -> 17 u (settled 15 / 14 -> 19 / 17): stretched 1.45 x (tall, below),
    // the old neck pinched the column to a waist (capW at +720 33 GIF px, 7.3: 35-65).
    late: { ball: { y: 11, ry: 17, d: 38 }, neck: { d: 19, y: 29, ry: 7, spine: 17 }, cap: { d: 18, y: 54, ry: 16 } },
    // Rework landing fix 1 (ABILITY_SPEC 10.10 C1: the column alone >= 130 GIF px tall at +200; it was 102): every height
    // above the ball's shoulders is stretched at draw time, y -> y0 + k (y - y0) for y > y0 (smoothed over y0 +- 4 u), so the
    // neck and the head stand higher while the ball, every width and the layers' design heights (top, whiteTop, the lobes
    // above, all in this unstretched frame) stay as tuned. aspect: the share of the stretch the sprites take as a vertical
    // elongation (they keep overlapping, no gaps in the taller neck). billows draws through it; impactCore's occlusion
    // envelope reads it back. k 1 turns it off.
    // Rework landing fix 2 (SPEC 3.1 top 85-118 GIF px at +0 and 95-125 at +40..+120, with C1 >= 130 at +200 kept; they read
    // 121 / 128 / 131 at +0 / +80 / +120): billows draws k from kT over the first 240 ms, a slower rise to +120 and a fast one over
    // +120..+200, as the GIF's column climbs (top 117 / 120 / 121 / 123 / 129 / 133 at +0 / +40 / +80 / +120 / +160 / +200; SPEC 3.1:
    // top at +0 >= 90 % of +160's, 0.907). k (1.45) is the settled value, the one impactCore's occlusion envelope reads back.
    // Rework landing fix 3 (ABILITY_SPEC 13 OD2: the top at most 1.25 x the GIF's at the same time, with C1 >= 130 GIF px at +200
    // kept; the SPEC 3.1 side-view outer top 72-80 u at +120 and 80-88 u at +800): kT now runs over the whole life. The jet punches
    // up to its full height at +200 and the head settles back by +240..+320 (top 118 / 127 / 132 / 126 / 121 GIF px at +120 / +160 /
    // +200 / +240 / +320; it read 123 / 129 / 133 / 134 / 135), holds 120-125 px to +720 while TL.COLUMN.rise creeps the cap up
    // (OD2: <= 128.75 at +240, <= 126.25 at +640, <= 128.75 at +720; it read 134-145), and the dying column floats back up to 1.45
    // over +800..+1100, so the death bars (+1120 / +1200) keep their tuning. Side view (pole, 5.09 px/u): outer top 79.5 u at
    // +120 (was 82.2) and 84.8 u at +800 (was above the frame top, > 89.5 u). k (1.45) is now the death-phase and largest value;
    // over +320..+1000 impactCore's occlusion envelope reaches up to ~6 u above the drawn top (its shafts are gone by +320).
    // Judged round 1: no re-stretch while the column dies (it grew taller as it died; the GIF's cap floats at the same height), so
    // k holds 1.22 after +800 and the largest value, k, is the +200 one. kT at +120 / +160 1.27 / 1.35 -> 1.34 / 1.37: the fatter ball
    // widened the base row, so the column stands a little taller at +120 (top 118 -> 123 GIF px; OD2 <= 155).
    tall: { y0: 24, k: 1.42, w: 4, aspect: 0.5, kT: [[0, 1.39], [40, 1.39], [80, 1.36], [120, 1.34], [160, 1.37], [200, 1.42], [240, 1.33],
        [320, 1.26], [400, 1.23], [800, 1.22]] },
    // (Judged round 1: the landing-fix-1 axis strand is gone: it kept a hot root under the dying column, the opposite of the GIF,
    // whose base goes dark first under a floating cap.)
    // Landing fix 1 (7.3): the neck core. Over +480..+900 the BODY sprites in the neck band (y: smoothstep edges, u) burn at
    // least T with heatK x their crease contrast, are w narrower and drawn bias u nearer: a hot, finer-grained core up the neck
    // that keeps the column one piece across the -280 baseline's reticle arcs (28 / 37 GIF px above the impact) while the
    // body and cap run cooler (billows; without it capW at +720 was 0, the cap cut off at the arcs, orange px 941-1324).
    // Judged round 1: over by +860 (was +900; the judges asked for +640). Ended at +640 the neck fell below the fire mask at +720..+880
    // and cut the cap off (capW at +720 0, 7.3 35-65; orange px 1241, SPEC 3.1 3500-6000), while the GIF's column is one piece to +880
    // (top 103-107 px) and breaks between +880 and +960. The bottom-up death comes from the heat tracks below (R1 litLo at +960 32 px).
    neckCore: { T: 0.78, heatK: 0.4, w: 0.5, bias: 25, y: [20, 23, 30, 33], ms: [480, 540, 780, 860] },
    morph: [[0, 0.85], [160, 1]],
    grow: [[0, 0.92], [160, 1]],                   // outline scale
    rise: [[0, 0], [280, 0], [800, 5], [1600, 7]], // u the cap creeps up; lower parts in proportion to height (round 2: 8 -> 5, the GIF top is 101-116 px)
    // (round 4: whiteTop / top follow the lower head: the clipped white stops at ~61 u, the outer top is ~71 u + the crown's poke)
    // Refine round 5: a round ball sitting on the ground, not a squat skirt (settled ball y 3 / ry 13 / d 46 -> y 10 / ry 18 / d 40,
    // young y 8 / ry 19 / d 42 -> y 12 / ry 20 / d 38; d 42 made it 82-83 GIF px wide at +200..+320 against the GIF's 74-77): its near bottom projected 18.7 u (34-40 GIF px) below the impact against
    // the GIF's 22-34 px, and from the side it read as a flat skirt under a thin pillar. The neck moves up with it (23 -> 29 u,
    // young 27 -> 31 u); the top stays at 71 u.
};
// The column's height multiplier at ms after the impact (COLUMN.lift; 1 without it, e.g. the frozen stub).
export function liftAt(ms, C = COLUMN) {
    const L = C && C.lift;
    if (!L) return 1;
    return L.k * (L.from + (1 - L.from) * (1 - Math.exp(-Math.max(0, ms) / L.tauMs)));
}

// Temperature (FIRE ramp input T) of the cap and of the ball over time; h: 0 ball … 1 cap. These are the
// band-MEAN colours of the GIF (SPEC 1.1.3): billows.js normalises the visible atlas heat so its mean texel shows
// them, and HEATK sets the lump / crease contrast around that mean. White holds to ~+240 and tears by +320–400,
// then cream -> peach (to ~+800) -> saturated orange (to ~+1280) -> red-brown (+1440) -> dark (+1600); the ball is
// hotter than the cap until ~+500 and dies 0.3–0.4 s before it.
// Refine round 2: the cap holds a bright saturated orange to ~+1240 and then crashes (GIF capBox (211,145,90) /
// (215,132,79) / (208,122,78) at +960 / 1120 / 1200, ~(145,85,65) at +1280).
// Refine round 3: the white phase keys moved ~100 ms earlier between +80 and +560 (measure.mjs white px were the GIF's
// ~110 ms late: 4717 / 3117 / 2413 / 1230 at +240 / 320 / 400 / 480 against GIF S1 2572 / 1842 / 1000 / 343).
// Refine round 4: the cap cools faster from +480 (it stayed pale peach / yellow at +640..+1200 where the GIF is saturated
// orange: GIF h 65-85 ~(218,147,106) at +800, (216,158,91) at +1000, (218,121,77) at +1200); the +1280 crash is unchanged.
// Refine round 5: the column cooled 120-160 ms ahead of the GIF from +480 to +880 and too saturated (S4 h40-60 at +720
// (217,142,85) against (218,168,122)), and the cap died ~150 ms early (+1440 h60 (79,56,47) against (175,108,80)): the cap
// track is warmer from +480 and its crash comes later; the ball keeps its death (it already matched) but cools later to +800.
// Joint pass: the ball's white tears faster after +400 (HEAT_BASE +480 / +560 0.90 / 0.83 -> 0.86 / 0.81: white px at +480
// 652 -> 438, GIF 343) and the cap is 0.02-0.04 cooler at +640..+800 (pale specks at +720 97 -> 66 px, GIF 1).
// Rework phase 2 (sheet M1): HEAT_BASE +480 / +560 0.86 / 0.81 -> 0.80 / 0.78 (white px at +480 500 -> 438 on M1, target
// 250-450; the count swings about +-80 with the click time through the sprites' boil phase).
// Rework landing fix 1 (10.10 C1-C3 on the stretched column, COLUMN.tall): the cap track runs 0.02-0.07 cooler from +0 to +880
// (1.15 / 0.98 / 0.75 / 0.68 -> 1.10 / 0.918 / 0.68 / 0.625 at +0 / +240 / +640 / +720) and the ball's 0.01-0.075 cooler at +240
// and +480..+720 (0.005-0.02 warmer at +320 / +400), so the white px follow the SPEC 3.1 bars on the taller column (+240 3115 -> 2709, 2000-3000; +640
// 182 -> 83, <= 100). The dying cap holds 0.51 to +1200 and crashes by +1280 (0.40); with the hot strand (COLUMN.strand) it
// is the GIF's orange cap on the mask (orange px at +1120 / +1200 / +1280 3075 / 1909 / 328: 1500-3500 / 1500-3500 / 250-700).
// Rework landing fix 3: the shorter column (COLUMN.tall.kT) lost white px at +360 / +400 (1002 / 672; 7.3 1000-1500, SPEC 3.1
// 700-1500), so the cap track is 0.01 warmer there (+360 0.87 -> 0.88, +400 0.85 -> 0.86): 1078 / 758.
// Judged round 1 (column lens: the column stayed a full-height pillar to +1440 with a hot foot; the GIF's base goes dark first and an
// orange cap floats over black): the ball is dark by +1040 (HEAT_BASE 0.13 at +960, 0.04 at +1120; the judges' bounds <= 0.30 / <= 0.10:
// at 0.28 / 0.17 / 0.09 the near-side neck billows still lit the axis down to 7-11 GIF px at +960, R1 litLo >= 16), the cap is red-orange
// at +1360, red-brown at +1440 and gone by +1520 (SPEC 1.1.3), and heatAt blends over sstep(0.05, 0.75, h) so the neck dies between them.
// The white px bars on the fatter ball (COLUMN.ball d 37): the base track 0.005-0.03 cooler over +240..+400 and at +640, the cap
// track 0.005-0.01 cooler over +320..+400 (C3 white at +360 2210 -> 1420, 1000-1500).
export const HEAT_CAP = [[0, 1.1], [120, 1.08], [180, 1], [200, 0.97], [240, 0.918], [320, 0.885], [360, 0.87], [400, 0.85], [480, 0.82],
    [560, 0.78], [640, 0.68], [720, 0.625], [800, 0.625], [880, 0.62], [960, 0.6], [1040, 0.53], [1120, 0.45],
    [1200, 0.39], [1280, 0.32], [1360, 0.2], [1440, 0.1], [1520, 0]];
export const HEAT_BASE = [[0, 1.25], [100, 1.22], [160, 1.12], [240, 0.935], [320, 0.935], [360, 0.915], [400, 0.905], [480, 0.79],
    [560, 0.77], [640, 0.665], [720, 0.63], [800, 0.58], [880, 0.34], [960, 0.13], [1040, 0.07], [1120, 0.04],
    [1200, 0.02], [1280, 0]];
// h' = sstep(0.05, 0.75, h): the ball (below ~11 u) follows the base track, the head (above ~47 u) the cap track, the neck between.
// (Refine round 5: sstep(0.05, 0.35, h), everything from ~26 u up on the cap track.)
export const heatAt = (ms, h) => lerp(key(HEAT_BASE, ms), key(HEAT_CAP, ms), sstep(0.05, 0.75, h));
// T taken off the skin sprites. SKIN for the body's skin shells (the young column reads as one white pillar);
// SKIN_RIM, the old full track, only for the silhouette rim (outer 2-4 u) and the crown's top 6 u.
// Refine round 3: SKIN flattens from +320 (0.28 -> 0.12), so the body is one even cream at +320..+560 (GIF).
// Refine round 5: 0.42 / 0.40 -> 0.30 / 0.28 at 0 / 160 (cream skin shells showed through the white: GIF core R-B 7, ours 26).
// Rework landing fix 1 (7.3 cap luminance SD at +360, 11-19; it was 25-28 on the taller column): the skins' cream-phase
// orange made the contrast (all skins off from +280: SD 14.3), so SKIN 0.12 / 0.10 -> 0.03 / 0.02 at +320 / +400, SKIN_RIM
// 0.30 / 0.15 -> 0.10 / 0.05, SKIN_BALL 0.16 / 0.07 -> 0.07 / 0.03 (SD 16.7; white px at +360 1115, 1000-1500).
export const SKIN = [[0, 0.3], [160, 0.28], [240, 0.26], [320, 0.03], [400, 0.02], [560, 0.08], [640, 0.08], [1000, 0.05]];
export const SKIN_RIM = [[0, 0.8], [160, 0.75], [240, 0.55], [320, 0.1], [400, 0.05], [640, 0.08], [1000, 0.05]];
// Refine round 3: the ball's shells (all rim: they show only outside the white interior). Peach-orange from frame 0,
// gone by +400 so the ball is one cream mass (GIF +320..+560), never a white core inside orange beads.
// Rework landing fix 1: 0.62 / 0.58 -> 0.50 / 0.46 at 0 / +160, a whiter ball rim in the white phase (SPEC 3.1 white px at +0 /
// +40 2451 / 2750 on live, bars >= 2500 / 3000-4500; with the cooler cap track: 3081 / 3329).
export const SKIN_BALL = [[0, 0.5], [160, 0.46], [240, 0.42], [320, 0.07], [400, 0.03], [640, 0.06], [1000, 0.05]];
// Atlas heat contrast, keyed by the sprite's mean temperature T (not ms): ~0.1 while clipped white (a solid white
// body), ~0.4 through cream and peach (soft lumps, salmon creases), rising as it cools (dark creases, crust).
// Refine round 2: lower around T 0.45-0.6 (the GIF's saturated orange at +880..+1280 is even: luminance deciles
// (215,120,82)..(223,152,81) at +1120), so the lump centres no longer read pale cream on the dying cap.
// Refine round 3: softer cream creases (T 0.7 / 0.85 / 0.95: 0.48 / 0.42 / 0.26 -> 0.32 / 0.20 / 0.13; the cream phase read as popcorn).
// Refine round 4: T 0.45-0.75 0.32-0.34 -> 0.5 (the burning surface read as clean cotton: cap luminance SD 15-19 against
// the GIF's 34-54 at +480..+800; creases (205,135,95) at +400..+640, (150,90,72) after +800).
// Refine round 5: about twice the crease contrast from cream to orange (cap luminance SD 12-17 against the GIF's 22-35 at
// +320..+880, p10 134-173 against 101-145): T 0.55 / 0.6 / 0.7 / 0.8 / 0.88 at 0.86 / 0.86 / 0.80 / 0.62 / 0.42 (with billows.js boil
// 0.16 -> 0.30 in the orange phase: S4 cap SD 24-31 at +560..+960, the judges' literal 0.80 / 0.78 / 0.70 / 0.55 / 0.40 gave 20-23).
// Rework landing fix 1: T 0.4 / 0.5 / 0.55 0.72 / 0.76 / 0.86 -> 0.55 / 0.6 / 0.7: the dying cap (+1120..+1240) is an even orange
// with shallow creases (GIF deciles above) and so one piece on the fire mask (capW at +1120 / +1200 30 / 30 -> 35 / 36, >= 30).
export const HEATK = [[0.1, 0.7], [0.25, 0.7], [0.4, 0.55], [0.5, 0.6], [0.55, 0.7], [0.6, 0.86], [0.7, 0.8], [0.8, 0.62],
    [0.88, 0.42], [0.95, 0.15], [1.05, 0.1]];
// dark crust on the head's top and shadow-side outline (round 4: +560..+1100, GIF S1 6-10 px of near-black at +640)
// round 5: on from +540 (was +580), the GIF's S1 crust covers the top and the right outline to the neck by +640
export const CRUST = [[440, 0], [540, 1], [1100, 1], [1250, 0]];
export const DEAD = {                              // the dead column turns to smoke and clears
    // cover 0.45 -> 0.55 (refine 2b: GIF +1440..+1760 is a dark mass); joint pass: 0.55 -> 0.20 now that every dead sprite is fully
    // dead (billows): smoke ratio at +1760 0.68 -> 0.80 (7.3: 0.76-0.92, at most half the GIF's darkness)
    // landing fix 1: 0.20 -> 0.185 (the wider neck's dead smoke read 0.753 at +1760, 7.3: 0.76-0.92; now 0.763)
    // landing fix 2 (10.10 C7, smokeRB <= 8 at +2000; it read 39.8): rgb is now the dead smoke's own colour, reached by billows
    // (SPEC 1.7.2), a light cool grey (89, 88, 105) under a denser cover (0.185 -> 0.42), so the same darkness (smoke at +1760
    // 0.763 -> 0.83, C6 0.76-0.92) reads grey: smokeRB 2.9 (R11F_G11F_B10F lifts B less than R and G: on the tan ground the dense
    // smoke composites to about (93, 88, 90)). The dead smoke is held at +2000 and torn away by +2560 (the GIF's clock; billows).
    // Judged round 1 (column and scary lenses: a smooth cold blue-grey see-through tube in the column's silhouette, a 'ghost pillar'): a
    // warm-neutral grey (0.35, 0.33, 0.31), denser (cover 0.42 -> 0.9) but torn harder (billows: erode 0.3 -> 0.7 along clear), so the
    // densest lumps composite near their own hue (C7 smokeRB at +2000 2.9 -> 15.2, 5-20) while the holes keep C6 (0.836 at +1760); and
    // the column breaks up and collapses (billows): from die (ms at the ball .. at the head) over ms every sprite sinks to keep x its
    // height + lift u and moves out by spread x its radius + push u (upper puffs more); dead ones grow by grow, their top clears topLead
    // ms ahead of the base, and once settled they take the atlas shading (tex: smoke, not a flat tube). keep 0.62, not lower: the
    // settled mass must still reach the C6 / C7 smoke box (60-110 GIF px above the impact) at +1760 / +2000.
    // 2026-12-26 (hand-over to the rising plume, plume.js): the light grey mass swelled to twice the column's width in 200 ms, sank,
    // hung as a flat see-through blob to +2300 and then a different, narrow black plume stood there. Now the dead sprites are the
    // plume's own near-black, keep their place and width, rise a little, and are gone by +1900, while plume.js feeds dark puffs up the
    // column where the fire has just died (COLUMN_SMOKE there): one smoke, fire to plume. (The GIF smoke metrics C6 / C7 no longer apply.)
    below: 0.12, cover: 0.8, rgb: [0.12, 0.11, 0.1],
    clear: [[1100, 1], [1300, 0.8], [1500, 0.5], [1700, 0.22], [1900, 0]],
    collapse: { die: [900, 1050], ms: 700, keep: 1.04, lift: 3, spread: 0.12, push: [1, 3], grow: 0.12, topLead: 0, tex: 0.6 },
};

// ---- light and the ground under the fire (CORE)
export const LIGHT = {
    color: 0xff6c00, y: 13.2, dist: 45, peak: 2.5,
    track: [[0, 1], [400, 1], [480, 0.86], [560, 0.74], [640, 0.6], [720, 0.4], [800, 0.3], [880, 0.12], [1000, 0]],
};
export const PRELIGHT = [[-33, 0], [-17, 0.6], [0, 1]];   // optional, from ReleaseEvent.impact.t0
export const GROUND_GLOW = LIGHT.track;
export const FLANK_GLOW = [[0, 1], [160, 0]];
export const RAYS_A = [[0, 1], [120, 1], [160, 0.85], [240, 0.4], [320, 0]];
export const SPOKES = {
    n: [14, 20], r0: 15, r1: [22, 32], w: [1.5, 3], rgb: [0.22, 0.15, 0.09],
    a: [[0, 0.75], [1000, 0.6], [1500, 0.6], [3000, 0]],
};
export const NEEDLES_A = [[0, 0], [80, 1]];        // then the per-particle life fade
export const CINDERS = { from: 280, count: [20, 25], r: [15, 40], fade: [500, 1000], long: [3, 5], longMs: [3500, 4000] };

// ---- secondary dark layers (COLUMN, GROUND)
// Refine round 3: the ring sits just outside the ball (r 22-28 u; the ball is 21-23 u in radius) so it shows as the
// GIF's dark halo hugging the base from ~+200 (5-10 GIF px by +240, 10-20 px by +480), at half the GIF's darkness.
// Refine round 5: one continuous near-black band, 8-15 GIF px wide, hugging the ball's lower and side rim (GIF S1 from ~+200),
// not a rosette of separate grey petals 22-28 u out (ours was too light at 30-45 px from the impact and too dark at 45-62 px).
// r: [near side, sides] (u): the band follows the ball's silhouette (its ground footprint on the camera side, its widest
// radius at the sides); arc: degrees around the camera direction (none behind the column), centred arc0 degrees off it
// (- = screen-left: the GIF's band is darkest on the ball's lower-left rim); w: band width (u).
// Rework phase 2 (sheet M1): r [17.5, 22.5] -> [19, 24] u and a weaker start (+200 / +280 0.11 / 0.15 -> 0.07 / 0.14): the
// lit ring at +480 (measure.mjs, 45-60 GIF px) (13, 4, -8) -> (9, 1, -9) against the GIF's (-3, -9, -22) +-15, with +200
// kept at (42, 5, -21) (GIF (42, 20, -10)). Same puffs, same alpha from +360: no darker soot, only placed a little wider.
export const SMOKE_RING = {
    n: 32, r: [19, 24], arc: 200, arc0: -25, w: [[160, 6], [480, 10], [2000, 12]], rgb: [0.06, 0.05, 0.045],
    // per puff: about five overlap in the band, so 0.19 each is ~0.65 cover in its middle (0.45-0.6 per puff made a black splat;
    // billows.js weights it x1.35 on the screen-left, x0.75 on the right)
    a: [[120, 0], [200, 0.07], [280, 0.14], [360, 0.19], [480, 0.19], [1000, 0.16], [2500, 0]],
};
export const DECAL = { size: 64, hold: 15000, fadeOut: 12000, crater: [[0, 2], [2000, 0]] };
export const SOOT = { rCore: 20, rSpike: 32, ratio: 0.6, a: [[0, 0], [900, 0], [1900, 1]] };   // ratio = luminance multiplier at full

// ---- default colour ramps (SPEC 2.7 / 1.1.6). Row = RAMP index; stops [T, r, g, b (0–255), brightness].
// A layer overrides only the rows RAMP_OWNER gives it, through its own `export const RAMPS`.
export const RAMPS = [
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
