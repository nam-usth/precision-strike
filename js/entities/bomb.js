// bomb.js — a falling bomb on its scripted fall (ABILITY_SPEC 3.2, 3.4, I-5).
// ============================================================================
// The fall is a closed form, bombAt(lane, τ) of strikePlan.js: it starts on the fighter's pylon at the release
// moving at the fighter's speed along the lane and dropping at BOMB_VY0 (ejected, so it falls clear of the
// fighter at once), and lands exactly on its aim A_k after FALL_TICKS (24) ticks, so the impact is
// on a whole tick (frac 1). What is drawn is the sim pose; the nose eases from the fighter's attitude onto the
// direction of flight, with a small fin wobble that settles.
//
// Tick contract (3.4, 1.3):
// - Created in tick R_k (by game.releaseBomb) with pos = B(0) and prevPos = B(0) − SPEED·ĥ_k (the pylon one
//   tick earlier), quat / prevQuat = the fighter's, so the frame after tick R_k draws it on the drawn pylon.
// - step() τ = 1 … 23: moves the pose to B(τ), returns null. τ = 24 (tick I_k): first moves the pose
//   (prevPos = B(23), pos = A_k, quaternions likewise), sets `landed`, then returns { x, z, frac: 1 } at A_k.
// - A landed bomb stays in game.bombs for that tick (drawn once more at lerp(B(23), A_k, alpha), still styled by
//   aircraftFx); in the next tick the bombs pass drops it without stepping it and calls dispose(). A step() on a
//   landed bomb returns null and moves nothing.
//
// Objects come from a pool made once, at the first Bomb (the game's warm-up at init); dispose() hands the object
// back. No random numbers, no clock (I-12).
// ============================================================================
import { bombAt, fallTicksOf, FALL_TICKS, SPEED, BOMB_AH, BOMB_G, BOMB_VY0, LANE_SIDE, TICK_HZ } from './strikePlan.js';
import { CRAFT_SCALE } from '../vfx/timeline.js';

const MODEL_SCALE = 10;
const H = 1 / TICK_HZ;
const NOSE_RATE = 3.5;      // 1/s: how fast the nose swings to the direction of flight
const WOBBLE = 0.05, WOBBLE_HZ = 2.6, WOBBLE_TAU = 0.7;   // rad, the fins settling after release
const POOL_SIZE = 12;       // bombs alive at once: at most one per ability (6 in flight, + finishing ones)

// ---------------------------------------------------------------- object pool
// Per model template: { free: [entry] (oldest first), made }. An entry is { object, state },
// state = every node with its drawn fields as made: [node, visible, renderOrder, material, sx, sy, sz] x n.
const pools = new WeakMap();

function makeEntry(template) {
    const object = template.clone();
    object.scale.setScalar(MODEL_SCALE * CRAFT_SCALE);
    object.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const state = [];
    object.traverse(o => state.push(o, o.visible, o.renderOrder, o.material || null, o.scale.x, o.scale.y, o.scale.z));
    return { object, state };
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

const _pa = { x: 0, y: 0, z: 0 }, _pb = { x: 0, y: 0, z: 0 };
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0), _zero = new THREE.Vector3(), _axisX = new THREE.Vector3(1, 0, 0);

export class Bomb {
    // aircraft: the Aircraft releasing it, in its release tick (its pos / quat are this tick's pose)
    constructor(game, aircraft) {
        this.game = game;
        const lane = this.lane = aircraft.lane;
        this.target = { x: lane.aim.x, y: 0, z: lane.aim.z };
        this.squad = aircraft.squad || null;
        this.ticks = 0;          // τ, ticks since the release
        this.fallTicks = fallTicksOf(lane);   // τ of the impact (24 on the SC2 lane)
        this.landed = false;     // true from its impact tick on

        this.pos = new THREE.Vector3(); this.prevPos = new THREE.Vector3();
        bombAt(lane, 0, this.pos);
        this._vel = { vx: 0, vy: 0, vz: 0 };   // u/tick at τ (the old effects' bomb trail reads it)
        this._velocity(0);
        if (lane.fall) this.prevPos.set(this.pos.x - this._vel.vx, this.pos.y - this._vel.vy, this.pos.z - this._vel.vz);
        else this.prevPos.set(this.pos.x - SPEED * lane.dir.x, this.pos.y, this.pos.z - SPEED * lane.dir.z);
        this.quat = new THREE.Quaternion().copy(aircraft.quat);
        this.prevQuat = new THREE.Quaternion().copy(aircraft.prevQuat);
        this.attitude = new THREE.Quaternion().copy(aircraft.quat);   // the nose alone, before the wobble

        const e = this._entry = takeEntry(game.assets.bomb);
        this.object = e.object;
        game.scene.add(this.object);
        this.render(1);
    }

