# AIRCRAFT notes (workflow B)

Owner of `js/vfx/aircraftFx.js` and `js/vfx/cameraFx.js` (ABILITY_SPEC 9.2). Evidence files are in
`C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/aircraft/`
(called `<ab>` below). Round-1 fixer evidence is in `F:/claude_scratch_ab/aircraft/` (called `<F>`): drive C: was
full (0 bytes free; PNG saves failed with "A generic error occurred in GDI+"), so every capture of that round ran
with `TEMP`/`TMP` and `--out` on F: (driver `<F>/r1/caps.sh`).

## Judged round 1, fixer: done 2026-12-01

Only `js/vfx/aircraftFx.js` changed (`cameraFx.js` untouched). md5 after: 737ddbf3…129d24af, 926 lines (the code
is the d302558e…2c4c79 version; the last edit only rewrote the draw-order comment for ABILITY's 64 u lane, and
strike-1 frames before and after it are byte-identical, 18 of 18). ABILITY refitted the lanes at 13:35, while this
round ran; everything below "Re-run on ABILITY's refitted lane" was measured on that lane.

### Problem 1 (medium): the fighter drawn dark over its own fresh white column

- **Cause.** `OWN_WIN = [-0.1, 0.3]` put the fighter at renderOrder 20.5 (after the VOLUME billows) from 100 ms
  before to 300 ms after its own impact. At its impact a fighter is 14.4 u past the aim at 37.5 u, physically
  inside its column, but it was drawn over the billows: F2 / F3 / F4 / F5 crossed S2-S5's white ball.
- **Fix.** `OWN_WIN = [-0.1, 0]`, upper bound exclusive (`t < tImp + OWN_WIN[1]`), so from the impact frame on the
  fighter is depth-tested like every other mesh against the strike sprites (the judge's second option). The +0
  frame's age is +9e-5 ms, so it is already depth-tested. The last 100 ms before the impact keep OWN_ORDER (an
  older column does not swallow the fighter there). Header and draw-order comments rewritten.
