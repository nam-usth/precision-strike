# Survey: the strike VFX against the ability rework

Written 2026-11-30 for workflow A (rework design, run `wf_30b47da1-b1c`). Design only: no project file was edited.
Scope: how the explosion code (`js/vfx/`, the legacy `js/core/vfx.js`) is tied to the parts the rework removes or
changes (attack profiles, release angle, release solver, bomb ballistics, flight paths, napalm, single strikes), the
state of every unpublished `*.wip.js` / `*.dev.js` / `*.dbg.js` file, and the round-5 judge findings that are not in
the live game.

Evidence made for this survey (all under
`C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/rework/`):

| File | What |
|---|---|
| `cap/<prefix>_t<ms>.png`, `cap/<prefix>_meta.json`, `cap/<prefix>.log` | captures: `live` (live tree), `col` (billows+timeline wips), `core` (impactCore.dev), `tex` (textures.dev), `all` (those four), single strike `--anchor 1`; `sqlive`, `sqwip` (aircraftFx+squadron wips), `sqall` (all six) with `--squadron 1 --garrison 0` |
| `sheet_column_core_tex.png` | GIF / live / col / core / tex / all at +0, 200, 360, 480, 720, 1280 (column crop) |
| `sheet_base_zoom.png` | GIF / live / core / col / all, base of the ball at 3x, +0, 200, 360 |
| `sheet_aircraft.png` | GIF / sqlive / sqwip, whole frame, -280 … +3200 |
| `compare3.ps1`, `sd.mjs` | the sheet builder and the cap-contrast / ball-grain script used below |

Every capture exited 0 with no page errors, `fx.errors = []`, programs 25 -> 25, whole-frame draw calls 43 (single
strike) and 48-60 (squadron) both live and swapped.

---

## 1. The strike events

The hub `js/vfx/strikeFx.js` is the only door between the game and the layers. The game calls three events and two
settings; the hub stamps them and fans them out to the layers in the order core, column, ground, aircraft, camera
(`strikeFx.js:30-31`).

### 1.1 Where the game calls them

| Event | Call site | Info passed in |
|---|---|---|
| `spawn` | `game.js:581` in `callStrike()` (`game.js:572-583`) | `{ aircraft, t0: _simTime }` |
| `release` | `game.js:631` in `releaseBomb()` (`game.js:611-632`) | `{ aircraft, bomb, pos, vel (u/tick), t0: _simTime + 1 tick }` |
| `impact` | `game.js:639-641` in `_detonate()` (`game.js:635-660`) | `{ x, z, vel (bomb.body, u/tick), frac, scale (0.9 + Math.random() * 0.3, game.js:637), t0, technique, squad, napalm (settings), burnSec (NAPALM_BURN_SEC) }` |
| `setNapalm(on)` | `game.js:282` (the Napalm checkbox) | bool |
| `setQuality(q)` | `game.js:517` | 'HIGH' / 'LOW' |

### 1.2 Payloads the hub builds

- **ImpactEvent** (`strikeFx.js:199-219`): `id, seed = hashInt(id + 1), t0, x, y = 0, z, pos, vel (u/s), speed, dir,
  fwd, side, heading, dip, scale, frac, technique, squad, napalm, burnSec`. `seed` depends only on how many impacts
  happened since load, not on position.
- **ReleaseEvent** (`strikeFx.js:221-238`): `id, seed, t0, aircraft, bomb, pos, vel (u/s), fwd, technique, squad,
  impact: { x, z, t0 }`. The predicted impact is computed by the hub itself with the physics integrator
  `flyToGround()` imported from `js/physics/ballistics.js` (`strikeFx.js:27, 225, 234`).
- **SpawnEvent** (`strikeFx.js:240-247`): `id, seed, t0, aircraft, technique, squad`.
- `step(simTime)` every tick (`game.js:721`), `update(renderTime)` every frame (`game.js:747`).

### 1.3 Which fields each layer reads

