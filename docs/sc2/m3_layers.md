# SC2 Han & Horner strike: what the model files contain

**Sources**
- Models: `assets/models/MiraHorner_NapalmBomb_Coop_{Explosion,Impact,Fire}.m3`, `HH_StrikeFighter.m3`,
  `HH_StrikeFighter_Bomb.m3` (and `HH_StrikeFighter_Upgrade.m3` for comparison).
- Decoded again for this document with a fixed copy of the m3 tools. Scratch data and scripts are in
  `C:\Users\nam-usth\AppData\Local\Temp\claude\492a8ce6a506ccf9\dd135e72-932c-40b0-9ad8-e77e4c400446\scratchpad\analysis\m3analyst\`:
  - `dec.js`: the decoder with two fixes (keeps every sequence's keys; decodes the `\0COL` colour-key tag)
  - `*.json`: full decode of all six models
  - `dump.js` → `Explosion.dump.txt`, `Fire.dump.txt`, `Impact.dump.txt`, `Fighter.dump.txt`, `Bomb.dump.txt`,
    `Upgrade.dump.txt`: every particle, material, layer, projector, light and bone field, with flag names and
    the keys of every sequence
  - `kin.js`: particle flight paths under the drag model below
  - `pearls_f74-77.png`: 3× crop of the engine pearls in the GIF
- Reference: `F:\HH_PrecisionStrike.gif` (frames in `tools/harness/ref/fNNN.png`), and the GIF measurements in
  `docs/sc2/gif_impact.md` and `docs/sc2/gif_aftermath.md`.
- Method followed: `F:\Code\Applications\dotd\notes\SC2_nuke_report.md`.

**Units and conventions**
- Sizes are SC2 units, with game units in [brackets]: 1 SC2 unit = 10 game units (`MODEL_SCALE` in
  `js/entities/aircraft.js`).
- m3 is Z-up, the game is Y-up. The fighter's nose points along m3 −Y (the tail block and engines are at
  y +0.4…+1.06). The game draws the nose along +z, so **game (x, y, z) = 10 × m3 (x, z, −y)**, a −90° turn about X.
  The project's OBJ has exactly these bounds (x −1.385…1.429, y −0.323…0.900, z −1.024…1.053). The three effect
  models are round in plan, so for them only "m3 z = game y" matters.
- Times are model ms from the start of the Explosion's Birth sequence. Every Explosion layer except the refraction
  torus starts at 33 ms, so **model 33 ms = the GIF frame in which the fireball first appears** (S1 = f16). For S1,
  GIF frame ≈ 16 + (t − 33) / 40.
- GIF scale: the fighter is 61–68 px wingtip to wingtip (2.81 SC2 units), so about 22 px per SC2 unit at the
  fighter's height and about 20 px per SC2 unit on the ground (`gif_impact.md`). Camera pitch is 47–55° below
  horizontal (`gif_aftermath.md`).
- Conventions from the nuke report:
  - blendMode 0 opaque, 1 alpha blend, 2 additive, 3 alpha-add (src·a + dst).
  - `ar1` is the visibility switch. It is 1 on every bone of these models, so nothing is switched off.
  - `partEmit` is a step track (interpolationType 0). A value N for one key is read as a burst of N (inferred, as
    in the nuke report).
  - Drag is read as exponential: dv/dt = (0, 0, zAcc) − drag·v (inferred).
- Enums settled here:
  - **zAcceleration > 0 is up.** Rocks (−20) and sparks (−14.44) must fall; smoke (+3, +2.1) and flames (+2) rise.
  - **Emission area type** (m3addon, recalled): 0 point, 1 plane, 2 sphere, 4 cylinder, 6 spline. Type 6 is
    confirmed: P5 carries 16 spline points.
  - **Cylinders are centred on their bone.** EarlyExplosion sits at z 1.782 with a cylinder 3.546 tall, so it
    starts at z 0.009, on the ground. The other column bones put their cylinders' bottoms at z 0.43–0.46.
  - **Emission type** (m3addon, recalled): 0 directed (+Z of the bone, inside ±spread), 1 radial.
  - **Bone scale applies to the emitter shape.** P5's 16 spline points, placed with the bone's position *and* its
    0.747 scale, form a closed loop centred on the impact (centre (−0.01, −0.05)). Without the scale the loop's
    centre would sit at x 0.55. Whether bone scale also multiplies particle size and speed is not known.
  - **colorChannelSetting:** 0 RGB, 1 RGBA, 2 alpha only, 4 green only (`structures.xml`).
  - **Size and rotation vectors are (start, mid, end).** The mid value applies at `sizeAnimationMiddle`; a mid
    of 0.996 means a straight ramp from start to mid over the whole life, and the end value is unused. Each
    particle takes a random value between set 1 and set 2 when `randomize…2` is 1.
- **Particle size is the full width of the quad.** Three GIF checks agree with this reading and disagree with a
  radius reading by about 2× (section 8).
- **Velocity-stretched particles (particleType 1): length = lengthWidthRatio × width.** The GIF's light shafts
  agree with this (section 8).

**Corrections**

To the brief:
1. **The fireball is a vertical column, not a ball stretched along the flight line.** Four emitters fill
   cylinders 1.8–3.5 tall [18–35] that stand on the ground (section 4.4). The GIF agrees: each column stays within
   ±15° of screen-vertical whatever the fighter's heading (S1 heading −10°, S2 +30°, `gif_aftermath.md` section 1).
   The model holds nothing that orients it along the bomb's path.
2. **The Impact model is not the ground impact.** The bomb's impact and the big explosion are one model,
   Explosion. Impact is a looping per-unit burn on a camera-facing bone (section 6).
3. **No model here makes the blue-white sparkles** where fighters arrive and leave. The only blue in the five
   models is the steel-blue tint of the explosion's ground ring (P2).
4. **The bomb carries no effect:** no particles, ribbon or light.

To the decode in `scratchpad\m3\*.summary.txt`:
5. `m3decode.js` keeps only the last sequence's keys for each property. For Fire and Impact that is Death, so the
   summaries show the flames "stopping at 33 ms" (Fire.summary line 627: `0ms=200 33ms=0`). The Stand keys are in
   section 5.2.
6. Fire's animated colour keys sit under the tag `\0COL`, which the decoder does not know; they were not decoded.
7. The particle lines say "bone #undefined" because the summariser reads `ps.bone`; the field is `boneIndex`.
8. The summaries do not list `billboardBehaviors`; Impact has one (section 6).

To the earlier version of this file:
9. Impact's −5.94 flame offset is not a leftover. It hangs under a bone with a billboard behaviour (section 6).
10. The blast mark does not fade in over 0.8 s. alphaOverTime is 1 / 1 / 0, so alpha is 1 through the 0.8 s
    attack (inferred). The GIF shows its dark spokes from the first frame (`gif_impact.md`, row 0 ms).
11. Engine emitters sit at m3 y 1.025 (pearls) and 1.060 (glows), not 0.991 / 1.024: the parent bone's 1.06
    y-scale applies (checked against the inverse rest matrices).
12. The engine glow's speed is fixed at 0.01; `randomizeWithEmissionSpeed2` is off, so 0.12 is never used.
13. Spawn counts: P3 ≈ 36 and P8 ≈ 16 (integrated from the rate keys), not 37 and 17.

---

## 1. What each model is, and where it plays

| Model | Sequences | Role | Contents | In the GIF |
|---|---|---|---|---|
| **Explosion** | Birth 0–2333 ms, once | **The bomb's impact and detonation.** Every layer starts at 33 ms; no ramp. | 11 particle systems (1,261 max); refraction torus (391 verts, 704 tris); blast-mark projector; orange point light | Yes: matches the white column, the ground light, rays, needles, soot and embers frame by frame (section 9) |
| **Fire** | Birth 0–1000 (once), Stand 0–1000 (loop), Death 0–1000 (once) | **Lingering napalm patch** on the ground. Ramps in over 1 s, loops with a 1 Hz pulse, goes out in 0.2 s plus particle lifetimes. How long Stand loops is actor data. | 4 particle systems (713 max); deep-red point light | **No.** No flame remains after a column dies (`gif_aftermath.md` §4). It is probably not played in this clip, or needs an upgrade (inferred). |
| **Impact** | Birth / Stand (loop) / Death, 1000 ms each | **Per-unit burn** (inferred): a steady 40/s flame and 40/s smoke on an attach point, flames pushed along a camera-facing bone | 2 particle systems; 1 billboard behaviour | Not identified. The unit "flame jet" at f54–f59 (15 × 50 px, gone by +320 ms) may be this or a unit-death effect. |
| **HH_StrikeFighter** | Stand 3534 (loop), Walk 1000 (loop), Walk End 1334 (once) | The aircraft | Lit mesh, 2,110 tris. Per engine: a flipbook "pearl" emitter (35/s in Walk and Walk End only) and a soft glow (10/s, always) | Yes: two lines of pearls per fighter, so the 2-engine base model, not `_Upgrade` (4 engines) |
| **HH_StrikeFighter_Bomb** | Stand 5000 | The bomb | Lit mesh, 622 tris, no effects | Yes: a dark 15–22 px four-finned cross |

**No model of the five has a ribbon, force, warp, camera or rigid body.**

---

## 2. Layer table, sorted by start time

Times are exact model data. "End" is when the last particle dies. GIF frames are for S1 (f16 = 33 ms).

| Start ms | End ms | GIF f (S1) | Layer | Model element (material: texture, blend, prio) | Size SC2 [game] | Motion | Colour / alpha | GIF evidence |
|---|---|---|---|---|---|---|---|---|
| 0 | 333 | f15–23 | **Refraction ring** | Torus_distortion mesh ("08 - Default": FractalDisplacement1 normal map, displacement prio 20) | outer radius 0.13 [1.3] → 0.65 [6.5] @100 → 1.70 [17] @200 → 2.55 [25.5] @333 | bone scale ×0.2 → ×4.02 by 333 (≈ 7.7 u/s [77]) | strength 0 → 4 @100 → 0 @333, linear | not measurable in a 256-colour GIF |
| 33 | 1366 | f16–49 | **Light** | point light at z 1.32 [13.2], lights opaque objects only (flags 8) | near 2.27 [22.7], far 4.00 [40] | – | (1, 0.424, 0) = #FF6C00; intensity 3 @33 → 2.61 @333 → 1.5 @700 → 0.75 @933 → 0 @1366 | ground turns (210–217, 136–162, 60–106) out to 75–90 px; full to +400, gone by +960–1000 |
| 33 | ≈27 800 (inferred) | f16 → past the end | **Blast mark** | projector, "Blast Mark Terran Small": BlastMark19 diffuse/specular/normal, BlastMark11 alpha ×4, BlastMark11_Spec height; lit, alpha blend | box 5.5 × 5.5 [55 × 55], depth ±2 [±20] | – | alpha 1 from the start, held 15 s, out over 12 s (inferred); emissive Storm_CraterSplat ×2 @33 → 0 @2000 | dark radial spokes from +0; soot core 80–100 px with 15–35 px spikes; static glowing speckles in the soot from +320 |
| 33 | 583 | f16–30 | **Ground shock ring** | P2 ("23232": Shockwave1_Burn1 whole quad, additive, two-sided, prio 1); 1 particle, particleType 5 | 1.33 → 4.5 [13 → 45]; ×0.722 if bone scale applies [9.6 → 32.5] | stays at z 0.33 | white α175 → (69,110,195) α187 at 50% → α0 | not seen: under the white column and lit ground for its whole life (inferred) |
| 33 | 2733 | f16–83 | **Main flipbook column** | P0 ("Standard_21": Storm_FB_ExplosionTest diffuse + alpha, Storm_FB_Fire_01_HQ emissive ×5; alpha blend, prio 4); 8×8, frames 0→63 over the life | 1.5–1.6 → 1.7–1.8 @50% → 2.0–2.1 [15–16 → 17–18 → 20–21] | ≈44 sprites in a cylinder r 0.52 [5.2], z 0.46–3.50 [4.6–35]; rise 1–4 u/s, drag 2 | white; α255 to 50% of life, then → 0 | the white column and its cap; later its dark-brown frames and the opaque smoke that clears by +3.2 s |
| 33 | 2200 | f16–70 | **FumeFX column** | P3 ("blend": FumeFx_Explosion01_Orange02 diffuse ×1 + emissive ×1 × emisMult 3, ExplosionA1_Orange alpha; alpha blend, prio 6, sorted); 8×8, frames 1→54 | 0.5→1.0 or 1.5→2.0 [5→10 to 15→20] | ≈36 sprites in a cylinder r 0.34 [3.4], z 0.01–3.56 [0–36]; pop out 0.60–0.88 [6–9] inside ±55° of up, 95% there by 0.25 s | white; α226 → 170 at 55% → 0 | the cauliflower lumps all up the column |
| 33 | 1133 | f16–43 | **FumeFX core** | P8 (same material and flipbook as P3) | as P3 | ≈16 sprites, r 0.1 [1], z 0.43–2.21 [4–22], straight up +0.60–0.88 | as P3 | the hot middle; dies first, so the inside of the column cools first |
| 33 | 2033 | f16–66 | **FumeFX ground ring** | P10 (same material and flipbook as P3) | 0.5→2.0 or 1.5→3.0 [5→20 to 15→30] | 40 sprites from a thin ring r 0.45–0.54, z 0.19–0.47; radial, coming to rest at r 0.8–1.42 [8–14] | as P3 | the fat base lobe, 65–85 px wide |
| 33 | 3033 | f16–91 | **Dark smoke ring** | P1 ("TerranFireMobTileq": smokeLit, alpha blend, prio 0) | 0.83–1.53 → 3.5–4.5 [8–15 → 35–45] | 40 puffs, radial 7.9–10 u/s ±30°, drag 6: stop at r 1.1–1.7 [11–17] within 0.5 s; rise to z 0.75–1.6 @1 s, 1.75–2.6 @3 s | grey 77 (texture × 0.30); α255 for 30% of life (0.6–0.9 s), then → 0 | the black spiky halo hugging the base from +160–240 ms that spreads and darkens the base |
| 33 | 833 | f16–36 | **Vertical rays** | P5 ("21 - Default": SmokeTail1 ×1.2, additive, prio 8); velocity-stretched, length/width 11 | width 0.44–0.78 → 0.17–0.27 [4–8 → 2–3]; length 4.8–8.6 → 1.9–3.0 [48–86 → 19–30] | 40 streaks from a ground loop r 0.79–1.01 [8–10]; up ±20°, 4.5–6.5 u/s, drag 1.5: heads at z 0.9–1.3 @0.25 s, 1.5–2.3 @0.5 s | white; per particle α218 → 146 or α255 → 255 at 30%, then → 0 | thin peach-white shafts up to 90 px above the column top (S1), ×1.5–1.6 luminance, gone by +280–320 |
| 33 | 2533 | f16–79 | **Sparks** | P4 ("Material #0": Glow_Orange1 ×4 × emisMult 3 = ×12, additive, prio 11); velocity-stretched, length/width 2 | 0.05–0.09 → 0.02–0.03 @50% → 0.01–0.03 [0.5–0.9 → 0.1–0.3] | 40 sparks, 15–18 u/s inside ±72° of up, drag 5.5, gravity 14.44; bounce 1, friction 0.67. Vertical: peak z 1.9–2.4 [19–24] at 0.35 s, land 1.25–1.46 s. Flat: land 0.51–0.58 s at r 2.4–3.0 [24–30] | white to 50%, then → (232,117,40); α255 to 43%, then → 0 | probably the static peach "embers" 30–80 px out from +320 ms (inferred) |
| 33 | 7033 | f16 → past the end | **Rock debris** | P6 ("Standard_24bits": RockDebris_Diffuse 2×2, random cell; opaque cutout, unshaded; Storm_FireTile4 emissive ×2 @33 → 0 @833) | 0.05–0.15 [0.5–1.5] | 25 chips, 25–35 u/s inside ±22° of up, drag 1.5, gravity 20: peak z 6.5–11.9 [65–119] at 0.67–0.86 s; land 1.7–2.35 s up to 5.7–8.4 [57–84] out; bounce 0.39 | glow hot, cool by 833 ms; α255 to 70% of a 4–7 s life | chips are 1–3 px; not identified |
| 33 | 833 | f16–36 | **Rock trails** | P9 ("Material #0asdasd": Glow_Orange1 × emisMult 3, additive, prio 11); 40% of rocks emit them | 0.1 → 0.01 [1 → 0.1] | ≈33 dots per trailing rock (87.5 → 100/s to 333 ms, 0 by 433); life 0.2–0.4 s; 0.25–0.40 [2.5–4.0] apart | white; α255 → 0 linear | not identified |
| 33 | 833 | f16–36 | **Fire tails (needles)** | P7 ("jjj2222": FireStreak7 diffuse + emissive, additive, **prio 44, drawn last**); velocity-stretched, length/width 15 | width 0.11–0.17 → 0.09–0.14 [1.1–1.7]; length 1.65–2.55 [16.5–25.5] | 40 streaks, radial ±72°, 4.7–9.5 u/s, drag 1: r 1.0–2.1 @0.25 s, 1.8–3.7 @0.5 s, 2.6–5.2 @0.8 s [×10] | white → (215,49,49) or (201,57,57) → white; α255 to 72%, then → 0 | the orange-red starburst at the base at +0, and the white needles leaving the rim from +160 ms |
| actor-defined | +1 s ramp, loop, +0.2 s out | – | **Napalm fire** (Fire, section 5) | 4 systems + light | patch r 1.67–1.76 [17–18] | flames 0.4–1.1 [4–11] tall; smoke column to z 3.2–3.6 [32–36] | orange/yellow flames; smoke (25,14,14) α0.38 → grey 82 α0; red light 3 → 2 → 3 each second | not in the GIF |
| actor-defined | loop | – | **Unit burn** (Impact, section 6) | 2 systems | flame plane 0.65 × 0.54 [6.5 × 5.4]; smoke r 0.55 [5.5] | – | – | not identified |
| whole flight | – | f0 onwards | **Engine pearls** (fighter, section 7) | jets3: Fireblast09Anim, 8×4, frames 4→22; alpha-add, emisMult 2 | 0.37–0.45 → 0.24–0.37 [3.7–4.5 → 2.4–3.7] | 35/s per engine, left in world space; life 0.2–0.25 s | white → white @50% → (244,84,84); α255 throughout | pairs of orange-cream blobs 7–9 px across, about 12 px apart |
| whole flight | – | f0 onwards | **Engine glow** (fighter) | jets: Glow_Orange3, additive, emisMult 2 | 0.42 → 0.66 @50% → 0.14 [4.2 → 6.6 → 1.4] | 10/s per engine, speed 0.01; life 0.25–0.35 s (≈3 alive) | white α100 → α255 @50% → α0 | the hot spot at each nozzle |

**Draw order** (material priority; that higher draws later is inferred): decal (splat layer 1), smoke ring 0,
shock ring 1, main flipbook 4, FumeFX 6, rays 8, sparks and trails 11, fire tails 44. The refraction has its own
pass (prio 20). P3, P8 and P10 sort their own particles back to front (`sort` flag).

**Soft particles:** every particle material except the rocks has `depthBlendFalloff` 0.2 [2]. The rocks set
`disableSoft`.

**Shading:** every particle material is unshaded. Only the blast mark is lit (normal map, specularity 20, specMult
1.5, parallax 0.12 [1.2]). The light reaches opaque objects only (flags 8): ground, decal and units, not smoke.

**Counts:** about 320 sprites in the 33 ms frame and the next 300 ms, plus about 330 trail dots. There is no flash
sprite and no screen flash. The white comes from over-bright emissive flipbooks: ×5 on P0 and ×3 on FumeFX.

---

## 3. Which layers survive at low quality (`lodCut`)

`lodCut` 0 = never cut; 1 = cut at the lowest setting (m3addon enum, recalled; inferred).

| Kept at every setting | Cut at the lowest setting |
|---|---|
| P0 main flipbook, P3 FumeFX column, P8 FumeFX core, P10 FumeFX ground ring, P9 trails (moot without P6) | P1 smoke ring, P2 shock ring, P4 sparks, P5 rays, P6 rocks, P7 fire tails, the light (lodCut 1) |

The artists' minimum explosion is the four flipbook emitters: the column. The same split works as our LOW tier.
Fire keeps only its main flames (P0) and its light; Impact keeps only its flames; the fighter keeps everything.

---

## 4. Explosion model in detail

All bones are root bones and none moves except Torus_distortion.

### 4.1 Refraction torus
- **Mesh:** a fat torus, 391 vertices, 704 triangles, skinned to one bone. At rest it is centred at z 0.66 [6.6],
  outer radius 0.634, hole radius 0.106, half-height 0.264 (vertices decoded).
- **Bone scale keys** (uniform, linear):

  | ms | 0 | 33 | 66 | 100 | 133 | 200 | 233 | 266 | 300 | 333 | 700 | 1100 | 1566 | 2100 | 2333 |
  |---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
  | scale | 0.2 | 0.307 | 0.598 | 1.026 | 1.546 | 2.677 | 3.197 | 3.625 | 3.915 | 4.022 | 3.982 | 3.855 | 3.616 | 3.255 | 3.076 |

- **At 333 ms:** outer radius 2.55 [25.5], half-height 1.06 [10.6]; it spans z −0.40 to 1.72, partly underground.
- **Material "08 - Default":** normal map FractalDisplacement1, tiling (1, 1), no strength mask. `strengthFactor`
  0 @0 → 4 @100 → 0 @333, linear. (The nuke's shock used 10.)
- **For us:** a screen-space refraction ring that peaks at 100 ms, 13 game units across, and is gone at 333 ms.

### 4.2 Light (bone SC2OmniLight001)
- lightType 1 (point) at z 1.32 [13.2]; flags 8 (opaque objects only); lodCut 1.
- Colour (1, 0.424, 0); specular colour 1, specular intensity 1.
- Attenuation near 2.268 [22.7], far 4.004 [40.0].
- Intensity keys (linear):

  | ms | 0 | 33 | 133 | 233 | 333 | 466 | 700 | 933 | 1066 | 1166 | 1266 | 1366 |
  |---|---|---|---|---|---|---|---|---|---|---|---|---|
  | intensity | 0 | 3 | 2.952 | 2.818 | 2.613 | 2.255 | 1.5 | 0.745 | 0.387 | 0.182 | 0.048 | 0 |

- Shape: full in one frame, half at 700 ms, out at 1366 ms; close to cos² over 1.33 s.
- GIF: full from −40 to +400, then a linear fall to bare ground by +960–1000; lit 75–90 px out = 3.8–4.5 u, which
  matches the 4.0 far radius.

### 4.3 Blast-mark projector (bone SC2Projector001, at the origin)
- **Projection:** projectionType 1 (orthographic), box x and y ±2.75 [±27.5], z ±2 [±20];
  attenuationPlaneDistance 1, splatLayer 1, flags 8 (unnamed bit).
- **Lifetime:**
  - `active` is a step track: 0, 1 at 33 ms, 0 at 1000 ms. It spawns one splat.
  - Splat lifetime: attack 0.8 s, hold 15 s, decay 12 s; no random ranges.
  - alphaOverTime start / mid / end = 1 / 1 / 0.
  - Read together (inferred): alpha goes start → mid over the attack (1 → 1, so full from the first frame), holds
    for 15 s, and falls mid → end (1 → 0) over 12 s. Gone about 27.8 s after impact.
- **Material** (lit, alpha blend, noShadowsCast, not soft; specularity 20, specMult 1.5, parallaxHeight 0.12). All
  layers clamp their UVs and use uvSource 0 (the box).
  - diffuse: BlastMark19_Diffuse ×1, also the specular map
  - alpha: BlastMark11_Diffuse.a × **4**. Any texel with alpha ≥ 0.25 is fully opaque, which gives a solid core
    with a hard, spiky edge.
  - normal: BlastMark19_Normal
  - height: BlastMark11_Spec.a
  - emissive: Storm_CraterSplat_Emissive, brightMult 0 @0 → 2 @33 → 0 @2000 (linear). Glowing speckles for 2 s.
- **GIF:** dark core 80–100 px (4–5 u) with spikes 15–35 px beyond; the 5.5 u box is 110 px. Luminance 0.25–0.32
  of bare ground at the core. The owner wants this layer kept low-weight (`gif_aftermath.md` §6).

### 4.4 Particle systems

Every system below is born in the 33 ms frame: `partEmit` steps to N at 33 ms and back to 0 at 66 ms. P0, P3 and P8
also have a short continuous `emissionRate` (linear between keys). No system uses noise, wind, kill spheres or
forces. None has a local-space or inherit-velocity flag, so particles stay where they are put (world space).

**P0 main flipbook column**
- Bone SC2Particles_SmokeExplosion at z 1.98, scale 1. Material Standard_21. Max 156; lodReduce 2, lodCut 0.
- Emission: burst 40 + rate 40/s @33 → 10/s @200 → 0 @233 (≈4 more). ≈44 in total.
- Shape: cylinder r 0.516 [5.2], height 3.04 [30.4] → z 0.46–3.50 [4.6–35.0]. Cutout radius 0.032 is unused
  (cutout flag off).
- Velocity: directed, spread 0 (straight up), speed 1–4, drag 2, zAcc 0. Top particle climbs 0.55 by 160 ms, 1.26
  by 500 ms, 1.73 by 1 s, 2.0 at most [5.5 / 12.6 / 17.3 / 20].
- Life 2–2.5 s.
- Size: set 1 (1.5, 1.7, 2.0), set 2 (1.6, 1.8, 2.1), mid at 50% of life; no hold.
- Rotation: set 1 (0, 0.785, 0), set 2 (2.443, 1.571, 0) rad, mid 0.996; rotationFlags 6 (relativeRotation |
  alwaysSet). Read as start angle 0–2.44 rad turning by ≤ 0.8 rad over the life, ≈0.35 rad/s (inferred).
- Colour: white throughout; alpha 255 → 255 at 50% → 0.
- Flags: multiplyByGravity (no effect with zAcc 0, inferred), fixLengthTailParts, useVertexAlpha.
- Billboard: particleType 0, a screen-facing square.
- Material (alpha blend, prio 4, unshaded, soft 0.2):
  - diffuse Storm_FB_ExplosionTest (RGB), alpha Storm_FB_ExplosionTest.a
  - emissive Storm_FB_Fire_01_HQ × **5**, fresnelType 2 (inverted), exponent 0.2. On a camera-facing quad the
    fresnel term is constant (inferred).
  - all three use the particle flipbook.
- Flipbook 8 × 8, frames 0 → 63 over the life: one frame per 31–39 ms. Each particle runs its own clock, so the
  column ages together within ±11%.

**P3 FumeFX column** (bone SC2Particles_EarlyExplosion), **P8 FumeFX core** (SC2Particles_LateExlposion) and
**P10 FumeFX ground ring** (SC2Particles_EarlyExplosion_Low) share material "blend":
- diffuse FumeFx_Explosion01_Orange02 ×1; emissive the same texture ×1 with emisMult 3; alpha ExplosionA1_Orange.a
- alpha blend, prio 6, unshaded, soft 0.2; all layers on the particle flipbook
- 8 × 8 flipbook, frames 1 → 54 over the life
- flags sort and useVertexAlpha (P10 also cutoutEmissionArea); particleType 0
- speed 7.17–10.56, drag 12: each particle moves 0.60–0.88 [6.0–8.8] and is 95% there by 0.25 s
- colour white; alpha 226 → 170 at 55% → 0 (colour mid 0.38 is moot: every key is white)
- rotation: set 1 (0, 0, 0), set 2 (6.283, 0, 0): random start angle 0–2π
- size ramps start → mid over the whole life (mid 0.996)
- lodReduce 2, lodCut 0

| | P3 column | P8 core | P10 ground ring |
|---|---|---|---|
| bone z | 1.782 [17.8] | 1.32 [13.2] | 0.33 [3.3] |
| shape | cylinder r 0.342 [3.4], h 3.546 [35.5] → z 0.01–3.56 | cylinder r 0.1 [1], h 1.788 [17.9] → z 0.43–2.21 | cylinder r 0.535, cutout r 0.446 (a thin tube) [5.35 / 4.46], h 0.28 → z 0.19–0.47 |
| emission | burst 30 + 40/s @33–166 → 0 @200; ≈36 (max 153) | burst 10 + 40/s @33 → 0 @333; ≈16 (max 58) | burst 40 (max 153) |
| direction | directed, spread 0.969 rad (55.5°) | straight up (spread 0) | radial, spread 0.969 rad |
| life | 1–2 s | 0.5–0.8 s | 1–2 s |
| size (start → mid) | 0.5 → 1 / 1.5 → 2 [5 → 10 / 15 → 20] | as P3 | 0.5 → 2 / 1.5 → 3 [5 → 20 / 15 → 30] |
| end position | 0.34–0.88 up and 0–0.72 out [3–9 / 0–7] | +0.60–0.88 above spawn | r 0.8–1.42 [8–14] |
| frame rate | 19–37 ms per frame | 9–15 ms per frame | 19–37 ms per frame |

**P1 dark smoke ring**
- Bone Star2Part_smoke_ring at (0, 0.049, 0.33), scale 0.872. Material TerranFireMobTileq (smokeLit RGB and .a,
  alpha blend, prio 0, unshaded, soft). Max 93; lodCut 1.
- Emission: burst 40.
- Shape: cylinder r 0.275 × 0.872 = 0.24 [2.4], h 0.084: a disc.
- Velocity: radial, spread 0.524 rad (30°), speed 7.9–9.99, drag 6, zAcc +3 (terminal rise 0.5 u/s [5]).
  Horizontal puffs stop at r 1.31–1.66 [13–17] (+ start radius) within 0.5 s; 30°-tilted ones at r 1.14–1.44.
  Height: horizontal puffs z 0.5 @0.5 s, 1.25 @2 s, 1.75 @3 s; tilted ones 1.1–1.3 @0.5 s, 1.9–2.1 @2 s,
  2.4–2.6 @3 s [×10]. With bone scale on speed, ×0.872 on the reach.
- Life 2–3 s.
- Size: (0.83, 3.5) → (1.53, 4.5) start → mid over the life [8–15 → 35–45].
- Rotation: set 1 (0, −1.326, 0), set 2 (5.149, 1.658, 0).
- Colour (77,77,77) → (75,75,75): the texture × 0.30, a dark grey. Alpha 255 held for 30% of life (0.6–0.9 s),
  then linear to 0.
- Billboard: particleType 0.

**P2 ground shock ring**
- Bone Star2Part_shockwave at z 0.33, scale 0.722. Material "23232" (Shockwave1_Burn1 on the whole quad, additive,
  two-sided, prio 1, soft). Max 18; lodCut 1.
- Emission: exactly 1 particle, from a sphere r 0.024 (a point).
- Velocity: speed 0.01 (the random second speed is off), drag 0.01: it stays put.
- Life 0.4–0.55 s.
- Size 1.33 → 4.5 [13.3 → 45], linear; [9.6 → 32.5] if the bone scale applies.
- Colour white → (69,110,195) over the life. Alpha 175 → 187 at 50% → 0.
- Billboard: particleType 5. `structures.xml` lists 0/2/3/4/5 as "square billboards"; a single expanding ring that
  is two-sided is almost certainly flat on the ground (inferred).

**P5 vertical rays**
- Bone Star2Part_Smoke_Tendril at (−1.65, 0.10, 0.33), scale 0.747, tilted 2.2°. Material "21 - Default"
  (SmokeTail1 ×1.2, additive, prio 8, soft). Max 56; lodCut 1.
- Emitter: spline of 16 points (emissionAreaType 6). Placed with the bone's position and scale they form a closed,
  rounded-square loop of radius 0.79–1.01 [7.9–10.1] around the impact, at z −0.05 to −0.01.
- Emission: burst 40.
- Velocity: directed up, spread 0.349 rad (20°), speed 4.5–6.5, drag 1.5, mass 0.8–1.2.
- Life 0.5–0.8 s.
- Size: width 0.44 → 0.17 (set 1) or 0.78 → 0.27 (set 2), linear over the life.
- Shape: particleType 1 (stretched along velocity), lengthWidthRatio 11: length 4.8–8.6 at birth. unknown7 = 1,
  as on the nuke's rays. Flags clampTailParts, useVertexAlpha.
- Colour white; alpha per particle α218 → 146 at 30% → 0, or α255 → 255 at 30% → 0.

**P4 sparks**
- Bone SC2Particles_SparkBounce at (0, 0.113, 0.1), scale 0.866. Material "Material #0" (Glow_Orange1 ×4, emisMult 3,
  additive, prio 11). Max 93; lodReduce 1, lodCut 1.
- Emission: burst 40 from a point.
- Velocity: directed up, spread 1.257 rad (72°), speed 15–18, drag 5.5, zAcc −14.44 (terminal fall 2.6 u/s [26]).
- Collision: collideTerrain and collideObjects, bounce 1, friction 0.67.
- Life 0.5–2.5 s.
- Size: set 1 (0.05, 0.02, 0.01), set 2 (0.09, 0.03, 0.03), mid at 50%.
- Shape: particleType 1, lengthWidthRatio 2. Flags clampTailParts, useVertexAlpha.
- Rotation: set 1 (0, −1.553, −2.251), set 2 (0, 2.059, 2.042), mid 0.1.
- Colour white until 50%, then → (232,117,40). Alpha 255 until 43%, then → 0.
- Flight (no bone scale on speed):

  | launch angle from vertical | peak z [game] | at | lands at | lands at r [game] |
  |---|---|---|---|---|
  | 0° | 1.9–2.4 [19–24] | 0.35–0.37 s | 1.25–1.46 s | 0 |
  | 36° | 1.5–1.8 [15–18] | 0.31–0.34 s | 1.05–1.22 s | 1.6–1.9 [16–19] |
  | 72° | 0.46–0.57 [5–6] | 0.18–0.21 s | 0.51–0.58 s | 2.4–3.0 [24–30] |

**P6 rock debris**
- Bone SC2Particles_Debris at z 0.035, scale 0.758. Material Standard_24bits: opaque, cutout threshold 2/255,
  unshaded, `disableSoft`; diffuse, specular and alpha from RockDebris_Diffuse (flipbook, random start cell); normal
  Storm_RockDebrisSculpt_Normal (inert: unshaded); emissive Storm_FireTile4 on the whole quad, brightMult 0 @0 → 2
  @33 → 0 @833. Max 41; lodCut 1.
- Emission: burst 25 from a sphere r 0.217 × 0.758 = 0.16.
- Velocity: directed up, spread 0.384 rad (22°), speed 25–35, drag 1.5, zAcc −20 (terminal fall 13.3 u/s [133]),
  mass 0.8–1.1.
- Collision: collideTerrain, bounce 0.39, friction 0.56.
- Life 4–7 s. Size 0.05 (set 1) or 0.15 (set 2), constant. Rotation start 0–2π; rotationFlags 38.
- Alpha 255 until 70%, then → 0. Flipbook 2 × 2, frame 0 with a random start cell (one rock shape each).
- Flight: straight up at 25 / 30 / 35 u/s peaks at 7.3 / 9.6 / 11.9 [73 / 96 / 119] at 0.70 / 0.78 / 0.86 s and
  lands at 1.79 / 2.07 / 2.35 s. At 22° they land 5.7 / 7.1 / 8.4 [57 / 71 / 84] out.
- Trails: particle system 9, chance 0.4, rate 87.5 @0 → 100 @333 → 0 @433 (linear).

**P9 rock trail dots**
- Bone SC2Particles_RockTrail at (0.66, 0, 0). Material "Material #0asdasd" (Glow_Orange1 ×1, emisMult 3, additive,
  prio 11). Max 384; lodCut 0.
- Emission: spawned by P6 (≈33 dots per trailing rock, ≈10 rocks, ≈330 dots). It also has its own static rate of
  25/s; whether that emits at the bone (≈58 dots at one point 6.6 game units from the centre) is unknown.
- Velocity 0 (random second speed off), drag 0, flag multiplyByGravity.
- Life 0.2–0.4 s. Size 0.1 → 0.01. Colour white; alpha 255 → 0, linear.

**P7 fire tails**
- Bone Star2Part_fire_tails at (0, −0.023, 0.33), scale 0.606. Material "jjj2222" (FireStreak7 as diffuse ×1 and
  emissive ×1, additive, prio 44). Max 56; lodCut 1.
- Emission: burst 40 from a sphere r 0.129 with cutout 0.05 (cutout flag on), ×0.606 = r 0.03–0.08.
- Velocity: radial, spread 1.257 (72°), speed 4.69–9.52, drag 1, mass 0.7–1. No collision flag, so bounce 0.66 is
  unused; streaks that go down pass under the ground and are hidden by depth (inferred).
- Life 0.5–0.8 s.
- Size: width 0.11 → 0.09 (set 1) or 0.17 → 0.14 (set 2).
- Shape: particleType 1, lengthWidthRatio 15; flags cutoutEmissionArea, fixLengthTailParts, useVertexAlpha.
- Colour (rand2 = 1, so each particle takes set 1, set 2 or a blend; which is unknown):

  | | start | end |
  |---|---|---|
  | set 1 | white | (215,49,49) |
  | set 2 | (201,57,57) | white |

  Alpha 255 until 72%, then → 0.

---

## 5. Fire model (lingering napalm patch)

### 5.1 Layout on the ground
- **Every emitter is a flat disc** (cylinder 0.1 high) on a root bone at z 0.066–0.33 [0.7–3.3] above the origin,
  which sits on the ground. Bone scales 1.373 (1.439 for the core); the radii below include them.
- So a looping Stand is a round patch ≈3.5 [35] across centred on the model origin, flames rising from z ≈ 0.07 and
  smoke from z 0.33. The bounding box is ±2.11 [±21] across, z −1.45 to 2.77.

| System | Material (blend, prio) | Disc radius | Rate in Stand | Life | Velocity | Size | Colour / alpha |
|---|---|---|---|---|---|---|---|
| P0 main flames, bone Star2Part02_flames (0, −0.076, 0.066) | "main flame": Storm_Fire_FireEmbers_Red diffuse + emissive (emisMult 3), Flame4.a ×2 alpha (uvSource 6, flipbook flag off: the whole sheet over the quad), EnergyTileWhite.g alpha2 (whole quad, layer bit 0x2000); alpha blend, prio 3 | 1.216 × 1.373 = 1.67 [16.7] | 200/s (≈80 alive, max 116) | 0.3–0.5 s | up 1–2, spread 5° × 25°, zAcc +2, drag 1 → tops at z 0.4–1.07 [4–11] | 0.8–1.0 → 0.6–0.8 [8–10 → 6–8]; velocity-stretched, length/width 1; 2×2 cells, random | set 1 (255,174,0) α0 → (255,144,0) α150 @50% → α0; set 2 (255,210,114) α0 → (255,102,0) α255 @50% → α0. Set 1's mid alpha is animated 150 → 151 @166 → 195 @1000 in each Stand loop. |
| P1 white-hot core, bone Star2Part_flames_core (−0.042, −0.07, 0.103), turned 180° about Z | "main flame - core": Flame3Blue_R1_red2 diffuse ×2, Flame3Blue_R1_Orange emissive ×3 (midtone −0.1, emisMult 3), Flame4.a alpha, EnergyTileWhite.g alpha2; **alpha-add**, prio 10 | 0.514 × 1.439 = 0.74 [7.4] | 172.5 → 131.2/s over each loop (Birth 400 → 388); max 47 caps it | 0.2–0.3 s | up 0.82–1, spread 9°, drag 1 → tops at z 0.32–0.36 | 0.2–0.25 → 0.25–0.3 [2–3]; length/width 2 | white α0 → (255,234,0) α255 at 70% → α0; alpha hold 0.25 |
| P2 smoke, bone Star2Partsmoke05 (−0.042, −0.085, 0.33), tilts 1.6° → 6.8° over each loop | "smoke": smokeLit; alpha blend, prio 0; sorted | 1.284 × 1.373 = 1.76 [17.6] | ≈195/s (≈390 alive, max 518) | 1.5–2.5 s | up 2–2.25, spread 39°, zAcc +2.1, drag 2 → z 1.0–1.2 @0.5 s, 2.1–2.5 @1.5 s, 3.2–3.6 @2.5 s [×10] | 0.4–0.77 → 1.24–1.65 [4–8 → 12–17] | (25,14,14) α96 → (82,82,82) α0, linear: near-black red at 38% alpha, greying as it fades |
| P3 yellow flames, bone Star2Part02_flames_yellow (0, −0.076, 0.124) | "main flame - yellow": Storm_Fire05_Red diffuse ×3, Flame4.a alpha (brightMult 2 → 1 @166 → 1.17 @1000 in each loop), FireTile2.a alpha2 (UV offset (0, −1.5) in Death); alpha blend, prio 5 | 0.891 × 1.373 = 1.22 [12.2] | 40/s | 0.3–0.4 s | up 1–2, zAcc +2, drag 1 → tops at z 0.46–0.92 | 0.6–0.8 → 0.4–0.5 [6–8 → 4–5]; length/width 1 | white → (255,186,0) → α0, alpha mid at 80%. Mid alpha animated in each loop: 255 @0 → 0 @166 → 44 @1000. |

**Light** (bone Star2Omni01x): point light at z 0.935 [9.35], bone scale 1.141, flags 8, colour (0.984, 0.118, 0)
(deep red-orange), near 1.3 [13], far 3.5 [35], lodCut 0.

**What a looping Stand looks like** (data, read together):
- A carpet of orange flame tongues 4–11 [game] tall over a disc 33 [game] across, a white-yellow core 15 [game]
  across, and dark smoke climbing to ≈35 [game] in 2.5 s.
- **A 1 Hz breath.** At the start of each loop the yellow flames flash to full and fade within 166 ms, the core's
  rate jumps from 131 to 172/s, and the light is at its peak; the light dips to 2.0 at 466 ms and is back to 3 by
  1000 ms. Whether a live particle's colour follows the animated mid colour or keeps the value from its birth is
  not known.
- **Fit to the game's napalm:** the game's napalm radius is 25 [game] against SC2's 16.7–17.6; scale the patch by
  ≈×1.4 and the rates by ≈×2 (area) to fill it.

### 5.2 Keys per sequence (Fire)

| Property | Birth (0–1000, once) | Stand (0–1000, loop) | Death (0–1000, once) |
|---|---|---|---|
| P0 rate | 0 → 200 linear | 200 | 200 → 0 by 33 ms |
| P1 rate | 400 → 388 | 172.5 → 131.2 | 100 → 0 by 33 |
| P2 rate | 0 → 200 | 195 → 194 | 193 → 0 by 33 |
| P3 rate | 0 → 40 by 66 ms | 40 | 40 → 0 by 33 |
| P0 set-1 mid alpha | 150 | 150 → 151 @166 → 195 @1000 | 150 |
| P3 set-1 mid alpha | 255 | 255 → 0 @166 → 44 @1000 | 255 |
| Flame4 brightMult (P3) | 2 | 2 → 1 @166 → 1.17 @1000 | 2 |
| smoke bone tilt (angle) | 4.2° (rest) | 1.6° → 6.2° @733 → 6.8° @1000 | 0° |
| light intensity | 0, 0.04 @66, 0.31 @200, 1.2 @433, 2.09 @633, 2.78 @833, 3 @1000 | 3, 2.6 @200, 2.2 @333, 2.0 @466, 2.16 @600, 2.5 @733, 2.84 @866, 3 @1000 | 3, 2.22 @66, 0.78 @133, 0 @200 |

After Death the fire is gone when the last particles die: flames within 0.5 s, smoke within 2.5 s.

---

## 6. Impact model (per-unit burn, inferred)

- **Bones:**
  - Dummy001 at the origin, scale 1, carrying a **billboard behaviour**: billboardType 6 (the `structures.xml`
    default), cameraLookAt 1. Read as "turn this bone to face the camera" (inferred; `structures.xml` names no
    types).
  - Star2Part02_flames_yellow is Dummy001's child at **(0, −5.94, 0)** [59.4 away], scale 1.373 (the inverse rest
    matrix confirms it).
  - Star2Partsmoke05 at the origin, scale 1.373, no billboard.
- **So the flames sit 5.94 [59.4] away from the attach point along an axis that turns with the camera.** The likely
  purpose is to push the flames toward the camera so they draw in front of the unit they burn on (inferred; which
  local axis the billboard points at the camera is not in the data). The smoke stays at the attach point.
- **Emission:** both systems 0 → 40/s by 66 ms in Birth, 40/s in Stand, 40 → 0 by 66 ms (flames) or 33 ms (smoke)
  in Death. No burst, no light, no decal.
- **P0 flames:** material "main flame - yellow" (as Fire P3, without the animated keys); plane 0.472 × 0.392 ×
  1.373 = 0.65 × 0.54 [6.5 × 5.4]; up 1–2, zAcc +2, drag 1 → rise 0.34–0.80 in a 0.3–0.4 s life; size 0.6–0.8 →
  0.4–0.5; velocity-stretched, length/width 0.5; 2×2 cells, random; white → (255,186,0) → α0, alpha mid 0.8;
  max 32; lodCut 0.
- **P1 smoke:** material "smoke" (smokeLit, alpha blend, prio 0, sorted); sphere r 0.4 × 1.373 = 0.55 [5.5]; radial
  0–1 u/s ±39°, drag 2, no zAcc (drifts ≤ 0.5 [5], does not rise); life 1.5–2.5 s; size 0.4–0.77 → 1.24–1.65;
  (25,14,14) α96 → (82,82,82) α0; max 518; lodCut 1.

---

## 7. Strike fighter and bomb

**Mesh**
- 3,393 vertices, 2,110 triangles, opaque and lit. Material Standard_7asd:
  - diffuse hornerhan_strikefighter_diff with team colour in its alpha (channel setting 1)
  - decal Decal_Terran01_01 on UV set 2, ×0.8
  - specular hornerhan_strikefighter_spec ×1.5, specularity 20; normal map
  - **emissive hornerhan_strikefighter_emis ×1 × emisMult 2**
  - Reflection_Silver (uvSource 2, reflection) with fresnel type 1, exponent 4, min 0.2, max 2.0, masked by the
    specular map's green channel
- The diff/emis/norm/spec textures exist in `assets/textures/` as DDS and PNG; Decal_Terran01_01 and
  Reflection_Silver do not.
- Size: length 2.08 [20.8] (nose at y −1.05, tail at +1.02), span 2.81 [28.1], height 1.22 [12.2].

**Engines.** Bones are children of Object1146 (the tail and engine block, y-scale 1.06). Rest positions from the
inverse rest matrices:

| Emitter | Bones | m3 (x, y, z) | Game (x, y, z) |
|---|---|---|---|
| jets3 pearls | Star2Part03jet008 / jet009 | (∓0.160 / +0.163, 1.025, 0.265) | (±1.6, 2.65, −10.25) |
| jets glow | Star2Part_ENG_GLOWL004 / 005 | (∓0.157 / +0.165, 1.060, 0.262) | (±1.6, 2.6, −10.6) |

- The game's `NOZZLES` are [±2, 3, −11], close to these.
- The bones' rotation (0, 0.708, 0.706, 0) turns local +Z (the emit direction) to model +Y: aft. Bone scale
  (1.155, 1.155, 1.09).

| System | Material | Rate | Life | Velocity | Size | Colour | Flipbook |
|---|---|---|---|---|---|---|---|
| P0/P1 jets3 | Fireblast09Anim as emissive and alpha; **alpha-add**, emisMult 2, soft 0.2; no vertex alpha | **35/s, Walk and Walk End only** (0 in Stand); max 24 | 0.2–0.25 s | 0.11–0.22 aft, drag 0.5 (moves 0.03–0.05 in its life); plane 0.06 × 0.06 | 0.37–0.45 → 0.24–0.37 [3.7–4.5 → 2.4–3.7] | white → white @50% → (244,84,84); α255 throughout | 8 × 4, frames 4 → 22 over the life (≈80 fps) |
| P2/P3 jets glow | Glow_Orange3 emissive, additive, emisMult 2 | 10/s in every sequence; max 19 | 0.25–0.35 s | 0.01 | 0.42 → 0.66 @50% → 0.14 [4.2 → 6.6 → 1.4] | white α100 → α255 @50% → α0 | – |

- **Why they look like pearls:** the particles are left in world space (no local-space or inheritParentVel flag), so
  each puff stays where it was born while the fighter flies on. Pearl spacing = fighter speed / 35; 7–9 pearls per
  engine are alive (35/s × 0.2–0.25 s).
- **GIF check** (`pearls_f74-77.png`): two parallel lines of orange-cream blobs per fighter, each blob 7–9 px across
  (0.35–0.45 u, matching the 0.37–0.45 birth size), about 12 px apart. The fighter moves 14–19 px per frame
  (350–480 px/s) in f75–f77, and speed / 35 = 10–14 px. Six to seven pearls per line.
- **Upgrade model:** HH_StrikeFighter_Upgrade adds jet006/007 and GLOWL002/003 at x ±0.36–0.40 with the same
  emitters: 4 engines. The GIF shows 2 lines, so the base model is playing.

**Animations**
- Stand (3.5 s) and Walk (1 s) bob the root by 0.01–0.02 [0.1–0.2].
- Walk End (1.33 s, once) pitches the tail and engine block (Object1146) by 27° over 0.23 s and swings a small
  spine panel (Object02xx) by 50°, then both return to rest.
- The pearls only emit in Walk / Walk End, and the GIF shows them throughout, so the actor plays Walk during the run
  (Walk End is possible too; not visible).

**Attachment points**
- Ref_Hardpoint (bomb rack) at m3 (−0.001, 0.271, −0.300) = game (0, −3.0, −2.7): 3.0 below and 2.7 **aft** of the
  origin. The game's `PYLON` is [0, −2.2, 1.5] (1.5 forward).
- 17 Ref_Weapon points on the wings; Ref_Target 0–3 (on Vol_Target bones); Ref_Center at z 0.048; Ref_Overhead at
  z 0.832; Ref_Head at (0, 2.32, 0.27), 1.3 behind the tail.

**Bomb**
- 797 vertices, 622 triangles, lit, one skinned bone "Boom" (rest scale 0.318, turned 90° about X).
- Material "16 - Default": BattleStation_Missiles_Diff / _Spec (specularity 80, ×1.4) / _Nrm; emissive
  Missiles_Emiss ×1.5 × emisMult 2 = ×3; Reflection_Silver masked by Missiles_Spec.a. None of these textures is on
  disk; `assets/textures/HH_StrikeFighter_Bomb.png` is black.
- Bounds x ±0.17, z ±0.17, y −0.30…0.23: 0.53 long [5.3], 0.34 across the fins [3.4].
- Ref_Hardpoint at z 0.201 above the bomb's origin. The hung bomb's origin is 0.50 [5.0] below and 0.28 [2.8] aft
  of the fighter's origin.
- **No particles, ribbons or light.**

---

## 8. Calibration against the GIF

At ≈20 px per SC2 unit on the ground (22 px at the fighter's height):

| Quantity | Model, size = full width | Model, size = radius | GIF |
|---|---|---|---|
| Engine pearl at birth | 0.37–0.45 u = 8–10 px | 16–20 px | 7–9 px |
| Cap (top lobe) width | P0 sprites 1.5–2.1 u near the axis = 30–45 px | 60–90 px | 35–45 px |
| Base lobe width at +160 ms | P10 at r 0.8–1.4 with sprites 0.66–1.66 wide → ≈3.4 u (up to 4.4) = 68–88 px | 4.5–6 u = 90–120 px | 65–85 px |
| Ray length | 11 × width 0.44–0.78 = 4.8–8.6 u; × cos(pitch) 0.57–0.68 = 55–117 px | – | S1 streaks reach 90 px above the column top; S3 shaft 140 px tall |
| Light reach | far 4.0 u = 80 px | – | 75–90 px |
| Column top | fastest P0 sprites: 4.8 u @160 ms, 5.6 @500, 6.0 @900 | +0.8–1.0 u | 2.7–3.3 fighter lengths = 5.6–6.9 u at 47° pitch (7–8.7 u at 55°); rises 10–15 px over 0.8 s |
| Landed sparks | flat sparks at r 2.4–3.0 u = 48–60 px from 0.5 s | – | static dots 30–80 px out from +320 ms |
| Soot | box ±2.75 u = 110 px | – | core 80–100 px + 15–35 px spikes |

Conclusions:
- **Particle size is the full width of the quad.** The radius reading is about 2× too big on all three widths.
- **Velocity-stretched length = lengthWidthRatio × width** fits the shafts.
- **The actor plays the model at about scale 1** (within ≈20%). The column height fits at 47° pitch; at 55° the GIF
  column would be 20–40% taller than the model's.

---

## 9. GIF observations mapped to model layers

| GIF observation (`gif_impact.md`, `gif_aftermath.md`) | Model layer | Status |
|---|---|---|
| Fireball appears complete in one frame, 75–98% of peak height | every layer born at 33 ms; FumeFX 95% placed by 0.25 s | data |
| White core 0–0.32 s, clipped (243,237,235) | P0 emissive ×5 + FumeFX emissive ×3 on early flipbook frames | data + texture inferred |
| Cream → peach → orange → red-brown → dark brown by 1.6 s | flipbook frames (P0 one per ≈35 ms; FumeFX one per 19–37 ms) | colours are in the missing textures |
| Base dims 0.3–0.4 s ahead of the cap | P8 (0.5–0.8 s) and P10 (1–2 s) run their 54 frames faster than P0 (64 frames over 2–2.5 s); P1 dark grey surrounds the base | inferred |
| Column darkens to opaque smoke (55,50,47) at +1.5–1.8 s, clears over ≈1.3 s | P0's late frames, alpha falling from 50% of life (1.0–1.25 s) to 0 at 2–2.5 s; P1 to 3 s | inferred |
| Lumps 5–8 px boil in place, no translation | 8 × 8 flipbooks; P3/P10 stop moving by 0.25 s | data |
| Rise 10–15 px over 0.8 s | P0 up 1–4 u/s, drag 2 | data |
| Orange ground light, full to +400, gone by ≈+1000 | light 3 → 0 over 33–1366 | data |
| Thin vertical shafts, gone by +280–320 | P5 rays | data |
| Orange-red starburst at the base at +0; white needles leaving the rim from +160 | P7 fire tails (prio 44) | inferred |
| Dark radial spokes from +0, becoming the spiky soot edge | blast mark (alpha ×4, full from the first frame) | inferred |
| Black spiky halo hugging the base from +160–240, spreading | P1 dark smoke ring + the decal revealed as the light fades | inferred |
| Static glowing speckles in the soot from +320 | decal emissive ×2 → 0 by 2 s; landed P4 sparks | inferred |
| A few dots lasting to the end of the GIF | landed P4 sparks (≤ 2.5 s) or rock chips lying 4–7 s (P6) | inferred |
| Two lines of pearls per fighter | jets3 on 2 engines | data |
| Blue-white sparkles at fighter arrival / departure | **none of these models** | – |
| Unit flame jet f54–f59 | maybe Impact P0, maybe a unit-death effect | unresolved |
| Lingering ground fire | none in the GIF; Fire model not seen | – |

---

## 10. Textures: what they are and how to make them

None of the effect .dds files is on this machine. Everything below is inferred from the name, from how the layer
uses the texture (channel, blend, flipbook) and from the GIF. `Storm_` files come from Heroes of the Storm. `fbm` is
4–5 octaves of value or simplex noise. Cell sizes assume a 2048² atlas for 8 × 8 and 512² for 2 × 2.

### 10.1 The column flipbooks (the most important for the look)

One shared density generator, rendered once into atlases by a one-off WebGL pass (256² per cell):
- **Density** at cell coordinate p (−1…1) and frame k: d = max over 10–16 soft balls (centres jittered in a
  cluster, radius 0.18 → 0.42 of the cell with an ease-out in k/63) + 0.35·fbm(5p + 0.03k·flow), with p.y scaled by
  1.2 so the sprite is slightly tall. Use ridged fbm (1 − abs(n)) for the lobes. Evolve the noise slowly with k so the
  lumps boil in place.
- **Alpha** = smoothstep(0.45, 0.6, d), × (1 − smoothstep(0.75, 1, k/63)) for the late frames.
- **Rim darkening** = 0.45 + 0.55·smoothstep(0.45, 0.7, d); stronger (×0.3 at the edge) on the FumeFX set.
- **Colour per frame from the GIF.** Frame k of P0 shows ≈ 33 + 35·k ms after impact (life 2.25 s). Target the
  *displayed* colour, then split it: diffuse = target clamped to 1; emissive = what is left over, / 5 (P0) or / 3
  (FumeFX). In our renderer one HDR colour per frame is enough.

  | P0 frames | ms | Displayed colour (GIF) |
  |---|---|---|
  | 0–8 | 0–320 | white, clipped (243,237,235); HDR ≥ 1.5 |
  | 9–16 | 320–600 | cream (231,219,185) → pale gold (225,210,170) |
  | 17–26 | 640–940 | peach-orange (220,170,120); 3–6 px dark crust (70,50,37) on the top rim |
  | 27–37 | 960–1330 | saturated orange (213,140,93) |
  | 38–41 | 1360–1470 | red-orange (196,103,76) → red-brown (150,95,72) |
  | 42–48 | 1500–1720 | dark brown (80,62,54) |
  | 49–63 | 1750–2250 | smoke (55,50,47), alpha falling |

- **FumeFX frames 1–54** follow the same sequence over normalised age, compressed: white to 0.15 of life, cream to
  0.3, orange 0.45–0.6, red-brown 0.7, dark 0.8, then transparent. Hotter cores than rims:
  T = (1 − age)^1.5·mix(0.4, 1, smoothstep(0.5, 0.9, d)).

| Texture | Used by (channel) | Likely look | How to make it |
|---|---|---|---|
| **Storm_FB_ExplosionTest** | Explosion P0 diffuse RGB and alpha; 8×8, frames 0–63 | Fireball flipbook: small white burst → lumpy ball → orange with dark rims → brown-grey → thin smoke | The generator above, P0 ramp |
| **Storm_FB_Fire_01_HQ** | Explosion P0 emissive ×5, same grid | The glowing fire inside the fireball, bright early, gone by about frame 40 | Second output of the same pass: E = ramp(T)·smoothstep(0.55, 0.85, d)·(1 − k/63)² |
| **FumeFx_Explosion01_Orange02** | Explosion P3/P8/P10 diffuse and emissive (×3); 8×8, frames 1–54 | A FumeFX fluid render: tighter, lumpier lobes, orange throughout, black-brown rims | The generator with 14–18 smaller balls, ridged fbm, FumeFX ramp, strong rim darkening |
| **ExplosionA1_Orange** (.a) | Alpha of P3/P8/P10 | The silhouette of an 8×8 explosion flipbook | The same pass's alpha output |
| **smokeLit** | Explosion P1, Fire P2, Impact P1 (RGB and alpha); one image | A grey smoke puff lit from above, round with ragged edges | Canvas 256²: h = fbm(3p)·(1 − r²); alpha = smoothstep(0.15, 0.55, h); normal from ∇h; grey = 0.55 + 0.45·max(0, n·L), L from the upper left. The particle colour (77, or 25 → 82) tints it. |
| **Shockwave1_Burn1** | Explosion P2 (RGB, additive, whole quad) | A ring of burning fire: thin bright rim, soft inner glow, ragged | Canvas 512², r in 0–1: a = exp(−((r − 0.88)/0.05)²) + 0.4·smoothstep(0.45, 0.85, r)·(1 − smoothstep(0.88, 0.95, r)), × (0.6 + 0.4·fbm(8θ, 4r)); RGB (255,235,200)·a. The particle colour turns it blue-white. |
| **Glow_Orange1**, **Glow_Orange3** | Explosion P4 sparks (×4), P9 trails; fighter glow | Soft radial glow: white-yellow centre, orange edge | Canvas 64²: a = exp(−6r²); RGB = mix((255,120,30), (255,240,200), exp(−20r²)) |
| **SmokeTail1** | Explosion P5 rays (RGB, additive ×1.2) | A thin streak, bright head, soft wispy tail | Canvas 64 × 256, u across, v along: a = exp(−(u/0.22)²)·smoothstep(0, 0.12, v)·(1 − v)^1.5·(0.8 + 0.2·fbm(2u, 6v)); RGB white. Peach comes from additive over orange-lit ground. |
| **FireStreak7** | Explosion P7 fire tails (diffuse and emissive, additive) | A tapered fire streak: white core, orange edges | Canvas 64 × 256: half-width w(v) = 0.35·(1 − v)^0.7; a = smoothstep(w, 0.3w, abs(u)); colour mix((255,110,30), white, smoothstep(0.5w, 0, abs(u))); flicker with fbm along v |
| **RockDebris_Diffuse** | Explosion P6 (RGB, alpha cutout, specular); 2×2 | Four rock chips | Canvas 128²: per cell an irregular 6–9-gon at radius 0.6–0.9; fill (120,95,75)·(0.8 + 0.4·fbm) (light enough to read as the GIF's peach dots on soot; inferred); alpha 1 inside |
| **Storm_RockDebrisSculpt_Normal** | Explosion P6 normal | Rock bumps | Skip: the material is unshaded |
| **Storm_FireTile4** | Explosion P6 emissive (whole quad, ×2 → 0 by 833 ms) | Tiling fire / lava noise | Canvas 128², tileable fbm, ramp black → (255,90,20) → (255,200,80) |
| **BlastMark19_Diffuse** (+ specular), **BlastMark11_Diffuse** (.a ×4), **BlastMark11_Spec** (.a height), **BlastMark19_Normal** | Explosion projector | A star-shaped scorch: near-black core and many radial spikes of uneven length | Canvas 512², polar (r, θ), r = 1 at the box edge. Spikes: 24–36 at random θi, half-width 0.02–0.06 rad, length Li 0.55–1.0. Edge R(θ) = 0.42 + 0.55·maxᵢ Li·exp(−((θ − θi)/wi)²) + 0.05·fbm(6θ). Mask m = smoothstep(R, 0.7R, r). Alpha = m·(0.6 + 0.4·fbm(4p)) (×4 in the shader gives a solid core and frayed edge). Diffuse (16,13,11) → (48,38,30) by fbm. Height = 1 − m·(1 − r); normal from its gradient. |
| **Storm_CraterSplat_Emissive** | Explosion projector emissive (×2 → 0 by 2 s) | Glowing cracks and speckles in the crater | Same canvas: E = (255,110,20)·smoothstep(0.4, 0, r)·smoothstep(0.65, 0.8, ridged fbm(6p)), plus 20–30 dots of 1–3 texels at r 0.3–0.8 |
| **FractalDisplacement1** | Explosion refraction torus | A fractal noise normal map | Tileable fbm height 256² → normals by central differences, packed in RG |
| **Storm_Fire05_Red**, **Storm_Fire_FireEmbers_Red** | Fire P0/P3, Impact P0 (RGB); 2×2 | Four flame tongues, red-orange-yellow; the Embers version has sparks around them | Atlas 512², cells 256², teardrop flame: q = (x / (0.45·(1.1 − y)), y); a = smoothstep(1, 0.6, length(q) + 0.3·fbm(3x, 2y − seed)); colour by height: white-yellow base, orange middle, red tip. Embers: 10–20 small dots. |
| **Flame4** (.a) | Fire and Impact flame alpha (on the flipbook in P3/Impact; whole sheet in P0/P1) | Flame silhouettes | The teardrop alpha above, 2×2 |
| **FireTile2** (.a), **EnergyTileWhite** (.g) | Second alpha masks, whole-quad UV (layer bit 0x2000) | Tiling noise that breaks up flame edges | FireTile2: tileable fbm stretched 1 × 3 vertically. EnergyTileWhite: tileable cellular-edge noise in G. |
| **Flame3Blue_R1_red2** (diffuse), **Flame3Blue_R1_Orange** (emissive) | Fire P1 core; 2×2 | A small, very bright flame core | The teardrop at 60% width, white → yellow (255,234,0) |
| **Fireblast09Anim** | Fighter jets3 (emissive and alpha); 8×4, frames 4–22 | A small fire-blast sequence: a puff that swells and cools; frames 4–22 are its hot middle | Atlas 1024 × 512, 128² cells: frame k radius 0.25 + 0.45·k/31, density ball + 0.3·fbm; colour (255,250,220) at k 4 → (255,120,40) at k 22; alpha fades after k 18 |
| **Reflection_Silver** | Fighter and bomb reflection (uvSource 2) | A grey-silver environment map | A vertical gradient: sky (200,205,215) above, ground (70,65,60) below; or the scene's sky term |
| **Decal_Terran01_01** | Fighter decal on UV2, ×0.8 | Terran insignia | Skip, or a small emblem |
| BattleStation_Missiles_Diff / _Spec / _Nrm, Missiles_Emiss, Missiles_Spec | Bomb mesh | Gunmetal missile skin with small glowing details | Plain gunmetal (60,62,66), spec 0.6; a thin emissive band if wanted |

---

## 11. Open questions (inferred or unknown)

1. **Enums from memory:** emission type and area type numbers, particleType 5 = flat on the ground, billboardType 6
   = camera-facing, lodCut 1 = cut at the lowest setting.
2. **Bone scale** moves emitter geometry (proven by P5). Whether it also scales particle size and speed (P2 0.722,
   P7 0.606, Fire 1.373) is unknown.
3. **Radial emission** from a disc or ring is read as horizontal, outward from the centre, with ±spread; from a
   sphere (P7) as every direction.
4. **Unnamed fields:** rotation vectors as (start, mid, end) angles; `multiplyByGravity` on P0/P9; layer bit 0x2000
   on the second alpha masks; `unknown7` = 1 on Fire P0/P3, Impact P0 and Explosion P5; projector flag 0x8; alpha
   hold 0.25 on Fire P1.
5. **Colour set 2 with rand2 = 1:** a random pick or a random blend between sets (P7's white ↔ red tails).
6. **Animated mid colours** (Fire P0/P3): do live particles follow the emitter's current value or keep their birth
   value?
7. **Actor data (not in any m3):** which models play in the ability (Fire and Impact are not seen in the GIF); the
   actor scale (≈1 by section 8); whether the Explosion model is kept alive past 2333 ms until its 4–7 s rocks die;
   how long Fire's Stand loops; which fighter sequence plays during the run; what the Impact billboard's −5.94 axis
   points at.
8. **P9's own rate:** whether the trail system also emits 25/s at its bone (0.66, 0, 0).
9. **Blue-white sparkles** at fighter entry and exit: in another model or actor.
