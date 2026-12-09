// Node test of the campus buildings as targets (js/entities/buildingRules.js) and the footprint geometry it uses
// (js/entities/campusNav.js), no browser needed:
//   node tools/test_buildings.mjs
// Random numbers and clocks throw for the whole run. Checks, one line each (exit 1 on any FAIL):
//   1 geometry   convex hull, area, centroid and the distance to a footprint (0 inside, exact outside)
//   2 hit points HP from size, clamped to 300..3000; score = HP / 10
//   3 blast      full damage inside the footprint and within 4 u of it, none from 18 u, linear between; once per bomb
//   4 collapse   a building falls at 0 HP (rubble, fell tick, score once), takes no more damage, rebuilds after
//                REBUILD_TICKS at full HP; standing() counts
//   5 bombs      bombs to bring down a villa, the long hall and the tower: 1, 4, 6

const thrower = name => () => { throw new Error(`${name} called (forbidden in the building rules)`); };
Math.random = thrower('Math.random');
Date.now = thrower('Date.now');
globalThis.performance.now = thrower('performance.now');

const B = await import('../js/entities/buildingRules.js');
const N = await import('../js/entities/campusNav.js');

let failures = 0;
function check(name, ok, detail = '') {
    if (!ok) failures++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
}
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const record = (id, hull, top) => { const c = N.polygonCentroid(hull); return { id, label: id, group: 'test', hull, top, area: N.polygonArea(hull), cx: c.x, cz: c.z }; };

// ---- 1 geometry ----------------------------------------------------------------------------------------------
{
    const hull = N.convexHull([[0, 0], [10, 0], [10, 6], [0, 6], [5, 3], [2, 1], [10, 0]]);
    const c = N.polygonCentroid(hull);
    check('1 hull, area, centroid', hull.length === 4 && N.polygonArea(hull) === 60 && Math.abs(c.x - 5) < 1e-9 && Math.abs(c.z - 3) < 1e-9,
        `${hull.length} corners, area ${N.polygonArea(hull)}, centroid ${c.x}, ${c.z}`);
    const d = [N.polygonDistance(hull, 5, 3), N.polygonDistance(hull, 13, 3), N.polygonDistance(hull, 13, 10), N.polygonDistance(hull.slice().reverse(), 5, -2)];
    check('1 distance to a footprint', d[0] === 0 && d[1] === 3 && Math.abs(d[2] - 5) < 1e-9 && d[3] === 2, d.map(v => v.toFixed(2)).join(' '));
}

// ---- 2 hit points --------------------------------------------------------------------------------------------
{
    const small = B.buildingHp(100, 4), dorm = B.buildingHp(600, 12), huge = B.buildingHp(8000, 40);
    check('2 hp from size', small === B.HP_MIN && dorm === Math.round(200 + 600 * 12 / 50) && huge === B.HP_MAX, `${small} / ${dorm} / ${huge}`);
    check('2 score', B.buildingScore(1078) === 108 && B.buildingScore(300) === 30);
}

// ---- 3 blast -------------------------------------------------------------------------------------------------
{
    const [b] = B.makeBuildings([record('blk', rect(0, 0, 20, 10), 10)]);
    const at = d => B.blastDamage(b, 20 + d, 5).damage;
    check('3 falloff', B.blastDamage(b, 10, 5).damage === B.B_DAMAGE && at(B.B_FULL) === B.B_DAMAGE && at(B.B_ZERO) === 0
        && Math.abs(at(11) - B.B_DAMAGE * (B.B_ZERO - 11) / (B.B_ZERO - B.B_FULL)) < 1e-9,
        `inside ${B.blastDamage(b, 10, 5).damage}, at 4 u ${at(4)}, at 11 u ${at(11).toFixed(1)}, at 18 u ${at(18)}`);
    let mono = true, prev = Infinity;
    for (let d = 0; d <= 30; d += 0.5) { const v = at(d); mono &&= v <= prev; prev = v; }
    check('3 monotone', mono);
    const bs = B.makeBuildings([record('a', rect(0, 0, 20, 10), 100), record('b', rect(26, 0, 46, 10), 100)]);   // 600 HP each
    const r = B.applyBlast(bs, 23, 5, 1);   // between the two, 3 u from each: both take full damage once
    check('3 once per bomb, every building', r.hits.length === 2 && bs.every(b => b.maxHp - b.hp === B.B_DAMAGE) && r.destroyed.length === 0,
        bs.map(b => `${b.id} ${b.hp}/${b.maxHp}`).join(', '));
}

// ---- 4 collapse and rebuild ----------------------------------------------------------------------------------
{
    const bs = B.makeBuildings([record('small', rect(0, 0, 10, 10), 5), record('far', rect(200, 200, 210, 210), 5)]);
    const s = bs[0];
    const r1 = B.applyBlast(bs, 5, 5, 100);
    check('4 a small block falls to one bomb', !s.alive && s.state === 'rubble' && s.hp === 0 && s.fellTick === 100
        && r1.destroyed.length === 1 && r1.score === B.buildingScore(s.maxHp), `score ${r1.score}`);
    const r2 = B.applyBlast(bs, 5, 5, 101);
    check('4 rubble takes no more damage', r2.destroyed.length === 0 && r2.hits.length === 0 && r2.score === 0 && s.hp === 0);
    check('4 standing count', B.standing(bs) === 1);
    let rebuilt = [];
    for (let t = 101; t < 100 + B.REBUILD_TICKS; t++) rebuilt = rebuilt.concat(B.stepBuildings(bs, t));
    const early = rebuilt.length;
    rebuilt = B.stepBuildings(bs, 100 + B.REBUILD_TICKS);
    check('4 rebuilt after REBUILD_TICKS', early === 0 && rebuilt.length === 1 && s.alive && s.hp === s.maxHp && s.state === 'standing'
        && s.rebuiltTick === 100 + B.REBUILD_TICKS && B.standing(bs) === 2, `${B.REBUILD_TICKS / 60} s`);
}

// ---- 5 bombs to bring buildings down -------------------------------------------------------------------------
{
    // the campus's sizes (area, top): villa A 317 m² × 12.7 m, the hall 4023 × 15.4, the tower 2602 × 42
    const cases = [['villa', rect(0, 0, 17.8, 17.8), 12.7], ['hall', rect(0, 0, 134.1, 30), 15.4], ['tower', rect(0, 0, 51.01, 51.01), 42]];
    const out = cases.map(([id, hull, top]) => {
        const [b] = B.makeBuildings([record(id, hull, top)]);
        let n = 0;
        while (b.alive && n < 20) { B.applyBlast([b], b.cx, b.cz, n); n++; }
        return [id, b.maxHp, n];
    });
    check('5 bombs to fall', out[0][2] === 1 && out[1][2] === 4 && out[2][2] === 6,
        out.map(([id, hp, n]) => `${id} ${hp} HP: ${n}`).join(', '));
}

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
