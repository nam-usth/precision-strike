# Survey: how a strike is called and run, and what the ability rework removes

Design input for `docs/sc2/rework/ABILITY_SPEC.md`. Written 2026-11-30 from the live tree (no project file
was changed). Every reference is `file:line` in the live file, not its `.wip.js` sibling, unless stated.

Owner direction (2026-11-30): the game simulates the Precision Strike **ability**. A click calls reticles, a
5-fighter squadron warps in, bombs fall on the GIF's cadence, fire columns rise. The four attack profiles,
the release angle θ, and the Napalm and Flight-paths toggles leave the game. Physics, paths, the solver and
damage may change, as long as bombs fall nicely, land on their reticles and keep the GIF's timing.

Numbers marked **(measured)** come from a scratch run of the live `buildFlightPath` / `flyToGround` with the
squadron's own scripted draws, camera yaw 0 and click (0, 0), the harness's default set-up. They are not
estimates. Script: `C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/rework/plan.mjs`.

---

## 1. Call graph of one squadron strike

### 1.1 Input

```
canvas 'pointerdown' (game.js:215)
 └─ Game._onPointerDown(e)                          game.js:556-568
      left button only; ray from the camera to the plane y = 0;
      rejected if |x| or |z| > GROUND_SIZE/2 = 500 (game.js:564; scene.js:8)
      ├─ settings.squadron && this._Squadron ?  callSquadron(hit)      game.js:565
      │                                        :  callStrike(hit)       game.js:566   (single strike)
      └─ hud.crosshair(clientX, clientY)        hud.js:75-82 (DOM, setTimeout 1 s)
```

- `this._Squadron` is filled by a dynamic import of `js/entities/squadron.js` in `_initFx` (game.js:230-234).
  If it fails, every click is a single strike.
- `settings.squadron` is `true` by default (game.js:169) and bound to the "Squadron ×5" checkbox
  (game.js:284, index.html:30).

### 1.2 Schedule: `Game.callSquadron` and `new Squadron`

```
Game.callSquadron(target, technique = settings.technique)          game.js:599-607
 ├─ 'random' -> one of TECHNIQUES with Math.random                  game.js:601
 └─ new Squadron(game, target, technique, settings.angleDeg)        squadron.js:57-101
      ├─ seed = floor(Math.random() * 0x7fffffff)                   squadron.js:64  (the only game-stream draw)
      ├─ θ = stage._theta (camera yaw now, eased value)             squadron.js:69
      ├─ for k in 0..4:                                             squadron.js:77-84
      │    aim_k  = P + SQUAD_OFFSETS[k] in the camera frame        squadron.js:34, 78-79
      │    az_k   = HEADINGS_DEG[k] east of screen-north            squadron.js:36, 73, 80
      │    path_k = buildFlightPath(technique, aim_k, angleDeg,     squadron.js:82
      │             pathRand(azFrac, seed, k))                      squadron.js:43-48
      │    own_k  = path.releaseTick + flyToGround(release).ticks   squadron.js:51-54
      ├─ I0 = own_0; spawnTick_k = max(0, I0 + CADENCE_TICKS[k] - own_k)   squadron.js:85-92, 35
      ├─ 5 x new Reticle(game, aim_k, impactTick_k, {radius 24, style 'sc2'}) -> game.reticles   squadron.js:94-99
      └─ _spawnDue(0): aircraft 0 now (the harness relies on it)    squadron.js:100, 103-115
 then game.squadrons.push(s)                                         game.js:605
```

- `pathRand` scripts the 5 draws `buildFlightPath` makes: `[azFrac, 0.25, 0.2, 0.25, 0.0]` = turn in from
  the left by 30°, break left (up-screen) by 45° (squadron.js:44). `buildFlightPath` draws exactly 5 values
  (flightPaths.js:75, 140, 151), so the `mulberry32(seed + k)` tail is never read. The seed draw is dead weight.
- `Squadron.step()` runs first in every tick (game.js:701-704). It spawns aircraft whose `spawnTick` has come
  (squadron.js:120-124). An aircraft made in tick n's squadron step is first stepped in the same tick n,
  so spawn delay d means first step in tick d + 1, exactly like aircraft 0 made at the click.
- A spawned aircraft whose `impactTick` differs from the plan only logs a warning (squadron.js:113).

### 1.3 Aircraft: `Game.callStrike` and `new Aircraft`

```
Game.callStrike(target, technique, opts{rand, squad{id,index,count}, reticle:false})   game.js:572-583
 ├─ 'random' -> Math.random                                          game.js:573
 ├─ no opts.rand && settings.sc2Heading -> rand = _sc2PathRand(_strikeSeq++)   game.js:574, 587-596  (single strikes)
 ├─ new Aircraft(game, technique, target, settings.angleDeg, opts)   aircraft.js:63-102
 │    ├─ path  = buildFlightPath(...)                                aircraft.js:71; flightPaths.js:73-184
 │    ├─ mover = new PathMover(points, speed, releaseIndex)          aircraft.js:72; flightPaths.js:192-233
 │    ├─ impactTick = releaseTick + flyToGround(release, v).ticks    aircraft.js:75-76
 │    ├─ model = assets.planes[technique].clone()                    aircraft.js:89, 104-120
 │    ├─ _buildVisuals(): path line, key-point markers, level-run segment, predicted arc   aircraft.js:125-180
 │    └─ two legacy engine streaks (vfx.streaks)                     aircraft.js:96-100
 ├─ game.aircraft.push(a)
 ├─ opts.reticle !== false -> new Reticle(...)  (single strike only) game.js:577-578
 ├─ stats.strikes++  (so 5 per squadron click)                       game.js:579
 └─ fx.spawn({ aircraft, t0: simTime })                              game.js:581; strikeFx.js:239-245
```

