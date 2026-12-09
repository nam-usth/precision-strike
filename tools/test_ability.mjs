// test_ability.mjs — the Precision Strike ability, replayed tick by tick in node (ABILITY_SPEC 8.1).
//   node tools/test_ability.mjs
// Drives the real StrikeAbility (js/entities/ability.js) and the pure plan (js/entities/strikePlan.js) with a fake
// game that follows the game's tick order (I-11): abilities → aircraft → bombs (a landed bomb stays one tick) →
// released bombs join → reticle pool. Stub reticles come from a fake game.reticlePool; spawnFighter pushes a stub
// fighter flown by a LaneMover on lanePath(lane), which calls releaseBomb when the mover's step() returns true;
// releaseBomb pushes a stub bomb that follows bombAt and reports its landing on tau = FALL_TICKS.
// Cases: the fixed click P = (0, 0) at yaw 0, 8 corner and edge clicks, and 500 clicks from a local mulberry32
// (centre uniform in ±500 u, yaw uniform in [0, 2π)).
// Expected numbers are typed here from ABILITY_SPEC 1.1 and 3.2, never read from the module, so a perturbed
// constant fails. The lane and fall numbers are those of the judged round-1 refit (notes_ability.md, "Round 1
// fixes"): ALTITUDE 64, HEADINGS_DEG [25, 25, 28, 26.5, 25], LANE_SIDE per lane [1, 9, 6, 10, 3] and the bomb's
// downward speed off the pylon BOMB_VY0 2.4 u/tick. THREE is a throwing global, and Math.random, Date.now and performance.now throw while the
// modules load, plan and replay (I-12). Prints one line per check; exits 1 on any failure.

const ROOT = new URL('../', import.meta.url);

// ---------------------------------------------------------------- expected values (ABILITY_SPEC 1.1, 3.2)
const SPEC = {
    TICK_HZ: 60,
    AIM_OFFSETS: [[-35.8, -4.4], [-13.8, 34.6], [13.2, -4.4], [27.2, 33.6], [9.2, -59.4]],
    CADENCE_TICKS: [0, 48, 91, 122, 190],
    HEADINGS_DEG: [25, 25, 28, 26.5, 25],
    FIRST_IMPACT_TICKS: 90,
    ALTITUDE: 64,
    SPEED: 3,
    FALL_TICKS: 24,
    WARP_IN_TICKS: 48,
    WARP_OUT_TICKS: 24,
    LANE_TICKS: 100,
    PYLON: [0, -2.2, 1.5],
    BOMB_VY0: 2.4,
    LANE_SIDE: [1, 9, 6, 10, 3],
    RETICLE_RADIUS: 24,
    AIM_LIMIT: 470,
};
const IMPACT_TICKS = [90, 138, 181, 212, 280];
const LEAD = 0.8 * 3 * 24;   // RELEASE_LEAD by its formula
// derived constants: [value by the spec's formula, the table's decimal (for reading, 7 digits)]
const DERIVED = {
    RELEASE_LEAD: [LEAD, 57.6],
    PAST_AIM: [3 * 24 - LEAD, 14.4],
    BOMB_S0: [-LEAD + 1.5, -56.1],
    BOMB_Y0: [64 - 2.2, 61.8],
    BOMB_AH: [2 * (3 * 24 + (-LEAD + 1.5)) / (24 * 24), 0.0552083],
    BOMB_G: [2 * (64 - 2.2 - 2.4 * 24) / (24 * 24), 0.0145833],
};
const FUNCS = ['laneFrame', 'clampCenter', 'planStrike', 'fighterAt', 'bombAt', 'lanePath', 'LaneMover'];
const LANE_FIELDS = ['index', 'aim', 'dir', 'headingDeg', 'azimuth', 'spawnTick', 'releaseTick', 'impactTick', 'warpOutTick'];
const BOMB_V0 = 3, BOMB_V24 = 1.675;   // u/tick, speed along the lane at the release and at the impact
const BOMB_VY0 = 2.4;                  // u/tick, vertical speed (down) at the release
const BOMB_VY24 = 2 * 61.8 / 24 - 2.4; // u/tick, vertical speed (down) at the impact (2.75)
const REPORT_TICKS = 60;               // the ability is dropped at I_5 + 60
const MAX_TICKS = 420;                 // replay bound
const TOL = { pos: 1e-9, dir: 1e-9, deg: 1e-6, frame: 1e-12, rel: 1e-12, table: 5e-7, speed: 1e-6 };

