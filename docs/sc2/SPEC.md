# SC2 Precision Strike: build spec

Revision 1, 2026-11-15. This is the single document the builders follow. Where it disagrees with
`architecture.md`, `gif_*.md`, `m3_layers.md` or the build prompts, **this file wins**, except for
file ownership, where the build workflow's ROLE OWNERSHIP block wins (section 2.1 copies it).

How to read it: everyone reads section 0, section 2.2 (rules) and section 4 (checklist). Then read
your own subsections:

| Role | Look (section 1) | Interfaces (section 2) | Acceptance (section 3) |
|---|---|---|---|
| INTEGRATION | 1.9, 1.10, 1.12 | all of 2, especially 2.10 | 3.0, 3.9 |
| TEXTURES | 1.1.5, 1.1.6 | 2.7 | 3.0, 3.10 |
| SPRITES | 0.7 | 2.6, 2.9 | 3.0, 3.10 |
| COLUMN | 1.1, 1.7.1, 1.7.2 | 2.3–2.8 | 3.1, 3.7 |
| CORE | 1.2–1.6 | 2.3–2.8 | 3.2–3.6 |
| GROUND | 1.7.3, 1.12 | 2.3–2.8 | 3.7, 3.11 |
| AIRCRAFT | 1.8, 1.9, 1.10 | 2.3–2.8 | 3.8, 3.9 |
| AUDIO | 1.11 | 2.2 | 3.12 |

Numbers are game units (u; 1 SC2 unit = 10 u; the strike fighter is 28.1 u wide and 20.8 u long),
milliseconds after impact, and colours as display values (GIF RGB / 255; above 1 blooms). "GIF px" means
pixels of the 525 × 329 reference GIF; the harness renders at 1050 × 658, so one GIF px is 2 harness px.

---

## 0. Ground truth and decisions

### 0.1 What the effect is

Five dark strike fighters cross the view one after another, from the bottom-left towards the top-right,
on parallel lanes. Each drops one dark, untrailed bomb on its own aim point. The aim points form a
two-row zig-zag about 40–50 u apart. Impacts come at 0, 800, 1520, 2040 and 3160 ms.

Each impact is, above all, **a tall white-and-orange fire column standing on the impact point**:

- It is gourd- or snowman-shaped: a ground ball 36 u wide, a neck and a smaller cap, 76 u tall
  (2.7 wingspans).
- It is world-vertical, never laid along the flight line.
- It appears at 90 % of its size in the first frame, with no growth animation.
- It stays clipped white for about 250–320 ms, with an orange skin and cap from the first frame.
- It then cools in place through cream, peach and saturated orange to about 1.3 s, churning but
  hardly rising.
- It dies from the bottom up: red-brown at 1.44 s, dark at 1.6 s. A thin dark smoke is left where it
  stood and clears by about 2.9 s.

Around the column, for the first 0.3–1.0 s:

- a local orange ground light 40 u in radius;
- 3–6 thin warm-white light shafts taller than the column;
- dark radial spokes on the lit ground;
- thin pale needles at the rim;
- sparks and a few rocks;
- glowing cinders lying on the ground.

There is no camera shake, no screen flash and no wide bloom halo. Soot and the scorch mark are minor,
late layers.

### 0.2 Decisions already taken (orchestrator and owner)

1. **Physics, flight paths, the release solver and damage stay exactly as they are.**
   `node tools/test_accuracy.mjs` and `node tools/test_smoothness.mjs` must print `PASS`.
2. **Visual scale follows SC2:** 1 SC2 unit = 10 u. One constant, `TL.FX_SCALE` (default 1.0),
   multiplies every impact size and distance, but not durations. All sizes in this spec are already
   GIF-calibrated at `FX_SCALE` = 1 (section 0.4).
3. **"Squadron ×5" mode** is a HUD checkbox, on by default. One click sends 5 fighters on the chosen
   profile and angle, one after another. Each has its own aim point inside the clicked area and its own
   small countdown reticle, and each bomb lands exactly on its point. The timing and spacing are the
   GIF's (section 1.9).
4. **Ground:** an SC2-like desert/badlands theme is the default. The current grass stays available on
   key G.
5. **Exhaust:** SC2's string-of-pearls exhaust and the lavender-white warp flash replace the cyan streaks.
6. **Audio:** a sharp crack and a deep rumble per bomb, and a jet fly-by.
7. **Everything is procedural:** no external textures and no new libraries. Three.js r128 is used as a
   global. No shader compiles during play. HIGH and LOW quality both keep working.
8. **The GIF decides the look.** The m3 data decides structure and timing where the GIF is ambiguous.
   Section 0.5 lists the conflicts.
9. **Owner correction (overrides everything older): the explosion is mostly a tall, bright,
   white-and-orange fire column, with little black soot.** The column is the headline of this spec and
   of the build order. Black smoke and the scorch mark are kept, but tuned down to about half of the
   GIF's darkness. They never cover a burning column and are never a headline.

### 0.3 Camera pitch: 56°

The reports disagreed: 47° (`gif_impact.md`) against 55–56° (`gif_impact_column.md`, `gif_aircraft.md`).
I checked the evidence and **chose SC2's default game camera: pitch 56° below horizontal, vertical FOV 27°,
340 u from the ground point at the screen centre, no yaw.**

| Evidence | Gives | Weight |
|---|---|---|
| Fighter foreshortening at f74 (F5 on bare floor). I refitted it with the OBJ's 3-D tip and nose points (nose 3.9 u above the wingtips): wing line slope 33/60, span 68.5 px, nose to wing line 49.8 px. | Local view depression 65.5–71.8° (nose-up 0–20°). The 56° camera predicts 65.5° at that screen row, and 47° predicts 56.5°. A flat 2-D fit gave about 31° only because it measured the projected vector instead of the perpendicular distance, so it is not used. | high |
| Ring A (red aim ring at y ≈ 106) aspect 0.785 (`gif_aircraft.md` §2) | Local depression 51.7° → pitch 56.6° at FOV 27° (≥ 52° at any FOV) | high |
| Fighter scale 2.45–2.65 px/u against 2.54 predicted at 37.5 u altitude | Consistent with 56°, FOV 27°, 340 u | medium |
| Red unit rings by eye, 0.80–0.88 (`gif_impact_column.md`) | 53–62° | low |
| SC2 editor default camera (pitch 56, FOV 27, distance 34) | 56° | prior |
| Ground-light patch ratio 0.73 (`gif_impact.md`) | 47° | rejected: the patch is at S4, below the screen centre, where the local depression is about 6° steeper than the pitch. Corrected for that, it gives 41°, which disagrees with everything else. The patch edge is also threshold-dependent. |

Consequences:

- A world-vertical length shows on screen at about 1.1–1.4 GIF px per u near the aim points
  (`cam2.mjs` in the scratch folder): 10 u → 11 px, 50 u → 64 px, 76 u → 105 px above S1's ground point.
- The column's true height is **76 u**: 16 % taller than the 47° reading (65 u), 1.4× the m3 column
  at scale 1, and with the same base width as m3.

### 0.4 Scale, rulers and strike positions

| Item | Value |
|---|---|
| Fighter | 28.1 u span, 20.8 u length (OBJ × `MODEL_SCALE` 10). GIF: 61–68 px span, 46–50 px nose to wing line. |
| Ground scale at the aim points (56° camera) | 2.03 px/u at S1/S3 (y 170), 2.16 at S2/S4 (y 238), 1.86 at S5 (y 85). Horizontal scale grows with height: 2.08 px/u at 10 u, 2.31 at 50 u, 2.49 at 76 u (S1). |
| `FX_SCALE` = 1 means | Impact sizes match the GIF's fire-to-fighter proportion in world space. The column top is 76 u = 2.7 fighter wingspans = 3.7 fighter lengths. |
| Caveat (owner question 1) | Our Level profile flies at 100 u and SC2's fighters at 37.5 u. Ours are therefore about 1.22× larger on screen relative to the fire, and their screen position is higher. `FX_SCALE` 1.25 would restore the GIF's screen ratio for Level and put the column top at the 100 u flight level, as in S1 where the top reaches the fighter. The default stays 1.0, so the acceptance bars in GIF px apply unchanged. |

GIF strikes (the camera never moves; f15 duplicates f14):

| Strike | Impact frame | Screen point (GIF px) | Ground offset G from the screen-centre ground point (x right, z toward viewer), u | Offset from the squadron centroid, u |
|---|---|---|---|---|
| S1 | f16 | (193, 170) | (−34, +3) | (−35.8, −4.4) |
| S2 | f36 | (237, 240) | (−12, +42) | (−13.8, +34.6) |
| S3 | f54 | (293, 170) | (+15, +3) | (+13.2, −4.4) |
| S4 | f67 | (324, 237) | (+29, +41) | (+27.2, +33.6) |
| S5 | f95 | (282, 85) | (+11, −52) | (+9.2, −59.4) |

- The centroid of G is Gc = (1.8, 7.4).
- S1 is the cleanest strike for the column, because nothing burns before it. S4 lands on bare ground
  but later overlaps S3's column, so use S4 for the first 400 ms only.

### 0.5 GIF against m3: conflicts and the choice

| Topic | m3 (`m3_layers.md`) | GIF | Built |
|---|---|---|---|
| Column height | top ≈ 50–55 u at scale 1 | 76 u at 56° | GIF; base width agrees at 36 u |
| Size in the first frame | sprite sizes ramp from start to mid over the life (25–50 % at birth) | 75–98 % of peak in frame 0 | GIF: ≥ 90 % at ms 0, ≤ +12 % growth by +160 |
| Light decay | 3 → 1.5 at 700 → 0 at 1366 ms | full to +400, linear to 0 by +960–1000 | GIF |
| Fire tails (P7) | 40 streaks 17–26 u long, 1.1–1.7 u wide, white ↔ red, drawn over everything | 5–10 visible needles 1 px × 10–25 px, pale (235, 215, 175), +80…+480 | m3 count and motion, GIF thickness and colour |
| Light rays (P5) | 40 faint, 48–86 u long | 3–6 bright, 1–4 px wide, reaching 90–110 u high | GIF |
| Shock ring (P2), refraction torus | present | not visible | not built |
| Blast mark | fully opaque from frame 0, 55 u box, held 15 s | dark spokes from frame 0; core soot later; 0.25–0.32 luminance | spokes from 0 (CORE); soot from +900 at ≈ 0.6 luminance ratio (owner: minor); m3 hold and fade timing kept |
| Dark smoke ring (P1) | 40 puffs 35–45 u, grey 77 | dark halo 5–20 px hugging the base from +160–240 | kept, 24 puffs of 20–24 u at half opacity |
| Dead column | late flipbook frames to smoke, alpha to 0 by 2–2.5 s | opaque (55, 50, 47), 0.50 of ground luminance at +1760, clear by +3200 | GIF timing shape, tuned down: max cover 0.55, clear by +2880 |
| Pearl end colour | (244, 84, 84) | light orange (205–225, 167–189, 136–144) at 165 ms | GIF |
| Pre-impact light | none (all layers at 33 ms) | S4 only: ground lit and a 15 px pop at −40 ms | optional pre-light from −33 ms (CORE M3) |
| Rocks (P6) | 25 chips flung 65–119 u high | nothing ≥ 3 px identified | kept small (≤ 1.5 u) and dark, so they do not contradict the GIF |
| Napalm patch (Fire model) | present | none | built only when napalm is on; the harness default becomes napalm off |
| Fighter speed after release | constant | constant (±15 %) | the game's 1.6× egress stays (physics) |

### 0.6 Corrections to older notes

1. The fireball is **not** stretched along the flight line. It is a world-vertical column (all 5 strikes
   within 15° of screen-vertical; S1 leans left although every fighter flies right).
   `architecture.md` revision 2 is right about this; its draft and the first CONTEXT notes were wrong.
2. There is no camera shake (0 px in all 109 frame pairs) and no screen flash (ground beyond 150 GIF px
   is unchanged).
3. f15 duplicates f14, so S1 has no −40 ms frame.
4. The blue-white sparkles near Protoss units and the flame jets at f54–f59 are Protoss shield and death
   effects. They are not part of the bomb.
5. The lavender-white flashes where fighters **arrive**, **leave** and **release** are part of the strike
   (`gif_aircraft.md` §5a) and are built (section 1.8).
6. The "big black spiky soot splat" of the early notes is real but minor by the owner's correction.
   It is built at about half the GIF's darkness and hidden until the column's base dies.
7. Camera, `architecture.md` §8.6: replace "phi 55°, fov 32" with **pitch 56°, FOV 27°, 340 u**.
   The old harness preset `sc2` (FOV 32°, 54°, 275 u, 5.7° yaw) becomes `sc2old`.
8. The column file is **`js/vfx/billows.js`** (layer name `column`), not `column.js`. Stubs live in
   **`js/vfx/stubs/`**. Embers and the base spokes belong to **CORE**. Audio is its own role.

### 0.7 Render facts every builder needs

- **Colours are display-referred.** The renderer does no sRGB conversion. Write GIF RGB / 255 as the
  value. The tone curve is the identity while the brightest channel is below 0.9.
