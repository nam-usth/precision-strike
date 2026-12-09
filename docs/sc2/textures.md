# TEXTURES: notes (atlas and ramps)

Owner: TEXTURES. Files: `js/vfx/textures.js` (live), `js/vfx/textures.wip.js` (kept byte-identical to the live
file), `js/vfx/textures.dev.js` (scratch copy for tuning; it also exports `_setFire()`, a parameter-sweep hook
that the live file does not have), `tools/atlas-view.html`, `tools/harness/atlas.mjs`.
Authority: `SPEC.md` 2.7, 1.1.5, 1.1.6, 3.10.

Scratch folder used below: `B = C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/build/textures/`.
Backups of every published version are in `B/bak/`.
Second scratch folder (refine round 3, after C: filled up): `R = F:/claude_scratch_textures/r11/`.
Third scratch folder (refine round 4, 11-20 afternoon): `Q = F:/claude_scratch_textures/r12/`.

## Version history of the live `textures.js`

| When | Bytes | What | atlas hash |
|---|---|---|---|
| 11-15 02:24 | 12176 | phase-0 stub (`stubs/textures0.js`) | - |
| 11-15 ~16:39 | 44723 | round-2 atlas (the `textures.wip.js` of 03:40/06:54) published | 97bcb5ec |
| 11-15 17:15 | 52102 | round 3: cauliflower packing (varied lump radii, florets, crease-only dark) | 35f6586f |
| 11-15 21:35 | 53971 | round 4: rounded domes, larger lumps and florets, see-through rim crust | 8f9c1fef |
| 11-20 15:26 | 59891 | round 5: soft florets (no sub-lump rings, no fine mottle), md5 471d6238 (`B/bak/textures.live_r5.js`) | 90580b23 |
| 11-20 16:27 | 61497 | round 6: gentle boil noises (no contour seams), rim crust 85 % opaque, md5 a8b230ac (`B/bak/textures.live_r6.js`) | 4c42fc65 |

## Refine round 2, judges' fixes (run of 21:11 - 21:45)

### State at the start of this run

- The judges captured between 16:05 and 16:31. At that time the live `textures.js` was the stub. An earlier
  run of this fixer had already published the wip at about 16:39 (`B/r7/log_pub.txt`), and then the round-3
  atlas at 17:15 (backup `B/bak/textures.live_r3_1715.js`). That run left no notes, so this file is new.
- At 21:11 the live `textures.js` was byte-identical to `textures.wip.js` (52102 B). Neither file was the stub.
- COLUMN swapped `billows.wip.js` and `timeline.wip.js` into the live tree at 21:14, during this run. Every
  before/after pair below was captured on that same live column. The before captures (`lvl2_*`) were taken
  after 21:14.

### 1, 2 (high): "the live `textures.js` is the stub; publish `textures.wip.js`". Fixed (verified)

The live column renders on the real atlas.
- **gRef:** `fx.stats().layers.column.gRef` = **0.298** in every capture of this run. That holds for the
  live tree before and after the round-4 publish, at LOW quality, and for squadron and toss. The judges'
  target is 0.28-0.33.
- **`atlas.mjs`:** the dump shows all 96 cells (`B/r9/live_atlas_*.png`, `B/r9/fin_*`).
- **Determinism:** a second independent bake is byte-identical (`second bake identical: true`) on every
  run. The hash was 35f6586f before and is 8f9c1fef now.
- **COLUMN:** the atlas is live, so COLUMN does not have to wait for it. gRef is unchanged (0.298), so
  `billows.js` needs no retune.

**Bake time: not met (≤ 300 ms).** No version of this run met it:

| Atlas | Cold bake, machine quiet | Cold bake, other agents loading the CPU to 55-87 % | Second bake (programs cached) |
|---|---|---|---|
| round 3, at 21:12 | 363 ms | 600-1060 ms | 70-250 ms |
| round-4 variants | 347-367 ms | 440-730 ms | 70-250 ms |

- The gap between the cold bake and the second bake is the ANGLE/D3D shader compile, about 250 ms. This
  round did not touch it.
- An idea not yet tried: compile the `fire` program with `#define CLUSTER`. The `gourd` program already
  covers shape 2, so `fire` does not need the runtime branch, and its shader would be smaller.

