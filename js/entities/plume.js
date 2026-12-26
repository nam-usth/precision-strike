// plume.js — what an impact leaves burning: ground fire and a rising smoke column (owner, 2026-12-03: "the fire must
// rise from the ground; a real smoke column").
// ============================================================================
// The strike-VFX hub draws the impact's first ~2 s (the fire column, rising from the ground: TL.COLUMN.lift). This
// module adds what stays: flames licking up from the ground at the impact for FIRE_S, and a buoyant smoke plume fed
// from the ground for SMOKE_S.
//
// The plume is a cheap physical model: each puff leaves the fire zone with an upward speed (hot gas) and a
// constant downward pull on it (it slows as it mixes with cool air), drifts with a steady WIND, and grows from a
// few metres to tens of metres as it entrains air, so the column widens with height and leans downwind. Puffs
// are near-black at the fire (oily soot) and greyer and paler higher up; the feed rate falls off with time, so the
// column thins from the bottom and its top drifts away last. Two GPUParticleSystems of its own (the hub hides
// the old effects' systems). Drawing only: Math.random is used for the puffs; the simulation never reads it.
//
// Interface: new Plumes(scene, scale); add(x, z, t0, roof); addCloud(x, z, t0, cap) (the nuke's); step(now) once per tick; draw(renderTime).
// ============================================================================
import { GPUParticleSystem } from '../core/vfx.js';

const FIRE_S = 5;                    // s the ground fire burns
const SMOKE_S = 12;                  // s the plume is fed
const SMOKE_DELAY = 0.35;            // s after the impact (the column covers the first moments)
const SMOKE_RATE = 62;               // puffs/s at the start; then x exp(-t / SMOKE_TAU)
const SMOKE_TAU = 5;
const FIRE_RATE = 80;                // flames/s at the start; then x (1 - t / FIRE_S)^1.5
const WIND = [2.4, -1.3];            // m/s (x, z): every plume leans the same way
// The fire column dies from its foot up (+0.85 to +1.6 s): dark puffs take its place at the height where the fire has just gone out,
// already as wide as the column, and rise into the plume (n puffs; from / to: s after the impact and u above the ground; r: u).
const COLUMN_SMOKE = { n: 90, from: [0.82, 6], to: [1.55, 60], r: 8 };
const ROOF_FALL_S = 2;                // s a roof takes to come down (buildings.js COLLAPSE_S, about)
// the nuke's smoke: capN puffs from the cooling cap between cap[0] and cap[1] s, stemRate puffs/s from the ground between stem[0] and stem[1] s
const CLOUD = { cap: [1.8, 4.6], capN: 130, stem: [1.2, 10], stemRate: 42 };
const clamp01 = v => Math.min(1, Math.max(0, v));
const MAX_LIVE = 12;                 // plumes fed at once (the oldest stops early)

export class Plumes {
    constructor(scene, scale) {
        this.flames = new GPUParticleSystem(scene, 4000, { additive: true, core: 0.7, opacity: 0.9, flame: true }, scale);
        this.smoke = new GPUParticleSystem(scene, 6500, { additive: false, core: 0, opacity: 0.8, soft: 0 }, scale);
        this.live = [];
        this.clouds = [];
        this._last = null;
        this.vfx = null;   // the VFXManager (game.js): sparks and the fire's glow
    }

    // roof: { b, y }, the building it burns on and the height (buildings.roofUnder), or nothing: on the ground.
    add(x, z, t0, roof = null) {
        this.live.push({ x, y: roof ? roof.y : 0, z, t0, accS: 0, accF: 0, nC: 0, roof });
        if (this.live.length > MAX_LIVE) this.live.shift();
    }

    // The nuke's cloud: its fireball (nuke.js) burns out by 5 s and left nothing in the sky. The cap turns to smoke as it cools
    // and drifts up and apart, over a dark stem fed from the ground. cap(t): { y, r, tube } u, the fireball's ring t s after t0.
    addCloud(x, z, t0, cap) { this.clouds.push({ x, z, t0, cap, acc: 0, nCap: 0 }); if (this.clouds.length > 3) this.clouds.shift(); }

