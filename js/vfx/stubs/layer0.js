// stubs/layer0.js — strike-VFX layer '<name>' (owner: <ROLE>). FROZEN template (owner: INTEGRATION).
// ============================================================================
// Will draw: the reference template every layer file started from.
// Legacy pieces it may take over (list them in `replaces` only once this layer looks better): see SPEC.md 2.8.
// Ramp rows it may override through `export const RAMPS`: see common.js RAMP_OWNER.
//
// Contract (SPEC.md 2.8, docs/sc2/integration.md): export createLayer(ctx); every method but update is
// optional. The hub calls each method inside try/catch; the first throw switches the layer off for the
// session (it calls disable(), and the legacy pieces come back). Imports: './common.js' and
// './timeline.js' only — prefer ctx.TL to a static timeline import (the hub falls back to a frozen copy
// when timeline.js is broken; a static import would take this layer down with it).
// Rules: no Math.random, no wall clock, no GPU resource after createLayer(), nothing sized by ev.scale.
// ============================================================================

export const RAMPS = {};   // { [RAMP.X]: [[T, r, g, b (0–255), brightness], ...] } — own rows only

export function createLayer(ctx) {
    return {
        replaces: [],              // PIECE values, e.g. ['see SPEC.md 2.8']
        impact(ev) {},             // ImpactEvent: record it; precompute per-particle constants
        release(ev) {},            // ReleaseEvent (ev.impact = the exact planned hit { x, z, t0 })
        spawn(ev) {},              // SpawnEvent
        step(simTime) {},          // end of every 60 Hz tick (sim-time samples only)
        update(t, frame) {},       // every frame: put() sprites from closed forms of (t, ev.t0)
        warmUp() {},               // put one sprite in each batch you use; show one of each of your meshes
        clear() {},                // after warm-up and on reset: forget live events
        setQuality(q) {},          // 'HIGH' | 'LOW' (ctx.quality and ctx.lod are already updated)
        disable() {},              // undo every change made to entities (visible, scale, ...)
        stats() { return {}; },
    };
}