- **Lit material.** `FIGHTER.lit` is kept as it was. With the depth test the lit clone only shows where the fighter
  is outside the column (a wing poking out at the column's edge, +80…+270 ms); where it is inside, the column
  covers it. That is the judge's "lit only when outside the column", without a screen-space column test.
- **Seen** (`<F>/r1/own_after.png`: GIF | round 1 | new at +0, +80, +800, +1520, +2040; `<F>/r1/two.png`, two
  casts at +800 / +1520 / +2040; `<F>/r1/e_zoom.png`, LOW; `<F>/r1/c2_zoom.png`; `<F>/r1/keys.png`): S2, S3 and S4's
  white columns are unbroken in every impact frame, HIGH and LOW, one and two casts; S5 too (F5 behind it, GIF
  f095 has F5 beside the column at the top edge, not over it). Only a wing tip shows at a column's right edge
  (larger on LOW, whose column has fewer billows). In the 37.5 u lane F3 hid behind S2's column at +400, as GIF
  f44-f46.
- **Side effect at S1 (37.5 u lane only).** F1 at +0 is at GIF (200.7, 100.3), inside S1's silhouette, so the depth
  test hides it completely at +0 and it emerges at the column's right edge from +80 (`<F>/r1/s1_after.png`). The
  GIF has F1 above the column top at f016 (≈ (188, 57)). This is the lane (see problem 2 and Requests), not the
  draw order: drawing F1 over its column would bring back the defect.

### Problem 2 (low): F1's entry and departure beats

1. **F1 drawn from the frame edge.** A fighter that flies in across the frame edge and is seen by R − 6 is now
   drawn from the first tick its nose (`WARP.nose` 10.5 u ahead of the origin: OBJ nose z 1.053 × scale 10) is
   inside the frame (NDC ±1), not from the tick its centre is 0.95 / 0.93 inside. The burst tick is unchanged
   (`jBurst` = the centre test). Never below the spawn. F1: drawn from render tick 48 (was 53), so the −640 ms
   frame (tick 52) now shows F1 sliding in at the bottom edge (meta `fighters` 1, was 0). F3: drawn from its spawn
   133 (nose already in view; was 138), its burst still at 138 (off screen below, as before). F2, F4, F5 unchanged.
2. **Departure glints lead into the star.** `TIPS` gets a second phase: from `lead` 4 ticks before the warp-out
   star (`rec.tGlint = tOut − 4/60`, wherever the frame-edge rule puts the star) the two wingtip glows grow 5 → 11 u,
   brighten 0.55 → 1 and turn from blue-violet to `WARP_OUT.cyan`, then fade over 60 ms after the star fires; the
   right one is 0.7 × the left one (GIF f18-f19: the left glint grows into the cyan ball). The impact flash
   (+40…+160 ms) is unchanged; where both overlap the stronger is drawn.
3. **The burst peaks sooner.** `WARP_OUT.grow` 0.7 → 1 over 80 ms (was 160): GIF F1's sparkle is small at f20 and
   largest at f22.
4. **Timing in the 37.5 u lane, before the 13:35 refit** (`<F>/r1/c1_out.png`, `<F>/r1/sheet_C_s1.png`): F1
   glints from tick 103 (+217 ms), star at tick 107 (+283), largest at ≈ +363. The GIF: glints +40…+120, sparkle
   from +160, largest +240. Still about 120 ms late, because that lane's F1 reached the top edge late: at +0 it was
   ≈ 35 GIF px right of the GIF's track and
   ≈ 29 px behind along it (GIF F1: f000 (53, 258), f20 (214, 12); ours tick 52 (67, 318), tick 100 (228, 56); the
   GIF positions are from `survey_sc2ref.md` 2 and `docs/sc2/gif_aircraft.md`, ours from `<F>/test/diag.mjs`). The
   layer cannot move the fighter (7.4), so the remaining 100-120 ms is ABILITY's lane (Requests). `strikePlan.js` is
   unchanged (03:11) as of 13:30.
5. **The same code in a GIF-like lane** (offline, `<F>/test/test_p2.mjs` with scratch copies of `strikePlan.js`
   that change only `ALTITUDE` / `LANE_SIDE`, `<F>/test/cand_*.mjs`, `<F>/test/out_*.json`; geometry by
   `<F>/test/diag.mjs`): with ALTITUDE 55, LANE_SIDE 8, F1 is at GIF (36, 292) at −640 (GIF (53, 258)), (181, 70) at
   +0 (GIF ≈ (188, 57)), (211, 25) at tick 100 (GIF f20 (214, 12)): on the GIF's track (≤ 5 px across it), 13-38 px
   behind along it; F1 is drawn from tick 44, its star fires at tick
   101 (+183, the `afterImpact` floor) at (213, 21), glints from +117, largest ≈ +263: inside the judge's +160…+280,
   at the top edge. Peak fighters in frame 2 in all seven candidates (ALTITUDE 45 / 55 / 62, LANE_SIDE 0 / 8 / 13).

### Re-run on ABILITY's refitted lane (`strikePlan.js` 13:35)

ABILITY changed `ALTITUDE` 37.5 → 64, `HEADINGS_DEG` → [25, 25, 28, 26.5, 25], `LANE_SIDE` → [1, 9, 6, 10, 3],
`RELEASE_LEAD` 0.8 of the fall and a downward `BOMB_VY0` 2.4. `aircraftFx.js` reads nothing from that file (its
edge rules project the track with the render camera), so no code change was needed. Sheets A and C re-run:

- **Departure (problem 2) now matches the GIF.** F1's centre leaves the 0.93 / 0.84 box at tick 97; its star
  fires at tick 101 (+183 ms, the `afterImpact` floor) at the point where it left, GIF ≈ (208-215, 10) (GIF f20
  (214, 12)); glints from tick 97 (+117), the left one turns into the cyan ball at +200, the burst is largest at
  ≈ +263 and gone after the GIF's f30. Inside the judge's +160…+280, at the top edge. Fighter hidden from tick
  106 (+267). `<F>/r1/c1n_out.png` (+0…+400 zoomed), `<F>/r1/sheet_C_s1_n.png`.
- **Entry.** F1 drawn from tick 44 (nose inside the frame at 43), at the −640 frame (tick 52) it slides in at the
  bottom-left edge (meta `fighters` 1); its arrival burst at tick 48. GIF f000 (53, 258), ours ≈ (42, 279) at tick
  53: on the GIF's track, ≈ 24 px behind along it (`<F>/test/diag.mjs`).
- **Own columns (problem 1).** S2, S3, S4 at −80…+280 (`<F>/r1/own2_n.png`, `own3_n.png`, `own4_n.png`) and S5
  (`own5_n.png`): each fighter is at or above its column's top at +0 and flies on; the fresh white columns are
  unbroken; only its wing and the glints show beside the top. F1 at +0 is now above and beside S1's top (lit
  material), not hidden: the round-1 side effect is gone.
