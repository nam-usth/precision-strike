# Enemy army proposal: readability first

Written 2026-11-30 for the ability rework (owner direction of 2026-11-30: rework the game as SC2's Precision Strike;
replace the soldiers and buildings with an enemy army that has health bars and dies when hit). Design only: no project
file was changed. This document proposes the army that replaces `game.targets` (`js/entities/target.js`, the
garrison in `js/core/game.js`), with one guiding question: **can a player read every unit, its size class, its health
and its death at a glance, from the SC2 camera, next to a 36 u wide, 76 u tall white-and-orange fire column?**

Inputs: `survey_targets.md`, `survey_sc2ref.md`, `survey_gameplay.md`, `survey_vfx.md` (this folder), and the code
(cited as file:line). Evidence: a throwaway mock of this proposal injected into the live game through the harness's
`--eval` hook, captured in the SC2 view (section 13). Nothing of the mock is in the project.

Every number carries a tag:

| Tag | Meaning |
|---|---|
| [GIF] | measured on the reference GIF, as reported in `survey_sc2ref.md` |
| [SURVEY] | reported by one of the four surveys |
| [CODE] | read in the code (file:line) |
| [DATA] | the co-op ability's game data, `survey_sc2ref.md` section 7 |
| [MOCK] | measured on my mock captures (section 13) |
| [CHOICE] | my proposal; the spec writer may change it |

Coordinates: "camera frame" means x to screen-right and z toward the viewer at the default yaw 0, which is world x and
z (`js/core/scene.js:19-21`, `theta: 0`). u is a game unit (1 SC2 unit = 10 u).

---

## 1. The proposal in brief

1. **Four original unit types, four size classes, four footprints** [CHOICE]:

   | Type | Role | Size (u) | HP | One bomb | Footprint read from the SC2 camera |
   |---|---|---|---|---|---|
   | **Trooper** | light infantry, squads of 3 | 11 tall (antenna 11.8), 3 x 5 | 80 | dies within 25.8 u | small upright figures in a wedge |
   | **Rocket Truck** | light vehicle | 17 x 8, 10 tall | 140 | dies within 26.2 u | long six-wheeled box, tilted rack |
   | **Heavy Tank** | heavy vehicle | 29 x 15, 10 tall | 320 | **survives (45 % left); the second bomb kills** | big slab with a long barrel |
   | **Fuel Dump** | structure | 22 x 22, 15 tall (mast 20) | 360 | dies within 31.6 u (structure bonus) | square pad with four round tanks |

2. **One colour scheme for the whole army:** dark gunmetal hull, near-black running gear, and one saturated
   **teal** team colour on the faces the camera sees (tops). Teal is the complement of the fire's orange, never passes
   the harness's fire mask, and cannot be confused with the salmon reticles. Teal also means "alive": a wreck loses it.
3. **Damage per bomb:** 175, plus 225 against structures [DATA]; full damage while the unit's footprint edge is
   within 20 u of the aim point, falling linearly to 0 at 26 u; nothing beyond [CHOICE]. Everything light whose
   centre stands inside the 24 u ring dies; a heavy tank needs two bombs.
4. **Default formation, 25 units** (6 trooper squads, 3 trucks, 2 tanks, 2 dumps) laid out on the squadron's aim
   pattern around the default view's look-at point. With the harness's strike (click at (0, 0), yaw 0) the five bombs
   kill 3 / 4 / 5 / 3 / 4 units; at the end two wounded tanks (yellow bars), one wounded truck and one untouched
   squad remain: the GIF's ending (its two heavy walkers survive), told with our own units.
5. **Health bars, SC2 style:** a dark frame and a fill that depletes from the right, green / yellow / red. Default
   mode **'damaged'**: bars show only on damaged living units, so the pre-strike frame stays as clean as the GIF.
   A hit's bar fades in at +400 ms, after the white flash, with a short pale "damage trail".
6. **Deaths that read at a glance:** the silhouette drops (falls sideways, rolls over, collapses), the teal goes out,
   the bar disappears. Wrecks stay 6-15 s and then sink into the ground. Units inside the fresh fire ball vanish into
   it and reappear as wrecks when its base dies (+1.3 s), as today.
7. **Behaviour:** idle in formation (troopers mill a little), hold still from the click, wounded survivors back away
   from the blast, empty slots refill from beyond the top edge of the view once the wrecks have sunk.
