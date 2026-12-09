# Precision Strike ability: build spec for workflow B

Status: **authoritative for workflow B** (written 2026-11-30 by design run `wf_30b47da1-b1c`; revision 2 the same
day resolves the feasibility and owner reviews, see the "Review log" at the end; design only, no code changed).
Where this file and `docs/sc2/SPEC.md` disagree, this file wins; section 0.2 lists every overridden part.

Inputs: `survey_gameplay.md`, `survey_sc2ref.md`, `survey_targets.md`, `survey_vfx.md`, `army_readability.md`,
`army_drama.md` (all in this folder), `docs/sc2/SPEC.md`, `docs/sc2/HANDOFF.md`, and the code as of 2026-11-30.
Evidence scripts (scratchpad, not project files):
`C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/rework/merged/probe.mjs`
(the first army layout and kill story), `.../rework/merged/proj.mjs` (aim points projected into GIF pixels),
`.../rework/merged/fall.mjs` (the scripted bomb on screen). Revision 2 (same folder, `.../rework/rev2/`):
`cam.mjs` (the harness `sc2` camera, lanes and bomb in closed form), `layout.mjs` (the layout validator of 8.2 item 3,
run on the revised slots of 4.3), `fighters.mjs` (drawn fighter windows under the edge rule), `refill.mjs` (first
on-screen refill), `dark.mjs` (the darkness metrics of 10.10 on the GIF and on the survey captures).

Conventions used everywhere below:

- u = world unit, tick = 1/60 s, ms = milliseconds.
- **t = 0 is the click.** The click happens between ticks at sim time S. "Tick n" is the n-th fixed tick after the
  click; it starts at S + (n − 1)/60 and ends at S + n/60.
- **Camera frame at the click yaw θ** (`stage._theta`): right(θ) = (cos θ, −sin θ), toward(θ) = (sin θ, cos θ)
  (toward the viewer), north(θ) = −toward(θ). An offset (ox, oz) means ox·right + oz·toward. This is the frame
  `squadron.js:69-73` uses today.
- Strikes are k = 1…5 (S1…S5) in prose; arrays in code are 0-based.
- I_k = impact tick, W_k = warp-in tick, R_k = release tick, O_k = warp-out tick, all counted from the click.

---

## 0. Owner direction and what it overrides

### 0.1 The direction, quoted

The owner, in chat:

> "Oh không, đây là chúng ta đang làm game mô phỏng precision strike ability trong StarCraft 2 mà"
> ("Oh no, what we are making is a game that simulates the Precision Strike ability in StarCraft 2.")

The direction change as recorded in `docs/sc2/HANDOFF.md` ("DIRECTION CHANGE 2026-11-30"):

> - The project is a GAME that simulates SC2's Precision Strike ability, not a realistic bombing-technique sim.
> - Rework it as the ability: click calls the strike, reticles, the 5-fighter squadron warps in, bombs on the
>   GIF cadence, fire columns. Remove the Level / Dive-Level / Dive-Glide / Toss profiles, the release angle θ,
>   and the Napalm and Flight-paths toggles from the game.
> - The rule "physics, flight paths, release solver and damage must not change" is LIFTED. Bombs only need to
>   fall nicely, land on their reticles and keep the GIF's timing. The old node tests are replaced by tests of
>   the ability (cadence, bomb on reticle, smooth paths).
> - Add SC2-style targets: an enemy army with health bars that dies when hit (original unit designs, generic
>   sci-fi RTS style, no SC2 unit names). Not wanted: ability button with cooldown, SC2-like audio rework.

What still holds from before:

- The explosion is mainly a **tall, bright, white-and-orange fire column**; black soot is minor (at most half the
  GIF's darkness, SPEC 5.1 item 6; measured in 10.10).
- It must feel **scary** and show **terrifying precision**: several fighters in turn, each bomb dead on its own point.
- Originality: enemy units are original generic sci-fi RTS designs. No StarCraft unit or character names in the game
  or its user-facing text. No new extracted assets; `assets/` stays as it is.
- Engineering: determinism (the harness seeds `Math.random` and steps a virtual clock; drawing never uses
  `Math.random` or wall time); no GPU resource creation after init in `js/vfx` layers (this spec extends the rule to
  the ability's entities and the army); HIGH and LOW quality; few draw calls; cache-busting for changed modules.

### 0.2 What this overrides in `docs/sc2/SPEC.md`

| SPEC.md part | Status now |
|---|---|
| 0.2 item 1 (physics, paths, solver and damage frozen; old tests must pass) | **Lifted.** `test_accuracy.mjs` and `test_smoothness.mjs` are deleted; section 8 replaces them. |
| 0.2 item 3 (Squadron ×5 toggle; single strikes) | **Replaced.** A click always casts the whole ability; no single strike, no toggle (section 1). |
| 1.1.7 Napalm, 4 item 12 | **Removed** (section 7.4). |
| 1.8.3 Warp in/out timing (warp-in 36 ticks before the release, Level draw compression) | **Replaced** by section 1 and 7.4: warp-in 48 ticks before the impact, warp-out 24 after, no draw compression. |
| 1.8.4 Bomb (dark, ×1.8) | Stays (as built in `aircraftFx.wip.js`). |
| 1.9 Squadron (turn-in, break turn, heading jitter, 100 u Level path) | **Replaced** by section 3: straight level lanes at 37.5 u, 180 u/s, no turns, no egress speed-up. |
| 1.10 Camera thump `SHAKE_U` 0.4 | **Changed to 0** (section 6). |
| 2.1 Roles and files | **Replaced** by section 9. |
| 2.2 rule 7 ("the squadron may import flightPaths.js and ballistics.js read-only. Never put a query string on a module import.") | First sentence void (both files are deleted). Import lines still carry no query string; cache-busting is done with an **import map** in `index.html` (section 9.3, I-10). |
| 2.10 Phase-0 integration edits about `callSquadron(target, technique)`, `technique`, `angleDeg` | **Void.** |
| 3.1 dead-smoke bar, 3.7 soot bar (luminance ratios with no defined tool) | **Replaced** by the `smoke` and `core` metrics of 10.10, calibrated on the GIF. Every other bar of 3.1 and 3.7 stays (0.3). |
| 3.8 command (`--squadron 1 ...`) | **Replaced** by sheet C (8.7); the 3.8 look bars stay. |
| 3.9 Squadron, reticles, camera acceptance | **Replaced** by section 10. |
| 4 "Scary and precise" checklist | Updated in section 10.9 (item 12 dropped, items 8, 9 and 14 restated with the new numbers). |
| 5 / 5.1 Owner questions | Superseded by section 11, **except 5.1 item 6** (darkness at most half the GIF's), which stays (Q11). |

### 0.3 What stays authoritative in `docs/sc2/SPEC.md`

SPEC 0.1 (what the effect is), 0.3-0.7, 1.0-1.7 (the column, ground light, shafts, starburst, sparks, embers, dark
layers), 1.8.1-1.8.2 and 1.8.4 (pearls, flare, bomb look), 1.11 (audio, unchanged), 1.12 (ground theme), 2.3-2.9
(hub, `common.js`, `timeline.js`, sprite engine, atlas, layer template, budgets) except where section 7 changes an
event field, and Appendix A (column metrics).

**The acceptance bars of SPEC 3.1-3.8 and 3.10-3.12 stay** (column shape, colour and death bars; ground light;
shafts; starburst; sparks and rocks; embers; dark layers; aircraft look; atlas; ground theme; audio), unless 7.3 or
10.10 sets another number for the same quantity, which then wins. SPEC 3.7 "never over the fire" (≤ 10 % of the
column's pixels darker than luminance 80 at +0…+1200), "base ring lighter than the GIF's" and "black is never the
headline: fire-plus-smoke area at +1600 ≤ 1.3× the GIF's" stay as written. **SPEC 5.1 item 6 stays: soot and dead
smoke at most half the GIF's darkness** (the owner's "little black soot"; Q11).

---

## 1. The ability, step by step

### 1.1 Fixed numbers

| Quantity | Value | Source |
|---|---|---|
| Aim offsets around the click P (camera frame), u | S1 (−35.8, −4.4), S2 (−13.8, +34.6), S3 (+13.2, −4.4), S4 (+27.2, +33.6), S5 (+9.2, −59.4) | `squadron.js:34`, live values; S5 kept live, see 7.1 |
| Reticle radius | 24 u, style 'sc2' | `squadron.js:37` |
| Click to first impact | **90 ticks = 1500 ms** | `survey_sc2ref.md` 8.3; owner question Q1 |
| Cadence after the first impact | 0 / 48 / 91 / 122 / 190 ticks (0 / 800 / 1517 / 2033 / 3167 ms; GIF 0 / 800 / 1520 / 2040 / 3160) | `squadron.js:35` |
| Impact ticks I_k | **90, 138, 181, 212, 280** | 90 + cadence |
| Lane headings h_k (degrees east of screen-north at the click yaw) | 23, 42, 39, 41, 27 | `squadron.js:36` |
| Fighter altitude | 37.5 u, level | GIF |
| Fighter speed | 3 u/tick = 180 u/s, constant | GIF 150-210 u/s |
| Warp-in | W_k = I_k − 48 (800 ms before its impact) | GIF 600-1040 ms in view before the impact |
| Release | R_k = I_k − 24 (400 ms before its impact) | GIF S1 fall 400 ms |
| Warp-out | O_k = I_k + 24 (400 ms after its impact) | GIF 240-480 ms after |
| Fighter entity life | 100 ticks from W_k (track 300 u) | section 3.4 |

### 1.2 Timeline from the click to the last smoke

Positions are along fighter k's lane, measured from its aim point A_k (negative = before A_k), and height y.

| Tick | ms | What happens | Where (u) |
|---|---|---|---|
| 0 | 0 | Left-click on the ground. The ability checks the in-flight cap (Q2), clamps P so every aim lies within ±470 u, and plans all five lanes (pure). **All five reticles appear at once** (fade-in 4 ticks, `effects.js:317`). Nothing else moves. | A_k = P + offset_k |
| 42 | 700 | F1's warp-in point (lane start). With the default camera this point is below the frame; aircraftFx's frame-edge rule shows F1 when it is 0.95 / 0.93 NDC inside the frame (tick 53, 883 ms; its centre enters the frame at tick 51) with its arrival burst there (`rev2/fighters.mjs`). | s = −129.6, y 37.5 |
| 60 | 1000 | F1's release flare (FLARE.lead = 6 ticks before the release). | s = −75.6 |
| 66 | 1100 | **F1 releases its bomb.** The bomb leaves the pylon moving at the fighter's speed. The fighter keeps speed and heading. | fighter s = −57.6; bomb s = −56.1, y = 35.3 |
| 89 | 1483 | The bomb reaches B(23). It is drawn there in the last frame before the fire (labelled −17 ms: rendered after tick 90, render time t0 − 1/60), 4.2 px from the ring centre at 1050 × 658 (S2: 5.6 px; `rev2/cam.mjs`). | bomb s = −1.7, y = 2.9 |
| **90** | **1500** | **Impact 1, exactly on A_1** (`frac` = 1, t0 = S + 1.5 s). Fire column, ground light, shafts. Damage applied in the same tick (section 5). The landed bomb stays in `game.bombs` for this tick only (1.3 item 5). | bomb s = 0, y = 0; fighter s = +14.4 |
| 90-100 | 1500-1667 | Reticle 1 fades out (gone 10 ticks after its impact). | |
| 90 | 1500 | F2's warp-in point. | |
| 114 | 1900 | F1's warp-out time O_1 (lavender-cyan star). With the default camera F1 reaches the frame's top margin (0.84 NDC) first, so its star fires there at tick 107 (1783 ms) per the edge rule. | s = +86.4 |
| 138 | 2300 | Impact 2. | |
| 142 | 2367 | F1's entity is removed (100 ticks). | |
| 181 | 3017 | Impact 3. | |
| 212 | 3533 | Impact 4. | |
| 280 | 4667 | Impact 5, the last. The ability is no longer "in flight" (Q2 counts it until here). | |
| 340 | 5667 | Strike report in the status line (section 5.4). The ability object is dropped. | |
| about 380 | about 6.3 s | Column 5 dark (+1.6 s after its impact). | |
| about 470 | about 7.8 s | Last smoke gone (+2.9-3.2 s after impact 5). | |

Per fighter (ticks from the click, ms in brackets):

| k | Warp-in W_k | Flare | Release R_k | Impact I_k | Warp-out O_k | Entity removed |
|---|---|---|---|---|---|---|
| 1 | 42 (700) | 60 | 66 (1100) | 90 (1500) | 114 (1900) | 142 |
| 2 | 90 (1500) | 108 | 114 (1900) | 138 (2300) | 162 (2700) | 190 |
| 3 | 133 (2217) | 151 | 157 (2617) | 181 (3017) | 205 (3417) | 233 |
| 4 | 164 (2733) | 182 | 188 (3133) | 212 (3533) | 236 (3933) | 264 |
| 5 | 232 (3867) | 250 | 256 (4267) | 280 (4667) | 304 (5067) | 332 |

At most **two fighters are in their warp window at once** (F1/F2 at 90-114, F2/F3 at 133-162, F3/F4 at 164-205,
F4/F5 at 232-236), as in the GIF. The frame-edge rule can keep a fighter drawn up to `edgeMore + hideLag` ticks past
O_k; with `edgeMore` capped at 12 (7.4) **at most two fighters are drawn inside the frame at once** with the default
camera (with the wip's 18, F2, F3 and F4 are all drawn at tick 182; `rev2/fighters.mjs`). The capture meta counts
drawn fighters per frame (8.3) and `check_meta.mjs` enforces ≤ 2.

### 1.3 What each impact does, in order (tick I_k)

1. The bombs pass steps bomb k for τ = 24: `Bomb.step()` **first moves the pose** (prevPos = B(23), pos = A_k,
   prevQuat/quat likewise) and then returns `{ x: A_k.x, z: A_k.z, frac: 1 }` (today it returns before updating the
   pose, `bomb.js:72-75`). The game sets `bomb.landed = true` and calls `game._detonate(bomb, x, z, 1)`.
2. `fx.impact({ x, z, t0: S + I_k/60, squad })`: column, core, ground and camera layers (they read only
   `{ x, z, t0, seed }`).
3. `army.impact(x, z, t0, yaw)`: damage, kills, hit records (section 4.7, 5.1).
4. Score, stats, combat text (overview only); `this.vfx.explosion(pos, 1)` and `this.vfx.strikeDebris(pos, 1)`
   (kept, `game.js:643-644`, with the fixed scale 1 instead of the removed random one: the hub guards them while its
   layers own those pieces, so they show only in the Q7 fallback, where they are the whole explosion); sound
   `this.sound.explosion(1, { pan })` with the pan from the impact's NDC x as today (`game.js:648-650`; the
   signature is `explosion(scale = 1, opts)`, `audio.js:473`); scorch decal `decals.add(x, z, seed)`.
5. The landed bomb **stays in `game.bombs`** with `landed = true` for this one tick: `_frame` still calls its
   `render(alpha)` (`game.js:739` iterates `game.bombs`), so the frame after tick I_k draws it at lerp(B(23), A_k,
   alpha) (the frame labelled −17 ms, alpha ≈ 0 in the harness: B(23)), and aircraftFx keeps styling it, because it
   styles a bomb only while it is in `game.bombs` or `game._released` (`aircraftFx.wip.js:980`, `aircraftFx.js:835`).
   In tick I_k + 1 the bombs pass removes and disposes it without stepping it (I-5, I-11). The column starts at
   render time t0, which is that frame.

Reaction timeline of the units (render time after the impact): engulfed units vanish at +0 ms; hot flash 0-200 ms;
health bars of hit survivors are hidden 0-400 ms, then fade in with the new value (150 ms fade); damage trail shrinks
at +600-900 ms; when the ball dies at +1300 ms, units killed inside the fire show as a pale ash remnant that is gone
by +4.3 s, while units seen dying at a column's flank keep a wreck for 6-13.5 s (4.5); wounded units back away
(4.4); empty slots refill from beyond the top edge (4.6).

---

## 2. What is removed and what stays

Nothing of the bombing-technique sim stays visible: no profile, no angle, no paths, no arc, no laser, no napalm, no
physics panel, no ballistics wording. Nothing still needs the old code, so it is **deleted, not moved**; the
pre-rework tree is in `backup_before_ability_rework_2026-11-30.zip`. No legacy folder is created.

### 2.1 Removed

| Area | What | Where today |
|---|---|---|
| UI | Toggles Flight paths, Napalm, Squadron ×5 (Sound stays) | `index.html:28-31` |
| UI | Technique panel (four profiles, release-angle slider), physics info panel | `index.html:35-47, 49`; `css/styles.css:70-96, 157-158` |
| UI | Start-screen text about profiles, drag and physics | `index.html:57-67` (rewritten, section 6.3) |
| HUD | `showRelease`, `showImpact`, `el.physics`, `TECHNIQUE_INFO`/`PHYSICS` imports; the **Hits** stat (`stats.hits`, `stats.bombs`: every bomb lands on its reticle by construction, so a hit rate reads as a sim accuracy score) | `hud.js:3-4, 13, 41-63`; `index.html:20-26`; `game.js:173, 671-672` |
| Settings | `technique`, `angleDeg`, `showPaths`, `napalm`, `squadron`, `singleReticle`, `sc2Heading`, `showGarrison` (replaced by `showArmy`; the harness flag `--garrison` stays as an alias of `--army`, 8.3) | `game.js:169-170` |
| Game | `_bindUI` blocks for the toggles, radios and slider; `callStrike`, `_sc2PathRand`, `callSquadron`, random-technique resolution, `SC2_HEADING_*`, `SC2_PATH_DRAWS`, `_strikeSeq` | `game.js:274-296, 572-607, 39-44` |
| Game | Targets and garrison: `BUILDINGS`, `INFANTRY`, `GARRISON_*`, `SQUAD_OFFSETS_FALLBACK`, `TROOPER_*`, `CHAR_*`, `trooperGeometry`, `_spawnTargets`, `_spawnGarrison`, `_buildInfantryMesh`, `_drawInfantry`, `_recordHit`, `_stepGarrison`, `_char`, `_filterBars`, `_blastDamage`, `_columns` | `game.js:34, 46-83, 127-158, 299-503, 661-678` |
| Game | Napalm (`Napalm`, `NAPALM_BURN_SEC`, `_clearNapalm`, the napalm tick step), `stage.addShake` call, `_detonate`'s `Math.random()` scale | `game.js:29, 635-658, 700-722` |
| Entities | `flightPaths.js` (all profiles, solver, `PathMover`), `ballistics.js` (`PHYSICS`, `stepBody`, `flyToGround`, `releaseRange`, `trajectoryPoints`, `flightTime`), `squadron.js`, `squadron.wip.js`, `target.js` | deleted (INTEGRATION, after every importer is gone) |
| Entities | Aircraft path lines, markers, arc, fade, profile-coloured streaks, `setPathsVisible`; bomb laser, streak, arc, `stepBody` integration | `aircraft.js:12, 22, 42-43, 82-102, 122-185, 206-211, 276-289`; `bomb.js:16, 50-54, 83-87, 110-113` |
| Entities | `Napalm` and `NAPALM_BURN_SEC`; the fire layer inside `GroundDecals` (the class stays); the non-sc2 ('blast') branches of `RETICLE_FRAG`; the `BLAST_RADIUS·1.1` default radius of `Reticle`; the `PHYSICS` import | `effects.js:4, 152-221, 110-150, 232-311, 324-343` |
| Assets | One plane clone per technique | `assets.js:6, 70-82` |
| VFX | Napalm drawing in billows and groundFx; `setNapalm` in the hub; event fields `technique`, `napalm`, `burnSec`; the hub's `flyToGround` prediction | section 7.4 |
| VFX | aircraftFx's Level-only draw remaps (`LEVEL_DRAW_K`, `drawK`, `ROLL_K`/`levelRoll`, `CUE`, `LEVEL_LANE`, `laneOf`/`laneAt`, `squash`/`unsquash`), pivot and break-turn code | section 7.4 |
| VFX | Unused copies of the cadence and offsets in `timeline.js:106-108` and `stubs/timeline0.js:62-64` | |
| Tools | `test_accuracy.mjs`, `test_smoothness.mjs`; harness options `--technique`, `--angle`, `--napalm`, `--squadron`; `bench_page.js` `__cost` over 4 techniques × 4 angles | section 8 |
| Stale files | All `*.wip.js`, `*.dev.js`, `*.dbg.js` (published or dropped per 7.1) | |

### 2.2 Stays

| What | Notes |
|---|---|
| Fixed 60 Hz tick, `_frame`, render interpolation (`renderTime = simTime − 1/60 + alpha/60`) | unchanged |
| The whole strike VFX: hub `strikeFx.js`, `billows.js`, `impactCore.js`, `groundFx.js`, `timeline.js`, `textures.js`, `sprites.js`, `common.js`, `aircraftFx.js` (published wip), `cameraFx.js` | changes only as section 7 says |
| Reticles (sc2 style, fade constants `SC2_FADE_*`, `RETICLE_ORDER` 1.5) | now from a pool (I-6) |
| Scorch decals `GroundDecals` | seeded by `hash`, no fire layer |
| Fighter model and bomb model from `assets/` | one fighter clone |
| Audio (`audio.js`: warp-in, flyby, release, whistle, explosion, warp-out) | unchanged; the owner did not choose an audio rework |
| `js/core/vfx.js` | frozen legacy effects (its napalm methods included); still the fallback when the hub cannot load (Q7); comment-only edit at `:517-518` (R2) |
| Camera stage (`scene.js`), ground (`ground.js`), post, sky | unchanged code; `concreteMaterial` stays exported but unused (no program is built unless it is called); comment-only edits in `ground.js` (R1, R2); the rocks are placed by a seeded call from `game.js` (I-8) |
| Keys Q, G, C, F; WASD/arrows/mouse camera | section 6 |
| `vfx-preview.html`, `starcraft-airstrike.html`, `airstrike-fixed.html` | standalone pages outside the game, untouched (Q10) |

---

## 3. The flight and bomb model

### 3.1 Decision: script the flight and the fall; retire `ballistics.js` from the game

Both options were checked against the three requirements:

| Requirement | Keep `ballistics.js` for one profile | Scripted closed form (chosen) |
|---|---|---|
| **Exact tick.** Each impact must land on its cadence tick. | Needs the release solver and tick alignment (`flightPaths.js:167-173`) to make a physical fall end on a whole tick, plus `flyToGround` in the hub to predict it (`strikeFx.js:225`). The crossing lands mid-tick (`frac` < 1), so captures show ages 0-16.7 ms off their label. | The impact tick is an integer by construction (I_k = R_k + 24), `frac` = 1, t0 = S + I_k/60 exactly; a capture at label 0 has age 0.0 ms. |
| **Bomb dead on its reticle.** | Lands within 1e-13 u today, but only through the solver. | `bombAt(lane, 24)` returns A_k exactly; the game passes A_k to `_detonate`. |
| **GIF look** (37.5 u, 180 u/s, 400 ms fall, horizontal 0.75-0.8 × the fighter's speed) | From 37.5 u with gravity 0.08 u/tick² and no ejection the fall takes 506 ms and travels 74-89 u (`survey_sc2ref.md` 1.4). Hitting 400 ms means refitting gravity to about 0.13 u/tick², so the "physics" becomes a fit anyway, and the drag terms add nothing visible. | Fall 400 ms; average horizontal speed 0.78 × the fighter's; the bomb leaves at the fighter's speed (no visual jump, given the constructor's prevPos of 3.4) and reaches the ring centre in the last frames (S1: 8.5 px in the frame labelled −40 ms, which draws τ = 22, and 4.2 px at −17 ms, τ = 23; S2: 11.3 / 5.6 px; 1050 × 658; `rev2/cam.mjs`). |
| Testable in node | `squadron.js` cannot load in node (imports `effects.js`, which touches THREE). | `strikePlan.js` is pure; `test_ability.mjs` replays every tick. |

The fighters are scripted the same way: straight, level, constant speed. The old Level path (100 u, turn-in,
break turn, 1.6× egress speed-up, release 120.8 u before the aim) and every draw-only remap that hid it are gone.

### 3.2 Formulas

Lane frame of strike k: unit heading ĥ_k = cos(h_k)·north(θ) + sin(h_k)·right(θ) (ground plane); s = signed
distance along ĥ_k from A_k; y = height. At yaw 0, ĥ_1 = (0.391, −0.921): the fighters fly from the bottom-left to
the top-right of the screen, away from the camera.

Constants (exported from `js/entities/strikePlan.js`). **The derived constants `RELEASE_LEAD`, `PAST_AIM`,
`BOMB_S0`, `BOMB_Y0`, `BOMB_AH` and `BOMB_G` are computed in `strikePlan.js` from the formulas in the Meaning column,
never typed as decimals**: with the rounded `BOMB_AH` below, s(24) is off by about 1e-5 u and test 8.1 item 3
(≤ 1e-9 u) fails; the game would hide it because it passes A_k to `_detonate`. The decimals are for reading only.

| Name | Value | Meaning |
|---|---|---|
| `TICK_HZ` | 60 | |
| `AIM_OFFSETS` | `[[-35.8, -4.4], [-13.8, 34.6], [13.2, -4.4], [27.2, 33.6], [9.2, -59.4]]` | camera frame at the click |
| `CADENCE_TICKS` | `[0, 48, 91, 122, 190]` | after the first impact |
| `HEADINGS_DEG` | `[23, 42, 39, 41, 27]` | east of screen-north |
| `FIRST_IMPACT_TICKS` | 90 | click to impact 1 |
| `ALTITUDE` | 37.5 | u |
| `SPEED` | 3 | u/tick |
| `FALL_TICKS` | 24 | release to impact |
| `WARP_IN_TICKS` | 48 | warp-in before the impact |
| `WARP_OUT_TICKS` | 24 | warp-out after the impact |
| `LANE_TICKS` | 100 | fighter track length from its warp-in |
| `PYLON` | `[0, -2.2, 1.5]` | u in the fighter frame (x right wing, y up, z nose); moved here from `aircraft.js:26`, which re-exports it |
| `RELEASE_LEAD` | 57.6 | fighter centre before A_k at the release (= 0.8·SPEED·FALL_TICKS: the GIF's fall covers 0.75-0.8 of the fighter's travel) |
| `PAST_AIM` | 14.4 | fighter centre past A_k at the impact (= SPEED·FALL_TICKS − RELEASE_LEAD) |
| `BOMB_S0` | −56.1 | bomb start along the lane (= −57.6 + PYLON z) |
| `BOMB_Y0` | 35.3 | bomb start height (= 37.5 + PYLON y) |
| `BOMB_AH` | 0.0552083 | u/tick², horizontal deceleration = 2·(3·24 + BOMB_S0)/24² |
| `BOMB_G` | 0.1225694 | u/tick² (441 u/s²) = 2·BOMB_Y0/24² |
| `LANE_SIDE` | 0 | u; tuning knob for judged round A8 (fighter lane offset to the left of the aim; the bomb's lateral offset closes linearly over the fall). Default 0. |
| `RETICLE_RADIUS` | 24 | u |
| `AIM_LIMIT` | 470 | u; every aim within ±470 (24 u ring + 6 u margin inside the ±500 ground) |

Fighter k at click time n (ticks; fractional n allowed for drawing):
`F_k(n) = A_k + ĥ_k·(SPEED·(n − I_k) + PAST_AIM) + (0, ALTITUDE, 0)` for W_k ≤ n ≤ W_k + LANE_TICKS.

Bomb k, τ = n − R_k ticks after its release, 0 ≤ τ ≤ 24:

```
s(τ) = BOMB_S0 + SPEED·τ − ½·BOMB_AH·τ²        (−56.1 → 0; speed 3 → 1.675 u/tick)
y(τ) = BOMB_Y0·(1 − (τ/24)²)                     (35.3 → 0; vertical speed 0 → 2.94 u/tick)
B_k(τ) = A_k + ĥ_k·s(τ) + left(ĥ_k)·LANE_SIDE·(1 − τ/24) + (0, y(τ), 0),   left(ĥ) = (ĥ.z, −ĥ.x)
```

B_k(0) equals the fighter's pylon at the release (to 1e-9 u); B_k(24) equals A_k exactly.

### 3.3 Module `js/entities/strikePlan.js` (ABILITY; pure, no THREE, no imports)

```
export function laneFrame(yaw)                 -> { right, toward, north }           (ground vectors {x, z})
export function clampCenter(center, yaw)       -> { x, z }   shifts P by the smallest amount that puts every
                                                              aim inside ±AIM_LIMIT; identity when it fits
export function planStrike(center, yaw)        -> Plan (below); calls clampCenter itself
export function fighterAt(lane, n, out)        -> out {x, y, z}  (n = ticks since the click, may be fractional)
export function bombAt(lane, tau, out)         -> out {x, y, z}  (tau = ticks since the release, 0..FALL_TICKS)
export function lanePath(lane)                 -> path for aircraftFx and Aircraft (below)
export class LaneMover                         -> the PathMover API as aircraft.js and aircraftFx use it:
                                                  constructor(points, speed, releaseIndex),
                                                  step() (true on the tick the release vertex is reached),
                                                  position(out, ahead = 0) (the point `ahead` u further along
                                                  the polyline, clamped at its end), speed (constant SPEED = 3:
                                                  no egress acceleration), points, releaseIndex, segLen, done
```

`aircraft.js` keeps reading `ahead` and `speed`: `_attitude` calls `m.position(_b, v * NOSE_LEAD)` and reads
`m.speed` (`aircraft.js:217-233`), and `render()` scales the flames by `mover.speed / path.speed` (`:266`), which is
now always 1.

Plan (field names kept from today's squadron so capture meta stays readable):

```
{ center: {x, z}, yaw, count: 5,
  impactTicks: [90, 138, 181, 212, 280],
  plan: [ { index, aim: {x, y: 0, z}, dir: {x, z} (= ĥ_k), headingDeg, azimuth (= atan2(dir.z, dir.x), rad),
            spawnTick: W_k, releaseTick: R_k, impactTick: I_k, warpOutTick: O_k } ×5 ] }
```

`lanePath(lane)`: `{ points: [F(W_k), F(R_k), F(W_k + LANE_TICKS)], speed: SPEED, releaseIndex: 1,
releaseTick: 24, releaseVelocity: {x: 3ĥ.x, y: 0, z: 3ĥ.z}, keyPoints: [] }`. Both segments are whole ticks long
(72 u and 228 u), so `LaneMover` reaches the release vertex exactly on its 24th step and is `done` after 100.

### 3.4 Tick contract (the game and every test follow it)

- The ability is created at the click (between ticks). In each tick its `step()` runs first and increments its tick
  counter n. **Fighter k is created in tick W_k + 1** (so its spawn pose, j = 0, is at time S + W_k/60, exactly
  like today's "a spawn delay of d ticks spawns in tick d + 1", `squadron.js:117-124`). `fx.spawn({ aircraft,
  t0: simTime })` is called at creation (simTime = start of tick W_k + 1 = S + W_k/60).
- The fighter's j-th `step()` (j = 1 in its creation tick) puts it at F_k(W_k + j). On j = 24 (tick R_k)
  `LaneMover.step()` returns true and the fighter calls `game.releaseBomb(this)`; the hub gets
  `fx.release({ aircraft, bomb, t0: S + R_k/60, impact: { x: A_k.x, z: A_k.z, t0: S + I_k/60 } })`.
- The bomb is created in tick R_k with pos = B(0) and **prevPos = B(0) − SPEED·ĥ_k** (the pylon one tick earlier;
  prevQuat = the fighter's prevQuat). In the frame after tick R_k the fighter is drawn at lerp(F(R−1), F(R), alpha),
  so the bomb then sits exactly on the drawn pylon; with prevPos = pos (as `bomb.js:43-44` does today) it would sit
  3(1 − alpha) u ahead of it, a full 3 u in the harness where alpha ≈ 0.
- The bomb joins after the bombs phase, steps first in tick R_k + 1 (τ = 1), and on τ = 24 (tick I_k) moves its pose
  to prevPos = B(23), pos = A_k and returns the impact with `frac` = 1, so t0 = S + (I_k − 1)/60 + 1/60 = S + I_k/60.
  It stays in `game.bombs` (`landed = true`) and is drawn for one more frame, then disposed in tick I_k + 1 (1.3).
- `aircraft.impactTick` = 48 (ticks from its spawn to its impact) and `path.releaseTick` = 24, so aircraftFx's
  `fall = impactTick − releaseTick` = 24 and its `tImp` = S + I_k/60 without any change to that code.
- The fighter entity is removed when its mover is done (its 100th step, tick W_k + 100); aircraftFx has stopped
  drawing it by then (its window ends by j = O_k − W_k + edgeMore + hideLag = 72 + 12 + 5 = 89).
- Attitude: nose along ĥ_k, zero bank; the existing release jolt spring in `aircraft.js` stays (deterministic,
  per tick). The drawn bomb starts with the fighter's attitude and swings to its velocity (`bomb.js` NOSE_RATE and
  wobble stay); there is no drawn pylon offset any more because the sim starts at the pylon.

---

## 4. The enemy army

### 4.1 Decision: the readability proposal, with one beat from the drama proposal

Base: `army_readability.md` (four types, dark gunmetal with a teal team colour, a static formation tied to the aim
pattern, pure `armyRules.js`), with three owner-driven changes: **health bars on every unit by default** (the owner
chose "an enemy army that has health bars"; Q3), **a separate tank turret** (its 5.3 option, now needed because a
tank dies in the default strike; 11 HIGH / 6 LOW draw calls, 4.8) and **pale ash instead of black wrecks for units
killed inside the fire** (4.5). Its falloff band (full damage to a footprint edge of 20 u, zero at 26 u) is kept:
every light unit whose centre is inside the 24 u ring dies, a unit just outside is wounded and shows a partial bar,
so the bars draw the ring's edge.

Taken from `army_drama.md`: **the hunted heavy.** A third tank (H3) stands behind the right edge of S1's column at
24.0 u from S1: S1 leaves it at 45 % with a yellow bar, it reverses up and to the right away from S1 for 9.1 u, and
S3 kills it 1.5 s later at 26.2 u, **beside the left-rear edge of S3's column and outside its 22.5 u engulf radius**,
so its death pose and the turret flying off are seen (the first layout had it engulfed at 18.6 u, which read like
any trooper). One beat that shows the strike pattern cannot be escaped. Also taken: the precision invariant as a test
(every kill's footprint edge lies inside the falloff band of the bomb that killed it).

**The precision moment stays clear.** No unit stands on or in front of an aim: at each bomb's impact tick every
living unit's footprint rectangle is ≥ 6 u from that aim, and no unit body or health bar lies on the camera's line
of sight to the falling bomb during its last 100 ms (4.3 rules 5-6). The first layout failed this at all five aims
(D1's pad ended on the S1 aim, D2's pad covered the S5 aim, squads Q2-Q4 stood in front of or on S2-S4), so the dark
bomb was drawn over dark gunmetal; the revised slots keep every kill and every engulfed/visible state.

Not taken: drama's 60-unit marching wave (it crowds the camera-near zones and costs more), the non-lethal rim with
knock-downs, the thrown shield plate, the kill-hide of every victim. Changed from readability: **no idle milling in
the sim** (milling made the harness story depend on the click time; a drawing-only idle sway is allowed) and the
S5 slots use the live S5 offset (section 7.1).

### 4.2 Unit types (`armyRules.js` `TYPES`)

| | Trooper | Rocket Truck | Heavy Tank | Fuel Dump |
|---|---|---|---|---|
| Role | light infantry, squads of 3 | light vehicle | heavy vehicle | structure |
| Bounding box (u) | 7.3 × 11.8 × 4.9 | 17 × 10.3 × 7.9 | 28.6 × 9.9 × 14.6 | 22 × 15 × 22 (mast 20.3) |
| Hit radius r | 2.5 | 5 | 9 | 11 |
| Height h (near-zone rule) | 11 | 8.5 | 10 | 15 |
| HP | 80 | 140 | 320 | 360 |
| Structure (+225) | no | no | no | yes |
| One-bomb kill radius (centre) | 25.8 u | 26.2 u | none (145 HP left) | 31.6 u |
| Hurt radius (centre) | 28.5 u | 31.0 u | 35.0 u | 37.0 u |
| Engulf radius 18 + r/2 | 19.25 | 20.5 | 22.5 | 23.5 |
| Score | 10 | 25 | 60 | 40 |
| Combat-text label | TROOPER | ROCKET TRUCK | HEAVY TANK | FUEL DUMP |
| Retreat when wounded | 7 u/s for 1.5 s | 9 u/s for 1.5 s | 6 u/s for 2.5 s, reversing | none |
| March (refill) | 20 u/s | 30 u/s | 14 u/s | rebuilt in place |
| Bar w × h at height (u) | 7 × 1.1 at 14 | 10 × 1.3 at 12.5 | 16 × 1.6 at 13.5 | 20 × 1.8 at 18.5 |
| Killed inside the fire (engulfed or vaporised) | ash remnant shown +1.3…+3.3 s, sinks +3.3…+4.3 s after its impact | same | same | same; the dump rises again in place 18 s after its death |
| Killed at a flank (seen dying): wreck life + sink (s) | 6 + 1.0 | 9 + 1.5 | 12 + 1.5 | (dumps always die inside the fire in the default strike; otherwise 15 + 2.0, then rebuilt) |

Geometry recipes: `army_readability.md` 3.3, built as written (procedural, Three.js r128, merged per type into one
`BufferGeometry` with vertex colours), except that the tank's turret group (turret box, barrel, muzzle brake) is its
own geometry and InstancedMesh (`army_readability.md` 5.3), placed per frame on its hull. Palette: `army_readability.md` 3.2 (HULL, TOP, DARK, WHEEL, TEAM teal
(0.06, 0.46, 0.48), GLOW). One `MeshLambertMaterial({ vertexColors: true })` for all four meshes. Originality check:
`army_readability.md` 12 (no look-alikes; plain military names).

### 4.3 Default formation (`armyRules.js` `SLOTS`)

Laid out once at init around W = (0, 0) at yaw 0, in the camera frame, relative to `AIM_OFFSETS` (imported from
`strikePlan.js`, so one constant moves both). Squads are wedges facing screen-down-left, h = (−0.5, 0.866),
s = (−0.866, −0.5): member a at c + 2.5h, b at c − 2.5h + 4s, c at c − 2.5h − 4s. Vehicles face h; dumps are
axis-aligned. No jitter.

| Slot | Type | Anchor + offset | Position at W = (0, 0) | Fate in the default strike (click at W, yaw 0) |
|---|---|---|---|---|
| D1 | Fuel Dump | S1 + (−12, −18) | (−47.8, −22.4) | S1, 21.6 u: engulfed, destroyed (pad 7.1 u behind-left of the aim) |
| D2 | Fuel Dump | S5 + (12, −18) | (21.2, −77.4) | S5, 21.6 u: engulfed, destroyed (pad 7.1 u behind-right of the aim) |
| H1 | Heavy Tank | S1 + (−28.5, 1) | (−64.3, −3.4) | S1, 28.5 u: 145/320 (45 %), reverses left 15 u, survives |
| H2 | Heavy Tank | S4 + (29.5, −1) | (56.7, 32.6) | S4, 29.5 u: 160/320 (50 %), reverses right, survives |
| **H3** | Heavy Tank | S1 + (20.8, −12) | (−15.0, −16.4) | S1, 24.0 u (outside S1's 22.5 u engulf radius, behind the column's right edge): 145/320; reverses 9.1 u up-right; **S3 kills it at 26.2 u** (rx −20.3, rz −16.5: beside the left-rear edge of S3's column, outside the engulf radius; death pose and turret arc seen) |
| R1 | Rocket Truck | S2 + (−14, −4) | (−27.8, 30.6) | S2, 14.6 u: engulfed |
| R2 | Rocket Truck | S3 + (13, −10) | (26.2, −14.4) | S3, 16.4 u: engulfed |
| R3 | Rocket Truck | S5 + (28, 3) | (37.2, −56.4) | S5, 28.2 u: 57/140 (41 %), survives |
| Q1 | Trooper squad | S1 + (23, 10) | centre (−12.8, 5.6) | S1: Q1a (24.9 u) and Q1b (21.6 u) fall visibly on the ball's right flank; Q1c (29.4 u) untouched, S3 kills it (23.4 u, visible) |
| Q2 | Trooper squad | S2 + (8, −10) | centre (−5.8, 24.6) | S2 (10.3, 15.3, 16.3 u): engulfed, behind-right of the aim |
| Q3 | Trooper squad | S3 + (−2, −13) | centre (11.2, −17.4) | S3 (11.3, 17.7, 13.4 u): engulfed, behind the aim |
| Q4 | Trooper squad | S4 + (12, −3) | centre (39.2, 30.6) | S4 (10.8, 12.1, 17.0 u): engulfed, right of the aim |
| Q5 | Trooper squad | S2 + (−36, 4) | centre (−49.8, 38.6) | untouched (36 u from S2): nothing outside the rings is hit |
| Q6 | Trooper squad | S5 + (−23, −1) | centre (−13.8, −60.4) | S5: Q6a, Q6b fall visibly on the left flank, Q6c engulfed |

26 units: 18 troopers, 3 trucks, 3 tanks, 2 dumps. Smallest footprint gap 1.4 u (inside squad Q4). Checked with
`rev2/layout.mjs` (tick-by-tick retreats with the stop rules of 4.4, game tick order I-11, all rules below):
**all pass**; smallest aim clearance 6.5 u (Q2a at S2); the sightline rule still passes with the boxes grown by 6 u.

Layout rules (checked by the validator, 8.2 item 3):

1. Footprint gaps ≥ 1 u (hit discs).
2. Kills per bomb [3, 4, 6, 3, 4]; survivors exactly {H1, H2, R3, Q5a, Q5b, Q5c}; every kill's footprint edge
   < 26 u from the aim that killed it.
3. No unit (hit or not) alive in a bomb's camera-near zone (5.2) at that bomb's impact.
4. H3: 22.5 < d ≤ 29 from S1 at S1's impact (hit in full, not engulfed); killed by S3 after moving ≥ 8 u, standing
   23-29 u from the S3 aim with rz ≤ 0.5 and |rx| ≥ 20 (camera frame of S3) at S3's impact.
5. **Aim clearance:** at impact k, every living unit's footprint rectangle (its bounding box length × width of 4.2
   at its heading; dumps axis-aligned) is ≥ 6 u from A_k (≈ 20-24 px at 1050 × 658, more than the bomb's
   half-span), so the ground behind the falling bomb on screen is bare.
6. **Bomb sightline:** with the harness `sc2` camera (eye at W + (−1.8, 281.9, 182.7) in the camera frame, 8.3), the
   segment from the eye to B_k(τ) for τ = 18…24 in steps of 0.25 (the last 100 ms) passes no closer than 3 u to any
   living unit's bounding box or to its health bar (w × h at its bar height, 0.5 u deep).

The story (`rev2/layout.mjs`, live S5):

| Bomb | ms after impact 1 | Kills | Survivors' state after it |
|---|---|---|---|
| S1 | 0 | **3**: D1 (engulfed), Q1a, Q1b (visible corpses) | H1 45 %, H3 45 % (bars back at +400 ms) |
| S2 | +800 | **4**: R1, Q2 ×3 (engulfed) | |
| S3 | +1517 | **6**: H3 (visible, at S3's left-rear edge after backing 9.1 u), R2, Q3 ×3 (engulfed), Q1c (visible) | |
| S4 | +2033 | **3**: Q4 ×3 (engulfed) | H2 50 % |
| S5 | +3167 | **4**: D2, Q6c (engulfed), Q6a, Q6b (visible) | R3 41 % |

20 kills; at the end H1, H2 (yellow bars), R3 (yellow bar) and the untouched squad Q5 (green bars) remain, close to
the GIF's ending (two heavies survive). Score 440 (section 5.3). No survivor stands in any bomb's camera-near zone at
that bomb's impact; no unhit unit stands in one either.

### 4.4 Behaviour (sim, in `army.step()`, one tick at a time)

| State | Rule |
|---|---|
| Idle | stands at its post facing its slot heading. Drawing-only idle sway allowed (trooper ±1°, a closed form of render time and `hash(slot)`); positions never change. |
| Wounded (alive, hp < maxHp after a hit) | backs away from the impact along (unit − impact)/d at its retreat speed for its retreat time (4.2); tanks keep facing their old heading. Its post becomes where it stopped. |
| Retreat stop rules | stops early at the map edge (±485 u), when the next step would bring its footprint within 1 u of another living unit's footprint, or when the next step would **enter** the camera-near zone (5.2) of a reticle whose bomb has not landed, taken in the camera frame of that reticle's own ability yaw (two abilities cast at different yaws each use theirs); a unit already inside one is not stopped. |
| Dead | ash remnant if killed inside the fire, wreck if killed at a flank (4.5); its slot empties when the remnant or wreck has sunk (4.6). |
| Reinforcing | marches straight from its staging point to its post (4.6). |
| Nobody flees a reticle before its bomb lands (GIF: no unit moves before f014). No return fire. | |

### 4.5 Reactions, deaths, wrecks (drawing only; closed forms of `ms = (renderTime − hit.t0)·1000`)

Constants move from `game.js:96-102` into `army.js` unchanged: `BALL_HIDE_MS` 1300, `TILT_DEG` 30 with `TILT_TRACK`,
`HOT_R` 30 / `HOT_RGB`, `LIT_R` [18, 40] / `LIT_RGB` / `LIT_TRACK`, `SCORCH_K` 0.55 / `SCORCH_MS` 250, visual
falloff f = 1 − d/50.

| Case | Rule |
|---|---|
| Engulfed | any unit, alive or dead, whose centre is within 18 + r/2 of an impact younger than 1300 ms is not drawn |
| Vaporised | a unit killed by an impact while in that impact's camera-near zone is hidden until +1300 ms, then shown as its ash remnant |
| Hot flash, fire light, scorch | as today (`game.js:85-102, 398-443`); tilt per type 30° / 12° / 5° / 0° |
| Tank recoil (survivor) | hop 0.8 u and slide 1.5 u away over 200 ms, then the sim retreat; the turret keeps its gun on the impact point while the hull reverses |
| Death poses (ease in 260 ms, final at 420 ms) | trooper falls 90° sideways on screen, slides 4 u, lift 1.5; truck hops 4 u, rolls 105°, slides 6 u; tank yaw-twists 25°, tilts 7°, sinks 1 u at the front, and **its turret is blown off**: a closed-form arc over 600 ms, 6 u up, landing 8 u to the side away from the killing impact, rolled 60°; it lies there as part of the wreck and sinks with it; dump collapses (y-scale 1 → 0.28, tilt 6°) |
| Sideways fall | `fall = normalize(sign(dot(dir, right))·right + 0.4·dir)`, `right` from the yaw stored with the impact |
| Killed inside the fire (engulfed or vaporised): **ash remnant** | shown from +1300 ms in its final death pose, coloured as **pale ash**: colour × (0.6, 0.5, 0.45), the teal greyed to the same ash, no embers; held to +3.3 s, then sinks by 0.6 h + lift over 1.0 s (gone at +4.3 s), and the instance is free. The GIF leaves no wreck in the fire, only cleared ground (`survey_sc2ref.md`:259-260). |
| Killed at a flank (seen dying): **wreck** | charring colour × (0.6, 0.5, 0.45) over 300 ms (lighter than the first draft's near-black (0.46, 0.22, 0.15)), plus embers 0.12 × (2, 0.8, 0) × (0.6 + 0.4 sin(ms·0.013 + idx)) fading over 2.5 s; the teal goes to ash; after its wreck life (4.2) it sinks by 0.6 h + lift over the sink time, then the instance is free |

Details: `army_readability.md` 5.1-5.2 and 5.4; the separate turret is its 5.3, **built** (4.8). In the default
strike the flank wrecks are Q1a, Q1b (S1), H3, Q1c (S3) and Q6a, Q6b (S5); the other 14 victims leave only ash, so
the aftermath is cleared ground with a few wrecks at the rings' edges, not a dark debris field.

### 4.6 Refill and structures (the player always has targets)

As `army_readability.md` 7.3-7.4: a slot is empty when its ash remnant or wreck has sunk; 1.0 s later, and only while
no reticle is live, it is scheduled; slots scheduled in the same tick form a wave and start 0.3 s apart in slot order
(the order of the 4.3 table, squad members a, b, c); staging point
`W + (0.6·slot.x + 12·(hash(slot, wave) − 0.5), −175 − 15·hash(slot, wave + 1))` in the camera frame of W (beyond
the top edge of the default view, whose ground line is at z ≈ −125); march at the type's speed; troopers bob 0.3 u
(drawing only). A dump rises again in place 18 s after its death, over 2.5 s. Capacity = 26 instances (+ 3 turrets);
a slot reuses its own instance.

Timing in the default strike (`rev2/refill.mjs`, every hash value): the first wave (R1 and squad Q2, empty at
+5.1 s) is scheduled at +6.1 s; **rocket truck R1 enters the frame at 7.5-8.0 s after impact 1**, R2 at 8.2-8.7 s,
the first troopers (Q2a) at 8.7-9.5 s, and Q1a/Q1b (flank wrecks) at 10.3-11.4 s. At 12 s more than a dozen
reinforcements are walking in. The first refill is in frame 4.3 s after impact 5, so no judged GIF-range frame
(≤ +3720 ms) shows one.

### 4.7 Module interface

`js/entities/armyRules.js` (ARMY; pure; imports `hash` from `../vfx/common.js` and `AIM_OFFSETS` from
`./strikePlan.js`):

```
export const TYPES, SLOTS, R_FULL = 20, R_ZERO = 26, DAMAGE = 175, VS_STRUCTURE = 225, HIDE_MS = 1300
export function damageAt(type, d)            -> k(max(0, d − r))·(175 + structure·225)
export function engulfRadius(type)           -> 18 + r/2
export function inNearZone(type, rx, rz)     -> rz > 0.5 && |rx| < 18 + r && rz < 21 + r + 0.675·h
                                                 ((rx, rz) already in the camera frame of the aim's own yaw)
export function formation(W, yaw, offsets = AIM_OFFSETS) -> Unit[]  { slot, type, x, z, heading, hp, maxHp, alive }
export function applyImpact(units, x, z, yaw) -> { kills: Unit[], hits: Unit[] }   (mutates hp/alive, sets retreat;
                                                 each kill records how: 'engulfed' | 'vaporised' | 'flank')
export function stepUnits(units, liveAims)   -> void   (one tick of retreats with the stop rules;
                                                 liveAims = [{ x, z, yaw }], each with its own ability's yaw)
export function refillSchedule(...)          -> the wave rules of 4.6 (pure)
```

`js/entities/army.js` (ARMY; THREE): `class Army` with `constructor(game)` (built inside `withRandom`),
`units`, `bars` (has `.mesh`; `game.healthBars = army.bars` keeps the harness ready check), `enabled`,
`setVisible(on)`, `step(liveAims)`, `impact(x, z, t0, yaw) -> { kills, hits, score }` (score without the multi-kill
bonus), `draw(renderTime, camera)`, `rockAvoid() -> [{x, z, r}]`, `alive()`. It never calls the hub and creates no
GPU resource after its constructor.

### 4.8 Cost

4 unit InstancedMeshes + 1 turret InstancedMesh (3 instances), all shadow-casting, + 1 bar InstancedMesh: **11 draw
calls on HIGH, 6 on LOW** (today's targets: 19 / 3). The bar mesh is **always drawn while the army is visible**:
a hidden bar (mode `'damaged'` on an unhurt unit, mode `'off'`, a dead unit) is a zero-scaled instance, never a hidden
mesh, so the count is exactly 11 / 6 in every bar mode. `frustumCulled = false`. About 21 k vertices per pass. One
Lambert program (exists today) and one bar `ShaderMaterial`, compiled in `_warmUpShaders`. CPU: one pass over 26
units and the impacts younger than 2 s.

---

## 5. Damage, kills, score, HUD

### 5.1 Damage

Per impact at A, for every living unit (sim position at the impact tick), d = centre distance, d_e = max(0, d − r):

```
k = 1                    if d_e ≤ 20
    (26 − d_e)/6         if 20 < d_e < 26
    0                    otherwise
damage = k·(175 + (structure ? 225 : 0))      applied once, at the impact tick; hp is a float, shown floored
```

175 / +225 is the co-op data; 20 u is the chosen radius (data 15-19.5 u, GIF kills at 6-16 u). It replaces
`PHYSICS.BLAST_RADIUS` 50 / `MAX_DAMAGE` 75 (`ballistics.js:19-20`, `game.js:661-678`). Hits from several
abilities add up. Bombs of the same tick detonate in list order, so hit order is deterministic. In each tick the
impacts are applied before that tick's retreat step (I-11), and the validator does the same.

### 5.2 Camera-near zone

A unit at ground offset (rx, rz) from an impact, in the camera frame of the yaw at that impact, is in front of the
ball on screen when `rz > 0.5 && |rx| < 18 + r && rz < 21 + r + 0.675·h` (depth limits: trooper 30.9, truck 32.0,
tank 36.8, dump 42.1 u). Used by the vaporise rule, the retreat stop rule and the layout validator.

### 5.3 Score and stats

- Kill: trooper 10, truck 25, tank 60, dump 40. Multi-kill: +5 × kills when one bomb kills 2 or more
  (today's rule, `game.js:673-676`). The default strike scores 440 (15 troopers 150, 2 trucks 50, 1 tank 60,
  2 dumps 80, multi-kill 100).
- Stats: **Score**, **Strikes** (abilities cast, 1 per click; today `game.js:579` counts fighters), **Kills**,
  **Enemies** (living units, refills included). No hit rate: every bomb lands on its reticle by construction, so a
  "Hits" percentage would read as the old sim's accuracy score.
- Combat text only outside the default view (overview, key C): `+10 TROOPER`, `+25 ROCKET TRUCK`, `+60 HEAVY TANK`,
  `+40 FUEL DUMP`, `MULTI-KILL ×3 +15`. Setting `combatText: 'overview'` replaces `'sc2'`.
- No screen flash in the default view (`FLASH_MAX` 0.08 in the overview only, as today).

### 5.4 HUD and DOM (no technique panel)

| Element | Content |
|---|---|
| Stats panel (`index.html:20-26`) | Score, Strikes, Kills, Enemies |
| Toggles | Sound only |
| Status line | key messages (section 6), the refusal at the in-flight cap (Q2), and the **strike report** 60 ticks after an ability's last impact: `Strike 3: 20 kills, +440` |
| Hint line | `Left-click the ground to call a strike` |
| Crosshair ping | `hud.crosshair` at the click, as today |
| Start screen | section 6.3 |

`hud.js` keeps `setStats(score, stats)`, `setStatus`, `flash`, `crosshair`, `combatText`, `frame`; it imports
neither `flightPaths.js` nor `ballistics.js`.

### 5.5 Sound

Unchanged module. Calls: `sound.whistle(FALL_TICKS/60)` (0.4 s) and `sound.release` at the release,
`sound.explosion(1, { pan })` at the impact (signature `explosion(scale = 1, opts)`, `audio.js:473`; passing the pan
as the first argument would clamp it into the scale and leave the sound unpanned); aircraftFx keeps `warpIn`,
`flyby`, `warpOut`.

---

## 6. Camera and controls

### 6.1 Camera

- The default view is the GIF's: pitch 56°, yaw 0, 340 u from the look-at point, vertical FOV 27°, target (0, 0)
  (`cameraFx.js` `SC2_VIEW`, set as the C-key default at layer creation).
- **The camera never moves by itself:** `SHAKE_U = 0` in `cameraFx.js` (GIF: 0 px shift in 109 frame pairs; Q4).
  `game._detonate` no longer calls `stage.addShake` (it shook up to 11 u in legacy mode).
- The strike pattern is oriented by the camera yaw at the click (`stage._theta`), as today: after an orbit the
  five aims keep their on-screen arrangement.

### 6.2 Controls

| Input | Action |
|---|---|
| Left-click on the ground (within ±500 u) | cast the ability at the hit point (centre clamped, 3.3). There is no cooldown. The only refusal is the in-flight cap: while `settings.maxAbilities` (**6**) abilities are in flight (click to last impact, 4.67 s each) a click does nothing but set the status `6 strikes already inbound` (a fact, not an instruction to wait). Reaching it takes more than six clicks within 4.67 s, i.e. clicking faster than about once per 0.8 s (Q2). |
| Right-drag / wheel / WASD, arrows, middle-drag | orbit / zoom / pan, as today |
| C | default view ↔ overview. Status `View: default` or `View: overview (C: back to the default view)` (today's text names "SC2", `game.js:266`) |
| H (new) | health bars `'always'` (default) → `'damaged'` → `'off'`; status `Health bars: all units / damaged units / off` |
| Q, G, F | quality HIGH/LOW, ground theme, stats overlay: unchanged |

### 6.3 Start screen (user-facing text; no StarCraft names)

Title **Precision Strike** (page `<title>` the same; Q9). Body: "Left-click the ground to call a strike. Five
reticles mark the targets, five fighters arrive one after another, and every bomb lands dead on its reticle." Then
the control list of 6.2 and the Start button. No mention of profiles, drag, gravity or ballistics.

---

## 7. VFX carry-over

### 7.1 Decision per stale file

| File | Decision | Owner |
|---|---|---|
| `js/entities/squadron.wip.js` (S5 → (10.1, −47.3)) | **Drop; delete.** With the harness camera the live S5 offset (9.2, −59.4) projects to (282.9, 84.5) GIF px, 1.1 px from the GIF's S5 impact point (282, 85) in `measure.mjs` `STRIKES[95]`; the wip offset projects 17.2 px away (`merged/proj.mjs`; S1-S4 are within 0.5-1.5 px). The round-5 finding A5 is answered by this measurement and re-checked on the S5 sheet (10.2 T6). | INTEGRATION (deletes) |
| `js/vfx/aircraftFx.wip.js` (round 6) | **Publish as is** first (judged improvement: bomb cross, warm fighter, depth-tested order, cyan warp-out, warm flare), then strip the Level remaps (7.4). | AIRCRAFT |
| `js/vfx/billows.wip.js` + `js/vfx/timeline.wip.js` | **One joint tuning pass with impactCore.dev and textures.dev**, then publish together (targets 7.3, shape and darkness included). These files add darkness (`survey_vfx.md`:224-240: near-black `SMOKE_RING`, an opaque crust that darkens as it cools, spokes (0.08, 0.05, 0.03), a darker collar); they are the first knobs if a dark row of 7.3 fails. | EXPLOSION |
| `js/vfx/impactCore.dev.js` (r7) | Publish after the joint check (7.3); copy into `impactCore.js`; delete `impactCore.wip.js` (identical to live) and the dev file. | EXPLOSION |
| `js/vfx/textures.dev.js` (round 7) | Remove the dev export `_setFire()` (`:944`), then publish with the column wips. | EXPLOSION |
| `js/vfx/billows.dbg.js` | Obsolete snapshot: delete. | EXPLOSION |
| Identical wips: `game.wip.js`, `ground.wip.js`, `post.wip.js`, `scene.wip.js`, `sprites.wip.js` | delete | INTEGRATION |
| Identical wips: `effects.wip.js` | delete | ABILITY |
| Identical wips: `cameraFx.wip.js` | delete | AIRCRAFT |
| Identical wips: `groundFx.wip.js`, `textures.wip.js` | delete | EXPLOSION |

After workflow B no `*.wip.js`, `*.dev.js` or `*.dbg.js` file remains, and `capture.mjs` warns about all three
patterns (today it checks only `*.wip.js`, `capture.mjs:82-106`). Judged fix rounds in phase 3 may create wips
again and must publish or delete them before the round ends.

### 7.2 Round-5 findings not in the live game (`survey_vfx.md` 4)

| Finding | Status | Decision |
|---|---|---|
| All 28 "W" findings (I0-I6, C0-C9, S3, S4, S7, A0-A8) | fixed only in the wip/dev files | land with 7.1; judged again in phase 3 |
| A2 (F1 ~50 px low at its impact), A8 (lanes 13-15 u east) | were draw-only Level questions | answered by the true 37.5 u lane; A8 re-measured on the aircraft sheet; `LANE_SIDE` (3.2) is the knob if the judges confirm an offset |
| C10 dead smoke warm brown (low) | not addressed | EXPLOSION: **hue only**: dead smoke R − B ≤ 8 at +2000 ms at unchanged luminance (the `smoke` row of 7.3 must not drop: no darker smoke) |
| S5 widest ball part on the ground (medium) | not addressed; conflicts with C7 | **Rejected:** column first; the ball stays as C7 made it (rounder, higher). The judges check the column reads taller, not squatter. |
| I7 debris adds no violence, I8 embers barely read (low) | not addressed | EXPLOSION, optional, after 7.3 passes |
| A9 arrival burst ~150 ms late (low) | not addressed | AIRCRAFT, re-judged after the new warp timing (the burst now fires at the frame edge of a straight lane) |
| S9 napalm weak | moot | napalm removed |

### 7.3 Joint tuning targets (EXPLOSION, phase 1)

Measured with `measure.mjs --ref 16` on S1 (`--anchor 1 --squadron 0 --garrison 0 --times
-280,0,120,200,360,480,720,1280,1760,2000,2880,3700` in phase 1; after the landing the same times with `--strike 1
--army 0 --solo 1`, so that S2's column, which rises 44 px right of and 70 px below S1 inside measure.mjs's window
(`measure.mjs:43`), does not join S1's component), against the numbers in `survey_vfx.md` 3.2 and the survey
captures `rework/cap/live_measure.json` and `all_measure.json` (scratchpad):

| Metric (GIF px) | +ms | GIF | live | all wips | Target |
|---|---|---|---|---|---|
| **top** (column height) | 200 | 149 | 101 | 145 | **≥ 130** |
| **baseW** (widest run within ±10 rows of the impact) | 0 | 65 | 131 | 116 | **≤ 80** |
| **baseW** | 200 | 45 | 110 | 77 | **≤ 60** |
| **top / baseW** | 120 | 2.38 (124 / 52) | – | – | **≥ 1.9** (SPEC 4 item 5, now measured) |
| **orange px** | 0 | 3289 | 8529 | 7703 | **≤ 4500** |
| **orange px** | 200 | 4195 | 6882 | 6010 | **≤ 5000** |
| white px | 360 | 1241 | 938 | 1637 | 1000-1500 |
| white px | 480 | 343 | 231 | 652 | 250-450 |
| white px | 720 | 1 | 2 | 97 | ≤ 20 |
| orange px | 1280 | 444 | 8 | 1579 | 250-700 |
| lit ring 45-60 px, dR | 0 | 46 | 87 | 85 | 30-60 |
| lit ring 45-60 px, dRGB | 200 | (42, 20, −10) | (61, 46, −1) | (73, 41, −3) | each channel within ±15 of the GIF |
| lit ring 45-60 px, dRGB | 480 | (−3, −9, −22) | (5, 10, −18) | (14, 11, −12) | each channel within ±15 |
| cap luminance SD (h 60-80) | 360 | 14.4 | 17.7 | 25.8 | 11-19 |
| cap luminance SD | 720 | 34.4 | 19.4 | 27.3 | ≥ 27 |
| ball fine grain (std) | 480 / 720 | 11.2 / 13.9 | 6.2 / 8.2 | 10.4 / 13.2 | ≥ 9 / ≥ 11 |
| **darkFrac** (component px darker than luminance 80) | every frame +0…+1200 | 0.002-0.019 | ≤ 0.006 | ≤ 0.006 | **≤ 0.10** (SPEC 3.7) |
| **core** (soot: luminance ratio, disc r 8 px at the impact) | 3700 | 0.53 | – | – | **0.76-0.90** (at most half the GIF's darkness, still visible) |
| **smoke** (dead smoke: luminance ratio, x ±20, y −110…−60 px) | 1760 | 0.52 | – | – | **0.76-0.92** |
| **smoke** | 2880 | 0.99 | – | – | **≥ 0.97** (gone) |

The shape rows are the owner's main ask in numbers: today the base is about twice the GIF's width and the +200 column
a third too short (a ball, not a column); every other row can be met while the shape stays wrong, so the shape rows
gate the pass. The dark rows keep the joint pass from moving toward the GIF's heavy black: `core`, `smoke` and
`darkFrac` are new `measure.mjs` outputs (INTEGRATION item 1, phase 1; definitions in 8.6); the GIF values are from
`rev2/dark.mjs` (baseline f013), "–" means the survey captures stop at +1280. "At most half the GIF's darkness"
means ratio ≥ 1 − (1 − GIF)/2 = 0.76 for both. The fire-plus-smoke area at +1600 (≤ 1.3× the GIF's, SPEC 3.7) stays
a judged item: in the GIF, S2's column sits inside any S1 window, so a pixel count would compare unlike scenes.

Plus SPEC 4 items 2-5 (no wind-up, scale, held white ≥ 240 ms, crisp edges) and the SPEC 3.1 bars (0.3) unchanged.
The same rows are gated in 10.10.

### 7.4 What changes because the profiles, the solver and napalm go

**Hub (`strikeFx.js`, INTEGRATION).**
- `release(info)` uses `info.impact` (`{ x, z, t0 }`, exact) and no longer predicts it; the `flyToGround, PHYSICS`
  import (`:27`) goes. CORE's pre-light handover (`impactCore.js:857-868`, within 1 u / 10 ms) then matches exactly.
- Events: `impact` keeps `{ x, z, t0, seed, squad }`; `technique`, `napalm`, `burnSec`, `scale`, `vel` are dropped
  (`:199-219`, `:232`, `:244`). `setNapalm` (`:326-328`) goes.
- **Trap, do not touch:** `_legacyVisibility` (`:486`) shows the legacy `vfx.fire/smoke/flames` meshes unless a
  layer owns `PIECE.NAPALM`. billows keeps `PIECE.NAPALM` in `replaces` (`billows.js:720`) and `common.js` keeps
  `PIECE.NAPALM` and `CELL.FLAME` (atlas cells 86-89). The `NAPALM_METHODS` guard loop (`:37, :479`) stays.

**Napalm drawing (EXPLOSION), in its own step before any tuning:** remove billows' napalm block (`impact` `:729-735`,
the `fires` loop, `napalmOffT`, the thick napalm smoke `:600-672`) and make `setNapalm() {}` a no-op (removed in
EXPLOSION's final cleanup once the hub no longer calls it, together with impactCore's `setNapalm() {}`,
`impactCore.js:902`); remove groundFx's napalm char (`:19, 58, 77, 134, 158, 293`: the `uDecal.w` burn term is
always 0). Prove with two captures differing only by `--swap` (S1, times 0,80,280,800,1280,2000,3000) that every PNG
is byte-identical; if not, stop and report.

**Drop rule for many strikes (EXPLOSION keeps it):** billows and impactCore put the newest strike's sprites first
(`billows.js:745` and `impactCore.js:882` loop from the last strike down), so when a batch is full
(`sprites.js:280` counts `dropped`) the oldest, cooling columns lose sprites first and a new white column never
does. The joint pass must keep that loop order.

**aircraftFx (AIRCRAFT), after publishing the wip:**
- Delete `LEVEL_DRAW_K`/`drawK` (`:60-66`), `ROLL_K`/`ROLL_MAX`/`levelRoll`, `CUE`, `LEVEL_LANE`/`laneOf`/`laneAt`,
  `squash`/`unsquash`, the `qDrawn`/`qSim`/`drawn`/`sim` bookkeeping and `isMoved`, the pivot (`keyPoints`) and break
  (`breakTick`) code in `makePlane`. The fighter and bomb are drawn where the sim puts them.
- `WARP = { inLead: 24, outMin: 48, afterImpact: 11, hideLag: 5, outMax: 72, minLead: 6, minLag: 30, edge, burstEdge,
  edgeMore: 12 }` (edge values as in the wip; `pivotLead` and `breakLag` deleted). With `releaseTick` 24 this gives
  warp-in at the spawn (I_k − 48) and warp-out at I_k + 24, with the frame-edge rule unchanged. **`edgeMore` drops
  from the wip's 18 to 12**: a fighter still in view at O_k may fly on to the frame edge for at most 12 ticks
  (`aircraftFx.wip.js:436-439`) and stays drawn `hideLag` 5 more (`:448`); with 18, F2 is drawn to tick 182 while F3
  is mid-run and F4 enters at 182 (three at once); with 12, F2 warps out in view at 162 and at most two fighters are
  ever drawn in the frame (`rev2/fighters.mjs`).
- The flare anchor is `jA = rt − FLARE.lead` (no Level branch).
- `release(ev)` reads `ev.impact.t0`. The bomb stays styled while it is in `game.bombs` (`:980`), which includes the
  landed bomb's last frame (1.3 item 5), so the frame labelled −17 ms shows it (10.3 B2).
- The mover replay (`makePlane`, `:322-414`) stays as is: `LaneMover` has the `PathMover` API (3.3).

**cameraFx (AIRCRAFT):** `SHAKE_U = 0`.

**Unaffected:** column, core, ground layers read only `{ x, z, t0, seed }`; their look is not tied to the flight.

---

## 8. Tests and harness

### 8.1 `tools/test_ability.mjs` (ABILITY; replaces `test_accuracy.mjs` and `test_smoothness.mjs`)

Imports `js/entities/strikePlan.js` and **`js/entities/ability.js`** (which therefore touches no THREE at module
scope and gets its reticles only through `game.reticlePool`, I-2). 500 cases from a local `mulberry32` (centre uniform
in ±500 u, yaw uniform in [0, 2π)), plus the fixed case P = (0, 0), yaw 0. Each case drives a **real
`StrikeAbility`** with a fake game: `reticlePool.acquire` returns stub reticles, `spawnFighter(lane, squad)` pushes a
stub fighter backed by a `LaneMover` from `lanePath(lane)` whose step calls `releaseBomb` when the mover returns true,
and `releaseBomb` pushes a stub bomb that follows `bombAt` and reports its landing; the fake `tick()` follows I-11
(ability, fighters, bombs, released bombs join). So an off-by-one in `StrikeAbility.step` (`spawnTick === ticks − 1`)
fails here, not after landing. Exit 1 on any failure, print one line per check.

1. Impact ticks − first = `CADENCE_TICKS` exactly; first = 90; the replayed spawn, release and landing ticks equal
   the plan's (W_k + 1 created, R_k released, I_k landed).
2. Aims = clamped centre + rotated offsets (≤ 1e-9 u); every aim inside ±470 u; `clampCenter` is the identity
   when the pattern fits, and moves P by the minimum otherwise.
3. Replay: `step()` of the mover returns true exactly on tick R_k; the bomb lands on tick I_k at A_k (≤ 1e-9 u,
   y ≤ 1e-9), with the constants computed as 3.2 says; y > 0 for τ < 24 and strictly decreasing; horizontal speed
   decreasing from 3 to 1.675 u/tick; B(0) is the pylon at the release (≤ 1e-9 u).
4. Fighter: y = 37.5 at every tick; per-tick direction change 0 (≤ 1e-9 rad); speed 3 u/tick (≤ 1e-9); heading
   vs screen-north = `HEADINGS_DEG` (≤ 1e-6°); 57.6 u before A_k at R_k, 14.4 u past at I_k.
5. Warp: W_k ≥ 0; at most two fighters inside their nominal windows [W_k, O_k] at any tick. (The drawn window,
   which the frame-edge rule can extend to O_k + edgeMore + hideLag, depends on the camera: even with `edgeMore` 12
   the maximal windows of F2, F3 and F4 overlap at ticks 164-179, so the "at most two drawn" rule is checked per frame
   in the capture meta, 8.3-8.4, not here.)
6. The ability returns false from `step()` at tick I_5 + 60 and `inFlight` is false from tick I_5.
7. Determinism: `Math.random`, `Date.now` and `performance.now` replaced by throwing functions during planning and
   replay; two plans from the same input are deep-equal (JSON).

### 8.2 `tools/test_army.mjs` (ARMY)

Imports `armyRules.js` and **`strikePlan.js`** directly (`planStrike` gives the yaw-rotated, clamped aims and the
impact ticks; `bombAt` the bomb positions for rule 6), and through `armyRules.js` `common.js`. Exit 1 on failure.

1. Damage: full at d_e ≤ 20, zero at d_e ≥ 26, monotone; the +225 only on structures.
2. Kill radii within 0.1 u of 4.2; a trooper or truck centred anywhere within 24 u of the aim dies; a full-HP tank
   keeps exactly 145 HP after a full hit and dies to a second.
3. Layout validator, at yaw 0 and at 8 more yaws (k·45°), W = click = (0, 0), running `formation`, the plan from
   `planStrike`, and per tick first `applyImpact` for every landing then `stepUnits(units, liveAims)` with
   `liveAims = [{ x, z, yaw }]` (the game's order, I-11): **all six layout rules of 4.3** (gaps; kills per bomb
   [3, 4, 6, 3, 4] and survivors; near zones; H3 at S1 and at S3; aim clearance ≥ 6 u; bomb sightline with the
   camera eye rotated with the yaw). The reference implementation is `rev2/layout.mjs`.
4. Two abilities at different yaws (0 and 90°, 400 ms apart, centres 60 u apart): `stepUnits` stops a retreat at
   each aim's near zone taken in that aim's own yaw (a unit placed to walk into the second aim's zone stops there).
5. Determinism: `Math.random` throws; two full runs (formation + 600 ticks + 5 impacts) are deep-equal.

### 8.3 `tools/harness/capture.mjs` (INTEGRATION)

- Remove `--technique`, `--angle`, `--napalm`, `--squadron` (warn and ignore if given), `setBox('show-paths')` and
  `setBox('enable-napalm')` (`:224-226`), `game.settings.angleDeg` (`:232`).
- **Always cast the ability** with `game.castStrike(new THREE.Vector3(0, 0, 0))` at yaw 0. The camera for `sc2` is
  always the squadron camera: look-at T = click − GC, `GC = [1.8, 7.4]`, eye `[T.x, 281.9, T.z + 190.1]`, FOV 27
  (`:236-245`). The GIF table `G` (`:235`) is derived: `G[k] = AIM_OFFSETS[k−1] + GC` (read from
  `game.strikePlan.AIM_OFFSETS`), and the hard-coded S1 offset (`:270`) goes.
- **`--strike k`** (1-5; default 1; `--anchor k` is an alias): frames are timed from impact k,
  `want = I_k + 1 + round(ms·0.06)` with I_k from `ability.impactTicks` (`castStrike` returns the ability, I-3);
  `impactPx` is aim k projected. **`age` is `renderTime − t0_k` with the planned t0_k = S + I_k/60** (S =
  `game._simTime` at the click), known at the click, so frames before impact k get an age too (negative). Because
  `DT = 1000/60 + 1e-6` (`:299`) builds up in `_acc`, alpha is not exactly 0 and age is off by about 1e-4 ms. The lead
  aircraft is no longer created at the click (`:309-313` threw "no aircraft was spawned"); `follow` uses fighter k
  once it exists.
- **After the last requested frame the harness keeps stepping** with `game.tick()` (no render, no capture) until tick
  `impactTicks[4] + 1`, so every capture records all five impacts and the full army story (today the loop stops at
  the last frame, `:322-330`; sheet B1 would end at tick 211, sheet C at about 115).
- **`--army 1|0|none`** (alias `--garrison 1|0`): 1 shows the army; 0 sets `settings.showArmy = false` (units and
  bars not drawn, damage still runs); none sets `game.army.enabled = false` before the strike (no units, no damage).
  Default 1, but 0 when `--strike`/`--anchor` is given (column metrics, as the garrison rule today).
- **`--solo k`** (debug, for comparable column metrics): only strike k's `spawn`, `release` and `impact` events reach
  the hub; the other fighters and bombs are hidden at creation (`object.visible = false`; aircraftFx never sees
  them, so nothing shows them again). Damage, the army and the impact meta are unchanged.
- **`--preload <module>`** (phase 1, INTEGRATION item 1): after the ready check and before `pageCapture`, the harness
  evaluates `await import(<module>)` in the page (`Runtime.evaluate` with `awaitPromise`) and, if the module exports
  `install(game)`, awaits it. `--eval` cannot do this: it runs as a synchronous classic eval inside `pageCapture`
  (`:231`), which captures the whole strike in the same call, so an `import()` would resolve after the last frame.
- **MSAA watchdog off:** before the strike the harness sets `game.stage.post._watchFrameRate = () => {}`. Post turns
  4x MSAA off from wall-clock frame times and rebuilds its render targets (`post.js:190-201`); on a slow machine that
  can fire mid-capture and break byte-identical sheets (D1) and the texture count (P5). `perf.mjs` does the same.
- Stale check (`:82-106`) covers `*.wip.js`, `*.dev.js` and `*.dbg.js`.
- Meta: `strike`, `ability: { impactTicks, plan, t0: [t0_1…t0_5] }` (plan rows as 3.3), `impacts[]` (tick, x, z,
  frac, t0, miss), `army: { mode, bars, alive, killsPerImpact, survivors }`, `programsBefore`, `programs`,
  `aimPx` (the five aims projected, px at the capture size), and per frame `calls`, `age`, **`fighters`** (fighters
  whose `object.visible` is true and whose projected centre lies inside NDC ±1) and **`bombs`** (`[{ index, px }]`
  for every bomb in `game.bombs`, its drawn `object.position` projected after `_frame`, px at the capture size).
- The `_detonate` wrapper (`:277-283`) keeps working: the signature `(bomb, x, z, frac)`, `bomb.target`,
  `bomb.squad.index` stay.

### 8.4 `tools/harness/check_meta.mjs` (INTEGRATION, new)

`node tools/harness/check_meta.mjs <meta.json> [--army 1]` exits 1 unless:

- 5 impacts at ticks [90, 138, 181, 212, 280] after the click with `frac` 1 and miss ≤ 0.01 u (every capture has
  them, 8.3);
- ages from the planned t0_k: if a frame is labelled 0, its |age| < 0.05 ms (the rule is skipped when the sheet has
  no 0 frame, e.g. A2 and D); every frame |age − ms| ≤ 8.4 ms;
- with `--cam sc2`, `fighters` ≤ 2 in every frame;
- in the frames labelled −40 and −17 ms of `--strike k`, the lane-k bomb in `bombs` lies within 12 px and 6 px of
  `aimPx[k]` (1050 × 658; expected for S1 8.5 / 4.2 px, S2 11.3 / 5.6, S4 7.7 / 3.8) and is present at all;
- `programs === programsBefore`; no page errors; peak `calls` within 10.5 P1;
- with `--army 1`, `killsPerImpact` = [3, 4, 6, 3, 4] and survivors {H1, H2, R3, Q5a, Q5b, Q5c}.

### 8.5 `tools/harness/perf.mjs`, `tools/bench_page.js`, `tools/bench_view.js` (INTEGRATION)

- `BUDGET = { abilityCalls: 85, abilityCallsLow: 60, twoAbilitiesCalls: 95, twoAbilitiesDropped: 0,
  threeAbilitiesCalls: 105, threeAbilitiesFrameP95: 16.7, preStrikeCalls: 40, armyCalls: 11, armyCallsLow: 6,
  fxMs5: 1.5, armyMs: 0.2, frameP95: 16.7, sortUpload3000: 0.5 }`.
- `run()` casts the ability (drop the single-strike run and the `'level'` argument, `:169-170`). More runs: two
  abilities 800 ms apart at (0, 0) and (120, 0) (`droppedTotal` must be 0: up to 10 overlapping strikes could
  otherwise overflow the GROUND batch, cap 256); three abilities 800 ms apart at (0, 0), (120, 0), (−120, 0) (calls
  and frame p95 gated, `droppedTotal` reported); and a **stress run at the cap**, six abilities 800 ms apart along
  x = −200…200 (not gated on calls or time: zero page errors, compiles 0, P5 holds, frame p95 and `droppedTotal`
  reported; any drop must come from the oldest strikes, 7.4).
- `perf.mjs` sets `game.stage.post._watchFrameRate = () => {}` before its runs (8.3).
- Army cost: calls before the strike with the army minus calls with `--army none` = **11 HIGH / 6 LOW** exactly (the
  bar mesh is always drawn, 4.8); `army.step` + `army.draw` median ≤ 0.2 ms per frame (totals over 300 frames,
  `performance.now` is coarse).
- `__cost` (bench_page.js): two abilities in flight, each frame = 1 tick + render + GPU sync; median, p95 (budget
  `frameP95` 16.7 ms on HIGH at 1050 × 658), peak calls, compiles (must be 0). **A thrown `__cost` fails the run**
  (today it is caught into `cost.error` and passes, `:284-289, 305`). `__pacing` follows fighter 1 after it spawns.
- `bench_view.js`: `__view(k)` follows fighter k; no technique or angle.

### 8.6 `measure.mjs`, `compare.ps1`

`measure.mjs`: `STRIKES` (GIF ground truth) unchanged; `meta.garrison` → `meta.army` (`:94`). **Three new outputs
per frame (INTEGRATION item 1, phase 1; existing outputs unchanged)**, all at GIF resolution with luminance
L = 0.299R + 0.587G + 0.114B, against the same baseline frame as the others:

- `darkFrac`: within each row of the fire component, the share of pixels between its leftmost and rightmost
  component pixel whose L < 80 (dark crust and creases sit inside the fire; SPEC 3.7 "never over the fire");
- `core`: mean L over the disc of radius 8 px at the impact point / the same on the baseline (soot);
- `smoke`: mean L over x ± 20, y −110…−60 px from the impact / the same on the baseline (ground behind the soot
  decal, where the dead smoke drifts).

The reference implementation is `rev2/dark.mjs`. `compare.ps1`: unchanged; `-RefImpact` is the GIF frame of the
strike being compared (16, 36, 54, 67, 95).

### 8.7 Sheets the judges compare (phase 3)

| Sheet | Command (all `--cam sc2 --size 1050x658`) | Compared with |
|---|---|---|
| A, the ability (scary-precise lens) | `--army 1 --times -640,-400,-280,-120,0,80,280,480,800,1200,1520,2040,2800,3160,3720` | GIF f000-f109 via `compare.ps1 -RefImpact 16` |
| A2, before and after the GIF | `--army 1 --times -1500,-1000,-600,4460,6000,9000,12000` | ours only: reticles alone with every unit's bar (−1500, −1000), F1's arrival at the frame edge (−600 = tick 55; F1 is below the frame until tick 51, so the old −800 frame showed nothing), the ending, the first refill wave (two rocket trucks in frame at 9000 ms, troopers at 12000 ms; 4.6) |
| B1, column S1 (column and impact lenses) | `--strike 1 --times 0,40,80,120,200,280,360,480,640,800,1000,1280,1600,2000` (S2 rises beside S1 as in the GIF) | GIF from f016 |
| M1, column metrics (not judged; 7.3, 10.10) | `--strike 1 --solo 1 --times -280,0,120,200,360,480,720,1280,1760,2000,2880,3700` + `measure.mjs --ref 16` | GIF numbers of 7.3 |
| B5, column S5 and the S5 point | `--strike 5 --times 0,40,80,120,200,280,360,480,560` | GIF from f095 |
| C, aircraft (aircraft lens) | `--strike 1 --army 0 --times -800,-640,-480,-400,-280,-160,-80,-40,-17,0,80,160,280,400` and the same with `--strike 2` | GIF from f016 and f036 |
| C2, the bomb among the army (B2) | `--army 1 --times -40,-17` with `--strike 1`, `--strike 2` and `--strike 4` | ours only: the bomb unoccluded and reading against bare ground |
| D, army (army lens, new) | `--army 1 --times -1500,400,1600,2400,3720,6000` | GIF f000 for density only (ours shows every unit's bar, Q3) |
| E, LOW | Sheet A at 0, 280, 800, 2040 with `--quality LOW` | Sheet A |

---

## 9. Roles for workflow B

### 9.1 Phases

The ability changes interfaces across many files, so the live game is broken while phase 2 is in progress.
Phase 1 does everything that can be verified on today's game; phase 2 switches over; phase 3 is judged.

| Phase | Who | What | Browser use |
|---|---|---|---|
| 1 (parallel) | EXPLOSION (items 1-4), AIRCRAFT item 1, ABILITY items 1-2, ARMY items 1-3, INTEGRATION item 1 | work that does not touch today's game API | EXPLOSION and AIRCRAFT capture today's game with today's harness; INTEGRATION lands its additive harness options first (`--preload`, the three `measure.mjs` outputs), then ARMY loads `army.js` into today's page with `--preload tools/harness/army_preload.js`; nobody edits `game.js` yet |
| 2 (parallel) | ABILITY items 3-7, ARMY item 4, AIRCRAFT item 2, INTEGRATION items 2-5 | the switch-over, coded against 9.3 | none until INTEGRATION lands |
| 2-landing | INTEGRATION items 6-7 | lands, deletes obsolete files, runs 10.1-10.8 and 10.10, files defects per owner, finishes README and CHANGES | yes |
| 2b | owners of defective files | fix only their own files; INTEGRATION re-runs | yes |
| 3 | judges, then owners as fixers | sheets of 8.7, the checklist of 10 | yes |

### 9.2 Ownership (every changed file has exactly one owner)

| Role | Owns (edit, create, delete) |
|---|---|
| **INTEGRATION** | `index.html`, `css/styles.css`, `js/main.js`, `js/core/game.js`, `js/core/hud.js`, `js/vfx/strikeFx.js`, `js/vfx/common.js`, `js/vfx/stubs/*`, `tools/harness/capture.mjs`, `tools/harness/perf.mjs`, `tools/harness/measure.mjs`, `tools/harness/compare.ps1`, `tools/harness/check_meta.mjs` (new), `tools/bench_page.js`, `tools/bench_view.js`, `tools/atlas-view.html`, `tools/sprites-bench.html`, `tools/harness/atlas.mjs` (drop the `wip`/`dev` texture and sprite options that point at files this workflow deletes: `atlas-view.html:54-55`, `sprites-bench.html:41-42`, `atlas.mjs:6`), **comment-only edits** in `js/core/ground.js` (`:38, 79, 139` name the GIF's commanders; `:560` mentions a napalm tint) and `js/core/vfx.js` (`:517-518` name the commanders and the m3 effect files; its napalm code stays as the Q7 fallback), `README.md`, `CHANGES.md`; deletes `js/core/game.wip.js`, `js/core/ground.wip.js`, `js/core/post.wip.js`, `js/core/scene.wip.js`, `js/vfx/sprites.wip.js`, `js/entities/squadron.js`, `js/entities/squadron.wip.js`, `js/entities/flightPaths.js`, `js/physics/ballistics.js` (and the empty `js/physics/`), `js/entities/target.js`, `tools/test_accuracy.mjs`, `tools/test_smoothness.mjs` |
| **ABILITY** | `js/entities/strikePlan.js` (new), `js/entities/ability.js` (new), `js/entities/aircraft.js`, `js/entities/bomb.js`, `js/entities/effects.js`, `js/core/assets.js`, `tools/test_ability.mjs` (new); deletes `js/entities/effects.wip.js` |
| **ARMY** | `js/entities/armyRules.js` (new), `js/entities/army.js` (new), `tools/test_army.mjs` (new), `tools/harness/army_preload.js` (new in phase 1, deleted in item 4) |
| **AIRCRAFT** | `js/vfx/aircraftFx.js`, `js/vfx/cameraFx.js`; deletes `js/vfx/aircraftFx.wip.js`, `js/vfx/cameraFx.wip.js` |
| **EXPLOSION** | `js/vfx/billows.js`, `js/vfx/timeline.js`, `js/vfx/textures.js`, `js/vfx/impactCore.js`, `js/vfx/groundFx.js`; deletes `billows.wip.js`, `billows.dbg.js`, `timeline.wip.js`, `textures.wip.js`, `textures.dev.js`, `impactCore.wip.js`, `impactCore.dev.js`, `groundFx.wip.js` (all in `js/vfx/`) |

Unchanged, no owner: `js/core/scene.js`, `post.js` (the harness switches its watchdog off from outside, 8.3),
`sky-light.js`, `audio.js`, `js/vfx/sprites.js`, `tools/serve.mjs` (it already ignores query strings:
`new URL(...).pathname`, `:17`), `gif-frames.ps1`, `png.mjs`, `recv.mjs`, `assets/`, the three standalone HTML
pages. A role that finds it must change one of these stops and asks the orchestrator, who names one owner.

### 9.3 Interfaces the roles code against

**I-1 `strikePlan.js`** (ABILITY → everyone): section 3.3, exactly those names.

**I-2 `StrikeAbility`** (ABILITY, `js/entities/ability.js` → INTEGRATION):
`new StrikeAbility(game, center, yaw)` plans (`planStrike`), acquires 5 reticles from `game.reticlePool`, and keeps
`id`, `center`, `yaw`, `plan` (array of lanes), `impactTicks`, `count`, `ticks`, `aircraft[]`, `reticles[]`.
`step()` (first in every tick): `ticks++`, then for each lane with `spawnTick === ticks − 1` calls
`game.spawnFighter(lane, { id, index, count })`; returns false when `ticks ≥ impactTicks[4] + 60` (the game then
drops it). Getter `inFlight` = `ticks < impactTicks[4]`; method `liveAims(out)` pushes `{ x, z, yaw }` for each lane
whose `impactTick > ticks`. `dispose()`. **`ability.js` touches no THREE at module scope** and reaches the scene only
through `game` services, so `test_ability.mjs` can run it in node with a fake game (8.1).

**I-3 game services used by the entities** (INTEGRATION → ABILITY):
`game.castStrike(point)` → the new `StrikeAbility`, or `null` when refused at the cap (Q2); the harness reads
`ability.impactTicks` and `ability.plan` from it. `game.strikePlan` = the `strikePlan.js` module namespace
(`import * as strikePlan`), from which the harness reads `AIM_OFFSETS`.
`game.spawnFighter(lane, squad)` → `new Aircraft(game, lane, squad)`, pushed to `game.aircraft`, then
`fx.spawn({ aircraft, t0: simTime })`; `game.releaseBomb(aircraft)` → `new Bomb(game, aircraft)`, pending list,
`sound.whistle(0.4)`, `sound.release()`, `fx.release(...)` (3.4); `game.reticlePool`; `game.scene`,
`game.assets.planes.fighter`, `game.assets.bomb`, `game.simTime`.

**I-4 `Aircraft`** (ABILITY → INTEGRATION, AIRCRAFT): `new Aircraft(game, lane, squad)`. Fields read by aircraftFx:
`path` (`lanePath(lane)`), `mover` (`LaneMover`), `impactTick` (48), `object`, `pos`, `prevPos`, `quat`, `prevQuat`,
`squad`, `target` (`{x, y: 0, z}` = aim), `lane`; optional `flameGlow`/`flameCore` (aircraftFx hides them if
present). No `technique`, `info`, `streaks`, `arc`. `step()` returns false when the mover is done;
`render(alpha)`; `dispose()`. `export { PYLON }` re-exported from `strikePlan.js`; `NOZZLES` unchanged.

**I-5 `Bomb`** (ABILITY → INTEGRATION, AIRCRAFT): `new Bomb(game, aircraft)`. Fields: `target` (aim), `squad`,
`lane`, `ticks` (= τ), `landed` (false until its impact), `object`, `pos`, `prevPos`, `quat`, `prevQuat`. The
constructor sets pos = B(0) and prevPos = B(0) − SPEED·ĥ_k (3.4). `step()` on τ = 24 first sets prevPos = B(23),
pos = A_k (and the quaternions), then returns `{ x, z, frac: 1 }`; otherwise it returns `null`. **A landed bomb stays
in `game.bombs`** with `landed = true`: the bombs pass does not step it, `_frame` still renders it, aircraftFx still
styles it; in the next tick the bombs pass removes it and `stepAll` calls `dispose()` (I-11). No separate landed list
(aircraftFx and `_frame` iterate only `game.bombs` and `game._released`). No `laser`, `streak`, `arc`, `body`.

**I-6 `ReticlePool`** (ABILITY, `effects.js` → INTEGRATION, ABILITY): `new ReticlePool(game, 36)` at init (6
abilities in flight × 5, plus at most one fading last reticle for each of up to 6 abilities that finished in the last
10 ticks; with the cap of Q2 `acquire` therefore never fails); `acquire(x, z, impactTick)` → `Reticle | null`.
**`game.tick` calls `reticlePool.step()`**, which steps every reticle in use and takes back each one whose `step()`
returns false; there is no `game.reticles` list and `stepAll` never sees a reticle. Taking one back hides its mesh and
resets its uniforms; **no pooled material is ever disposed** (today `Reticle.dispose()` calls
`material.dispose()`, `effects.js:366-369`, which on a pooled material would free its program and make the next
acquire compile again, breaking P4). Radius 24, style 'sc2', `SC2_FADE_*` and `RETICLE_ORDER` unchanged. All 36
`ShaderMaterial`s share one program and are created at init (no per-click material).
`GroundDecals.add(x, z, seed)`: rotation from `hash(seed)`, no `Math.random`, no burn.

**I-7 Assets** (ABILITY → INTEGRATION, AIRCRAFT): `loadAssets()` returns `{ planes: { fighter }, bomb, warnings }`;
`fighter` is the clone 'level' used today (team colour 0x00aaff). aircraftFx's `darken` over
`Object.values(game.assets.planes)` works unchanged.

**I-8 `Army`** (ARMY → INTEGRATION): section 4.7. INTEGRATION calls, in order: in `init`, after `_initFx`,
`this.army = withRandom(mulberry32(0xa2a1), () => new Army(this))` (`withRandom`, `game.js:120-124`, returns
the callback's value), `this.healthBars = this.army.bars`,
`withRandom(mulberry32(0x70c5), () => this.stage.terrain.addRocks([...this.army.rockAvoid(), { x: 0, z: -40, r: 170 }]))`,
then `_warmUpShaders()`. The rocks get their own seeded stream because `addRocks` draws from `Math.random`
(`ground.js:624-645`): removing `_spawnTargets` removes 15 buildings' and 10 infantry's draws before it, so with the
game's stream all 36 clusters would move and one could land in the default view or among the units. The extra disc
(+34 u margin inside `addRocks`) covers the whole default view (top corners about (±160, −125), bottom corners about
(±115, 77)) and the refill corridor (z −190…0). In `tick`, `this.army.step(liveAims)` after the bombs (`liveAims` =
`[{ x, z, yaw }]` from every ability's `liveAims()`, I-2: each aim carries the yaw its own ability was cast at, the
frame its near zone was planned in); in `_detonate`, `this.army.impact(x, z, t0, this.stage._theta)` (the camera yaw
at the impact: the vaporise rule and the sideways fall are about what is on screen now); in `_frame`, `this.army.draw(this.renderTime,
this.stage.camera)` after `fx.update` and before `stage.render`; key H and `settings.showArmy` call
`army.setVisible`. `army.js` reads `game.settings.healthBars` (`'always' | 'damaged' | 'off'`, default `'always'`)
and `game.view`.

**I-9 Hub events** (INTEGRATION → AIRCRAFT, EXPLOSION): `spawn({ aircraft, t0 })`,
`release({ aircraft, bomb, t0, impact: { x, z, t0 } })`, `impact({ x, z, t0, squad })` (the hub adds `seed`).
Layers must not read `technique`, `napalm`, `burnSec`, `vel` or `scale`. `fx.firstImpactT0` stays.

**I-10 Cache-busting** (INTEGRATION): import lines never carry a query string (one URL per module, so no double
instances). Instead `index.html` gets, before any module script, an import map that maps every module changed in
workflow B to `?v=ab1`, with **document-relative keys and values**, for example
`{ "imports": { "./js/core/game.js": "./js/core/game.js?v=ab1", ... } }`: both resolve against the page URL, so the
map matches whether the game is served at the site root or under a sub-path (root-absolute keys such as
`"/js/core/game.js"` match only at the root, and the cache-busting would silently do nothing elsewhere). Relative
imports inside modules resolve to the same absolute URLs and are remapped everywhere, dynamic `import()` included.
`main.js?v=8`, `styles.css?v=7`. Any later change to a module bumps its entry. `serve.mjs` and the harness servers
ignore the query.

**I-11 Tick order** (INTEGRATION, `game.tick`): abilities → aircraft → **bombs** (one `stepAll` pass: a bomb with
`landed` set in the previous tick returns false and is disposed; any other bomb steps, and one that lands sets
`landed`, is detonated (`_detonate`) and is kept) → released bombs join → `reticlePool.step()` → army
(`army.step(liveAims)`, after this tick's impacts) → decals → `simTime += 1/60` → `fx.step(simTime)`.

**I-12 Determinism:** no `Math.random`, `Date.now` or `performance.now` in `strikePlan.js`, `ability.js`,
`aircraft.js`, `bomb.js`, `effects.js`, `armyRules.js`, `army.js`, or in `game.js` outside `withRandom` construction
at init. three.js object construction at init runs under `withRandom` (uuids).

### 9.4 Work items and checks per role

**INTEGRATION**

1. (Phase 1, first) Three additive harness changes that leave every existing option and output as it is: the
   `--preload <module>` option of `capture.mjs` (8.3), the `darkFrac`, `core` and `smoke` outputs of `measure.mjs`
   (8.6), and `check_meta.mjs` (8.4). Then draft README and CHANGES text and list the import-map entries. Do not edit
   live game files yet. *Check:* a capture of `--squadron 1 --times 0,800` is byte-identical before and after the
   `capture.mjs` change; `measure.mjs` on the survey captures prints the old numbers unchanged plus the new ones
   (`rev2/dark.mjs` gives the expected values); `check_meta.mjs` runs on a hand-made meta and fails on each rule.
2. (Phase 2) `game.js`: imports per I-1..I-8 (`import * as strikePlan`, exposed as `game.strikePlan`); settings
   `{ healthBars: 'always', showArmy: true, combatText: 'overview', maxAbilities: 6 }`; `castStrike(point)` →
   `StrikeAbility | null` (cap with the status of 6.2, clamp via `planStrike`, `StrikeAbility`, stats); `spawnFighter`,
   `releaseBomb`, `_detonate` (1.3: no `Math.random`, no `addShake`, `vfx.explosion(pos, 1)` and
   `vfx.strikeDebris(pos, 1)` kept for the Q7 fallback, `sound.explosion(1, { pan })`, decal with the hub seed or
   `hash(impactCount)`), `onKill`/score/multi-kill, stats of 5.3, strike report of 5.4; `_onPointerDown` →
   `castStrike`; keys C (new status text) and H; tick order I-11 (landed bombs, `reticlePool.step()`); seeded rocks
   (I-8); `_warmUpShaders` builds a fighter, a bomb and uses the pool and army meshes (no `'dive-level'` aircraft, no
   `a.arc`); remove everything in 2.1 for `game.js`.
3. (Phase 2) `strikeFx.js` per 7.4 and I-9; `stubs/layer0.js` napalm stub (`setNapalm`, `:28`) and
   `stubs/timeline0.js` copies removed.
4. (Phase 2) `hud.js`, `index.html` (panels, start screen 6.3, import map I-10), `styles.css`, `main.js`; the
   comment-only edits in `ground.js` and `vfx.js` (9.2; R1, R2); the `wip`/`dev` options of `atlas-view.html`,
   `sprites-bench.html` and `atlas.mjs` removed.
5. (Phase 2) Harness and bench per 8.3-8.6 (`--strike`, `--army`, `--solo`, the post-frame stepping, the MSAA
   watchdog, the new meta fields, the perf runs).
6. (Landing) Delete the obsolete files of 9.2 after `grep -rn "flightPaths\|ballistics\|squadron.js\|target.js"
   js tools index.html` shows no importer. Run 10.1-10.8 and 10.10; file defects to the owning role with the failing
   check and the command. *Check:* all of section 10 except the judged items.
7. README (controls, how to run the two node tests and the harness) and CHANGES (the rework).

**ABILITY**

1. (Phase 1) `strikePlan.js` (3.2-3.3, derived constants computed). *Check:* loads in node with no THREE.
2. (Phase 1) `ability.js` (I-2; no THREE at module scope) and `test_ability.mjs` (8.1, driving the real
   `StrikeAbility`). *Check:* passes; fails if any constant is perturbed or the spawn test is shifted by one tick.
3. (Phase 2) `ability.js` adjusted to I-3 as INTEGRATION lands.
4. (Phase 2) `aircraft.js` (I-4): delete the imports of `flightPaths.js`/`ballistics.js`, `_buildVisuals`,
   `setPathsVisible`, markers, arc, fade, streaks; attitude per 3.4 (it keeps `position(out, ahead)` and `speed`,
   3.3); flames in a fixed colour 0x00aaff; header comment without the co-op unit's name (R2).
5. (Phase 2) `bomb.js` (I-5): `bombAt` per tick, constructor prevPos one tick back, the pose moved before the
   impact is returned, `landed`, attitude easing kept, no laser/streak/arc/`stepBody`.
6. (Phase 2) `effects.js` (I-6): `ReticlePool` (36, `step()`, no material disposed); remove `Napalm`, the decal fire
   layer, the 'blast' style and the `PHYSICS` import; `GroundDecals.add(x, z, seed)`.
7. (Phase 2) `assets.js` (I-7); delete `effects.wip.js`.
*Checks:* `node tools/test_ability.mjs` passes; none of the ABILITY files imports `flightPaths.js` or
`ballistics.js`; I-12 grep is clean.

**ARMY**

1. (Phase 1) `armyRules.js` (4.2-4.7, the revised slots of 4.3). 2. (Phase 1) `test_army.mjs` (8.2; its layout
validator must reproduce `rev2/layout.mjs`: all rules pass, kills [3, 4, 6, 3, 4], H3 at 26.2 u from S3).
3. (Phase 1) `army.js`: meshes (tank hull and turret separate), palette, reactions, deaths (turret blow-off, ash
remnant, flank wrecks, 4.5), bars (`army_readability.md` 6.1-6.3: dark frame, left-anchored fill, green > 60 %,
yellow 30-60 %, red ≤ 30 %, damage trail +600-900 ms, hidden 0-400 ms after an impact within 35 u, min 4 px tall,
renderOrder 15 with depth write; modes `'always'` (default), `'damaged'`, `'off'` by zero-scaled instances), refill
(4.6). Verified on today's page with `tools/harness/army_preload.js`, a module whose `install(game)` builds the army
inside `withRandom`, hides today's targets, garrison, infantry mesh and bars, and wraps today's `game.tick` (army
step after it, `liveAims` from today's squadron reticles), `game._detonate` (army impact) and `game.stage.render`
(army draw just before it): `capture.mjs --squadron 1 --preload tools/harness/army_preload.js --times
-1500,0,400,1600,2400`. 4. (Phase 2) adjust to I-8 as INTEGRATION lands; delete `army_preload.js`.
*Checks:* `node tools/test_army.mjs` passes; with the integrated game, 10.4 and 10.5 (kills per bomb in the capture
meta, 11 / 6 draw calls, no program compiled during the strike).

**AIRCRAFT**

1. (Phase 1) Publish `aircraftFx.wip.js` over `aircraftFx.js` unchanged; delete the wip; `cameraFx.js`
   `SHAKE_U = 0`; delete `cameraFx.wip.js`. *Check:* today's `capture.mjs --squadron 1` loads with no page errors and
   no STALE warning for these files.
2. (Phase 2) Strip the Level remaps and set `WARP` with `edgeMore: 12` (7.4); reword the header comment without the
   co-op unit's name (`aircraftFx.js:3`, R2). *Check (after landing):* sheet C: F1 shows from where it enters the
   frame, the flare 100 ms before the release, the bomb leaves the fighter and reads on the ring centre in the frame
   at −17 ms, the star at warp-out or at the frame edge; meta `fighters` ≤ 2 in every frame (`check_meta.mjs`).
3. (Phase 3) A8/A9 and judged items; `LANE_SIDE` only via a request to ABILITY.

**EXPLOSION**

1. (Phase 1) Napalm removal with the byte-identical proof (7.4); reword `groundFx.js:7` without the commanders'
   names (R2).
2. (Phase 1) Joint tuning pass on `billows.wip.js` + `timeline.wip.js` + `impactCore.dev.js` + `textures.dev.js`
   (minus `_setFire`) using `--swap`, to the targets of 7.3: **the shape rows (top, baseW, top/baseW, orange at
   +0/+200) and the dark rows (darkFrac, core, smoke) first**, then the others; keep the newest-first put order (7.4).
3. (Phase 1) Publish into the live files; delete the wip/dev/dbg files (9.2); delete `timeline.js:106-108`.
4. (Phase 1) C10 dead smoke (hue only, 7.2); optional I7, I8.
5. (After landing) Remove billows' no-op `setNapalm` and impactCore's `setNapalm() {}` (`impactCore.js:902`); re-run
   7.3 on sheet M1 (`--strike 1 --army 0 --solo 1`, 8.7), which matches the phase-1 numbers because only S1 reaches
   the hub.
*Checks:* 7.3 table met (10.10); SPEC 4 items 2-5 and the SPEC 3.1-3.7 bars (0.3); programs unchanged during a
strike on HIGH and LOW.

---

## 10. Acceptance checklist

Run on HIGH and LOW unless stated. Commands assume the project root.

### 10.1 Node tests
- [ ] `node tools/test_ability.mjs` and `node tools/test_army.mjs` exit 0.

### 10.2 Timing (capture meta + `check_meta.mjs`)
- [ ] T1 Impacts at ticks [90, 138, 181, 212, 280] after the click, `frac` 1, in every capture (the harness steps on
      to tick 281 after its last frame, 8.3), checked on sheets A, B1, B5, C and E.
- [ ] T2 Ages from the planned t0_k: |age| < 0.05 ms for the frame labelled 0 (where a sheet has one);
      |age − ms| ≤ 8.4 ms for every frame.
- [ ] T3 Five reticles are drawn in the first frame after the click; none before.
- [ ] T4 Fighter k is first drawn no earlier than W_k, and no later than R_k − 6 when its lane is on screen by then
      (frame-edge rule); warp-out at O_k or at the frame edge within 12 ticks (`edgeMore`); meta `fighters` ≤ 2 in
      every frame of sheets A, A2, C and E.
- [ ] T5 The reticle of strike k is gone by I_k + 10 ticks.
- [ ] T6 S5's impact point at +0 ms is within 4 GIF px of (282, 85) on sheet B5 (and S1-S4 within 4 px of
      `measure.mjs` `STRIKES`).

### 10.3 Bomb on reticle
- [ ] B1 Every impact's `miss` ≤ 0.01 u (expected ≤ 1e-9).
- [ ] B2 In the frame labelled −17 ms of `--strike 1` and `--strike 2` (sheet C), the dark bomb is drawn within 6 px
      of the ring centre (1050 × 658; meta `bombs` vs `aimPx`, `check_meta.mjs`); at −40 ms within 12 px. Second run
      with the army on (sheet C2: `--army 1`, strikes 1, 2 and 4): the same distances, and the judge sees the bomb
      unoccluded and reading against bare ground and the ring (4.3 rules 5-6).
- [ ] B3 The column's axis passes through the ring centre (≤ 1 u; SPEC 4 item 1).

### 10.4 Units die
- [ ] U1 `--army 1`: kills per impact [3, 4, 6, 3, 4]; survivors {H1, H2, R3, Q5a, Q5b, Q5c}; score 440.
- [ ] U2 No unit stands in front of a burning column's base at +0..+1300 ms on sheet A (engulf, vaporise, layout).
- [ ] U3 Bars (default `'always'`): every unit shows a full green bar before the strike (sheets A2 −1500, D −1500);
      a unit's bar goes with it when it dies; a hit survivor's bar is hidden 0-400 ms, then shows its new value
      (H1, H3 45 % and H2 50 % yellow, R3 41 % yellow), the damage trail shrinks at +600-900 ms; bars deplete from
      the right; key H cycles always → damaged → off; the draw-call count is the same in every mode (P2).
- [ ] U4 H3 is seen backing out from behind S1's column with a yellow bar and **dies visibly beside the left-rear
      edge of S3's column** (outside its engulf radius: hull twist and turret arc visible in the +0…+600 ms frames
      after impact 3 on sheet A and D).
- [ ] U5 Units killed inside the fire show as pale ash from +1300 ms and are gone by +4.3 s; flank wrecks (Q1a,
      Q1b, Q1c, H3, Q6a, Q6b) sink on time; the first refill wave walks in from the top edge (sheet A2: two rocket
      trucks in frame at 9000 ms, troopers at 12000 ms; 4.6).

### 10.5 Frame budget and draw calls (`perf.mjs`)
- [ ] P1 Peak draw calls: one ability ≤ 85 HIGH, ≤ 60 LOW; two abilities ≤ 95 HIGH with `droppedTotal` 0; three
      abilities ≤ 105 HIGH with frame p95 ≤ 16.7 ms (median of three runs, see OD3 in 13); default view before a strike ≤ 40 HIGH. The six-ability stress
      run (the cap) has zero errors, compiles 0 and P5, and drops sprites only from the oldest strikes.
- [ ] P2 Army: exactly 11 calls HIGH and 6 LOW (5 shadow-casting meshes incl. the turret, 1 bar mesh always drawn);
      `army.step + army.draw` ≤ 0.2 ms median.
- [ ] P3 fx ms p95 with 5 live strikes ≤ 1.5; `__cost` frame p95 ≤ 16.7 ms on HIGH (median of three runs, OD3 in 13); sprite end() for 3000 ≤ 0.5 ms.
- [ ] P4 No program compiled after `_warmUpShaders`: `programs === programsBefore` in every capture and perf run;
      `__cost` compiles 0; the sprite program survives Q and G switches.
- [ ] P5 No GPU resource created after init by the ability, the reticles or the army (renderer
      `info.memory.geometries`/`textures` constant across a strike).

### 10.6 No page errors
- [ ] E1 Zero page errors and console errors in capture (HIGH, LOW, `--legacy 1`), perf and the bench runs.
- [ ] E2 No STALE warning (`*.wip.js`, `*.dev.js`, `*.dbg.js`).
- [ ] E3 The import map loads each changed module once with `?v=ab1` (`performance.getEntriesByType('resource')`).

### 10.7 Determinism
- [ ] D1 Two captures of sheet A with the same `--seed` are byte-identical PNGs.
- [ ] D2 The I-12 grep is clean; `test_ability` and `test_army` determinism checks pass.

### 10.8 Removal
- [ ] R1 No UI, HUD or start-screen text mentions profiles, angles, napalm, flight paths, physics or ballistics;
      `grep -rni "technique\|napalm\|angleDeg\|flightPaths\|ballistics" js index.html css` finds hits **only** in this
      allowlist: `js/core/vfx.js` (the frozen legacy effects and Q7 fallback: `napalmTail/Ignite/Burn/Smoulder`,
      `:281-613`, and their comments), `js/vfx/common.js` `PIECE.NAPALM` and `CELL.FLAME` (`:24, 36`), billows'
      `replaces` list keeping `PIECE.NAPALM`, and `strikeFx.js`'s `NAPALM_METHODS` guard (`:37, 479`) and
      `_legacyVisibility`'s `nap` (`:486`) with the comments that explain them. Every other hit is a defect of its
      file's owner (`ground.js:560`, impactCore's and billows' `setNapalm`, `stubs/layer0.js:28` included).
- [ ] R2 No StarCraft unit or character name in the game: `grep -rniE "Horner|Han &|\bMira|strike fighter" js css
      index.html` finds nothing (asset file paths such as `HH_StrikeFighter.obj` do not match and stay as they are).
      Today's hits and their owners: `aircraft.js:1` (ABILITY), `aircraftFx.js:3` (AIRCRAFT), `groundFx.js:7`
      (EXPLOSION), `ground.js:38, 79, 139` and `vfx.js:517-518` (INTEGRATION, comment-only), `index.html:60`
      (INTEGRATION, the start screen is rewritten), `squadron.js:1` (deleted).

### 10.9 "Scary and precise" (every judge, every round; replaces SPEC 4)
1. **Column first:** each impact's headline is the tall white-and-orange column, a column and not a ball (10.10
   shape rows pass); black is never the headline (10.10 dark rows pass; fire-plus-smoke area at +1600 ≤ 1.3× the
   GIF's, judged on sheet B1); **the column lens and the scary lens each score ≥ 7**.
2. No wind-up: the first frame after impact shows ≥ 90 % of the +160 ms column, ≥ 75 % clipped white, ground lit.
3. Scale: 76 u tall, taller than the fighters fly (37.5 u); the ball wider than the fighter.
4. Held white ≥ 240 ms; crisp white to red-orange rim; top/baseW ≥ 1.9 at +120 (measured, 10.10).
5. No screen flash and no camera movement in the default view.
6. Identical strikes: same size and timing; only seeded detail differs.
7. Cadence: 0 / 800 / 1517 / 2033 / 3167 ms (± 1 tick of the GIF), walking the zig-zag; a white column always
   rises beside the cooling one before it.
8. Exactness shown: five reticles appear together 1.5 s before the first impact; every bomb reads on its ring centre
   before the fire and lands on it; units inside the rings die, units outside them do not (Q5 stands); the hunted
   tank dies to the next bomb.
9. Discipline: parallel straight lanes, string-of-pearls exhaust, warp flashes where fighters appear and leave,
   never more than two fighters at once.
10. Layering: each new white column draws over older ones; soot never covers a burning column.
11. Sound: a crack on the impact frame, no clipping with five bombs (unchanged audio).
12. Performance: no hitch on the first strike; budgets of 10.5.

### 10.10 Column shape and darkness (measured; sheet M1 and the phase-1 run of 7.3, HIGH)

`measure.mjs --ref 16` on S1, against the GIF values of 7.3. Every row is a gate; a failing row goes to EXPLOSION.

- [ ] C1 Shape: top ≥ 130 GIF px at +200; baseW ≤ 80 at +0 and ≤ 60 at +200; top/baseW ≥ 1.9 at +120.
- [ ] C2 Orange is not the bulk: orange px ≤ 4500 at +0 and ≤ 5000 at +200 (and 250-700 at +1280, 7.3).
- [ ] C3 The remaining rows of 7.3 (white px, lit ring, cap SD, grain) and the SPEC 3.1 bars kept by 0.3, except
      SPEC 3.1's column-top bars, which C1 replaces (OD2 in 13).
- [ ] C4 Never over the fire: `darkFrac` ≤ 0.10 in every frame from +0 to +1200.
- [ ] C5 Soot at most half the GIF's darkness: `core` 0.76-0.90 at +3700 (GIF 0.53).
- [ ] C6 Dead smoke at most half the GIF's darkness and gone on time: `smoke` 0.76-0.92 at +1760 (GIF 0.52) and
      ≥ 0.97 at +2880 (GIF 0.99).
- [ ] C7 Dead smoke hue (C10): R − B ≤ 20 at +2000 (GIF 13.1 by the same metric), with C6 still met. If both cannot
      hold, C6 wins and the hue goes to the judges (OD1 in 13).

---

## 11. Open questions for the owner (each with the default used until answered)

**Answered 2026-12-01: the owner keeps every default below (Q1-Q12). They are decisions now, not open questions.**

| # | Question | Default |
|---|---|---|
| Q1 | How long from the click to the first bomb? (The GIF does not show the click; 1-2 s fits it.) | **1500 ms** (90 ticks): 700 ms of reticles alone, then the fighters. |
| Q2 | With no cooldown, how many strikes may be in flight at once? **A cap is a cooldown-like limit** whenever the player reaches it, so this is the owner's call. | **6** (`settings.maxAbilities`, 6.2): a seventh click within the 4.67 s an ability is in flight does nothing but set the status `6 strikes already inbound`. Reaching it takes clicking faster than about once per 0.8 s. The pools are sized for 6 (36 reticles, I-6) and the sprite batches drop the oldest strike's sprites first (7.4); two and three abilities are gated in perf, six is a stress run (10.5 P1). The alternative, no cap at all, needs the reticle pool to recycle the oldest live reticles, because the pools are fixed at init (no GPU resource creation after init). |
| Q3 | When do health bars show? | **On every unit** (`'always'`, 4.5, 6.2), so the army visibly has health bars before the first click; key H cycles always → damaged units → off. |
| Q4 | Any camera movement at impact? | **None** (`SHAKE_U` 0), as in the GIF. |
| Q5 | Army size and look | **26 units** (18 troopers, 3 rocket trucks, 3 heavy tanks with a separate turret that is blown off when a tank dies, 2 fuel dumps), dark gunmetal with a teal team colour; tanks survive one bomb. In the default strike one tank (H3) backs away from S1 and dies at S3's flank, visibly. |
| Q6 | Should destroyed units be replaced? | **Yes**: reinforcements walk in from beyond the top edge once a slot's ash or wreck has sunk and no reticle is live. In the default strike the first one (a rocket truck) enters the frame about 7.5-8.0 s after the first impact, the first troopers at 8.7-9.5 s, and more than a dozen are walking in at 12 s (4.6). |
| Q7 | Must the game work without the new effects (`?fxlegacy=1` or a load failure)? | **Crash fallback only:** the ability runs with the old effects, without errors, and is not judged for looks. |
| Q8 | S5's position: the round-5 aircraft judge moved it 12 u toward the camera (unpublished). | **Keep the live position**: it matches the GIF's S5 point within 1.1 px; the wip is 17 px off. |
| Q9 | Title and wording | **"Precision Strike"** as the page title and start-screen heading; no game, unit or character names from StarCraft in the game. |
| Q10 | The old standalone pages `starcraft-airstrike.html` and `airstrike-fixed.html` (not linked from the game; the first has "StarCraft 2" in its title) | **Leave untouched** (they are in the backups if deleted later). |
| Q11 | How dark may the explosion get? The owner asked for "little black soot"; SPEC 5.1 item 6 says at most half the GIF's darkness. | **At most half the GIF's darkness**, measured, not only judged (10.10): over the fire `darkFrac` ≤ 0.10 (+0…+1200); soot `core` 0.76-0.90 at +3700 (GIF 0.53); dead smoke `smoke` 0.76-0.92 at +1760 (GIF 0.52) and ≥ 0.97 at +2880. A ratio of 1 is no darkening; the lower bounds are 1 − (1 − GIF)/2. If the owner wants the GIF's full darkness, the lower bounds drop to the GIF values. |
| Q12 | What do the dead leave behind? The GIF shows cleared ground and no wrecks. | **Units killed inside the fire leave only a pale ash remnant**, colour × (0.6, 0.5, 0.45), shown from +1.3 s and gone by +4.3 s; **only units seen dying at a column's flank keep a wreck** (same pale char, 6-13.5 s plus sink). In the default strike that is 6 wrecks (Q1a, Q1b, H3, Q1c, Q6a, Q6b) and 14 ash remnants (4.5). The alternative is no remnant at all, as in the GIF. |

---

## 12. Review log (revision 2)

Revision 2 answers 33 findings: F1-F23 from the feasibility review and O1-O10 from the owner review, in the order
they were given. **Adopted** means the proposed fix (or one of the proposed options) is in the spec. **Adapted**
means the problem is fixed by another mechanism or with other numbers, and the row says why. **Rejected** parts are
named with the reason. Every blocker and major finding is resolved; every minor one was cheap and is taken too.
Evidence scripts are in the `rev2/` scratch folder named in the header.

| # | Lens, severity | Finding | Decision | What changed, where |
|---|---|---|---|---|
| F1 | feasibility, major | A landed bomb has no named list, and `Bomb.step()` returns the impact before it moves the pose (`bomb.js:72-75`), so the −17 ms frame would show an unstyled bomb frozen at τ 22→23. | Adopted (first option). | `step()` on τ = 24 moves the pose first (prevPos = B(23), pos = A_k); the game sets `bomb.landed = true`; the bomb stays in `game.bombs` for that tick, so `_frame` renders it (`game.js:739`) and aircraftFx styles it (`aircraftFx.js:835`); the next tick's bombs pass drops it and `stepAll` disposes it. No separate landed list. 1.2 (ticks 89-90), 1.3 items 1 and 5, 3.4, I-5, I-11, 7.4, ABILITY item 5. |
| F2 | feasibility, major | `capture.mjs` stops stepping at the last requested frame (`:322-330`), so sheets B1, C and E never record all five impacts and `check_meta` fails on correct code. | Adopted (first option). | After the last frame the harness keeps calling `game.tick()` (no render, no capture) until tick `impactTicks[4] + 1` (8.3); `check_meta` then requires all five impacts on every sheet (8.4, 10.2 T1); INTEGRATION item 5. |
| F3 | feasibility, major | ARMY's phase-1 check cannot load an ES module through `--eval`, a synchronous classic eval inside `pageCapture` (`capture.mjs:231`). | Adopted. | `--preload <module>` (8.3): awaited `import()` and optional `install(game)` before `pageCapture`, landed by INTEGRATION item 1 in phase 1 before ARMY's check (9.1). ARMY owns `tools/harness/army_preload.js` (new in phase 1, deleted in ARMY item 4; 9.2), whose `install(game)` wires `army.step`, `army.impact` and `army.draw` into today's tick, `_detonate` and render; the ARMY item 3 command uses it. |
| F4 | feasibility, major | No refill is in frame at 9000 ms, and F1 is below the frame at −800 ms. | Adopted, with re-measured times. | `rev2/refill.mjs` (harness camera, every hash value) under the rev-2 death rule (O8: fire victims' ash is gone by +4.3 s, so their slots empty earlier): R1 enters the frame at 7.5-8.0 s after impact 1, R2 at 8.2-8.7 s, the first troopers at 8.7-9.5 s, more than a dozen walk in by 12 s (4.6). F1 is first drawn at tick 53 (its centre enters the frame at tick 51; `rev2/fighters.mjs`; 1.2). Sheet A2 = −1500, −1000, −600, 4460, 6000, 9000, 12000 (8.7); U5 restated (10.4); Q6. |
| F5 | feasibility, major | "At most two fighters drawn" was checked only on [W_k, O_k], but the frame-edge rule keeps a fighter drawn up to `edgeMore` 18 + `hideLag` 5 ticks longer (`aircraftFx.wip.js:438, 448`), and no meta field records drawn fighters. | Adopted (meta count and a lower `edgeMore`); the pure-test variant is rejected. | `rev2/fighters.mjs`: with `edgeMore` 18, F2, F3 and F4 are all drawn at tick 182; with 12, at most two at any tick. `WARP.edgeMore` 12 (7.4, AIRCRAFT item 2); per-frame meta `fighters` (8.3); `fighters` ≤ 2 in `check_meta` (8.4, 10.2 T4). **Rejected:** checking the drawn window [W_k, O_k + edgeMore + hideLag] in `test_ability`. The real drawn window depends on the camera, and even with 12 the maximal windows of F2, F3 and F4 overlap at ticks 164-179, so the pure check would fail on correct code; 8.1 item 5 says so. |
| F6 | feasibility, minor | The R1 grep hits files that stay unchanged or have no owner. | Adopted (merged with O10). | 10.8 R1 allowlist: `js/core/vfx.js:281-613` (frozen legacy effects, the Q7 fallback), `common.js:24, 36`, billows' `replaces` list, `strikeFx.js:37, 479, 486`. Every other hit has an owner: the `ground.js:560` comment goes to INTEGRATION (9.2), impactCore's `setNapalm() {}` (`:902`) is removed in EXPLOSION item 5. |
| F7 | feasibility, minor | `sound.explosion(pan)` passes the pan as the scale (`audio.js:473`). | Adopted. | `sound.explosion(1, { pan })` in 1.3 item 4, 5.5 and INTEGRATION item 2. |
| F8 | feasibility, minor | 1.3 dropped `vfx.explosion` and `vfx.strikeDebris`, the only explosion in the Q7 fallback. | Adopted. | `_detonate` keeps `this.vfx.explosion(pos, 1)` and `this.vfx.strikeDebris(pos, 1)`, fixed scale (1.3 item 4, INTEGRATION item 2). |
| F9 | feasibility, minor | The LaneMover API omitted `position(out, ahead)` and `speed`, which `aircraft.js` uses (`:217-233, 266`). | Adopted. | 3.3: `position(out, ahead = 0)`, `speed` (constant 3), `points`, `releaseIndex`, `segLen`, `done`; ABILITY item 4 keeps both uses. |
| F10 | feasibility, minor | Rounded `BOMB_AH` and `BOMB_G` typed literally miss A_k by about 1e-5 u and fail 8.1 item 3. | Adopted. | 3.2: `RELEASE_LEAD`, `PAST_AIM`, `BOMB_S0`, `BOMB_Y0`, `BOMB_AH`, `BOMB_G` are computed in `strikePlan.js` from their formulas, never typed as decimals; 8.1 item 3 refers to it. |
| F11 | feasibility, minor | Nobody stepped pooled reticles, and today's `Reticle.dispose()` disposes the material (`effects.js:366-369`). | Adopted (both options). | I-6: `reticlePool.step()` in the tick, no `game.reticles` list, release hides the mesh and resets uniforms, no material is ever disposed; I-11; ABILITY item 6. |
| F12 | feasibility, minor | `age` was null before impact k; A2 and D have no 0 frame; age is about 1e-4 ms, not 0 (`capture.mjs:299`). | Adopted. | `age` from the planned t0_k = S + I_k/60 (8.3); the label-0 rule uses \|age\| < 0.05 ms and is skipped on sheets without a 0 frame (8.4, 10.2 T2). |
| F13 | feasibility, minor | No sheet captured −17 ms, nothing measured the bomb in px, and 7.4 cited a nonexistent "1.3 T4". | Adopted. | −17 added to sheet C (strikes 1 and 2) and new sheet C2 (8.7); meta `aimPx` and per-frame `bombs` px (8.3); `check_meta` tests ≤ 12 px at −40 and ≤ 6 px at −17 (8.4); the reference now reads 10.3 B2 (7.4). The px figures were re-derived with the harness camera (`rev2/cam.mjs`): S1 8.5 / 4.2 px, S2 11.3 / 5.6, S4 7.7 / 3.8 (3.1, 8.4). |
| F14 | feasibility, minor | A bomb created with prevPos = pos sits 3 u ahead of the pylon in its first frame (`bomb.js:43-44`). | Adopted. | The constructor sets prevPos = B(0) − SPEED·ĥ_k (3.4, I-5, ABILITY item 5). |
| F15 | feasibility, minor | `test_army` could not import the plan, and `stepUnits` took one yaw for aims of abilities cast at different yaws. | Adopted. | `test_army` imports `strikePlan.js` (8.2); `liveAims = [{ x, z, yaw }]`, `inNearZone` takes rx, rz in the aim's own yaw frame, `stepUnits(units, liveAims)` (4.4, 4.7, I-2, I-8); 8.2 item 4 tests two abilities at different yaws. |
| F16 | feasibility, minor | `test_ability` re-implemented the schedule, so an off-by-one in `ability.js` would escape. | Adopted. | 8.1 drives a real `StrikeAbility` with a fake game (stub reticle pool, LaneMover-backed fighters, stub bombs); `ability.js` has no THREE at module scope and gets reticles only from `game.reticlePool` (I-2); ABILITY item 2 includes `ability.js` in phase 1. |
| F17 | feasibility, minor | Removing `_spawnTargets` shifts the `Math.random` stream `addRocks` draws from (`ground.js:624-645`), moving every rock cluster. | Adopted. | I-8: `withRandom(mulberry32(0x70c5), () => addRocks([...army.rockAvoid(), { x: 0, z: -40, r: 170 }]))`, which also keeps rocks out of the default view and the refill corridor. |
| F18 | feasibility, minor | Post's MSAA watchdog can rebuild render targets mid-capture (`post.js:190-201`). | Adopted. | `capture.mjs` and `perf.mjs` set `game.stage.post._watchFrameRate = () => {}` before the strike (8.3, 8.5); `post.js` stays unowned and unchanged (9.2). |
| F19 | feasibility, minor | The return value of `castStrike` and `game.strikePlan` were undefined. | Adopted. | I-3: `castStrike(point) -> StrikeAbility \| null` (null when the cap refuses); `game.strikePlan` = the `strikePlan.js` namespace; INTEGRATION item 2. |
| F20 | feasibility, minor | After landing, `--strike 1` puts S2's column inside `measure.mjs`'s window, so the 7.3 numbers would shift. | Adopted (second option). | Debug flag `--solo k` (8.3): only strike k's events reach the hub, the other fighters and bombs are hidden, damage and meta unchanged. 7.3 and the new metrics sheet M1 use `--strike 1 --army 0 --solo 1` (8.7), and EXPLOSION item 5 re-runs on M1. The judged sheet B1 keeps S2 beside S1, as in the GIF. |
| F21 | feasibility, minor | `atlas-view.html`, `sprites-bench.html` and `atlas.mjs` offer wip and dev files this workflow deletes. | Adopted. | The three files go to INTEGRATION, which drops those options (`atlas-view.html:54-55`, `sprites-bench.html:41-42`, `atlas.mjs:6`; 9.2, INTEGRATION item 4). |
| F22 | feasibility, minor | Root-absolute import-map keys do not match when the game is served from a sub-path. | Adopted. | I-10: document-relative keys and values (`./js/core/game.js` → `./js/core/game.js?v=…`). |
| F23 | feasibility, minor | "Exactly 9 / 5" army calls breaks if the bar mesh is hidden; `droppedTotal` had no pass/fail. | Adopted (always-drawn bar mesh); numbers updated for the turret (O5). | 4.8: the bar mesh is always drawn while the army is visible, hidden bars are zero-scaled instances; army = 11 HIGH / 6 LOW (5 shadow meshes incl. the turret + 1 bar mesh); `BUDGET.twoAbilitiesDropped: 0` (8.5); 10.5 P1, P2. |
| O1 | owner, major | No measured check of the column's shape; today's base is about twice too wide and the +200 ms column a third too short (a ball, not a column). | Adopted. | 7.3 shape rows, gated as 10.10 C1-C2: top ≥ 130 GIF px at +200 (GIF 149); baseW ≤ 80 at +0 and ≤ 60 at +200 (GIF 65 / 45); top/baseW ≥ 1.9 at +120 (GIF 2.38); orange px ≤ 4500 at +0 and ≤ 5000 at +200. 0.3 keeps the SPEC 3.1-3.8 and 3.10-3.12 bars unless 7.3 or 10.10 overrides them. 10.9 item 1: the column lens and the scary lens must each score ≥ 7. EXPLOSION item 2 tunes the shape and dark rows first; INTEGRATION item 6 runs 10.10 at landing. |
| O2 | owner, major | "Little black soot" lost its numbers; the published VFX files all add darkness; C10 turns the dead smoke grey-black. | Adopted, with recalibrated numbers. | 0.2 and 0.3: the SPEC 3.7 rules and SPEC 5.1 item 6 stay authoritative; SPEC 3.1/3.7 smoke and soot bars are replaced by measured metrics (`darkFrac`, `core`, `smoke`; 8.6, measured on the GIF with `rev2/dark.mjs`). 7.3 dark rows, gated as 10.10 C4-C7: `darkFrac` ≤ 0.10 from +0 to +1200 (GIF 0.002-0.019); `core` 0.76-0.90 at +3700 (GIF 0.53); `smoke` 0.76-0.92 at +1760 (GIF 0.52) and ≥ 0.97 at +2880. C10 changes hue only (7.2, 10.10 C7). New Q11. **Numbers changed:** by this metric the GIF's soot is 0.53, so the proposed 0.55-0.70 would allow nearly the GIF's full darkness; "at most half" gives a lower bound of 1 − 0.47/2 ≈ 0.76. **Kept judged, not measured:** the fire-plus-smoke area (≤ 1.3× the GIF's at +1600, 10.9 item 1), because in the GIF S2's column lies inside S1's measure window, so the GIF reference area is not S1's alone. |
| O3 | owner, major | Army bodies stood behind and in front of the S1 and S2 aims, so the dark bomb cannot be read in its last 100 ms, and no sheet checked it with the army on. | Adapted: the rule and the check are adopted with different numbers; the example moves are rejected. | 4.3 rule 5 (every unit's footprint rectangle ≥ 6 u from A_k at impact k) and rule 6 (the eye-to-bomb segment for τ 18-24 clears every unit's box and health bar by 3 u). Revised slots (D1, D2, H3, R1, R2, Q2, Q3, Q4) pass all six rules in `rev2/layout.mjs`, with the same kills [3, 4, 6, 3, 4], survivors and score 440, a smallest clearance of 6.5 u, and the sightline still clear with the boxes grown by 6 u. The `test_army` validator runs the six rules (8.2 item 3); sheet C2 (`--army 1 --times -40,-17` for strikes 1, 2, 4) joins 10.3 B2. **Rejected:** the example moves D1 to S1 + (−10, −15) and Q2 to S2 + (2, 13). D1's 22 × 22 pad would still end 4 u from the aim, and Q2 at +13 u stands in front of S2, across the bomb's sightline. The 8 u disc rule became 6 u on the bounding rectangle, which tests the real body rather than a circle around it. |
| O4 | owner, major | With the default `'damaged'`, bars ever appear on only four units, so the owner's "army with health bars" looks missing. | Adopted (first option). | Default `'always'` (4.5, 4.7, INTEGRATION item 2 settings); H cycles always → damaged → off (6.2); U3 and sheets A2 and D show every unit's bar (10.4, 8.7); Q3. The bars are inside the sightline rule (4.3 rule 6), so always-on bars do not cover a falling bomb. |
| O5 | owner, major | H3 died inside S3's engulf radius and vanished in the white, and the turret was skipped on outdated grounds. | Adopted. | H3 at S1 + (20.8, −12): 24.0 u from S1 (hit in full, not engulfed), backs 9.1 u, and S3 kills it at 26.2 u (rx −20.3, rz −16.5: behind-left, outside the 22.5 u engulf radius) (4.3 rule 4 and the story table). The separate turret is built and blown off on death: 600 ms arc, 6 u up, lands 8 u aside, rolled 60° (4.5). Army cost 11 HIGH / 6 LOW (4.8, 8.5, 10.5 P2). U4: H3 dies visibly beside S3 (10.4). H3 beat in 4.1. |
| O6 | owner, major | Refusing the third click while two strikes are in flight works like a cooldown, and its message was wrong. | Adapted: cap raised and worded as a fact; "never refuse" is rejected and goes to the owner as Q2. | Cap 6 (`settings.maxAbilities`), status `6 strikes already inbound` (6.2); hitting it takes clicking faster than about every 0.8 s. Pools are sized for 6 (`ReticlePool(game, 36)`, I-6). Drop rule: billows and impactCore put the newest strike's sprites first, so the oldest strike's cooling columns lose sprites first (7.4; `billows.js:745`, `impactCore.js:882`, `sprites.js:280`). Perf: two and three abilities gated, six as a stress run (8.5, 10.5 P1). **Rejected:** no cap at all. Pools are created at init (no GPU resource creation after init), so unbounded strikes would need reticles taken from live strikes, which breaks "five reticles appear at once". Q2 now asks the owner explicitly whether a cap, as a cooldown-like limit, is acceptable. |
| O7 | owner, minor | The "Hits" stat and "5/5 on target" read as the old sim's accuracy score. | Adopted. | Stats are Score, Strikes, Kills, Enemies (5.3); report `Strike 3: 20 kills, +440` (5.4); the Hits stat is removed (2.1 HUD row: `index.html:20-26`, `game.js:173, 671-672`). |
| O8 | owner, minor | Every victim became a near-black wreck lying 6-15 s in the soot; the GIF shows cleared ground. | Adopted. | Units killed inside the fire leave a pale ash remnant, colour × (0.6, 0.5, 0.45), shown from +1.3 s and sunk by +4.3 s; only flank deaths keep a wreck, charred to the same pale ash. In the default strike: 6 wrecks, 14 ash remnants (4.2, 4.4, 4.5). Refill timing re-measured (4.6, F4); U5 (10.4); Q12. |
| O9 | owner, minor | R2 checked only user-facing strings, but the game source names the GIF's commanders and the co-op unit. | Adopted. | 10.8 R2 greps `js`, `css` and `index.html` with `Horner\|Han &\|\bMira\|strike fighter`; asset file paths do not match and stay. Every hit has an owner: `aircraft.js:1` (ABILITY), `aircraftFx.js:3` (AIRCRAFT), `groundFx.js:7` (EXPLOSION item 1), comment-only edits in `ground.js:38, 79, 139` and `vfx.js:517-518` plus `index.html:60` (INTEGRATION; 9.2); `squadron.js` is deleted. |
| O10 | owner, minor | R1 could not pass because of unowned napalm code and comments. | Adopted; merged with F6. | See F6: the legacy `js/core/vfx.js` napalm code is an allowed hit (Q7 fallback), the hub's `PIECE.NAPALM` guard is allowed, and the `ground.js:560` comment is assigned to INTEGRATION. |

## 13. Orchestrator decisions during workflow B (2026-12-01)

The landing re-check of run `wf_d2d3f928-b7b` left three items that needed a decision, not a fix:

- **OD1 (10.10 C7).** The bound R − B ≤ 8 was below the GIF itself (13.1 by the composite metric of `measure.mjs`).
  New bound ≤ 20. The darkness bound C6 (the owner's "little soot") wins over the hue if they conflict; then the
  smoke hue is judged by eye in phase 3, not gated.
- **OD2 (10.10 C3 vs C1).** SPEC 3.1's column-top bars (85-118 at +0, 95-125 at +80/+120, 95-120 at +240..+720) are
  older than the measured GIF tops (101 / 124 / 149 at +0 / +120 / +200) and contradict C1. They are replaced by C1
  plus an upper bound: the column top is at most 1.25 × the GIF's top at the same time (`measure.mjs --ref 16`).
- **OD3 (10.5 P1, P3).** Frame p95 on HIGH is measured three times (perf.mjs defaults, 25 s warm-up); the gate is the
  median of the three. A single run above 16.7 ms on this laptop GPU (RTX 3050 Ti) is noise, not a defect.