`buildFlightPath` (flightPaths.js:73-184), the Level branch the squadron uses (flightPaths.js:130-136):

| Piece | Value | Line |
|---|---|---|
| Height, speed | 100 u, 2.5 u/tick (150 u/s) | flightPaths.js:29 |
| Release point | `releaseRange(100, 2.5, 0)` = 120.81 u before the aim, on the attack axis | flightPaths.js:132; ballistics.js:63-66 |
| Attack run | line-up 120 u before the release, 100 u level after it | flightPaths.js:134 |
| Approach | from the 720 u spawn circle, 260 u chord turn of 30° onto the axis | flightPaths.js:35, 37, 138-147 |
| Break, egress | climbing 45° turn over a 300 u chord to 140 u, then out to the 860 u circle | flightPaths.js:36, 38, 149-159 |
| Tick alignment | the start is pushed back so the release vertex is reached exactly on a tick (`releaseTick`) | flightPaths.js:167-173 |
| Release velocity | speed × the attack axis (pitch 0 for Level) | flightPaths.js:179-183 |
| Egress speed-up | +0.012 u/tick² after the release, up to 1.6× | flightPaths.js:190, 209 |

### 1.4 Per-tick order (`Game.tick`, game.js:700-722)

1. squadrons (may spawn aircraft) → 2. aircraft `step()` (may release) → 3. bombs `step()` (may detonate) →
4. bombs released this tick join `game.bombs` → 5. reticles → 6. targets (wanderers on the game stream),
then the garrison on its private stream (game.js:715-716, 460-469) → 7. napalm → 8. decals →
9. `_simTime += 1/60` → 10. `fx.step(simTime)`.

Rendering (`_frame`, game.js:724-752): up to 5 ticks per frame, then interpolation at
`renderTime = simTime − 1/60 + alpha/60` (game.js:737): aircraft, bombs, targets `render(alpha)`,
`_drawInfantry`, legacy `vfx.update`, terrain, camera, `fx.update(renderTime)`, health bars and `_filterBars`,
`stage.render()`, HUD perf readout.

### 1.5 Release

```
Aircraft.step()                                   aircraft.js:188-213
 └─ mover.step() returns true on the tick the release vertex is reached -> _release()   aircraft.js:190, 273-279
      └─ game.releaseBomb(aircraft, pos, releaseVelocity, arc)       game.js:611-632
           ├─ new Bomb(game, pos, vel, target, arc, quat, PYLON)     bomb.js:30-62  -> game._released
           ├─ bomb.technique = aircraft.technique; bomb.squad = aircraft.squad   game.js:614-615
           ├─ hud.showRelease({technique, height, range, speed, angleDeg, flightSec})  game.js:620-627; hud.js:44-58
           ├─ sound.whistle(flightTime), sound.release()             game.js:628, 630
           ├─ legacy vfx.releaseFlash (guarded: aircraftFx owns RELEASE) game.js:629
           └─ fx.release({aircraft, bomb, pos, vel, t0: simTime + 1/60})   game.js:631; strikeFx.js:220-236
```

The bomb is first stepped in the next tick, so it crosses y = 0 in tick `releaseTick + flight ticks` =
`impactTick`. The hub predicts the impact with the same integrator (strikeFx.js:222, 233).

### 1.6 Bomb flight and impact

```
Bomb.step()                                       bomb.js:67-87
 ├─ stepBody(body): gravity 0.08 u/tick², then advect, then drag ×(1 − 0.0008 − 0.00025·|v|)   ballistics.js:15-33
 ├─ y <= 0 -> return { x, z, frac } interpolated inside the tick   bomb.js:72-75
 └─ else: visual pylon offset decays (0.3 s), nose follows velocity, legacy flame trail, arc fades
```

### 1.7 Detonation: `Game._detonate(bomb, x, z, frac)` (game.js:635-658)