8. **Cost:** one InstancedMesh per type and one for all bars: **9 draw calls in HIGH (today's targets: 19), 5 in LOW
   (today: 3)**. About 21 k vertices per pass. One shared Lambert program and one bar program, created at init.
9. **Determinism:** the army never calls `Math.random`; layout, milling and waves use `hash()`; all reactions are
   closed forms of `renderTime - t0`. A pure `armyRules.js` (no THREE) is shared by the game and new node tests.
   Harness switch `--army 0|1|none`.
10. **Originality:** no unit is a look-alike of a StarCraft unit (section 12); the names are plain military terms.

---

## 2. What the SC2 view imposes

### 2.1 The numbers

| Quantity | Value | Source |
|---|---|---|
| Camera | pitch 56 deg, vertical FOV 27 deg, 340 u from the look-at point, yaw 0 | [CODE] `scene.js:20`; harness `capture.mjs:245` |
| Scale at the look-at point | 4.03 px/u at 1050 x 658 (harness), 6.62 px/u at 1920 x 1080; ground depth x 0.83, heights x 0.56 | [CHOICE] computed (`army/px.mjs`) |
| Reticle | ring radius 24 u, outer band 21.5-24 u, inner band at 16.8 u, haze to 27.5 u; about 194 x 161 px | [CODE] `js/entities/effects.js:264-268, 318`; `squadron.js:37` |
| Fire ball / column | ball 36 u wide (lower lobe radius 18 u), column 76 u tall: about 145 px wide, 170+ px tall | [SURVEY] SPEC 0.1 via `survey_vfx.md`; `game.js:96` |
| On screen, a column covers | the ground up to about 51 u behind its aim point (76 u x 0.675), about 20 u to each side | [CHOICE] geometry |
| Fighter | near-black (35, 26, 24), 28 u span, with a sharp dark shadow 1.5-2 wingspans down-right | [GIF] `survey_sc2ref.md` 1.3 |
| Ground | light grey slabs, displayed about (150-160) grey; packed sand (130-150, 100-118, 70-85); low sun 30 deg from the upper left | [CODE] `ground.js:28-34, 50` |
| Fire mask of the metrics | white, or R >= 170 and R - B >= 30 / 60 | [CODE] `measure.mjs:46, 57` |
| Earlier lesson | saturated team red covered 2.1 % of the view and competed with the fire; the troopers were muted | [CODE] `game.js:70-79`; [SURVEY] targets 10.4 |
| GIF army | about 11 units, three size classes, 32-40 / 80-90 / 94-100 px tall at 1050 px, bright gold | [SURVEY] targets 12; sc2ref 5.1 |

### 2.2 Readability rules derived from them [CHOICE]

- **R1 Value contrast.** Units are darker than everything they stand on or next to: lit hull tops display about
  (70-90), shaded sides (35-50), against slabs at about 155, sand at about 140 / 108 / 78 and a cream-white fire. Dark
  units read on both grounds and against the fire without shadows (LOW quality, verified [MOCK]).
- **R2 One hue, opposite the fire.** The only saturated colour is teal (hue about 182 deg). The fire runs 20-45 deg,
  the reticle about 10 deg. Teal fails the fire mask in every lighting state (B stays high), so it cannot corrupt the
  column metrics, and it does not compete with the reticle's red (the reason the old troopers were muted).
- **R3 Colour on the tops.** At 56 deg the camera sees mostly top faces. Team colour goes on helmets, shoulders,
  roofs, racks, turret roofs and tank caps, never on faces the camera cannot see.
- **R4 Size class by footprint.** Each type has its own top-down shape and the classes step by about 3x in area:
  trooper wedge (3 x 5 u each), truck (17 x 8), tank (29 x 15), dump (22 x 22). Height is not used to tell classes
  apart: it is foreshortened to 0.56.
- **R5 Stay under the column.** The tallest body is 15 u (a mast reaches 20 u) against a 76 u column: the fire stays
  the tallest and loudest thing.
- **R6 No shapes that echo the strike.** No rings or discs wider than about 8 u (the reticle); no dark delta or arrow
  planforms (the fighter and its shadow); no white, cream, orange or lavender surfaces (the fire, the warp).
- **R7 Groups, not dust.** Infantry stands in tight squads of three (6.4-8 u spacing), so the frame shows about 13
  readable groups, close to the GIF's 11 units.
- **R8 Glow, sparingly.** One small cyan "sensor" per unit (visor, cab sensor, sight, beacon) at a vertex colour that
  lights to about (0.5, 1.3, 1.4): it marks a live unit in smoke without adding a light.

---

## 3. The four unit types

### 3.1 Table [CHOICE]

| | Trooper | Rocket Truck | Heavy Tank | Fuel Dump |
|---|---|---|---|---|
| Role | light infantry | light vehicle | heavy vehicle | structure |
| Bounding box (u, facing +x) | 7.3 x 11.8 x 4.9 (with rifle, antenna) | 17 x 10.3 x 7.9 | 28.6 x 9.9 x 14.6 (with barrel) | 22 x 15 x 22 (mast 20.3) |
| Hit radius r (damage, engulf) | 2.5 | 5 | 9 | 11 |
| HP | 80 | 140 | 320 | 360 |
| Structure (takes the +225 bonus) | no | no | no | yes |
| One-bomb kill radius (centre) | 25.8 u | 26.2 u | none | 31.6 u |
| Hurt radius (centre) | 28.5 u | 31.0 u | 35.0 u | 37.0 u |
| Engulf radius (centre) = 18 + r/2 | 19.25 u | 20.5 u | 22.5 u | 23.5 u |
| Score per kill | 10 | 25 | 60 | 40 |
| Idle | mills 1.5 u/s within 2.5 u of its post | parked | parked | static |
| March (reinforcement) | 20 u/s | 30 u/s | 14 u/s | rebuilt in place |
| Retreat when wounded | 7 u/s for 1.5 s | 9 u/s for 1.5 s | 6 u/s for 2.5 s (reversing) | none |
| Bar (w x h u, at height) | 7 x 1.1 at 14 | 10 x 1.3 at 12.5 | 16 x 1.6 at 13.5 | 20 x 1.8 at 18.5 |
| Wreck life + sink (s) | 6 + 1.0 | 9 + 1.5 | 12 + 1.5 | 15 + 2.0, then rebuilt |
| Screen size, 1050 x 658 (bbox, facing right / facing down-left) | 30 x 44 / 33 x 57 px | 71 x 50 / 63 x 87 px | 120 x 72 / 112 x 132 px | 95 x 123 / 127 x 150 px |
| Same at 1920 x 1080 | 50 x 72 / 54 x 93 px | 116 x 83 / 104 x 142 px | 196 x 118 / 184 x 216 px | 156 x 201 / 209 x 246 px |

The screen sizes are the projected bounding boxes (`army/px.mjs`); the visible body is about 20 % smaller. They
match the GIF's classes: infantry 32-40 px, the large units 94-100 px at 1050 px [SURVEY]. The truck is smaller than
the GIF's medium walkers (about 80 px); that is deliberate, so the three vehicle classes do not blur.

### 3.2 Palette (vertex colours, linear, used as authored; the scene is display-referred, `scene.js:1-3`)

| Name | RGB | Used on | Lit top displays about |
|---|---|---|---|
| HULL | (0.17, 0.20, 0.24) | sides, skirts, plinth | (60, 70, 85) |
| TOP | (0.27, 0.31, 0.35) | top plates, turret, tanks | (95, 110, 125) |
| DARK | (0.085, 0.09, 0.10) | legs, tracks, chassis, guns, backpack | (30, 32, 36) |
| WHEEL | (0.13, 0.14, 0.15) | wheels, road wheels | (46, 50, 54) |
| TEAM | (0.06, 0.46, 0.48) | helmet crest, shoulders, roof, rack top, fender tips, turret stripe, tank bands and caps | (21, 164, 171) |
| GLOW | (0.35, 0.95, 1.0) | visor, cab sensor, sight, beacon (one per unit, at most 0.7 u) | (125, 255, 255) |

One `MeshLambertMaterial({ vertexColors: true })` serves all four meshes (matte, as the troopers today,
`game.js:73-76`). It is lit by the sun, the ambient and the hub's 4 pooled PointLights (`strikeFx.js:391-427`), so
units near a column turn orange with no extra light.

### 3.3 Geometry recipes (procedural, Three.js r128)

Every type is ONE merged, non-indexed `BufferGeometry` with `position`, flat `normal` and `color`, built at init from
primitives exactly like `trooperGeometry()` today (`game.js:127-158`): each part is created, transformed by its
matrix, converted with `toNonIndexed()`, given flat normals by `computeVertexNormals()` (on a non-indexed geometry that
is one normal per triangle), and appended with its colour. Base at y = 0, facing +x (the heading convention of
`target.js:66`). Helpers (as in the mock, `army/mock.js`):

```
box(w, h, d, x, y, z, col, rz = 0, lx = 0, ly = 0)   BoxGeometry(w, h, d); matrix T(x,y,z) * Rz(rz) * T(lx, ly, 0)
cylZ(r, len, x, y, z, col, seg)                     CylinderGeometry(r, r, len, seg) turned onto the z axis (wheels)
cylX(r, len, x, y, z, col, seg)                     the same on the x axis (gun barrel)
cylY(rTop, rBottom, h, x, y, z, col, seg)           upright cylinder or cone frustum (fuel tanks, caps)
frus(bx, bz, s, h, x, y, z, col)                    rectangular frustum: CylinderGeometry(s*sqrt2, sqrt2, h, 4)
                                                    .rotateY(pi/4), scaled (bx/2, 1, bz/2); top = bottom * s (sloped armour)
```

**Trooper** (14 boxes, 504 vertices). Lean armoured soldier with a plate skirt, a tall backpack with one antenna and a
long rifle; no oversized shoulder armour.
```
legs      box(1.3, 4.2, 1.3, 0, 2.1, -0.95, DARK), box(1.3, 4.2, 1.3, 0, 2.1, 0.95, DARK)
skirt     box(2.4, 1.6, 3.0, 0, 4.6, 0, HULL)
torso     box(2.2, 3.0, 2.9, 0.1, 6.8, 0, TOP)
backpack  box(1.6, 3.6, 2.2, -1.8, 7.0, 0, DARK)      antenna box(0.3, 3.2, 0.3, -2.3, 10.2, -0.7, DARK)
shoulders box(1.8, 0.7, 1.2, 0, 8.5, -1.85, TEAM), box(1.8, 0.7, 1.2, 0, 8.5, 1.85, TEAM)
arms      box(1.0, 2.8, 0.9, 0.6, 6.6, -1.85, HULL), box(1.0, 2.8, 0.9, 0.6, 6.6, 1.85, HULL)
helmet    box(1.8, 1.7, 1.7, 0.2, 9.6, 0, TOP)       crest box(2.0, 0.4, 0.9, 0.1, 10.6, 0, TEAM)
visor     box(0.25, 0.5, 1.4, 1.15, 9.7, 0, GLOW)
rifle     box(5.4, 0.7, 0.7, 2.0, 6.4, 1.3, DARK)
```
10.8 u to the crest, 11.8 u to the antenna tip. Its screen size (30-33 px tall facing right at 1050 px) sits at the
low end of the GIF's infantry (32-40 px); if playtests find it small, scale the geometry by up to 1.1 (the hit radius
stays 2.5). Reads as: a small dark figure with two teal shoulder dots and a teal crest, a thin antenna line and its
shadow.

