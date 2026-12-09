# Survey: the current target system, and what an enemy army replaces

Written 2026-11-30 for the rework design (owner direction of 2026-11-30: rework the game as SC2's Precision Strike
ability; replace the soldiers and buildings with an enemy army that has health bars and dies when hit). Design only:
no project file was changed.

Read: `js/entities/target.js`, `js/core/game.js`, `js/entities/effects.js`, `js/core/ground.js`, `js/core/hud.js`,
`js/entities/squadron.js`, `js/physics/ballistics.js`, `js/vfx/strikeFx.js`, every live `js/vfx/*.js` (grep),
`tools/harness/capture.mjs`, `perf.mjs`, `measure.mjs`, `index.html`, `css/styles.css`, README, CHANGES,
`docs/sc2/integration.md` 13.2 and 13.6. `game.js`, `ground.js` and `effects.js` are byte-identical to their `.wip.js`
copies; `squadron.wip.js` differs (S5 offset, see 4.3).

Captures (seed 1, HIGH, 1050 x 658, live tree) are in
`C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/rework/targets/`
(section 12 lists them).

---

## 1. Summary

- There are three kinds of target, all `Target` objects in one list, `game.targets` (46 in all):
  - 15 **buildings**: random boxes anywhere on the 1000 u map, 100 HP.
  - 10 **wanderers**: infantry at random positions, 50 HP, running at 30-60 u/s.
  - 21 **garrison** units: infantry at 50 HP, placed by `game.js` around the default aim point and the five squadron
    aim points.
- All 31 infantry are drawn by **one InstancedMesh** (a 13-box "trooper"). Each building is its own Mesh. All health
  bars are one InstancedMesh.
- **Damage** is a linear falloff: `75 * (1 - d / 50)` within 50 u of the impact. One bomb kills infantry within
  16.7 u and never kills a building.
- **Reactions** are drawing only: units within 18 u vanish into the ball until +1.3 s; survivors flash, lean away
  and stay scorched; corpses topple, slide out and lie as charred wrecks for 5 s.
- **Health bars and combat text are switched off** in the SC2 view, because the GIF shows neither. The owner now
  wants health bars.
- **No file in `js/vfx/` reads units.** The coupling is all in `game.js` (`_columns`, engulf and bar rules) plus
  scene-level facts: the 4 pooled PointLights light the units, units are opaque and occlude the fire sprites, and
  renderOrder.
- **The harness** hides the garrison with `--garrison 0`, which is also the default with `--anchor`. It waits for
  `game.healthBars` before it starts.
- **Cost in HIGH, SC2 view: 19 of 45 draw calls** before the strike. The 15 buildings cost 16 of them, the infantry 2
  and the bars 1.
- **How the units read in the SC2 view:** 21 identical small, muted troopers, mostly on the far half of each reticle.
  The GIF has about 12 units of three size classes inside the rings.

---

## 2. Data structures

### 2.1 `Target` (`js/entities/target.js`)

| Field | Meaning | Where |
|---|---|---|
| `isStatic` | true = building, false = infantry | L16 |
| `maxHp`, `hp` | 100 (building) / 50 (infantry) | L17 |
| `alive` | false once `hp <= 0` | L18, L87 |
| `position` (Vector3, y 0) | ground point used for damage and bars (simulation state) | L19 |
| `_burn` | napalm tint ticks left (`BURN_TICKS` 13) | L10, L20, L50, L79-82 |
| `material` | building: its own `concreteMaterial(0x6c6f72)`; infantry: its own red `MeshLambertMaterial`. The infantry material is never drawn (2.3) | L22 |
| `w, h, d` (buildings) | 20-30 x 20-100 x 20-30 u, from `Math.random` | L24-26 |
| `mesh`, `pivot` | building: unit box scaled, hung on a Group at the base so it can topple; infantry: `pivot === mesh` (cylinder r 3, h 10) | L27-38 |
| `prevX, prevZ` | infantry: last tick's position, for interpolation | L37, L61, L72 |
| `speed`, `dir` (Vector2) | infantry: 0.5-1.0 u/tick and a heading, from `Math.random` | L39-40 |
| `barHeight` | building `h + 5`, infantry 15 u | L33, L41 |
| `_corpse` | infantry: ticks until the corpse is hidden (`CORPSE_TICKS` 60, or 300 after `game._char`) | L11, L54, L100 |
| `_fallAxis, _fallAngle, _fallSpeed` | building topple state | L96-98, L105-111 |

Methods:
- `step()` (L49-67): burn countdown; dead buildings topple and dead infantry count down to hidden.
  - Live infantry turn with probability 0.01 per tick (`Math.random`), move by `speed` and bounce at the map edge
    (+-490 u). The heading goes to `mesh.rotation.y`.
- `render(alpha)` (L70-74): interpolates the infantry's `mesh.position`.
- `takeDamage(amount, burning)` (L77-103): returns true on the killing hit.
  - A building picks a random fall direction (`Math.random`, L90) and moves its pivot to that base edge.
- `_topple()` (L105-111): the angular speed grows by 0.001 rad/tick each tick. The building is down (90 deg) after
  about 56 ticks (0.93 s).