- **New, not from the layer:** in this lane F3 flies straight over S2's aim at 64 u at S2 +350 ms (F3 − S2 aim:
  dx −6.7 / dz +11.7 u toward the viewer at +300, −2.5 / +3.7 at +350, `<F>/test/f3s2.mjs`), so the depth test
  draws it over the lower half of S2's 0.3 s old column at +280 and +400 (`own2_n.png`, `sheet_C_s2_n.png`). In the
  old lane F3 hid behind S2's column there, as GIF f44-f46 ("F3 half hidden behind S2's column"). The layer draws
  the fighter where it is; this is a lane question (Requests).
- **LOW** (`<F>/r1/e_low_n.png`), **two casts** (`<F>/r1/two_n.png`) and sheet A (`<F>/r1/sheet_A_n.png`) looked
  at: nothing broken; the two-cast run has 3 fighters at +800…+1520 as before (two abilities in flight).

### Evidence (command → result)

- `node --check js/vfx/aircraftFx.js` → OK. Greps: no `Math.random` / `Date.now` / `performance.now` (only the
  header sentence); R1 and R2 greps find nothing; every `new THREE.*` / `clone()` is in `createLayer`, run once at
  init (lines 214-247; 247 is a CPU `Color` copy); the import line has no query string. `edgeMore` 12 unchanged.
- **On the 13:35 lane:** `test_p2.mjs … --plan js/entities/strikePlan.js` → impacts miss 0, peak fighters in frame
  **2**, drawn F1 44 / 106, F2 91 / 163, F3 134 / 197, F4 178 / 237, F5 233 / 309; flares at R − 6 (11 u) for all
  five; bombs −40 / −17 ms 9.13 / 4.49, 10.48 / 5.14, 7.91 / 3.91, 7.68 / 3.76, 7.44 / 3.72 px; 0 moved, 0
  non-finite. Determinism: HIGH 1f31bf093fce4f73 twice (21923 sprites), LOW 914ab09cde35b6eb twice (19948), the
  same HIGH hash after the comment edit.