| Layer (file) | impact | release | spawn | other inputs |
|---|---|---|---|---|
| core (`impactCore.js`) | `x, z, t0, seed` (`:305-316, 855-865`) | `impact.{x, z, t0}` only (`:867-869`): the pre-light 40 ms before the predicted hit, handed over to the impact when x, z match within 1 u and t0 within 10 ms (`:858-861`) | – | `ctx.camera` at impact time (camera-relative shafts, spokes, flank: `:311-314`), TL `COLUMN, LIGHT, PRELIGHT, GROUND_GLOW, FLANK_GLOW, RAYS_A, SPOKES, CINDERS, FX_SCALE`, `ctx.lights`, quality |
| column (`billows.js`) | `x, z, t0, seed`; `napalm, burnSec, heading` only for napalm (`:604-611, 722-736`) | – | – | `frame.camera` every frame (`:738-743`), TL `COLUMN, HEAT_*, heatAt, SKIN*, HEATK, CRUST, DEAD, SMOKE_RING, FX_SCALE`, `ctx.atlas.pixels` (gRef, `:133-154`), `ctx.simTime` and `ctx.lights` (napalm only) |
| ground (`groundFx.js`) | `x, z, t0, seed, napalm, burnSec` (`:290-294`) | – | – | `ctx.camera` at impact (`cameraNearA`, `:257-262`), TL `SPOKES, FX_SCALE`; own mesh, RawShaderMaterial and DataTexture made in `createLayer` (`:214-252`) |
| aircraft (`aircraftFx.js`) | – | `bomb, aircraft, t0, seed, impact.t0, technique` (`:768-774`) | `aircraft, t0, seed, technique` (`:762-766`) | `step(simTime)` samples `a.pos, a.quat` per tick (`:776-794, 432-444`); `game.aircraft`, `game.bombs`, `game._released` membership (`:781, 720, 835`); `game.assets.planes / bomb` materials (`:198-232`); `game.sound.warpIn / flyby / warpOut` (`:470, 787-792`); `frame.camera` (warp window, `:346-382`) |
| camera (`cameraFx.js`) | `t0, seed` (`:34-39`) | – | – | `stage.setView` (SC2 view, `:27`), `stage.cameraOffset` |
| sprites, textures | – | – | – | no event fields. Sprites: quality, hdr, render time. Textures: the ramp rows (timeline `RAMPS` + layer `RAMPS`, e.g. billows' FIRE row) |

**Read by nobody:** `vel, speed, dir, fwd, side, dip, frac, scale, squad` of the impact event (checked with grep over
the live layers, the wips and the devs; `billows.js:32` and `groundFx.js:26` state "nothing sized by ev.scale");
`heading` is read only by napalm (`billows.js:609`); `technique` only by the aircraft layer. `common.local()`
(`common.js:113-119`, the only user of `ev.fwd/side`) has no caller.

So the explosion itself (column, core, ground, camera) needs only **`{ x, z, t0, seed }`** per impact, plus the
release-time prediction **`{ x, z, t0 }`** for the pre-light.

---

## 2. What depends on the parts the rework changes

### 2.1 Attack profile (technique) and release angle θ

| Where | What it does | Effect of removing techniques |
|---|---|---|
| `aircraftFx.js:54-59` `LEVEL_DRAW_K`, `drawK()` | Level fighters and bombs are **drawn** at 0.375 x their sim height (Level flies at 100 u, SC2's at 37.5 u); other techniques at K = 1 | The whole draw-only remap exists because physics was frozen. Used at `:268, 773`; `squash()/unsquash()` `:747-760` rewrite `object.position.y` after `render()` |
| `aircraftFx.js:64, 448-462` `ROLL_K`, `levelRoll()` | Level only: drawn bank clamped to ±12° | Same: a fix for the sim's 66° break-turn bank |
| `aircraftFx.js:65-69, 304-309` `CUE` | Level only: the drop cue fires when the drawn bomb is 3 u below its fighter | Same |
| `aircraftFx.wip.js:78-88, 474-488` `LEVEL_LANE` | (wip) Level only: drawn lane 10 u left, +18 u climb, +10 u lead after release, hover/dart after impact; the drawn bomb blends from the drawn release point onto its sim path | Same, larger. With the physics rule lifted, these offsets can become the real squadron path and the remap can go |
| `aircraftFx.js:93-117, 291-299` `WARP.pivotLead` | warp-in 9 ticks before the path's `'pivot'` key point (dive top, toss pull-up) | Dead code once only one profile exists |
| `strikeFx.js:213, 232, 244` | stamps `technique` on every event | Only the aircraft layer reads it |
| `js/core/assets.js:70-81` `planesFor()` | one plane clone per `TECHNIQUES` entry, panels in `TECHNIQUE_INFO[t].color` (imports `flightPaths.js`, `assets.js:6`) | Breaks at import if `TECHNIQUES` / `TECHNIQUE_INFO` are deleted. `aircraft.js:67, 89, 202` also index by technique |
| `aircraftFx.js:198-232` (`darken()`) | darkens every plane template's material, team colour taken from the `onBeforeCompile` closure | Works with any number of templates |
| `game.js:169, 286-289` settings, radios; `tools/harness/capture.mjs:43-44, 232, 306, 308` | `--technique`, `--angle`, `callStrike/callSquadron(target, technique)`, `settings.angleDeg` | The harness must be updated with the API |

### 2.2 Release solver, flight path, aircraft entity

`aircraftFx.makePlane()` (`aircraftFx.js:266-345`) **replays the aircraft's path tick by tick** before it flies, and
everything the layer draws (warp window, release flare, arrival burst, warp-out star, pearl clock) is keyed to that
replay:

- `new a.mover.constructor(path.points, path.speed, path.releaseIndex)`, then `m.step()`, `m.position(p)`, `m.done`
  (`:271-289`): needs a pure, re-playable mover with that constructor signature (`PathMover`, `flightPaths.js:192-230`).
- `path.releaseTick`, `path.speed`, `path.releaseVelocity` (break-turn detection, `:281-288`), `path.keyPoints` with
  `kind === 'pivot'` and `a.mover.segLen` (`:291-299`), `a.impactTick` (fall ticks, `:303`).
- Timing contract stated at `aircraftFx.js:26-29`: an aircraft spawned at t0 is drawn at render time t0 + j/60 exactly
  where its j-th tick put it; release after `path.releaseTick` ticks (= ReleaseEvent.t0); impact after
  `aircraft.impactTick` ticks.
- Per tick: `a.pos`, `a.quat` (nozzle samples, `:432-444`); per frame: `a.object` (visibility = warp window,
  render order, darkened material), `a.flameGlow / flameCore` hidden (`:817-819`).
- The warp window (`WARP`, `:93-117`; `applyWindow`, `:346-382`) uses the **render camera** at the fighter's first
  frame to move warp-in/out to the frame edge; this is what makes the GIF's edge arrivals.

The squadron (`js/entities/squadron.js`) computes every path at the click with `buildFlightPath` and
`flyToGround` (`squadron.js:51-55, 76-91`) so the cadence is exact; the harness reads `squad.plan`,
`squad.impactTicks`, `lead.impactTick`, `lead.target` (`capture.mjs:305-337`).

### 2.3 Bomb velocity and ballistics

- `strikeFx.release()` predicts the impact with `flyToGround` (`strikeFx.js:225, 234`). CORE's pre-light (the
  white pop and the lit ground 40 ms before the hit, `impactCore.js:836-850, 876-881`) and the aircraft layer's bomb
  shrink (`aircraftFx.js:769-771, 689-712`) use that prediction. **If the rework's bomb does not follow
  `flyToGround`, the prediction is wrong**: the pre-light is drawn at the wrong place/time and the real impact
  allocates a second light. The fix is for the game to pass `impact: { x, z, t0 }` in the release info (the scripted
  bomb knows it) and the hub to use it instead of `flyToGround`.
- The impact's `vel/dir/heading/dip` are unused except napalm (above). The column is world-vertical; nothing is
  oriented along the bomb's flight.
- CORE's rock chips have their own closed-form drag ballistics from hashed launch values
  (`impactCore.js:131, 535-557`), independent of the bomb.
- The aircraft layer styles the bomb mesh: scale 1.8 x and shrink, tail-on rotation, lobe sprites, laser hidden
  (`aircraftFx.js:689-742`); it needs `bomb.object`, `bomb.laser`, and `game.bombs` / `game._released` membership
  (`:835`).
- Legacy: `bomb.js:83` calls `vfx.flameTrail`, `aircraft.js:202` calls `vfx.engineExhaust` with the profile colour.

### 2.4 Napalm

| Where | Piece |
|---|---|
| `strikeFx.js:37, 479` | guards the legacy `napalmTail/Ignite/Burn/Smoulder, burnLight`; `setNapalm` `:326-328`; `napalm, burnSec` on the impact `:214` |
| `billows.js:13-14, 81, 600-700, 729-735, 751-756, 764, 770-776` | napalm fire patches, globs, flame tongues, burn light (`tag 'napalm'`), `setNapalm`; `replaces: [EXPLOSION, NAPALM]` `:720`; the FLAME atlas cells 86-89 (`common.js:36`) are used only here |
| `groundFx.js:19, 58, 77, 134, 158, 293` | the napalm char: `uDecal[s].w = burnSec`, a wider char and embers in the shader |
| `impactCore.js:902` | `setNapalm() {}` (no-op) |
| `game.js:279-283, 639-641, 651-655, 694-697`; `effects.js:153-200` (`Napalm`), `GroundDecals` burnSec; `vfx.js:326-334, 550-622` | the game side and the legacy effect |
| `capture.mjs:10, 52, 226` | `--napalm`, `setBox('enable-napalm')` |

Removing napalm removes code only; no other piece depends on it.

### 2.5 Single-strike mode (squadron off)

No layer reads `squad`. A single strike and a squadron strike look the same to the layers. The single-strike code
is all in `game.js`: `callStrike()` with the scripted SC2 heading (`game.js:572-596`, `SC2_HEADING_DEG` `:38-44`),
the 55 u "blast" countdown reticle (`settings.singleReticle`, `game.js:164-169, 577-578`), the garrison's
single-strike core (`game.js:64-67`) and the squadron's fallback to a single strike (`game.js:599-604`). The harness
default is a single Level strike (`capture.mjs:43, 51`: `--technique level`, `--squadron 0`), and all `--anchor`
sheets of rounds 3-5 were single strikes.

### 2.6 Other couplings a spec writer must keep in sync

- **Timeline values read across layers**: CORE reads `TL.COLUMN` to build the ball envelope (`impactCore.js:291-302`)
  and the ball edge where spokes, needles and the flank band root (`impactCore.js:344, 507`). A change to the ball's
  size or height (timeline.wip does one) moves CORE's pieces too.
- **Spoke angles shared by CORE and GROUND**: both use `C.spokes(seed, n)` with `n` from `TL.SPOKES.n`
  (`impactCore.js:342`, `groundFx.js:70-71, 204-212`), and GROUND prefers the spikes inside CORE's camera window
  (`groundFx.js:52`, `coreWin 55`). `impactCore.dev.js:210` widens CORE's window to 75-110°; GROUND still uses 55.
- **The army's reactions mirror the column**: `game.js:84-101` hides units within `BALL_HIDE_R = 18` u until
  `BALL_HIDE_MS = 1300`, lights them on `LIT_TRACK` (a copy of the light track), hides health bars within 35 u of a
  column younger than 2 s (`game.js:112`); `_columns.push` at `game.js:642`. All keyed on the impact's t0.
- **Camera-relative look**: CORE, GROUND and the column wip's ring read the camera **at impact time**; after an orbit
  the starburst and ring stay aimed at the old camera.
- **Budgets**: sprite batches have fixed caps (GROUND 256, VOLUME 2048, GLOW 1024, SPARK 4096: `common.js:13`,
  `sprites.js:47, 276-280`; overflow is dropped silently), CORE stays within 24 GROUND sprites per strike
  (`impactCore.js:19`), the scorch has 32 slots (oldest recycled, `groundFx.js:32`), the light pool is the legacy
  4 PointLights (`strikeFx.js:391-404`). A column lives 3 s (`billows.js:65`). Five strikes per click are fine; a
  game with no cooldown that lets the player click fast can pass 10 overlapping strikes and start dropping GROUND
  sprites (newest first wins).
- **Legacy `js/core/vfx.js`**: with all five layers loaded every legacy piece is owned and hidden
  (`strikeFx.js:464-494`), so it draws nothing; it still supplies the 4 PointLights to the hub's pool, is updated
  every frame (`game.js:743-744`) and is the fallback when the hub fails or `?fxlegacy=1`.
- **Cache-busters**: only `index.html` busts (`main.js?v=7`, `styles.css?v=6`); no module import, including the hub's
  dynamic `import('../vfx/strikeFx.js')` (`game.js:224`) and the layer paths (`strikeFx.js:30-31`), carries `?v=`.
  The harness `--swap` matches on the path only, so adding `?v=` does not break it.
- **Harness hooks**: `game.fx.firstImpactT0` (`strikeFx.js:216`), `game.callStrike/callSquadron(target, technique)`,
  `squad.plan/impactTicks`, `lead.impactTick/target`, `settings.showGarrison/angleDeg`, the `show-paths` and
  `enable-napalm` checkboxes (`capture.mjs:225-232, 305-337`).

---

## 3. The wip / dev / dbg files

Compared with `cmp` and `diff` on 2026-11-30. The harness's stale check looks only at `*.wip.js`
(`capture.mjs:84-103`), so the two `.dev.js` files below are **unpublished work that no capture warns about**.

| File | vs live | Newer | Size of change |
|---|---|---|---|
| `js/core/game.wip.js` | identical | live (22:46:52 vs 22:46:24) | – |
| `js/core/ground.wip.js` | identical | live (22:48 vs 22:42) | – |
| `js/core/post.wip.js` | identical | live (22:46 vs 22:36) | – |
| `js/core/scene.wip.js` | identical | live (22:46 vs 22:38) | – |
| `js/entities/effects.wip.js` | identical | live (16:22 vs 16:16) | – |
| `js/vfx/cameraFx.wip.js` | identical | live (11-15 03:09 vs 03:03) | – |
| `js/vfx/groundFx.wip.js` | identical | live (22:48 vs 22:46) | – |
| `js/vfx/impactCore.wip.js` | identical | wip by 1 s (16:24:57) | – |
| `js/vfx/sprites.wip.js` | identical | live (11-15 03:30 vs 03:26) | – |
| `js/vfx/textures.wip.js` | identical | same second (16:27:33) | – |
| **`js/entities/squadron.wip.js`** | differs | **wip** (22:36 vs 16:34) | 1 line (STALE LIVE) |
| **`js/vfx/aircraftFx.wip.js`** | differs | **wip** (22:50 vs 16:34) | 1021 vs 875 lines, ~420 diff lines (STALE LIVE) |
| **`js/vfx/billows.wip.js`** | differs | **wip** (22:46 vs 16:38) | ~89 diff lines (STALE LIVE) |
| **`js/vfx/timeline.wip.js`** | differs | **wip** (22:47 vs 16:38) | ~47 diff lines (STALE LIVE) |
| **`js/vfx/impactCore.dev.js`** | differs | **dev** (22:50 vs 16:24) | 1036 vs 913 lines, ~259 diff lines (not flagged) |
| **`js/vfx/textures.dev.js`** | differs | **dev** (22:47 vs 16:27) | ~83 diff lines (not flagged) |
| `js/vfx/billows.dbg.js` | differs | **live** (16:38 vs 15:30) | an older snapshot |

These differing files are the round-5 fixers' work. The journal shows the column, textures, core, integration,
ground and aircraft fixers of round 5 started and never returned (only audio did); integration and ground published
(game, ground, post, scene, groundFx all live at 22:46-22:48), the other four left their files unpublished.

### 3.1 What each differing file changes

- **squadron.wip.js** (`:34`): `SQUAD_OFFSETS[4]` (S5) `[9.2, -59.4]` -> `[10.1, -47.3]`, the aircraft judge's
  round-5 fix (S5 landed ~20 GIF px too far north). The same offsets are copied in `timeline.js:108`,
  `game.js:68` (garrison centres) and the harness's anchor table `capture.mjs:235` (`G[5] = [11, -52]`), none
  updated.
- **aircraftFx.wip.js** ("refine round 6", header `:1-37`): fighter material warm brown-violet instead of black,
  team panels purple-grey (`FIGHTER`, `:98-106`); fighters lit by their own fire through material clones made at
  init (`:258-268`); depth-tested draw order, `OWN_ORDER 20.5` over its own strike only (`:89-96, 949-951`); bomb a
  four-armed star (hub + two chips per arm) shrinking to 0.72 x over the last 300-100 ms (`LOBES`, `:109-121`);
  warm yellow-white release flare and twin orange streaks (`FLARE`); blue wingtip glows 40-160 ms after its own impact
  (`TIPS`, `:216`); cyan sparkle ball + ragged pink cloud warp-out (`WARP_OUT`, `:217-223`); `afterImpact 16 -> 11`,
  `hideLag 5`; **Level-only drawn lane** (`LEVEL_LANE`, `:78-88, 474-488`). New debug globals `__acfxLane`,
  `__acfxOnTop`.
- **timeline.wip.js** ("refine round 5"): ball rounder and higher (`COLUMN.ball` d 42 -> 38, y 8 -> 12;
  `late.ball` d 46 -> 40, y 3 -> 10, ry 13 -> 18; neck 27/23 -> 31/29 u); `HEAT_CAP` warmer from +480 and crashing
  later, `HEAT_BASE` warmer +640..+800, `heatAt` `sstep(0, 0.6)` -> `sstep(0.05, 0.35)`; `SKIN` 0.42 -> 0.30 at
  frame 0; `HEATK` about twice the crease contrast at T 0.55-0.88; `CRUST` on from +540; `SMOKE_RING` redesigned
  (32 puffs, r 17.5-22.5 u, near 200° arc only, w in u, near-black, alpha 0.11-0.19).
- **billows.wip.js**: FIRE ramp white end neutral (R-B 26 -> ~7); ring placed in the camera frame on the near arc,
  heavier on the screen-left, eroded (`:348-358, 391-418`); crust opaque, darkening by cooling, 46 sprites down to the
  ball's shoulder (`:63-64, 325-344, 432-437`); boil 0.16 -> 0.30 in the orange phase (`:595`); BALL/BALLC heights
  follow the ball; `pullAndPut` keeps a stretched sprite's aspect (`:719-728`). **It reads `TL.SMOKE_RING.arc/arc0`
  and treats `SMOKE_RING.w` as u (live divides by 10)**: with the live timeline the ring comes out 15-34 u wide. The
  two files must be published together.
- **impactCore.dev.js** ("r7", header `:1-41`): `TL_OVERRIDE_LIGHT_TRACK` (full to +200, gone by +1000), light
  `k 0.22 -> 0.115`, colour `0xff6c00 -> 0xff4a10` (`:75-87, 249-250`); glow ring refit, no erode, alpha 0.38, plus
  faint additive striae on the lit skirt; flank as a lumpy eroded SMOKE puff, the additive halo off; shafts full from
  frame 0, two wide, two over the column's left flank; 8 short needles across ±100°; spokes dark (0.08, 0.05, 0.03),
  5-6 at frame 0 within 75°, 12-14 by +240 within 110° (`:210`); collar darker (0.20, 0.15, 0.11) from +160
  (`:231`). Rock chips, trails, sparks and embers unchanged.
- **textures.dev.js** ("round 7"): EXPLO/FUME lumps as cos² domes with a crevice floor (no outline steps), softer
  edges (`aa 1.6/128 -> 4/128`), `creaseD 0`, a soft rim gradient (`crustW 0.10`) instead of a crust line, 2-octave
  fine grain (`grain`), opaque pockets (`:135-148, 259-261, 458-534`). Ends with a dev export `_setFire()` (`:944`)
  that must not ship.
- **billows.dbg.js**: a round-3/4 snapshot (snowman shape, 26 crust sprites, neck glow 0.6) with a
  `globalThis.__colDbg` override (`:159`). Older than live and superseded: delete it.

### 3.2 Are they improvements? (captures with `--swap`)

Measured with `tools/harness/measure.mjs --ref 16` and `sd.mjs` (S1, `--anchor 1`, garrison hidden):

| Metric (GIF px) | +ms | GIF | live | col | core | all |
|---|---|---|---|---|---|---|
| white px | 360 | 1241 | 938 | 1669 | 938 | 1637 |
| white px | 480 | 343 | 231 | 956 | 232 | 652 |
| white px | 720 | 1 | 2 | 183 | 2 | 97 |
| orange px | 1280 | 444 | 8 | 1708 | 8 | 1579 |
| lit ring 45-60 px, dRGB | 0 | 46,18,-18 | 87,56,4 | 85,56,4 | 86,48,3 | 85,50,4 |
| lit ring 45-60 px, dRGB | 200 | 42,20,-10 | 61,46,-1 | 76,55,2 | 48,27,-9 | 73,41,-3 |
| lit ring 45-60 px, dRGB | 480 | -3,-9,-22 | 5,10,-18 | 45,35,-5 | -30,-18,-30 | 14,11,-12 |
| cap luminance SD (h60-80) | 360 | 14.4 | 17.7 | 27.7 | – | 25.8 |
| cap luminance SD (h60-80) | 720 | 34.4 | 19.4 | 32.2 | – | 27.3 |
| ball fine grain (std) | 480 | 11.2 | 6.2 | 8.7 | – | 10.4 |
| ball fine grain (std) | 720 | 13.9 | 8.2 | 11.5 | – | 13.2 |

(`tex` alone: cap SD 18.3 / 16.6 / 18.8 and grain 3.3 / 6.1 / 8.8 at +360 / 480 / 720, almost the same as live.)

Verdicts:

| File(s) | Verdict |
|---|---|
| `squadron.wip.js` | **Publish** (1-line, judge-specified). Update the copies in `timeline.js:108`, `game.js:68` and `capture.mjs:235` with it. In the rework, carry `[10.1, -47.3]` into the ability's aim pattern. |
| `aircraftFx.wip.js` | **Improvement; publish as the rework's aircraft baseline.** `sheet_aircraft.png`: the bomb reads as the GIF's dark cross at -280 (live: a dot), the fighter is warm and no longer a black sticker over the columns, it sits higher over its column at +0, the warp-out at +280 has the GIF's cyan, the F5 flare at +2800 is warm. No errors, programs 25 -> 25, draw calls 48-60 (live 49-60). Caveat: the `LEVEL_LANE` / `LEVEL_DRAW_K` / roll / cue code is a draw-only workaround for frozen physics; in the rework it should become the squadron's real path (K = 1) and be deleted. |
| `billows.wip.js` + `timeline.wip.js` | **Right direction, overshoots: one tuning pass before publishing, and only together.** Better: the near-black band hugging the ball's lower-left rim from +200 (`sheet_base_zoom.png`), the crust down the right outline, neutral white, crease contrast at +720 (SD 32 vs GIF 34), the cap no longer dying at +1280 (live has 8 orange px, GIF 444). Worse: white lingers (956 px vs 343 at +480, 183 vs 1 at +720), the cap now outlives the GIF (1708 vs 444 orange px at +1280), the cream phase is too contrasty (SD 27.7 vs 14.4 at +360, hard pale chips), and the 45-60 px ring is brighter than live from +200 (the ring moved inward). The ball change also contradicts the scary judge's ask (S5 below) and moves CORE's ball edge (`impactCore.js:291-302, 507`). |
| `impactCore.dev.js` | **Improvement; publish after a joint check with the column wips.** Spokes show from frame 0 and fan into a crown by +200 (`sheet_base_zoom.png`), the lit ring at +200 is on the GIF (48,27,-9 vs 42,20,-10; live 61,46,-1). Still off: +0 ring 2x the GIF (86,48 vs 46,18), and from +360 it is darker than the GIF (collar), while with the column wip it is lighter: the two were tuned apart. Copy it to both `impactCore.js` and `impactCore.wip.js`. |
| `textures.dev.js` | **Probably an improvement; publish with the column wips after removing `_setFire`.** Alone it softens the lump edges visibly but barely moves the metrics; with the column wips the ball grain reaches the GIF (10.4 vs 11.2 at +480, 13.2 vs 13.9 at +720). |
| `billows.dbg.js` | **Obsolete; delete.** |

None of these touch physics, so the old tests are not a reason to block them; but they were all tuned on the old
single Level strike, the old garrison and the old fighter paths. Publishing them first and then building the rework
on them is cheaper than re-doing their findings later.

---

## 4. Round-5 judge findings that are not in the live game

Source: `wf_0e0e9146-a94/journal.jsonl`, judge results (objects with `score / scary / findings`), lines 64-67.
Status: **W** = fixed only in an unpublished wip/dev file (section 3), **N** = not addressed anywhere,
**M** = moot under the rework. (Fixed and live, for completeness: impact I2 garrison engulf, I9 decal hairlines,
I10 terrain (partly: recesses, raised curb, no stone tiles); scary S0 garrison colours, S1 DOM flash and combat text,
S2 hit reactions, S6 lasting scar, S8 whistle (not listened to), S10 LOW programs and the X3577 warning
(`scene.js:114-119`, `post.js:29-30`).)

### COLUMN (billows.js, timeline.js)

| Lens / # | Sev. | Finding | Status |
|---|---|---|---|
| impact I1 | high | dark base ring is a rosette of grey petals 22-28 u out, not one black band hugging the rim | W (overshoot on the 45-60 px ring) |
| column C1 | high | cap/ball contrast half the GIF's (SD 12-19 vs 22-35) | W (too contrasty at +360) |
| column C2 | high | cools 120-160 ms early from +480, too saturated | W (now white too long) |
| column C4 | medium | dark halo half as dark, ~250 ms late | W |
| column C5 | medium | white phase cream-tinted (R-B 26 vs 7) | W |
| column C6 | medium | dies ~150 ms early at +1280..+1440 | W (now dies late) |
| column C7 | medium | ball a squat pancake (y 3, ry 13), bottom 5-10 px too low | W |
| column C8 | medium | cap crust too thin and short | W |
| column C10 | low | dead smoke warm brown, GIF neutral grey-black | **N** |
| scary S5 | medium | widest part of the ball too high; wants y 0, d 52 on the ground | **N** (the wip did the opposite, after C7) |
| scary S9 | low | napalm weak | **M** |

### CORE (impactCore.js)

| Lens / # | Sev. | Finding | Status |
|---|---|---|---|
| impact I0 | high | ground starburst missing at 0-120 ms (0-2 dark runs vs GIF 4-7) | W |
| column C3 | high | ground light ~2x too bright and yellow, too long | W (partly: +0 still ~2x) |
| scary S3 | high | dark spiky soot halo missing | W (with the column ring) |
| impact I3 | medium | red-orange flank a smooth neon arc | W |
| impact I4 | medium | glow ring scalloped, no striae | W |
| impact I5 | medium | shafts dim at +0, too few, none over the left flank | W |
| column C9 | medium | spokes not visible 0-240 ms | W (same as I0) |
| impact I6 | low | needles too long, one-sided | W |
| impact I7 | low | debris adds no violence; lone hot dots above the cap | **N** |
| impact I8 | low | embers hardly read | **N** |

### TEXTURES (textures.js)

| Lens / # | Sev. | Finding | Status |
|---|---|---|---|
| column C0 | high | billows cel-shaded: flat orange with hard pale chips and contour seams | W |
| scary S4 | medium | watercolour cut-outs, crisp rim lines | W |

### AIRCRAFT (aircraftFx.js, squadron.js)

| Lens / # | Sev. | Finding | Status |
|---|---|---|---|
| aircraft A0 | high | bomb 2.4x too small, a dot among the units | W |
| aircraft A1 | high | fighters always drawn over every column | W |
| aircraft A2 | medium | F1 ~50 px low at its impact | W (Level draw-only; a path question in the rework) |
| aircraft A3 | medium | fighter material near-black, teal rim | W |
| aircraft A4 | medium | F5 flare cool lavender, no orange streaks | W |
| aircraft A5 | medium | S5 aim ~20 px too far north | W (squadron.wip; `capture.mjs:235` not updated) |
| scary S7 | medium | warp-out has no SC2 cyan | W |
| aircraft A6 | low | warp-out star a crisp ball | W |
| aircraft A7 | low | wingtip glows ~100 ms late | W |
| aircraft A8 | low | lanes 13-15 u east of the GIF's | W (Level draw-only; a path question in the rework) |
| aircraft A9 | low | arrival burst ~150 ms late, merges with F2's flare | **N** (`burstEdge` logic unchanged) |

Totals: 43 findings; 9 live, 28 only in unpublished files (all 9 open highs among them), 5 not addressed, 1 moot.
INTEGRATION and GROUND have no open round-5 finding.

### Scores (likeness / scary, 0-10)

| Lens | Round 3 | Round 4 | Round 5 |
|---|---|---|---|
| column | 6 / 5 | 6.5 / 5.5 | 7 / 6 |
| impact | 5 / 5.5 | 6 / 6 | 6 / 5.5 |
| aircraft | 6.5 / 6.5 | 7 / 6.5 | 7.5 / 7 |
| scary | 6 / 5.5 | 7 / 6.5 | 6.8 / 6 |

Round 5 was judged on the live tree of 16:45 (before the round-5 fixes). The scary lens dropped mostly for scene
reasons (garrison, no reactions, DOM flash: since fixed) and the missing soot halo (in the dev file).

---

## 5. Key facts for the spec writer

1. The explosion layers need only `{ x, z, t0, seed }` per impact and `{ x, z, t0 }` of the coming impact at release.
   Nothing in the column, core, ground or camera layers depends on technique, θ, bomb velocity or flight path.
2. The release-time prediction is computed in the hub with the old physics (`strikeFx.js:225`). A scripted bomb must
   hand the hub its exact landing point and time, or CORE's pre-light breaks (handover needs 1 u / 10 ms).
3. The aircraft layer is the only layer tied to the old flight model: it replays the mover per tick
   (`aircraftFx.js:266-345`) and needs `path.points/speed/releaseIndex/releaseTick/releaseVelocity/keyPoints`,
   `mover.segLen`, `impactTick`, per-tick `pos/quat`, and `object`. Either the new squadron keeps that interface
   (a pure, re-playable path) or the layer gets a simpler "track per tick + release tick + impact tick" input.
4. The Level draw-only remaps (`LEVEL_DRAW_K`, roll clamp, cue separation, and in the wip `LEVEL_LANE`) exist only
   because physics was frozen; with the rule lifted, fly the fighters at ~37.5 u on the GIF's lanes and delete them.
5. `assets.js:70-81`, `aircraft.js:67, 89, 202` and the harness (`--technique`, `--angle`, `--napalm`, single-strike
   default) depend on `TECHNIQUES`; remove them together.
6. Napalm is self-contained: hub guards and `setNapalm`, billows' napalm block, groundFx's char, the legacy methods,
   the FLAME atlas cells.
7. Six files hold unpublished round-5 work; four are flagged STALE LIVE, two `.dev.js` files are not flagged at all.
   Publish squadron.wip and aircraftFx.wip; publish timeline.wip + billows.wip + impactCore.dev + textures.dev
   together after one joint tuning pass (white too long at +480..+720, cap too long at +1280, cream phase too
   contrasty, lit ring at +0 still 2x); delete billows.dbg.js. All 9 open high findings are in those files.
8. Unaddressed anywhere: dead smoke colour (low), ball base on the ground (medium, conflicts with the done ball fix),
   debris violence (low), embers (low), arrival burst timing (low).
9. The army's engulf/light/health-bar rules in `game.js:84-112` are keyed to the column's size and the light track;
   a new army must keep reading the impact t0 and those radii.
10. Budget limits that matter for a click-anywhere ability without cooldown: GROUND batch 256 (CORE <= 24 per strike),
    32 scorch slots, 4 pooled lights, 3 s column life. Five strikes per click fit; fast repeated clicks need a cap or a
    drop rule.
