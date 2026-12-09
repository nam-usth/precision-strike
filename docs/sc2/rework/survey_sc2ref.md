# Survey: the Precision Strike ability as the reference shows it

Design survey for the ability rework, 2026-11-30. No project file was changed. It answers one question:
**what does the player do, and what happens on screen, in which order, at which ms and at which size**, so that
the game can play like the StarCraft II co-op ability. Section 1 is the ability definition for the spec writer.
Sections 2–8 are the evidence behind it.

Every number carries its source:

| Tag | Meaning |
|---|---|
| **[GIF]** | measured on the reference GIF `F:/HH_PrecisionStrike.gif` (frames `tools/harness/ref/f000.png … f109.png`), either by me (section 9 lists my crops) or in `docs/sc2/gif_aircraft.md`, `gif_impact_column.md`, `gif_aftermath_column.md` |
| **[SPEC]** | a value `docs/sc2/SPEC.md` already fixed from the GIF (sections cited) |
| **[DATA]** | the game's own data for the co-op ability, with a numbered source (section 7) |
| **[OWNER]** | the owner's direction of 2026-11-30 |
| **[CHOICE]** | my recommendation where neither the GIF nor the data fixes the value. The spec writer may change it. |
| **[UNCONFIRMED]** | reported somewhere, but I could not check it |

Conventions:

- **Time:** t = 0 is the first impact S1, in GIF frame f016. Frame fN is at t = (N − 16) × 40 ms. The GIF runs
  from f000 = −640 ms to f109 = +3720 ms (4.4 s).
  - f015 duplicates f014. The source was resampled about 5:4, so single-frame times are ±40 ms.
- **Units:** "u" is a game unit, and 1 SC2 unit = 10 u. "px" is a pixel of the 525 × 329 GIF.
- **Ground positions** are in u relative to the centroid of the five aim points, with x to screen-right and z toward
  the viewer. They come from the reconstructed camera (section 6).
- **Headings** are on the ground, in degrees east of screen-north (clockwise from screen-up).
- **Originality.** The GIF's enemy army is another game's faction. This document names its units only by role
  ("light infantry", "heavy walker", …). The game uses original designs and no StarCraft names (owner rule). The
  commander's name appears only inside the source URLs in section 7.

---

## 1. Ability definition (for the spec writer)

### 1.1 What the player does

- **One left-click on the ground at point P casts the whole Precision Strike.** [OWNER]
  - There is no ability button, no cooldown, no energy and no confirmation.
  - In SC2 each cast sends one fighter with a 60 s cooldown [DATA 1]. The GIF's five rings are five such casts
    placed by the player. Here one click places all five [OWNER].
- **Nothing to choose:** no attack profile, no release angle θ, no napalm, no flight-path lines [OWNER]. The
  pattern, cadence, headings and altitude are fixed.