// ---------------------------------------------------------------- traps (I-12, I-2)
const real = { random: Math.random, dateNow: Date.now, perfNow: performance.now };
const trapHits = [];
const trap = name => () => { trapHits.push(name); throw new Error(`${name} called`); };
function arm() { Math.random = trap('Math.random'); Date.now = trap('Date.now'); performance.now = trap('performance.now'); }
function disarm() { Math.random = real.random; Date.now = real.dateNow; performance.now = real.perfNow; }
Object.defineProperty(globalThis, 'THREE', { configurable: true, get() { trapHits.push('THREE'); throw new Error('THREE touched'); } });

arm();
let SP, StrikeAbility;
try {
    SP = await import(new URL('js/entities/strikePlan.js', ROOT));
    ({ StrikeAbility } = await import(new URL('js/entities/ability.js', ROOT)));
} catch (e) {
    disarm();
    console.log(`FAIL load: ${e && e.message}`);
    console.log('FAIL');
    process.exit(1);
}

// ---------------------------------------------------------------- result bookkeeping
const CHECKS = [
    ['0', 'constants'], ['1', 'cadence'], ['2', 'aims'], ['3', 'bomb'], ['4', 'fighter'],
    ['5', 'warp'], ['6', 'lifetime'], ['7', 'determinism'], ['X', 'exceptions'],
];
const R = Object.fromEntries(CHECKS.map(([id, name]) => [id, { name, worst: new Map(), notes: [], fails: [], nfail: 0 }]));
function bad(id, msg) { const r = R[id]; r.nfail++; if (r.fails.length < 3) r.fails.push(msg); }
function ok(id, cond, msg) { if (!cond) bad(id, msg); }
function err(id, label, e, tol, ctx) {
    const r = R[id], prev = r.worst.get(label);
    if (prev === undefined || Number.isNaN(e) || e > prev) r.worst.set(label, e);
    if (!(e <= tol)) bad(id, `${label} ${fmt(e)} > ${tol} (${ctx})`);
}
const fmt = v => (typeof v === 'number' ? (v === 0 ? '0' : Math.abs(v) >= 1e-3 && Math.abs(v) < 1e4 ? String(+v.toPrecision(4)) : v.toExponential(1)) : String(v));

// ---------------------------------------------------------------- independent geometry (ABILITY_SPEC conventions)
const DEG = Math.PI / 180;
const frameOf = yaw => {
    const right = [Math.cos(yaw), -Math.sin(yaw)], toward = [Math.sin(yaw), Math.cos(yaw)];
    return { right, toward, north: [-toward[0], -toward[1]] };
};
const headingOf = (k, f) => {
    const h = SPEC.HEADINGS_DEG[k] * DEG;
    return [Math.cos(h) * f.north[0] + Math.sin(h) * f.right[0], Math.cos(h) * f.north[1] + Math.sin(h) * f.right[1]];
};
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const degEastOfNorth = (dx, dz, f) => Math.atan2(dx * f.right[0] + dz * f.right[1], dx * f.north[0] + dz * f.north[1]) / DEG;
const angleBetween = (a, b) => Math.atan2(Math.abs(a[0] * b[1] - a[1] * b[0]), a[0] * b[0] + a[1] * b[1]);

function mulberry32(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ---------------------------------------------------------------- fake game (I-3, I-11)
class StubFighter {
    constructor(game, lane, squad) {
        this.game = game;
        this.lane = lane;
        this.squad = squad;
        this.path = SP.lanePath(lane);
        this.mover = new SP.LaneMover(this.path.points, this.path.speed, this.path.releaseIndex);
        this.createdTick = game.tickNo;
        this.removedTick = null;
        this.releaseTicks = [];
        this.speeds = [];
        this.track = [this.mover.position({ x: 0, y: 0, z: 0 })];   // j = 0: the spawn pose
    }
    step() {
        const released = this.mover.step();
        this.speeds.push(this.mover.speed);
        this.track.push(this.mover.position({ x: 0, y: 0, z: 0 }));
        if (released) { this.releaseTicks.push(this.game.tickNo); this.game.releaseBomb(this); }
        return !this.mover.done;
    }
}

class StubBomb {
    constructor(game, fighter) {
        this.game = game;
        this.lane = fighter.lane;
        this.createdTick = game.tickNo;
        this.fighterPos = { ...fighter.track[fighter.track.length - 1] };
        this.ticks = 0;
        this.landed = false;
        this.removedTick = null;
        this.samples = [SP.bombAt(this.lane, 0)];
    }
    step() {
        const tau = ++this.ticks;
        const p = SP.bombAt(this.lane, tau);
        this.samples.push(p);
        return tau >= SP.FALL_TICKS ? { x: p.x, z: p.z, frac: 1 } : null;
    }
}

function stepAll(list, step, onRemove) {
    let w = 0;
    for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (step(e)) list[w++] = e; else if (onRemove) onRemove(e);
    }
    list.length = w;
}

