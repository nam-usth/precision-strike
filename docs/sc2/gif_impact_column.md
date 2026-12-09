# SC2 Precision Strike: the fire column in the first 600 ms

This is the IMPACT analyst's report on the owner's correction: **the explosion is a tall,
bright, white-and-orange fire column, and black soot is minor.** It complements
`gif_impact.md`, which a parallel agent wrote at the same time and which covers colour, light,
starburst and rays in depth. Section 6 lists where the two documents agree and differ.

Source: `F:/HH_PrecisionStrike.gif` (525 × 329 px, 110 frames, 40 ms each), frames in
`tools/harness/ref/`. All sizes are GIF pixels. Colours are measured RGB (3 × 3 means). The GIF
clips white at (245, 238, 241), so "white" means clipped; in game it is above 1.0 (HDR).

## 0. Rulers and conversions

| Item | Value | How |
|---|---|---|
| Camera | static, 0 px shift in all 109 frame pairs | `impact_crops/scripts/camshift.txt` |
| Camera pitch | **55° used; range 47–62°** | Mine: red unit rings, ellipse height/width 0.80–0.88, read by eye on `rings_f0.png`, gives 53–62°. `gif_impact.md`: ground-light patch ratio 0.73 gives 47°. |
| Height | true height = screen rise ÷ cos(pitch) = rise × **1.74** at 55° (× 1.47 at 47°, × 2.13 at 62°) | orthographic approximation |
| Wingspan **WS** | **63 px** (62–64, f2–f8) | dark-blob extent across the motion vector (`flen.mjs`) |
| Fighter length **FL** | **47 px** = WS ÷ 1.35, the span/length ratio of our `HH_StrikeFighter.obj` (28.1 u × 20.8 u at `MODEL_SCALE` 10). `gif_impact.md` measures 46–50 px nose to wingtip line. The full dark extent along the flight line is 56–58 px; it is inflated by bank and sweep, so it is not used. | |
| Game units | ≈ 0.45 u/px at the fighter's height, ≈ 0.5 u/px on the ground (estimate) | 63 px ↔ 28.1 u |
| Impact points (ground) | S1 f16 (196, 162); S2 f36 (237, 236); S4 f67 (328, 233), with a precursor frame f66 | bomb track f11–f14 and the centre of the lower ball; `gif_impact.md` gives (193, 170), (237, 240), (324, 237): within 8 px |
| Caveat | f15 duplicates f14, so S1's onset is ±40 ms | |

## 1. Evidence that the long axis is height

1. **The axis is screen-vertical whatever the flight line.** Fighters fly 37–49° above screen-horizontal (S1: (+56, −65) px over f2→f8). The column leans only 5–11° from screen-vertical in S1, S2 and S4, and S5 at f95 is a 33 × 79 px vertical blob. A blast stretched along the flight line would lean 40–50°. `gif_impact.md` adds that S1 leans *left* while every flight goes right, which only a world-vertical pillar seen in perspective explains.
2. **The lower ball sits on the impact point like a sphere on the ground.** Its bottom is 29–38 px below the impact point, which fits a ball of radius ≈ 36 px with its 64–78 px measured width. The fire reaches 85–100 px above the impact point. A ground shape would have to be 2.5× deeper than wide to do that.
3. The light shafts are vertical and reach higher still (section 4).
4. In S1 (f16–f17) the column top reaches the screen position of the fighter that dropped the bomb (`s1_zoom_16_18.png`). In S2 at +320 to +440 ms (f44–f47) the next fighter passes in front of the column and cuts a dark "3"-shaped notch in it (`s2_debris_zoom.png`). The notch is the aircraft, not the fire.

## 2. The column: size, rise, layering, brightness

### 2.1 Size (fire mask lum ≥ 185 and R ≥ 200, `column.mjs`)

| Part | Screen px | True size at 55° | WS (63 px) | FL (47 px) | Game units (≈ 0.5 u/px) |
|---|---|---|---|---|---|
| Lower ball width | 64–69 (0 ms) → 72–82 (+160…+400) | same | **1.0–1.3** | 1.4–1.7 | 32–41 u |
| Neck, 35–55 px above impact | 31–55 | | 0.5–0.9 | | |
| Upper column fire width | S1 45–56 (with orange billows on the right flank); S2 and S4 24–37 | | **0.4–0.9** | | 12–28 u |
| White core in the upper column | 20–35 | | 0.3–0.55 | | |
| **Top above ground**, S1 | 82–94 (0–280 ms); 99–102 (+320…+440) | 143–177 px | **2.3–2.8** | **3.0–3.8** | 72–89 u |
| Top above ground, S2 | 73–80 (0–280); 82–95 (+320…+600) | 127–165 | 2.0–2.6 | 2.7–3.5 | 64–83 u |
| Top above ground, S4 | 64 (0 ms), 80 (+40), 84–91 (+80…+600) | 111–158 | 1.8 → 2.5 | 2.4 → 3.4 | 56–79 u |
| True height ÷ base width | | | **≈ 2.0–2.2** at 55° (1.7–1.9 at 47°) | | |

