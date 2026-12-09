# SC2 Precision Strike GIF: aircraft, squadron, camera and red rings

Source: `F:/HH_PrecisionStrike.gif`, 525 × 329 px, 110 frames of 40 ms (`tools/harness/ref/f000.png … f109.png`).
All pixel numbers are GIF pixels at 525 × 329. "fN" is frame N. "u" is a game unit (1 SC2 unit = 10 u, because
`MODEL_SCALE` = 10). Colours are good to about ±10 (256-colour dithered GIF; white clips at (245, 238, 241)).
The camera does not move in any frame (checked by the impact analyst).

Crops used below, copied to `docs/sc2/img/`:

- `aircraft_f1_drop.png`: F1 release, f4–f16, 3×, 10 px grid, origin (60, 120)
- `aircraft_f1_flash.png`: F1 release flare, f3–f16, 5×, 10 px grid, origin (40, 190)
- `aircraft_pearls_f5.png`: engine pearls, f74 and f77, 5×, 5 px grid, origin (40, 210)
- `aircraft_f5_flash.png`: F5 arrival flash, release flare and boost streaks, f69–f86, 2×, origin (10, 160)
- `aircraft_f2_entry.png`: F2 arrival and cyan-white release flare, f20–f35, 2×, origin (40, 200)
- `aircraft_bombs.png`: falling bombs, 8×, 5 px grid, one 28 × 28 px window per frame (window origin in the label)

## 1. Converting GIF pixels to game units

**Our model.** `HH_StrikeFighter.obj` scaled by `MODEL_SCALE` = 10, in game axes (x = span, y = up, +z = nose):

| | min | max | size |
|---|---|---|---|
| x (span) | −13.85 | +14.29 | **28.14 u** |
| y (height) | −3.23 | +9.00 | 12.23 u (tail block reaches y = 9) |
| z (length) | −10.24 | +10.53 | **20.78 u** |

- Nose at (−0.1, 1.7, 10.5). Wingtips at (±14, −2.0 … −2.4, −9.3), i.e. at the rear: a swept arrowhead.
- Nose to the line between the wingtips: 19.8 u. Span / length = 1.35.
- Top-view convex hull area: 341 u².
- Bomb `HH_StrikeFighter_Bomb.obj` × 10: 3.41 × 3.45 × 5.31 u.

**The fighter in the GIF** (bare floor, f0–f6 and f72–f77):

- Tip-to-tip span: **61–68 px** (f74: 68.5 px, from (72, 263) to (132, 296)).
- Nose to the wingtip line: **46–50 px** (f74: 49.8 px).
- Dark silhouette: 1085 px (lum < 80, f74), 1240 px (lum < 95, f0).

**Scale.**

- Fitting the OBJ silhouette to the dark blob (`silfit.mjs`, IoU 0.77–0.83) gives **2.45–2.65 px per game unit** at
  f0, f1, f4 and f74 (fighter at screen y = 230–265).
- Correcting the f74 span for its foreshortening (wing line about 63° from the screen x axis) gives 2.49 px/u.
- The camera model in section 2, with the fighter at 37.5 u altitude, predicts 2.54 px/u at (60, 260). These agree.

| Where | px per game unit | 1 fighter length (20.8 u) | 1 wingspan (28.1 u) | 1 px = |
|---|---|---|---|---|
| Fighter at its altitude, screen y 200–265 | 2.4–2.55 | 50–53 px true, **46–50 px as seen** on a 55° heading | **63–68 px** tip to tip | 0.40 u |
| Fighter at its altitude, screen y 40–120 | 2.0–2.2 (model) | 42–46 px | 57–62 px | 0.47 u |
| Ground at S1 / S3 (y = 170) | 2.03 | 42 px | 57 px | 0.49 u |
| Ground at S2 / S4 (y = 238) | 2.16–2.17 | 45 px | 61 px | 0.46 u |
| Ground at S5 (y = 85) | 1.86 | 39 px | 52 px | 0.54 u |
| Ground, top / centre / bottom edge | 1.69 / 2.015 / 2.34 | 35 / 42 / 49 px | – | 0.59 / 0.50 / 0.43 u |

Rule of thumb: **1 GIF px ≈ 0.40 u at the fighter, ≈ 0.5 u on the ground near the aim points;
1 fighter length ≈ 48 px on screen (fighter) or ≈ 43 px (ground).**