    _cloud(c, now, dt) {
        const R = Math.random, C = CLOUD, age = now - c.t0;
        const puff = (x, y, z, vx, vy, vz, life, s0, s1, pull) => {
            const k = R(), dark = 0.05 + 0.05 * k, grey = 0.30 + 0.14 * k;
            this.smoke.emit(now, x, y, z, vx, vy, vz, life, s0, s1, dark * 1.15, dark, dark * 0.88, grey, grey * 0.97, grey * 0.93, pull, 0, 0.8);
        };
        const cap = clamp01((age - C.cap[0]) / (C.cap[1] - C.cap[0]));
        for (; c.nCap < C.capN * cap; c.nCap++) {
            const q = c.cap(age), a = R() * 6.283, r = q.r * (0.25 + 0.85 * Math.sqrt(R())), out = 1.5 + 4 * r / q.r;
            puff(c.x + Math.cos(a) * r, q.y + q.tube * (R() - 0.3), c.z + Math.sin(a) * r,
                Math.cos(a) * out + WIND[0], 15 + 4 * R(), Math.sin(a) * out + WIND[1], 10 + 5 * R(), 24 + 10 * R(), 70 + 30 * R(), 0.8);
        }
        if (age < C.stem[0] || age > C.stem[1]) return;
        c.acc += C.stemRate * (1 - 0.6 * (age - C.stem[0]) / (C.stem[1] - C.stem[0])) * dt;
        for (; c.acc >= 1; c.acc--) {
            const a = R() * 6.283, r = 13 * Math.sqrt(R());
            // (no faster than the cap: a faster stem shot out through the top of it)
            puff(c.x + Math.cos(a) * r, 5 + 5 * R(), c.z + Math.sin(a) * r, -Math.cos(a) * 1.2 + WIND[0], 14 + 4 * R(), -Math.sin(a) * 1.2 + WIND[1],
                6 + 3 * R(), 20 + 8 * R(), 40 + 16 * R(), 0.9);
        }
    }

