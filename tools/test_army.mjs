// Node test of the enemy army's rules on a campus-like walking grid, no browser needed:
//   node tools/test_army.mjs
// Imports js/entities/armyRules.js and js/entities/campusNav.js (which pull in js/vfx/common.js). Random numbers
// and clocks throw for the whole run (modules are imported after the throwing stubs are in place).
// The test grid: 400 × 400 u, 2-u cells, roads along x = 0 and z = 0 and round a ring, two blocks of buildings,
// a lake with an island in it (a pocket nobody can reach).
// Checks, one line each (exit 1 on any FAIL):
//   1 damage      full at footprint-edge distance ≤ 20, none at ≥ 26, monotone; the
//                 footprint is the real radius r·size
//   2 deploy      37 units in slot order, each on a walkable cell joined to the plaza, vehicles on roads, squads
//                 of three together, every unit within its spawn radius of its hotspot
//   3 patrol      2 min without bombs: no living unit is ever on a blocked cell (buildings, water, outside the
//                 grid), every mover walks legs, no one strays past its beat (+ a cell), squads stay together,
//                 vehicles spend most of their time on roads, speeds stay within the type's
//   4 bombs       a bomb on a squad kills it; an SUV at 15 u survives and backs away; a retreat against a
//                 building stops at its edge; the near zone of a live aim stops a retreat
//   5 refill      the dead come back (never out of a gate near a live reticle), each at a gate near its beat, a squad at
//                 one gate, and walk back to their beat
//   6 pockets     a goal in a pocket is refused without a search (connected), and findPath keeps off water
//   7 determinism two full runs (deploy + patrol + bombs + refills) are deep-equal

const thrower = name => () => { throw new Error(`${name} called (forbidden in the army rules)`); };
Math.random = thrower('Math.random');
Date.now = thrower('Date.now');
globalThis.performance.now = thrower('performance.now');

const R = await import('../js/entities/armyRules.js');
const N = await import('../js/entities/campusNav.js');
const { TYPES, radius } = R;

let failures = 0;
function check(name, ok, detail = '') {
    if (!ok) failures++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
}
const f1 = v => v.toFixed(1);

// ---- the test campus ------------------------------------------------------------------------------------------
const ZONE = { x0: -200, x1: 200, z0: -200, z1: 200 };
const BUILDINGS = [
    [[30, 30], [70, 30], [70, 60], [30, 60]],         // a block north-east of the plaza
    [[-90, -70], [-40, -70], [-40, -30], [-90, -30]], // and one south-west
    [[20, -40], [26, -40], [26, -15], [20, -15]],     // a thin wall next to the plaza (retreat test)
];
function makeNav() {
    const nav = new N.NavGrid(ZONE, 2), c = { x: 0, z: 0 };
    for (let k = 0; k < nav.data.length; k++) {
        nav.centre(k, c);
        const ring = Math.abs(Math.hypot(c.x, c.z) - 120) < 4;
        if (Math.abs(c.x) < 4 || Math.abs(c.z) < 4 || ring) nav.data[k] = N.ROAD;
        const lake = Math.hypot(c.x + 110, c.z - 110);   // a lake at (−110, 110), an island in its middle
        if (lake < 40 && lake > 12) nav.data[k] = N.BLOCKED;
    }
    nav.blockPolygons(BUILDINGS, 1.5);
    return nav;
}
const HOTSPOTS = [{ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 0, z: 100 }, { x: -100, z: 0 }, { x: 0, z: -100 }, { x: 90, z: 90 }];
const GATES = [{ x: 190, z: 0 }, { x: -190, z: 0 }, { x: 0, z: 190 }, { x: 0, z: -190 }, { x: 72, z: 45 }, { x: -38, z: -50 }];
const ISLAND = { x: -110, z: 110 };

// The game's order in one tick: impacts first, then the refill rule, then stepUnits with the live aims.
function tickArmy(st, liveAims = []) {
    const tick = ++st.tick;
    const entries = R.refillSchedule(st.units, tick, liveAims, st.wave, GATES);
    if (entries.length) { R.queueRefill(st.units, entries); st.wave++; st.waves.push(entries); }
    R.stepUnits(st.units, liveAims, tick, st.nav);
}
const fresh = () => { const nav = makeNav(); return { nav, units: R.deploy(nav, HOTSPOTS), tick: 0, wave: 0, waves: [] }; };