**Rocket Truck** (14 boxes, 6 wheels, 1 frustum; 1 104 vertices). Long six-wheeled chassis, low cab, a long launcher
rack tilted 28 deg nose-up over the bed, with a 3 x 2 grid of dark tube mouths on its front face.
```
chassis   box(17, 1.4, 6.0, 0, 2.0, 0, DARK)
wheels    cylZ(1.6, 1.1, x, 1.6, +-3.4, WHEEL, 10) for x in -6, -2, 5.2
cab       frus(4.2, 6.4, 0.75, 2.6, 6.2, 4.0, 0, TOP)  windscreen box(0.3, 0.9, 4.2, 8.0, 4.2, 0, DARK)
sensor    box(0.5, 0.5, 0.5, 6.6, 5.5, 1.5, GLOW)
bed       box(11, 1.2, 6.4, -2.6, 3.3, 0, HULL)     rack post box(1.4, 2.6, 1.4, -1.5, 5.0, 0, DARK)
rack      box(9, 2.2, 5.6, -2.2, 7.2, 0, TOP, 28deg)
rack top  box(9, 0.3, 5.6, -2.2, 7.2, 0, TEAM, 28deg, 0, 1.2)
tubes     box(0.3, 0.8, 1.2, -2.2, 7.2, z, DARK, 28deg, 4.55, y) for z in -1.8, 0, 1.8 and y in -0.5, 0.5
```
Reads as: a long dark vehicle with a big teal-topped box slanting up over it. The first mock version (15 u, 22 deg,
no tube mouths) read as a van; this one reads as a launcher [MOCK, `v2_zoom_m1500.png`].

**Heavy Tank** (12 boxes, 10 road wheels, 2 frustums, barrel, hatch; 1 920 vertices). Wide tracked hull with sloped
glacis and side skirts, a sloped box turret, one long barrel with a muzzle brake.
```
tracks       box(22, 3.4, 3.2, 0, 1.7, +-5.4, DARK)
road wheels  cylZ(1.2, 0.5, x, 1.3, +-7.1, WHEEL, 10) for x in -8, -4, 0, 4, 8   (6 segments is enough)
lower hull   box(20, 2.6, 7.6, 0, 2.6, 0, HULL)
upper hull   frus(22, 14, 0.8, 2.4, -0.3, 5.1, 0, TOP)
skirts       box(18, 1.8, 0.4, -0.5, 3.6, +-7.0, HULL)
engine deck  box(5, 0.3, 8, -7.5, 6.4, 0, DARK)
fender tips  box(2.2, 0.3, 2.6, 7.6, 6.3, +-4.2, TEAM)
turret       frus(10, 8.6, 0.78, 3.0, -1.2, 7.8, 0, TOP)   roof stripe box(8.0, 0.3, 2.0, -1.4, 9.45, 0, TEAM)
mantlet      box(1.6, 2.2, 3.0, 4.0, 7.9, 0, HULL)
barrel       cylX(0.55, 13, 10.5, 8.0, 0, DARK, 8)      muzzle box(1.6, 1.2, 1.2, 16.8, 8.0, 0, DARK)
sight        box(0.7, 0.6, 0.7, -4.0, 9.6, 2.4, GLOW)   hatch cylY(1.0, 1.0, 0.5, -3.5, 9.55, -1.8, HULL, 8)
```
Reads as: the biggest dark slab in the frame, a teal stripe along the turret pointing where it faces, two teal corner
tips and a barrel line that sticks out past the hull. Option (section 5.3): the turret group (turret, stripe,
mantlet, barrel, muzzle, sight, hatch) as a second geometry and InstancedMesh, so the turret can turn and be blown off.

**Fuel Dump** (9 boxes, 16 cylinders; 2 628 vertices). Square concrete pad with corner bollards, four upright tanks
with conical caps, teal bands and teal cap discs, a pipe cross, and a thin beacon mast on one corner.
```
pad       box(22, 1.5, 22, 0, 0.75, 0, HULL)          bollards box(1.6, 2.4, 1.6, +-10, 1.2, +-10, DARK)
tanks     for (x, z) in (+-5.4, +-5.4):
            cylY(3.8, 3.8, 11, x, 7.0, z, TOP, 12)     band cylY(3.9, 3.9, 1.0, x, 9.5, z, TEAM, 12)
            cap cylY(2.2, 3.8, 1.6, x, 13.3, z, TOP, 12)  disc cylY(2.2, 2.2, 0.2, x, 14.2, z, TEAM, 12)
pipes     box(12, 0.8, 0.8, 0, 3.0, 0, DARK), box(0.8, 0.8, 12, 0, 3.0, 0, DARK)
mast      box(0.6, 18, 0.6, -9.6, 10.5, -9.6, DARK)   beacon box(1.2, 1.0, 1.2, -9.6, 19.8, -9.6, GLOW)
```
Placed unrotated, the mast stands on the far-left corner at yaw 0, so its long shadow falls across the pad. Reads as:
four teal dots in a square on a dark pad, the strongest "structure" read in the frame [MOCK]. Its discs are 4.4 u
wide (about 18 px), well under the reticle's scale (R6).

---

## 4. Damage model

### 4.1 Formula [DATA + CHOICE]

For a bomb landing at A and a unit of hit radius r whose ground centre is at distance d from A:

```
d_e = max(0, d - r)                                    distance from the aim point to the footprint edge
k   = 1                     if d_e <= R_FULL (20 u)
      (R_ZERO - d_e) / 6    if 20 < d_e < R_ZERO (26 u)
      0                     otherwise
damage = k * (175 + (structure ? 225 : 0))             applied once, at the impact tick
```

