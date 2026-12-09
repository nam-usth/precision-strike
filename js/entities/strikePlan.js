// strikePlan.js — the Precision Strike ability as pure numbers (ABILITY_SPEC 1.1, 3.2-3.4).
// ============================================================================
// Pure: no imports, no three.js, no random numbers, no clock (I-12). Loads in node.
//
// Conventions (ABILITY_SPEC, top):
// - t = 0 is the click; "tick n" is the n-th fixed 60 Hz tick after it.
// - Camera frame at the click yaw θ: right(θ) = (cos θ, −sin θ), toward(θ) = (sin θ, cos θ) (toward the
//   viewer), north(θ) = −toward(θ). An offset (ox, oz) means ox·right + oz·toward.
// - Strike k (0-based here): aim A_k, warp-in tick W_k, release R_k, impact I_k, warp-out O_k.
// - Lane frame of strike k: unit heading ĥ_k = cos(h_k)·north + sin(h_k)·right; s = signed distance along ĥ_k
//   from A_k; left(ĥ) = (ĥ.z, −ĥ.x).
//
// The flight and the fall are scripted closed forms, so every impact lands on a whole tick (I_k = R_k + 24) and
// exactly on its aim:
//   fighter  F_k(n) = A_k + ĥ_k·(SPEED·(n − I_k) + PAST_AIM) + left·LANE_SIDE_k + (0, ALTITUDE, 0)
//   bomb     s(τ) = BOMB_S0 + SPEED·τ − ½·BOMB_AH·τ²                                  (τ = n − R_k, 0..24)
//            y(τ) = BOMB_Y0 − BOMB_VY0·τ − ½·BOMB_G·τ²,  evaluated as (24 − τ)·(a + b·τ) with a = BOMB_Y0/24,
//                   b = (a − BOMB_VY0)/24 (the same polynomial; the factor makes y(24) exactly 0)
//            B_k(τ) = A_k + ĥ_k·s(τ) + left·LANE_SIDE_k·(1 − τ/24) + (0, y(τ), 0)
// B_k(0) is the fighter's pylon at the release and B_k(24) = A_k (both evaluate exactly in doubles).
// The derived constants are computed below from their formulas, never typed as decimals: a rounded BOMB_AH or
// BOMB_G misses the aim by about 1e-5 u (ABILITY_SPEC 3.2).
//
// Judged round 1 (2026-12-01) refitted the lanes to the reference GIF's screen tracks with the harness camera:
// ALTITUDE 37.5 → 64 (the fighter flies above its own column's top at the impact, as in the GIF; the bomb
// shrinks x1.3 on screen during its fall, the GIF's x1.5), HEADINGS_DEG [23, 42, 39, 41, 27] → [25, 25, 28, 26.5, 25]
// (parallel lanes that leave across the top edge), LANE_SIDE 0 → per lane [1, 9, 6, 10, 3], and the bomb now
// leaves the pylon with a downward speed BOMB_VY0 so it drops clear of the fighter early, as in the GIF.
// ============================================================================

export const TICK_HZ = 60;
// aim offsets around the click, camera frame (x right, z toward the viewer), u
export const AIM_OFFSETS = Object.freeze([[-35.8, -4.4], [-13.8, 34.6], [13.2, -4.4], [27.2, 33.6], [9.2, -59.4]].map(Object.freeze));
export const CADENCE_TICKS = Object.freeze([0, 48, 91, 122, 190]);   // impacts after the first (0/800/1517/2033/3167 ms)
export const HEADINGS_DEG = Object.freeze([25, 25, 28, 26.5, 25]);    // lane headings, degrees east of screen-north
export const FIRST_IMPACT_TICKS = 90;   // click to impact 1 (1500 ms)
export const ALTITUDE = 64;             // u, level flight
export const SPEED = 3;                 // u/tick (180 u/s), constant
export const FALL_TICKS = 24;           // release to impact (400 ms)
export const WARP_IN_TICKS = 48;        // warp-in before the impact (800 ms)
export const WARP_OUT_TICKS = 24;       // warp-out after the impact (400 ms)
export const LANE_TICKS = 100;          // fighter track length from its warp-in (300 u)
export const PYLON = Object.freeze([0, -2.2, 1.5]);   // u in the fighter frame (x right wing, y up, z nose)
export const BOMB_VY0 = 2.4;            // u/tick: downward speed the bomb leaves the pylon with (ejected clear)