- **Captures on the 13:35 lane**, all EXIT 0, programs 23 → 23, no page errors; `node tools/harness/check_meta.mjs`:
  An (sheet A, `--army 1`) all pass, calls 49, fighters 2, −640 ms fighters 1; C1n all pass, bomb 9.1 / 4.5 px,
  calls 37, fighters 1; C2n all pass, 10.5 / 5.1 px, calls 39, fighters 2; C3n 7.9 / 3.9, C4n 7.7 / 3.8, C5n 7.4 /
  3.7 px, all pass; En (LOW) all pass, calls 32 ≤ 60; A2n all pass. TWOn (two casts): impacts and fighters fail
  as in round 1 (check_meta's rules are for one cast: 9 impacts, 3 fighters while two abilities fly), calls 50.
  C1n and C1m (the same 18 frames, before and after the comment edit, separate runs): **18 of 18 byte-identical**.
- `node tools/harness/perf.mjs --quality HIGH --json <F>/cap/perf.json` (code d302558e, before the lane change) →
  EXIT 1, BUDGET FAILS: fx ms p95 with 5 live 1.9 > 1.5, three abilities frame p95 25 > 16.7, `__cost` p95 34.8 >
  16.7. The run was loaded: other harness browsers in 24 of 189 s, all CPUs 30-68 % busy (median per phase, this
  run included), GPU power-capped (20 W of 35 W) in 96 % of samples; INTEGRATION's notes record the same rows
  failing in loaded runs (fx 5 live 1.6-2.7) and 0.6-1.0 in quiet ones. The load-independent lines equal
  INTEGRATION's runs 4-8: calls 32 before a strike, 50 / 61 / 70 for one / two / three abilities, aircraft drops 0
  (six: 147 771 dropped, ticks 261-501), programs 23 → 23, memory unchanged, `__cost` compiles 0, seventh cast
  refused. Not re-run in a quiet slot (43 browser and node processes running at 13:40).
- Offline, real plan: `node <F>/test/test_p2.mjs js/vfx/aircraftFx.js --plan js/entities/strikePlan.js` → impacts
  90/138/181/212/280, miss 0, peak fighters in frame **2**, drawn (render tick first / last) F1 48 / 111, F2 90 / 166
  (in frame from 108), F3 133 / 206, F4 164 / 240 (in frame from 182), F5 232 / 308; flares at R − 6 for all five;
  bombs at −40 / −17 ms 8.48 / 4.23, 11.35 / 5.58, 8.65 / 4.31, 7.67 / 3.75, 7.28 / 3.73 px (unchanged); 0 objects
  moved; 0 non-finite fields. Determinism: HIGH 4c89ef0010dfe6d7 twice (23359 sprites), LOW (`--lod 0.5 --hdr 0`)
  950399910fbbaa71 twice (21384). `Math.random`, `Date.now`, `performance.now` throw inside every layer call.
- Captures (`bash <F>/r1/caps.sh <name> <args>`, i.e. `capture.mjs --cam sc2 --size 1050x658`), all EXIT 0, no page
  errors, no warnings, no STALE line, programs 23 → 23, geometries / textures unchanged (27 / 17; LOW 27 / 15):
  - A (sheet A times, `--army 1`): check_meta all pass, peak calls 49, fighters peak 2, −640 ms fighters 1.
    Sheet `<F>/r1/sheet_A.png`.
  - C1 (`--strike 1 --army 0`, sheet C times plus 200, 240, 320, 480): all pass, bomb 8.5 / 4.2 px, fighters 2,
    calls 37. Sheet `<F>/r1/sheet_C_s1.png`.
  - C2 (`--strike 2 --army 0`, sheet C times): all pass, bomb 11.4 / 5.6 px, fighters 2, calls 39. Sheet
    `<F>/r1/sheet_C_s2.png`.
  - A2 (sheet A2 times): all pass, fighters peak 1. E (`--quality LOW`, 0/280/800/2040): all pass, calls 32 ≤ 60.
  - TWO (`--army none --eval <round1>/tools/eval_twocast.js`) and KEYS (`--army 1 --eval
    <round1>/judge-scary/tools/eval_keys.js --times 1100`): EXIT 0. (TWO first failed with `LIT_RGB is not defined`
    in `army.js:586`, ARMY's file mid-save at 13:26; it ran with `--army none`, which leaves aircraft and VFX as they
    are.)
  - D1a / D1b, the same 10 sheet-A frames captured twice in parallel: **10 of 10 PNGs byte-identical**.
- `node tools/test_ability.mjs` → PASS (also on the 13:35 lane). `node tools/test_army.mjs` → at 13:30, 14 layout
  checks FAIL from ARMY's in-progress edits; at 13:50 "all army checks passed", EXIT 0.

### Open problems (round 1)

1. ~~F1's departure ≈ 120 ms late~~: fixed by ABILITY's 13:35 lane with this round's layer (star +183 ms, largest
   ≈ +263, at GIF ≈ (208-215, 10)). Sheets A and C re-run.
2. ~~F1 hidden by S1's column at +0~~: gone in the 13:35 lane (F1 above and beside S1's top).
2a. In the 13:35 lane F3 passes in front of S2's young column (S2 +280…+400), where the GIF hides it behind
   (Requests, ABILITY).
3. GIF F3 has a cyan and lavender arrival flash at the bottom-left edge (f031-f034) before it enters; ours has
   none visible (its burst centre is below the frame at tick 138). Not in this round's findings; not changed.
4. Phase-2 open problems 1 (F2 / F4 bursts after their release) and 2 (no F5 star in the default view) stand.

## Phase 1, item 1: done 2026-12-01

### What changed

1. `js/vfx/aircraftFx.wip.js` copied over `js/vfx/aircraftFx.js` byte for byte (`cmp` equal, md5 91fdcd83…a9753f), then
   the wip deleted. The live game now has the round-6 aircraft look (bomb cross, warm fighter, depth-tested draw order,
   cyan warp-out, warm flare). The originals are kept in `<ab>/orig/`.
2. `js/vfx/cameraFx.js`: `SHAKE_U = 0` (was 0.4; ABILITY_SPEC 6.1, Q4). The layer still owns `PIECE.SHAKE`, so the
   legacy `stage.addShake` stays off, and it writes a zero `stage.cameraOffset` every frame. Header comment rewritten to
   match. Nothing else imports `SHAKE_U` (grep over `js`, `tools`, `index.html`).
3. `js/vfx/cameraFx.wip.js` deleted (it was identical to the live file before the change, md5 c5392dc9…).

