// armyRules.js — the enemy army's rules: unit types, deployment over the campus, damage, kills, retreats,
// patrols and reinforcements.
// ============================================================================
// Pure: no THREE, no DOM, no random numbers, no clock. Loads in node. army.js draws what this module decides;
// tools/test_army.mjs checks it.
//
// The army is a group of armed men holding the USTH campus with their cars: squads of three troopers, ordinary
// cars (sedans and SUVs, no military vehicles and no fuel dumps: the owner's calls, 2026-12-08 and 2026-12-09),
// at their real size (a trooper is 1.8 u tall, a sedan 4.6 u long). Every unit has a beat: a hotspot of the campus it patrols around. It walks a leg to a point of its beat picked by hash, along
// a path on the campus walking grid (campusNav.js: around buildings and water; cars keep to the paths where
// they can), waits a few seconds, and walks the next leg. The three troopers of a squad pick their legs together.
// A unit hit and not killed backs away from the impact, then resumes. A dead unit is replaced after its wreck
// or ash has gone: the reinforcement comes out of a gate near its beat (a building door or a campus entrance)
// and walks there.
//
// Frames. Ground plane (x, z), game coordinates. The camera frame at yaw θ has right(θ) = (cos θ, −sin θ) and
// toward(θ) = (sin θ, cos θ) (toward the viewer); toCam / fromCam convert ground offsets between the two.
// Headings are world angles: a unit with heading a faces (cos a, sin a) in (x, z); a model built facing +x is
// drawn with rotation.y = −a.
// Time is in fixed ticks (60 Hz) counted by the caller.
//
// Sizes. TYPES keeps the models' drawn sizes (box, top, r, h, bar: in model units, as army.js poses them);
// `size` is the factor to the real thing. The rules use the real hit radius r·size and height h·size; army.js
// scales every unit's drawing by size about its ground point. Speeds (u/s) are real.
//
// Unit (plain data, JSON-safe): slot, index, type, squad (the squad id or null), homeX/Z (its beat's centre),
// beat (u), x, z, prevX/Z, postX/Z (where it stands when idle), heading, slotHeading, hp, maxHp, alive,
// state 'idle' | 'march' | 'retreat' | 'dead' | 'queued', path [[x, z], ...] | null, pathI, wait (ticks),
// leg (legs planned), stageX/Z (where the current leg started), retreat { dx, dz, left } | null, retreatEnd,
// lastHit, death { tick, x, z, yaw, how, d, rx, rz }, startTick, spawnTick.
// ============================================================================

import { hash } from '../vfx/common.js';

const TICK_HZ = 60;

// ---- damage (5.1) ------------------------------------------------------------------------------------------
export const R_FULL = 20;          // u: full damage while the footprint edge is within this of the impact
export const R_ZERO = 26;          // u: no damage from here on (linear falloff in between)
export const DAMAGE = 175;         // per bomb
export const HIDE_MS = 1300;       // a unit inside a fresh ball is not drawn (engulf rule, 4.5)
export const ENGULF_BASE = 18;     // engulf radius = ENGULF_BASE + r/2

// ---- behaviour ---------------------------------------------------------------------------------------------
export const MIN_GAP = 0.3;        // u: a retreat stops before hit discs come closer than this
export const ASH_SHOW_MS = 1300;   // ash remnant shown from here (4.5) ...
export const ASH_HOLD_MS = 3300;   // ... held to here, then sinks ...
export const ASH_SINK_MS = 1000;   // ... over this long: gone (and the slot empty) at +4.3 s
export const ASH_TINT = Object.freeze([0.6, 0.5, 0.45]);   // colour multiplier of ash and charred wrecks
export const REFILL_DELAY_TICKS = 120;   // 2 s from an empty slot to its scheduling
export const WAVE_GAP_TICKS = 18;        // 0.3 s between the starts of one wave, in slot order
export const WAIT_TICKS = [90, 420];     // a pause between legs: 1.5–7 s (hash)
export const RETRY_TICKS = 60;           // no path found: try another leg in 1 s
export const PATH_NODES = 12000;         // A* expansion cap per leg
export const VEHICLE_OPEN_COST = 4;      // vehicles: a lawn cell costs four road cells
export const GATE_REACH = 160;           // u: a reinforcement comes in at a gate this close to its beat (else the nearest)