- **Several clicks** make several independent strikes. Neither the GIF nor the owner limits this.
  - [CHOICE] Cap the number of live strikes, or queue extra clicks, so the draw-call budget holds (SPEC §4
    item 14: ≤ 85 calls at a squadron's peak).
- **Clicks near the map edge.** [CHOICE] Move P so that all five aim points (up to 60 u from the centroid) and
  their 24 u rings lie on the map (`GROUND_SIZE` 1000, `js/core/scene.js:8`).

### 1.2 What happens on screen, in order

Symbols:

- t_c is the click time.
- I_k = I_0 + C_k is the impact time of bomb k = 0 … 4, with **C = [0, 800, 1520, 2040, 3160] ms** [GIF][SPEC 1.9].
- **I_0 = t_c + 1500 ms** [CHOICE, section 8.3]. "t" below is relative to I_0.

| # | When (ms; t = 0 at the first impact) | What | Source |
|---|---|---|---|
| 1 | −1500 (the click) | **All five reticles appear at once** on their aim points A_k: static salmon-red double rings, radius 24 u, fade-in ≤ 70 ms. Nothing else moves yet; the enemy keeps doing what it was doing. | rings already present at f000, before any bomb [GIF]; fade-in 4 ticks today (`js/entities/effects.js:317`) |
| 2 | I_k − 800 (F1 at −800) | **Fighter k warps in** behind its lane, 37.5 u above the ground, flying straight on heading h_k at 180 u/s, in a lavender-white burst 18–20 u wide that stays where it was born and fades over 400 ms. Engine "pearls" behind it. | GIF entry-to-impact 600–1040 ms (median 760); burst [SPEC 1.8.3] |
| 3 | I_k − T_k − 100 | **Release flare** at the nozzles: a white teardrop of 10–14 u that stays in place, turns lavender and fades by +550 ms. | flare 80–160 ms before separation [GIF][SPEC 1.8.2] |
| 4 | I_k − T_k (T_k ≈ 400 ms) | **The bomb separates.** It is a dark four-finned cross about 8 u across, with no trail, light or laser. The fighter keeps its speed and heading: no speed-up, no turn. | fall 240–480 ms, no speed change ±15 % [GIF] |
| 5 | I_k − 80 … I_k | The bomb reads **on its reticle's centre** for 1–2 frames, then (optionally) a white pop about 6 u, 40 ms before the fire. | [GIF] S1 f14–f15, S2 f34–f35, S4 f64–f66 |
| 6 | I_k | **Impact, dead on A_k:** the tall white-and-orange fire column (76 u tall on a 36 u ball, ≥ 90 % size in the first frame), local orange ground light of 40 u, light shafts. | [SPEC 0.1, 1.0–1.7] |
| 6a | I_k | **Damage:** every enemy ground unit whose footprint lies within **20 u** of A_k takes 175 damage, plus 225 if it is a structure. Light units and structures die. A heavy unit survives one bomb with a visible shield shell. No damage to air or to friendly units. | damage [DATA 1, 3]; radius [CHOICE, section 5.4] |
| 7 | I_k … I_k + 160 | **Reticle k fades out.** | unreadable 120–200 ms after its impact [GIF] |
| 8 | I_k + 400 | **Fighter k warps out** in a lavender-white star of 16–18 u that fades over 480 ms. It leaves still flying straight and level. | leaves the frame 240–480 ms after its own impact [GIF]; star [SPEC 1.8.3] |
| 9 | +800, +1520, +2040, +3160 | Steps 5–8 repeat for bombs 1–4, walking the zig-zag: back-left, front-left, back-right, front-right, far-centre. | [GIF] |
| 10 | I_k + 1300 / + 1600 / + 2900 | Column k is bright until +1.3 s, dark at +1.6 s, and its smoke clears by +2.9–3.2 s. A burning column is on screen from +0 to +4460 ms. | [GIF][SPEC 1.0] |
| 11 | throughout | **The camera does nothing.** No move, no zoom, no shake and no screen flash. | 0 px shift in 109 frame pairs [GIF] |

The whole cast, from the click: last impact at +4.66 s, last column dark at about +6.3 s, smoke gone by about
+7.8 s. At most two fighters are on screen at once (GIF: 1–2).

### 1.3 Numbers

| Quantity | Value | Source |
|---|---|---|
| Aim offsets around P, camera frame at the click (x right, z toward the viewer), u | (−35.8, −4.4), (−13.8, +34.6), (+13.2, −4.4), (+27.2, +33.6), (+9.2, −59.4) | [GIF][SPEC 0.4]; `js/entities/squadron.js:34` |
| Spacing | consecutive 45 / 47 / 40 / 94 u; neighbours 40–49 u; all within 60 u of P; pattern 63 u wide × 94 u deep | [GIF] |
| Impact cadence | 0 / 800 / 1520 / 2040 / 3160 ms (= 0 / 48 / 91 / 122 / 190 ticks) | [GIF]; `squadron.js:35` |
| Click → first impact | 1500 ms (any value from 1000 to 2000 ms fits the evidence) | [CHOICE] |
| Reticle | double ring, R = 24 u (GIF 21–24); outer band 2.5 u; inner band 1.5 u at 0.7 R; salmon-red (0.80, 0.42, 0.33) at a 0.55, about +60 R over the floor; pink haze 5–10 px; drawn under the units | [GIF][SPEC 1.9] |
| Reticle animation | none in the GIF: no pulse, rotation or shrink. The SPEC's thin countdown arc and 1 u centre dot are **additions** (they show the exact timing) | [GIF]; [SPEC 1.9] |
| Fighter | 28.1 u span, 20.8 u long; near-black (35, 26, 24); sharp shadow 1.5–2 wingspans down-right | [GIF][SPEC 1.8.4] |
| Flight altitude | **37.5 u**, level, the same for all five | [GIF] (±8 u) |
| Flight speed | **180 u/s = 3 u/tick** (GIF 150–210), constant through the release | [GIF] |
| Headings h_k | F1 23°, F2 42°, F3 39°, F4 41°, F5 27° east of screen-north. Parallel lanes from the bottom-left to the top-right; straight lines, no turn in view | [GIF]; `squadron.js:36` |
| Fighter on screen | warp-in I_k − 800 ms, warp-out I_k + 400 ms: 1.2 s, about 216 u of track | [CHOICE] from the GIF's 600–1040 ms before and 240–480 ms after its impact (0.9–1.1 s in the frame) |
| Bomb | dark (0.22, 0.16, 0.12), about 8 u across the fins (1.8 × the OBJ); 21 × 19 px after release, 14 × 15 px at landing | [GIF][SPEC 1.8.4] |
| Bomb fall time T_k | 400 ms. Measured: S1 400, S2 240–280, S4 about 240–280, S5 about 480 (release at the flare) | [GIF] |
| Bomb ground travel | horizontal speed 0.75–0.8 × the fighter's (about 144 u/s), so 25–63 u from release to impact (58 u at T = 400 ms) | [GIF] |
| Impact accuracy | bomb on the ring centre within 3–6 px (≤ 3 u) in the GIF; **exact (≤ 0.01 u)** in the game | [GIF]; [SPEC 3.9] |
| Fire column, light, shafts, soot | unchanged from SPEC §0.1, §1.0–1.7 (76 u tall, 36 u ball, ground light 40 u, etc.) | [SPEC] |
| Damage per bomb | 175 to ground units, +225 to structures (400 total), applied once at the impact | [DATA 1, 3] |
| Damage radius | 20 u to the unit's footprint edge (data: 15 u base [UNCONFIRMED], 19.5 u with the maximum area mastery [DATA 3]; GIF: kills at 6–16 u, hits at ≤ 27 u) | [CHOICE] |
| Targets | enemy ground units and structures only | [DATA 1] |
| Camera | SC2 default: pitch 56°, vertical FOV 27°, 340 u from the screen-centre ground point, no yaw; static | [GIF][SPEC 0.3] |

### 1.4 Fighter and bomb geometry (closed form; replaces the release solver)

The release solver goes [OWNER]. All five tracks are known at the click and are pure functions of P and the
camera yaw θ at the click:

```
ĥ_k   = unit ground vector, h_k degrees east of screen-north at yaw θ
v_f   = 180 u/s (fighter), v_b = 0.8·v_f (bomb, horizontal), T_k = 0.4 s, H = 37.5 u
A_k   = P + o_x,k·right(θ) + o_z,k·toward(θ)                      (aim point = reticle centre)
s_k(t) = v_f·(t − I_k) + (v_f − v_b)·T_k                          (fighter's along-lane offset from A_k)
fighter(t) = A_k + ĥ_k·s_k(t) + (0, H, 0),   for I_k − 0.8 s ≤ t ≤ I_k + 0.4 s
release R_k = A_k − ĥ_k·v_b·T_k (+ H up), at t = I_k − T_k        (57.6 u before A_k)
bomb(t)    = R_k + ĥ_k·v_b·(t − I_k + T_k) + vertical drop H → 0 over T_k, ending exactly on A_k at I_k
```

- At impact the fighter is 14.4 u past A_k and 37.5 u up. In S1 the column top reaches the screen position of
  the fighter that dropped the bomb [GIF].
- The vertical drop is free to design ("bombs only need to fall nicely" [OWNER]).
  - With the current gravity (0.08 u/tick², `js/physics/ballistics.js:16`) and no ejection speed, a bomb
    dropped from 37.5 u takes **506 ms** and travels 74–89 u (my run of `flyToGround`).
  - For the GIF's 240–400 ms, use a scripted curve, or g ≈ 470 u/s² with a small downward ejection speed.
- On screen the bomb's path flattens to nearly sideways in its last two frames: it falls while moving away from
  the camera [GIF].

### 1.5 What is not part of the ability

- **Removed [OWNER]:**
  - the four attack profiles, the release angle θ, the Napalm and Flight-paths toggles and the release solver;
  - `tools/test_accuracy.mjs` and `test_smoothness.mjs` as gates.
- **Not chosen [OWNER]:** an ability button with a cooldown, and an SC2-like audio rework.
- **Not in the GIF:**
  - a HUD, a minimap, score text, health bars (section 5.5), a screen flash, camera shake or a cursor;
  - the dark-green dashed ring that follows F1 in f000–f009 is SC2's friendly selection circle, not part of the
    ability. Do not copy it.

---

## 2. Reference timeline, f000 → f109

Screen positions are GIF px; S# = strike, F# = fighter, rings A–E as in `gif_aircraft.md` §8 (B = S1, C = S2,
E = S3, D = S4, A = S5). "Unit" fates are in section 5.