function replay(center, yaw) {
    const game = { tickNo: 0, simTime: 0, aircraft: [], bombs: [], _released: [] };
    const log = { fighters: [], bombs: [], impacts: [], steps: [], inFlight: [], live: [], acquired: [], disposed: 0, dropTick: null };
    game.reticlePool = {
        live: [],
        acquire(x, z, impactTick) {
            const r = { x, z, impactTick, tick: game.tickNo, t: 0, step() { return ++this.t < this.impactTick + 10; } };
            log.acquired.push(r);
            this.live.push(r);
            return r;
        },
        step() { stepAll(this.live, r => r.step()); },
    };
    game.spawnFighter = (lane, squad) => { const f = new StubFighter(game, lane, squad); game.aircraft.push(f); log.fighters.push(f); return f; };
    game.releaseBomb = fighter => { const b = new StubBomb(game, fighter); game._released.push(b); log.bombs.push(b); return b; };
    game._detonate = (bomb, x, z, frac) => log.impacts.push({ tick: game.tickNo, index: bomb.lane.index, x, z, frac, y: bomb.samples[bomb.ticks].y });

    const ability = new StrikeAbility(game, { x: center.x, y: 0, z: center.z }, yaw);
    log.inFlight0 = ability.inFlight;
    log.reticlesAtClick = ability.reticles.slice();
    const abilities = [ability];
    for (let n = 1; n <= MAX_TICKS; n++) {
        game.tickNo = n;
        stepAll(abilities, a => { const r = a.step(); log.steps.push(r); log.inFlight.push(a.inFlight); return r; },
            a => { log.dropTick = n; log.aircraftAtDrop = a.aircraft.slice(); log.disposed++; a.dispose(); });
        stepAll(game.aircraft, f => f.step(), f => { f.removedTick = n; });
        stepAll(game.bombs, b => {
            if (b.landed) return false;
            const hit = b.step();
            if (hit) { b.landed = true; game._detonate(b, hit.x, hit.z, hit.frac); }
            return true;
        }, b => { b.removedTick = n; });
        for (const b of game._released) game.bombs.push(b);
        game._released.length = 0;
        game.reticlePool.step();
        if (abilities.length) log.live.push(ability.liveAims([]).map(a => ({ ...a })));   // the army's view, after the impacts
        game.simTime += 1 / 60;
        if (!abilities.length && !game.aircraft.length && !game.bombs.length && n > IMPACT_TICKS[4] + REPORT_TICKS) break;
    }
    return { ability, log };
}

// ---------------------------------------------------------------- 0: constants
for (const [name, want] of Object.entries(SPEC)) {
    const got = SP[name];
    ok('0', JSON.stringify(got) === JSON.stringify(want), `${name} = ${JSON.stringify(got)}, spec ${JSON.stringify(want)}`);
}
for (const [name, [formula, table]] of Object.entries(DERIVED)) {
    const got = SP[name];
    err('0', 'derived-vs-formula(rel)', Math.abs(got - formula) / Math.max(1, Math.abs(formula)), TOL.rel, name);
    err('0', 'derived-vs-table', Math.abs(got - table), TOL.table, name);
}
for (const name of FUNCS) ok('0', typeof SP[name] === 'function', `${name} is not exported`);
ok('0', typeof StrikeAbility === 'function', 'StrikeAbility is not exported');

// ---------------------------------------------------------------- cases
const rnd = mulberry32(0x5717ce);
const cases = [{ x: 0, z: 0, yaw: 0, fixed: true }];
for (const [x, z, yaw] of [[500, 500, 0], [-500, -500, 0], [500, -500, 1.1], [-500, 500, 2.3], [470, 0, 0], [0, -470, Math.PI],
    [-480, 3, 4.0], [12, 499.5, 5.5]]) cases.push({ x, z, yaw });