// ---- unit types (4.2) --------------------------------------------------------------------------------------
// box [length along the heading, height, width], top, r (hit radius), h (near-zone height), bar and the death
// poses are in the model's drawn units (army.js); size is the factor to the real unit. retreat speed (u/s, real)
// for time s; march u/s (real; 0: never moves); turn rad/s; beat u (the patrol radius about its hotspot);
// wreck life + sink (s) after a flank death; tiltDeg = how far a near miss leans it (drawing).
export const TYPES = Object.freeze({
    trooper: Object.freeze({
        key: 'trooper', label: 'TROOPER', role: 'light infantry', scale: 1.4, size: 0.11,
        box: Object.freeze([10.2, 16.5, 6.9]), top: 16.5, r: 4.5, h: 16.5, hp: 80, score: 10,
        retreat: Object.freeze({ speed: 4.5, time: 1.5, reverse: false }), march: 2.4, turn: 8, beat: 55,
        bar: Object.freeze({ w: 8.4, h: 1.1, y: 15.5 }), wreck: Object.freeze({ life: 6, sink: 1.0 }), tiltDeg: 30,
    }),
    // the cars are modelled at 4 model units to the metre (size 0.25): a sedan 4.6 × 1.8 × 1.45 m, an SUV
    // 4.8 × 1.9 × 1.9 m. A sedan burns from one bomb; an SUV takes one and backs away.
    car: Object.freeze({
        key: 'car', label: 'CAR', role: 'car', scale: 1, size: 0.25,
        box: Object.freeze([18.4, 5.8, 7.2]), top: 5.8, r: 6.5, h: 5.8, hp: 140, score: 20,
        retreat: Object.freeze({ speed: 8, time: 1.5, reverse: false }), march: 8, turn: 2.2, beat: 120,
        bar: Object.freeze({ w: 10, h: 1.3, y: 9 }), wreck: Object.freeze({ life: 9, sink: 1.5 }), tiltDeg: 12,
    }),
    suv: Object.freeze({
        key: 'suv', label: 'SUV', role: 'car', scale: 1, size: 0.25,
        box: Object.freeze([19.2, 7.6, 7.6]), top: 7.6, r: 7, h: 7.4, hp: 260, score: 35,
        retreat: Object.freeze({ speed: 4, time: 2.5, reverse: true }), march: 7, turn: 1.8, beat: 120,
        bar: Object.freeze({ w: 11, h: 1.4, y: 10.5 }), wreck: Object.freeze({ life: 10, sink: 1.5 }), tiltDeg: 8,
    }),
});
export const TYPE_KEYS = Object.freeze(['trooper', 'car', 'suv']);
export const radius = T => T.r * T.size;   // the real hit radius (u)
export const height = T => T.h * T.size;   // the real height used by the near zone (u)
export const topOf = T => T.top * T.size;  // the real top (u)

// ---- deployment ----------------------------------------------------------------------------------------------
// Slots in order (= refill order): each names a type, a squad of three or a single unit, and the hotspot it
// patrols (an index into the hotspots the caller gives: hotspot 0 is the default view's centre, so a third of
// the army is in sight when the game starts).
export const SLOTS = Object.freeze([
    { id: 'S1', type: 'suv', hotspot: 0 }, { id: 'S2', type: 'suv', hotspot: 1 }, { id: 'S3', type: 'suv', hotspot: 2 },
    { id: 'C1', type: 'car', hotspot: 0 }, { id: 'C2', type: 'car', hotspot: 1 }, { id: 'C3', type: 'car', hotspot: 2 },
    { id: 'C4', type: 'car', hotspot: 4 },
    { id: 'Q1', type: 'trooper', squad: true, hotspot: 0 }, { id: 'Q2', type: 'trooper', squad: true, hotspot: 0 },
    { id: 'Q3', type: 'trooper', squad: true, hotspot: 0 }, { id: 'Q4', type: 'trooper', squad: true, hotspot: 1 },
    { id: 'Q5', type: 'trooper', squad: true, hotspot: 1 }, { id: 'Q6', type: 'trooper', squad: true, hotspot: 2 },
    { id: 'Q7', type: 'trooper', squad: true, hotspot: 2 }, { id: 'Q8', type: 'trooper', squad: true, hotspot: 3 },
    { id: 'Q9', type: 'trooper', squad: true, hotspot: 4 }, { id: 'Q10', type: 'trooper', squad: true, hotspot: 5 },
].map(Object.freeze));
export const SQUAD_SIZE = 3;
export const SQUAD_SPREAD = 2.2;   // u: a squad member's offset from the squad's point (hash direction)
export const UNIT_COUNT = SLOTS.reduce((n, s) => n + (s.squad ? SQUAD_SIZE : 1), 0);   // 40
const SPAWN_R = 40;                // u: units start within this of their hotspot