| Frames | t (ms) | Reticles | Fighters | Bombs | Fire | Enemy units |
|---|---|---|---|---|---|---|
| f000 | −640 | **all five already on the ground** (B 196,168; C 234,236; E 296,171; D 319,234; A 287,106) | F1 at (53, 258), heading 57° on screen, pearls behind, green selection ring (UI) | – | – | 11 units idle in a loose cluster around the rings (section 5.1) |
| f003–f007 | −520…−360 | static | **F1 release flare** (teardrop 35 × 25 px) | B1 separates ≈ f5–f6 | – | – |
| f006–f015 | −400…−40 | static | F1 flies on up-right | **B1 visible**, (96,221) → (193,168), 21 × 19 → 14 × 15 px; on ring B's centre f14–f15 | – | the left emplacement's core flashes blue (f9–f12) and the light walkers send blue beams up at F1 (f12–f18): anti-air fire, no visible effect on F1 |
| **f016** | **0** | ring B fades by f021 | F1 above the column | – | **S1** at (193,170): white column at 97 % height in one frame | left emplacement and one infantry vanish into the white |
| f017–f030 | +40…+560 | – | F1 leaves the top edge (x 224–230) at f022–f023; lavender departure sparkle at (180–250, 0–50) f017–f030 | – | S1 white to +240, cream +360, yellow-orange +480 | cyan orbs climb toward F1 (f20–f23) |
| f020–f023 | +160…+280 | – | **F2 enters** the bottom edge at x ≈ 92 (held at (96,320) f21–f23) | – | – | – |
| f025–f028 | +360…+480 | – | **F2 release flare** (white, cyan edges) | B2 separates ≈ f28–f29 | – | – |
| f029–f035 | +520…+760 | static | F2 flies on | **B2 visible**, (175,268) → (236,240); on ring C's centre f34–f35 | – | – |
| f035 | +760 | – | **F3 enters** at x ≈ 110–123, arrival burst at (100–130, 300–329) f35–f41 | – | – | – |
| **f036** | **+800** | ring C fades by f041 | – | – | **S2** at (237,240) | two infantry vanish; the bottom heavy walker turns pale (shield shell) from f038 |
| f044–f048 | +1120…+1280 | – | F3 crosses in front of S2's column (dark notch); F2 leaves the top (x 280–305) f046–f048 | B3 released ≈ f47–f50, hidden | S1 orange, then red-brown | the pale heavy walker starts to walk right |
| f052–f055 | +1440…+1560 | – | **F4 enters** at x ≈ 213 (held f53–f55) | – | – | – |
| **f054** | **+1520** | ring E fades (covered) | – | – | **S3** at (293,170) | both light walkers vanish; the crystal structure is gone from here on; the right emplacement bursts in a vertical flame jet (f54–f59) |
| f058–f070 | +1680…+2160 | – | F3 leaves the top (x 335–350) f060–f062 in a lavender-pink star 45 × 40 px (f58–f70) | – | – | blue-white beams and cyan bubbles (the enemy's own fire and shield hits) |
| f060–f065 | +1760…+1960 | – | F4 release ≈ f60–f61 | **B4 visible** f64 (314,235), f65 (322,238) | – | – |
| f066 | +2000 | – | – | white pop 15 × 13 px, 10 px above B4; ground already orange | – | – |
| **f067** | **+2040** | ring D fades by f071 | – | – | **S4** at (324,237) | – |
| f069–f080 | +2120…+2560 | – | **F5 enters** at x ≈ 55–65, lavender burst 50 × 34 px at the bottom-left corner (f70–f80); pearls clear on bare floor f72–f77 | – | S1 smoke clearing, S2/S3 dying | the pale walker keeps walking (≈ (420,285) at f82) |
| f081–f086 | +2600…+2800 | – | **F5 release flare** f81–f83, then twin orange streaks f84–f86 | B5 released ≈ f83, hidden over soot | – | – |
| f088–f096 | +2880…+3200 | – | F5 flies up to the top edge | – | – | a blue bolt climbs toward F5 |
| **f095** | **+3160** | ring A fades by f101 | F5 leaves the top (x 282–290) f095–f096 | – | **S5** at ≈ (282,85–100) | the top heavy walker turns pale and walks right ≈ 20 px by f109 |
| f109 | +3720 | none left | none on screen | – | S5 white-cream (+560), S4 orange-dark (+1680), S1–S3 smoke and soot | two pale heavy walkers are all that is left |

Bright (≥ orange) column windows: S1 f16–f47, S2 f36–f70, S3 f54–f87, S4 f66–f99, S5 f95–f109. No frame from
f016 on lacks a burning column (`gif_aftermath_column.md` §5).

---

## 3. The five fighters

| | Enters the view | Flare | Bomb separates (est.) | Bomb visible | Impact | Leaves the view | Ground heading | Lane at the bottom edge |
|---|---|---|---|---|---|---|---|---|
| F1 | ≈ −800 (before f000, extrapolated) [−800] | −520…−360 [−520] | ≈ −420 [−420] | f6–f15 | **0** (f16) | +240…+280 [+260] | 23° | x ≈ 0 |
| F2 | +160 (f20) [−640] | +360…+480 [−440] | ≈ +500 [−300] | f29/30–f35 | **+800** (f36) | +1200…+1280 [+440] | 42° | x ≈ 92 |
| F3 | +760 (f35) [−760] | hidden | ≈ +1240…+1360 [−220] | hidden | **+1520** (f54) | +1760…+1840 [+280] | 39° | x ≈ 115 |
| F4 | +1440 (f52) [−600] | hidden | ≈ +1760…+1800 [−260] | f64–f65 | **+2040** (f67) | not tracked after f63 | 41° | x ≈ 213 |
| F5 | +2120 (f69) [−1040] | +2600…+2680 [−560] | ≈ +2680 [−480] | hidden | **+3160** (f95) | +3160…+3200 [+20] | 27° | x ≈ 60 |

Absolute ms with t = 0 at S1; brackets are ms relative to the fighter's own impact. Sources:
`gif_aircraft.md` §4, §6, §7 and my sheets.

- **Entry intervals:** 600–680 ms (F2→F3→F4→F5). **Impact intervals:** 800, 720, 520 and 1120 ms.
- **In the view, before its own impact:** 600–1040 ms (median 760). **After it:** 240–480 ms. The exception is F5,
  whose target sits at the top of the frame.
  - These are frame-edge crossings. The fighters fly in from off-screen; in SC2 they come from their platforms.
  - The lavender bursts sit at the frame edges: F3's and F5's arrivals at the bottom, F1's and F3's departures at
    the top.
  - In the game the camera can pan, so fixed times relative to I_k (section 1.2) replace the frame edge.
    `js/vfx/aircraftFx.js:93-112` already moves a warp to the frame edge when its point is off screen; keep that.
- **Altitude 37.5 u.** Fighter scale is 2.45–2.65 px/u, which fits 37.5 u under the 56° camera. The shadows give
  38–41 u.
- **Flight is straight and level.** There is no bank, no turn, no convergence and no speed change at the release.
- **Speed:** 6–8.5 u per frame, i.e. 150–210 u/s.
- **Release flare:** 80–160 ms before the bomb separates. It is the brightest thing on the fighter.
- **Never seen:** the fighter being hit, slowing down or diving. The enemy's fire at the fighters has no visible
  effect.

---

## 4. Aim points and reticles

- **Positions.** Ground offsets from the five-point centroid, recomputed with the inverted camera (`cam.mjs`,
  section 9):

  | | S1 | S2 | S3 | S4 | S5 |
  |---|---|---|---|---|---|
  | offset (u) | (−35.9, −4.9) | (−13.4, +33.9) | (+13.5, −4.9) | (+26.9, +32.3) | (+8.9, −56.3) |

  - This matches SPEC §0.4 within 3 u. S5's impact pixel is uncertain by ±15 px.
  - The rows are 38 u apart. The back row S1–S3 is 49 u wide; the front row S2–S4 is 40 u wide.
- **When they appear:** all five are present at f000, i.e. ≥ 640 ms before S1 and ≥ 3800 ms before S5.
  - The GIF does not show them appearing. In SC2 each marker appears when its cast is issued [inference].
- **Look** (`gif_aircraft.md` §8):
  - a translucent salmon-red double ring with a stronger near-side crescent;
  - the same world radius for all five, 21–24 u, which is about one fighter length;
  - not centred on units; the rings overlap each other heavily;
  - drawn on the ground under the units.
- **No animation** (fits within ±1.5 px at f0, f2, f4; ring A identical at f0, f50, f84).
- **End:** each ring stays until its own bomb lands, and is unreadable 120–200 ms later. Whether SC2 removes it at
  the impact or the fire only covers it cannot be told.

---

## 5. The enemy units in the reference

### 5.1 Census at f000 (11 units)

Ground positions are relative to the five-point centroid. "Dist." is the ground distance from the unit's estimated
contact point to each impact centre (`cam.mjs`; ±5 u).

| # | Role (original description) | Screen size | ≈ Size (u) | Ground (x, z) u | Dist. to S1…S5 (u) | Fate |
|---|---|---|---|---|---|---|
| 1–4 | light melee infantry, blades | 15–20 px | 8–10 tall | (−30, +7), (−41, +28), (−12, +28), (−21, +45) | nearest: 13 (S1), 28 (S2; 33 from S1), 6 (S2), 13 (S2) | #1 dies at S1 (13 u). #3 and #4 die at S2 (6 u, 13 u). #2 is gone by f044 under S2's smoke (28 u, cause unclear). |
| 5–6 | light four-legged walker, anti-air beams | ≈ 40 × 40 px | ≈ 20 | (−2, −2), (+28, −8) | 34 from S1 / 16, 15 from S3 | survive S1 at 34 u; both die at S3 |
| 7 | heavy walker, twin cannons | ≈ 47 × 50 px | ≈ 23 | (+12, +42) | 27 from S2, 17 from S4 | **hit by S2: turns pale (a translucent pink-white shell) from f038 and survives.** Walks off right at 30–35 u/s; still alive at f109. |
| 8 | heavy walker, tall | ≈ 47 × 58 px | ≈ 25 | (+20, −53) | 12 from S5 | **hit by S5: pale shell from f098, survives**, walks right ≈ 10 u by f109 |
| 9 | spiky gun emplacement (structure) | ≈ 50 × 47 px | ≈ 25 | (−48, −14) | 15 from S1 | destroyed by S1 (gone when S1's column clears) |
| 10 | spiky gun emplacement (structure) | ≈ 50 px | ≈ 25 | (+39, +26) | 40 from S3, 13 from S4 | **bursts in a vertical flame jet at f054, the S3 frame** (white core, 15 × 50 px, gone by +320 ms), before S4. 40 u is outside every plausible radius: the cause cannot be read from the GIF. Do not model it. |
| 11 | tall crystal power structure | 33 × 53 px | ≈ 16 wide, 25–30 tall | (−2, −37) | 36 from S3, 22 from S5 | gone from f054–f064 (hidden by S3's column, then absent although it would stand out of the soot). Same doubt as #10. |

My crops: `f000_units.png`, `units_a…d.png`, `infantry.png`, `pylon.png`, `empR.png`.

### 5.2 What the units do

- **Before their hit:** they stand idle in their loose formation. Comparing f000 with f014 at 4×, no unit
  visibly moves.
  - Nobody flees from the rings. The reticles do not scare the enemy.
- **They fight back at the fighters:**
  - the emplacements' cores flash blue (f9–f14);
  - the light walkers fire thin blue-white beams upward (f12–f18, f57–f60);
  - cyan orbs climb toward F1 (f20–f23), and a blue bolt rises toward F5 (f88–f96).
  - None of it touches a fighter.
  - These are the other faction's effects. Copy only the idea, an optional harmless anti-air tracer, with original
    visuals. The owner did not ask for it.
- **Death:** a unit inside a column vanishes into the white. There is no visible death animation, no wreck and no
  corpse; after the column there is only soot.
  - One structure (#10) bursts in a narrow vertical flame jet.
  - Small white-violet sparks appear where some infantry die (f036 at ≈ (190,200)). These are again the faction's
    own effects.
- **Survivors:** the two heavy walkers.
  - Each is hit, shows a pale pink-white translucent shell for the rest of the GIF (≥ 0.6–2.9 s) and then walks
    away from the blast.
  - Light units 33–40 u from an impact are untouched and keep standing.
- **Health bars:** none visible in any frame, not even on the damaged survivors.

### 5.3 What this implies for the SC2-style targets [OWNER: an enemy army with health bars that dies when hit]

- **One bomb kills every light unit and every structure in its area. A heavy unit survives exactly one bomb**, with
  a visible shield shell, and then moves.
  - This matches the game data: 175 damage to units, 400 to structures [DATA 1, 3].
  - Light units of up to about 175 hit points die in one bomb. A heavy one with more survives. Structures up to
    400 die in one bomb.
- **A pattern of hit points that reproduces the GIF** [CHOICE]. Write it as fractions of the bomb's 175 so that
  the HP numbers stay free:
  - light infantry and light walkers: less than one bomb (< 175);
  - heavy walker: 1.3–1.9 bombs (it survives the first and dies to the second);
  - structures: ≤ 400, so one bomb with the structure bonus kills them.
- **Formation:** a loose cluster of 8–12 units about 100 u across around the default aim point.
  - Light units sit inside the rings. The heavies sit at or just outside a ring's edge (12–27 u).
  - Everything is spaced so that each ring holds 1–3 units.
- **Units do not react before the impact.** After a hit, survivors may retreat. All behaviour must be deterministic
  (the harness seeds `Math.random` and steps a virtual clock).

### 5.4 Damage radius: GIF against data

| Evidence | Radius (u) |
|---|---|
| Game data, base | 15 [UNCONFIRMED: only a search-engine summary said 1.5; the wiki pages refused automated fetches] |
| Game data, maximum area mastery (+30 %) | 19.5 (the +1 %/point, 30 % cap is confirmed [DATA 3]) |
| GIF kills (centre distance) | 6, 13, 13, 15, 15, 16 |
| GIF hit but survived (heavy, large footprint) | 12, 27 |
| GIF untouched light units | 33, 34, 40 |
| GIF reticle radius | 21–24 |
| GIF fire ball (lower lobe) radius | 16–20 |

- The effective radius from the GIF is about 16–20 u to the centre of a light unit, and about 20 u to the footprint
  edge of a large one.
- **[CHOICE] 20 u, measured to the footprint edge, flat damage (no falloff).**
  - The 24 u ring then just encloses everything that will be hit, and the white ball (radius 18 u) visibly
    swallows the victims.
  - The data gives one damage number and mentions no falloff [DATA 1]. Whether SC2 applies one is
    [UNCONFIRMED].
- **Today:** linear falloff 75 → 0 over 50 u (`js/physics/ballistics.js:19-20`, `js/core/game.js:661-670`), with
  HP 100 for buildings and 50 for infantry (`js/entities/target.js:17`). The kill zone is 2.5× the visible fire, so
  units die outside the ring. That contradicts "each bomb dead on its own point".

### 5.5 Health bars

- The GIF shows none.
- The game today draws none in the SC2 view on purpose (`js/core/game.js:109-112`, `settings.healthBars: 'sc2'` at
  `:169-170`).
- The owner now wants them. [CHOICE] Show a thin bar over every enemy unit in every view, or at least over damaged
  ones, so that the heavy survivor's half-empty bar shows the precision.

---

## 6. Camera

- **Static for all 110 frames.** Shift is 0 px in every frame pair. There is no shake, no zoom, no flash (ground
  beyond 150 px of an impact is unchanged), and no screen tint.
- **SC2 default game camera:** pitch 56°, vertical FOV 27°, 340 u from the screen-centre ground point, no yaw.
  Screen-up is world −z.
  - It frames about 200 u of ground front to back: z −117 … +85, x ±155 at the top and ±112 at the bottom.
  - The five aim points' centroid sits 16 px below the screen centre (`gif_aircraft.md` §2; SPEC §0.3).
- **The player does not scroll during the strike.** All drama comes from the fire, the light and the cadence.

---

## 7. Game data for the co-op ability

| Fact | Value | Source |
|---|---|---|
| What it does | "Launches a Strike Fighter to perform an airstrike against a targeted enemy or location" | [1] |
| Damage | 175 to enemy **ground** units in the target area, +225 to non-Heroic structures (400 total) | [1]; [3]: patch 4.2.0 raised it from 150 (400 vs non-Heroic structures) to 175 (400 vs structures) |
| Fighters per cast | 1 per cast; up to 10 fighters/platforms. The GIF's five rings imply five casts in quick succession. | [1], [2] |
| Cooldown | 60 s per fighter; 120 s if the fighter is shot down; no warm-up | [1] |
| Takeoff time | 0.5 s (1.0 s before 4.2.0) | [1], [3] |
| Fighter speed / acceleration | 30 / 100 (13 / 20 before 4.2.0), in the game's data units | [1], [3] |
| Fighter HP / armour | 50 / 2 (armour 0 before 4.2.0) | [1], [3] |
| Invulnerability | invulnerable for a time around the drop; 4.2.0 removed 1 s of it after the payload. The total is [UNCONFIRMED]. | [3] |
| Vision | keeps vision of the target 2 s longer after the drop (4.2.0) | [3] |
| Radius | base 1.5 SC2 units = 15 u [UNCONFIRMED]; area mastery +1 % per point up to +30 % (19.5 u) | [3] for the mastery |
| Napalm upgrade | the target burns for 10 dps over 10 s (removed from our game [OWNER]) | [1] |
| Requirement | a fighter platform must exist; "deal targeted heavy damage with … bombing squadrons" | [2] |
| Delay from cast to impact | **not a fixed number in the data**: takeoff + flight from the platform at the fighter's speed, so it depends on the distance | [1], [3]; [inference] |

Sources (fetched 2026-11-30, no personal data sent):

1. starcraft2coop.com, commander page: <https://starcraft2coop.com/commanders/horner>
2. Blizzard, "Patch 4.0: … Commander" (ability text, tips):
   <https://news.blizzard.com/en-us/starcraft2/21191766/patch-4-0-han-and-horner-commander>
3. Patch 4.2.0 co-op changes as quoted by MP1st:
   <https://mp1st.com/news/starcraft-2-update-4-2-0-brings-big-changes-to-co-op-and-more>.
   Blizzard's own 4.2.0 page was listed by the search but not fetched.
4. Not reachable by an automated fetch: Liquipedia (HTTP 403), the StarCraft Fandom wiki (402), TL.net's guide
   (403), NamuWiki (403). The "1.5 radius" claim comes only from a search-engine summary of these pages.

**Inference (unconfirmed): the GIF probably shows the pre-4.2.0 fighter.**

- Measured cruise speed: 150–210 u/s = 15–21 SC2 u/s of real time.
- SC2 data speeds are per "Normal" game second, and Faster play runs 1.4× Normal.
  - The old speed 13 gives 13 × 1.4 = 18.2 SC2 u/s ≈ **182 u/s**. That matches the GIF.
  - The new speed 30 gives 420 u/s, about twice what the GIF shows.
- It does not matter for the build: the owner wants the GIF's look and timing.

---

## 8. Reconciling the GIF, the data and the owner

### 8.1 Five fighters per click

- **GIF:** five fighters from five casts.
- **DATA:** one fighter per cast, 60 s cooldown each.
- **OWNER:** one click calls all five, with no cooldown.
- **Built:** five per click, on the GIF's pattern and cadence.

### 8.2 The cadence is the GIF's, not a game rule

- In SC2 the intervals (800 / 720 / 520 / 1120 ms) come from the player's click rhythm and each fighter's flight
  distance.
- We fix them as the ability's signature [OWNER: "bombs fall on the GIF's cadence"].

### 8.3 Click to first impact

The GIF does not show the click, and the data gives no fixed delay. The constraints:

- The rings are visible ≥ 640 ms before S1 [GIF].
- F1 must be in view about 800 ms before its impact [GIF].
- The data implies takeoff plus flight: at the GIF's speed that is 1–3 s for a platform 15–50 SC2 units away
  [inference].

1500 ms gives 700 ms in which only the five red rings show, then the fighters. "The target is marked, then the
air force arrives" is the precision message. Any value from 1000 to 2000 ms fits.

**Today:** the first impact comes about 4.98 s after the click on the Level profile (tick 299 in
`tools/harness/shots/core_r5/v_sq_meta.json`).

### 8.4 Warp

- The GIF's fighters enter and leave at the frame edges with lavender bursts. In SC2 they actually fly from their
  platforms; the bursts are probably a boost or warp actor [`gif_aircraft.md` §5].
- The owner says the squadron "warps in", so build warp-in and warp-out at fixed times relative to I_k
  (section 1.2). Keep the frame-edge rule in `aircraftFx.js` for off-screen points.

### 8.5 Altitude and speed today

- The Level profile flies at 100 u and 150 u/s (`js/entities/flightPaths.js:19, 29`).
- The GIF needs 37.5 u and 180 u/s.
- At 37.5 u the column (76 u) towers over the fighters, as in the GIF.
- SPEC §0.4's `FX_SCALE` caveat (fighters 1.22× too large relative to the fire at 100 u) disappears.

### 8.6 Damage

- 175 / +225 from the data replaces 75 with linear falloff over 50 u.
- The radius drops from 50 u to 20 u (section 5.4).

---

## 9. Method, crops and limits

- **Contact sheets.** I made sheets of all 110 frames (3 × 3 per sheet, labelled with frame and ms) and looked at
  every frame:
  `C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/rework/sheets/sheet_00.png … sheet_12.png`
  (script `…/scratchpad/rework/sheets.ps1`).
- **Zoomed crops with a GIF-pixel grid** (script `…/scratchpad/rework/crop.ps1`):
  - `…/scratchpad/rework/f000_units.png`: the census;
  - `units_a.png` (f0–f34), `units_b.png` (f35–f53), `units_c.png` (f54–f88), `units_d.png` (f90–f109);
  - `infantry.png`, `pylon.png` (top cluster f50–f109), `empR.png` (right emplacement f46–f70).
- **Ground positions:** `…/scratchpad/rework/cam.mjs` inverts the reconstructed camera (pitch 56°, FOV 27°,
  340 u). It reproduces SPEC §0.4's aim offsets within 3 u.
- **Fall time with today's physics:** `…/scratchpad/rework/fall.mjs` (`flyToGround` from 37.5 u).
- **Limits:**
  - Unit contact points are estimated by eye (±5 u).
  - The deaths of #2, #10 and #11 cannot be attributed to a strike.
  - S3's and S5's bomb flights are hidden.
  - F4's exit is not tracked.
  - The time of each ring's appearance is before the GIF starts.
  - The GIF's frame times carry ±40 ms from resampling.