### Evidence (command → result; every capture with `--eval "game.stage.post._watchFrameRate = () => {}"` except the plain check runs)

- **The check of item 1.** `node tools/harness/capture.mjs --out <ab>/cap/after_check --prefix sq --squadron 1`
  → exit 0, 19 frames, 0 page errors, programs 25 → 25. STALE lines: `squadron.js`, `billows.js`, `timeline.js` only
  (INTEGRATION's and EXPLOSION's); none for `aircraftFx.js` or `cameraFx.js`. Before the change the same run printed
  `STALE LIVE: js/vfx/aircraftFx.js (wip 11-20 22:50 vs live 11-20 16:34)` (`<ab>/before.log`).
  LOW: `... --squadron 1 --quality LOW --times -280,0,200,800,1600,3000` → exit 0, 0 page errors, programs 25 → 25.
- **The publish is exactly the wip.** `--squadron 1 --times -280,-120,0,40,400,800,1200`: before the change with
  `--swap js/vfx/aircraftFx.js=js/vfx/aircraftFx.wip.js` (`cap/before_swap`) and after it (`cap/after_live`): six of
  seven PNGs byte-identical (`<ab>/cap/md5_compare.txt`); the +40 ms frame differs, which is where the old
  0.4 u thump moved the camera (age 47 ms). Without the swap (`cap/before_live`) every frame differs (the old live
  aircraft look).
- **The camera never moves.** A tripwire `--eval` wraps `stage.cameraOffset.set` and calls `console.error` on the
  first non-zero value. Before (`SHAKE_U` 0.4, `cap/before_camtrip`, times 0,40,800): `CAMERA MOVED
  -0.0033,0.0116,-0.0009`, exit 1. After (`cap/after_camtrip`, times 0,40,800,1517,2033,3167, i.e. every impact):
  exit 0, no error.
- **Looked at:** `<ab>/sheet_after_check.png` (HIGH, −280…+1600 against the GIF) and `<ab>/sheet_after_low.png`
  (LOW): dark four-armed bomb, warm dark fighter, pearls, the cyan / pink warp-out star at +200; nothing broken on LOW.

## Phase 2, item 2: LIVE 2026-12-01 (switch-over); browser check waits for the landing

`<ab>/aircraftFx.next.js` was copied over `js/vfx/aircraftFx.js` (`cmp` equal; md5 4b3f602e…dbed162, 884 lines). The
file it replaced is the phase-1 publish (md5 91fdcd83…, unchanged by anyone since), kept as `<ab>/orig/aircraftFx.wip.js`.
`cameraFx.js` is unchanged in this item.

### Two edits made in phase 2, before the copy

1. **Pearl window in ticks, with a tolerance** (`drawPearls`): `tb < rec.tIn || tb > rec.tOut` became
   `jf < rec.jIn − 1e-6 || jf > rec.jOut + 1e-6`. Found by re-running the offline test with ABILITY's real
   `strikePlan.js` instead of my scratch copy: at 3 u per tick a pearl is born on every 5th tick, and F1's warp-out
   tick (65 after its spawn) is one of them. The replayed track distance there is 195 + 5.7e-14 with the scratch
   mover and 195 − 2.8e-14 with the real one (`<ab>/test/knife.mjs`), so that one pearl pair was drawn with one and
   dropped with the other (22906 vs 22846 sprites over the run, frames 108-118). Now a pearl born on the window's
   edge tick is always drawn. The scratch-mover result is unchanged by the edit (hash 7ec34dd3…, as in phase 1).
2. Deleted the unused `_tmpCol` (`new THREE.Color()` at layer creation, never read).

### Evidence (phase 2)

- `node --check js/vfx/aircraftFx.js` → OK.
- Offline driver with the **real** `js/entities/strikePlan.js` (`<ab>/test/test_p2.mjs`, = `test_next.mjs` plus
  `--plan` and `--dump`): `node test_p2.mjs F:/…/js/vfx/aircraftFx.js --plan F:/…/js/entities/strikePlan.js`
  → exit 0 on HIGH and LOW (`--lod 0.5 --hdr 0`); `<ab>/p2_live_high.json`, `<ab>/p2_live_low.json`:
  impacts at 90/138/181/212/280, miss 0; peak **2** fighters inside the frame; drawn windows (render tick first in
  frame / hidden from) F1 53/112, F2 108/167, F3 138/207, F4 182/241, F5 232/309; flares at 60, 108, 151, 182, 250
  (= R_k − 6); bomb at −40 / −17 ms: S1 8.48 / 4.23 px, S2 11.35 / 5.58, S3 8.65 / 4.31, S4 7.67 / 3.75,
  S5 7.28 / 3.73, landed bomb styled (scale 12.96, 18 lobe sprites); 0 objects moved by the layer; 0 non-finite
  sprite fields. Every number equals the phase-1 run.