// ---- frames ------------------------------------------------------------------------------------------------
// World ground offset (dx, dz) → camera frame at `yaw` ({x: along right, z: along toward}).
export function toCam(dx, dz, yaw, out = { x: 0, z: 0 }) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    out.x = dx * c - dz * s;
    out.z = dx * s + dz * c;
    return out;
}

// Camera-frame offset (ox, oz) at `yaw` → world ground offset: ox·right(yaw) + oz·toward(yaw).
export function fromCam(ox, oz, yaw, out = { x: 0, z: 0 }) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    out.x = ox * c + oz * s;
    out.z = -ox * s + oz * c;
    return out;
}

const typeOf = t => (typeof t === 'string' ? TYPES[t] : t);

// ---- damage and zones (5.1, 5.2) ---------------------------------------------------------------------------
// Falloff k of the footprint-edge distance de: 1 up to R_FULL, 0 from R_ZERO, linear in between.
export function falloff(de) {
    return de <= R_FULL ? 1 : de >= R_ZERO ? 0 : (R_ZERO - de) / (R_ZERO - R_FULL);
}

// Damage of one bomb to a unit of `type` (key or TYPES entry) whose centre is d u from the impact.
export function damageAt(type, d) {
    const T = typeOf(type);
    return falloff(Math.max(0, d - radius(T))) * DAMAGE;
}

// Centre distance inside which a fresh ball hides the unit (4.5).
export function engulfRadius(type) {
    return ENGULF_BASE + 0.5 * radius(typeOf(type));
}

// Is a unit at (rx, rz) from an impact (camera frame of the yaw that impact is judged in) in front of the ball
// on screen?
export function inNearZone(type, rx, rz) {
    const T = typeOf(type), r = radius(T);
    return rz > 0.5 && Math.abs(rx) < ENGULF_BASE + r && rz < 21 + r + 0.675 * height(T);
}

// ---- units ---------------------------------------------------------------------------------------------------
export function makeUnit(slot, index, type, x, z, heading, squad, homeX, homeZ) {
    const T = TYPES[type];
    if (!T) throw new Error(`armyRules: unknown unit type ${type}`);
    return {
        slot, index, type, squad, homeX, homeZ, beat: T.beat,
        x, z, prevX: x, prevZ: z, postX: x, postZ: z,
        heading, slotHeading: heading,
        hp: T.hp, maxHp: T.hp, alive: true, state: 'idle',
        path: null, pathI: 0, wait: 0, leg: 0, stageX: x, stageZ: z,
        retreat: null, retreatEnd: null, lastHit: null, death: null,
        startTick: -1, spawnTick: 0,
    };
}

// The army over the campus: `nav` the walking grid (campusNav.NavGrid or the same interface), `hotspots`
// [{ x, z }] (at least 6; hotspot 0 is the default view's centre). Units in slot order; each starts on a
// walkable cell (vehicles on a road if there is one) near its hotspot, facing a hashed direction, with a
// hashed first wait so the army does not move in step.
export function deploy(nav, hotspots) {
    if (!hotspots || hotspots.length < 6) throw new Error('armyRules.deploy: needs 6 hotspots');
    const units = [];
    SLOTS.forEach((s, si) => {
        const T = TYPES[s.type], hs = hotspots[s.hotspot], vehicle = !s.squad && T.march > 0;
        const p = (vehicle && nav.pickNear(hs.x, hs.z, SPAWN_R, hash(si, 1), hash(si, 2), true))
               || nav.pickNear(hs.x, hs.z, SPAWN_R, hash(si, 1), hash(si, 2), false)
               || { x: hs.x, z: hs.z };
        const heading = hash(si, 3) * Math.PI * 2;
        const add = (id, x, z, squad) => {
            const u = makeUnit(id, units.length, s.type, x, z, heading, squad, hs.x, hs.z);
            u.wait = WAIT_TICKS[0] + Math.floor(hash(si, 4) * (WAIT_TICKS[1] - WAIT_TICKS[0]));
            units.push(u);
        };
        if (!s.squad) { add(s.id, p.x, p.z, null); return; }
        for (let m = 0; m < SQUAD_SIZE; m++) {
            const a = (m / SQUAD_SIZE + hash(si, 5)) * Math.PI * 2;
            let x = p.x + Math.cos(a) * SQUAD_SPREAD, z = p.z + Math.sin(a) * SQUAD_SPREAD;
            if (!nav.walkable(x, z)) { x = p.x; z = p.z; }
            add(s.id + 'abc'[m], x, z, s.id);
        }
    });
    return units;
}

