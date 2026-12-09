# COLUMN: notes

Owner: COLUMN. The files are `js/vfx/billows.js` (the `column` layer) and `js/vfx/timeline.js` (the shared key tracks).
The `.wip.js` copies are the work files. The live files are byte copies of them, swapped in only after a clean capture set.

## 1. What the layer draws

The layer draws the whole SC2 fire column, from 0 ms until it dies:

- **The body.** A world-vertical gourd / bottle standing on the impact point: a fat ground ball, a waist, and a head about 0.6-0.65 x the ball's width (round 4). It appears at about 92 % of full size in the first frame.
- **The colour sequence.** HDR white to about +240 ms, torn by +320–400 ms. Then cream, peach (to about +800 ms) and saturated orange (to about +1240 ms). Then it crashes to red-brown (+1280–1440 ms) and dark (+1600 ms).
- **What it leaves.** Dead dark smoke (gone by +2880 ms) and the dark base ring (m3 P1).
- **The early glow.** A white-hot additive glow for the first 380 ms.
- **Napalm.** Napalm's lingering fire, when `ev.napalm` is set.

How it is built (details are in the file header):

- Each strike has about 230 immediate-mode sprites; LOW keeps every other one.
- Every sprite is a closed form of render time and `ev.t0`, with per-sprite constants from `hash(ev.seed, i)`.
- Sprites sit inside an envelope made of three lobes joined by a smooth max, plus a spine: the ball, the neck and the cap (`TL.COLUMN`).
- Each sprite is placed twice, once in the young shape and once in the settled shape (`TL.COLUMN.late`). It morphs between the two over `TL.COLUMN.morph` (round 4: 0.85 settled at 0 ms, fully settled at +160, so the outline holds from +80).
- Colour is the FIRE ramp driven by a temperature `T`:
  - `T = heatAt(ms, h) - skin * skinW * SKIN(/SKIN_RIM) * shoulder - grad + jitter`
  - `heatAt` blends `HEAT_BASE` and `HEAT_CAP` with `h' = sstep(0, 0.6, h)`.
  - `HEATK` sets the contrast of the atlas lumps and creases.

## 2. Tracks in timeline.js that COLUMN owns (current values)

| track | value | notes |
|---|---|---|
| `COLUMN` young | ball d 42 y 8 ry 19; neck d 14 y 27 ry 8, spine 14; cap d 16 y 54 ry 16; whiteTop 62, top 71 | round 4 (was neck 18 / spine 16, cap 22 y 56 ry 19, whiteTop 70, top 76) |
| `COLUMN.late` (settled) | ball d 46 y 3 ry 13; neck d 15 y 23 ry 7, spine 14; cap d 18 y 54 ry 16 | morph [[0,0.85],[160,1]] (round 4; was neck 16, cap 27 y 51 ry 20, morph +240..+440) |
| `COLUMN.rise` | [[0,0],[280,0],[800,5],[1600,7]] | was 8 / 9 |
| `HEAT_CAP` | 1.13 / 1.05 / 0.98 / 0.92 / 0.87 / 0.80 / 0.75 / 0.71 at 120 / 180 / 240 / 320 / 400 / 480 / 560 / 640; 0.63 / 0.60 / 0.57 / 0.545 / 0.505 / 0.47 / 0.37 at 800 / 880 / 960 / 1040 / 1120 / 1200 / 1280 | round 4: cools faster from +480 (with the lump anchor, 8.2); still crashes after +1240 |
| `HEAT_BASE` | 1.22 / 1.12 / 0.975 / 0.95 / 0.925 / 0.90 / 0.83 / 0.70 at 100 / 160 / 240 / 320 / 400 / 480 / 560 / 640; tail unchanged | round 4: small nudges that keep the white-px bars; the ball still dies 0.3–0.4 s before the cap |
| `SKIN` | [[0,.42],[160,.40],[240,.30],[320,.12],[400,.10],[640,.08],[1000,.05]] | body shells; round 3: flat from +320 |
| `SKIN_RIM` | the old full track, 0.80 → 0.05 | silhouette rim and the crown's top only |
| `SKIN_BALL` | [[0,.62],[160,.58],[240,.42],[320,.16],[400,.07],[640,.06],[1000,.05]] | round 3, new: the ball's shells |
| `HEATK` | [[0.1,.7],[0.25,.7],[0.4,.7],[0.5,.68],[0.6,.62],[0.7,.52],[0.8,.38],[0.88,.24],[0.95,.13],[1.05,.1]] | round 4: deeper creases in the orange phase (T 0.25–0.8) |
| `CRUST` | [[480,0],[580,1],[1100,1],[1250,0]] | round 4 (crust alpha; on from +580) |
| `SMOKE_RING` | n 24, r [22,28], w [[160,12],[600,20],[2000,26]], rgb (0.10,0.08,0.07), a [[120,0],[240,0.28],[1000,0.28],[2500,0]] | round 3: was r 13–17 (hidden inside the ball) |
| `DEAD.cover` | 0.55 | was 0.45 |

## 3. Tools (scratch, not part of the app)

The tools are in `<scratchpad>/build/column/r2/`:

- `profile2.mjs`: the judges' per-row white / fire px.
- `bands.mjs`: band colours, capBox and neck.
- `prof3.mjs`, `prof3c.mjs` (chroma mask) and `prof3t.mjs` (bright px in the top band).
- `neckmap.mjs`, `rowdump.mjs`, `crops.mjs`, `tile.mjs`, and `side2.mjs` (side ruler).
- `run.sh <dir> col,side,a4,full`: wip captures through `--swap`.
- `verify.sh <dir> [1]`: the round's capture set (lvl, sq, low, side, close, col, a4, toss).
- `mkdbg.cjs`: regenerates `js/vfx/billows.dbg.js` from the wip. It adds debug hooks that `exp.sh` drives with `--eval "globalThis.__colDbg={groups:[...],noGlow:1,col:{...}}"`, so you can isolate sprite groups or try a shape without editing the wip.
  - `billows.dbg.js` is never loaded by the app. Only `--swap` serves it.

## 4. Refine round 2 (2026-11-15)

### 4.1 State found

- **First part of the round (16:36–17:20).** At 16:36, the 06:55 wip was copied over the live `billows.js` / `timeline.js`, so the stub was already gone. A first COLUMN pass then worked on the wip until 17:19 (the snowman envelope, the SKIN/SKIN_RIM split, the death tracks), but it never swapped that work in and never wrote these notes.
- **This pass (21:10–22:00):**
  - It swapped that wip in at 21:14 after a clean capture. At that point, live showed the snowman with 192 HIGH / 84 LOW sprites.
  - It then fixed the remaining defects below and swapped again at 21:44 and 21:55.
  - **The live files at the end are the 21:55 swap** (`cmp` equal to the wip).

### 4.2 Changes in this pass

1. **The shells no longer detach.** `place()` used to shrink a skin billow to 35 % wherever it did not fit the envelope. Those tiny discs then floated as separate beads around the ball and the neck from +300 ms, and the dark ring showed between them. Now a shell shrinks to at most 70 % (never below 3.5 u) and is then pulled in toward the axis, so it always overlaps the hot body.
2. **The ball's shell height follows the ball.** `SHELL_BALL` y now runs from 1 u to 85 % of the way up the ball. It used to be a fixed 1–22 u, which left full-size shells above the settled ball and widened the pinch.
3. **A lower, wider settled snowman** (`COLUMN.late` in section 2): the ball spreads and settles lower, and the pinch drops to about 23 u.
4. **A white phase with a white neck:**
   - Below the cap (y < 45 u), the shells' right-side (shadow) boost is 0.15 until +240 ms, then grows to 0.6 by +400 ms.
   - `SHELL_BALL` shoulders (y > 9–15 u) take only 30 % of their skin until +240 ms.