## 2. Camera

**Reconstruction: SC2's default game camera, uncropped.**

- Pitch 56° below horizontal, vertical FOV 27°, eye 34 SC2 units = **340 u** from the ground point at the screen centre.
- No yaw: screen-up is world −z, screen-right is +x.
- The GIF is 16:10 (525/329 = 1.596), a downscaled full screen, so the horizontal FOV is 41.9°.

Evidence:

- **The fighter scale fits** (section 1). Measured 2.45–2.65 px/u against 2.54 predicted at the fighter's position.
  This holds only with this FOV and distance and an altitude of 37.5 u, which is SC2's standard flying height of
  3.75 × 10.
- **Ring A's ellipse fits.** Ring A is the most readable red ground ring, at y ≈ 106. Its aspect (height / width) is
  **0.785** (x 239–332, y 70–143). For this camera the predicted value at that row is 0.779.
  - The other rings overlap too much for a clean ellipse fit (automatic fits gave 0.80–1.04, which is
    contaminated).
- **All five red rings come out at the same world radius**, 21–24 u, under this camera. That is expected if they
  are one marker type (section 8).
- What it is not: the existing harness preset `sc2` (fov 32°, eye offset (−16, 222, 161), so 54° pitch, 275 u
  distance, 5.7° yaw) frames about the same area. Its yaw and 2° shallower pitch differ.

Ground covered by the frame: top edge z = −117.5, x ±155; bottom edge z = +84.7, x ±112 (u, relative to the
screen-centre ground point). That is about 200 u front to back.

Three.js numbers that reproduce the view (render at 525 × 329 or any 16:10 size):

```js
camera.fov = 27; camera.aspect = 525 / 329;
// T = ground point at the screen centre = centroid of the five aim points − (1.6, 0, 7.5)
camera.position.set(T.x, T.y + 281.9, T.z + 190.1);   // 340 u at 56° (sin, cos)
camera.lookAt(T.x, T.y, T.z);
```

A point 37.5 u above the ground appears **41–49 px higher** on screen than the ground point under it (−18 px in x
at the left edge, +4 px at the right).

Confidence: pitch ±4°, FOV ±4°. Nothing in the GIF separates "vertical FOV 27°" from "horizontal FOV 27°" by more
than the measurement error except the fighter-scale check, which favours vertical 27°.

## 3. Strike fighter: look

- **Shape:** a three-pointed arrowhead with a short sharp nose and two long swept wings whose tips are at the
  rear (seen at f74):
  - nose spike about 34 px from the centre of the body;
  - wing arms 33 px (left) and 43 px (right, the near side);
  - the engine block sits between the wing roots, 12–15 px behind the centre.
  - On a heading of 55° on screen, the nose points up-right, one wing points left and the other points down.
- **Colour:**
  - body near-black brown: dark pixels average **(35, 26, 24)**, all silhouette pixels (46, 35, 31);
  - sun-lit upper wing (left) mid-tones **(100, 83, 76)**;
  - thin lighter-grey panel lines on the spine.
  - It reads as a black cut-out against the grey floor (floor ≈ (166, 148, 136)).
- **Lights:** none visible except the engines. No navigation or coloured lights brighter than lum 150 inside the
  silhouette. The only bright pixels are the exhaust at (100, 273) on f74.
- **Attitude:**
  - The silhouette fits are wings-level to ±12° at f0, f1 and f74, nose 9–19° up (low confidence).
  - f4 fits a −44° bank (IoU 0.79, low confidence). There are no visible banked turns: tracks are straight lines.
- **UI ring:** a dark green dashed ring follows F1 only, f0–f9.
  - 4 arcs, radius about 25 px, colour about (65–105, 85–125, 70–105).
  - It is SC2's selection/hover circle for a friendly unit, not part of the effect. Do not copy it.

## 4. Engine exhaust

### Cruise: the "pearls"

Measured on F5, f74–f77, over bare floor (`aircraft_pearls_f5.png`). F1, f0–f2, looks the same.

- **Two rows**, one per engine, side by side **6–9 px apart** (engines ±1.6 u, giving 7.4 px at 2.3 px/u).
- **Discrete blobs, no ribbon.** Luminance along a row:
  - pearl centres **209–223**;
  - gaps between pearls 149–172, the same as the floor (155–165).
  - There is no continuous streak between pearls during cruise.