// ---- impacts (5.1, 4.5) ------------------------------------------------------------------------------------
// One bomb at (x, z), judged in the camera frame of `yaw` (the camera yaw at the impact), in tick `tick`.
// Every living unit, in array order, takes damageAt(type, d) once. A unit brought to hp ≤ 0 dies (hp = 0) and
// records how: inside its engulf radius 'engulfed', else in the impact's camera-near zone 'vaporised', else
// 'flank'. A survivor that took damage starts backing away from the impact (a new hit replaces a running
// retreat or march). Returns { kills, hits }: kills = units killed, hits = units hurt that survived.
// rule (optional, the nuke's: nukeRules.js): { damage(T, d) -> number, how(T, d) -> 'engulfed' | 'flank' | ... | null }
// in place of the bomb's damageAt and death zones.
export function applyImpact(units, x, z, yaw, tick = 0, rule = null) {
    const kills = [], hits = [];
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const u of units) {
        if (!u.alive) continue;
        const T = TYPES[u.type];
        const dx = u.x - x, dz = u.z - z, d = Math.hypot(dx, dz);
        const damage = rule ? rule.damage(T, d) : damageAt(T, d);
        if (!(damage > 0)) continue;
        u.hp -= damage;
        u.lastHit = { tick, x, z, yaw, d, damage };
        if (u.hp <= 0) {
            const rx = dx * c - dz * s, rz = dx * s + dz * c;
            const how = (rule && rule.how(T, d)) || (d < engulfRadius(T) ? 'engulfed' : inNearZone(T, rx, rz) ? 'vaporised' : 'flank');
            u.hp = 0;
            u.alive = false;
            u.state = 'dead';
            u.retreat = null;
            u.death = { tick, x, z, yaw, how, d, rx, rz };
            kills.push(u);
            continue;
        }
        if (T.retreat.time > 0) {
            // away from the impact; straight back along its own heading if it stands on the impact point
            const ux = d > 1e-9 ? dx / d : -Math.cos(u.heading), uz = d > 1e-9 ? dz / d : -Math.sin(u.heading);
            u.retreat = { dx: ux, dz: uz, left: Math.round(T.retreat.time * TICK_HZ) };
            u.state = 'retreat';
        }
        hits.push(u);
    }
    return { kills, hits };
}

// ---- per-tick movement ----------------------------------------------------------------------------------------
function endRetreat(u, why) {
    u.retreat = null;
    u.retreatEnd = why;
    u.state = 'idle';
    u.postX = u.x;
    u.postZ = u.z;
    u.path = null;
    u.wait = RETRY_TICKS;
}

const _a = { x: 0, z: 0 }, _b = { x: 0, z: 0 };

// The retreat step of one unit with the stop rules: ground it cannot walk on (a building, water, the edge of
// the zone), a hit disc within MIN_GAP of another living unit's, or entering (not already being in) the
// camera-near zone of a live aim, taken in that aim's own yaw.
function stepRetreat(u, units, liveAims, nav) {
    const T = TYPES[u.type], R = u.retreat, v = T.retreat.speed / TICK_HZ, r = radius(T);
    const nx = u.x + R.dx * v, nz = u.z + R.dz * v;
    let why = null;
    if (!nav.walkable(nx, nz)) why = 'edge';
    if (!why) {
        for (const o of units) {
            if (o === u || !o.alive) continue;
            if (Math.hypot(nx - o.x, nz - o.z) - r - radius(TYPES[o.type]) < MIN_GAP
                && Math.hypot(nx - o.x, nz - o.z) < Math.hypot(u.x - o.x, u.z - o.z)) { why = 'unit'; break; }
        }
    }
    if (!why && liveAims) {
        for (const a of liveAims) {
            toCam(nx - a.x, nz - a.z, a.yaw, _a);
            if (!inNearZone(T, _a.x, _a.z)) continue;
            toCam(u.x - a.x, u.z - a.z, a.yaw, _b);
            if (!inNearZone(T, _b.x, _b.z)) { why = 'zone'; break; }
        }
    }
    if (why) { endRetreat(u, why); return; }
    u.x = nx;
    u.z = nz;
    if (--R.left <= 0) endRetreat(u, 'done');
}

