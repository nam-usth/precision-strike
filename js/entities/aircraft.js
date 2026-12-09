// aircraft.js — one fighter of the strike ability on its straight, level lane (ABILITY_SPEC 3.2-3.4, I-4).
// ============================================================================
// The flight is scripted (strikePlan.js): ALTITUDE (64 u) up, 3 u per tick along the lane heading, from its warp-in
// point to 300 u further on. Simulation and drawing are separate. step() runs at the fixed 60 Hz tick: the
// lane (a LaneMover on lanePath(lane)), the release and the attitude (nose along the lane, wings level, the
// bob when the bomb's weight comes off). render(alpha) draws between the last two ticks.
//
// Tick contract (3.4): the fighter is created in tick W_k + 1 (pose j = 0 at F(W_k)); its j-th step() puts
// it at F(W_k + j). On j = 24 (tick R_k) the mover reaches the release vertex and the fighter calls
// game.releaseBomb(this) after this tick's pose is set, so the bomb starts exactly on the drawn pylon.
// step() returns false on j = 100 (the mover is done) and the game removes the fighter.
//
// Objects: every fighter's Group (model clone, two flame meshes) comes from a pool made once, at the first
// Aircraft (the game's warm-up at init), and is handed back by dispose(); geometry and materials are shared,
// so no mesh, geometry or material is made during play. Taking an entry back resets what other code may
// have changed on it (visible, renderOrder, material, scale). No random numbers, no clock (I-12).
// ============================================================================
import { lanePath, LaneMover, PYLON, TICK_HZ } from './strikePlan.js';
import { CRAFT_SCALE } from '../vfx/timeline.js';

export { PYLON };   // u in the fighter frame (x right wing, y up, z nose); defined in strikePlan.js

const MODEL_SCALE = 10;
const FLAME_COLOR = 0x00aaff;   // the fighters' afterburner and team colour
const H = 1 / TICK_HZ;
const NOSE_LEAD = 8;            // ticks of flight the nose looks ahead (on a straight lane: the lane heading)
const JOLT_OMEGA = 7, JOLT_DAMP = 0.35, JOLT_KICK = 11;   // the bob when the bomb's weight comes off (u/s)
const POOL_SIZE = 24;           // fighters alive at once at the in-flight cap: 6 abilities x 3, + 6 finishing x 1

// Where things sit on the model, in world units about the aircraft's origin (+z = nose)
export const NOZZLES = [[2, 3, -11], [-2, 3, -11]];

// Geometry and materials shared by every fighter (never disposed)
const zAxis = new THREE.Matrix4().makeRotationX(-Math.PI / 2);   // cone axis y → −z: the flame points aft
// One cone per engine in one geometry, base at z = 0, tip at z = −1 (scale.z is its length)
const flameGeo = radius => {
    const parts = NOZZLES.map(([x, y]) => new THREE.ConeGeometry(radius, 1, 10, 1, true).translate(0, 0.5, 0)
        .applyMatrix4(zAxis).translate(x, y, 0).toNonIndexed());
    const pos = new Float32Array(parts.reduce((s, g) => s + g.attributes.position.array.length, 0));
    let o = 0;
    for (const g of parts) { pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
};
const additive = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const SHARED = {
    flameGlow: flameGeo(1.25),
    flameCore: flameGeo(0.65),
    glowMat: additive(FLAME_COLOR, 0.55),
    coreMat: additive(new THREE.Color(FLAME_COLOR).lerp(new THREE.Color(0xffffff), 0.75).multiplyScalar(2.5), 0.95),
};

// ---------------------------------------------------------------- object pool
// Per model template: { free: [entry] (oldest first), made }. An entry is { object, flameGlow, flameCore, state },
// state = every node of the object with its drawn fields as made: [node, visible, renderOrder, material, sx, sy, sz] x n.
const pools = new WeakMap();

function makeEntry(template) {
    const object = new THREE.Group();
    object.scale.setScalar(CRAFT_SCALE);   // model and flames together
    const model = template.clone();
    model.scale.setScalar(MODEL_SCALE);
    model.traverse(o => { if (o.isMesh) o.castShadow = true; });
    // afterburner flames: a soft glow and a white-hot core per engine, one mesh each
    const flameGlow = new THREE.Mesh(SHARED.flameGlow, SHARED.glowMat);
    const flameCore = new THREE.Mesh(SHARED.flameCore, SHARED.coreMat);
    flameGlow.position.z = flameCore.position.z = NOZZLES[0][2];
    flameGlow.frustumCulled = flameCore.frustumCulled = false;
    flameGlow.renderOrder = flameCore.renderOrder = 5;
    object.add(model, flameGlow, flameCore);
    const state = [];
    object.traverse(o => state.push(o, o.visible, o.renderOrder, o.material || null, o.scale.x, o.scale.y, o.scale.z));
    return { object, flameGlow, flameCore, state };
}

function poolOf(template) {
    let pool = pools.get(template);
    if (!pool) {
        pool = { free: [], made: 0 };
        pools.set(template, pool);
        for (; pool.made < POOL_SIZE; pool.made++) pool.free.push(makeEntry(template));
    }
    return pool;
}

function takeEntry(template) {
    const pool = poolOf(template);
    let e = pool.free.shift();
    if (!e) { e = makeEntry(template); pool.made++; }   // beyond the in-flight cap only
    const s = e.state;
    for (let i = 0; i < s.length; i += 7) {
        const o = s[i];
        o.visible = s[i + 1]; o.renderOrder = s[i + 2];
        if (s[i + 3]) o.material = s[i + 3];
        o.scale.set(s[i + 4], s[i + 5], s[i + 6]);
    }
    return e;
}

const _v = new THREE.Vector3(), _a = { x: 0, y: 0, z: 0 }, _b = { x: 0, y: 0, z: 0 };
const _m = new THREE.Matrix4(), _q2 = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0), _zero = new THREE.Vector3(), _axisX = new THREE.Vector3(1, 0, 0);