// fighter centre before A_k at the release: 0.8 of its travel during the fall (the GIF's fall covers 0.75-0.8)
export const RELEASE_LEAD = SPEED * FALL_TICKS * 4 / 5;                              // 57.6
export const PAST_AIM = SPEED * FALL_TICKS - RELEASE_LEAD;                            // 14.4, past A_k at the impact
export const BOMB_S0 = -RELEASE_LEAD + PYLON[2];                                       // −56.1, bomb start along the lane
export const BOMB_Y0 = ALTITUDE + PYLON[1];                                            // 61.8, bomb start height
export const BOMB_AH = 2 * (SPEED * FALL_TICKS + BOMB_S0) / (FALL_TICKS * FALL_TICKS); // 0.0552083 u/tick², horizontal deceleration
export const BOMB_G = 2 * (BOMB_Y0 - BOMB_VY0 * FALL_TICKS) / (FALL_TICKS * FALL_TICKS); // 0.0145833 u/tick², vertical acceleration
// (vertical speed 2.4 → 2.75 u/tick over the fall: the bomb drops away from the fighter at once and still
// reaches its ring centre in the last frames before the fire, 10.3 B2)

// u, per lane: fighter lane offset to the left of the aim (the A8 knob; the bomb's lateral offset closes linearly
// over the fall). Per lane because the GIF's F1 flies over its aim while F2 and F4 pass well left of theirs.
export const LANE_SIDE = Object.freeze([1, 9, 6, 10, 3]);
export const RETICLE_RADIUS = 24;   // u
export const AIM_LIMIT = 470;       // u: every aim within ±470 (24 u ring + 6 u margin inside the ±500 ground)

const DEG = Math.PI / 180;
const EPS = 1e-6;   // LaneMover: a step that ends within this of a vertex reaches it

// Camera-frame ground vectors {x, z} at yaw `yaw` (rad).
export function laneFrame(yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return { right: { x: c, z: -s }, toward: { x: s, z: c }, north: { x: -s, z: -c } };
}

function requireFinite(center, yaw) {
    if (!center || !Number.isFinite(center.x) || !Number.isFinite(center.z) || !Number.isFinite(yaw))
        throw new Error(`strikePlan: non-finite centre or yaw (${center && center.x}, ${center && center.z}, ${yaw})`);
}

// Shifts the click P by the smallest amount that puts every aim inside ±AIM_LIMIT (per axis; the feasible set of
// P is a box, so clamping each axis is the smallest move). Returns a new {x, z}; the same numbers when P fits.
// zone { x0, x1, z0, z1 } (optional): the aims stay ZONE_MARGIN inside it instead of within ±AIM_LIMIT.
// offsets (optional): the five camera-frame aim offsets to use instead of AIM_OFFSETS.
export const ZONE_MARGIN = 6;
export function clampCenter(center, yaw, offsets = AIM_OFFSETS, zone = null) {
    requireFinite(center, yaw);
    const f = laneFrame(yaw);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [ox, oz] of offsets) {
        const x = ox * f.right.x + oz * f.toward.x, z = ox * f.right.z + oz * f.toward.z;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const lo = zone ? { x: zone.x0 + ZONE_MARGIN, z: zone.z0 + ZONE_MARGIN } : { x: -AIM_LIMIT, z: -AIM_LIMIT };
    const hi = zone ? { x: zone.x1 - ZONE_MARGIN, z: zone.z1 - ZONE_MARGIN } : { x: AIM_LIMIT, z: AIM_LIMIT };
    return {
        x: Math.min(Math.max(center.x, lo.x - minX), hi.x - maxX),
        z: Math.min(Math.max(center.z, lo.z - minZ), hi.z - maxZ),
    };
}

// The whole ability at the click (pure). `center` needs only x and z; `yaw` is the camera yaw at the click (rad).
// Ticks are counted from the click (ABILITY_SPEC 1.2). opts: { offsets, zone } as in clampCenter (a strike
// called on a building packs its aims onto it; the campus keeps them inside its zone).
export function planStrike(center, yaw, opts = {}) {
    const offsets = opts.offsets || AIM_OFFSETS;
    const c = clampCenter(center, yaw, offsets, opts.zone || null);
    const f = laneFrame(yaw);
    const plan = [], COUNT = Math.min(offsets.length, AIM_OFFSETS.length);
    for (let k = 0; k < COUNT; k++) {
        const [ox, oz] = offsets[k];
        const h = HEADINGS_DEG[k] * DEG, ch = Math.cos(h), sh = Math.sin(h);
        const dir = { x: ch * f.north.x + sh * f.right.x, z: ch * f.north.z + sh * f.right.z };
        const I = FIRST_IMPACT_TICKS + CADENCE_TICKS[k];
        plan.push({
            index: k,
            aim: { x: c.x + ox * f.right.x + oz * f.toward.x, y: 0, z: c.z + ox * f.right.z + oz * f.toward.z },
            dir,
            headingDeg: HEADINGS_DEG[k],
            azimuth: Math.atan2(dir.z, dir.x),
            spawnTick: I - WARP_IN_TICKS,
            releaseTick: I - FALL_TICKS,
            impactTick: I,
            warpOutTick: I + WARP_OUT_TICKS,
        });
    }
    return { center: c, yaw, count: COUNT, impactTicks: plan.map(p => p.impactTick), plan };
}