    // Once per fixed tick (now = sim time, s): emits this tick's flames and puffs.
    step(now) {
        const dt = this._last === null ? 1 / 60 : Math.min(0.1, Math.max(0, now - this._last));
        this._last = now;
        const R = Math.random;
        this.clouds = this.clouds.filter(c => now - c.t0 < CLOUD.stem[1] + 1);
        for (const c of this.clouds) this._cloud(c, now, dt);
        let w = 0;
        for (const p of this.live) {
            const age = now - p.t0;
            if (age > SMOKE_S) continue;
            this.live[w++] = p;
            if (age < 0) continue;
            // its building comes down: the fire goes down with the roof
            if (p.roof && !p.roof.b.alive && p.y > 1) p.y = Math.max(1, p.y - p.roof.y * dt / ROOF_FALL_S);
            // ground fire: tongues licking up from a patch ~7 u across, dying down. (A sprite's centre sits a fifth of
            // its size up: lower, the ground cuts a straight line through it.)
            if (age < FIRE_S) {
                p.accF += FIRE_RATE * Math.pow(1 - age / FIRE_S, 1.5) * dt;
                for (; p.accF >= 1; p.accF--) {
                    const a = R() * 6.283, r = 10 * Math.sqrt(R()) * (0.6 + 0.4 * age / FIRE_S), s = (7 + 7 * R()) * (1 - 0.4 * age / FIRE_S);
                    this.flames.emit(now, p.x + Math.cos(a) * r, p.y + 0.2 * s, p.z + Math.sin(a) * r, WIND[0] * 0.3 + (R() - 0.5) * 1.5, 9 + 8 * R(), WIND[1] * 0.3 + (R() - 0.5) * 1.5,
                        0.6 + 0.4 * R(), s, s * 0.35, 1.0, 0.5, 0.12, 0.55, 0.06, 0.01, -4, 0, 0.75);
                    if (R() < 0.4) {   // a low wide fire bed joining the tongues
                        const w = s * (1.4 + 0.5 * R());
                        this.flames.emit(now, p.x + Math.cos(a) * r * 0.8, p.y + 0.24 * w, p.z + Math.sin(a) * r * 0.8, WIND[0] * 0.2, 2 + 2 * R(), WIND[1] * 0.2,
                            0.45 + 0.25 * R(), w, w * 0.8, 1.3, 0.85, 0.3, 0.9, 0.3, 0.04, 0, 0, 0.5);
                    }
                    if (this.vfx && R() < 0.3) this.vfx.ember(now, p.x + Math.cos(a) * r, p.y + 1 + 3 * R(), p.z + Math.sin(a) * r, 1, WIND[0] * 0.5, WIND[1] * 0.5);
                }
            }
            // the dying column turns to smoke from its foot up
            const C = COLUMN_SMOKE, c = Math.min(1, (age - C.from[0]) / (C.to[0] - C.from[0]));
            for (; p.nC < C.n * c; p.nC++) {
                const a = R() * 6.283, r = C.r * Math.sqrt(R()), k = R();
                const y = C.from[1] + (C.to[1] - C.from[1]) * c + (R() - 0.5) * 16, dark = 0.035 + 0.04 * k, grey = 0.27 + 0.14 * k;
                this.smoke.emit(now, p.x + Math.cos(a) * r, p.y + Math.max(4, y), p.z + Math.sin(a) * r,
                    WIND[0] * (0.7 + 0.6 * R()) + (R() - 0.5) * 2, 15 + 6 * R(), WIND[1] * (0.7 + 0.6 * R()) + (R() - 0.5) * 2,
                    4.5 + 3 * R(), 20 + 9 * R(), 58 + 30 * R(), dark, dark * 0.95, dark * 0.9, grey, grey * 0.97, grey * 0.93, 1.5, 0, 0.8);
            }
            // the plume: puffs leave the fire zone rising, slow as they mix, spread with height, lean downwind
            const sAge = age - SMOKE_DELAY;
            if (sAge < 0) continue;
            p.accS += SMOKE_RATE * Math.exp(-sAge / SMOKE_TAU) * dt;
            for (; p.accS >= 1; p.accS--) {
                const a = R() * 6.283, r = 6 * Math.sqrt(R());
                // u/s up and u/s² of pull: a puff reaches ~90-130 u by the end of its life, slowing all the way
                // (its first speed falls off smoothly: in one step it tore the column in two)
                const vy = 19 + 7 * Math.exp(-sAge / 2.5) + 7 * R(), g = 1.6 + 0.8 * R();
                const life = 6.5 + 3.5 * R(), k = R();
                const dark = 0.03 + 0.04 * k, grey = 0.27 + 0.14 * k;   // near-black at the fire, grey up top
                this.smoke.emit(now, p.x + Math.cos(a) * r, p.y + 2 + 3 * R(), p.z + Math.sin(a) * r,
                    WIND[0] * (0.7 + 0.6 * R()) + (R() - 0.5) * 2, vy, WIND[1] * (0.7 + 0.6 * R()) + (R() - 0.5) * 2,
                    life, 12 + 6 * R(), 62 + 40 * R(), dark, dark * 0.95, dark * 0.9, grey, grey * 0.97, grey * 0.93, g, 0, 0.85);
            }
        }
        this.live.length = w;
    }

    draw(now) {
        if (this.vfx) for (const p of this.live) {   // the ground fire lights what is round it
            const age = now - p.t0;
            if (age >= 0 && age < FIRE_S) this.vfx.fireLight(p.x, p.y + 5, p.z, 42, 1.2 * Math.pow(1 - age / FIRE_S, 1.2));
        }
        this.flames.flush(now);
        this.smoke.flush(now);
    }

    clear() { this.live.length = this.clouds.length = 0; }
}
