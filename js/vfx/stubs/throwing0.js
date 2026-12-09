// throwing0.js — a test fixture, not a layer: its update() throws on the first frame after an impact.
// It checks the hub's robustness (SPEC 2.10 phase-0 check 6):
//   node tools/harness/capture.mjs --out <d> --prefix thr --swap js/vfx/billows.js=js/vfx/stubs/throwing0.js
// must log exactly one error ("StrikeFX: layer column.update threw; layer off for the session"), keep
// drawing every frame (the old effect included), and exit 1 only because of that logged error.
export const RAMPS = {};

export function createLayer(ctx) {
    let armed = false;
    return {
        replaces: [],
        impact() { armed = true; },
        update() { if (armed) throw new Error('throwing0: deliberate test throw'); },
        disable() { armed = false; },
        stats() { return { fixture: 'throwing0' }; },
    };
}