// The next leg of a unit's patrol: a point of its beat (the squad's, for a trooper, so the three walk
// together) picked by hash of the leg number, and a path to it. No path: wait and try another leg.
function planLeg(u, nav) {
    const T = TYPES[u.type], vehicle = T.march > 0 && u.squad === null;
    const seed = u.squad ? squadSeed(u.squad) : 1000 + u.index;
    const goal = nav.pickNear(u.homeX, u.homeZ, u.beat, hash(seed, 2 * u.leg + 11), hash(seed, 2 * u.leg + 12), vehicle)
              || nav.pickNear(u.homeX, u.homeZ, u.beat, hash(seed, 2 * u.leg + 11), hash(seed, 2 * u.leg + 12), false);
    u.leg++;
    if (!goal) { u.wait = RETRY_TICKS; return; }
    let gx = goal.x, gz = goal.z;
    if (u.squad) {   // a member's own spot beside the squad's point
        const a = (u.index % SQUAD_SIZE / SQUAD_SIZE + hash(seed, 5)) * Math.PI * 2;
        const x = gx + Math.cos(a) * SQUAD_SPREAD, z = gz + Math.sin(a) * SQUAD_SPREAD;
        if (nav.walkable(x, z)) { gx = x; gz = z; }
    }
    if (nav.connected && !nav.connected(u.x, u.z, gx, gz)) { u.wait = RETRY_TICKS; return; }   // (no A* into a pocket)
    const path = (vehicle && nav.findPath(u.x, u.z, gx, gz, VEHICLE_OPEN_COST, PATH_NODES))
              || nav.findPath(u.x, u.z, gx, gz, 1, PATH_NODES);
    if (!path || path.length < 2) { u.wait = RETRY_TICKS; return; }
    u.path = path;
    u.pathI = 1;
    u.stageX = u.x;
    u.stageZ = u.z;
    u.state = 'march';
}

const squadSeed = id => 7000 + Number(String(id).replace(/\D/g, '') || 0);

// Walk along the path at the type's speed, turning at most `turn` rad/s toward where it goes (a vehicle swings
// round, a trooper simply faces its way). At the end: idle for a hashed wait (the same for a squad).
function stepMarch(u) {
    const T = TYPES[u.type];
    let left = T.march / TICK_HZ;
    while (left > 1e-9 && u.pathI < u.path.length) {
        const [tx, tz] = u.path[u.pathI], dx = tx - u.x, dz = tz - u.z, L = Math.hypot(dx, dz);
        if (L > 1e-6) {
            const want = Math.atan2(dz, dx);
            let d = want - u.heading;
            d -= Math.PI * 2 * Math.round(d / (Math.PI * 2));
            const turn = T.turn / TICK_HZ;
            u.heading += Math.max(-turn, Math.min(turn, d));
            if (Math.abs(d) > 1.2 && u.squad === null) { left = 0; break; }   // a vehicle turns on the spot first
        }
        if (L <= left) { u.x = tx; u.z = tz; left -= L; u.pathI++; }
        else { u.x += dx / L * left; u.z += dz / L * left; left = 0; }
    }
    if (u.pathI >= u.path.length) {
        u.path = null;
        u.state = 'idle';
        u.postX = u.x;
        u.postZ = u.z;
        const seed = u.squad ? squadSeed(u.squad) : 1000 + u.index;
        u.wait = WAIT_TICKS[0] + Math.floor(hash(seed, 3 * u.leg + 7) * (WAIT_TICKS[1] - WAIT_TICKS[0]));
    }
}

// Bring a dead or queued unit back with full health at (x, z).
function respawn(u, x, z, tick, state, heading) {
    u.x = u.prevX = u.postX = x;
    u.z = u.prevZ = u.postZ = z;
    u.hp = u.maxHp;
    u.alive = true;
    u.state = state;
    u.heading = heading;
    u.retreat = null;
    u.retreatEnd = null;
    u.lastHit = null;
    u.death = null;
    u.startTick = -1;
    u.spawnTick = tick;
    u.path = null;
    u.wait = 0;
}

