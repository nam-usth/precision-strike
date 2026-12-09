// ballistics.js — the single source of truth for bomb physics.
// ============================================================================
// Model (semi-implicit Euler, fixed 60 Hz tick, 1 world unit ≈ 1 m):
//
//   v.y -= GRAVITY                          gravity
//   p   += v                                advect
//   v   *= max(0, 1 − (k₁ + k₂·|v|))        drag: linear + quadratic
//
// The bomb leaves the aircraft with the aircraft's own velocity; what is
// solved is WHERE to release (releaseRange). Live bombs, that solver and the
// predicted arcs all advance through stepBody(), so a predicted trajectory is
// exactly the one the bomb will fly. Velocities are in units per tick.
// ============================================================================

export const PHYSICS = Object.freeze({
    GRAVITY:      0.08,    // u/tick²
    DRAG_LIN:     0.0008,  // k₁, per tick
    DRAG_QUAD:    0.00025, // k₂, per tick per (u/tick)
    BLAST_RADIUS: 50,      // u
    MAX_DAMAGE:   75,      // damage at the blast centre, linear falloff to 0 at the radius
    TICK_HZ:      60,
});

const MAX_FLIGHT_TICKS = 600;

// Advance a body {x,y,z,vx,vy,vz} by one tick, in place.
export function stepBody(b) {
    b.vy -= PHYSICS.GRAVITY;
    b.x += b.vx; b.y += b.vy; b.z += b.vz;
    const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
    const f  = Math.max(0, 1 - (PHYSICS.DRAG_LIN + PHYSICS.DRAG_QUAD * sp));
    b.vx *= f; b.vy *= f; b.vz *= f;
}

// Fly a body until it crosses y = 0. The crossing is interpolated inside the
// last tick, so the impact point does not jump by one horizontal step.
// Returns { x, z, ticks, frac }: impact point, ticks simulated (the crossing
// happens during tick `ticks`) and the fraction of that tick before impact.
// `onTick(x, y, z)` (optional) is called with the position before every tick.
const _b = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
export function flyToGround(x, y, z, vx, vy, vz, onTick = null, maxTicks = MAX_FLIGHT_TICKS) {
    _b.x = x; _b.y = y; _b.z = z; _b.vx = vx; _b.vy = vy; _b.vz = vz;
    let px = x, py = y, pz = z, n = 0;
    while (n < maxTicks && _b.y > 0) {
        px = _b.x; py = _b.y; pz = _b.z;
        if (onTick) onTick(px, py, pz);
        stepBody(_b);
        n++;
    }
    if (_b.y <= 0 && py > 0) {
        const t = py / (py - _b.y);
        return { x: px + (_b.x - px) * t, z: pz + (_b.z - pz) * t, ticks: n, frac: t, landed: true };
    }
    return { x: _b.x, z: _b.z, ticks: n, frac: 1, landed: _b.y <= 0 };
}

/**
 * Horizontal distance a bomb travels before impact when released from
 * `height` with the aircraft's velocity: `speed` (u/tick) along a heading
 * pitched `pitchUpDeg` above the horizon (negative = diving). A bomber must
 * release this far before the target. Integrates the exact bomb physics.
 */
export function releaseRange(height, speed, pitchUpDeg) {
    const a = pitchUpDeg * Math.PI / 180;
    return flyToGround(0, height, 0, speed * Math.cos(a), speed * Math.sin(a), 0).x;
}

/**
 * Predicted arc as a flat [x,y,z, x,y,z, …] Float32Array that ends exactly on
 * the ground. `maxTicks` bounds the length for very long arcs.
 */
export function trajectoryPoints(pos, vel, maxTicks = 200) {
    const out = [];
    const r = flyToGround(pos.x, pos.y, pos.z, vel.x, vel.y, vel.z,
        (x, y, z) => { out.push(x, y, z); }, maxTicks);
    if (r.landed) out.push(r.x, 0, r.z);
    return new Float32Array(out);
}

/** Time of flight in seconds, including the fraction of the final tick. */
export function flightTime(pos, vel) {
    const r = flyToGround(pos.x, pos.y, pos.z, vel.x, vel.y, vel.z);
    return (r.ticks - 1 + r.frac) / PHYSICS.TICK_HZ;
}