    // One fixed tick. Returns { x, z, frac: 1 } on its impact tick (τ = 24), otherwise null.
    step() {
        if (this.landed) return null;
        const tau = ++this.ticks;
        this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat);
        bombAt(this.lane, tau, this.pos);
        this._velocity(tau);
        this._lookVelocity();
        this.attitude.slerp(_q, 1 - Math.exp(-NOSE_RATE * H));
        const t = tau * H, w = WOBBLE * Math.exp(-t / WOBBLE_TAU) * Math.sin(t * WOBBLE_HZ * 2 * Math.PI);
        this.quat.copy(this.attitude).multiply(_q2.setFromAxisAngle(_axisX, w));
        if (tau >= this.fallTicks) {
            this.landed = true;
            return { x: this.lane.aim.x, z: this.lane.aim.z, frac: 1 };
        }
        // Fire trail of the old effects (js/core/vfx.js). The strike-VFX hub switches it off while its aircraft
        // layer styles the bomb; it shows only in the fallback without the hub.
        const vfx = this.game.vfx;
        if (vfx) vfx.flameTrail(this.prevPos, this.pos, this._vel);
        return null;
    }

    // dB/dτ at τ (u/tick): along the lane SPEED − BOMB_AH·τ, down BOMB_VY0 + BOMB_G·τ, the side offset closing
    // linearly.
    _velocity(tau) {
        if (this.lane.fall) {   // a dropProfiles.js fall: the difference over the tick ahead (the last one at the end)
            const t = Math.min(tau, this.fallTicks - 1);
            bombAt(this.lane, t, _pa); bombAt(this.lane, t + 1, _pb);
            this._vel.vx = _pb.x - _pa.x; this._vel.vy = _pb.y - _pa.y; this._vel.vz = _pb.z - _pa.z;
            return;
        }
        const d = this.lane.dir, ds = SPEED - BOMB_AH * tau, side = -LANE_SIDE[this.lane.index] / FALL_TICKS;
        const v = this._vel;
        v.vx = d.x * ds + d.z * side;
        v.vy = -(BOMB_VY0 + BOMB_G * tau);
        v.vz = d.z * ds - d.x * side;
    }

    _lookVelocity() {
        const v = this._vel;
        // Matrix4.lookAt builds a camera basis (−z forward): eye − target makes +z the nose
        _m.lookAt(_zero, _v.set(-v.vx, -v.vy, -v.vz), _up);
        _q.setFromRotationMatrix(_m);
    }

    // Draw between the last two ticks (alpha 0..1). aircraftFx scales and turns the object after this.
    render(alpha) {
        const o = this.object;
        o.position.lerpVectors(this.prevPos, this.pos, alpha);
        o.quaternion.copy(this.prevQuat).slerp(this.quat, alpha);
    }

    // Hands the object back to the pool (once). `object` keeps pointing at it, so a late reader gets a valid
    // Object3D; it may draw another bomb later.
    dispose() {
        if (!this._entry) return;
        this.game.scene.remove(this.object);
        poolOf(this.game.assets.bomb).free.push(this._entry);
        this._entry = null;
    }

    // { size, made, free } of the bomb pool for this game's model (diagnostics).
    static poolStats(game) {
        const p = pools.get(game.assets.bomb);
        return { size: POOL_SIZE, made: p ? p.made : 0, free: p ? p.free.length : 0 };
    }
}
