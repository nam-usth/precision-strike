// node tools/test_nuke.mjs — the nuke's rules (js/entities/nukeRules.js) with the army's and buildings' rules.
import { KILL_R, VAPOR_R, DAMAGE_R, frontR, frontT, unitRule, buildingRule } from '../js/entities/nukeRules.js';
import { applyImpact, TYPES } from '../js/entities/armyRules.js';
import { makeBuildings, applyBlast } from '../js/entities/buildingRules.js';

let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } };

ok(KILL_R === 96 && VAPOR_R === 21, 'kill radius 96 m, vapor 21 m');
for (const r of [1, 50, 96, 134]) ok(Math.abs(frontR(frontT(r)) - r) < 1e-6, `frontT inverts frontR at ${r}`);
ok(frontT(96) > 0.5 && frontT(96) < 0.9, `the front passes the kill radius at ${frontT(96).toFixed(2)} s`);

// units: the front sweeps out tick by tick; each unit is hit once
const mk = (i, type, x) => ({ index: i, type, x, z: 0, hp: TYPES[type].hp, maxHp: TYPES[type].hp, alive: true, state: 'idle', heading: 0 });
const units = [mk(0, 'trooper', 5), mk(1, 'suv', 60), mk(2, 'car', 95), mk(3, 'car', 110), mk(4, 'trooper', 140), mk(5, 'car', 90)];
let r0 = -1, hits = 0;
const killed = [];
for (let tick = 1; r0 < DAMAGE_R + 1; tick++) {
    const r1 = frontR(tick / 60);
    const res = applyImpact(units, 0, 0, 0, tick, unitRule(r0, r1));
    for (const u of res.kills) killed.push(u.index);
    hits += res.hits.length;
    r0 = r1;
}
ok(killed.join() === '0,1,5,2', `killed in front order: ${killed}`);
ok(units[0].death.how === 'engulfed' && units[1].death.how === 'flank', 'ash at ground zero, thrown further out');
ok(units[3].alive && units[3].hp < TYPES.car.hp && hits === 1, `the car at 110 m is hurt, not killed (hp ${units[3].hp})`);
ok(units[4].alive && units[4].hp === TYPES.trooper.hp, 'nothing beyond 134 m');

// buildings: one inside the radius (its wall at 80 m), one whose wall is at 120 m
const sq = (cx, w) => [[cx - w, -w], [cx + w, -w], [cx + w, w], [cx - w, w]];
const B = makeBuildings([
    { id: 'a', label: 'A', group: 'g', hull: sq(100, 20), top: 30, area: 1600, cx: 100, cz: 0 },
    { id: 'b', label: 'B', group: 'g', hull: sq(140, 20), top: 60, area: 1600, cx: 140, cz: 0 },
]);
r0 = -1;
const fell = [];
for (let tick = 1; r0 < DAMAGE_R + 1; tick++) {
    const r1 = frontR(tick / 60);
    for (const b of applyBlast(B, 0, 0, tick, buildingRule(0, 0, r0, r1)).destroyed) fell.push(b.id);
    r0 = r1;
}
ok(fell.join() === 'a', `the building inside falls: ${fell}`);
ok(B[1].alive && B[1].hp < B[1].maxHp, `the one at 120 m is hurt (${Math.round(B[1].hp)}/${B[1].maxHp})`);

console.log(fails ? `${fails} failed` : 'nuke: all passed');
process.exit(fails ? 1 : 0);