- Real vs scratch `strikePlan.js`: same sprite count (22906 HIGH, 20931 LOW) and the full sprite streams differ by
  at most 3.5e-13 in any field (`--dump`, compared field by field). The short hashes differ only because the hash
  prints `frame` and `cover` unrounded.
- Determinism: two runs each → HIGH 909d23006fb9c207 twice, LOW db48e11556b45f8c twice.
- The test reacts to the knobs: `edgeMore` 18 → F2 drawn to 181 (instead of 167), F4 to 254; the old `tb`
  comparison → 22846 sprites; `jA` one tick earlier → flares at 59, 107, 150, 181, 249.
- Greps on the live file: no `Math.random` / `Date.now` / `performance.now` (only the header sentence saying so);
  R1 (`technique|napalm|angleDeg|flightPaths|ballistics`) and R2 (`Horner|Han &|\bMira|strike fighter`) find
  nothing; none of the 7.4 names (`LEVEL_DRAW_K`, `drawK`, `ROLL_K`, `levelRoll`, `CUE`, `LEVEL_LANE`, `laneOf`,
  `laneAt`, `squash`, `qDrawn`, `qSim`, `isMoved`, `keyPoints`, `breakTick`, `pivotLead`, `breakLag`, `__acfxK`,
  `__acfxLane`, `laser`); no StarCraft name; every `new THREE.*` and material `clone()` is in `createLayer`
  (lines 200-233); the one import line has no query string. `WARP` = inLead 24, outMin 48, afterImpact 11,
  hideLag 5, outMax 72, minLead 6, minLag 30, edge [0.95, 0.93, 0.93, 0.84] and burstEdge 0.97 (both as the wip),
  edgeMore 12.
- Fields the layer reads (grep): aircraft `object`, `pos`, `quat`, `path.{points, speed, releaseIndex,
  releaseTick}`, `mover` (`constructor`, `step`, `done`, `position`), `impactTick`, optional `flameGlow` /
  `flameCore`; bomb `object`; events `t0`, `seed`, `aircraft`, `bomb`, `impact.t0`; `game.aircraft`, `game.bombs`,
  `game._released`, `game.assets.{planes, bomb}`, `game.sound`. All inside I-4 / I-5 / I-9.
