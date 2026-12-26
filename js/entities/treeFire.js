// treeFire.js — the campus's trees catch fire when a bomb or the nuke goes off near them (owner, 2026-12-09:
// "make the trees burn when the bombs explode").
// ============================================================================
// Every tree and shrub that campus.plantTrees placed (InstancedMeshes) is listed once, with its world position,
// height and crown width, in a grid for lookups. ignite(x, z, t0, spec) sets the trees around an explosion
// alight: those within spec.burn u burn through, those out to spec.scorch u are scorched, less the farther
// they stand; each catches spec.delay(d) s after t0 (the blast travelling out), plus a little jitter.
//
// A burning tree: flames lick up out of its crown for BURN_S (rising for RISE_S, dying down after), a thin dark
// smoke trail leans downwind, and the tree chars as it burns (its instance colour goes toward CHAR, its crown
// thins: the leaves burn away). It stays a black skeleton, then greens again after REGROW_S (as the buildings
// rebuild). Drawing only: the simulation never reads it; the flames use Math.random like plume.js.
//
// Interface: new TreeFires(scene, scale, campus); ignite(x, z, t0, spec = BOMB_FIRE); draw(renderTime); clear().
// ============================================================================
import { GPUParticleSystem } from '../core/vfx.js';
import { hash } from '../vfx/common.js';

export const BOMB_FIRE = Object.freeze({ burn: 30, scorch: 48, flash: 15, delay: d => 0.05 + d / 70 });
const CELL = 24;                     // u: lookup grid
const CHAR = [0.07, 0.06, 0.05];     // instance colour of a burnt tree (it multiplies the leaves and the trunk)
const THIN = 0.3, SINK = 0.07;       // a burnt crown: this much narrower, this much lower
const BURN_S = [5, 11];              // s a tree burns (hash)
const RISE_S = 0.7;                  // s for its flames to take hold
const CHAR_S = 0.55;                 // the tree is fully charred at this share of its burn
const FLASH_S = 0.12;                // s in which a tree inside the fireball (spec.flash u) chars: no green palm in white fire
const JITTER_S = 0.6;                // s of random lag in catching fire
const REGROW_S = 90, REGROW_FADE_S = 6;   // s from catching fire to greening again, and how long that takes
const FLAME_RATE = 22;               // flames/s from one tree at full fire
const SMOKE_RATE = 3;                // smoke puffs/s from one tree at full fire
const BUDGET = 1100;                 // flames/s for all trees together (a nuke sets hundreds alight)
const WIND = [2.4, -1.3];            // m/s, as plume.js

export class TreeFires {
    constructor(scene, scale, campus) {
        this.flames = new GPUParticleSystem(scene, 3500, { additive: true, core: 0.7, opacity: 0.9, flame: true }, scale);
        this.smoke = new GPUParticleSystem(scene, 3000, { additive: false, core: 0, opacity: 0.7, soft: 0 }, scale);
        this.trees = [];
        this.grid = new Map();
        this.active = new Set();
        this._last = null;
        this._collect(campus);
    }

    get count() { return this.trees.length; }

