// cameraFx.js — strike-VFX layer 'camera' (owner: AIRCRAFT; SPEC.md 1.10, docs/sc2/aircraft.md).
// ============================================================================
// 1. The SC2 default view, set once at createLayer(): pitch 56°, yaw 0, 340 u, vertical FOV 27°,
//    target at the map centre (scene.js already starts there; this makes it the C-key default even if
//    scene.js's own default changes). The user keeps orbit (right-drag), zoom (wheel), pan (WASD,
//    arrows, middle-drag) and C.
// 2. The impact thump, which takes over the legacy `shake` piece (stage.addShake drew Math.random
//    and shook up to 11 u). The GIF's camera never moves (0 px shift in 109 frame pairs), so the
//    camera never moves by itself: SHAKE_U = 0 (ABILITY_SPEC 6.1, Q4; was 0.4 u). The layer still owns
//    the piece, so the legacy shake stays off, and it writes a zero stage.cameraOffset every frame.
//    The bob itself is kept as a knob: SHAKE_U > 0 gives a damped bob per impact that is gone after
//    150 ms, capped at 0.8 u when impacts pile up, written to stage.cameraOffset, which scene.js (and
//    the harness camera) adds to the eye and the look-at point; it is a closed form of render time and
//    the impacts' t0 (one frame of latency).
// ============================================================================
import { PIECE, hash } from './common.js';

export const RAMPS = {};

export const SHAKE_U = 0;      // u, peak offset of one impact's thump (0: no camera movement, ABILITY_SPEC 6.1)
const SHAKE_CAP = 0.8;         // u, when thumps overlap
const SHAKE_MS = 150;          // gone after this
const SHAKE_PERIOD = 55;       // ms, the bob's period
export const SC2_VIEW = { phi: 56, theta: 0, radius: 340, fov: 27, target: { x: 0, z: 0 } };   // degrees, u

export function createLayer(ctx) {
    const stage = ctx.stage;
    const hits = [];   // { t0, dx, dy, dz }: unit direction of the bob
    if (typeof stage.setView === 'function') stage.setView({ ...SC2_VIEW, target: { ...SC2_VIEW.target }, snap: true, asDefault: true });

    const zero = () => { if (stage.cameraOffset) stage.cameraOffset.set(0, 0, 0); };

    return {
        replaces: [PIECE.SHAKE],

        impact(ev) {
            // mostly down (the ground kicks), a little sideways from the seed
            const sx = (hash(ev.seed, 11) * 2 - 1) * 0.35, sz = (hash(ev.seed, 12) * 2 - 1) * 0.35;
            const L = Math.hypot(sx, 1, sz);
            hits.push({ t0: ev.t0, dx: sx / L, dy: -1 / L, dz: sz / L });
        },

        update(t) {
            if (!stage.cameraOffset) return;
            let x = 0, y = 0, z = 0, w = 0;
            for (let i = 0; i < hits.length; i++) {
                const h = hits[i], ms = (t - h.t0) * 1000;
                if (ms > SHAKE_MS) continue;
                hits[w++] = h;
                if (ms < 0) continue;
                const env = (1 - ms / SHAKE_MS) ** 2, a = SHAKE_U * env * Math.cos(2 * Math.PI * ms / SHAKE_PERIOD);
                x += h.dx * a; y += h.dy * a; z += h.dz * a;
            }
            hits.length = w;
            const L = Math.hypot(x, y, z);
            if (L > SHAKE_CAP) { const k = SHAKE_CAP / L; x *= k; y *= k; z *= k; }
            stage.cameraOffset.set(x, y, z);
        },

        clear() { hits.length = 0; zero(); },
        disable() { hits.length = 0; zero(); },
        stats() { return { thumps: hits.length }; },
    };
}
