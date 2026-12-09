# AIRCRAFT: role notes (`aircraftFx.js`, `cameraFx.js`, `squadron.js`)

Owner: AIRCRAFT. Authority: `SPEC.md` 1.8–1.10 and 3.8–3.9 (with 5.1), then `gif_aircraft.md`, then `integration.md`.
Work files: `js/vfx/aircraftFx.wip.js` and `js/vfx/cameraFx.wip.js`. Each is copied to its live file only after a
capture runs clean. Both live files are now identical to their wip copies.

## Status

| File | State |
|---|---|
| `js/vfx/aircraftFx.js` (layer `aircraft`) | Built and live. Replaces the `exhaust`, `bombTrail` and `releaseFlash` pieces. |
| `js/vfx/cameraFx.js` (layer `camera`) | Built and live. Sets the SC2 default view once and replaces the `shake` piece. |
| `js/entities/squadron.js` | Refine round 5: per-fighter GIF headings and a westward break (see "Refine round 5"). Otherwise INTEGRATION's phase-0 version (SPEC 1.9, 3.9). |

## What is drawn

> Parts of this section (pearl births, flare, warp-out timing, bomb, draw order, squadron lanes) changed in refine
> rounds 3, 4 and 5; see those sections at the end. Where they differ, the latest round is current.

### Engine pearls (SPEC 1.8.1)
- Each engine gets one row of separate puffs: 35 births per second, stamped in sim time.
  - Positions come from a 32-slot ring of nozzle samples recorded in `step()`, interpolated between ticks.
  - A pearl stays where it was born and drifts 1.5 u aft over its 230 ms life.
- Core size: visible diameter = 0.5 × spacing, clamped to 2–3.3 u (PEARL cell; its core fills 0.3 of the sprite width).
  - Drawn in the SPARK batch with an 8-frame flipbook.
- Colour: warm white for the first 100 ms, then (0.72, 0.62, 0.44) at 130 ms and light orange at 165 ms; gone at 230 ms.
- Halo: each pearl also gets a small additive orange GLOW halo. The GIF's pearl rims are saturated yellow-orange.
- Nozzle hot spot: 10 per second, GLOW cell, warm white.
- Hidden: the legacy `flameGlow`, `flameCore` and cyan streaks. They are restored in `disable()`.

### Release flare (SPEC 1.8.2)
- Puffs start at the nozzle midpoint from tick rt−6 to rt, i.e. 100 ms before the bomb separates. Each stays where it was born.
- Look over time:
  - White-hot core (1.6, 1.55, 1.45) drawn alpha-over, with an orange fringe drawn underneath.
  - Turns lavender (0.82, 0.83, 0.93) by +260 ms.
  - Then additive, breaking into speckles (`erode`) with a lavender SMOKE fluff.
  - Alpha 0 at +550 ms.
- Twin orange FIRESTREAK AXIS sprites (9 × 3.6 u) run on the engines for 120 ms after the release.

### Warp in and out (SPEC 1.8.3, 5.1 item 2)
- The window is computed from a pure clone of the mover in `spawn()`. The path is unchanged.
- Warp-in:
  - `jIn = min(rt − 36, pivot − 9)` ticks, so every dive and toss shows its whole attack run.
  - Burst: 19 u, lavender-white with an HDR core, using GLOW + STAR6 + WARP cells, 6–10 rays and a wisp; gone after 400 ms.
- Warp-out:
  - `jOut = rt + clamp(max(48, break + 6), …, 132)` ticks, where the break is the first post-release tick more than 4° off the attack axis.
  - Two bluish wingtip glows over the last 120 ms.
  - Then a 17 u white-pink star with a lavender rim and 6–10 rays; gone after 480 ms.
- Camera-aware trimming. This only ever shortens the window, and only where the camera cannot see it:
  - If the warp-in point is off screen, the fighter warps in where it first enters the view, but no later than 21 ticks before release.
  - If the warp-out point is off screen, the fighter warps out where it leaves the view, but no earlier than 30 ticks after release.
  - A fighter whose release is off screen flies in from the edge with no flash, as the GIF's F2 and F4 do. Warping in after the release would show the bomb falling before its fighter, so I tried that and reverted it.
- Visibility: `a.object.visible = t ≥ tIn && t < tOut`.
- Sound: `game.sound.warpIn()`, `flyby(window, releaseAfterWarpIn)` and `warpOut()` are called from `step()` in sim time, each wrapped in try/catch.

### Bomb and fighter look (SPEC 1.8.4)
- The bomb is drawn at 1.8× its OBJ size (scale 18). The laser is hidden and there is no trail.
  - Its material is darkened to (0.10, 0.075, 0.06), with metalness 0.15 and roughness 0.7, so it reads as (0.22, 0.16, 0.12) in sunlight.
- Over 200 ms the bomb turns tail-on to the camera: nose = view ray + 0.45 down, then spun by a seeded angle.
  - From the 56° camera this reads as the GIF's four-fin cross. Pointed straight down, it read as a finned capsule.
- The fighters' shared materials are darkened to (0.42, 0.36, 0.33) with emissive 0.12.
  - The team-colour tint is set to old × 0.25 + (0.11, 0.08, 0.07) through the `onBeforeCompile` closure, so no recompile happens.
  - Everything is restored in `disable()` and re-applied after a re-enable.

### Camera (SPEC 1.10, 5.1 items 4 and 7)
- At `createLayer()`: `stage.setView({ phi: 56, theta: 0, radius: 340, fov: 27, target: {0, 0}, snap: true, asDefault: true })`.
  `setView` takes degrees. Orbit, wheel, pan and C (in `scene.js`) are untouched.
- Impact thump: 0.4 u peak, (1 − ms/150)² × cos(2π·ms/55), mostly downward with a ±0.35 seeded sideways part.
  - Capped at 0.8 u and written to `stage.cameraOffset`.
  - It is a closed form of render time and the impact `t0`. `SHAKE_U = 0` gives the strict SC2 look.

## Deviations from SPEC (and why)