// ---- 1 damage ------------------------------------------------------------------------------------------------
{
    let ok = true, mono = true;
    for (const k of R.TYPE_KEYS) {
        const T = TYPES[k], base = R.DAMAGE, r = radius(T);
        ok &&= Math.abs(R.damageAt(k, r + 20) - base) < 1e-9 && R.damageAt(k, r + 26) === 0 && R.damageAt(k, 0) === base;
        let prev = Infinity;
        for (let d = 0; d < 40; d += 0.25) { const v = R.damageAt(k, d); mono &&= v <= prev + 1e-12; prev = v; }
    }
    check('1 damage', ok && mono, `full ≤ ${R.R_FULL} u, none ≥ ${R.R_ZERO} u from the real footprint; trooper r ${radius(TYPES.trooper).toFixed(2)} u, SUV r ${radius(TYPES.suv).toFixed(2)} u`);
    check('1 real sizes', Math.abs(R.topOf(TYPES.trooper) - 1.815) < 0.01 && radius(TYPES.suv) < 3 && !R.TYPE_KEYS.includes('dump'),
        `trooper ${R.topOf(TYPES.trooper).toFixed(2)} u tall, SUV ${(TYPES.suv.box[0] * TYPES.suv.size).toFixed(1)} u long, no fuel dumps`);
}

// ---- 2 deploy ----------------------------------------------------------------------------------------------------
{
    const st = fresh(), { nav, units } = st, h0 = HOTSPOTS[0];
    const order = units.map(u => u.slot.replace(/[abc]$/, '')).filter((s, i, a) => a.indexOf(s) === i).join(',');
    check('2 count and order', units.length === R.UNIT_COUNT && R.UNIT_COUNT === 37 && order === R.SLOTS.map(s => s.id).join(','), `${units.length} units`);
    const bad = units.filter(u => !nav.walkable(u.x, u.z) || !nav.connected(u.x, u.z, h0.x, h0.z));
    check('2 on walkable ground', bad.length === 0, bad.map(u => u.slot).join(' '));
    const offRoad = units.filter(u => TYPES[u.type].march > 0 && u.squad === null && nav.kind(u.x, u.z) !== N.ROAD);
    check('2 vehicles on roads', offRoad.length === 0, offRoad.map(u => u.slot).join(' '));
    let spread = 0;
    for (const s of R.SLOTS.filter(s => s.squad)) {
        const m = units.filter(u => u.squad === s.id);
        for (const a of m) for (const b of m) spread = Math.max(spread, Math.hypot(a.x - b.x, a.z - b.z));
    }
    check('2 squads together', spread <= 2 * R.SQUAD_SPREAD + 1e-9, `widest squad ${f1(spread)} u`);
    // within the spawn radius (+ a cell); a vehicle takes the nearest road, which may lie farther (≤ 80 u)
    const far = units.filter(u => Math.hypot(u.x - u.homeX, u.z - u.homeZ) > (TYPES[u.type].march > 0 && u.squad === null ? 80 : 40 + 3));
    check('2 near their hotspots', far.length === 0, far.map(u => u.slot).join(' '));
}

// ---- 3 patrol ------------------------------------------------------------------------------------------------------
{
    const st = fresh(), { nav, units } = st, TICKS = 120 * 60;
    let blocked = 0, stray = 0, fast = 0, onRoad = 0, vehicleTicks = 0, squadMax = 0;
    for (let i = 0; i < TICKS; i++) {
        tickArmy(st);
        for (const u of units) {
            if (!u.alive) continue;
            const T = TYPES[u.type];
            if (!nav.walkable(u.x, u.z)) blocked++;
            if (Math.hypot(u.x - u.homeX, u.z - u.homeZ) > u.beat + R.SQUAD_SPREAD + 2 * nav.cell + 40) stray++;
            if (Math.hypot(u.x - u.prevX, u.z - u.prevZ) > Math.max(T.march, T.retreat.speed) / 60 + 1e-9) fast++;
            if (T.march > 0 && u.squad === null) { vehicleTicks++; if (nav.kind(u.x, u.z) === N.ROAD) onRoad++; }
        }
        if (i > 60 * 60) for (const s of R.SLOTS.filter(s => s.squad)) {   // after a minute: legs have synced
            const m = units.filter(u => u.squad === s.id);
            for (const a of m) for (const b of m) squadMax = Math.max(squadMax, Math.hypot(a.x - b.x, a.z - b.z));
        }
    }
    const lazy = units.filter(u => TYPES[u.type].march > 0 && u.leg < 3);
    check('3 never on blocked ground', blocked === 0, `${blocked} unit-ticks`);
    check('3 every mover walks legs', lazy.length === 0, `fewest legs ${Math.min(...units.filter(u => TYPES[u.type].march > 0).map(u => u.leg))}` + (lazy.length ? ': ' + lazy.map(u => u.slot).join(' ') : ''));
    check('3 stays on its beat', stray === 0, `${stray} unit-ticks past beat + 40 u`);
    check('3 speeds', fast === 0, `${fast} too-fast steps`);
    check('3 squads stay together', squadMax < 25, `widest squad ${f1(squadMax)} u`);
    check('3 vehicles keep to roads', onRoad / vehicleTicks > 0.75, `${(100 * onRoad / vehicleTicks).toFixed(0)} % of vehicle ticks on a road`);
}