- **Spacing along the trail: 12–15 px**, i.e. 5–6 u. The fighter moves 15–19 px per 40 ms frame, so that is one
  pearl every 30–35 ms ≈ **30–35 per second per engine** (the M3 file says 35/s).
- **Count: 5 bright pairs + 1 fading pair** behind the nozzles at any moment.
- **Size:** a bright core about 6–8 px across with a soft edge. Radius to half-brightness 4–6 px, i.e.
  **2.5–3.5 u radius**.
- **Trail length** from the nozzles to the last visible pearl: **about 64 px ≈ 1.3 fighter lengths ≈ 26 u**.
- **Colour and fade** (age = distance / fighter speed):

  | Pearl (from engine) | Age (ms) | lum | RGB | Over floor (166, 148, 136) |
  |---|---|---|---|---|
  | 1–3 | 0–100 | 212–223 | (233–242, 208–221, 165–184) warm white / peach | +70 / +65 / +35 |
  | 4 | ≈130 | 203–214 | (231–238, 200–212, 147–163) | +68 / +56 / +18 |
  | 5 | ≈165 | 176–194 | (205–225, 167–189, 136–144) light orange | +50 / +30 / +5 |
  | 6 | ≈200 | 169–186 | (200–217, 159–179, 138–142) | +40 / +20 / 0 |
  | 7 | ≈230 | at floor level | – | gone |

  Full brightness for about 100 ms, then it fades and goes orange. Gone at **about 230 ms**. The M3 file gives a
  life of 0.2–0.25 s and white → (244, 84, 84).
- At the nozzles the first pearls merge into one warm-white glow about 10–12 px wide.

### Release flare and boost

Every fighter that can be followed shows a **flare at the engines that starts 2–4 frames before the bomb
separates**. It is the brightest thing on the fighter.

| Fighter | Flare frames | Size, shape | Colour | Then |
|---|---|---|---|---|
| F1 | f3 → f7 (bomb first seen f6) | f3: warm-white glow 20 px at the tail. f4: ball **25 px**. f5: teardrop **35 × 25 px** pointing back along the trail, white core, orange rim 3–5 px. f6–f7: plume left behind as the fighter flies on. | Core clipped (245, 238, 241). Rim (215–230, 160–200, 100–150). As it ages it turns **lavender (204–213, 205–212, 228–239)**. | The plume stays where it was born (world space) and becomes a fluffy lavender-white cloud of 30 × 25 px (f9), speckled 25 × 20 px (f12), faint (f16), gone by **f18–f20 (≈ 550 ms)**. Lavender pixel count: f6 110 → f9 318 (peak) → f14 85 → f20 2. |
| F2 | f25 → f28 (bomb first seen f29–f30) | f25: white glow 15 px. f26: 20–25 px. f27: plume 35 × 25 px with spiky sparks. | White core, then **light cyan (162, 215, 231)** and **cyan-blue (91, 176, 215)** edges | Stays in place f28–f35. A **deep blue orb about 15 px** sits at its tail (85, 318), f29–f35. Blue pixel count peaks at f29 (821) and is 243 at f35. Probably mixed with a Protoss hit (see section 5). |
| F5 | f81 → f83 (over black soot; bomb not visible) | Ball **25 × 24 px** at the nozzles | (225–229, 197–207, 149–165) warm yellow-white | f84–f86: the exhaust becomes **two parallel orange streaks**, 20–25 px long and 3–4 px wide, lum 120–160, colour about (200–230, 100–155, 60–90). From f88: normal pearls again. |
| F3, F4 | hidden over fireballs | – | F3 shows a lavender-white streak about 35 px long under its tail at f40 | – |

- **No measurable speed-up after the release.** F5's ground speed per frame (at an assumed 35 u altitude) is
  7.1, 6.0, 8.1, 7.8, 6.9, 8.3, 7.4 u from f70 to f95, with no trend across the f81 release. F1 likewise.
  - Our game accelerates to 1.6×. SC2 shows the flare and streaks but keeps the speed (±15 %).
- **Cruise ground speed:** 6–8.5 u per GIF frame, i.e. **150–210 u/s**. On screen that is 15–19 px/frame in the
  lower half of the frame and 10–13 px/frame near the top.

## 5. Blue-white sparkles and flashes

Two different things are blue in this GIF.