- **White comes from near-equal channels at 1.2–2.2**, never 4 or more. For example
  (1.6, 1.55, 1.45) shows as (252, 244, 228) with a halo of 4–16 GIF px. Values of 8–16 spread a halo
  over 1/8 of the screen, which SC2 does not show.
- **Bloom** starts when the brightest channel passes 0.85 and is linear above 1.15. `post.bloomGain`
  (default 1) is added in phase 0 for the orchestrator.
- **The scene target (R11G11B10F) has no alpha and no negative values.** Darkening comes only from the
  cover blend: `out = col·A`, `alpha = A·cover`, blend `(ONE, ONE_MINUS_SRC_ALPHA)`. cover 0 is pure
  additive, and cover 1 is alpha-over.
- **Lit materials are clamped at 1 + emissive.** The orange point light can saturate the ground to 1
  but never makes it bloom.
- **There is no depth texture.** Soft particles are faked analytically against y = 0.

---

## 1. Target look per layer

Priority order, which is also the build and review order:

1. column
2. ground light
3. light shafts
4. ground starburst and base ring
5. sparks and rock debris
6. embers
7. dark layers (base smoke ring, dead-column smoke, scorch)
8. aircraft (pearls, warp, release flare, bomb)
9. squadron
10. camera
11. audio
12. ground theme

### 1.0 Master timeline (one strike, ms after impact)

| ms | Column | Light | Shafts | Starburst / base | Sparks, rocks | Embers | Dark layers |
|---|---|---|---|---|---|---|---|
| −80 | – (the bomb sits on the reticle centre as a dark cross) | – | – | reticle | – | – | – |
| −33 | optional: 6 u white pop at the bomb | optional pre-light 0.6 | – | – | – | – | – |
| 0 | full gourd: top ≥ 68 u, ball ≥ 32 u wide; interior HDR white (T 1.15–1.25), orange cap and rim | 1.0 | 5 bright, a 1 | spokes a 0.75; red-orange flank glow under the ball | launched | – | – |
| 40–120 | peak: top 76 u, ball 36 u; ≥ 80 % of the area white | 1.0 | 1.0 | needles from +80 | rising | – | – |
| 160–200 | white, widest | 1.0 | 0.85 → 0.6 | flank glow gone by +160 | – | – | – |
| 240 | white core tears; cream at the top | 1.0 | 0.4 | needles | – | – | base ring puffs start (a 0 → 0.5 by +400) |
| 320 | cream billows; white ≤ 25 %; the ball holds the last white | 1.0 | 0 | needles | – | first cinders | ring a 0.3 |
| 400 | pale yellow; lumps readable (dark creases) | 1.0 | – | needles | – | 20–25 lit | ring a 0.5 |
| 480 | yellow-peach | 0.86 | – | needles fading | flat sparks land 510–580 | – | – |
| 560 | peach-orange; a dark-brown rim at the very top | 0.74 | – | – | – | – | – |
| 640–800 | peach-orange; 3–6 GIF px dark crust on the top and upper right; the base starts to dim; the cap has risen +8 u | 0.6 → 0.3 | – | – | landed sparks glow | most fade over 0.5–1 s | – |
| 880–1280 | saturated orange cap; base dark from +960, gone by +1200–1280 | 0.12 → 0 by 1000 | – | spokes a 0.6 | rocks peak at 0.7–0.86 s, land at 1.7–2.35 s | – | soot fades in from +900 |
| 1360 | red-orange cap | – | – | – | – | – | – |
| 1440 | red-brown | – | – | – | – | – | – |
| 1520–1600 | dark brown; fire gone | – | – | – | – | – | dead-column smoke, cover 0.55 |
| 1760–2880 | – | – | – | spokes hand over to the decal's spikes by +3000 | rocks lie, fade over the last 30 % of 4–7 s | 3–5 last to 3.5–4 s | smoke clears 1 → 0.45 (2240) → 0.15 (2560) → 0 (2880); soot full at +1900; decal held 15 s, faded over 12 s |

### 1.1 The fire column (headline): COLUMN, `js/vfx/billows.js`

#### 1.1.1 Shape (FX_SCALE 1, at +160 ms unless stated)

| Part | World (u) | Range | GIF check, anchor S1 (GIF px) |
|---|---|---|---|
| Ground ball (base lobe) | 36 wide, centre y 10 | 32–40 | 72–80 wide; its lower edge 20–35 px below the impact point |
| Neck | 22 wide at y 30–34 | 18–27 | 40–55 wide |
| Cap (upper lobe) | 18 wide, centre y 56 | 14–22 | 35–50 wide |
| Top of the clipped-white core (0–200 ms) | 64 | 60–68 | 80–90 above the impact point |
| Outer top, orange cap included (0–280 ms) | 76 | 70–80 | 100–112 above the impact point |
| Top after the rise (+800 ms on) | 84 | 80–88 | 112–122 |
| Axis | world-vertical | lean ≤ 3° in a side view | screen lean ≤ 15°, away from the screen centre |

- Height / base width = 2.1 (GIF 2.0–2.2 at 56°).
- The outline is scalloped by lobes of 4–7 u (10–15 GIF px).
- The surface is cauliflower: 40–60 lumps of 2.5–4 u (5–8 GIF px) visible at +720 ms.
- The cap's interior is whitest on its centre line: the centre band is 0–25 RGB brighter than both
  side bands. There is no directional shading; the column is self-lit.

#### 1.1.2 Appearance and growth

- **ms 0: at least 90 % of the +160 ms width and height.** No sprite starts below 85 % of its +160 ms
  size, and nothing grows in over more than 40 ms. There is no flash sprite: the white is the column.
- From +0 to +160 the outline grows by at most 12 %. The ball widens 32 → 36 u, as its sprites slide
  outward 1.5–2.5 u with drag (95 % of the way by +250 ms).
- The outline then holds to at least +600 ms. Only the colour changes.
- **Rise:** the cap creeps up 8 u (6–10) between +280 and +800 ms, then holds. Lower parts rise in
  proportion to their height. There is no sideways drift (≤ 1 u).
- **Churn:** the surface boils in place, with a mean frame-to-frame difference of 10–20 RGB per channel
  over 80 ms. Lumps brighten, darken and reshape while the outline stays put. Use flipbook advance and
  `boil` 0.12–0.18; never translate the lumps.

#### 1.1.3 Colour over time, by band (displayed colour; T is the FIRE ramp input, section 2.7)

| ms | Cap (y 45–84) | Neck (y 22–45) | Ball (y 0–22) | Skin and rim |
|---|---|---|---|---|
| 0–200 | interior white (243, 237, 235)+ with 35–45 % clipped; top 4–8 u orange (215, 152, 101) | white 45–60 % clipped | white 55–68 % clipped (245, 238, 241); HDR T 1.25 | rim 2–4 u orange (219, 155, 98) / (217, 132, 81); red-orange flank glow (208, 91, 55) at the base for 0–120 ms; white → red-orange edge over 8–16 GIF px |
| 240 | cream (233–240, 231–237, 211–231); the largest white piece falls 3× | cream / white | white 24–43 % | same |
| 320 | cream billows (230–236, 220–231, 194–210), white ≤ 13 % | cream | last white, 9–21 % | same |
| 400 | pale yellow (231–235, 220–226, 194–203); lumps of 3–5 u with darker creases | pale yellow | (226–229, 205–215, 163–184) | creases salmon (205, 135, 95) |
| 480 | yellow-peach (223–232, 189–218, 148–188) | yellow-peach | yellow-peach | – |
| 560 | peach-orange (222–230, 184–202, 141–162); a dark-brown rim (106, 76, 49) at the very top | peach | peach | – |
| 640–800 | peach-orange (216–231, 150–219, 107–189) | peach-orange | (211–220, 143–186, 101–141), starts to dim | crust 1.5–3 u (3–6 GIF px) of (67–76, 41–58, 33–40) on the top and upper right, broken by peach highlights |
| 880–1280 | saturated orange (209–218, 124–157, 77–109) | orange, dimming from below | dark: luminance 135 at +960 → 62–74 at +1200 | the crust merges into the cooling colour by +1120 |
| 1360 | red-orange (179–213, 81–124, 67–86) | dark | (34–52, 31–45, 31–38) | – |
| 1440 | red-brown (128–196, 86–104, 68–77) | – | – | – |
| 1520–1600 | dark brown (61–121, 51–75, 48–63); fire gone | – | – | – |

- **Cooling.** In the first 600 ms the white leaves the top first: the cap is orange from frame 0 and the
  ball keeps the last white. After about 800 ms the column **dies bottom-up**: the base darkens
  300–400 ms before the cap.
- **The bright mask shrinks from below:** S4's bright height is 153 → 134 → 58 → 50 → 41 GIF px at
  +800 / 960 / 1120 / 1280 / 1440 ms.
- **The fire darkens, shrinks and opens holes; it does not turn transparent.** Use `erode`
  (section 2.6) rising from 0 at T 0.35 to 0.5 at T 0.

Recommended model (section 2.5 has the tracks). For each sprite at height h = clamp((y − 8)/52, 0, 1):

```
T = lerp(key(HEAT_BASE, ms), key(HEAT_CAP, ms), h) − skin·key(SKIN, ms) + (core ? 0.1 : 0)
heatK = key(HEATK, ms)      // low early, so the white interior stays solid
boil  = 0.15
```

`skin` is 1 for sprites on the outside of the envelope (outer 30 % of the radius, the top 6 u and the
bottom rim), 0 near the axis, and a ramp in between. The atlas G channel (heat 1 in lump centres, 0 in
creases and in the rim crust), multiplied in through `heatK`, makes the 8–16 GIF px white → cream →
orange → red-orange rim. Later, with lower T, it makes the dark crust and the salmon creases. Bias the
skin sprites 60/40 to the side away from the sun, which gives the cauliflower billows on the shadow
flank that S1 shows at frame 0.

#### 1.1.4 Emitters (HIGH counts; LOW halves each)

| Group (m3 source) | Count | Cell | Start position (u, about the impact point) | Motion | Width (u) at 0 → +160 → end | Life | Role |
|---|---|---|---|---|---|---|---|
| Gourd backing (new) | 2 | GOURD (94, 95) | AXIS sprite on the axis, bottom at y −3, length 80, width 38 | rise track | fixed; the outline scale grows 0.92 → 1.0 by +160 | to +1700 | one continuous silhouette, so the column reads as one solid object; `sortBias` +4, `cover` 0.95, T from h = 0.45 |
| P10 ground ball | 40 | FUME | 32 on a ring r 8.5–12.5, y 4–14; 8 at r ≤ 5, y 12–18 | outward 1.5–2.5 u with drag 12/s; `pull` 14 | 16–22 → 18–25 → ≤ 27 | dies with HEAT_BASE, about 1.3 s | the fat base lobe, 32–40 u |
| P8 core | 16 | FUME | r ≤ 2, y 6–26 | up 6–9 u, 95 % by +250 | 12–16 | 0.5–0.8 s | hot middle (T + 0.1); the inside of the lower column stays whitest, then dies first |
| P3 column billows | 36 | FUME | r ≤ 5, y 14–58 | out 2–4 and up 3–6 u by +250, then the rise track | 10–16 → 12–18 | 1.6 s | cauliflower lumps all up the column; skin sprites on the outside |
| P0 main body and cap | 44 | EXPLO | 24 on the axis, y 8–58, r ≤ 4; 20 in the cap, y 54–70, r ≤ 5 | rise track × h | 15–21 (cap 14–20) | to +1760, then dead smoke to +2880 | white body and the cap; becomes the dead-column smoke |
| P1 dark base ring (secondary, 1.7.1) | 24 (LOW 0) | SMOKE | ring r 3, y 2 | radial to r 13–17 by +500; rise to 8 u by 2 s | 8–12 → 20–24 | 2.5 s | dark halo hugging the base |

Common settings:

- VOLUME batch, BILLBOARD mode (except the gourd), `cover` 0.9–1.0 (the column is opaque; SC2 uses
  alpha blend with emissive, not additive), `soft` 2 u.
- Flipbook frame = 31 × age / life on EXPLO (P0) and on FUME (P3, P8, P10).
- Random rotation 0–2π, turning ≤ 0.35 rad/s.
- `pull` 10–16 u on every sprite whose quad would otherwise cross y = 0. A billboard of half-size s
  centred at height y reaches down to y − 0.56·s.
- Total 162 sprites per strike on HIGH (budget 260), 70 on LOW.

#### 1.1.5 Flipbook rules for TEXTURES

- EXPLO (32 frames, P0) and FUME (32 frames, P3/P8/P10) keep a **constant outer silhouette from frame 0
  to frame 20.** The first frame must not be a small burst: the GIF has no growth phase.
