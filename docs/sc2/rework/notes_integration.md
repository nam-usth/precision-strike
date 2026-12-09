# INTEGRATION notes (workflow B)

## Landing re-check 3: 2026-12-01

Scope: re-run every non-judged check of ABILITY_SPEC section 10 (10.1-10.8, 10.10) on HIGH and LOW, and the removal
greps, after EXPLOSION's landing fix 3 (`billows.js`, `timeline.js`, published 10:41-10:42, `?v=ab4`) and my landing
fix 3 (`perf.mjs` load watch, import map). Scratch evidence:
`C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/integration/recheck3/`
(below: `R3/`, 445 MB). md5 of 66 project code and doc files at the start (`R3/orig/md5_start.txt`) and after every
run (`md5_end.txt`): identical, so all runs saw the same tree. Since landing fix 3 started, only EXPLOSION's two files
and my `perf.mjs`, `index.html`, README, CHANGES and notes changed.

**Result: every non-judged check passes on HIGH and LOW except one: 10.10 C3, SPEC 3.1's side-view ball width
(32-40 u). The HIGH ground ball is 27.7-28.7 u (EXPLOSION; it needs the orchestrator's choice between that bar and
C1, see Defects). The HIGH frame gates pass this time: 3 of 3 runs on a quiet machine, OD3 median 15.9 ms for three
abilities and 15.0 ms for `__cost`. Measured as OD2 says, the column top passes at all 17 frames from +0 to +1200.
The side-view tops pass at +120 (79.5 u) and +800 (84.8 u).**

### What I did

- No project file changed in the checks. My only edits are this section and a "Landing re-check 3" entry in
  `CHANGES.md`. The import map needs no bump: no module changed after `?v=ab4`, and E3 confirms each file loads once
  with its map version.
