// stubs/timeline0.js — FROZEN copy of the phase-0 seed of timeline.js (the hub's fallback). the SC2 key tracks that more than one layer must agree on (SPEC.md 2.5).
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
import { key, lerp } from '../common.js';

export const FX_SCALE = 1.0;                       // every impact size/distance × this; durations unchanged
export const CAMERA = { pitchDeg: 56, fovDeg: 27, dist: 340 };   // SC2 default game camera (SPEC 0.3)

// ---- the fire column (COLUMN)
export const COLUMN = {
    ball: { d: 36, y: 10 }, neck: { d: 22, y: 32 }, cap: { d: 18, y: 56 },
    whiteTop: 64, top: 76,
    grow: [[0, 0.92], [160, 1]],                   // outline scale
    rise: [[0, 0], [280, 0], [800, 8], [1600, 9]], // u the cap creeps up; lower parts in proportion to height
};
// Temperature (ramp input T) of the cap and of the ball over time; h: 0 ball … 1 cap.
export const HEAT_CAP = [[0, 1.15], [240, 1.02], [320, 0.92], [400, 0.88], [480, 0.81], [560, 0.76], [640, 0.71], [800, 0.68],
    [880, 0.58], [1280, 0.52], [1360, 0.41], [1440, 0.27], [1520, 0.12], [1600, 0.05], [1760, 0]];
export const HEAT_BASE = [[0, 1.25], [240, 1.12], [320, 0.98], [440, 0.86], [560, 0.76], [640, 0.68], [800, 0.62], [880, 0.52],
    [960, 0.38], [1040, 0.28], [1120, 0.18], [1200, 0.10], [1280, 0.05], [1440, 0]];
export const heatAt = (ms, h) => lerp(key(HEAT_BASE, ms), key(HEAT_CAP, ms), h);
export const SKIN = [[0, 0.50], [320, 0.40], [640, 0.25], [1000, 0.18], [1600, 0.10]];   // T taken off the skin sprites
export const HEATK = [[0, 0.25], [240, 0.35], [400, 0.70], [800, 0.80]];                // atlas heat contrast
export const DEAD = {                              // the dead column turns to smoke and clears
    below: 0.12, cover: 0.55, rgb: [0.20, 0.18, 0.17],
    clear: [[1520, 1], [1760, 1], [2240, 0.45], [2560, 0.15], [2880, 0]],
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
export const SMOKE_RING = {
    n: 24, r: [13, 17], w: [[0, 10], [2000, 22]], rgb: [0.12, 0.10, 0.09],
    a: [[160, 0], [400, 0.5], [1000, 0.5], [2500, 0]],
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