- 175 / +225 is the co-op data [DATA]. R_FULL = 20 u is `survey_sc2ref.md` 5.4's choice (the GIF kills at 6-16 u
  centre distance; hits at up to 27 u on large footprints). The 6 u falloff band is the reticle's own band and haze
  (21.5-27.5 u): a unit on the ring line dies, a unit just outside it is wounded and shows a partial bar, which makes
  the ring's precision visible.
- Damage applies to ground units only (all four types). Nothing friendly exists to be hit.
- It replaces `PHYSICS.BLAST_RADIUS` 50 / `MAX_DAMAGE` 75 with linear falloff (`ballistics.js:19-20`,
  `game.js:661-678`), whose kill zone was 2.5 times the visible fire.

### 4.2 What it gives [CHOICE; computed by `army/layout.mjs`]

| Type | One-bomb kill radius (centre) | Wounded band | Two bombs |
|---|---|---|---|
| Trooper (80 HP, r 2.5) | 25.8 u: everything whose centre is inside the 24 u ring dies | 25.8-28.5 u | - |
| Rocket Truck (140, r 5) | 26.2 u | 26.2-31 u | - |
| Heavy Tank (320, r 9) | none: a full hit leaves **145 HP (45 %, yellow bar)** | up to 35 u | the second hit kills if its centre is within 30 u (k >= 0.83) |
| Fuel Dump (360, r 11, structure) | 31.6 u (its footprint overlaps the ring band) | 31.6-37 u | - |

- "Light units die in one hit, heavies need two" holds for every placement, not only the default layout, because
  the per-bomb maximum (175) is below the tank's 320 and above every light unit's HP.
- In the squadron pattern neighbouring aim points are 40-49 u apart, so a tank standing between two of them can take
  both bombs. A player can also click again: abilities are uncapped (owner).
- `hp` is an integer state; the formula uses floats and rounds the result down only for display.

### 4.3 Where the HP numbers come from

- Light HP sits below 175 x 0.5 so that a unit dies while its footprint is in the inner half of the falloff band;
  the trooper (80) and the truck (140) were then picked so that both kill radii land on the ring line (25.8 and
  26.2 u, the ring's outer edge is 24 u, its haze 27.5 u).
- The tank's 320 is between 175 and 350: one full hit cannot kill, two full hits always do. 45 % left after the
  first hit is a yellow bar, the clearest "hurt but alive" state.
- The dump's 360 is below 400 so one bomb destroys it, as the GIF's structures die to one strike [GIF].

---

## 5. Hit reactions, deaths and wrecks

All reactions are drawing only (they change no position, HP or random stream), closed forms of
`ms = (renderTime - hit.t0) * 1000`, like today's (`game.js:85-102, 398-443`). The constants of today's contract stay:
`BALL_HIDE_MS` 1300, `TILT_TRACK`, `HOT_R` 30 / `HOT_RGB`, `LIT_R` [18, 40] / `LIT_RGB` / `LIT_TRACK`, `SCORCH_K`
0.55 / `SCORCH_MS` 250, with `f = 1 - d / 50` as the visual falloff (a reaction radius, independent of damage).

### 5.1 At the impact

| Case | Rule | Why |
|---|---|---|
| **Engulfed** | any unit (alive or dead) whose centre is within `18 + r/2` u of an impact younger than 1300 ms is not drawn (trooper 19.25, truck 20.5, tank 22.5, dump 23.5) | the GIF's units vanish into the white; an opaque hull half inside the ball would cut hard edges into the fire sprites (`sprites.js:226` depth-tests them) |
| **Vaporised** (new) | a unit **killed** by an impact while its footprint is in that impact's camera-near zone (5.4) is hidden from the impact until +1300 ms, then shown as its wreck | a toppling corpse in front of the ball's base would hide the lit ground; at the impact frame the white flash covers the pop |
| Hot flash | colour x `HOT_RGB` over 0-200 ms within 30 u | as today |
| Fire light | `+ LIT_RGB` on the light track within 18-40 u | as today; the hub's PointLights add the rest |
| Lean (survivors) | away from the blast, `TILT x f` with TILT 30 deg (trooper), 12 (truck), 5 (tank), 0 (dump) | heavy things barely rock |
| Scorch (survivors) | colour x (1 - 0.55 f), faded in over 250 ms, permanent, hits multiply | as today |
| Recoil (tank, survivor) | hop 0.8 u and slide 1.5 u away over 200 ms, then the sim retreat (7.3) | reads "it took the hit" |

### 5.2 Death, per type [CHOICE; verified in the mock except the turret option]

| Type | Death pose (eases in over 260 ms; final pose from 420 ms) | Wreck |
|---|---|---|
| Trooper | falls 90 deg **sideways on screen** (see below), slides 4 u, lift 1.5 u | charred, lies 6 s, sinks 1 s |
| Rocket Truck | hops 4 u (sin over 420 ms), rolls 105 deg about its long axis, slides 6 u | charred, on its side, 9 s, sinks 1.5 s |
| Heavy Tank | lurches: yaw twist 25 deg, tilt 7 deg, sinks 1 u at the front | charred hulk 12 s, sinks 1.5 s; option: the turret is blown off (5.3) |
| Fuel Dump | collapses: y-scale 1 -> 0.28, tilt 6 deg; the mast becomes a stub | charred rubble 15 s, sinks 2 s, then the dump is rebuilt (7.4) |

- **Charring:** instance colour x (0.46, 0.22, 0.15) over 300 ms (today's `WRECK_RGB` (0.46, 0.26, 0.2) made a little
  less green so the teal parts go dark), plus embers: + 0.12 x (2, 0.8, 0) x a flicker `0.6 + 0.4 sin(ms * 0.013 +
  idx)`, fading out over 2.5 s.
- **Sideways falls.** Falling straight away from the blast makes a corpse that falls toward or away from the camera
  look upright (its length foreshortens to 0.83 against a standing height at 0.56). The fall direction is the blast
  direction pushed onto the camera's right axis: `fall = normalize(sign(dot(dir, right)) * right + 0.4 * dir)`, with
  `right` taken from the camera yaw stored in the impact record (8.2), so an orbit later does not move corpses
  [MOCK: `zoom_6500.png` before, `v2_zoom_6500.png` after].
- **Sinking:** after its life, a wreck moves down by `0.6 h + lift` over the sink time, then its instance is free.
  No alpha, no new material.
- **The teal goes out.** On a wreck the TEAM parts end at about (0.03, 0.10, 0.07): a dark remnant, not teal
  [MOCK]. If that remnant is judged too green on the dump's cap discs, add a per-vertex `aTeam` attribute (1 on TEAM
  parts) and an instanced `iTeam` factor via `onBeforeCompile` on the shared Lambert material, mixing TEAM parts to
  charcoal. Optional; one program change, compiled in the warm-up.

### 5.3 Option: a separate tank turret

The turret group as its own geometry and InstancedMesh (2 instances): +2 draw calls in HIGH, +1 in LOW. It allows a
slow idle turret scan and keeps the gun on the impact while the hull reverses, and on death the turret flies 6 u up
and lands 8 u to the side rolled 60 deg (a closed-form arc over 600 ms): the strongest "tank destroyed" read. Not
needed for the default strike (no tank dies there); worth it once the player finishes tanks with a second click.

