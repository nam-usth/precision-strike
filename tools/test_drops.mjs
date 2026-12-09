// Node test of the old attack profiles (js/entities/dropProfiles.js) in the single-strike ability, no browser:
//   node tools/test_drops.mjs
// Random numbers and clocks throw for the whole run. For every technique, θ 15..60 and 8 camera yaws:
//   1 release   a LaneMover on the path reaches the release vertex on step path.releaseTick, at the solved point
//   2 fall      the bomb starts at the release vertex, lands exactly on the aim (y 0) at τ = N, never below the
//               ground before; the correction to the ballistic arc stays under 4 u
//   3 flight    the fighter stays above 20 u up to its release and above 15 u after it; the path is long enough
//               to fly on AFTER the impact
//   4 ability   StrikeAbility with opts.technique: one lane, impactTicks = R + N, the fighter spawns in tick 1
//   5 same      the same inputs give the same lane (determinism)
const thrower = name => () => { throw new Error(`${name} called (forbidden)`); };
Math.random = thrower('Math.random');
Date.now = thrower('Date.now');
globalThis.performance.now = thrower('performance.now');

const D = await import('../js/entities/dropProfiles.js');
const P = await import('../js/entities/strikePlan.js');
const { StrikeAbility } = await import('../js/entities/ability.js');

let failures = 0;
function check(name, ok, detail = '') {
    if (!ok) failures++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
}

const OLD = D.TECHNIQUES.filter(t => t !== 'sc2');
const worst = { release: 0, land: 0, miss: 0, minPre: Infinity, minPost: Infinity, short: 0, below: 0 };
let lanes = 0;
for (const tech of OLD) for (let th = 15; th <= 60; th += 5) for (let k = 0; k < 8; k++) {
    const yaw = k * Math.PI / 4 + 0.3;
    const base = P.planStrike({ x: 40 * k - 100, z: -200 + 13 * k }, yaw, { offsets: [[0, 0]] }).plan[0];
    const L = D.profileLane(base, tech, th), path = L.path;
    lanes++;
    // 1 release on a whole tick
    const m = new P.LaneMover(path.points, path.speed, path.releaseIndex), p = { x: 0, y: 0, z: 0 };
    let relStep = -1;
    for (let s = 1; s <= path.releaseTick + 2; s++) if (m.step()) { relStep = s; break; }
    m.position(p);
    const rp = path.points[path.releaseIndex];
    worst.release = Math.max(worst.release, relStep === path.releaseTick ? Math.hypot(p.x - rp.x, p.y - rp.y, p.z - rp.z) : Infinity);
    // 2 the fall
    const b0 = P.bombAt(L, 0, {}), bN = P.bombAt(L, L.fall.N, {});
    worst.land = Math.max(worst.land, Math.hypot(b0.x - rp.x, b0.y - rp.y, b0.z - rp.z), Math.hypot(bN.x - L.aim.x, bN.y, bN.z - L.aim.z));
    worst.miss = Math.max(worst.miss, L.fall.miss);
    for (let t = 0; t < L.fall.N; t++) if (P.bombAt(L, t, {}).y < 0) worst.below++;
    // 3 the flight
    let len = 0;
    for (let i = 0; i + 1 < path.points.length; i++) {
        const a = path.points[i], c = path.points[i + 1];
        if (i < path.releaseIndex) worst.minPre = Math.min(worst.minPre, a.y); else worst.minPost = Math.min(worst.minPost, a.y);
        if (i >= path.releaseIndex) len += Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z);
    }
    if (len < path.speed * (L.fall.N + 40)) worst.short++;
}
check('1 release on its tick, at the vertex', worst.release < 1e-6, `${lanes} lanes, worst ${worst.release.toExponential(1)} u`);
check('2 bomb from the release onto the aim', worst.land < 1e-9 && worst.below === 0, `worst ${worst.land.toExponential(1)} u, ${worst.below} ticks below ground`);
check('2 correction to the ballistic arc', worst.miss < 4, `largest ${worst.miss.toFixed(2)} u`);
check('3 altitude', worst.minPre >= 20 && worst.minPost >= 15, `lowest ${worst.minPre.toFixed(1)} u before the release, ${worst.minPost.toFixed(1)} u after`);
check('3 the fighter flies on past the impact', worst.short === 0, `${worst.short} short lanes`);

// 4 inside the ability (a fake game: reticles and fighters recorded)
{
    const spawned = [];
    const game = { reticlePool: { acquire: () => ({}) }, spawnFighter: (lane, squad) => { spawned.push({ lane, squad, tick: ab.ticks }); return {}; } };
    const ab = new StrikeAbility(game, { x: 10, z: -150 }, 0.7, { offsets: [[0, 0]], technique: 'dive-glide', angle: 45 });
    const l = ab.plan[0];
    while (ab.step()) { /* run it out */ }
    check('4 ability with a technique', ab.count === 1 && ab.plan.length === 1 && l.technique === 'dive-glide'
        && ab.impactTicks[0] === l.releaseTick + l.fall.N && spawned.length === 1 && spawned[0].tick === 1 && ab.ticks === ab.impactTicks[0] + 60,
        `R ${l.releaseTick}, N ${l.fall.N}, impact tick ${ab.impactTicks[0]} (${(ab.impactTicks[0] / 60).toFixed(2)} s)`);
    let bad = null;
    try { new StrikeAbility(game, { x: 0, z: 0 }, 0, { technique: 'nope' }); } catch (e) { bad = e; }
    check('4 unknown technique throws', bad !== null);
    const times = OLD.map(t => { const a = new StrikeAbility(game, { x: 0, z: -200 }, 0, { offsets: [[0, 0]], technique: t, angle: 30 }); return `${t} ${(a.impactTicks[0] / 60).toFixed(2)} s`; });
    console.log('     click to impact at θ 30: ' + times.join(', '));
}

// 5 determinism
{
    const base = P.planStrike({ x: 5, z: -60 }, 1.1, { offsets: [[0, 0]] }).plan[0];
    const a = D.profileLane(base, 'toss', 40), b = D.profileLane(base, 'toss', 40);
    const j = l => JSON.stringify({ p: l.path.points, f: Array.from(l.fall.track), t: [l.releaseTick, l.impactTick] });
    check('5 same inputs, same lane', j(a) === j(b));
}

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