| Step | Line | Ability keeps? |
|---|---|---|
| `scale = 0.9 + Math.random()·0.3` (a game-stream draw; no strike layer sizes by it) | 637 | drop or derive from a hash |
| `t0 = simTime + frac/60` | 638 | keep |
| `fx.impact({x, z, vel, frac, scale, t0, technique, squad, napalm, burnSec})` | 639-641 | keep, without technique / napalm / burnSec |
| `_columns.push({x, z, t0})` (health-bar rule, engulfed units) | 642 | keep |
| legacy `vfx.explosion`, `vfx.strikeDebris` (guarded by the hub) | 643-644 | legacy only |
| `stage.addShake` (guarded: cameraFx owns it) | 645 | keep |
| `hud.flash` outside the SC2 view only (guarded: CORE owns it) | 646 | keep or drop |
| `sound.explosion(scale, {pan})` | 649-650 | keep |
| `decals.add(x, z, napalm ? burn : 0)` (legacy decal; hidden when groundFx owns DECAL, strikeFx.js:493) | 651 | keep the pool, drop the napalm arg |
| `new Napalm(...)` when napalm is on | 652-655 | delete |
| `hud.showImpact(bomb.ticket, miss)` (physics panel) | 656 | delete |
| `_blastDamage(pos, t0)` | 657 | keep, adapt to the army |

### 1.8 Damage (game.js:661-686)

- Linear falloff: `MAX_DAMAGE·(1 − d/R)` with R = 50 u and MAX_DAMAGE = 75 (ballistics.js:19-20), over
  `game.targets` (game.js:664-670).
- Infantry: `_recordHit` stores the hit for the drawn reactions (game.js:448-456, 668). Buildings: none.
- `Target.takeDamage` (target.js:77-103): infantry 50 HP dies within 16.7 u of the impact; a building (100 HP)
  never dies from one bomb.
- On a kill: `_char` (game.js:473-479), `onKill` (+10 score, `stats.kills`, combat text; game.js:680-686).
  Multi-kill bonus text (game.js:673-676). `stats.bombs++`, `stats.hits++` if the bomb killed anything
  (game.js:671-672). The HUD "Hit rate" is hits / bombs (hud.js:33).
- Drawing only, as closed forms of render time: units within 18 u are hidden for 1300 ms (engulfed,
  game.js:96, 407-411), lean, flash, scorch, topple and lie as wrecks (game.js:85-102, 413-439).
- Health bars: one InstancedMesh (target.js:115-146). **In the SC2 view no bar is shown at all**
  (`settings.healthBars = 'sc2'`, game.js:109-112, 487), and elsewhere none within 35 u of a column younger
  than 2 s (game.js:482-503). The owner now wants an army with health bars, so this rule must change.

### 1.9 FX events (strikeFx.js) and their readers

| Event | Fields | Read by |
|---|---|---|
| spawn (strikeFx.js:239-245) | `id, seed, t0, aircraft, technique, squad` | aircraftFx only: `aircraft.path` (points, speed, releaseIndex, releaseTick, releaseVelocity, keyPoints), `aircraft.mover` (its constructor and `segLen`), `aircraft.impactTick`, `technique` (aircraftFx.js:265-343, 762-766) |
| release (strikeFx.js:220-236) | `id, seed, t0, aircraft, bomb, pos, vel, fwd, technique, squad, impact {x, z, t0}` | aircraftFx (bomb look, drop cue; aircraftFx.js:768-774) |
| impact (strikeFx.js:200-217) | `id, seed, t0, x, y, z, pos, vel, speed, dir, fwd, side, heading, dip, scale, frac, technique, squad, napalm, burnSec` | impactCore, billows (column), groundFx, cameraFx. They use position, `t0` and `seed`. Only napalm code reads `heading` (billows.js:609) and `napalm` / `burnSec` (billows.js:729; groundFx.js:293). Nothing reads `technique` or `squad` on the impact. |

Sound from the VFX side: aircraftFx.step plays `warpIn`, `flyby(window, release after warp-in)` and `warpOut`
(aircraftFx.js:785-791).

### 1.10 Timeline of the default squadron (measured)

Camera yaw 0, click (0, 0), Level, θ = 30. Ticks are counted from the click (tick 1 = the first tick after it).
Warp-in = release − 36 ticks (aircraftFx `WARP.inLead`, before any frame-edge clipping).

| k | Aim (u) | Lane azimuth | Spawn tick | Warp-in | Release | Impact | Gap to previous |
|---|---|---|---|---|---|---|---|
| 0 | (−35.8, −4.4) | −67° | 0 | 216 | 252 | **303** | – |
| 1 | (−13.8, 34.6) | −48° | 64 | 264 | 300 | 351 | 48 |
| 2 | (13.2, −4.4) | −51° | 89 | 307 | 343 | 394 | 43 |
| 3 | (27.2, 33.6) | −49° | 132 | 338 | 374 | 425 | 31 |
| 4 | (9.2, −59.4) | −63° | 167 | 406 | 442 | 493 | 68 |

- Every bomb falls 51 ticks (836 ms) from 100 u and lands 4e-14 to 9e-14 u from its aim point.
- **Click to first impact: 303 ticks = 5.05 s.** For the first 3.6 s (216 ticks) only the reticles are on
  screen, because every fighter flies ~250 ticks from the 720 u spawn circle while hidden.
- Each aircraft entity lives 519-535 ticks (about 8.8 s), of which about 1.7 s is inside its warp window.
- Largest heading change between two ticks on these paths: 1.54° (the smoothness test allows 5°).

---

## 2. Every use of the features that go

### 2.1 Technique (attack profile)