### 3 (low): FUME/EXPLO lumps read as "bubble wrap". Fixed in round 3, look improved in round 4

**What round 3 had already done** (live since 17:15):
- Lumps packed big ones first, with radii 0.5-1.6x the mean.
- Neighbours overlap.
- Lumps of one floret merge.
- G = 0 only in the creases between florets and in the rim crust.

That answers the judges' wording. But at 4-5x zoom, and at `--cam close`, round 3 read as flat white
"paving stones" with a dark crack net. The hard contrast curve `smoothstep(0.26, 0.72)` turned each floret
into a plateau. Those plateaus were 2-3 GIF px flecks, while the GIF has soft cream blobs of 5-10 px on
salmon (`B/r9/lvl2_z.png`, `B/r9/close_LE.png` panels 1 and 3).

**Round 4 changes** (`FIRE` table and `FS_FIRE` in `textures.js`):
- **Lumps:** larger.
  - `rb` is 0.112 → 0.135 for EXPLO and 0.088 → 0.112 for FUME.
  - Lumps across a cell, by the `atlas.mjs` metric: EXPLO 6.2/6.9/7.1, FUME 8.8/7.6/8.2 (f0/f10/f20). The
    SPEC range is 6-12.
- **Florets:** larger. `gs` is 0.40 → 0.58 for EXPLO and 0.33 → 0.52 for FUME, so there are about 3 across
  a cell.
  - Each floret is now a dome. A lump's heat is scaled by `lerp(floEdge 0.75, 1, 1 - (d/(0.75 gs))²)`,
    where d is its distance to the floret centre.
  - Floret brightness is more bimodal: `floLo` is 0.42 → 0.25, and `floT` is [0.08, 0.45] → [0.12, 0.38].
  - Result: a hot floret reads as one rounded cream blob with lumpy sub-bumps, and a cool floret as salmon.
- **Contrast curve:** softer, `smoothstep(0.22, 0.72)` (new uniform `uP3.xy`), so the lump tops are
  rounded, not flat.
- **Creases:** narrower. `creaseW` is 0.22 → 0.12, with no change to their depth.
- **Rim crust:** `crustW` (FUME) is 0.055 → 0.045, which is about 5 % of the radius (SPEC: 3-6 %).
  - Over the crust, the coverage now falls to 55 % at the outer edge (`uP3.w`).
  - A sprite's rim stays dark against the background, but where it lies over other fire it is only a faint
    line. It no longer draws a dark ring per sprite inside the column.
- **GOURD:** unchanged (same lumps, same curve, `floEdge` 1).
- **Calibration:** the coverage-weighted mean G stays at 0.438, so gRef stays at 0.298.

**Other checks:**
- The silhouette IoU against frame 0 over frames 0-20 has a minimum of 0.992 for EXPLO and 0.994 for FUME.
  SPEC 1.1.5 asks for a constant silhouette.
- Frames 21-31 still erode. EXPLO area by frame: 0.994, 0.98, 0.907, 0.77, 0.583, 0.39, 0.216, 0.068,
  0.009, 0.001, 0.
- Lumps per atlas: 3873 (5857 before). Tiles never truncate; the most lumps in one tile is 58.

**Before (round 3) / after (round 4), on the same live column.** The frames are `B/r9/lvl2_t*` (before) and
`B/r9/pub_t*` (after). `pub` is the live tree after the publish. Its frames are byte-identical to the dev
test run `e2`.

| Measure | Before | After | GIF S1 |
|---|---|---|---|
| Cap lum SD, box dx ±15, h 70-105, at +480 / 560 / 640 / 720 ms | 25.9 / **29.4** / 32.5 / 29.8 | 24.9 / **27.3** / 31.7 / 29.9 | 37.4 / 46.0 / 52.4 / 49.0 |
| Neck lum SD, box dx ±20, h 20-60, same times | 31.1 / 32.0 / 32.4 / 31.6 | 30.5 / 31.2 / 31.3 / 30.7 | 35.1 / 40.4 / 38.5 / 37.3 |
| Atlas G SD at 1/4 res (`atlas.mjs` `gSdMip`) | 0.26 | 0.224 | - |

- **Cap SD:** at +560 the cap SD stays above the judges' floor of 25. It costs about 2 points against
  round 3. The rest of the gap to the GIF is the dark soot crust and colour bands, which COLUMN owns.