// ---- 4 bombs -------------------------------------------------------------------------------------------------------
{
    const nav = makeNav();
    // a squad on the plaza, an SUV 15 u away, nothing else
    const sq = [0, 1, 2].map(i => R.makeUnit('Q1' + 'abc'[i], i, 'trooper', i - 1, 2, 0, 'Q1', 0, 0));
    const tank = R.makeUnit('S1', 3, 'suv', 15, 0, Math.PI, null, 15, 0);
    const units = [...sq, tank];
    const { kills, hits } = R.applyImpact(units, 0, 0, 0, 1);
    check('4 a bomb on a squad kills it', sq.every(u => !u.alive) && kills.length === 3, `${kills.length} kills`);
    check('4 an SUV at 15 u survives and backs off', tank.alive && hits.includes(tank) && tank.state === 'retreat'
        && tank.hp === TYPES.suv.hp - R.DAMAGE, `hp ${tank.hp}`);
    const x0 = tank.x;
    for (let t = 2; t < 2 + 60 * 3; t++) R.stepUnits(units, [], t, nav);
    check('4 the retreat goes away from the bomb', tank.x > x0 + 5 && tank.state === 'idle', `moved ${f1(tank.x - x0)} u, ended '${tank.retreatEnd}'`);

    // against the thin wall x 20..26 (blocked with the margin from 18.5): an SUV at x 16 hit from x −8 stops before it
    const wallTank = R.makeUnit('S3', 0, 'suv', 16, -28, 0, null, 16, -28);
    R.applyImpact([wallTank], -8, -28, 0, 1);
    for (let t = 2; t < 2 + 180; t++) R.stepUnits([wallTank], [], t, nav);
    check('4 a retreat stops at a building', wallTank.alive && wallTank.retreatEnd === 'edge' && nav.walkable(wallTank.x, wallTank.z)
        && wallTank.x < 18.5, `stopped at x ${f1(wallTank.x)}, ended '${wallTank.retreatEnd}'`);

    // the near zone of a live aim (yaw 0: toward the viewer is +z) stops a unit backing into it
    // aim at (0, −80): its near zone reaches z −54.9; an SUV at z −50 hit from z −26 backs into it
    const t2 = R.makeUnit('S2', 0, 'suv', 0, -50, 0, null, 0, -50);
    R.applyImpact([t2], 0, -26, 0, 1);
    for (let t = 2; t < 2 + 150; t++) R.stepUnits([t2], [{ x: 0, z: -80, yaw: 0 }], t, nav);
    check('4 a live aim\'s near zone stops a retreat', t2.retreatEnd === 'zone', `ended '${t2.retreatEnd}' at z ${f1(t2.z)}`);
}