### 2.2 Fields game.js adds to a `Target`

| Field | Set by | Use |
|---|---|---|
| `garrison` (true), `home` {x, z} | `_spawnGarrison` L367-368 | the leash, `showGarrison`, the tick order |
| `speed` overridden to 0.02-0.045 u/tick (hash) | L369 | milling |
| `_idx` | `_buildInfantryMesh` L380 | instance index and hash key |
| `_hit` = { t0, dx, dz, d, f, scorch0, scorch1, kill, slide } | `_recordHit` L448-456 | every hit reaction (section 7) |
| `_scorch` | `_recordHit` L452-453 | cumulative darkening |
| `charred` | `_char` L474-475 | once per target |

`target.js`'s infantry `mesh` is no longer in the scene (`_buildInfantryMesh` L381 removes it). The object is still
used as per-unit state:
- `mesh.position` is the interpolated drawn position (read by `_drawInfantry`, the bars and `_filterBars`).
- `mesh.rotation.y` is the heading.
- `mesh.visible` is the "corpse still shown" flag.

### 2.3 Game-level state (`js/core/game.js`)

| Field | Line | Meaning |
|---|---|---|
| `settings.healthBars` ('sc2' / 'always') | L170 | 'sc2' = no bars in the SC2 view |
| `settings.showGarrison` (bool) | L170 | false hides the garrison; the units still take damage |
| `settings.combatText` ('sc2' / 'always') | L170 | 'sc2' = no floating score text in the SC2 view |
| `view` ('default' / 'overview') | L171 | key C (L263-266); the bar and text rules read it |
| `score`, `stats` {strikes, bombs, hits, kills} | L172-173 | HUD |
| `targets` | L178 | every Target: buildings, then wanderers, then the garrison. This order is the bar instance order |
| `_squadOffsets` | L184, L233 | `squadron.js` SQUAD_OFFSETS (fallback L68), read to place the garrison |
| `garrison` | L185 | the garrison's Targets (also in `targets`) |
| `_infantry`, `_infantryMesh` | L186-187 | infantry in instance order, and the InstancedMesh |
| `_garrisonRng` = `mulberry32(0x6a77150)` | L188 | the garrison's private random stream |
| `_columns` [{x, z, t0}] | L190, L642 | recent impacts, pruned to < 2 s in `_filterBars` (L485-486). Drives the engulf rule and the bar rule |
| `garrisonCover` | L373 | posts per requirement; today `[4, 5, 4, 4, 4, 4, 4]` (core, aim point, S1..S5) |
| `healthBars` | L306 | `HealthBars` instance; **the harness readiness check needs it** (section 11) |

---

## 3. Instancing, materials and draw calls

