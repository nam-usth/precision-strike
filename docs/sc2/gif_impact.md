# SC2 Precision Strike: the first 600 ms after impact

Source: `F:/HH_PrecisionStrike.gif`, 525 × 329 px, 110 frames, 40 ms each. Frames are in
`tools/harness/ref/f000.png … f109.png`. All pixel sizes below are in GIF pixels at 525 × 329.
"ms" is time after the frame in which the fireball first appears.

## What the data is, and its limits

- **Five impacts**, found from the first frame with more than 600 new clipped-white pixels. Strike 3 is
  partly hidden by strike 2's column. Strike 5 is cut off by the top edge of the frame.

  | Strike | Frame of first fireball | Bomb's resting point (x, y) | Gap to the previous impact |
  |---|---|---|---|
  | S1 | f16 | (193, 170), on the edge of a photon cannon | – |
  | S2 | f36 | (237, 240) | 800 ms |
  | S3 | f54 | about (293, 170) (bomb not tracked) | 720 ms |
  | S4 | f67 | (324, 237) | 520 ms |
  | S5 | f95 | about (282, 85), cut off at the top | 1120 ms |

  S1, S2 and S4 are the main sources. S4 is the cleanest, because it lands on bare ground.
- **The camera does not move.** Brute-force alignment of every consecutive pair of frames (±14 px)
  finds a 0 px shift in all 109 pairs. There is no screen shake of 1 px or more.
- **One frame is duplicated.** f15 is the same picture as f14 (mean difference 0.11 grey levels).
  S1 therefore has no −40 ms frame.
- **The GIF has 256 colours and is dithered,** so colour values are good to about ±10. White is clipped
  at the palette maximum **(245, 238, 241)**. "White" in this document means min(R, G, B) ≥ 230.
- **The ruler is the strike fighter**, measured on bare ground in f2–f8 and f72–f76 with a
  dark-pixel blob (`fighter.mjs`):
  - tip-to-tip span: **61–67 px** (wingspan ≈ 63 px);
  - length from the nose to the line between the wingtips: **46–50 px**;
  - silhouette area: 950–1100 px.

  Our model `HH_StrikeFighter.obj` at `MODEL_SCALE` 10 is 28.1 u wide and 20.8 u long. That is the
  same span-to-length ratio (1.35) as in the GIF, so 1 GIF px ≈ 0.45 u at the fighter's height and
  about 0.5 u on the ground (estimate).
  - Other units for scale: a photon cannon is about 50 px wide; a zealot is about 17 × 25 px.
  - The bomb is a dark four-pointed cross of **15–22 px**, about 0.3 of the wingspan.

## Timeline

Numbers come from S1, S2 and S4. Where the strikes differ, the range is given. "Hot" means
lum ≥ 200 and R ≥ 225, which is the white core plus pale yellow. Width × height is the bounding box
of the largest hot blob.