| Where | Lines | What |
|---|---|---|
| index.html | 35-42 | the "Attack profile" panel: 4 radios + Random |
| css/styles.css | 70-82, 157 | `#technique-panel` |
| game.js | 25, 169, 286-289 | import `TECHNIQUES`, `settings.technique`, radio binding |
| game.js | 572-575, 599-604 | `callStrike` / `callSquadron` parameter, 'random' resolution |
| game.js | 533 | warm-up builds `new Aircraft(this, 'dive-level', ...)` |
| game.js | 614, 621, 640 | `bomb.technique`, HUD release panel, impact event |
| hud.js | 3, 44-58 | `TECHNIQUE_INFO` label and colour in the physics panel |
| squadron.js | 57, 60, 82, 107 | stored and passed to every path and aircraft |
| aircraft.js | 8, 63-71, 89, 95-97, 135 | `TECHNIQUE_INFO` colour for flames, streaks and path line; `assets.planes[technique]` |
| flightPaths.js | 26-33, 73-136 | the 4 profiles |
| assets.js | 6, 68-80 | one plane clone per technique, panels in its colour |
| aircraftFx.js | 53-58, 268, 773 | **`drawK(technique)`: the Level-only draw compression (100 u drawn at 37.5 u), roll limit and drop cue depend on `technique === 'level'`** |
| aircraftFx.js | 291-299 | the pivot key point (dive top, toss pull-up) for the warp-in; Level has none |
| strikeFx.js | 199, 213, 232, 244 | copied onto every event |
| tools | see section 5 | `--technique`, `__cost`, `__view`, both node tests |

### 2.2 Release angle θ

| Where | Lines |
|---|---|
| index.html | 42-46 (slider, label, "Applies to Dive-Glide and Toss") |
| css/styles.css | 84-88 (`.angle`) |
| game.js | 169 (`angleDeg: 30`), 290-296 (slider binding), 575, 603 |
| hud.js | 53 ("Release angle" row: the actual pitch, 0 for Level) |
| squadron.js | 57, 61, 82 |
| aircraft.js | 63, 69, 71 |
| flightPaths.js | 70, 73, 83, 87-119 (used only by toss and dive-glide) |
| tools | capture.mjs `--angle` (44, 232), bench_page.js 29-31, bench_view.js 3, 14, both node tests |

### 2.3 Napalm

| Where | Lines |
|---|---|
| index.html | 29 (toggle) |
| game.js | 29 (import `Napalm`, `NAPALM_BURN_SEC`), 79 + 430 (burn tint), 169, 176, 279-283, 641, 651-655, 694-697, 717 |
| effects.js | 61-77 (decal shader fire layer), 124-141 (`add(burnSec)`, `extinguish`), 152-221 (class `Napalm`, `NAPALM_BURN_SEC`) |
| target.js | 10, 50, 79-82 (burning emissive) |
| vfx.js (legacy) | 281, 326-334 (`burnLight`, `stopBurnLights`), 550-618 (`napalmTail/Ignite/Burn/Smoulder`) |
| strikeFx.js | 37, 199, 214, 326-327 (`setNapalm`), 479 (guards), 486-489 (legacy visibility) |
| common.js | 24 (`PIECE.NAPALM`), 36 (`CELL.FLAME`, atlas cells 86-89) |
| billows.js | 13-14, 80-81 (`NAP`), 156-157, 600-696 (`buildNapalm`, `putNapalm`), 720 (`replaces` NAPALM), 729-735, 751-756, 764 (warm-up uses `CELL.FLAME`), 770-776 (`setNapalm`) |
| groundFx.js | 19, 58, 77, 134-158, 293 |
| impactCore.js | 902 (`setNapalm() {}`); stubs/layer0.js:28 |
| tools | capture.mjs `--napalm` (11, 52, 226, 345, 356) |

### 2.4 Flight paths

| Where | Lines |
|---|---|
| index.html | 28 (toggle) |
| game.js | 169 (`showPaths`), 274-278 (binding), 546-550 (warm-up pins the dashed-line program via `a.arc.material`) |
| aircraft.js | 12, 22, 42-43, 82, 122-185 (`_buildVisuals`, `setPathsVisible`), 206-211 (fade), 276-278, 285-289 (arc hand-over, dispose) |
| bomb.js | 26, 34, 85, 116-118, 124-128 (the predicted arc) |
| flightPaths.js | 84, 127, 175-177 (`levelSegment`, `keyPoints`: drawn by the path visuals; aircraftFx reads only the pivot) |
| ballistics.js | 72-78 (`trajectoryPoints`: the arc only) |
| tools | capture.mjs:225 (`setBox('show-paths', false)`; null-safe) |

Related, not a toggle: the bomb's red laser line to its aim point (bomb.js:16, 50-54, 60, 110-113, 121-122).
aircraftFx hides it every frame (aircraftFx.js:696) and SPEC 1.8.4 says no laser.

### 2.5 Squadron toggle and the single strike