- The lumps evolve smoothly from frame to frame (boil in place).
- Frames 21–31 erode into ragged holes and thin smoke.
- No colour is baked in: G is the heat structure and the ramp gives the colour.
- FUME has 6–12 lumps across a cell (the GIF's lumps are 1/20 of the column height) and a strong rim
  crust (G = 0 in the outer 3–6 % of the radius).
- **GOURD (cells 94, 95):** two variants of a vertical gourd silhouette along +v.
  - The ball takes 45 % of the length and is 0.48 of the length wide; then a neck at 0.30 and a cap
    at 0.24 of the length.
  - The outline is scalloped by 10–15 % lobes, filled with 30–50 lumps.
  - G: hot in the interior, 0 in creases and in the rim crust.

#### 1.1.6 FIRE ramp (stops T: RGB × brightness)

0: (55, 50, 47) · 0.10: (80, 62, 54) · 0.25: (150, 90, 72) · 0.40: (213, 124, 80) · 0.55: (215, 150, 92) ·
0.70: (220, 170, 120) · 0.85: (231, 219, 185) · 0.95: (243, 237, 235) · 1.10: (255, 250, 240) × 1.5 ·
1.25: (255, 250, 242) × 2.2.

FUME is the same with darker creases: 0: (40, 28, 22) · 0.2: (110, 50, 18) · 0.45: (205, 135, 95) ·
0.6: (219, 150, 101) · 0.75: (235, 215, 175) · 0.9: (243, 237, 235) · 1.1: (255, 248, 236) × 1.4 · 1.25: × 2.0.

#### 1.1.7 Napalm (only when `ev.napalm`)

- The M3 Fire model, scaled ×1.4 to the game's 25 u napalm radius: a carpet of flame tongues 6–11 u
  tall over a disc 46 u across, a white-yellow core 20 u across, and smoke to 35 u.
- It pulses at 1 Hz and ends within 0.5 s of `setNapalm(false)`.
- Up to 120 extra VOLUME sprites. It is not in the GIF and has low priority. Napalm damage stays in
  `effects.js`.

### 1.2 Ground light: CORE

- One pooled point light per impact: colour #FF6C00 (1, 0.424, 0), at y 13.2 u, distance 45 u (light
  falls to 0 there), peak about 2.5 (tune it).
- Track (GIF): 1.0 from 0 to +400, then 0.86 (480), 0.74 (560), 0.60 (640), 0.40 (720), 0.30 (800),
  0.12 (880), 0 (1000).
- Target on the desert ground:
  - 45–60 GIF px (20–28 u) from the impact, lit sand goes from about (120–130, 92–108, 71–88) to
    **(205–217, 131–162, 60–106)**, i.e. ΔR +60…+100, ΔG +25…+50, ΔB −15…+5.
  - The edge is at 36–43 u horizontally (75–90 GIF px); beyond 50 u, no change.
  - Ground within 7–15 u of the fire turns near-white.
  - Units, buildings and aircraft within 40 u take the same tint.
- A point light cannot lower blue. If the light alone does not reach the saturation, add a GROUND-batch
  disc of 40 u radius (`cover` 0.3–0.5, (0.84, 0.55, 0.27), alpha on the same track). Its edge must be
  soft (smoothstep over the outer 40 %).
- **Red-orange flank glow:** a second GROUND disc, 20 u radius, (0.82, 0.36, 0.22) at `cover` 0.5,
  alpha 1 → 0 over 0–160 ms. It gives the (208, 91, 55) band at the base.
- No full-screen flash and no exposure punch. `ctx.punch` stays unused; CORE takes the `flash` piece
  and drops it.