// Fighter of `lane` (a plan row) at tick n since the click (fractional n allowed for drawing).
// Meant for W_k ≤ n ≤ W_k + LANE_TICKS; not clamped.
export function fighterAt(lane, n, out = { x: 0, y: 0, z: 0 }) {
    const a = lane.aim, d = lane.dir;
    const s = SPEED * (n - lane.impactTick) + PAST_AIM, side = LANE_SIDE[lane.index];
    out.x = a.x + d.x * s + d.z * side;
    out.y = ALTITUDE;
    out.z = a.z + d.z * s - d.x * side;
    return out;
}

// Bomb of `lane` at tau ticks since its release (0..FALL_TICKS; fractional allowed; not clamped).
// A lane of dropProfiles.js carries its own fall (lane.fall: N + 1 positions, linear between ticks).
export function bombAt(lane, tau, out = { x: 0, y: 0, z: 0 }) {
    if (lane.fall) {
        const T = lane.fall.track, N = lane.fall.N, t = Math.min(Math.max(tau, 0), N), i = Math.min(Math.floor(t), N - 1), f = t - i;
        out.x = T[i * 3] + (T[i * 3 + 3] - T[i * 3]) * f;
        out.y = T[i * 3 + 1] + (T[i * 3 + 4] - T[i * 3 + 1]) * f;
        out.z = T[i * 3 + 2] + (T[i * 3 + 5] - T[i * 3 + 2]) * f;
        return out;
    }
    const a = lane.aim, d = lane.dir;
    const s = BOMB_S0 + SPEED * tau - 0.5 * BOMB_AH * tau * tau;
    const side = LANE_SIDE[lane.index] * (1 - tau / FALL_TICKS);
    const ya = BOMB_Y0 / FALL_TICKS, yb = (ya - BOMB_VY0) / FALL_TICKS;
    out.x = a.x + d.x * s + d.z * side;
    out.y = (FALL_TICKS - tau) * (ya + yb * tau);
    out.z = a.z + d.z * s - d.x * side;
    return out;
}

// Ticks from the release to the impact: FALL_TICKS, or a dropProfiles.js lane's own fall.
export function fallTicksOf(lane) { return lane && lane.fall ? lane.fall.N : FALL_TICKS; }

// The fighter's path for Aircraft and aircraftFx: spawn pose, release vertex, end of the lane. Both segments are
// whole ticks long (72 u and 228 u), so a LaneMover reaches the release vertex on its 24th step and is done
// after LANE_TICKS steps.
export function lanePath(lane) {
    if (lane.path) return lane.path;   // a dropProfiles.js lane
    const W = lane.spawnTick;
    return {
        points: [fighterAt(lane, W), fighterAt(lane, lane.releaseTick), fighterAt(lane, W + LANE_TICKS)],
        speed: SPEED,
        releaseIndex: 1,
        releaseTick: lane.releaseTick - W,   // ticks from the spawn to the release (24)
        releaseVelocity: { x: SPEED * lane.dir.x, y: 0, z: SPEED * lane.dir.z },
        keyPoints: [],
    };
}

// The old PathMover API at a constant speed (no egress acceleration): walks the polyline `speed` u per step.
export class LaneMover {
    constructor(points, speed, releaseIndex) {
        this.points = points;
        this.speed = speed;
        this.releaseIndex = releaseIndex;
        this.segLen = [];
        for (let i = 0; i + 1 < points.length; i++) {
            const a = points[i], b = points[i + 1];
            this.segLen.push(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
        }
        this.seg = 0;
        this.segPos = 0;
        this.released = false;
    }

    get done() { return this.seg >= this.points.length - 1; }

    // Advance one tick. Returns true on the tick the release vertex is reached.
    step() {
        let remaining = this.speed, released = false;
        while (!this.done) {
            const left = this.segLen[this.seg] - this.segPos;
            if (remaining < left - EPS) { this.segPos += remaining; break; }
            remaining = Math.max(0, remaining - left);
            this.seg++;
            this.segPos = 0;
            if (this.seg === this.releaseIndex) released = this.released = true;
        }
        return released;
    }

    // The point `ahead` u further along the path (0: the current position), written into `out` ({x, y, z}).
    // Stops at the end of the path.
    position(out, ahead = 0) {
        const last = this.points.length - 1;
        let seg = this.seg, pos = this.segPos + ahead;
        while (seg < last && pos >= this.segLen[seg]) { pos -= this.segLen[seg]; seg++; }
        if (seg >= last) { const e = this.points[last]; out.x = e.x; out.y = e.y; out.z = e.z; return out; }
        const a = this.points[seg], b = this.points[seg + 1], t = pos / this.segLen[seg];
        out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t; out.z = a.z + (b.z - a.z) * t;
        return out;
    }
}