| Where | Lines | What |
|---|---|---|
| index.html | 30 | "Squadron ×5" toggle |
| game.js | 169, 284, 565-566 | `settings.squadron`, binding, click routing |
| game.js | 39-44, 166-170, 189, 574, 587-596 | single-strike SC2 heading (35° ± 8° jitter, scripted draws), `_strikeSeq` |
| game.js | 164-165, 577-578 | `settings.singleReticle` ('blast' = the 55 u countdown reticle) |
| game.js | 600, 604 | fall back to a single strike when the squadron module is missing or throws |
| effects.js | 295-309, 312 | the 'blast' reticle style (single strikes only) |
| capture.mjs | 51, 243-245, 269-272, 305-308 | `--squadron` (default **0** = single strike) and `--anchor` (single strike framed on GIF strike S1..S5) |
| perf.mjs | 163-197 | measures both a single strike and a squadron |

### 2.6 Release solver

- `releaseRange` (ballistics.js:63-66) places the release vertex (flightPaths.js:91, 105, 122, 132).
- The tick alignment of the start (flightPaths.js:167-173) makes the release land on a whole tick.
- `flyToGround` predicts the impact tick (aircraft.js:76; squadron.js:51-54; strikeFx.js:222).
- `flightTime` feeds the whistle and the HUD (game.js:619, 628; ballistics.js:81-84).
- `trajectoryPoints` draws the predicted arc (aircraft.js:172; ballistics.js:72-78).
- The live bomb flies `stepBody` (bomb.js:70), the same integrator, so a bomb lands on its aim point to about
  1e-13 u. This is what makes "each bomb dead on its own point" true by construction.

---

## 3. Delete, keep, change

### 3.1 Delete

- **UI:** the toggles at index.html:28-30, the technique panel 35-47, the physics panel 49. Rewrite the start
  screen 60-64 (it explains profiles and drag). CSS 70-96 and 157-158.
- **HUD:** `showRelease` / `showImpact` and `el.physics` (hud.js:3-4, 13, 41-63); their calls (game.js:620-627, 656).
- **Settings:** `technique`, `angleDeg`, `showPaths`, `napalm`, `squadron`, `singleReticle` and, if single
  strikes go, `sc2Heading` (game.js:169-170); the `_bindUI` blocks at game.js:274-296.
- **Profiles:** flightPaths.js dive-level, dive-glide and toss branches (87-129), `angleDeg`, `tanT`,
  `pivot`, `levelSegment`, `keyPoints`; `TECHNIQUES` and `TECHNIQUE_INFO` shrink to one profile record.
- **Path visuals:** aircraft.js `_buildVisuals`, `setPathsVisible`, the fade and the arc (12, 22, 42-43, 82,
  122-185, 206-211, 276-278, 285-289); bomb.js arc and laser; `trajectoryPoints`.
- **Napalm:** everything in 2.3 on the game side (game.js, effects.js `Napalm` and the decal fire layer,
  target.js burn).
- **Random technique** resolution (game.js:573, 601).
- **Dead draw:** the squadron seed (squadron.js:64) and the `mulberry32` tail (squadron.js:45-47) are never
  read (1.2).

Napalm code inside the VFX layers (billows.js, groundFx.js, strikeFx.js, common.js, vfx.js) goes inert once the
game stops sending `napalm: true`. Deleting it is good hygiene, but these layers were tuned over six judged
rounds. Delete it in its own step and prove with a capture that the frames do not change. Keep atlas cells
86-89 (`CELL.FLAME`): removing a cell changes the atlas layout.

### 3.2 What the ability still needs

| Need | Where today | Values |
|---|---|---|
| One attack profile (Level) | flightPaths.js:29, 130-136 | 100 u, 2.5 u/tick, release 120.81 u before the aim, line-up 120 u, 100 u after |
| Tick-aligned release and the solver | flightPaths.js:167-173; ballistics.js | release on a whole tick; impact tick known at the click |
| PathMover | flightPaths.js:192-233 | constant speed to the release, release on the tick the vertex is reached |
| Bomb physics | ballistics.js:15-55 | gravity 0.08 u/tick², drag 0.0008 + 0.00025·\|v\|, 60 Hz |
| Aim pattern | squadron.js:34 (copies: game.js:68, timeline.js:108, capture.mjs:270) | (−35.8, −4.4), (−13.8, 34.6), (13.2, −4.4), (27.2, 33.6), (9.2, −59.4) u in the camera frame; the wip moves S5 to (10.1, −47.3) |
| Cadence | squadron.js:35 (ms copy: timeline.js:107) | +0, 48, 91, 122, 190 ticks after the first impact |
| SC2 heading per lane | squadron.js:36, 69-73 | 23°, 42°, 39°, 41°, 27° east of screen-north, from the camera yaw at the click |
| Scripted turns | squadron.js:43-48 | turn in from the left by 30°, break left (up-screen) by 45° |
| Reticles | squadron.js:37, 94-99; effects.js:232-294, 312-370 | 5 at the click, radius 24, style 'sc2', fade from 3 ticks before the impact, gone 10 ticks after |
| Warp window | aircraftFx.js:93-118, 300-319, 346-383 | in 36 ticks before the release (or at the frame edge, not later than 21 before the release); out at release + max(48, fall + 16), at most 132; edge clipping |
| Level draw compression | aircraftFx.js:49-69, 306-314 | `LEVEL_DRAW_K` 0.375, roll ×0.2 within ±12°, drop cue `CUE` |
| Fighters drawn over the fire | aircraftFx.js:71-76 | `PLANE_ORDER` 23 |
| Impact event | strikeFx.js:200-217 | position, `t0` (with `frac`), seed: all the explosion needs |
| Damage | game.js:661-686; ballistics.js:19-20 | R 50 u, 75 at the centre |
| Engulf, hit reactions, health-bar hiding | game.js:85-112, 398-503 | closed forms of render time |