### 5.4 The camera-near zone, made precise

A unit at ground offset (rx, rz) from an impact (camera frame of the yaw at that impact; rz toward the viewer) is in
front of the ball on screen when

```
rz > 0.5  and  |rx| < 18 + r  and  rz < 21 + r + 0.675 h
```

(the ball's near edge at 18 u plus 3 u, plus the unit's own depth r and its height projected onto the ground, h x
0.56 / 0.83). Depth limits: trooper 30.9 u, truck 32.0, tank 36.8, dump 42.1. This replaces the garrison's
half-discs (`GARRISON_NEAR_R` 32 / 24, `game.js:61-63, 345-350`) with a per-type box that leaves the flanks free.

---

## 6. Health bars

### 6.1 Style [CHOICE]

- A rectangle billboarded to the camera: dark backing (0.04, 0.05, 0.06) at alpha 0.85 with a 0.25 u frame, and a
  fill that **depletes from the right** (left-anchored), unlike today's bar, which shrinks about its centre
  (`target.js:140`).
- Fill colour by fraction: green (0.25, 0.85, 0.25) above 60 %, yellow (0.95, 0.85, 0.2) from 30 to 60 %, red
  (0.95, 0.25, 0.15) at 30 % or less.
- **Damage trail:** after a hit the lost part shows pale (0.95, 0.92, 0.8) and shrinks into the fill between +600 and
  +900 ms: the player sees exactly how much this bomb took.