At 47° pitch multiply the heights by 0.84; at 62°, by 1.22. Summary: **a pillar 2.0–2.8
wingspans (≈ 3 fighter lengths, ≈ 60–90 u) tall on a ball 1.0–1.3 wingspans wide.**

### 2.2 How fast it shoots up

| Strike | 0 ms frame | +40 ms | +80 ms | Later |
|---|---|---|---|---|
| S1 | 91 px = **97 %** of its 0–280 ms height | 94 | 91 | billows climb another 10–15 px screen (0.3–0.4 WS true) from +280 to +440 ms |
| S2 | 73 px = 94 % | 75 | 77 | 80 by +200, 95 by +600 |
| S4 | 64 px = 73 % (a white point and the ground light showed in f66, −40 ms) | 80 = 91 % | 84 = 96 % | 88–91 from +160 on |

The pillar reaches ≥ 1.8 WS of true height within one 40 ms frame (≥ 45 WS/s, ≥ 2000 u/s).
There is no growth animation. After that it creeps up at about 1 WS/s as billows.

### 2.3 Layering: white core inside, orange skin outside (S1; S2 and S4 follow the same pattern)

Each cell gives the % of fire pixels per 10 px height band that are clipped-white (min ≥ 225)
or orange (R − B ≥ 60):

| Height above impact (screen px) | 0 ms | +120 | +240 | +320 | +480 | +600 |
|---|---|---|---|---|---|---|
| top 10–20 px (81–94) | 0–1 % W / 85–94 % O | 0 / 92 | 0 / 82 | 0 / 99 | 0 / 83–97 | 0 / 89 |
| upper column (51–71) | 34–44 / 34–43 | 17–45 / 35–39 | 7–29 / 13–25 | 10–13 / 35–44 | 0 / 71–77 | 0 / 91 |
| neck (31–41) | 45–57 / 13–19 | 36–61 / 9–24 | 0–24 / 23–44 | 7–23 / 19–43 | 4 / 37 | 0 / 66–73 |
| lower ball (−9…+21) | 54–68 / 5–11 | 58–64 / 6–9 | 24–43 / 5–9 | 9–21 / 11–15 | 3–7 / 39–72 | 0–1 / 48–87 |
| bottom rim (below −19) | 5 / 51 | 0 / 100 | 1 / 58 | 0 / 67 | 0 / 68 | 1 / 70 |

- **The white core** fills the lower ball and the lower ⅔ of the column.
- **The orange skin** is three things: a 10–20 px cap on top, orange from frame 0 (215, 152, 101); a 5–10 px rim on the sides and bottom (219, 155, 98), (217, 132, 81); and cauliflower billows on the shadow (right) flank, S1 x 202–227, y 57–140, from frame 0. `gif_impact.md` adds a red-orange glow (208, 91, 55) on the base flanks for 0–120 ms.
- **It cools top-down.** The cap is orange from 0 ms. The upper column goes orange by +240 to +320 ms, the neck by +480 ms. The ground ball keeps white until +320 to +440 ms, and the last white survives there.

### 2.4 How long it stays bright

| Measure | S1 | S2 | S4 |
|---|---|---|---|
| Largest solid white region (px) | ≥ 2000 to +120 ms; 1160 (+200); **411 (+240)**; 66 (+320) | ≥ 2200 to +160; 989 (+280); 363 (+320) | 2575 (+80); 920 (+160); 373 (+240); 102 (+320) |
| White + pale-yellow area (lum ≥ 200, R ≥ 225) | **4375 peak (+40)**; 3524 (+240); 3185 (+320); **1856 (+360)**; 567 (+400) | **4211 peak (+160)**; 2069 (+320); 642 (+480) | **4919 peak (+160)**; 2683 (+320); 542 (+440) |

The pillar is fully white for **0–240 ms**. The white breaks into cream billows at **+240 ms**
(f22: the largest white piece falls 3×, core (230–235, 221–225, 191–200)). It halves and reads
as pale-yellow cauliflower at **+360 ms** (f25), is tan or yellow-orange in every band at
**+480 ms** (f28: (224, 194, 149)) and is orange billows with brown rims at +600 ms
((219, 150, 101); rim (106, 76, 49)). The outline does not shrink; only the colour cools.