### 3.3 Change

- `callSquadron` / `callStrike` lose the technique and angle parameters. Every caller passes `'level'` today
  (perf.mjs, bench_page.js, capture.mjs `--technique` default).
- **`aircraftFx.drawK` keys on `technique === 'level'`** (aircraftFx.js:55-58). If `aircraft.technique` and
  `bomb.technique` disappear, `drawK(undefined)` returns 1. Fighters, bombs and their sprites are then drawn at
  the sim's 100 u, which breaks the GIF look silently, with no error. Either keep `technique: 'level'` on both
  entities or change `drawK` in the same edit.
- `assets.planesFor` builds one clone per technique (assets.js:68-80), and aircraftFx darkens every material
  in `Object.values(game.assets.planes)` (aircraftFx.js:201-203). One template is enough, but keep the map
  shape or change both files together.
- `_warmUpShaders` builds a `'dive-level'` aircraft and pins `a.arc.material` (game.js:533, 546-550). Without
  profiles and arcs, init throws there. The reticle material it also pins (546) must stay pinned, because each
  reticle gets its own `ShaderMaterial` (effects.js:336-343).
- `_onPointerDown` always calls the ability (game.js:565-566).
- Health bars: the SC2-view "no bars" default (game.js:109-112, 487) contradicts the owner's army with
  health bars.
- The "SC2" view names in the status line (game.js:266) are user-facing. They name no unit or character, but
  "Default view" is safer under the originality rule.
- `stats.strikes` counts fighters, not abilities (game.js:579). That is 5 per click.

---

## 4. Risks

1. **Latency.** Click to first impact is 5.05 s, and the fighters stay hidden for the first 3.6 s (1.10).
   An ability that answers a click after 3.6 s of nothing feels broken. Shortening it means changing where
   paths start, which affects the warp window, the legacy fallback (no hub, so no warp: a fighter pops in
   mid-map), the harness (`lead.impactTick`) and audio fly-by timing. Reference points:
   - starting each path at its warp-in point gives 36 + 51 = 87 ticks (1.45 s) at 100 u, or 36 + 31 = 67
     ticks (1.12 s) at 37.5 u;
   - the GIF shows the rings already down at f0, F1 entering at about f−4 and its impact at f16, so the
     click is at least 0.8 s before the first impact there; the click itself is not in the GIF.
2. **Sim height against drawn height.** The sim flies at 100 u and aircraftFx draws it at 37.5 u (GIF:
   37.5 ± 8 u, gif_aircraft.md §7). The unpublished aircraftFx.wip.js adds more Level-only fixes
   (`LEVEL_LANE`: a drawn lane offset 10 u sideways and a drawn bomb blended onto the sim path). Lifting the
   physics rule allows flying the sim at 37.5 u:
   - the bomb would fall 31 ticks (506 ms), close to the GIF's F1, whose flare at f3-f7 comes 360-520 ms
     before its impact at f16;
   - the release range becomes 74.3 u;
   - the draw hacks could go;
   - but aircraftFx's drop-cue and warp logic take the `dk === 1` branch (aircraftFx.js:306-314), which was
     tuned on other profiles, and every aircraft judgement so far was made on the compressed look. It needs
     a judged capture round.
3. **Egress speed-up.** The fighter speeds up 1.6× after the release (flightPaths.js:190). The GIF shows no
   speed-up (gif_aircraft.md:162-164).
4. **Harness contract.** capture.mjs and perf.mjs need these to keep working:
   - `game.healthBars` exists at load (capture.mjs:215, perf.mjs:145);
   - aircraft 0 is created synchronously by the click (capture.mjs:309-313);
   - `game._detonate(bomb, x, z, frac)` with `bomb.target` and `bomb.squad.index` (capture.mjs:277-283);
   - the plan fields `squad.plan[k].{index, aim, spawnTick, impactTick, azimuth}`, `squad.impactTicks` and
     `squad.count` (capture.mjs:337-338);
   - `game.fx.firstImpactT0` and `game.settings.showGarrison`.

   A new army that replaces `game.healthBars` breaks the ready check, and both tools time out after 60 s.
5. **Anchor sheets.** All column-versus-GIF work uses single strikes with `--anchor n` (capture.mjs:243-245)
   at the default `--squadron 0`. Removing single strikes from the game removes that, unless `callStrike`
   stays as an internal API (no UI) or the harness learns to time frames from strike k of a squadron.