    _collect(campus) {
        const meshes = (campus && campus._treeMeshes) || [];
        if (campus && campus.root) campus.root.updateMatrixWorld(true);
        const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), c = new THREE.Color();
        for (const mesh of meshes) {
            const geo = mesh.geometry;
            if (!geo.boundingBox) geo.computeBoundingBox();
            const bb = geo.boundingBox, H = bb.max.y, W = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2;
            for (let i = 0; i < mesh.count; i++) {
                mesh.getMatrixAt(i, m);
                const lp = new THREE.Vector3(), lq = new THREE.Quaternion(), ls = new THREE.Vector3();
                m.decompose(lp, lq, ls);
                m.premultiply(mesh.matrixWorld).decompose(p, q, s);
                if (mesh.instanceColor) mesh.getColorAt(i, c); else c.setRGB(1, 1, 1);
                const t = {
                    mesh, i, lp, lq, ls, rgb: [c.r, c.g, c.b], seed: this.trees.length,
                    x: p.x, y: p.y, z: p.z, h: Math.max(1, H * s.y), w: Math.max(0.8, W * s.x),
                    ign: Infinity, burnS: 0, depth: 0, regrowAt: Infinity, charS: 1, accF: 0, accS: 0, shown: 0,
                };
                this.trees.push(t);
                const k = this._key(Math.floor(t.x / CELL), Math.floor(t.z / CELL));
                if (!this.grid.has(k)) this.grid.set(k, []);
                this.grid.get(k).push(t);
            }
        }
    }

    _key(i, j) { return i * 73856093 ^ j * 19349663; }

    // Sets the trees around an explosion at (x, z), time t0 (s), alight. spec { burn, scorch, delay(d), flash }
    // (flash: u within which a tree is in the fireball itself and chars at once).
    // Returns how many trees it reached.
    ignite(x, z, t0, spec = BOMB_FIRE) {
        const R = spec.scorch, i0 = Math.floor((x - R) / CELL), i1 = Math.floor((x + R) / CELL);
        const j0 = Math.floor((z - R) / CELL), j1 = Math.floor((z + R) / CELL);
        const salt = Math.round(t0 * 600) >>> 0;
        let n = 0;
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
            for (const t of this.grid.get(this._key(i, j)) || []) {
                const d = Math.hypot(t.x - x, t.z - z);
                if (d > R) continue;
                const depth = d <= spec.burn ? 1 : 0.85 - 0.6 * (d - spec.burn) / Math.max(1, R - spec.burn);
                const flash = d <= (spec.flash || 0);
                const at = t0 + (flash ? d / 200 : spec.delay(d) + JITTER_S * hash(t.seed, salt));
                const burning = t.ign <= at && at < t.ign + t.burnS;
                if (burning && !flash && depth <= t.depth) { t.regrowAt = Math.max(t.regrowAt, at + REGROW_S); n++; continue; }
                // a fresh fire (or a hotter one): it keeps any char it already has
                t.depth = Math.max(depth, t.shown);
                t.ign = at;
                t.burnS = (BURN_S[0] + (BURN_S[1] - BURN_S[0]) * hash(t.seed, salt + 1)) * (0.5 + 0.5 * t.depth);
                t.charS = flash ? FLASH_S : CHAR_S * t.burnS;
                t.regrowAt = at + REGROW_S;
                t.accF = t.accS = 0;
                this.active.add(t);
                n++;
            }
        }
        return n;
    }

    draw(now) {
        const dt = this._last === null ? 0 : Math.min(0.1, Math.max(0, now - this._last));
        this._last = now;
        // the flame budget is shared by every burning tree
        let heat = 0;
        for (const t of this.active) {
            const a = now - t.ign;
            if (a >= 0 && a < t.burnS) heat += t.depth;
        }
        const share = heat > 0 ? Math.min(1, BUDGET / (FLAME_RATE * heat)) : 1;
        const R = Math.random, dirty = new Set();
        for (const t of this.active) {
            const a = now - t.ign;
            if (a < 0) continue;
            // how charred it is now: grows while it burns, fades back while it regrows
            let ch = t.depth * smooth(Math.min(1, a / t.charS));
            const g = now - t.regrowAt;
            if (g > 0) ch *= Math.max(0, 1 - g / REGROW_FADE_S);
            if (Math.abs(ch - t.shown) > 0.004 || (ch === 0 && t.shown !== 0)) { this._paint(t, ch); dirty.add(t.mesh); }
            if (g >= REGROW_FADE_S) { this._paint(t, 0); dirty.add(t.mesh); t.ign = Infinity; t.depth = 0; this.active.delete(t); continue; }
            if (a >= t.burnS || dt === 0 || !t.mesh.visible) continue;   // (a roof tree goes with its building)
            // flames out of the crown, a smoke trail from its top
            const f = Math.min(1, a / RISE_S) * Math.pow(1 - a / t.burnS, 0.7) * t.depth;
            t.accF += FLAME_RATE * f * share * dt;
            t.accS += SMOKE_RATE * f * dt;
            const crown = t.y + t.h * 0.45, cw = t.w * (1 - 0.5 * ch);
            for (; t.accF >= 1; t.accF--) {
                const s = Math.max(2.2, t.w * (0.7 + 0.6 * R())) * (0.6 + 0.4 * f);
                this.flames.emit(now, t.x + (R() - 0.5) * 1.6 * cw, crown + t.h * 0.5 * R(), t.z + (R() - 0.5) * 1.6 * cw,
                    WIND[0] * 0.4 + (R() - 0.5), 4 + 5 * R(), WIND[1] * 0.4 + (R() - 0.5),
                    0.45 + 0.4 * R(), s, s * 0.3, 1.0, 0.55, 0.14, 0.6, 0.08, 0.01, -3, 0, 0.8);
                if (this.vfx && R() < 0.14) this.vfx.ember(now, t.x + (R() - 0.5) * cw, crown + t.h * 0.6 * R(), t.z + (R() - 0.5) * cw, 0.7, WIND[0] * 0.6, WIND[1] * 0.6);
            }
            if (this.vfx) this.vfx.fireLight(t.x, crown + t.h * 0.3, t.z, 24, 0.35 * f);
            for (; t.accS >= 1; t.accS--) {
                const k = R(), dark = 0.05 + 0.04 * k, grey = 0.25 + 0.12 * k;
                this.smoke.emit(now, t.x + (R() - 0.5) * cw, t.y + t.h * (0.85 + 0.3 * R()), t.z + (R() - 0.5) * cw,
                    WIND[0] * (0.8 + 0.5 * R()), 6 + 4 * R(), WIND[1] * (0.8 + 0.5 * R()),
                    4 + 2.5 * R(), 3 + 2 * R(), 16 + 10 * R(), dark, dark * 0.95, dark * 0.9, grey, grey * 0.97, grey * 0.93, 0.7, 0, 0.7);
            }
        }
        for (const mesh of dirty) {
            mesh.instanceMatrix.needsUpdate = true;
            if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        }
        this.flames.flush(now);
        this.smoke.flush(now);
    }

    // The tree's instance at char ch (0 green, 1 burnt): colour toward CHAR, crown thinner and a little lower.
    _paint(t, ch) {
        t.shown = ch;
        _c.setRGB(t.rgb[0] + (CHAR[0] - t.rgb[0]) * ch, t.rgb[1] + (CHAR[1] - t.rgb[1]) * ch, t.rgb[2] + (CHAR[2] - t.rgb[2]) * ch);
        if (t.mesh.instanceColor) t.mesh.setColorAt(t.i, _c);
        _s.set(t.ls.x * (1 - THIN * ch), t.ls.y * (1 - SINK * ch), t.ls.z * (1 - THIN * ch));
        t.mesh.setMatrixAt(t.i, _m.compose(t.lp, t.lq, _s));
    }

    // Every tree green again at once (a new game).
    clear() {
        const dirty = new Set();
        for (const t of this.active) { this._paint(t, 0); t.ign = Infinity; t.depth = 0; dirty.add(t.mesh); }
        this.active.clear();
        for (const mesh of dirty) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    }
}

const smooth = x => x * x * (3 - 2 * x);
const _c = new THREE.Color(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