| ms | Fireball (shape, size) | Colour inside | Ground light | Ground starburst / soot | Vertical rays | Sparks, other |
|---|---|---|---|---|---|---|
| −80 | none | – | none | The bomb lies on the target as a dark 15–20 px cross (S1 f14, S2 f34, S4 f65). | – | – |
| −40 | S4 only: a white "pop" of **15 × 13 px** at the bomb, (243, 238, 229) | – | S4: the ground within about **65–85 px horizontally × 50–70 px vertically** turns saturated orange **(210–217, 136–151, 60–76)** from (118–132, 92–108, 71–88), i.e. ΔR +85…+100, ΔG +45, ΔB −10…0 | – | – | The S2 pre-impact frame (f35) shows no pop. S1's −40 ms frame is the duplicate. |
| 0 | **Appears complete in one frame**, already 75–98 % of its peak height. Teardrop or snowman. S1 62 × 102 white (hot 72 × 108); S2 43 × 72 (48 × 89), already a snowman with a 32 px head, a 25 px waist and a 47 px base; S4 44 × 76 (70 × 86). Aspect ratio (height / width) 1.5–1.9. | (243–245, 237–238, 231–240), saturation 0.03, **79–98 % clipped white**. An orange billow shell (210, 140, 77) shows on the top and right edges from this first frame. A red-orange glow **(208, 91, 55)**, saturation 0.74, sits on the flanks of the base, about 10 px wide. | Strong: about 75–90 px horizontally from the impact (1.2–1.4 wingspans). Ground at 40–75 px gains ΔR +50…+85, ΔG +25…+40, ΔB ±10. At 90 px: ΔR +15. At 105 px or more: 0. | **Dark radial spokes** on the ground under the base: 6–9 visible in the lower half (about 14–20 around if they continue under the column). Each is 15–35 px long beyond the base edge, 3–6 px wide and tapering, colour (49–130, 30–79, 17–41). They are about 12 px apart at 38 px radius. The ground between them is lit orange (196–221, 116–147, 59–80). | S1: 4–6 thin vertical streaks just left of the column (x 150–170, y 10–100), up to **90 px above the column top**. S3: 2 shafts at x 241–265, y 0–140. Each 3–6 px wide. Additive peach-white: (200–210, 154–161, 121–138) near the base, about +60/+42/+27 over the ground at the top. | Protoss shields flash blue-white **(198, 217, 235)** on a unit 87 px away. |
| +40 | Largest white area: S1 3106 px, S4 2533 px. S1 hot 70 × 109. | same | unchanged | unchanged | S1 at full strength (169 bright px in the ray box) | – |
| +80 | S4 hot 66 × 117. The snowman's head forms: head 30–43 px wide, base 54–63 px. | (242–244, 237–238, 228–237); 54–97 % white | unchanged | unchanged | full; S2's shaft starts now (later than S1 and S3) | – |
| +120 | **Peak height**: S1 68 × 110, S2 60 × 107, S4 72 × 124. Head 28–34 px wide, base 64–69 px. | (239–245, 233–238, 219–240); 47–97 % white | unchanged | unchanged | S1 fading (111 px) | – |
| +160 | **Peak width**: base S1 71, S2 67, S4 76 px. Column height 103–123 px. | (238–244, 232–238, 218–238); 40–89 % white | unchanged | unchanged | S1 down to 44 px; S2 at peak | Thin radial spark "needles" start at the rim. |
| +200 | unchanged | (237–243, 232–238, 215–237); 30–85 % white | unchanged | unchanged | S1 18 px, almost gone | – |
| +240 | Silhouette held. The single white blob breaks up (S1's largest white blob 1160 → 411 px). | **Cream** (233–240, 231–237, 211–231), saturation 0.07–0.10, 24–76 % white | unchanged | A black **soot ring** starts to hug the base: (62–85, 42–66, 30–47) just outside the rim. S4 dark-pixel count is +1350 over the pre-impact frame. | S1 gone; S2 fading | – |
| +280 | unchanged | (233–240, 231–236, 211–231) | unchanged | the ring thickens | S2 almost gone | Needles 10–25 px long, 1 px wide, 5–10 visible, white or pale yellow, mostly on the right and bottom rim |
| +320 | **The solid white core is gone** (largest white blob: S1 66 px, S4 102 px). The head is now cream billows with pink-brown shading. | (230–236, 220–231, 194–210), saturation 0.11–0.17, 5–32 % white | unchanged | Static glowing speckles appear in the soot (S2: 29 dots, 1–3 px, (210, 150, 140) / (217, 179, 142)). They stay at the same pixels from frame to frame, so they are part of the scorch mark, not flying embers. | gone | – |
| +360 / +400 | The hot area collapses (S1 3185 → 1856 → 567 px; S4 2296 → 1906 px). **Cauliflower billows** become clearly visible: lumps of 6–10 px with darker outlines. | **Pale yellow** (231–235, 220–226, 194–203), saturation 0.13–0.17 | unchanged | Soot band 6–20 px wide, 43–62 px from the base centre. Spokes reach 75–94 px. | – | Needles continue. |
| +440 / +480 | Outline still the same size as at +160. | **Light yellow-peach** (223–232, 189–218, 148–188), saturation 0.19–0.28 | Full: S4 point at (345, 288) = (204, 143, 86) | unchanged | – | – |
| +520 / +560 | A dark brown cap forms at the top of the column (S1: (106, 76, 49) and (70, 45, 42) at the top rim). | **Peach-orange** (222–230, 184–202, 141–162), saturation 0.29–0.36, 0–2 % white | Starts to fade. S1 at 73 px: (178, 147, 118), down from (207, 159, 118). | unchanged | – | – |
| +600 | Same outline, about 70–80 × 110–125 px. No shrinking. | (223–227, 180–212, 136–179), saturation 0.21–0.39 | S4 (345, 288) = (194, 136, 85). Fades to half by about +800 ms; back to base level (now soot-darkened) by about +1000–1100 ms. | Soot (40–46, 37–39, 31–35) keeps spreading. S4 dark-pixel count +3900 at +600 ms. It is permanent. | – | – |
| +640 – +720 | – | **Orange** (198–224, 144–191, 105–147), saturation 0.34–0.50 | fading | – | – | – |

Crops of these timelines: `docs/sc2/img/impact_strike4_timeline.png` (cleanest),
`impact_strike1_timeline.png` and `impact_strike2_timeline.png`.

## Layer details

### Fireball shape and size

- **Shape.** A snowman, or a pear with a neck: a big lower lobe sitting on the ground and a smaller head
  on top. Widths of the hot blob in 6 px rows, top to bottom:
  - S4 at +120 ms: `15,23,32,28,33,34,42,41,46,53,67,68,69,69,69,68,57,54,48,37,32`
  - S2 at 0 ms: `13,21,24,32,33,31,25,25,39,46,47,45,41,34,11` (clear waist)
- **Sizes at peak** (+120 to +200 ms):

  | Part | Pixels | Wingspans (63 px) | Fighter lengths (48 px) |
  |---|---|---|---|
  | Base lobe width | 65–76 px | 1.0–1.2 | 1.4–1.6 |
  | Head width | 28–48 px | 0.45–0.75 | – |
  | Total screen height | 103–124 px | 1.6–2.0 | 2.1–2.6 |

  The base lobe is about 1.4 photon cannons wide and about 4 zealots side by side. Hot-pixel area is
  4000–4900 px, which is 2.3–2.8 % of the frame.
- **Growth.** At 0 ms the fireball is already 75–98 % of its peak height and 65–95 % of its peak width.
  Height peaks at +80 to +120 ms and width at +120 to +200 ms. The outline then holds to at least
  +600 ms. Only the colour changes.
- **Elongation is world-vertical, not along the flight line.** The main axis (by principal-component
  analysis) is within 15° of screen-vertical in all five strikes. The head leans away from the centre of
  the screen, as world-vertical lines do in a perspective view from above:
  - S1, at x = 193 (left of the 262 centre): head 6–10 px left of the base;
  - S3, at x = 295: head 8–11 px right;
  - S4, at x = 326: head 2–5 px right;
  - S5, at x = 283: head 2–9 px right.

  Fighters approach towards the upper right (45–50° on screen). An elongation along the flight line
  would therefore lean right in every strike, and S1 leans left. So this is a rising pillar.
  - The ground light patch has a height / width ratio of about 0.73, which gives a camera pitch of
    about 47° below horizontal.
  - At that pitch, the world height of the column is about **2–2.5 × the base width**
    (≈ 60–75 u in this game's units; estimate).
- **Brightest point.** The clipped-white pixels are centred **16–24 px above the bomb's resting point**.
  - At 0–160 ms they span from 20–33 px below that point to about 85–95 px above it.
  - As the fireball cools, the head loses its white first. The centre of the remaining white moves down
    and right, towards the base: S2 −20 → −3 px, S4 −22 → −10 px, S1 +1 → +13 px in x, between
    +240 and +400 ms. The last white survives low in the base lobe.

### Colour

- **Core:** (245, 238, 241), clipped.
- **Mid:** (243, 238, 232).
- **Rim gradient** (S4 left side, f67), from the inside out, over **8–16 px only**:
  - white;
  - cream (222, 205, 146);
  - orange (218, 165, 84);
  - orange (215, 127, 62);
  - red-orange (162, 80, 51), saturation 0.69;
  - soot or ground.

  On the right side (S1, f16): (223, 179, 143) → (215, 147, 92) → (219, 134, 80), saturation 0.55–0.63.
- **When the core stops being white.** The interior white fraction falls below 50 % at +120–320 ms,
  depending on the strike. Mean blue drops below 210 (cream) at +320–360 ms. Saturation passes 0.25
  (clearly yellow-orange) at +480 ms (S1), +520 ms (S4) and +640 ms (S2).
- **The exact frame where white turns into billows.** For S1 it is **f25 to f26, +360 to +400 ms**:
  the cauliflower texture becomes visible and the hot area collapses from 1856 to 567 px. Billows become
  yellow-orange (saturation over 0.25) at f28, +480 ms. For S4 the same steps are at f76 to f77
  (+360 to +400 ms) and at f80 (+520 ms).
- **Saturation of the orange.**
  - Orange in the rim and halo: 0.55–0.74.
  - Lit ground: 0.65–0.72.
  - The column's own orange at +600 to +700 ms: only 0.35–0.50, so it is peach rather than pure
    orange.

### Ground starburst

- **What it is.** Dark radial spokes alternating with lit orange ground, centred on the bomb point.
- **Count.** 6–9 visible below the column; it hides the rest.
- **Size.** 15–35 px beyond the base edge, so they reach 50–94 px from the centre. 3–6 px wide, tapering.
- **Colour.** Spokes (49–130, 30–79, 17–41). Lit ground between them (196–221, 116–147, 59–80).
- **Lifetime.** From 0 ms, never fading. The spokes become the spiky edge of the permanent black soot
  splat (crop: `docs/sc2/img/impact_strike4_starburst_4x.png`).
- **No bright orange ray spikes.** The "starburst" look comes from dark spokes on orange-lit ground,
  plus short white needles at the rim from +160 ms.

### Vertical light rays

- **Number and size.** 2–6 thin streaks, each 3–6 px wide, rising 70–140 px (1.1–2.2 wingspans). They
  start at the left flank of the column, 20–60 px left of the impact, and reach up to 90 px above the
  column's top.
- **Colour.** Additive peach-white: (200–210, 154–161, 121–138) near the base, fading to about
  +60/+42/+27 over the ground at the top. They lean slightly outwards, like the column.
- **Timing.**
  - S1 and S3: from 0 ms, full to +120 ms, gone by +240 ms.
  - S2: from +80 ms, peak at +160–200 ms, gone by +320 ms.
- **Possibly not part of the bomb's effect.** The vertical flame jets near units (S3: x ≈ 352, 60–80 px
  tall, white at the base and (219, 151, 90) at the top, 0–240 ms) and the blue-white star flashes
  (S1 +200 to +600 ms at the top, S3 f55–f59) sit on Protoss units. They are probably
  shield-hit or death effects of those units.

### Light on the ground and on units

- **Size.** Radius about 75–90 px horizontally and about 55–70 px vertically
  (`impact_strike4_preflash_light_delta.png`), that is **1.2–1.4 wingspans**, about 40 u. It is
  centred slightly below the bomb point.
- **Colour.** The ground becomes about **(215, 145, 70)**: ΔR +50…+100, ΔG +25…+45, ΔB −10…+5.
- **Timing.** Full from −40 ms (S4) or 0 ms to +480 ms, then an exponential fade (τ ≈ 250 ms): half at
  about +800 ms, gone by +1000–1100 ms.
- **Units.**
  - Within about 90 px they take the same orange tint (ΔR +50…+60).
  - A stalker 75 px away goes from (77, 67, 71) to (224, 149, 113) by +320 ms.
  - Shields flash (198, 217, 235) at 0 ms.

### Bloom, smoke, debris

- **Bloom.** The soft fringe outside the clipped white is only 4–10 px wide. There is no large bloom
  halo. The glow that reads as halo is the lit ground.
- **Smoke.** No grey smoke in the first 600 ms. Darkening shows up only as:
  - the black soot ring on the ground (from +240 ms);
  - the dark outlines of the billows (from +360 ms);
  - a brown cap on the column top (+520 to +600 ms).
- **Debris.** No flying debris of 3 px or more could be found.
- **Sparks.** Only the radial needles described above, plus the static cinders in the soot.

## What makes it scary

1. **Scale against the attacker.** A 15–20 px bomb dropped by a 63 px fighter makes a pillar
   1.6–2.0 fighter-wingspans tall on screen (world height ≈ 2–2.5× its base). Its base is as wide as the
   fighter (1.0–1.2 wingspans), and it swallows a whole photon cannon.
2. **No wind-up.** You see the bomb sit on the target for 1–2 frames, exactly on it. Then the next frame
   already shows a 70 × 108 px white pillar: 75–98 % of its peak size, fully white, with the ground lit
   in the same frame. In S4, a 15 px pop and the orange ground arrive 40 ms earlier. Nothing animates in
   from small.
3. **Brightness and contrast.** The pillar is clipped white for 200–320 ms (5–8 frames), the brightest
   thing on screen. Within 10–20 px of that white sit near-black spokes and soot (40–60 lum). The whole
   area of 1.2–1.4 wingspans turns orange (ΔR up to +100).
4. **It does not go away.** The outline holds at full size to beyond 600 ms; only the colour cools. A
   permanent black spiky scar is left.
5. **Cadence.** Five impacts in 3.2 s (gaps of 800, 720, 520 and 1120 ms), walked across the target
   group, each landing on a unit. There is no camera shake at all, so the menace comes from light,
   scale and timing.
6. **Crisp edges.** The rim goes from white to red-orange in 8–16 px, the starburst is sharp, and there
   is no soft bloom. It reads as precise, not as a vague orange ball.

## Must-have layers, in priority order

1. **White-hot snowman pillar.**
   - Shape: world-vertical, base lobe about 1.1 × the fighter's wingspan (about 30 u), screen height
     about 1.8 wingspans (world height about 2–2.5 × the base).
   - Brightness: HDR-bright enough to clip to white after tone mapping, for 0–240 ms.
   - Colour, following the colour timeline: cream at +320 ms, pale yellow at +400, peach at +480–560,
     orange at +640–720.
   - Billow texture becomes visible from +360 ms. The outline holds to at least +600 ms.
2. **Instant onset.** At least 75 % of peak size in the first frame; full by +80–120 ms. Optional
   one-frame pre-pop (15 px white, about 0.25 wingspan) at −40 ms.
3. **Orange ground and unit light.**
   - Radius about 1.3 wingspans (about 40 u); lit ground about (215, 145, 70).
   - On from the pop to +480 ms, then fading with τ ≈ 250 ms, gone by about +1000 ms.
4. **Ground starburst decal.**
   - 14–20 dark radial spokes, 15–35 px (about 7–17 u) beyond the base edge, 3–6 px wide, colour
     about (60, 40, 25), with lit orange ground between them.
   - From 0 ms; it turns into the permanent soot splat.
5. **Soot ring.** Black (42, 38, 33) band, 6–20 px wide, hugging the base. It starts at +200–240 ms,
   grows, and is permanent.
6. **Rim gradient and base glow.** White → cream (222, 205, 146) → orange (215, 127, 62) → red-orange
   (162, 80, 51) over 8–16 px, and a red-orange flank glow (208, 91, 55) for 0–120 ms.
7. **Vertical light shafts.** 2–6 additive peach-white streaks, 70–140 px tall, for 0–200 ms.
8. **Spark needles.** 5–10 radial streaks of 10–25 px × 1 px, from +160 to +480 ms.
9. **Static cinders in the soot.** 20–35 dots of 1–3 px from +300 ms.

## Crops and scripts used

**Kept in the project** (`F:/Code/Applications/Precision_strike_fable/docs/sc2/img/`):

- `impact_strike4_timeline.png`: S4 from −80 to +640 ms, 2x.
- `impact_strike1_timeline.png`: S1 from −80 to +600 ms, 2x.
- `impact_strike2_timeline.png`: S2 from −40 to +560 ms, 2x.
- `impact_strike4_starburst_4x.png`: the spokes, the pop and the orange ground, 4x.
- `impact_strike4_preflash_light_delta.png`: map of f66 − f65; red marks warm light (ΔR > 40).
- `impact_fighter_scale_5x.png`: the fighter and the bomb in f6 and f8, used as the ruler.

**Scratch**
(`C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/analysis/impact/`):

- **Crops** in `crops/`:
  - `s1_a.png`, `s1_b.png`, `s1_c.png`, `s1_d.png`, `s1_zoom_16_18.png`, `s1_wide.png`,
    `s1_bomb_track.png`, `rays.png`;
  - `s2_a.png`, `s2_b.png`, `s2_embers.png`;
  - `s3_a.png`;
  - `s4_a.png`, `s4_b.png`;
  - `fighter_size.png`;
  - `d_s1_*.png`, `d_s2_*.png`, `d_s4_*.png`.
- **Scripts** (Node, no dependencies; `png.mjs` is a minimal PNG decoder and encoder):

  | Script | What it measures |
  |---|---|
  | `camshift.mjs` | Camera motion between frames |
  | `locate.mjs` | Where each impact is |
  | `blast.mjs` | Per-frame masks, boxes and ring deltas |
  | `axis.mjs` | Lean of the column |
  | `disk.mjs` | Colour of each lobe |
  | `profile.mjs`, `sample.mjs` | RGB values along lines and at points |
  | `ring.mjs` | Width of the soot band |
  | `embers.mjs` | Cinder dots |
  | `fighter.mjs` | Fighter size |
  | `region.mjs` | Ray lifetime |
  | `delta.mjs` | Light maps |
  | `crop.ps1` | Upscaled crop sheets (System.Drawing) |
- **Raw outputs:** `s1_stats.txt`, `s2_stats.txt`, `s4_stats.txt`, `camshift.txt`, `locate.txt`.
