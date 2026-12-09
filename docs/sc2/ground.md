# GROUND: notes, measurements, requests

Owner: GROUND (`js/core/ground.js`, `js/vfx/groundFx.js`). Work in progress; this file is kept current.
Captures and sheets: `C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/build/ground/`
(rounds 1-2) and `F:/claude_tmp/ground_r3b/` (round 3: drive C: was full).

## What is live

Published 2026-11-20 at 16:15 (`groundFx.js`) and 16:21 (`ground.js`, a header comment only), refine round 4 (round 3: 15:02 / 15:05). `js/core/ground.js` is byte-identical to `ground.wip.js`, and `js/vfx/groundFx.js` to `groundFx.wip.js`.

### Desert / badlands theme (`ground.js`, default)
- `THEMES = { desert, grass }`, `DEFAULT_THEME = 'desert'`, `Terrain.setTheme(name)` returns a copy of the
  theme's `{ sky, fogNear, fogFar, ambient, sun, fill, sunDir? }` (grass has no `sunDir`, so the stage keeps
  its own sun position), or null for an unknown name. Uniforms and visibility only: no object is created,
  no program compiles (checked: `--eval "game.stage.setTheme('grass')"` gives the same program count, 25).
- Both palettes live in the one ground shader (`uDesert` uniform). Grass tufts and cloud shadows show only
  on grass (and HIGH). The sky colours a polished surface mirrors (`SKY.skyZen/skyHor`) get a warm haze on
  the desert. Boulders get sand dust instead of lichen on the desert.
- Layout: a stone platform band through the map centre, laid as in the GIF (lower left to upper right,
  about 100 u wide, along (0.866, −0.5)), with noise platforms elsewhere (none within ~250 u of the centre),
  sand around them, and sparse badland rock patches. No rock lies within 170–280 u of the band centre. The
  GIF's dark raised stone pad sits at the upper right (`padField`): a pale rounded lip, a dark wall face
  toward the camera, and a dark slate top with engraved arcs and panel lines.
- Platforms: smooth light grey slabs, `D_PLATE` (0.422, 0.404, 0.392). No polygon seams, no hairline cracks.
  - The only line work is `arcFamilies()`: one family per 72 u cell. Sweeps (7 in 10): 3-5 concentric arcs of
    radius 120-360 u, 10-20 u apart, 60-150 u long, staggered, tangent within 35° of the band. Tight "(" arcs
    (3 in 10): 1-2 arcs of radius 25-70 u, 35-80 u long, turned 55-125° from the band. Each line is a pale
    crest (w 0.5 u, +0.32) with a soft dark partner on its shaded side (-0.12); albedo only.
  - Faint broad grey stains, and sand blown in near the edge.
  - GRIT, on HIGH only: value noise at 0.55, 1.1 and 2.6 u (weights 0.6 / 0.3 / 0.1), amplitude 0.22. Each
    octave fades with wpp so it never aliases.
  - A 6 u dark cobbled curb runs round every platform: an outer face, a top of light grey blocks, an inner
    groove, and a contact shadow that widens on the side away from the sun.
- Sand: `D_SAND` (0.416, 0.338, 0.251). An even tan: the broad terms (nA's 40-80 u patches, the wind streaks
  along the band) at half their round-3 strength, a fine grain on HIGH (value noise at 0.5 and 1.0 u, amplitude
  0.21, faded by wpp; 1-2 GIF px at the sc2 camera), and sparse pebbles.
- Desert light (returned to the stage): sun 0xfff0d8 × 1.35 from (−0.83, 0.50, −0.25) (30° high, upper left
  of the default view: shadows fall down-right), ambient 0xa89c8c × 1.0, fill 0x6688aa × 0.25. SPEC 1.12
  suggested sun 1.9 / ambient 0.65 / fill 0.35; with those a shadow on sand is 0.37–0.40 of lit sand, the
  GIF's is 0.56–0.6 (f000: lit sand (130–150, 100–118, 70–85), shade (68–92, 56–73, 45–56); unit shadows on
  the slabs ≈ 0.5–0.57). The total lit level (≈ 1.44, 1.37, 1.29 on flat ground) is close to SPEC's 1.5.
- No new image files: everything is the shader, the three existing maps and hash noise.

### Scorch decal (`groundFx.js`, layer `ground`, replaces `decal`)
- One mesh of 32 ground quads (1 draw call, 1 RawShaderMaterial program, renderOrder 1, polygonOffset),
  made in `createLayer`; a 512 × 32 RGBA angle-profile texture (one row per slot, written at the impact).
  Everything else is evaluated on the GPU from the slot's (x, z, t0, burn) and `uTime`.