**(a) Lavender-white flashes tied to the fighters.** These are part of the strike.

| Where | Frames | Size | Shape | Colour |
|---|---|---|---|---|
| F5 arrival, bottom-left corner (21–70, 295–328) | f70 → f80 (400 ms); 28 px at f70, 519 at f72, 111 at f76, 7 at f80 | up to **50 × 34 px** (cut by the frame edge) | burst with short sparks, then a wisp | lavender-white **(205–213, 212–218, 233–239)**, core clipped white |
| F1 release plume at (55–95, 205–245) | f5 → f18 | 35 × 25 → 25 × 20 px | teardrop, then a fluffy cloud | white → lavender (see section 4) |
| F3 departure, top edge (300–350, 0–40) | f58 → f70+ (≥ 480 ms); 748 px at f60, 1257 at f64, 585 at f70 | **45 × 40 px** | spiky star, white-pink centre | mean (214–226, 190–207, 196–206), lavender rim (207–210, 212–219, 234–239) |
| F1 departure, top edge (180–250, 0–50) | f17 → f30 | two 8–10 px glows at the wingtips (f17–f19). Then a **pink-white star of about 20 px** with 6–10 thin rays at (215–235, 25–50) (f20–f24), and cyan orbs 8–12 px. | wingtip glows blue-violet; star (239, 184, 177) → white | – |

Pattern:

- Arrival: a burst behind the fighter where it first appears (F5; F3 at f35–f41 at (100–130, 300–329)).
- Release: a flare at the engines (F1, F2, F5).
- Departure: a star-shaped sparkle where it leaves the top edge (F1, F3).
- None of these move with the fighter. They stay where they were born and fade over 0.4–0.6 s.
- The M3 analysis found no such emitter in the fighter model, so they come from another actor (probably a
  warp-in/warp-out or "boost" effect).

**(b) Cyan orbs, spiky blue bubbles and thin blue beams.** These are Protoss combat effects; do not copy them.

- Cyan-blue palette entries (91, 176, 215) and (162, 215, 231), 8–25 px spheres with radial spikes. They sit on
  or near Protoss units (f50–f51 on the stalker at (290, 180); f56–f71 a 20–30 px spiky cyan bubble at
  (250, 215); f60–f62 at (295, 55)). These are shield-hit flares.
- Thin straight blue-white beams 2–3 px wide and 25–50 px long, for example f57–f60 from the lower left to
  (240, 245). Another streak travels up at about 36 px/frame (x 266–271, y 232 → 87, f91–f96) towards F5. These
  are Protoss anti-air shots or beams.
- Cyan orbs climbing at 17–29 px/frame towards F1 (f20–f23, (237, 83) → (230, 15)).

## 6. The bomb

- **Look:** a dark **four-armed star (cross)** with rounded arms, seen from above (`aircraft_bombs.png`).
  - Mean colour **(57, 41, 31)**, darkest (34, 17, 0).
  - No glow, no trail, no light. On bare floor at f7–f14 no pixel near the bomb is brighter than the floor.
- **Size:** **21 × 19 px** just after release (f8–f9). It shrinks to **14 × 15 px** at landing (f13–f14).
  - That is about 0.3 of the wingspan, i.e. about **8 u across** at the fighter's scale.
  - Our OBJ bomb is 3.4 u across its fins and 5.3 u long, so it would show as 8–12 px. **The SC2 bomb reads
    about 1.8× larger relative to the fighter.** Use `MODEL_SCALE` ≈ 18 for the bomb, or accept a smaller bomb.
- **Release → impact:**

  | Strike | Bomb first seen | Positions (px) | Impact frame and point | Fall time | Screen travel | Ground travel (u, at 30–45 u release height) |
  |---|---|---|---|---|---|---|
  | S1 | f6 (96, 221), under F1's left wing | f7 (108, 217), f8 (131, 208), f9 (142, 205), f10 (152, 201), f11 (161, 195), f12 (177, 181), f13 (187, 173), f14 (193, 168), f15 = f14 (duplicate frame) | f16 (193, 170) | 10 frames, **≈ 400 ms** | 110 px | 58–63 |
  | S2 | f29–f30 (175, 268) | f31 (190, 263), f32 (215, 244), f33 (230, 245), f34–f35 (236, 240) | f36 (237, 240) | 6–7 frames, **240–280 ms** | 80 px | 42–46 |
  | S3 | hidden (F3 over the S2 column, release about f47–f50) | – | f54 (≈ 293, 170) | – | – | – |
  | S4 | f64 (314, 235). Release about f60–f61, hidden under F4's wing. | f65 (322, 238) | f67 (324, 237) | about 6–7 frames | about 26 px at the end | 24–31 |
  | S5 | hidden over black soot (release about f81–f83, at the flare) | – | f95 (≈ 282, 85–100) | about 12 frames | – | – |