| Piece | Object | Material / program | Draw calls (HIGH) |
|---|---|---|---|
| 31 infantry | ONE `InstancedMesh`, `trooperGeometry()` (13 boxes, vertex colours, x1.4 scale, 13.4 u tall, about 9 u wide), `frustumCulled = false`, cast + receive shadow, `DynamicDrawUsage` matrices and colours (`game.js` L377-392, L127-158) | `MeshLambertMaterial({ vertexColors: true })`. The instance colour multiplies the vertex colours | 2 (colour + shadow) |
| 15 buildings | 15 separate `Mesh`es on Groups (`target.js` L27-32) | 15 `concreteMaterial` instances, one program 'concrete' (`ground.js` L561-589: triplanar grime and rows of windows) | 16 measured. That fits 15 shadow-pass draws (the sun's shadow camera covers +-800 u) + the 1 building in view; the split is inferred |
| 46 health bars | ONE `InstancedMesh` of `PlaneGeometry(12, 1.5)`, capacity = `targets.length` fixed at construction (`target.js` L115-130) | `MeshBasicMaterial`, opacity 0.85. game.js sets `renderOrder 15` and `depthWrite true` (L311-312) | 1 |
| boulders | 3 `InstancedMesh`es from `terrain.addRocks`, placed clear of the buildings (`ground.js` L624-654) | `stoneMaterial` (instanced) | scenery, not targets |

Measured with the harness (squadron, SC2 cam, seed 1; meta `calls` per frame):

| Run | -1500 | 0 | +200 | +400 | +1200 | +2000 | +3500 |
|---|---|---|---|---|---|---|---|
| live, HIGH | 45 | 56 | 59 | 56 | 60 | 56 | 44 |
| infantry + bars hidden | 42 | | | 53 | | | |
| + buildings hidden | 26 | | | 37 | | | |
| LOW (no shadow pass) | 22 | | | 28 | | | |
| single strike, HIGH | 41 | 49 | | 44 | | 42 | |

- Programs are 25 before and after every run: nothing compiles during the strike.
- The unit programs are compiled in `_warmUpShaders` (L530-553), because `_spawnTargets` (L208) runs before it and
  the meshes are in the scene for `renderer.compile`.
- After a quality switch, `setQuality` (L511-521) frees the programs and compiles them again.

What this means for a new army:
- One InstancedMesh per unit type costs 2 calls in HIGH (1 in LOW).
- Separate meshes per unit (as the buildings are) cost 2 calls each in HIGH.
- Bars are 1 call however many there are.

---

## 4. Layout

### 4.1 Random targets (`game.js` `_spawnTargets` L299-314)

- `rnd(margin) = (Math.random() - 0.5) * (1000 - margin)`, on the **game's own random stream**.
  - 15 buildings at `rnd(40)` (anywhere within +-480 u).
  - Then 10 wanderers at `rnd(20)`.
- Seed 1 positions:
  - Buildings: (-371,-118) (283,-68) (320,-290) (-93,335) (-200,160) (-40,-118) (-432,-409) (-432,-53) (-212,211)
    (-367,-81) (-324,323) (341,-124) (380,-63) (442,136) (-247,-361).
  - Wanderers: (-324,-271) (-231,-323) (421,-386) (74,-141) (-115,-279) (-135,-145) (411,124) (-233,-366)
    (-372,303) (477,306).
- In the SC2 view only the building at (-40,-118) shows, at the top edge.
  - No building is within 50 u of any squadron aim point. The nearest is 76 u from S5.
  - Wanderers almost never cross the view, and they move at 30-60 u/s.
- `terrain.addRocks` (L313) then draws 36 rock clusters on the same game stream (within +-750 u).
  - It keeps them 54 u from every building (`r 20` + 34).
  - So the rocks' positions depend on every `Math.random` drawn before them: the building sizes, the wanderers, and
    three.js uuids. One rock cluster is in the SC2 view, right of the aim points.

### 4.2 The garrison (`_spawnGarrison` L322-374, constants L46-68)

- **Centres.** `P` is the default view's look-at point (`stage._tx/_tz`, which is (0, 0), where the harness clicks).
  The five squadron aim points are `P + SQUAD_OFFSETS[k]`, turned by the camera yaw at init (`stage._theta` = 0).
  - `right = (cos th, -sin th)` and `toward = (sin th, cos th)`, where `toward` points at the camera.
- **Requirements:**
  - The core: >= 4 posts within 11 u of P.
  - P and every squadron aim point: >= 4 posts within 20 u.
- **Candidates.** P itself and three posts 10.5 u out (far side, left flank, right flank), then 90 hashed points on
  each requirement's disc (`hash(k, 0x6a770 + qi)`).
- **Greedy pick.** The free candidate that serves the most requirements still short (ties go to the earlier one).
  A candidate is free when:
  - it is inside the map (+-485 u),
  - it is >= 10 u from other posts (`GARRISON_GAP`),
  - it is clear of building footprints + 6 u,
  - it is **not in a camera-near zone** (2.4).
- **Result (seed independent: hash, not `Math.random`):** 21 posts, cover `[4, 5, 4, 4, 4, 4, 4]`:
  ```
  (0,0) (0,-10.5) (10.5,0) (-10.5,0) (10.3,-13.5) | (-36.5,-21.2) (-22,-16.4) (-50.1,-12.7) (-35.7,-6.1)
  (-32.4,30.1) (-25.7,19.8) (4.4,32.6) (-20,34.1) | (37.9,24.3) (19.7,26) (28.3,17.3) (29.3,33.9)
  (11.6,-70.1) (25.8,-69.4) (0.4,-58.9) (1.2,-75)
  ```
- **Milling.** Each unit walks at 0.02-0.045 u/tick (`hash(i, 0x6a7b0)`). When it is more than 5 u from its post and
  heading away, it turns back (`_stepGarrison` L460-469). So it stays within 25 u of its centres.

### 4.3 What the layout depends on

- It is right only for **a click at the default look-at point with the default yaw**. That is exactly what the
  harness does.
  - A player who pans or orbits (WASD, right-drag) and clicks elsewhere strikes empty ground.
  - Only the 10 wanderers are spread over the map.
  - Squadron aim points turn with the yaw at the click (`squadron.js` L69-79); the garrison was laid out at yaw 0.
- It follows `squadron.js` `SQUAD_OFFSETS` automatically: they are imported in `_initFx`, before `_spawnTargets`.
  - The stale `squadron.wip.js` moves S5 from (9.2, -59.4) to (10.1, -47.3) (refine round 6). If it goes live, the
    garrison's S5 cluster moves with it.
- The core cluster at P (0, 0) serves the single strike (Squadron off). In squadron mode no bomb lands on P: S1 and S3
  pass 13-36 u from it.

### 4.4 The camera-near zone (why the reticles' near halves are empty)

- A post is excluded when it is within `GARRISON_NEAR_R` = 32 u of P, or `GARRISON_NEAR_R_SQUAD` = 24 u of a squadron
  aim point, **and** more than 0.5 u toward the camera from it (`dot(p - c, toward) > 0.5`, L345-350).
  - The core is exempt from the squadron zones.
- Reason (refine round 5, L52-55):
  - A unit there stands in front of the column's base and hides the lit ground.
  - Posts at 27 u still put a trooper's head on the ball's bottom edge in the SC2 view.
- Result in the captures: units sit on the far half and the rims of every reticle, and nothing stands on the near
  halves.

---

## 5. Tick order and determinism

- **Tick** (`game.js` `tick()` L700-722): squadrons → aircraft → bombs (`_detonate` → `_blastDamage`) → released bombs
  join → reticles → **non-garrison targets `step()`** (L715) → **garrison step on its private stream** (L716) →
  napalm (`_burnTargets`) → decals → `simTime += 1/60` → `fx.step`.
- **Frame** (`_frame` L724-752): `aircraft.render` → `bombs.render` → **`targets.render(alpha)`** (L740) →
  **`_drawInfantry()`** (L741) → `vfx.update` → `terrain.update` → `stage.updateCamera` → `fx.update` →
  **`healthBars.update(camera)`** (L748) → **`_filterBars()`** (L749) → `stage.render`.
  - The bars come after the camera update, because they billboard on the camera's quaternion.
- **Random streams:**
  - The **game stream** (seeded by the harness) is drawn by building sizes, wanderer speeds and headings, every
    wanderer's turn test **every tick** (10+ draws per tick), building fall directions, three.js uuids for every
    Target's Mesh, Group and Material, `addRocks`, the squadron seed (`squadron.js` L64), `_detonate`'s
    `scale = 0.9 + 0.3 * random` (L637) and the decals' seed and crater (`effects.js` L133-134).
  - The garrison is built and stepped under `withRandom(this._garrisonRng, ...)` (L304, L461). So it does not move
    the game stream.
  - The hub runs under its own `mulberry32(0x5eed5c2)` (`strikeFx.js` L74, L181-190).
- **Drawing is deterministic.** `_drawInfantry`, `_recordHit` (slide `hash((idx * 131) + stats.bombs, 0x6a7d0)`)
  and the bars use no `Math.random` and no wall time. Every reaction is a closed form of `renderTime - hit.t0`.
- **Consequences for a new army:**
  - Removing or re-creating targets shifts the game stream: rocks, squadron seed, detonation scale and decal seeds
    all change. That is fine (the old tests are lifted), but old captures will not match pixel for pixel.
  - Building and stepping the army on its own stream (`withRandom` + `mulberry32`) or on `hash()` keeps this
    contained.
  - Units must not draw the game stream every tick the way the wanderers do.

---

## 6. Damage model

- `PHYSICS.BLAST_RADIUS` = 50 u and `MAX_DAMAGE` = 75 (`ballistics.js` L19-20).
- `_blastDamage(pos, t0)` (`game.js` L661-678): for every live target with ground distance `d <= 50` from its
  `position` (the building centre, not its footprint):
  1. infantry only: `_recordHit` (drawing state);
  2. `takeDamage(75 * (1 - d / 50))`;
  3. on a kill: `kills++`, `_char(t)`, `onKill(t)`.
- **Kill radius:**
  - Infantry (50 HP) dies to one bomb within **16.7 u**. At 16.7-50 u it takes 50-0 damage, and damage adds up over
    bombs.
  - A building (100 HP) can **never** die to one bomb: two bombs within about 16.7 u are needed.
- Compare: the SC2 reticle radius is 24 u (`squadron.js` L37). A unit at 17-24 u, inside the ring, survives its bomb.
  - In the probe below, units at 19.3 and 19.6 u were left with about 4 HP.
- Napalm (`effects.js` L159-161, L204-211): a 25 u disc, 4.5 damage every 18 ticks (15/s) for 3 s, with `burning` set.
  It calls `onKill` but **not** `_char`, so a napalm kill vanishes after 1 s with no wreck. Napalm is being removed.
- The single-strike 'blast' reticle radius is `BLAST_RADIUS * 1.1` = 55 u (`effects.js` L330). Changing the damage
  radius changes that reticle.

**Probe, squadron at (0, 0), seed 1.** Wrapped `_blastDamage` via `--eval`; the script is `probe.js` in the capture
folder.

| Bomb | Aim | Units within 50 u (d u) | Garrison alive after | Kills | Score |
|---|---|---|---|---|---|
| S1 +0 ms | (-35.8, -4.4) | 12 garrison (2.8, 15.8 killed; 19.3, 19.6 left at about 4 HP) | 19 / 21 | 2 | 30 |
| S2 +800 | (-13.8, 34.6) | 12 | 15 | 4 | 90 |
| S3 +1517 | (13.2, -4.4) | 10 | 8 | 7 | 195 |
| S4 +2033 | (27.2, 33.6) | 3 | 5 | 3 | 240 |
| S5 +3167 | (9.2, -59.4) | 4 | 2 | 3 | 285 |

- Every bomb landed exactly on its aim point (miss 0.00).
- No building or wanderer was ever within 50 u.
- Impact ticks from the click: 303, 351, 394, 425, 493.

---

## 7. Death and survivor reactions (drawing only; `game.js` L85-102, L398-456, L471-479)

All are closed forms of the render time since the hit `ms = (renderTime - _hit.t0) * 1000`.

| Reaction | Rule | Constants |
|---|---|---|
| **Engulfed** | Any infantry unit (alive or corpse) within 18 u of an impact younger than 1300 ms is not drawn, from the impact's own frame on. The GIF's units vanish into the white; 18 u is the lower ball's radius (16-20 u in the GIF) | `BALL_HIDE_R` 18, `BALL_HIDE_MS` 1300 (L96, L402-411) |
| Hot flash | `colour x HOT_RGB` over 0-200 ms, for d < 30 u | `HOT_R` 30, (1.8, 1.3, 0.9) |
| Fire light | adds `LIT_RGB` on the ground light's track (1 to 400 ms, 0 by 720 ms), full within 18 u, none beyond 40 u (SPEC 1.2: units within 40 u take the ground tint) | `LIT_R` [18, 40], (0.9, 0.55, 0.3) |
| Survivor lean | lean away from the blast by `30 deg * f` (f = 1 - d/50): peak at 120 ms, 1/3 at 600 ms, upright by 1600 ms; pivots at the feet | `TILT_*` |
| Survivor scorch | `colour x (1 - 0.55 f)`, faded in over 250 ms, permanent; hits multiply | `SCORCH_K`, `SCORCH_MS` |
| Corpse | topples 90 deg away from the blast (easeOut over 250 ms), slides 3-5 u outward, lifts 2.5 u (lying), turns to `WRECK_RGB` (0.46, 0.26, 0.2) x the vertex colour over 300 ms | `TOPPLE_*`, `SLIDE`, `WRECK_*` |
| Corpse life | `_char` sets `_corpse = 300` ticks (5 s); then `target.js` hides it (`mesh.visible = false`). A corpse inside the ball first appears as a wreck at +1300 ms | `CHAR_TICKS` 300 |
| Building death | topples about 0.93 s over a random base edge (game stream); material colour x 0.25 for good | `CHAR_K` 0.25, `target.js` L88-111 |
| Napalm tint | `BURN_RGB` (1.6, 0.8, 0.35) while `_burn > 0` | L79, L430 |

- The latest hit drives the pose and the flashes; the scorch of every hit multiplies (`_recordHit` L448-456).
- Buildings get no `_hit`, so no flash, light, lean or engulf. Only the PointLights light them.

---

## 8. Health bars

- **One InstancedMesh** with one instance per entry of `game.targets`, in the same order (`target.js` L115-145).
  - The capacity is fixed at construction, so a new army must allocate its maximum at init.
- **Placement:** each bar sits at (`position` or the interpolated `mesh.position`, `barHeight`) and billboards on
  `camera.quaternion`.
  - Width `12 * max(0.01, hp/maxHp)`: the bar **shrinks about its centre**, not from the right as SC2's do.
  - A dead target's bar gets scale 0.
- **Colour:** green above 60 %, yellow 30-60 %, red at 30 % or less. No background, no frame, no segments.
  Opacity 0.85.
- `game.js` sets `renderOrder` 15 and `depthWrite` true (L307-312):
  - it draws after the ground layers (decals 1, reticles 1.5, CORE ground 2) and the legacy particles (9/10);
  - it draws before the fire sprites (VOLUME 20, GLOW 21, SPARK 22);
  - so fire in front of a bar covers it.
- **`_filterBars`** (L482-503) hides a bar:
  - always, when `settings.healthBars === 'sc2'` and `view === 'default'` (the SC2 view, the default). **So today no
    bar is ever seen in the default game.**
  - within 35 u of an impact younger than 2 s (render time) otherwise: the bar would sit in the fire.
- Seen with `healthBars = 'always'` in the SC2 view (`sqbars_tm1500.png`): small flat green dashes above every
  trooper, 12 u wide (about 45 px at 1050 px).

---

## 9. Score, stats, HUD, combat text, flash

- `callStrike` counts `stats.strikes++` for every aircraft, so a squadron counts 5 (L579-580).
- `_blastDamage`:
  - counts `stats.bombs++` and `stats.hits++` when a bomb killed at least one target (hit rate = hits / bombs);
  - on a multi-kill (kills > 1): `score += 5 * kills` and the text `MULTI-KILL xN +M` at y 35.
- `onKill` (L680-686): `stats.kills++`, `score += 10`, and the text `+10 STRUCTURE` (y 30) or `+10 INFANTRY` (y 18),
  colour #ffd24a.
- `_combatText` (L689-692): nothing in the SC2 view unless `settings.combatText === 'always'`.
  - Otherwise `hud.combatText` (`hud.js` L84-95) adds a DOM div (`.combat-text`, CSS L118-129, 1.2 s float).
    No GPU cost.
- `hud.setStats` (`hud.js` L28-34) fills Score / Strikes / Bombs / Kills / Hit rate (`index.html` L20-26).
- `hud.flash` (L646): only outside the SC2 view, at most 0.08. With CORE loaded the hub drops it anyway.
- `hud.showRelease` / `showImpact` (L620-627, L656; `hud.js` L41-63): the physics panel (release height, range,
  speed, angle, time of flight, miss distance). It is part of the profile UI that the rework removes; it does not
  touch targets except through the miss distance.

---

## 10. What the VFX layers expect from units

Grep over the live `js/vfx/*.js` (impactCore, billows, groundFx, aircraftFx, cameraFx, sprites, textures, timeline,
common, strikeFx) for infantry, targets, units, garrison, scorch and healthBars: **no layer reads a unit, a target
or `game.targets`**. `groundFx.js`'s "scorch" is the ground decal. `aircraftFx.js`'s `rec.alive` is its own plane
record.

The contract is implicit, through `game.js` rules and shared scene state. These must hold for the new army:

1. **Engulf.** Units within about 18 u of an impact are invisible from the impact frame until the column's base dies
   (+1300 ms). The GIF's units vanish into the white ball. Source: `_columns` (L642) + `_drawInfantry` L407-411.
2. **Keep the column's base clear on the camera side.** Units draw in the opaque pass; the fire sprites are
   `depthTest: true, depthWrite: false` (`sprites.js` L226). A unit standing in front of a column hides its lower
   edge and the lit ground.
   - Today this is solved by placement: no post within 24 u camera-side of a squadron aim point, nor 32 u of P (4.4).
   - Units that walk into that zone, or a camera that orbits, break it.
   - Note: in the GIF, units do stand inside the rings on the near side (f000), and they vanish into the white when
     hit.
3. **Fire light.** Units within 40 u take the ground light's orange tint (SPEC 1.2):
   - automatically from the hub's 4 pooled PointLights (`strikeFx.js` L388-427) on any lit material;
   - plus the `LIT_RGB` additive on the instance colour.
   - Keep unit materials lit (Lambert / Phong) and **add no lights**: the light count is part of every lit program.
4. **Muted unit colours.** Refine round 5 muted the troopers (`game.js` L70-79): the saturated team red covered 2.1 %
   of the SC2 view, against 0.45 % for the GIF's red rings. Fire and reticles must stay the loudest things in the
   frame.
   - `measure.mjs` counts px with R >= 170 and R - B >= 60 as fire (L14). Unit pixels that pass it corrupt column
     metrics (`integration.md` 13.6). Hence `--garrison 0`.
5. **Draw order.** Reticles at 1.5 (under CORE's lit ground at 2), bars at 15 with depth write, fire sprites 20-22.
   The fighters draw after the strike sprites (`aircraftFx.js` L71).
6. **No screen flash and no score text** in the SC2 view (L104-107, L688-692): the GIF has neither.
7. **No GPU resources after init** (an engineering rule for the `js/vfx` layers; the units follow it today):
   - one geometry and one material for all infantry, compiled in the warm-up;
   - bars allocated for every target at init;
   - corpses are matrices and colours, not new meshes.
8. **The impact list** (`_columns`, {x, z, t0}) is the only per-impact data units consume. A new module can keep this
   list or take the hub's `ImpactEvent` (`strikeFx.js` L200-219), but it must not call into the hub: the hub is
   frozen.

---

## 11. How the harness controls targets

- **Ready check:** `capture.mjs` L215 and `perf.mjs` L145 wait for
  `window.game && game.healthBars && game.stage && game._last !== undefined && game.assets`.
  - **A new army must keep `game.healthBars` truthy at the end of `init()`, or both tools must change.**
- **`--garrison 0|1`** (`capture.mjs` L16-18, L57-60, L230):
  - 0 sets `game.settings.showGarrison = false` before the strike. Only garrison units are hidden; wanderers and
    buildings still draw. The units still take damage.
  - The default is 0 when `--anchor` is given (anchor sheets compare the column's base with the GIF), else 1.
  - It is recorded in the meta (L346, L356). `measure.mjs` L94 warns when the garrison was visible.
- **`--anchor 1..5`** (single strike): the SC2 camera puts the first impact on GIF strike S<n>'s screen point
  (L242-245). It does not touch targets except through that default.
- **Click and camera.** The harness always clicks at (0, 0), which is the garrison's `P` (L237, L306-308).
  - In squadron mode the SC2 camera looks at `click - GC`, with GC = (1.8, 7.4) the centroid of the GIF strike points
    (L236, L243).
  - The GIF strike offsets `G` (L235) are `SQUAD_OFFSETS + GC` exactly: the same pattern, measured from the screen
    centre instead of the click. So a squadron at (0, 0) lands on the GIF's five screen points.
- **Other hooks:**
  - `--eval` runs any JS before the strike. `column.md` L151 hides the units with
    `--eval "game._infantryMesh && (game._infantryMesh.visible = false)"`; this survey used it to probe the damage.
  - The harness wraps `game._detonate(bomb, x, z, frac)` and reads `bomb.target` and `bomb.squad` (L279-281;
    `perf.mjs` L166). That is the ability side, but whatever replaces `_detonate` must keep that signature or the
    harness must follow.
  - The harness also drives the profile UI that is being removed: `setBox('show-paths')`, `setBox('enable-napalm')`,
    `game.settings.angleDeg`, `cfg.technique` (L225-232, L306-308).

---

## 12. How the units read in the SC2 view (captures)

All files are in `.../scratchpad/rework/targets/`:

| File | What |
|---|---|
| `sq_tm1500.png`, `sq_t0/200/400/1200/2000/3500.png` | squadron, live, garrison on |
| `sqbars_tm1500/400/2000/3500.png` | the same with `healthBars = 'always'` |
| `sqnog_*.png` | `--garrison 0` |
| `single_*.png`, `lowq_*.png`, `noinf_*.png`, `notgt_*.png` | single strike, LOW, units hidden, all targets hidden (draw-call runs) |
| `sheet_sq_vs_gif.png` | GIF vs ours at 0 / +400 / +2000 (`compare.ps1`) |
| `gif_f000_units_x3.png` | the GIF army at f000, 3x |
| `ours_m1500_units_x2.png` | our garrison at -1500 (1:1 crop) |

What the captures show:
- **Before the strike (-1500):** 21 identical boxy troopers in grey with brown-red pads, about 40-45 px tall at
  1050 px (about 20 GIF px).
  - They stand in clusters of 3-5 on the far half and rims of the five salmon reticles. The near halves are empty
    (4.4).
  - One grey office block with windows and one boulder are in view.
  - The units read as small toy soldiers, all the same.
- **The GIF (f000, by eye, low confidence).** About 12 units of **three size classes** stand inside and across the
  rings, including on their near sides. The GIF scale is about 2 GIF px per u (ring radius 46 px = 21-24 u).
  - About 5 small infantry: 16-20 GIF px tall, about 8-10 u.
  - About 4 medium walkers: 40-45 px tall, about 20 u.
  - About 3 large ground units: 45-50 px wide, about 23-25 u.
  - They are bright, lit gold and tan with saturated details, and each has a clear silhouette.
  - Our trooper matches only the smallest class.
- **+200 / +400:** units within 18 u of S1 have vanished into the white ball.
  - Survivors at 19-25 u stand at the ball's flanks, lit orange.
  - The other clusters wait in their rings.
- **+2000:** 3 columns. Wrecks are dark red-brown heaps with toppled silhouettes at S1 and S2. A few survivors are
  at the S5 ring.
- **+3500 (bars on):**
  - 19 of 21 garrison units are dead.
  - Wrecks are strewn around the five impact points; they read as dark clutter in the smoke rather than as
    destroyed machines.
  - One survivor shows a short red bar.
  - The fire columns are clearly the loudest thing in the frame.

---

## 13. Touch points a new enemy-army module must keep or replace

K = keep the behaviour (it can move into the new module). R = replace. X = remove with the rework.

### `js/core/game.js`

| Lines | What | Action |
|---|---|---|
| L1-18 | header: tick order mentions targets; the private-streams paragraph | update text |
| L28 | `import { Target, HealthBars } from '../entities/target.js'` | R (new module) |
| L29 | `GroundDecals, Napalm, Reticle, NAPALM_BURN_SEC` | Napalm X; Reticle and decals are on the ability side |
| L30 | `hash, mulberry32, key, sstep` (used by the garrison and reactions) | K for the new module |
| L34 | `BUILDINGS = 15, INFANTRY = 10` | R |
| L46-68 | `GARRISON_*`, `SQUAD_OFFSETS_FALLBACK` (placement, camera-near zones, core) | R. Keep the camera-near rule and the SQUAD_OFFSETS coupling |
| L70-79, L127-158 | `TROOPER_*`, `trooperGeometry()` | R (original unit designs) |
| L81-83 | `CHAR_K`, `CHAR_TICKS` (5 s wrecks) | K or R (wreck life) |
| L85-102 | hit-reaction constants (BALL_HIDE, TILT, HOT, LIT, SCORCH, WRECK, TOPPLE) | K: they are the VFX contract (section 10) |
| L104-107, L646 | `FLASH_MAX` and the flash call | K (no flash in the SC2 view) |
| L109-117 | `BAR_HIDE_R/SEC`, temp objects | K for the in-fire rule; the 'sc2' default must change (section 8) |
| L120-124 | `withRandom` | K |
| L169-171 | `settings.healthBars / showGarrison / combatText`, `view` | R: `showGarrison` must become a hide-all-units switch the harness can set |
| L172-173 | `score`, `stats` | K or R |
| L178, L184-190 | `targets`, `_squadOffsets`, `garrison`, `_infantry`, `_infantryMesh`, `_garrisonRng`, `_columns` | R (keep `_columns` or an equivalent impact list) |
| L208-210 | `_spawnTargets()` **after `_initFx`, before `_warmUpShaders`**; `setStats` | K the order (program warm-up, SQUAD_OFFSETS loaded) |
| L230-234 | squad offsets imported from `squadron.js` | K if the army is laid out on the aim pattern |
| L299-314 | `_spawnTargets`: random targets, garrison, infantry mesh, `HealthBars`, bar renderOrder and depthWrite, `addRocks(buildings)` | R. Rocks need a new avoid list (4.1) |
| L322-374 | `_spawnGarrison` | R |
| L377-392 | `_buildInfantryMesh` | R (one InstancedMesh per unit type) |
| L398-443 | `_drawInfantry` (engulf, reactions, burn tint, corpses) | R, keeping section 7's rules |
| L448-456 | `_recordHit` | R / K |
| L460-469 | `_stepGarrison` (private stream, leash) | R (army behaviour) |
| L473-479 | `_char` | R |
| L482-503 | `_filterBars` | R (bars on in the SC2 view; keep the in-fire hide) |
| L530-553 | `_warmUpShaders` | K: the army's meshes must be in the scene by then; nothing to add |
| L579-580 | `stats.strikes++` per aircraft | ability side |
| L642 | `_columns.push({ x, z, t0 })` | K |
| L656-657 | `showImpact` (X with the physics panel), `_blastDamage(pos, t0)` | K the damage call at detonation |
| L661-678 | `_blastDamage` (radius, falloff, kills, multi-kill score) | R (damage is now free to tune; section 6) |
| L680-686 | `onKill` (+10, '+10 STRUCTURE' / '+10 INFANTRY') | R (new unit classes; no SC2 names) |
| L689-692 | `_combatText` | K |
| L715-716 | `targets.step` / `_stepGarrison` in `tick()` | R |
| L740-741 | `targets.render(alpha)`, `_drawInfantry()` in `_frame` | R |
| L748-749 | `healthBars.update(camera)`, `_filterBars()` (after `updateCamera`) | R, keep the order |

### Other project files

| File | Lines | What | Action |
|---|---|---|---|
| `js/entities/target.js` | L1-146 | Target, HealthBars | R (whole file) |
| `js/entities/effects.js` | L159-221 | Napalm incl. `_burnTargets` L204-211 | X |
| `js/entities/effects.js` | L330 | the 'blast' reticle radius = `BLAST_RADIUS * 1.1` | follows the damage constants |
| `js/physics/ballistics.js` | L19-20 | `BLAST_RADIUS`, `MAX_DAMAGE` | R / K (damage constants could move to the army module) |
| `js/core/ground.js` | L561-589 | `concreteMaterial` (only `target.js` uses it) | X if the buildings go (its program 'concrete' goes with it) |
| `js/core/ground.js` | L624-654 | `addRocks(avoid)`: game stream, avoids buildings | K, with a new avoid list (keep rocks off the army and the aim points) |
| `js/core/hud.js` | L28-34, L65-73, L84-95 | `setStats`, `flash`, `combatText` | K / R (stats labels) |
| `js/core/hud.js` | L97-109 | perf readout (aircraft, bombs) | optional: add units |
| `index.html` | L20-26 | Score / Strikes / Bombs / Kills / Hit rate | R as needed |
| `index.html` | L53, L58-65 | hint and start-screen text (physics-sim wording) | R (ability wording; no SC2 unit names) |
| `css/styles.css` | L43-50, L118-129 | `.stat`, `.combat-text` | K |
| `js/entities/squadron.js` | L34, L37 | `SQUAD_OFFSETS` (the layout follows them), reticle radius 24 | K the coupling; the wip moves S5 (4.3) |
| `tools/harness/capture.mjs` | L16-18, L57-60, L215, L230, L346, L356 | `--garrison`, readiness on `game.healthBars`, `showGarrison`, meta | K: keep `game.healthBars` and a hide-units setting, or update the harness |
| `tools/harness/perf.mjs` | L145 | readiness on `game.healthBars` | same |
| `tools/harness/measure.mjs` | L94 | the garrison note | update the wording |
| `README.md` | L80, L144, L154 | Targets paragraph, measuring note, file table | update |
| `docs/sc2/integration.md` | 13.2, 13.6 | garrison docs | historical; add a pointer |
| `docs/sc2/column.md` | L151 | `_infantryMesh` hide hook | historical |

---

## 14. Notes for the spec writer

1. **Placement is the hard part.** Today's army is only where the harness clicks (the default view at yaw 0), and it
   avoids the reticles' near halves on purpose. An army the player can attack anywhere needs one of these, and each
   way still has to keep the base of every column clear on the camera side when it is hit:
   - a base or encampment the default view frames;
   - formations the player can pan to;
   - units that walk into strike range.
2. **Damage vs the reticle.**
   - With 50 HP and 75 * (1 - d/50), a unit standing inside a 24 u reticle can survive its bomb (17-24 u).
   - Sizing HP and the falloff to the reticle makes "each bomb dead on its point" read as lethal.
   - Larger unit classes (the GIF has three) need more HP or several bombs.
3. **Health bars now have to show in the SC2 view**, which reverses `settings.healthBars = 'sc2'`.
   - The in-fire hide (35 u, 2 s) and renderOrder 15 with depth write keep the bars out of the column.
   - SC2-style bars (dark frame, depleting from the right) are a material or shader change on the one InstancedMesh.
   - The capacity must cover the largest army at init.
4. **Muted versus readable.** The muting was done so the fire stays the loudest thing. An army of bright gold units
   like the GIF's would pass the fire masks, and the harness needs its hide switch for metrics.
5. **Draw-call budget:**
   - Removing the 15 building meshes frees about 16 calls in HIGH.
   - Each instanced unit type costs 2 calls in HIGH (1 in LOW), plus 1 for all the bars.
   - A 3-type army with bars costs about 7 calls, against 19 today.
6. **Wrecks.** Today the corpses are the same mesh toppled and darkened, which reads as clutter.
   - A unit type could have a wreck variant: a second instanced geometry, with the cost per type.
   - Or it could break apart through instance matrices. No new GPU resources after init.
7. **Determinism checklist:**
   - Build the army under `withRandom(privateRng)` (three.js uuids draw `Math.random`).
   - Step the army on a private stream or a hash.
   - Draw reactions as closed forms of `renderTime - t0`.
   - Use no wall time.
   - Removing the wanderers also removes their per-tick game-stream draws.
