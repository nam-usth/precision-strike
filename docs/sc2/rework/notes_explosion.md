# EXPLOSION notes (workflow B)

## Phase 1, items 1-4: done 2026-12-01 (I7, I8 not done)

Scope: ABILITY_SPEC 9.4 EXPLOSION items 1-4. Files edited: `js/vfx/billows.js`, `timeline.js`, `impactCore.js`,
`textures.js`, `groundFx.js`. Files deleted: `billows.wip.js`, `billows.dbg.js`, `timeline.wip.js`, `textures.wip.js`,
`textures.dev.js`, `impactCore.wip.js`, `impactCore.dev.js`, `groundFx.wip.js`. No other project file was touched.
Scratch (captures, sheets, scripts):
`C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/explosion/`
(below: `$S`). Originals of every file I changed or deleted are in `$S/orig/` (md5 list `vfx_md5_start.txt`).

### What I did

1. **Napalm removed (7.4), with the byte-identical proof.**
   - billows (live and wip, same anchored edits, `$S/denapalm_billows.mjs`): the `NAP` constants, the `fires` /
     `napalmOffT` state, `buildNapalm` / `putNapalm`, the patch and burn light in `impact`, the `fires` loop in
     `update`, the FLAME cells in `warmUp`. `setNapalm() {}` is a no-op until the hub stops calling it (item 5).
     `stats()` no longer has `fires`. `replaces` keeps `PIECE.NAPALM` (the `_legacyVisibility` trap of 7.4).
   - groundFx (`$S/denapalm_ground.mjs`): the napalm char, `napR`, the `uDecal.w` burn terms in the VS, the shader
     loop and `fade`, the napalm embers; slots are set `(x, z, t0, 0)`. Line 7 reworded without the commanders'
     names (R2): "The look (the reference strike's blast mark, tuned down: ...)".
2. **Joint tuning pass** (billows.wip + timeline.wip + impactCore.dev + textures.dev minus `_setFire`, plus the
   denapalmed groundFx), in a snapshot of the project with `capture.mjs --swap` (`$S/snap`, `$S/run.sh`), shape rows
   first, then the dark rows, then the rest. Changes (each commented in the code as "joint pass"):
   - shape: ball `d 38 -> 30, y 12 -> 16, ry 20 -> 18`, settled ball `d 40 -> 34, y 10 -> 14, ry 18 -> 17`
     (timeline `COLUMN`); billows FIRE ramp HDR stops `1.8 / 3.0 -> 1.2 / 1.5`; billows low white glow `74 -> 44 u`
     wide; impactCore `SHAFT` feet `y0 2-8 -> 12-18 u`, one wide shaft (was 2), paler `(1, 0.96, 0.9)`;
     `GLOW_DISC` `rgb (1, 0.5, 0.12) -> (0.9, 0.35, 0.05)`, `a 0.38 -> 0.29`.
   - dark rows: billows' inner self-lit `+0.03` now fades with the heat, so a dead sprite is fully dead (it kept
     ~16 % alpha forever and left a dark residue up to +2880); everything in the dead branch also fades with
     `TL.DEAD.clear`; `TL.DEAD.cover 0.55 -> 0.20`; groundFx `LOOK.aCore 0.445 -> 0.40`.
   - the rest: `HEAT_BASE` +480/+560 `0.90/0.83 -> 0.86/0.81` (white tears faster), `HEAT_CAP` +640/+720/+800
     `0.77/0.72/0.68 -> 0.75/0.68/0.66` (fewer pale specks at +720), impactCore `LIGHT_TRACK` faster after +280.
   - newest-first put order untouched: `billows.js:661` and `impactCore.js:1005, 1011` still loop from the last strike
     down.
3. **Published** the five live files; deleted the eight wip/dev/dbg files; removed the squadron copies
   (`CADENCE`, `SQUAD_OFFSETS` and their comment, `timeline.js:106-108`); nothing imported them (`game.js` reads
   `squadron.js`). `_setFire` is not in `textures.js`. impactCore keeps its `window.__coreTune` dev hook (the live
   file already had it; read once per impact, no effect unless set).
4. **C10 dead smoke, hue only**: billows `DEAD_TINT = [0.9, 1.0, 1.3]`, applied by the dead fraction `d` to the
   FIRE ramp's dead end: `(68, 51, 44) -> (61, 51, 57)`, Rec. 601 luma 55.3 -> 54.8 (-0.9 %), R - B 10..38 -> -5..+4
   over T 0-0.05. An exactly neutral tint `(0.82, 1.08, 1.26)` was tried first: it read olive-green over the tan
   ground (sheet `$S/cap/tint_cmp.png`; greenish px at +2000: 224 against 13 with the final tint, `$S/green.mjs`).

### Evidence (command -> result)

7.3 table on the published live tree (`$S/cap/real2`, HIGH, S1):
`node tools/harness/capture.mjs --out $S/cap/real2 --prefix m --anchor 1 --squadron 0 --garrison 0 --times
-280,0,120,200,360,480,720,1280,1760,2000,2880,3700` then `node tools/harness/measure.mjs --ours $S/cap/real2 --prefix
m --ref 16`, table by `$S/summ.mjs`; cap SD and grain by the survey's `sd.mjs`:

| Metric | +ms | GIF | all wips (7.3) | now | Target | |
|---|---|---|---|---|---|---|
| top | 200 | 149 | 145 | 146 | ≥ 130 | pass |
| baseW | 0 | 65 | 116 | 63 | ≤ 80 | pass |
| baseW | 200 | 45 | 77 | **60** | ≤ 60 | pass, no margin |
| top / baseW | 120 | 2.38 | 1.41 | 2.33 | ≥ 1.9 | pass |
| orange px | 0 | 3289 | 7703 | 3583 | ≤ 4500 | pass |
| orange px | 200 | 4195 | 6010 | 3537 | ≤ 5000 | pass |
| white px | 360 | 1241 | 1637 | 1102 | 1000-1500 | pass |
| white px | 480 | 343 | 652 | 438 | 250-450 | pass |
| white px | 720 | 1 | 97 | 66 | ≤ 20 | **fail** |
| orange px | 1280 | 444 | 1579 | 1572 | 250-700 | **fail** |
| ring dR | 0 | 46 | 85 | 38 | 30-60 | pass |
| ring dRGB | 200 | (42, 20, −10) | (73, 41, −3) | (30, 7, −21) | ±15 | pass |
| ring dRGB | 480 | (−3, −9, −22) | (14, 11, −12) | (0, 7, −6) | ±15 | **fail** (G, B by 1) |
| cap SD | 360 | 14.4 | 25.8 | 25.7 | 11-19 | **fail** |
| cap SD | 720 | 34.4 | 27.3 | 26.3 | ≥ 27 | **fail** |
| grain | 480 / 720 | 11.2 / 13.9 | 10.4 / 13.2 | 9.8 / 13.1 | ≥ 9 / ≥ 11 | pass |
| darkFrac | 0…1200 | ≤ 0.019 | ≤ 0.006 | ≤ 0.082 | ≤ 0.10 | pass |
| core | 3700 | 0.525 | (0.754) | 0.798 | 0.76-0.90 | pass |
| smoke | 1760 | 0.523 | (0.678) | 0.798 | 0.76-0.92 | pass |
| smoke | 2880 | 0.988 | (0.957) | 1.018 | ≥ 0.97 | pass |

The shape rows and the dark rows (10.10 C1, C2 except +1280, C4, C5, C6) all pass. The same tuning in the snapshot
before the AIRCRAFT files changed (`$S/cap/fin`) gave the same rows except the ring at +0/+200 (55; (46, 18, −12)):
`cameraFx`'s `SHAKE_U = 0` moved the early ring numbers, not my files.

Other checks:
- napalm proof: `capture.mjs --anchor 1 --times 0,80,280,800,1280,2000,3000` live (denapalmed) vs `--swap
  js/vfx/billows.js=<original>,js/vfx/groundFx.js=<original>` -> 7/7 PNGs byte-identical; same with `--squadron 1`
  -> 7/7 identical; js tree md5 unchanged across the runs; programs 25 -> 25, no page errors (`$S/proof`).
- published tree, HIGH S1 (`real2`): rc 0, no page errors, programs 25 -> 25, draw calls 41.
- published tree, LOW S1 (`reallow`, `--quality LOW`): rc 0, no page errors, programs 25 -> 25, draw calls 18; sheet
  `$S/cap/sheet_reallow.png` looked at: column, crust, grey dead smoke, decal all draw.
- published tree, default five-bomb strike (`realsq`, `realsq2`, `--squadron 1`): rc 0, `fx.dead []`, programs
  25 -> 25, sprites `dropped 0`; each new white column draws over the older ones (sheet `$S/cap/sheet_realsq2.png`).