- **Path on screen:**
  - In the first frames the bomb keeps most of the fighter's up-right motion: 10–23 px/frame, slower than the
    fighter.
  - Its screen motion then flattens. The fall cancels the up-screen component, so in the last 2 frames it moves
    nearly sideways: S4 +8 to +10 px in x and less than 4 px in y.
  - Horizontal ground speed is about 150 u/s, 75–80 % of the fighter's.
- **Arrival:**
  - The bomb is visible on the aim point for 1–2 frames before the flash (S1 f14–f15, S2 f34–f35, S4 f64–f65).
  - S4 shows a **15 × 13 px white pop 10 px above the bomb** at f66, 40 ms before the fireball.

## 7. The squadron

**Five fighters, one bomb each, entering one after another from the bottom-left / bottom edge and flying
up-right on parallel lanes.**

| | Enters (frame, where) | Screen heading (above horizontal) | Ground heading (east of screen-north) | Flare | Bomb seen | Impact (frame, point) | Leaves (frame, where) |
|---|---|---|---|---|---|---|---|
| F1 | before f0. At f0 already at (53, 258); extrapolated through the bottom-left corner at about f−4 | 57° | 23° | f3–f7 | f6 | **f16** (193, 170) | top edge at x 224–230, f22–f23 |
| F2 | f20, bottom edge x ≈ 92. Nose held still at (96, 320) for f21–f23. | 42° until release, then steeper (≈ 66°) | 42° | f25–f28 | f29–f30 | **f36** (237, 240) | top edge at x 280–305, f46–f48 |
| F3 | f35, bottom edge x ≈ 110–123 | 46° | 39° | (hidden) | – | **f54** (≈ 293, 170) | top edge at x 335–350, f60–f62 |
| F4 | f52, bottom edge x ≈ 213. Held at (219–221, 314) for f53–f55. | 46–56° | 41° | (hidden) | f64 | **f67** (324, 237) | not tracked after f63 (over the S3 column) |
| F5 | f69, bottom edge x ≈ 55–65 | 55° | 27° | f81–f83, streaks f84–f86 | – | **f95** (≈ 282, 90) | top edge at x 282–290, f95–f96 |

- **Entry intervals:** F2→F3 15 frames, F3→F4 17, F4→F5 17, i.e. **600–680 ms**. F1→F2 is about 24 frames,
  extrapolated.
- **Impact intervals:** 20, 18, 13, 28 frames, i.e. **800, 720, 520, 1120 ms**. Mean 790 ms. Five bombs in 3.16 s.
- **Entry to impact:** F2 16, F3 19, F4 15 frames (600–760 ms). F5 26 frames: it flies to the far target.
  F1 about 20 frames.
- **All paths are straight lines.** The headings spread over 23–42° (ground). There is no turn in view and no
  convergence on one point. Each fighter flies its own lane straight over its own aim point.
  - Lanes enter the bottom edge at x ≈ 0 (F1), 60 (F5), 92 (F2), 115 (F3) and 213 (F4).
  - Fighters are on screen for about 22–27 frames (0.9–1.1 s).
  - At any moment 1–2 fighters are visible.

**Aim points (= red ring centres, section 8)**, in game units on the ground relative to the screen-centre ground
point (x right, z towards the viewer):

| | Screen px | Ground (x, z) u |
|---|---|---|
| S1 | (193, 170) | (−34, +3) |
| S2 | (237, 240) | (−12, +42) |
| S3 | (293, 170) | (+15, +3) |
| S4 | (324, 237) | (+29, +41) |
| S5 | (282, 85) | (+11, −52) |

- **Layout:** two rows with one far point.
  - Back row S1–S3: 49 u apart (100 px).
  - Front row S2–S4: 40 u apart (87 px).
  - The rows are 38 u apart.
  - S5 is 55 u beyond S3.
