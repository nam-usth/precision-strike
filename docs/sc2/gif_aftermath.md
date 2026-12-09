# SC2 Precision Strike — aftermath (+500 ms to end of GIF)

Source: `F:/HH_PrecisionStrike.gif`, 525 × 329 px, 110 frames, 40 ms each. Frames are in
`tools/harness/ref/f000.png … f109.png`. All coordinates are GIF pixels, with x to the right and y down.
"+t" means ms after that strike's impact frame. The crops behind every number are listed at the end.

**Owner correction (applies to the whole document).** The explosion is mainly a **tall, bright,
white-and-orange fire column**. Black soot is a secondary layer with low weight. This document
therefore describes the aftermath as the life of that column. Soot is measured and reported in full
(section 6), but it is **not** a headline feature and nothing here recommends a big black splat.

## 0. Reference frame

| Item | Value | How measured |
|---|---|---|
| Camera | Static for the whole GIF. A static patch in the top right has a best shift of (0, 0) in every sampled frame. Control patches far from the strikes keep their brightness at 1.00 ± 0.06 of f000 (changes come only from passing fighter shadows). | `Img.Shift`, `Img8.Ratios` |
| Fighter | **48 px nose to tail, 65–68 px wingtip to wingtip** on screen (f4 and f74 agree within 2 px). Heading on screen is about 45° up and to the right. | `measured/ruler_f004_fighter.png`, `measured/ruler_f074_fighter.png` |
| Camera pitch | Owner/coordinator: about 55° below horizontal (SC2's default). The impact analyst's ground-light patch (aspect ratio 0.73) gives about 47°. Heights below are given for both. Projection factors: a world-vertical length shows on screen at ×cos(pitch) (0.57 at 55°, 0.68 at 47°). A ground length pointing away from the camera shows at ×sin(pitch). | — |
| Fighter length on the ground plane | 48 px on screen at a 45° heading ≈ **54 px** world-equivalent at 55° (58 px at 47°). Fighters fly above the ground and so look slightly larger than ground objects. The height-to-fighter ratios below are therefore a slight **underestimate**. | geometry |

Strike impact points: the centroid of the clipped-white blob (min channel ≥ 225).

| Strike | Impact frame | White centroid | White blob at +0 / +80 ms |
|---|---|---|---|
| S1 | f16 | (194, 146) | 95 × 112 / 98 × 111 |
| S2 | f36 | (236, 220) | 43 × 83 / 50 × 93 |
| S3 | f54 | (294, 151) | 47 × 84 / 78 × 124 |
| S4 | f67 (the ground already turns orange at f66) | (321, 216) | 101 × 132 (with flash) / 75 × 124 |
| S5 | f95 | (285, 56) | 34 × 80 / 35 × 89 (the GIF ends at +560 ms) |

## 1. The column: shape and size

- **It is a vertical pillar, not a streak along the ground.**
  - Its principal axis stays within ±15° of screen-vertical in every strike. Measured on S1:
    −20° at +0, +1° to +3° at +240–400, −3° to −16° at +480–1200.
  - The approach headings differ from strike to strike. S1's fighter moved from (165, 110) to
    (160, 86) between f12 and f15, which is about −10° from screen-up. S2's moved from (144, 262) to
    (187, 187) between f28 and f32, which is about +30°. Yet both columns stand screen-vertical.
  - The impact light shafts (section 4) are parallel to the column.
  - This agrees with the owner's reading and with `gif_impact.md`.
- **Shape: a gourd (snowman).** It has three stacked lobes, and the outline holds from +80 ms to the
  start of dimming:
  - **Base lobe** (sits on the ground): **65–85 px wide**. S1 x 150–232, S4 x 285–360, S5 x 255–320.
  - **Neck / middle:** 40–55 px wide.
  - **Cap** (top lobe): **35–45 px wide**.
- **Screen height, base-lobe bottom to cap top:** S1 140–150 px, S2 115–125, S3 ≈ 120,
  S4 120 (+480) → 140 (+880), S5 ≥ 123 (cut off by the top edge of the frame).
  **Typical: 120–145 px = 2.5–3.0 fighter lengths on screen.**
- **World height, pitch-corrected.**
  - The ground point sits about 0.43 × the base-lobe radius (≈ 16 px) above the bottom edge of the
    base lobe, so the vertical extent on screen is 105–130 px.
  - At 55°: 105–130 / 0.574 = 180–225 px ⇒ **3.4–4.2 fighter lengths tall** (≈ 4).
  - At 47°: 155–190 / 58 = **2.7–3.3 fighter lengths**.
  - At 60°: 4.0–5.0.
  - **Base-lobe diameter: 1.2–1.6 fighter lengths. Cap: 0.65–0.85 fighter lengths.** These are
    across-screen widths, so no pitch correction applies.
- **Footprint:** while it burns, one column is 8.7–9.8 k px of the frame (5–6 %, base-difference fire
  mask, +0 to +240 ms). This falls to 6.1 k at +560 and 4.1 k at +720 as the colour turns orange and
  the base dims.

## 2. The column: life cycle (headline)

**Bright time.** The column is white for 0.32–0.48 s. It is cream to peach until 0.64–0.8 s and
saturated orange until **1.24–1.36 s**. It turns red-brown at 1.36–1.44 s and dark at 1.52–1.6 s.
**Total bright (≥ orange) life: about 1.3 s. Total visible life: about 1.6 s.**

**It dies from the bottom up.** The base lobe goes dark about **300–400 ms before the cap**:
- S2 base RGB 135 at +960 while the cap is 212;
- S3 base 111 at +1040 while the cap is 213;
- S4 base 156 at +1040 and 74 at +1200 while the cap is still 217 at +1200.

The bright part therefore shrinks downward-to-upward. Height of the bright mask: S4 153 → 134 → 58
→ 50 → 41 px at +800 / 960 / 1120 / 1280 / 1440; S2 168 → 127 → 93 → 59 px at +800 / 1120 / 1280 / 1520.

**Rising.**
- The cap top rises only **10–15 px screen in the first 0.8 s, then holds**. S1's top moved from
  y ≈ 65 at +160 to y ≈ 52 at +800.
- Billow-patch tracking at 80 ms steps gives 1–2 px upward per step:
  - S1 cap, +480 → +1000 ms: 19 px/s;
  - S2, +640 → +1120 ms: about 12 px/s;
  - S4 and S3: 0–2 px total.
- In world terms that is ≤ 35 px/s ≈ **≤ 0.65 fighter lengths per second, and only for the first
  0.8 s**.
- There is **no sideways drift** (dx = 0 ± 1 px).

**Rolling/boiling.** The billows do not visibly roll or translate. The surface **churns in place**:
- At zero shift, the mean absolute difference between frames 80 ms apart is **10–20 RGB per
  channel** (S4 cap 9.5–18.7, S1 cap 11–29).
- Lumps brighten, darken and reshape like a flipbook, while the outline stays put.

**Texture.**
- The surface is cauliflower: several dozen lumps (≈ 40–60 visible on S4 at +720), each
  **5–8 px ≈ 0.1–0.17 fighter lengths ≈ 1/20 of the column height**.
- The outline is scalloped by 10–15 px lobes.
- Lump centres are cream, e.g. (235, 215, 175) at +720. The crevices between them are
  salmon-orange, e.g. (205, 135, 95).
- **There is no consistent directional lighting.** The column reads as self-lit: the centre band is
  0–25 RGB brighter (in G and B) than both side bands. S2 at +480: centre (227, 206, 168), right side
  (206, 185, 154). S4 at +720: left (209, 154, 111), centre (220, 166, 120), right (210, 149, 109).
  **The edges cool first.**
- **Dark crust on the outline:**
  - +600 to +1000 ms: a 3–6 px dark-brown crust **(67–76, 41–58, 33–40)** runs along the top and
    upper-right of the cap, broken by peach highlights. Clearest on S1 (`measured/rim_s1top.png`).
  - On S2–S4 it shows as dark notches 3–8 px deep in the outline (`measured/s2_grid.png` +720–880,
    `measured/ruler4_f089.png`).
  - By +960–1120 it turns red-orange again and merges into the cooling colour.

**How it fades.**
- It **darkens; it does not go transparent.** At +1440–1600 the column reads
  (70–85, 57–62, 50–55), darker than the ground under it (luminance 110–140). The fire turns into
  opaque dark smoke where it stood.
- That smoke then clears like alpha over **about 1.3 s**. The luminance ratio to bare ground at the
  S1 cap position goes 0.50 (+1760) → 0.71 (+2240) → 0.87 (+2560) → 0.95 (+2880) → 1.04 (+3200).
  The upper half of the column leaves no trace.

## 3. Timeline (upper part = cap/neck; values are means over S1–S4; S5 matches up to +560)

| ms after impact | Column upper part RGB | Column base RGB | Shape / motion | Ground glow (45–60 px out) | Shafts / jets | Embers | Smoke / soot (secondary) |
|---|---|---|---|---|---|---|---|
| 0 | (242–245, 235–238, 224–240) clipped white | white | Gourd already 75–98 % of peak size | ΔR +65…+115: (215–217, 137–162, 60–99) | full, luminance ×1.5–1.6 | – | – |
| +80…+160 | (243, 237, 235) | white | peak size: 75–100 wide × 115–145 tall | full | full | – | – |
| +240…+320 | (238–240, 227–236, 212–225) faint cream at the top | (230–236, 219–235, 200–220) | holds; cap begins to rise | full | ×1.17 at +240, **gone by +320** | first dots at +320 | dark spiky halo 5–10 px wide hugs the base lobe (from +160–240) |
| +400…+560 | cream → pale gold (218–235, 191–233, 146–217) | (226–229, 205–215, 163–184) | lumps now readable (5–8 px) | starts to fall at +480 (S4: 201, 122, 66) | – | 20–25 per strike, static | halo 10–20 px; 30 px out: ratio 0.55 at +640 |
| +640…+880 | peach-orange (216–231, 150–219, 107–189) | (211–220, 143–186, 101–141), base starts to dim | cap top +10–15 px since +160; dark crust 3–6 px on the cap rim | 171 → 115 in R | – | glowing | – |
| +960…+1280 | **saturated orange (209–218, 124–157, 77–109)** | **dark: 135 → 62–74** | bright part shrinks from below (S4 153 → 50 px) | back to bare ground by +960–1000 | – | glowing, slowly fewer | base turns to soot: 0.49 at +1120 |
| +1360 | red-orange (179–213, 81–124, 67–86) | dark | – | – | – | – | – |
| +1440 | red-brown (128–196, 86–104, 68–77) | (34–52, 31–45, 31–38) | – | – | – | – | – |
| +1520…+1600 | dark brown (61–121, 51–75, 48–63) | dark | fire gone | – | – | some remain | column → opaque dark smoke |
| +1760 | (53–56, 48–51, 46–47); 0.50 of ground luminance | (32–37, 26–36, 24–32) | – | – | – | – | smoke |
| +1760…+3200 | smoke clears to bare ground (0.50 → 1.04) | **stays 0.25–0.32** | – | – | – | a few persist to the end of the GIF | base soot persists (S1 still 0.32 at +3720) |

Colour progression in one line, cap: **white (243, 237, 235) → cream (231, 219, 185) → peach
(220, 170, 120) → orange (215, 150, 92) → red-orange (213, 124, 80) → red-brown (150, 90, 72) → dark
brown (80, 62, 54) → smoke (55, 50, 47) → cleared.** The base runs the same sequence about
0.3–0.4 s earlier and ends as soot.

## 4. Short-lived layers at the column

- **Vertical light shafts.** Thin and peach-white, at the column flank:
  - S1: x 140–170, y 40–130, several 2–4 px streaks leaning 5–10° like the column.
  - S3: a shaft ≈ 20 px wide at x 250–270, y 0–110, which runs off the top of the frame.
  - Luminance ratio to bare ground: **×1.5–1.6 from 0 to +120 ms, ×1.4 at +160, ×1.2 at +240,
    gone at +280–320.**
- **"Flame jet" at f54–f59.** A spindle 15 px wide and 50 px tall at (355, 180–232), with a white
  core (240, 235, 220) and an orange halo. Its luminance ratio is ×1.6 from +0 to +200, ×1.3 at +240
  and ×1.18 at +280, and it is gone at +320. It stands **on a Protoss unit** (pale unit at
  ≈ (350, 240)), as `gif_impact.md` also notes. It is probably a unit-hit or death effect, not part of
  the bomb. Crops: `measured/s3_jet_right.png`, `measured/s3_jet_left.png`.
- **Orange ground glow disc.**
  - Sand turns **(205–217, 131–162, 60–106)**.
  - S4, 45 px below the impact: (102, 80, 60) → (217, 137, 60). S1, 50 px south-west:
    (152, 134, 124) → (217, 162, 99).
  - It is at full strength from **−40 to +400 ms**. It then fades roughly linearly: R 201 (+480),
    187 (+560), 171 (+640), 147 (+720), 136 (+800), 115 (+880), and back to bare ground (102) by
    **+960–1000 ms**.
  - Radius: lit at 45–60 px in every direction sampled. `gif_impact.md` measures 75–90 px across the
    screen and 55–70 px up and down the screen. Size: 1.4–1.9 fighter lengths, about 0.6× the column
    height on screen.
  - **Dark radial spokes** cross the lit disc on the near (lower) rim: 6–9 visible, 15–35 px long and
    3–6 px wide. Spokes at luminance 40–60 against lit sand at 150–170 are visible from +0. They
    **outlive the glow and become the spiky edge of the soot** (`measured/s4_grid.png`, f67 → f109).
- **Embers.**
  - Dots 1–3 px across, peach-orange **(170–183, 122–133, 98–107)**.
  - About 20–25 per strike in a 110 × 90 px window (`measured/embers_s2.png`, S2 +400…+560),
    30–80 px from the base, mostly on the dark ground.
  - They appear at about **+320 ms**. They do **not move**: the same positions are found 8+ frames
    apart, and the dot at (198, 197) lasts from f44 to f109.
  - Most fade over 0.5–1 s and a few last to the end of the GIF. These are ground embers, not sparks
    in flight.
- **No small fires are left behind.** After the column dies, no flame remains at the impact point. The
  only residual light is the embers.

## 5. How overlapping strikes combine

- **A bright column is always on screen.** The bright (≥ orange) windows are:

  | Strike | Bright frames |
  |---|---|
  | S1 | f16–f47 |
  | S2 | f36–f70 |
  | S3 | f54–f87 |
  | S4 | f66–f99 |
  | S5 | f95–f109 (end of GIF) |

  Overlaps last 4–21 frames (160–840 ms). **No frame from f16 to f109 lacks a burning column.** The
  dark layers only ever appear where a column has already died.
- **Each new white fireball is drawn over the older columns.**
  - S2's white covers S1's lower billows (f36–f40).
  - S3's white covers S2's cap (f54–f58).
  - S4's white covers S3's lower half (f67–f77).
  - The older billows stay visible wherever they are not covered. There is no extra blow-out beyond
    clipped white.
- **A new strike's glow does not relight old soot 60 px away.** At (262, 262) the luminance stays at
  54–65 throughout S4's glow.
- **Soot does not stack.** Where two strikes overlap (S2's base, inside S1's fringe) the ratio is
  0.21–0.25, against 0.25–0.32 for a single strike. That is a min/max-like blend, not a multiply.

## 6. Smoke and soot (secondary layer, reported honestly, low weight)

- **Two parts:**
  - **Transient smoke** where the column stood. It clears in about 1.3 s (section 2).
  - **A persistent ground layer** at the base. It does not move (patch shift 0) and does not fade
    within the GIF.
- **Persistent layer, measured.**
  - Luminance ratio to bare ground: **0.25–0.32**, i.e. about 70 % darker.
  - RGB **(37–55, 34–47, 30–42)**, a warm near-black.
  - At the core the ground texture is not visible: correlation with f000 is 0.07 / −0.03 and the
    standard deviation drops from 30 to 8–13, so the core reads as opaque. In the fringe the ground
    shows through: correlation 0.36–0.63, ratio 0.75–0.84.
- **Timing.**
  - It starts as a 5–10 px spiky halo around the base lobe at +160–240 ms. It is 0.55 at 30 px out by
    +640.
  - It reaches 0.25–0.33 by **+1100–1900 ms**. S1's core is 0.49 at +1120 and 0.27 at +1920.
  - The fringe 60 px out reaches only 0.75–0.82 and recovers to 0.92 by about +2700.
- **Size.**
  - Per strike, the dark core is about 1.0–1.3 × the base-lobe width (80–100 px).
  - The edge is a radial spiky starburst. The spikes are 15–35 px long and continue the glow-disc
    spokes.
  - All four merged by f109 (+3.7 s after S1): x 155–393, y 60–280, 24.8 k px = **14 % of the
    frame**. It is visible at the end of the GIF, but it sits only where columns have already burnt
    out.
- **Weight for our game (owner direction).**
  - Keep it hidden under the column while the column burns.
  - Let the base darken only once the base lobe dims (+900 ms or later).
  - Keep it within about 1.2 × the base-lobe diameter.
  - Do not make it a headline element. The measured 70 % darkening is an upper bound to tune down
    from, not a target.

## 7. Numbers to build from (summary)

| Parameter | Value |
|---|---|
| Column height | 2.5–3.0 fighter lengths on screen; **≈ 4 fighter lengths world-vertical at 55° pitch** (3.4–4.2; 2.7–3.3 if the pitch is 47°) |
| Base lobe / cap diameter | 1.2–1.6 / 0.65–0.85 fighter lengths |
| Reaches full size | within 80–160 ms |
| White | 0–0.32 s (0.48 s at the cap of S3) |
| Cream → peach | 0.32–0.8 s |
| Saturated orange | 0.8–1.3 s |
| Red-brown → dark | 1.36–1.6 s |
| Base dims ahead of cap | 0.3–0.4 s |
| Rise | +10–15 px screen in the first 0.8 s (≤ 0.65 fighter lengths/s world), then holds |
| Boil | in-place lump flicker, 10–20 RGB per 80 ms; no translation |
| Lumps | 5–8 px (0.1–0.17 fighter length), several dozen; outline lobes 10–15 px |
| Cap crust | 3–6 px (70, 50, 37), +0.6–1.0 s |
| Ground glow | (215, 140, 70), full −40…+400 ms, gone by +1000 ms, radius 1.4–1.9 fighter lengths |
| Shafts | ×1.5–1.6 luminance, 0–0.12 s full, gone by 0.32 s |
| Embers | 20–25 dots of 1–3 px, (175, 128, 102), from +0.32 s, static, 0.5 s to several s |
| Smoke after death | dead column → (55, 50, 47) opaque, clears in about 1.3 s |
| Ground soot (low weight) | measured 0.25–0.32 luminance, spiky edge, persistent; implement tuned down |

## 8. Crops used

All crops are in `docs/sc2/aftermath_crops/measured/`. Grids use nearest-neighbour upscaling and are
labelled with frame and ms. "Ruler" images have a cyan grid every 10 or 20 GIF px, labelled in GIF
coordinates.

| File | Content |
|---|---|
| `s1_early.png` | S1 +0…+560, 2× |
| `s1_grid.png` | S1 +480…+1920, 2× |
| `s1_ruled.png` | S1 +160…+1360 with grid |
| `rim_s1top.png` | S1 cap crust +640…+960, 5× |
| `s2_grid.png` | S2 +0…+1760, 2× |
| `s2_ruled.png` | S2 with grid |
| `s3_early.png` | S3 −80…+480, 2× |
| `s3_grid.png` | S3 +480…+1680, 2× |
| `s3_ruled.png` | S3 with grid |
| `s3_jet_left.png` | S3 light shaft, 3× |
| `s3_jet_right.png` | S3 unit flame jet, 4× |
| `s4_grid.png` | S4 +0…+1680, 2× |
| `ruler4_f079.png`, `ruler4_f089.png`, `ruler4_f097.png`, `ruler4_f103.png` | S4 at +480, +880, +1200, +1440, 3× with grid |
| `ruler_f085_texture.png` | lump texture, 4× |
| `embers_s2.png` | embers, 4× |
| `soot_grid.png` | f44…f109 |
| `dk_grid.png` | darkened-pixel mask (blue) f32…f109 |
| `ruler_f109.png` | final frame with grid |
| `ruler_f004_fighter.png`, `ruler_f074_fighter.png` | fighter scale |

Method:
- Measurements use C# helpers compiled through PowerShell `Add-Type` (System.Drawing), kept in the
  analysis scratch folder.
- Luminance ratios use 6 × 6 or 7 × 7 means compared with f000.
- Fire masks use the base difference: sum of RGB ≥ 100 above f000 and R ≥ 140.

Confidence:
- **High** for timings and colours: four strikes agree to within ±80 ms.
- **Medium** for the world height, which depends on the camera pitch.
- **Low** for the ember counts and the lump count, which come from visual counts.

Another writer placed separate `.jpg` crops in `docs/sc2/aftermath_crops/` at 23:16. They were not
used here and were not modified.