- **Box tool:** `B/../judge_column_r2/box.mjs`.

**Evidence:**
- `B/r9/z_before_after.png`: rows are GIF / round 3 / round 4 at +400, +560 and +640, at 4x around the
  column.
- `B/r9/rows_live_vs_e2.png`: the same rows from +320 to +800 at 3x.
- `B/r9/close_LE.png`: `--cam close`. The panels are round 3 at +480, round 4 at +480, round 3 at +800 and
  round 4 at +800.
- `B/r9/zl_eval_0.png` / `zl_eval_1.png` (round 3) against `B/r9/r4z_eval_0.png` / `r4z_eval_1.png`
  (round 4): cells 32, 40, 0 and 10 at 256 px, as the G channel and lit at T 0.70 / heatK 0.45.
- `B/r9/sheet_lvl2_vs_f16.png` (before) and `B/r9/sheet_pub_vs_f16.png` (after): compare.ps1 sheets
  against SC2 f16.

**Other runs on the round-4 atlas** (all exit 0, no page errors, `fx.errors` [], gRef 0.298):
- `--quality LOW`: programs 42 → 42 (`B/r9/lowE_*`).
- `--squadron 1`: programs 25 → 25 (`B/r9/sqE_*`).
- `--technique toss` (`B/r9/tossE_*`).
- `--cam close` (`B/r9/closeE_*`).
- `node tools/test_accuracy.mjs` and `node tools/test_smoothness.mjs`: both PASS.

**Still different from the GIF:**
- **Lump size.** The column's billboards are 8-21 u wide, so a lump of a sprite is 2-3 GIF px, while the
  GIF's lumps are 5-8 px.
  - Round 4 lets the floret carry the GIF lump, but the surface still has more fine sub-lumps than the GIF.
  - Going below about 6 lumps across a cell would fix this but break SPEC 3.10. Larger sprites in
    `billows.js` would fix it without that.
- **Small FUME sprites** (crown and flank balls, 8-12 u) still read as "popcorn".

## Refine round 3, judges' fixes (run of 11-20, round 5 published 15:26)

Two medium issues. Issue 1: the billow cells read as gravel or popcorn (1-2 GIF px white specks on orange).
Issue 2: every sub-lump renders as a pale disc with its own dark ring (bubble wrap).

### What changed (round 5)

Live `textures.js` = `textures.wip.js`, 59891 B, md5 471d6238, atlas hash 90580b23. Backup:
`B/bak/textures.live_r5.js`. Only EXPLO (cells 0-31) and FUME (32-63) changed. GOURD (94, 95) is byte-identical
to round 4.

- **Two programs from one shader.** `FS_FIRE` is compiled at init as `'fire'` (`#define CLUSTER`, the new
  path) and `'gourd'` (`#define GOURD`, the round-4 math unchanged). Nothing compiles after init.
- **Larger lumps, no fine noise.**
  - `rb` 0.135 / 0.112 → 0.17 / 0.155 (EXPLO / FUME); `rf` [0.5, 1.6] → [0.75, 1.45]. Packed lumps 3873 → 2017.
  - Mean lump diameter is about 0.34 cell units (cell = 2 units), so about 5-6 lumps across the silhouette.
    Round 4 had about 7-8.
  - The smallest lump is about 1/9 of the cell wide.
  - The fine mottle (`nz(qs * 4)`, the source of the 1-2 px specks) and the ridge term are gone from this path.