- **The order zig-zags:** back-left, front-left, back-right, front-right, far-centre.
- **Distances between consecutive impacts:**

  | Pair | Distance | Fighter lengths |
  |---|---|---|
  | S1→S2 | 45 u | 2.2 |
  | S2→S3 | 47 u | 2.3 |
  | S3→S4 | 40 u | 1.9 |
  | S4→S5 | 94 u | 4.5 |

- All five lie within **60 u (2.9 fighter lengths) of their centroid** (radii 14–60 u). The pattern spans 63 u
  across and 94 u deep. Their screen centroid (266, 180) is 16 px below the screen centre.
- **The fireballs overlap.** Each aim point sits 40–50 u from its neighbours. That is less than two blast
  diameters (the fireball base is 65–76 px ≈ 32–37 u wide), so consecutive fireballs touch or overlap.

**Altitude cues:**

- **Size:** 2.45–2.65 px/u matches **37.5 u** (±8 u) under the camera above.
- **Shadows:** each fighter casts a sharp, full-size, fighter-shaped shadow, offset **down-right by 165–245 px**:

  | Fighter, frame | Fighter (px) | Shadow (px) | Offset (px) |
  |---|---|---|---|
  | F1, f5 | (94, 214) | (242, 295) | (+148, +81) |
  | F1, f6 | (105, 202) | (250, 293) | (+145, +91) |
  | F1, f20 | (214, 12) | (401, 165) | (+187, +153) |
  | F1, f22 | (224, 3) | (418, 148) | (+194, +145) |
  | F2, f35 | (≈ 230, 200) | (384, 286) | (+154, +86) |
  | F5, f91 | (255, 56) | (399, 168) | (+144, +112) |
  | F5, f93 | (275, 29) | (419, 148) | (+144, +119) |
  | F5, f95 | (282, 10) | (435, 118) | (+153, +108) |

  - Calibrating the sun on F1 f5 at 37.5 u gives a sun 31° high from screen-left (azimuth −72°) and a shadow
    63 u long on the ground.
  - F1 f6 and F2 then come out at 38–41 u.
  - F1 f20–f22 come out at 62 u and F5 f91–f95 at 47–51 u. These shadows fall on the lower ground right of the
    platform's edge wall. One SC2 cliff level is 20 u lower, which explains most of the difference, so a climb
    after release cannot be shown.
- **Our game:** keep one flight altitude near 37.5 u for the look. A visible shadow sliding 1.5–2 wingspans
  down-right of each fighter is part of the SC2 picture.

## 8. The red rings

**What they are:** the strike's **aim markers, one per bomb**, not unit selection circles.

- **There are 5**, already on the ground at f0, before any bomb falls.
- **Each bomb lands on a ring centre:**

  | Ring | Centre (px) | Strike | Impact point (px) | Offset |
  |---|---|---|---|---|
  | B | (196, 168) | S1 | (193, 170) | 4 px |
  | C | (234, 236) | S2 | (237, 240) | 5 px |
  | E | (296, 171) | S3 | (293, 170) | 3 px |
  | D | (319, 234) | S4 | (324, 237) | 6 px |
  | A | (287, 106) | S5 | (282, 85–100) | ≤ 20 px (S5 impact point uncertain) |

- **All have the same world radius, 21–24 u.** Half-widths are 43–50 px at their rows (A 46.5 px, B ≈ 45, C ≈ 46,
  D ≈ 50, E ≈ 47). That is about 1.0–1.15 fighter lengths, or 0.8 of a wingspan. Selection circles would vary
  with the unit (pylon, zealot, stalker).
- **They are not centred on single units** and they overlap each other heavily.

**Look:**

- **Double ring.**
  - An outer band 4–8 px wide.
  - An inner band 11–15 px inside it, i.e. at about 0.7 of the radius. The inner band is strongest on the near
    (lower) side, where it reads as a thick red crescent.
  - Example, ring C on the x = 232 line: outer band y 276–282, inner band y 261–265 (bottom side); top side
    inner 198–201.
- **Colour:** translucent salmon-red, additive-looking over the floor.
  - On grey floor (147, 130, 119) the outer band is **(204–217, 135–141, 108–126)**, i.e. about +60 R, +5 G,
    −5 B.
  - The strongest segments are **(210–232, 90–102, 65–80)**.
  - Mean of all stable ring pixels: (200–206, 112–125, 86–103).
  - A soft pink haze, 5–10 px wide, surrounds the bands.