## 3. Timeline, S1 (f16 = 0 ms)

The true height is at 55° pitch. The ground light is the mean ΔRGB on the ring 60–100 px from
the impact, excluding soot and fire pixels (`light2.mjs`).

| ms | Column top (screen px / WS true) | Base width | White core | Ground light ΔR/ΔG/ΔB | Shafts (bright px) | Other |
|---|---|---|---|---|---|---|
| −80 | – | – | – | 0 | 0 | bomb 6 × 6 px dark at (192, 166) |
| −40 | (f15 duplicate) S4's f66: white point 8 × 10 px at the impact, ground orange out to ≈ 100 px | – | – | S4: +53/+29/−4 at 45 px | 0 | light leads the fire by one frame |
| 0 | **91 / 2.5** | 64–69 | clipped, 2852 px | **+44/+20/−3** | 156 | 3–4 dark stubs under the ball |
| +40 | 94 / 2.6 | 64–66 | 3027 (max) | +44/+20/−3 | **169** | |
| +80 | 91 / 2.5 | 70–72 | 2364 | +44/+20/−3 | 149 | pale needles start |
| +120 | 86 / 2.4 | 71–74 | 2136 | +43/+19/−4 | 111 | |
| +160 | 84 / 2.3 | 75–78 | 1639 | +43/+19/−4 | 44 | |
| +200 | 82 / 2.3 | 74–77 | 1160 | | 18 | |
| +240 | 84 / 2.3 | 73–76 | **411: core breaks** | +40/+18/−5 | **0** | soot ring starts at the base |
| +320 | 99 / 2.7 | 75–78 | 66 | +35/+14/−4 | 0 | static cinders appear in the soot (S2) |
| +360 | 100 / 2.8 | 75–78 | 20; bright area halves | | 0 | |
| +400 | 101 / 2.8 | 75–76 | 12 | +32/+13/−4 | 0 | |
| +480 | 95 / 2.6 | 71–77 | 7; all bands ≥ 37 % orange | +26/+10/−4 | 0 | brown edges on top |
| +560 | 71 (top darkened below the fire threshold) | 66–75 | – | +23/+9/−4 | 0 | |
| +600 | 69 | 36–47 bright core of a 70–80 px cloud | – | ≈ +21 | 0 | orange billows (219, 150, 101) |

## 4. Other layers (brief; `gif_impact.md` has more detail)

- **Ground light:** warm orange, about (+44, +20, −3) on grey ground; near-white within 15–30 px of the fire. Edge at r ≈ 100–125 px horizontally (1.6–2.0 WS); unchanged beyond 150 px, so there is no full-screen flash. Full strength 0–200 ms. Half strength at +560–640 ms (S1, S2) and at +400 ms (S4); S1 still +11 R at +1200 ms. My first ring numbers included the darkening soot and wrongly gave 0 at +600 ms.
- **Vertical light shafts:** 3–5 thin shafts, 1–4 px wide, warm white (223–239, 186–219, 160–195). S1: x 151–166 and 176–211, ≥ 90–115 px screen (≥ 2.5–3.2 WS true), past the column top to the frame edge; peak +40 ms, gone +240 ms. S2: ground to y 90, 140 px screen (3.9 WS true); 0–280 ms.
- **Base ring:** dark radial spikes, 3–4 stubs at +40 ms growing to 11–14 visible on the lower half by +240 ms (4–6 px wide, 15–25 px long, (42–83, 32–60, 21–47)), with pale needles 1–2 px × 5–12 px, (235, 215, 175), at the rim from +80 to +400 ms.
- **Cinders:** about 20 dots, 2–3 px, (200–230, 130–160, 100–130), on the soot left of S2's column from +280 ms. **They are static, not flying.** 104 of 177 dot pixels are still lit at the same place 80 ms later, against ≤ 42 for any 2–4 px shift, and they fade by +480 ms (31/177).
- **Bloom:** the white-to-orange edge is 8–16 px; there is no large halo.
- **Soot:** dark pixels in the blast box reach their pre-impact count at +320 ms, 1.3× at +480 and 2.1× at +600. It is a late, minor layer in this window.

## 5. What makes it scary, and the must-have layers