for (let i = 0; i < 500; i++) cases.push({ x: (rnd() * 2 - 1) * 500, z: (rnd() * 2 - 1) * 500, yaw: rnd() * 2 * Math.PI });

let clamped = 0, fixedInfo = '';
const PLANS_JSON = [];

for (const [ci, cs] of cases.entries()) {
    const ctx = `case ${ci} (${fmt(cs.x)}, ${fmt(cs.z)}, yaw ${fmt(cs.yaw)})`;
    try {
        const f = frameOf(cs.yaw);

        // ---- 2: clamp and aims (independent of the module)
        const rot = SPEC.AIM_OFFSETS.map(([ox, oz]) => [ox * f.right[0] + oz * f.toward[0], ox * f.right[1] + oz * f.toward[1]]);
        const shift = axis => {
            const v = rot.map(o => (axis ? cs.z : cs.x) + o[axis]);
            return Math.max(0, -SPEC.AIM_LIMIT - Math.min(...v)) - Math.max(0, Math.max(...v) - SPEC.AIM_LIMIT);
        };
        const sx = shift(0), sz = shift(1);
        const c = SP.clampCenter({ x: cs.x, z: cs.z }, cs.yaw);
        if (sx === 0 && sz === 0) ok('2', c.x === cs.x && c.z === cs.z, `clampCenter not the identity when the pattern fits, ${ctx}`);
        else {
            clamped++;
            err('2', 'clamp-shift', dist2([c.x, c.z], [cs.x + sx, cs.z + sz]), TOL.pos, ctx);
            for (const [axis, s] of [[0, sx], [1, sz]]) {
                if (s === 0) { ok('2', (axis ? c.z : c.x) === (axis ? cs.z : cs.x), `clamp moved an axis that fits, ${ctx}`); continue; }
                const v = rot.map(o => (axis ? c.z : c.x) + o[axis]);
                err('2', 'clamp-touches-limit', Math.abs((s < 0 ? Math.max(...v) : -Math.min(...v)) - SPEC.AIM_LIMIT), TOL.pos, ctx);
            }
        }
        const lf = SP.laneFrame(cs.yaw);
        err('2', 'laneFrame', Math.max(dist2([lf.right.x, lf.right.z], f.right), dist2([lf.toward.x, lf.toward.z], f.toward),
            dist2([lf.north.x, lf.north.z], f.north)), TOL.frame, ctx);

        const P = SP.planStrike({ x: cs.x, z: cs.z }, cs.yaw);
        ok('2', P.center.x === c.x && P.center.z === c.z, `planStrike centre != clampCenter, ${ctx}`);
        for (let k = 0; k < 5; k++) {
            const a = P.plan[k].aim;
            err('2', 'aim', dist2([a.x, a.z], [c.x + rot[k][0], c.z + rot[k][1]]), TOL.pos, `S${k + 1} ${ctx}`);
            ok('2', a.y === 0, `aim.y ${a.y}, ${ctx}`);
            err('2', 'aim-outside-limit', Math.max(0, Math.abs(a.x) - SPEC.AIM_LIMIT, Math.abs(a.z) - SPEC.AIM_LIMIT), TOL.pos, `S${k + 1} ${ctx}`);
        }

        // ---- 1: cadence (plan)
        ok('1', JSON.stringify(P.impactTicks) === JSON.stringify(IMPACT_TICKS), `impactTicks ${P.impactTicks}, ${ctx}`);
        ok('1', P.impactTicks[0] === SPEC.FIRST_IMPACT_TICKS &&
            JSON.stringify(P.impactTicks.map(t => t - P.impactTicks[0])) === JSON.stringify(SPEC.CADENCE_TICKS), `cadence, ${ctx}`);
        ok('1', P.count === 5 && P.plan.length === 5 && P.yaw === cs.yaw, `count/yaw, ${ctx}`);
        for (let k = 0; k < 5; k++) {
            const L = P.plan[k], I = IMPACT_TICKS[k];
            ok('1', LANE_FIELDS.every(n => n in L), `lane ${k} lacks a field of ${LANE_FIELDS}, ${ctx}`);
            ok('1', L.index === k && L.impactTick === I && L.spawnTick === I - 48 && L.releaseTick === I - 24 && L.warpOutTick === I + 24,
                `lane ${k} ticks W ${L.spawnTick} R ${L.releaseTick} I ${L.impactTick} O ${L.warpOutTick}, ${ctx}`);
        }

        // ---- 4 (plan part): heading, dir, azimuth, lanePath
        for (let k = 0; k < 5; k++) {
            const L = P.plan[k], h = headingOf(k, f);
            err('4', 'dir', dist2([L.dir.x, L.dir.z], h), TOL.pos, `S${k + 1} ${ctx}`);
            err('4', 'heading-deg', Math.abs(degEastOfNorth(L.dir.x, L.dir.z, f) - SPEC.HEADINGS_DEG[k]), TOL.deg, `S${k + 1} ${ctx}`);
            ok('4', L.headingDeg === SPEC.HEADINGS_DEG[k], `headingDeg ${L.headingDeg}, ${ctx}`);
            err('4', 'azimuth', Math.abs(L.azimuth - Math.atan2(L.dir.z, L.dir.x)), TOL.frame, ctx);
            const path = SP.lanePath(L);
            ok('4', path.points.length === 3 && path.releaseIndex === 1 && path.releaseTick === 24 && path.speed === 3 &&
                Array.isArray(path.keyPoints) && path.keyPoints.length === 0 && path.releaseVelocity.y === 0,
                `lanePath shape (points ${path.points.length}, releaseIndex ${path.releaseIndex}, releaseTick ${path.releaseTick}, speed ${path.speed}), ${ctx}`);
            err('4', 'releaseVelocity', dist2([path.releaseVelocity.x, path.releaseVelocity.z], [3 * h[0], 3 * h[1]]), TOL.pos, ctx);
            err('4', 'segment-lengths', Math.max(Math.abs(dist3(path.points[0], path.points[1]) - 72),
                Math.abs(dist3(path.points[1], path.points[2]) - 228)), TOL.pos, ctx);
            // LaneMover.position(out, ahead): fractional look-ahead and the clamp at the end (pure, fresh mover)
            const m = new SP.LaneMover(path.points, path.speed, path.releaseIndex), q = {}, e = {};
            for (let j = 0; j <= 100; j++) {
                if (j > 0) m.step();
                ok('4', m.speed === 3, `mover speed ${m.speed} at step ${j}, ${ctx}`);
                const jj = Math.min(100, j + 2.5);
                m.position(q, 7.5);
                const want = jj < 100 ? SP.fighterAt(L, L.spawnTick + jj, e) : path.points[2];
                err('4', 'mover-ahead', dist3(q, want), TOL.pos, `j ${j} ${ctx}`);
                m.position(q, 1e4);
                err('4', 'mover-ahead-clamp', dist3(q, path.points[2]), 0, ctx);
            }
            ok('4', m.done, `mover not done after 100 steps, ${ctx}`);
        }

        // ---- 5: warp windows
        for (let k = 0; k < 5; k++) ok('5', P.plan[k].spawnTick >= 0, `W_${k + 1} = ${P.plan[k].spawnTick} < 0, ${ctx}`);
        let peak = 0;
        for (let n = 0; n <= MAX_TICKS; n++) {
            const c2 = P.plan.filter(L => L.spawnTick <= n && n <= L.warpOutTick).length;
            if (c2 > peak) peak = c2;
        }
        err('5', 'max-in-window', peak, 2, ctx);

        // ---- replay through the real StrikeAbility
        const { ability, log } = replay(cs, cs.yaw);

        // ---- 7: determinism of the plan
        const j1 = JSON.stringify(SP.planStrike({ x: cs.x, z: cs.z }, cs.yaw)), j2 = JSON.stringify(SP.planStrike({ x: cs.x, z: cs.z }, cs.yaw));
        ok('7', j1 === j2, `two plans differ, ${ctx}`);
        ok('7', j1 === JSON.stringify(P), `plan differs between calls, ${ctx}`);
        ok('7', JSON.stringify({ center: ability.center, yaw: ability.yaw, count: ability.count, impactTicks: ability.impactTicks, plan: ability.plan }) === j1,
            `the ability's plan differs from planStrike's, ${ctx}`);
        PLANS_JSON.push(j1);

        // ---- 6: reticles, lifetime, inFlight, liveAims
        ok('6', log.acquired.length === 5 && log.acquired.every(r => r.tick === 0), `reticles acquired: ${log.acquired.length} (all at the click?), ${ctx}`);
        for (let k = 0; k < 5 && k < log.acquired.length; k++) {
            const r = log.acquired[k], L = P.plan[k];
            ok('6', r.x === L.aim.x && r.z === L.aim.z && r.impactTick === IMPACT_TICKS[k], `reticle ${k} at (${r.x}, ${r.z}) tick ${r.impactTick}, ${ctx}`);
            ok('6', log.reticlesAtClick[k] === r, `reticles[${k}] is not the acquired one, ${ctx}`);
        }
        const end = IMPACT_TICKS[4] + REPORT_TICKS;
        ok('6', log.steps.length === end && log.steps.slice(0, end - 1).every(v => v === true) && log.steps[end - 1] === false && log.dropTick === end,
            `step() true until tick ${end} then false: got ${log.steps.length} steps, dropped at ${log.dropTick}, last ${log.steps[log.steps.length - 1]}, ${ctx}`);
        ok('6', log.disposed === 1, `dispose() called ${log.disposed} times, ${ctx}`);
        ok('6', log.inFlight0 === true, `inFlight before the first tick: ${log.inFlight0}, ${ctx}`);
        const badFlight = log.inFlight.findIndex((v, i) => v !== (i + 1 < IMPACT_TICKS[4]));
        ok('6', badFlight < 0, `inFlight wrong at tick ${badFlight + 1}, ${ctx}`);
        let badLive = -1;
        for (let i = 0; i < log.live.length && badLive < 0; i++) {
            const n = i + 1, want = P.plan.filter(L => L.impactTick > n);
            const got = log.live[i];
            if (got.length !== want.length || got.some((a, j) => a.x !== want[j].aim.x || a.z !== want[j].aim.z || a.yaw !== cs.yaw)) badLive = n;
        }
        ok('6', badLive < 0, `liveAims wrong at tick ${badLive}, ${ctx}`);
        ok('6', log.live.length === end - 1, `liveAims recorded for ${log.live.length} ticks, ${ctx}`);
        const sentinel = { x: NaN, z: NaN, yaw: NaN }, out = [sentinel], ret = ability.liveAims(out);
        ok('6', ret === out && out[0] === sentinel, `liveAims(out) does not append to out, ${ctx}`);

        // ---- 1: replayed ticks
        ok('1', log.fighters.length === 5, `${log.fighters.length} fighters spawned, ${ctx}`);
        ok('1', log.impacts.length === 5, `${log.impacts.length} impacts, ${ctx}`);
        for (let k = 0; k < 5; k++) {
            const L = P.plan[k], I = IMPACT_TICKS[k];
            const F = log.fighters.filter(x => x.lane.index === k), B = log.bombs.filter(x => x.lane.index === k);
            const H = log.impacts.filter(x => x.index === k);
            if (F.length !== 1 || B.length !== 1 || H.length !== 1) { bad('1', `lane ${k}: ${F.length} fighters, ${B.length} bombs, ${H.length} impacts, ${ctx}`); continue; }
            const fi = F[0], bo = B[0], hi = H[0];
            ok('1', fi.createdTick === I - 48 + 1, `F${k + 1} created in tick ${fi.createdTick}, want ${I - 47}, ${ctx}`);
            ok('1', bo.createdTick === I - 24, `B${k + 1} released in tick ${bo.createdTick}, want ${I - 24}, ${ctx}`);
            ok('1', hi.tick === I && hi.frac === 1, `B${k + 1} landed in tick ${hi.tick} (frac ${hi.frac}), want ${I}, ${ctx}`);
            ok('1', bo.removedTick === I + 1, `B${k + 1} removed in tick ${bo.removedTick}, want ${I + 1}, ${ctx}`);
            ok('1', fi.squad && fi.squad.id === ability.id && fi.squad.index === k && fi.squad.count === 5, `squad ${JSON.stringify(fi.squad)}, ${ctx}`);
            ok('1', log.aircraftAtDrop && log.aircraftAtDrop[k] === fi, `ability.aircraft[${k}] is not the spawned fighter, ${ctx}`);

            // ---- 3: bomb
            const h = headingOf(k, f), A = [c.x + rot[k][0], c.z + rot[k][1]];
            ok('3', fi.releaseTicks.length === 1 && fi.releaseTicks[0] === I - 24, `F${k + 1} mover released at ticks [${fi.releaseTicks}], want ${I - 24}, ${ctx}`);
            err('3', 'landing-miss', dist2([hi.x, hi.z], A), TOL.pos, `S${k + 1} ${ctx}`);
            err('3', 'landing-y', Math.abs(hi.y), TOL.pos, `S${k + 1} ${ctx}`);
            const S = bo.samples;
            ok('3', S.length === 25, `B${k + 1} has ${S.length} samples, ${ctx}`);
            for (let t = 0; t < 24 && t + 1 < S.length; t++) {
                ok('3', S[t].y > 0, `y ${S[t].y} at tau ${t}, ${ctx}`);
                ok('3', S[t + 1].y < S[t].y, `y not decreasing at tau ${t + 1}, ${ctx}`);
                if (t > 0) {
                    const d0 = Math.hypot(S[t].x - S[t - 1].x, S[t].z - S[t - 1].z), d1 = Math.hypot(S[t + 1].x - S[t].x, S[t + 1].z - S[t].z);
                    ok('3', d1 < d0, `horizontal speed not decreasing at tau ${t + 1}, ${ctx}`);
                }
            }
            const side = SPEC.LANE_SIDE[k], left = [h[1], -h[0]];
            const hv = tau => {   // horizontal velocity [along the lane, along left(h)], symmetric difference (exact)
                const e = 1e-3, a = SP.bombAt(L, tau - e), b = SP.bombAt(L, tau + e), dx = (b.x - a.x) / (2 * e), dz = (b.z - a.z) / (2 * e);
                return [dx * h[0] + dz * h[1], dx * left[0] + dz * left[1]];
            };
            err('3', 'speed-at-release', Math.abs(hv(0)[0] - BOMB_V0), TOL.speed, ctx);
            err('3', 'speed-at-impact', Math.abs(hv(24)[0] - BOMB_V24), TOL.speed, ctx);
            err('3', 'side-closing-speed', Math.max(Math.abs(hv(0)[1] + side / 24), Math.abs(hv(24)[1] + side / 24)), TOL.speed, ctx);
            const vy = tau => { const e = 1e-3; return (SP.bombAt(L, tau + e).y - SP.bombAt(L, tau - e).y) / (2 * e); };
            err('3', 'vy-at-release', Math.abs(vy(0) + BOMB_VY0), TOL.speed, ctx);
            err('3', 'vy-at-impact', Math.abs(vy(24) + BOMB_VY24), TOL.speed, ctx);
            for (let t = 0; t < S.length; t++) {   // the closed form of 3.2 with the round-1 numbers
                const s = (-LEAD + 1.5) + 3 * t - 0.5 * DERIVED.BOMB_AH[0] * t * t;
                const y = 61.8 - 2.4 * t - 0.5 * DERIVED.BOMB_G[0] * t * t, sd = side * (1 - t / 24);
                err('3', 'bomb-vs-spec', dist3(S[t], { x: A[0] + h[0] * s + left[0] * sd, y, z: A[1] + h[1] * s + left[1] * sd }), TOL.pos, `tau ${t} S${k + 1} ${ctx}`);
            }
            const fp = bo.fighterPos, py = SPEC.PYLON;   // nose along h, zero bank: wing (x) = (h.z, -h.x) is unused (x = 0)
            const pylon = { x: fp.x + h[0] * py[2] + h[1] * py[0], y: fp.y + py[1], z: fp.z + h[1] * py[2] - h[0] * py[0] };
            err('3', 'B(0)-vs-pylon', dist3(S[0], pylon), TOL.pos, `S${k + 1} ${ctx}`);

            // ---- 4: fighter (replayed LaneMover track, ticks W .. W + 100)
            const W = I - 48, T = fi.track;
            ok('4', T.length === 101 && fi.removedTick === W + 100, `F${k + 1}: ${T.length - 1} steps, removed in tick ${fi.removedTick}, want ${W + 100}, ${ctx}`);
            let prev = null;
            for (let j = 0; j < T.length; j++) {
                const p = T[j], n = W + j;
                err('4', 'altitude', Math.abs(p.y - 64), TOL.pos, ctx);
                const s = 3 * (n - I) + (72 - LEAD), sd = SPEC.LANE_SIDE[k];   // closed form of 3.2, round-1 numbers
                err('4', 'track-vs-spec', dist3(p, { x: A[0] + h[0] * s + h[1] * sd, y: 64, z: A[1] + h[1] * s - h[0] * sd }), TOL.pos, `j ${j} ${ctx}`);
                err('4', 'fighterAt-vs-mover', dist3(p, SP.fighterAt(L, n)), TOL.pos, `j ${j} ${ctx}`);
                if (j > 0) {
                    const d = [p.x - T[j - 1].x, p.z - T[j - 1].z];
                    err('4', 'speed', Math.abs(Math.hypot(d[0], d[1], p.y - T[j - 1].y) - 3), TOL.pos, ctx);
                    err('4', 'heading-replay-deg', Math.abs(degEastOfNorth(d[0], d[1], f) - SPEC.HEADINGS_DEG[k]), TOL.deg, ctx);
                    if (prev) err('4', 'turn-rad', angleBetween(prev, d), TOL.dir, ctx);
                    prev = d;
                }
            }
            // [along the lane from A, along left(h)]: the lane runs LANE_SIDE_k to the left of the aim
            const along = (p) => [(p.x - A[0]) * h[0] + (p.z - A[1]) * h[1], (p.x - A[0]) * h[1] - (p.z - A[1]) * h[0]];
            const atR = along(T[24]), atI = along(T[48]);
            err('4', 'lead-at-release', Math.abs(atR[0] + 57.6) + Math.abs(atR[1] - SPEC.LANE_SIDE[k]), TOL.pos, `S${k + 1} ${ctx}`);
            err('4', 'past-at-impact', Math.abs(atI[0] - 14.4) + Math.abs(atI[1] - SPEC.LANE_SIDE[k]), TOL.pos, `S${k + 1} ${ctx}`);
            ok('4', fi.speeds.every(v => v === 3), `F${k + 1} mover speed changed, ${ctx}`);
        }

        // ---- 7: a second replay of a sample of cases gives the same events
        if (cs.fixed || ci % 50 === 0) {
            const ev = l => JSON.stringify({ f: l.fighters.map(x => [x.lane.index, x.createdTick, x.removedTick, x.track]),
                b: l.bombs.map(x => [x.lane.index, x.createdTick, x.samples]), i: l.impacts, s: l.steps, live: l.live });
            const again = replay(cs, cs.yaw);
            ok('7', ev(log) === ev(again.log), `two replays differ, ${ctx}`);
        }

        if (cs.fixed) {
            const L0 = P.plan[0];
            fixedInfo = `P=(0,0) yaw 0: S1 aim (${L0.aim.x}, ${L0.aim.z}) dir (${L0.dir.x.toFixed(3)}, ${L0.dir.z.toFixed(3)}); ` +
                `F1 created tick ${log.fighters[0] && log.fighters[0].createdTick}, released ${log.bombs[0] && log.bombs[0].createdTick}, ` +
                `landed ${log.impacts[0] && log.impacts[0].tick}`;
        }
    } catch (e) {
        bad(trapHits.length ? '7' : 'X', `${e && e.message}, ${ctx}`);
    }
}
ok('7', trapHits.length === 0, `traps hit: ${[...new Set(trapHits)].join(', ')}`);
ok('7', PLANS_JSON.length === cases.length, `${PLANS_JSON.length} of ${cases.length} cases planned`);
disarm();

// ---------------------------------------------------------------- report
R['1'].notes.push(`impacts [${IMPACT_TICKS}]`, fixedInfo);
R['2'].notes.push(`${cases.length} cases, ${clamped} clamped`);
R['6'].notes.push(`dropped at I_5 + ${REPORT_TICKS}, inFlight until ${IMPACT_TICKS[4]}`);
R['7'].notes.push('Math.random, Date.now, performance.now and THREE trapped');
let failed = false;
for (const [id] of CHECKS) {
    const r = R[id], pass = r.nfail === 0;
    failed ||= !pass;
    const worst = [...r.worst].map(([k, v]) => `${k} ${fmt(v)}`).join(', ');
    const info = [worst, ...r.notes].filter(Boolean).join('; ');
    console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${r.name}${info ? ': ' + info : ''}` +
        (pass ? '' : `  <-- ${r.nfail} failure(s): ${r.fails.join(' | ')}`));
}
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