- Shape:
  - Core: a lobed core of 19 ± 1.8 u, plus lobes of order 1–3 of 2.6 u.
  - Main spikes: root width 2.6–4.4 u, along `C.spokes(seed)` with CORE's count rule
    (`round(lerp(14, 20, hash(seed, 300)))`, 10 on LOW). Each reaches 1.3x as far past the core as CORE's spoke end + 2.5 u.
  - Small spikes: 5–9, reaching 24–28 u.
  - Hairs: 120, each lerp(1.5, 9, hash^2) u long, so most are short and a few are long.
  - Spikes keep most of their density along their length (pow 0.7).
  - Texture: granular soot (grain 0.85, contrasty specks of 0.5–1.4 u; a third as strong in the core), a
    mottled core, and broad faint radial streaks (19 and 31 per turn, 0.84 + 0.32 b).
- Timing: rim halo from +160 ms (0.55 at +320, 1 at +1000), edge radius 0.62 → 1 over +160…+1000, core
  fills +500…+1500 (under the column, full as it dies), held 15 s, faded over 12 s.
- Darkness: the decal is unlit. It blends toward (0.12, 0.095, 0.075) at the core and toward a warmer
  (0.19, 0.14, 0.10) in the fringe. Soot cover `aCore` 0.53 inside 0.45 R0, blending to `aMax` 0.43 by 0.9 R0
  and in the spikes. On the slabs from +3000 to +15000 the centre's luminance ratio is 0.55 (29 px box;
  15 / 41 px: 0.58 / 0.545). SPEC 3.7 allows 0.55–0.70; the round-4 judge asked for about 0.5.
- Overlaps never stack: each fragment evaluates every live mark at its point; only the darkest draws.
- Crater glow (1.0, 0.43, 0.08) × 2 → 0 by +2000 inside r 12 (veins and specks). Napalm: a 26 u char and
  ember specks while it burns.

## Measurements (f000 vs ours at `--anchor 1 --times -280`)
| Sample | GIF | Ours |
|---|---|---|
| slabs | (148–167, 126–152, 104–137) | (158, 139, 118) |
| lit sand | (130–150, 100–118, 70–85) | (137–142, 107–111, 75–78) |
| shade on sand | (68–92, 56–73, 45–56) | (87–90, 75, 60–62) (before the last light change) |
| badland rock | (84, 70, 58) | (83, 70, 58) |
| groove | dark (119–136, 109–119, 102) + bright (211, 183, 174) | sunlit wall ≈ 1.36×, shaded wall ≈ 0.56× of the slab |

## Requests
- **CORE:** the decal's main spikes use your spoke rule `n = low ? 10 : round(lerp(TL.SPOKES.n[0], TL.SPOKES.n[1], hash(seed, 300)))`
  and `r1 = lerp(TL.SPOKES.r1[0], TL.SPOKES.r1[1], len)`. If you change either, tell me (or move the rule to
  `timeline.js` / a shared helper) so the spikes keep lining up.
- **INTEGRATION:** nothing needed; `setTheme`/`DEFAULT_THEME` follow integration.md section 5.

## Refine round 2 (2026-11-15, 16:35–17:05)

Captures are in `C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/build/ground/r2/`:
- `base_*`: the round-1 wips swapped in.
- `live_*`: the round-1 live files.
- `green/`: the load test.
- `pub/`: the published tree.

The round-1 files are backed up in `scratchpad/build/ground/backup/`: `ground.wip.0656.js`, `groundFx.wip.0652.js`,
`ground.live.0340.js` and `groundFx.live.0332.js`.

### Changes
1. **Decal edge (`groundFx`):**
   - Hair length is now `lerp(1.5, 9, hash^2)`. It was a uniform 1.5–10.
   - Granular soot in the fringe: two value-noise octaves with mean 1 and weight 0.7.
   - Spikes keep their density further out: the falloff exponent went from pow 1.3 to pow 0.7.
   - Radial streak contrast is lower: 0.55 + 0.9 b became 0.7 + 0.6 b.
   - `aMax` went from 0.47 to 0.43.