- **Soft florets instead of discs.**
  - **Heat:** a pixel's heat is the weighted mean of the nearby lumps' heat, with weight
    (1 - d²/(1.4 r)²)² (`wReach` 1.4), instead of the hottest lump's value. A hot floret fades into a cool
    one instead of stepping.
  - **Saddles:** they come from a smooth max of the lump domes, U = (Σ dome⁴)^¼. The heat sags by at most
    `sub[0]` = 0.11 / 0.12, reached at 1 - U = 0.32 and no deeper. Lumps that barely touch get no dark line.
  - **Ratio:** the sag is 0.2 of the floret crease `creaseD` 0.55 / 0.60 (the judges' ratio). The crease
    darkening inside a floret is therefore ≤ 0.12, as asked in issue 1.
  - **Crease shape:** lumps are ranked by dome height (base z + spherical cap). A crease between florets is
    an arc around the lower lump, not a straight bisector.
  - **Crease size:** creases are `cw[0]` 0.09 / 0.08 cell units wide, with a valley `cw[1]` 0.20 / 0.19.
    Each floret pair keeps its own depth.
- **Floret parameters.**
  - `floEdge` 0.75 → 0.9.
  - Sub-lump heat amplitude halved: `lumpV` own spread 0.18 → 0.09, layer 0.15 → 0.07, size 0.06 → 0.03,
    churn 0.12 → 0.06.
  - Floret heat is rank-spaced (`floRank`), so every flipbook has hot and cool florets. One EXPLO flipbook
    had all its florets hot.
  - A per-floret slow churn (`lumpV[4]` 0.10).
- **Pockets and rim.**
  - Pockets between lumps have their own heat, `cw[3]` 0.30. They no longer show as black specks.
  - The rim crust keeps heat 0.35 at the edge (`cw[2]`), with see-through coverage. Before, the crust of
    every sprite added up to a dark line net in renders.
- **Contrast:** linear (was smoothstep), so a hot floret stays a rounded blob instead of a flat white plateau.

### Issue 1 (gravel): fixed. The 1.5 px blur was not done literally

- **No blur:** the atlas has no blur pass, because a blur would also soften the silhouette and the floret
  creases. Two things do its job:
  - the smallest G feature is now a lump about 1/9 of the cell;
  - the sub-lump sag is capped.
- **On screen** (2.26 GIF px per u, content 0.84 of the sprite width), a 12 u sprite shows about 5 lumps of
  about 4 GIF px. COLUMN's current sprites (14-24 u since its 15:26 publish) show lumps of about 5-8 GIF px.
- **Texture scale in the cap**, box dx ±15, h 70-105 GIF px over the impact (`F:/claude_scratch_textures/tools/texm.mjs`):
  - hp = SD(L - Gauss 1.2): 1-2 px specks;
  - bp = SD(Gauss 1.2 - Gauss 4): lump scale;
  - sd = luminance SD.

  Each cell is +480 / 560 / 720 ms, strike 1.

  | Column | Atlas | cap hp | cap bp | cap sd | body hp (h 25-60) |
  |---|---|---|---|---|---|
  | old (11-15) | round 4 (`R/b1_*`) | 10.5 / 12.8 / 15.3 | 10.6 / 11.3 / 14.2 | 30.8 / 27.5 / 29.9 | 10.6 / 11.1 / 10.1 |
  | old (11-15) | round 5 (`R/F1_*`) | **7.0 / 7.6 / 8.7** | 9.2 / 9.4 / 10.4 | 27.7 / 22.0 / 22.1 | **8.1 / 8.2 / 7.6** |
  | new (COLUMN 15:26) | round 4 (`R/Q1_*`, swapped in) | 7.1 / 8.0 / 8.0 | 8.8 / 11.5 / 10.8 | 25.8 / 29.2 / 25.9 | 7.0 / 7.8 / 7.1 |
  | new (COLUMN 15:26) | round 5 (`R/P1_*`, live) | **5.5 / 6.8 / 6.7** | 8.9 / 11.2 / 10.7 | 24.2 / 27.1 / 25.1 | 6.7 / 7.1 / 6.9 |
  | GIF f028 / f030 / f034 | - | 11.7 / 13.2 / 14.4 | 11.8 / 13.7 / 19.9 | 37.4 / 46.0 / 49.0 | 9.0 / 10.5 / 10.0 |

  - **hp:** the 1-2 px specks fall by a third to a half on the old column, and by 15-20 % on the new one.
    The new column's bigger sprites had already removed some of them. The GIF's hp includes its dither noise.
  - **bp:** the lump-scale contrast stays almost the same on the new column.
  - **Cap SD on the new column:** 27.1 at +560, above the judges' floor of 25.
  - **Cap SD on the old column:** it fell to 22.0 at +560.
  - **Bright specks:** the share of px brighter than their 4 px surround by > 25 rose on the new column at
    +560 / 720 (2.0 / 2.2 % → 3.5 / 4.0 %; GIF 2.7 / 9.6 %). hp fell at the same time, so these are the hot
    floret tops of 5-8 px, not 1-2 px specks.
- **SPEC 3.10 "FUME lumps 6-12 across":** partly met.
  - About 5-6 geometric lumps across, at the bottom of the range, as a trade toward the judges' 4-6.
  - The `atlas-view` peak counter (G maxima > 150, 6 px apart) reads 0.8-2.1. The sub-lumps no longer make
    separate G peaks, by design of issue 2.
  - The dark rim crust is still there.

### Issue 2 (bubble wrap): fixed

- **Sprite:** a 12 u sprite reads as 2-4 soft florets of about 1/3 of the cell. Dark creases appear only
  between florets and in the 4.5 % rim crust (`crustW` 0.045).
- **Inside a floret:** the sub-lumps show as gentle swells with no ring.
- **`--cam close` +480 / +800, new column** (`R/ev2_close.png`; left round 4, right round 5):
  - round 4 shows the pale discs, each with a ring;
  - round 5 shows soft florets with faint outlines.
- **Remaining:** some floret edges still read slightly faceted (polygonal) at close range.

### Variants tried and rejected

- **Deeper creases plus patch depth (G):** no measurable change against F.
- **Smaller florets for COLUMN's larger sprites (d18: `gs` 0.72 / 0.66 → 0.50 / 0.46):** gives about 10
  outlined florets per sprite (`R/d18_eval_0.png` against `R/L5_eval_0.png`). The crease net comes back, so
  it was not published.

### Evidence (`R = F:/claude_scratch_textures/r11/`)

- **Atlas, round 5 live:** `R/L5_eval_0.png` (G channel of cells 32, 40, 0, 94) and `R/L5_eval_1.png` /
  `L5_eval_2.png` (lit).
  - Round 4 for comparison: `R/base_eval_0..2.png`.
  - Stats: `R/L5_stats.json`: gMean 0.434, gRef 0.295 (round 4: 0.298), gSdMip 0.183 (0.224), maxPerTile 58,
    no truncation.
  - Silhouette IoU over frames 0-20: min 0.996 (EXPLO) and 0.997 (FUME).
- **Old column, round 4 against round 5:** `R/ev_z1.png`, `R/ev_z4.png` (4x crops with the GIF at +480 and
  +720, strikes 1 and 4), `R/ev_close.png`, `R/ev_rows.png`.
- **New column:** the same set as `R/ev2_*.png`.
- **compare.ps1 sheets against SC2:** `R/sheet_b1_vs_f16.png` → `R/sheet_F1_vs_f16.png`,
  `R/sheet_b4_vs_f67.png` → `R/sheet_F4_vs_f67.png`, and `R/sheet_bA_vs_f16.png` → `R/sheet_fA_vs_f16.png`
  (anchor sc2, -280 to +1600 ms).

### Checks

- **Bake:** a second bake is byte-identical.
  - First bake 501 ms, second 158 ms (`R/L5_*`).
  - Under the same load in an A/B (`R/ab_*`), round 4 took 613-710 ms and round 5 583-654 ms.
  - SPEC's ≤ 300 ms is met only by the second bake, as before.
- **Live tree after COLUMN's 15:26 publish** (all exit 0, no page errors, `fx.errors` [], gRef 0.295):
  - `--quality LOW`: programs 42 → 42 (`R/Llow_*`);
  - `--squadron 1`: programs 25 → 25 (`R/Lsq_*`);
  - `--technique toss` (`R/Ltoss_*`);
  - the anchor 1 / 4 / close sets `R/P1_*`, `R/P4_*`, `R/Pc_*`.
- **Tests:** `node tools/test_accuracy.mjs` and `node tools/test_smoothness.mjs` both PASS.
- **Rules:** no `Math.random`, and no GPU resource after init. The only clock reads are `performance.now()`
  for the bake-time statistics; nothing drawn depends on them.

### Housekeeping

- **C: filled up during this run** (ENOSPC on a capture). I moved my own old scratch rounds (`B/r0`-`r6`,
  `r8`, `r10`, `g1`, `cap1` and most of `r7`) to `F:/claude_scratch_textures/old/`.
  - `B/r7/log_pub.txt`, `B/r9` and `B/bak` stay where the notes above point.
  - New outputs are in `R`.
  - About 375 `ps-harness-*` Chrome profiles from all roles remain in the C: temp folder. I did not touch them.
- **`textures.dev.js`** is round 5 plus the `_setFire()` hook.
- **Root folder `r7/`:** the project root has a folder `r7/` (3 atlas zoom PNGs, 11-15 17:03-17:09), probably
  written by an earlier TEXTURES run through a relative path. It is not used by anything. It is left in place
  until the owner decides to delete it.

## Refine round 4, judges' fix (run of 11-20 15:59 - 16:40, round 6 published 16:27)

One low issue (column lens): thin pale seam lines, 1-2 GIF px and 15-25 luminance above the lump beside them,
cross the peach florets from +400 to +800 ("crumpled paper / plastic wrap"). The judges blamed the see-through
rim crust and asked for rim coverage >= 0.85 with the rim darkened through G instead of alpha.

### Diagnosis: the seams were the boil, not the crust

Every test below swapped a scratch copy of the atlas in through `textures.dev.js` (anchor 4, +480 / +640) and
looked at the same seam: frame px (650-700, 290-310), a diagonal double line across a peach floret.

| Test | What changed in the atlas | Seam |
|---|---|---|
| A | rim crust coverage 0.25 -> 1.0 | still there, profile unchanged within 1 lum |
| D | B channel constant 0.5 | still there |
| E1 | crust coverage 1.0 and pockets opaque (R 0.72 -> 1) | still there |
| E2 | G constant 0.43 on EXPLO/FUME | still there, plus pale rings at sprite rims (the see-through crust) |
| E3 | E1 + G constant | still there |
| E4 | E3 + B and A constant | **gone** (only flat sprite silhouettes left) |

- **Cause:** the sprite shader adds `boil x (0.25 sin 2pi(2B + 1.6t) + 0.25 sin 2pi(2A - 1.1t))` to T (boil 0.10
  on the column). In round 5:
  - B jumped by up to 0.55 from one lump's random id to the next over 2-4 screen px;
  - A was a 2-octave fbm stretched x2 and clipped to 0..1, so it ramps 0 -> 1 across narrow bands.
  - So 2B and 2A swept one or two whole sine periods across a few px. Every sine peak drew a bright contour
    line (two parallel ones where two peaks fit), and the lines drift as t advances. Peak-to-peak 0.1 in T is
    about 26 luminance on the FIRE ramp at T 0.7-0.85, which matches the judges' 15-25.
- **The crust is a second, smaller source:** with G flat (E2) the 25 % rim coverage still shows pale rings
  where a sprite's rim lies over a hotter sprite behind it.
- **Picture:** `Q/at/boil_cmp5.png`. Rows: cell 0 round 5, cell 0 round 6, cell 32 round 5, cell 32 round 6.
  Columns: G, the B sine, the A sine, their sum. Round 5 shows thin contour lines; round 6 shows broad blobs.
  The flat-texture series is `Q/z_E.png`, `Q/z_E3.png`, `Q/z_E4.png`.

### What changed (round 6)

Live `textures.js` = `textures.wip.js`, 61497 B, md5 a8b230ac, atlas hash 4c42fc65. Backup:
`B/bak/textures.live_r6.js`. G and the silhouettes are unchanged except at the rim crust.

- **B (boil phase 1):** `0.5 + 0.12 (idB - 0.5) + 0.40 (fbm - 0.5)`.
  - It was `0.55 idB + 0.45 st(fbm, 2)`.
  - idB (the lumps' weighted id) now blends into 0.5 where no lump reaches, so there is no step at a pocket.
  - Range 0.5 +- 0.24.
- **A (boil phase 2):** `0.5 + 0.45 (fbm - 0.5)`, with no stretch and no clip. It was `st(fbm, 2)`.
- **Result:** across a cell, 2B and 2A now move by at most about half a sine period, so the boil reads as
  broad swells that brighten and darken whole lumps. Its time behaviour is unchanged.
- **Rim crust coverage:** `con[3]` 0.25 -> **0.85** (EXPLO, FUME). Rim heat stays at 0.35 (`cw[2]`).
- **GOURD** gets the same B/A formulas (its own idB is unchanged). No layer draws GOURD today.

**The judges' "G = 0 at the rim" was tried and not taken:**
- V2 (coverage 0.9, rim heat 0) drew a closed orange outline around every sprite at `--cam close`, a regular
  net (`Q/z_close.png` right, `Q/z_close3.png` right).
- V6 (rim heat 0.2) is within 0.1 lum SD of heat 0.35 at screen scale (`Q/Q5_*` against `Q/Q6_*`).
- **What is kept instead:** with coverage 0.85 and heat 0.35, the rims read as soft darker-salmon creases over
  the fire behind them, which is the direction the judges named (GIF lump borders about (205,135,95)).

### Before / after

All pairs below are live (round 5) against the round-6 atlas, captured in the same minute on the same tree.
Other agents changed `ground.js`, `game.js`, `effects.js` and `impactCore.js` during this run, so compare
numbers only within a pair.

- **Seam profile**, luminance along frame row y = 300 (3-row mean), anchor 4 (`Q/P4L_*`, `Q/P4V_*`, tool
  `Q/prof.mjs`):
  - +480, x 668-680, round 5: `177 177 180 189 194 193 188 186 189 193 196 198 196` (two 3 px lips, +17 and
    +10 over the floret at 177, with a dip between them).
  - +480, same px, round 6: `194 194 193 192 190 189 188 188 187 187 187 187 187` (a smooth slope).
  - +640, x 663-675, round 5: `168 167 169 173 176 178 178 175 174 176 177 180 182`.
  - +640, same px, round 6: `169 169 170 170 171 171 171 171 171 172 172 172 174`.
- **4x crops**, +400 to +800:
  - `Q/z_P4_rows.png`: each row is +t round 5, +t round 6, +t' round 5, +t' round 6. Every round-5 tile has the
    diagonal double seam; no round-6 tile has one.
  - `Q/z_V1.png` (the boil fix alone).
  - `Q/z_L2V2.png` (the fix plus G = 0 rims).
- **`--cam close` +480** at 4x: `Q/z_pc480.png`, left round 5, right round 6.
  - Round 5 has pale and dark bands parallel to the sprite edges and white streaks along borders.
  - Round 6 has borders darker than the floret beside them and no pale band. That is the judges' check.
  - +800: `Q/z_close800b.png`, live / V3 / V4. V4 equals round 6 except for its B/A at idB = 0.
- **Cap texture** (`texm.mjs`, box dx +-15, h 70-105 GIF px; `Q/QL_*` live, `Q/Q5_*` round 6):

  | Strike, time | Cap SD, round 5 / round 6 | hp, round 5 / round 6 |
  |---|---|---|
  | S1 +360 | 33.3 / 32.5 | 7.5 / 7.2 |
  | S1 +480 | 30.2 / 29.0 | 7.2 / 6.9 |
  | S1 +640 | 28.4 / 28.7 | 6.6 / 6.6 |
  | S1 +800 | 23.5 / 23.6 | 6.0 / 6.0 |
  | S1 +1000 | 18.7 / 16.4 | 5.1 / 4.9 |
  | S4 +480 | 41.5 / 41.9 | 8.0 / 8.1 |
  | S4 +640 | 36.8 / 35.5 | 7.7 / 7.4 |
  | S4 +800 | 32.2 / 30.4 | 6.5 / 6.0 |

  - The contour lines were adding up to about 1-2 SD points of false texture. Removing them costs that much at
    some times.
  - The lump-scale contrast (bp) is unchanged within 0.5.
  - The cap SD on the S1 column was already below the judges' floor of 25 at +800 with round 5 (23.5).
- **Churn** (SPEC 1.1.2: 10-20 RGB per channel over 80 ms), mean |d| per channel over the fire px of the cap,
  anchor 4:

  | Interval | Round 5 | Round 6 |
  |---|---|---|
  | 400 -> 480 | 10.2 | 9.8 |
  | 480 -> 560 | 9.4 | 10.1 |
  | 560 -> 640 | 6.6 | 6.7 |
  | 640 -> 720 | 7.2 | 6.8 |

  The boil still churns as much; only its spatial shape changed.
- **Sheets:**
  - Round 5 before: `Q/sheet_P1L_vs_f16.png` and `Q/sheet_P4L_vs_f67.png`.
  - Round 6 swapped in: `Q/sheet_P1V_vs_f16.png` and `Q/sheet_P4V_vs_f67.png`.
  - Round 6 live after the publish: `Q/sheet_R6_1_vs_f16.png` and `Q/sheet_R6_4_vs_f67.png`. The tree then had
    the new red target units and impact tick 302.

### Checks (live tree after the 16:27 publish)

- **Captures:** all exit 0 with no page errors, `fx.errors` [], gRef 0.287, programs 25 -> 25 (LOW 42 -> 42).
  - `--anchor 1` (`Q/R6_1_*`), `--anchor 4` (`Q/R6_4_*`), `--cam close` (`Q/R6_c_*`), `--cam side`
    (`Q/R6_side_*`), `--quality LOW` (`Q/R6_low_*`), `--squadron 1` (`Q/R6_sq_*`), `--technique toss`
    (`Q/R6_toss_*`).
  - With COLUMN's 16:13 `billows.wip.js` / `timeline.wip.js` swapped in (`Q/CW4_*`, `Q/z_CW4.png`): exit 0,
    and no pale seams.
- **Atlas** (`atlas.mjs --tex live`):
  - hash 4c42fc65; a second bake is identical; the wip bakes the same hash.
  - Cold bake 157 ms (288 ms in another run), second bake 81 ms.
  - EXPLO / FUME silhouette IoU over frames 0-20: min 0.995 / 0.996.
  - gMean 0.422, gRef 0.287 (round 5: 0.434 / 0.295). The opaque crust weighs more low-G texels.
    `billows.js` normalises to gRef itself, and 0.287 is inside the 0.28-0.33 target.
- **Tests:** `node tools/test_accuracy.mjs` and `node tools/test_smoothness.mjs` both PASS.
- **Rules:** no `Math.random`, no GPU resource after init, and no new clock read.
- **`textures.dev.js`** = round 6 plus the `_setFire()` hook.

## Requests

- **COLUMN (round 6):**
  1. **Nothing needed:** the round-6 atlas is live (16:27). gRef is now 0.287 (it was 0.295), and
     `billows.js` derives it from the atlas itself.
  2. **Boil:** the boil (your `s.boil` 0.10) is now broad swells over whole lumps instead of thin bright
     contour lines.
     - If the surface now looks too calm, raise `boil` toward SPEC's 0.12-0.18. The atlas no longer turns a
       higher boil into seams.
     - To get the GIF's lump contrast (cap SD 37-52), raise HEATK at T 0.7-0.85. The atlas cannot add it
       without bringing back fine specks.
- **SPRITES (information, no change asked):** the boil term `sin(2pi(2 tex.b + ...))` turns any steep ramp in B
  or A into a bright contour line. The atlas now keeps B and A within 0.5 +- 0.25 with gentle gradients. If a
  future cell needs sharp B/A features, the boil would need a smoothed or band-limited noise instead.
- **COLUMN (round 5):**
  1. **Nothing needed:** the round-5 atlas is live and gRef is 0.295, so `billows.js` needs nothing.
  2. **HEATK:** the atlas no longer makes fine specks, so the cap's texture contrast now comes only from the
     florets.
     - Cap SD at +560 is 27.1 on your 15:26 column. Please do not lower HEATK further.
     - If you want more lump contrast toward the GIF (cap SD 46 at +560), raise HEATK at T 0.7-0.85.
  3. **Floret size:** florets are about 1/3 of a sprite. A larger sprite shows larger florets, and a smaller
     one smaller florets. Below about 10 u they get close to the old popcorn scale.

- **COLUMN:**
  1. The round-4 atlas is live (21:35) and gRef is still 0.298, so `billows.js` needs nothing for it.
  2. With your in-progress `billows.wip.js` / `timeline.wip.js` (21:34 copies), the cap lum SD at +560
     drops below 25 for both atlases. It is 23.3 on round 4 and 24.3 on round 3 (`B/r9/cwlive_*`,
     `B/r9/cwold_*`). The drop comes from the wip, not the atlas. Please check that number before you swap.
     Caveat: your wip changed during these two runs, so the 1-point gap between the two atlases is not
     reliable.
  3. If you want the GIF's 5-8 px lumps, larger skin and crown sprites (fewer of them) would show the
     atlas's florets at that size.
