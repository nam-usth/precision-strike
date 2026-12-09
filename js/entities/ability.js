// ability.js — one cast of the Precision Strike ability (ABILITY_SPEC 1, 3.4, interface I-2).
// ============================================================================
// No three.js here: the ability reaches the scene only through game services (game.reticlePool,
// game.spawnFighter), so tools/test_ability.mjs runs it in node with a fake game.
//
// At the click (constructor): plans all five lanes (planStrike: clamped centre, aims, ticks) and acquires the
// five reticles at once. Then, first in every game tick, step():
//   ticks++; each lane whose spawnTick === ticks − 1 gets its fighter (game.spawnFighter(lane, squad)).
// So fighter k is created in tick W_k + 1 and its spawn pose is the one at S + W_k/60, exactly like the old
// "a spawn delay of d ticks spawns in tick d + 1". step() returns false at tick I_5 + 60 (the strike report),
// and the game then drops the ability.
//
// Reticles belong to the pool: game.reticlePool.step() takes each one back when it has faded out, so the
// ability never releases or disposes one. reticles[k] is lane k's reticle (null if the pool had none).
// ============================================================================
import { planStrike } from './strikePlan.js';
import { profileLane, TECHNIQUES } from './dropProfiles.js';

const REPORT_TICKS = 60;   // the ability lives this many ticks after its last impact (strike report, ABILITY_SPEC 5.4)

let nextId = 1;   // per page load; deterministic (no randomness)

export class StrikeAbility {
    // center: the click point (x, z read; clamped by planStrike); yaw: the camera yaw at the click (rad);
    // opts: planStrike's { offsets, zone } (a strike on a building, the campus zone).
    constructor(game, center, yaw, opts = {}) {
        const p = planStrike(center, yaw, opts);
        this.game = game;
        this.id = nextId++;
        this.center = p.center;
        this.yaw = p.yaw;
        // opts.technique (dropProfiles.TECHNIQUES; default 'sc2', the SC2 lane) and opts.angle (θ, degrees)
        const tech = opts.technique || 'sc2';
        if (!TECHNIQUES.includes(tech)) throw new Error('StrikeAbility: unknown technique ' + tech);
        this.technique = tech;
        this.plan = tech === 'sc2' ? p.plan : p.plan.map(l => profileLane(l, tech, opts.angle));
        this.impactTicks = this.plan.map(l => l.impactTick);
        this.count = p.count;
        this.ticks = 0;          // ticks stepped since the click
        this.aircraft = [];      // aircraft[k]: lane k's fighter once spawned
        this.reticles = [];
        this._end = this.impactTicks[this.count - 1] + REPORT_TICKS;
        this._aims = this.plan.map(l => ({ x: l.aim.x, z: l.aim.z, yaw: this.yaw }));   // liveAims entries, shared
        for (const lane of this.plan) {
            const r = game.reticlePool.acquire(lane.aim.x, lane.aim.z, lane.impactTick);
            this.reticles.push(r || null);
        }
    }

    // First thing in every tick. Returns false from tick I_5 + 60 on.
    step() {
        const n = ++this.ticks;
        for (const lane of this.plan) {
            if (lane.spawnTick === n - 1) {
                const a = this.game.spawnFighter(lane, { id: this.id, index: lane.index, count: this.count });
                this.aircraft[lane.index] = a || null;
            }
        }
        return n < this._end;
    }

    // Until the last impact's tick (the in-flight cap counts the ability until then).
    get inFlight() { return this.ticks < this.impactTicks[this.count - 1]; }

    // Pushes { x, z, yaw } for each lane whose bomb has not landed yet (impactTick > ticks) and returns `out`.
    // The pushed objects are shared between calls: read them, do not change them.
    liveAims(out = []) {
        for (let k = 0; k < this.count; k++) if (this.plan[k].impactTick > this.ticks) out.push(this._aims[k]);
        return out;
    }

    // Drops the references: a pooled reticle may serve another ability after it faded out.
    dispose() {
        this.aircraft.length = 0;
        this.reticles.length = 0;
    }
}