6. **Five copies of the aim pattern** (squadron.js:34, game.js:68, timeline.js:108, capture.mjs:270 for S1,
   and the garrison posts built from it at game.js:322-374). The pending wip changes S5 in one copy only.
   One exported constant should feed all of them.
7. **Unpublished wip files.** squadron.wip.js (S5 offset), aircraftFx.wip.js, timeline.wip.js and others are
   newer than their live files (capture prints "STALE LIVE"). Decide to publish or drop each before editing
   the live file, or the rework and refine round 6 will overwrite each other.
8. **SPEC 1.9 against the code.** The SPEC says break side 0.75 and heading ±3° from a hash. The code uses
   0.25 (break left) and fixed per-lane headings `[23, 42, 39, 41, 27]` (refine round 5). The new spec should
   restate the code's values.
9. **Determinism.** The game's Math.random stream is shared by the wandering infantry (one draw per wanderer
   per tick, target.js:59), `_detonate`'s scale (game.js:637), decal seeds (effects.js:133-134) and the
   squadron seed. Any change in the number of draws moves everything after it. The army should run on its
   own seeded stream, as the garrison does (game.js:188, 304, 460-469), so captures stay stable.
10. **Several abilities at once.** With no cooldown, each click adds 5 fighters, 5 reticles and 5 columns.
    The perf budgets (perf.mjs:38: 70 calls for one strike, 85 for one squadron) were never tested with
    overlapping squadrons. The sprite engine drops sprites at its caps.
11. **Aim points off the map.** Only the click is checked against ±500 u (game.js:564). Offsets reach 60 u
    from it, so a click near the edge puts columns off the ground. Clamp the centre.
12. **Per-strike GPU objects in entities** (allowed outside js/vfx, but they cost):
    - each reticle makes a `ShaderMaterial`;
    - each aircraft makes path lines, markers and an arc (about 6 materials and 3 geometries);
    - each bomb makes a laser geometry.

    Deleting the path visuals and the laser removes most of these. A reticle pool like `GroundDecals`
    would remove the rest.
13. **Legacy fallback** (`?fxlegacy=1`, or the hub failing). There is no warp window. Fighters fly visibly
    from the map edge at 100 u with team-colour flames, streaks and lasers. Decide whether the ability
    supports this mode at all.
14. **Damage against unit HP.** One bomb kills a 50 HP unit only within 16.7 u, and never kills a 100 HP
    building. The ball hides units within 18 u for 1.3 s. The army's HP has to be set against
    R = 50 / 75 at the centre, so that a strike visibly kills what is under its reticle.
15. **Cache-busting.** Only `main.js?v=7` and `styles.css?v=6` carry a version (index.html:10, 13). Module
    imports carry none. `tools/serve.mjs` and the harness send `no-store`, so only other servers serve stale
    modules. Bump both `?v=` values and version the changed imports.

---

## 5. Tools: what breaks when the profiles go

