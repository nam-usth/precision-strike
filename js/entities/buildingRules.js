// buildingRules.js — the campus buildings as targets (pure: no THREE, no DOM, no random numbers, no clock; loads
// in node, tools/test_buildings.mjs checks it). buildings.js draws what this module decides.
// ============================================================================
// A building has hit points from its size: HP = clamp(200 + area · height / 50, 300, 3000) — a dormitory or an
// academic block falls to one bomb, the long hall takes four, the USTH tower six. A bomb deals B_DAMAGE to a
// building while the impact is inside its footprint or within B_FULL u of it, falling linearly to nothing at
// B_ZERO u (a building is hard to hurt from across the street; units get the wider blast of armyRules.js).
// At 0 HP it collapses (COLLAPSE_TICKS, drawing) and lies as rubble, then is rebuilt REBUILD_TICKS after its
// fall (it rises again, drawing), so the campus never runs out of targets.
//
// Building (plain data): id, label, group, hull [[x, z], ...] (convex, game coordinates), top (u), area (u²),
// cx, cz (centroid), maxHp, hp, alive, state 'standing' | 'rubble', fellTick (−1), rebuiltTick (−1),
// lastHit { tick, x, z, d, damage } | null.
// ============================================================================
import { polygonDistance } from './campusNav.js';

export const B_DAMAGE = 400;       // per bomb
export const B_FULL = 4;           // u from the footprint: full damage
export const B_ZERO = 18;          // u: none from here on
export const HP_MIN = 300, HP_MAX = 3000;
export const COLLAPSE_TICKS = 156; // 2.6 s from the killing impact to the rubble (drawing)
export const REBUILD_TICKS = 90 * 60;   // 90 s after the fall it is rebuilt
export const RISE_TICKS = 180;     // it rises over 3 s (drawing)

export const buildingHp = (area, top) => Math.round(Math.min(HP_MAX, Math.max(HP_MIN, 200 + area * top / 50)));
export const buildingScore = maxHp => Math.round(maxHp / 10);

// records: [{ id, label, group, hull, top, area, cx, cz }] (campus.js) → building states, same order.
export function makeBuildings(records) {
    return records.map((r, index) => {
        const maxHp = buildingHp(r.area, r.top);
        return {
            index, id: r.id, label: r.label, group: r.group, hull: r.hull, top: r.top, area: r.area, cx: r.cx, cz: r.cz,
            maxHp, hp: maxHp, alive: true, state: 'standing', fellTick: -1, rebuiltTick: -1, lastHit: null,
        };
    });
}

// Damage of one bomb at (x, z) to building b.
export function blastDamage(b, x, z) {
    const d = polygonDistance(b.hull, x, z);
    const k = d <= B_FULL ? 1 : d >= B_ZERO ? 0 : (B_ZERO - d) / (B_ZERO - B_FULL);
    return { d, damage: k * B_DAMAGE };
}

// One bomb at (x, z) in tick `tick`: every standing building takes its damage once. Returns
// { destroyed, hits, score }: buildings brought to 0 HP (now rubble), buildings hurt that still stand, and the
// score of the destroyed ones.
// damageOf (optional, the nuke's: nukeRules.js): (b) -> { d, damage } in place of blastDamage.
export function applyBlast(buildings, x, z, tick, damageOf = null) {
    const destroyed = [], hits = [];
    let score = 0;
    for (const b of buildings) {
        if (!b.alive) continue;
        const { d, damage } = damageOf ? damageOf(b) : blastDamage(b, x, z);
        if (!(damage > 0)) continue;
        b.hp -= damage;
        b.lastHit = { tick, x, z, d, damage };
        if (b.hp <= 0) {
            b.hp = 0;
            b.alive = false;
            b.state = 'rubble';
            b.fellTick = tick;
            destroyed.push(b);
            score += buildingScore(b.maxHp);
        } else hits.push(b);
    }
    return { destroyed, hits, score };
}

// One tick: rubble REBUILD_TICKS after its fall stands again at full HP. Returns the rebuilt buildings.
export function stepBuildings(buildings, tick) {
    const rebuilt = [];
    for (const b of buildings) {
        if (b.state !== 'rubble' || tick < b.fellTick + REBUILD_TICKS) continue;
        b.state = 'standing';
        b.alive = true;
        b.hp = b.maxHp;
        b.lastHit = null;
        b.rebuiltTick = tick;
        rebuilt.push(b);
    }
    return rebuilt;
}

// Standing buildings (the HUD).
export const standing = buildings => buildings.reduce((n, b) => n + (b.alive ? 1 : 0), 0);
