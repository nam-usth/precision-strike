// nukeRules.js — the nuke's rules (pure: no THREE, no DOM, no clock; tools/test_nuke.mjs checks it). nuke.js draws.
// ============================================================================
// The owner asked for Defense of the Dominion's nuke (2026-12-08). Its blast is drawn in DotD's own units (its
// bunker is 3 wide, its kill radius 16) and scaled here by SCALE to the campus's metres: kill radius 96 m.
//
// A launch: a 2 s warning (WARN_TICKS: the designator, the warning ring growing to the kill radius, the warhead
// diving out of the sky), then the detonation. The shock front races out (frontR, DotD's nk::frontR) and
// whatever it reaches is hit in that tick, ring by ring: every unit and building within KILL_R is destroyed (units
// within VAPOR_R burn to ash, the rest are thrown), and beyond it, to DAMAGE_R, they take a falling share of
// EDGE_DAMAGE. One launch at a time, COOLDOWN_TICKS from launch to launch.
// ============================================================================
import { polygonDistance } from './campusNav.js';

export const SCALE = 6;                     // DotD units -> metres
export const KILL_R = 16 * SCALE;           // 96 m
export const VAPOR_R = 3.5 * SCALE;         // 21 m: nothing left of a unit
export const DAMAGE_R = 1.4 * KILL_R;       // 134 m: beyond it, nothing
export const EDGE_DAMAGE = [175, 1200];     // at KILL_R: [unit, building], falling linearly to 0 at DAMAGE_R
export const WARN_TICKS = 120;              // 2 s from the launch to the detonation
export const COOLDOWN_TICKS = 480;          // 8 s from launch to launch

// DotD's shock front: 33 u/s at the blast, slowing; its radius (m) t s after the detonation, and its inverse
const S_MAX = 30, S_TAU = 0.9;
export const frontR = t => t <= 0 ? 0 : SCALE * S_MAX * (1 - Math.exp(-t / S_TAU));
export const frontT = r => -S_TAU * Math.log(1 - Math.min(r / SCALE, S_MAX - 0.01) / S_MAX);

const edge = (d, full) => d < KILL_R ? Infinity : d < DAMAGE_R ? full * (DAMAGE_R - d) / (DAMAGE_R - KILL_R) : 0;

// The units the front reaches between radius r0 (excluded; −1 at the blast) and r1 (included): an
// armyRules.applyImpact rule.
export function unitRule(r0, r1) {
    return {
        damage: (T, d) => d > r0 && d <= r1 ? Math.min(edge(d, EDGE_DAMAGE[0]), (T.hp || 1e4) + 1) : 0,
        how: (T, d) => d < VAPOR_R ? 'engulfed' : 'flank',
    };
}

// The buildings the front reaches between r0 and r1 (their nearest wall): a buildingRules.applyBlast damageOf.
export function buildingRule(x, z, r0, r1) {
    return b => {
        const d = polygonDistance(b.hull, x, z);
        return { d, damage: d > r0 && d <= r1 ? Math.min(edge(d, EDGE_DAMAGE[1]), b.maxHp + 1) : 0 };
    };
}