| Tool | Depends on | Breaks how | Action |
|---|---|---|---|
| tools/test_accuracy.mjs | `buildFlightPath(technique, target, angle, rand)`, `PathMover`, `TECHNIQUES` (13, 26-33) | import or loop fails once the profiles and the signature change | retire (owner: no longer a gate). Its checks (miss ≤ 0.1 u, release on the predicted tick, heading ≤ 5°, speed) move into the new tests |
| tools/test_smoothness.mjs | the same (9, 15-20) | the same | retire. Its checks (per-tick turn ≤ 5°, floor ≥ 25 u, path ends outside the map) move into the new tests |
| capture.mjs | `--technique` (7, 43, 306-308), `--angle` (7, 44, 232), `--napalm` (11, 52, 226), `setBox('show-paths')` (225), `--squadron` default 0 (11, 51), `--anchor` on single strikes (243-245), S1 offset hard-coded (270), ready check on `game.healthBars` (215), lead aircraft at the click (309-313), `_detonate` wrapper (277-283), plan fields (337-338) | the extra arguments are harmless only while the game ignores them. A changed `callStrike(target, opts)` signature would receive `'level'` as opts. Without single strikes, the default and `--anchor` stop working | drop `--technique`, `--angle`, `--napalm`; default `--squadron 1`; add `--strike k` (time frames from impact k; anchor = strike k's GIF point); read the S1 offset from the game's plan; keep `--garrison` (or `--army 0`) to hide units for column metrics |
| measure.mjs | `meta.impactPx`, a negative frame, `meta.garrison` (94) | nothing tied to profiles | keep. The army must be hideable: its colours pass the fire mask, as the garrison's red pads did |
| perf.mjs | `callSquadron(v, 'level')` / `callStrike(v, 'level')` (169-170), ready check (145), step 5 = bench_page `__cost` | `__cost` throws inside the page. perf.mjs catches it into `cost.error`, prints ERROR and **does not fail** (288, 305: `K.compiles` is undefined), so the frame-cost check is lost silently | call the ability. Rewrite `__cost` (for example 3 overlapping squadrons). Make a `cost.error` fail the run. Add a budget for overlapping abilities and for the army's draw calls |
| tools/bench_page.js | `__pacing`: `callStrike(v, 'level')` (8); `__cost`: 4 techniques × 4 angles (29-31) | `__cost` throws | rewrite with the ability |
| tools/bench_view.js | `__view(technique, angle)` (3-17) | wrong signature | `__view()` on the ability; follow aircraft k |
| compare.ps1 | `-RefImpact` (16, 36, 54, 67, 95) and our `<prefix>_t<ms>.png` | nothing tied to profiles | keep. A squadron capture is timed from the first impact, so strike k needs Times shifted by its cadence, or the `--strike k` option above |
| atlas.mjs, gif-frames.ps1, png.mjs, recv.mjs, serve.mjs | no game API | unaffected | keep |

---

## 6. New node tests the ability needs

`squadron.js` cannot be imported in node: it imports `effects.js`, which builds `THREE` geometry at load (tried:
"THREE is not defined"). `flightPaths.js`, `ballistics.js` and `vfx/common.js` import cleanly. So the
schedule should live in a **pure planner module** (for example `planStrike(center, cameraYaw)` returning
the plan: aim points, lane headings, paths, spawn, release and impact ticks), imported by the squadron and by
the tests alike. Each test flies the plan tick by tick exactly as the game does: spawn in tick
`spawnTick + 1`, `PathMover.step()`, release on the tick it returns true, bomb body = release point plus
release velocity, `stepBody` from the next tick, crossing interpolated. Each test exits 1 on failure, like the
old ones.

1. **test_ability_cadence.mjs**. Over 500 seeded cases (centre anywhere inside the clamped map, camera yaw
   in [0, 2π)):
   - simulated impact ticks − first = `[0, 48, 91, 122, 190]` exactly;
   - each simulated impact tick equals the plan's;
   - the first impact equals the designed click-to-impact latency;
   - spawn ticks ≥ 0;
   - releases on the predicted tick.
2. **test_ability_reticle.mjs**:
   - each bomb lands ≤ 1e-6 u from its aim point (today 1e-13);
   - aim = centre + yaw-rotated offset to 1e-9 u;
   - all 5 aims are inside the map;
   - reticle centre = aim point;
   - release velocity = the fighter's speed and lane heading.
3. **test_ability_paths.mjs** (smooth paths):
   - per-tick direction change ≤ 3° (today 1.54° on squadron paths; the old limit was 5°);
   - the heading is constant (≤ 0.5°) from warp-in to the release (GIF: every path is straight in view);
   - lane headings = `HEADINGS_DEG` from screen-north;
   - the break turns up-screen;
   - the height never drops below the floor;
   - every path starts and ends outside the map, or inside the fighter's hidden time;
   - no NaN.
4. **test_ability_determinism.mjs**:
   - planning with `Math.random` swapped for a stub that throws: the planner draws none;
   - two plans from the same input are deep-equal;
   - nothing reads the clock.
5. **Damage** (once the blast is a pure function of distance and unit type):
   - full damage at the aim point, none at R;
   - each unit type's kill radius is as specified;
   - a unit standing on a reticle dies.

One browser check that node cannot do: a harness script (or capture meta) that sends a real `pointerdown` at
the screen centre and asserts:

- 5 reticles appear in that frame;
- 5 impacts land at the cadence with miss ≤ 0.01 u (SPEC 3.9);
- units under the reticles lose HP and die;
- there are no page errors;
- the programs count is unchanged.

---

## 7. Key facts for the spec writer

- Call path: click → `callSquadron` → `Squadron` plans 5 paths at the click → 5 reticles at once → aircraft 0
  now, k after `I0 + cadence_k − own_k` ticks → each fighter releases on a whole tick → the bomb lands on tick
  `impactTick` within 1e-13 u of its reticle → `_detonate` → `fx.impact` (position, t0, seed) and
  `_blastDamage`.
- Default squadron (measured): first impact 303 ticks (5.05 s) after the click; impacts at 303/351/394/425/493;
  fall 51 ticks (836 ms) from 100 u; release 120.81 u before each aim; first fighter visible at tick ~216.
- At 37.5 u (the GIF's height) the fall is 31 ticks (506 ms) and the release range is 74.3 u. GIF cruise is
  150-210 u/s (ours 150) with no speed-up after the release (ours 1.6×).
- The explosion layers need only x, z, t0 and the seed. Technique, angle and napalm reach them only through
  napalm branches, and through aircraftFx's `drawK('level')`, which must survive the rename.
- Must keep for the harness: `game.healthBars` at load, aircraft 0 at the click, the `_detonate` signature,
  the plan fields, `fx.firstImpactT0`, and a way to hide units.
- Must change together: `assets.planes` / aircraftFx materials; `_warmUpShaders` (dive-level aircraft and arc
  material); `drawK`; the SC2-view "no health bars" rule; perf's silent `__cost` failure.
- Decisions for the spec:
  - the click-to-first-impact latency;
  - the sim height (100 u drawn compressed, or a true 37.5 u);
  - the egress speed-up;
  - whether single strikes stay as an internal API for anchor sheets;
  - the S5 offset (live or wip);
  - a policy for overlapping abilities;
  - whether the legacy no-hub mode is still supported.