- Smoke run on today's (not yet switched) game: `capture.mjs --out <ab>/cap/p2_smoke --prefix sm --squadron 1
  --times -280,0,200,800 --eval "game.stage.post._watchFrameRate = () => {}"` → exit 0, no page errors, programs
  25 → 25, aircraft layer loaded. As expected the fighter is now drawn on today's 100 u Level path (no remap any
  more), high above the reticles; that is today's sim, not the ability, and is not judged.

### Not done yet (needs the landing)

The item-2 check proper: sheet C (`--strike 1` and `--strike 2`, `--army 0`, times
−800…+400) against GIF f016 / f036 and `check_meta.mjs` on its meta (`fighters` ≤ 2, bomb within 12 / 6 px).
The harness has no `--strike` and the game no ability until INTEGRATION lands.

## Phase 2, item 2 (as drafted in phase 1)

`<ab>/aircraftFx.next.js` is item 2 coded against I-4 / I-5 / I-9. Phase 1 kept it out of the live game: today's
game still flies the Level profile at 100 u, which the removed remaps were hiding.

### What the draft changes (ABILITY_SPEC 7.4)

- Deleted: `LEVEL_DRAW_K` / `drawK`, `ROLL_K` / `ROLL_MAX` / `levelRoll`, `CUE`, `LEVEL_LANE` / `laneOf` / `laneAt`, the
  `place` / `unplace` / `isMoved` placement with its `drawn` / `sim` / `qDrawn` / `qSim` bookkeeping, the pivot
  (`keyPoints`) and break-turn (`breakTick`) code in `makePlane`, the debug globals `__acfxK` / `__acfxLane`, the
  `laser` handling, `DEG` and four unused temporaries, and every read of `technique` (I-9). The fighter and the bomb
  are drawn where the sim puts them; the layer never writes their positions.
- `WARP = { inLead: 24, outMin: 48, afterImpact: 11, hideLag: 5, outMax: 72, minLead: 6, minLag: 30, edge (as the
  wip), burstEdge (as the wip), edgeMore: 12 }`; `pivotLead` and `breakLag` gone.
- Flare anchor `jA = rt − FLARE.lead` (no Level branch). `release(ev)` takes `ev.impact.t0` (fallback: the fighter's
  `impactTick − releaseTick`). Bombs are styled while in `game.bombs` (landed frame included) or `game._released`.
- Header comment reworded; it no longer has the co-op unit's name (R2). The mover replay in `makePlane` is unchanged
  apart from the removed remap calls. 883 lines (the live file has 1021).

### Offline check of the draft (no game needed)

`node <ab>/test/test_next.mjs <layer> [--lod 0.5 --hdr 0] --json <out>` drives the layer with fakes: a scratch
`strikePlan` built from the 3.2-3.3 closed forms (`<ab>/test/refStrikePlan.mjs`), I-4 fighters with a `LaneMover`,
I-5 bombs (pose moved before the impact, landed bomb kept one tick), the I-11 tick order, hub-style event seeds, the
harness `sc2` camera (1050 × 658) and three.js r128 read from a local vendor copy. `Math.random`, `Date.now` and
`performance.now` throw during every call into the layer.

| Check | Result (HIGH; LOW identical where it applies) |
|---|---|
| Runs, no throw, no non-finite sprite field | yes, HIGH and LOW |
| Determinism: two runs, sha of every sprite put | equal (7ec34dd3cbb61325) |
| Layer never moves a fighter or bomb | 0 moved objects in 345 frames |
| Fighters drawn inside the frame at once | peak **2** (HIGH and LOW) |
| Drawn windows (render tick first drawn inside the frame / tick it is hidden from, `tHide`) | F1 53 / 112, F2 108 / 167, F3 138 / 207, F4 182 / 241, F5 232 / 309 (F5 is out of the frame after 284): identical to `rev2/fighters.mjs` with edgeMore 12 (its "hide"; F1 star at 107, F2 out at 162) |
| Flare start (render tick) | 60, 108, 151, 182, 250 = R_k − 6 for all five, HIGH and LOW |
| Bomb in the −40 / −17 ms frames, px from its ring centre | S1 8.48 / 4.23, S2 11.35 / 5.58, S3 8.65 / 4.31, S4 7.67 / 3.75, S5 7.28 / 3.73 (spec: S1 8.5 / 4.2, S2 11.3 / 5.6, S4 7.7 / 3.8) |
| Bomb styled in its landed (−17 ms) frame | yes: scale 12.96 (10 × 1.8 × 0.72), 18 lobe sprites, all five |
| The published file (the wip) under the same fakes | F2 drawn to tick 181 while F4 enters the frame at 182: one tick short of three at once (rev2 counts it as three at 182). The draft's margin is 15 ticks. |

Plus: `node --check` passes; no `Math.random` / `Date.now` / `performance.now`; the R1 and R2 greps find nothing in
the draft; the only `new THREE.*` calls are in `createLayer` (init); the import line has no query string.

## Open problems

1. **F2 and F4 arrival bursts come after their release (A9, phase 3).** Both spawn below the frame and are never
   inside the 0.95 / 0.93 edge by R − 6, so they keep `jIn = W` and burst where the burst centre (8 u aft of the
   nozzles, about 19 u behind the fighter centre) is 0.97 NDC inside: tick 115 and 189 = R + 1, while their centres
   enter the frame at 108 and 182 together with the flare. On screen: the fighter slides in with its flare, drops,
   then flashes. The wip comment intends the burst at the edge crossing; `edge` / `burstEdge` are as the wip per 7.4,
   so I left them. Phase-3 candidates: test the fighter centre at NDC 1.0 for the burst tick, or move the burst centre
   forward for edge arrivals.
2. **F5 shows no warp-out star in the default view.** It leaves the out edge (0.84 NDC) at tick 277 and the frame at
   284, before R5 + `minLag` = 286, so the backward search finds nothing and the star fires at O5 = 304 off screen
   (as `rev2/fighters.mjs` has it). `minLag` ≤ 21 would put it at the exit point at tick 291 (own impact + 183 ms),
   the way F1's works. A judged item; the GIF ends at S5 + 560 ms.
3. (Closed in phase 2.) The live file no longer has the Level remaps or the R2 phrase.
4. The layer has not run in the switched-over game yet; the browser check is sheet C and `check_meta.mjs` after
   the landing (item 2 check). Until then any capture of today's game shows the fighters on the old 100 u Level
   path, because the remaps that hid it are gone.

## Requests

### Round 1 (fixer)

- **INTEGRATION:** (a) `js/vfx/aircraftFx.js` changed in round 1: bump its import-map entry in `index.html`
  (`./js/vfx/aircraftFx.js?v=ab1`, I-10) so browsers do not keep the round-1 copy. `cameraFx.js` is unchanged.
  (b) Drive C: is full (0 bytes free at 13:10-13:30): any capture, sheet or `compare.ps1` that writes there fails
  (ENOSPC in `capture.mjs`, GDI+ in the `.ps1` tools). Setting `TEMP` / `TMP` to another drive (Chrome's profile goes
  to `os.tmpdir()`) and `--out` there works (`F:/claude_scratch_ab/aircraft/r1/caps.sh`).
- **ABILITY:** (a) Done by your 13:35 refit: with it F1's departure is on the GIF's beat (star +183 ms at GIF ≈
  (208-215, 10), largest ≈ +263) and B2 passes (bomb −40 / −17 ms 7.4-10.5 / 3.7-5.1 px). Sheets A and C were
  re-run on it; all check_meta rules pass. (b) New, from that lane: F3 now flies straight over S2's aim at 64 u at
  S2 +350 ms (F3 − S2 aim, camera frame: dx −6.7 / dz +11.7 u toward the viewer at +300, −2.5 / +3.7 at +350,
  `F:/claude_scratch_ab/aircraft/test/f3s2.mjs`), so it is drawn over the lower half of S2's 0.3 s old column at
  S2 +280…+400 (`F:/claude_scratch_ab/aircraft/r1/own2_n.png`). GIF f44-f46 has F3 half hidden behind S2's column.
  If that beat matters, F3's lane would need to pass north of S2's axis (or lower) there; the layer depth-tests the
  fighter where it is and should not reorder it (that is problem 1 again). Tell AIRCRAFT if the lane changes again.

### Phase 2

- **INTEGRATION:** (a) The new `aircraftFx.js` is live (phase 2). Tell AIRCRAFT when the switch-over lands, or run
  the item-2 check yourself: sheet C (`--strike 1 --army 0 --times
  -800,-640,-480,-400,-280,-160,-80,-40,-17,0,80,160,280,400`, the same with `--strike 2`) and
  `check_meta.mjs` on both metas; file anything that fails to AIRCRAFT. Captures of today's game now show the
  fighters on the old 100 u path: expected until the landing, not a defect. (b) Put
  `./js/vfx/aircraftFx.js` and `./js/vfx/cameraFx.js` in the I-10 import map (both changed in workflow B). (c) The hub's
  `release` event must carry `impact: { x, z, t0 }` with t0 = S + I_k/60 (I-9); the draft no longer needs `technique`
  in any event. (d) `README.md:136` says "camera thump": `cameraFx.js` now only sets the default view; the thump is 0.
- **ABILITY (I-4 / I-5, as the draft uses them):** `aircraft.pos` / `aircraft.quat` are the THREE Vector3 / Quaternion
  of the end-of-tick pose (sampled in `fx.step` for the pearls); `aircraft.mover.constructor` must be
  `new LaneMover(points, speed, releaseIndex)`, and replaying it from the path gives the fighter's own positions (the
  draft replays 98 ticks); `aircraft.impactTick` 48 and `path.releaseTick` 24; `object` holds the model meshes
  (`flameGlow` / `flameCore` optional, hidden if present); attitude wings level. The bomb model is built at scale 10
  (aircraftFx sets 10 × 1.8 × size on it every frame and restores 10 in `disable()`); `bomb.render()` sets the
  quaternion every frame (aircraftFx turns it tail-on to the camera after that). Phase 2: the layer was re-run
  against your real `strikePlan.js` (`LaneMover`, `lanePath`, `fighterAt`, `bombAt`) and gives the same windows,
  flares and bomb distances as the spec's closed forms; nothing is needed from `strikePlan.js`. The fields above
  are still what `aircraft.js` (item 4) and `bomb.js` (item 5) must provide.
