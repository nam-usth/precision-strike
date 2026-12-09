# SPRITES: the sprite engine (`js/vfx/sprites.js`), bench and perf tool

Owner: SPRITES. Authority: `SPEC.md` 2.6 > `integration.md` > `architecture.md` 6.
Files: `js/vfx/sprites.js` (live), `js/vfx/sprites.wip.js` (my development copy; equal to the live file
whenever I publish), `tools/sprites-bench.html`, `tools/harness/perf.mjs`.

## 1. Status

The real engine is **live in `js/vfx/sprites.js`**. It has the same API and signatures as the stub
(`spec, begin, put, end, setQuality, setHdr, clear, stats`). It loads at either URL, imports nothing and
takes THREE from the constructor. Every capture I ran exits 0 with `programs == programsBefore`:
alone, with every layer's `.wip.js` swapped in, `--squadron 1`, `--quality LOW`, and the no-float path.
Both node tests print PASS.

| SPEC 2.6 / 3.10 item | State |
|---|---|
| 4 instanced batches at BATCH_CAP, created once, never reallocated | done |
| one program for all 4 batches; raw shader, so no recompile on the quality / theme / shadow switches | done; perf.mjs checks that the material's `currentProgram` is the same object after HIGH→LOW→HIGH and grass↔desert |
| premultiplied cover blend `(ONE, ONE_MINUS_SRC_ALPHA)`, out = `vec4(col·A, A·cover)` | done |
| modes BILLBOARD (content turned by rot), GROUND (`max(y, 0.05)`, long side along (cos rot, 0, sin rot)), AXIS (cylindrical, falls back to billboard along the view) | done |
| VOLUME back to front by view depth + sortBias; ties keep put order | done (stable radix sort on a fixed 1/1024 u grid, section 3) |
| atlas cells, flipbook frames, HIGH frame blending, LOW nearest frame | done (`uBlend` uniform; LOW skips the second fetch) |
| ramp lookup with heatK, ramp brightness (A × 4) | done |
| boil | done (section 2) |
| erode | done, **holes open along the creases** (section 2, deliberate change of the field) |
| pull | done (CPU, in `end()`); the sort key uses the centre before the pull |
| exact ground softness against y = 0 | done (per pixel, distance along the view ray) |
| near fade | done (per pixel, view depth) |
| uHdr 0 tone curve | done; fire stays orange (bench `hdr=0`, game with `post.ok = false`) |
| LOW | nearest frame; layers halve counts and scale sizes (their job) |
| (extra) pixel floor | BILLBOARD / AXIS quads under 1 px are widened to 1 px and dimmed by the same factor (section 2 item 0); fixes dotted, aliased sparks on LOW (no MSAA) |
| determinism | two runs of the full stack give bit-identical frames |
| no garbage per frame | 12 B/frame JS heap growth over 400 frames of 3000 sprites (stub: 5.9 KB/frame) |
| sort + upload ≤ 0.5 ms for 3000 sprites | `end()` 0.135–0.19 ms (sort 0.05 + copy/upload flags 0.09–0.11), measured with other agents capturing at the same time |
| `sprites-bench.html` | done (section 4) |
| `perf.mjs` | done (section 5) |

## 2. Exact per-pixel behaviour (what layers can rely on)

Per-instance layout (internal): six vec4 = 96 B per sprite: `iPos(x, y, z, rot)`, `iSize(w, h, mode, erode)`,
`iAxis(ax, ay, az, soft)`, `iCol(r, g, b, a)`, `iMat(cover, ramp, temp, heatK)`, `iCell(cell, frames, frame, boil)`.

0. **Pixel floor** (BILLBOARD, AXIS): if w or h covers less than 1 px on screen
   (`size · P[1][1] · viewH / 2 / depth`), it is widened to 1 px and `a` is multiplied by the ratio, so the light
   is unchanged. At the SC2 camera no current sprite is that small: frames are identical with and without the floor.
   Bench panel "pixel floor", `floor_bench.png`.
1. **Cell sample.** `cell + floor(frame)` blended with `cell + min(floor(frame) + 1, frames − 1)` by
   `fract(frame)` on HIGH; `cell + floor(frame + 0.5)` on LOW. `frame` is clamped to [0, frames − 1]
   (no wrap: loop it yourself). UVs are clamped half a texel inside the cell. **The outer 3 % of the cell
   (local u or v < 0.03 or > 0.97) is faded to 0** so deep mip levels cannot bleed the neighbouring cell
   into a small sprite's border. SPEC keeps content inside r 120/128 and long cells inside v 8–248 px,
   so real content is not touched. `cell < 0`: analytic disc `1 − smoothstep(0.15, 1, r)`, G = 1, B = A = 0.5.
