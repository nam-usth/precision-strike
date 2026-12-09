# ARMY notes (workflow B)

## Phase 1, items 1-2: done 2026-12-01

Scope: ABILITY_SPEC 9.4 ARMY items 1 (`js/entities/armyRules.js`) and 2 (`tools/test_army.mjs`). No other file was
touched. Item 3 (`army.js`, `tools/harness/army_preload.js`): see the next section.

### What I did

1. **`js/entities/armyRules.js`** (new, pure: no THREE, no DOM, no random numbers, no clock; imports only `hash`
   from `../vfx/common.js` and `AIM_OFFSETS` from `./strikePlan.js`). Exports the 4.7 interface:
   - `TYPES` (the whole 4.2 table: box, `top` (the dump's mast 20.3), r, h, hp, structure, score, label, retreat
     speed/time/reverse, march, bar w/h/y, wreck life/sink, tilt), `SLOTS` (the 14 revised slots of 4.3 in table
     order, `anchor` 0-based into `AIM_OFFSETS`), `R_FULL` 20, `R_ZERO` 26, `DAMAGE` 175, `VS_STRUCTURE` 225,
     `HIDE_MS` 1300.
   - `damageAt(type, d)`, `engulfRadius(type)`, `inNearZone(type, rx, rz)` (type = key or `TYPES` entry).
   - `formation(W, yaw, offsets = AIM_OFFSETS)` → 26 units in slot order (D1, D2, H1, H2, H3, R1, R2, R3, Q1a…Q6c;
     `Unit.slot` is that id, `Unit.index` 0…25), wedges as 4.3 (h = (−0.5, 0.866), s = (−0.866, −0.5)).
   - `applyImpact(units, x, z, yaw, tick = 0)` → `{ kills, hits }` (kills = killed units; hits = hurt survivors),
     each death recorded as `{ tick, x, z, yaw, how: 'engulfed' | 'vaporised' | 'flank', d, rx, rz }`.
   - `stepUnits(units, liveAims, tick = 0)`: retreats with the three stop rules of 4.4 (map edge ±485, hit discs
     within 1 u of a living unit, entering a live aim's near zone in that aim's own yaw), marches, queued refills
     that start, dump rebuilds.
   - `refillSchedule(units, tick, liveAims, wave, W, yaw)` (pure, returns the wave's entries) + `queueRefill(units,
     entries)`; `emptyTicks(unit)`.
   - Helpers: `toCam`, `fromCam` (the camera frame of the spec's conventions), `falloff`, `makeUnit`, the timing
     constants of 4.5-4.6 (`ASH_*`, `REFILL_DELAY_TICKS` 60, `WAVE_GAP_TICKS` 18, `DUMP_REBUILD_TICKS` 1080,
     `DUMP_RISE_TICKS` 150, `STAGE_*`), `SLOT_HEAD`, `SQUAD_SIDE`, `SQUAD_MEMBERS`, `UNIT_COUNT`, `TYPE_KEYS`.
2. **`tools/test_army.mjs`** (new): `node tools/test_army.mjs [--story]`, one line per check, exit 1 on any FAIL.
   `Math.random`, `Date.now` and `performance.now` throw for the whole run (the modules are imported after the stubs).
   Sections: 0 the 4.2 table as data; 1 damage (8.2 item 1); 2 radii, the 24 u rule, the 145 HP tank, kill
   classification in a rotated camera frame (item 2); 3 the layout validator at yaw 0 and k·45° (k = 1…8), game tick
   order (landings → `applyImpact`, then `stepUnits` with the live aims), all six rules of 4.3 plus the default story
   (item 3); 4 two abilities at yaws 0 and 90° 400 ms apart, plus the map-edge and unit-gap stop rules (item 4);
   5 determinism (item 5); 6 the refill wave rule of 4.6.

### Interpretations and choices (where the spec leaves room)

- **Validator vs `rev2/layout.mjs`.** The reference's built-in `SLOTS` are the *first* layout; the revised 4.3 result
  is reproduced only with `node layout.mjs --slot D1=1,-12,-18 --slot D2=5,12,-18 --slot H3=1,20.8,-12 --slot
  R1=2,-14,-4 --slot R2=3,13,-10 --slot Q2=2,8,-10 --slot Q3=3,-2,-13 --slot Q4=4,12,-3 --bars --clear 6 --grow 3
  --h3rx 20` (`--bars` for rule 6's health bars, `--h3rx 20` for rule 4's |rx| ≥ 20). Differences of mine, none
  changing a result: (a) the game's tick order (impacts before the tick's retreat step; the reference steps first
  and then impacts, which gives the same number of retreat steps before each impact); (b) the sightline samples up
  to the highest box or bar top + grow (the reference stops at y 21, short of the dump's mast 20.3 + 3); (c) bars
  span the camera's right axis at every yaw (the reference's world-x bar is only right at yaw 0); (d) unit
  rectangles use exact unit heading vectors (the reference uses (−0.5, 0.866) unnormalised).
- **Headings** are world angles, facing (cos a, sin a); army.js draws `rotation.y = −a` for a model facing +x. Dumps
  face right(yaw), i.e. axis-aligned with the formation's camera frame, so the layout is the same at every yaw.
- **Retreats do not change the sim heading** for any type (tanks must keep theirs; troopers and trucks may turn
  in the drawing only). A new hit replaces a running retreat or march.
- **Refill:** "no reticle is live" = `liveAims` empty (aims whose bomb has not landed; a reticle fading out after its
  impact does not hold a wave). `hash(slot, wave)` uses the slot index 0…25 and a 0-based wave counter kept by the
  caller. Order inside `army.step`: `refillSchedule` + `queueRefill`, then `stepUnits` (a refill scheduled to start
  this tick appears this tick). A queued unit is not alive until its start tick; it then appears at its staging
  point with full HP and marches straight home at its type's speed, with no stop rules (4.4 says "marches
  straight"); on arrival it faces its slot heading. Dumps rebuild in place 18 s after their death whatever the
  reticles do, alive (targetable) from the rebuild tick (`spawnTick`; the 2.5 s rise is drawing).
- A killed unit's hp is set to 0 (spec: "hp is a float, shown floored").

### Evidence (scratch files in `C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/army/`)

- `node tools/test_army.mjs` → 52 `ok`, 0 FAIL, exit 0 (Node v24.20.0, about 0.2 s). Key lines: positions at
  W = (0, 0) match the 4.3 table (worst 0.000 u); yaw 0 rules 1-6 pass; kills per bomb [3, 4, 6, 3, 4]; kill sets
  D1,Q1a,Q1b / Q2a-c,R1 / H3,Q1c,Q3a-c,R2 / Q4a-c / D2,Q6a-c; flank deaths H3, Q1a, Q1b, Q1c, Q6a, Q6b, 14 engulfed,
  none vaporised; survivors H1, H2, Q5a-c, R3; **H3 24.01 u from S1, killed by S3 at 26.20 u (rx −20.3, rz −16.5)
  after backing 9.10 u**; smallest gap 1.40 u (Q4a-Q4b); smallest aim clearance 6.51 u (Q2a at S2); H1 145, H2 160,
  R3 57 HP at the reference's end posts (within the reference's 0.1 rounding); score 440; sightline clear with boxes
  grown by 6 u; the same story and all rules at 45°…360°; strikePlan's aims equal W + fromCam(AIM_OFFSETS) at 9 yaws
  (error 0); first refill wave R1, Q2a, Q2b, Q2c at tick 456 (+6.1 s after impact 1, as `rev2/refill.mjs`).
- Reference run: `node rev2/layout.mjs <revised --slot args above> --bars --clear 6 --grow 3 --h3rx 20 --units` →
  `ALL RULES PASS`, the same story line by line (S1 kills 3 … S5 kills 4, H3 26.2 flank rx −20.3 rz −16.5 moved
  9.1), alive H1 45 % at (−79.3, −2.9), H2 50 % at (71.7, 32.1), R3 41 % at (50.6, −55.0). With `--grow 6`: pass.
- Mutation check `node mut.mjs F:/Code/Applications/Precision_strike_fable` (copies armyRules.js, strikePlan.js,
  common.js and the test into `mut_tree/`, one mutation of armyRules.js at a time): control passes, **37 of 37
  mutants fail the test** (damage radii, structure bonus, each of the 8 revised slots back to the first layout, H3
  1 u closer, tank retreat speed/time, squad side, slot heading, frame rotation, zone yaw, each stop rule removed,
  zone stop when inside, near-zone depth, engulf radius, kill classification, rz sign, retreat direction, wave gap,
  refill delay, live-reticle hold, ash timing, dump rebuild, staging, march arrival, hp clamp, trooper hp, dump top).
  Output in `mut_out.txt`.
- I-12: `grep -nE "Math\.random|Date\.now|performance\.now" js/entities/armyRules.js` → no match. No import line
  carries a query string. No StarCraft names in the two files (a grep for unit/commander names matches only "t*han*"
  in "than" and the harness camera option name `sc2`).

### Open problems

- **Spec erratum (5.2, also `army_readability.md` 5.4):** the quoted near-zone depth of the truck, 32.0 u, does not
  follow from the formula `21 + r + 0.675·h` with r 5, h 8.5, which gives **31.74 u** (32.0 would need h ≈ 8.9).
  The code and the test use the formula; the test checks the formula's depths (30.925, 31.7375, 36.75, 42.125).
  No layout result depends on it (no truck stands near that edge).
- The default story never exercises the map-edge or unit-gap stop rule, nor a 'vaporised' death; section 4 and 2
  of the test cover them with constructed units instead.

### Requests

- none to other roles. For the orchestrator: correct the truck depth in ABILITY_SPEC 5.2 (32.0 → 31.7) if the spec
  is revised. For INTEGRATION (information, no action): `Unit.slot` ids are exactly the ones `check_meta.mjs` expects in
  `army.survivors` ('H1', 'Q5a', ...).

## Phase 1, item 3: done 2026-12-01

Scope: ABILITY_SPEC 9.4 ARMY item 3, `js/entities/army.js` (new, 643 lines) and `tools/harness/army_preload.js`
(new). No other source file was edited. `armyRules.js` and `tools/test_army.mjs` are unchanged since items 1-2.

### What I did

1. **`js/entities/army.js`**: draws what `armyRules.js` decides. Interface as 4.7 / I-8: `new Army(game)`, `units`,
   `bars.mesh`, `enabled`, `visible`, `setVisible(on)`, `step(liveAims)`, `impact(x, z, t0, yaw) -> { kills, hits,
   score }`, `draw(renderTime, camera)`, `rockAvoid()`, `alive()`.
   - **Meshes:** trooper, rocket truck, heavy tank hull, fuel dump and a separate tank turret (5 InstancedMeshes,
     one shared vertex-colour `MeshLambertMaterial`), built from boxes and cylinders per `army_readability.md` 3.3
     with the 3.2 palette; TEAM and GLOW parts carry a vertex attribute `aTeam = 1`. One instanced billboard
     health-bar mesh (`ShaderMaterial`). Every geometry, material, mesh and attribute is made in the constructor;
     a hidden unit, turret or bar is a zero-scaled instance, never a hidden mesh. Draw calls: 5 meshes x 2 (shadow +
     colour) + 1 bar mesh = 11 on HIGH, 6 on LOW, the same in every bar mode.
   - **Reactions** (4.5, constants moved unchanged from today's game.js:96-102): lean away from the blast
     (`tiltDeg * f * track`), permanent scorch (product over hits, 250 ms), hot flash within 30 u, fire light
     18-40 u, units inside a ball younger than 1300 ms not drawn. Tanks that are hit: recoil hop 0.8 u and slide
     1.5 u over 200 ms (back by 600 ms, then the sim's retreat), gun turns onto the impact point over 400 ms and
     holds; idle tanks scan 6 deg at 0.35 Hz. Troopers: idle sway 1 deg at 1.3 Hz, 0.3 u march bob per 3.2 u stride.
     A rebuilt dump rises from y -15 over 2.5 s.
   - **Deaths:** killed inside the fire (`engulfed`, `vaporised`) -> hidden until 1300 ms, then a pale ash remnant in
     its final death pose, sinking after `ASH_HOLD_MS`, gone at 4.3 s. Killed at the flank -> a wreck: death pose
     eased over 260 ms (trooper falls 90 deg sideways on screen; truck hops 4 u and rolls 105 deg about its long
     axis; tank yaw-twists 25 deg, rolls 7 deg, nose 1 u down; dump squashes to 0.28 and tilts 6 deg), charred to
     `ASH_TINT` over 300 ms with fading embers (2.5 s), lies for the type's wreck life, then sinks. The fall side is
     `normalize(sign(dir . right) * right + 0.4 * dir)` in the camera yaw at the impact, so falls read sideways on
     screen. A dead tank's turret is blown off along the fall side on a closed-form arc (600 ms, 6 u up, 8 u out,
     60 deg roll) and lies beside the hull, sinking with it.
   - **Health bars** (`army_readability.md` 6.1-6.3): left-anchored fill, green > 0.6 > yellow > 0.3 > red, dark frame
     0.25 u at alpha 0.85, white damage trail shrinking into the fill at 600-900 ms, separators every 100 HP on units
     with maxHp >= 200, hidden 0-400 ms after an impact within 35 u then a 150 ms fade-in, at least 4 px tall,
     `renderOrder` 15, billboarded in view space. Modes from `game.settings.healthBars`: `always` | `damaged` | `off`
     (any other value, such as today's `'sc2'`, means `always`). Only standing units have bars.
   - **Refill** (4.6): `step` runs `refillSchedule` + `queueRefill` (wave counter), then `stepUnits`; a unit that
     (re)appears resets its drawing records. Queued units are hidden; refills march in from their staging points.
   - I-12: no random numbers and no clock. Drawing is a closed form of the render time: each record stores its `t0`,
     and a record whose `t0` lies after the render time is not drawn yet (the unit stands with its old bar).
     Positions are interpolated with `alpha = clamp((renderTime - game.simTime) * 60 + 1, 0, 1)`.
2. **`tools/harness/army_preload.js`** (phase-1 harness module, to be deleted in item 4): `install(game)` hides
   today's static targets, `_infantryMesh` and `healthBars.mesh` and builds the army inside its own
   `withRandom(mulberry32(0xa2a1))`. It wraps three things:
   - `game.tick`: `army.step` runs after today's tick, with `liveAims` = today's squadron reticles whose bomb has
     not landed (`r.t < r.impactTick`), each with the camera yaw cached when first seen;
   - `game._detonate`: `army.impact(x, z, _simTime + frac/60, stage._theta)` runs after today's detonation;
   - `stage.render`: `army.draw(game.renderTime, camera)` runs first.

   It then compiles the army's two programs and measures the army's draw calls (the frame with the army minus the
   same frame without it). It reports every impact's kills, hits, score, survivors and the mean CPU cost of
   step/draw so far with `console.warn('[army] ...')`, which lands in `meta.warnings`. Debug hooks for close views:
   `--eval "window.__armyCam={eye,at,fov}"` and `--eval "window.__armyBars='damaged'"`.

### Interpretations and choices

- **Ash colour.** The literal 4.5 multiplier `ASH_TINT` (0.6, 0.5, 0.45) applied to the dark gunmetal palette gives
  near-black remnants. That contradicts "pale ash" in 4.5 and the owner's look ("little black soot").
  Ash remnants therefore first map each vertex colour to `0.45 + 1.2 * luma` (instance attribute `iAsh.y`) and then
  apply `ASH_TINT`. They read as light beige ash and keep the shading between their parts. Flank wrecks keep the
  spec's charring (dark) with the teal greyed (`iAsh.x` mixes `aTeam` parts to grey 0.28).
- **Turret pivot** (-1.2, 6.3, 0) in the hull frame; the turret geometry is built relative to it.
- **Tank death pose.** 4.5 gives the twist; the roll 7 deg toward the fall side and the 1 u nose-down are mine, so
  the wreck does not read as an intact parked tank. The blown-off turret makes the kill unmistakable.
- **Bar size far away.** The 4 px minimum grows the height fully but the width only by the square root of the
  same factor. Squad bars no longer run together in a far overview. In the default SC2 view the factor is 1, so
  nothing changes there (the -1500 frame is byte-identical before and after the change).
- `rockAvoid()` = every slot's post with radius `TYPES[type].r + 4`.
- A refill's or a rebuilt dump's `spawnT` is `game.simTime` of the tick it appears (today's `get simTime()`).
- The preload's `liveAims` come from today's reticles (`t < impactTick`); after the switch-over the game passes
  its own aims.
- The program count at install is 25 -> 27 (the army's Lambert `onBeforeCompile` variant and the bar shader). It
  stays 27 -> 27 through the strike at HIGH and LOW.

### Evidence (captures in `C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/army/`)

- `node tools/test_army.mjs` -> 52 `ok`, "all army checks passed", exit 0.
- The task's command `node tools/harness/capture.mjs --squadron 1 --preload tools/harness/army_preload.js --times
  -1500,0,400,1600,2400,3200 --out <scratch>/r7 --prefix a`:
  - `meta.preload.result` reports units 26, alive 26, armyCalls 11 (24 -> 35), programs [25, 27], geometries 30,
    textures 17. Vertices: trooper 504, truck 1236, tank 1056, dump 2628, turret 384.
  - Frame calls are 37/48/48/49/43/39, programs 27 -> 27, errors [].
  - Kills per impact are [3, 4, 6, 3, 4], the same sets as the unit test:
    - S1: D1 engulfed, Q1a and Q1b flank; H1 and H3 hurt to 145/320.
    - S2: R1 and Q2a-c engulfed.
    - S3: H3 flank at 26.2 u, R2 and Q3a-c engulfed, Q1c flank.
    - S4: Q4a-c engulfed; H2 hurt to 160/320.
    - S5: D2 and Q6c engulfed, Q6a and Q6b flank; R3 hurt to 57/140.
  - Score by type values is 60 + 55 + 125 + 30 + 70 = 340. The test's 440 adds the multi-kill bonus.
  - Six units are alive at the end.
  - CPU cost: `army.step` 0.0075 ms/tick over 492 ticks; `army.draw` 0.037 ms/frame over 496 frames (budget 0.2 ms).
- The same command again into `r8` -> 6 of 6 PNGs byte-identical to `r7`. Earlier, two runs before the other
  roles' latest vfx changes were also identical to each other (`det1`, `det2`).
- Draw calls per frame, army shown minus hidden (same frames; earlier runs of the same command):
  - HIGH: 37-26, 48-37, 49-38, 39-28 = 11 each.
  - `--quality LOW`: 25-19, 31-25, 32-26, 25-19 = 6 each.
  - Bar modes `damaged` and `off` give the same totals as `always`.
  - The `--quality LOW` run (`r8/lo`) has frame totals 25/31/32/25, programs 27 -> 27, errors [].
  - Note: `meta.preload.result.armyCalls` is measured at install, before the harness applies `--quality`, so it
    always reads the HIGH value.
- Frames looked at:
  - **Main sheet (`r7/a_*`).** At -1500 every unit reads (dump, tanks, trucks, troopers in their squads), bars
    sit above each unit, and the five ring centres are bare ground. At 0 the hot flash shows and the bars near
    S1 are hidden. From 1600 H1 shows a yellow 45 % bar with separators. At 2400-3200 D1 and R1 are pale ash, H3
    is a dark wreck, H2 has a yellow bar, and the gun points at its impact.
  - **S1 close (`r8/c1_*`, `--cam close`).** At 0 ms the flash; at 100-200 ms Q1a and Q1b fall sideways; at
    200-400 ms H1 scorches and turns its gun; at 600 ms the yellow bars with white trails; from 1300 ms D1's pale
    ash; at 4300 ms D1's ash is gone while H3's wreck and the dark Q1 wrecks remain.
  - **S3 close (`r8/c3_*`).** S2's and S3's columns fill the view at 1500-2100. By 2800-3700 H3's wreck and its
    turret lie beside the hull.
  - **LOW (`r8/lo_*`).** Same reading without shadows.
  - **Overview (`r7/ov_*`, camera at (0, 400, 400)).** Bars are now about unit width, where the earlier `r6/ov`
    had the old width growth.
  - **Earlier runs (before the summary point).** Trucks of the first refill enter at about 8 s and a dozen
    troopers at 12 s; the dump rises at 18-20.6 s.
- `grep -nE "Math\.random|Date\.now|performance\.now" js/entities/army.js js/entities/armyRules.js` -> no match
  (exit 1). Import lines carry no query string. A grep for StarCraft unit and commander names matches only
  "au*thor*ed" in a comment. `new THREE.*` in `army.js` appears only in the recipe/merge/material builders, the
  bar and Army constructors, and module-level CPU scratch objects (matrices, vectors, quaternions, colour).
  `node --check` passes on both files.

### Open problems

- **H3's death is partly hidden in the SC2 view.** H3 dies at S3, about 0.7 s after S2, whose orange column stands
  between it and the camera. The turret arc shows above the column; the wreck is clear from about 2.8 s. This is
  a layout fact (4.3), not a drawing bug.
- **The hot flash turns the teal stripes lime or sand for about 200 ms** (`HOT_RGB` 1.8/1.3/0.9 moved unchanged
  from game.js). It reads as heat, but the orchestrator may want it checked.
- **Marching refills snap to their slot heading on arrival** (`armyRules` sets it at arrival; the drawing has no
  turn). This is minor and only visible at about 8-12 s.
- **Ash colour deviates from the literal 4.5 multiplier** (see Interpretations).
- In a far overview (400 u), the three bars of one squad still touch (4 px minimum height). This does not happen
  in the default view.
- `squadron.js` has a newer `.wip.js` than its live file during every capture, so these frames do not show
  SQUADRON's work in progress. Other roles changed `js/vfx/{billows,groundFx,impactCore,textures,timeline}.js`
  during this run; the r7/r8 frames include those changes.
- **Accidental harness output.** I ran `node tools/harness/capture.mjs --help`, which has no help option. It ran
  a default capture (no preload) and overwrote `tools/harness/shots/ours_*.png` and `ours_meta.json`
  (harness-generated frames, 2026-12-01 03:40). No source file was touched. Anyone relying on the previous
  `ours_*` frames should re-capture.

### Requests

- **INTEGRATION (I-8, I-11, item 4).** `js/core/game.js` should do the following:
  - construct `new Army(game)` once at init inside `withRandom` (three.js uuids) and put `army.bars.mesh` where
    today's `healthBars.mesh` is;
  - in `_detonate`, call `army.impact(x, z, t0, yaw)` with the same `t0` as today's hit reactions
    (`_simTime + frac/60`) and the camera yaw at the impact;
  - call `army.step(liveAims)` once per tick after that tick's impacts; `liveAims` = `[{ x, z, yaw }]` of every
    aim whose bomb has not landed, each in its own ability's yaw;
  - call `army.draw(renderTime, camera)` after the camera update and before `stage.render`;
  - pass `army.rockAvoid()` to the ground's rock placement;
  - remove today's targets, garrison and `HealthBars`;
  - keep `get simTime()` (army.js reads `game.simTime`, `game.settings.healthBars`, `game.stage.renderer` and
    `game.scene`);
  - change the `healthBars` setting to `'always' | 'damaged' | 'off'` (default `'always'`; today's `'sc2'` is
    read as `'always'`).
- **INTEGRATION.** `_warmUpShaders`, including its `setQuality` call `_warmUpShaders(false)`, must compile the
  army's programs:
  - the Lambert variant with `onBeforeCompile` (instancing, instance colour, shadows on HIGH);
  - the bar `ShaderMaterial`.

  With the army in the scene, `renderer.compile(scene, camera)` does this, as the preload shows (25 -> 27 at
  install, then 27 -> 27 through the strike at HIGH and LOW).
- **Orchestrator.** The spec erratum from items 1-2 stands (truck near-zone depth 31.74 u, not 32.0).
  Optionally, decide whether the pale ash mapping (Interpretations) should replace the literal `ASH_TINT` wording
  in 4.5.

## Phase 2, item 4 (switch-over): 2026-12-01

Scope: ABILITY_SPEC 9.4 ARMY item 4, "adjust `army.js` to I-8 as INTEGRATION lands it; delete
`army_preload.js`". `js/entities/army.js` is edited and `tools/harness/army_preload.js` is **deleted** (a copy
is in the scratch folder `p2/orig/`). `armyRules.js` and `tools/test_army.mjs` are unchanged.

**Result:** the integrated game loads and runs the army with no page errors.
- Kills per impact [3, 4, 6, 3, 4]; survivors H1, H2, R3, Q5a-c; score 440.
- `check_meta.mjs --army 1`: all rules pass.
- Draw calls: the army draws exactly 11 on HIGH and 6 on LOW in every frame and every bar mode.
- Programs 23 → 23; geometries and textures unchanged through the strike.
- Army step + draw: 0.08-0.16 ms per frame (budget 0.2).
- Two captures are byte-identical.

### What I did

INTEGRATION's new `js/core/game.js` (03:56) landed while I worked, so `army.js` is adjusted to the code as landed,
not only to the I-8 text. game.js calls, in order:
- `new Army(this)` in `withRandom(mulberry32(0xa2a1))` after `_initFx`, then `healthBars = army.bars`,
  `setVisible(settings.showArmy !== false)`, seeded `addRocks([...rockAvoid(), {0, -40, 170}])` and
  `_warmUpShaders()`. The warm-up sets `enabled = true` and `setVisible(true)` for its compile and render when the
  army is hidden or disabled, then restores both.
- `army.impact(x, z, t0, stage._theta || 0)` in `_detonate`, with `t0 = _simTime + frac/60`.
- `army.step(liveAims)` after `reticlePool.step()`, then `alive()` for the Enemies stat.
- In `_frame`: `setVisible(settings.showArmy)` when it differs, then `army.draw(renderTime, camera)` after
  `fx.update` and before `stage.render`.
- Combat text from `TYPES` imported from `armyRules.js` (`top`, `score`, `label`).

Changes to `army.js`, all small; drawing is unchanged:
1. **`alive()` returns 0 while `enabled` is false.** `--army none` means "no units, no damage" (8.3), so the
   Enemies stat reads 0 instead of 26.
2. **`impact()` throws on a non-finite x, z, t0 or yaw.** It names the bad argument. A NaN would otherwise turn
   every instance matrix it touches into NaN with no error.
3. The `_hpBefore` scratch array is allocated in the constructor, not at the first impact. No allocation then.
4. The header comment now describes the wiring as landed (call sites, what is read). `army.js` does not read
   `game.view`: nothing in 4.5 or 6.x depends on the view.

Tried and removed:
- Reading `settings.showArmy` inside `army.draw`. game.js already passes the setting through `setVisible`
  every frame. Its `_warmUpShaders` override would then fail: with `--army 0`, the meshes would stay hidden
  during the warm-up render and miss its shadow pass.
- Re-exporting `TYPES` from `army.js`. game.js imports it from `armyRules.js`.

`tools/harness/army_preload.js`:
- While the integrated game could not load yet, I first made `install()` refuse to run (with a clear error) on a
  page that has `game.army`, `game.reticlePool` or `game.castStrike`. On such a page it would have built a
  second army, hidden the real army's bars through `game.healthBars`, and thrown every tick on the missing
  `game.reticles`.
- Once the integrated game loaded (04:05), I deleted the file. Nothing imports it.
- The usage example in the header comment of `tools/harness/capture.mjs:27` still names it (see Requests).

### Evidence

All scratch files are in
`C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/army/p2/`.

- `node tools/test_army.mjs` → 52 `ok`, "all army checks passed", exit 0 (`test_army_out3.txt`, after the
  last edit).
- `node --check js/entities/army.js` → ok.
- `grep -nE "Math\.random|Date\.now|performance\.now" js/entities/army.js js/entities/armyRules.js` → no
  match (exit 1). Import lines carry no query string.
- The R2 name grep (`Horner|Han &|\bMira|strike fighter|starcraft`) over `army.js`, `armyRules.js` and
  `test_army.mjs` → no match.
- **Offline I-8 driver** `node p2/drive_i8.mjs` → 53 `ok`, 0 FAIL, exit 0 (`drive_out.txt`). The set-up:
  - Real three.js r128 (the local vendor copy AIRCRAFT also used) and the real `StrikeAbility`, `strikePlan`,
    `armyRules` and `army.js`.
  - A fake game shaped like the landed game.js: the init order of I-8; the tick order of I-11, with stub
    fighters and bombs on `LaneMover` and `bombAt`; and `_frame`'s `showArmy` sync, then `draw` at
    `renderTime = simTime − 1/60` (the harness's alpha 0).
  - Every THREE class is wrapped to count constructions. `Math.random`, `Date.now` and `performance.now` throw
    for every tick and frame.

  Results:
  - Init: 6 meshes in `game.scene`, 6 geometries, 2 materials, `frustumCulled` false. The 5 unit meshes cast
    and receive shadows and the bar mesh does not. Bars: `renderOrder` 15, transparent, depth test and write.
    `game.healthBars.mesh` exists. `rockAvoid()` gives 26 finite discs.
  - Default strike: impacts at ticks [90, 138, 181, 212, 280] after the click, frac 1, miss 0, and
    `t0 = S + I_k/60`. Kills [3, 4, 6, 3, 4] with the 8.2 kill sets. Flank deaths are H3, Q1a, Q1b, Q1c, Q6a and
    Q6b. Score 340 + multi-kill 100 = 440. H1 145, H2 160, R3 57.
  - Drawing at harness-timed frames:
    - −17 ms: D1, Q1a and Q1b are dead in the sim but still drawn standing with full bars.
    - +0: D1 is hidden in the ball; the H1 and H3 bars are hidden.
    - +200 ms: Q1a and Q1b are falling (up.y 0.084).
    - +400 ms: the H1 bar is still hidden.
    - +700 ms: H1 fill is 0.453 and its trail 0.818.
    - +1000 ms: the trail equals the fill.
    - +1500 ms: D1 is pale ash (iAsh 1, 1) and Q1a a charred wreck (iAsh 1, 0).
    - +4400 ms: D1 is gone and Q1a is still there.
    - +7100 ms: Q1a is gone.
    - H3's turret sits 1.2 u off the hull before S3 and is blown 7.69 u aside by +700 ms.
  - At I5 + 60: bars in mode `always` on the 6 survivors; `damaged` on H1, H2 and R3; `off` shows none, but the
    bar mesh stays drawn. `sc2` reads as `always`. H1, H2 and R3 are yellow, Q5 green.
  - Later: the first refill wave (R1, Q2a, Q2b, Q2c) appears at ticks 456, 474, 492 and 510, and D1 is rebuilt
    18 s after its death.
  - Over 1360 ticks and frames:
    - every buffer is finite and all 6 meshes are visible in every frame;
    - **no THREE object of any class is constructed after init**;
    - the units equal a pure `armyRules` replay of the same calls;
    - two runs give identical buffers in every frame (sha256).
  - `settings.showArmy = false` (`--army 0`): no mesh is visible in any frame and kills are still
    [3, 4, 6, 3, 4]. The warm-up override shows all 6 meshes and then hides them again.
  - `enabled = false` (`--army none`): no kills, hits or score; no mesh visible; `alive()` 0; `ticks` frozen.
    The warm-up override works the same way.
  - Two abilities, one at yaw 0 and one at yaw 90°, 400 ms apart: 10 impacts; the live aims of both yaws are
    present in the same ticks; the result equals the pure replay with finite buffers.
  - `impact()` throws on NaN, undefined or infinite arguments.
  - CPU in node: step 0.003 ms/tick, draw 0.013 ms/frame.
- **Integrated game in the browser** (10.4, 10.5).
  - First try, 04:00: `tools/harness/capture.mjs` was mid-edit by INTEGRATION and stopped with `ReferenceError:
    NAPALM is not defined` at :409 (`p2/int1/log.txt`). I waited until the file had been unchanged for 2 min
    (04:04:47).
  - `node tools/harness/capture.mjs --army 1 --times -1600,-17,0,400,1600,2400,3700 --out p2/int2 --prefix a`:
    - exit 0, `errors []`, no warnings;
    - impacts at ticks [90, 138, 181, 212, 280], miss 0, frac 1;
    - `meta.army`: kills [3, 4, 6, 3, 4], the same kill sets as the unit test; hurt H1 and H3 145/320, H2 160/320,
      R3 57/140; score per impact [60, 55, 125, 30, 70]; score 440; alive 6; survivors H1, H2, R3, Q5a, Q5b,
      Q5c; HUD stats { strikes 1, kills 20, enemies 6 };
    - programs 23 → 23; memory 27 geometries and 17 textures before and after.
  - `node tools/harness/check_meta.mjs p2/int2/a_meta.json --army 1` → PASS for impacts, ages, fighters (peak 2),
    bombs (4.2 px at −17 ms), programs, errors, calls (peak 47) and army; "all rules pass", exit 0.
  - **Draw calls** (`p2/calls/`), frames −1600 / 0 / 1600 / 2400, army on minus `--army none`:
    - HIGH: 32/47/47/45 − 21/36/36/34 = **11** in every frame;
    - LOW: 20/31/31/29 − 14/25/25/23 = **6** in every frame;
    - `--eval "game.settings.healthBars='damaged'"` and `'off'` give the same totals as `always` (32/47/47/45);
    - `--army 0` gives the `--army none` totals, with the army hidden and damage still running (kills
      [3, 4, 6, 3, 4]);
    - `--army none`: kills all 0, `alive` 0, enemies 0;
    - programs 23 → 23 and memory unchanged in all 7 runs; no page errors.
  - After deleting `army_preload.js`, the same `--army 1` capture again (`p2/int3`): **7 of 7 PNGs byte-identical**
    to `p2/int2`; check_meta passes again.
  - `node tools/harness/perf.mjs --skip cost,multi,stress,micro,switch` (INTEGRATION's tool, runs 0-1 only, HIGH),
    twice:
    - before a strike: 32 calls, 21 without the army, so the army draws 11; enemies 26;
    - one ability: programs 23 → 23, memory unchanged, budgets pass;
    - **army step + draw 0.163 and 0.081 ms per frame** (budget 0.2). The figure tracks the load from the other
      roles' headless browsers (31 chrome processes): the median frame was 25.6 and 20 ms in the two runs.
- **Frames looked at** (`p2/int2`, `p2/calls`):
  - −1600: all 26 units with full green bars; ring centres bare.
  - −17: every unit still standing with full bars. impactCore's 40 ms pre-light (`PRE_MS`, EXPLOSION's design)
    already glows at S1; the army reacts from t0 as 4.5 says.
  - 0: D1 hidden in the ball; H1, H3, Q1a and Q1b in the hot flash; bars near S1 hidden.
  - +400: Q1a and Q1b fallen as dark wrecks; H1 and H3 scorched with their guns on the impact.
  - +1600: H1 backing off with a yellow bar; D1 as pale ash.
  - +3700: H3's wreck with the turret off beside it; pale ash where the trucks and squads died; yellow bars on
    H1, H2 and R3; green bars on Q5.
  - LOW: the same reading without shadows. Mode `damaged` at +2400: only H1's bar, since H2's is inside its
    0-400 ms hide window after S4.
  - One cosmetic point, not ARMY's: on HIGH at +2400 one of D1's ash discs looks olive. A 4x crop
    (`p2/calls/ash_crop_high_low.png`) shows S1/S2's semi-transparent dead smoke and its shadow over the pale
    ash. LOW shows the same more faintly. This is EXPLOSION's open C7 item (dead smoke reads olive over tan).

### Open problems

- I-10: `index.html` maps `army.js` and `armyRules.js` to `?v=ab1`. `army.js` changed after that entry appeared
  (03:56). This is fine if `ab1` has not shipped; otherwise the entry needs a bump (INTEGRATION's file).
- The open problems of item 3 stand:
  - H3's death is partly behind S2's column;
  - the hot flash tints teal parts lime for about 200 ms;
  - refills snap to their slot heading on arrival;
  - pale ash vs the literal `ASH_TINT` wording.
- The perf run covered runs 0-1 on HIGH only. Runs 2-7, LOW perf and the full 10.5 table are INTEGRATION's
  landing runs (item 6).

### Requests

- **INTEGRATION**: `tools/harness/army_preload.js` is deleted (9.4 ARMY item 4). The usage example in the
  header comment at `tools/harness/capture.mjs:27` (`e.g. tools/harness/army_preload.js`) names a file that no
  longer exists. Please replace it with a generic example such as `e.g. tools/harness/my_preload.js`.
- **INTEGRATION** (information): `army.alive()` is 0 while `army.enabled` is false, so with `--army none` the
  Enemies stat and `meta.army.alive` read 0 (seen in `p2/calls/HIGH_none_meta.json`). `army.impact()` throws on
  non-finite arguments; game.js passes `stage._theta || 0`, so that never fires today.
- **INTEGRATION** (information): `army.js` does not read `settings.showArmy`. game.js's per-frame
  `setVisible(showArmy)` and the `_warmUpShaders` override are the only switches, and they work as landed.

## Round 1 fixes (FIXER, judged round 1): 2026-12-01

Files: `js/entities/armyRules.js`, `js/entities/army.js`, `tools/test_army.mjs` (copies of the round-0 versions
in the scratch folder `ab/army/r2/orig/`). Kills per impact stay [3, 4, 6, 3, 4], survivors H1, H2, R3, Q5a-c,
score 440, so `check_meta`'s army rule does not change. `node tools/test_army.mjs`: 53 checks, all pass.

### What I did, issue by issue

1. **The hunted kill is seen (rule 7)**, armyRules SLOTS and test_army.
   - New rule 7 in `runLayout`, using the harness sc2 camera (eye/look-at in the click's camera frame, FOV 27,
     1050x658). A column is the screen quad of aim ±18 u, from 0 to 76 u high, while it is younger than 2.5 s.
   - **No layout passes the strict rule** (the hunted tank's whole box clear of every young column, kill to
     +600 ms). Three searches, all in scratch `r2/`:
     - `hunt.mjs`: all 10 hitter/killer pairs on a 1 u grid with 12 headings. Zero passing positions; the best
       S1-to-S3 position overlaps by 38 px.
     - `hunt2.mjs`: depth-aware (a column hides the tank only if it stands in front), columns 110 u tall.
       Zero passing positions.
     - `hunt3.mjs`: the real `applyImpact`/`stepUnits` rules. Only three hunt stories exist at all (S1>S3,
       S1>S2, S2>S4), and none passes.
   - So the rule as landed has two parts:
     - **Hull:** at least 45 % of the hunted tank's box sample points are outside every young column at kill,
       +300 and +600 ms. H3 measures 50 %.
     - **Turret (the judges' fallback):** the turret body is completely clear in flight (+300 to +975 ms) of
       the columns as tall as they are drawn (100 u; measured with `--solo 2`: S2's top is about 86 u at
       +420 ms, 95 u at +720 ms and 101 u at +1320 ms of its age), and at rest (+1050, +1500 ms) of the 76-u
       columns. H3's turret clears by 1.8 px.
   - H3 is now at S1 + (20, -13.5), facing the viewer (slot `head` [0, 1]). It is hit at 24.1 u, backs 8.4 u
     and stops at the near zone of S5 (retreatEnd 'zone'). S3 kills it at 28.6 u (rx -22.0, rz -18.2).
   - **Turret throw** (`TURRET_THROW` and `turretThrow`/`turretFlight` in armyRules.js, so the drawing and
     the test share one formula):
     - 28 u out, 32 u up, over 1000 ms; the round-0 draft had 6 u over 600 ms.
     - Direction: normalize(away − 2·toward(yaw)). The up-screen bias fades out for a tank in front of the
       impact, so the turret never flies back through the column.
     - A tank killed inside the fire keeps its turret 6 u from the ring.
     - Mutation check: with the old 11 u / 16 u throw, rule 7 fails (turret gap -49 px), and so does the test
       (exit 1).
2. **Flank wrecks are pale.**
   - `P.pale = fire ? 1 : WRECK_PALE·w` (WRECK_PALE 0.62). The brightness multiplier is WRECK_K 0.92 for
     wrecks and ASH_K 0.85 for ash.
   - The pale map keeps more contrast between parts: 0.30 + 1.6·luma.
   - The drawn ash tint is ASH_TINT taken half-way to grey, because the full (0.6, 0.5, 0.45) read as beige.
3. **Fire light replaces the additive tint.**
   - New instance attribute `iFire` (vec4), created in the constructor, so the program stays the same:
     23 → 23 programs on HIGH and LOW.
   - The column lights the side of the unit that faces it. The shader adds FIRE_RGB (2.5, 0.75, 0) ·
     lit · wrap(n·l) to the Lambert irradiance (wrap 0.15; light direction toward a point 14 u up the column),
     and the albedo multiplies it.
   - The hot flash is a mild multiplier, HOT_RGB (1.35, 1.05, 0.8), over 120 ms.
   - Measured at +0 (`cap/B`): H3's front face (200, 89, 40) and top (233, 123, 73), orange rather than yellow.
4. **No neon teal.**
   - While a unit is hot or lit, its teal folds into HULL at min(1, 2.5·heat). Dead units fold to ASH_GREY.
   - LIT_TRACK is 1 to 220 ms, 0.35 at 380 ms and 0 at 500 ms, so units are back to gunmetal when their bars
     return.
5. **Army scale.**
   - Troopers are drawn at 1.4x and trucks at 1.15x through the instance matrix. Death-pose slides and lifts
     scale with them.
   - TYPES boxes: trooper [10.2, 16.5, 6.9], truck [19.6, 11.8, 9.1].
   - Bars: trooper w 8.4 at y 15.5; truck at y 14, above its new top.
   - Squads pulled in where the 6 u clearance allows: Q2 (8.5, -11.5), Q3 (-2.5, -14), Q4 (13, -6); R2 is at
     (14, -10). Smallest clearance 6.32 u (Q4a at S4), smallest gap 1.37 u (H2-Q4c).
   - Rules 1-7 pass at all 9 yaws, and the sightline still clears with boxes grown by 6 u.
6. **D1 dies in view.** D1 is now at S1 + (-30, 8), on S1's open left flank, and is a flank death. Rule 7
   requires its box to be clear of the young columns at +0, +200 and +420 ms (gap 0.7 px). H1 moves to
   S1 + (-25, -13) and still survives with 145 HP.
7. **Hunted-heavy beat.** See 1. The turret now rises above S2's smoke at +150 to +300 ms, arcs over it to
   about +900 ms, and comes down nose-first behind it by +1050 ms (`r2/h3c.png`).
8. **Board-game army.**
   - The dead are crumpled in the vertex shader: each vertex drops by up to 45 % of its height and shifts by up
     to ±0.8 u, from a hash of its model-space position in 0.8 u cells, scaled by min(1, 1.6·pale). Equal
     positions move equally, so the low-poly parts stay closed.
   - Ash remnants also slump to 0.5 of their height and wrecks to 0.75, about the ground.
   - The dump collapse is now its own: crushed to 0.5 of its height (0.375 for an ash dump), sheared over
     0.55 along the fall direction, tilted 8° and sunk 0.12 h. With the crumple it reads as a jagged heap, not
     four "cupcakes".

### Evidence (scratch `ab/army/r2/`; every PNG viewed)

- `h3c.png` (crops of `cap/H3c`, `--strike 3 --army 1`, -300 to +4000 ms):
  - H3 is visible with its yellow bar at -300.
  - The turret flies orange-lit out of the S3 fire at +150 to +300, arcs above S2's smoke from +450 to +900,
    and lands at +1050.
  - With today's thinner dead smoke the twisted hull reads from +600.
- `lit2.png` (`--fxonly aircraft,camera`, +0/+80/+280) and `s1b.png` (full FX): the lit side is orange with
  dark shading elsewhere, there are no mint stripes, and units are back to gunmetal by +480.
- `nofx2.png`, `aft2.png`: crumpled wrecks; D1 is a jagged heap at +1600 to +6000.
- `C1.png` (sheet +0 to +6000), `low.png` (LOW), `cmp_gif.png` (`compare.ps1 -RefImpact 16`, side by side with
  the GIF at -1000/0/80/800/1520/3720 ms).
- Luminance of the drawn unit pixels against an `--army none` background (`unitlum.ps1`, `cap/NOFX3` +3720,
  p75 = lit faces, shadows included in the median):

  | Unit | p75 | median | local ground |
  |---|---|---|---|
  | H3 wreck | 105 | 80 | 114 |
  | trooper wrecks | 80 | 50 | 144 |
  | D1 heap | 90 | 68 | 111 |
  | Q1 wrecks | 78 | 64 | 122 |
  | ash S2 | 110 | 88 | 144 |
  | ash right | 89 | 63 | 142 |

  Round 0 was trooper wrecks 20-29 and ash 142-144. Wrecks are now in or near the 80-100 band and the ash sits
  below the ground.
- Draw calls (`cap/ARMY_*` vs `cap/NONE_*`, 8 frames): HIGH 34 − 23 = 11, LOW 22 − 16 = 6.
- `check_meta --army 1`: all rules pass on ARMY_H, ARMY_L, C and H3c, with no page errors.
- Two captures are byte-identical (`ARMY_H` and `ARMY_H2`, 8 frames).
- I-12 grep, import query strings and the StarCraft-name grep are all clean.

### Open problems

- The strict whole-hull visibility rule cannot pass for any hunt story (search results above). The 45 %
  clause is the judges' 76-u model. In captures the hull is hidden behind S2/S3 from +0 to about +450 ms
  (columns are drawn about 100 u tall); the turret arc is what is seen there.
- The landed turret sits about 25 u left-front of S5's aim (outside the ±18 u footprint) when S5 lands, at
  +1650 ms. Its edge is inside S5's camera-near zone. That zone is a unit rule; the turret is only 3.3 u tall.
- The flank troopers still fall over sideways (now crumpled and pale). Refills still snap to their slot
  heading on arrival.
- `ASH_TINT` is unchanged in armyRules.js (spec 4.5), but the drawn tint is half-way to grey (see Requests).

### Requests

- **Orchestrator**: please update ABILITY_SPEC:
  - **4.2**:
    - troopers drawn 1.4x, trucks 1.15x (TYPES `scale`);
    - boxes: trooper [10.2, 16.5, 6.9] top 16.5, truck [19.6, 11.8, 9.1] top 11.8;
    - bars: trooper w 8.4 at y 15.5, truck y 14.
  - **4.3**:
    - new slots D1 (0, -30, 8), H1 (0, -25, -13), H3 (0, 20, -13.5, head [0, 1]), R2 (2, 14, -10),
      Q2 (1, 8.5, -11.5), Q3 (2, -2.5, -14), Q4 (3, 13, -6);
    - D1 is a flank death of S1; flank list D1, Q1a, Q1b, H3, Q1c, Q6a, Q6b; 13 engulfed;
    - H3 numbers: 24.1 u from S1, 8.4 u back to S5's near zone, killed by S3 at 28.6 u;
    - smallest gap 1.37 u (H2-Q4c), clearance 6.32 u (Q4a at S4);
    - rule 7 as above, with the search result that no layout clears the whole hull.
  - **4.5**:
    - turret throw 28 u out, 32 u up, 1000 ms, direction away − 2·toward (faded in front); fire-killed tanks
      keep the turret 6 u from the ring;
    - wrecks pale (WRECK_PALE 0.62, K 0.92), ash K 0.85, pale map 0.30 + 1.6·luma, drawn ash tint half-way to
      grey;
    - hot flash ×(1.35, 1.05, 0.8) over 120 ms; fire light (2.5, 0.75, 0) to 18-40 u, track
      1 / 220 ms → 0.35 / 380 ms → 0 / 500 ms;
    - teal folds to hull while hot or lit;
    - crumple of the dead; dump crush 0.5, shear 0.55, tilt 8°, sink 0.12 h.
- **INTEGRATION**: `index.html` still maps `army.js` and `armyRules.js` to `?v=ab1`. Both changed in this round:
  please bump them (for example to `?v=ab2`). `game.js`'s combat text reads `T.top`, which grew for troopers
  (16.5) and trucks (11.8); nothing to do unless the text should stay at the old height. `check_meta` needs no
  change (the same kills and survivors).
- **EXPLOSION** (information only): rule 7 measures columns about 100 u tall at +700 to +1300 ms in the sc2 view.
  If the column height changes a lot, tell ARMY so `COLUMN_H_DRAWN` in test_army can be re-measured.
