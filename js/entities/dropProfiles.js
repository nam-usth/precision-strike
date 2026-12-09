// dropProfiles.js — the attack profiles of the old game (Level, Dive-Level, Dive-Glide, Toss) for one fighter.
// ============================================================================
// Pure: no three.js, no random numbers, no clock. Loads in node (tools/test_drops.mjs).
//
// The owner asked for the old bombing settings back (2026-12-03). The SC2 lane (strikePlan.js) stays the default
// technique 'sc2'; the four old ones are rebuilt here from the old flightPaths.js / ballistics.js, inside the
// single-strike ability:
//
//   level       100 u, 2.5 u/tick   level release
//   dive-level  150 → 50 u, 3.0     descent, a short level run, level release
//   dive-glide  180 → 60 u, 3.0     release in a straight dive at θ
//   toss         50 u, 3.5          low approach, pull-up, release climbing at θ
//
// The fighter flies the attack axis of lane 0 of planStrike (the camera-frame heading, so it crosses the screen
// as the SC2 fighter does), straight through: lead-in, the technique's profile, a climb out. The path is a chain
// of cubic Hermite curves (continuous heading), sampled every 4 u; its start is moved back so the fighter reaches
// the release vertex exactly on a tick.
//
// The bomb leaves with the fighter's velocity and flies the old ballistics (js/physics/ballistics.js: gravity,
// linear + quadratic drag), released releaseRange() before the aim, so it lands on the aim. Its landing falls
// inside a tick; the fall is then fixed to the nearest whole tick N and the small miss (under one tick of
// travel) is closed by a correction that grows as (τ/N)², so the bomb lands exactly on the aim in tick R + N.
// lane.fall.track holds the N + 1 positions; strikePlan.bombAt() reads it.
// ============================================================================
import { releaseRange, stepBody } from '../physics/ballistics.js';

export const TECHNIQUES = ['sc2', 'level', 'dive-level', 'dive-glide', 'toss'];
export const TECHNIQUE_INFO = Object.freeze({
    'sc2':        { label: 'SC2 strike', color: '#00ccff' },
    'level':      { label: 'Level',      color: '#00aaff', speed: 2.5, height: 100 },
    'dive-level': { label: 'Dive-Level', color: '#ff5500', speed: 3.0, height: 150 },
    'dive-glide': { label: 'Dive-Glide', color: '#ff9900', speed: 3.0, height: 180 },
    'toss':       { label: 'Toss',       color: '#00cc66', speed: 3.5, height: 50 },
});
export const ANGLE_MIN = 15, ANGLE_MAX = 60, ANGLE_DEFAULT = 30;

const SAMPLE = 4;          // u between polyline vertices on a curve
const LEAD_IN = 90;        // u of straight flight before the profile starts
const AFTER_IMPACT = 40;   // ticks the fighter flies on after its bomb has landed (then the lane ends)
const OUT_EXTRA = 20;      // the warp-out may wait this many ticks past the impact (aircraftFx)
const DEG = Math.PI / 180;

const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Sample the Hermite curve a → b (nodes { p, t }), appending vertices after a; a straight one is one segment.
function appendCurve(out, a, b) {
    const L = dist3(a.p, b.p);
    const cx = (b.p.x - a.p.x) / L, cy = (b.p.y - a.p.y) / L, cz = (b.p.z - a.p.z) / L;
    const straight = cx * a.t.x + cy * a.t.y + cz * a.t.z > 1 - 1e-9 && cx * b.t.x + cy * b.t.y + cz * b.t.z > 1 - 1e-9;
    const n = straight ? 1 : Math.max(2, Math.ceil(L / SAMPLE));
    for (let i = 1; i < n; i++) {
        const u = i / n, u2 = u * u, u3 = u2 * u;
        const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
        out.push({
            x: h00 * a.p.x + h10 * L * a.t.x + h01 * b.p.x + h11 * L * b.t.x,
            y: h00 * a.p.y + h10 * L * a.t.y + h01 * b.p.y + h11 * L * b.t.y,
            z: h00 * a.p.z + h10 * L * a.t.z + h01 * b.p.z + h11 * L * b.t.z,
        });
    }
    out.push(b.p);   // the node's own object, so it can be found by identity
}