2. **Coverage.** `A = a · tex.r`.
3. **Erode** (`erode > 0`): `A *= smoothstep(erode, erode + 0.2, tex.r · (0.4 + 0.6 · tex.g))`.
   - **Deviation from the SPEC 2.6 formula** (`… tex.r`). The real FUME and EXPLO cells have coverage ≈ 1 inside,
     so the SPEC formula only trims the soft rim and opens no holes. That fails the acceptance ("erode opens
     holes") and SPEC 1.1.3 ("darkens, shrinks and opens holes").
   - With G (heat: 0 in creases and in the crust), creases go first. At erode 0.5 the lumps stand apart with
     ragged holes between them; at 0.75 only the hottest lump centres remain.
   - For cells with G = 1 (GLOW, DOT, analytic disc) this is exactly the SPEC formula. For SMOKE and ROCK
     cells, whose G is a baked shade, the shaded side thins first.
   - Bench: `erode_cmp.png` (row 1 SPEC formula, row 2 this, row 3 noise B).
4. **Ground softness** (`soft > 0`, not GROUND mode): `A *= smoothstep(0, soft, d)`, where
   `d = P.y · |P − C| / (C.y − P.y)` is the distance along the view ray from the pixel P down to y = 0 (C is the
   camera). It is exact for flat ground. A pixel below the ground gives d < 0, so A = 0. A ray that never
   reaches the ground (looking up) is not faded. **GROUND-mode sprites ignore `soft`**, because they lie on the plane.
5. **Near fade.** `A *= smoothstep(1 + 0.5 w, 2 + 1.6 w, viewDepth)` per pixel. It only matters within
   about 2 + 1.6 w u of the camera (e.g. 0–5 u for w 2).
6. `discard` when `A < 0.003` (before the ramp fetch).
7. **Tone.** `shade = mix(1, tex.g, heatK)`. Ramp row ≥ 0: `T = temp · shade + boil · (n − 0.5)`, colour =
   `rampRGB(T) · rampA(T) · 4 · rgb`, with T/1.25 → u at texel centres. Ramp < 0: colour = `rgb · shade`
   (boil ignored).
   - **Boil noise**: `n = 0.5 + 0.25 sin(2π(2·tex.b + 1.6·(t + φ))) + 0.25 sin(2π(2·tex.a − 1.1·(t + φ)))`. t is the
     render time from `begin(t)`, wrapped at 20 s (1.6 Hz and 1.1 Hz both complete whole cycles there, so the
     wrap is seamless). φ = `fract(1.37·rot + 0.618·cell)` per sprite, so sprites with different rotations
     do not boil in step.
   - Amplitude: T moves by up to ±boil/2. Measured churn in the bench: boil 0.3 gives a 9–10 RGB mean
     difference over 80 ms on a static FUME frame. Boil 0.15 gives about 5; the flipbook advance adds the rest
     of SPEC 1.1.2's 10–20.
8. **uHdr 0**: the composite's tone curve (knee 0.9, white above 4) is applied to `col` per sprite before the
   output.
9. Output `vec4(col · A, A · cover)`.

**pull** (CPU, `end()`): the centre moves toward the camera by `pull` u along the ray from the camera through
the centre, and `w`, `h` scale by `max(0.05, (L − pull)/L)`, so the screen footprint stays the same. The VOLUME
sort key is computed **before** the pull, so pull never changes the order. Use `sortBias` to change the order.

**sortBias** (VOLUME only): added to the view depth for sorting; **positive = farther = drawn earlier
(behind)**, negative = in front.

## 3. CPU side

- `put()` copies 24 floats and the CPU-only `pull` and `sortBias` into preallocated typed arrays. It returns
  false when `a < 0.003` or the batch is full; full also counts `dropped` and `droppedTotal`.
- `end()`:
  - VOLUME: keys = view depth + sortBias, made finite (a NaN or infinite key becomes 0). The order comes
    from a 2-pass LSD radix sort (11 + 11 bits) on keys quantised to a **fixed world grid of 1/1024 u**,
    counted from the frame's nearest key (anything over 4096 u behind it shares the last bucket). It is
    stable, so ties keep put order.
  - Because the grid does not move with the frame's depth range, two sprites closer than 0.001 u keep the
    same order from frame to frame instead of flickering.
  - Checked against a stable reference sort on 200 random sets (0 mismatches) and by perf.mjs's in-page
    order check.
  - Then the rows are copied in that order into the GPU array, applying pull on the way.
  - Other batches: pull in place, if any sprite asked for it.
  - Then `updateRange = [0, n·24)` and `needsUpdate`, so only the used range is uploaded. An empty batch is
    hidden (no draw call).
- Merge sort vs radix, Node, 2048 random keys: 0.54 vs 0.13 ms; in the page, 0.157 vs 0.046 ms.
- `stats()` → `{ ground, volume, glow, spark, dropped, droppedTotal, sortMs, uploadMs, endMs, sortMsMax,
  endMsMax, peak: [4], quality, hdr, frameBlend }`. `sortMs` / `uploadMs` come from `performance.now()`,
  which is 0.1 ms coarse in an un-isolated page, so read the averages perf.mjs reports. `peak` is the
  highest count per batch since load (budget checks for layers).
- Only `performance.now()` for stats; nothing drawn depends on it. No Math.random.

## 4. `tools/sprites-bench.html`

A fixed camera over a sand checker. Panels:
- MODES;
- BLEND (smoke and glow at cover 0, 0.5 and 1, over a bright and a dark backdrop);
- INTERLEAVE: fire › smoke › fire on one camera ray, put near, far, middle; and an alternating fan;
- FLIPBOOK frames 0 to 31, plus one animated at 12 fps;
- ERODE 0, 0.25, 0.5, 0.75;
- SOFT / PULL: 30 u billboards at y 8 with soft 0, soft 2, and soft 2 + pull 25;
- RAMPS: 8 rows × T 0…1.25;
- heatK and boil;
- sortBias at the same depth;
- frame blend 4, 4.5, 5;
- pixel floor: AXIS sparks 0.05 to 0.4 u wide;
- NEAR FADE: an inset rendered with a second close camera, w 2 at 2, 3, 4 and 6 u.

URL options:
- `?t=` fixed time;
- `hdr=0` the no-float path through the sprite tone curve;
- `q=LOW`;
- `stress=1`: +2048 VOLUME and 952 SPARK; the overflow is counted in dropped;
- `engine=wip|stub`, `textures=wip|stub`;
- `raf=0` renders only on `__bench.frame(t)`.

Keys: Space pause, ←/→ step, Q quality, S stress, H HDR. Program count is shown (green when unchanged).
Capture: `node tools/harness/perf.mjs --bench out.png --bench-query "textures=wip&t=0.6"`.

## 5. `tools/harness/perf.mjs`

Game mode (`node tools/harness/perf.mjs [--swap …] [--quality LOW] [--legacy 1] [--skip cost,squad,micro,switch] [--json f]`):
1. a single strike;
2. squadron ×5. Both report peak draw calls, `fx.stats().ms` (median, p95, and with all 5 strikes live), the
   per-layer max ms, peak sprites per batch, and programs before / after;
3. the 3000-sprite microbench on the live engine: `end()` ms as a difference of totals over 400 frames, the
   engine timers, put cost, JS heap growth per frame (with `--expose-gc`), GPU render with vs without the
   sprites, and a back-to-front order check;
4. sprite program identity across the quality and theme switches;
5. `__cost()` from `tools/bench_page.js`.

Budgets checked: single ≤ 70 calls, squadron ≤ 85, fx p95 with 5 live ≤ 1.5 ms, `end()` for 3000 ≤ 0.5 ms,
heap ≤ 64 B/frame, order, program identity, no program change in the strikes, `__cost` compiles ≤ 0 (negative =
programs released by disposed per-strike materials, not a compile). Exit 1 on a failed budget or a page error.

## 6. Measurements (HIGH, 1050 × 658, headless Chrome, ANGLE D3D11; other agents running)

| Run | Result |
|---|---|
| live tree, stub layers, my engine | single peak 63 calls; squadron peak **89** (legacy pieces + reticles; all sprite batches empty, so not the engine) |
| every `.wip.js` layer + my engine | single peak 61 calls, fx p95 0.4 ms; **squadron peak 75 calls, fx with 5 live strikes median 0.7 / p95 1.3 / max 2.1 ms** (core 1.9 ms max, column 1.1 ms max); sprites peak G 68, V 784, Gl 118, S 327; `__cost` median 18.9 ms (load-dependent) |
| 3000 sprites (2048 V + 952 S) | `end()` 0.135 ms, sort 0.047, put ×3000 0.18 ms, heap +12 B/frame, order ok |
| stub engine, same microbench | `end()` 0.41 ms, sort 0.41, heap +5.9 KB/frame |
| switches | sprite program identical after HIGH→LOW→HIGH and theme swap; material holds 1 program |
| GPU, `__cost(700)` (16 strikes), back to back | legacy effect (`--legacy 1`): median 21.7 ms, peak 142 calls; new stack (COLUMN, CORE, TEXTURES wips + live layers + this engine): **median 18.7 ms**, peak 97 calls, compiles ≤ 0 |
| latest full-stack perf | single peak 60 calls; squadron peak 73, fx with 5 live strikes median 0.5 / p95 0.9 / max 1.3 ms; sprites peak V 758 |

## 7. Requests to other roles

- **COLUMN**
  - Erode now opens holes along the creases (section 2 item 3). SPEC 1.1.3's 0 → 0.5 is a good range;
    0.75 leaves only scattered lump centres.
  - `frame` is clamped, not wrapped.
  - The VOLUME sort key ignores `pull`.
  - Observation (not an engine issue): on the HDR path, the white core reads cream-peach. In the no-float
    path, the same sprites read clipped white (`paths.png`). The composite adds the orange bloom before its
    hue-preserving tone curve, and channel ratios like (1.0, 0.89, 0.79) display as peach. For a whiter core,
    keep the white sprites' channels nearly equal at 1.2–1.6 and the neighbours' excess small, or ask the
    orchestrator about `post.bloomGain`.
- **CORE, AIRCRAFT, GROUND**
  - `soft` fades any BILLBOARD or AXIS sprite near y = 0. Use soft 0 for sparks or embers lying on the
    ground, or lift them by `≥ soft`.
  - GROUND mode ignores `soft`.
  - The near fade only matters within ~2 + 1.6 w u of the camera.
- **TEXTURES**
  - Erode reads G: keep G = 0 in creases and in the crust, as SPEC 2.7 says.
  - Keep a ≥ 3 % empty margin at every cell border (the engine fades it).
  - Boil reads B and A as phase fields at about lump scale; low-frequency value noise works best (the
    current wip atlas is fine).
- **INTEGRATION**
  - The squadron peak of 89 draw calls on today's live tree comes from legacy pieces and reticles while the
    layers are stubs. With every wip layer it is 75.
  - Observation: `capture.mjs --quality LOW` gives impact tick 320 instead of 307. `game.setQuality` swaps
    Math.random only around the warm-up; `stage.setQuality` → `post.ensure(true)` creates render targets
    (uuid draws) before the swap, which moves the flight path. This is harmless for the camera, which
    follows the impact, but LOW and HIGH captures are not the same strike.
- **GROUND**: if the desert theme ever displaces the terrain, tell me. Softness and GROUND-mode sprites
  assume the ground is the plane y = 0.

## 8. Comparison sheet

`C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/build/sprites/fin_vs_s1.png`
shows the full stack at the 23 SPEC 3.0 times against S1 (anchor 1). The layers are COLUMN, CORE and TEXTURES
`.wip.js` plus the live ground and aircraft, all drawn by this engine. In it, sorting, blending, softness,
erosion and the HDR white all behave; the shapes and colours are the layers' work. `fin_measure.json`
holds the Appendix A metrics.

## 9. Log

- Loop 1: wip engine, bench v1, perf v1. Interleave, sortBias, blend, pull and modes are correct in the
  bench. perf found `TypedArray.sort` garbage in the stub (5.9 KB/frame); mine shows 12 B. Published.
- Loop 2: with the real atlas (textures.wip): erode opened no holes, so I made it crease-guided. Boil was too
  slow (4 RGB / 80 ms at 0.3), so I set 1.6 / 1.1 Hz (9–10 RGB). Published.
- Loop 3: merge → radix sort (sort 0.157 → 0.047 ms); order check added to perf. In-game probe
  (`--eval`, `probe_t0.png`): fire › smoke › fire stack interleaves correctly at the SC2 camera; the pull-25
  billboard is uncut. Published.
- Loop 4: radix on a fixed 1/1024 u world grid (22 bits), so near-equal depths cannot flicker. Unit test
  against a stable reference sort. Published.
- Loop 5: pixel floor (LOW sparks were dotted; now continuous). Bench panel added. Full-stack sheet,
  determinism (bit-identical), GPU `__cost` against legacy. Published.