2. **Slabs (`ground`):**
   - Added `arcGrooves()`: one arc per 64 u cell, radius 60–150 u, 60–120 u long, drawn as a pale crest with a
     dark partner.
   - Engraved Voronoi borders went from 60 % to 30 %, so the arcs replace half of them.
   - Grit, on HIGH only: value noise at 1.1 u and 2.6 u, amplitude 0.14, faded by wpp.
   - `D_PLATE` (0.440, 0.426, 0.414) became (0.430, 0.410, 0.392).
   - `D_SAND` (0.40, 0.325, 0.242) became (0.416, 0.338, 0.251).
3. **Published** both wips after a green run. They also carry the round-1 wip work: the stone pad, the
   smoother sand, the wider curb, the lobed decal and the warmer fringe.

### Evidence (before -> after)

**Core luminance ratio at +3000.** I divided the decal frame by the same frame captured with `--fxoff ground,old`,
using a 29 px box at the centre. `--fxoff ground` alone is not a valid reference, because the legacy decal then
draws.
- Round-1 wip: 0.60 (range 0.59–0.61).
- Now, on the live tree: 0.635 (range 0.63–0.65). The target is 0.60–0.68.

**Slab luminance SD** in the frame at -280:
- At the judge's box (100,450, 80 x 80 px), the old live file gave 6.8 and the round-1 wip 5.8.
- Now that box gives 18.5 raw at our px and **13.3 after a 2x box downsample to GIF px**. The other slab boxes
  give 12.2–12.6 at GIF px.
- The target is 11–13 at GIF px. The GIF itself gives 15–16, dithering included.
- Raw at our px the boxes give 16.5–18.5, mostly from places where grooves cross. In 10-GIF-px blocks between
  the lines the median is 8.8; the GIF's is 8.6 with its dithering.

**SPEC 3.11 samples on the live tree.** Every sample is within ±12 of SPEC's ranges.

| sample | `--cam sc2old --anchor 1 --times -280` | sc2 cam |
|---|---|---|
| plates | (152–171, 131–156, 113–140) | (152–165, 132–148, 115–129) |
| sand | (131–161, 100–125, 72–86) | (141–151, 109–116, 76–82) |
| shade on sand | (71–85, 55–65, 40–48) | (90–97, 70–75, 51–54) |

**Sheets:**
- `r2/pub/cmp_late.png`: compare.ps1 against f16, -280..3000.
- `r2/pub/decal_before_after.png`: the decal at +3000, the round-1 live star beside the new decal.
- `r2/pub/slab_before_after.png`: the slabs at -280, polygon seams beside arcs and grit.
- `r2/cmp_a1.png`.

**Load test before publishing.** Both wips were swapped in with the live column. I ran lvl, LOW, squadron,
toss, side, close, napalm and the grass theme.
- Every run exited 0 with no page errors.
- The program count stayed constant: 25 on HIGH, 42 on LOW. The G theme switch added no program.

**After publishing, with no swap.** lvl, lvlf, LOW, sq, close, old and old2 all exited 0.

`test_accuracy` and `test_smoothness` both PASS.

### Known gaps and notes
- 30 % of the slab borders are still straight Voronoi edges. The arcs are placed at random per cell, while the
  GIF's lines come in families of near-parallel sweeps.
- The decal keeps the SPEC's tuned-down darkness (0.55–0.70). The GIF's soot is far darker (0.25–0.32) and
  wider, because marks from 4 strikes overlap.
- Drive C: was full (0 bytes free) at about 17:00. One capture died with ENOSPC; the retry passed.
- There are 130 leftover Chrome profiles in `%TEMP%/ps-harness-*`, made by INTEGRATION's harness. I did not
  delete them, because other agents may have runs in progress.

## Refine round 3 (2026-11-20, 14:35–15:06; resumed after the 11-16 session ended mid-fix)