**Animation:**

- **No measurable pulse, rotation or shrink.** Fits to rings A, B, C and D give the same centre and radius within
  ±1.5 px at f0, f2 and f4. Ring A looks the same at f0, f50 and f84.
- Redness over the stable ring pixels falls slowly and steadily, 101 → 82 (ring A) from f0 to f14, with no
  oscillation. This is probably fighter shadows, explosion light and tint, not a blink.

**End:**

- A ring stays until its own bomb lands.
- 120–200 ms after its impact it can no longer be read: red pixel counts on clear arcs drop from 300+ to about 50
  within 3–5 frames (ring D f67 → f71, C f36 → f41, B f16 → f21, A f95 → f101).
- Whether SC2 removes the ring at impact or the fireball and soot only cover it cannot be told.

**Our reticle** (README: the inner ring closes in and the fill blinks faster until impact) has no counterpart in
the GIF. The SC2 markers are static.

## 9. What to change in our game (from these numbers)

1. **Camera** for comparisons: fov 27°, eye = T + (0, 281.9, 190.1), no yaw.
   - Fighter span should come out 63–68 px in a 525-px-wide frame.
2. **Squadron:** 5 fighters, one bomb each.
   - Launch every 600–680 ms from off-screen bottom-left, on straight parallel lanes heading 25–40° to the right of
     screen-up.
   - Impacts 520–1120 ms apart (mean ≈ 790 ms).
   - Aim points 40–50 u apart in a two-row zig-zag, all within 60 u of the centre.
3. **Altitude** about 37.5 u, level. Sharp shadow offset down-right.
4. **Pearls:** two rows, about 35 per second per engine, world-space puffs.
   - About 3 u radius, life 230 ms.
   - Full brightness (235, 215, 172) for the first 100 ms, then fading to orange (205, 170, 140) and out.
   - Gaps at floor brightness: no continuous streak in cruise. Replace the current continuous `streaks`.
5. **Release flare** 2–4 frames (80–160 ms) before the bomb separates.
   - A 25–35 px (10–14 u) white teardrop at the nozzles.
   - Left in world space, turning lavender (210, 212, 237) and fading over about 550 ms.
   - Optional twin orange streaks (3–4 px wide, 20–25 px long) for 120 ms after it.
   - No speed jump.
6. **Arrival and departure sparkle:** a 30–50 px (12–20 u) lavender-white burst or star with 6–10 thin rays where
   a fighter enters and leaves, fading over 400–500 ms.
7. **Bomb:** dark, no trail.
   - About 8 u across the fins as seen, which is about 1.8× our OBJ.
   - Fall time 240–400 ms.
   - Horizontal travel 25–60 u.
8. **Aim markers:** 5 static double rings, radius 21–24 u.
   - Outer band about 2–3 u wide, inner band at 0.7 R.
   - Salmon-red (+60 R) translucent.
   - Present before the strike, gone at impact.

## 10. Limits

- Fall times and release frames for S3 and S5 are not observable.
- F4 cannot be followed after f63.
- **Duplicate and held frames.**
  - f15 = f14, and f3 is almost f2.
  - Every 4th frame-to-frame step is about twice as large as the others, so the source was resampled about 5:4.
    Per-frame speeds are therefore uneven; use multi-frame averages.
- The camera reconstruction rests on SC2 default values. Ring A's aspect and the fighter's scale confirm it; it is
  not an independent fit of pitch and FOV.
- The cause of the lavender flashes (warp, boost or hit) is a judgement. Their timing and colour are measured.

Scripts: `C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/analysis/aircraft/`.

| Script | What it does |
|---|---|
| `lib.mjs` | Frame reader |
| `movers.mjs` | Dark moving blobs (fighters, bombs, shadows) |
| `silfit.mjs` | OBJ silhouette fit |
| `cam.mjs` | Camera model |
| `ringfit.mjs`, `ringtrack.mjs` | Red-ring fits and tracking |
| `v2/flash.mjs` | Flash and sparkle statistics |
| `v2/ringpulse.mjs` | Ring pulse check and ring radii |
| `v2/objtips.mjs` | OBJ tip positions |
| `v2/sun2.mjs` | Shadows and altitude |
| `v2/bombtrack.mjs` | Bomb travel |
| `peaks.mjs` | Pearl luminance peaks |