- Optional ticks every 100 HP on units with maxHp >= 200 (the tank's bar shows three), a readability aid for "two
  bombs". Not claimed to be SC2's.
- Size per type (section 3.1): 7 x 1.1 u (trooper) to 20 x 1.8 u (dump), i.e. 28 x 4.4 px to 80 x 7.3 px at
  1050 x 658. A **minimum on-screen height of 4 px**, computed in the vertex shader from the projected distance, keeps
  them readable when zoomed out or in the overview.

### 6.2 When they show [CHOICE]

| Setting `settings.healthBars` | Shows |
|---|---|
| `'damaged'` (default; SC2's default per the brief) | living units with hp < maxHp |
| `'always'` | every living unit |
| `'off'` | none |

- In every view, including the SC2 view. This reverses today's `'sc2'` rule, which hid every bar there
  (`game.js:109-112, 487`) [SURVEY].
- Hidden while the unit is engulfed or vaporised (5.1), and for **0-400 ms after any impact within 35 u** of the
  unit; then they fade in over 150 ms. The first 400 ms belong to the white fire; the old "no bar within 35 u for
  2 s" rule (`game.js:112`) would hide exactly the survivors whose bar tells the story.
- A dead unit's bar goes at once (a killed unit had a bar only if it was already damaged): "the bar vanished" is
  part of the death read.
- With the default formation no bar is visible before the strike (as in the GIF); after it three or four
  (two tanks, a truck, one trooper) [MOCK].
- Optional key H cycles the three modes (status text as keys Q / G / C do, `game.js:255-266`).

### 6.3 Implementation

- ONE InstancedMesh, `PlaneGeometry(1, 1)`, capacity = the army's slot count, allocated at init (today's capacity
  rule, `target.js:115-130`). One draw call.
- A `ShaderMaterial` (transparent, `depthTest` true, `depthWrite` true, `renderOrder` 15, as `game.js:311-312`
  sets today: drawn after the ground layers and before the fire sprites at 20-22, so fire in front of a bar covers it).
  The vertex shader billboards from the instance's world position with the view matrix's right and up rows, so the CPU
  writes only a position per bar.
- Per-instance `InstancedBufferAttribute`s: `aBar` (fill, trail, alpha, ticks) and `aSize` (w, h). The CPU writes
  them in `army.draw` after the camera update (today's order, `game.js:746-749`).
- `game.healthBars` must stay defined (the harness's ready check, `capture.mjs:215`, `perf.mjs:145`): set
  `game.healthBars = game.army.bars`.

---

## 7. Behaviour

### 7.1 States [CHOICE]

| State | Trooper | Truck / Tank | Dump |
|---|---|---|---|
| Idle | mills at 1.5 u/s within 2.5 u of its post; heading changes every 2-4 s from `hash(slot, k)` | parked at its post, facing its slot heading | static |
| Hold (from a click until 2.5 s after that ability's last impact) | stops milling, keeps its heading | parked | static |
| Near miss (within 50 u, no damage) | lean, flash, light, scorch (5.1); **no movement** | the same | none |
| Wounded (damaged, alive) | backs away from the impact at 7 u/s for 1.5 s, then holds facing the impact; its post becomes where it stopped | truck 9 u/s for 1.5 s; tank reverses at 6 u/s for 2.5 s, hull still facing its old heading | none |
| Dead | wreck (5.2) | wreck | rubble, then rebuilt |
| Reinforcing | marches from its staging point to its post (7.3) | the same | rises in place (7.4) |

- Nobody flees from a reticle before its bomb lands: in the GIF no unit moves between f000 and f014, and light units
  33-40 u from an impact keep standing [GIF]. The hold state makes that exact and keeps everyone out of the
  camera-near zones the layout cleared.
- A retreat stops early at the map edge (+-485 u), within 1 u of another unit's footprint, or on entering the
  camera-near zone of a **live** reticle's aim point. Deterministic: it runs in `army.step()`, one tick at a time.
- No return fire. The GIF's enemy shoots harmless beams at the fighters, but those are another faction's effects
  [SURVEY sc2ref 5.2] and the owner did not ask for it.

### 7.2 The formation and its anchor

- The army is laid out once at init around **W = the default view's look-at point** (0, 0) at the camera yaw at init
  (0), from slots defined relative to the squadron's aim offsets (section 8). Every new slot position follows the one
  exported `SQUAD_OFFSETS` constant (`squadron.js:34`), so the stale `squadron.wip.js` S5 offset moves its slots too
  [SURVEY gameplay 4.6].
- Option [CHOICE]: if the player's look-at point stays more than 200 u from W for 5 s and no strike is pending, the
  next reinforcement wave uses the look-at point (clamped to +-380 u) as its new W. Off by default; the harness never
  pans.

### 7.3 Refill and waves (the player always has targets)

- A slot is **empty** when its unit is dead and its wreck has sunk (trooper 7 s, truck 10.5 s, tank 13.5 s after
  death; dump 17 s). Survivors keep their slots.
- 1.0 s after a slot becomes empty, and only while no reticle is live, the slot is scheduled. All slots scheduled in
  the same tick form one wave; they start 0.3 s apart in slot order.
- A reinforcement starts at its **staging point** `W + (0.6 * slot.x + 12 * (hash(slot, wave) - 0.5), -175 - 15 *
  hash(slot, wave + 1))` in the camera frame of W: about 55 u beyond the top edge of the default view, so units
  appear at the frame edge and walk down into it, never across the camera side.
- It marches straight to its post at its march speed (3.1) and then idles. Troopers bob 0.3 u at their stride
  (`|sin(pi * distance / 3.2)|`, drawing only), vehicles pitch 1 deg.
- After the default strike the first slots (troopers killed at +0 s) refill from about +8 s, the tanks' and dumps'
  slots by about +20 s; meanwhile the two wounded tanks are the obvious targets for a second click.
- Capacity = slot count (25): a slot reuses its own instance, since it refills only after its wreck has sunk. No
  instance pool grows after init.

### 7.4 Structures

A destroyed dump's rubble sinks after 15 s; 1 s later the dump rises in place over 2.5 s (y from -15 to 0, ease
out), with its beacon blinking (closed form). Structures do not march.

---

## 8. The default formation (deterministic layout)

### 8.1 Slots [CHOICE; checked with `army/layout.mjs`]

Offsets in the camera frame at yaw 0, relative to aim point S_k = `SQUAD_OFFSETS[k-1]` (or to W). Squads are wedges
of three facing screen-down-left (toward the fighters' entry lanes): leader 2.5 u ahead, two members 2.5 u back and
4 u to each side. All slot headings are fixed (no jitter), so the outcome below is exact.

| Slot | Type | Anchor + offset (u) | Position at W = (0, 0) | Fate in the default strike |
|---|---|---|---|---|
| D1 | Fuel Dump | S1 + (-8, -11) | (-43.8, -15.4) | S1, 13.6 u: engulfed, destroyed |
| D2 | Fuel Dump | S5 + (10, -10) | (19.2, -69.4) | S5, 14.1 u: engulfed, destroyed |
| H1 | Heavy Tank | S1 + (-28.5, 1) | (-64.3, -3.4) | S1, 28.5 u: **wounded to 145 (45 %)**, beside the column, backs away left |
| H2 | Heavy Tank | S4 + (29.5, -1) | (56.7, 32.6) | S4, 29.5 u: **wounded to 160 (50 %)**, backs away right |
| R1 | Rocket Truck | S2 + (-12, 3) | (-25.8, 37.6) | S2: engulfed |
| R2 | Rocket Truck | S3 + (9, 5) | (22.2, 0.6) | S3: engulfed |
| R4 | Rocket Truck | S5 + (28, 3) | (37.2, -56.4) | S5, 28.2 u: **wounded to 57 (41 %)** |
| Q1 | Trooper squad | S1 + (22, -2) | (-15.0, -4.2) / (-16.0, -10.6) / (-9.1, -6.6) | S1: two fall visibly at the ball's right flank; the third (26.8 u) is wounded, backs away toward S3 and dies there |
| Q2 | Trooper squad | S2 + (2, 8) | around (-11.8, 42.6) | S2: engulfed |
| Q3 | Trooper squad | S3 + (-4, -7) | around (9.2, -11.4) | S3: engulfed |
| Q4 | Trooper squad | S4 + (-3, 6) | around (24.2, 39.6) | S4: engulfed |
| Q5 | Trooper squad | S2 + (-36, 4) | around (-49.8, 38.6) | untouched (36 u from S2): shows the strike's precision |
| Q6 | Trooper squad | S5 + (-23, -1) | around (-13.8, -60.4) | S5: two fall visibly on the left flank, one engulfed |

Totals: 25 units (18 troopers, 3 trucks, 2 tanks, 2 dumps).

### 8.2 The story it tells (harness click at (0, 0), yaw 0, live offsets)

| Bomb | t | Kills | Survivors' state |
|---|---|---|---|
| S1 | 0 | 3: D1 (engulfed), Q1a, Q1b (visible corpses at 20.7-20.8 u) | H1 45 % (bar from +400 ms), Q1c 30/80 |
| S2 | +800 | 4: R1, Q2 x 3 (engulfed) | - |
| S3 | +1520 | 5: R2, Q3 x 3, Q1c (engulfed) | - |
| S4 | +2040 | 3: Q4 x 3 (engulfed) | H2 50 % |
| S5 | +3160 | 4: D2 (engulfed), Q6a, Q6b (visible), Q6c (engulfed) | R4 41 % |

- 19 kills; at the end H1, H2 and R4 hold with yellow bars, Q5 stands untouched. Score 375 (15 x 10 + 2 x 25 +
  2 x 40, plus the multi-kill bonus 5 per kill on every bomb with 2 or more kills; `game.js:673-676`).
- With the `squadron.wip.js` S5 offset (10.1, -47.3) the outcome is identical (the S5 slots move with it).
- No survivor stands in any bomb's camera-near zone at that bomb's impact (5.4), for both S5 offsets. The smallest
  gap between footprints is 1.4 u. Milling troopers add 2.5 u; the check passes with that margin for every trooper
  (vehicles do not mill).
- Every ring has something to kill, nothing stands in a ring on the camera side and survives, the wounded heavies
  stand beside their columns where the bar can be read, and one squad 36 u away shows that nothing outside the rings
  is touched.

### 8.3 What a layout validator checks (node test, 10.4)

For the live and wip offsets at yaw 0 and at 8 other yaws: no footprint overlap (gap >= 1 u); no unit within 34 u of a
rock cluster (rocks avoid the posts, 9.1); no surviving unit in a bomb's camera-near zone (with the 2.5 u milling
margin for troopers); every bomb kills at least one unit; and at yaw 0 with the live offsets, kills per bomb
[3, 4, 5, 3, 4] and the survivor set {H1, H2, R4, Q5 x 3}.

---

## 9. Interface with game.js and the VFX layers

### 9.1 Modules [CHOICE]

| File | Contents | THREE at load |
|---|---|---|
| `js/entities/armyRules.js` | `TYPES` (the 3.1 table), `R_FULL`, `R_ZERO`, `DAMAGE`, `damageAt(type, d)`, `engulfRadius(type)`, `inNearZone(type, rx, rz)`, `formation(W, yaw, offsets)` -> slots, `retreatStep(...)`, `waveSchedule(...)`. Imports only `hash` from `js/vfx/common.js` (loads in node, `survey_gameplay.md` 6) | no |
| `js/entities/army.js` | `Army`: units (state), `step()`, `impact()`, `draw()`, the four geometries (3.3), the InstancedMeshes, `ArmyBars` | yes |

### 9.2 Calls from game.js

| Where (today) | Change |
|---|---|
| `game.js:28, 34, 46-79, 81-83, 126-158` | remove the `Target` import, `BUILDINGS` / `INFANTRY`, the `GARRISON_*` and `TROOPER_*` constants, `trooperGeometry()`; the reaction constants (`:96-102`) move into `army.js` |
| `game.js:169-170` settings | `healthBars: 'damaged'`, `showArmy: true` (`showGarrison` kept as an alias the harness may still set), `combatText: 'sc2'` unchanged |
| `game.js:178, 185-188` | `targets`, `garrison`, `_infantry`, `_infantryMesh`, `_garrisonRng` -> `this.army` |
| `game.js:206-210` init | `_initFx()` (SQUAD_OFFSETS loaded), then `this.army = new Army(this)` under `withRandom(mulberry32(0xa2a1))` (three.js uuids), `this.healthBars = this.army.bars`, then `addRocks(this.army.rockAvoid())`, then `_warmUpShaders()` (the meshes must be in the scene by then, `game.js:530-553`) |
| `game.js:299-503` | `_spawnTargets`, `_spawnGarrison`, `_buildInfantryMesh`, `_drawInfantry`, `_recordHit`, `_stepGarrison`, `_char`, `_filterBars`: removed; their rules live in `army.js` |
| `game.js:642` | `this._columns.push({ x, z, t0, yaw: this.stage._theta })`: the yaw at the impact (vaporise zone, fall side). `_columns` is no longer pruned by the bar code; `army.draw` keeps impacts younger than 2 s |
| `game.js:657, 661-678` | `_blastDamage(pos, t0)` -> `const r = this.army.impact(x, z, t0, yaw)` returning `{ kills, byType, hits, score }`; game keeps `stats` and the multi-kill bonus |
| `game.js:680-686` | `onKill(unit)`: `score += TYPES[unit.type].score`; text `+10 TROOPER`, `+25 ROCKET TRUCK`, `+60 HEAVY TANK`, `+40 FUEL DUMP` (shown only outside the SC2 view, `game.js:689-692`) |
| `game.js:715-716` tick | `this.army.step()` (after the bombs, so damage this tick is applied before units move) |
| `game.js:740-741, 748-749` frame | `this.army.draw(this.renderTime, this.stage.camera)` where `healthBars.update` / `_filterBars` are today (after `stage.updateCamera` and `fx.update`, before `stage.render`) |
| `js/entities/target.js` | deleted |
| `js/core/ground.js:561-589` | `concreteMaterial` deleted if nothing else uses it (its program goes) |
| `js/physics/ballistics.js:19-20` | `BLAST_RADIUS` / `MAX_DAMAGE` go with the single strike's 'blast' reticle (the non-sc2 style, `js/entities/effects.js:224`) on the ability side |
| `index.html:20-26`, `js/core/hud.js:28` | stats labels stay; "Kills" counts army kills. Optional strike report in the status line 1 s after an ability's last impact: "5/5 on target - 19 kills - +375" (DOM, no GPU cost) |

### 9.3 The VFX contract (`survey_targets.md` section 10), item by item

| # | Contract | In this design |
|---|---|---|
| 1 | units vanish inside the fresh ball | engulf radius per type, `18 + r/2`, 1300 ms (5.1) |
| 2 | keep the column's base clear on the camera side | the layout (8.2), the hold state (7.1), retreats that stop at live reticles' zones, and the new **vaporise** rule for units killed there (5.1). With player clicks a surviving unit can still stand there; that is accepted (the GIF shows units on the rings' near sides at f000) |
| 3 | fire light, no extra lights | one Lambert material; `LIT_RGB` additive on the instance colour; no light is added |
| 4 | the fire and reticles stay the loudest | dark hulls, one teal accent on tops (R1-R3); measured: teal covers 0.98 % of the frame before the strike, the army adds no fire-mask pixels before the strike and +0.04 % after it (the yellow and red bars) [MOCK] |
| 5 | draw order | units opaque (renderOrder 0), reticles 1.5 under them, bars 15 with depth write, fire sprites 20-22 |
| 6 | no flash, no score text in the SC2 view | unchanged (`game.js:104-107, 688-692`) |
| 7 | no GPU resources after init | 4 geometries, 1 Lambert material, 4 InstancedMeshes, the bar mesh and its attributes: all at init; wrecks and refills are matrices and colours |
| 8 | the impact list is the only per-impact input | `_columns` `{ x, z, t0, yaw }`; the army never calls the hub |

Scorched survivors keep today's look (multiplicative scorch, faded in over 250 ms). The VFX layers read nothing from
the army.

---

## 10. Determinism and the harness

### 10.1 Rules

- The army never calls `Math.random`. Milling headings, staging jitter and squad facing variants use
  `hash(slot, salt)` (`js/vfx/common.js:63`). Construction runs under `withRandom` (`game.js:120-124`) only because
  three.js draws `Math.random` for uuids.
- `army.step()` runs on the fixed tick; `army.draw()` uses only `renderTime`, the stored hit records and the camera.
  No wall time.
- Removing the buildings and the wanderers removes their per-tick draws on the game stream (`target.js:59`): the rocks,
  the squadron seed and the decal seeds change once, then stay stable [SURVEY gameplay 4.9].
- HIGH and LOW run the same simulation; LOW only drops the shadow pass.

### 10.2 Harness switches [CHOICE]

| Switch | Effect | Default |
|---|---|---|
| `--army 1` | the army as in the game | default |
| `--army 0` | `settings.showArmy = false`: units and bars not drawn; damage, deaths and waves still run (as `--garrison 0` today, `capture.mjs:16-18, 57-60, 230`) | default with `--anchor` / `--strike k` (column metrics) |
| `--army none` | `game.army.enabled = false` before the strike: no units at all, no damage (perf baselines) | - |
| `--garrison 0/1` | alias of `--army 0/1` | - |

The meta gains `army: { mode, alive, killsPerImpact, wounded }`; `measure.mjs:94`'s garrison note follows the new
name. `game.healthBars` stays truthy for the ready check.

### 10.3 Deterministic layout for the harness anchors

The formation depends only on `SQUAD_OFFSETS`, W = (0, 0) and yaw 0, all fixed at init; the harness clicks at (0, 0)
at yaw 0 (`capture.mjs:245`), so every capture of strike k shows the same units around it (8.2). The column sheets
(`--strike k`, `--anchor`) default to `--army 0`, as the garrison did.

### 10.4 Tests (replacing nothing; added to the ability's node tests)

`tools/test_army.mjs`, importing `armyRules.js` only, exit 1 on failure:

1. Damage: full at d_e <= 20, zero at d_e >= 26, monotone; structure bonus only on structures.
2. Kill radii per type within 0.1 u of section 4.2; a trooper or truck centred anywhere inside 24 u of the aim point
   dies; a tank at full HP survives one bomb with exactly 145 HP and dies to a second full hit.
3. The layout validator of 8.3.
4. Determinism: `Math.random` replaced by a function that throws, two runs of formation + 600 ticks + the five
   impacts deep-equal.

One browser check (harness meta, `--army 1`): 25 units at load, kills per impact [3, 4, 5, 3, 4], the program count
unchanged during the strike, no page error, draw calls within budget (11.1).

---

## 11. Performance

### 11.1 Draw calls

| | HIGH (colour + shadow) | LOW | Source |
|---|---|---|---|
| Today's targets (15 buildings, infantry, bars) | 19 | 3 | [SURVEY] targets 3 |
| This army: 4 unit meshes x 2 + 1 bar mesh | **9** | **5** | [CHOICE] |
| + separate tank turret (5.3) | +2 | +1 | [CHOICE] |
| Mock, measured (4 unit meshes + 2 bar meshes) | +10 (26 -> 36 at -1500; 37 -> 47 at +480) | +6 (19 -> 25; 25 -> 31) | [MOCK] |

So a pre-strike SC2 frame drops from 45 calls (today, HIGH) to about 35, and LOW goes from 22 to about 24. The
meshes are `frustumCulled = false` (r128 culls an InstancedMesh by its geometry's bounds, `game.js:387`), so the cost
is the same whether or not units are in view.

### 11.2 Vertices, CPU, programs

- Vertices per pass: 18 x 504 + 3 x 1 104 + 2 x 1 920 + 2 x 2 628, about **21 k** (x 2 in HIGH for the shadow pass).
  The 10-segment wheels can drop to 6 segments if that ever matters.
- CPU per frame: one loop over 25 units and the impacts younger than 2 s, one matrix compose and one colour each,
  and 25 bar attributes: well under 0.1 ms. Matrices and colours are uploaded every frame (DynamicDrawUsage).
- Programs: the instanced vertex-colour Lambert program already exists (today's infantry); the bars' ShaderMaterial
  adds one, while the building `concrete` program and the old bar program go. The mock showed no compile during the
  strike (programs 26 -> 26) [MOCK].
- LOW needs nothing special: without shadows the units still read by value contrast [MOCK `lo_tm1500.png`,
  `lo_t6500.png`]. A blob-shadow mesh for LOW (+1 call) was considered and is not needed.

---

## 12. Originality check

The owner's rule: original designs in a generic sci-fi RTS style, no copies or look-alikes of StarCraft units, no
StarCraft unit or character names in the game or its user-facing text, no new extracted assets. StarCraft names appear
below **only** to show the distance; none may appear in code, UI or comments of the game.

| Our unit | Closest StarCraft units | Why it is not a look-alike |
|---|---|---|
| Trooper | Marine (Terran), Zealot (Protoss) | The Marine's identity is its bulky powered suit with huge rounded shoulder pads and a big visored helmet; ours is lean, with a plate skirt, slim teal shoulder strips, a squared helmet with a slit visor, and a tall antenna backpack. No blades, no psionic or gold armour. Squads of three in a wedge, a generic RTS grammar |
| Rocket Truck | Hellion (wheeled buggy with a flamethrower), Cyclone | A long six-wheeled cargo chassis with a boxy cab and a tilted multi-tube rack: the real-world rocket-artillery truck pattern. No low sleek buggy body, no flamethrower, no single-wheel or hover drive, no side missile pods |
| Heavy Tank | Siege Tank (tank mode, deploys outrigger legs), Thor, Immortal | A conventional tracked main battle tank: sloped glacis, side skirts, one long barrel with a muzzle brake, a sloped box turret. No twin-barrel turret, no siege transformation, no legs, no walker form |
| Fuel Dump | Supply Depot, Refinery, Photon Cannon, Pylon | A plain industrial tank farm on an open pad: four upright tanks, a pipe cross, a beacon mast. Not built on a geyser, does not retract, no orb, no crystal, no spikes |

- **Palette:** gunmetal and teal; none of the GIF faction's gold, no blue psionic glow, no red-and-blue Terran
  livery, no organic purple-brown.
- **Behaviour and effects:** no warp-in (a Protoss mechanic), no pale shield shell on hit (the GIF's survivors show
  the other faction's shield effect, `survey_sc2ref.md` 5.2), no creep, no burrowing, no anti-air beams. Units march
  in, take damage, back away, burn out: generic.
- **Names:** Trooper, Rocket Truck, Heavy Tank, Fuel Dump are plain military terms. None is a StarCraft unit or
  structure name (checked against every Terran, Protoss and Zerg unit and structure and the co-op commanders' units).
  The faction stays unnamed ("the enemy"). Watch the ability side: "Strike Fighter" is the co-op unit's name, so a
  user-facing label should say "fighter" or "squadron".
- **Assets:** everything is procedural boxes and cylinders; nothing is extracted or added to `assets/`.

---

## 13. Evidence: the mock

To judge readability on real frames rather than in the abstract, I injected this proposal into the live game with
the harness (`node tools/harness/capture.mjs --squadron 1 --garrison 0 --eval "$(cat mock.js)"`). The mock hides
today's targets and bars, builds the four types from the recipes of 3.3 as instanced Lambert meshes, lays out the
formation of 8.1, applies the damage model at each `_detonate`, and draws the reactions, deaths and bars of 5-6 every
frame from `game.renderTime`. It is design evidence only and lives outside the project:

`C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/rework/army/`
(a scratch folder that may be cleared):

| File | What |
|---|---|
| `mock.js`, `layout.mjs`, `px.mjs`, `mask.mjs`, `crop.mjs` | the mock, the formation check, the screen-size and colour counts |
| `cap/hi_t*.png` (-1500 ... +6500) | HIGH, first truck version, squad facing with a small hash jitter |
| `cap/lo_t*.png` | LOW |
| `cap/base*_t*.png` | the same strike with today's targets hidden and no army (draw-call baseline) |
| `cap/gif_t*.png`, `cap/sheet_gif_vs_army.png` | GIF times against the reference (`compare.ps1`) |
| `cap/v2_*.png`, `cap/v2_zoom_*.png` | revised truck, sideways falls, darker wreck tint |
| `cap/zoom_m1500.png`, `cap/zoom_6500.png` | 2x crops before and after the strike |

What the frames show:

- **-1500:** four types are told apart at a glance: tanks by size and barrel, dumps by four teal dots on a pad,
  trucks by their long box, troopers as teal-shouldered squads. The teal never competes with the salmon rings or the
  fire; the dark units read on the grey slabs and on the sand, with and without shadows.
- **+160 / +480:** units inside the ball are gone; the S1 tank stands beside the column, lit orange, then shows a
  yellow bar from +400 ms; two troopers lie at the ball's right flank and the third shows a small bar.
- **+2300 / +3400:** dump rubble, a flipped truck and lying troopers read as dark wrecks once the smoke thins; the
  wounded tanks back away with their bars.
- **+6500:** survivors are exactly the ones with teal and (if damaged) a bar; everything dead is dark and low.
- **Against the GIF** (`sheet_gif_vs_army.png`): our units are darker and a little more spread out than the GIF's
  bright gold cluster, and the fire stays clearly the loudest element. The 45 / 50 % tanks at the flanks echo the
  GIF's two surviving heavies.
- Limits: the mock's bars are two MeshBasic meshes (no frame, no trail, no fade); the mock does not step milling,
  holds or waves; it uses 6.4-8 u squad spacing and the first truck in the main set.

---

## 14. Decisions for the spec writer

1. Accept the four types and their HP, or tune: the HP values are tied to the kill radii in 4.2 and the default
   story in 8.2.
2. The falloff band 20 -> 26 u (wounded units just outside the ring) versus a flat 20 u cut with no falloff
   (`survey_sc2ref.md` 5.4).
3. Teal team colour (fire-mask safe, complementary to the fire) versus a warmer or brighter faction colour closer to
   the GIF. Note: the unpublished `aircraftFx.wip.js` gives the fighters' warp-out a cyan sparkle ball
   (`aircraftFx.wip.js:217-227`); it is airborne, brief and at the frame edges, so I do not expect confusion, but the
   team colour is one constant.
4. Bars: 'damaged' default with the 400 ms delay, and whether to add key H and the 100 HP ticks.
5. The separate tank turret (+2 / +1 calls) and the `aTeam` wreck mask: both optional.
6. Whether the reinforcement anchor may follow the player's view (7.2).
7. The vaporise rule (killed units in front of a fresh ball are hidden until +1.3 s) as part of the VFX contract.