| SPEC | Ours | Why |
|---|---|---|
| Pearl `cover` 0 (additive) | `cover` 0.6 plus an additive orange halo | With additive blending the tone curve keeps hue, so stacked pearls turned peach and vanished over soot. Alpha-over keeps the warm-white centre (about (255, 232, 186) over the GIF floor). |
| Nozzle glow 4.2 → 6.6 → 1.4 u | 6.7 → 10.5 → 2.2 u (× 1.6) | Those are m3 sprite sizes. The GLOW cell's visible disc is about 0.45 w, so 1.6× gives the GIF's 10–12 px hot spot. |
| Flare: GLOW ball with a rim, all additive | FUME lumpy puffs, alpha-over while white, orange fringe underneath, additive and eroding once lavender | Additive white over orange read as a beige smudge. |
| Bomb orientation (unspecified) | Tail-on to the camera with a 0.45 down tilt | This reads as the GIF's cross. Nose-down read as a capsule. |
| Warp window fixed by the path | Trimmed to the frame edge, only off screen | Arrivals and departures flash on screen as in the GIF, and nothing the camera sees of the run is cut. |
| Warp-out at +0.8 s | +0.783 to +0.867 s at Level (break detection with a 6-tick lag) | The break turn is visible before the star. |

## Measurements (live tree, desert ground, 2026-11-15)

| Check | Result |
|---|---|
| Captures (squadron, squadron LOW, Level, Toss, Dive-Glide, Dive-Level, `--fxonly aircraft,camera,old`) | Exit 0. No page errors from my files. |
| Programs | Equal before and after the strike: 25 → 25 HIGH, 42 → 42 LOW. No GPU resource is created after init. |
| Draw calls, squadron | Peak 71 HIGH (budget 85), 32 LOW. |
| Warp windows (relative to release), squadron Level | In −0.600 s for all five; out +0.783 / +0.867 s. |
| Squadron impact ticks | 299, 347, 390, 421, 489, i.e. +0/48/91/122/190 exactly. |
| Squadron misses | 3e-14 to 1.2e-13 u. |
| Aircraft 0 impact screen point | (193.6, 169.5) GIF px; S1 is (193, 170). |
| Squadron headings | Azimuths −52.9°, −57.6°, −56.3°, −52.4°, −55.0°: the mean ±2.7°. |
| Pearls on screen | About 5 bright plus 2–3 fading per engine (SPEC: 5 + 1). |
| Bomb on screen | About 20 GIF px across at release (SPEC: 21 × 19). |
| Tests | `node tools/test_accuracy.mjs` PASS; `node tools/test_smoothness.mjs` PASS. |

Final sheets are under `C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/build/aircraft/final/`:
- `final_vs_sc2.png`: SPEC 3.8 command against `-RefImpact 16`.
- `final_follow.png`: follow cam at −1420 … +80.
- `final_low.png`: LOW.

## Known gaps
- **Framing (physics is frozen).** Level flies at 100 u with an 850 ms fall; SC2 flies at 37.5 u.
  - So aircraft 0's release and warp-in fall off screen in the GIF framing.
  - Its fighter is visible about 0.3 s earlier and higher on screen than in the GIF. At +0 the GIF still shows the fighter over the column; ours has already left the top of the frame.
  - `FX_SCALE` / owner question 1 is the lever for this, not this layer.
- **Egress speed.** Egress accelerates to 1.6× (`flightPaths.js`), so the pearl gaps stretch after the break. The GIF's speed looks constant.
- **Bomb fins.** Fixed in round 3 with five dark lobe sprites (see the end of this file).
- **Pearl count.** Round 3: one pearl per 5 u of flight with a speed-scaled life (see the end of this file).
- **Pearl tuning.** Tuned over GROUND's desert. On grass they read slightly paler.

## Requests
- **INTEGRATION (`effects.js` Reticle `sc2`):** the squadron rings are thinner and fainter than the GIF's.
  - Please make the outer band look like 2.5 u at α 0.55 on screen, reading about +60 R over the floor.
  - Please add the faint pink haze inside the ring.
- **AUDIO:** done, thank you. `flyby` now gets `relSec` = (release − warp-in) / 60 as its second argument.
  - This varies with the path: 0.6 s at Level, earlier for dives with a pivot, shorter when the warp-in is trimmed.
- **GROUND:** keep the sun from the upper-left so fighter shadows fall down-right (SPEC 1.8.4). The desert default is what the pearls are tuned on.
- **Orchestrator / owner:**
  - Altitude versus `FX_SCALE` (gap 1).
  - The 1.6× egress speed-up against the GIF's constant speed (gap 2).
  - Both are outside AIRCRAFT's files and frozen by the rules.

## Refine round 3 (2026-11-15, evening): the judges' round-2 findings

Files: `js/vfx/aircraftFx.js` only (`cameraFx.js` and `squadron.js` unchanged). Built in `aircraftFx.wip.js` and
copied to the live file after clean captures; the two are identical now. Captures, sheets and the measuring
scripts (`dlav.mjs`, `blobs.mjs`, `lav.mjs`, `pearl.mjs`, `cs.mjs`) are under
`C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/build/aircraft/r3/`
(`before/` = the round-2 live file, `v1` … `v6` = steps, `final/` = the live tree after the swap).
"GIF px" below = our 1050 × 658 capture px / 2.

Debug aid (draws only): `globalThis.__acfxOff = ['pearls', 'nglow', 'flare', 'streaks', 'warpIn', 'warpOut', 'lobes']`
skips those pieces, so a capture with `--eval` gives a clean background to diff one piece against.
`stats().windows[i].burst` is the arrival-burst time in s after the release (null: none).

### 1. Release flare (high): fixed
- One anchor (the nozzle midpoint at release tick − 6) plus two smaller puffs from ticks rt − 5 and rt − 4
  (scale 1, 0.85, 0.7), each left where it was born. About 10 u at once, a ~13 × 10 u teardrop by +60 ms.
- Core: the analytic soft disc, white-hot (1.6, 1.58, 1.54), alpha-over to +100 ms, then additive (cover 1 → 0.35
  by +170 ms), lavender (0.80, 0.81, 0.93) by +210 ms, alpha 0 at +250 ms. Orange rim (0.95, 0.62, 0.34) under it,
  shifted 2.2 u aft, gone by +190 ms.