Captures and sheets are in `F:/claude_tmp/ground_r3b/`, not in the scratchpad: drive C: was full (11 MB free,
one capture died with ENOSPC), so this round wrote its frames to F: and ran the harness with
`TEMP=TMP=F:/claude_tmp/tmp` (Chrome's profile goes to `os.tmpdir()`). I moved my own 24 MB of round-3 captures
off C:. Backups of the files this round replaced: `F:/claude_tmp/ground_r3b/backup/ground.live.1657.js`,
`groundFx.live.1654.js`. The unpublished 11-16 wip (`ground.wip.js` 14:02) is kept as
`F:/claude_tmp/ground_r3b/ground.wip.1402.js`; this round built on it.

Judge (impact lens, low): the slabs had crisp black hairline polygon seams with bright edges and warm blotchy
stains, where the GIF's slabs are smooth light grey with soft pale engraved arcs in near-parallel families; the
decal's 260 hairs read as a sea urchin.

### Changes (published 15:02 and 15:05; `ground.js` = `ground.wip.js`, `groundFx.js` = `groundFx.wip.js`)
1. **Slab lines (`ground.js`, `arcFamilies()` replaces `arcGrooves()`, the Voronoi slabs and both noise-crack
   layers):**
   - **No polygon seams (30 % -> 0) and no hairline cracks** on the platforms. `slabs()` and `engrave()` remain
     for the curb blocks, the rock patches and the stone pad.
   - One family per 72 u cell (3 x 3 cells searched, each line fades out before the search bound, so none is
     cut). 7 in 10 families are **sweeps**: 3-5 concentric arcs of radius 120-360 u, 10-20 u apart, each
     60-150 u long, staggered, one in five left out, the family's tangent within 35 deg of the band, so
     neighbouring families cross at shallow angles. 3 in 10 are **tight "(" arcs**: 1-2 arcs of radius
     25-70 u, 35-80 u long, turned 55-125 deg from the band. Each line has its own strength (0.55-1).
   - Line profile: a pale crest exp(-1.4 (s/w)^2), w = 0.5 u, +0.32, and a soft dark partner on the side away
     from the sun, -0.12 (the old grooves' dark wall was -0.25: **about half the darkness**). The old grooves
     were crisp smoothsteps of half width 0.5 u; the new ones are gaussians that stay visible to about
     +-1 u (**about 1.5x as wide, soft-edged**). Albedo only; a wider pixel footprint widens and dims the line.
   - Slab face: the mid-scale mottle is turned down (the 46 u-tile noise 0.10 -> 0.05, the 2.6 u grit octave
     0.45 -> 0.10 of the grit) and the grit moved to a finer 0.55 u octave (amplitude 0.22). Stains 0.07,
     grey. `D_PLATE` (0.430, 0.410, 0.392) -> (0.422, 0.404, 0.392): a touch cooler and darker.
2. **Decal (`groundFx.js`):**
   - Hairs **260 -> 120**. Main spikes **1.3x as long past the core** (`spikeLen`) and a little thicker at the
     root (2.2-3.8 -> 2.6-4.4 u); they keep CORE's spoke angles. `R_ENC` 40 -> 48, `R_QUAD` 36 -> 44 for the
     longer spikes (longest about 41 u).
   - Small spikes 10-16 -> 5-9. The radial streaks are broader and fainter (sin 41/97 per turn -> 19/31,
     modulation +-30 % -> +-16 %): the fine comb was most of the sea-urchin look.
   - Granular soot: a contrastier grain (`0.4 + 1.2 smoothstep(0.2, 0.8, gr)`, weight 0.85), a third as
     strong in the core. Darkness unchanged (`aMax` 0.43).

### Evidence (before = round-3 live frames `build/round3/lvl_*`, after = `F:/claude_tmp/ground_r3b/pub_*`, `g2_*`)
- `slab_before_after.png` (GIF f000 / before / after, the judge's left-half crop at 2x): seams and black
  hairlines gone; pale arc sweeps that cross at shallow angles plus a "(" arc; finer, less blotchy grain.
  `z4_g2.png`: GIF / published 15:02 / after at 4x.
- Slab boxes in GIF px (box.mjs, 2x downsample). GIF f000 (30,150)-(150,230): mean (155,138,125), lum SD 12.7,
  8 px block SD 7.2.
  | box | before | after |
  |---|---|---|
  | (20,205)-(140,285) | (162,144,128), SD 13.1, block 5.7 | (158,141,127), SD 10.7, block 3.8 |
  | (120,180)-(240,240) | (159,137,121), SD 10.5, block 4.4 | (159,138,124), SD 7.8, block 2.9 |
  The mean is closer to the GIF and less warm (R-B 31-35 vs the GIF's 30). The block SD (mid-scale blotch) went
  down; the remaining SD is the fine grit and the lines. The GIF's own per-pixel SD includes its dither.
- `decal_before_after.png` (f109 / before / after at +3000, 3x): fewer, thicker, longer spikes and a granular
  fringe instead of the fine comb. `sheet` frames: `cmp_pub.png` (compare.ps1 vs f16, -280..3000).
- **Core luminance ratio at +3000** (29 / 15 / 41 px boxes at the impact, against the same frame with
  `--fxoff ground,old` and the same terrain): **0.635 / 0.663 / 0.631** (before: 0.656 / 0.676). Inside the
  0.60-0.68 bar; the decal stays secondary.
- Load checks on the published tree, no swap: level (HIGH), LOW, squadron x5, toss, napalm, grass theme
  (`--eval "game.stage.setTheme('grass')"`), close and side cams (with the swap): every run exit 0, no page error;
  programs 25 -> 25 (HIGH), 42 -> 42 (LOW). `test_accuracy` and `test_smoothness`: PASS.

### Known gaps
- Our slab band is narrower on screen than the GIF's at this spot (the band's wobble narrows it near the
  target), so fewer lines are in view than in f000. Layout was not part of this fix.
- The decal's main spike count is still CORE's spoke rule (14-20), so the mark has more spikes than SC2's
  8-12 thick ones; changing that means changing CORE's spokes too.
- The GIF's soot is far darker (0.25-0.32) because 4 strikes overlap; ours stays at the SPEC's tuned-down 0.63.

### Requests
- **Everyone running captures:** drive C: is full (about 300 MB free after this round). Set
  `TEMP`/`TMP` to a folder on F: for capture.mjs, or clear old `%TEMP%/ps-harness-*` profiles.

## Refine round 4 (2026-11-20, 16:02–16:22)

Captures and sheets are in `C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/build/ground/r4/`
(called `$G` below; drive C: had 11 GB free, the harness ran with `TEMP=TMP=F:/claude_tmp/tmp`). Backups of the
files this round replaced: `$G/backup/ground.live.1505.js`, `$G/backup/groundFx.live.1502.js`. Prefixes: `b` / `bref` =
the live tree before this round (`bref` = `--fxoff ground,old`), `w1` / `w1ref` = both wips through `--swap`, `pub*` =
the published tree with no swap.

Judges (both low):
1. Impact lens: the desert sand has large soft dark blotches, 60-120 GIF px across, that read as smudged cloud noise;
   the GIF's sand is a uniform fine-grain tan. Fix asked: halve the low-frequency term, add a 1-2 GIF px grain (±6 lum).
2. Scary lens: the scorch scar seems to fade within about 3 s (ratio 0.33 at +1600, 0.56 at +2500, 0.65 at +3000).
   Fix asked: hold the core at about 0.5 from 1.5 s to 8 s, keep the spiky edge within 1.2x the base-lobe diameter.

### Changes (published 16:15; `ground.js` = `ground.wip.js`, `groundFx.js` = `groundFx.wip.js`)
1. **Sand (`ground.js`, `desertGround()`):**
   - The broad terms are at half strength: the `nA.g` tone `0.94 + 0.12 g` → `0.97 + 0.06 g`, the dark patches `dk`
     (nA.r, 40-80 u) `mix(1.04 → 0.80)` → `mix(1.00 → 0.88)` (centred 2 % lower, so the mean tan is unchanged), the
     wind streaks `0.10` → `0.05`.
   - A fine grain on HIGH: value noise at 0.5 u and 1.0 u cells (1 and 2 GIF px at the sc2 camera), weights
     0.5 / 0.5, amplitude 0.21, each octave fading with wpp like the slab grit (no aliasing when zoomed out or at the
     far edge). LOW keeps no grain (as the slabs), but gets the halved blotches.
   - Plates, curbs, cracks and the pad are untouched (the slab boxes give identical statistics, below).
2. **Scorch (`groundFx.js`):**
   - The centre is darker: soot cover `aCore` 0.53 inside 0.45 R0, blending to the old `aMax` 0.43 by 0.9 R0. The
     spikes, the hairs and the edge radius are unchanged.
   - The core fills over +500…+1500 (was +1900), so it is at full darkness as the column dies.
   - Held 15 s, faded over 12 s, as before (SPEC 1.7.3). This is longer than the judge's 8 s hold + 10 s fade; I kept
     SPEC's timing because it holds the scar longer, which is the point of the fix.

### Evidence (before -> after)
**Sand statistics** (`$G/sandstat.mjs`, our frame at -280 box-downsampled 2x to GIF px; fine SD = pixel minus its
3x3 mean; blotch SD = SD of 8x8-px block means after removing a plane fit). Clean sand boxes only (no curb, shadow
or pad):

| box (GIF px) | before: rgb, fine SD, blotch SD | after: rgb, fine SD, blotch SD |
|---|---|---|
| (5,20)-(100,70) | (146,113,79), 1.19, 6.64 | (145,113,79), 3.32, 3.53 |
| (310,250)-(400,320) | (148,114,80), 1.58, 9.47 | (148,115,80), 4.33, 7.45 |
| (425,290)-(520,326) | (143,110,77), 1.52, 6.91 | (142,110,77), 4.18, 3.65 |
| (0,0)-(100,18) | (146,113,79), 1.18, 5.34 | (144,112,79), 3.46, 2.80 |

GIF f000 sand: blotch SD 3.0-5.4 on even sand; fine SD 7.7-8.3, which includes the GIF's palette dither. The mean
colour did not move (SPEC 3.11 lit sand (130–150, 100–118, 70–85) still met). The (310,250) box keeps 7.5 from the
curb's contact shade along its top edge. Slab boxes (20,205)-(140,285) and (120,180)-(240,240): identical before and
after ((158,141,127) SD 6.16 / blotch 4.15; (158,137,123) 4.60 / 5.42).
Sheet: `$G/sand_before_after.png` (top: the judge's zoom, GIF f000 / before / after; bottom: full frames).

**Scorch centre luminance ratio** (`$G/ratio.mjs`, 15 / 29 / 41 px boxes at the impact (387, 339)). "vs clean" = the
frame over the `--fxoff ground,old` frame at +16000 (clean ground), which reproduces the judge's numbers;
"decal only" = the frame over the `--fxoff ground,old` frame at the same time.

| t (ms) | before, vs clean (29 px) | after, vs clean (15 / 29 / 41 px) | after, decal only (29 px) |
|---|---|---|---|
| 1600 | 0.333 | 0.321 / 0.323 / 0.322 | 0.932 (under the smoke) |
| 2000 | 0.371 | 0.360 / 0.354 / 0.348 | 0.806 |
| 2500 | 0.568 | 0.532 / 0.497 / 0.488 | 0.570 |
| 3000 | 0.634 | 0.584 / 0.550 / 0.545 | 0.550 |
| 3700, 8000 | 0.634 | 0.584 / 0.550 / 0.545 | 0.550 |
| 16000 (fading) | 0.665 | 0.619 / 0.588 / 0.583 | 0.588 |

From +2500 to +15000 the scar now holds at 0.50-0.55, where it rose to 0.63-0.65 before. The +1600/+2000 values are
the column's smoke and CORE's spokes, not the decal. I kept the centre at SPEC 3.7's floor (0.55) rather than the
judge's 0.5.

**Spiky edge** (`$G/extent.mjs`, per-pixel ratio map at +3000, bbox and per-ray reach in GIF px): the edge did not
move. At 0.9: 117 x 92 before and after. At 0.8: 105 x 79 before and after. Only the inner thresholds grew: at 0.6
the area went from 259 to 1081 GIF px². The base lobe's lit width is 77-78 GIF px in ours at +360/+480
(lum > 165; GIF f025 80 px); its model diameter is 42-46 u = 85-93 GIF px. The 0.8 contour (105 px) is within 1.2x of
the model diameter (102-111 px), and 1.35x the lit width.
Sheets: `$G/s3.png` (before / after at +2000, +2500, +3000, +8000, crop at the impact), `$G/cmp_lvl_after.png`
(compare.ps1 vs f16, -280..3000), `$G/cmp_lvl_before.png`.

**Load checks** (both wips swapped, then the published tree with no swap): level anchor 1 and 4, LOW, squadron x5
(to +6000: five scars, overlaps not stacking), close, side, toss, grass theme (`--eval "game.stage.setTheme('grass')"`).
Every run exited 0 with no page error. Programs stayed 25 -> 25 on HIGH and 42 -> 42 on LOW. The published frames at
-280 and +3000 are byte-identical to the wip frames. `test_accuracy` and `test_smoothness`: PASS.

### Known gaps
- The GIF's grain is coarser and has chroma speckle from its 256-colour dither; ours is a luminance grain and its fine
  SD (3.3-4.3) stays under the GIF's 7.7-8.3. I did not add a fake dither.
- Sand blotches on LOW are halved but LOW has no grain (as on the slabs).
- From +2500 to +3000 the mark still loses CORE's crisp dark spokes (TL.SPOKES fades to 0 by +3000). Our spikes are
  softer and lighter (0.85), so the starburst reads weaker once only the decal remains. Darker spikes would push the
  visible edge past the judge's 1.2x bound, so I left them.
