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
// Interface: new Plumes(scene, scale); add(x, z, t0); step(now) once per tick; draw(renderTime).
// ============================================================================
import { GPUParticleSystem } from '../core/vfx.js';

const FIRE_S = 5;                    // s the ground fire burns
const SMOKE_S = 12;                  // s the plume is fed
const SMOKE_DELAY = 0.35;            // s after the impact (the column covers the first moments)
const SMOKE_RATE = 62;               // puffs/s at the start; then x exp(-t / SMOKE_TAU)
const SMOKE_TAU = 5;
const FIRE_RATE = 80;                // flames/s at the start; then x (1 - t / FIRE_S)^1.5
const WIND = [2.4, -1.3];            // m/s (x, z): every plume leans the same way
const MAX_LIVE = 12;                 // plumes fed at once (the oldest stops early)

export class Plumes {
    constructor(scene, scale) {
        this.flames = new GPUParticleSystem(scene, 4000, { additive: true, core: 0.7, opacity: 0.9, flame: true }, scale);
        this.smoke = new GPUParticleSystem(scene, 6500, { additive: false, core: 0, opacity: 0.8, soft: 0 }, scale);
        this.live = [];
        this._last = null;
        this.vfx = null;   // the VFXManager (game.js): sparks and the fire's glow
    }

    add(x, z, t0) {
        this.live.push({ x, z, t0, accS: 0, accF: 0 });
        if (this.live.length > MAX_LIVE) this.live.shift();
    }

    // Once per fixed tick (now = sim time, s): emits this tick's flames and puffs.
    step(now) {
        const dt = this._last === null ? 1 / 60 : Math.min(0.1, Math.max(0, now - this._last));
        this._last = now;
        const R = Math.random;
        let w = 0;
        for (const p of this.live) {
            const age = now - p.t0;
            if (age > SMOKE_S) continue;
            this.live[w++] = p;
            if (age < 0) continue;
            // ground fire: tongues licking up from a patch ~7 u across, dying down. (A sprite's centre sits a fifth of
            // its size up: lower, the ground cuts a straight line through it.)
            if (age < FIRE_S) {
                p.accF += FIRE_RATE * Math.pow(1 - age / FIRE_S, 1.5) * dt;
                for (; p.accF >= 1; p.accF--) {
                    const a = R() * 6.283, r = 10 * Math.sqrt(R()) * (0.6 + 0.4 * age / FIRE_S), s = (7 + 7 * R()) * (1 - 0.4 * age / FIRE_S);
                    this.flames.emit(now, p.x + Math.cos(a) * r, 0.2 * s, p.z + Math.sin(a) * r, WIND[0] * 0.3 + (R() - 0.5) * 1.5, 9 + 8 * R(), WIND[1] * 0.3 + (R() - 0.5) * 1.5,
                        0.6 + 0.4 * R(), s, s * 0.35, 1.0, 0.5, 0.12, 0.55, 0.06, 0.01, -4, 0, 0.75);
                    if (R() < 0.4) {   // a low wide fire bed joining the tongues
                        const w = s * (1.4 + 0.5 * R());
                        this.flames.emit(now, p.x + Math.cos(a) * r * 0.8, 0.24 * w, p.z + Math.sin(a) * r * 0.8, WIND[0] * 0.2, 2 + 2 * R(), WIND[1] * 0.2,
                            0.45 + 0.25 * R(), w, w * 0.8, 1.3, 0.85, 0.3, 0.9, 0.3, 0.04, 0, 0, 0.5);
                    }
                    if (this.vfx && R() < 0.3) this.vfx.ember(now, p.x + Math.cos(a) * r, 1 + 3 * R(), p.z + Math.sin(a) * r, 1, WIND[0] * 0.5, WIND[1] * 0.5);
                }
            }
            // the plume: puffs leave the fire zone rising, slow as they mix, spread with height, lean downwind
            const sAge = age - SMOKE_DELAY;
            if (sAge < 0) continue;
            p.accS += SMOKE_RATE * Math.exp(-sAge / SMOKE_TAU) * dt;
            for (; p.accS >= 1; p.accS--) {
                const a = R() * 6.283, r = 6 * Math.sqrt(R());
                // u/s up and u/s² of pull: a puff reaches ~90-130 u by the end of its life, slowing all the way
                const vy = (sAge < 1.5 ? 26 : 19) + 7 * R(), g = 1.6 + 0.8 * R();
                const life = 6.5 + 3.5 * R(), k = R();
                const dark = 0.03 + 0.04 * k, grey = 0.27 + 0.14 * k;   // near-black at the fire, grey up top
                this.smoke.emit(now, p.x + Math.cos(a) * r, 2 + 3 * R(), p.z + Math.sin(a) * r,
                    WIND[0] * (0.7 + 0.6 * R()) + (R() - 0.5) * 2, vy, WIND[1] * (0.7 + 0.6 * R()) + (R() - 0.5) * 2,
                    life, 12 + 6 * R(), 62 + 40 * R(), dark, dark * 0.95, dark * 0.9, grey, grey * 0.97, grey * 0.93, g, 0, 0.85);
            }
        }
        this.live.length = w;
    }

    draw(now) {
        if (this.vfx) for (const p of this.live) {   // the ground fire lights what is round it
            const age = now - p.t0;
            if (age >= 0 && age < FIRE_S) this.vfx.fireLight(p.x, 5, p.z, 42, 1.2 * Math.pow(1 - age / FIRE_S, 1.2));
        }
        this.flames.flush(now);
        this.smoke.flush(now);
    }

    clear() { this.live.length = 0; }
}