- Then an irregular lavender cloud: 4 SMOKE puffs (soft fbm rims; erode at most 0.3, late), colour
  (0.66, 0.69, 0.90) at cover 0.6, alpha 0.62 at +130 → 0.5 at +260 → 0 at +570 ms; 5–7 short sparkle rays
  (3.5–6 u) from +100 to +330 ms (GIF f7–f9); from +230 ms, 3 speckled late FUME frames (0.72, 0.80, 1.15) at
  cover 0.8 (bluer, because the floor that still shows through is warm sand). Gone at +580 ms. No hard disc rims
  any more (round 2's grey discs).
- Measured on F5's flare (`--squadron 1 --cam sc2`, labels 2240–2720 = flare age +43 … +523 ms), on the pixels
  that differ from the same run with `__acfxOff=['flare']`. GIF: F1, f4–f16, region (35–105, 205–265), the same
  thresholds (lum195 = lum ≥ 195; lav = lum ≥ 180 and B ≥ R + 3):

  | age (ms) | GIF lum195 / lav | round 2 (judge) | round-3 start (wip v8) lum195 / lav | **final** lum195 / lav |
  |---|---|---|---|---|
  | 43 | ~700 / ~10 | – | 767 / 0 | **607 / 0** |
  | 83 | ~930 / ~80 | – | 1126 / 0 | **889 / 1** |
  | 123 | ~900 / ~175 | – | 1212 / 0 | **897 / 191** |
  | 163 | ~720 / ~280 | – | 1099 / 267 | **745 / 265** |
  | 203 | ~590 / ~370 | comet 81 × 28 px, lum ≥ 225 1326 px, (243–250, 234–245, 226–239) | 960 / 466 | **571 / 253** |
  | 243 | ~480 / ~380 | (240, 232, 229) at age 250: R > B | 840 / 667 | **405 / 297** |
  | 283 | ~400 / ~360 | – | 772 / 556 | **364 / 387** |
  | 363 | ~140 / ~240 | – | 371 / 279 | **273 / 362** |
  | 443 | ~100 / ~140 | – | 11 / 4 | **1 / 66** |
  | 523 | ~14 / ~69 | grey hard-rimmed discs (147, 130, 122) | 0 / 0 | **0 / 0** |

  Lavender pixels: final (196–227, 192–218, 227–246) vs GIF (186–203, 188–206, 216–230). lum195 box 29 × 30 →
  38 × 37 → 25 × 24 GIF px (GIF 33 × 36 → 41 × 42 → 28 × 23). The white phase, its size and the lavender turn now
  match; the speckled tail ends ~80 ms before the GIF's faint remnant. Zooms: `v5/flare_zoom.png` against
  `gif_flare.png` and `g1.png` (GIF f5, f7, f9, f12 at 4×).

### 2. Pearl trail length and rows (medium): fixed
- Births by distance: one pearl every 5.0 u of nozzle travel (cumulative path distance from the cloned mover), so
  the gaps no longer stretch when the egress speeds up. Life = 6.5 × 5 u / speed at the birth tick, clamped
  120–230 ms; the fade keys are read on a nominal 230 ms life, so every speed shows the same 5 + 1 pattern behind
  the nozzle glow. NOZZLES x ±2 → ±1.3 u.
- +400 ms, F2 in egress over the light floor (`blobs.mjs` against `__acfxOff=['pearls','nglow']`):
  - before: 9 discs in a two-row zig-zag from the glow to 88 GIF px, rows **12 GIF px** apart (judge: 12.8);
  - after: glow + 3 bright pairs (+81 … +91 lum over the floor) + 1 fading (+53 … +67) + 1 faint (+35), rows
    **7.8 GIF px** apart (GIF 6–9), ~28 u long. On screen that is 76–94 GIF px, not the GIF's 64, because our
    fighter flies at 100 u and renders ~1.45× the GIF fighter's size (2640 vs 1085–1240 dark GIF px). Relative
    to the fighter it is 1.35 lengths (GIF 1.33).
- Nozzle glow 1.6× → 1.33× SPEC (it read ~20 GIF px with the first pearls on it; GIF f76: 12–15 px).

### 3. Pearl colour (medium): fixed
- Kept the alpha-over core (cover 0.6, see Deviations) and used the PEARL cell's heat channel (heatK 0.45) so each
  pearl has a hotter centre. An additive white-hot centre (GLOW, 2 × core, (0.40, 0.38, 0.33)) sits on pearls
  younger than 140 ms nominal. The orange GLOW halo is at 0.5× alpha, colour (0.50, 0.33, 0.15) → (0.36, 0.19, 0.06).
- +400 ms (`pearl.mjs`, pixels > floor + 25): before cores (247, 215, 166), rims (217, 186, 148); after cores
  **(246, 221, 180)**, rims **(209, 185, 153)**; GIF f76 cores (233, 211, 164), rims (217, 179, 142). Bright-pair
  means after (240–242, 212–215, 168–171), before (241–244, 204–209, 156–159); the judge's GIF target is
  (229, 210, 162). B is up 12 and G up 6; the core is now a little whiter than the GIF's, the rims a little less orange.

### 4. Plume size and warp-out star (medium): fixed
- Plume: see 1 (lum195 box 29–38 GIF px, i.e. 11–14 u at 0.375 u/px; lavender by +160–200 ms; gone by +580 ms).
- Warp-out star: 3–4 u wingtip glows for the last 120 ms, then a soft spiky star: a 0.55 w core GLOW (pink
  (0.94, 0.72, 0.69) × 1.2 for the first 60 ms, then (1.1, 1.12, 1.25); only this ~5 u centre goes over 1), a rim
  glow (0.80, 0.86, 0.95) × 0.38, STAR6 at 0.8 w, 6–10 rays of 3.5–6 u at 0.75 alpha, and a faint lavender SMOKE
  fuzz under it (the GIF's fuzzy spiky blob). Alpha 1 → 0 over 480 ms.
- Level: lum195 **362 / 370 / 248 / 111 GIF px at +160 / +240 / +360 / +480, box 25 × 25** (round 2: 575 / 442 / 115
  at +40 / +200 / +360, box 27 × 31, 1550 clipped capture px). Zoom: `v4/star.png` vs `v3/gstar.png` (GIF f19–f25).
  It still reads warm-white over sand, (244, 223, 219); the GIF's F1 region is (198–210, 216–220, 228–234) over the
  red column glow.

### 5. Warp-out timing at Level (low): fixed
- `jOut = max(the old rule, fall + 9)`: never before the fighter's own bomb has hit + 150 ms. Level: out
  +0.867 → **+1.000 s** after the release = impact + 150 ms; the wingtip glows start at impact + 2 ticks (+33 ms).
- The edge trim stays: a fighter that left the frame earlier is hidden from there on, and its star fires at the
  point where it left, at that later time.
- Squadron: all five out at +1.000 s. Dive-Glide +0.817, Dive-Level +0.800, Toss +1.983 (the older rules win there).
- `final/sheet_lvl_vs_f16.png`: F1 stays visible over the column to +120 and its star appears at +160, as the GIF's f20.

### 6. Arrival burst at the frame edge (low): fixed
- The window is recomputed with the render camera at the fighter's first `update()` (the harness and the player
  may move the camera after the click).
- When the warp-in point is off screen and the fighter only enters the view after rt − 21, it still warps in off
  screen as before, but its burst now fires where it crosses the frame edge: 2 ticks later, 6 u behind it, half
  cut by the edge and clear of the hull. The burst's outer glow and rays are bluer than LAV because they add over
  warm sand.
- Squadron bursts at +0.283 / +0.217 / −0.100 / +0.167 / −0.233 s after each release (F1 … F5), Level +0.600; all at
  the left or bottom-left edge (`v4/ibz.png`, `v4/ibz2.png`).
- Footprint (diff against `__acfxOff=['warpIn']`): lavender 43–183 GIF px, (220–235, 221–232, 234–241). GIF F5
  f72–f76: 73–99 px, (186–203, 190–211, 219–229). Ours is whiter and larger (19 u at our scale) and has the WARP
  cell's arcs, as the GIF does.

### 7. Bomb (low): fixed
- Five alpha-over ROCK sprites per bomb in the SPARK batch, (0.22, 0.16, 0.12): a centre puff of radius 2.4 u
  (× 0.72, darker) and 4 lobes of radius 1.6 u, 2.6 u out along the fin diagonals, rolled with the bomb.
- They are pulled **5 u** toward the camera, not 0.5 u. The tail-on mesh is 9.6 u deep, and with 0.5 u the column
  billows in front of the mesh showed through it as a bright cross inside a dark outline (`v6/b1.png`, left).
  The mesh is unchanged at scale 18.
- +1200 ms over the S2 column: dark area 312 → **976 capture px = 244 GIF px** (GIF f8: 259–284). Lobes
  **(56, 41, 31)** = the GIF bomb mean (57, 41, 31); hub (40, 30, 22). Over the floor at +340: a chunky starfish
  (`v6/b3.png`).

### Checks
- Every capture exited 0 with no page errors: squadron (sc2, SPEC 3.8 times, follow), Level, Toss, Dive-Glide 45°,
  Dive-Level, squadron LOW. Programs 25 → 25 HIGH, 42 → 42 LOW. Squadron draw calls 53–68 (budget 85).
- `node tools/test_accuracy.mjs` PASS, `node tools/test_smoothness.mjs` PASS.
- No Math.random and no clock: births come from the path's precomputed distance table, everything else from render
  time and the spawn's t0. The window depends on the render camera at the first update (before: the spawn camera).
- Sheets: `final/sheet_sq_vs_f16.png`, `final/sheet_lvl_vs_f16.png` (compare.ps1; needs `-ExecutionPolicy Bypass`
  on this machine), `v5/sheet_spec_vs_f16.png` (SPEC 3.8 times), `before/sheet_sq_before.png`.

### Still open
- The altitude gap (100 u vs SC2's 37.5 u) makes the fighter, pearls and flare ~1.45× the GIF's size on screen.
  Only FX_SCALE / the owner's question 1 changes that.
- The flare's last speckles are gone ~80 ms before the GIF's faint remnant. The arrival burst and the warp-out star
  read whiter or warmer than the GIF's lavender over our sand.

## Refine round 4 (2026-11-20): the judges' round-3 findings

Files: `js/vfx/aircraftFx.js` only (`cameraFx.js` and `squadron.js` unchanged). Built in `aircraftFx.wip.js`, captured
through `--swap`, then copied to the live file; live and wip are identical now. An earlier, interrupted attempt had
already put the height compression and the later warp-out in that wip. I checked both and kept them.
Captures, sheets and scripts are under
`C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/build/aircraft/r4/`:
- `before/` = the round-3 live file;
- `w1` … `w6` = the steps;
- `final/` = the live tree after the swap (`NOSWAP=1`).

Scripts in the same folder:
- `dark.mjs`: dark components, for fighter and shadow positions;
- `diff.mjs` and `blobs.mjs`: the footprint of one piece, against the same run with that piece off through `__acfxOff`;
- `reg.mjs`: region statistics;
- `montage.mjs`: zooms.

"GIF px" = capture px / 2. The other roles were publishing during this run, so the ground and the column differ between
`before/` and `final/`.

### 1. Level fighters drawn too high (high): fixed (needs sign-off, see Requests)
- **Draw-only height compression for Level.** `LEVEL_DRAW_K = 37.5 / 100` applies to Level and squadron Level only. It is 1
  for Dive-Level, Dive-Glide and Toss.
  - In `update()`, `aircraft.render()` and `bomb.render()` have already written the sim pose. The layer then multiplies the
    fighter's and its bomb's `object.position.y` by K.
  - The layer's own sprites follow, because two things are stored at the drawn height: the path track (warp window,
    flare, bursts, star) and the nozzle samples (pearls).
  - y = 0 maps to 0, so the impact point, tick and miss do not move. Physics, paths and the release solver are untouched.
  - A bomb that was not rendered this frame (`game._released`) still holds last frame's drawn y. The layer recognises it
    by that value and does not scale it twice.
  - `disable()` puts the sim y back.
  - Debug: `globalThis.__acfxK = <0..1>` overrides K at spawn and release. `stats().windows[i].k` reports it.
- **Warp-out:** `afterImpact` 9 → 16 ticks, so the star never fires before the fighter's own impact + 267 ms. The edge trim
  is kept.
  - Level: out +1.000 → **+1.117 s** after the release.
  - Dive-Level: +0.800 → +0.867 s.
  - Dive-Glide (+0.817 s) and Toss (+1.983 s) are unchanged: their older rules win.
- Measured on the squadron (`--squadron 1 --cam sc2`), aircraft 0 (F1):

  | | before (round-3 live) | after (live) | GIF |
  |---|---|---|---|
  | F1 at −280 ms | (113, 72) | **(139, 170)** | f009 ≈ (130, 155) |
  | F1 at −120 ms | (180, 20) | **(185, 126)** | f012 ≈ (160, 110) |
  | F1 at 0 ms | off the top edge | **(223, 99)** | f016 ≈ (192, 42) |
  | F1 at +120 ms | – | **(253, 71)** | f019 ≈ (215, 15) |
  | F1 at +200 ms | – | **(278, 52)** | – |
  | F1 on screen | −567 … −60 ms | **−717 ms** (enters at the bottom-left corner) … **+267 ms** (star) | ≈ −800 … +260 ms |
  | Dark silhouette (lum < 60) | 1499 GIF px, box 68 × 63 | **1078 GIF px, box 56 × 55** | 1085 (lum < 80), span 61–68 |
  | Shadow offset from the fighter | ≈ (+330, +190), off frame | **(+135, +80) at 0 ms, (+132, +82) at +120 ms** | (+148, +81) |

  - Entries:
    - F1 and F5: the bottom-left corner.
    - F2 and F3: across the bottom edge at x 116–160.
    - F4: across the bottom edge at x 205–250.
    - GIF: the lanes cross y = 329 at x 0–213.
  - Arrival bursts, in s after each fighter's release (F1 … F5): +0.133 / +0.400 / +0.100 / +0.367 / −0.383.
    Before: +0.283 / +0.217 / −0.100 / +0.167 / −0.233.
  - What still differs: at impact our F1 is beside the column top, not over it, and it is banking. The Level path starts
    its break turn 100 u after the release, i.e. 27 u before the target (`flightPaths.js`, frozen). The GIF's F1 flies
    straight on.
  - Sheets:
    - `final/sheet_sq_vs_f16.png`: 16 pairs, −670 … +3200 ms.
    - `final/sheet_lvl_vs_f16.png`: single Level strike, anchor 1. Compare it with `final/sheet_lvl_before_vs_f16.png`.
  - Tracks: `final/f1_track.png` and `final/f1_track_before.png`, against `final/gif_f1_track.png` (f003, f007, f009,
    f012, f014, f016, f019, f022).
- **Bomb lobes (new, a side effect of the compression).** The drawn bomb now stays under its fighter for longer.
  - The lobes' 5 u pull toward the camera drew them over the fuselage as brown blotches (`w1_burst.png`, tiles 1–2).
  - The pull now ramps from 0.3 u to 5 u as the drawn bomb-to-fighter distance goes from 6 u to 14 u.
  - Near the fighter, the depth test now hides the lobes as it hides the mesh (`w2_burst.png`).
  - Away from the fighter (over the columns) they keep the full 5 u pull.

### 2. Drop cue seen for 1 of 5 fighters (medium): not fixed (physics). Owner question added under Requests
- I did not fake a flare at the frame edge. The edge burst stays.
- With the compression, the release points are drawn lower on screen. F3's half-visible flare from round 3 is now off
  screen too.
- Only F5's flare is on screen, because F5's warp-in is on screen.

### 3. Pearl colour over sand (low): fixed
- Changes for young pearls (under 100 ms nominal):

  | | before | after |
  |---|---|---|
  | cover | 0.6 | **0.85** |
  | core colour | (0.72, 0.65, 0.51) | **(0.815, 0.78, 0.71)** |
  | orange halo alpha | 0.5× | **0.35×** |

- Each value eases back to the old one by 145 ms, so the cooling tail is unchanged.
- Bright pixels (lum > 195) along F1's trail at −280 ms, the judge's measure:

  | Measure | before | after |
  |---|---|---|
  | Mean in the judge's region | (239, 201, 147) | **(240, 212, 170)** |
  | Mean over the pixels that differ from `__acfxOff=['pearls','nglow']` | (243, 207, 154) | (240, 212, 169) |
  | F5 at +2400 ms (its lavender flare is in the region) | (242, 211, 175) | (239, 214, 186) |

  - Target: (236, 212, 172). GIF pearl cores: (233–242, 208–221, 165–184).
- Zoom: `final/pearls_before_after_gif.png` (before, after, GIF f009).

### 4. Arrival burst too warm and large (low): fixed
- Size: 19 → **17 u**.
- HDR core (1.6, 1.6, 1.7): the sprite is 0.65 W wide, so its bright disc is about 0.3 W.
- Halo: drawn first and mostly alpha-over (cover 0.8). Colour (0.66, 0.74, 1.05), 1.45 W wide, alpha 0.65 × (1 − u).
  Warm sand under it reads lavender.
- STAR6 and the rays: (0.80, 0.83, 0.95) at 0.8× alpha.
- The WARP-cell arcs are kept.
- An edge burst now fires 3 ticks (was 2) after the fighter's origin crosses the frame edge. Its centre sits about
  1.5 u inside the frame instead of on the edge.
- Footprint: the pixels that differ from the same run with `__acfxOff=['warpIn']`. Ages are taken from the meta.
  lum195 = pixels with lum ≥ 195; lav = pixels with B > R + 8.

  | Burst | age | lum195 (GIF px) | mean | lav (GIF px) |
  |---|---|---|---|---|
  | before: F1 (judge) | 127 ms | 526 | (239, 214, 194) | – |
  | F1 (bottom-left corner), first frame | 61 ms | **270** | (227, 218, 219) | 95 |
  | F1 (bottom-left corner), second frame | 128 ms | **236** | (220, 216, 224) | 124 |
  | F2 (bottom edge) | 100 ms | **369** | (234, 226, 229) | 97 |
  | F3 (bottom edge) | 100 ms | **352** | (235, 227, 230) | 72 |
  | F4 (bottom edge) | 100 ms | **277** | (233, 227, 230) | 105 |
  | F5 (bottom-left corner) | 127 ms | **144** | (219, 215, 220) | 59 |
  | GIF F5 f072–f074, region (0–90, 270–329), pearls included | – | 344–484 | (225–228, 212–214, 191–204) | 73–98 |
  | GIF F5 f072–f075, burst only, region (0–50, 290–329) | – | 204–227 | (221–225, 216–219, 226–229) | 72–104 |

  - Measured on `w6/`, which has the final parameters, served through `--swap`.
  - Zooms:
    - `final/burst_f1_vs_gif.png`: the round-3 burst on the compressed fighter (`w1`), ours at ages 61 and 128 ms, GIF f073.
    - `final/burst_f2f3.png`: the F2 and F3 bursts.
  - The GIF's burst is softer and more diffuse. At the bottom edge (F2–F4) ours is still a compact white ball with rays.

### Checks (live tree, `final/`)
- Every capture exited 0 with no page errors:
  - squadron, sc2 camera;
  - single Level strike, anchor 1;
  - Toss;
  - Dive-Glide 45°;
  - Dive-Level;
  - squadron, LOW quality;
  - squadron, follow camera.
- Shader programs: 25 → 25 at HIGH, 42 → 42 at LOW.
- Draw calls: squadron 53–68 (budget 85), LOW 26–29.
- Misses: 3e-14 to 1.2e-13 u. Squadron impact ticks are unchanged: 299, 347, 390, 421, 489.
- Toss, Dive-Glide and Dive-Level draw as before, because K = 1 for them (`final/misc.png`).
- `node tools/test_accuracy.mjs`: PASS. `node tools/test_smoothness.mjs`: PASS.
- No Math.random, no clock, and no GPU resource created after init.
  - K is a constant per event.
  - The height scaling uses only the pose that `render()` wrote in the same frame.

### Still open
- The round-3 "Still open" altitude gap is closed for Level by the compression. The dives and Toss still fly at their sim
  heights.
- The Level break turn (a frozen path) puts F1 beside its column at impact instead of over it.
- Flare and drop cue: see issue 2.
- The harness's follow camera aims 62.5 u above a drawn Level fighter (see Requests).

### Requests (round 4)
- **Orchestrator / owner: sign-off for `LEVEL_DRAW_K` (draw-only height, Level only).**
  - Drawn height no longer equals sim height for Level fighters and their bombs.
  - Known consequences:
    - The "Flight paths" lines and the predicted bomb arc are still drawn at sim height (`aircraft.js`, frozen; off by
      default), so they no longer line up with a Level fighter.
    - A Level bomb falls 37.5 drawn u in the sim's 850 ms, so the fall looks slower.
    - The harness's follow camera (see the INTEGRATION request below).
  - To revert: set `LEVEL_DRAW_K = 1` (one constant in `aircraftFx.js`).
- **Owner question: the drop cue for Level squadrons (judge round 3, issue 2).**
  - Release to impact takes 850 ms at 150 u/s (release tick 248, impact tick 299). That is a **127 u release lead**,
    against the GIF's 25–60 u.
  - The frame's bottom edge is at z = +84.7 u from the screen centre.
  - So F1–F4 release below or left of the frame. Their bursts fire +0.100 … +0.400 s after the release, and only F5's
    flare is seen. The GIF shows F1's, F2's and F5's flares.
  - Options:
    - (a) Fly Level at a sim height of 37.5 u. The fall becomes 0.52 s and the lead 78 u, which puts F1's release about
      18 u inside the bottom edge and F2's at the edge. This changes physics and paths, which are frozen, and
      `LEVEL_DRAW_K` would go back to 1.
    - (b) Fly the squadron on Dive-Glide 30°. The fall is 350 ms, matching the GIF's 240–400 ms. It is one argument in
      `squadron.js` or the game's default, but it changes the profile, so it needs the owner.
    - (c) Keep things as they are.
- **INTEGRATION (`tools/harness/capture.mjs`, the `follow` preset):** the preset reads `lead.object.position` in
  `updateCamera`, before `fx.update()` scales y, so it aims at the sim height. Please multiply `p.y` by the aircraft
  layer's `stats().windows[0].k` (0.375 for Level, 1 otherwise), or read the position after `fx.update()`.

## Refine round 5 (2026-11-20, afternoon): the judges' round-4 findings

Files: `js/vfx/aircraftFx.js` and `js/entities/squadron.js` (`cameraFx.js` unchanged). Built in `aircraftFx.wip.js` and
`squadron.wip.js`, captured through `--swap` (both), then copied over the live files; each wip is identical to its live
file now. Captures, sheets and scripts:
`C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/build/aircraft/r5/`
(`v1` … `v10` = steps, `final/` = the live tree after the copy, `NOSWAP=1`; "before" = `round4/` from the judges' run).
Scripts there: `sil.mjs` (fighter or bomb silhouette = pixels darker than the same run with `__acfxOff=['plane']` or
`['bomb']`), `bright.mjs` (lum ≥ 200 components), `diff.mjs` / `blobs.mjs` (footprint of one piece against the same run
with that piece off), `crops.mjs` / `montage.mjs` (zooms). "GIF px" = capture px / 2. All squadron numbers are
`--squadron 1 --cam sc2`.

New debug switches (draw only): `__acfxOff` also takes `'plane'` and `'bomb'` (hide the fighter / bomb meshes, so a
diff isolates them); `globalThis.__acfxOnTop = false` keeps the old draw order (read at spawn).

### 1. Knife-edge bank at impact (high): fixed; target partly met
- Level (K < 1) only: after `aircraft.render()` the layer rebuilds the drawn quaternion: nose kept, roll from wings level
  = clamp(sim roll x 0.2, ±12°) (`ROLL_K`, `ROLL_MAX`, `levelRoll()`). The nozzle samples for the pearls use the same
  drawn attitude. Idempotent per frame (a stored copy), undone in `disable()`.
- With the new lane (issue 2) F1 crosses its column's top lobe at its own impact, and the front billows then hid it
  (v4: ~100 GIF px visible at +0). **Fighters are now drawn after the strike sprites** (`PLANE_ORDER` = 23, the shared
  fighter materials in the transparent list at opacity 1; restored in `disable()`), as SC2 draws air units over its
  ground explosions (GIF f16 F1, f56 F3). Programs stay 25 → 25 (HIGH) and 42 → 42 (LOW). Zoom: `v6/ontop.png`
  (left: on top; right: the old order).
- Silhouette (`sil.mjs`, GIF px, darker by ≥ 25 lum than the plane-off run):

  | | before (judge, r4) | after | target / GIF |
  |---|---|---|---|
  | F1 at +0 | 478 px, 22 x 51 (knife edge) | **846 px (lum < 80: 724), 59 x 45** | ≥ 900 px, ≥ 50 x 50 |
  | F1 at +60 / +120 / +200 | – | 811 / 787 / 703 px, 58 x 44 / 57 x 43 / 56 x 41 | GIF span 61–68 |
  | F2 at +800 | 20 x 56 | **996 px, 56 x 54** | |
  | F3 at +1410, F4 at +2000 | – | 843 px 55 x 46, 1046 px 59 x 55 | |
  | F5 at +3200 | 14 x 35 | 329 px, 54 x 19 (leaving the top edge, cut) | |

  The arrowhead is now spread at every impact. F1 at +0 is 54 px short of 900 because it is 20 px lower on screen than
  the GIF's (issue 2) and partly lit by the column.

### 2. Break turn to the east (high): fixed; position target partly met
- `squadron.js`: the scripted break draw `head[3]` 0.75 → **0.25** (break side −1, west, by 45°). Impact ticks and misses
  do not change (the break comes after the release): 303 / 351 / 394 / 425 / 493 = +0 / 48 / 91 / 122 / 190 ticks,
  misses 1.7e-14 … 9.2e-14 u.
- `aircraftFx.js`, the warp-out window: the out-edge test is tighter (NDC 0.93 / 0.88, was 0.99 / 0.985), so a star at
  the frame edge shows whole (~18–20 GIF px inside, GIF F3 f60–f64: centre 27 px from the top); and a fighter still in
  view at its warp-out flies on to that edge and warps out there if it gets there within `edgeMore` = 18 ticks (GIF:
  fighters leave 240–480 ms after their own impact). Windows (s after each release): out 1.117 / 1.300 / 1.117 / 1.300 /
  1.117.
- F1 track (GIF px): −600 (88, 284), −450 (120, 232), −280 (154, 177), −120 (184, 125), **0 (201, 90)**, +60 (209, 69),
  +120 (215, 54), +200 (223, 30), star at +267 at **(225, 20) on the top edge**. Before: 0 (227, 100), +200 (278, 52),
  star (302, 36) at +400. GIF: f16 (192, 42), exit at the top at x 224–230 (f22–f23).
- Stars on the top edge for F1–F4 (GIF px): (225, 20), (351, 25), (363, 21), (431, 21); F5 leaves at the top edge by
  its own column (+3434). Before: F4's star at (444, 97) mid-frame.
- Target "(195–235, 35–70) at +0": x met, y 20 px low. Our fighter is ~25 u behind the GIF's along its lane at impact
  (Level release lead 127 u, physics frozen; see the owner question in round 4); the warp-out at the top edge by
  +267 ms is met.

### 3. No drop cue for F1–F4 (high): fixed
- Level (K < 1): the flare (anchor + 2 puffs, unchanged look) now starts at tick `jA` = release + max(the tick the drawn
  bomb is `CUE.sep` = 3 u below its fighter, fall − `CUE.before` = 31 ticks) = release + 20 ticks = **517 ms before the
  impact** (GIF F1: the teardrop starts ~520 ms before its impact, f3–f4). The judge's 3 u rule alone gives release + 14
  ticks (−617 ms); I used the GIF's time to impact because our F1 reaches the GIF's flare spot ~100 ms later than the
  GIF's F1. Puffs at the drawn nozzle midpoint, left in world space; the twin streaks follow the flare (`tStreak`). For
  every Level fighter, release on screen or not (the drawn bomb only separates ~250 ms after the sim release anyway).
- F1, lum ≥ 195 in a box round our flare (GIF px; GIF in (50–110, 195–255)):

  | ms | −500 | −460 | −450 | −400 | −280 | −120 |
  |---|---|---|---|---|---|---|
  | ours | 565 | 728 | 788 | 857 | 533 (lavender 379) | 144 (lavender 221) |
  | GIF | f4 518 | f5 827 | f6 978 | f7 998 | f9 539 | f12 162 |

  Zooms: `v4/flare.png` (ours −500 / −460 / −400 / −280) against `v4/flareg.png` (GIF f4 / f5 / f7 / f9). Our flare
  sits ~35 px right and ~20 px below the GIF's because F1's lane does (issue 2); inside the judge's fixed box it is
  only 77–130 px.

### 4. Pearls too short, glow too big (medium): fixed
- Young values (cover 0.85, the warm-white core, halo 0.35 x) and now also the PEARL flipbook frame and the hot centre
  are held flat to 100 ms nominal and ease to the cooling values by 165 ms (was: frame and hot centre from 0, the rest
  by 145 ms). Core clamp 2–3.3 → **2.8–4.4 u**. Young core colour (0.815, 0.78, 0.71) → (0.815, 0.75, 0.61) (whiter
  than the GIF's otherwise). Rows ±1.3 → ±1.5 u and hot centre 2.0 → 1.7 x the core, so the two pearls of a pair stay
  apart. Nozzle hot spot 1.33 x → **0.9 x** SPEC, its two puffs at x = ±0.6 u so they merge into one spot.
- `bright.mjs`, lum ≥ 200, GIF px:

  | | glow | pair 1 | pair 2 | pair 3 | pair 4 |
  |---|---|---|---|---|---|
  | before, sq −280 (judge) | 96 | 14–16 | 8 | 1–1.5 | – |
  | before, sq +2400 (F5) | 158 (19 x 17.5) | 13–16 | 4 | – | – |
  | **after, sq −280 (F1)** | **70** (11.5 x 8.5) | 20 / 22 | 22 / 23 | 17 / 19 | 3 / 5 |
  | **after, sq +2400 (F5)** | **67** (11.5 x 10) | 21 / 22 | 22 / 24 | 22 / 22 | 15 / 15 |
  | GIF f74 / f75 | 64–68 (15 x 12) | 24–27 | 18–23 | 15–21 | 4–6 |

  Pearl colour (240–242, 214–221, 172–182); GIF (229–235, 207–213, 155–172). Zoom: `v3/pearls.png` (an earlier step).

### 5. Warp-out star small and blue-white (medium): fixed
- 17 → **28 u**, growing from 0.75 x to 1 over the first 240 ms; a soft halo 1.6 W at alpha 0.5; core (1.0, 0.90, 0.93),
  rim (0.82, 0.84, 0.95), pink-lavender fuzz; 6–10 rays at 0.5 alpha (scaled with the star); life 480 → 560 ms.
- lum ≥ 195 against the same run with `warpOut` off, GIF px, at ages 80 / 160 / 240 ms: F1 395 / 538 / 621, F2 474 / 618 /
  695, F3 396 / – / 563, F4 451 / 587 / 659; means (239–243, 219–223, 221–232), R − B = 10–20. Before 110–144 px,
  (223–231, 223–226, 239–242). GIF F1 f20–f23 436–1003 px (216–224, 208–212, 222–224); F3 f60–f64 574–928.
  Zoom: `v2/starF1.png` (an earlier step; the edge was tightened since).

### 6. Lanes all 35° (medium): fixed
- `squadron.js`: `HEADINGS_DEG = [23, 42, 39, 41, 27]` east of screen-north per fighter, no hash jitter (azimuths −67,
  −48, −51, −49, −63°). Aims, cadence and the solver unchanged.
- F1's screen slope from −600 to −280: (88, 284) → (154, 177) = **58°** (before 44°; target ≥ 54°; GIF 57–61°).

### 7. Arrival burst warm and merged with the hot spot (low): partly fixed
- Centred 8 u aft of the nozzle midpoint (19 u behind the origin). An edge burst now fires when that centre is just
  inside the frame (`burstEdge` NDC 0.97; the old 3-tick lag after the origin crossed the edge put the moved centre
  off frame). Core HDR (1.6, 1.6, 1.7) → (1.1, 1.1, 1.25) at 0.5 W (was 0.65 W); STAR6 and rays 0.8 → 0.4 alpha; WARP arcs
  x 1.5; halo alpha 0.65 → 0.42, colour (0.62, 0.71, 1.08).
- Burst alone (pearls and nozzle glow off in both runs, diff against `warpIn` off), lum ≥ 195 GIF px at ~60 / ~100 ms:
  F1 230 / 218, F3 220, F5 242 / 231, F2 317 / 265, F4 351 / 297; means B ≥ R in all, e.g. (219, 216, 234),
  (227, 222, 241). Before 412 px (240, 228, 224). GIF F5 burst only: 204–227 px (221–225, 216–219, 226–229).
  ≤ 250 px for F1, F3, F5; F2 and F4 (bottom edge over the light pavement) 265–351. Zoom: `v5/bursts.png`.

### 8. Bomb drawn over an older column (low): fixed
- The lobes moved from the SPARK batch (drawn last, over everything) to VOLUME, so they sort with the column billows: a
  bomb behind a column is covered by it, as its mesh already was. Pull 5 u near the ground, 1.5 u while the drawn bomb is
  above 6–10 u. Each lobe is now a soft SMOKE skirt (fbm rim, alpha 0.9) under a 0.7 x crisp ROCK chip.
- +1200: F3's bomb behind S2's column: before a black "+" ~18 GIF px (`round4/sheet_sq_vs_f16.png`); after not drawn
  over the column (no dark pixel left in the bomb-off diff). Zoom: `v3/bombs.png`.

### 9. Bomb a "+" icon 18 px wide (low): fixed
- Mesh and lobes scale 1 → 0.4 (smoothstep) from the release to 300 ms before the bomb's own impact (`LOBES.shrink`,
  `shrinkLead`; at least 200 ms for short falls).
- Bomb silhouettes (bomb-off diff, GIF px): −460 (F1, 390 ms after release) 12 x 9; −280 9 x 9; +1410 (F3, 107 ms before
  impact) 8 x 8; +1944 (F4, 89 ms before impact) 8 x 9. Before ~18 px. GIF 6 x 6 at −80 ms. Zoom: `v4/bombz.png`.

### Checks (live tree, `final/`)
- Every capture exited 0, no page errors: squadron sc2 (23 frames), single Level anchor 1, squadron LOW; during the
  steps also Toss, Dive-Glide 45°, Dive-Level (`v10/misc.png`: unchanged apart from the draw order; K = 1 there).
- Programs 25 → 25 HIGH, 42 → 42 LOW. Draw calls: squadron 49–60, LOW 27–30.
- `node tools/test_accuracy.mjs` PASS, `node tools/test_smoothness.mjs` PASS.
- No Math.random, no clock, no GPU resource after init: the roll copies, the render-order list and the quaternions are
  made at spawn; everything drawn is a function of render time and the event's t0.
- Sheets: `final/sheet_sq_vs_f16.png` (−600 … +3200), `final/sheet_lvl_vs_f16.png` (single Level strike, −600 … +1600).

### Still open
- F1 is ~20 px lower than the GIF's at its impact and its lane runs ~25–30 px right of the GIF's (the 127 u Level
  release lead, physics frozen; owner question in round 4).
- Drawing fighters over the sprites means a fighter that is physically behind a column is still drawn over it (SC2
  does the same with air units). `__acfxOnTop = false` shows the old order.