// One tick of the army's movement, in array order: retreats with their stop rules, patrol legs, queued
// reinforcements that start this tick (they walk in from their gate).
// liveAims = [{ x, z, yaw }] of every reticle whose bomb has not landed, each with its own ability's yaw.
export function stepUnits(units, liveAims, tick, nav) {
    for (const u of units) { u.prevX = u.x; u.prevZ = u.z; }
    for (const u of units) {
        if (u.alive) {
            if (u.state === 'retreat') stepRetreat(u, units, liveAims, nav);
            else if (u.state === 'march') stepMarch(u);
            else if (u.state === 'idle' && TYPES[u.type].march > 0 && --u.wait <= 0) planLeg(u, nav);
        } else if (u.state === 'queued') {
            if (tick >= u.startTick) {
                respawn(u, u.stageX, u.stageZ, tick, 'idle', Math.atan2(u.homeZ - u.stageZ, u.homeX - u.stageX));
                planLeg(u, nav);
            }
        }
    }
}

// ---- reinforcements ------------------------------------------------------------------------------------------
// Ticks from a death to the slot being empty: the ash remnant of a fire death is gone at +4.3 s, a flank wreck
// after its wreck life + sink.
export function emptyTicks(unit) {
    const T = TYPES[unit.type];
    const how = unit.death ? unit.death.how : 'engulfed';
    const ms = how === 'flank' ? (T.wreck.life + T.wreck.sink) * 1000 : ASH_HOLD_MS + ASH_SINK_MS;
    return Math.round(ms * TICK_HZ / 1000);
}

const NONE = Object.freeze([]);
const isReady = (u, tick) => !u.alive && u.state === 'dead' && u.death !== null
    && tick >= u.death.tick + emptyTicks(u) + REFILL_DELAY_TICKS;

// The gate a reinforcement of unit u comes in at in wave `wave`: one of the gates within GATE_REACH of its
// beat's centre, picked by hash(index, wave) (a squad: by its squad); none that close: the nearest gate.
export function gateFor(u, gates, wave) {
    const near = gates.filter(g => Math.hypot(g.x - u.homeX, g.z - u.homeZ) <= GATE_REACH);
    const key = u.squad ? squadSeed(u.squad) : u.index;   // a squad comes out of one door
    if (near.length) return near[Math.floor(hash(key, wave) * near.length) % near.length];
    let best = gates[0];
    for (const g of gates) if (Math.hypot(g.x - u.homeX, g.z - u.homeZ) < Math.hypot(best.x - u.homeX, best.z - u.homeZ)) best = g;
    return best;
}

// The wave rule, pure. A dead slot is ready REFILL_DELAY_TICKS after it became empty; every ready slot is
// scheduled in this tick, and those form wave number `wave`: nobody comes out of a gate within GATE_CLEAR u of a
// live reticle (2026-12-26: one bomb in the air anywhere held every gate shut, so under steady fire the enemy never
// came back); with every gate closed the wave waits. They start
// WAVE_GAP_TICKS apart in slot order, each at its gateFor gate (gates [{ x, z }]: walkable points, the
// building doors and campus entrances). Returns [{ index, slot, startTick, x, z }], or a shared frozen empty
// array (called every tick: no allocation then); queueRefill applies them, and the caller counts waves.
const GATE_CLEAR = 40;
export function refillSchedule(units, tick, liveAims, wave, gates) {
    if (!units.some(u => isReady(u, tick))) return NONE;
    const open = liveAims && liveAims.length
        ? gates.filter(g => !liveAims.some(a => Math.hypot(g.x - a.x, g.z - a.z) < GATE_CLEAR)) : gates;
    if (!open.length) return NONE;
    const ready = units.filter(u => isReady(u, tick));
    ready.sort((a, b) => a.index - b.index);
    return ready.map((u, i) => {
        const g = gateFor(u, open, wave);
        return { index: u.index, slot: u.slot, startTick: tick + i * WAVE_GAP_TICKS, x: g.x, z: g.z };
    });
}

// Marks the units of a wave as queued (not alive, not drawn) until their start tick.
export function queueRefill(units, entries) {
    for (const e of entries) {
        const u = units.find(v => v.index === e.index);
        if (!u || u.alive || u.state !== 'dead') continue;
        u.state = 'queued';
        u.startTick = e.startTick;
        u.stageX = e.x;
        u.stageZ = e.z;
    }
}