**Scary:**
1. **Scale:** a pillar about 3 fighter lengths tall on a ball wider than the fighter. In S1 its top reaches the fighter that dropped the bomb.
2. **Suddenness:** 10 → 2957 clipped-white pixels in one frame (S1), at ≥ 73–97 % of full height, with no growth phase. Ground light can come one frame earlier.
3. **Held white:** 6 frames (240 ms) of clipped white read as heat, not as a spark.
4. **Precision:** local light with an edge at ≈ 2 WS, centred within a few px of the bomb's last position, with no stray fires. Every strike looks identical.
5. **Cadence:** a new white pillar every 520–1120 ms beside the cooling orange of the last one.

**Must-have, in priority order:**
1. **Vertical fire column (owner's correction, confirmed).** Snowman shape: ground ball 1.0–1.3 WS wide, upper column 0.4–0.9 WS wide, top at **2.0–2.8 WS ≈ 3 FL ≈ 60–90 u**. At ≥ 90 % height within 40 ms, then creeping up ≈ 1 WS/s. The outline holds to ≥ 600 ms.
2. **White core and orange skin, cooling top-down.** HDR white in the lower ⅔ for 0–240 ms. An orange cap, rim and shadow-side billows (hue 23–30°, S 0.55–0.63) from 0 ms. Cream at +240, pale yellow at +360, yellow-orange at +480, orange with brown rims at +600.
3. **Ground light.** (+44, +20, −3), radius ≈ 1.6–2.0 WS, at or one frame before the fire, full for 200 ms, half by ≈ +600 ms.
4. **Vertical light shafts.** 3–5 thin warm-white shafts, ≥ 2.5–3.9 WS tall, 0–240 ms.
5. **Base ring.** Dark radial spikes plus pale rim needles (seeds the later soot splat).
6. **Static cinders and soot:** minor in this window.

## 6. Agreement and disagreement with `gif_impact.md`

| Topic | `gif_impact.md` | This file | Note |
|---|---|---|---|
| World-vertical pillar | yes | yes | agree; independent evidence |
| Onset | 75–98 % of peak in frame 0 | 73–97 % | agree |
| Camera pitch | 47° (light-patch ratio) | 55°, range 53–62° (unit rings, by eye) | unresolved; the ring estimate is rough. Height factor 1.47 vs 1.74 |
| Height | world height 2–2.5 × base width (≈ 60–75 u) | 2.0–2.2 × base width at 55° (60–90 u) | agree within the pitch uncertainty |
| "Fighter length" | 46–50 px nose to wingtip line | 47 px from the model ratio | agree; my 56–58 px raw extent is not used |
| White → billows | "the" frame f25–f26 (+360–400 ms) | core breaks at f22 (+240); halves at f25 (+360) | compatible: +240 is when the solid white tears, +360 when billows dominate |
| Ground light radius | 75–90 px | full to ≈ 100 px, edge 125 px | different thresholds |
| Ground light decay | full to +480, τ ≈ 250 ms, gone +1000–1100 | full to +200, half +560–640 (S1, S2) | different sample points; same order |
| Dots on the soot | static cinders | static cinders (I first called them thrown embers; rechecked) | agree |
| Soot priority | must-have items 4–5 | minor (owner's correction) | the coordinator asked for soot to be minor |

## Crops and scripts

In `docs/sc2/impact_crops/`, each crop labelled with frame and ms, with 20 px grid ticks:
`s1_bomb_track.png` (f11–f16), `s1_a.png`…`s1_d.png` (S1 f14–f31, 3×),
`s1_zoom_16_18.png` (column, right-flank billows, fighter at the top, 4×), `s1_wide.png` (lit
ground), `s1_base_zoom.png` (base spikes, 4×), `s2_a.png`, `s2_b.png` (S2 f31–f46),
`s2_debris_zoom.png` (cinders, crossing fighter, 4×), `s4_a.png`, `s4_b.png` (S4 f65–f83,
precursor f66), `rays.png` (shafts), `fighter_size.png`, `fighter_zoom.png`, `rings_f0.png`
(pitch).

Scripts in `docs/sc2/impact_crops/scripts/` (Node 24, no dependencies; run from that folder):
`png.mjs`, `column.mjs` (height, width and white/orange layering per band), `blast.mjs`
(per-frame stats, outputs `s*_stats.txt`), `streaks.mjs`, `region.mjs`, `profile.mjs`,
`locate.mjs`, `camshift.mjs`, `fighter.mjs`, `flen.mjs`, `rays.mjs`, `crop.ps1`
(`powershell -ExecutionPolicy Bypass -File crop.ps1 …`). `light2.mjs` (ground light without soot) and `still.mjs` (cinder motion check).