// The profile's nodes along the axis: s = signed distance from the aim along the axis (negative before it).
// Returns { nodes: [{ s, y, pitch (deg) }], release: index into nodes, pitch (deg at the release), egressH }.
export function profileNodes(technique, angleDeg) {
    const { speed } = TECHNIQUE_INFO[technique];
    const th = clamp(angleDeg, ANGLE_MIN, ANGLE_MAX), tanT = Math.tan(th * DEG);
    if (technique === 'toss') {
        const H = 50, PULLUP = 70, CLIMB = 130, CREST = 80;
        const releaseH = H + 0.5 * PULLUP * tanT, off = releaseRange(releaseH, speed, th);
        const climbH = releaseH + CLIMB * tanT, crestX = Math.max(160, 2 * CREST / tanT);
        return { pitch: th, release: 2, egressH: climbH + CREST + 20, nodes: [
            { s: -off - PULLUP - 120, y: H, pitch: 0 }, { s: -off - PULLUP, y: H, pitch: 0 }, { s: -off, y: releaseH, pitch: th },
            { s: -off + CLIMB, y: climbH, pitch: th }, { s: -off + CLIMB + crestX, y: climbH + CREST, pitch: 0 }] };
    }
    if (technique === 'dive-glide') {
        const H0 = 180, RELEASE_H = 60, BOTTOM_H = 28;
        const off = releaseRange(RELEASE_H, speed, -th);
        const run = Math.min(40, 0.5 * (H0 - 15 - RELEASE_H) / tanT), lineH = RELEASE_H + run * tanT, lineS = -off - run;
        const pushOver = clamp(2 * (H0 - lineH) / tanT, 170, 400), pullOut = clamp(2 * (RELEASE_H - BOTTOM_H) / tanT, 95, 240);
        return { pitch: -th, release: 3, egressH: 150, nodes: [
            { s: lineS - pushOver - 60, y: H0, pitch: 0 }, { s: lineS - pushOver, y: H0, pitch: 0 }, { s: lineS, y: lineH, pitch: -th },
            { s: -off, y: RELEASE_H, pitch: -th }, { s: -off + pullOut, y: BOTTOM_H, pitch: 0 }] };
    }
    if (technique === 'dive-level') {
        const H0 = 150, H = 50, RUN_IN = 40, RUN_OUT = 20, DESCENT = 300;
        const off = releaseRange(H, speed, 0);
        return { pitch: 0, release: 3, egressH: 150, nodes: [
            { s: -off - RUN_IN - DESCENT - 60, y: H0, pitch: 0 }, { s: -off - RUN_IN - DESCENT, y: H0, pitch: 0 },
            { s: -off - RUN_IN, y: H, pitch: 0 }, { s: -off, y: H, pitch: 0 }, { s: -off + RUN_OUT, y: H, pitch: 0 }] };
    }
    if (technique === 'level') {
        const H = 100, off = releaseRange(H, speed, 0);
        return { pitch: 0, release: 1, egressH: 130, nodes: [{ s: -off - 120, y: H, pitch: 0 }, { s: -off, y: H, pitch: 0 }, { s: -off + 100, y: H, pitch: 0 }] };
    }
    throw new Error(`dropProfiles: unknown technique ${technique}`);
}

// The bomb's fall from P with velocity V (u/tick) onto `aim` ({x, z}), as N + 1 positions (see the header).
export function solveFall(P, V, aim) {
    const pts = [[P.x, P.y, P.z]], b = { x: P.x, y: P.y, z: P.z, vx: V.x, vy: V.y, vz: V.z };
    let prevY = P.y, n = 0;
    while (b.y > 0 && n < 900) { prevY = b.y; stepBody(b); pts.push([b.x, b.y, b.z]); n++; }
    if (b.y > 0) throw new Error('dropProfiles: the bomb never lands');
    const frac = prevY / (prevY - b.y);   // where inside tick n it crosses the ground
    const N = Math.max(1, Math.round(n - 1 + frac));
    const [ex, ey, ez] = pts[N], dx = aim.x - ex, dy = 0 - ey, dz = aim.z - ez;
    const track = new Float64Array((N + 1) * 3);
    for (let t = 0; t <= N; t++) {
        const k = (t / N) * (t / N), [x, y, z] = pts[t];
        track[t * 3] = x + dx * k; track[t * 3 + 1] = y + dy * k; track[t * 3 + 2] = z + dz * k;
    }
    track[N * 3] = aim.x; track[N * 3 + 1] = 0; track[N * 3 + 2] = aim.z;   // exact
    return { N, track, miss: Math.hypot(dx, dy, dz) };
}