export class Aircraft {
    // lane: a plan row of planStrike (strikePlan.js); squad: { id, index, count } of its ability (or null)
    constructor(game, lane, squad = null) {
        this.game = game;
        this.lane = lane;
        this.squad = squad || null;
        this.target = { x: lane.aim.x, y: 0, z: lane.aim.z };
        const path = this.path = lanePath(lane);
        this.mover = new LaneMover(path.points, path.speed, path.releaseIndex);
        this.impactTick = lane.impactTick - lane.spawnTick;   // ticks from its spawn to its bomb's impact (48)
        this.released = false;

        this.jolt = 0; this.joltV = 0;   // the release bob (u, u/s)

        // what the last two ticks drew (end-of-tick poses)
        this.pos = new THREE.Vector3(); this.prevPos = new THREE.Vector3();
        this.quat = new THREE.Quaternion(); this.prevQuat = new THREE.Quaternion();
        this.nose = new THREE.Quaternion();   // the nose alone, before the jolt
        this._dir = new THREE.Vector3(0, 0, 1);

        const e = this._entry = takeEntry(game.assets.planes.fighter);
        this.object = e.object;
        this.flameGlow = e.flameGlow;
        this.flameCore = e.flameCore;

        this._attitude();
        this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat);
        this._nozzles = NOZZLES.map(n => new THREE.Vector3(...n).applyQuaternion(this.quat).add(this.pos));
        game.scene.add(this.object);
        this.render(1);
    }

    // One fixed tick. Returns false when the lane is flown (its 100th step).
    step() {
        const m = this.mover;
        const release = m.step() && !this.released;
        if (m.done) return false;

        this.prevPos.copy(this.pos);
        this.prevQuat.copy(this.quat);
        this._attitude();
        if (release) this._release();

        // Exhaust sparks of the old effects (js/core/vfx.js). The strike-VFX hub switches them off while its
        // aircraft layer draws the exhaust; they show only in the fallback without the hub.
        const vfx = this.game.vfx;
        if (vfx) {
            for (let i = 0; i < NOZZLES.length; i++) {
                _v.set(NOZZLES[i][0], NOZZLES[i][1], NOZZLES[i][2]).applyQuaternion(this.quat).add(this.pos);
                vfx.engineExhaust(this._nozzles[i], _v, this._dir, m.speed * TICK_HZ, FLAME_COLOR);
                this._nozzles[i].copy(_v);
            }
        }
        return true;
    }

    // This tick's position and attitude, from the lane: nose along the flight direction, wings level, and the
    // release bob (a damped spring, stepped once per tick).
    _attitude() {
        const m = this.mover;
        m.position(_a);
        m.position(_b, m.speed * NOSE_LEAD);
        const dx = _b.x - _a.x, dy = _b.y - _a.y, dz = _b.z - _a.z, L = Math.hypot(dx, dy, dz);
        if (L > 1e-6) {
            this._dir.set(dx / L, dy / L, dz / L);
            // Matrix4.lookAt builds a camera basis (−z forward): eye − target makes +z the nose
            _m.lookAt(_zero, _v.copy(this._dir).negate(), _up);
            this.nose.setFromRotationMatrix(_m);
        }
        this.joltV += (-JOLT_OMEGA * JOLT_OMEGA * this.jolt - 2 * JOLT_DAMP * JOLT_OMEGA * this.joltV) * H;
        this.jolt += this.joltV * H;

        this.pos.set(_a.x, _a.y + this.jolt, _a.z);
        this.quat.copy(this.nose).multiply(_q2.setFromAxisAngle(_axisX, -this.jolt * 0.03));
    }

    // Draw between the last two ticks (alpha 0..1).
    render(alpha) {
        const o = this.object;
        o.position.lerpVectors(this.prevPos, this.pos, alpha);
        o.quaternion.copy(this.prevQuat).slerp(this.quat, alpha);
        // flames flicker (a closed form of render time); constant thrust: mover.speed / path.speed is 1
        const k = this.mover.speed / this.path.speed;
        const t = (this.game.renderTime || 0) * 37 + 7 * this.lane.index;
        const fl = 1 + 0.12 * Math.sin(t) + 0.08 * Math.sin(t * 2.3);
        this.flameGlow.scale.z = 8 * k * fl;
        this.flameCore.scale.z = 5 * k * fl;
    }

    // At the release vertex, after this tick's pose: the bomb starts on the pylon where the fighter is drawn.
    // The bob starts in the next tick.
    _release() {
        this.released = true;
        this.game.releaseBomb(this);
        this.joltV += JOLT_KICK;
    }

    // Hands the object back to the pool (once). `object` keeps pointing at it, so a late reader gets a valid
    // Object3D; it may draw another fighter later.
    dispose() {
        if (!this._entry) return;
        this.game.scene.remove(this.object);
        poolOf(this.game.assets.planes.fighter).free.push(this._entry);
        this._entry = null;
    }

    // { size, made, free } of the fighter pool for this game's model (diagnostics; made > size means the
    // in-flight cap was passed and meshes were made during play).
    static poolStats(game) {
        const p = pools.get(game.assets.planes.fighter);
        return { size: POOL_SIZE, made: p ? p.made : 0, free: p ? p.free.length : 0 };
    }
}
