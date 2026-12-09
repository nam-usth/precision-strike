# ABILITY notes (workflow B)

## Phase 1, items 1-2: done 2026-12-01

Scope: ABILITY_SPEC 9.4 ABILITY items 1-2 only. New files `js/entities/strikePlan.js`, `js/entities/ability.js`,
`tools/test_ability.mjs`. Nothing else was edited: `aircraft.js`, `bomb.js`, `effects.js` and `assets.js` are
untouched (today's game still imports them), and no live game file imports the two new modules yet.

### What I did

1. **`js/entities/strikePlan.js`** (3.2-3.3, I-1). Pure, no imports, no three.js, no random numbers, no clock.
   Exports exactly the names of 3.2 and 3.3: the constants (`TICK_HZ`, `AIM_OFFSETS`, `CADENCE_TICKS`,
   `HEADINGS_DEG`, `FIRST_IMPACT_TICKS`, `ALTITUDE`, `SPEED`, `FALL_TICKS`, `WARP_IN_TICKS`, `WARP_OUT_TICKS`,
   `LANE_TICKS`, `PYLON`, `RELEASE_LEAD`, `PAST_AIM`, `BOMB_S0`, `BOMB_Y0`, `BOMB_AH`, `BOMB_G`, `LANE_SIDE`,
   `RETICLE_RADIUS`, `AIM_LIMIT`) and `laneFrame`, `clampCenter`, `planStrike`, `fighterAt`, `bombAt`, `lanePath`,
   `LaneMover`.
   - The six derived constants are computed from their formulas (`RELEASE_LEAD = SPEED·FALL_TICKS·4/5`, the others
     as written in 3.2); values 57.6, 14.399999999999999, −56.1, 35.3, 0.05520833333333333, 0.12256944444444444.
   - `bombAt` uses s(τ) = BOMB_S0 + SPEED·τ − ½·BOMB_AH·τ² and y(τ) = BOMB_Y0 − ½·BOMB_G·τ² (the same function as
     3.2's BOMB_Y0·(1 − (τ/24)²), written with BOMB_G so a rounded BOMB_G fails the landing check too). In doubles
     both give **exactly** 0 at τ = 24, so `bombAt(lane, 24)` returns A_k bit for bit (S1 at the fixed case:
     (−35.8, 0, −4.4)).
   - `clampCenter` clamps each axis of P to the box that keeps every rotated offset inside ±AIM_LIMIT (the feasible
     set of P is a box, so this is the smallest move); it returns the same numbers when the pattern fits.
     `planStrike` throws on a non-finite centre or yaw instead of planning NaN aims.
   - `LaneMover` is the old `PathMover` without the egress acceleration (same fields: `points`, `speed`,
     `releaseIndex`, `segLen`, `seg`, `segPos`, `released`, `done`, `step()`, `position(out, ahead)`), so
     aircraftFx's `new a.mover.constructor(...)` replay works unchanged.
   - Constant arrays are frozen (`AIM_OFFSETS` and its pairs, `CADENCE_TICKS`, `HEADINGS_DEG`, `PYLON`): a consumer
     that writes into them throws instead of silently moving the pattern for everyone.
   - One generalisation beyond the 3.2 fighter formula: `fighterAt` adds `left(ĥ)·LANE_SIDE`, so B(0) stays on the
     pylon for any `LANE_SIDE` (the bomb's lateral offset already starts at LANE_SIDE). With the default 0 it is the
     3.2 formula exactly.
2. **`js/entities/ability.js`** (I-2). `StrikeAbility(game, center, yaw)`: plans with `planStrike`, acquires the five
   reticles from `game.reticlePool.acquire(aim.x, aim.z, impactTick)` in the constructor, keeps `id`, `center`,
   `yaw`, `plan`, `impactTicks`, `count`, `ticks`, `aircraft[]`, `reticles[]`. `step()`: `ticks++`, then each lane
   with `spawnTick === ticks − 1` gets `game.spawnFighter(lane, { id, index, count })` (return value stored in
   `aircraft[k]`); returns false from tick I_5 + 60 = 340. `inFlight` = `ticks < impactTicks[4]`. `liveAims(out)`
   pushes `{ x, z, yaw }` for lanes with `impactTick > ticks` and returns `out` (the objects are made once per
   ability and shared; read-only). `dispose()` empties `aircraft` and `reticles` (a pooled reticle may serve another
   ability after it faded out; the pool takes reticles back, the ability never releases one). No three.js anywhere
   in the file; ids count from 1 per page load (no randomness).
3. **`tools/test_ability.mjs`** (8.1). Drives the real `StrikeAbility` with a fake game in the I-11 tick order
   (abilities → aircraft → bombs, a landed bomb kept one tick → released bombs join → reticle pool). Stub fighters fly
   a `LaneMover` on `lanePath(lane)` and call `releaseBomb` when `step()` returns true; stub bombs follow `bombAt` and
   land on τ = FALL_TICKS. Cases: P = (0, 0) at yaw 0, 8 corner and edge clicks, 500 mulberry32 clicks (±500 u, yaw
   in [0, 2π)); 149 of the 509 are clamped. Every expected number is typed from ABILITY_SPEC 1.1/3.2 in the test,
   never read from the module. A throwing `THREE` getter is installed before the modules load (any touch, even
   `typeof THREE`, fails), and `Math.random`, `Date.now`, `performance.now` throw while the modules load, plan and
   replay. One line per check, exit 1 on any failure:
   - 0 constants (every 3.2 value; derived ones against their formula, relative 1e-12, and the table decimal, 5e-7;
     every 3.3 function exported) - not in 8.1, added so a perturbed constant that the replay does not reach
     (`TICK_HZ`, `RETICLE_RADIUS`) still fails;
   - 1 cadence (8.1 item 1, plus lane field names and `squad` = `{ id, index, count }`);
   - 2 aims (item 2: aims, ±470, `clampCenter` identity with `===` and minimal shift computed independently,
     `laneFrame`);
   - 3 bomb (item 3, plus the vertical speed 0 → 2.94 u/tick and B(τ) against the 3.2 closed form at every τ);
   - 4 fighter (item 4, plus `fighterAt` against the replayed mover, `lanePath` shape, `LaneMover.position(out,
     ahead)` look-ahead and end clamp, constant `mover.speed`, removal in tick W_k + 100);
   - 5 warp (item 5), 6 lifetime (item 6, plus reticles acquired at the click with I_k, `liveAims` every tick,
     `dispose` once), 7 determinism (item 7, plus two replays deep-equal), X exceptions.

### Evidence

- `node tools/test_ability.mjs` → exit 0, all 9 lines PASS, 0.4 s. Worst errors: landing miss 8.0e-14 u, landing y 0,
  B(0) vs pylon 1.3e-13 u, bomb vs 3.2 closed form 1.3e-13 u, fighter track vs 3.2 closed form 2.5e-13 u, per-tick
  turn 8.4e-14 rad, speed 1.6e-13 u/tick, heading 2.8e-12°, lead at release / past at impact ≤ 1.8e-13 u, horizontal
  bomb speed 3 / 1.675 within 4.6e-11, at most 2 fighters in [W_k, O_k]. Fixed case: S1 aim (−35.8, −4.4),
  ĥ_1 (0.391, −0.921), F1 created in tick 43, released in tick 66, landed in tick 90.
- **Mutation check** (`node <scratch>/ab/ability/mutate.mjs F:/Code/Applications/Precision_strike_fable <scratch>/ab/ability/mut`,
  scratch = `C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad`):
  copies the three files into a separate tree per mutant, applies one exact replacement, runs the test. The control
  copy exits 0; **all 37 mutants exit 1**: every one of the 21 constants of strikePlan.js perturbed (22 mutants,
  `AIM_OFFSETS` twice; including `BOMB_AH` and `BOMB_G` typed as the rounded table decimals, the wip S5 offset
  (9.2, −47.4), `LANE_SIDE` 0.5), 5 formula mutants (clamp bound,
  linear fall, fighter offset, `lanePath.releaseTick`, mover egress), and in ability.js the spawn test shifted by
  one tick either way (`=== n`, `=== n − 2`), post-increment of `ticks`, `REPORT_TICKS` 59, `inFlight` with `<=`,
  `liveAims` with `>=`, reticle tick + 1, wrong squad index, a `Math.random()` call in `planStrike`, and a
  module-scope `typeof THREE` in ability.js (fails at load).
- **strikePlan.js loads in node with no THREE:** `node -e "import('./js/entities/strikePlan.js')..."` → THREE
  undefined, 28 exports, impactTicks 90,138,181,212,280, W 42,90,133,164,232, R 66,114,157,188,256,
  O 114,162,205,236,304, B(24) of S1 = (−35.8, 0, −4.4).
- **Loads in the real page:** `node tools/harness/capture.mjs --out <scratch>/ab/ability/cap --prefix pre --squadron 1
  --times 0 --preload js/entities/ability.js` → exit 0, "imported (no install export)", meta.preload.exports
  `["StrikeAbility"]`, no page errors, programs 25 → 25. (STALE LIVE lines for squadron.js, billows.js, timeline.js
  belong to other roles.) The frame is today's game, unchanged.
- **I-12 grep:** `grep -nE "Math\.random|Date\.now|performance\.now|THREE" js/entities/strikePlan.js js/entities/ability.js`
  → no hits. No query string on any import line; no StarCraft name in the three files (`grep -niE
  "Horner|Han &|\bMira|strike fighter|starcraft|\bsc2\b"` → no hits). `node --check` passes on all three.

### Open problems

- After a clamp, an aim can lie up to about 6e-14 u outside ±470 (rounding of `(470 − m) + m`); the test allows
  1e-9. Harmless (the ground is ±500).
- `fighterAt` and `bombAt` are not clamped to their tick ranges (W_k…W_k + 100, τ 0…24); the callers stay inside.
- The plan rows carry no yaw; `liveAims` adds the ability's yaw. If a consumer needs the yaw per lane it reads
  `ability.yaw` (or `plan.yaw` from `planStrike`).
- Phase 2 (items 3-7): see the next section.

## Phase 2, items 3-7: done 2026-12-01

`<scratch>` below is `C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/ability`.
The original files are kept in `<scratch>/orig/`.

### What I did

- **ability.js (I-3)**: no change needed. INTEGRATION's game.js calls it exactly as phase 1 asked:
  `new StrikeAbility(this, point, this.stage._theta || 0)`, abilities first in the tick, `spawnFighter` returns
  the aircraft, and `releaseBomb(aircraft)` is used.
- **aircraft.js (I-4)**: rewritten.
  - Constructor `(game, lane, squad = null)`: `path = lanePath(lane)`, `mover = new LaneMover(...)`,
    `impactTick = lane.impactTick − lane.spawnTick` (48).
  - Step j puts the fighter at F(W_k + j). The release happens on j = 24, **after** the attitude update, so the
    bomb starts on the pylon that is drawn. The fighter is removed on j = 100.
  - The nose points along the lane (lookAt). The wings stay level, with no bank. A small pitch jolt (a spring kicked
    at release, at most 1.6°) is applied.
  - The engine flame is kept. Its flicker is `renderTime*37 + 7*lane.index` (no randomness).
  - Removed: flightPaths and ballistics, `_buildVisuals`, `setPathsVisible`, markers, arc, fade, streaks,
    technique, info and bank.
  - Pool: 24 Group entries (FIFO), filled at the first construction (the game's warm-up at init). On take, each
    node's visible, renderOrder, material and scale are restored.
  - `dispose()` runs once and puts the entry back; `object` stays valid after it. `Aircraft.poolStats(game)`
    gives `{size, made, free}`.
- **bomb.js (I-5)**: rewritten.
  - Constructor `(game, aircraft)`: `pos = bombAt(lane, 0)`, `prevPos = pos − SPEED·ĥ`. The attitude starts
    from the fighter's.
  - `step()`: τ = ++ticks, `pos = bombAt(lane, τ)`. At τ = 24 (tick I_k) it sets `landed = true` and returns
    `{x: aim.x, z: aim.z, frac: 1}`. After landing, `step()` returns null. The game drops a landed bomb in the next
    tick (I_k + 1).
  - The nose follows the analytic velocity (`SPEED − BOMB_AH·τ`, `−LANE_SIDE/24`, `−BOMB_G·τ`), with a slerp of
    rate 3.5 plus a wobble.
  - Pool: 12 entries, using the same pattern as the fighters. `Bomb.poolStats(game)`.
  - The legacy `vfx.flameTrail` / `vfx.engineExhaust` calls run only when `game.vfx` exists (the Q7 fallback).
- **effects.js (I-6)**: rewritten.
  - Removed: PHYSICS, Napalm, the decal fire layer, the 'blast' reticle branch, `ring()`, uTime, uStyle and
    `extinguish`.
  - `GroundDecals.add(x, z, seed)`: the look comes from `hash(seedKey(seed), salt)` (rotation, uSeed, uCrater).
    It throws on non-finite input. `uBurn` is kept at 0 because ground.js reads it.
  - New `ReticlePool(game, size = 36)`: 36 ShaderMaterials made at init, which share one program and are never
    disposed.
    - `acquire(x, z, impactTick)` takes from a FIFO free list. It returns null when the pool is exhausted and
      throws on bad input.
    - `step()` steps the live reticles and takes back the faded ones.
    - The fragment shader and the fade constants are the sc2 ones, unchanged.
    - Warm-up: three r128 `compile()` compiles hidden meshes but uploads geometry only for drawn meshes. So from
      construction until the first `step()`, one free reticle is drawn at alpha 0, and the init render uploads the
      shared disc. Without it, geometries went from 6 to 7 at the first click. `setWarmUp(on)` does the same by
      hand.
- **assets.js (I-7)**: removed the flightPaths import. `planesFor` was replaced by `fighterFrom(template)`, which
  makes one clone with the team-colour material (`FIGHTER_TEAM_COLOR = 0x00aaff`). It returns
  `{ planes: { fighter }, bomb, warnings }`.
- **effects.wip.js**: deleted.
- strikePlan.js and tools/test_ability.mjs: unchanged.

### Evidence

- `node tools/test_ability.mjs` → PASS (all groups, including 7 determinism and X exceptions).
- `node <scratch>/mutate.mjs F:/Code/Applications/Precision_strike_fable <scratch>/mut` → "all mutants killed,
  control passes" (re-run after phase 2).
- `cd <scratch> && node entities_node.mjs` → exit 0, all PASS. This run uses the real three r128 and a fake game
  with the I-11 tick order.
  - The pools fill at 24/12 at the warm-up.
  - Ticks for the 5 strikes:
    - created: 43, 91, 134, 165, 233;
    - released: 66, 114, 157, 188, 256;
    - landed: 90, 138, 181, 212, 280;
    - fighters removed: 142, 190, 233, 264, 332;
    - bombs disposed: 91, 139, 182, 213, 281.
  - |B(0) − drawn pylon| = 3.0e-14. The landing is exact (0). The frame at alpha 0 in tick I_k draws B(23).
  - Reticle alpha is 0.25 after tick 1 and 0.5 at I_k. The reticle is taken back at I_k + 10.
  - Math.random, Date.now and performance.now are never called during play.
  - Wings level within 1.7e-18. The maximum jolt pitch is 1.60°.
  - Cap stress (24 casts): peak 18 fighters, 6 bombs and 36/36 reticles, with no pool growth. A reused entry has
    its spoiled fields reset.
- `node assets_node.mjs` → PASS: planes `["fighter"]`, one team-colour material 0xaaff, bomb gunmetal, 5 files,
  0 warnings.
- `node assets_node.mjs F:/Code/Applications/Precision_strike_fable fail` → PASS: placeholders, 2 warnings.
- `node web_check.mjs F:/Code/Applications/Precision_strike_fable ./web_out HIGH` → PASS. This is an isolated page
  with the real models and real classes, checked over CDP.
  - Programs 7 → 7; geometries 7 and textures 4, constant from init to the end.
  - The 36 reticles share one program.
  - Impacts at 90, 138, 181, 212, 280 with frac 1.
  - Bomb distance from the ring centre, frames −40 / −17: S1 8.48 / 4.23, S2 11.35 / 5.58, S3 8.65 / 4.31,
    S4 7.67 / 3.75, S5 7.28 / 3.73 px.
- `node web_check.mjs … LOW` → PASS: programs 6, geometries 7 and textures 3, all constant. There are no shadows.
- PNGs (`<scratch>/web_out/*.png`) were looked at:
  - the rings are correct and the lanes are straight and parallel;
  - the bomb is on the ring centre at tick 90 and gone at tick 91;
  - the scorch decals are present.
- Real game, after INTEGRATION's switch-over:
  - `node tools/harness/capture.mjs --out <scratch>/cap --prefix c1 --strike 1 --army 1 --times
    -1500,-40,-17,0,400` → exit 0.
    - Impacts [90, 138, 181, 212, 280], miss 0.
    - Programs 23 → 23; memory before = after (27 geometries / 17 textures).
    - Kills [3, 4, 6, 3, 4], score 440.
  - `node tools/harness/check_meta.mjs <scratch>/cap/c1_meta.json --army 1` → all 8 rules PASS (bomb
    8.5 / 4.2 px).
  - The same capture again with `--prefix c1b` → 5 of 5 PNGs byte-identical.
  - `capture.mjs --prefix low2 --strike 2 --army 1 --quality LOW --times -1000,-40,-17,0,800`, then check_meta →
    all PASS (11.4 / 5.6 px). Memory stays at 27/15, peak 32 calls.
- Greps on strikePlan.js, ability.js, aircraft.js, bomb.js, effects.js and assets.js:
  - `Math\.random|Date\.now|performance\.now` → no hits;
  - `flightPaths|ballistics|PHYSICS|technique|[Nn]apalm` → no hits;
  - `horner|han &|mira|strike fighter` (-i) → no hits;
  - query strings on imports → none.
- `node --check` passes on the 6 files and the test. `js/entities/effects.wip.js` is gone.

### Open problems

- The pools are filled at the first construction. This relies on game.js's warm-up making a fighter and a bomb at
  init, which it does.
- The reticle warm-up costs one draw call (alpha 0, all fragments discarded) until the first tick.
- At the in-flight cap the reticle pool is exactly full (peak 36/36). If the cap or the fade length grows,
  `acquire` can return null. The ability tolerates null, but then that ring is missing.
- The warm-up aircraft's object goes back into the pool and is reused FIFO. Its fields are reset on take.
- LANE_SIDE (A8) is unchanged.
- **Found in other roles' files (not fixed):** in the frame labelled −17 ms (render time t0 − 1/60, "the last frame
  before the fire", spec 1.2) the column and the core already draw the full white ball, the lit ground and the
  shafts, so the bomb is covered one frame early (10.3 B2, sheet C2). The cause is negative age clamped to 0:
  - `js/vfx/billows.js:663`: `const ms = Math.max(0, (t - rec.ev.t0) * 1000);`
  - `js/vfx/impactCore.js:707`: `ms = Math.max(0, msRaw)`
  
  I isolated this with `capture.mjs --fxonly core|column|ground|aircraft --times -17`; the crop sheet is
  `<scratch>/cap/m17_layers.png`. Only core and column draw early. See Requests.

## Round 1 fixes (judged round 1): done 2026-12-01

`<scratch>` is the same folder as in phase 2. I changed `js/entities/strikePlan.js`, `js/entities/bomb.js`,
`js/entities/aircraft.js` (header comment only) and `tools/test_ability.mjs`. `ability.js`, `effects.js` and
`assets.js` are unchanged. Backups of the round-1 versions are in `<scratch>/orig/*.r1.*`.

### What I did

| Constant (3.2) | Round 1 | Now | Finding |
|---|---|---|---|
| `ALTITUDE` | 37.5 u | **64 u** | 1: fighters too low |
| `HEADINGS_DEG` | `[23, 42, 39, 41, 27]` | **`[25, 25, 28, 26.5, 25]`** | 2: refit to the GIF tracks |
| `LANE_SIDE` | scalar 0 | **per-lane frozen array `[1, 9, 6, 10, 3]`** (u left of the aim) | 2 |
| `BOMB_VY0` (new) | (0: the bomb left with no vertical speed) | **2.4 u/tick downward** | 3: bomb ejected clear |
| `BOMB_Y0` | 35.3 | 61.8 (= ALTITUDE + PYLON y, computed) | follows |
| `BOMB_G` | 2·Y0/24² = 0.1225694 | **2·(Y0 − 24·VY0)/24² = 0.0145833** u/tick² (computed, never typed) | 3 |

- **Lane:** `F_k(n) = A_k + ĥ_k·(SPEED·(n − I_k) + PAST_AIM) + left(ĥ_k)·LANE_SIDE[k] + (0, ALTITUDE, 0)`. This is
  the 3.2 formula with `LANE_SIDE` indexed by lane. SPEED, PAST_AIM, RELEASE_LEAD, the cadence and the aims do
  not change.
- **Bomb:**
  - `y(τ) = (24 − τ)·(a + b·τ)`, with `a = BOMB_Y0/24` and `b = (a − BOMB_VY0)/24`.
  - This equals `BOMB_Y0 − BOMB_VY0·τ − ½·BOMB_G·τ²`. Because of the `(24 − τ)` factor it is exactly 0 at τ = 24,
    so the landing stays exact (miss 0).
  - Vertical speed is 2.4 u/tick at release and 2.75 u/tick at impact.
  - `s(τ)`, `BOMB_S0` and `BOMB_AH` are unchanged. B2's path is therefore unchanged in its along-lane part.
  - The side offset is `LANE_SIDE[k]·(1 − τ/24)`, so it closes linearly to 0 at the aim.
- **bomb.js `_velocity`:**
  - `vy = −(BOMB_VY0 + BOMB_G·τ)`;
  - horizontal: along-lane `SPEED − BOMB_AH·τ` plus the side-closing term `−LANE_SIDE[k]/24` per tick along
    `left(ĥ)`.
- **test_ability.mjs:**
  - new SPEC and DERIVED values;
  - the speed check is split into an along-lane part and a side-closing part;
  - vy at release is checked at −2.4 and at impact at −2.75;
  - the closed forms of bomb and fighter include the side and VY0 terms;
  - altitude 64;
  - lead and past are measured with the signed perpendicular equal to `LANE_SIDE[k]`.
- **Fit method** (`<scratch>/fit/fit3.mjs`, `eval.mjs`, `scan.mjs`):
  - I projected the closed-form lanes and bombs with the harness sc2 camera: eye (−1.8, 281.9, 182.7), look-at
    (−1.8, 0, −7.4), FOV 27, 1050 × 658, GIF px = px / 2.
  - The fighter's visual centre is taken as the origin moved 4 u back along the lane. This matches the judge's
    reading of our round-1 fighter to about 3 px.
  - Per lane, I fitted heading and side by least squares to the judge's GIF points.
  - I scanned altitude from 56 to 72 u and picked 64. It puts F1 at its column top at label 0 and keeps F1 in the
    frame at −640 ms.
  - I then scanned BOMB_VY0 against the B1/B2 points and the separation. Every trial was captured on a mirror copy
    (`<scratch>/mirror`, `<scratch>/cap1`) before the live tree was touched.

### Evidence

Node, live tree:
- `node tools/test_ability.mjs` → exit 0, all 9 lines PASS. Worst errors:
  - landing miss 8.0e-14 u, landing y 0;
  - vy at release 8.6e-12, vy at impact 3.4e-12, side-closing speed 6.2e-11;
  - bomb vs closed form 1.6e-13, fighter track vs closed form 2.8e-13, altitude 0;
  - lead at release 1.9e-13, past at impact 2.2e-13;
  - at most 2 fighters in the warp window.
  - Fixed case: S1 aim (−35.8, −4.4), ĥ_1 (0.423, −0.906), F1 created in tick 43, released in 66, landed in 90.
- `node tools/test_army.mjs` → exit 0, "all army checks passed".
- `node <scratch>/mutate2.mjs F:/Code/Applications/Precision_strike_fable <scratch>/mutwork_final` → exit 0, "all
  mutants killed, control passes". There are 45 mutants. They cover every new constant (each heading, each
  LANE_SIDE entry, ALTITUDE, BOMB_VY0), the sign of the side term in the fighter and the bomb, the y(τ) form and
  the bomb velocity.
- `node <scratch>/entities_node.mjs` (real three.js r128) → PASS.
- Greps on the 6 owned files:
  - `Math\.random|Date\.now|performance\.now` → no hits;
  - query strings on imports → none.

Captures, live tree (`sh <scratch>/r1fix/run.sh`; logs in `<scratch>/r1fix/logs`, frames in `<scratch>/r1fix/cap`).
Every capture exited 0 with no page errors, and every check_meta printed "all rules pass" and exited 0:

| Capture | Arguments | check_meta |
|---|---|---|
| A, A_rep | `--army 1`, 15 times −640 … 3720 | impacts 90,138,181,212,280, miss 0; fighters peak 2; programs 23 → 23; calls 49 ≤ 85; kills 3,4,6,3,4 |
| C_s1 | `--strike 1 --army 0`, −800 … 400 | bombs −40 ms 9.1 px, −17 ms 4.5 px; fighters 1; calls 36 |
| C_s2 | `--strike 2 --army 0` | bombs 10.5 / 5.1 px; fighters 2; calls 39 |
| C2_s1 / s2 / s4 | `--army 1 --times -40,-17` | bombs 9.1/4.5, 10.5/5.1, 7.7/3.8 px; kills 3,4,6,3,4; calls ≤ 50 |
| E | `--quality LOW --army 1`, 0, 280, 800, 2040 | fighters 2; calls 32 ≤ 60 (LOW); kills 3,4,6,3,4 |
| ELOWC | `--quality LOW --strike 1 --army 0 --times -40,-17` | bombs 9.1 / 4.5 px; calls 25 ≤ 60 |
| T | `--army 1`, 19 times 160 … 3200 | fighters peak 2; calls 50 |
| O | `--army 1`, 12 times 800 … 3360 | fighters peak 2; calls 48 |

- **D1 determinism:** A and A_rep are byte-identical in all 16 PNGs (15 frames + base).
- **Sheets** (all looked at), in `<scratch>/r1fix/sheets/`:
  - `A1.png` / `A2.png`: GIF vs ours, −640 … 3720;
  - `T1.png`: fighters F2–F5, 640 … 2800;
  - `E.png`: LOW;
  - `B1.png`: bomb 1, zoomed with a 25 px grid.
  - The earlier fit sheets are `<scratch>/fit/chk*.png`.
- **Acceptance numbers** (`node <scratch>/fit/eval.mjs`, live module, GIF px; "track" = closest approach of the path):

| Point | At the listed time | Track |
|---|---|---|
| F1 at label 0, GIF (195,62) | 6.5 (ours (191,67)) | 0.9 |
| F1 at −280, GIF (125,160) | 6.0 | 0.3 |
| F1 at −640, GIF (53,258) | 46.2, in frame at (29,297) | 3.0 |
| F1 top exit (227,0) | 12.4 | 8.5 |
| F2 bottom entry (94,329) | 48.8 | 6.7 |
| F2 f46 (290,15) / f47 (300,10) | 5.7 / 3.3 | 5.6 / 0.4 |
| F3 bottom entry (116,329) / top exit (342,0) | 10.5 / 9.4 | 1.0 / 2.3 |
| F4 bottom entry (213,329) | 52.3 | 1.2 |
| F4 f70 (345,95) / f76 (385,10) | 1.6 / 16.5 | 0.2 / 6.5 |
| F5 bottom entry (60,329) / top exit (286,0) | 5.3 / 27.7 | 1.0 / 9.3 |
| B1 (96,221), (137,210), (172,180), (193,168) | — | 32.8, 30.3, 11.5, 1.3 |
| B2 (175,268), (236,240) | — | 10.5, 0.2 |
| Bomb to fighter centre, S1 / S2, τ = 2, 4, 6, 8 | 11, 14, 20, 27 / 13, 16, 22, 29 | — |

- **Finding 1:**
  - F1 is at its column top at label 0 and above it at +80 (`A1.png`).
  - At +0 … +200 no fighter overlaps the lower two-thirds of its own column.
  - F1 is in the frame at −640.
- **Finding 2:**
  - Every track passes within 9.3 px of every listed point.
  - F2, F3 and F4 leave across the top edge: F2's warp star is at about (288,18) at +1200, F4's at about (379,12)
    at +2400.
  - The bombs land exactly (miss 0, −17 ms ≤ 5.1 px), and there are at most 2 fighters.
- **Finding 3:**
  - The bomb is visibly below the fighter from about −260 ms; in round 1 this was about −200 ms.
  - The late B1 points and B2 hold.

### Open problems

1. **25 px separation 2 ticks after release: not met (11 / 13 px), and not reachable within the spec.** 25 px is
   reached at τ ≈ 7-8.
   - At τ = 0 the bomb sits at the pylon (spec: B(0) = pylon), already about 10 px from the fighter's visual centre.
   - Two ticks give 2·VY0 + 2·G ≈ 4.8 u of drop, and the 57° camera pitch shortens that on screen.
   - 25 px in 2 ticks needs VY0 ≥ about 4.5 u/tick. Then 24·VY0 > BOMB_Y0, so BOMB_G turns negative and the bomb
     would slow down as it falls.
2. **B1 early points are 30-33 px off.** In the GIF the bomb is already below and behind the fighter at −400 ms, so
   the GIF releases earlier than our fixed release (FALL_TICKS = 24, −400 ms). The late points and B2 match. A fall
   of about 30-32 ticks would fix both this and item 1. That changes spec 1.1/3.2 (RELEASE_LEAD, reticle timing,
   check_meta's −40/−17 rule, the tests), so it is a spec decision. See Requests.
3. **Timing of the timed entries and exits.**
   - At the listed times, F2's and F4's bottom entries are 49 / 52 px off, F5's top exit 28 px and F4 f76 16.5 px,
     although their tracks pass within 1-9 px.
   - The cause is perspective. A constant-speed (3 u/tick) straight lane moves faster on screen near the bottom of
     the frame, but the GIF's fighters move faster near the top.
   - So one lane cannot hit both the bottom-entry time and the top time. I weighted the upper points (bomb, impact,
     top exit, warp-out), which the eye follows.
   - Our F2 and F4 reach the bottom edge about 80-100 ms late, and F5 reaches its exit point about 90 ms early.
4. **F1 at −640** is in the frame but 46 px from (53,258). Its track passes 3 px from that point, at −554 ms.
5. **Spec out of date:**
   - `LANE_SIDE` is now a per-lane array; the spec 3.2 table has a scalar.
   - The 3.2 values of `HEADINGS_DEG`, `ALTITUDE`, `BOMB_Y0` and `BOMB_G` are out of date.
   - The vertical formula `y(τ) = BOMB_Y0·(1 − (τ/24)²)` (vertical speed 0 → 2.94) is replaced by the form above
     (2.4 → 2.75).
   - 1.1 (fighter altitude 37.5 u), the 1.2 timeline row for tick 42 (F1's warp-in at y 37.5, shown at tick 53),
     8.1 item 4 (y = 37.5) and 10.9 item 3 ("taller than the fighters fly
     (37.5 u)") carry the old height. The column (76 u) is still taller than 64 u.
6. **Import map:** `index.html` still maps the changed modules to `?v=ab1`, so a cached browser can load the round-1
   files. See Requests.
7. **Stale comments in aircraftFx.js:**
   - lines 3 and 45 still say 37.5 u;
   - the "~7 GIF px apart" pearl spacing was measured at that height.
   - This is AIRCRAFT's file.

## Requests

- **INTEGRATION** (phase 2, game.js and harness):
  - `castStrike(point)`: `new StrikeAbility(this, point, this.stage._theta)` (it reads only `point.x`, `point.z`
    and clamps itself); push it to the abilities list; in `tick` step the abilities **first** and drop one whose
    `step()` returns false, calling its `dispose()`. The cap counts abilities with `inFlight` true.
  - `spawnFighter(lane, squad)` should **return** the new aircraft: the ability stores it in `aircraft[k]`
    (the harness `follow` and `--strike k` can then read `ability.aircraft[k - 1]`).
  - `reticlePool.acquire(x, z, impactTick)` is called with `impactTick` = I_k counted from the click (90 … 280),
    in the constructor, i.e. before tick 1, like today's `Reticle(game, x, z, impactTick)` whose `step()` counts
    from the first tick after the click. A `null` return is tolerated (stored as `null`).
  - `ability.liveAims(out)` returns shared `{ x, z, yaw }` objects; pass them to `army.step` as they are, do not
    change them.
  - Plan rows for the meta (`ability.plan`): `index`, `aim {x, y: 0, z}`, `dir {x, z}`, `headingDeg`, `azimuth`,
    `spawnTick`, `releaseTick`, `impactTick`, `warpOutTick`; `ability.impactTicks` is `[90, 138, 181, 212, 280]`.
  - The ability has no kill/score counters; the strike report (5.4) can key on `squad.id` = `ability.id`, which
    every fighter gets in its `squad` (and the bomb through its aircraft). Ask if you want fields on the ability.
  - Import map (I-10): add `./js/entities/strikePlan.js` and `./js/entities/ability.js`. README: the node test is
    `node tools/test_ability.mjs`.
- **ARMY**: `AIM_OFFSETS` is frozen (an array of frozen `[ox, oz]` pairs); `formation(W, yaw, offsets =
  AIM_OFFSETS)` must only read it. `planStrike(center, yaw)` gives the clamped aims (`plan[k].aim`) and
  `impactTicks`; `bombAt(lane, tau)` accepts fractional τ (rule 6: 18…24 in steps of 0.25) and is exact at 24.
- **AIRCRAFT**: `lanePath(lane)` is `{ points: [F(W), F(R), F(W + 100)], speed: 3, releaseIndex: 1,
  releaseTick: 24, releaseVelocity: 3ĥ (y 0), keyPoints: [] }`; `LaneMover` has the `PathMover` API without
  `maxSpeed` (speed stays 3), so the `makePlane` replay runs as is and finds no pivot. In phase 2 `aircraft.js`
  will set `impactTick` = 48, so `fall` = 24. `LANE_SIDE` (A8) changes only through a request to ABILITY.

### Phase 2 requests

- **EXPLOSION**: the impact draws one frame early.
  - The problem: `billows.js:663` (column) and `impactCore.js:707` (core) clamp negative age to 0. With frac 1,
    t0 is the impact tick's time, so the render at t0 − 1/60 (frame −17 ms) already shows the full white ball,
    the lit ground and the shafts, and the falling bomb is covered.
  - The fix: skip drawing a strike while t < t0 (age < 0). Keep impactCore's pending pre-light if it is meant to
    lead.
  - Evidence: `<scratch>/cap/m17_layers.png` and the `--fxonly core|column|ground|aircraft --times -17` captures.
- **INTEGRATION** (informational, nothing blocking):
  - ability.js needed no change for I-3.
  - `ReticlePool` shows one free reticle at alpha 0 from construction until its first `step()`, so the init render
    uploads the disc geometry. `setWarmUp(on)` is available if the warm-up order changes.
  - `Aircraft.poolStats(game)` and `Bomb.poolStats(game)` return `{size, made, free}`, for perf or meta if wanted.
  - `GroundDecals.add(x, z, seed)` throws on non-finite x, z or seed. The decal `uBurn` stays 0.
  - The hub could alternatively hold an impact event until t ≥ t0 (see EXPLOSION).
  - Please delete `squadron.js` / `squadron.wip.js`. It is the only STALE line left.
  - Import map (I-10): `strikePlan.js`, `ability.js`, `aircraft.js`, `bomb.js`, `effects.js` and `assets.js`.
- **AIRCRAFT** (informational): fighter and bomb objects are pooled (24 / 12) and reset on reuse. `object` survives
  `dispose()`. The flame look is unchanged (`NOZZLES`, 0x00aaff).

### Round 1 requests

- **INTEGRATION** (index.html, blocking for the browser):
  - Bump the import map to `?v=ab2` for `./js/entities/strikePlan.js`, `./js/entities/bomb.js` and
    `./js/entities/aircraft.js` (lines 22, 24 and 25). Otherwise a cached page keeps the round-1 lanes.
  - `ability.js`, `effects.js` and `assets.js` did not change.
- **Orchestrator / spec owner** (ABILITY_SPEC, not my file):
  - **3.2 table:**
    - `HEADINGS_DEG [25, 25, 28, 26.5, 25]`;
    - `ALTITUDE 64`;
    - `BOMB_Y0 61.8`;
    - new `BOMB_VY0 2.4` u/tick;
    - `BOMB_G = 2·(BOMB_Y0 − 24·BOMB_VY0)/24²` (0.0145833);
    - `LANE_SIDE` = per-lane array `[1, 9, 6, 10, 3]`.
  - **3.2 formulas:**
    - the fighter gets `+ left(ĥ_k)·LANE_SIDE[k]`;
    - `y(τ) = (24 − τ)·(BOMB_Y0/24 + (BOMB_Y0/24 − BOMB_VY0)·τ/24)`, with vertical speed 2.4 → 2.75 u/tick.
  - **Other sections:**
    - 1.1 fighter altitude 64 u;
    - the 1.2 timeline row for tick 42 (F1's warp-in height and the tick at which aircraftFx shows it; AIRCRAFT to
      re-measure);
    - 8.1 item 4 (y = 64, perpendicular = `LANE_SIDE[k]`);
    - 10.9 item 3 ("taller than the fighters fly (64 u)").
  - **Decision needed:** finding 3's "≥ 25 GIF px clear 2 ticks after release" and B1's first two points cannot be
    met with the release fixed at −400 ms (FALL_TICKS 24) and B(0) at the pylon. The numbers are in Round 1 open
    problems 1-2. Either accept the current values (11 / 13 px at τ 2, 25 px at τ ≈ 7-8), or allow a longer fall of
    about 30-32 ticks. That changes RELEASE_LEAD, the reticle lead, check_meta's bomb frames and test_ability.
    ABILITY can do its part on request.
- **AIRCRAFT** (aircraftFx.js):
  - Re-check the frame-edge rule (when a fighter is shown, the arrival burst and the warp-out star) with the new
    altitude 64 u and the new headings.
  - F2, F3 and F4 now leave across the top edge: F2's warp star is at about (288,18) GIF px at +1200 ms, F4's at
    about (379,12) at +2400 ms.
  - check_meta shows at most 2 fighters in A, T, O and E (LOW). Please confirm with your own captures.
  - Update the comments on lines 3 and 45 (37.5 u), and the pearl spacing if it was tuned to that height (the
    fighter is now farther from the ground but closer to the camera).
- **ARMY** (informational): the bomb path changed (initial downward speed and the side term). `bombAt(lane, τ)` is
  still exact at τ = 24 and accepts fractional τ. `node tools/test_army.mjs` passes, and kills stay 3,4,6,3,4.