- Scratch checkers updated as EXPLOSION asked:
  - `R3/bars.mjs` scores SPEC 3.1's column-top rows by ABILITY_SPEC 13 OD2 (top ≤ 1.25 × the GIF's top at the same
    time, every frame from +0 to +1200 where the GIF has a top) plus C1. It prints the old 85-125 / 95-120 rows as
    information only. The C7 bound is ≤ 20 (OD1).
  - `R3/ruler.mjs` adds the SPEC 1.1.1 ground ball: the widest run at 6-30 u within ±130 px of the axis, with the
    pole's ±15 px skipped. It measures it with the fire mask and, given a baseline frame, by difference
    (|dR|+|dG|+|dB| ≥ 60, EXPLOSION's `sidediff.mjs` rule). It also prints the width every 2 u. The old outputs
    (neck/cap width above 30 u, top, lean) are unchanged.
- Perf runs were chained behind a quiet-machine wait (`R3/perf/chain.sh`, `quiet.mjs`): no harness browser for
  60 s, all CPUs ≤ 25 % busy (median), RTX ≤ 60 C. No capture ran during any perf run. The laptop was on AC
  (battery status 2), with no game and no python process running.

### Results of section 10 (HIGH and LOW)

36 capture runs `R3/cap/*` (`R3/run_sheets.sh`, groups 1-9). They cover sheets A twice, A2, B1, M1, B5, C (strikes 1
and 2), C2 (strikes 1, 2 and 4), D, E, legacy, T3, the LOW copies (A twice, C, C2, B5, M1, legacy), S31 HIGH and LOW,
the column-only S1 and S5 runs, the B2 layer runs, side view HIGH and LOW with the ruler, and the close view. Every
run exits 0 with 0 page-error lines and 0 STALE lines. `check_meta.mjs` passes every rule on all 36 metas
(`--army 1` where the army is on). Logs and tables: `R3/check_all.txt`, `R3/metasum.txt`.

| Check | Result |
|---|---|
| 10.1 node tests | PASS: `test_ability` 0-7 + X, `test_army` all; both exit 0 (`R3/test_*.txt`) |
| T1 impacts [90,138,181,212,280], frac 1 | PASS in all 36 metas (every sheet, HIGH and LOW, legacy) |
| T2 ages | PASS: max \|age − ms\| 6.667 ms; label 0 max \|age\| 2.8e-4 ms over 27 frames |
| T3 reticles | PASS: 0 drawn in the frame before the click, 5 in the first frame after (alpha 0.25), HIGH and LOW (`R3/probe/ticks_*_check.txt`) |
| T4 fighters | PASS: F1-F5 first visible at ticks 53/90/138/164/232 (≥ W_k). Where the lane is on screen they are drawn by 53/108/138/182/232 (≤ R_k − 6). Last visible ≤ O_k + 4. At most 2 drawn (peak at frame 109). Meta `fighters` ≤ 2 in every frame. HIGH and LOW |
| T5 reticle gone | PASS: S1-S5 last drawn after ticks 99/147/190/221/289 (< I_k + 10) |
| T6 points | PASS: S1-S5 0.80/0.49/0.48/1.51/1.07 GIF px from `STRIKES` (B5 HIGH and LOW) |
| B1 miss | PASS: 0 u in every impact |
| B2 bomb on ring | PASS: −40/−17 ms 8.5/4.2 px (S1), 11.4/5.6 (S2), 7.7/3.7 (S4), army on and off, HIGH and LOW. The column, core and ground layers differ from the camera-only frame in 0 px at −40 and −17 ms, and in 137k / 216k / 17k px at 0 (`R3/cap/B2L`) |
| B3 axis | PASS: column layer after the perspective lean (`b3proj.mjs`: S1 −12.0 px, S5 +3.0 px). S1 −0.12…−0.64 u at +0…+200, S5 −0.37…−0.62 u |
| U1 kills | PASS: [3,4,6,3,4], survivors H1 H2 R3 Q5a-c, score 440 in every meta |
| U3 (measured part) | PASS: H1 45 %, H2 50 %, R3 41 %. Calls are the same in all three bar modes (HIGH 32/38, LOW 20/24 before/after). Key H cycles all → damaged → off → all, with its status text (`R3/probe/bars_*.json`) |
| U2, U4, U5 (seen on the sheets) | Sheet A: no unit in front of a burning base, H3 backs out and dies beside S3. A2: reticles at −1500, F1 at the edge at −600, wrecks and ash at 6000, a rocket truck entering at 9000, troopers at 12000. Judged items stay with the judges |
| P1 calls | PASS: before a strike 32 HIGH / 20 LOW, one ability 50 / 33, two 61 (dropped 0) / 41, three 70 / 46, six 86 / 55 |
| P1 three abilities p95 (HIGH, OD3) | **PASS: 15.2 / 16.6 / 15.9 ms, median 15.9** (RTX 3050 Ti, 3 runs; table below) |
| P1 stress (six) | PASS: errors 0, compiles 0, memory unchanged, seventh cast refused, aircraft drops 0 in every run. Probe (`R3/probe/drops_high.json`): 146 970 column sprites dropped in 227 frames, 0 frames where a dropped strike is newer than a kept one, 0 untagged puts, the youngest strike to lose a sprite was 1600 ms old. LOW drops 0 |
| P2 army | PASS: 11 HIGH / 6 LOW; step + draw median 0.030 / 0.036 / 0.035 ms (HIGH), 0.027 (LOW) |
| P3 | **PASS: `__cost` p95 13.7 / 15.2 / 15.0 ms, median 15.0; fx ms p95 with 5 live strikes 0.6 / 0.8 / 0.9 (LOW 0.5); `end()` for 3000 sprites 0.087 / 0.103 / 0.091 ms (LOW 0.083)** |
| P4 | PASS: programs constant in every capture (23; legacy 21, `--fxonly` 22, `--ruler` 24) and every perf run (23 → 23). `__cost` compiles 0. The sprite program survives the Q and G switches |
| P5 | PASS: 27 geometries / 17 textures before and after every strike capture (LOW 27/15; `--ruler` 28). 28/17 in perf. The legacy fallback goes 22 → 23 geometries on its first explosion, as before |
| E1 | PASS: 0 errors in every capture (HIGH, LOW, legacy HIGH and LOW), every perf run, `perf --bench` HIGH and LOW stress (`R3/perf/bench_high.png`, `bench_low2.png`, looked at: every panel drawn, stress 3000), and `bench_page`/`bench_view` (`__view(2)`: lane 2, spawn 90, release 114, impact 138; `__pacing(60, 0)` step 3 u, cv 0; `__pacing(144, 2)` cv 0.081, 0 frozen frames) |
| E2 | PASS: no STALE line; no `*.wip.js`, `*.dev.js`, `*.dbg.js` |
| E3 | PASS: 22 mapped, 20 loaded, each once with its map version (ab1 16, ab2 2, ab4 2); no path fetched twice. The six unversioned modules (`scene`, `audio`, `common`, `sky-light`, `post`, `sprites`) are dated 2026-11-20 or earlier, so workflow B did not change them |
| D1 | PASS: sheet A twice, 15/15 PNGs byte-identical on HIGH and 15/15 on LOW |
| D2 | PASS: the I-12 grep finds only `withRandom` and comments in `game.js`; both node determinism checks pass |
| R1 | PASS: hits only in the allowlist (`vfx.js` :281-613, `common.js` :24/36, billows' `replaces` :701, `strikeFx.js` :59-60/591/598). No UI or start-screen text names profiles, angles, napalm, flight paths, physics or ballistics (`R3/greps.txt`) |
| R2 | PASS: no hit in js, css or index.html |
| Imports, deleted files | No import line carries a query string. None of the 25 deleted files exists. No importer of `flightPaths`, `ballistics`, `squadron.js` or `target.js`; the only grep hits are stale Chrome code caches and an old meta under `tools/harness/shots/` |
| C1 shape | PASS: M1 top 132 at +200, baseW 63 / 60, top/baseW 1.90 at +120 (118 / 62 = 1.903). Column alone: 132, 56 / 60, 2.00 |
| C2 orange | PASS: +0 3896, +200 3464, +1280 328 |
| C3 7.3 rows | PASS: white +360 1078, +480 323, +720 15; ring dR 52, (42,7,−20) at +200, (9,2,−9) at +480; cap SD +360 15.6, +720 27.6; grain 11.0 / 11.7 |
| C3 column top (OD2) | PASS at all 17 frames +0…+1200: 117/120/121/118/127/132/126/121/121/120/125/123/124/125/86/123/89 against limits 126.25…186.25 (+800 and +1200 read low because the component breaks). The old 95-120 rows read 120-126 (information only) |
| C3 SPEC 3.1 measure bars | PASS on all layers (`R3/cap/S31`, 25 times): capW, component, white, orange, death bars, smoke. Churn +720 vs +800 17.0 RGB (10-25; GIF 17.9). Cap centroid move 1.15 GIF px (≤ 2). +0 vs +160: top 0.921, capW 0.946 (≥ 0.90) |
| C3 SPEC 3.1 side view (ruler) | `R3/cap/SIDE`, `R3/ruler.mjs` (pole 5.09 px/u). **Outer top: PASS**, 79.5 u at +120 (fire mask; 76.1 with the rise mask; bar 72-80) and 84.8 u at +800 (80-88). **Axis lean: PASS**, ≤ 2.4° with the fire mask at 0/120/800/1200 (rise mask −2.9/−2.3/−2.0° at 0/120/1200; at +800 the rise mask cannot read the column against the sky). **Ball: FAIL**, ground ball 27.7 / 27.9 / 27.9 u at +0 / +120 / +160 with the fire mask and 27.7 / 28.5 / 28.7 u by difference (bar 32-40 u). The old above-30-u width (neck/cap) is 18-29 u. +0 / +160 ground ball 0.99 (≥ 0.90) |
| C4 darkFrac | PASS: max 0.002 (+0…+1200) |
| C5 core | PASS: 0.78 at +3700 |
| C6 smoke | PASS: 0.83 at +1760, 1.0 at +2880 |
| C7 hue | PASS: smokeRB 2.9 at +2000 (≤ 20) with C6 met |

**10.5 frame times** (`node tools/harness/perf.mjs --quality HIGH --json <out>`; `--quality LOW`; `--gpu default` for
the Iris Xe; `R3/perf/`, table by `table2.mjs`). There were no other harness browsers during any run. "CPU busy" is
the median % over all CPUs in runs 1 / 2 / 3 / `__cost`. "idle" is the median ms after the warm-up. For three
abilities and `__cost`, the bracket is the idle median just before the run. The RTX sat in P5 at its 20 W limit
(35 W default), at 68-75 C:

| run | GPU, quality | CPU busy % | idle | three abilities p95 | `__cost` p95 | fx 5 live | end() | result |
|---|---|---|---|---|---|---|---|---|
| high1 (11:56) | RTX HIGH | 11 / 12 / 11 / 10 | 8.6 | 15.2 (9.4) | 13.7 (9.3) | 0.6 | 0.087 | all pass |
| high2 (11:59) | RTX HIGH | 19 / 30 / 21 / 20 | 9.4 | 16.6 (11.3) | 15.2 (9.9) | 0.8 | 0.103 | all pass |
| high3 (12:03) | RTX HIGH | 12 / 28 / 19 / 14 | 9.2 | 15.9 (10.6) | 15.0 (9.2) | 0.9 | 0.091 | all pass |
| low1 (12:06) | RTX LOW | 16 / 10 / 12 / 52 | 2.5 | 5.4 (not gated) | 8.4 (not gated) | 0.5 | 0.083 | all pass |
| iris1 (12:08) | Iris Xe HIGH | 10 / 11 / 9 / 7 | 10.6 | 20.1 (9.9) | 18.2 (10.4) | 0.7 | 0.062 | FAIL three, `__cost` (information: the gate is measured on the discrete GPU, perf's default, OD3) |

OD3 medians on the RTX: three abilities 15.9 ms, `__cost` 15.0 ms, both ≤ 16.7. Each single run also passes. Run 2
had 0.1 ms to spare (three abilities 16.6, with the idle floor at 11.3 just before). The ability's increase over the
idle p95 was +3.3 to +5.0 ms (three abilities) and +3.8 to +4.9 (`__cost`), the same as in landing fixes 2 and 3.

**LOW column metrics (information; 10.10 is gated on HIGH):** they are the same as EXPLOSION's LOW run. M1 LOW fails
baseW +200 69, top/baseW 1.58, orange +1280 728, and the ring at +200 (51,3,−29) and +480 (30,13,−5). S31 LOW also
fails OD2 at +240 (129 > 128.75) and +1120 (139 > 135), white at +160 (4793) and +240 (3117), and baseW at
+1120 / +1200 (20 / 17). In the side view, LOW's ground ball is 31.5-32.6 u (fire mask) and 36.8-38.0 u (by
difference).

### What the sheets show (looked at: `R3/sheets/*.png`, `R3/cap/SIDE/side_t120|800|1200.png`)

- A, M1: the dark bomb over its ring until −17 ms. From 0, a tall white column with shafts and lit ground; orange from
  about +480; each new white column draws over the older ones. The dead smoke is slate blue-grey (judged).
- C2s: the bomb over the ring centre at −40 / −17. T3: no reticle before the click, five faint ones after.
- A2: as in U5 above. Legacy (L): the old explosion and the blue fighter, with no errors.
- Side view: at +120, a narrow white pillar with an orange crown below the 80 u band. At +800, an orange pillar
  ending at about 85 u, with dark soot puffs above it and down its right edge. At +1200, the dying orange column runs
  out of the frame top (above 89.5 u). SPEC 1.1.1 gives the "top after the rise (+800 ms on)" as 80-88 u, but
  SPEC 3.1 gates it only at +800, so this is information for EXPLOSION and the judges. In the sc2 view, the top at
  +1120 is 123 GIF px (OD2 limit 135).

### Defects left (owner, check)

- **EXPLOSION, 10.10 C3 (SPEC 3.1 side-view ball, 32-40 u):** the HIGH ground ball is 27.7-28.7 u at +0…+160, by
  the fire mask and by difference. Every other C3 row passes, as do the side-view tops and lean. EXPLOSION's
  evidence (notes_explosion.md, landing fix 3, open problem 1): a ball of 34-38 u gives only 30-32 u in the side
  view and already breaks C1 (baseW +200 61-62, top/baseW 1.87). This needs the orchestrator: (a) keep C1 and
  restate the ball bar for the narrow column (e.g. 26-32 u as the ground ball), or (b) relax C1 and widen the ball.
- No defect in INTEGRATION, ABILITY, ARMY or AIRCRAFT files.

### Requests

- **Orchestrator:** (a) the ball bar against C1, as above. (b) Information: the HIGH frame gates pass by OD3 in this
  step (median 15.9 / 15.0 ms), with 0.1-1.5 ms to spare per run on a quiet machine. A loaded machine still lifts
  the idle floor (landing fix 3), so a later re-measure should again run with no other harness browser and the
  laptop on AC. (c) Disk: C: has 872 MB free. My scratch folders hold about 2.2 GB (this step 445 MB) and
  `tools/harness/shots/*/tmp` 1.4 GB. I deleted nothing.
- **EXPLOSION (information):** `R3/bars.mjs` now scores the tops by OD2 and `R3/ruler.mjs` measures the ground ball
  below 30 u, as you asked; both confirm your numbers. The side-view column at +1200 is above the frame top (see
  the sheets).
- **Judges (information):** the dead smoke's hue (blue-grey) and the +1200 side-view height are judged items.

## Landing fix 3: 2026-12-01

Scope: the failing INTEGRATION check, 10.5 P1 (three abilities, frame p95 <= 16.7 ms on HIGH) and P3 (`__cost` frame
p95 <= 16.7 ms on HIGH; fx ms p95 with 5 live strikes <= 1.5; `end()` for 3000 sprites <= 0.5), with
`node tools/harness/perf.mjs --quality HIGH --json <out>` (and `--gpu default` for the Iris Xe, `--quality LOW`).
Files changed: `tools/harness/perf.mjs` (diagnostics only: no gate, budget, scenario or step of the timed sequence
changed), `index.html` (import map: `billows.js` and `timeline.js` `?v=ab3` -> `?v=ab4`, EXPLOSION's landing-fix-3
request), `README.md` (perf paragraph), `CHANGES.md`, these notes. No game file changed. md5 of 65 code and doc files
at the start: `F3/orig/md5_start.txt`; at the end only my files above, EXPLOSION's `billows.js` and `timeline.js`
(published 10:41-10:42, before run 5) and `notes_explosion.md` differ from it. Evidence:
`C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/integration/fix3/`
(below: `F3/`, 8 MB): `perf/<run>.txt|json` (perf output), `perf/<run>_cpu.csv` (typeperf: CPU clock and load every
2 s), `perf/<run>_proc.txt` (every 10 s the five processes that used the most CPU, and every live headless browser),
`perf/<run>_quiet.txt` (how long the run waited for a quiet machine), scripts `runperf.sh`, `chain.sh`, `quiet.mjs`,
`procwatch.ps1`, `table2.mjs` (prints the table below from `perf/`).

**Result: blocked on the machine, not the code. In every run where the machine was quiet (no other harness browser,
all CPUs 10-22 % busy with the perf run included), all budgets passed: 5 of 5 runs (three abilities 15.0-16.7 ms,
`__cost` 14.0-16.1, fx ms 0.6-1.2, `end()` 0.07-0.10). In every run with outside load at least one frame gate
failed: 9 of 9 (other roles' `capture.mjs` browsers in runs 3-4; the owner's own programs in runs 9, 10, 12, 13 and
lightly in 14; runs 1-2 had no load watch). The OD3 median over the last three runs with the final `perf.mjs`
(12, 13, 14) fails the three-ability gate (23.4 ms) because the owner was using the laptop; over the quiet runs it is
15.8 ms (three abilities) and 14.7 ms (`__cost`). LOW passes every budget. The Iris Xe cannot pass (its idle scene
alone takes 14-24 ms).**

### What I found

- **The frame cost of a run is the idle floor plus the ability, and the floor moves with outside CPU load, not with
  the GPU.** Same code in runs 5-14. In quiet runs the idle floor after the warm-up is 8.9-10.0 ms median and the
  ability adds +3.8 to +5.8 ms p95 over the idle p95 (three abilities) and +1.9 to +5.5 (`__cost`); +7.1 in run 14.
  In loaded runs the floor rises to 11-20 ms. The GPU state is the same in both (`gpu by phase`: P5, about 20 W at
  the 20 W cap, memory 810 MHz, 65-74 C). Run 11, the lowest floor (8.9 ms), had the hottest GPU (73-74 C).
- **Other roles' capture runs.** EXPLOSION's landing fix 3 (`ab/explosion/fix3/cap/`, 80+ captures from 10:17) ran
  in parallel with my first runs. In run 3, `procwatch` saw six different `ps-harness-*` browsers in its 10 s samples
  (floor 15.5 ms, three abilities 21.9). In run 4, `perf.mjs`'s new watch saw eight capture runs in 92 of 167
  one-second samples (floor 19.8 ms, three abilities 24.8). Runs 1 and 2 had no watch.
- **The owner's programs.** Runs 9, 10, 12 and 13 waited for a quiet machine and started quiet, but the owner then
  worked: browser tabs, Word, Explorer, a chat app, Grammarly, Photos (`perf/high9|10|12|13_proc.txt`). All CPUs
  were 20-40 % busy (median) in runs 1-3 and `__cost`, up to 95 %, and the floors went to 11-20 ms. Run 14 had light
  activity (19-21 % in runs 1-2, 15 % in run 3): `__cost` passed (14.1) and three abilities missed by 0.9 ms (17.6).
- **The CPU-side rows follow the same load.** fx ms p95 with 5 live strikes: 0.6-1.2 in quiet runs, 1.6-2.7 in runs
  3, 4 and 13. `end()` for 3000 sprites: 0.03-0.22 in every run (<= 0.5).
- **Where `__cost` runs in the sequence does not matter on a quiet machine.** Run 1's `__cost` (25.6 ms, idle floor
  just before 16.3) came after the stress run, so I tried it right after run 3 (runs 2-7) and in the usual place
  (run 8): quiet runs 5-7 gave 14.0-15.8 ms, quiet run 8 16.1, landing fix 2's quiet runs 14.1-15.1; the floor before
  `__cost` was 9.4-10.0 ms in all of them. So I put the sequence back: `perf.mjs`'s timed steps are those of landing
  fix 2. What loaded run 1 is unknown (it had no load watch).
- **Iris Xe** (`perf/iris1`, quiet machine): idle floor 14.4 ms median at the start, 20.5 before run 3 and 24.1
  before `__cost` (the integrated GPU shares the CPU's power budget). Three abilities 25.0, `__cost` 38.5: fails by
  construction, as in every earlier step. fx ms 0.9 and `end()` 0.06 pass.

### What I did

- **`tools/harness/perf.mjs`, diagnostics only:**
  - **Load watch** (`startLoadWatch`, `result.load`, two report lines). Every second it counts the other live harness
    browsers (a `ps-harness-*` or `ps-perf-*` profile folder in the temp dir whose `lockfile` cannot be opened; the
    run's own profile is the self-check, `selfSeen`, and if it is never seen the report says the watch is blind) and
    how busy all CPUs were (`os.cpus()`). Report lines: `other harness browsers during the run: N of M one-second
    samples` (with the profile names and `THE FRAME TIMES INCLUDE THEIR LOAD` when N > 0) and `all CPUs busy (this
    run included), median / max % by phase`. `selfSeen` was > 0 in every run of this step.
  - **Phases** (`result.phases`: warm, one, two, three, stress, micro, switch, end, cost, wall-clock ms) and **GPU state
    per phase** (`result.gpuState.phases`, report line `gpu by phase`); the nvidia-smi rows now carry their time.
  - **Per-frame times** of each run (`msSeries`, `idleSeries` in the JSON).
  - Unchanged: `BUDGET`, every gate, the scenarios, the warm-up and settles, the order of the steps, the bench mode.
    No gate reads the new data. The temporary `--cost-after` option I used for runs 2-7 is gone.
- **`index.html`**: `billows.js` and `timeline.js` at `?v=ab4` (E3 probe: 22 mapped, 20 loaded, each once; ab1 16,
  ab2 2, ab4 2).
- **`README.md`**: a note under the harness commands that perf's frame times are only meaningful on a quiet machine,
  and which lines to read. **`CHANGES.md`**: a "Landing fix 3" entry.
- Scratch tools (not project files): `F3/quiet.mjs` waits until no harness browser has run for N seconds, all CPUs
  are at most X % busy (median over the same N seconds) and the RTX is at or below 60 C; `F3/chain.sh` runs perf
  after each such wait; `F3/runperf.sh` adds the CPU and process logs.

### Checks (command -> result)

`node tools/harness/perf.mjs --quality HIGH --json F3/perf/<run>.json` (LOW: `--quality LOW`; Iris: `--gpu default`).
Columns: harness = seconds another harness browser was seen beside the run; CPU busy = all CPUs, median % in runs
1 / 2 / 3 / `__cost` (typeperf); idle = floor (median ms) after the warm-up; three abilities p95 (idle median just
before); `__cost` p95 (idle median just before); fx ms p95 with 5 live strikes; `end()` ms for 3000 sprites.

| run | GPU, quality | harness | CPU busy % | idle | three abilities | `__cost` | fx 5 live | end() | result |
|---|---|---|---|---|---|---|---|---|---|
| 1 | RTX HIGH | (no watch) | (no phases) | 8.9 | 16.1 (11.7) | 25.6 (16.3) | 0.8 | 0.22 | FAIL `__cost` |
| 2 | RTX HIGH | (no watch) | 11 / 14 / 20 / 13 | 9.0 | 17.3 (9.1) | 15.2 (9.6) | 0.8 | 0.08 | FAIL three |
| 3 | RTX HIGH | 6 browsers (procwatch) | 29 / 48 / 20 / 15 | 15.5 | 21.9 (17.2) | 14.8 (9.1) | 2.7 | 0.15 | FAIL three, fx |
| 4 | RTX HIGH | 92 s, 8 browsers | 61 / 14 / 26 / 41 | 19.8 | 24.8 (9.2) | 14.4 (10.0) | 1.6 | 0.15 | FAIL three, fx |
| 5 | RTX HIGH | 0 | 18 / 19 / 22 / 15 | 10.0 | 16.7 (10.2) | 15.8 (9.8) | 1.2 | 0.08 | **all pass** |
| 6 | RTX HIGH | 0 | 12 / 19 / 12 / 16 | 9.2 | 15.8 (9.2) | 14.7 (9.4) | 0.8 | 0.09 | **all pass** |
| 7 | RTX HIGH | 0 | 13 / 20 / 13 / 11 | 9.5 | 15.8 (9.2) | 14.0 (9.4) | 0.7 | 0.09 | **all pass** |
| 8 | RTX HIGH | 0 | 13 / 29 / 17 / 16 | 9.6 | 15.9 (10.1) | 16.1 (9.5) | 0.7 | 0.10 | **all pass** |
| 9 | RTX HIGH | 0 (owner's browser) | 22 / 34 / 20 / 26 | 10.9 | 19.6 (14.9) | 20.2 (14.4) | 1.4 | 0.03 | FAIL three, `__cost` |
| 10 | RTX HIGH | 0 (owner's programs) | 13 / 39 / 26 / 40 | 11.0 | 23.7 (14.6) | 25.5 (12.2) | 0.8 | 0.16 | FAIL three, `__cost` |
| 11 | RTX HIGH | 0 | 11 / 10 / 10 / 12 | 8.9 | 15.0 (9.2) | 14.6 (10.0) | 0.6 | 0.07 | **all pass** |
| 12 | RTX HIGH | 0 (owner's programs) | 21 / 23 / 27 / 17 | 9.3 | 23.4 (9.5) | 24.4 (12.1) | 0.8 | 0.16 | FAIL three, `__cost` |
| 13 | RTX HIGH | 0 (owner's programs) | 25 / 38 / 23 / 10 | 15.0 | 25.6 (12.5) | 16.7 (11.0) | 2.7 | 0.16 | FAIL three, fx |
| 14 | RTX HIGH | 0 (light activity) | 19 / 21 / 15 / 12 | 10.5 | 17.6 (9.7) | 14.1 (9.4) | 0.8 | 0.08 | FAIL three |
| LOW | RTX LOW | 0 | 12 / 12 / 17 / 53 | 2.2 | 5.8 (not gated) | 10.7 (not gated) | 0.4 | 0.08 | **all pass** |
| Iris | Iris Xe HIGH | 0 | 10 / 10 / 11 / 24 | 14.4 | 25.0 (20.5) | 38.5 (24.1) | 0.9 | 0.06 | FAIL three, `__cost` |

Runs 2-7 ran `__cost` right after run 3; runs 1 and 8-14 in the usual place (see What I found). Runs 1-4 had
EXPLOSION's ab3 `billows.js`/`timeline.js`; runs 5-14, LOW and Iris their ab4 files. Runs 9-14, LOW and Iris used the
final `perf.mjs` (run 8 the same timed steps). Every other perf line passed in every run, HIGH and LOW: calls 32
before a strike (army none 21; army 11 HIGH / 6 LOW), 50 / 61 / 70 for one / two / three abilities (LOW 20 / 33 /
41 / 46), two abilities drop 0, aircraft drops 0, seventh cast refused, impacts at the planned ticks, programs 23 ->
23, GPU memory unchanged (28 geometries, 17 textures), army step + draw 0.025-0.066 ms, heap 12 B/frame, sprite program
the same across the switches, `__cost` compiles 0, 0 page errors.

| Other command | Result |
|---|---|
| `node tools/test_ability.mjs` | exit 0, PASS (0-7 and X) |
| `node tools/test_army.mjs` | exit 0, "all army checks passed" |
| `node tools/harness/capture.mjs --out F3/cap/a --prefix a --army 1 --times -1600,-17,0,800` | exit 0; impacts [90,138,181,212,280], miss 0, calls 48, programs 23 -> 23, kills [3,4,6,3,4], score 440 |
| `node tools/harness/check_meta.mjs F3/cap/a/a_meta.json --army 1` | all rules pass |
| PNGs `F3/cap/a/a_tm17.png`, `a_t800.png` (looked at) | -17: the fighter over the fuel dump, the bomb's glint, five rings; +800: tall white-orange column with shafts, the second impact's white ball, lit ground |
| E3 probe (`fix2/probe/probe.mjs --fn e3.js`, result `F3/e3.json`) | 22 mapped, 20 loaded, each once; ab1 16, ab2 2, ab4 2; no path twice; 0 errors |
| `node tools/harness/perf.mjs --bench F3/bench_low.png --bench-query "q=LOW&stress=1"` | exit 0; screenshot looked at (all panels drawn, stress 3000) |
| `node --check tools/harness/perf.mjs` | OK |
| Import lines with a query string (`js/`, `tools/`) | none |
| `*.wip.js`, `*.dev.js`, `*.dbg.js` | none |
| I-12 grep (`Math.random`, `Date.now`, `performance.now`) in the listed game files | comments and the seeded `withRandom` only |

### Open problems

- **10.5 P1 / P3 frame gates on HIGH (INTEGRATION-2):** pass on this laptop's RTX only when nothing else runs. On a
  quiet machine three abilities have 0-1.7 ms to spare (15.0-16.7 ms) and `__cost` 0.6-2.7 ms. Any other harness
  run, and even light use of the laptop by its owner, adds 1-10 ms to the floor and fails them. My files cannot
  change that: the floor is the base scene (`scene.js`, `post.js`, `sky-light.js`, `ground.js`; not mine) on a
  power-capped GPU plus whatever else the machine does, and the ability's own increment is the same as in landing
  fix 2.
- **Iris Xe:** cannot meet 16.7 ms on HIGH (idle scene 14-24 ms).
- **Disk:** C: had 1.4 GB free at the end of this step.

### Requests

- **Orchestrator (the HIGH frame gates):** an absolute 16.7 ms p95 on this laptop measures the machine's load as much
  as the code. Options:
  - (a) measure in a reserved slot: no other role running `capture.mjs` or `perf.mjs`, and the owner not using the
    laptop. `perf.mjs` now prints both conditions per phase; a run with harness seconds > 0, or all CPUs above about
    20 % busy (median) in runs 1-3 and `__cost`, is not a valid sample. In this step 5 of 5 such runs passed every
    budget;
  - (b) gate the ability's increment over the idle floor measured just before each run (+3.8 to +7.1 ms p95 for
    three abilities and +1.9 to +5.5 for `__cost` in this step; perf prints it as "p95 over it");
  - (c) accept HIGH at 50-60 fps on this laptop (LOW meets every budget).
- **All roles (through the orchestrator):** please do not run the harness while an INTEGRATION perf run is in
  progress; `perf.mjs` names the profile folders of the browsers it saw.
- **EXPLOSION (information):** `billows.js` and `timeline.js` are at `?v=ab4`, as requested. Your requests about the
  scratch checkers (`bars.mjs` scoring by OD2, `ruler.mjs`'s ball width below 30 u) are for the next re-check; I did
  not re-measure the column in this step.

## Landing re-check 2: 2026-12-01

Scope: re-run every non-judged check of ABILITY_SPEC section 10 (10.1-10.8, 10.10) on HIGH and LOW, and the removal
greps, after EXPLOSION's landing fix 2 (`billows.js`, `timeline.js`, published 06:58, at `?v=ab3`) and my landing
fix 2 (`perf.mjs` settle and GPU state). Scratch evidence:
`C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/integration/recheck2/`
(below: `Q/`, 453 MB). md5 of all 53 project code and doc files at the start: `Q/orig/md5_start.txt`; at the end only
my `tools/harness/capture.mjs` (the ruler fix below) and `CHANGES.md` differ, so every other file was the same
through all runs.

**Result: every non-judged check passes on HIGH and LOW except (1) the SPEC 3.1 height bars that conflict with
10.10 C1 (EXPLOSION; orchestrator), now including the side-view ruler bars, measured for the first time in workflow
B, and (2) the frame-time gates of 10.5 (INTEGRATION; orchestrator), which fail in all 7 HIGH runs of this step on
the same code that passed 4 of 5 in landing fix 2: a game ran during the first runs, then the laptop slept, then it
ran throttled (10.5 below). C7 now passes (smokeRB 2.9 at +2000), and the SPEC 3.1 `top` rows at +0..+120 pass.**

### What I did

- `tools/harness/capture.mjs`: `--ruler 1` now stands the pole 30 u to the camera's right on the ground plane (it
  stood at world x + 30). In the side view (`--cam side`, the SPEC 3.1 ruler command) the old pole stood about 30 u
  behind the column, at another depth, so its bands could not be read against the column (`Q/sheets/SIDE.png`, old;
  `Q/cap/SIDE2`, new). For `sc2` at yaw 0 the camera's right vector is exactly (1, 0, 0): a sc2 capture with
  `--ruler 1 --times -17,0` is byte-identical with the old and the new file (2/2 PNGs; the old file was run from a
  temporary copy in `tools/harness/`, deleted afterwards). No sheet uses `--ruler`.
- `CHANGES.md`: a "Landing re-check 2" entry. No other project file changed; the import map needed no bump (no
  module changed since `?v=ab3`).
- Scratch scripts: `Q/run_sheets.sh` (re-check 1's sheets, groups 1-8), `Q/check_all.sh` (logs, `check_meta`,
  `measure`, bars, cap SD), `Q/bars.mjs` (the SPEC 3.1 `top` rows at +0..+120 are hard again, as EXPLOSION asked;
  +240..+720 stay flagged "3.1 vs C1, orchestrator"), `Q/churn.mjs` (SPEC 3.1 churn and "+0 ≥ 90 % of +160"),
  `Q/ruler.mjs` (SPEC 3.1 side-view bars against the pole), probes in `Q/probe/`.

### Results of section 10 (HIGH and LOW)

Captures `Q/cap/*`: 32 sheet runs (A twice, A2, B1, M1, B5, C strikes 1-2, C2 strikes 1/2/4, D, E, legacy, T3, LOW
copies of A twice, C, C2, B5, M1, plus the column-only, SPEC 3.1 HIGH and LOW, B2 layer runs) and 6 extra runs
(COL5, SIDE, SIDE2, SIDE3, CLOSE, ruler A/B). Every run exits 0 with 0 page errors and no STALE line. `check_meta.mjs`
passes every rule on all 32 sheet metas (`--army 1` where the army is on; `Q/check_all.txt`).

| Check | Result |
|---|---|
| 10.1 node tests | PASS: `test_ability` 0-7 + X, `test_army` all; both exit 0 |
| T1 impacts [90,138,181,212,280], frac 1 | PASS in every capture (A, A2, B1, B5, C, C2, D, E, M1, legacy; HIGH and LOW) |
| T2 ages | PASS: max \|age − ms\| 6.667 ms; label 0 at most 2.8e-4 ms (23 frames) |
| T3 reticles | PASS: 0 drawn the frame before the click, 5 in the first frame after (alpha 0.25), HIGH and LOW (`Q/probe/ticks_*_check.txt`) |
| T4 fighters | PASS: F1-F5 first visible 53/90/138/164/232 (≥ W_k; in frame 53/108/138/182/232, ≤ R_k − 6 where the lane is on screen), last visible ≤ O_k + 4; at most 2 drawn (peak at tick 109); HIGH and LOW |
| T5 reticle gone | PASS: S1-S5 last drawn after ticks 99/147/190/221/289 (< I_k + 10) |
| T6 points | PASS: S1-S5 0.80/0.49/0.48/1.51/1.07 GIF px from `STRIKES` (B5 HIGH and LOW) |
| B1 miss | PASS: 0 u |
| B2 bomb on ring | PASS: −40/−17 ms 8.5/4.2 px (S1), 11.4/5.6 (S2), 7.7/3.7 (S4), army on and off, HIGH and LOW. Column, core and ground layers differ from the camera-only frame in 0 px at −40 and −17 ms, and in 137k / 216k / 17k px at 0 (`Q/cap/B2L`) |
| B3 axis | PASS: column layer, after the perspective lean (S1 −12.0 px, S5 +3.0 px): S1 −0.12…−0.67 u at +0…+200 (`Q/cap/COL`), S5 −0.40…−0.62 u (`Q/cap/COL5`) |
| U1 kills | PASS: [3,4,6,3,4], survivors H1 H2 R3 Q5a-c, score 440 (A, AL, A2, D, E and every other meta) |
| U3 (measured part) | PASS: H1 45 %, H2 50 %, R3 41 %; calls equal in the three bar modes (HIGH 32/38, LOW 20/24 before/after); key H cycles all → damaged → off → all with its status text |
| P1 calls | PASS: one ability 50 HIGH / 33 LOW, two 61 (dropped 0), three 70, before a strike 32 HIGH / 20 LOW |
| P1 stress (six) | PASS: errors 0, compiles 0, memory unchanged, seventh cast refused; aircraft drops 0 in every run. Probe (`Q/probe/drops_high.json`): 146 970 column sprites dropped in 227 frames, 0 frames where a dropped strike is newer than a kept one, 0 untagged puts, youngest strike that lost a sprite 1600 ms old, 193 drop frames with a bomb in flight. LOW drops 0 |
| P1 three abilities p95, P3 `__cost` p95 (HIGH) | **Not measurable in this step; INTEGRATION-2 still open (orchestrator).** See 10.5 below |
| P2 army | PASS: 11 HIGH / 6 LOW; step + draw 0.053-0.116 ms (HIGH runs), 0.17 ms LOW (≤ 0.2; LOW run under load) |
| P3 fx ms (5 live) and `end()` | `end()` for 3000 sprites 0.07-0.21 ms on the RTX except **0.58 in run 7**, 0.49 on the Iris Xe, 0.47 LOW (≤ 0.5). fx ms p95 with 5 live strikes 2.5 / 1.2 / 2.1 / 1.6 / 1.5 / 2.9 (HIGH runs 1-4, 6, 7), 1.0 (Iris Xe), 3.2 LOW (≤ 1.5): **fails in 5 of 8 runs**, all with the machine loaded or throttled (10.5 below); it was 0.3-1.0 in every earlier quiet run of the same code |
| P4 | PASS: programs 23 → 23 in every capture (legacy 21 → 21, `--fxonly column` 22 → 22, `--ruler` 24 → 24) and every perf run; `__cost` compiles 0; the sprite program survives the Q and G switches |
| P5 | PASS: 27 geometries / 17 textures (LOW 27/15) before and after every strike capture and perf run. The legacy fallback goes 22 → 23 geometries on its first explosion, as before |
| E1 | PASS: 0 errors in every capture (HIGH, LOW, legacy HIGH and LOW), in every perf run (`errors []`), in `perf --bench` HIGH and LOW stress (`Q/perf/bench_*.png`, looked at), and in `bench_page`/`bench_view` (`__view(2)` lane 2 spawn 90 release 114 impact 138; `__pacing(60, 0)` step 3 u, cv 0; `__pacing(144, 2)` cv 0.081, 0 frozen frames) |
| E2 | PASS: no STALE line; no `*.wip.js`, `*.dev.js`, `*.dbg.js` under `js` or `tools` |
| E3 | PASS: 20 mapped modules each fetched once with its map version (ab1 16, ab2 2, ab3 2); no path fetched twice. Every module changed since the pre-rework zip is in the map (`main.js` through its `?v=8` script tag) |
| D1 | PASS: sheet A twice, 15/15 PNGs byte-identical on HIGH and 15/15 on LOW |
| D2 | PASS: the I-12 grep finds only `withRandom` and comments in `game.js`; both node determinism checks pass |
| R1 | PASS: hits only in the allowlist (`vfx.js` :281-613, `common.js` :24/36, billows' `replaces` :698, `strikeFx.js` :59-60/591/598); no UI text about profiles, angles, napalm, paths, physics |
| R2 | PASS: no hit in js, css or index.html |
| Imports, deleted files | No import line carries a query string; none of the 16 deleted files exists; no importer of `flightPaths`, `ballistics`, `squadron.js`, `target.js` |
| C1 shape | PASS: M1 top 133 at +200, baseW 63 / 60, top/baseW 1.98 at +120; column alone 133, 56 / 60, 2.08 |
| C2 orange | PASS: +0 3896, +200 3460, +1280 328 |
| C3 7.3 rows | PASS: white +360 1115, +480 370, +720 16; ring dR 52, (42,7,−20) at +200, (9,2,−9) at +480; cap SD +360 16.7, +720 28.0; grain 11.0 / 11.4 |
| C3 SPEC 3.1 measure bars | PASS on all layers (`Q/cap/S31`, 25 times), the `top` rows at +0/+40/+80/+120 included (117/120/121/123), **except `top` at +240…+720: 134-145 (95-120)**, against C1 (EXPLOSION; orchestrator). Churn +720 vs +800 16.9 RGB (10-25; GIF 17.9), cap centroid move 0.89 GIF px (≤ 2); +0 vs +160 top 0.907, capW 0.946 (≥ 0.90) |
| C3 SPEC 3.1 side view (ruler) | **New, first measured.** `Q/cap/SIDE3`, `Q/ruler.mjs` (pole 5.09 px/u at the column's depth): outer top 79.3 u at +0 and **78.7-82.2 u at +120** (72-80; the value depends on the fire mask: 82.2 with measure.mjs's orange R − B ≥ 60, 78.7 with its rise-over-baseline mask), **above the frame top (> 89.5 u) at +800** (80-88; `side_t800.png`, looked at), **ball 18-29 u wide** (32-40; by eye about 25 u at +800), axis lean ≤ 2.9° (≤ 3°) |
| C4 darkFrac | PASS: max 0.002 (+0…+1200) |
| C5 core | PASS: 0.78 at +3700 |
| C6 smoke | PASS: 0.83 at +1760, 1.0 at +2880 |
| C7 hue | **PASS (was EXPLOSION, 39.8): smokeRB 2.9 at +2000** with C6 met |

**10.5 frame times: no run of this step meets the HIGH gates, and the machine was not in a state to judge the code.**
During runs 1-3, Iris Xe and LOW the owner's machine was running a game: Battle.net from 08:18:59 and `SC2_x64.exe`
from 08:21:57 to 08:48:54 (about 1.5 cores of CPU, and the GPUs), a python process from 08:30:52 (about 1 core), and
the owner's own Chrome. I saw it after run 3 and did not touch any of it; the two re-runs waited for the game to
close. The idle scene alone went from 9-10 ms (landing fix 2) to up to 19.5 ms median on the RTX, and the Iris Xe's
idle floor rose to 52.5 ms within one run:

| run (`Q/perf/`) | load | idle median / p95 | three abilities p95 | `__cost` p95 | fx p95 (5 live) |
|---|---|---|---|---|---|
| HIGH 1 (ended 08:17) | owner's browser | 11.8 / 15.2 | 21.2 | 20.3 | 2.5 |
| HIGH 2 (08:17-08:20) | Battle.net starting | 11.0 / 13.2 | 21.3 | 15.4 | 1.2 |
| HIGH 3 (08:20-08:24) | game running | 19.5 / 21.8 | 28.0 | 37.7 | 2.1 |
| HIGH, Iris Xe (08:24-08:29) | game running | 11.8 / 13.8 (52.5 before three) | 52.2 | 88.7 | 1.0 |
| LOW (08:29-08:32) | game running | 6.5 / 11.0 | 19.7 (not gated) | 18.7 (not gated) | 3.2 |
| HIGH 4 (08:49-08:52) | game closed at 08:48:54, GPU at 74 C | 11.2 / 14.9 | 20.0 | 21.7 | 1.6 |
| HIGH 5 (from 08:52:47) | the laptop went to sleep at 08:52:55 and resumed at 09:47:59 on battery; the run hung, I stopped it (process tree killed, its temp profile `ps-perf-PtJEKS` removed) | – | – | – | – |
| HIGH 6 (10:00-10:04) | on AC, no game; CPU at 58 % of its base clock, a desktop assistant app busy since 09:54 | 9.5 / 11.6 | 21.4 | 23.4 | 1.5 |
| HIGH 7 (10:04-10:08) | same | 16.1 / 18.2 | 23.2 | 26.5 | 2.9 (and `end()` 0.58 > 0.5) |

So the HIGH frame gates fail in all 7 runs of this step, and the CPU-side gates (fx ms p95 with 5 live strikes,
`end()` for 3000 sprites) fail in 5 of them, on code that is byte-identical to landing fix 2's runs 4-8 (three
abilities 15.1-16.9 ms, `__cost` 14.1-15.1 ms, fx p95 0.7-1.0 ms on a quiet machine; `billows.js`/`timeline.js`
06:58, `perf.mjs` 07:15). What moved is the floor: the idle scene took 9.5-19.5 ms median here against 9.2-10.4 then.
The ability's increment over the idle floor measured just before it is about what it was: three abilities +3.0 to
+8.3 ms p95 (landing fix 2: +4.8 to +7.0), `__cost` +3.9 to +6.7 (+3.0 to +4.0); runs 3 and Iris Xe are left out
(floors of 19.5 and 52.5 ms under the game). The RTX sat at its 20 W cap (35 W default) and 72-74 C in every run
(`gpu state` lines in `Q/perf/perf_high*.txt`).

M1 (`Q/cap/M1`) gives the same rows as EXPLOSION's live M1 (smokeRB 2.9, smoke 0.83 / 1.0, top/baseW 1.98).

**LOW column metrics (information; 10.10 is gated on HIGH):** M1 on LOW fails baseW +200 69, top/baseW 1.64, orange
+1280 728, ring +200 (51,3,−29) and +480 (30,12,−5); smokeRB 2.4 and smoke 0.834 / 1.0 pass. The SPEC 3.1 set on LOW
also fails top +0 119 (≤ 118), white +120/+160/+240/+640, orange +480/+560, baseW +1120/+1200; grain +480 / +720
8.9 / 10.2.

### What the sheets show (looked at: `Q/sheets/*.png`)

- A, AL, B1, M1, D, E: the dark bomb over its ring until −17 ms, then from 0 a tall white column with shafts and lit
  ground, orange from about +480, each new white column over the older ones. Unchanged from re-check 1 up to +1280.
- **The dead smoke now reads slate blue-grey** where each column stood (+1760 to +2400 on M1, the last rows of A),
  clearly bluer than the tan ground and the grey road (EXPLOSION's open problem 2; judged).
- Side view (`Q/cap/SIDE3`): at +800 a thick orange pillar runs out of the frame top with a dark crust down its right
  edge; the ball is narrower than the 32-40 u of SPEC 3.1.
- C2s: the dark four-lobed bomb on the ring centre at −40 / −17 (S1 over the road curb). A2: reticles fade in at
  −1500, F1 at the frame edge at −600, cleared ground and wrecks at 6000, a rocket truck entering at 9000, troopers
  at 12000. Legacy: the old explosion and the blue fighter, no errors.

### Defects left (owner, check)

- **EXPLOSION, 10.10 C3 (SPEC 3.1 height bars) vs C1:** `top` +240…+720 134-145 GIF px (95-120); side view: outer top
  at +800 above 89.5 u (80-88), at +120 78.7-82.2 u (72-80, mask-dependent), ball 18-29 u (32-40). All follow from
  the tall, narrow column C1 asks for (EXPLOSION's evidence: the GIF's 149 px at +200 is its warp flash joined to the
  column; its column alone is about 100 px). Blocked on the orchestrator.
- **INTEGRATION, 10.5 P1 three abilities p95 / P3 `__cost` p95 on HIGH, and the CPU-side P3 rows (fx ms p95 with 5
  live strikes, `end()` for 3000 sprites):** fail in every run of this step (three abilities 20.0-28.0 ms, `__cost`
  15.4-37.7 on the RTX; 52.2 / 88.7 on the Iris Xe; fx p95 up to 3.2, `end()` 0.58 once). The code is the same as in
  landing fix 2, whose quiet runs passed 4 of 5 / 5 of 5 on the RTX with 0-1.6 ms to spare; the machine's state
  (a game, then sleep, then the CPU at 58 % of its base clock) moved the idle floor, not the ability. Blocked on the
  orchestrator's choice of gate (options a-c below).

### Requests

- **Orchestrator:** (a) the HIGH frame gates (landing fix 1 and 2, options a-c: gate the increment over the idle
  floor, re-measure in the performance power mode or on a desktop GPU, or accept HIGH at 50-60 fps here). This
  step adds that the floor moves with whatever else the laptop does (9.5-19.5 ms idle on the RTX today) while the
  ability's increment stays at about +3 to +8 ms p95, which favours (a) or (c); any absolute re-measure needs the
  machine on AC, free of other GPU work and not throttled; (b) SPEC 3.1 height and ball-width bars
  against 10.10 C1, now with the side-view numbers above; (c) disk: C: has 1.7 GB free (`Q/` holds 453 MB);
  `tools/harness/shots/*/tmp` (1.4 GB) is still there. I deleted nothing by hand.
- **EXPLOSION (information):** C7 and the `top` rows at +0..+120 pass on live; the side view now has a readable
  ruler (`capture.mjs --strike 1 --army 0 --solo 1 --cam side --ruler 1 --times -280,0,120,400,800,1200`). The dead
  smoke reads blue-grey on the sheets (judged).
- **Judges (information):** the dead smoke's hue (blue-grey) and the S1 bomb over the road curb are judged items.

## Landing fix 2: 2026-12-01

Scope: the two INTEGRATION checks still failing after re-check 1, 10.5 P1 (three abilities, frame p95 ≤ 16.7 ms on
HIGH) and P3 (`__cost` frame p95 ≤ 16.7 ms on HIGH), with `node tools/harness/perf.mjs --quality HIGH --json <out>`.
Files changed: `tools/harness/perf.mjs`, `index.html` (import map), `README.md` (perf line), `CHANGES.md`, these
notes. No game file changed. Backups: `.../scratchpad/ab/integration/fix2/orig/` (md5 list `md5_js_start.txt`; at the
end only `billows.js` and `timeline.js` differ from it, both published by EXPLOSION at 06:58). Evidence:
`C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/integration/fix2/`
(below: `Y/`, 6.6 MB). No other harness browser ran during the perf runs.

**Result: partial. With the new harness the RTX 3050 Ti passes the three-ability gate in 4 of 5 HIGH runs (15.1,
15.4, 15.4, 15.9; 16.9 in the fifth) and `__cost` in 5 of 5 (14.1-15.1 ms). Neither is reliable: that GPU runs at a
20 W power limit (35 W default) and its idle frame moves more between sessions than anything my files change. The
Iris Xe fails both (24.6 / 23.9 ms on an idle floor of 18.6 ms), as before. The gates need the orchestrator's
decision (Requests).**

### What I found

- **A run's frame cost is the idle floor plus the ability.** Final harness, RTX 3050 Ti: idle floor just before
  each run 9.2-10.4 ms median (p95 9.8-12.1). Three abilities add +4.8 to +7.0 ms p95 over the floor's p95,
  `__cost` +3.0 to +4.0. So three abilities have 0-1.6 ms to spare and `__cost` 1.6-2.6 ms.
- **The old settle left two costs in later runs** (both measured on the RTX, both removed now):
  - Scorch marks: `groundFx.js` holds a mark 15 s and fades it over 10 s; a run ends 3.3 s after its last impact.
    Drawn with the scorch mesh shown and hidden in turns, the 15 marks of a three-ability run still cost 0.7 ms of
    GPU per frame 7 s after it, and the 30 marks of two such runs 0.9 ms; 23 s later, 0.1 ms
    (`Y/probe/leftover.js`, `left1.json`). The scorch shader evaluates all 32 slots per fragment.
  - Unsynced settle frames: four page loads of perf's sequence (warm-up, one, two, three abilities, 23 s
    settles), alternating unsynced and synced settles: idle floor before the three-ability run 9.7-9.9 ms median
    (p95 11.2-11.4) after unsynced settles, 9.3-9.5 (10.1-10.7) after synced ones (`Y/probe/sequence.js`,
    `seq_*.json`). About 0.4 ms median and 1 ms p95.
  - `__cost` had no settle at all: it ran straight after the switch test, which follows the six-strike run.
- **The GPU state decides most of it.** New nvidia-smi sampler, every final HIGH run: P5 in 99-100 % of samples,
  19.9 W at the 20 W enforced limit (default 35 W), "SW power cap" and "SW thermal slowdown" in 99-100 % of
  samples, memory clock 810 of 5501 MHz, 67-69 C. In one probe session the same idle frame took 8.7 to 13.3 ms.
  This step's first three runs (unsynced 23 s settle, EXPLOSION's ab2 files) had idle floors of 10.9-16.0 ms median
  and failed: three abilities 15.8 / 18.6 / 17.7, `__cost` 19.0 / 18.3 / 20.2, and in run 2 fx p95 with 5 live
  strikes 3.1 ms (> 1.5, CPU throttling). The controlled A/B above credits the synced settle with only about
  0.4 ms median, so most of the change from runs 1-3 to runs 4-8 is the GPU's state, not my change.
- **EXPLOSION's ab3 files are not dearer:** paired three-ability probes, p95 old 15.5 and 17.1, new 15.4 and 15.9
  (`Y/probe/three.js`, `three_*.json`). They now fill the VOLUME batch (2048) in the three-ability run: 217 sprites
  dropped in 3 frames, ticks 309-311, aircraft 0. Three-ability drops are reported, not gated; two abilities still
  drop 0.
- **CPU side (information; `Y/probe/cpusplit.js`, `cpu1.json`):** idle frame CPU 0.3 ms median, the rest is the GPU
  wait. On strike frames: billows' update 1.4 ms p95, the impact handlers about 0.7 ms per impact frame, the
  aircraft layer 0.5 ms p95.
- **Tried and dropped:** pacing frames with `requestAnimationFrame` (gaps of about 17.8 ms and dearer frames,
  `Y/probe/pacing.js`, `pace_*.json`). Per-pass GPU timing: `EXT_disjoint_timer_query_webgl2` has no TIMESTAMP here
  (0 bits); TIME_ELAPSED works only with an event-loop yield, so it stays in the scratch probe (`gputime.js`).

### What I did

- `tools/harness/perf.mjs`:
  - `--settle <s>` (default 23): runs 2-4, and now `__cost`, start after this many seconds of frames, each synced
    to the GPU as a timed frame is. `--settle 7` gives the old length (synced). The header records both measured
    costs above.
  - GPU state: when `nvidia-smi` is on the PATH, it samples the first NVIDIA GPU every 500 ms from the warm-up to
    the end of `__cost` (P-state, clocks, enforced and default power limit, power, temperature, SW power cap and SW
    thermal slowdown). Saved as `result.gpuState` and printed next to the gates when the renderer is NVIDIA. The
    gates do not read it. The sampler stops in `cleanup()` and `shutdown()`; no `nvidia-smi` process is left.
  - `result.settle` and a "settle between runs and before __cost" line. Gates and budgets are unchanged.
- `index.html` import map: `billows.js` and `timeline.js` `?v=ab2` -> `?v=ab3` (EXPLOSION's landing fix 2 request).
- `README.md`: the perf line lists `--settle 23`. `CHANGES.md`: a "Landing fix 2" entry.

### Checks (command -> result)

| Command | Result |
|---|---|
| `perf.mjs --quality HIGH`, runs 1-3 (unsynced settle, ab2 files) | three 15.8 / 18.6 / 17.7, `__cost` 19.0 / 18.3 / 20.2: FAIL (`Y/perf/high1-3`) |
| `perf.mjs --quality HIGH`, runs 4-8 (final harness, ab3 files) | three 15.4 / 15.1 / 15.4 / **16.9** / 15.9, `__cost` 14.1 / 14.4 / 14.6 / 14.7 / 15.1; "budgets: all pass" in 4 of 5 (`Y/perf/high4-8`) |
| `perf.mjs --quality HIGH --gpu default` (Iris Xe) | three 24.6, `__cost` 23.9, idle 18.6 / 19.9: FAIL (`Y/perf/high_iris`) |
| `perf.mjs --quality LOW` | all budgets pass: three 6.8, `__cost` 11.0 (idle 2.3), calls 33 / 41 / 46, before a strike 20 (`Y/perf/low1`) |
| Other perf lines, runs 4-8 | calls 50 / 61 / 70, before a strike 32; army 11 HIGH / 6 LOW; programs 23 -> 23; memory unchanged; seventh cast refused; aircraft drops 0 (six: 147 770-147 771 dropped, ticks 261-501); fx p95 with 5 live 0.7-1.0; `end()` for 3000 sprites 0.067-0.106 ms; heap 12 B/frame; sprite program same across switches; `__cost` compiles 0; 0 page errors |
| `node tools/test_ability.mjs` | exit 0, PASS |
| `node tools/test_army.mjs` | exit 0, all army checks passed |
| E3 probe (`Y/probe/e3.js`) | 22 mapped, 20 loaded, each once (ab1 16, ab2 2, ab3 2); billows and timeline fetched with `?v=ab3` |
| `capture.mjs --out Y/cap/a --prefix a --army 1 --times -1600,-17,0,800` | exit 0; impacts [90,138,181,212,280], miss 0, calls 48, programs 23 -> 23, kills [3,4,6,3,4], score 440 |
| `check_meta.mjs Y/cap/a/a_meta.json --army 1` | all rules pass |
| PNGs `Y/cap/a/*.png` (looked at) | −1600: the army, no reticles; −17: fighter over the S1 fuel dump, bomb glints, rings; 0: white column, shafts, lit ground, heat-tinted units; +800: tall white-orange column, smoke cap |
| Import lines with a query string | none (`js`, `tools`) |
| `*.wip.js`, `*.dev.js`, `*.dbg.js` | none |

### Open problems

- **P1 / P3 on HIGH (INTEGRATION-2):** passes on the RTX in 4 of 5 / 5 of 5 runs, with 0-1.6 ms to spare on three
  abilities. Whether a run passes follows the GPU's power state, which my files cannot change. Iris Xe: cannot pass
  (the idle scene alone is 18.6 ms).
- **LOW `__cost`** p95 11.0 ms (idle 2.3) is dearer than the same two-ability run in perf (4.5 ms). A probe found
  +1 ms GPU wait on strike frames after a quality round trip (`Y/probe/afterswitch.js`, `asw_low.json`: 2.1 -> 3.1 ms
  median), and no state difference apart from recompiled programs (`swstate.js`, `sws_low.json`). Possibly the GPU
  clock. It passes its budget.
- **VOLUME full in the three-ability run** with EXPLOSION's ab3 files (217 dropped, ticks 309-311; aircraft 0).
- **Disk:** C: has 2.4 GB free.

### Requests

- **Orchestrator, INTEGRATION-2 (the HIGH 16.7 ms gates).** New evidence: the RTX 3050 Ti runs at a 20 W enforced
  power limit of a 35 W default, clock-capped for power and temperature in 99-100 % of samples. Options, as in
  landing fix 1:
  - (a) gate the ability's increment over the idle floor measured just before each run (perf prints "p95 over
    it": three abilities +4.8 to +7.0 ms, `__cost` +3.0 to +4.0 on HIGH);
  - (b) the owner measures with the laptop in its performance mode or at its default power limit (a system
    setting for the owner, not for me; I did not change it);
  - (c) accept HIGH as a 50-60 fps setting on this hardware, with LOW as the 60 Hz setting.
- **Orchestrator, still open from re-check 1:** whether 10.10 C1 supersedes the SPEC 3.1 `top` rows (EXPLOSION's
  request). I did not re-measure the column in this step.
- **Orchestrator / owner, disk:** C: has 2.4 GB free; `tools/harness/shots/*/tmp` (1.4 GB) is still there. I
  deleted nothing by hand.
- **EXPLOSION (information, optional):** `billows.js` and `timeline.js` are at `?v=ab3`. The three-ability run now
  fills VOLUME (217 dropped, ticks 309-311). If HIGH needs room: billows' update is 1.4 ms p95 of CPU, the impact
  handlers about 0.7 ms per impact frame, and the scorch shader in `groundFx.js` evaluates all 32 slots per
  fragment (0.7-0.9 ms of GPU with 15-30 live marks).
- **AIRCRAFT (information):** your layer is 0.5 ms p95 of CPU; no aircraft sprite is dropped in any run.

## Landing re-check 1: 2026-12-01

Scope: re-run every non-judged check of ABILITY_SPEC section 10 (10.1-10.8, 10.10) on HIGH and LOW after EXPLOSION's
landing fix 1 (`billows.js`, `timeline.js`, `impactCore.js`, published 05:55) and my landing fix 1 (`strikeFx.js`).
Scratch evidence: `C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/integration/recheck1/`
(below: `K/`). Backups of my files before this step: `K/orig/` (md5 list `K/orig/md5_start.txt`; at the end only
`index.html` differs, so every other file was the same through all runs). No other harness browser ran during the
perf runs.

**Result: every non-judged check passes on HIGH and LOW except two, both waiting for an orchestrator decision:
10.10 C7 (EXPLOSION; the bound) and the HIGH 16.7 ms frame gates of 10.5 P1/P3 (INTEGRATION; the machine). The SPEC
3.1 `top` rows conflict with 10.10 C1 and need the same decision (EXPLOSION asked).**

### What I did

- `index.html` import map: `billows.js`, `timeline.js`, `impactCore.js` `?v=ab1` -> `?v=ab2` (EXPLOSION's request;
  changed after ab1 shipped). `strikeFx.js` was already at ab2. No other module changed since the landing.
- `CHANGES.md`: a "Landing re-check 1" entry under the top section.
- No other project file changed. Scripts are scratch only: `K/run_sheets.sh` (the landing sheets plus groups 7-8:
  column-only, SPEC 3.1 times, LOW M1, the B2 layer frames), `K/probe/ticks_check.mjs` (E3 now reads each module's
  version from the import map instead of assuming ab1), `K/probe/benchview.js` (rebuilt from today's
  `bench_page.js` + `bench_view.js`), `K/crops.mjs` (zoomed crops), `K/bars.mjs` and `K/sd2.mjs` (EXPLOSION's bar and
  cap-SD scripts, copied).

### Results of section 10 (HIGH and LOW)

Captures `K/cap/*`: 35 runs (sheets A twice, A2, B1, M1, B5, C strikes 1-2, C2 strikes 1/2/4, D, E, legacy, T3, LOW
copies of A twice, C, C2, B5, M1, plus the column-only, SPEC 3.1, B2 layer and B3 runs). Every run exits 0 with 0 page
errors, 0 warnings, no STALE line and `workFiles` empty. `check_meta.mjs` passes every rule on every sheet meta
(`--army 1` where the army is on).

| Check | Result |
|---|---|
| 10.1 node tests | PASS: `test_ability` 0-7 + X, `test_army` all; both exit 0 |
| T1 impacts [90,138,181,212,280], frac 1 | PASS in all 35 captures (A, A2, B1, B5, C, C2, D, E, M1, legacy; HIGH and LOW) |
| T2 ages | PASS: max \|age − ms\| 6.667 ms; label 0 at about 1e-4 ms |
| T3 reticles | PASS: 0 drawn the frame before the click, 5 in the first frame after (alpha 0.25), HIGH and LOW (`K/probe/ticks_*.json`) |
| T4 fighters | PASS: F1-F5 first drawn at 53/108/138/182/232 (first visible 53/90/138/164/232, all ≥ W_k), last visible ≤ O_k + 4; at most 2 drawn (peak at tick 109); HIGH and LOW |
| T5 reticle gone | PASS: S1-S5 last drawn after ticks 99/147/190/221/289 (< I_k + 10) |
| T6 points | PASS: S1-S5 0.80/0.49/0.48/1.51/1.07 GIF px from `STRIKES` (B5 HIGH and LOW) |
| B1 miss | PASS: 0 u |
| B2 bomb on ring | **PASS (was EXPLOSION-1).** check_meta: −40/−17 ms 8.5/4.2 px (S1), 11.4/5.6 (S2), 7.7/3.7 (S4), army on and off, HIGH and LOW. Nothing draws before t0: `--fxonly column`, `core` and `ground` frames at −40 and −17 differ from `--fxonly camera` in 0 px; at 0 they differ in 139k / 216k / 17k px (`K/cap/B2L`). Crops `K/sheets/C2s_crops.png` (S1/S2/S4 at −40/−17 HIGH, −17 LOW, looked at): the dark four-lobed bomb on the ring centre, no light, no white ball |
| B3 axis | PASS on the column layer, after the perspective lean of a vertical axis (`landing/b3proj.mjs`: S1 −12.0 px, S5 +3.0 px): S1 −0.15…−0.62 u (`K/cap/COL`), S5 −0.40…−0.57 u (`K/cap/COL5`). See the note below on the composite frame |
| U1 kills | PASS: [3,4,6,3,4], survivors H1 H2 R3 Q5a-c, score 440, stats strikes 1 / kills 20 / enemies 6 (A, AL, A2, D) |
| U3 (measured part) | PASS: H1 45 %, H2 50 %, R3 41 %; calls equal in the three bar modes (HIGH 32/38, LOW 20/24 before/after); key H cycles all → damaged → off → all with its status text |
| P1 calls | PASS: one ability 50 HIGH / 33 LOW, two 61 (dropped 0), three 70, before a strike 32 |
| P1 three abilities p95 ≤ 16.7 (HIGH) | **Not reliable (INTEGRATION-2, open).** RTX 3050 Ti after the 25 s warm-up: 15.8, 15.9, **19.1** ms in three runs (idle floor just before: p95 11.1 in each). Iris Xe (`--gpu default`): **25.8** (idle floor 18.8 median / 20.1 p95). LOW: 7.5 |
| P1 stress (six) | PASS: errors 0, compiles 0, memory unchanged, the seventh cast refused. 128 251 sprites dropped in 215 frames (ticks 278-492), **aircraft 0**; the per-strike probe (`K/probe/drops_high.json`) finds 0 frames where a dropped strike is newer than a kept one, 0 untagged puts, the youngest strike that lost a sprite 1600 ms old, 184 drop frames with a bomb in flight and none of its sprites lost. LOW drops 0 |
| P2 army | PASS: 11 HIGH / 6 LOW; step + draw 0.024 / 0.026 ms |
| P3 | fx p95 with 5 live strikes 0.6 / 0.3 ms PASS; `end()` for 3000 sprites 0.075 / 0.061 ms PASS; `__cost` p95 on HIGH: RTX 15.5, 16.3, 15.8 (pass in 3 of 3), **Iris Xe 23.2** (INTEGRATION-2); LOW 6.6 |
| P4 | PASS: programs 23 → 23 in every capture (legacy 21 → 21, `--fxonly column` 22 → 22) and every perf run; `__cost` compiles 0; the sprite program survives the Q and G switches |
| P5 | PASS: 27 geometries / 17 textures (LOW 27/15) before and after every strike capture and perf run. The legacy fallback (`--legacy 1`, not the ability) goes 22 → 23 geometries on its first explosion, as before |
| E1 | PASS: 0 errors in every capture (HIGH, LOW, legacy HIGH and LOW), in perf (HIGH on both GPUs, LOW), in the probes, in `perf --bench` HIGH and LOW stress (`K/perf/bench_*.png`, looked at) and in `bench_page`/`bench_view` (`__view(2)` lane 2 spawn 90 release 114 impact 138; `__pacing(60, 0)` step 3 u, cv 0; `__pacing(144, 2)` cv 0.081, 0 frozen frames) |
| E2 | PASS: no STALE line; no `*.wip.js`, `*.dev.js`, `*.dbg.js` under `js` or `tools` |
| E3 | PASS: 20 mapped modules each fetched once with its map version (ab1 16, ab2 4); no path fetched twice |
| D1 | PASS: sheet A twice, 15/15 PNGs byte-identical on HIGH and 15/15 on LOW |
| D2 | PASS: the I-12 grep on the listed files finds only `withRandom` and comments in `game.js`; both node determinism checks pass |
| R1 | PASS: hits only in the allowlist (`vfx.js` :281-613, `common.js` :24/36, billows' `replaces`, `strikeFx.js` :59-60/591/598) |
| R2 | PASS: no hit in js, css or index.html |
| Imports | No import line carries a query string |
| C1 shape | **PASS (was EXPLOSION-2).** Column alone (`--fxonly column`, `K/cap/COL`): top 134 at +200, baseW 56 / 60 at +0 / +200, top/baseW 2.22 at +120. Composite M1: 134, 63 / 60, 2.11 |
| C2 orange | **PASS (was EXPLOSION-3):** +0 3914, +200 3463, +1280 328 |
| C3 7.3 rows | **PASS (was EXPLOSION-3):** white +360 1115, +480 370, +720 16; ring dR 52, (42,7,−20) at +200, (9,2,−9) at +480; cap SD +360 16.7, +720 28.0; grain 11.0 / 11.4 |
| C3 SPEC 3.1 bars | PASS on all layers (`K/cap/S31`, 25 times) **except the `top` rows**: 121 / 128 / 131 at +0 / +80 / +120 (85-118, 95-125) and 134-145 at +240…+720 (95-120). They contradict C1 (≥ 130 at +200); EXPLOSION asked the orchestrator which wins |
| C4 darkFrac | PASS: max 0.003 (+0…+1200) |
| C5 core | PASS: 0.78 at +3700 |
| C6 smoke | PASS: 0.763 at +1760 (margin 0.003), 1.0 at +2880 |
| C7 hue | **FAIL: smokeRB 39.8 at +2000** (≤ 8; the GIF reads 13.1; was 33.8). Needs the orchestrator's bound (EXPLOSION's options) |

M1 (`K/cap/M1`) gives the same numbers, row for row, as EXPLOSION's live `L_m1`.

**LOW column metrics (information; 10.10 is gated on HIGH):** M1 on LOW fails baseW +200 69, top/baseW 1.75, orange
+1280 728, ring +200 (51,3,−29) and +480 (30,12,−5), smokeRB 49.9; the SPEC 3.1 set on LOW also fails white +80…+240,
+640, orange +480/+560, baseW +1120/+1200 and grain +480/+720 (8.9 / 10.2). EXPLOSION's notes list the same.

**B3 on the composite frame (information):** the same method on all layers reads S1 −0.32 / −1.06 / −0.17 u and S5
(solo) 0 / 0 / −0.77 / −1.26 / −0.54 u at +0…+200. At +120 the widest white run per row takes in impactCore's pale
shafts and hot glow on the camera-left side (`K/sheets/b3_crops.png`). The column's own axis is on the ring.

### What the sheets show (looked at: `K/sheets/*.png`)

- A, AL, B1, C1, M1, D, E: the dark bomb over its ring until −17 ms, then from 0 a tall white column with shafts and
  lit ground, orange from about +480, dead smoke and scorch; each new white column draws over the older ones.
- The S1 bomb at −40 / −17 reads over the road's stone curb inside the ring (the ground, with or without the army);
  S2 and S4 read on bare ground (judged item, 10.3 B2).
- At +0 and +280 of sheet A, two or three troopers stand at the right-front edge of S1's column base before they fall
  (judged item, 10.4 U2; `K/sheets/A_s1base.png`).
- F1 crosses the white column's neck at +0…+120 (EXPLOSION reported it to AIRCRAFT / ABILITY).
- At +2040 S1's dying column reads dark brown, and at +3720 the dead smoke is grey with an olive tinge (EXPLOSION's
  open problem 2; judged).
- Legacy (Q7 fallback): the old explosion and the blue fighter, no errors.

### Defects left (owner, check)

- **EXPLOSION, 10.10 C7:** smokeRB 39.8 at +2000 (≤ 8). Blocked on the orchestrator's choice of bound.
- **EXPLOSION, SPEC 3.1 `top` rows vs 10.10 C1:** 121-145 from +0 to +720. Blocked on the orchestrator.
- **INTEGRATION, 10.5 P1 three-ability p95 and P3 `__cost` p95 on HIGH:** on the RTX 2 of 3 runs pass the
  three-ability gate (19.1 ms in the third) and 3 of 3 pass `__cost`; on the Iris Xe both fail (25.8 / 23.2) on an
  idle floor of 18.8 ms. Nothing in my files changes the GPU cost (landing fix 1). Blocked on the orchestrator.

### Requests

- **Orchestrator:** (a) the HIGH frame gates (landing fix 1, options a-c); (b) the C7 bound; (c) whether 10.10 C1
  supersedes the SPEC 3.1 `top` rows; (d) disk: C: has 0.89 GB free after this step (`K/` holds 438 MB of
  captures). perf.mjs swept the 7 `ps-perf-*` profiles older than 2 h as it ran; 18 younger ones (04:30-05:34, from
  runs before landing fix 1) are swept once they are 2 h old. `tools/harness/shots/*/tmp` (1.4 GB) is still there.
  I deleted nothing by hand.
- **EXPLOSION (information):** your three modules are at `?v=ab2`. Bump requests for later changes go here.
- **Judges (information):** the S1 bomb reads over the road curb, not bare ground (10.3 B2 judged part).

## Landing fix 1: 2026-12-01

Scope: the two INTEGRATION checks that failed at landing: INTEGRATION-1 (10.5 P1 stress: drops only from the oldest
strikes) and INTEGRATION-2 (10.5 P1 three-ability frame p95 and P3 `__cost` p95 ≤ 16.7 ms on HIGH). Files changed:
`js/vfx/strikeFx.js`, `index.html` (import map: `strikeFx.js?v=ab2`), `tools/harness/perf.mjs`,
`tools/bench_page.js`, `README.md` (perf line), `CHANGES.md`. Backups: `.../scratchpad/ab/integration/fix1/orig/`.
Evidence: `C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/integration/fix1/` (below: `X/`).

**Result: INTEGRATION-1 is fixed. INTEGRATION-2 still fails and cannot be fixed in my files; it needs the
orchestrator's decision (Requests).**

### INTEGRATION-1: the falling bombs' sprites (fixed)

- **Change (`strikeFx.js`, `PRIORITY = ['aircraft']`).** Each frame the hub first runs the aircraft layer's
  `update()` with `ctx.sprites.put` swapped for a holder. The holder copies each spec into a pooled `spec()` object
  and counts the puts per batch. The hub then lowers each batch's `cap` by that count and runs core, column and
  ground, each in its usual place. At the aircraft layer's own place in `LAYERS` it gives the capacity back and
  replays the held puts in their original order. Camera follows as before.
  - The put order is exactly the old one, so frames where no batch is full are byte-identical.
  - When VOLUME is full, the column's last puts are dropped, never a fighter's or a bomb's. Billows puts the newest
    strike first (7.4), so its last puts belong to the oldest strikes.
  - `stats().layers.aircraft` gains `held` (last frame's held puts per batch) and `heldDropped` (held puts a full
    batch refused, since load).
  - Holding is switched off if the engine has no `spec()` or no integer `batches[b].cap`. The layers then put
    directly, as before.
  - Two performance traps found and fixed on the way:
    - A plain `{}` given 26 fields by keyed stores turns into a V8 dictionary object. `put()` then went slow and
      allocated: perf's 3000-sprite bench measured 0.23 ms and 20 568 B/frame, against 0.10 ms and 12 B. Checked with
      `node --allow-natives-syntax`: `%HasFastProperties` is false for the plain object and true for `spec()`.
    - A keyed copy loop cost up to 0.24 ms per frame. It is now a named copy (`copySpec`), with a fallback if
      `spec()`'s fields ever change.
- **Cost:** a paired in-page A/B (`X/probe/hubcost2.js`) alternates hold on and hold off at the same frame. It adds
  0.015-0.02 ms per frame for 139-485 held puts (stress frames 100, 316 and 356). One outlier, 0.18 ms at frame
  276, is machine noise.
- **Drops, attributed per strike** (`X/probe/drops2.js`: the perf stress run; every impact event's `t0` becomes a
  getter, so each column put is tagged with the strike billows was drawing; held replays count as aircraft):
  `cd X/probe && node probe.mjs --fn drops2.js --json drops3_HIGH.json --quality HIGH` →
  - aircraft drops **0** (was 6522);
  - column drops 131 309 = 124 787 + 6522: the same total, now all taken from the column;
  - 216 drop frames, 185 of them with a bomb in flight;
  - **0 frames where a dropped strike is newer than a kept one**, and 0 untagged puts;
  - the youngest strike that ever lost a sprite was 1583 ms old;
  - held puts per batch peak at [0, 90, 320, 216].

  On LOW nothing is dropped. The orchestrator's own command `cd landing/probe && node probe.mjs --fn drops.js
  --json <out> --quality HIGH` now gives `{"column/volume":131309}`, aircraft 0, and 0 bomb frames.
- **Byte-identical (A/B in a frozen copy of the project, `X/snap`, the landing hub served with
  `capture.mjs --swap js/vfx/strikeFx.js=js/vfx/strikeFx.landing.js`).** 26 of 26 PNGs are identical:
  - sheet A HIGH, `--army 1`, 9 frames from −1600 to 3700;
  - strike 2 HIGH, `--army 1`, 7 frames;
  - strike 4 LOW, `--army 1`, 6 frames;
  - `--legacy 1`, 4 frames.

  `swapServed` confirms the old hub was served. D1 in the live project: two parallel sheet-A captures are
  identical, 9 of 9 PNGs, and identical to the snapshot's.
- **Visual (`X/probe/bomb_crops.png`, landing hub left, fixed hub right, stress frames 276/296/416).** The old hub
  drew only the bare bomb mesh. The new one draws the bomb's dark lobes over it, as in every single-ability frame.
  At about y 20 u (τ 17, frame 416) the lobes read lighter than the bare mesh over dark ground. That is AIRCRAFT's
  look (`LOBES.pullHigh`), not a hub effect, because the replay is byte-exact.
- **perf.mjs now gates it:** every run fails if `droppedHeld > 0`, and the stress row prints `(aircraft N)`. Every
  run since the fix printed `(aircraft 0)`, HIGH and LOW.

### INTEGRATION-2: the HIGH frame budget (still failing; orchestrator decision)

- **What the frame time is made of** (`X/probe/cost_breakdown.js`, the `__cost` scenario on the RTX):
  - The CPU part of a frame is 0.4 ms median idle and 0.8 ms with two abilities. That covers the tick, the hub,
    army draw and three.js submit.
  - The rest, 10 ms, is the wait on the GPU.
  - So nothing in my files can lower it meaningfully. The idle scene's GPU cost belongs to `scene.js` and `post.js`,
    which are unowned: the HIGH post chain, MSAA, bloom, shadows and terrain.
  - The hub's own CPU time, `fx ms`, is 0.3-1 ms.
- **The Iris Xe cannot pass by construction.** With `perf.mjs --gpu default` the idle HIGH floor after warm-up is
  16.2 ms median and 17.6 p95 (`X/perf/perf_high_iris.txt`). Three abilities p95 26.4, `__cost` p95 23.7.
- **perf.mjs changes, in my files:**
  - `--gpu high` (the default) adds Chrome's `--force_high_performance_gpu`, so headless Chrome renders on the RTX
    3050 Ti. Checked with `X/gpu.mjs`: without the flag every `powerPreference` gives the Iris Xe; with it, the RTX.
  - The WebGL renderer is printed and saved.
  - `--warm 25` (the default) renders 25 s of synced idle frames before anything is timed.
  - Each run, and `__cost` (`tools/bench_page.js`), also times 120 idle frames just before its first cast and
    prints "p95 over it".
- **Why the warm-up.** An `nvidia-smi` and CPU-counter sampler ran beside perf (`X/perf/sample*.csv`). The RTX boosts
  at P0 (33-37 W) for about 12 s, then sits in P5 at its 20 W limit for the rest of the run: 124 of 140 samples.
  The CPU drops to 41-90 % of its base clock under sustained load. Without the warm-up the first runs looked twice
  as fast as the later ones.
- **Results on the RTX (HIGH, gate 16.7 ms):**

  | run | idle p95 at start | three abilities p95 (idle just before) | `__cost` p95 |
  |---|---|---|---|
  | no warm-up, run 1 | 6.8 | 7.5 | 15.8 |
  | no warm-up, run 3 | 5.7 | 9.0 | 17.9 |
  | warm 4 | 10.5 | 16.5 (12.9) | 14.8 |
  | warm 5 | 10.2 | 19.9 (14.4) | 15.7 |
  | warm 6 | 9.7 | 22.4 (15.6) | 16.0 |
  | final | 15.6 | 16.9 (13.2) | 15.4 |
  | final 2 | 14.8 | 23.9 (11.9) | 26.0 |

  - The ability adds about 2-7 ms p95 over the idle floor measured just before it.
  - The idle floor itself drifts from 9 to 15 ms within one run.
  - The pure-JS `fx ms` p95 swings from 1.1 to 4.6 ms between runs while the code stays the same. The machine's
    thermal state dominates.
  - The three-ability p95 passes in 1 of 5 warmed runs; `__cost` in 4 of 5.
- **LOW passes every budget**, on the RTX (`X/perf/final_low.txt`) and on the Iris Xe
  (`X/perf/final_low_iris2.txt`). One earlier LOW run on the Iris Xe hit p95 53 ms during heavy CPU throttling; the
  re-run gave 12.1.

### Other checks run after the fix

- `node tools/test_ability.mjs` exits 0, and so does `node tools/test_army.mjs`.
- `check_meta.mjs` passes every rule on:
  - live sheet A `--army 1`: bombs 8.5 / 4.2 px, calls 48;
  - strike 2 `--army 1`: 11.4 / 5.6 px;
  - LOW strike 4: 7.7 / 3.7 px, calls 31;
  - legacy: calls 57.
- Every perf run: impacts at the planned ticks, programs 23 → 23, memory unchanged, the seventh cast refused, heap
  12 B/frame, the sprite program the same across the switches, `__cost` compiles 0, army 11 / 6 calls.
- E3: `strikeFx.js?v=ab2` is fetched once; no module is fetched twice.
- I-12 grep: only `withRandom` and comments.
- No import with a query string.
- R1: hits only in the allowlist (`NAPALM_METHODS`, now lines 59-60, 591, 598).
- R2 on the changed files: none.
- `perf.mjs --bench` works (`X/perf/bench_low.png`).
- `perf.mjs --legacy 1` runs, but fails "one: GPU memory changed 22 → 23 geometries". With `--legacy 1` the hub is
  not loaded (`modules null`), so this is the frozen legacy effect's first explosion, not this change; it was not
  part of the landing run.
- **perf.mjs leaked its Chrome profile on every run.** The `rmSync` sat in a `setTimeout` that `process.exit`
  pre-empted. That is the bug `capture.mjs` fixed on 2026-11-20. `%TEMP%` held 27 `ps-perf-*` folders (1.1 GB)
  while C: was nearly full (one tool call warned "0 MB free"). perf.mjs now uses capture.mjs's
  `shutdown()`: it waits for the browser and removes the profile, and it sweeps `ps-perf-*` folders untouched for 2
  h. Checked: the folder count stays at 24 across a perf run and a `--bench` run. I deleted nothing by hand.

### Requests

- **Orchestrator, INTEGRATION-2.** The HIGH 16.7 ms p95 is not met reliably on this laptop. The cause is the base
  scene's GPU cost and the laptop's power state; the ability adds 2-7 ms p95 over the idle floor. Options:
  - (a) keep perf on the discrete GPU, with the warm-up, and gate the ability's increment over the idle floor
    measured just before each run. A budget such as "+X ms p95" is needed; perf already prints "p95 over it".
  - (b) re-measure on a desktop GPU, or with this laptop in its performance power mode (a system setting for the
    owner, not for me).
  - (c) accept that HIGH is a 50-60 fps setting on this hardware, with LOW as the 60 Hz setting; LOW passes
    everywhere.

  perf's default is now `--gpu high`; `--gpu default` gives Chrome's own choice, the Iris Xe here.
- **Orchestrator / owner, disk.** C: has about 1.1 GB free:
  - 24 `ps-perf-*` folders (about 1.1 GB) left in `%TEMP%` by earlier perf runs. perf.mjs sweeps them once they are
    2 h old; they can also be deleted by hand now;
  - `tools/harness/shots/*/tmp` (1.4 GB, reported at landing).

  I did not delete anything.
- **EXPLOSION (information):** the hub's drop rule now depends on billows putting the newest strike first (7.4,
  `billows.js` `update`, the loop from `live.length − 1` down). Please keep that order. While core, column and
  ground update, the hub lowers `sprites.batches[b].cap` by the aircraft layer's count, so a layer must not cache
  a batch's capacity.
- **AIRCRAFT (information):** in the stress run your bomb sprites are no longer dropped. The aircraft layer must go
  on calling `ctx.sprites.put(...)` through `sprites`, not a copy of `put` taken at creation, because the hub swaps
  the function while it holds the layer's puts. At about y 20 u over dark ground the lobes read lighter than the
  bare mesh (`X/probe/bomb_crops.png`, bottom row); that is a look question for you or the judges.
- **Orchestrator (unowned `sprites.js`):** the hub reads `spec()`'s field list and each `batches[b].cap`. If either
  changes, the hub falls back (keyed copy, or no holding at all, which brings back the landing behaviour) and
  perf's `aircraft` drop gate catches it.

## Landing, items 6-7: 2026-12-01

Scope: ABILITY_SPEC 9.4 INTEGRATION items 6-7. The integrated game loads (no page errors anywhere). The obsolete
files are deleted, and every non-judged check of section 10 was run on HIGH and LOW. **Not every check passes**; the
defects are listed below with their owners. Scratch evidence: `C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/integration/landing/`
(below: `L/`). The machine was idle for the perf runs (CPU 2 %, no other harness browser). Headless Chrome renders on the
Intel Iris Xe (ANGLE D3D11), not on the RTX 3050 Ti.

### What I did

- **Deleted (item 6), after `grep -rn "flightPaths\|ballistics\|squadron.js\|target.js" js tools index.html`**
  found hits only inside the files being deleted (and `game.wip.js`): `js/core/game.wip.js`, `ground.wip.js`,
  `post.wip.js`, `scene.wip.js`, `js/vfx/sprites.wip.js`, `js/entities/squadron.js`, `squadron.wip.js`,
  `flightPaths.js`, `target.js`, `js/physics/ballistics.js` and the empty `js/physics/`, `tools/test_accuracy.mjs`,
  `tools/test_smoothness.mjs`. Copies are in `L/deleted/`. No `*.wip.js`, `*.dev.js` or `*.dbg.js` is left anywhere;
  the other roles deleted theirs.
- `capture.mjs` header: the `--preload` example no longer names the deleted `army_preload.js` (ARMY's request).
- **CHANGES.md:** the top entry is dated 2026-11-30 and now lists the deleted files and the items still open at
  landing. **README.md** needed no change: it has no reference to a deleted file, and it covers the controls, the
  two node tests and the harness (item 7).
- No other file changed. The import map already had every entry ABILITY and AIRCRAFT asked for. Nothing has shipped
  since `?v=ab1`, so there is no bump.

### Results of section 10 (HIGH and LOW)

Captures `L/cap/*` (`L/run_sheets.sh`: sheets A, A2, B1, M1, B5, C, C2, D, E, legacy, T3, plus LOW copies of A, C,
C2 and B5). 31 metas: every capture exits 0, with 0 page errors, 0 warnings and 0 work/stale files. `check_meta.mjs`
passes all rules on all 24 sheet metas (`--army 1` where the army is on). Probes use `L/probe/probe.mjs` (the
capture.mjs browser set-up with a custom page function).

| Check | Result |
|---|---|
| 10.1 node tests | PASS: `test_ability` 0-7 + X; `test_army` all checks; both exit 0 |
| T1 impacts [90,138,181,212,280], frac 1 | PASS on A, A2, B1, B5, C1, C2, D, E, M1, legacy (HIGH and LOW) |
| T2 ages | PASS: label 0 at +1e-4 ms; max \|age − ms\| 6.67 ms |
| T3 reticles | PASS: the frame before the click draws 0 reticles and the first frame after it draws 5 (alpha 0.25); the probe is `L/probe/ticks.js`. Sheet: −1517 shows none, −1500 shows faint rings |
| T4 fighters | PASS: F1-F5 first drawn at frame time 53/108/138/182/232 (≥ W_k, ≤ R_k − 6), last drawn by O_k + 17, at most 2 drawn (peak at tick 109), HIGH and LOW |
| T5 reticle gone | PASS: S1-S5 last drawn after ticks 99/147/190/221/289 (< I_k + 10) |
| T6 points | PASS: S1-S5 within 0.48-1.51 GIF px of `STRIKES` (S5 1.07 px) |
| B1 miss | PASS: 0 u |
| B2 bomb px | measured part PASS: −40/−17 ms 8.5/4.2 px (S1), 11.4/5.6 (S2), 7.7/3.7 (S4), with army on and off, HIGH and LOW. **But the −17 ms frame shows the full column over the bomb (defect EXPLOSION-1)** |
| B3 axis | PASS: column-only white axis minus the perspective lean of a vertical axis: S1 −0.4…−0.6 u, S5 −0.5…−0.7 u (`L/b3.mjs`, `L/b3proj.mjs`); the impact event sits on the aim exactly (miss 0) |
| U1 kills | PASS: [3,4,6,3,4], survivors H1 H2 R3 Q5a-c, score 440 |
| U3 (measured part) | PASS: H1 45 %, H3 45 %, H2 50 %, R3 41 %; calls equal in all three bar modes (HIGH 32/38, LOW 20/24 before/after the strike); key H cycles all → damaged → off → all (`L/probe/bars.js`) |
| P1 calls | PASS: one ability 50 HIGH / 33 LOW, two 61 (dropped 0), three 70, before a strike 32 |
| P1 three abilities frame p95 ≤ 16.7 | **FAIL: 23.7 ms on HIGH** (LOW 10.0); idle scene floor 19.1 median, 20.8 p95 |
| P1 stress (six) | errors 0, compiles 0, P5 hold. **Drops: FAIL**: 132k dropped on HIGH, and the newest strikes' falling bombs lose their sprites (defect INTEGRATION-1) |
| P2 army | PASS: 11 HIGH / 6 LOW; step + draw 0.032 / 0.031 ms |
| P3 | fx p95 with 5 live strikes 0.6 / 0.4 ms PASS; `end()` for 3000 sprites 0.066 ms PASS; **`__cost` p95 23.5 ms on HIGH FAIL** (LOW 10.6) |
| P4 | PASS: programs 23 → 23 in every capture (legacy 21 → 21) and perf run; `__cost` compiles 0; the sprite program survives the Q and G switches |
| P5 | PASS: 27 geometries / 17 textures (LOW 15) before and after every strike. In the HIGH perf run, the HIGH → LOW → HIGH switch leaves 28, which is not a strike |
| E1 | PASS: 0 errors in the captures (HIGH, LOW, legacy HIGH and LOW), in perf on HIGH and LOW, in `perf --bench` (HIGH and LOW stress), and in `bench_page`/`bench_view` (`__view(2)`, `__pacing`) |
| E2 | PASS: no STALE line; `meta.workFiles` is empty |
| E3 | PASS: 20 modules fetched once each with `?v=ab1`; no path fetched twice |
| D1 | PASS: sheet A twice, 15/15 PNGs byte-identical on HIGH and 15/15 on LOW |
| D2 | PASS: I-12 grep shows only `withRandom` and comments; both node determinism checks pass |
| R1 | PASS: hits only in the allowlist (`vfx.js` :281-613, `common.js` :24/36, billows `replaces`, `strikeFx.js` :39-40/479/486); no UI text |
| R2 | PASS: no hit in js, css or index.html |
| C1 shape | top 170 (= the light shaft reaching the frame top), baseW 63/60, top/baseW 2.74: passes as measured. **But the column alone (`--fxonly column`) is 99 px at +120 and 102 at +200, against ≥ 130 (GIF 149)** (defect EXPLOSION-2) |
| C2 orange | +0 3645 / +200 3841 PASS; **+1280 21 FAIL** (250-700) |
| C3 | white +360 1346, +480 438, ring, cap SD +720 28.6 and grain PASS; **white +720 59 (≤ 20) and cap SD +360 27.8 (11-19) FAIL**. SPEC 3.1 bars on all layers (`L/cap/S31`): **fail** white +0 2451 (≥ 2500), +40 2750 (3000-4500), +240 3115 (2000-3000), +640 182 (≤ 100); capW +1120/+1200 20/10 (≥ 30); orange +1120/+1200 1422/484 (1500-3500); top +0…+240 is the shaft (170). The rest pass |
| C4 darkFrac | PASS: max 0.005 (+0…+1200) |
| C5 core | PASS: 0.78 at +3700 |
| C6 smoke | PASS: 0.767 at +1760, 1.0 at +2880 |
| C7 hue | **FAIL: smokeRB 33.8 at +2000** (≤ 8; the GIF itself reads 13.1 by this metric) |

M1 (`L/cap/M1`) is byte-identical to EXPLOSION's `live1` (12/12).

### Defects (owner, check, issue, command)

- **EXPLOSION-1** (10.3 B2, 1.3 item 5 "the column starts at render time t0"): in the frame labelled −17 ms (render
  time t0 − 1/60), billows draws the full column and impactCore the full shaft and lit ground. Both are identical to
  frame 0 and cover the falling bomb (S1, S2 and S4; `L/sheets/C2s.png`, `L/sheets/layers_m17.png`). The cause is
  that a negative age is clamped to 0 (`billows.js:663`, `impactCore.js:707`; ABILITY found this first). Command:
  `node tools/harness/capture.mjs --out <d> --prefix col --strike 1 --army 0 --fxonly column --times -40,-17,0`
  (and the same with `--fxonly core`).
- **EXPLOSION-2** (10.10 C1): the column itself is 99 / 102 GIF px tall at +120 / +200 (GIF 124 / 149; gate ≥ 130).
  The composite `top` passes only because the impact's light shaft passes the fire mask up to the frame top. Command:
  `capture.mjs --out <d> --prefix col --strike 1 --army 0 --solo 1 --fxonly column --times -280,0,120,200` then
  `measure.mjs --ours <d> --prefix col --ref 16`.
- **EXPLOSION-3** (10.10 C2, C3): orange +1280 21, white +720 59, cap SD +360 27.8, and the SPEC 3.1 bars above.
  Command: sheet M1 (`--strike 1 --army 0 --solo 1 --times -280,0,120,200,360,480,720,1280,1760,2000,2880,3700`),
  `measure.mjs --ref 16`, then EXPLOSION's `sd2.mjs` for cap SD.
- **EXPLOSION-4** (10.10 C7): `smokeRB` 33.8 at +2000. Same M1 command. The bound needs an orchestrator decision,
  because the GIF itself reads 13.1.
- **INTEGRATION-1** (10.5 P1 stress, 7.4 drop rule): with six abilities on HIGH the VOLUME batch (2048) is full in 216
  frames. Drops: column 124 787 (newest-first, so from the oldest strikes) and **aircraftFx 6 522**, which are the falling
  bombs' sprites. These drops come in 190 frames, 185 of them with a bomb in flight. The hub updates `aircraft` after
  `column`, so a full batch drops the newest strike's bomb first. Possible fixes: give the aircraft layer VOLUME
  headroom in the hub, change the layer order (this changes the GLOW and SPARK draw order, so the captures need
  re-checking), or move the bomb's sprites (AIRCRAFT). Command: `node probe.mjs --fn drops.js --json out.json` in
  `L/probe/`. The three-ability run peaks at 2027 of 2048, with no drop.
- **INTEGRATION-2** (10.5 P1 three abilities frame p95, P3 `__cost` p95): 23.7 and 23.5 ms on HIGH. The idle scene
  with no strike already costs 19.1 ms median and 20.8 ms p95 on this machine's Iris Xe. Before the rework
  `__cost` was 18.7-21.7 ms here. LOW passes every budget. Command: `node tools/harness/perf.mjs --quality HIGH`.
  This needs the orchestrator to decide: re-measure on a faster GPU, or set the budget relative to the idle floor.

### Requests

- **EXPLOSION:** defects EXPLOSION-1…4 above. For EXPLOSION-1, a strike should not draw while `t < t0`. impactCore's
  pre-light from the release event can stay if it is meant to lead. The hub could hold the impact event instead,
  but then the pre-light handover would change, so the layer fix is cleaner.
- **AIRCRAFT (information):** sheet C passes check_meta for strikes 1 and 2 on HIGH and LOW (8.5/4.2 px and
  11.4/5.6 px, peak fighters 1 and 2). In the six-ability stress run your bomb sprites are the ones dropped
  (INTEGRATION-1). I will fix it in the hub unless the orchestrator prefers a change in aircraftFx.
- **Orchestrator:** (a) INTEGRATION-2 (the HIGH frame budget against a 19 ms idle floor on the Iris Xe); (b) the C7
  bound; (c) whether C1 is measured on the column alone (my reading) or on the composite frame; (d) the stale
  Chrome profiles under `tools/harness/shots/*/tmp` (1.4 GB) are still there.

## Phase 1, item 1 (harness part): done 2026-11-30

Scope of this step: the three additive harness changes of ABILITY_SPEC 9.4 INTEGRATION item 1. No live game file was
edited (the md5 of every file under `js/`, `css/` and `index.html` is the same before and after; see Evidence).
Not done in this step: the README/CHANGES drafts and the import-map list of item 1 (left for later; the orchestrator
asked for the harness part only, because ARMY and EXPLOSION wait for it).

### What changed

1. **`tools/harness/capture.mjs`: `--preload <module>`** (8.3). The path is resolved against the project root (then
   the working directory) and must be a file under the root, or the run exits 2 (also when `--preload` has no
   value). After the ready check and before the capture call, the page runs `await import('/<path>')` through
   `Runtime.evaluate` with `awaitPromise`; if the module exports `install`, `await install(window.game)` follows. A
   throw in the import or in `install` prints `--preload ... failed in the page: <error>` and exits 1. The meta gets
   `preload: { module, exports, install, result }` (the JSON-safe return value of `install`) **only when the option
   is given**, so every other meta stays as it was. No existing option or output changed.
2. **`tools/harness/measure.mjs`: `darkFrac`, `core`, `smoke`** (8.6), added to the object `measure()` returns, to
   each printed line (` darkFrac x core y smoke z` appended) and to `<p>_measure.json`. Definitions as 8.6; the code
   mirrors `rev2/dark.mjs` (same luminance sampler, same summation order, 3 decimals). Two edge rules, stated in the
   header: `darkFrac` is null when there is no fire component (as in dark.mjs), and pixels outside the 525 × 329
   frame are skipped (dark.mjs would read NaN or a clamped edge column there; this only matters for an impact within
   20 px of the frame edge, none of the five GIF strikes). Ratio is null if the baseline sum is 0.
3. **`tools/harness/check_meta.mjs` (new)** (8.4): `node tools/harness/check_meta.mjs <meta.json> [--army 1]` prints
   PASS / FAIL / SKIP for eight rules and exits 1 if any fails (2 on a usage or read error). Rules: `impacts`,
   `ages`, `fighters`, `bombs`, `programs`, `errors`, `calls`, `army`. A field a rule needs that is missing is a FAIL,
   never a SKIP. SKIPs: `ages` label-0 part when no frame is labelled 0; `fighters` when `cam` is not `sc2`; `bombs`
   when neither −40 nor −17 is in the sheet; `army` without `--army 1`. It also exports `checkMeta(meta, opts)` and
   the constants. The −40 / −17 px limits (12 / 6) are for 1050 px wide and scale with `meta.size[0]`.

Meta field shapes check_meta reads (I write them in phase 2, item 5; recorded here so nobody guesses):
`strike` 1-based; `aimPx` 0-based array of `[x, y]` px at the capture size; `frames[].bombs` = `[{ index, px }]` with
`index` = the bomb's 0-based lane (`bomb.squad.index`) and `px` = `[x, y]` or null; `frames[].fighters` integer;
`impacts[]` in time order; `army.killsPerImpact` array of 5; `army.survivors` = slot ids (`Unit.slot`, e.g. `'Q5a'`;
objects with a `slot` field are accepted too).

### Evidence (scripts and captures in `C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/integration/`)

- **Byte-identical capture, before vs after the capture.mjs change.** `node tools/harness/capture.mjs --out <dir>
  --prefix sq --squadron 1 --times 0,800` with the unchanged file (`cap/real_before`) and with the final file
  (`cap/real_after2`, `cap/real_afterW` with the MSAA watchdog off through `--eval`, `cap/real_final`): md5 of
  `sq_t0.png` 159bfa90…43f2fb and `sq_t800.png` 66bce9c1…dc49c in every run. In a frozen copy of the project
  (`snap/`, both harness versions side by side): old ×2, old with watchdog off, new, new with watchdog off: the same
  two md5s. Live js tree md5 list identical before and after (`cap/jstree_before.md5`).
- **One outlier, not caused by the harness:** the first after-run (`cap/real_after`) differed (16 k px; a trooper of
  today's infantry stands at about (220, 130) instead of (450, 100)). Its code path is the same as the old one (the
  `--preload` block does not run without the option), the five later real-project runs and all seven snapshot runs
  match. So today's game has a rare run-to-run nondeterminism (1 of 13 identical-command captures), probably async
  init drawing from the seeded `Math.random` in a varying order. See Open problems.
- **`--preload`** (test modules live only in `snap/tools/harness/`, never in the project):
  `--preload tools/harness/preload_test.js --eval "if (!window.__preloadDone) throw ..."` → exit 0, `install` awaited
  before the capture call (it waits 300 ms with `setTimeout` first), `meta.preload.result` =
  `{ sawGame: true, commonExports: 27, commonLoads: 1 }` (the module's `../../js/vfx/common.js` is the game's own
  instance, fetched once), PNGs byte-identical to the baseline. In the live project, `--preload
  F:/Code/Applications/Precision_strike_fable/js/vfx/common.js` → exit 0, "imported (no install export)", PNGs
  identical. `preload_throw.js` → exit 1 with the error. `preload_noinstall.js` → exit 0, side effect seen.
  Missing file → exit 2; a path outside the root → exit 2; `--preload` without a value → exit 2.
- **measure.mjs, old numbers unchanged:** `node meas_check.mjs <dir> rev2/dark.mjs` runs the original measure.mjs
  (`orig/`) and the new one on copies of the survey captures `live`, `all`, `col`, `core`, `tex` (default times) and
  on `live` with the GIF times 0…3720: 71 measured rows (ours + GIF) with every old field identical in the JSON, the
  printed lines identical once the appended darkness part is cut, and `live`, `all`, `col`, `core` identical to the
  survey's stored `rework/cap/*_measure.json`. → `0 problems`.
- **measure.mjs, new numbers = `rev2/dark.mjs`:** 108 values compared (ours on the five survey captures, every frame
  ≥ 0, plus the GIF at 0, 200, 400, 800, 1200, 1600, 1760, 2880, 3720 ms), all equal. GIF: core 0.525 at +3720,
  smoke 0.523 at +1760 and 0.988 at +2880, darkFrac 0.002 / 0.008 / 0.002 / 0.019 / 0.012 at +0 / 200 / 400 / 800 /
  1200 (7.3 quotes 0.53, 0.52, 0.99, 0.002-0.019). Survey `live` at +1280: core 0.535, smoke 0.963.
- **check_meta.mjs:** `node check_meta_test.mjs metas tools/harness/check_meta.mjs` builds a valid phase-2 meta and
  34 variants: the valid meta passes with and without `--army 1`; each mutation fails exactly its own rule (impacts:
  tick 139, 4 impacts, frac 0.9, miss 0.02, `ability.impactTicks` off, missing; ages: label 0 at 0.06 ms, |age − ms|
  8.5, age null; fighters: 3, missing; bombs: −17 at 7 px, −40 at 13 px, lane bomb absent, px null, list missing,
  aimPx missing, wrong lane for strike 2; programs 25 → 26; one page error; calls 86 HIGH, 61 LOW; army: kills
  [3,4,5,3,4], a survivor missing, an extra survivor, army missing); the SKIP and pass cases (no 0 frame, cam
  `follow`, no −40/−17 frame, 2100 px wide, LOW at 60, survivors as objects, army rule without `--army 1`) pass.
  → `36 cases, 0 unexpected`. On today's real meta (`cap/real_after2/sq_meta.json`, old format) it fails `impacts`,
  `ages`, `fighters` as expected, exit 1. No argument → exit 2; a missing file → exit 2.

### Open problems

- Today's game captures are not always byte-identical run to run (1 of 13, above). Anyone proving a byte-identical
  change on today's game (EXPLOSION's napalm proof, 7.4) should repeat a mismatching pair once before concluding.
  The phase-2 harness turns the MSAA watchdog off (8.3), and the infantry and targets go away; D1 (10.7) re-checks
  determinism after landing.
- In the GIF, darkFrac at +720 ms is 0.021 by the same metric (the 7.3 range 0.002-0.019 comes from dark.mjs's frame
  set, which skips +720). It does not move the ≤ 0.10 gate.

## Phase 2, items 2-5 (switch-over): 2026-12-01

Scope: ABILITY_SPEC 9.4 INTEGRATION items 2-5, plus the README and CHANGES text. Not done (landing, item 6): deleting
the obsolete files and the identical wips. Backups of every file I edited (before this phase) are in
`C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/ab/integration/orig_p2/`.
All evidence files are in `.../scratchpad/ab/integration/p2/` (below: `p2/`).

### What I did

- **`js/core/game.js` (rewritten, item 2).** Imports as I-1..I-8 (`import * as strikePlan`, exposed as
  `game.strikePlan`). Settings `{ healthBars: 'always', showArmy: true, combatText: 'overview', maxAbilities: 6 }`.
  - `castStrike(point)` returns the `StrikeAbility`, or null at the cap with the status "6 strikes already inbound".
  - `spawnFighter(lane, squad)`, `releaseBomb(aircraft)` (hub `release` with the exact `impact: { x, z, t0 }`,
    whistle 0.4 s), `_detonate` (1.3: hub impact, `army.impact`, score, `vfx.explosion/strikeDebris(pos, 1)` for the
    fallback, flash only outside the default view, panned `sound.explosion(1, { pan })`, decal with the hub seed or
    `hashInt(n + 1)`).
  - Score 5.3 (multi-kill +5 per kill), stats Score / Strikes / Kills / Enemies, the strike report of 5.4 when the
    ability is dropped (60 ticks after its last impact). Keys C (new status text) and H (bar modes).
  - Tick order I-11: abilities, aircraft, bombs (a landed bomb kept one tick), released bombs join,
    `reticlePool.step()`, `army.step(liveAims)`, decals, `simTime`, `fx.step`.
  - Init per I-8: army in `withRandom(0xa2a1)`, `healthBars = army.bars`, seeded rocks clear of `rockAvoid()` and the
    default view, then `_warmUpShaders` (a throwaway fighter and bomb from the pools; the army meshes forced visible
    for the compile and render; the 36 pooled reticles are compiled by `renderer.compile`).
  - Gone: techniques, angles, napalm, paths, targets, garrison, infantry, `addShake`, `Math.random` scale, pinned
    materials. No `performance.now` left (`_last` starts as null; the first frame starts the clock).
- **`js/vfx/strikeFx.js` (item 3, 7.4 / I-9).** No ballistics import; `release` passes `info.impact` (exact, nothing
  predicted); `impact` builds `{ id, seed, t0, x, y, z, squad }`; `setNapalm` gone; `technique` dropped from events;
  the decal loop of `_legacyVisibility` guarded. Kept (7.4 trap): `NAPALM_METHODS`, the guards and `nap`.
  **New:** `_pinSpriteProgram`: a clone of the sprite material on a hidden mesh joins the scene for the init
  warm-up's compile only, so the sprite program survives `stage.setQuality` (which disposes every scene material).
  Before: a new sprite program at every Q switch (probe: ids 13 -> 32 -> 49, `usedTimes` 1); after: the same program,
  `usedTimes` 2 (perf "sprite program same true").
- **Stubs (item 3):** `stubs/layer0.js` without `setNapalm`; `stubs/timeline0.js` without the squadron copies.
- **Item 4:** `hud.js` (stats, no flight-path or ballistics import), `index.html` (title, stats panel, Sound only,
  hint, start screen 6.3 with the controls list, the I-10 import map before every script: 22 modules at `?v=ab1`,
  `main.js?v=8`, `styles.css?v=7`), `css/styles.css`, `js/main.js` (comment), comment-only edits in `ground.js`
  (`:38, 79, 139, 560`) and `vfx.js` (`:517-518`), the `wip`/`dev` options gone from `atlas-view.html`,
  `sprites-bench.html` and `atlas.mjs` (other values exit 2).
- **Item 5, harness (8.3-8.6):**
  - `capture.mjs`: always casts the ability at the origin, yaw 0; `--strike k` (`--anchor` alias), `--army 1|0|none`
    (`--garrison` alias; 0 by default with `--strike`), `--solo k`; removed options warn and are ignored; the sc2
    camera on T = click − GC; `G` derived from `AIM_OFFSETS`; ages from the planned t0_k; **labels before the click**
    (the harness runs that many ticks first; strike 1: ms ≤ −1517 shows no reticles); stepping to I_5 + 1 after the
    last frame; MSAA watchdog off; stale check for `.wip/.dev/.dbg`; meta: `ability`, `impacts` (tick, x, z, frac, t0,
    miss, squad), `army` (mode, bars, killsPerImpact, kills, hurt, scorePerImpact, alive, survivors, score, stats),
    `aimPx`, `impactPx`, `preRoll`, `memory`, per frame `fighters` and `bombs [{ index, px, landed, visible }]`.
  - `perf.mjs`: BUDGET of 8.5; runs 0 (default view with / without the army), one, two, three, six (with a seventh
    cast that must be refused); per run impacts, peak calls, frame ms synced to the GPU, fx ms, dropped sprites,
    programs and GPU memory; army step + draw (median of the runs' first-300-frame totals); a thrown `__cost` fails;
    7 s of unmeasured frames between runs, with a GPU sync after them (without it the first timed frame waited for
    420 queued frames: 1.2-2.2 s "frames"); the idle frame cost is printed as the floor.
  - `bench_page.js`: `__cost` with two abilities (0, 0) and (120, 0) 800 ms apart, throws if a cast is refused;
    `__pacing` follows fighter 1 from its spawn. `bench_view.js`: `__view(k)` steps until fighter k exists, `__chase`
    uses `lane.dir`, `__watchGround` looks at its aim.
  - `measure.mjs`: `meta.army` (old metas: `meta.garrison`); `--base <ms>` picks the baseline frame; the
    reticle-baseline bias is documented in the header; **new `smokeRB`** (EXPLOSION's request (a), defined below).
- **README.md** rewritten for the ability (controls, the ability, the army, tests and harness, layout,
  cache-busting); **CHANGES.md** has a new top entry for the rework. Item 7 (landing) re-checks both after the
  deletions.

`smokeRB` (10.10 C7, measured on the composite): in the smoke box of `smoke` (x ± 20, y −110…−60 GIF px from the
impact), the mean R − B of the darkest quarter of the box's pixels by L. It reproduces EXPLOSION's `rb.mjs`: GIF
+2000 = 13.1 (rb.mjs: 13), ours +2000 = 34.3 (EXPLOSION's 33).

### Evidence

- **The integrated game runs.** `node tools/harness/capture.mjs --out p2/live1 --prefix hi --times
  -1600,-280,-40,-17,0,200,800,2000 --army 1` → exit 0, impacts [90,138,181,212,280], max miss 0, programs 23 → 23,
  memory 27 geometries / 17 textures before and after, fx [core,column,ground,aircraft,camera], kills [3,4,6,3,4],
  survivors [H1,H2,R3,Q5a,Q5b,Q5c], score 440, stats { strikes 1, kills 20, enemies 6 }, errors [] and warnings [].
- **check_meta** (`node tools/harness/check_meta.mjs <meta> [--army 1]`), all "all rules pass", exit 0:
  - HIGH `live1 --army 1`: bombs 8.5 / 4.2 px, fighters peak 2, calls peak 48;
  - LOW `live_low --army 1`: calls 32 ≤ 60;
  - `--legacy 1` `live_legacy --army 1`: programs 21 → 21, calls 57;
  - `--strike 3 --solo 3` `live_s3`: bombs 8.6 / 4.3 px, fighters peak 1 (the other lanes hidden);
  - `--army none --cam follow --strike 2` `live_none`: kills 0, alive 0;
  - sheet C for AIRCRAFT (`--strike 1|2 --army 0 --times -800,…,400`, `p2/sheetC`): S1 8.5 / 4.2 px, fighters 1;
    S2 11.4 / 5.6 px, fighters 2.
- **D1:** two parallel captures with the same command (`p2/d1a`, `p2/d1b`, 8 frames each) → 8/8 PNGs
  byte-identical; also byte-identical to `live1` (taken before the later strikeFx pin and game.js clock/decal edits,
  so those edits change no pixel).
- **E3:** `performance.getEntriesByType('resource')` in the page (`p2/e3`): each of the 20 mapped modules that load (the two
  stubs are not loaded) is fetched once with `?v=ab1`; `main.js?v=8`, `styles.css?v=7`; unchanged modules (audio, post, scene,
  sky-light, common, sprites) once without a query; no path fetched twice.
- **UI** (`p2/ui`, key events dispatched in the page): H → "Health bars: damaged units", "off", "all units"; C →
  "View: overview (C: back to the default view)", "View: default"; a left-click on the canvas centre casts (Strikes 1,
  Enemies 26); 6 more casts → 6 abilities and "6 strikes already inbound".
- **Bench helpers** (`p2/bench`): `__pacing(60, 0)` mean step 3 u, cv 0, no frozen frame; `__pacing(144, 2)` cv
  0.081, no frozen frame; `__view(2)` → lane 2, spawn 90, release 114, impact 138; `__chase` frames fighter 2.
- **perf.mjs HIGH** (`p2/perf_high2.json`, machine shared with other roles' headless browsers):
  - default view 32 calls, 21 without the army: **army 11**; idle frame 15.8 ms median, 21.5 p95;
  - one ability 50 calls, fx with 5 live p95 0.6 ms, dropped 0; two 61 calls, dropped 0; three 70 calls;
    six 86 calls, 30/30 impacts, seventh cast refused, dropped 132110 in 216 frames (ticks 277-492);
  - every run: impacts at the planned ticks, programs 23 → 23, GPU memory unchanged (P5);
  - army step + draw 0.041 ms (runs 0.065, 0.041, 0.034); `end()` for 3000 sprites 0.09 ms; heap 12 B/frame;
    sprite program same across Q and G; `__cost` compiles 0, peak 61 calls;
  - **fails (frame time only):** three abilities frame p95 26.4 ms and `__cost` p95 29.2 ms (> 16.7). See Open
    problems.
- **perf.mjs LOW** (`p2/perf_low.json`): **all budgets pass**: army 6 calls, one ability 33 calls, two 41 (dropped 0),
  three 46 (p95 13.8 ms), six 55 (dropped 0, p95 15.7 ms), `__cost` median 9.8 / p95 15.1 ms, compiles 0.
- **Node:** `node tools/test_ability.mjs` → PASS (determinism included), exit 0; `node tools/test_army.mjs` → "all
  army checks passed", exit 0. `node --check` on every file I edited → ok.
- **Greps:**
  - I-12: `grep -nE "Math\.random|Date\.now|performance\.now"` on game.js finds only `withRandom` and comments; none
    in the ability, army or effects files.
  - Imports with a query string: none.
  - R1 hits outside the allowlist: none. game.js's two comment hits were rewritten.
  - R2 on js, css and index.html: none. README and the new CHANGES entry are clean too.
  - The `ground.js` and `vfx.js` diffs against the backups are comment lines only.
  - Importers of `flightPaths`, `ballistics`, `squadron.js` and `target.js` in js, tools and index.html: none,
    outside those files and `tools/harness/shots`. So the item-6 precondition holds.
- **atlas.mjs:**
  - `--tex live --what stats,ramps` → exit 0. `ramps.png` was looked at: 8 ramps.
  - `--tex stub --sprites stub` → exit 0.
  - `--tex wip` → exit 2.
- **measure.mjs:**
  - On `p2/m1` (S1, `--times -1600,…,3700`), the default baseline is the pre-click frame t-1600.
  - Every old field is identical to the pre-edit measure.mjs on a copy of the same frames: 12 rows, 0 diffs.
- **PNGs I looked at:**
  - every frame of `live1`, plus contact sheets of LOW and legacy, solo / none / D1, the probes, and sheet C S1 and
    S2;
  - −1600 shows the 26 units with no reticles;
  - −17 shows impactCore's pre-light and shafts over a standing army;
  - from 0 to 800 the white and orange column, with the units vanishing, falling and scorched;
  - +3700 shows pale ash, wrecks and the column 5 plume;
  - the fallback (legacy) draws the old explosion and the glassy blue fighter;
  - sheet C shows the fighter entering bottom-left, the bomb on the ring, and the warp-out at the top.

### Open problems

- **HIGH frame-time budgets cannot be judged on this machine now.** The idle scene alone (no strike) costs 15.8-18.4
  ms median and 21.5-23.3 ms p95 on HIGH at 1050 × 658, across three runs. Other roles' headless browsers were
  running at the same time (ARMY counted 31 chrome processes). Earlier records show the same machine at `__cost`
  median 18.7-21.7 ms before the rework, legacy included (`docs/sc2/sprites.md:163-167`). LOW passes everything,
  and draw calls, compiles, memory and the army pass on both. The 16.7 ms gates (`threeAbilitiesFrameP95`,
  `frameP95`) should be re-run at landing on an otherwise idle machine. The first stress run also had one 1.0 s
  frame (tick not recorded then), which did not come back in the next two runs.
- **Stress run (6 abilities, HIGH): 132k sprites dropped in 216 frames.** 7.4 requires drops from the oldest
  strikes only, but `sprites.stats()` reports totals only, so the harness cannot attribute them. Two and three
  abilities drop 0; LOW drops 0 at six.
- **E2:** `STALE LIVE: js/entities/squadron.js`. `squadron.wip.js` is newer and differs, and both are deleted at
  landing (item 6). `meta.workFiles` still lists `game/ground/post/scene.wip.js` and `sprites.wip.js` (item 6).
- **The import map:** `strikeFx.js` changed again (the sprite pin) after `?v=ab1` was listed. Nothing has shipped
  since ab1, so no bump is needed now. After landing, any change bumps its entry.
- **GPU memory after a quality switch:** in the HIGH perf run, `memoryEnd` is 28 geometries against 27 at the start;
  in the LOW run it is unchanged. It is the HIGH → LOW → HIGH switch (a geometry first drawn on the other quality),
  not a strike. Every strike run is unchanged (P5).
- **Disk:** `tools/harness/shots` holds 1.4 GB, including old Chrome profiles under `shots/column/tmp` and
  `shots/core_r2/tmp` from earlier rounds. These are unowned outputs, so I left them.

### Phase 2 requests

- **AIRCRAFT:** the switch-over has landed, and your item-2 check passes (sheet C above, both strikes). `aircraftFx.js`
  and `cameraFx.js` are in the import map. `release` events carry `impact: { x, z, t0 }` with t0 = S + I_k/60, and no
  event carries `technique`. README now says cameraFx sets the default view and never shakes (your request (d)).
- **EXPLOSION:** the integrated game loads, so your M1 poll (`--solo`, `castStrike`) can run. The hub no longer calls
  `setNapalm`, and the stub's is gone. For a reticle-free baseline, add a pre-click label to the capture (strike 1:
  e.g. `-1600`). measure.mjs takes it as the earliest negative frame, or by `--base -1600`. `smokeRB` is your C7
  metric (definition above). The C7 bound "≤ 8" was written for the smoke's own colour; on the composite the GIF
  itself reads 13.1 at +2000, so the bound needs the orchestrator (below).
- **ABILITY:** nothing needed. game.js uses I-3..I-7 as landed: `Aircraft(game, lane, null)` and `Bomb(game,
  aircraft)` at warm-up, `bomb.landed`, `bomb.squad`, `bomb.target`, `ReticlePool(game, 36)`, `GroundDecals.add(x, z,
  seed)`, and `decals.items[].mesh/u.uBurn` for `ground.update`.
- **ARMY:** nothing needed; `army_preload.js` is gone (your item 4), and perf confirms 11 / 6 calls and 0.04-0.07 ms.
- **Orchestrator:**
  - (a) Re-run the HIGH 16.7 ms frame gates at landing on an idle machine.
  - (b) Decide the 10.10 C7 bound for `smokeRB`, or keep C7 on the sprite colour.
  - (c) Decide whether "drops only from the oldest strikes" needs a per-strike drop counter in `sprites.js`, which is
    unowned.
  - (d) The stale Chrome profiles under `tools/harness/shots/*/tmp` can be deleted.

## Requests (phase 1)

- **ARMY** (`tools/harness/army_preload.js`): run it as `capture.mjs --squadron 1 --preload
  tools/harness/army_preload.js ...` (path relative to the project root). Export `install(game)` (may be async;
  its JSON-safe return value lands in `meta.preload.result`, handy for counts). Import game modules by relative paths
  with no query string (`../../js/entities/army.js`), so they are the game's own instances. `install` runs after the
  game is ready and before the strike, with the harness's seeded `Math.random`; build the army inside `withRandom`
  as 8.2 / I-8 say. For phase 2: `Unit.slot` should be the 4.3 ids (`'H1'`, `'Q5a'`, ...), because check_meta compares
  `army.survivors` against {H1, H2, R3, Q5a, Q5b, Q5c}.
- **EXPLOSION**: `measure.mjs` now prints and writes `darkFrac`, `core`, `smoke` for every row (7.3 dark rows). The
  frames at +1760, +2880 and +3700 must be in the capture (sheet M1's times have them) and a negative frame is still
  needed for the baseline.
