# CORE: impact layer notes (`js/vfx/impactCore.js`, layer `core`)

Owner: CORE. Authority: `SPEC.md` 1.2–1.6, 3.2–3.6 > `integration.md` > `architecture.md`.
Work file: `js/vfx/impactCore.wip.js` (published to `impactCore.js` after green runs; the two are
byte-identical after every publish, so the harness's STALE LIVE check stays quiet).

## Status log
- v1 (03:00): all pieces drawn; first look on grass with the stub column.
- v2: column-envelope occlusion for SPARK-batch particles; needles clipped to where they leave the
  envelope; GROUND discs switched to the engine's no-cell soft disc; halo billboard on the flanks.
- v3–v5: calibrated on GROUND's desert wip (`--swap js/core/ground.js=js/core/ground.wip.js`) against
  S1 and S4; wider spokes (local override), stronger pre-light (local override), shaft bodies.
- **Correction:** the line here said v5 was published after green runs. v5 (03:41) was live, but the v6
  work (`impactCore.wip.js`, 06:56) and the round-2 work (`impactCore.dev.js`, 17:18) never were. The
  live file stayed v5 until 21:42.
- **r3 (refine round 2 fixes), published 21:42** to `impactCore.js` and `impactCore.wip.js`. It is the
  round-2 dev version plus the r3 changes below. `impactCore.dev.js` was removed (it was identical).
  Backups of the replaced files: `scratchpad/build/core/r3/impactCore.live_v5_before_r3.bak.js` and
  `impactCore.wip_v6_before_r3.bak.js`.
- **r5 (refine round 3 fixes), published 11-20 15:17** to `impactCore.js` and `impactCore.wip.js` (byte-identical).
  It was developed in `impactCore.dev.js`, which was removed after the publish (it was identical). Backup of the
  replaced r3 file: `tools/harness/shots/core_r5/impactCore.live_r3_before_r5.bak.js`.
- **r6 (refine round 4 fixes), published 11-20 16:24** to `impactCore.js` and `impactCore.wip.js` (byte-identical).
  Developed in `impactCore.dev.js` (removed after the publish; it was identical). Backup of the replaced r5 file:
  `tools/harness/shots/core_r6/impactCore.live_r5_before_r6.bak.js`.

## r3: what changed (refine round 2 judges' list)

Evidence folder: `F:/Code/Applications/Precision_strike_fable/tools/harness/shots/core_r2/r3/`. The C: drive
was full (32 MB free, other roles' captures), so a live capture timed out with "game did not initialise in
60 s". The captures therefore live on F:, and `run.sh` there sets TEMP/TMP to F:. `live_*` = v5 before
(21:13, same tree), `dev0_*` = the round-2 dev before the r3 changes, `L_*` = the published r3 file, no swap.
Metrics script: `m2.mjs`. It measures lower-half ring dRGB against the -280 frame, in GIF px at GIF resolution, and runs the same code on the GIF.

| Judge item | Status | What changed |
|---|---|---|
| live is v5 / v6 never published (high) | fixed | Published r3 (above). All green, no page errors (table below). |
| ground light too narrow (high) | fixed | A ring of 6 soft GROUND discs (rc 29, r 27, flat to ~36 u, gone by ~53 u) instead of one 44 u disc. Point light dist 50 u. See the ring table. |
| crown of black thorns (high) | mostly fixed | Bars are the SPARK capsule turned round: a blunt wide end outward and the narrow foot hidden under the ball. Most are 4–7 u stubs and a few reach 11–13 u (`lenPow` 2.5). Bars are culled behind the column (`nd < -0.25`), faded at the sides, and capped at 11 (LOW 6), nearest the camera first. Colour (0.20, 0.11, 0.06), and the local alpha track starts at 1 (TL 0.75). Angles are still `C.spokes(seed)`. Still somewhat regularly spaced. |
| four live faults (high) | fixed | Corner luminance change is 0.0 at every time. There is no billboard flash: the pre-dot and halo have `pull`/`soft`, and there is no flat cut in `sq` S2 at +0/+17/+33, close, toss or LOW. There is no cream ring at 200–360 (`sheet_L_lvl_vs_f16.png`). |
| shafts broad/peach/long (medium) | fixed (r2 dev, verified) | Widths at row 120 are 1.5–2.5 GIF px, with one 5–6.5 px pair. Peak is (244–248, 201–210, 154–167). At +200 they are half of +120, and they are gone by +280. |
| needle fan at +480 (medium) | fixed (r2 dev, verified) | n 16, w 0.35–0.55 u, len 4–8 u, life 300–500 ms, 65 % toward camera-right/near. At most 2 faint needles are alive at +480. |
| no radial ground spray (medium) | partly | 5 narrow orange-red RAY streaks (w 1–2 u) at 0–240 ms on the near rim, alpha-over at cover 0.4. They are not 24 additive streaks: the GROUND budget is 24 per strike. None on LOW. |
| opaque orange sticker (medium) | partly | The disc is cover 0.7 at rgb (0.93, 0.54, 0.06), not 0.8. Close cam 200–250 harness-px ring (`ringc.mjs L_close`): dRGB +51/+6/−28 at +0, +51/+14/−23 at +80 and +38/+16/−17 at +480. The judged target is about +50/+22/−10, so G is still low and B too low. Cover 0.76 matched S4's saturation better but dropped close-cam dG to +1..+8, so it was not used. |
| rock trails = fireworks (low) | fixed (r2 dev, verified) | 5 trailed chips spread from the far side (≥ 50° apart, ≤ 2 per side), trail life 120–220 ms, dot size 0.6→0.1. |
| flash hard cut at the ground (low) | fixed | See "four live faults". |
| debris = insects (low; fix text truncated) | partly | Sizes are 0.5–3.2 u (`sizePow` 2.5). Chips under 0.8 u crumble to dust by +900 ms, so about 10 chunks of mixed size stay up in the side cam at +800..+1200 (was about 25 identical specks; `sd3_*` vs `sd2_*`). The stone is a lighter, sun-lit brown. |

GROUND sprites per strike: the r2 dev peaked at 29 (16 spray wedges, 8 discs, and the pre-light band
drawn twice in the impact frame), against the SPEC 2.9 budget of 24. r3 peaks at 23 on HIGH (`L_core`:
GROUND 23, GLOW 19, SPARK 136) and 11 on LOW. The pre-light band is no longer drawn once `impact()` takes
the prediction over.

### Ring dRGB, lower half, vs the bare ground (GIF px from the impact)

| | 45–60 | 60–80 | 80–100 | 100–125 | 130–150 |
|---|---|---|---|---|---|
| GIF S1 f16 | +52/+21/−21 | +49/+22/−7 | +23/+10/0 | +4/+2/0 | +2/+2/+1 |
| v5 live, S1 +0 (`live`) | +59/+14/−17 | +28/+8/−6 | +7/+1/−1 | +3/+3/+2 | 0 |
| r3, S1 +0 (`L_lvl`) | +58/+14/−22 | +43/+13/−18 | +19/+4/−9 | +3/+3/+2 | 0 |
| GIF S4 f67 | +25/−1/−31 | +48/+24/+1 | +31/+16/+4 | +3/+1/−2 | 0 |
| r3, S4 +0 (`L_a4`) | +53/+4/−28 | +49/+15/−20 | +29/+7/−14 | +8/+3/−1 | +1 |

- Judge targets: 60–80 ΔR ≥ +35 is met (43 / 49). 80–100 ΔR +20…+30 gives 19 at S1 and 29 at S4. 100–125 ≤ +8 is met. ≥130 ≤ +3 is met.
- The 45–60 lit median is (218, 153, 100) at S1 against the GIF's (221, 153, 85), and (221, 148, 96) at S4 against (217, 136, 68). B stays about 15–30 high because our bare desert is bluer than the GIF's ground.

### Dark bars on the near arc (dark runs on the arc, then the darkest luminance)

| | S4 arc r 50, +0 / +200 / +360 | S1 arc r 38, +0 / +200 / +360 |
|---|---|---|
| GIF | 5 (34) / 7 (17) / 8 (24) | 5 (75) / 6 (48) / 9 (32) |
| r2 dev before | 2 (89) / 3 (95) / 6 (84) | 1 (98) / 1 (109) / 5 (84) |
| r3 | 6 (60) / 8 (56) / 8 (45) | 4 (75) / 4 (67) / 3 (67) |

Sheets:
- `z_s1_gif_v5_r3.png`: GIF, then v5, then r3, at S1 +0/+80/+200/+360.
- `z_s4_gif_r3.png`: S4.
- `sheet_L_lvl_vs_f16.png` and `sheet_L_a4_vs_f67.png`: compare.ps1.
- `m_live_misc.png`: LOW, toss, close, side +1200, squadron +800.

### Green runs (published file, no swap)

| run | exit | page errors | `fx.errors` / dead | programs | draw calls | sprite peak [G, V, Gl, S] |
|---|---|---|---|---|---|---|
| `L_lvl` (all layers) | 0 | none | [] / [] | 25 → 25 | 49..58 | [23, 217, 49, 138] |
| `L_core` (`--fxonly core`) | 0 | none | [] / [] | 24 → 24 | 53..57 | [23, 1, 19, 136] |
| `L_low` (`--quality LOW`) | 0 | none | [] / [] | 42 → 42 | 19..23 | [11, 97, 40, 32] |
| `L_sq` (`--squadron 1`) | 0 | none | [] / [] | 25 → 25 | 55..68 | [59, 800, 104, 320] |
| `L_toss`, `L_a4`, `L_close`, `L_side` | 0 | none | [] / [] | 25 → 25 | 51..65 | GROUND ≤ 23 |

- The only warning in every run is the known D3D `X3577` program-info-log line.
- With COLUMN's `billows.wip.js` and `timeline.wip.js` swapped in (`G_colwip`), the run also exited 0 with no errors.
- `node tools/test_accuracy.mjs` and `node tools/test_smoothness.mjs` both PASS.

### Local overrides of timeline.js values (COLUMN owns timeline.js)
- `TL_OVERRIDE_SPOKES_A`: `SPOKE.track` = [[0, 1], [1000, 0.85], [1500, 0.75], [3000, 0]] (TL.SPOKES.a starts at 0.75).
- `TL_OVERRIDE_LIGHT`: dist 50 u (TL 45), y 0, peak × 0.22 (the discs carry the band).
- `TL_OVERRIDE_RAYS_A`: [[0, 1], [120, 1], [160, 0.75], [240, 0.3], [300, 0]].
- `TL_OVERRIDE_PRELIGHT`: [[-40, 0], [-30, 0.8], [0, 1]].

## r5: what changed (refine round 3 judges' list)

Evidence folder: `F:/Code/Applications/Precision_strike_fable/tools/harness/shots/core_r5/`. The C: drive was full
again at the start (about 230 MB free, captures failed with ENOSPC), so the captures are on F: and `run.sh` there
sets TEMP/TMP to F:. "Before" = the judged round-3 captures of the r3 file
(`C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/build/round3/`, `lvl4_*`, `lvl_*`).
"After" = `P4_*` (S4, `--anchor 4`) and `P1_*` (S1) of the published file with no swap; `e4_*`, `e1_*` and `v_*` are
the same code served from the dev copy. Metric scripts in that folder: `m2.mjs` (lit / ring dRGB / spoke runs, the
same code on the GIF), `samp.mjs` (lower-half ring medians, W% = white px, D% = px with lum < 90), `chips.mjs`
(airborne chip blobs in the side cam). Sheets: `sheet_final_a4_vs_f67.png`, `sheet_final_a1_vs_f16.png`
(compare.ps1), `z_e4.png` (GIF / r5 / r3 at S4, 0–800 ms), `m_sd.png` (side), `m_v_low.png`, `m_v_toss.png`,
`m_v_close.png`, `m_v_sq.png`.

| # | Judge item | Status | What changed |
|---|---|---|---|
| 1 | spokes: soft irregular dark wedges | mostly fixed | Each spoke is the engine's no-cell soft disc stretched along the spoke (erode 0.45): soft edges, rounded root under the ball, soft point, alpha falling to 0.12 at the tip. FIRESTREAK read as thorns and SPARK as tadpoles, so neither was used. Root at 0.85 × the ball's edge radius. Root width 1.5–3 u × 0.6–1.6 (short ones fatter, pairs × 0.75). Angles: `C.spokes` + CORE jitter to 40 % of the mean step, 20 % merged pairs 4–7° apart, plus short minor spokes in wide gaps. 2 fat blobs at the rim (LOW 1). 60 % born at 0 ms, the rest fade in over 40–240 ms; at most 14 (LOW 6), nearest the camera first. Deviations: length past the edge is lerp(4, 11, h^1.3) × 1.8 by +400 ms instead of lerp(7, 17) × 1.5 (the longer start covered the lit skirt at 0 ms); the tips reach about the same 30–44 u from the centre. Colour (0.12, 0.07, 0.035), not (0.19, 0.12, 0.07): the column's bloom adds about +30..+40 per channel near the ball (core-only (51, 32, 18) became (93, 66, 47) in the full composite with the judged colour). In the close cam they still read as crisp dark leaves. |
| 2 | salmon flying chips | fixed | Chips are dark stone (0.36, 0.28, 0.21), shade 0.3, from the first frame. The hot tint lasts 60 ms (r3: 833 ms at glowK 2). Size 0.4–1.5 u (r3 0.5–3.2). The cinders lie on the ground only, r 16–30 u (`EMBER`, inside the collar); nothing glows in the air. Side cam `m_sd.png` +120..+800: no orange confetti. |
| 3 | no soot collar | fixed | New `COLLAR`: one GROUND SMOKE puff under the column, colour (0.27, 0.20, 0.14), cover 1. Its edge follows the ball's near edge, then the late footprint, plus 1.5 → 5 → 8 u. Alpha 0 at +200, 0.45 at +280, 0.8 at +400, 0.92 from +640 to +1200, 0 at +2000. See the collar table. |
| 4 | glowing chips and trails | fixed | blurA 0.2, size max 1.5 u, trails 3 (60 ms apart, 300 ms). The glow lasts 60 ms rather than glowK 0.5 for 250 ms, because item 2 asks for at most a 60 ms tint. Trail dots: life 80–140 ms (r3 120–220), size 0.3 → 0.05 u (r3 0.6 → 0.1), × 0.8. |
| 5 | sparks and chips | mostly fixed | Sparks: n 12 (r3 40), w 0.3–0.45 u (well under 2 GIF px), colour (1.0, 0.92, 0.78), life 70–150 ms (r3 500–2500), no hop. Chips are not emissive after 60 ms. In the side cam their darkest pixel is lum 57–58, (70, 54, 41), at +280..+1200 (`chips.mjs`), just under the 60–80 target. Nothing bright flies above the column; the vertical light shafts (in the GIF, gone by +280) are the only bright thing there. |
| 6 | ground skirt not saturated | mostly fixed | `GLOW_DISC` rgb (0.9, 0.48, 0.06) at cover 1, alpha 0.5 (r3: (0.93, 0.54, 0.06), cover 0.7, alpha 0.325). Radius and decay unchanged. The 45–60 px lit median is (215, 141, 80) at S4 +0 and (209, 141, 79) at S1 +0. R and G are on target; B is at the top of 65 ± 15 (84 at S4 +80), because our bare desert is bluer than the GIF's. |
| 7 | trail dots and chips in front of the white column | fixed | `occl(..., full)` extends the eye ray past the particle: trail dots (until +800 ms, envelope × 1.15), sparks, and chips (until +600 ms, × 1.1) are hidden in front of the column as well as behind it. Trail dots 0.3 → 0.05 u, HDR (1.3, 1.1, 0.8), life 80–140 ms. |
| 8 | needles | fixed | n 10 (LOW 5), len 5–12 u, w 0.2–0.3 u, colour (1.2, 1.05, 0.8), radial from the rim (0.97 × the envelope), spawned +160..+300, life cut so all are dead by +500 (r3: 16 needles, 0.35–0.55 u wide, life 300–500 ms). |
| 9 | (text truncated after "se...") | not addressed | The item's text was cut off in the task, so it could not be worked on. |

### Soot collar, S4 45–60 GIF px ring, lower half (median RGB, D% = px with lum < 90)

| ms | GIF (f74/f76/f79/f83) | r3 before (`lvl4`) | r5 (`P4`) |
|---|---|---|---|
| +280 | (170, 102, 65) D36 % | (207, 157, 100) D7 % | (171, 119, 67) D27 % |
| +360 | (136, 85, 51) D46 % | (206, 155, 99) D5 % | (116, 82, 50) D51 % |
| +480 | (102, 68, 51) D58 % | (198, 152, 102) D4 % | (95, 69, 45) D65 % |
| +640 | (85, 68, 51) D70 % | (185, 145, 104) D5 % | (80, 60, 41) D72 % |

The judged target at +360–480 was a median of about (100–125, 70–90, 50–65) with D ≥ 40 %. r5 meets it at +360 and is 5 low in R and B at +480.

### Lit skirt, 45–60 GIF px ring, lower half without spoke px (`m2.mjs` lit)

| | S4 +0 | S4 +200 | S1 +0 | S1 +80 | S1 +200 |
|---|---|---|---|---|---|
| GIF | (217, 136, 68) | (204, 136, 68) | (221, 153, 85) | (220, 153, 85) | (219, 153, 85) |
| r3 | (221, 148, 96) | – | (218, 153, 100) | – | – |
| r5 | (215, 141, 80) | (205, 142, 79) | (209, 141, 79) | (210, 144, 82) | (204, 140, 78) |

### Spokes: dark runs on the lower arc, then the darkest luminance

| | S4 arc r 50, +0 / +200 / +280 / +360 | S1 arc r 38, +0 / +200 / +280 |
|---|---|---|
| GIF | 5 (34) / 7 (17) / 5 (17) / 8 (24) | 5 (75) / 6 (48) / 8 (39) |
| r3 | 6 (60) / 8 (56) / – / 8 (45) | 4 (75) / 4 (67) / – |
| r5 | 7 (70) / 9 (55) / 11 (40) / 8 (34) | 7 (62) / 5 (52) / 8 (40) |

- The judged target was darkest lum 35–60 at r 38 by +240; S1 gives 52 at +200 and 40 at +280.
- The target count was 5–6 at 0 and 9–12 by +240; S4 gives 7 at 0, 9 at +200 and 11 at +280.
- The GIF's S4 spokes are darker (17–34) partly because its ground there is already under the soot mass.

### Green runs

| run | exit | page errors | `fx.errors` / dead | programs | draw calls | core peak [G, V, Gl, S] |
|---|---|---|---|---|---|---|
| `P4`, `P1` (published, no swap, all layers) | 0 | none | [] / [] | 25 → 25 | 52..57 | [24, 0, 19, 87] / [24, 0, 19, 84] |
| `v_core` (`--fxonly core`) | 0 | none | [] / [] | 24 → 24 | 53..57 | [24, 0, 19, 87] |
| `v_low` (`--quality LOW`) | 0 | none | [] / [] | 42 → 42 | 19..23 | [12, 0, 7, 16] |
| `v_lowc` (LOW, core only) | 0 | none | [] / [] | 41 → 41 | 20..23 | [12, 0, 7, 16] |
| `v_toss` (`--technique toss`) | 0 | none | [] / [] | 25 → 25 | 52..55 | [24, 0, 19, 85] |
| `v_close` (`--cam close`) | 0 | none | [] / [] | 25 → 25 | 51..57 | [24, 0, 19, 80] |
| `v_sq` (`--squadron 1`) | 0 | none | [] / [] | 25 → 25 | 64..68 | [44, 0, 19, 84] (two strikes overlap) |
| `sd` (`--cam side`) | 0 | none | [] / [] | 25 → 25 | 58..65 | [24, 0, 19, 80] |

- Per strike the core layer stays inside SPEC 2.9: GROUND 24 (budget 24), GLOW 19, SPARK ≤ 87; LOW 12 / 7 / 16.
- `meta.fx.layers.core` now reports `batch` (this frame) and `peak` (since load) per batch.
- The only warning is the known D3D `X3577` line. No GPU resource or shader is created after init.
- No `Math.random` or wall clock in anything drawn; every new value is hashed from `ev.seed`.
- `node tools/test_accuracy.mjs` and `node tools/test_smoothness.mjs` both PASS.
- The captures print STALE LIVE for COLUMN's `billows.js` and `timeline.js` (their wips are newer); this is not CORE's file.

### What is still different from the GIF
- The GIF's large black soot mass at the base from +200 (S4 f72–f79) is still missing; it is COLUMN / GROUND's piece. The collar now gives the dark ring right at the base.
- In the close cam the spokes are crisp dark leaves, regular enough to read as a ring of petals.
- Small dark chips stay in the air from +200 to about +1200 in the side cam; the GIF's are fewer.

## r6: what changed (refine round 4 judges' list)

Evidence: `C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/build/core/r6/` (`$R`, all
frames and logs). The sheets, crops and scripts are also copied to `F:/Code/Applications/Precision_strike_fable/tools/harness/shots/core_r6/`.
Metrics: `m6.mjs` (GIF resolution, ours averaged 2x2, the same code on the GIF). It gives the lower-half ellipse ring
medians (y / 0.86), the mean dRGB against the -280 frame, D% (lum < 90), W% (white), RO (px with R > 170 and G < 120
within 60 px of the impact, and their mean dy below the centre) and dark runs on the lower arc at r 38 and r 50.
`fit2.mjs` fits the glow-disc ring; `edges.mjs` gives the ball's visible ground edges (near 18.1 u, side 19.6 u).

Runs. The before/after pairs were captured at the same time from the same tree.
- `b1` / `b4`: r5 live. `a1`, `a2`, `a4`, `c1`/`c2` (core only), `s2`/`sd` (side), `cl` (close), `lo`, `sq`, `ts`: the r6 code
  served from the dev copy. `a2` uses the final parameters.
- `L*`: the published file, no swap.
- `N1`/`O1` and `NC`/`OC` (`--fxonly core,ground`): after/before in the same tree, captured after INTEGRATION's garrison landed (16:22, see Requests).
- The garrison puts ~20 red-and-black infantry inside 25 u of the aim point. From then on every ring and RO number includes
  unit pixels, so the ground-light and RO numbers below come from `b1`/`a2`, which were captured before the garrison.

| # | Judge item | Status | What changed / evidence |
|---|---|---|---|
| 1 | COLLAR too dark and wide (high) | fixed (CORE's part) | Alpha track [[280, 0], [400, 0.3], [640, 0.45], [1000, 0.45], [1600, 0]] (r5: 0.92 peak, to +2000). Colour (0.33, 0.27, 0.22). Edge = ball edge + 1.5 -> 3 u (r5: 8 u). Core only at S1 +640 (`c2`): lower 45-62 px ring D1 %, L131; 30-45 px L98 (r5 core+ground: 20-40 px (47-49, 32-34, 21-23), 100 % dark). Same tree, core+ground (`OC` -> `NC`, units in both): 45-62 px at +640 D83 % -> D10 %, L67 -> L109; at +800 D90 % -> D33 %. Full composite (`b1` -> `a2`), 45-62 px: +360 D44 % -> D8 %, +480 D63 % -> D19 %, +640 D79 % -> D38 %, L59 -> L97; +1200 L51 -> L94 (GIF f25/f28/f32: D7/12/30 %). The ≤ 20 % target at +640 is not met in the composite. The rest is COLUMN's `SMOKE_RING`: core+column without ground (`k1`) gives D39 %, ground only (`g1`) D0 %, core only D1-3 %. See Requests. |
| 2 | spokes: ~14 glossy lens blades, side blades (high) | fixed | Only within 55° of the camera-down direction (none at the sides or behind). Angles: C.spokes(seed) inside that window (they line up with GROUND's decal spikes), plus hashed fill-ins in the widest gaps, 11–12 in all (LOW 6). Shape: the SPARK capsule turned round, wide end under the ball, narrow end (0.45 of the root width) as a blunt soft tip; root 2.6–3.8 u nominal (visible ~1.7–3 u). Length past the edge lerp(3, 6.5) x 0.55–1.45, x 0.65 toward the window edge, x 1.4 by +400, soft-capped so no tip passes 27 u. Colour (0.17, 0.11, 0.07). Fat rim blobs removed. S1 dark runs at arc r 50, `b1` -> `a2`: +200 6 (min lum 52) -> 1 (107); +360 8 (31) -> 1 (79). GIF: 3 (84) and 2 (32). Arc r 38 at +200: 7 (44) -> 4 (75); GIF 6 (48). Close cam: `ccl.png` vs `ccl_before.png`. |
| 3 | comb of identical black spikes from frame 0 (medium) | fixed | 3–4 spokes at 0 ms (hashed), nearest the camera-down direction. The rest are born between +40 and +240 in rank order, with hashed jitter. Each new spoke grows out from 0.55 of its length over 100 ms. Alpha 0.5 at 0 (under the flank glow) -> 0.85 by +240, x 0.85–1.0 per spoke, x 0.75 toward the window edge. Uneven spacing from the gap fill. `z_a2.png` (GIF / r6 / r5 at S1), `z_a4.png` (S4). |
| 4 | ground light changes hue, edge 20 px short (medium) | fixed | `GLOW_DISC` rgb (0.9, 0.48, 0.06) -> (1.0, 0.62, 0.18), a 0.5 -> 0.55. Ring refitted: rc 29 -> 31 u, r 27 -> 32 u, erode 0.28 (LOW: 4 discs, erode 0.1, a 0.7). The summed coverage is 0.52–0.56 from 22 to 34 u, 0.42 at 40 u, 0.23 at 46 u, and 0.03 at 52 u. S1 +0, `b1` -> `a2` (GIF f16): 45-62 px (206, 139, 78) d55/8/-40 -> **(223, 152, 83)** d72/17/-36 (GIF (221, 153, 85)); 60-80 px d41/7/-34 -> d60/23/-29 (GIF d49/22/-7); 80-100 px d14/4/-13 -> d30/13/-17 (GIF d23/10/1); right half 80-100 px dR +16 -> +32 (GIF +28); 100-125 px d0/2/0 -> d1/3/0 (GIF d4/2/0). +80, 60-80 px: (194, 137, 83) -> (213, 154, 88) (GIF (213, 153, 102)). B stays ~15 low: our bare desert is bluer than the GIF's ground. |
| 5 | red-orange flank band too small, gone by +80 (medium) | partly fixed | Disc centred on the impact: quad half-size 44 u, erode 0.4. Alpha is 0.78 at 18 u, 0.63 at 22 u, 0.14 at 26 u and 0 at 28 u; a 0.85, cover 1, rgb (0.85, 0.36, 0.15). Crescent band: long axis on the near edge (0.98 x the edge, r5: 19.5 u out), 54 x 13 u, rgb (0.80, 0.30, 0.14). Track [[0, 1], [120, 1], [240, 0]] (r5: gone by +160). RO px at S1 +0 / +80, `b1` -> `a2`: 253 / 36 -> 600 / 483 (GIF 1269 / 1139). At S4, `b4` -> `a4`: 346 / 45 -> 739 / 601 (GIF 2051 / 1211). Centroid ~31 px below the centre (GIF 13–24 px). Why only partly: the GIF's red-orange lies mostly on the ball's own lower flanks, inside its silhouette, which is COLUMN's skin. See Requests. |
| 6 | double starburst late (medium) | fixed | `SPOKE.track` [[0, 1], [1000, 0.8], [1300, 0.4], [1700, 0]]. At +1600 and +2000 only GROUND's decal is left (`z_a2late.png`). |
| 7 | flying chips read as pepper (medium) | fixed | 8 chips (r5 25), 0.3–0.7 u, rgb (0.45, 0.38, 0.31). Airborne alpha 1 -> 0 between +250 and +500. After landing they fade back in to 0.6 over 250 ms. Side cam `cs2.png` vs `cs_before.png`: the r5 specks at +480 / +800 / +1200 are gone. A few small streaks show at +280..+480 and none from +640 (`csd.png`). |
| 8 | crisp crown at full count from frame 0; pale needles (medium, scary) | mostly fixed | Spokes: see 2 and 3 (lengths 0.55–1.45x and widths by hash, uneven gaps, soft blunt tips). Needles: born from +80 (r5 +160), all dead by +420, y from 1.5 u, rgb (1.0, 0.92, 0.75) (r5 (1.2, 1.05, 0.8)). They leave the column surface with the r5 camera-right/near bias; they are not placed between the spikes one by one. |
| 9 | debris = round floating dots, no streaks or trails (medium, scary) | partly fixed | Each chip has a smear of 33 ms of travel (blurK 0.033, alpha 0.55). 4 chips are hot: an HDR ember head (2.0, 1.33, 0.7), 0.35 u, to ~+760, and dotted trails 2.6–3.4 u apart, each dot living 100–160 ms, emitted to +560. Not 10 trails with 300 ms dots: item 7 and the GIF ("no flying debris of 3 px or more") conflict with them, r2/r3 judges called 5 trails "fireworks", and 300 ms dots 3 u apart at these speeds draw 20–30-dot lines. Chip shapes are the 4 hashed ROCK atlas cells. |
| 10 | embers too bright, a necklace (low) | fixed | Area-uniform over r 12–40 u, 60 % on the near half. 0.6–1.2 u. Drawn alpha-over (cover 0.6) in (0.62, 0.42, 0.32) instead of additive EMBER ramp x 0.6, so a dot over soot reads about (200, 140, 105). Cooling scales the colour from 1 down to 0.55; after +1200 the survivors are x 0.7. Visual check only (`z_a2.png`, `cc2.png`). |

### Green runs (published file, no swap)

| run | exit | page errors | `fx.errors` / dead | programs | draw calls | core peak [G, V, Gl, S] |
|---|---|---|---|---|---|---|
| `L1` (S1, -280..+3000) | 0 | none | [] / [] | 25 -> 25 | 41..49 | [20, 0, 19, 58] |
| `L4` (S4) | 0 | none | [] / [] | 25 -> 25 | 43..49 | [20, 0, 19, 56] |
| `Llo` (`--quality LOW`) | 0 | none | [] / [] | 42 -> 42 | 20..24 | [11, 0, 7, 10] |
| `Lsq` (`--squadron 1`) | 0 | none | [] / [] | 25 -> 25 | 45..60 | [52, 0, 19, 98] (up to 3 strikes at once) |
| `Lts` (toss), `Lsd` (side) | 0 | none | [] / [] | 25 -> 25 | 43..54 | [20, 0, 19, ≤ 58] |

- Per strike, GROUND is at most 24 on HIGH: 6 glow discs, 2 flank, 3 spray, 1 collar and ≤ 12 spokes. LOW is ≤ 12. SPARK fell from 84 to 58.
- The draw calls are lower than in r5 (49..57). The tree changed under the run (INTEGRATION's `game.js`); `O1` (the r5 file in the same tree) gives the same counts.
- No new GPU resource and no shader compile. No `Math.random` or wall clock; the new values are hashed from `ev.seed`.
- `node tools/test_accuracy.mjs` and `node tools/test_smoothness.mjs`: PASS.
- STALE LIVE lines in these runs name other roles' files only: `squadron.js`, `aircraftFx.js`, `billows.js`, `timeline.js`.

Sheets: `sheet_L1_vs_f16.png` and `sheet_L4_vs_f67.png` (compare.ps1). `z_a2.png` and `z_a4.png` show GIF / r6 / r5 at 3x before the garrison.
`z_final_s1.png` shows GIF / r6 / r5 in the garrison tree. `z_a2late.png` covers +800..+2000, `ccl.png` the close cam, `cs2.png` and `csd.png` the side cam.
`clo.png` is LOW and `csq.png` the squadron. `ck1.png` (core+column) and `cg1.png` (ground only) separate the layers.

### What is still different from the GIF
- A ring of dark grey petals surrounds the whole ball from +200 to +800, the far side included. It is COLUMN's `SMOKE_RING`, now the main dark element at the base. The GIF has a soft black band hugging the ball's lower and left rim instead.
- The red-orange at 0–120 ms is under the ball, not on its flanks (see item 5).
- In S4 the GIF shows ~7 long dark strokes from frame 0. They lie on S3's soot, and SPEC 0.4 keeps S4 to its first 400 ms. Ours follows S1: 3–4 short stubs.

## Requests
- **COLUMN (r6, SMOKE_RING):** with CORE's collar and spokes lightened, your `SMOKE_RING` decides the darkness at the base.
  It is 24 puffs at r 22–28 u, w 12 -> 20 -> 26 u, (0.10, 0.08, 0.07) at 0.28. At S1 +640 the lower 45-62 px ring is D39 %
  with core+column (`k1`), against D1–3 % for core alone and D0 % for ground alone. The judged target is ≤ 20 % (GIF f32: 30 %).
  It also reads as a ring of separate dark petals all round the ball, the far side included (`ck1.png`). A lower alpha
  (~0.15) or a narrower w (≤ 12 u) would meet the target.
- **COLUMN (r6, red-orange flanks):** the GIF's (208, 91, 55) at 0–120 ms sits on the ball's own lower flanks: its RO
  centroid is 13–24 px below the centre, inside the ball, whose bottom is 29–38 px below. CORE's ground disc and crescent
  give 600 / 483 RO px at S1 +0 / +80 against the GIF's 1269 / 1139, all of it below the ball. The ball's lower skin, outside
  the white core, would need that red-orange for 0–120 ms.
- **INTEGRATION (r6, garrison):** since `game.js` 16:22, about 20 red-and-black infantry stand inside 25 u of the default
  aim point. In the sc2 view they draw over the base of the white column at +0..+640 (`z_final_s1.png`), where the
  GIF's units are engulfed in the fire. They also dominate the ring and red-orange metrics: the red units count as RO px.
- **GROUND (r6):** CORE's spokes now use only the `C.spokes(seed, n)` angles within 55° of the camera-down direction (the
  same n rule as before), plus fill-ins of CORE's own. The decal's main spikes still line up with them. The spokes are
  gone by +1700, so the decal is alone from then on. Nothing needs to change on your side.
- **Everyone / orchestrator:** the C: drive filled up (32 MB free at 21:45). A capture then fails with
  "game did not initialise in 60 s" (Chrome cannot create its profile in %TEMP%), whoever's file is
  under test. To keep this from happening, set TEMP/TMP to a folder on F: for capture.mjs runs and prune old frames.
- **Owner:** `tools/harness/shots/core_r2/tmp/` holds about 163 MB of Chrome profiles left by the earlier CORE
  attempt. Safe to delete; the agent's removal was blocked by the safety check.
- **COLUMN / GROUND (not CORE's pieces):** the GIF's large black soot mass at the base from +200 (S4
  f72–f76) is the main remaining difference around the impact, and neither the bars nor the light can stand in for it.
- **GROUND (r5, decal spikes in sync with CORE's spokes; superseded by the r6 GROUND note below, r6 no longer uses the jitter, pairs or minor spokes described here):** the judges asked that GROUND's decal spike rule stay
  in sync. CORE's spoke angles are now `spokeAngles(seed, n)` in `impactCore.js`; GROUND can copy it as is:
  1. Start from `C.spokes(seed, n)` (N spokes, mean step 2π/N).
  2. Jitter: add `(hash(seed, 7400 + i) * 2 − 1) * extra` to each angle, where
     `extra = max(0, 0.4 * step − max(0, (step − 12°) / 2))`.
  3. Pairs: walk i = 0..N−2. If `hash(seed, 7500 + i) < 0.2`, set spoke i+1 to angle(i) + `lerp(4, 7, hash(seed, 7550 + i))`°,
     mark both as a pair, and skip i+1. Then wrap all angles to 0..2π.
  4. Minor spokes: CORE also draws short minor spokes in gaps of at least one mean step, at
     `lerp(0.35, 0.65, hash(seed, 7600 + i))` of the gap. They are optional for the decal.
  Lengths: the root is at 0.85 × the ball's edge radius. The length past the edge is `lerp(4, 11, len^1.3)` u
  (side spokes × 0.75), growing × 1.8 by +400 ms, so the tips end about 30–44 u from the centre. `groundFx.wip` makes the decal spikes
  1.3× longer; please check that their tips line up with these.
- **INTEGRATION / COLUMN (bloom on the ground):** with the white column up, bloom adds about +(41, 34, 29) at
  +0 ms and +(27, 26, 22) at +200 ms to ground pixels next to the ball (core-only vs full composite at S4). Any dark
  ground piece near the base (spokes, collar, GROUND's scorch) has to be authored darker than its target to read right.
- **Everyone / orchestrator (disk, again):** at the start of this round C: had about 230 MB free and captures failed with ENOSPC.
  Later in the round C: had 12 GB free. CORE's captures are under `tools/harness/shots/core_r5/` (about 145 MB).