- GIF sheets with compare.ps1 (`powershell -ExecutionPolicy Bypass -File tools/harness/compare.ps1 -RefImpact 16 ...`
  on `--anchor 1`, and `-RefImpact 67` on `--anchor 4`): `$S/cap/compare_s1.png`, `$S/cap/compare_s4.png`, 16
  pairs each (the GIF has no frames after f116, so S4's +2000/+2500 are blank on the GIF side). Close-up sheets
  `$S/cap/sheet_fin_a.png` (+0..+720) and `sheet_fin_b.png` (+1280..+3700).
- determinism: no `Math.random`, `Date.now` or `performance.now` in what draws (textures.js keeps its existing
  bake-time statistics only); imports carry no query string.

### What the sheets show (judged, for phase 3)

- +0..+200: a tall, narrow, clipped-white pillar with an orange crown and shafts; the GIF's white mass is wider
  (its baseW is small only because the GIF's dither breaks the runs). +360..+720: the gourd with orange billows and
  the dark crust on the right outline, close to the GIF. +1280: ours is still a bright orange column; the GIF's is
  dark red with orange pockets. +1760..+2000: a grey dead-smoke pillar, much lighter than the GIF's black mass (by
  design: at most half its darkness).

### Open problems

1. **white px at +720 (66, target ≤ 20) and cap SD at +720 (26.3, target ≥ 27)** pull against each other: both come
   from the atlas contrast (`TL.HEATK`, billows `boil`). boil 0.30 -> 0.34 gave SD 26.8 and white 77 at +720 and
   white 460 at +480 (fails); a softer cream phase (`HEATK` T 0.8 / 0.88 at 0.5 / 0.30) gave cap SD 24.5 at +360 but
   grain 8.0 at +480 (fails). The GIF gets its SD from darker creases (p10 101 against our 137), not whiter lumps;
   the next knob is a higher `G_LUMP` anchor with a higher contrast (darker creases, lower peaks), untried.
2. **cap SD at +360 (25.7, target 11-19)**: unchanged from all wips (25.8); not moved by the cream-phase contrast.
3. **orange px at +1280 is a cliff, not a dial**: with the cap at T 0.48 the whole column joins the component
   (1572); at 0.465 or below it falls to ~50, because the dead ball under the seed window (x ±12, y −25..+5 px) stops
   connecting the column to it. The GIF's 444 is a pocket of fire right above the impact. I kept the wip's 0.48.
4. **ring at +480 (0, 7, −6) against (−3, −9, −22)**, out by 1 on G and B. The GIF's ring is dark there because its
   black soot band reaches 45-60 px; ours sits closer to the ball (`SMOKE_RING` r 17.5-22.5 u). A faster
   `LIGHT_TRACK` (0.30 at +480) does not help: (−4, 9, −2), since less orange disc shows more of the ground. The
   baseline frame (−280) has the pink-filled "blast" reticle over the ring: with only the decal left, the published
   tree reads (−27, +2, +2) at +3700 (the snapshot before the AIRCRAFT update read (−12, +12, +10)), so R is biased
   low and G, B barely. Widening the soot band is the knob, against "little black soot"; not done.
5. **baseW at +200 is exactly 60** (limit 60): its widest row is 10 px above the impact, the ball itself; a narrower or
   higher settled ball did not move it (61 / 59).
6. **C7 (R − B ≤ 8 at +2000) has no measured definition.** The tinted dead-end colour meets it (R − B −5..+4). In the
   frame, the smoke is 20 % cover over a tan ground (R − B 80), so the composite cannot: darkest quarter of the smoke
   box (`$S/rb.mjs`) R − B 33 at +2000 (the GIF's dense black smoke: 13). It was 21 before, with denser smoke
   (cover 0.55 and sprites that never fully died; C6 failed then).
7. **The faint tail of the dead smoke (+2200..+2800) reads olive** over the tan ground; it did before this pass too
   (`$S/cap/olive_cmp.png`: the wip's own +2500), and it does not depend on the tint. Ending `TL.DEAD.clear` at +2000
   removes it (tested). A shorter tail is a judged trade against the GIF's slow clear; left for phase 3.
8. I7 (debris violence) and I8 (embers) not addressed.
9. Item 5 (after landing): remove billows' and impactCore's `setNapalm() {}` and re-run 7.3 on M1 (see Phase 2).

## Phase 2, item 5 (2026-12-01)

Scratch for this phase: `$S/p2/` (originals of the two edited files in `$S/p2/orig/`, md5 before in
`md5_before.txt`, captures in `$S/p2/cap/`).

### Part 1: `setNapalm` removed (done)

- `js/vfx/billows.js`: the line `setNapalm() {},   // no-op until the hub stops calling it ...` is deleted.
- `js/vfx/impactCore.js`: the line `setNapalm() {},` is deleted.
- Nothing else changed in my five files. `PIECE.NAPALM` stays in billows' `replaces` (the 7.4 trap:
  `_legacyVisibility` must keep hiding the legacy napalm meshes; allowed R1 hit, 10.8).
- Safe before and after the hub change: the hub's `_call` returns when a layer has no such method
  (`strikeFx.js:183`, `if (typeof f !== 'function') return;`), so today's `fx.setNapalm(...)` still runs, and the
  hub's own `setNapalm` can go whenever INTEGRATION removes it (item 3).
- Event fields read by my layers (all I-9): impact `{ x, z, t0, seed }` (billows, impactCore, groundFx); release
  `{ impact: { x, z, t0 } }` (impactCore's pre-light). No layer reads `technique`, `napalm`, `burnSec`, `vel`,
  `scale`, `speed`, `frac` or `pos` (the `ev.scale` hits in billows/groundFx are header comments). timeline.js and
  textures.js read no events.

Evidence (command -> result):
- `node $S/p2/layers_node.mjs F:/Code/Applications/Precision_strike_fable` -> ALL PASS, exit 0. The driver loads
  billows.js and impactCore.js in node (no THREE; fake sprites/lights/camera; timeline.js as `ctx.TL`), drives the
  five impacts and releases of one ability (I-11 order, render time = simTime - 1/60) with every event wrapped in a
  recording Proxy that also carries the dropped fields, and checks: no `setNapalm` key on either layer; every other
  layer method present; no throw with `Math.random`, `Date.now` and `performance.now` throwing; 149900 / 34420
  sprites put with all fields finite; 5 lights (pre-lit from the release); two runs put identical per-frame sprite
  counts; fields read: impact {seed, t0, x, z}, release {impact}, release.impact {t0, x, z}.
- The same driver on the originals (`$S/p2/mut_orig`) -> 4 FAILED (setNapalm present), exit 1; on a mutant whose
  impactCore reads `ev.technique` (`$S/p2/mut_techread`) -> 1 FAILED (`technique` outside I-9), exit 1.
- Today's game, `capture.mjs --anchor 1 --squadron 0 --garrison 0 --times 0,200,1280,2000` before (`cap/pre`) and
  after (`cap/post`) the edit -> rc 0 both, 4/4 PNGs byte-identical; between the two runs only billows.js and
  impactCore.js changed in js/ and index.html (`tree_md5_pre.txt` / `tree_md5_post.txt`).
- Today's game with `--napalm 1` (`cap/postnap`: the checkbox fires `fx.setNapalm(true)`, the hub calls the layers,
  which no longer have it) -> rc 0, `errors []`, no layer dead, `fx.errors []`, programs 25 -> 25.

### Part 2: 7.3 on sheet M1 (done; 2 table rows and cap SD at +360 still fail)

The integrated game first loaded at 04:06 (`$S/p2/poll.sh`, log `poll.log`: try1 SyntaxError and try2
`NAPALM is not defined` in `capture.mjs` while INTEGRATION was editing it, try3 rc 0). The obsolete files
(`squadron.js`, `flightPaths.js`, ...) were not deleted yet, so the landing was still in progress; every capture
below loads with no page error, programs 23 -> 23 and all five impacts at [90, 138, 181, 212, 280], miss 0.

Command (sheet M1, 8.7): `$S/p2/m1.sh <name>` = `node tools/harness/capture.mjs --out <dir> --prefix m --cam sc2
--size 1050x658 --strike 1 --army 0 --solo 1 --times -280,0,120,200,360,480,720,1280,1760,2000,2880,3700`, then
`node tools/harness/measure.mjs --ours <dir> --prefix m --ref 16`, `$S/summ.mjs` (the 7.3 table) and
`$S/p2/sd2.mjs` (cap SD and grain: the survey's `sd.mjs` with our impact read from the meta; it reproduces `sd.mjs`
exactly on the phase-1 run).

**M1 did not match phase 1.** The first M1 run (`cap/m1a`, identical to `cap/try3`, 12/12 PNGs) failed 6 rows. The
column itself draws the same (sheets `cap/cmp_p1p2_a.png`, `cmp_p1p2_b.png`, `mask_p1p2.png`); the measurement changed:
1. **Age.** Phase-1 frames were 14.1 ms older than their labels (the old bomb landed at frac 0.156); M1 frames are
   exact (age = ms + 1e-4). white at +480 500 (phase 1 438) and baseW at +200 63 (60) moved with it.
2. **Ground and baseline.** S1 now lands at (-35.8, -4.4) on the curb of the road, not at the origin, and the -280
   baseline has the sc2 reticle (empty centre) instead of the old reticle's pink fill and red dot over the impact.
   Phase 1's core 0.798 was read against that red dot (baseline core L 119.5, rgb (204, 86, 72)); against M1's bare
   ground (L 118-119.5) the same soot reads 0.675 (`$S/p2/disc.mjs`). The ring at +480 moved from (0, 7, -6) to
   (13, 4, -8).
3. **The boil phase.** The sprite shader's boil noise runs on absolute render time (`sprites.js` `uTime`, unowned), so
   moving the click by 0.1 s (a pre-click frame, `--times -1600,...`, which makes the harness pre-roll 6 ticks)
   changes white at +480 from 500 to 389 and orange at +1280 from 66 to 127, with every age within 1e-5 ms.
   Same click time, same command: byte-identical (try3 = m1a; live1 = live2, 12/12).
4. **The shaft over tan ground.** `top` reads 170 (the frame top) from +0 to +200: the one wide shaft now crosses
   tan ground and passes the fire mask as one run >= 8 px (phase 1: over a building, top 146). The column alone is
   ~146 px; top/baseW at +120 is about 2.3 without the shaft, still >= 1.9.
5. F1 now flies through the column's neck at +0..+120 (ours ~63 GIF px above the impact, the GIF's ~105-118 px),
   so a dark fighter sits on the white column in those frames (see Requests).

**Changes (tuned in a snapshot of the integrated tree, `$S/p2/snap`, which reproduces live M1 byte for byte, then
published; each commented in the code as "rework phase 2 (sheet M1)"):**
- `groundFx.js` `LOOK.aCore 0.40 -> 0.22`: core at +3700 0.675 -> 0.78 (0.30 gave 0.733). Lighter soot, the owner's
  direction; the scorch's radial streaks now show through its centre (judged in phase 3).
- `timeline.js` settled ball `late.ball.y 14 -> 16` u (bottom still on the ground): baseW at +200 63 -> 60. (The young
  ball's y does nothing at +200: the settled shape is fully morphed in by +160.)
- `timeline.js` `HEAT_BASE` +480 / +560 `0.86 / 0.81 -> 0.80 / 0.78` (monotonic): white at +480 500 -> 438.
- `timeline.js` `SMOKE_RING` `r [17.5, 22.5] -> [19, 24]`, `a` +200 / +280 `0.11 / 0.15 -> 0.07 / 0.14`: ring at +480
  (13, 4, -8) -> (9, 1, -9); +200 stays (42, 5, -21). Same puffs and alpha from +360, only placed wider. A lower
  `LIGHT_TRACK` at +480 alone (0.42 -> 0.36 / 0.38) moved R down but B up (-8 -> -6, outside -7): rejected.

Live M1 after the change (`cap/live1`, HIGH; identical to the snapshot candidate `cap/c3`, 12/12; re-run `live2`
identical, 12/12):

| Metric | +ms | GIF | M1 before (m1a) | M1 now (live1) | Target | |
|---|---|---|---|---|---|---|
| top | 200 | 149 | 170 (shaft) | 170 (shaft) | >= 130 | pass |
| baseW | 0 | 65 | 63 | 63 | <= 80 | pass |
| baseW | 200 | 45 | 63 | **60** | <= 60 | pass, no margin |
| top / baseW | 120 | 2.38 | 2.70 | 2.74 | >= 1.9 | pass |
| orange px | 0 | 3289 | 3609 | 3645 | <= 4500 | pass |
| orange px | 200 | 4195 | 4055 | 3841 | <= 5000 | pass |
| white px | 360 | 1241 | 1354 | 1346 | 1000-1500 | pass |
| white px | 480 | 343 | 500 | 438 | 250-450 | pass |
| white px | 720 | 1 | 65 | 59 | <= 20 | **fail** |
| orange px | 1280 | 444 | 66 | 21 | 250-700 | **fail** |
| ring dR | 0 | 46 | 52 | 52 | 30-60 | pass |
| ring dRGB | 200 | (42, 20, -10) | (43, 6, -20) | (42, 5, -21) | +-15 | pass (G at the edge) |
| ring dRGB | 480 | (-3, -9, -22) | (13, 4, -8) | (9, 1, -9) | +-15 | pass |
| cap SD | 360 | 14.4 | 27.8 | 27.8 | 11-19 | **fail** |
| cap SD | 720 | 34.4 | 28.6 | 28.6 | >= 27 | pass |
| grain | 480 / 720 | 11.2 / 13.9 | 10.0 / 11.7 | 10.7 / 11.8 | >= 9 / >= 11 | pass |
| darkFrac | 0..1200 | <= 0.019 | 0.001 | 0.001 | <= 0.10 | pass |
| core | 3700 | 0.525 | 0.675 | **0.78** | 0.76-0.90 | pass |
| smoke | 1760 | 0.523 | 0.767 | 0.767 | 0.76-0.92 | pass |
| smoke | 2880 | 0.988 | 1.000 | 1.000 | >= 0.97 | pass |

10.10: C1 pass; C2 pass except orange at +1280; C3 fails on white at +720 and cap SD at +360; C4, C5, C6 pass; C7 has
no metric (see phase 1, open problem 6).

Robustness over the click time (same command with `-1600`, `-2000` or `-2500` prepended, measured with `--base -280`;
`cap/{s0,c3}_p{1600,2000,2500}`), before -> after: baseW at +200 64/62/64 -> 60/60/60 (passes at every click time
now); white at +480 389/557/434 -> 357/522/363 (fails at one of four); orange at +1280 127/299/279 -> 58/144/122
(the settled ball's higher bottom costs this cliff row: it now fails at every click time, it already failed on M1);
ring +480 passes at all four; ring +200 G 4 at -2500 (fails by 1; 5 on M1); core 0.78 at all four; cap SD at +720
28.6/32.5/26.8/25.3 (fails at two of four click times).

Other checks:
- `node tools/harness/check_meta.mjs cap/live1/m_meta.json` -> all rules pass (impacts, ages, fighters peak 1,
  programs 23 -> 23, errors none, calls 35 <= 85; bombs and army SKIP: M1 has no -40/-17 frame and no army).
- LOW: `m1.sh live1_low --quality LOW` -> rc 0, programs 23 -> 23, calls 25 <= 60, check_meta all pass; identical to
  the snapshot candidate on LOW.
- Full ability with the candidate (snapshot, `--army 1 --times -640,0,280,800,1520,2040,2800,3160,3720`, HIGH and LOW)
  -> rc 0, programs 23 -> 23, check_meta all pass (kills [3, 4, 6, 3, 4], survivors H1 H2 Q5a-c R3, peak calls
  48 / 32); sheet `cap/c3_A_sheet.png` looked at: five tall columns, each new white column over the older ones.
- `node $S/p2/layers_node.mjs F:/Code/Applications/Precision_strike_fable` after the change -> ALL PASS.
- Greps on my five files: R1 one hit, the allowed `replaces: [PIECE.EXPLOSION, PIECE.NAPALM]`; R2 none; I-12 none
  outside comments (textures.js keeps its bake statistics); no `*.wip.js` / `*.dev.js` / `*.dbg.js` of mine; imports
  carry no query string; all five files are in the I-10 import map (`?v=ab1`).
- Sheets looked at: `cap/try3_sheet.png`, `cmp_p1p2_a.png`, `cmp_p1p2_b.png`, `mask_p1p2.png`, `cmp_s0_c3.png`,
  `cmp_s0_c3_late.png`, `c3_A_sheet.png`, `M1_live1_sheet.png`.

### Open problems after phase 2

1. **white at +720 (59, target <= 20)** and **cap SD at +360 (27.8, target 11-19)**: unchanged in kind from phase 1
   (open problems 1-2); the atlas contrast knobs pull white and SD against each other.
2. **orange at +1280 (21, target 250-700)**: the cliff of phase-1 open problem 3, now on the low side on M1 at every
   click time; the GIF's 444 is a pocket of fire right above the impact, ours is a column whose dead base does not
   connect to the seed window.
3. **Thin margins**: baseW at +200 is exactly 60; ring +200 G is 5 (limit 5); white at +480 swings about +-80 with the
   click time (boil phase on absolute time in `sprites.js`, unowned), so a row can flip on a sheet whose click lands
   at another time.
4. **`top` reads the shaft** whenever the shaft crosses ground that passes the fire mask (170 on M1); the row passes
   either way, but it no longer measures the column.
5. The lighter soot core shows the scorch's radial streaks meeting at the centre at +1760..+3700: judged item.

## Requests

Resolved since phase 1 (checked 2026-12-01 04:25, no action left): the hub, `game.js` and `stubs/layer0.js` no
longer call or define `setNapalm`; `stubs/timeline0.js` has no `CADENCE` / `SQUAD_OFFSETS` copies; `atlas-view.html`
has no `wip` / `dev` texture options; `measure.mjs --base <ms>` answers the baseline request (b) (M1 keeps the -280
baseline: the GIF's f013 has its own reticle, so a reticle-free baseline compares worse, ring +200 G -8 and +480 R 17).

- **INTEGRATION** (`measure.mjs`, resolved at landing: `smokeRB` = composite R - B of the darkest quarter of the
  smoke box): a C7 hue metric, or a written definition of "dead smoke R - B <= 8 at +2000" (sprite colour or
  composite, and over which pixels). Its bound is now an orchestrator question (Landing fix 1, Requests).
- **INTEGRATION** (information for the 10.10 run at landing): EXPLOSION changed `groundFx.js` and `timeline.js` after
  the first integrated M1 (04:06; published 04:20). Live M1 now fails only white +720, orange +1280 and cap SD +360
  (numbers in Phase 2, part 2). `top` on M1 reads the impact shaft over tan ground (170 = frame top), not the column;
  if `measure.mjs` should report the column, it could ignore rows whose run is the shaft (a run narrower than ~20 px
  above the cap), your call.
- **AIRCRAFT / ABILITY** (information for phase 3, A2 / 10.3): at the first impact F1 is drawn ~63 GIF px above S1's
  impact point, the GIF's fighter ~105-118 px (M1 +0 frame against f016; GIF estimate by eye, its dark-pixel centroid
  also catches the curb). F1 crosses the column's neck from +0 to +120, so a dark fighter sits on the white column in
  those frames. 7.2 expected the true 37.5 u lane to answer A2; on M1 the ~50 px gap is still there.
- **Orchestrator** (spec, not a role file): (1) EXPLOSION item 5 says M1 "matches the phase-1 numbers"; it does not:
  the phase-1 frames were 14 ms older than their labels, S1 lands on other ground, and the old baseline had the old
  reticle's red dot over the impact (core read 0.80 against it; the same soot reads 0.675 on bare ground). (2) The 7.3
  numbers depend on the click time: the sprite boil noise runs on absolute render time (`sprites.js`, unowned), so
  white at +480 swings 357-522 and orange at +1280 21-144 over four click times 0-1 s apart, with identical ages.
  M1 itself is deterministic (S = 0); a gate on one click time can flip on another. If a stable gate matters, either
  measure 7.3 over several click times or make the boil phase relative to the strike (an unowned-file decision).

## Landing fix 1 (2026-12-01)

INTEGRATION's landing run failed 10.3 B2, 10.10 C1, C2, C3 (the 7.3 rows and the SPEC 3.1 bars) and C7 in my files.
I tuned in a snapshot of the integrated tree (`$F1/snap`, `$F1` = `$S/fix1`; my five originals in `$F1/orig`, md5 in
`$F1/md5_before.txt`, still equal to live at publish time) and published `billows.js`, `timeline.js` and `impactCore.js`
at 05:55 (md5 live = snapshot: e5fab619..., 0828441c..., 176f818f...). `groundFx.js` and `textures.js` are unchanged.
Every change carries a "landing fix 1" comment in the code with the numbers that chose it.

### What I did

1. **B2, nothing before t0** (`impactCore.js`, `billows.js`). The release pre-light is gone: `PRE_MS`, `PRELIGHT` and the
   -40 ms white pop lit the ground and put a white dot on the bomb in the frames labelled -40 and -17. The light track
   now starts at `[-0.5, 0]`, the pop draws from t0, and both layers skip a strike while its render age is below
   -0.5 ms (`START_TOL_MS`: float error in the render clock). `TL.PRELIGHT` (SPEC.md timeline interface, "optional")
   has no reader left; I kept the export because SPEC.md lists it.
2. **C1, a taller column** (`timeline.js` `COLUMN.tall {y0 24, k 1.45, w 4, aspect 0.5}`, `billows.js` `tallY` /
   `tallAsp`). Every design height above 24 u is drawn at `24 + 1.45 (y - 24)`, C1-smooth over 24 +- 4 u. Sprites take
   half the stretch as vertical elongation, so the taller neck has no gaps. The ball, the widths and every layer's
   design heights stay as tuned. `impactCore.js` reads the stretch back for its occlusion envelope (`envR`, inverse).
   The neck widened (d 14 -> 18 u, spine 14 -> 17, settled 15 / 14 -> 19 / 17), because the stretched neck pinched
   to a waist (capW at +720 33).
3. **The impact shafts stop reading as the column top** (`impactCore.js` `SHAFT`). The camera-left shafts merged into one
   pale beam about 10 GIF px wide. That beam passed the fire mask over tan ground up to the frame top (top 170 from +0 to
   +240), so the column was never measured. Now there is no wide shaft. Each shaft stands on its own screen-x slot
   (`slots`, 3.5 u about 6 GIF px apart, at a hashed depth) and is shorter (len 100-120 -> 95-110 u). Counts 5 / 2 / 4 ->
   5 / 1 / 2. They are separate hairlines (SPEC 3.3: 2-6 GIF px streaks).
4. **Heat and skins for the taller column** (`timeline.js`):
   - `HEAT_CAP` runs 0.02-0.07 cooler from +0 to +880.
   - `HEAT_BASE` runs 0.01-0.075 cooler at +240 and over +480..+720, and 0.005-0.02 warmer at +320 / +400.
   - The cream-phase skins are almost off from +320: `SKIN` / `SKIN_RIM` 0.03 / 0.10 at +320; they were the
     cap's dark-crease contrast at +360.
   - `SKIN_BALL` 0.62 / 0.58 -> 0.50 / 0.46 at 0 / +160, a whiter ball rim in the white phase.
   - `HEATK` gives an even orange for the dying cap (T 0.4-0.6).
   - `DEAD.cover` 0.20 -> 0.185 (C6, see open problem 1).
5. **The neck core and the axis strand** (`timeline.js` `COLUMN.neckCore`, `COLUMN.strand`; `billows.js`). measure.mjs
   seeds its fire component at the impact, and the -280 baseline has the reticle's arcs 28 and 37 GIF px above it. Fire
   must be about 50 brighter than those arcs to cross them. So whenever the neck cooled, the cap fell off the
   component (capW 0, orange 941-1324).
   - Over +480..+900, the BODY sprites in the neck band (design y 20-33 u) burn at T >= 0.78, with 0.4x crease
     contrast, half width, drawn 25 u nearer: a hot, fine-grained core up the neck.
   - Over +950..+1350 the axis strand burns at T 0.75 and is drawn in front of the dying ball: the GIF's thin bright
     strand under the floating cap. It joins the dying cap to the ground (capW at +1120 / +1200 was 20 / 10).
6. **White peaks** (`billows.js`):
   - The ramp's 0.95 stop (242,238,229) -> (242,237,220), so a texel reads clipped white only from T ~0.94.
   - BODY / CAP run 0.08 / 0.11 cooler over +480..+880.
   - The top of the head runs 0.11 cooler from +1100. The taller top made the dying cap 159 GIF px tall at +1120
     (GIF ~120), with too much orange.
   - Boil 0.30 -> 0.22 in the orange phase, and 0.34 over +700..+880. The boil's peaks printed white specks; late
     on, the grain holds the cap's contrast.

### Evidence (command -> result; all on live after publishing unless marked snapshot)

- Snapshot = the winning variant K9: `$F1/run.sh fin all` (25 times, solo strike 1) -> the bar summary is identical to
  K9's; programs 23 -> 23, 0 page errors.
- **B2**, the task's own commands:
  - `capture.mjs --prefix col --strike 1 --army 0 --fxonly column --times -40,-17,0` and the same with
    `--fxonly core --prefix core` -> rc 0. Pixel diff (`$F1/pxdiff.mjs`) against `--fxonly camera` (no fire layer):
    column and core 0 px differ at -40 and at -17. At 0 they differ in 139k and 216k px (the fire starts at t0).
  - `$F1/b2live.sh HIGH|LOW` = `--army 1 --strike k --times -40,-17` for k 1, 2, 4, against the same with
    `--fxoff core,column,ground,old` (`old`: the legacy effect, which fills in when core is off).
    - Strike 1: 0 px differ at -40 and -17, on HIGH and LOW.
    - Strikes 2 and 4 differ only through the earlier strikes' fire. With `--solo k` (`$F1/b2solo.sh`), 0 px differ
      at -40 and -17 on HIGH and LOW, and the strike draws at 0.
    - `check_meta.mjs <meta> --army 1` -> PASS bombs: S1 8.5 / 4.2 px, S2 11.4 / 5.6, S4 7.7 / 3.7 (limits 12 / 6).
      PASS programs 23 -> 23, errors none, calls peak 44-46 <= 85 (HIGH) and 29-31 <= 60 (LOW). Army kills
      3,4,6,3,4, survivors H1 H2 Q5a-c R3.
  - Sheet `$F1/b2_live.png` (S1, S2, S4 at -40 / -17 HIGH / -17 LOW) looked at: only the dark bomb over its ring, no
    light, no pop. S2 and S4 read against bare ground; S1 sits on the curb by the building (army layout, not mine).
- **C1**: `capture.mjs --out cap/L_C1 --prefix col --strike 1 --army 0 --solo 1 --fxonly column --times -280,0,120,200`
  and `measure.mjs --ours cap/L_C1 --prefix col --ref 16` -> top at +200 **134** (>= 130; was 102). Top at +0 / +120:
  121 / 131.
- **M1**: `$F1/run.sh L_m1 m1` (`capture.mjs --prefix m --strike 1 --army 0 --solo 1 --times
  -280,0,120,200,360,480,720,1280,1760,2000,2880,3700`, then `measure.mjs` and
  `$S/p2/sd2.mjs <dir> tools/harness/ref m 360,480,720`) -> programs 23 -> 23, 0 page errors. Every 7.3 row passes
  except smokeRB (next table).
- **S31**: `$F1/run.sh L_s31 s31` (times -280,0,40,...,2880) -> every SPEC 3.1 bar passes except the `top` rows
  (Requests).

| Row | +ms | GIF | before (live, 04:20 files) | now | Target |
|---|---|---|---|---|---|
| C1 column top | 200 | 149 | 102 | **134** | >= 130 |
| top / baseW | 120 | 2.38 | 2.74 | 2.11 | >= 1.9 |
| baseW | 0 / 200 | 65 / 45 | 63 / 60 | 63 / 60 | <= 80 / <= 60 |
| white px | 0 / 40 | 3553 / 3669 | 2451 / 2750 | **3081 / 3329** | >= 2500 / 3000-4500 |
| white px | 80..200 | 3374-3831 | 3142-3279 | 3683-4023 | 3000-4500 |
| white px | 240 / 320 / 360 / 400 | 2572 / 1842 / 1241 / 1000 | 3115 / 2049 / 1346 / 907 | **2709** / 1544 / 1115 / 762 | 2000-3000 / 1300-2400 / 1000-1500 / 700-1500 |
| white px | 480 / 560 / 640 | 343 / 137 / 18 | 438 / 215 / 182 | 370 / 144 / **83** | 250-450 / 50-350 / <= 100 |
| white px | 720 | 1 | 59 | **16** | <= 20 |
| white px | 800 / 1120 / 1200 | 1431 / 0 / 0 | 50 / 17 / 0 | 17 / 29 / 11 | <= 100 |
| capW | 240..720 | 41-60 | 41-58 | 35-54 | 35-65 |
| capW | 1120 / 1200 | 46 / 45 | 20 / 10 | **35 / 36** | >= 30 |
| orange px | 0 / 200 | 3289 / 4195 | 3645 / 3841 | 3914 / 3463 | <= 4500 / <= 5000 |
| orange px | 480..720 | 4161-5133 | 3571-4111 | 4718-5719 | 3500-6000 |
| orange px | 1120 / 1200 | 2923 / 2855 | 1422 / 484 | **3075 / 1909** | 1500-3500 |
| orange px | 1280 | 444 | 21 | **328** | 250-700 |
| baseW | 1120 / 1200 | 4 / 5 | - | 13 / 12 | <= 15 |
| comp | 0..200 | 7662-9503 | 6939-8084 | 7556-8879 | >= 6000 |
| cap SD | 360 | 14.4 | 27.8 | **16.7** | 11-19 |
| cap SD / grain | 480 | 18.6 / 11.2 | 26.1 / 10.7 | 24.7 / 11.0 | - / >= 9 |
| cap SD / grain | 720 | 34.4 / 13.9 | 28.6 / 11.8 | 28.0 / 11.4 | >= 27 / >= 11 |
| ring | 0 dR / 200 / 480 | 46 / (42,20,-10) / (-3,-9,-22) | 52 / (42,5,-21) / (9,1,-9) | 52 / (42,7,-20) / (9,2,-9) | 30-60 / +-15 |
| darkFrac | 0..1200 | <= 0.019 | 0.001 | 0.003 | <= 0.10 |
| core | 3700 | 0.525 | 0.78 | 0.78 | 0.76-0.90 |
| smoke | 1760 / 2880 | 0.523 / 0.988 | 0.767 / 1.0 | 0.763 / 1.0 | 0.76-0.92 / >= 0.97 |
| smokeRB (C7) | 2000 | 13.1 | 33.8 | **39.8** | <= 8 (fail) |

- **LOW** (`$F1/run.sh finLOW all --quality LOW`, snapshot = live) -> rc 0, programs 23 -> 23, 0 page errors. The bars
  are tuned on HIGH, and LOW never met them. On LOW the original files (`origLOW`, run through `--swap`) fail 16
  table bars plus cap SD +360 (30.0) and grain +720 (9.4). The 16 bars:
  - baseW +200 / +1120;
  - capW +1120 / +1200;
  - glow +200 / +480;
  - orange +0, +1120, +1200, +1280;
  - white +240, +320, +360, +640, +720;
  - smokeRB.

  The new files fail 15 table bars plus grain +480 / +720 (8.9 / 10.2):
  - baseW +200 / +1120 / +1200 (69 / 20 / 17);
  - glow +200 / +480;
  - orange +480 / +560 (6544 / 6172) and +1280 (728);
  - top/baseW +120 (1.75);
  - white +80..+160 (4718-5031), +240 (3247), +640 (113);
  - smokeRB.

  LOW keeps every other sprite at 1.25x size, so the silhouette is about 25 % wider and whiter. Sheets
  `$F1/sheet_LOWa.png` / `sheet_LOWb.png` (HIGH over LOW, +0..+2880) looked at: LOW tells the same story, with the
  same strand and neck core and a slightly lumpier column.
- `node $S/p2/layers_node.mjs <snapshot>` -> ALL PASS (I-9 fields, no non-finite sprite field, Math.random / Date.now /
  performance.now throwing during impact / update, two runs put the same sprite counts).
- Full ability, live: `capture.mjs --army 1 --strike 1 --times 0,300,800,1100,1600,2100,2500,3300,3800,4500,5500,7000`
  -> check_meta all pass: impacts [90, 138, 181, 212, 280] miss 0, fighters peak 2, programs 23 -> 23, calls 49,
  army as above. Sheets `$F1/army_a.png` / `army_b.png` looked at: five tall white-then-orange columns, each new one
  over the older ones, dying to grey smoke and scorch, little black soot.
- Greps on my five files:
  - R1: one hit, the allowed `replaces: [PIECE.EXPLOSION, PIECE.NAPALM]`.
  - R2: none.
  - I-12: only comments (textures.js keeps its bake statistics at init).
  - Imports carry no query string.

### Open problems after landing fix 1

1. **C7 (smokeRB <= 8 at +2000) cannot be met with C6 as defined.**
   - smokeRB is the composite's R - B over the darkest quarter of the box. The bare tan ground there reads 67.
   - Unmixing against the -280 baseline (`$F1/smokec.mjs`), the smoke's own colour is near neutral: R - B 7 / 17 / 27
     if its luminance is 30 / 45 / 60. It is about half transparent (alpha 0.45-0.68).
   - Fully neutral smoke at the same darkness would still read about 34. Reaching 8 needs about 90 % cover (C6 caps
     the darkness: smoke >= 0.76 at +1760) or a strongly blue smoke (R - B about -50).
   - The GIF itself reads 13.1.
   - smokeRB went 33.8 -> 39.8 because the wider neck's smoke had to be lighter for C6 (0.753 -> 0.763 with
     `DEAD.cover` 0.185).
2. **Late dead smoke reads olive over the ground** (judged, pre-existing: identical with the original files, sheet
   `$F1/army_olive3.png`). It shows at +2500..+5500 of the full ability, over the grey road too: road (155,137,120) ->
   (122,113,82), so B drops more than R and G. The boil noise puts dead-smoke texels at T 0.1-0.2, where the FIRE ramp is
   warm brown. `DEAD_TINT` only neutralises T 0-0.05. A fix (less boil or a stronger tint in the dead branch) would
   darken the smoke and cost C6's thin margin, so I left it for a decision on C6 / C7.
3. **Thin margins**:
   - white +720 16 (<= 20); white +400 762 (>= 700);
   - cap SD +720 28.0 (>= 27); grain +720 11.4 (>= 11);
   - capW +720 35 (>= 35); smoke +1760 0.763 (>= 0.76);
   - C1 top 134 (>= 130).

   The cap-SD box result at +720 depends on one FLANK lump. White +480 swings with the click time (phase 2, open
   problem 3).
4. **Judged items for phase 3**: a bright hot root at the base at +1120..+1280 (the strand, by design: the GIF's
   strand under the floating cap). From +480, a fine-grained hot core shows up the neck.

### Requests (landing fix 1)

- **INTEGRATION**: bump the I-10 import-map version for `billows.js`, `timeline.js` and `impactCore.js` (changed at
  05:55); `groundFx.js` and `textures.js` are unchanged.
- **Orchestrator** (spec):
  - **C7.** Keep C6 and C7 as they are, and C7 cannot pass (open problem 1). Please choose one:
    - a bound on the composite that allows for the ground (about <= 40 on S1's tan ground);
    - a C7 metric on the smoke's own colour, unmixed against the baseline (ours 7-17);
    - a darker C6 (about 90 % cover in the densest quarter);
    - or accept blue smoke.
  - **The SPEC 3.1 `top` rows** (85-118 at +0, 95-125 at +40..+120, 95-120 at +240..+720) conflict with 10.10 C1
    (>= 130 at +200). Ours reads 121-145 from +0 to +720, now that `top` measures the column instead of the shaft:
    121 / 124 / 128 / 131 at +0 / +40 / +80 / +120 (3-6 px over), 134-145 at +240..+720 (14-25 px over). The
    +240..+720 rows cannot hold with C1: a column 130 tall at +200 cannot be 120 tall 40 ms later. The GIF's own top falls
    from 149 to 103 there only because its cap leaves the seed window in the mask. The +0..+120 rows could be met by a
    slower rise (about 5 px lower at +0..+120, still 130 at +200), at some risk to the white and comp rows. Please
    confirm that C1 supersedes the `top` rows, or keep +0..+120 and I will tune the rise.
  - Information: `TL.PRELIGHT` (SPEC.md timeline interface, optional) has no reader since B2; drop it from SPEC.md
    if you agree, and I will remove the export.
- **AIRCRAFT / ABILITY** (information, unchanged from phase 2): F1 crosses the white column's neck at +0..+120 (sheet
  `$F1/sheet_LOWa.png`, top row).
- **INTEGRATION** (information): measure.mjs's -280 baseline holds the reticle arcs 28 and 37 GIF px above the
  impact. Fire must be about 50 brighter than an arc to pass the mask there, so the arcs decide whether the cap joins the
  component (capW and orange late). The neck core and the strand exist partly for this.

## Landing fix 2 (2026-12-01)

INTEGRATION's recheck failed 10.10 C7 (smokeRB 39.8 at +2000) and the C3 SPEC 3.1 `top` rows in my files. I tuned in a
fresh snapshot of the live tree (`$F2` = `$S/fix2`; `$F2/snap`; my five originals in `$F2/orig`, md5 in
`$F2/md5_before.txt`, still equal to live at publish time) and published `billows.js` and `timeline.js` at 06:58 (md5 live =
snapshot: 241e654f..., dba8d6fa...). `impactCore.js`, `groundFx.js` and `textures.js` are unchanged. The edits are written by
`$F2/publish_edits.mjs` (anchored replacements, each with a "landing fix 2" comment carrying its numbers).

### What I did

1. **C7: grey dead smoke, same darkness** (`billows.js`, `timeline.js` `DEAD`).
   - A fully dead sprite now shows `TL.DEAD.rgb` flat (SPEC 1.7.2 already names that field as the dead smoke's colour; nothing
     read it). Its ramp temperature and its boil go to 0 with the dead fraction, and its colour multiplier takes the FIRE
     ramp's T 0 stop (46, 39, 36) to `DEAD.rgb`. The tint and the cooling follow the dead fraction squared, so the dying column
     stays dark red-brown and only the dead smoke turns grey. `DEAD_TINT` is gone.
   - `DEAD.rgb` (0.20, 0.18, 0.17) -> (0.35, 0.345, 0.41), a light cool grey, under a denser cover, `DEAD.cover` 0.185 -> 0.42.
     Lighter smoke with more cover gives the same darkness but a grey composite (C10 "hue only": smoke at +1760 0.763 -> 0.83).
   - **Why it could not pass before:** near-black smoke at 20 % cover over the tan ground (R - B 63-67 in the box) cannot read
     below about 34, and the boil drew warm-brown texels at T 0.1-0.2. Now the dense smoke composites to about (93, 88, 90).
   - **Root cause of the olive tail (open problem 2 of landing fix 1).** The scene target is R11F_G11F_B10F (`post.js`). B has a
     5-bit mantissa: steps of 2/255 near 0.33. A dozen nearly transparent layers move R and G toward the smoke's colour, but B
     stays stuck on the ground's value, so faint smoke reads olive over the decal and the road. Proof: with clear = 1 an
     opaque smoke reads exactly (89, 84, 104); at clear 0.2 the same sprites read (89, 83, 84).
   - **Fix: the smoke clears by tearing, not fading.** Its alpha follows clear^0.35. Erode opens holes along the creases up
     to 1 (`DEAD_CLEAR_POW`, `DEAD_ERODE_END`). `DEAD.clear` was `[1520,1] [1760,1] [2240,0.45] [2560,0.15] [2880,0]` and is now
     `[1760,1] [2000,0.85] [2240,0.45] [2560,0.25] [2880,0]`. The smoke now clears on the GIF's clock:

     | | +2000 | +2240 | +2400 | +2560 |
     |---|---|---|---|---|
     | box luminance ratio, ours | 0.83 | 0.90 | 0.96 | 0.99 |
     | box luminance ratio, GIF | 0.60 | 0.86 | 0.92 | 0.96 |

     Green-hue px (`$S/green.mjs`) at +2240 / +2400 / +2560: 31 / 139 / 0. The 04:20 files gave 306 at +2240 and 62 at
     +2560. The same colour cleared by alpha gave 2661 at +2560.
   - **LOW** keeps about half the sprites, so its dead sprites take the cover over 0.7x the depth (`DEAD_DEPTH * 0.7`).
     LOW smoke at +1760 0.855 -> 0.834, smokeRB 14.0 -> 2.4 (HIGH: 0.83 / 2.9). The HIGH path is byte-identical with or
     without this line.
2. **C3: the SPEC 3.1 `top` rows at +0..+120, with C1 kept** (`timeline.js` `COLUMN.tall.kT`, read by `billows.js`).
   - billows draws the stretch `k` from `kT` over the first 240 ms: `[0,1.39] [40,1.39] [80,1.36] [120,1.34] [160,1.37]
     [200,1.43] [240,1.45]`. The column rises slowly to +120 and fast over +120..+200, as the GIF's does.
   - `k` (1.45) stays the settled value. impactCore's occlusion envelope reads it back; over +0..+240 that envelope is up to
     ~5 % off in design height above 24 u, so I left `impactCore.js` untouched.
   - Calibration: top moves about 67-75 px per unit of k (constant k 1.33 / 1.39 / 1.45 gave top 113 / 117 / 121 at +0 and 125 /
     130 / 134 at +200).

### Evidence (command -> result; on live after publishing unless marked)

- **C7, INTEGRATION's command 1** (`capture.mjs --out $F2/cap/live_m1 --prefix m --strike 1 --army 0 --solo 1 --times
  -280,0,120,200,360,480,720,1280,1760,2000,2880,3700 && measure.mjs --ours <dir> --prefix m --ref 16`, then INTEGRATION's
  `bars.mjs <dir> m1`):
  - rc 0, programs 23 -> 23, 0 page errors, **fails 0**;
  - smokeRB at +2000 **2.9** (was 39.8; GIF 13.1);
  - smoke 0.83 at +1760 and 1.0 at +2880 (C6: 0.76-0.92 / >= 0.97);
  - every other M1 row as before. Top/baseW at +120 is 1.98 (was 2.11; >= 1.9).
- **C3, INTEGRATION's command 2** (25 times, `$F2/cap/live_s31`, `measure.mjs`, INTEGRATION's `bars.mjs <dir> all`):
  - rc 0, programs 23 -> 23, 0 page errors, **fails 0**;
  - top +0 / +40 / +80 / +120: **117 / 120 / 121 / 123** (was 121 / 124 / 128 / 131; bars 85-118 / 95-125). All pass now;
  - top at +160 / +200: 129 / **133** (C1 >= 130);
  - top +240..+720: 134-145, unchanged (bar 95-120; still "superseded by C1" in bars.mjs; see open problem 1);
  - every other bar unchanged, row for row, from +240 to +1440. The changed frames are +0..+200 and the dead smoke;
  - cap SD / grain at +360 / +480 / +720 (`$S/p2/sd2.mjs`): 16.7 / 24.7 / 28.0 and 7.3 / 11.0 / 11.4, as before;
  - SPEC 3.1 "top at +0 >= 90 % of +160's": 0.907 (was 0.903).
- **Live = snapshot:** 25 of 25 PNGs byte-identical to the snapshot run (`snapall2`), which is itself byte-identical to the
  tuned candidate `c1`.
- **C1 alone** (`--fxonly column --times -280,0,40,80,120,160,200`, `bars.mjs <dir> col`) -> fails 0: top at +200 133, baseW
  56 / 60, top/baseW 2.08; tops 117 / 119 / 121 / 123 / 129 / 133.
- **B2** (`--fxonly column` vs `--fxonly camera`, `--times -40,-17,0`, `$F1/pxdiff.mjs`) -> 0 px differ at -40 and -17; 137k
  px at 0.
- **LOW** (snapshot = live files, `run.sh snapLOW2 all --quality LOW`) -> rc 0, programs 23 -> 23, 0 page errors. smokeRB 2.4,
  smoke 0.834 / 1.0. 21 LOW bars fail, against 26 on INTEGRATION's LOW run of the 04:20 files (`S31L`, my strict
  `bars_hard.mjs`). The LOW fails are all ones it had before; the top +40..+120 and white +80 rows now pass on LOW.
- **Full ability** (snapshot = live files; `--army 1 --strike 1 --times 0,300,800,1100,1600,2100,2500,3300,3800,4500,5500,7000`,
  HIGH and LOW; `check_meta.mjs <meta> --army 1`) -> all rules pass:
  - impacts 90,138,181,212,280, miss 0; fighters peak 2; programs 23 -> 23; errors none;
  - calls peak 49 (HIGH) / 32 (LOW);
  - kills 3,4,6,3,4, survivors H1 H2 Q5a-c R3.
- **Click time:** the dead smoke no longer boils, so smokeRB does not depend on it. With `-1600` prepended, smokeRB and smoke
  are the same: 2.9 / 0.83.
- `node $S/p2/layers_node.mjs F:/Code/Applications/Precision_strike_fable` -> ALL PASS.
- Greps on my files:
  - R1: one hit, the allowed `replaces: [PIECE.EXPLOSION, PIECE.NAPALM]`;
  - R2: none;
  - I-12: only the header comment;
  - imports carry no query string.
- **Sheets looked at:**
  - `$F2/smoke_v1.png`, `smoke_v4.png`, `smoke_v567.png`, `smoke_v8.png`: the dead-smoke candidates;
  - `$F2/rise_cmp.png`: GIF / before / after at +0..+240;
  - `$F2/army_high.png`: the full ability;
  - `$F2/cmp_live.png`: compare.ps1, GIF vs live at 0 / 120 / 200 / 1600 / 1760 / 2000;
  - `$F2/gif_masks_a.png`, `gif_masks_b.png`, `gif_top_zoom_c.png`: the GIF's fire mask.
  - What they show: a grey pillar of smoke where the column stood, torn away by +2560, little black soot. The full ability
    shows five tall white-then-orange columns, each new one over the older ones.

### Open problems after landing fix 2

1. **The SPEC 3.1 `top` rows at +240..+720 (95-120) still read 134-145.** They cannot hold with C1 (>= 130 at +200) unless the
   column drops 10+ px in 40 ms and stays short. I did not do that, because the owner asked for a tall column.
   - New evidence: measure.mjs's GIF top of 138 / 149 at +160 / +200 is not the column. It is the fighter's warp flash and
     its exhaust pearls, joined to the column in the fire mask (`$F2/gif_masks_a.png` tiles f20 / f21; `gif_top_zoom_c.png`:
     at f21 the component's top is the pink-white flash, with the orange pearls trailing down to the cap; at f22 the flash
     is cyan and no longer joined, and top reads 103).
   - Scanned up from the impact to the first row narrower than 8 px (`$F2/tools/topup.mjs`), the GIF's column is 99 / 98 /
     101 / 103 px at +120 / +160 / +200 / +240. This scan is noisy in frames where the dither breaks rows near the impact.
   - So the 3.1 `top` rows match the GIF's column, and C1's 130 was set from the flash. This is the orchestrator's call
     (Requests).
2. **Judged: the dead smoke is blue-grey.** Over the tan ground the dense smoke composites to neutral, (93, 88, 90). Over the
   grey road it reads bluish, because C7 is a composite bound on tan ground. A less blue smoke loses the margin: B 0.395 gives
   smokeRB 5.9, B 0.38 gives 8.7 (fail).
3. **Thin margins:**
   - top +0 117 (<= 118); top +120 123 (<= 125); top0 / top160 0.907 (>= 0.90); C1 133 (>= 130); top/baseW +120 1.98 (>= 1.9);
   - smoke +1760 0.83 (0.76-0.92);
   - from landing fix 1: white +720 16; cap SD +720 28.0; grain +720 11.4; capW +720 35; white +400 762.
4. **Information for every role:** any effect made of many nearly transparent layers drifts toward yellow on HIGH, because
   R11F_G11F_B10F holds B less precisely than R and G. Fewer, denser layers avoid it.

### Requests (landing fix 2)

- **INTEGRATION**: bump the I-10 import-map version for `billows.js` and `timeline.js` (changed at 06:58; today `?v=ab2`).
  `impactCore.js`, `groundFx.js` and `textures.js` are unchanged.
- **INTEGRATION** (information): `bars.mjs` can count the `top` rows at +0..+120 as hard again; they pass (117-123).
- **Orchestrator** (spec): decide the SPEC 3.1 `top` rows at +240..+720 against 10.10 C1, with open problem 1's evidence.
  Either:
  - (a) C1 supersedes them, and the column stays about 134-145 GIF px, the owner's "tall";
  - or (b) the column follows the GIF's own height (about 100-125 px). Then C1 must be recalibrated to the GIF's column
    (it was set from the flash), and I would lower `COLUMN.tall.k` from 1.45 toward about 1.1.
- Unchanged from landing fix 1: `TL.PRELIGHT` has no reader (SPEC.md lists it as optional); F1 crosses the neck at +0..+120
  (AIRCRAFT / ABILITY, information).

## Landing fix 3 (2026-12-01)

INTEGRATION's re-check 2 failed 10.10 C3 in my files: the SPEC 3.1 `top` rows at +240..+720 (134-145 GIF px) and the
side-view ruler bars (outer top 78.7-82.2 u at +120, above the frame top at +800, ball 18-29 u). ABILITY_SPEC 13 OD2
(written at 08:19) has already settled the GIF-px rows: SPEC 3.1's column-top bars are replaced by C1 plus an upper bound,
"top <= 1.25 x the GIF's top at the same time". So my targets were: OD2 at every time from +0 to +1200, C1 kept, the SPEC
3.1 `top` rows at +0..+120 kept (INTEGRATION counts them as hard), and the side-view bars of SPEC 3.1.
Scratch: `$F3` = `C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/explosion/fix3`
(snapshot `snap/`, originals and md5 in `orig/`, `md5_before.txt`, run script `run.sh`, checkers in `tools/`). Live
`billows.js` and `timeline.js` were still equal to the snapshot when I published (10:41-10:42). md5 now: billows
2e4ca295..., timeline b2a6e11f.... `impactCore.js`, `groundFx.js` and `textures.js` are unchanged.

### What I did

1. **Column height over time** (`timeline.js` `COLUMN.tall.kT`; billows now reads it over the column's whole life).
   - k is 1.39 / 1.36 / 1.27 / 1.35 / 1.42 / 1.33 / 1.26 / 1.23 / 1.22 / 1.45 at +0 / +80 / +120 / +160 / +200 / +240 /
     +320 / +400 / +800 / +1100.
   - The jet reaches its full height at +200 (C1). The head then settles back by +240..+320 and holds while `rise` creeps
     the cap up. Over +800..+1100 the dying column floats back up to the old 1.45, so the death bars keep their tuning.
     With k 1.24 held late, capW at +1200 fell to 26 (>= 30).
   - C1 (>= 130 at +200) and OD2 (<= 128.75 at +240) together force the top down between +200 and +240. It drops 6 px
     (132 -> 126), a short settle. The sequence sheet `$F3/cmp_seq.png` (+80..+320 every 20 ms) shows it as a gentle
     settle of the white column.
   - Calibration: about 65 GIF px of `top` per unit of k at +240, and 80 at +640 (`rise` included). In the side view,
     about 0.46 u per 0.01 of k.
2. **White px at +360 / +400** (`timeline.js` `HEAT_CAP`): +360 0.87 -> 0.88 and +400 0.85 -> 0.86. The shorter column
   had lost white px: 1002 / 672 (7.3: 1000-1500; SPEC 3.1: 700-1500). Now 1078 / 758.
3. **Cap SD at +720** (`billows.js` boil): 0.34 -> 0.38 over +700..+880. The cap box (h 60-80 GIF px) now samples
   higher up the head, which is more even: SD 26.1 -> 27.6 (>= 27). A boil of 0.39 gave SD 28.0 but white px 19 at +720
   (<= 20), so I kept 0.38 (white px 15).

### Evidence (command -> result; on live after publishing)

- **INTEGRATION command 1** (`capture.mjs --out $F3/cap/live_all --prefix m --strike 1 --army 0 --solo 1 --times
  -280,0,40,...,3700` (their 25 times), `measure.mjs --ours <dir> --prefix m --ref 16`, their `recheck2/bars.mjs <dir> all`,
  my `tools/od2.mjs`, their `sd2.mjs` and `churn.mjs`):
  - rc 0, programs 23 -> 23, 0 page errors; bars.mjs **fails 0** with no soft-flagged row left except the old 95-120 rows;
  - top at +0..+1200: 117 / 120 / 121 / 118 / 127 / **132** / **126** / 121 / 121 / 120 / 125 / 123 / **124** / 125 / 86 /
    123 / 89. The OD2 limits are 126.25 / 137.5 / 145 / 155 / 172.5 / 186.25 / 128.75 / 133.75 / 135 / 136.25 / 138.75 /
    128.75 / 126.25 / 128.75 / 130 / 135 / 140, so **od2 fails 0** (it was 9). The old 95-120 rows read 120-126; only
    +400 is within them;
  - +800 reads 86 because the component breaks about 90 px up; the top is not gated there. The side view gives the
    +800 height;
  - C1: top +200 132, baseW 63 / 60, top/baseW at +120 1.90 (118 / 62). C2: orange 3896 / 3464 / 328;
  - 7.3: white +360 / +480 / +720 1078 / 323 / 15; ring dR 52, (42, 7, -20) at +200, (9, 2, -9) at +480; cap SD +360 /
    +720 15.6 / 27.6; grain +480 / +720 11.0 / 11.7;
  - darkFrac max 0.002, core 0.78, smoke 0.83 / 1.0, smokeRB 2.9;
  - SPEC 3.1: every other bar holds (capW 35-65 at +240..+720: 54..39; death bars at +1120 / +1200 unchanged: baseW 13 /
    12, capW 35 / 36, orange 3075 / 1909). top0 / top160 0.921 (>= 0.90), capW0 / capW160 0.946. Churn 17.0 (10-25),
    cap centroid move 1.15 px (<= 2).
- **INTEGRATION command 2, side view** (`capture.mjs ... --cam side --ruler 1 --times -280,0,120,400,800,1200`, their
  `ruler.mjs <dir> side 0,120,400,800,1200 [m280]`):
  - rc 0, programs 24 -> 24, 0 page errors;
  - **outer top at +120: 79.5 u with the orange mask and 76.1 u with the rise mask (72-80; it was 82.2 / 78.7)**;
  - **outer top at +800: 84.8 u (80-88; it was above the frame top, > 89.5 u)**. At +0 it is 79.3 / 75.7 u;
  - axis lean at the SPEC 3.1 side-command times (0, 120, 800, 1200) with the orange mask: 2.4 / -0.3 / -1.1 / 0.9 deg.
    With the rise mask: -2.9 / -2.3 / -2.0 deg at 0, 120 and 1200. At +800 the rise mask fails: 41.0 u and 13.7 deg,
    because above the horizon the sky is brighter than the orange column (rise < 50). The base had the same 41.0 u and
    14.0 deg;
  - lean at +400: -5.4 deg with the orange mask (was -1.6) and -2.3 deg with the rise mask. +400 is not in SPEC 3.1's
    side command, and the orange mask (R - B >= 60) drops most of the cream column there: the runs it keeps are
    fragments 16-53 px long, with centres from 489 to 582 px. So that number is noise (open problem 2);
  - **ball: still fails** (open problem 1). ruler.mjs gives 17-21 u (orange mask) and 17-29 u (rise mask). Measured
    as SPEC 1.1.1's ground ball (`tools/sidediff.mjs`: widest run 6-40 u, by difference against the -280 frame), it is
    27.7 / 28.5 / 27.3 u at +0 / +120 / +800, unchanged from before this fix.
- **C1, column alone** (`--fxonly column`) -> top +200 132, baseW 56 / 60, top/baseW 2.00.
- **Full ability, HIGH and LOW** (`--army 1 --strike 1 --times 0,300,...,7000`, `check_meta.mjs <meta> --army 1`) -> rc 0,
  programs 23 -> 23, 0 page errors, **all rules pass**. Kills 3,4,6,3,4; survivors H1 H2 Q5a-c R3; calls peak 49 / 32.
- **LOW, command 1** with `--quality LOW` -> rc 0, programs 23 -> 23, 0 page errors. smoke 0.834, smokeRB 2.4. The 10 LOW
  bar fails are the kinds re-check 2 listed for LOW (baseW +200 69, top/baseW 1.58 (was 1.64), orange +1280 728, ring
  rows, top +0 119, white +160 / +240, baseW +1120 / +1200). OD2 on LOW fails at +240 (129 > 128.75) and +1120 (139 >
  135). 10.10 is gated on HIGH, so this is information.
- **Determinism**: a second live capture (-280, 0, 200, 240, 720, 1200) -> 6/6 PNGs byte-identical to `live_all`. The
  tuned candidate's 25 PNGs were byte-identical to the live run before I lowered the boil from 0.39 to 0.38.
- `layers_node.mjs` -> ALL PASS; `test_ability.mjs` and `test_army.mjs` -> rc 0.
- Greps on my files: R1 hits only the allowed `replaces: [PIECE.EXPLOSION, PIECE.NAPALM]`; R2 has none; I-12 hits only
  the header comment; imports carry no query string.
- **Sheets looked at:**
  - `$F3/cmp_live.png` (compare.ps1, GIF vs live at 0 / 120 / 200 / 240 / 400 / 640 / 800 / 1120): the same tall white
    column to +240, then an orange column of about 120-125 px against the GIF's 100-111;
  - `$F3/cmp_v3.png`, `cmp_seq.png`: the settle;
  - `$F3/z_side120.png`, `z_side400.png`: side-view crowns, and +800 now ends inside the frame.

### Open problems after landing fix 3

1. **The SPEC 3.1 side-view ball bar (32-40 u) cannot hold together with C1.** This is the orchestrator's call
   (Requests).
   - SPEC 1.1.1 defines the "ball" as the ground ball (base lobe): 36 u wide, centre y 10, range 32-40. Ours is 27-28.5 u
     in the side view. Since the phase-1 joint pass narrowed the ball for C1 ("a column, not a ball"), it is d 30 young
     and 34 late, down from 38 / 40.
   - Probe (`p/vb1.json`, `p/vb2.json`: ball d 30 / 34 -> 34 / 38, centre y 16 and 20). The side-view ground ball only
     reaches 30.1-31.6 u, still under 32, and C1 already fails: baseW at +200 61-62 (<= 60) and top/baseW at +120 1.87
     (>= 1.9). ruler.mjs's "ball" (the widest run above 30 u) reads 23-24 u.
   - The GIF keeps a 72-80 px ball with a 45 px baseW at +200 because its lower rim turns dark (the soot band). A ball
     that wide on our narrow base would need that dark band, or a lifted ball. The first adds black, the second floats
     the ball off the ground.
2. **ruler.mjs's +400 lean** (-5.4 deg, orange mask) is mask noise (above). The SPEC 3.1 times have leans of 2.4 deg or
   less.
3. **Thin margins:**
   - side top at +120: 79.5 u (<= 80);
   - top/baseW at +120: 1.903 (118 / 62). The core layer adds 3 px to baseW at +120: the ball's orange rim lit by the
     ground light passes the rise test. Without core it is 59;
   - C1 132 (>= 130); baseW +200 60 (<= 60, as before);
   - OD2 at +640: 124 (<= 126.25); at +240: 126 (<= 128.75);
   - cap SD at +720 27.6 (>= 27); white px at +720 15 (<= 20); white +360 1078 (>= 1000).
4. impactCore's occlusion envelope still reads `tall.k` 1.45 (the death-phase value). Over +320..+1000 it reaches up to
   ~6 u above the drawn top. Its shafts are gone by +320, so nothing visible changes.

### Requests (landing fix 3)

- **INTEGRATION**: bump the I-10 import-map version for `billows.js` and `timeline.js` (changed at 10:41-10:42; today
  `?v=ab3`).
- **INTEGRATION** (checks):
  - `bars.mjs`: score the `top` rows from +0 to +1200 against OD2 (<= 1.25 x the GIF's `top` from `m_measure.json`), not
    against 95-120 (`$F3/tools/od2.mjs` does this);
  - `ruler.mjs`'s "ball width" takes the widest run above 30 u, which is our neck and cap. SPEC 1.1.1 defines the ball
    as the ground ball (centre y 10). Please measure it below 30 u (`$F3/tools/sidediff.mjs`, or `$F3/tools/ball.mjs`,
    a copy of ruler.mjs with a 0-30 u ground-ball output);
  - +400 is not in SPEC 3.1's side command (0, 120, 800, 1200), and there the orange mask fragments the cream column;
  - the rise mask cannot read the column above the horizon in the side view (+800: 41.0 u, 13.7 deg).
- **Orchestrator** (spec): the side-view ball bar (32-40 u, SPEC 3.1 / 1.1.1) against 10.10 C1 (baseW <= 60 at +200,
  top/baseW >= 1.9 at +120), with open problem 1's evidence. Either:
  - (a) keep C1 and restate the ball bar for the narrow column, e.g. 26-32 u measured as the ground ball (ours 27.3-28.5);
  - or (b) relax C1 to about baseW <= 70 at +200 and top/baseW >= 1.7, and I widen the ball to SPEC 1.1.1's 36 u.
- **Orchestrator** (information): with OD2 the old SPEC 3.1 95-120 rows at +240..+720 read 120-126 and are not
  scored. C1 at +200 and OD2 at +240 together make the top fall between the two frames (here 132 -> 126).

## Judged round 1 fix (2026-12-01)

Scratch: `$F` = `C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/explosion/r1fix`.
I worked in a snapshot (`$F/snap`). Midway I synced the harness and the other roles' changed files into it (`army.js`,
`armyRules.js`, `aircraftFx.js`, `capture.mjs`, `measure.mjs`, `test_army.mjs`).

Publish: I first checked that the live md5s of my files still equalled `$F/md5_before.txt`. I then copied
`billows.js`, `timeline.js` and `impactCore.js`; `groundFx.js` and `textures.js` are unchanged. The final captures are
S1 `$F/cap/a9`, the same run from the live tree `$F/cap/live1`, S4 `$F/cap/s4b` and S2 over the older S1 `$F/cap/b2`.
The live code before this round, run through the same harness, is `$F/cap/base` and `$F/cap/b2base`.

### What changed, by judge issue

1. **The column dies bottom-up.**
   - The strand is gone from `billows.js` and `timeline.js`: `COLUMN.strand`, `bodyLate`, the late BODY narrowing and
     its sortBias.
   - kT holds 1.22 after +800, with no re-stretch.
   - heatAt now blends with `sstep(0.05, 0.75, h)`.
   - HEAT_CAP follows the judges' tail exactly.
   - HEAT_BASE is steeper than the judges' bounds: 0.34 / 0.13 / 0.07 / 0.04 at +880 / 960 / 1040 / 1120. At 0.28 /
     0.17 / 0.09 the near-side neck billows still lit the axis down to 7-11 GIF px at +960.
   - The BODY h floor (`p.hf`) ends by +800, and the ball's inner +0.03 bonus ends by +900.
   - The top-of-head cooling no longer gets the extra 0.06 from +1100.
   - Lowest lit row (`measure.mjs` litLo, ours / GIF): +960 32 / 16, +1040 32 / 16, +1120 31 / 17, +1200 63 / 24. The
     targets (>= 16 at +960, >= 24 at +1200) pass. The live code before this round read -4 and 8.
   - Deviation: neckCore ends at +860, not +640. At +640 the neck fell below the fire mask over +720..+880 and cut the
     cap off: capW at +720 was 0 (7.3: 35-65) and orange 1241 (SPEC 3.1: 3500-6000). The GIF's column is one piece to
     +880 (top 103-107 px).
2. **Dead smoke colour and tearing.**
   - DEAD.rgb is (0.35, 0.33, 0.31), a warm neutral grey (was the cold (0.35, 0.345, 0.41)). cover goes 0.42 -> 0.9.
   - Dead sprites tear along the creases: erode 0.3 -> 0.7 as `DEAD.clear` falls, then up to 1.
   - Once settled they take neutral atlas shading (ramp off, heatK up to 0.6, divided by the atlas mean) and grow by
     x(1.15 + 0.45 col).
   - C7 smokeRB at +2000 is 15.2 (gate 5-20; GIF 13.1; was 2.9). C6 is 0.836 at +1760 and 1.0 at +2880.
3. **Fat ground ball.**
   - COLUMN.ball is { d 37, y 11, ry 18 } (was d 30, y 16); late.ball is d 38, y 11. The new `COLUMN.ballFwd` (4 u)
     moves the ball's near-side and lower sprites up to 4 u toward the camera. `impactCore` ballEdges adds it to the
     near edge.
   - The low white glow is 38 u wide (was 44).
   - A soot rim (`BALL_SOOT`) cools the side-on ball shells below ~9 u from +180.
   - Result: the ball reads wider and its bottom reaches -30..-35 px. C1 is still open (problem 1); the gourd pinch
     above the ball is not there (problem 4).
4. **The dead column breaks up and collapses** (`TL.DEAD.collapse`, billows):
   - It starts from +900 at the base and +1050 at the head, over 700 ms, and applies to every sprite.
   - Each sprite sinks to 0.62 of its height + 4 u and moves out by x1.6 of its radius plus 4-12 u (upper puffs more)
     on a hashed bearing.
   - The top clears 100 ms ahead of the base.
   - Sheet `$F/a8_all.png`: at +1440 a broken dark mass with embers; at +1760 / +2000 a wide, low, warm-grey mass. keep
     is 0.62, not 0.5, because the settled mass must still reach the C6 / C7 box (60-110 px) at +1760 / +2000.
5. **Flash.**
   - `FLASH_A` runs 1 / 0.45 / 0.12 / 0 at +0 / 40 / 80 / 130. It pushes the interior groups and the camera-facing
     shells to T 1.32, past the ramp's top (1.5 linear), so they clip flat white. The rim, crown and shadow flank keep
     their skin.
   - `HALO` adds three soft additive GLOW sprites at 2.1-2.3 x the local envelope diameter, warm white to orange
     (1, 0.78, 0.5), gone by +260.
   - White px at +0 is 4192 (GIF 3553; target >= 3300) and at +280 2039 (GIF 2465). The SPEC 3.1 bars pass from +40 to
     +720; I cooled HEAT_BASE / HEAT_CAP by 0.005-0.03 over +240..+400 and at +640 for the fatter ball.
   - A longer flash failed: +80..+240 rose to 4600-5500 (bars <= 4500, <= 3000).
6. **Spokes.** `SPOKE.aRamp` is 0 until +200 and 0.95 by +320, a is 0.8-0.95, and erode 0.06 softens the tips. Sheet
   `$F/b2_ours.png` against `$F/b2_base.png`: no black stubs at +0..+120.
7. **Shafts.**
   - 3 shafts (LOW 2), 1.4-2.0 u wide with soft RAY wings: no erode and no SPARK body.
   - Alpha 0.40-0.55; feet 32-40 u up, 13-17.5 u off the axis; len 55-65 u.
   - `RAYS_A` reaches 0 at +240, and shafts are drawn only while ms < 250.
   - A shaft is not drawn over an older strike's standing column: `occl()` against each older strike's envelope, at
     its own age, x1.15. Sheet b2: the eight laser lines over S1's column are gone.
   - `measure.mjs --shafts drop` takes them out of the mask (shaftPx 545 / 678 at +0 / +40).

### Evidence (command -> result)

- `node tools/harness/capture.mjs --out $F/cap/live1 --prefix m --cam sc2 --size 1050x658 --strike 1 --solo 1 --times <33 times -280..3700>` (live tree) -> rc 0, 33 frames, draw calls 22, programs 23 -> 23.
- `node tools/harness/measure.mjs --ours $F/cap/live1 --prefix m --ref 16 --gate` (live) -> 16 of 21 pass. The 5 failures:
  - C1 baseW at +200: 71
  - C1 top/baseW at +120: 1.597
  - C2 orange at +1280: 0
  - C3 ring dRGB at +200: (31, -2, -28)
  - C3 ring dRGB at +480: (-19, -18, -25)
- The same gate on the pre-round live code (snapshot harness synced at mid-round, `$F/cap/base`) -> 9 of 21 fail:
  - C1 x2 (62, 1.761)
  - OD2 at +960 / +1040
  - C2 at +1280 (1125)
  - C3 ring x2
  - C7 (2.9)
  - litLo x2

  This round fixed OD2, C7 and both litLo rows. No new gate fails.
- `measure.mjs --ref 67 --gate` on `$F/cap/s4b` (`--strike 4 --solo 4`) -> PASS R1 litRun at +1120: 44 (<= 60).
- `$F/tools/bars.mjs $F/cap/a9 all`:
  - The SPEC 3.1 white bars at +0..+1200, capW at +240..+720, comp >= 6000 at +0..+200, orange 3500-6000 at
    +480..+720, comp at +1440 / +1600 and darkFrac all pass.
  - The death bars (capW / orange at +1120 / +1200) fail (problem 2). bars.mjs counts a null top as an OD2 failure;
    the gate does not.
- `node tools/harness/check_meta.mjs` -> all rules pass on:
  - live1, a9 and s4b
  - armyH (`--army 1`: calls 49 <= 85)
  - armyL (`--army 1 --quality LOW`: calls 32 <= 60)
- `node tools/test_ability.mjs` -> PASS (snapshot and live). `node tools/test_army.mjs` -> all army checks passed (snapshot and live).
- `node $S/p2/layers_node.mjs <snap>` -> ALL PASS: 31365 sprites, no non-finite field, the same counts on two runs, I-9 fields only.
- Determinism: two captures of +0 / 200 / 960 / 1760 / 2000 (det1, det2) are byte-identical, and identical to a9.
  After the comment-only edits, det3 equals a9.
- Greps:
  - No Math.random / Date.now / performance.now in my changed files. textures.js's init-time statistics are unchanged.
  - No query string on any import.
  - `replaces: [PIECE.EXPLOSION, PIECE.NAPALM]` is kept.
  - No GPU resource is created: the new sprites come from the pool.
- Sheets I looked at:
  - `$F/a8_all.png` (GIF vs ours, +0..+2240)
  - `$F/a6_mask.png` (fire masks at +120 / +200)
  - `$F/b2_ours.png` / `$F/b2_base.png` (S2 over the older S1)
  - `$F/army_HL.png` (HIGH vs LOW, army on)

### Open problems

1. **C1 against the fat ball.** The judges' ball (>= 73-80 px, d 36-38 u) is about as wide as the GIF's real white
   ball at the impact rows (~65-72 px in the GIF mask).
   - The GIF reads baseW 45 only because its dither breaks the runs.
   - Ours has no dither: baseW at +200 is 71 and top/baseW at +120 is 1.60. The pre-round narrow ball read 62 / 1.76,
     so it failed too.
   - What I tried:
     - A soot rim on the low side shells: -3 px.
     - Dark soot puffs in front of the lower flanks: they sat outside the silhouette at the impact rows, read as black
       dots, and were removed.
     - A narrower low glow: no change.
   - The pear the judges described (widest 25-35 px above the impact) needs the ball centre at y ~25 u, against their
     own "centred at y 10-12".
   - Same conflict as Landing fix 3, Requests.
2. **C2 orange at +1280 and the SPEC 3.1 death bars (capW / orange at +1120 / +1200).**
   - The GIF keeps a lit mid-column at 24-54 px at +1200 and 26-35 px at +1280 (litLo / litRun), joined to the seed
     window, so its component has 444 orange px at +1280.
   - With the judged heat spec (HEAT_CAP 0.39 / 0.32 at +1200 / +1280, blend `sstep(0.05, 0.75, h)`, HEAT_BASE
     <= 0.10), nothing below ~60 px burns after ~+1150. The floating cap is not joined to the seed, so these rows read
     0. They passed before only through the strand the judges removed.
3. **S4 bright heights at +1280 / +1440** (judges 50 / 41 px): ours are 0. HEAT_CAP 0.32 / 0.1 there puts the cap
   below the lit threshold (T ~0.36). I kept the judges' tail.
4. **The gourd.** The column above the ball is still about as wide as the ball (neck d 18 + spine + skin), so it does
   not read as the GIF's snowman with a pinch. Fixing that changes capW and the cap gates: a separate pass.
5. **C3 ring dRGB at +200 / +480** fails before and after this round: ours is redder (G -2, B -28 against the GIF's
   +20, -10). It comes mostly from `impactCore`'s lit band, flank glow and the scene light, none of which I changed
   this round.
6. **Collapse target against C7.** The judges asked for the smoke to collapse to <= 50 % of the column height by
   +2000. The C6 / C7 smoke box is 60-110 px above the impact, so keep is 0.62: the mass top is ~75-80 px at +2000.

### Requests (judged round 1)

- **INTEGRATION**:
  1. Bump the import map for `js/vfx/billows.js` (`?v=ab4` -> ab5), `js/vfx/timeline.js` (ab4 -> ab5) and
     `js/vfx/impactCore.js` (ab2 -> ab3), all changed this round (I-10).
  2. Death bars: the reticle-free baseline does not reconnect the dying cap; the seed window is still empty once the
     ball is dead (problem 2). If the SPEC 3.1 rows at +1120 / +1200 should score the floating cap, measure.mjs could
     seed from the lowest lit axis row when the window has no fire. Otherwise, mark those rows as information.
  3. Information: `measure.mjs` changed again while I worked (the OD2 rule "where the GIF top >= 50"). The final
     numbers above use the live version.
- **Orchestrator**: decide C1 against the judged ball (problem 1). Either restate C1 for the ball (for example
  baseW <= 75 at +200, top/baseW >= 1.55 at +120), or drop the d 36-38 u ball. Also decide C2 +1280 and the death bars
  against the judged HEAT_CAP tail (problem 2).