// Turns lane 0 of a planStrike plan into a `technique` lane (not 'sc2'), released at θ = angleDeg where the
// profile uses it. The fighter is created in tick 1 (spawnTick 0). Returns a new lane object: the plan row's
// index, aim, dir, azimuth, plus technique, path (for Aircraft and aircraftFx), fall, and the ticks.
export function profileLane(lane, technique, angleDeg = ANGLE_DEFAULT) {
    const { speed } = TECHNIQUE_INFO[technique];
    const prof = profileNodes(technique, angleDeg);
    const ax = lane.dir.x, az = lane.dir.z, A = lane.aim;
    const tangent = pitch => { const c = Math.cos(pitch * DEG); return { x: ax * c, y: Math.sin(pitch * DEG), z: az * c }; };
    const node = n => ({ p: { x: A.x + ax * n.s, y: n.y, z: A.z + az * n.s }, t: tangent(n.pitch) });
    const nodes = prof.nodes.map(node);
    const first = prof.nodes[0], last = prof.nodes[prof.nodes.length - 1];
    const lead = node({ s: first.s - LEAD_IN, y: first.y, pitch: 0 });
    // the climb out: the profile's last node, then up to egressH over 300 u and straight on (long enough below)
    const climb = node({ s: last.s + 300, y: Math.max(prof.egressH, last.y), pitch: 0 });
    const chain = [lead, ...nodes, climb];
    const points = [lead.p];
    for (let i = 0; i + 1 < chain.length; i++) appendCurve(points, chain[i], chain[i + 1]);
    const releaseP = nodes[prof.release].p, releaseIndex = points.indexOf(releaseP);

    // the start moved back so the release vertex is a whole number of ticks away
    let toRelease = 0;
    for (let i = 0; i < releaseIndex; i++) toRelease += dist3(points[i], points[i + 1]);
    const releaseTick = Math.ceil(toRelease / speed - 1e-9);
    const extra = releaseTick * speed - toRelease;
    points[0] = { x: lead.p.x - ax * extra, y: lead.p.y, z: lead.p.z - az * extra };

    const rv = tangent(prof.pitch);
    const releaseVelocity = { x: rv.x * speed, y: rv.y * speed, z: rv.z * speed };
    const fall = solveFall(releaseP, releaseVelocity, A);

    // fly on long enough: AFTER_IMPACT ticks past the impact, straight along the last tangent
    let after = 0;
    for (let i = releaseIndex; i + 1 < points.length; i++) after += dist3(points[i], points[i + 1]);
    const need = speed * (fall.N + AFTER_IMPACT + OUT_EXTRA + 10);
    if (after < need) {
        const e = points[points.length - 1], more = need - after + 1;
        points.push({ x: e.x + ax * more, y: e.y, z: e.z + az * more });
    }
    const spawnTick = 0, R = spawnTick + releaseTick, I = R + fall.N;
    return {
        index: lane.index, aim: { x: A.x, y: 0, z: A.z }, dir: lane.dir, headingDeg: lane.headingDeg, azimuth: lane.azimuth,
        technique, angleDeg: prof.pitch === 0 ? 0 : Math.abs(prof.pitch),
        spawnTick, releaseTick: R, impactTick: I, warpOutTick: I + 24,
        path: {
            points, speed, releaseIndex, releaseTick, releaseVelocity, keyPoints: [],
            inLead: releaseTick,                                  // aircraftFx: warp in at the spawn (the whole run shows)
            outMax: Math.max(72, fall.N + OUT_EXTRA),             // ... and out after the impact, not before it
            ticks: releaseTick + fall.N + AFTER_IMPACT,           // the lane's length in ticks from the spawn
        },
        fall,
    };
}