// ---- 5 refill ------------------------------------------------------------------------------------------------------
{
    const st = fresh(), { nav, units } = st;
    for (let i = 0; i < 300; i++) tickArmy(st);
    const q1 = units.find(u => u.squad === 'Q1');
    const dead = R.applyImpact(units, q1.x, q1.z, 0, st.tick + 1).kills;   // on squad Q1 at the plaza
    // a reticle live on every gate for 20 s: no wave meanwhile
    for (let i = 0; i < 20 * 60; i++) tickArmy(st, GATES.map(g => ({ x: g.x, z: g.z, yaw: 0 })));
    check('5 held while every gate is under a reticle', st.waves.length === 0 && dead.length >= 3, `${dead.length} dead, ${st.waves.length} waves`);
    {   // under steady fire elsewhere they still come back, by the gates away from it
        const s2 = fresh(), aim = { x: GATES[0].x, z: GATES[0].z, yaw: 0 };
        for (let i = 0; i < 300; i++) tickArmy(s2);
        const k2 = R.applyImpact(s2.units, aim.x, aim.z, 0, s2.tick + 1).kills, q2 = s2.units.find(u => u.squad === 'Q1' && u.alive);
        if (q2) k2.push(...R.applyImpact(s2.units, q2.x, q2.z, 0, s2.tick + 1).kills);
        for (let i = 0; i < 20 * 60; i++) tickArmy(s2, [aim]);
        const e2 = s2.waves.flat();
        check('5 waves come under steady fire, clear of it', k2.length >= 3 && e2.length === k2.length && e2.every(e => Math.hypot(e.x - aim.x, e.z - aim.z) >= 40),
            `${k2.length} dead, ${e2.length} back`);
    }
    for (let i = 0; i < 10 * 60; i++) tickArmy(st);
    const back = dead;
    const entries = st.waves.flat();
    const nearGates = entries.every(e => { const u = units[e.index]; const g = R.gateFor(u, GATES, 0);
        return GATES.some(q => q.x === e.x && q.z === e.z) && (Math.hypot(e.x - u.homeX, e.z - u.homeZ) <= R.GATE_REACH || (g.x === e.x && g.z === e.z)); });
    const squadOneGate = R.SLOTS.filter(s => s.squad).every(s => new Set(entries.filter(e => units[e.index].squad === s.id).map(e => e.x + ',' + e.z)).size <= 1);
    check('5 a wave once the sky is clear', st.waves.length >= 1 && back.every(u => u.alive), `${st.waves.length} waves, ${back.filter(u => u.alive).length}/${back.length} back`);
    check('5 at gates near their beats', nearGates && squadOneGate, entries.map(e => `${e.slot}@${e.x},${e.z}`).join(' '));
    for (let i = 0; i < 120 * 60; i++) tickArmy(st);
    const home = back.filter(u => Math.hypot(u.x - u.homeX, u.z - u.homeZ) <= u.beat + 10);
    check('5 they walk back to their beat', home.length === back.length && back.every(u => nav.walkable(u.x, u.z)), `${home.length}/${back.length} on their beat after 2 min`);
}

// ---- 6 pockets -----------------------------------------------------------------------------------------------------
{
    const nav = makeNav();
    check('6 the island is a pocket', nav.walkable(ISLAND.x, ISLAND.z) && !nav.connected(0, 0, ISLAND.x, ISLAND.z) && nav.connected(0, 0, 150, -150));
    let searched = 0;
    const spy = Object.create(nav);
    spy.findPath = (...a) => { searched++; return nav.findPath(...a); };
    // a trooper whose beat is the island: every leg is refused without A*
    const u = R.makeUnit('Q1a', 0, 'trooper', -60, 60, 0, 'Q1', ISLAND.x, ISLAND.z);
    u.beat = 6;
    for (let t = 1; t < 60 * 10; t++) R.stepUnits([u], [], t, spy);
    check('6 no search into a pocket', searched === 0 && u.state === 'idle' && u.leg > 3, `${u.leg} legs refused, ${searched} searches`);
    const p = nav.findPath(-170, 110, -50, 110);
    let wet = 0;
    for (let i = 1; p && i < p.length; i++) if (!nav.clear(p[i - 1][0], p[i - 1][1], p[i][0], p[i][1])) wet++;
    check('6 paths go round the lake', p && wet === 0, `${p ? p.length : 0} points`);
}

// ---- 7 determinism -------------------------------------------------------------------------------------------------
{
    const run = () => {
        const st = fresh();
        for (let i = 0; i < 600; i++) {
            if (i % 120 === 30) R.applyImpact(st.units, st.units[(i / 30) % 40].x, st.units[(i / 30) % 40].z, 0.3 * i, st.tick + 1);
            tickArmy(st, i % 240 < 60 ? [{ x: 0, z: 0, yaw: 0.5 }] : []);
        }
        for (let i = 0; i < 3000; i++) tickArmy(st);
        return JSON.stringify({ units: st.units, waves: st.waves });
    };
    const a = run(), b = run();
    check('7 determinism', a === b, `${a.length} bytes of state`);
}

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