5. **The cap glow is lower.** The cap glow sprite's alpha went from 0.42 to 0.2. It lifted the top's peach to R 245+ (the GIF's peach is R 204–219).
6. **The dead smoke is darker and less brown.** `DEAD.cover` went from 0.45 to 0.55, and the FIRE ramp's T 0 stop from (48,36,31) to (46,39,36).
7. **`rise` went from 8/9 u to 5/7 u.**

**Tried and reverted:**
- Orange on the top-facing crown, or on every sprite whose top is above 62–72 u. It cut the top band's bright px from about 600 to 120–380, but it put an orange "hat" on the column, the salmon lobe the round-1 judges rejected. It also broke capBox B ≥ 145 and the white px at h 75.
- A peach left edge on the cap. It changed nothing measurable.

### 4.3 Evidence

Captures: `<scratchpad>/build/column/r2/`.

| folder | what it is |
|---|---|
| `judge_column_r2/col_*` (`build/judge_column_r2`) | the 06:55 version: what was live at the start of this pass |
| `v7` | the first part of the round's wip |
| `v17` | final; the live files at 21:55 are identical to it |

- Sheets: `v17/sheet_lvl_vs_f16.png`, `v17/sheet_lvl_vs_f67.png`, `v17/sheet_sq_vs_f16.png`, `v17/crop_col.png` and `v17/crop_a4.png`.
- `v8/crop_col.png` and `v8/crop_lvl.png` show the step where the beads disappeared.

**Fire px per row** (profile2 F mask; SC2 camera; GIF S1; target ranges are the judges'):

| row | GIF +400 / 480 / 560 / 640 | 06:55 | v7 | v17 | target |
|---|---|---|---|---|---|
| h 5 | 88 / 82 / 79 / 73 | 71 / 71 / 64 / 58 | 60 / 60 / 57 / 50 | **81 / 81 / 71 / 57** | 70–80 |
| h 35 | 49 / 44 / 43 / 34 | 64 / 63 / 59 / 55 | 55 / 52 / 47 / 45 | **64 / 58 / 54 / 49** | 35–48 |
| h 45 | 60 / 45 / 39 / 37 | 53 / 54 / 55 / 55 | 46 / 45 / 45 / 44 | **45 / 45 / 44 / 43** | |
| h 65 | 81 / 81 / 76 / 70 | 51 / 52 / 51 / 45 | 68 / 71 / 70 / 68 | **60 / 63 / 62 / 59** | 55–70 |

**White phase** (bands, +80 ms):

| metric | GIF | 06:55 | v17 | target |
|---|---|---|---|---|
| neck band orange (h 31–41) | 18 % | 41 % | **18 %** (29 % at +0, GIF 16 %) | ≤ 25 % |
| capBox (h 70–95, x ±10) | (221,180,148) | (245,179,127) | **(245,208,165)** | B ≥ 145 |
| white px at h 75 | 17 | 1 | **23** | ≥ 12 |

**Death phase** (capBox):

| ms | GIF | 06:55 | v17 |
|---|---|---|---|
| +960 | (211,145,90) | (194,119,76) | (206,140,90) |
| +1120 | (215,132,79) | (181,111,71) | (219,148,88) |
| +1200 | (208,122,78) | (172,103,68) | (213,136,81) |
| +1280 | (146,85,69) | – | (186,110,72) |

- Target at +1120–1200: about (210–215, 128–140, 78–88).
- Upper column at +1200, chroma mask (section 5): ours 64 / 57 px at h 65 / 75, GIF 59 / 50. The 06:55 version had 29 / 13.

**Run health** (every v17 run):

- Exit code 0, no page errors, and no program compiled during play: 25 → 25 (column-only 24 → 24, LOW 42 → 42).
- Volume sprites at the strike: 217 peak on HIGH, 97 on LOW.
- 0 sprites dropped.
- Squadron peak: 800 volume sprites (overlapping strikes).
- Live check after the swap: `lvl` exit 0, programs 25 → 25.

### 4.4 Status per round-2 finding

- **No live column / stub / legacy explosion running (3 findings): fixed.** Live has `replaces ['explosion','napalmFx']`. The legacy ring, the half-disc and the legacy light are gone with the stub. The squadron sheet shows 1–3 columns marching.
- **The shape is a bottle, not a snowman: mostly fixed.**
  - h 5 and h 65 are in range from +400 to +560. At +640, h 5 is 57: the ball cools to orange, and over sand the F mask stops counting it (section 5).
  - h 35 is 49–64 against the 35–48 target. The pinch is clear on screen but sits about 5 px higher than the GIF's.
  - I did not re-measure the neck on the side ruler (section 5).
- **Too much orange in the white phase: fixed** for the neck band, capBox B and white px at h 75.
  - **Not fixed:** the top band (h 81–94) still has about 600 bright px at +80–240, against the GIF's 150–230. This conflicts with the capBox and h 75 targets (see the reverted attempts in 4.2).
- **The death phase is too early: fixed.** capBox matches at +1120–1200, and the upper column is as wide as the GIF's under a background-independent mask.
- **docs/sc2/column.md was missing: fixed** (this file).

## 5. Measurement caveats

- **The F mask under-counts orange on our sand.** The mask is `white || R >= 150 && sum(rgb - background) >= 60`. Our desert ground near the impact is about (160,125,90), so saturated orange (212,133,79) differs from it by less than 60 and is not counted. The GIF's dirt is darker, so its orange is counted.
  - Over sand, the profile2 widths of a cooling column are low from about +600 ms. At +1200 our column is 68 px wide at h 70 in the image, but F counts 25–34.
  - Use a chroma mask for the orange phase: `white || R >= 170 && R - B >= 95` (`prof3c.mjs`).
- **The side ruler's pole crosses the column's right edge** (x 558–577 at 1050 px). The longest-run widths in `side.mjs` are cut there, and the additive glow inflates them before +380 ms. Use `side2.mjs` (extent, pole bridged) with `globalThis.__colDbg={noGlow:1}` through `billows.dbg.js`.
- **Round 4: the garrison troopers count as fire.** Since INTEGRATION's game.js publish on 2026-11-20, the red troopers around the impact pass the fire masks (R >= 170, R - B >= 30) and inflate `top`, widths and orange px. Hide them for column metrics: `--eval "game._infantryMesh && (game._infantryMesh.visible = false)"`.
- **capW reads 0 at +1120 / +1200.** Once the ball dies, measure.mjs's fire component no longer connects the head to the anchor row, so capW drops to 0 although the head is still on screen (the sand-mask caveat above adds to it). This was already so before round 4; read the head width from crops or `m4.mjs` there.
- **C: was full during this pass** (127 MB free, and one capture failed with ENOSPC). I deleted my own intermediate capture folders. Agents writing captures to the scratchpad should prune theirs too.

## 6. Requests

- **TEXTURES** (observation, low priority): in close-ups from +400 to +800 ms, the EXPLO and FUME cells read as a fine cellular crackle. The GIF's billows are softer, larger lumps. I compensate partly with `HEATK`.
- **TEXTURES** (round 3, medium priority): the EXPLO / FUME lumps are about half the size the GIF needs. With the sprite widths the envelope allows (15–24 u), one atlas lump shows as 4–6 GIF px at +280–800 ms; the GIF's billows are 8–11 px. Lumps about 2x larger in the atlas cells (fewer, rounder lumps per cell, same crease contrast) would give 6–10 px without bigger sprites, which would stick out of the outline. This is the remaining cause of the "popcorn" finding (7.4, item 4).
- **CORE** (round 4, information): `TL.COLUMN` is narrower (young neck d 14, cap d 16, top 71 u). `impactCore.js` reads it for its occlusion envelope, so sparks and debris near the head are hidden less than before. Check that nothing now draws in front of where the old, wider head was.
- **INTEGRATION** (round 4, information): the garrison troopers count as fire in measure.mjs (section 5). A flag or an `--eval` hook that hides them in metric captures would keep every role's numbers comparable.
- **None blocking.**

## 7. Refine round 3 (2026-11-20)

Work files: `billows.wip.js`, `timeline.wip.js`. They were published over the live files after the final capture set (v11), and a live
check with no `--swap` then ran clean (7.3). The pre-round live files are kept as
`<scratchpad>/build/column/r3/billows.live_before_r3.js` and `timeline.live_before_r3.js`.

### 7.1 Changes in timeline.js

- **White phase about 100 ms earlier.** The `HEAT_CAP` and `HEAT_BASE` keys between +80 and +640 moved down (values in section 2). The baseline's white px were about 110 ms later than the GIF's.
- **`SKIN` flattens from +320** (0.28 → 0.12 at +320, 0.10 at +400), so the body is one even cream from +320 to +560.
- **New `SKIN_BALL`** for the ball's shells: 0.62 at 0, falling to 0.07 by +400. The ball has an orange rim from the first frame and is one cream mass by +400 (no white core inside orange beads).
- **`HEATK` softer in the cream range** (T 0.7 / 0.85 / 0.95: 0.48 / 0.42 / 0.26 → 0.32 / 0.20 / 0.13). The cream phase had read as popcorn.
- **`SMOKE_RING`** moved outside the ball: r 13–17 → 22–28 u, width 12 → 20 → 26 u (+160 / +600 / +2000), rgb (0.10, 0.08, 0.07), alpha 0.28 from +240 to +1000. Before, it was hidden under the ball.

### 7.2 Changes in billows.js

- **Ball cohesion (beads, grapes).**
  - `place()` takes a minimum fit `minF`. The ball and column shells use 0.85 (it was 0.7), so no shell shrinks to a separate bead.
  - Shells slide less far toward the axis, and the ball sprites are larger (`SHELL_BALL` c0 18–24 u; `BALL` stops 7 u inside the envelope). All ball groups live 1300 ms and share the `p.ball` flag.
  - New group `BALLC` (8 sprites, y 4–12 u, r ≤ 6 u, 20–24 u wide): a solid hot centre that keeps the ball one mass from +320 until it dies.
  - The erosion threshold for ball sprites is 0.30 (others 0.42), so the ball does not break into grapes as it cools.
  - The draw order (sortBias) was redone so the ball centre sits in front of its shells and the crown sits behind the cap.
- **White-phase skin (the orange shadow flank).**
  - Each sprite's skin weight now depends on which way it faces and on the light side. Front-facing shells take a third of the rim skin, and side-on shells and the bottom row take all of it. The shadow side takes more (`sideB` is 0.3 below y 42 u and grows to 0.6 after the white tears; it is 0.6 above).
  - Early crease contrast: while `T0 < 0.75` and before +420 ms, a skin sprite's `heatK` is raised toward 0.62. The shadow flank then shows tan cauliflower creases instead of a flat orange slab.
  - Until +400, a swell of 2–5 u pushes the side-facing upper shells outward (the GIF's lumpy flank). The ball does not get it.
  - The skin drop is capped at 50 % of the heat for the crown, flank and column shells (62 % elsewhere). This removes the salmon hat on the crown and the half-orange slab on the upper column.
- **Narrower white core in the cap.** Above y 40–50 u, the hot `BODY` and `CAP` sprites stay 3.5 u inside the envelope (it was 0.5 u). The cap now has a 3–4 u skin around a narrower white core.
- **Cap crust.**
  - The crust group pokes 3–5 u past the cap (it was 1.2–2.8 u).
  - About one crust sprite in four is left out, so peach breaks show in the crust.
  - It is darker (temp 0.13 + 0.6 tj).
  - The crust shows only on the silhouette (the crown's rim, and shells by their screen offset from the axis), never on the cap's top face. This removed the dark rosette islands and a dark "knob" that came from a `FLANK` sprite.
- **Ring streaks.** Each ring sprite is stretched along its radial direction as it shows on screen (0.7 x 1.35 of its width), so the halo reads spiky.
- **Less speckle.** `s.boil` 0.14 → 0.10.

Nothing outside `billows.js` / `timeline.js` changed. No `Math.random` or wall clock is used in drawing, and no GPU resource is created after init.

### 7.3 Evidence

The files are under `<scratchpad>/build/column/r3/`:

- Captures: `v11/` (col, a4, close, lvl, low, side, sq) and `v11/sheet_lvl_vs_f16.png` from compare.ps1.
- Tiles: `v11_col.png`, `v11_a4.png`, `v11_late.png`, `zc.png` (close), `zs.png` (side), `zl.png` (LOW) and `zlive.png` (live check).
- Baseline: the judges' `judge_column_r3` captures, with tiles `base_col.png` and `base_early.png`.

**White px** (measure.mjs, column-only, anchor 1):

| ms | 0 | 80 | 120 | 240 | 320 | 400 | 480 | 560 | 640 |
|---|---|---|---|---|---|---|---|---|---|
| before | 4764 | 5536 | 5685 | 4717 | 3117 | 2413 | 1230 | 437 | 149 |
| after (v11) | 4621 | 4325 | 4229 | 3004 | 1977 | 893 | 230 | 31 | 1 |
| GIF S1 | 3553 | 3831 | 3739 | 2572 | 1842 | 1000 | 343 | 137 | 18 |

- The SPEC 3.1 bars pass from 0 to +480. +240 is at the bar (3004 against ≤ 3000), and +560 is under it (31 against 50–350).
- White width of the ball (profile2.mjs, h 5 px, white / fire px) at +80 / 160 / 240:

  | | +80 | +160 | +240 |
  |---|---|---|---|
  | before | 71 / 105 | 65 / 104 | 48 / 92 |
  | after (v11) | 56 / 101 | 36 / 83 | 22 / 78 |
  | GIF | 45 / 97 | 41 / 93 | 20 / 85 |

  The white ball is still about 25 % wider than the GIF's at +80, and close to it from +160. Its outline is 8–10 px narrower than the GIF's at +160–240.
- Not fixed: the cap's top keeps too much white at +80–160 (h 75 px: 40 / 33 px against the GIF's 17 / 21; h 85 px: 24 / 19 against 0).

**Band colours** (bands2.mjs, white % / orange % for the ball, neck, upper and top bands):

- +0: ours 61/3, 51/30, 48/45, 23/63; GIF 69/24, 75/10, 30/57, 0/92.
- +480 (ball, neck, upper): ours 5/52, 1/76, 2/84; GIF 9/61, 9/52, 1/84.
- The cap now has its orange skin in the white phase. The ball's rim is still less orange than the GIF's at +0 (3 % against 24 %).

**Dark halo** (halo.mjs). The ratio is the mean luminance just outside the ball divided by the same px before the strike; w is the halo width in GIF px:

| ms | 240 | 320 | 480 | 640 | 800 |
|---|---|---|---|---|---|
| before | ~1.0 | ~1.0 | ~1.0 | ~1.0 | ~1.0 |
| after (v11) | 0.91 | 0.81–0.83 (w 12–13) | 0.72 (w 18) | 0.68 (w 21) | 0.65–0.67 (w 22) |

- Alpha 0.42 gave 0.61–0.70 early and 0.51–0.55 late, and alpha 0.5 gave about 0.35, which is the GIF's darkness. Owner decision 6 allows at most half of it, so alpha stays at 0.28.

**Orange px** at +480–720: 6174–7253 against the 3500–6000 bar. The baseline was already over (5778–6662). The extra comes from the cap's cream-peach skin, which the judges asked for.

**Run health** (every v11 run and the live check):

- Exit 0, no page errors, and no program compiled during play: 25 → 25 (column-only 24 → 24, LOW 42 → 42, squadron 25 → 25).
- Live check after publishing (`r3/live/`, no `--swap`): lvl and LOW exit 0, 0 page errors, programs unchanged, no stale-wip warning.

**Visual** (close, side, LOW, squadron):

- The ball is one cohesive mass from 0 until it dies, with a spiky grey halo from +240.
- The shadow flank is tan cauliflower at 0–240, the body is even cream at +320–560, and the crust sits on the top-right outline at +560–960.
- The bottom-up death is unchanged: the ball is dark at about +960, the cap stays orange to about +1200, and smoke takes over by +1600.

### 7.4 Status per round-3 finding

1. **The white phase lacks the orange shadow-flank skin, and the contrast schedule is reversed: partly fixed.** The flank has tan-orange cauliflower skin at 0–240 and flattens to cream from +320. The ball's rim is still paler than the GIF's in the first frames (band orange 3 % against 24 % at +0).
2. **White lasts 100–120 ms too long and the ball is 20 % too wide: mostly fixed.** White px pass the SPEC bars from 0 to +480 (+240 is at the bar, +560 slightly under it). The white ball matches the GIF's width from +160 but is still about 25 % wider at +80, and the cap's top holds too much white at +80–160 (7.3).
3. **Bead necklace / bubbly ball from +320: fixed** (minimum fit, shorter slide, `BALLC`).
4. **Popcorn / bubble-wrap texture at +280–800: partly fixed.** Softer `HEATK`, less boil and larger sprites remove the speckle, but a lump is still 4–6 GIF px against 8–11. The atlas lump size is the limit (see Requests, TEXTURES).
5. **The ball falls apart into grapes from +360: fixed** (erosion threshold 0.30 for ball sprites, longer life, `BALLC`).
6. **The dark soot halo is missing: fixed at alpha 0.28.** r [22,28] and the width track are as requested. Alpha is 0.28 instead of 0.5 because 0.5 matches the GIF's full darkness (luminance ratio about 0.35), and decision 6 caps us at half of it. The ratio is 0.65–0.83 from +320.
7. **The P1 dark base ring should start at +200, spiky, ratio 0.65–0.75: fixed.** The ring fades in from +120 and is visible from +240; the white glow covers it before that. It is spiky (radial streaks), and its ratio is 0.72–0.65 from +480.
8. **Cap crust missing / rosette of dark islands: partly fixed.** The rosette and the dark knob are gone, and a broken dark crust sits on the cap's top-right outline at +560–960. It is still thinner than the GIF's 5–8 px.

### 7.5 Deviations from the judges' notes

- **The neck stays white early.** A full orange skin from frame 0 made the neck band 30 % orange. The GIF S1 neck band (h 25–45 px) is 75 % white and 10–18 % orange at +0–120. So the neck's shadow boost starts at 0.3 and grows only after the white tears.
- **Ring alpha is 0.28, not 0.5** (owner decision 6; the numbers are in 7.3).
- **C: was nearly full again** (0 MB free at one point, and an edit script was truncated). I deleted my own obsolete capture folders (`column/r0`, `v10`–`v12`, `s4`, `r2/live0`, `r3/dbg`; about 250 MB).

## 8. Refine round 4 (2026-11-20)

The work files were `billows.wip.js` and `timeline.wip.js`. They were published over the live files after the v13 capture set. The pre-round live files are kept in the round's scratch folder as `billows.live_before_r4.js` and `timeline.live_before_r4.js`.

The scratch folder is `<scratchpad>/build/column/r4/` (`<scratchpad>` = `C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad`).

### 8.1 Changes in timeline.js

- **Shape: a gourd / bottle, not two balls.**
  - Young: neck d 18 -> 14 (spine 16 -> 14), cap d 22 -> 16, cap y 56 -> 54, ry 19 -> 16, whiteTop 70 -> 62, top 76 -> 71.
  - Settled: neck d 16 -> 15, cap d 27 -> 18 (SPEC 1.1.1's 18 u), cap y 51 -> 54, ry 20 -> 16.
- **`morph` [[0,0],[240,0],[440,1]] -> [[0,0.85],[160,1]].** The settled shape is there from frame 0, so the outline no longer changes from a taper into two balls at +240..+440.
- **`HEAT_CAP` cools faster from +480** (values in section 2). The crash after +1240 is unchanged.
- **`HEAT_BASE`** gets only small nudges that keep the white-px bars (0.975 / 0.95 / 0.925 / 0.90 at 240 / 320 / 400 / 480).
- **`HEATK`** is 0.62-0.7 at T 0.25-0.6 and 0.52 at T 0.7 (it was 0.32-0.42). This gives deeper creases in the orange phase.
- **`CRUST`** [[480,0],[580,1],[1100,1],[1250,0]].

**Deviation:** I did not use the judges' literal HEAT_CAP numbers (0.78 / 0.70 / 0.66 at 480 / 560 / 640; 0.55 / 0.50 / 0.46 / 0.43 at 960-1200) or "HEATK 0.5".
- Those values assumed the old colour normalisation. With the lump anchor (8.2), they made the cap 10-30 RGB too dark and too saturated.
  - v2 had h65 at +640 at (218,142,83), against the GIF's (235,187,133).
  - Its cap box had 30 % dark px, against the GIF's 16-19 %.
- So the track sits 0.01-0.05 higher. It is tuned to the GIF's cap-box colour, SD and dark % (8.3), not to the literal keys.

### 8.2 Changes in billows.js

- **Colour normalisation is anchored at the lump heat as the column cools.** The anchor blends from `gRef` at T0 1.0 to `G_LUMP` = 0.5 at T0 0.8.
  - Before, a texel at the visible mean heat `gRef` (0.295) showed the track's colour. A higher contrast therefore pushed the lumps to white instead of darkening the creases. v1 had white px of 1045 / 274 at +480 / +640, against the GIF's 343 / 18.
  - Now lumps show about the track colour and creases go dark. The white phase keeps the old anchor, which its timing was fitted with.
- **Head geometry.**
  - Above y 40 u, the BODY, CAP, SHELL_COL, FLANK and CROWN sprites are 9-14 u wide (they were 13-22).
  - The head's hot BACK sprites stay 3 u inside the envelope.
  - FLANK spans y 44-64 u with a 1-2.5 u poke. SHELL_COL spans y 22-62 u.
  - BODY and CAP sit 0-2.5 u off the axis (hashed per sprite). When they were all on the axis they drew a regular ladder of crease arcs at +800.
- **The round-3 flank swell (2-5 u all round) is removed.** It made the young head as wide as the ball.
  - Only the shadow (screen-right) side now swells, by 2.5 u until +200 (settled by +360), under its burnt-orange band.
  - GIF S1 at +80, h 55-70 px: the white core spans dx -15..+9 and the orange band dx +12..+30.
- **White-phase top.**
  - A vertical heat cap by the sprite's upper content edge applies until +320 and fades by +640: T 1.0 at y 61 u, 0.68 at 68 u, 0.5 from 75 u.
  - It is not a skin, so there is no salmon hat.
  - From +560 the head's top (content edge above 59-65 u) runs 0.05 cooler.
- **White-phase shadow flank.**
  - The side-on and three-quarter right-side skin billows (SHELL_COL, FLANK, CROWN) at y 32-62 u blend to T 0.36-0.42 until +200..+340.
  - The lit (left) side keeps less skin until +200..+320 (side coefficient 0.55, then 0.3).
  - The additive neck and cap glows dropped from 0.6 / 0.2 to 0.15 / 0.07 (neck glow centre y 34 -> 32 u, cap glow 56 -> 52 u wide). They had washed that band to salmon.
- **Crust (CRUST group 26 -> 36 sprites).**
  - 22 sprites sit on the dome (polar 0.1-1.4 rad, from screen-right over the far side to the upper left). 14 sprites run down the shadow-side outline to the neck.
  - Each is 5-10 u wide and pokes 2.5-6 u past the envelope (2-4.5 u on the flank), with 25 % gaps (40 % on the flank).
  - Colour: temp 0.10 +- 0.025 at heatK 0.8 until +940 (GIF crust (67-76,41-58,33-40)). Then it goes back to 0.85 x the cap's heat (red-orange) by +1100.
  - Billows on the right outline cool by 0.45 x crust (was 0.5; outline threshold px 0.6-0.95).
- **Self-lit interior (the dark "eye").**
  - The interior groups (BACK, BALL, BALLC, CORE, BODY, CAP) no longer take the early-cooling 'old' offset, and their cooling jitter is x0.4.
  - The ball's interior burns 0.03 hotter from +500..+800, the head's 0.015.
- **Churn.**
  - The hot flipbook frames 0..20 play back and forth (one pass per 700 ms, about 57 frames/s, phase hashed per sprite). Before, they ran once over the sprite's whole life.
  - Per-sprite heat flicker: 0.06 sin(2 pi f t + phase), with f 7-11 Hz, from +300..+420 to +1250..+1350.
  - Rotational wobble of +-0.12 rad at 2.8-4.4 Hz, with no net drift.
  - Boil 0.10 -> 0.16 once orange. It stays 0.10 while T0 > 0.92, where a stronger boil drew white veins through the cream.
  - All of these are closed forms of t.

There is no `Math.random`, no wall clock and no GPU resource after init. Nothing outside `billows.js` and `timeline.js` changed.

### 8.3 Evidence

**Captures** (in the scratch folder):

| folder | what it is |
|---|---|
| `base/` | the live files at the start, column-only |
| `v12/` | the full set through `--swap`: lvl, lvl4, sq, side, close, low, toss |
| `v13/` | column-only, final = published |
| `live/` | no swap, after publishing |

**Images:**
- Sheets: `live/sheet_lvl_vs_f16.png`, `v12/sheet_lvl4_vs_f67.png`, `v12/sheet_sq_vs_f16.png`.
- Crops: `base_col16.png` -> `v13_col16.png` (S1, column-only); `base_c4.png` (S4).
- Zooms: `z11.png` (+80..+1040) and `z10h.png` (white-phase head).
- Side and close: `eye_side.png` (before), `eye_v4.png` (before | after), `v12_side_close.png`.

**Tools:** `m4.mjs` (rows, axis, top band, flank, cap and body boxes), `mad.mjs` (churn), `zoom.mjs`, `rowdump4.mjs`, `run.sh` and `verify.sh`. Column-only metric runs hide the garrison troopers (section 5).

**Shape** (column-only, anchor 1). capW is from measure.mjs. In m4, the head is the widest run at h 60-95 and the ball is the widest run at h -10..18.

| ms | 80 | 240 | 320 | 400 | 480 | 560 | 640 |
|---|---|---|---|---|---|---|---|
| capW before | 80 | 72 | 68 | 69 | 72 | 72 | 72 |
| capW after | 60 | 53 | 50 | 49 | 49 | 50 | 50 |
| GIF S1 (SPEC 3.0) | 66 | 41 | 57 | 50 | 60 | 60 | 45 |
| head / ball before | 0.75 | 0.88 | 0.87 | - | 0.92 | 1.00 | 1.13 |
| head / ball after | 0.57 | 0.63 | 0.64 | 0.64 | 0.65 | 0.66 | 0.70 |

- The ball is 75-79 px at +320..+560 (target 72-85).
- The top is at 98-105 px at +80..+480 and 116-118 px at +560..+720 (SPEC 95-125).

**White px** against the SPEC 3.1 bars:

| ms | 0 | 80 | 160 | 240 | 320 | 400 | 480 | 560 | 640 |
|---|---|---|---|---|---|---|---|---|---|
| after | 4106 | 4461 | 3829 | 2858 | 2154 | 788 | 232 | 80 | 23 |
| bar | >= 2500 | 3000-4500 | 3000-4500 | 2000-3000 | 1300-2400 | 700-1500 | 200-700 | 50-350 | <= 100 |

All pass.

- **White rows at h 75 / 85 / 95** (+0..+240): 14-20 / 0-4 / 0 px. The GIF has 15-20 / 0-1 / 0, and before this round we had 33-40 / 15-24 / 4-17.
- **The top 12 px band at +80..+240** is (220-227,161-167,108-111), a cream -> orange crown. Before, it was clipped white.

**Cap box** (dx +-15, h 70-105). Each cell gives the mean colour, the luminance SD and the share of dark px (L < 110).

| ms | before | after (v13) | GIF S1 |
|---|---|---|---|
| +480 | (226,194,142) / 18 / 0.3 % | (206,163,113) / 38 / 15 % | (212,177,127) / 33 / 5 % |
| +640 | (220,181,126) / 26 / 2.7 % | (194,139,90) / 45 / 18 % | (194,147,102) / 49 / 19 % |
| +720 | (220,178,121) / 24 / 2.5 % | (193,137,90) / 44 / 18 % | (193,144,98) / 48 / 19 % |
| +800 | (220,175,117) / 23 / 2.2 % | (192,128,81) / 38 / 17 % | (196,141,97) / 42 / 16 % |
| +960 | (218,162,102) / 19 / 2.0 % | (192,125,78) / 36 / 17 % | (205,138,86) / 30 / 9 % |
| +1040 | (218,157,96) / 16 / 1.9 % | (207,134,83) / 22 / 7.5 % | (209,136,82) / 24 / 6 % |

**Axis** (x - 6, 3 x 3 px):

| sample | before | after | GIF |
|---|---|---|---|
| h65, +640 | (225,188,131) | (220,160,97) | (235,187,133) |
| h65, +800 | (225,192,135) | (219,154,93) | (221,159,117) |
| h85, +800 | - | (224,184,130) | (192,138,96) |
| h85, +1040 | (224,188,131) | (222,171,117) | (215,134,72) |
| h85, +1200 | (221,169,106) | (212,133,82) | (215,121,81) |

**Right flank** (dx +12..+22, h 60-90):

| ms | before | after | GIF |
|---|---|---|---|
| +0 | (239,190,134) | (194,134,92) | (158,102,69) |
| +80 | (241,187,129) | (200,135,91) | (198,130,79) |
| +120 | (240,186,127) | (203,137,91) | (204,136,81) |

**Churn**: the mean absolute RGB difference over 80 ms in the cap box (dx +-12, h 70-100).

| frames | before | after | GIF S1 |
|---|---|---|---|
| 560 -> 640 | 5.7 | 16.9 | 22.0 |
| 640 -> 720 | 6.0 | 13.8 | 20.9 |
| 720 -> 800 | 5.9 | 14.7 | 17.3 |
| 800 -> 880 | 5.8 | 12.3 | 15.8 |

The SPEC bar is 10-25.

- **Orange px** at +480..+720: 5063-5983 (bar 3500-6000).
- **The fire component** is 0 at both +1440 and +1600. capW at +1120 / +1200 reads 0 for the measurement reason in section 5, not because the head has gone.
- **The dark eye** (`eye_side.png` -> `eye_v4.png`, `v12_side_close.png`): the dark-brown centre is gone from the side-view ball at +800 and from the head at +1200. Both are now brightest in the middle.

**Run health** (every v12 run and the live run):
- Every run exits 0 with 0 page errors.
- No program compiles during play: 25 -> 25 (column-only 24 -> 24, LOW 42 -> 42).
- The volume sprite peak is 195 (was 188; the crust adds 10 sprites), with 0 dropped.
- `test_accuracy` and `test_smoothness` PASS.
- **Live check:** the `live/` col frames (no swap) are byte-identical to `v13/`, and `billows.wip.js` / `timeline.wip.js` equal the live files.

### 8.4 Status per round-4 finding

1. **Head too wide / two balls: fixed.**
   - capW is 49-53 at +240..+640 (target 40-60, SPEC 35-65). The ball is 75-79 px, and the outline holds from +80.
   - **Deviation:** head / ball is 0.63-0.66 at +240..+560, against the asked-for <= 0.6 (the GIF's 0.45-0.65). I stopped at cap d 18, SPEC 1.1.1's value, because S1's upper body at +360..+640 is visibly wider than a 0.55 head (`z5.png`, a narrower intermediate).
2. **Clipped white reaches the top: fixed.** White rows at h 75 / 85 / 95 are 14-20 / 0-4 / 0 px at +0..+240, and the top 12-24 px are cream -> orange.
3. **Upper half cools too slowly: partly fixed.**
   - The cap box matches the GIF at +480..+1040 in mean, SD and dark %. h65 at +640 / +800 and h85 at +1200 are on target.
   - The head's front centre at h 85 is still 20-35 RGB paler than the GIF at +800..+1040. The lumps facing the camera are the atlas's hot centres, and darkening them more made the cap box too dark (v14, reverted).
4. **No dark crust or crevice contrast mid-life: fixed.**
   - From +560 the crust runs over the dome and down the shadow-side outline, near-black with gaps, and it turns red-orange from +940.
   - Cap SD is 37-45 and dark px are 15-18 % at +480..+800 (GIF 33-49 and 5-19 %).
5. **Surface too smooth and clean: fixed.** The numbers are the same as item 4. The target was SD 30-45 and dark 5-15 %. Ours is 17-18 % at +640..+800, where the GIF has 16-19 %.
6. **Surface barely boils: fixed.** MAD is 12.3-16.9 per 80 ms (target 12-20, SPEC 10-25). The motion has no translation.
7. **White-phase shadow flank too pale: partly fixed.**
   - The right-flank mean at +80..+120 is (200-203,135-137,91). The GIF has (198-204,130-136,79-81), and the target was (180-200,105-125,60-75).
   - At +0 it is (194,134,92), against the GIF's darker (158,102,69). The post-bloom around the white core keeps that band lighter in the first frame.
8. **Dark eye in the dying ball / cap (side and close views): fixed** with the self-lit interior.

### 8.5 Requests (round 4)

These are in section 6 (CORE and INTEGRATION, information only). None is blocking.