- **Optional pre-light (milestone M3):** from `ReleaseEvent.impact.t0` − 33 ms, light at 0.6 and a white
  BILLBOARD dot 6 × 5 u at the bomb (S4's −40 ms pop).

### 1.3 Vertical light shafts: CORE

- **5 bright shafts** (LOW 3) plus 8 faint ones (HIGH only). Each is an AXIS sprite in the GLOW batch:
  RAY cell, `cover` 0, axis (0, 1, 0).
  - Bright: width 1.5–3.0 u, colour (0.95, 0.80, 0.65) × a 0.45–0.6.
  - Faint: width 0.6–1.0 u, a 0.15.
- Placement:
  - feet on a ring r 10–20 u at y 2 u; bottom at y 2–8 u;
  - **length 90–110 u**, i.e. 1.2–1.45× the column, reaching past its top (GIF: S1 shafts reach
    130–160 GIF px above the impact, S2 140 px);
  - at least 60 % of them on the camera-left half, computed once in `impact()` from the camera
    (S1 and S3 both show them left of the column).
- Motion (m3): the shafts rise 8–12 u by +320 and narrow to 50–60 % of their width.
- Alpha (GIF): 1 at 0–120, 0.85 at 160, 0.4 at 240, 0 at 320. On screen a shaft adds ×1.5–1.6 to the
  ground's luminance.
- Shafts are thin streaks, never a cone or a wide beam. Their brightest channel stays under about 1.0
  so they do not bloom.

### 1.4 Ground starburst and base ring: CORE

- **Dark radial spokes**
  - 14–20 spokes. Angles, lengths and widths come from `C.spokes(ev.seed)`, which GROUND also uses, so
    the decal's spikes line up with them.
  - Each is a GROUND-mode sprite from r 15 u (under the ball's edge) out to **r 22–32 u**, width
    1.5–3 u at the root tapering to 0.3 u.
  - Colour (0.22, 0.15, 0.09), `cover` 1. a 0.75 from ms 0, 0.6 at +1000, then fading to 0 between
    +1500 and +3000 while the decal's spikes take over.
  - 6–9 are visible on the near side; the ball hides the rest.
- **Lit ground between the spokes** comes from the light (1.2).
- **Rim needles (m3 P7)**
  - 40 AXIS streaks in the SPARK batch, so they draw over the column.
  - Emitted radially from a 0.3–0.8 u sphere at y 3 u, within ±72° of up, at 47–95 u/s, drag 1/s.
  - Width **0.6–0.9 u**, length **8–14 u**, along the velocity.
  - Colour: head pale (0.92, 0.84, 0.69) × 1.3, tail red-orange (0.82, 0.36, 0.22) for the first
    120 ms, then all pale.
  - Alpha 0 → 1 over 0–80 ms, held to 72 % of a 0.5–0.8 s life, then → 0.
  - In the GIF, 5–10 read as needles on the right and bottom rim from +80/+160 to +480 ms.

### 1.5 Sparks and rock debris: CORE

- **Sparks (m3 P4), 40** (LOW 20)
  - Speed 150–180 u/s within 72° of up, drag 5.5/s, gravity 144 u/s², bounce 1, friction 0.67. Compute
    the first hit with `C.firstHit` in `impact()`.
  - Width 0.5–0.9 u: they must stay at most 1–2 GIF px. AXIS sprites, stretch 2 plus the speed.
  - Ramp SPARK: T from 1.25 down to 0 over the life.
  - Flat ones land at 0.51–0.58 s at r 24–30 u; 36° ones at 1.05–1.22 s at r 16–19 u. Once landed
    they lie as glowing dots until the life ends (0.5–2.5 s). These are part of the GIF's static
    cinders.
- **Rocks (m3 P6), 25** (LOW 0)
  - Speed 250–350 u/s within ±22° of vertical, drag 1.5/s, gravity 200 u/s². Peak at 73–119 u at
    0.70–0.86 s; land at 1.7–2.35 s up to 57–84 u out; bounce 0.39, friction 0.56.
  - Size 0.8–1.5 u, ROCK cells, `cover` 1, dark (0.30, 0.24, 0.19) with an orange glow tint
    (1.0, 0.45, 0.15) × 2 → 0 by +833 ms.
  - They lie on the ground and fade over the last 30 % of a 4–7 s life.
  - 10 of them leave **trails** until +433 ms: DOT sprites of 1 → 0.1 u that stay where they were born
    for 0.2–0.4 s each, 2.5–4 u apart, additive orange (1.0, 0.6, 0.25) × 1.5.

### 1.6 Embers (static cinders): CORE

- 20–25 dots per strike: DOT cell, SPARK batch, `cover` 0, at y 0.3 u.
  - Size 0.6–1.4 u (1–3 GIF px).
  - Placed at r 15–40 u from the impact (30–80 GIF px), more on the near side.
- Colour (0.69, 0.50, 0.40) × 1.3, ramp EMBER.
- Each fades in over 280–360 ms, **never moves**, and fades out over its own 500–1000 ms. 3–5 of them
  last 3.5–4 s.
- In the GIF they show on the darkened ground; on the lit sand early they hardly read, and that is
  correct.

### 1.7 Secondary dark layers (low weight)

#### 1.7.1 Dark base ring: COLUMN (m3 P1)

- 24 puffs (LOW 0), SMOKE cells, VOLUME batch, `cover` 1, colour (0.12, 0.10, 0.09), `sortBias` +5 u so
  they stay behind the fire.
- Motion: radial from r 3 to r 13–17 u by +500; rise to 8 u by 2 s.
- Width 8–12 → 20–24 u.
- Alpha 0 at +160, 0.5 at +400, held to +1000, 0 by +2500.
- The GIF shows a 5–10 GIF px dark spiky halo hugging the ball from +160–240 ms, 10–20 px by +400–560.
  Ours is lighter.

#### 1.7.2 Dead-column smoke: COLUMN

- When a P0 or P3 sprite's T falls below 0.12, it becomes smoke: ramp SMOKE (or FIRE near T 0), colour
  (0.20, 0.18, 0.17), `cover` 1.
- Its alpha is 0.55 × key(DEAD.clear, ms): 1 at 1520–1760, 0.45 at 2240, 0.15 at 2560, 0 at 2880.
  `erode` rises from 0.2 to 0.6 while it clears, and it rises a further 3 u.
- Target luminance ratio to bare ground: about 0.65–0.75 at +1760 (GIF 0.50, tuned down). The upper half
  leaves no trace.

#### 1.7.3 Scorch decal: GROUND (`js/vfx/groundFx.js`)

- One instanced ground-decal mesh (32 instances, the oldest recycled, `renderOrder` 1, y 0.05,
  `polygonOffset`).
- The shader is evaluated on the GPU from `(x, z, seed, t0)` and `uTime`.
- **Soot core:**
  - radius 20 u; spikes out to r 32 u along `C.spokes(seed)`, plus 10–16 smaller spikes of
    r 24–28 u;
  - hard spiky edge, 1–2 GIF px soft;
  - luminance multiplier 0.6 at full (GIF 0.25–0.32; owner: tuned down);
  - colour of the dark part (0.18, 0.14, 0.11) blended so the ground texture still shows at the fringe;
  - **alpha 0 until +900, then rising to full at +1900** (hidden under the column while it burns);
  - held 15 s, faded over 12 s.
- **Crater glow:**
  - emissive cracks and speckles (1.0, 0.43, 0.08) × 2 → 0 by +2000, inside r 12 u;
  - mostly hidden by the column; it shows for a moment after the base dies.
- **Overlaps do not stack:** take the darker of two (a max of darkness), not their product.
- The legacy `GroundDecals` keep ageing, so the grass clearings still work. GROUND hides their material
  (the `decal` piece).

### 1.8 Aircraft: AIRCRAFT (`js/vfx/aircraftFx.js`)

#### 1.8.1 Engine pearls and glow

- **Two rows**, one per engine. Nozzles at `NOZZLES` (±2, 3, −11) about the model origin (m3: ±1.6,
  2.65, −10.25).
- **Births:** 35/s per engine on the sim clock. In `step()`, record the nozzle position of every tick.
  Births are interpolated between ticks and stamped with sim time; no `Math.random`.
- **Each pearl stays where it was born** (world space) and drifts 1–2 u aft over its life.
- **Life 230 ms:** 5 bright pairs and 1 fading pair behind the nozzles at any moment.
- **Visible core diameter = 0.5 × the spacing** (spacing = speed / 35: 4.3 u at Level, 5.1 at the dives,
  6 at Toss), clamped to 2–3.3 u, with a soft halo to 1.6× at 30 %.
  - **The gaps between pearls stay at floor brightness:** never a continuous line.
  - PEARL flipbook (8 frames over the life), SPARK batch, `cover` 0.
- Colour:
  - 0–100 ms: warm white (0.93, 0.84, 0.69) × 1.3, adding about +70/+65/+35 over the floor;
  - 130 ms: (0.92, 0.80, 0.61);
  - 165 ms: light orange (0.85, 0.70, 0.55);
  - gone at 230 ms.
- **Glow:** 10/s per engine, GLOW cell, 4.2 → 6.6 → 1.4 u over 0.25–0.35 s, additive white α 0.4 → 1 → 0.
  It is the 10–12 GIF px warm hot spot at the nozzles.
- Hide `aircraft.flameGlow`, `aircraft.flameCore` and the engine and bomb light streaks (the `exhaust`
  piece), and restore them in `disable()`.

#### 1.8.2 Release flare (the drop cue)

- It starts at the aircraft's release tick − 6 ticks (100 ms before the bomb separates; GIF 80–160 ms),
  at the nozzles.
- In the first 100 ms it is a ball of 10 u, then a teardrop 14 × 10 u pointing aft:
  - core (1.6, 1.55, 1.45);
  - rim orange (0.88, 0.70, 0.50) 1.5–2 u wide.
- **It stays where it was born.** By +250 ms it turns lavender (0.82, 0.83, 0.93) and swells to a
  fluffy 12 × 10 u cloud; its alpha reaches 0 by +550 ms.
- Twin orange streaks follow for 120 ms after the release: AXIS 1.4 × 9 u, (0.85, 0.50, 0.30) × 1.2,
  along each engine's path.

#### 1.8.3 Warp in and out

- **Warp-in** at the point the aircraft reaches 0.6 s of flight before its release vertex; **warp-out**
  0.8 s after it. Both are computed from the path in `spawn()`.
- The aircraft is hidden (`object.visible = false`) outside that window. The path does not change.
- **In:** a burst 18–20 u wide in the GLOW batch:
  - WARP cell plus STAR6;
  - lavender-white (0.81, 0.84, 0.93) with an HDR core (1.6, 1.6, 1.7);
  - 6–10 short spark rays of 6–10 u, then a wisp;
  - α 1 → 0 over 400 ms.
- **Out:**
  - two 3–4 u bluish wingtip glows over the last 120 ms;
  - then a spiky star 16–18 u: centre white-pink (0.86, 0.78, 0.80) × 1.4, rim lavender
    (0.82, 0.84, 0.93), 6–10 thin rays;
  - α 1 → 0 over 480 ms.
- Both stay where they were born.
- Do not copy the cyan orbs, blue beams or spiky bubbles: they are Protoss shots and shields.

#### 1.8.4 Bomb, fighter and shadow

- **Bomb:**
  - Dark four-finned cross, colour (0.22, 0.16, 0.12), with no glow, no trail, no streak and no laser.
  - **Shown at 1.8× its OBJ size**: set `bomb.object.scale` in `update()` (cosmetic) and restore it in
    `disable()`. GIF: 21 × 19 px after release, 14 × 15 px at landing, about 8 u across the fins.
  - Hide `bomb.laser` and the bomb streak (the `bombTrail` and `exhaust` pieces).
- **Fighter:**
  - It reads as a near-black cut-out: body (35, 26, 24), sunlit upper wing (100, 83, 76).
  - Optional: in `createLayer()`, darken the shared aircraft material's team-colour tint towards
    (0.14, 0.10, 0.09), keeping the profile colour as a thin accent.
- **Shadow:** sharp and full-size, falling down-right of the fighter. It comes from the desert theme's
  sun direction (1.12).

### 1.9 Squadron ×5: AIRCRAFT (`js/entities/squadron.js`), INTEGRATION hooks

- **Trigger:** with the "Squadron ×5" checkbox on (default), a left click calls
  `game.callSquadron(hit)`. With it off, a click calls `callStrike` as today.
- **Aim points.** The pattern is centred on the clicked point P. The offsets are given in the camera
  frame (o_x to screen-right, o_z towards the viewer):
  (−35.8, −4.4), (−13.8, +34.6), (+13.2, −4.4), (+27.2, +33.6), (+9.2, −59.4) u.
  - In order: back-left, front-left, back-right, front-right, far-centre.
  - Neighbours are 40–49 u apart; all lie within 60 u of P.
  - World offset = o_x·(cos θ, −sin θ) + o_z·(sin θ, cos θ), with θ the camera yaw (`stage._theta`)
    read once at the click.
- **Heading:** 35° east of screen-north, ±3° per aircraft from a hash.
  - Screen-north is (−sin θ, −cos θ) and east is screen-right.
  - At θ = 0 that is azimuth −55° (`buildFlightPath`'s first draw = 0.8472).
  - Lanes are parallel, entering bottom-left and leaving top-right.
- **Paths.** Each aircraft gets a scripted `rand`:
  - the first 5 draws are [azimuth fraction, 0.25 (turn in from one fixed side), 0.2 (30° turn-in),
    0.75 (break to one fixed side), 0.0 (45° break)];
  - after that, `mulberry32(seed + k)`.
  - One `Math.random()` at construction gives the seed. `buildFlightPath` is pure, so the squadron
    builds all 5 paths at the click.
- **Cadence.** Impacts land at the first impact + **[0, 800, 1520, 2040, 3160] ms**, i.e. +[0, 48, 91,
  122, 190] ticks.
  - Aircraft 0 spawns at once (the harness relies on it). Its impact tick is I0.
  - Aircraft k spawns `I0 + C_k − impactTick_k` ticks after the click, where `impactTick_k` =
    `releaseTick + flyToGround(...).ticks`, computed exactly as `Aircraft` does.
  - If that delay is negative (it cannot be with the fixed draws, ±25 ticks against gaps of ≥ 31),
    spawn at once and accept a later impact.
- **Creating the aircraft:** each one only through
  `game.callStrike(aim_k, technique, { rand, squad: { id, index: k, count: 5 }, reticle: false })`.
  The technique is resolved once if it is "random"; all 5 use `settings.angleDeg`.
- **Reticles:**
  - All 5 appear at the click (the GIF shows all 5 rings at f0, before any bomb falls):
    `new Reticle(game, x_k, z_k, ticksToImpact_k, { radius: 24, style: 'sc2' })`, pushed to
    `game.reticles`.
  - Look: a double ring of radius 24 u. The outer band is 2.5 u wide; the inner band is 1.5 u wide at
    0.7 R.
  - Translucent salmon-red (0.80, 0.42, 0.33) at a 0.55, reading about +60 R over the floor.
  - A thin countdown arc sweeps from full to empty at the exact impact tick.
  - A 1 u centre dot marks the aim point.
  - The reticle fades out over 160 ms after its own impact (GIF: unreadable 120–200 ms after).
  - No blinking fill.
- **Result:** 5 bombs, each within 1e-12 u of its own reticle centre, on 5 known ticks. A burning
  column is always on screen from the first impact to the last + 1.3 s.

### 1.10 Camera: AIRCRAFT (`js/vfx/cameraFx.js`), INTEGRATION (`scene.js`)

- **Default view: SC2's.** Pitch 56° (scene `phi`), yaw 0 (`theta`; the camera on +z looking at −z, so
  screen-up is world −z), radius 340 u, vertical FOV 27°, target at the map centre.
  - `cameraFx` sets it once in `createLayer()`:
    `stage.setView({ phi: 56°, theta: 0, radius: 340, fov: 27, target: {x: 0, z: 0}, snap: true, asDefault: true })`.
  - If `cameraFx` fails to load, today's view stays.
- **Controls:** right-drag orbits, the wheel zooms (120–1500 u). New:
  - WASD and the arrow keys pan the target at 0.9 × radius u/s;
  - middle-drag pans;
  - C returns to the default view.
  - The target is clamped to ±500 u.
- **Shake:** the GIF shows none. `cameraFx` owns the `shake` piece. A subtle optional thump of 0.4 u
  peak camera offset, decaying over 150 ms and capped at 0.8 u when shakes pile up, stays under 1.5 px
  at 1050 px wide. Constant `SHAKE_U` = 0.4; set it to 0 for a strict SC2 look.

### 1.11 Audio: AUDIO (`js/core/audio.js`)

Keep `init()`, `setMuted(m)`, `explosion(scale)` and `whistle(durSec)`. Add `release()`, `flyby(sec)`,
`warpIn()` and `warpOut()`; callers use `?.()`.

- **Impact (`explosion`, played in `_detonate` on the impact tick).** Five parts:
  1. **Crack:** white noise through a 1.2 kHz highpass, 2–3 ms attack, 60–90 ms exponential decay,
     peak 1.0.
  2. **Slap:** a 300–700 Hz bandpass on noise, 15 ms attack, 350 ms decay, 0.6.
  3. **Sub rumble:** a sine 52 → 26 Hz over 0.9 s, gain 1.0 → 0 by 1.4 s.
  4. **Tail:** noise through a lowpass sweeping 120 → 40 Hz over 2.0 s, 0.5.
  5. **Debris crackle:** 25–40 clicks (2–4 ms noise bursts, 2–5 kHz bandpass) scattered from 0.25 to
     1.4 s with falling density.
  - A `DynamicsCompressor` on the master, so 5 bombs in 3.2 s never clip.
- **Release (`release()`, called in `releaseBomb`):** a metallic clunk, sines at 180 Hz and 430 Hz over
  60 ms, at 0.35. The existing whistle stays, 30 % quieter.
- **Fly-by (`flyby(sec)`, called by `aircraftFx` at warp-in with the warp window's length):**
  - noise through a bandpass sweeping 900 → 350 Hz, plus a soft sawtooth whine at 1.4 → 0.9 kHz;
  - the gain swells 0 → 0.35 at the release and falls to 0 at warp-out + 0.5 s.
- **Warp (`warpIn()`, `warpOut()`, called by `aircraftFx` in `step()` when a warp tick is crossed):**
  - a "zip": a sine 300 → 2400 Hz for in, 2400 → 300 Hz for out, over 140 ms;
  - plus a shimmer of 3 detuned sines at 3–4 kHz with a 250 ms decay;
  - gain 0.25.
- **No `Math.random` after `init()`** (use a seeded LCG), and the noise buffers are filled at `init()`
  with that LCG. Gameplay draws must not move when sound is on.

### 1.12 Ground theme: GROUND (`js/core/ground.js`), INTEGRATION (`scene.js`, key G)

- **Desert/badlands is the default.** Target displayed colours at the `sc2` camera (sampled from f000):
  - **Stone plates:** (148–167, 126–152, 104–137), irregular slabs 15–40 u across, separated by
    1–2 GIF px dark cracks (75–95, 62–75, 52–60).
  - **Packed sand, lit:** (130–150, 100–118, 70–85). In shade: (68–92, 56–73, 45–56).
  - **Darker badland rock patches:** about (84, 70, 58).
- **Everything procedural:** use the shader, the already-loaded `ground_noise` map and hash noise. No
  new image files.
  - The build prompt's optional `assets/textures/desert_*.png` made with Node is allowed only if they
    are generated by a script in `tools/`.
- **Exports:**
  - `THEMES = { desert, grass }`, `DEFAULT_THEME = 'desert'`.
  - `Terrain.setTheme(name)` returns that theme's
    `{ sky, fogNear, fogFar, ambient: [hex, i], sun: [hex, i], fill: [hex, i], sunDir: [x, y, z] }`.
  - Desert theme values:
    - sky 0xb9a78f;
    - ambient [0xa89c8c, 0.65];
    - sun [0xfff0d8, 1.9];
    - fill [0x6688aa, 0.35];
    - **sunDir (−0.83, 0.50, −0.25)**, i.e. 30° high from the upper-left of the default view, so
      shadows fall down-right as in the GIF.
  - Grass keeps today's values: sky 0x8fb8d8, fog 900/2600, ambient [0x99aabb, 0.7],
    sun [0xfff4cc, 1.8] from (420, 720, 270), fill [0x4488cc, 0.5].
- **The switch changes uniforms and colours only** (no recompile). Both palettes are in the one shader.
  The grass mesh is visible only on the grass theme on HIGH.
- Keep `Terrain(scene, renderer, mapSize)`, `.update(time, decals)`, `.setQuality(hi)`, `.addRocks(avoid)`
  and `concreteMaterial(color)`. Lit surfaces stay ≤ 1. No new lights.
- `ground.js` is imported statically by `scene.js`, so a broken copy stops the page for everyone. Develop
  it in a `.wip.js` copy (section 2.2).

---

## 2. Architecture and ownership

### 2.1 Roles and files (from the build workflow's ROLE OWNERSHIP; it wins)

| Role | Owns |
|---|---|
| INTEGRATION | `js/core/game.js`, `js/entities/aircraft.js`, `js/entities/bomb.js`, `js/core/scene.js`, `js/core/post.js`, `index.html`, `css/styles.css`, `js/vfx/strikeFx.js`, `js/vfx/common.js`, `js/vfx/stubs/*`, `tools/harness/capture.mjs`, `README.md`, `CHANGES.md`. This spec adds: `js/entities/effects.js` (only the `Reticle` options of 2.10, which no role owns), and the new `tools/harness/measure.mjs` and `tools/harness/png.mjs`. |
| TEXTURES | `js/vfx/textures.js`, `tools/atlas-view.html`, `tools/harness/atlas.mjs` |
| SPRITES | `js/vfx/sprites.js`, `tools/sprites-bench.html`, `tools/harness/perf.mjs` |
| COLUMN | `js/vfx/billows.js` (layer `column`), `js/vfx/timeline.js` (seeded by INTEGRATION in phase 0) |
| CORE | `js/vfx/impactCore.js` (layer `core`) |
| GROUND | `js/vfx/groundFx.js` (layer `ground`), `js/core/ground.js` |
| AIRCRAFT | `js/vfx/aircraftFx.js` (layer `aircraft`), `js/vfx/cameraFx.js` (layer `camera`), `js/entities/squadron.js` |
| AUDIO | `js/core/audio.js` |
| Frozen | `js/physics/ballistics.js`, `js/entities/flightPaths.js`, `js/entities/target.js`, `js/core/vfx.js` (`vfx-preview.html` uses it), `js/core/assets.js`, `js/core/sky-light.js`, `js/main.js`, `tools/test_*.mjs`, `tools/bench_*.js`, `tools/harness/compare.ps1`, `tools/harness/ref/*` |

Every role also owns `docs/sc2/<role>.md`, in lower case: notes, measurements, sheets and "Requests".

### 2.2 Rules for everyone

1. **Edit only your files.** Put anything you need elsewhere under "Requests" in your notes file and work
   around it. There is no git.
2. **Keep live files working.** Develop in `<name>.wip.js` and test with `--swap real=wip`. Publish only
   after a green run, both alone (`--fxonly <layer>`) and with every layer on.
3. **Physics, paths, the release solver and damage are untouched.** Both node tests print `PASS`.
4. **No `Math.random()` in `js/vfx/*` or `squadron.js`'s drawing code.** Use `hash(ev.seed, i)`. The
   squadron draws exactly one `Math.random()` per click.
5. **Nothing drawn reads the wall clock:** no `performance.now`, `Date.now`, `setTimeout`, CSS
   transitions or accumulated `dt`. Everything drawn is a closed form of render time `t` and `ev.t0`.
   The only history allowed is sim-time samples taken in `step()` (pearls) and per-particle constants
   computed in `impact()`.
6. **No GPU resource after init.** No `new THREE.*Material`, texture, geometry, light or mesh in event
   or frame code, no `needsUpdate` on materials, and no change in the number of lights. Create
   everything in `createLayer()`; the warm-up compiles it.
7. **Imports:** layers import only `./common.js` and `./timeline.js` (GROUND may import
   `../core/ground.js`; the squadron may import `flightPaths.js` and `ballistics.js` read-only). Never put
   a query string on a module import.
8. **Every strike looks the same.** Do not size anything by `ev.scale`. Seeded detail is the only
   variation.
9. English in code, comments and notes.

### 2.3 Hub, events, time and `ctx` (`js/vfx/strikeFx.js`, INTEGRATION, frozen after phase 0)

```js
const LAYERS = [['core', './impactCore.js'], ['column', './billows.js'], ['ground', './groundFx.js'],
                ['aircraft', './aircraftFx.js'], ['camera', './cameraFx.js']];
export class StrikeFX {
    constructor(game); async init();
    impact(info) -> ImpactEvent; release(info) -> ReleaseEvent; spawn(info) -> SpawnEvent;
    step(simTime);                 // end of every tick
    update(renderTime);            // after stage.updateCamera(), before stage.render()
    warmUp(renderer, scene, camera); endWarmUp();
    setQuality(q); setNapalm(on); enable(name, on); owns(piece); stats(); get loaded(); firstImpactT0;
}
```

- **Loading.** `game.js` imports the hub dynamically inside `try/catch`. On failure `game.fx` stays
  `null` and the old effects run. Each layer is imported in its own `try/catch`; the first throw from
  any layer call marks that layer dead and logs it once. The hub requires WebGL2.
- **Isolation flags:**
  - `window.__fx = { only, off, legacy }` is read at `init()`. The harness sets it before page scripts
    with `--fxonly`, `--fxoff` and `--legacy`.
  - **And** `window.__fxOnly` / `window.__fxOff` (arrays) are checked on every `update()` and applied
    through `enable()`, so `--eval "window.__fxOnly=['column']"` works after load, as the build prompts
    say.
- **Events.** One object per event goes to every layer; treat it as read-only.
  - `ImpactEvent`: `{ id, seed, t0, x, y: 0, z, pos, vel, speed, dir, fwd, side, heading, dip, scale, technique, squad, napalm, burnSec }`.
  - `ReleaseEvent`: `{ id, seed, t0, aircraft, bomb, pos, vel, fwd, technique, squad, impact: { x, z, t0 } }`.
    The impact is predicted with `flyToGround`, so it is exact.
  - `SpawnEvent`: `{ id, seed, t0, aircraft, technique, squad }`.
- **Time:**
  - impact `t0 = _simTime + frac/60`;
  - release `t0 = _simTime + 1/60`;
  - spawn `t0 = _simTime`;
  - `renderTime = _simTime − 1/60 + alpha/60`;
  - a layer draws from `ms = max(0, (t − ev.t0)·1000)`. An event can be drawn at most one tick early,
    which is the GIF's "light leads the fire by one frame".
- **`ctx`:**
  `{ THREE, game, stage, scene, renderer, camera, sprites, atlas, C, TL, quality, lod, hdr, simTime(), lights: { flash({x, y, z, color, peak, dist, t0, track, flicker, tag}), stop(tag) }, punch({t0, exposure}), shake(amount) }`.
  - `lights.flash` intensity = `peak · key(track, (t − t0)·1000)`.
  - The pool holds the 4 PointLights taken over from `game.vfx`. With all 4 busy, a new flash takes
    the dimmest. Idle lights sit at intensity 0 and y = −1000.
- **Live objects** a layer may read: `aircraft.object`, `.pos/.prevPos/.quat`, `.released`, `.mover`,
  `.path` (`points`, `releaseIndex`, `releaseTick`), `.impactTick`, `.flameGlow/.flameCore`;
  `bomb.object`, `bomb.body`, `bomb.laser`, `bomb.streak`; `game.aircraft`, `game.bombs`.
  - Never write a physics field.
  - Setting `visible` or `scale` on drawn objects is allowed (cosmetic) and must be undone in
    `disable()`.

### 2.4 `js/vfx/common.js` (INTEGRATION, frozen)

```js
export const TAU, MODE = { BILLBOARD: 0, GROUND: 1, AXIS: 2 }, BATCH = { GROUND: 0, VOLUME: 1, GLOW: 2, SPARK: 3 };
export const BATCH_CAP = [256, 2048, 1024, 4096];
export const PIECE = { EXPLOSION: 'explosion', DEBRIS: 'debris', FLASH: 'flash', SHAKE: 'shake', RELEASE: 'releaseFlash',
                       EXHAUST: 'exhaust', BOMB_TRAIL: 'bombTrail', NAPALM: 'napalmFx', DECAL: 'decal' };
export const CELL = { EXPLO: 0, EXPLO_N: 32, FUME: 32, FUME_N: 32, SMOKE: 64, SMOKE_N: 4, GLOW: 68, STAR4: 69, STAR6: 70,
                      RAY: 71, FIRESTREAK: 72, RING: 73, ROCK: 74, ROCK_N: 4, PEARL: 78, PEARL_N: 8, FLAME: 86, FLAME_N: 4,
                      WARP: 90, DOT: 91, NOISE: 92, SPARK: 93, GOURD: 94, GOURD_N: 2 };
export const RAMP = { FIRE: 0, FUME: 1, SMOKE: 2, SPARK: 3, PEARL: 4, WARP: 5, TAIL: 6, EMBER: 7 };
export const RAMP_OWNER = ['column', 'column', 'column', 'core', 'aircraft', 'aircraft', 'core', 'core'];
export clamp, lerp, sstep, hashInt(n), hash(i, salt), key(track, ms), keyColor(track, ms, out), births(rateTrack, stepMs),
       local(ev, f, s, u, out), dragPos(p0, v0, k, a, t), dragVel(v0, k, a, t), firstHit(y0, vy0, k, a), mulberry32(seed);
export function spokes(seed, n = 18)   // -> [{ a: angle (rad), len: 0..1, w: 0..1 }], at least 12° apart; CORE spokes and GROUND spikes
```

- `key()` is piecewise linear and held at both ends.
- `hashInt` is an integer hash with no `sin`.
- `dragPos` is the closed form of dv/dt = a − k·v.

### 2.5 `js/vfx/timeline.js` (seeded by INTEGRATION from this section; COLUMN owns it afterwards)

These are the impact tracks that more than one layer must agree on. Builders read them and never copy
them. To change one, write a request to COLUMN; meanwhile use a local `TL_OVERRIDE_<NAME>`.

```js
export const FX_SCALE = 1.0;                       // every impact size/distance × this; durations unchanged
export const CAMERA = { pitchDeg: 56, fovDeg: 27, dist: 340 };
export const COLUMN = { ball: { d: 36, y: 10 }, neck: { d: 22, y: 32 }, cap: { d: 18, y: 56 },
                        whiteTop: 64, top: 76, grow: [[0, 0.92], [160, 1]],
                        rise: [[0, 0], [280, 0], [800, 8], [1600, 9]] };          // u, at FX_SCALE 1
export const HEAT_CAP  = [[0,1.15],[240,1.02],[320,0.92],[400,0.88],[480,0.81],[560,0.76],[640,0.71],[800,0.68],
                          [880,0.58],[1280,0.52],[1360,0.41],[1440,0.27],[1520,0.12],[1600,0.05],[1760,0]];
export const HEAT_BASE = [[0,1.25],[240,1.12],[320,0.98],[440,0.86],[560,0.76],[640,0.68],[800,0.62],[880,0.52],
                          [960,0.38],[1040,0.28],[1120,0.18],[1200,0.10],[1280,0.05],[1440,0]];
export const heatAt = (ms, h) => lerp(key(HEAT_BASE, ms), key(HEAT_CAP, ms), h);   // h: 0 ball … 1 cap
export const SKIN  = [[0,0.50],[320,0.40],[640,0.25],[1000,0.18],[1600,0.10]];      // T taken off the skin sprites
export const HEATK = [[0,0.25],[240,0.35],[400,0.70],[800,0.80]];                  // atlas heat contrast
export const DEAD  = { below: 0.12, cover: 0.55, rgb: [0.20,0.18,0.17],
                       clear: [[1520,1],[1760,1],[2240,0.45],[2560,0.15],[2880,0]] };
export const LIGHT = { color: 0xff6c00, y: 13.2, dist: 45, peak: 2.5,
                       track: [[0,1],[400,1],[480,0.86],[560,0.74],[640,0.6],[720,0.4],[800,0.3],[880,0.12],[1000,0]] };
export const PRELIGHT = [[-33,0],[-17,0.6],[0,1]];  // optional, from ReleaseEvent.impact.t0
export const GROUND_GLOW = LIGHT.track;
export const FLANK_GLOW = [[0,1],[160,0]];
export const RAYS_A = [[0,1],[120,1],[160,0.85],[240,0.4],[320,0]];
export const SPOKES = { n: [14,20], r0: 15, r1: [22,32], w: [1.5,3], rgb: [0.22,0.15,0.09],
                        a: [[0,0.75],[1000,0.6],[1500,0.6],[3000,0]] };
export const NEEDLES_A = [[0,0],[80,1]];           // then the per-particle life fade
export const CINDERS = { from: 280, count: [20,25], r: [15,40], fade: [500,1000], long: [3,5], longMs: [3500,4000] };
export const SMOKE_RING = { n: 24, r: [13,17], w: [[0,10],[2000,22]], rgb: [0.12,0.10,0.09],
                            a: [[160,0],[400,0.5],[1000,0.5],[2500,0]] };
export const DECAL = { size: 64, hold: 15000, fadeOut: 12000, crater: [[0,2],[2000,0]] };
export const SOOT  = { rCore: 20, rSpike: 32, ratio: 0.6, a: [[0,0],[900,0],[1900,1]] }; // ratio = luminance multiplier at full
export const RAMPS = [ /* the 8 default rows of section 2.7 */ ];
```

### 2.6 Sprite engine (`js/vfx/sprites.js`, SPRITES)

```js
export class SpriteEngine {
    constructor({ THREE, scene, renderer, atlas, quality, hdr });   // 4 batches at BATCH_CAP, created once
    spec();  begin(t);  put(batch, spec) -> bool;  end(camera);  setQuality(q);  setHdr(on);  clear();
    stats() -> { ground, volume, glow, spark, dropped, sortMs, uploadMs };
}
SpriteSpec = { x, y, z, w, h, rot, mode, ax, ay, az, cell, frames, frame, r, g, b, a, cover,
               ramp, temp, heatK, soft, boil, sortBias, pull, erode };   // defaults as architecture.md §6; pull = erode = 0
```

- **Immediate mode.** Layers `put()` every sprite every frame between `begin` and `end`. VOLUME is
  sorted back to front by view depth + `sortBias`. An empty batch is hidden.
  - The build prompt's "GPU emitter" is **not** required. SPRITES may move evaluation to the GPU
    internally only if the API and determinism stay as they are.
- **Batches:**

  | Batch | renderOrder | Capacity | Order | Used for |
  |---|---|---|---|---|
  | GROUND | 2 | 256 | as put | flat ground sprites |
  | VOLUME | 20 | 2048 | sorted | column, billows, smoke |
  | GLOW | 21 | 1024 | as put | rays, warp, glow |
  | SPARK | 22 | 4096 | as put | needles, sparks, rocks, trail dots, pearls, embers |

  All share one program and the blend `(ONE, ONE_MINUS_SRC_ALPHA)`, with `depthTest` on,
  `depthWrite` off, fog off, `frustumCulled = false`, and no shadows.
- **Modes:**
  - BILLBOARD: a camera-facing quad.
  - GROUND: a flat quad at `max(y, 0.05)`; its long side lies along (cos rot, 0, sin rot).
  - AXIS: the long side lies along (ax, ay, az), turned about that axis to face the camera.
- **Per pixel:**
  1. Coverage `A = a · tex.r`. With `erode > 0`, `A *= smoothstep(erode, erode + 0.2, tex.r)`.
  2. Tone `T = temp · mix(1, tex.g, heatK) + boil · (noise(tex.b, tex.a, uTime) − 0.5)`.
  3. Colour = `rampRGB(T) · rampBright(T) · rgb` when `ramp ≥ 0`, else `rgb · mix(1, tex.g, heatK)`.
  4. Ground softness over `soft` u, exact against y = 0.
  5. Near fade.
  6. Output `vec4(col·A, A·cover)`.
- **`pull` (new):** move the quad's centre toward the camera by `pull` u along the view ray and scale
  `w` and `h` by (depth − pull)/depth, so its screen footprint is unchanged. The ground plane then does
  not cut a big low sprite, and its soft fade does not eat it.
- **HDR fallback:** with `uHdr` = 0 the shader applies the composite's tone curve itself.
- **LOW:** nearest flipbook frame, no frame blending; layers halve their counts and multiply sizes by
  1.25.
- **The phase-0 stub** (`stubs/sprites0.js`, also published as `sprites.js`) has the full API, the 3
  modes, cells, flipbooks (nearest frame), ramps and the cover blend. It has no sort, softness, near
  fade, boil, pull or erode. SPRITES adds those without changing a signature.
- **Budgets:** sort and upload ≤ 0.5 ms for 3000 sprites, and no garbage per frame.

### 2.7 Atlas and ramps (`js/vfx/textures.js`, TEXTURES)

```js
export async function buildAtlas(renderer, { ramps }) // -> { texture, ramps, cols: 8, rows: 12, cellPx: 256, pixels, ms }
export function atlasCanvas(atlas, { channel = 'rgba', cells = null } = {})
```

- **Texture:** a 2048 × 3072 RGBA8 `DataTexture` of 8 × 12 cells of 256 px. Cell c sits at column
  c % 8, row ⌊c/8⌋. Mipmaps on, clamp to edge, `flipY` false.
  - It is baked once on the GPU into a render target, read back, then the target and bake materials are
    disposed.
  - Deterministic (integer hash) and ≤ 300 ms.
- **Channels (this overrides the build prompt's "normals in G/B, heat in A"):**
  - R = coverage.
  - G = heat or tone: 1 in lump centres, 0 in creases and in a crust over the outer 3–6 % of fire cells.
    Smoke and rock cells use a baked shade lit from the upper left. Glow cells use 1.
  - B, A = two static noises (for the boil).
  - No normal maps: the GIF's fire is self-lit (`gif_aftermath_column.md` §2).
- **Content stays inside a disc of radius 120 px.** "Up" (+v) runs toward larger rows. Long cells
  (RAY, FIRESTREAK, SPARK, FLAME, GOURD) span v from 8 to 248 px.
- **Cell table:**

  | Cells | Name | Recipe |
  |---|---|---|
  | 0–31 | EXPLO | 8–12 soft balls on a cluster plus ridged fbm; silhouette constant to frame 20, lumps evolve, frames 21–31 erode (1.1.5) |
  | 32–63 | FUME | 14–18 smaller balls, 6–12 lumps across, strong rim crust |
  | 64–67 | SMOKE | `fbm(3p)·(1 − r²)`, shade in G |
  | 68 | GLOW | `exp(−6r²)` |
  | 69, 70 | STAR4, STAR6 | 4- and 6-spike flares with a small core |
  | 71 | RAY | thin streak along +v: bright foot, soft wispy top, `exp(−(u/0.22)²)` across |
  | 72 | FIRESTREAK | tapered streak, white core, orange edge in G |
  | 73 | RING | thin bright rim at r 0.88 (spare; the shock ring is not built) |
  | 74–77 | ROCK | 6–9-gon chips, shade in G |
  | 78–85 | PEARL | puff: a bright core at r ≤ 0.3, soft halo to r 0.5, cooling over the 8 frames |
  | 86–89 | FLAME | teardrop tongues (napalm) |
  | 90 | WARP | small stars and arcs (blue-white crackle) |
  | 91 | DOT | hard dot (core 25 px) with a soft halo to 120 px |
  | 92 | NOISE | tileable value noise, 4 channels |
  | 93 | SPARK | capsule along +v, hot head at v 0.85 |
  | 94, 95 | GOURD | vertical gourd silhouettes (1.1.5) |

- **Ramps:** a 256 × 8 RGBA8 texture. T ∈ [0, 1.25] maps to u = T/1.25; A stores the brightness / 4.
  The default rows:

  | Row | Stops |
  |---|---|
  | FIRE, FUME | section 1.1.6 |
  | SMOKE | 0: (20, 18, 16); 0.5: (55, 50, 47); 1: (96, 90, 84) |
  | SPARK | 0: (232, 117, 40) × 1.5; 0.5: (255, 200, 140) × 2.5; 1: (255, 245, 230) × 3.5; 1.25: × 4 |
  | PEARL | 0: (205, 160, 120); 0.5: (236, 205, 160) × 1.2; 1: (245, 225, 190) × 1.5; 1.25: × 1.8 |
  | WARP | 0: (60, 70, 150); 0.5: (180, 190, 240) × 1.3; 1: (215, 218, 240) × 1.8; 1.25: (255, 255, 255) × 2.4 |
  | TAIL | 0: (210, 92, 56) × 1.1; 0.6: (235, 200, 150) × 1.3; 1: (245, 230, 200) × 1.5 |
  | EMBER | 0: (90, 40, 25); 0.5: (175, 128, 102); 1: (230, 170, 120) × 1.4 |

  A layer may override the rows `RAMP_OWNER` gives it through `export const RAMPS`.
- **The phase-0 stub** (`stubs/textures0.js`) gives every cell a CPU placeholder of the right class at
  64 px, and the ramps.

### 2.8 Layer template and the legacy switch-off

```js
export const RAMPS = { /* own rows only */ };
export function createLayer(ctx) {         // all GPU resources and specs here
    return { replaces: [], impact(ev) {}, release(ev) {}, spawn(ev) {}, step(simTime) {},
             update(t, frame) {}, warmUp() {}, clear() {}, setQuality(q) {}, setNapalm(on) {},
             disable() {}, stats() { return {}; } };
}
```

- `frame = { t, dt, camera, quality, lod, hdr, viewH, pxK }`.
- A layer lists a legacy piece in `replaces` only once its own version looks better. The hub then wraps
  the legacy method so it does nothing while that layer is loaded, enabled and alive.

| Piece | Legacy | Owner |
|---|---|---|
| `explosion` | `vfx.explosion` | column |
| `napalmFx` | `vfx.napalmTail/Ignite/Burn/Smoulder`, `vfx.burnLight` | column |
| `debris` | `vfx.strikeDebris` | core |
| `flash` | `hud.flash` | core (dropped) |
| `shake` | `stage.addShake` | camera |
| `releaseFlash` | `vfx.releaseFlash` | aircraft |
| `exhaust` | `vfx.engineExhaust`, engine and bomb streaks | aircraft |
| `bombTrail` | `vfx.flameTrail` | aircraft |
| `decal` | `GroundDecals` meshes (hidden; they keep ageing) | ground |

The hub hides `vfx.fire/smoke/flames.points` once every piece feeding them is owned (`architecture.md`
§4.6).

### 2.9 Budgets, warm-up, quality

- **Sprites per strike on HIGH:**

  | Layer | GROUND | VOLUME | GLOW | SPARK |
  |---|---|---|---|---|
  | column | 0 | ≤ 260 (+120 napalm) | ≤ 10 | 0 |
  | core | ≤ 24 | 0 | ≤ 20 | ≤ 500 |
  | ground | own decal mesh | 0 | 0 | 0 |
  | aircraft, per aircraft | ≤ 6 (reticle is not a sprite) | 0 | ≤ 30 | ≤ 40 |

  LOW is half of each.
- **Draw calls:** ≤ 70 for one strike and ≤ 85 at a squadron's peak (build prompt). Baseline today: 58.
- **No new program during play.** The meta must show `programs == programsBefore`.
- **CPU:** `fx.stats().ms` ≤ 1.5 ms per frame with 5 live strikes on HIGH, ≤ 0.4 ms per layer.
- **GPU:** the median frame cost from `window.__cost()` rises by ≤ 4 ms.
- **Warm-up:**
  - `fx.warmUp()` puts one sprite in each batch and lets each layer show one of each mesh.
  - Then the existing `renderer.compile` and `stage.render` run.
  - `fx.endWarmUp()` clears.
  - The theme switch and the quality switch must not compile VFX programs.
- **HDR:** see 0.7. With no float target (`ctx.hdr` false), scale HDR boosts down to
  `1 + 0.3·(k − 1)`.

### 2.10 Phase 0: the exact integration edits (do these first, alone)

Before anything else:

1. Confirm `backup_before_sc2_vfx_2026-11-14.zip` exists.
2. Run both node tests.
3. Take a baseline capture with `--cam sc2old`.

**`js/core/game.js`**

1. **Constructor:** `this.fx = null; this.squadrons = []; this._Squadron = null;` and add
   `squadron: true` to `settings`.
2. **`init()`:** call `await this._initFx();` after the status line that follows `loadAssets()`, and
   before `_spawnTargets()` and `_warmUpShaders()`.
   - `_initFx()` imports `../vfx/strikeFx.js` (unless `__fx.legacy` or `?fxlegacy=1`) and
     `../entities/squadron.js`, each in `try/catch` (`architecture.md` §11).
   - Add `get simTime()`.
3. **`_bindUI()`:**
   - Q also calls `this.fx?.setQuality(q)`.
   - The napalm binding also calls `this.fx?.setNapalm(el.checked)`.
   - New binding: `bind('enable-squadron', el => { this.settings.squadron = el.checked; })`.
   - **G:** `const th = this.stage.setTheme(this.stage.themeName === 'desert' ? 'grass' : 'desert');`,
     then a status line saying "Ground: <name>".
   - **C:** `this.stage.resetView()`.
   - **WASD / arrow keys:** `this.stage.panKey(code, down)`, ignored while an input element has focus.
4. **`_warmUpShaders()`:** `this.fx?.warmUp(...)` is its first line, and `this.fx?.endWarmUp()` comes
   right after `this.stage.render()`.
5. **`_onPointerDown()`:**
   `if (this.settings.squadron && this._Squadron) this.callSquadron(hit); else this.callStrike(hit);`
6. **`callStrike(target, technique = this.settings.technique, opts = {})`:**
   - `new Aircraft(this, technique, target, this.settings.angleDeg, opts)`;
   - push the `Reticle` only if `opts.reticle !== false`;
   - `this.fx?.spawn({ aircraft, t0: this._simTime })`;
   - `return aircraft`.
7. **`callSquadron(target, technique)`:** resolve "random" once, then
   `const s = new this._Squadron(this, target, technique, this.settings.angleDeg); this.squadrons.push(s); return s;`.
   It falls back to `callStrike` if there is no squadron class.
8. **`releaseBomb()`:**
   - after `_released.push(bomb)`: `bomb.technique = aircraft.technique; bomb.squad = aircraft.squad;`;
   - at the end: `this.sound.release?.(); this.fx?.release({ aircraft, bomb, pos, vel, t0: this._simTime + 1 / PHYSICS.TICK_HZ });`.
9. **`_detonate(bomb, x, z, frac = 0)`:** right after `const scale = …` (the same `Math.random` call in
   the same place), add
   `this.fx?.impact({ x, z, vel: { x: bomb.body.vx, y: bomb.body.vy, z: bomb.body.vz }, frac, scale, t0: this._simTime + frac / PHYSICS.TICK_HZ, technique: bomb.technique, squad: bomb.squad, napalm: this.settings.napalm, burnSec: NAPALM_BURN_SEC });`.
   Everything else stays in order.
10. **`tick()`:**
    - first line: `stepAll(this.squadrons, s => s.step());`;
    - pass `impact.frac` to `_detonate`;
    - after `this.vfx.now = …`: `this.fx?.step(this._simTime);`.
11. **`_frame()`:** after `this.stage.updateCamera(dt / 1000)`: `this.fx?.update(this.renderTime);`.

**`js/entities/aircraft.js`**

- `constructor(game, technique, target, angleDeg, opts = {})`.
- `this.squad = opts.squad || null;`.
- `buildFlightPath(technique, this.target, angleDeg, opts.rand || Math.random)`.
- Nothing else.

**`js/entities/bomb.js`**

- `step()` returns `{ x, z, frac: t }`. Nothing else.

**`js/entities/effects.js` (Reticle only)**

- `constructor(game, x, z, impactTick, opts = {})`.
- Scale `opts.radius ?? PHYSICS.BLAST_RADIUS * 1.1`.
- Uniform `uStyle` (0 today's look, 1 `'sc2'`, section 1.9) in the same shader, so there is still one
  program.
- The sc2 style draws:
  - the double salmon ring (outer band 2.5 u, inner 1.5 u at 0.7 R);
  - the countdown arc (`uProgress`);
  - a 1 u centre dot;
  - no blinking fill;
  - a 160 ms fade after impact.

**`js/core/scene.js`**

- Use `import * as Ground from './ground.js'` and `new Ground.Terrain(...)`, so a missing export cannot
  break the module link.
- **Theme:** `this.themeName = Ground.DEFAULT_THEME || 'grass'`; `setTheme(name)` calls
  `this.terrain.setTheme?.(name)` and applies the returned
  `{ sky, fogNear, fogFar, ambient, sun, fill, sunDir }` to the background, fog, the three lights and
  `sun.position = sunDir·900`. Missing fields fall back to today's values. No recompile.
- **`setView({ phi, theta, radius, fov, target, snap, asDefault })`:**
  - eased targets, or set at once with `snap`;
  - `fov` is applied at once with `updateProjectionMatrix()`;
  - `asDefault` stores the view for `resetView()`.
- **Pan target** `_tx, _tz`, eased like the orbit, by WASD/arrows (`panKey`) and middle-drag. It is
  clamped to ±500 u. The camera looks at `(_tx, 0, _tz)`.
- `addShake` stays as it is.

**`js/core/post.js`**

- `this.bloomGain = 1`, and `uBloomStrength = 0.6 / max(1, n − 1) · gain · this.bloomGain`.

**`index.html`, `css/styles.css`**

- Add `<label class="toggle"><input type="checkbox" id="enable-squadron" checked><span></span>Squadron ×5</label>`
  in `.toggles`.
- Set the hint line to "… · WASD pan · C reset view · G ground".
- Bump the entry script to `js/main.js?v=7`.

**New files**

- `js/vfx/strikeFx.js`, `common.js`, `timeline.js` (section 2.5 values).
- `js/vfx/stubs/sprites0.js` and `stubs/textures0.js`, copied as the first `sprites.js` and
  `textures.js`.
- One stub per layer (`impactCore.js`, `billows.js`, `groundFx.js`, `aircraftFx.js`, `cameraFx.js`):
  `export function createLayer(ctx) { return { replaces: [], update() {} }; }`.
- A working `js/entities/squadron.js` with the section 1.9 schedule. Its reticles may use the default
  style until AIRCRAFT refines it.
- `README.md` (the `js/vfx` layout, the squadron, the keys) and a `CHANGES.md` entry.

**`tools/harness/capture.mjs`**

1. **Cameras:**
   - `sc2` becomes **the reconstructed SC2 camera**: `fov 27`, `at = T`, `eye = T + (0, 281.9, 190.1)`.
     For a single strike, `T = impact − G[anchor]`. With `--squadron 1`, `T = click − Gc` with
     Gc = (1.8, 0, 7.4).
   - The old preset becomes `sc2old`.
   - New `follow`: `at` = aircraft 0's drawn position, `eye = at + (0, 60, 75)`, `fov 32`.
   - `close`, `side` and `top` are unchanged.
2. **`--anchor 1..5`** (default 1) uses the G table of section 0.4. With `--squadron 1`, aircraft 0's
   impact then lands on S1's screen point automatically.
3. **`--fxonly a,b`, `--fxoff a,b`, `--legacy 1`** set `window.__fx` in the
   `addScriptToEvaluateOnNewDocument` source. `--eval` stays.
4. **`--swap real=wip[,…]`:** the static server serves the wip file's bytes at the real URL.
5. **Napalm defaults to 0;** `--napalm 1` turns it on.
6. **Robust stepping:** count simulated ticks (`Math.round(game._simTime * 60)`), not frames.
7. **Frame label timing:** the target tick for a label `ms` is `impact + 1 + round(ms·0.06)`.
8. **`--ruler 1`:** a 1 u-thick pole 120 u tall with alternating 10 u bands (`MeshBasicMaterial`) at
   impact + 30 u along screen-right. It is added and rendered once before `programsBefore` is read.
9. **Meta, per frame:** `age = renderTime − fx.firstImpactT0`, and draw calls.
   **Per capture:** `programsBefore`, `programs`, `fx: fx.stats()`, `fxLoaded`, `impactPx` (the first
   impact projected to GIF px: x·525/W, y·329/H), and with `--squadron 1` the 5 scheduled impact ticks
   and aim points.

**`tools/harness/png.mjs` and `tools/harness/measure.mjs`** (new)

- Copy `docs/sc2/impact_crops/scripts/png.mjs` to `tools/harness/png.mjs`.
- `measure.mjs` implements Appendix A:
  `node tools/harness/measure.mjs --ours <dir> --prefix <p> --ref <16|36|54|67|95> [--times …]`.
  - It reads `<p>_meta.json` for `impactPx`.
  - Our baseline is our earliest negative frame; the GIF's baseline is frame `ref − 3`.
  - It prints ours against the GIF per time and writes `<p>_measure.json`.
- A tested version of the algorithm is in
  `C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/analysis/spec/measure.mjs`.

**Phase-0 checks (all must hold before builders start)**

1. Both node tests print `PASS`.
2. These runs exit 0 with no page errors:
   - `capture.mjs --out <d> --prefix p0 --times -280,0,200,1000`;
   - the same with `--technique toss`;
   - the same with `--squadron 1`;
   - the same with `--quality LOW`.
3. In those runs:
   - `fxLoaded` lists all 5 layers;
   - `programs == programsBefore`;
   - the draw calls are 58 ± 2;
   - with stub layers the old effect still draws.
4. `--legacy 1` frames match the pre-phase-0 frames.
5. `--squadron 1` meta shows 5 aircraft and 5 impact ticks at 0/48/91/122/190 ticks ± 1 after the first.
6. A layer copy that throws in `update`, loaded through `--swap`, logs one error and the page keeps
   drawing.
7. G switches the theme with no new program (with the stub `ground.js` it is a no-op).
8. Write `docs/sc2/integration.md`: what changed file by file, the flag names, `ctx`, and deviations.

### 2.11 Build order and milestones

- **Phase 0:** INTEGRATION alone (2.10).
- **Phase 1:** all builders in parallel. Each milestone ends with one comparison sheet and a note in
  `docs/sc2/<role>.md`.

| Role | M1 | M2 | M3 |
|---|---|---|---|
| COLUMN (headline; reviewed first) | silhouette: all emitters in the 1.1.1 envelope at ≥ 90 % size at ms 0 (3.1 shape bars) | colour over time: white, skin, cooling, churn (3.1 colour bars) | bottom-up death, dead smoke, base ring, napalm |
| TEXTURES | all 96 cells as placeholders at final size, ramps, `atlas.mjs` dump (publish early) | EXPLO, FUME and GOURD baked; check against `docs/sc2/aftermath_crops/measured/ruler_f085_texture.png` and `docs/sc2/aftermath_crops/texture_s4_880-1200ms_3x.jpg` | remaining cells; bake ≤ 300 ms |
| SPRITES | sort, `pull`, `erode`, softness, near fade, frame blending, boil, `uHdr` 0 | speed (≤ 0.5 ms for 3000 sprites, no garbage) | `sprites-bench.html`, `perf.mjs` |
| CORE | light, flank glow, shafts | spokes, needles | sparks, rocks, trails, embers, pre-light |
| GROUND | desert theme and G toggle | decal: soot, spikes, crater glow | tuning against f000 |
| AIRCRAFT | pearls and glow; hide legacy exhaust | squadron: schedule, heading, sc2 reticles; camera default | warp in/out, release flare, bomb |
| AUDIO | impact (crack, slap, rumble, tail, crackle) and compressor | release, fly-by | warp sounds |

- **Phase 2:** the workflow's check and refine rounds. The orchestrator alone tunes `FX_SCALE`,
  `post.bloomGain`, `LIGHT.peak` and the soot ratio, through COLUMN's `timeline.js` or with requests.

### 2.12 Section references in the build prompts

The build prompts cite `architecture.md` sections that do not exist under those numbers. Use these
instead:

| Prompt says | Read |
|---|---|
| architecture §3 (time) | SPEC 2.3 |
| §8 (sprites) | SPEC 2.6 |
| §9 (atlas) | SPEC 2.7 |
| §11 (budgets) | SPEC 2.9 |
| §14 (replaces) | SPEC 2.8 |
| §15 (HDR) | SPEC 0.7 |
| §16 (integration edits) | SPEC 2.10 |

Prompt details that this spec overrides:

- No GPU emitter is required.
- No normals in the atlas.
- The ramp `FIRE_SC2` is `RAMP.FIRE`.
- Shake: 0.4 u at most (1.10).
- Embers are CORE's; the decal is GROUND's.

---

## 3. Acceptance

### 3.0 How to test

Set `S=C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/build/<role>`
and `P=F:/Code/Applications/Precision_strike_fable`.

```
node $P/tools/harness/capture.mjs --out $S --prefix <p> [--fxonly <layer>] [--swap js/vfx/<f>.js=js/vfx/<f>.wip.js] \
     --anchor 1 --times -280,0,40,80,120,160,200,240,320,400,480,560,640,800,960,1120,1200,1280,1440,1600,1760,2240,2880
powershell -NoProfile -File $P/tools/harness/compare.ps1 -RefDir $P/tools/harness/ref -RefImpact 16 -OursDir $S -Prefix <p> \
     -Times "<same list>" -Out $S/<p>_vs_s1.png
node $P/tools/harness/measure.mjs --ours $S --prefix <p> --ref 16
```

- Use `--anchor 4` with `-RefImpact 67` to check the first 400 ms against S4 on bare ground.
- Every run must exit 0 with no page errors, and the meta must show `programs == programsBefore`.
- Builders also look at every sheet with the Read tool and note what differs.

**Reference metrics (Appendix A algorithm on the GIF; GIF px).** S1 (`--ref 16`) is clean until S2's
fireball enters the box at +800 ms. The S1 tops at +160–200 include the light shafts.

| ms | top | white px | orange px | component px | capW (50–80 px up) |
|---|---|---|---|---|---|
| 0 | 101 | 3553 | 3289 | 7662 | 63 |
| 40 | 110 | 3669 | 4024 | 8381 | 66 |
| 80 | 116 | 3831 | 3765 | 8298 | 66 |
| 120 | 124 | 3739 | 4571 | 9039 | 69 |
| 240 | 103 | 2572 | 3393 | 7164 | 41 |
| 320 | 107 | 1842 | 3529 | 7130 | 57 |
| 400 | 109 | 1000 | 3654 | 6762 | 50 |
| 480 | 111 | 343 | 4490 | 6347 | 60 |
| 560 | 103 | 137 | 4765 | 5938 | 60 |
| 640 | 101 | 18 | 5133 | 5431 | 45 |
| 720 | 103 | 1 | 4161 | 4238 | 43 |
| 1120 | 108 | 0 | 2923 | 2924 | 46 (baseW 4) |
| 1200 | 112 | 0 | 2855 | 2856 | 45 (baseW 5) |
| 1440 | – | 0 | 14 | 14 | 0 |

S2 at ms 0 / 120 / 400: top 77 / 106 / 93, white 2175 / 3645 / 1599. S4 at the same times: top
65 / 91 / 93, white 2211 / 4282 / 965.

### 3.1 Column (COLUMN)

- **Command:** 3.0 with `--fxonly column` for M1–M2, and all layers on for the final pass. Also
  `--cam side --ruler 1 --times 0,120,800,1200` and `--cam close --times 0,240,480,800,1200`.
- **Shape bars** (measure, anchor 1):
  - top 85–118 at +0, 95–125 at +40…+120, 95–120 at +240…+720;
  - capW 35–65 at +240…+720;
  - component ≥ 6000 at +0…+200;
  - side view with the ruler: outer top 72–80 u at +120 and 80–88 u at +800; ball 32–40 u wide; axis
    lean ≤ 3°.
  - At +0 the top and the ball width are ≥ 90 % of their +160 values.
- **Colour bars:**
  - white px ≥ 2500 at +0 and 3000–4500 at +40…+200;
  - 2000–3000 at +240, 1300–2400 at +320, 700–1500 at +400, 200–700 at +480, 50–350 at +560,
    ≤ 100 from +640;
  - orange px 3500–6000 at +480…+720.
  - The cap and rim are orange in the +0 frame (visual).
  - At +400 dark creases are visible; at +640–800 a dark crust shows on the cap's top edge (visual,
    `--cam close`).
- **Death bars:**
  - at +1120 and +1200, baseW ≤ 15 and capW ≥ 30 (bottom-up);
  - orange px 1500–3500 at +1120–1200;
  - component ≤ 600 at +1440 and ≤ 300 at +1600;
  - the dead smoke darkens bare ground to a luminance ratio of 0.65–0.80 at +1760 and is gone (≥ 0.97)
    by +2880.
- **Churn:** the mean absolute difference between our +720 and +800 frames over the cap is 10–25 RGB,
  and the cap's centroid moves ≤ 2 GIF px.
- **Pass:** every bar holds, and a reviewer looking at the S1 sheet says "same object" at +0, +120,
  +400, +800 and +1200.

### 3.2 Ground light (CORE)

- **Command:** 3.0 with `--fxonly core,column` at `--anchor 4` against `-RefImpact 67`, and at
  `--anchor 1` against 16.
- **Pass:**
  - The measure's glow (ring 45–60 GIF px, fire excluded) against our −280 frame: ΔR +40…+100,
    ΔG +15…+50, ΔB −20…+8 at +0…+400.
  - At +720, ≤ 55 % of the +200 value; at +1000, ≤ 10 %.
  - Ground ≥ 110 GIF px away changes by ≤ 6 in every channel at +0…+400.
  - The four 40 × 40 px frame corners change by ≤ 3 in mean luminance: no screen flash.

### 3.3 Light shafts (CORE)

- **Command:** as 3.2 with `--times 0,40,80,120,160,240,320`, plus `--cam close`.
- **Pass:**
  - At +0…+120, 3–6 bright streaks 2–6 GIF px wide whose tops reach 125–165 GIF px above the impact
    (past the column top);
  - at +240 dimmer; at +320 none;
  - no streak brighter than (250, 235, 215) on screen, and no bloom halo around them.

### 3.4 Ground starburst and base ring (CORE)

- **Command:** `--anchor 4 --times 0,80,160,400,1000,2000,3000` against 67, plus `--cam top`.
- **Pass:**
  - 6–9 dark spokes visible below the ball at +0, reaching 15–35 GIF px beyond the ball's edge, 3–6 px
    wide, on lit orange ground;
  - in the top view, 14–20 spokes at the `C.spokes` angles, lining up with the decal's spikes at +3000;
  - 5–10 pale needles 10–25 GIF px long visible on the rim at +160…+480;
  - a red-orange band at the ball's flanks at +0…+120.

### 3.5 Sparks and rocks (CORE)

- **Command:** `--cam side --times 0,200,400,700,1000,1500,2000,2500,4000` and `--cam close`.
- **Pass:**
  - Rocks peak 70–120 u high (ruler) at 0.7–0.9 s and land 55–85 u out at 1.7–2.4 s.
  - 10 rocks show dotted trails until +433.
  - Sparks are ≤ 2 GIF px wide; flat sparks lie at r 24–30 u from +0.6 s.
  - Nothing flying is wider than 3 GIF px in the `sc2` view.

### 3.6 Embers (CORE)

- **Command:** `--anchor 1 --times 320,400,560,800,1200,2000,3700`.
- **Pass:**
  - 20–25 dots of 1–3 GIF px at 30–80 px from the base by +400;
  - they occupy the same pixels from frame to frame (moved ≤ 1 px);
  - most are gone by +1400; 3–5 are left at +3700.

### 3.7 Dark layers (COLUMN, GROUND)

- **Command:** 3.0, all layers on, `--times 160,400,800,1200,1600,1760,2240,2880,3700,8000`.
- **Pass:**
  - **Never over the fire:** at +0…+1200, ≤ 10 % of the column's component pixels are darker than
    luminance 80.
  - **Soot:** luminance ratio 0.55–0.70 at the core at +3700, with a spiky edge reaching 28–36 u. Where
    two strikes overlap, no darker than one strike.
  - **Base ring:** a dark halo 5–15 GIF px wide around the ball at +400…+1000, lighter than the GIF's.
  - **Black is never the headline:** at +1600 the fire-plus-smoke area is ≤ 1.3× the GIF's (visual on
    the S1 sheet).

### 3.8 Aircraft (AIRCRAFT)

- **Command:** `--squadron 1 --times -1500,-1000,-600,-300,-120,0,400,800,1200,1520,2040,3160,3500`
  against `-RefImpact 16`, plus `--cam follow --times -900,-700,-500,-300`.
- **Pearls (follow cam):**
  - 2 rows of discrete blobs, gaps at floor brightness;
  - 5 bright plus 1 fading pearl per engine;
  - warm white turning light orange;
  - none older than 250 ms;
  - no cyan anywhere.
- **Release flare:** visible 80–160 ms before the bomb separates; lavender by +250 ms; gone by +600 ms;
  it stays in place.
- **Warp:**
  - the aircraft is invisible before warp-in and after warp-out;
  - the in burst is 18–20 u and the out star 16–18 u, both lavender-white;
  - they fade over 400–500 ms and do not move.
- **Bomb:** a dark cross 8 ± 1.5 u across the fins on screen (×1.8 OBJ), with no trail, light or laser.

### 3.9 Squadron, reticles, camera (AIRCRAFT, INTEGRATION)

- **Command:** `--squadron 1` as 3.8.
- **Pass:**
  - Meta: 5 impact ticks at 0/48/91/122/190 ± 1 after the first.
  - Each impact lands on its reticle centre: miss ≤ 0.01 u (meta), and ≤ 3 GIF px on screen.
  - The 5 impact screen points are within 6 GIF px of the GIF's S1–S5 (`--squadron 1` frames the
    squadron centroid as the GIF does).
  - All 5 reticles are visible at −1500, each 24 u (radius 43–50 GIF px), and each fades within 200 ms
    after its own impact.
  - The aircraft headings are equal ± 4°, entering bottom-left and leaving top-right.
  - From +0 to +3160 + 1300 ms, every frame shows a burning column.
- **Camera (live game, browser pane):** after loading, the default view matches f000's framing. A
  fighter of a Level strike is about 82 GIF px wide at the 525-px scale. WASD/arrows and middle-drag pan,
  C resets, and right-drag and the wheel still work.

### 3.10 Atlas and sprite engine (TEXTURES, SPRITES)

- **TEXTURES:**
  - the `atlas.mjs` dump shows every cell;
  - EXPLO and FUME keep a constant silhouette over frames 0–20;
  - FUME lumps are 6–12 across with a dark rim crust;
  - GOURD reads as a snowman;
  - bake ≤ 300 ms;
  - two builds are byte-identical.
- **SPRITES:**
  - `sprites-bench.html` shows fire over smoke over fire interleaving correctly;
  - `pull` keeps a 30 u billboard at y 8 uncut by the ground;
  - `erode` opens holes;
  - sort and upload ≤ 0.5 ms for 3000 sprites;
  - no program change across the quality and theme switches;
  - the `uHdr` 0 path keeps the fire orange.

### 3.11 Ground theme (GROUND)

- **Command:** `--anchor 1 --times -280` against `-RefImpact 16` (frame f12), and `--cam sc2old`.
- **Pass:**
  - Sampled ranges: plates (148–167, 126–152, 104–137), lit sand (130–150, 100–118, 70–85), shade
    (68–92, 56–73, 45–56), each within ±12.
  - Thin dark cracks visible, and shadows falling down-right.
  - G switches to grass and back with no new program.

### 3.12 Audio (AUDIO)

- No console errors with sound on.
- `grep Math.random js/core/audio.js` finds it only inside `init()`, or not at all.
- In the browser pane (manual listen): 5 cracks fall on the 5 impact frames ± 1 frame.
- The rumble lasts ≥ 1 s.
- A `DynamicsCompressor` is present.
- `release`, `flyby`, `warpIn` and `warpOut` exist and are safe to call before `init()`.

---

## 4. "Scary and precise" checklist (every reviewer, every round)

1. **Bomb on target:** the dark bomb sits on its reticle centre for ≥ 1 frame before the fire. The
   column's axis passes through that centre (≤ 1 u).
2. **No wind-up:** the first frame after impact shows the column at ≥ 90 % of its +160 ms height and
   width, ≥ 75 % of it clipped white, and the ground already lit (or lit one frame earlier).
3. **Scale:** the column is 76 u tall (≥ 2.5 wingspans), its ball is wider than the fighter, and its
   shafts reach above its top.
4. **Held white:** clipped white for ≥ 240 ms (6 GIF frames), the brightest thing on screen.
5. **Crisp:** white → red-orange rim in 8–16 GIF px; no bloom halo wider than 16 GIF px; dark spokes
   with hard edges; no mushy orange ball. Height/width ≥ 1.9 at +120.
6. **No screen flash and no visible shake** (≤ 1.5 px). The menace comes from light, scale and timing.
7. **Identical strikes:** same size and timing every time; only seeded detail differs.
8. **Cadence:** 5 impacts at 0 / 800 / 1520 / 2040 / 3160 ms ± 1 tick, walked across the area in the
   zig-zag. A white column always rises beside the cooling orange one before it.
9. **Exactness shown:** 5 reticles count down to the exact tick. Each bomb lands dead on its own reticle
   (≤ 0.01 u), and the reticle vanishes within 200 ms.
10. **Discipline:** parallel lanes, the same heading ± 4°, string-of-pearls exhaust (never a continuous
    streak), lavender warp flashes where fighters appear and leave.
11. **Layering:** each new white column draws over older ones. Soot and smoke never cover a burning
    column, and black is never the headline.
12. **No stray fire:** with napalm off, no flame remains once a column dies; only cinders glow.
13. **Sound:** a crack exactly on the impact frame, a rumble ≥ 1 s, no clipping with 5 bombs.
14. **Performance:** no hitch on the first strike (no compile), ≤ 85 draw calls at a squadron's peak,
    and LOW still shows the column, the light and the shafts.

---

## 5. Open questions only the owner can answer

1. **`FX_SCALE`:** keep 1.0 (the GIF's world proportion against the fighter), or 1.25? Our Level
   fighters fly at 100 u, against SC2's 37.5 u. At 1.25 the column's screen size against the fighter
   matches the GIF, and its top reaches the fighter's flight level as in S1. The blast damage radius
   (50 u) is larger than the visible fire either way (ball radius 18 u, soot to 32 u).
2. **Warp hiding:** hide each fighter outside its warp window (SC2-like), or show the full flight
   (approach turn and break) with the warp flashes only as decoration?
3. **Napalm:** the GIF shows none. Should the Napalm checkbox be off by default?
4. **Camera:** the SC2 default view (340 u, FOV 27°) shows about 270 u of the 1000 u map. Is that the
   right default, with WASD/middle-drag panning, or do you prefer the old overview with SC2's view on C?
5. **Single strikes** (squadron off): keep today's 55 u blast-radius countdown reticle, or use the small
   SC2 rings there too?
6. **Darkness:** the soot and dead smoke are built at about half the GIF's darkness. Is that the right
   amount, or should it be even less?
7. **Shake:** the GIF has none. Keep the subtle 0.4 u thump, or set it to 0?
8. **Flight-path lines:** "Flight paths" is on by default, and SC2 shows none. Should it be off by
   default?

---

### 5.1 Interim answers by the orchestrator (2026-11-15, 02:10, owner asleep; the owner may change them)

Build with these until the owner says otherwise. Each is a default or a constant, so it is cheap to change.

1. **`FX_SCALE` stays 1.0** for building and acceptance (all GIF-px bars assume it). It is one constant in
   `timeline.js`; the owner will be offered 1.25.
2. **Warp hiding: SC2-like.** Each fighter is hidden outside its warp window, but the window must include
   the whole attack run, the release and the start of the break, so every profile (Level, Dive-Level,
   Dive-Glide, Toss) still shows how it releases.
3. **Napalm off by default** (the GIF has none). The checkbox stays.
4. **Camera: the SC2 default view (pitch 56°, FOV 27°, 340 u) is the default**, with panning (WASD/arrow
   keys and middle-drag) and the old overview on key C. Right-drag orbit and the wheel keep working.
5. **Single strikes (squadron off) keep today's blast-radius countdown reticle.** The squadron uses the
   small SC2 rings.
6. **Darkness: at most half the GIF's darkness** for soot and dead smoke, and never over a burning column.
   Judges penalise anything darker.
7. **Shake: keep the subtle 0.4 u thump** (it is not visible in captures).
8. **"Flight paths" off by default** (SC2 shows none). The checkbox stays.

## Appendix A. Column metrics (`tools/harness/measure.mjs`)

- **Sampling:** sample both images at GIF resolution (for a 1050-wide frame, the mean of each 2 × 2
  block).
- **Fire mask** in a box of impact x ± 70, y from impact − 190 to impact + 60:
  `white = min(R, G, B) ≥ 215`; `fire = white || (R ≥ 170 && R − B ≥ 30 && (R + G + B) − baseline ≥ 50)`.
- **Component:** the 4-connected component of fire pixels seeded by every fire pixel within x ± 12,
  y −25…+5 of the impact point.
- **Outputs:**
  - `top` = impact y − the first row where the component has a horizontal run ≥ 8 px;
  - `bot` = the same from below;
  - `baseW` = the widest run within ±10 rows of the impact;
  - `capW` = the widest run 50–80 px above it;
  - `white` = white pixels in the component;
  - `orange` = component pixels with R ≥ 170 and R − B ≥ 60;
  - `comp` = the component size;
  - `glow` = mean ΔRGB against the baseline over the ellipse ring 45–60 px (the y axis divided by 0.86),
    skipping white pixels.
- **Counts on 1050-wide frames are in GIF px**, because of the sampling.
- **Known noise:**
  - Light shafts inflate `top` at +40…+200.
  - Neighbouring strikes enter the box (S1 after +800, S4's top after +640, because S3 was bright in
    its baseline).
  - Soot pulls `glow` negative after +480.
  - Compare ours with the same strike and the same window.

## Appendix B. Sources

- `gif_impact_column.md`, `gif_aftermath_column.md` (column-first, preferred);
- `gif_impact.md` (colour, light, rays, starburst);
- `gif_aircraft.md` (camera, fighters, squadron, rings, pearls, flashes);
- `m3_layers.md` (model layers, emitter numbers, textures);
- `architecture.md` revision 2 (hub, sprites, atlas, legacy pieces);
- the build workflow `docs/sc2/workflows/build.js` (role ownership);
- crops in `docs/sc2/impact_crops/`, `docs/sc2/aftermath_crops/measured/` and `docs/sc2/img/`;
- my checks (camera refit, column component metrics, f000 ground samples), scripts in
  `C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/analysis/spec/`
  (`cam.mjs`, `cam2.mjs`, `fpitch3d.mjs`, `comp.mjs`, `measure.mjs`, `refrun.mjs`, `samp.mjs`).
