# Enemy army: drama-first proposal

Design for the rework (owner direction of 2026-11-30: rework the game as SC2's Precision Strike ability, and
replace the soldiers and buildings with an enemy army that has health bars and dies when hit). Written 2026-11-30.
**Design only: no project file was changed.** The angle of this proposal is drama: an army that makes the five-bomb
zig-zag feel scary and precise.

Inputs: `survey_targets.md`, `survey_sc2ref.md`, `survey_gameplay.md` and `survey_vfx.md` (this folder), and the live
code: `js/core/game.js`, `js/entities/target.js`, `js/entities/squadron.js`, `js/core/scene.js`, `js/vfx/timeline.js`,
`js/vfx/common.js` and `tools/harness/capture.mjs`.

Evidence. I made it for this document, and it lives in scratch, not in the project:

| What | Where (under `C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/rework/army_drama/`) |
|---|---|
| Numeric probe. It lays out wave 0, runs the default squadron through the damage model of section 3 and prints the census | `probe.mjs`; outputs `probe_sp16.txt` (live S5), `probe_sp16_s5wip.txt` (the wip's S5), `probe_gif.txt` (GIF census layout) |
| Top-down plot of wave 0 with every unit's fate | `wave0_layout.png` / `.svg` |
| Visual mock: the three unit recipes of section 2, the reactions, wrecks and bars, injected into the live game with `capture.mjs --eval` (squadron, SC2 camera, seed 1) | `mock_army.tpl.js`, `mock_army.js`; frames in `cap/` (`wave_*`, `close_*`, `low_*`, baselines `base_*`, `lowbase_*`) |
| Contact sheet of the mock, from −1500 to +4800 ms, plus a close view | `sheet_army_drama.png` |
| Fire-mask and CPU checks | `firemask.mjs`, `firediff.mjs`, `cap/lowt_meta.json` |

The mock ran on today's live tree. There the first impact is 5.05 s after the click, the fighters fly at 100 u, and the
old garrison and buildings were hidden by the mock. Its times are relative to the first impact, as everywhere below.

---

## 0. Summary

- **Four instanced meshes, three unit types.** Unit types:
  - **Picket**: a small reverse-jointed biped with an arm gun. It is the swarm.
  - **Flak Sled**: a low hover sled with twin up-tilted barrels.
  - **Bulwark**: a six-legged armoured hull that carries a pale **shield-wall plate** in front.

  The plate is a separate mesh, so it can be torn off. All three types are original, generic sci-fi RTS machines in
  slate grey, with bone-coloured panels and one cold cyan sensor slit (section 11).
- **A dense, slow wave.** 60 units (44 Pickets, 10 Flak Sleds, 6 Bulwarks) in a loose hex formation about 156 u wide
  and 132 u deep. It marches toward the camera at 4 u/s along a fixed lane through the default view. Reinforcement
  waves follow, so there is always something to strike.
- **Damage is lethal inside the ring and harmless outside it.**
  - Every unit whose footprint is within **20 u** of the aim point takes **175** damage. This is the "core"; the
    reticle is 24 u.
  - A thin "rim" just beyond the core, up to 13 u further out, deals **25 → 0** shock damage and knocks the unit down.
  - HP: Picket **80**, Flak Sled **150**, Bulwark **300**. So light and medium units die to one bomb, and the rims can
    never kill them. A Bulwark survives one bomb and dies to the second core hit.
- **The drama, at the harness's default click** (probe, live S5):
  - 31 of the 60 units die.
  - Every death lies inside its own ring: the worst footprint edge is 19.4 u from its aim.
  - Two Bulwarks lose their plates and survive with yellow bars.
  - Two more are stripped by one bomb, stagger away, and are **killed by the next bomb of the zig-zag**: B1 by S3,
    B4 by S4.
  - Health bars appear only on the units that were hit and lived. They trace the edge of every kill zone.
- **The VFX contract** (section 8):
  - The fire "swallows what it hits." A unit killed by an impact is hidden from its first frame until the ball dies
    (+1300 ms). It then appears as a charred wreck, thrown outward toward the ring.
  - A unit hit but not killed is hidden while it stands in the column's **camera-side corridor**.
  - So nothing the bomb touched stands in front of a column's base. The probe finds no unhit unit in a corridor at the
    default click.
  - The army adds no lights and no flash, and creates no GPU resources after init. It never calls the hub.
- **Cost:** **10 draw calls in HIGH, 6 in LOW**, measured with the mock (+10 / +6 over the same frame without units).
  - Today's soldiers, buildings and bars cost 19 in HIGH, so the SC2 view goes from 45 to 36 calls before a strike.
  - No new shader program (25 → 25).
  - The mock's per-frame update costs **0.13 ms** on average on LOW.
- **Determinism and the harness:**
  - The army is seed-independent. Its layout uses `common.js` `hash()`, and three.js builds run under a private stream.
  - Wave 0 holds its layout until the player presses Start, so a harness capture always strikes the same 60 units.
  - Switches: `--army 0|1|gif` (no army, the wave, or the GIF census layout) and `--army-march 1`.

---

## 1. What the player sees (storyboard of the default strike)

Times are ms relative to the first impact S1. The click is at −1500 (`survey_sc2ref.md` §1.2, a [CHOICE] there).
Unit tags refer to the wave-0 layout (section 4.3). The mock frames are in `sheet_army_drama.png`.

| t (ms) | What happens | Why it is scary or precise |
|---|---|---|
| before the click | A slab of 60 slate machines marches toward the camera at a walking pace. The Bulwarks' pale shield-walls lead their sectors, and every unit shows a thin cyan sensor slit. | An enemy that keeps coming. The cold eyes face the player. |
| −1500 (click) | The five salmon reticles appear on the wave. **Nobody reacts** (as in the GIF, §5.2 of `survey_sc2ref.md`): they do not know. | Dramatic irony: the marked units keep walking into their rings. |
| 0 (S1) | The white column swallows the core of ring 1: **6 Pickets and 2 Flak Sleds vanish in one frame**. At its flank, B1's shield-wall is torn off and tumbles away. B1 stands exposed, with a red glowing core and a yellow bar, and staggers away from the fire, **toward ring 3**. Units just outside the core are knocked flat and get green bars. | The kill boundary is the ring. Everything inside is gone, everything outside is alive. |
| 0 → +3200 after each impact | The whole wave **halts and turns to look** at the latest column. | The army freezes in fear while the zig-zag continues. |
| +800 (S2) | Front-left ring: 5 Pickets vanish. B2, at the flank, is stripped and limps left. | Second fighter, second exact hole. |
| +1520 (S3) | Back-right ring: **B1 has walked into it and dies** to its second hit, with 5 Pickets and a Sled. B4, at the flank, is stripped. | The heavy that survived the first bomb is caught by the next one. |
| +2040 (S4) | Front-right ring: **B4 dies** to its second hit, with 4 Pickets. | The same again: no escape between the rings. |
| +3160 (S5) | Far-centre ring: 4 Pickets and 2 Sleds vanish. B3, the rear heavy, is stripped and survives. | The last fighter reaches deep into the formation. |
| +1300 after each impact | As each ball dies, its victims reappear as **charred wrecks thrown outward toward the ring**, dark at first, then char-brown with dying embers. | The wreckage marks exactly where each bomb hit. |
| +4800 | 29 survivors stand around five wreck fields: 2 stripped Bulwarks with yellow bars and red cores, and 14 near-miss survivors with green bars. The wave resumes its march 3.2 s after the last impact, leaving the wrecks behind. | The strike's footprint stays on the ground for 12 s. |

---

## 2. Unit types

### 2.1 Overview

| | **Picket** | **Flak Sled** | **Bulwark** |
|---|---|---|---|
| Role | light swarm infantry robot | medium anti-air hover vehicle | heavy shield-wall walker |
| Silhouette | small hunched biped, knees pointing back, an arm gun on the right, an antenna | flat slab on two pontoons, hovering 1.4 u, a turret with twin barrels tilted up 48° | broad hull on six short piston legs, with a three-panel pale shield-wall in front and a stubby cannon on the deck |
| Height (u) | 7.4 body, 8.9 with the antenna | 4.8 hull; barrel tips 8.3 (+1.4 hover) | 15.6 |
| Length × width (u) | 5.5 × 4.6 | 12.5 × 9.8 | 16.7 × 20 (with the legs and plate wings) |
| Footprint radius r (damage, shroud) | **3** | **6** | **10** |
| Shroud height h (section 8) | 8 | 7 | 16 |
| HP | **80** | **150** | **300** |
| Bombs to kill | 1 core | 1 core | **2 cores** |
| March speed | 4 u/s (the wave's speed) | 4 u/s | 4 u/s; retreats at 6 u/s when stripped |
| Score | 10 | 20 | 50, plus 10 when its plate is broken |
| Per wave | 44 | 10 | 6 |
| Pool (instances) | 132 | 30 | 18 (plus 18 plates) |

Sizes against the GIF's three classes (`survey_targets.md` §12): small 8–10 u, medium about 20 u, large 23–25 u. The
Picket matches the small class. The Sled is lower than the GIF's medium walkers on purpose: a low medium unit shortens
its occlusion corridor (section 8). The Bulwark is smaller than the GIF's large units, but it reads as the biggest
thing on the ground: in the SC2 view at 1050 px it is about 55 px across.

### 2.2 Geometry recipes (procedural, Three.js r128)

The builder follows the pattern of today's `trooperGeometry()` (`js/core/game.js:127-158`):

- `BoxGeometry` pieces are translated and rotated, made non-indexed, and merged into one `BufferGeometry` with
  `position`, `normal` and `color` attributes.
- One more helper is needed: `strut(a, b, t, colour)`. It places a `t × |b − a| × t` box between points `a` and `b`
  (centre at their midpoint, oriented with `Quaternion.setFromUnitVectors(Y, b − a)`). All the legs and barrels use it.
- The mock's `build()` is a working version: `mock_army.tpl.js`, lines 17-48.

Conventions:

- Units are in u. The base is at y = 0. The unit faces +x, and +z is its right side.
- `[w, h, d, x, y, z, colour, rx, ry, rz]` is a box: size, then centre, then optional Euler angles in rad.
- Colours: **S** slate `0x4b535c`, **D** dark `0x23272d`, **N** bone `0x7c7a6c`.

**Picket** (14 boxes, 168 triangles):

| Part | Recipe |
|---|---|
| feet (each side s = ±1) | `[1.8, 0.5, 1.0, 0.5, 0.25, 1.05s, D]` |
| shins (ankle → knee; the knee points back) | `strut([0.2, 0.5, 1.05s], [−1.0, 2.9, 1.05s], 0.75, D)` |
| thighs (knee → hip) | `strut([−1.0, 2.9, 1.05s], [0.1, 4.7, 1.05s], 0.9, S)` |
| hip block | `[1.4, 1.0, 2.6, 0, 4.8, 0, D]` |
| torso, pitched forward 12° | `[3.2, 2.2, 3.4, 0.3, 5.9, 0, S, 0, 0, −0.21]` |
| dorsal plate | `[2.6, 0.35, 3.0, 0, 7.15, 0, N, 0, 0, −0.21]` |
| head slab | `[1.3, 1.0, 2.2, 1.9, 6.4, 0, D]` |
| back pack | `[1.2, 1.6, 2.4, −1.4, 6.0, 0, S]` |
| gun arm, right side | `[1.0, 1.4, 0.9, 0.7, 5.2, 2.05, S]` |
| gun barrel | `[3.2, 0.45, 0.45, 2.4, 4.9, 2.05, D]` |
| antenna | `[0.15, 2.2, 0.15, −1.5, 7.8, −0.9, D]` |
| sensor slit (EYES mesh) | centre (2.56, 6.5, 0), size (0.2, 0.32, 1.7) |

**Flak Sled** (12 boxes, 144 triangles). The hover height of 1.4 u comes from the instance matrix, with a bob of
±0.25 u at 0.7 Hz.

| Part | Recipe |
|---|---|
| pontoons | `[12.5, 1.6, 2.4, 0, 0.8, 3.7s, D]` |
| side stripes | `[11, 0.3, 0.2, −0.3, 2.5, 3.15s, N]` |
| rear vents | `[0.9, 0.9, 1.6, −5.9, 2.5, 1.8s, D]` |
| twin barrels, about 48° up | `strut([0.2, 4.2, 0.9s], [3.9, 8.3, 0.9s], 0.55, D)` |
| deck | `[11, 1.7, 6.2, −0.3, 2.0, 0, S]` |
| glacis | `[3.0, 1.0, 6.2, 5.6, 1.9, 0, S, 0, 0, −0.45]` |
| turret | `[4.4, 1.9, 4.2, −1.0, 3.8, 0, S]` |
| turret band | `[4.5, 0.35, 4.3, −1.0, 4.6, 0, N]` |
| sensor slit (EYES) | centre (1.25, 4.1, 0), size (0.2, 0.3, 2.6) |

**Bulwark hull** (24 boxes, 288 triangles):

| Part | Recipe |
|---|---|
| belly | `[15, 4.4, 10.5, 0, 8.4, 0, S]` |
| deck | `[11.5, 2.8, 8.6, −1.2, 12.0, 0, S]` |
| hatch | `[4.8, 1.6, 4.6, −2.6, 14.4, 0, D]` |
| deck cannon | `strut([1.0, 13.0, 0], [8.0, 14.2, 0], 1.7, D)` |
| exhaust stacks | `[1.2, 4.0, 1.2, −7.2, 13.6, 3.2s, D]` |
| 6 legs, xi ∈ {−5, 0, 5} | `strut([xi, 7.4, 5.0s], [xi, 8.4, 7.9s], 1.7, D)` (hip → knee); `strut([xi, 8.4, 7.9s], [xi, 0.6, 8.6s], 1.5, S)` (knee → foot); pad `[2.8, 0.8, 2.8, xi, 0.4, 8.6s, D]` |
| sensor slit (EYES) | centre (−0.15, 14.6, 0), size (0.2, 0.5, 3.6). It shows above the plate. |
| exposed core (EYES, only once stripped) | centre (7.6, 8.6, 0), size (0.3, 3.2, 4.2). The plate hides this spot while attached. |

The first mock had long, splayed legs that read as a spider. The stockier pistons above, with the knee 7.9 u out and
the foot 8.6 u out, read as a walking bunker (`cap/close_tm1500.png`).

**Bulwark plate** (separate InstancedMesh, 5 boxes, 60 triangles, in the hull's frame). Its pivot for the thrown
flight is (8.6, 7.6, 0).

| Part | Recipe |
|---|---|
| centre panel | `[1.2, 11.5, 9.0, 8.6, 7.6, 0, N]` |
| wings, swept back | `[1.2, 10.5, 6.0, 6.2, 7.1, 6.9s, N, 0, −0.45s, 0]` |
| top trim | `[1.3, 0.8, 9.2, 8.65, 13.5, 0, D]` |
| vision slot | `[1.25, 0.6, 3.0, 8.65, 11.0, 0, D]` |

**EYES** is one InstancedMesh of a unit `BoxGeometry(1, 1, 1)`. Each instance matrix is the unit's matrix × the slit's
local offset and size. It has one slot per unit plus one exposed-core slot per Bulwark.

**BARS** is one InstancedMesh of `PlaneGeometry(1, 1)` (section 6).

### 2.3 Materials, colours, animation

- **One** `MeshLambertMaterial({ vertexColors: true })` is shared by the four unit meshes (Picket, Sled, Bulwark,
  plate).
  - The instance colour multiplies the vertex colours, as today (`game.js:383-385`).
  - It is the same program configuration as today's trooper, so the program count does not change. This was measured:
    25 → 25.
  - It is lit by the sun, the fill and the hub's 4 pooled PointLights. Do not add lights.
- EYES uses `MeshBasicMaterial()` with instance colours, so it is unlit.
  - Alive: cyan (0.35, 0.85, 0.95).
  - Stripped Bulwark: the eye flickers, off for one tick in three, at 9 Hz.
  - Dead: hidden.
  - Exposed core: red (≤ 0.62, 0.11, 0.04), pulsing 0.75–1.0 at 1.1 Hz, ×2.5 over the first 600 ms.
  - The mock gave cyan its own `MeshBasicMaterial` and measured no new program. If a strict count shows one, share the
    bars' material instead.
- **Colour budget.** I measured "fire" pixels with the harness's own rule (R ≥ 170 and R − B ≥ 60,
  `measure.mjs:14`), counting pixels that pass with the army and fail without it (`firediff.mjs`):
  - before the strike: **15 px** (today's garrison: 6);
  - during it: 46–273 px (fire-lit units, yellow and red bars, cores, embers), against about 100 000 fire pixels.
  - The army does not pollute the column metrics. Column sheets still use `--army 0`, because units cover ground.
  - In the SC2 view the army covers **21.6 %** of the frame, shadows included. Today's garrison covers 9.7 %. That is
    the "dense wave." Section 13 lists the knob to lower it.
- **Idle and march animation.** It changes only the drawing and is a closed form of `renderTime` with a per-unit phase
  `hash(id, 0xa4)`:
  - Picket: a bob of 0.35·|sin(2π·2.4 t + φ)| u and a yaw sway of ±3°.
  - Sled: the hover bob above.
  - Bulwark: a stomp of 0.3·|sin(2π·1.1 t + φ)| u and a roll of ±1.5°.
  - While halted, the bob amplitudes drop to a third.

---

## 3. Damage model (per bomb)

All values apply at the impact tick, to the sim position of each living unit:

```
d = ground distance from the unit's centre to the impact, e = d − r_type   (distance to the footprint edge)
core:   e ≤ 20                     → 175 damage                                    [DATA: 175 per strike; radius CHOICE, survey_sc2ref §5.4]
rim:    20 < e ≤ 33                → floor(25 · (1 − (e − 20) / 13)) damage, if > 0 → knock-down (section 5)
flinch: 33 < e ≤ 50                → no damage; lean, light, scorch (drawing only)
```

| Type | r | HP | Core kill radius (centre distance) | Rim band (centre) | Result |
|---|---|---|---|---|---|
| Picket | 3 | 80 | ≤ 23 u: one bomb kills | 23–36 u, ≤ 24 damage | rims can never kill it: three rims give at most 72 < 80 |
| Flak Sled | 6 | 150 | ≤ 26 u: one bomb kills | 26–39 u | rims give at most 72 < 150 |
| Bulwark | 10 | 300 | ≤ 30 u: the 1st core leaves 125 HP (42 %, yellow); the **2nd core kills** | 30–43 u | 1 core + rims ≤ 223 < 300; it dies only to two cores |

- **Why flat.** The GIF kills light units at 6–16 u and leaves light units at 33–40 u untouched
  (`survey_sc2ref.md` §5.4). Today's falloff (75 → 0 over 50 u, `js/physics/ballistics.js:19-20`,
  `game.js:661-670`) lets units inside the 24 u ring survive and lets units outside it die. A flat core with a sharp
  edge makes the ring the truth: inside dies, outside lives.
- **Why a rim at all.** It gives near-miss survivors a reason to show a health bar and to be knocked down. The bars
  then outline each kill zone, the "missed by a hair" ring around it. It is tuned so that it never decides a kill.
  - At most three rims can overlap in the aim pattern. The S2–S3–S4 triangle has a circumradius of 25.0 u; four aims
    are never within 36 u of one point (S1–S4 is 73.6 u apart).
- **Precision invariant (testable).** Every killed unit's footprint edge is within 20 u of the aim point that killed
  it. So a killed unit always overlaps its own 24 u reticle. Probe: the worst case is 19.4 u.
- **Structures.** The army has none. The data's +225 against structures (`survey_sc2ref.md` §7) is therefore unused.
  Keep the parameter (`vsStructure: 225`) in the damage function for a later structure type.
- **Several abilities at once.** Hits simply add up. With overlapping clicks anything can die, which is correct.
- **Who applies damage.** `_detonate` (`game.js:635-658`) calls `army.onImpact(x, z, t0)` where it calls
  `_blastDamage` today (`game.js:657`). In the same tick, bombs detonate in list order, so the order of hits is
  deterministic.

---

## 4. Behaviour

### 4.1 The lane and the waves

- **Lane.** It is fixed in the world and runs along +z through x = 0. That is the default view's look-at
  (`scene.js:20`, target (0, 0), yaw 0). The march direction is +z: toward the default camera, so the wave walks
  down-screen and faces the player.
- **Wave origin.** The march moves the origin, and units sit at slot offsets around it, with their yaw on the march
  heading.
  - A wave spawns at z = −250, beyond the view's top edge (the SC2 view frames z −117 … +85 around its look-at,
    `survey_sc2ref.md` §6).
  - It approaches at 12 u/s until z = −120, then marches at **4 u/s**.
  - It despawns when its origin passes z = +260, out of view. Units simply stop being drawn there.
- **Wave 0** stands at origin (0, 0) at init, in **deploy hold**: on its layout, idling.
  - `army.release()` starts its march. The Start button (`game.js:243`) calls it.
  - The harness never presses Start. So in every capture, wave 0 sits exactly on its layout when the squadron is
    called (section 9).
- **Next wave.** The next wave spawns when all of these hold:
  - the newest wave has fewer than 45 % of its units alive, **or** its origin has passed z = +20;
  - at least 6 s have passed since the last spawn;
  - at most 2 waves are alive. A wave counts until its last unit is dead or despawned; wrecks do not count.

  At 4 u/s a wave takes about 50 s to cross the view, so the player always has a dense target in view. After a strike
  that kills more than half a wave, reinforcements appear at the top edge within about 6–17 s.
- **Pools.** A spawn takes free slots. If too few are free, the oldest wrecks are retired early with a 400 ms sink.
  If that is still not enough, the wave spawns without its rearmost slots. Pool sizes (two full waves plus one wave of
  wrecks): Picket 132, Sled 30, Bulwark 18.
- **Later waves.** They use the same generator (4.3), with the jitter salts offset by 16·n, the x mirrored on odd n,
  and the Bulwark slots jittered by ±6 u (`hash(8n + i, 0xb1 / 0xb2)`). No two waves look identical, and no
  `Math.random` is drawn.

### 4.2 States (per unit and per wave)

| State | Entered when | Behaviour (sim) | Drawn |
|---|---|---|---|
| HOLD | wave 0 at init | stays on its slot | idle sway |
| APPROACH / MARCH | spawn / after `release()` | slot = origin + offset; the origin moves at 12 / 4 u/s | gait bob |
| **HALT** (wave-wide) | an impact within **90 u** of any living unit of the wave; it lasts until the latest such impact's t0 + **3.2 s** | the origin stops; units stay on their slots | **turn to look**: the drawn yaw eases toward the latest impact over 400 ms, and back over 600 ms when the halt ends; bob amplitudes drop to a third |
| KNOCKED (Picket, Sled) | a rim hit | stays on its slot (2–3 u outward slide, drawn) | section 5 |
| **RETREAT** (Bulwark) | survives a core hit | a 3 u recoil over 250 ms, then **6 u/s for 2.4 s away from the blast**; then it holds, facing the blast; its slot offset is moved to where it stopped | plate thrown, core glowing, eye flickering, bar shown |
| DEAD | HP ≤ 0 | removed from the sim; the slot becomes a wreck | hidden until t0 + 1300, then a wreck for 12 s, then a 1.5 s sink |

- **No reaction before an impact.** The reticles do not scare anyone (`survey_sc2ref.md` §5.2). In the 1.5 s from
  the click to S1, a marching wave walks 6 u further into its rings.
- **Why the wave halts.** First, it freezes the formation, so every later ring still holds what it held at the
  click: the zig-zag keeps hitting full rings. Second, no unit walks into a burning crater: the halt (3.2 s) outlasts
  a column's fire and smoke, which clear by +2.9–3.2 s. The 90 u radius covers the whole aim pattern (all aims are
  within 60 u of the click) with a margin, so a wave halts as one body.
- **Retreat path.** The direction is straight away from the blast. If that line passes within 26 u of a column
  younger than 3 s (other than the one being fled), the direction turns ±60° away from that column (the side with the
  larger clearance). Reticles are ignored: a stripped heavy can walk into the next ring, which is the B1 beat.
  Retreating Bulwarks do not push other units (no collision).
- **After the strike.** Survivors resume the march. Dead slots stay empty, so the wave marches on with holes in it,
  and the wrecks stay behind on the ground.

### 4.3 Wave-0 layout (the harness anchor)

The layout is specified **as at the first impact**. Coordinates are u relative to the wave origin: x to the right,
z toward the camera. At the harness click (0, 0, yaw 0) they are world coordinates. The layout is seed-independent;
`probe.mjs` reproduces it exactly.

1. **Bulwarks** (fixed): B1 (−11, −12), B2 (−41, 41), B3 (34, −62), B4 (38, 12), B5 (−62, −38), B6 (62, −30).
2. **Hex grid**, spacing 16 u:
   - row r = −8 … 8 at z = −14 + 13.856·r;
   - column c = −8 … 8 at x = 16c + (r odd ? 8 : 0);
   - keep a cell only if (x/78)² + ((z + 14)/66)² ≤ 1.
3. **Jitter** with `hash` from `js/vfx/common.js:63-65` and k = (r + 16)·64 + (c + 16):
   x += (2·hash(k, 0xa1) − 1)·2.5 and z += (2·hash(k, 0xa2) − 1)·2.5. Round to 0.1 u.
4. **Drop** every cell within 16.5 u of a Bulwark.
5. **Type.** A cell is a Flak Sled if z < zFront − 20 and ((c + 2r) mod 4) = 0, where zFront is the largest jittered
   z. Every other cell is a Picket.
6. **Yaw.** Every unit faces +z, with yaw jitter (2·hash(k, 0xa3) − 1)·7°.

Result: **44 Pickets, 10 Flak Sleds, 6 Bulwarks**, all 60 in the harness's SC2 view (`wave0_layout.png`).

The Bulwark slots are what make the beats. B1 sits in the S1/S3 lens (25.9 u from S1 and 25.4 u from S3) on S1's far
side, so it is visible when stripped. Its retreat from S1 heads at S3. B4 sits in the S3/S4 lens. B2 and B3 sit on the
flanks of S2 and S5, outside every other ring. B5 and B6 are spectators.

**Census at the default click** (probe, live S5 (9.2, −59.4), harness camera; `probe_sp16.txt`):

| Bomb | t | Killed P / S / B | Rim hits (knocked down) | Bulwarks | Survivors hidden in the corridor until +1300 |
|---|---|---|---|---|---|
| S1 | 0 | 6 / 2 / 0 | 5 | B1 stripped (25.9 u, flank, visible) | 1 Picket (rim, 23.6 u) |
| S2 | +800 | 5 / 0 / 0 | 3 | B2 stripped (27.9 u, flank) | – |
| S3 | +1520 | 5 / 1 / **1** | 6 | B4 stripped (29.7 u, flank); **B1 killed** (2nd hit, 18.6 u) | – |
| S4 | +2040 | 4 / 0 / **1** | 1 | **B4 killed** (2nd hit, 24.0 u) | – |
| S5 | +3160 | 4 / 2 / 0 | 6 | B3 stripped (24.9 u, flank) | 2 Pickets (rim, 29.7 and 35.1 u) |
| **Total** | | **24 / 5 / 2 = 31 of 60** | 21 | 4 stripped, 2 of them killed | 3 |

- After the strike: 29 alive (20 Pickets, 5 Sleds, 4 Bulwarks). 16 show a bar: B2 and B3 at 125/300, and 14 rim
  survivors.
- Score 635. Untouched units standing in a corridor: **0**.
- With the wip's S5 offset (10.1, −47.3) the beats are unchanged: B3 is stripped at 28.1 u. S5 kills 6 / 2 / 0, so
  33 die in all (`probe_sp16_s5wip.txt`).

### 4.4 Optional GIF-census layout (`--army gif`)

The 11 GIF units at their census positions (`survey_sc2ref.md` §5.1), cast as our types:

- infantry #1–4 → Pickets;
- light walkers #5–6 → Flak Sleds;
- heavies #7–8 → Bulwarks;
- emplacements #9–10 → Flak Sleds;
- crystal #11 → Picket.

It is meant for side-by-side sheets against the GIF with units shown.

Our model kills 8 of 11; the GIF loses 9. There are two deliberate differences (`probe_gif.txt`):

- Heavy #7 is hit by S2 and is then 13.2 u from S4. It dies at S4, whereas in the GIF it walks off first.
- Heavy #8 survives S5 as in the GIF, but it stands in S5's corridor. So it is hidden until +1300, which falls after
  the GIF ends.

---

## 5. Reactions, deaths and wrecks (drawing only)

Everything here is a closed form of `ms = (renderTime − hit.t0)·1000`, keyed on hit records that `onImpact` stores, in
the same way as today's `_hit` (`game.js:448-456`). Nothing here moves a sim position, except the Bulwark retreat,
which the sim owns. Constants that exist today are reused with their names (`game.js:96-102`).

| Reaction | Who | Rule |
|---|---|---|
| **Kill-hide** | killed by impact k | not drawn for `0 ≤ ms < 1300` (BALL_HIDE_MS), wherever it stood. The GIF's victims vanish into the white with no death animation (`survey_sc2ref.md` §5.2). |
| **Engulf** | anyone within 18 u (BALL_HIDE_R) of a ball younger than 1300 ms | not drawn. **Exception:** a Bulwark that survived the hit stays drawn when it is not in the corridor. It is seen in the fire, stripped, as the GIF shows its heavies. |
| **Corridor shroud** | hit by impact k, still alive | not drawn while it is in the column's camera-side corridor and `ms < 1300` (section 8). It reappears already knocked down or stripped. |
| **Wreck** | killed | appears at +1300. Position: thrown outward toward the ring, to `R = d < 15 ? 15 + 7·hash(id, 3) : d + 1.5` from the aim along the blast direction; it does not move after that. Pose: Picket toppled 83° and lying (+1.2 u); Sled grounded and tilted 17°; Bulwark slumped 2.5 u into its legs and tilted 9°. Yaw jitter ±46°. Colour: from soot (0.08) to char **(0.36, 0.32, 0.31)** over 400 ms, plus ember (0.45, 0.16, 0.05)·e^(−t / 1.5 s). The eye is off. The wreck lasts **12 s**, then sinks by its height over 1.5 s. |
| **Thrown plate** | Bulwark, first core hit | over 0–650 ms it flies outward 4 → 13 u from the hull along the blast direction, peaks 9 u up, and tumbles 2.5 half-turns about its width axis. It then lies face-up (y 0.6) as debris, coloured (0.42, 0.38, 0.34), for the wreck life. |
| **Stripped** | Bulwark, alive after a core hit | exposed red core (EYES slot), flickering eye, yellow bar, retreat (4.2). The hull keeps its slate colour × 0.8 scorch. In the first mock, a full ember tint made stripped heavies look like wrecks. |
| **Knock-down** | Picket, rim hit | topples 85° away from the blast (ease-out over 180 ms), lifts 1 u while lying, and slides 2–3 u outward. It lies until +1900 ms and gets up by +2500 ms (smoothstep). |
| **Rock** | Sled, rim hit | rolls 18° away (ease-out 150 ms), skids 2.5 u, recovers by +1600 ms. |
| **Stagger** | Bulwark, rim hit | rocks back 7° on TILT_TRACK (`game.js:97`). |
| **Flinch** | 33 < e ≤ 50, not hit | leans away 30°·(1 − e/50) on TILT_TRACK (today's survivor lean, `game.js:89, 421`). |
| **Hot flash / fire light** | any unit hit or flinching | HOT_* within 30 u, LIT_* 18–40 u on the light track, unchanged (`game.js:98-99`; LIT_TRACK copies `timeline.js` LIGHT.track at `:81-84`). |
| **Scorch** | hit | colour × 0.55 per core hit on Pickets and Sleds, × 0.8 per core hit on a Bulwark, × 0.8 per rim hit; × (1 − 0.4·(1 − e/50)) per flinch. Permanent; it multiplies. |
| **Turn to look** | the whole wave, while halted | see 4.2 |

**How the deaths show where each bomb hit.**

- Victims vanish exactly inside the core.
- Their wrecks fall in an annulus 15–22 u from the aim, toward the reticle line, around the scorched centre that
  `groundFx` paints.
- Knocked-down survivors with green bars lie just outside.

The rings of the zig-zag overlap (neighbours are 40–49 u apart), so the five wreck fields merge into one erased block.
Each field still forms at its own moment, 1.3 s after its own column (`cap/wave_t4800.png`).

---

## 6. Health bars

- **Shown when (default 'damaged', SC2's default):** the unit is alive, `hp < maxHp`, and it is drawn (not hidden by
  kill-hide, engulf or shroud).
  - With the damage model, the only bars on screen belong to units that were hit and lived: the near-miss ring
    around each crater and the stripped heavies.
  - At the default click that is 16 bars after the strike.
  - The setting is `settings.healthBars = 'damaged' | 'always' | 'off'`, with **key H** to cycle it and a status line
    message. It replaces today's `'sc2'` (`game.js:109-112, 487`), which hid every bar in the SC2 view and so
    contradicts the owner.
- **Style.** A dark backing (0.05, 0.06, 0.07) at opacity 0.9, 0.5 u larger than the fill. The fill is anchored left
  and depletes from the right, as SC2's do (today's bar shrinks about its centre, `target.js:139`).
  - Colours: green (0.30, 0.85, 0.30) above 60 %, yellow (0.92, 0.80, 0.20) from 30 to 60 %, red (0.85, 0.22, 0.16)
    below 30 %.
  - Width: Picket 7 u, Sled 10 u, Bulwark 16 u. Height 1.1 u.
  - It sits 3 u above the unit's drawn top and is billboarded on `camera.quaternion`.
  - Optional SC2 touch: dark ticks every 50 HP, as extra 0.15 u instances.
- **Mesh.** One InstancedMesh, `PlaneGeometry(1, 1)`, `MeshBasicMaterial({ transparent: true, opacity: 0.9,
  depthWrite: true })` with instance colours. That is the program today's bars already use.
  - Two instances per unit: the backing, then the fill, offset 0.05 u toward the camera.
  - Capacity: 2 × 180 slots (+ ticks). `renderOrder 15` and depth write as today (`game.js:307-312`): fire in front
    of a bar covers it.
  - The 35 u / 2 s in-fire hide (`game.js:110-112, 482-503`) goes. Units in the fire are hidden anyway, and the
    stripped heavy's bar beside its column is the shot that shows the precision.
  - Measured: 1 draw call.

---

## 7. Score and HUD

- Kill: Picket 10, Flak Sled 20, Bulwark 50.
- Armour broken: +10.
- Multi-kill: +5 × kills when one bomb kills 2 or more (today's rule, `game.js:673-676`).
- The default strike scores 635.
- HUD (`index.html:20-26`): Score / **Strikes** (one per click, not five: `game.js:579` counts fighters today) /
  Bombs / Kills / Hit rate (bombs that killed / bombs).
- Combat text, outside the SC2 view only, as today (`game.js:688-692`): "+10 PICKET", "+20 FLAK SLED",
  "+50 BULWARK", "ARMOUR BROKEN +10", "MULTI-KILL ×n +m".
- No screen flash (`game.js:104-107` stays).
- Optional: "Wave n inbound" in the status line when a wave spawns.

---

## 8. Interface for the VFX layers (the contract)

No `js/vfx` layer reads units (`survey_targets.md` §10). This contract is kept by the army module alone:

1. **Input.** `army.onImpact(x, z, t0)` is called from `_detonate` with the impact's own x, z and t0, the values
   `fx.impact` receives (`game.js:638-642`). The army keeps its own list of impacts for 3 s. It never calls the hub,
   and the hub never reads the army.
2. **The fire swallows what it hits** (section 5): kill-hide for 0–1300 ms, then the wreck; engulf within 18 u. Both
   constants mirror the column's ball (BALL_HIDE_R 18, BALL_HIDE_MS 1300; `game.js:96`).
3. **No unit the bomb touched stands in front of the column's base.** For each column younger than 1300 ms, the
   *current* camera gives:
   - `t`, the ground unit vector from the column to the camera;
   - `cot φ` = (ground distance to the camera) / (camera height).

   Then, for a unit at (along, lat) = its offset projected on `t` and on its normal:

   ```
   corridor(u, col) = along > 0  &&  |lat| < 18  &&  along − r_type − h_type · cot φ < 22
   ```

   A unit hit by that impact (core or rim) and inside the corridor is not drawn.
   - The 22 u is the ball's ground reach toward the camera:
     (√((R sin φ)² + (ry cos φ)²) − y cos φ) / sin φ. For `timeline.js` COLUMN (`:26`, R 21, ry 19, y 8) this gives
     19.2 u. For the settled ball (`:33`, R 23, ry 13, y 3) it gives 22.6 u, at φ = 56°.
   - The 18 u half-width is the ball's radius. A unit whose centre is beside the ball is a flanker: it stays drawn,
     as the GIF's heavies do.
   - **The corridor lies inside core ∪ rim** for Pickets (its farthest corner is 35.2 u against a rim edge of 36 u)
     and for Sleds (37.3 against 39). So for those types, "hit" and "in the corridor" coincide except at the corners.
   - For Bulwarks there is a sliver: corridor 47 u against rim 43. An untouched Bulwark there stays drawn; the probe
     finds none at the default click.
   - Units are never hidden *before* an impact. Standing in front of a reticle is allowed: the GIF has units on the
     near halves of the rings.
4. **Scorched survivors.** Lambert materials take the hub's 4 PointLights and the LIT_* tint. Scorch is permanent.
   No unit adds a light: the light count is part of every lit program.
5. **Muted before the strike.** Unit pixels that pass the fire mask: 15 px (section 2.3). The bone colour has R − B
   ≈ 32 under the sun, below the mask's 60.
6. **Draw order.** The unit meshes and EYES are opaque (`renderOrder` 0), drawn before the fire sprites, which use
   `depthTest` true and `depthWrite` false (`sprites.js:226`). Bars are at 15 with depth write. The fighters stay at
   `PLANE_ORDER` (`aircraftFx.js:71-74, 330`).
7. **No GPU resources after init.** Every mesh, pool and bar slot is allocated in `init()`, before `_warmUpShaders`
   (`game.js:208-209`), with at least one instance visible so that `renderer.compile` sees the programs.
   - Wrecks, plates and bars are matrices and colours.
   - `mesh.count` is set to the highest live slot + 1 each frame.
8. **No flash, no combat text, no camera move in the SC2 view** (`game.js:104-107, 688-692`).
9. **Frame order.** `army.draw(renderTime, camera)` runs **after** `stage.updateCamera` (`game.js:746`), because the
   corridor and the bars need this frame's camera. Today `_drawInfantry` runs before it (`:741`) and the bars after
   it (`:748-749`).

---

## 9. Determinism, the harness and tests

### 9.1 Determinism

- **Construction.** It runs under `withRandom(mulberry32(0xa5a5), …)` (`game.js:120-124`), because three.js draws
  `Math.random` for every uuid. The game stream does not move.
- **Layout.** `common.js` `hash()` only, with fixed salts (4.3), so it is the same for every harness seed.
- **Step** (`tick()`, where the targets step today, `game.js:715-716`): the march, halts, retreats and wave
  scheduler are pure functions of the sim state and `simTime`. No `Math.random`, no wall time.
- **Draw.** Closed forms of `renderTime` and the stored hits. Gait phases come from `hash(id, …)`. Wreck offsets
  come from `hash(id, …)` and the impact's sequence number.
- **Side effect, once.** Removing the 15 buildings and 10 wanderers removes their draws from the game stream
  (`survey_targets.md` §5). That shifts the rocks, the squadron seed, `_detonate`'s scale and the decal seeds once.
  Old captures will not match pixel for pixel.

### 9.2 Harness switches (`tools/harness/capture.mjs`)

| Switch | Effect | Replaces |
|---|---|---|
| `--army 0` | `game.army.setVisible(false)`. The army is still simulated and still takes damage, so stats stay comparable. Draw calls drop by 10 (HIGH) or 6 (LOW). This is the default for column-metric sheets (`--strike k` / `--anchor`). | `--garrison 0` (`:16-18, 57-60, 230`); keep it as an alias |
| `--army 1` (default) | wave 0 on its layout (4.3) | |
| `--army gif` | `game.army.stage('gif')`: the 11-unit census layout (4.4); no respawn during the capture | |
| `--army-march 1` | `game.army.release()` before the strike: the wave marches 4 u/s into the rings | |

- **Ready check** (`capture.mjs:215`, `perf.mjs:145`): it waits for `game.healthBars` today. Change it to
  `game.army && game.army.ready`, and keep `get healthBars()` on `Game` returning the bar mesh owner until both tools
  change.
- **Meta.** Add `army: game.army.census()`: the mode, per bomb {kills by type, rim hits, stripped, hidden}, alive,
  wounded and score. A sheet then reads together with its numbers.
- **The click.** The harness clicks (0, 0) at yaw 0 (`capture.mjs:237`), which is wave 0's origin. The squadron
  camera looks at click − GC (`:236, 243`). All 60 units are in view.

### 9.3 Node test `tools/test_army.mjs`

It imports a **pure module, `js/entities/armyModel.js`**, with no THREE: the types, the damage function, the layout
generators, the corridor predicate and the step and scheduler functions. `js/entities/army.js` (the meshes, drawing and
bars) imports it too. This follows the planner split proposed in `survey_gameplay.md` §6. The test exits 1 on failure.

1. **Damage.**
   - The core and rim thresholds for each type.
   - On a 0.5 u grid over the aim pattern, the sum of rims a Picket can take is below 80, and below 150 for a Sled.
   - A Bulwark dies only to two cores.
2. **Precision.** Every kill's footprint edge is within 20 u of its own aim.
3. **Census.** The default click on wave 0 gives exactly the table in 4.3:
   - kills per bomb [8, 5, 7, 5, 6], by type 24 / 5 / 2;
   - B1 dies at S3 and B4 at S4; B2 and B3 survive at 125/300;
   - with the wip's S5: 33 killed.
4. **Corridor.** At φ = 56°, on a grid, corridor ⊆ core ∪ rim for Pickets and Sleds. At the default click, no
   untouched unit is in a corridor.
5. **Determinism.** With `Math.random` stubbed to throw, two runs of a 60 s scenario (the default click, then a click
   every 10 s) are deep-equal.
6. **Respawn.** In a 180 s run with a strike every 10 s:
   - from 15 s on there are at least 20 living units within the default view's ground box;
   - pools are never exceeded;
   - no retreating Bulwark comes within 18 u of a column younger than 3 s, other than the one it fled.

Browser check, next to the ability's own check (`survey_gameplay.md` §6): one harness capture asserts:

- the census in the meta equals the node test's;
- no page errors;
- programs unchanged;
- draw calls with the army minus `--army 0` are 10 in HIGH and 6 in LOW.

---

## 10. Performance

Measured with the mock: HIGH and LOW, squadron, SC2 camera, seed 1. Values are the meta `calls` per frame.

| Run | −1500 | 0 | +200 | +800 | +1600 | +3600 |
|---|---|---|---|---|---|---|
| army, HIGH | 36 | 47 | 50 | 51 | 48 | 35 |
| no units, HIGH | 26 | 37 | 40 | 41 | 38 | 25 |
| army, LOW | 25 | 31 | 32 | 33 | 32 | 24 |
| no units, LOW | 19 | 25 | 26 | 27 | 26 | 18 |
| today's live tree, HIGH (`survey_targets.md` §3) | 45 | 56 | 59 (+200) | – | – | 44 (+3500) |

- **The army costs exactly the designed count.**
  - HIGH: 4 lit meshes × 2 (colour and shadow pass), plus EYES 1, plus BARS 1 = **10**.
  - LOW: no shadow pass, so **6**.
  - It does not depend on the unit count.
- **Against today's targets.** In HIGH the army saves 9 calls (36 against 45 before a strike, 51 against about 60 at
  the peak). In LOW it costs about 3 more than today's 3 visible target meshes. That is still well inside the
  squadron budget of 85 calls (`survey_gameplay.md` §4, `perf.mjs:38`).
- **Programs:** 25 → 25 in every run. **Page errors:** 0.
- **CPU.** The mock recomputes every unit's hits from scratch each frame and allocates objects; even so it averages
  **0.13 ms per frame** on LOW (max 2.4 ms, one GC spike; `cap/lowt_meta.json`). The real module keeps the hit
  records and allocates nothing per frame. Budget: ≤ 0.3 ms per frame at 180 slots.
- **GPU.**
  - Per wave: 44 × 168 + 10 × 144 + 6 × (288 + 60) + 66 × 12 ≈ **11.7k triangles**. HIGH doubles this in the shadow
    pass.
  - Instance uploads are about 200 matrices and colours per frame (under 20 KB).
  - LOW is unaffected in practice.
  - Optional LOW saving: skip EYES on LOW (−1 call). I do not recommend it: the eyes are the army's character.

---

## 11. Originality check

The game and its user-facing text must not contain StarCraft unit or character names (owner rule). The comparison
below names them only to show distance. Do not copy these names into code or the UI. No asset is extracted or added:
every unit is built from boxes at init.

| Our unit | Nearest StarCraft role | Why it is not a look-alike |
|---|---|---|
| **Picket**, a reverse-jointed biped robot with an arm gun | the GIF's light melee infantry; Terran powered-armour infantry | Not humanoid and not organic. It has no armour suit, shoulder pauldrons, energy blades or psionic glow. It is a bird-legged machine with a flat sensor head and a single slit. SC2 has no small bipedal robot (its small machines float, roll or walk on four legs). The chicken-walker is a genre-wide trope with no single owner. |
| **Flak Sled**, a slab hull on twin pontoons with twin up-tilted AA barrels | the GIF's four-legged light walkers with anti-air beams; the campaign's hover tank | It has no legs, no spherical or egg body and no beam emitter. Unlike the sleek rail-gun hover tank, it is a boxy hexagonal deck with a self-propelled-AA turret: a generic real-world AA layout. |
| **Bulwark**, a six-legged armoured hull with a detachable three-panel shield-wall | the GIF's heavy walkers (four-legged, twin side cannons, survive one hit with a pale energy shell) | It has six stocky piston legs, not four, and a single deck cannon, not twin side cannons. Above all, it **survives through an ablative plate that is torn off and lies on the ground**, not an energy-shell effect. Its "wounded" state is an exposed red core. |
| Faction look | gold-and-blue armour with crystals; organic carapace; red team-colour armour | slate grey with bone panels and cold cyan slits: an industrial machine army. No gold, no crystals, no organics, no psionic effects, no spiky round turrets. |
| Names | – | Picket, Flak Sled, Bulwark: plain military words. I checked them against the StarCraft II unit lists I know (melee, campaign and co-op), and none is a StarCraft unit or character name. "Trooper" (today's internal word, `game.js:70-78`) is the name of a co-op unit and must not appear in user-facing text. |
| Behaviour | – | Waves, halting, turning to look and knock-downs are generic RTS staging. The GIF's anti-air fire is not copied. |

---

## 12. Implementation map

| File | Change |
|---|---|
| `js/entities/armyModel.js` (new, pure) | `TYPES` (2.1), `damage(type, e)` (3), `waveLayout(n)` and `gifLayout()` (4.3, 4.4), `corridor(...)` (8), `stepArmy(state, simTime)` and the wave scheduler (4.1-4.2); imports only `js/vfx/common.js` (`hash`, `mulberry32`, `key`, `sstep`) |
| `js/entities/army.js` (new) | the geometry builders (2.2), 4 lit InstancedMeshes plus EYES plus BARS, `onImpact`, `draw(renderTime, camera)`, `setVisible`, `stage`, `release`, `census`, `ready` |
| `js/entities/target.js` | removed (Target, HealthBars, `concreteMaterial` user) |
| `js/core/game.js` | `import` at `:28`. `BUILDINGS/INFANTRY` (`:34`) go. `GARRISON_*` and `TROOPER_*` (`:46-79, 127-158`) go. The hit-reaction constants (`:85-102`) move to `army.js`. `_spawnTargets`, `_spawnGarrison`, `_buildInfantryMesh`, `_drawInfantry`, `_recordHit`, `_stepGarrison`, `_char`, `_filterBars` (`:299-503`) are replaced by `this.army = new Army(this)` in `init()` before `_warmUpShaders` (`:208`). `_blastDamage`/`onKill` (`:661-686`) become `army.onImpact` plus score. `tick()` (`:715-716`) calls `army.step`. `_frame` (`:740-741, 748-749`) calls `army.draw` after `updateCamera`. Settings (`:169-170`): `healthBars: 'damaged'`, `showArmy`; `showGarrison` goes. Key H is added in `_bindUI`. Start button (`:243`) calls `army.release()`. |
| `js/core/ground.js` | `addRocks(avoid)` (`:624`) needs a new avoid list: discs of r 90 every 40 u along the lane, from z −260 to +260, so no boulder stands among the units. `concreteMaterial` loses its only user. |
| `js/physics/ballistics.js` | `BLAST_RADIUS`/`MAX_DAMAGE` (`:19-20`) are no longer read for damage. Effects' 'blast' reticle (`effects.js:330`) goes with single strikes. |
| `js/core/hud.js`, `index.html`, `css/styles.css` | Strikes label, combat-text strings, start-screen text (no StarCraft names), the H key hint. |
| `tools/harness/capture.mjs`, `perf.mjs`, `measure.mjs` | `--army`, `--army-march`, the ready check, census in the meta, the `measure.mjs:94` note (9.2); a perf budget for the army: ≤ 10 calls HIGH, ≤ 6 LOW |
| `tools/test_army.mjs` (new) | 9.3 |
| cache-busters | `army.js?v=1` and `armyModel.js?v=1` imports in `game.js`; bump `main.js?v=` (`index.html:13`) |

---

## 13. Risks, open choices and knobs

1. **Busy frame.** The wave covers about 22 % of the SC2 frame, twice today's garrison. The fire stays clearly the
   loudest element (sheet), but the judges should look at it. Knobs:
   - hex spacing 16 → 18 u (about 48 units);
   - Bulwarks 6 → 4;
   - darker bone (0x6c6a5e).

   Each one keeps every beat except the B5/B6 spectators. Re-run `probe.mjs --sp=18` to check.
2. **The engulf rule changes.** Today every unit within 18 u is hidden (judged fix I2, `survey_vfx.md` §7). This
   proposal keeps that for everyone except surviving Bulwarks on the far side and flanks, which are seen in the fire
   as the GIF's heavies are. If the judges prefer the old look, drop the exception: the B1 and B4 beats remain, but
   their strip moment becomes invisible.
3. **The corridor uses the current camera.** An orbit during the 1.3 s ball can pop a unit in or out. This is rare,
   and the camera never moves in the SC2 view.
4. **The anchor layout depends on the aim pattern.** If `SQUAD_OFFSETS` change (one exported constant should feed all
   copies, `survey_gameplay.md` §4 item 6), re-run the probe. The B1 and B4 lens beats need neighbouring aims within
   60 u of each other.
5. **The click-to-impact latency only matters with `--army-march 1`.** Without it, wave 0 holds. With it, the drift
   is 4 u/s × latency (6 u at 1.5 s; 20 u at today's 5.05 s).
6. **Bars on 1-HP scratches** are avoided by flooring rim damage (3). With 'always' every unit shows a bar, which is
   noisy in a 60-unit wave; 'damaged' is the default for that reason.
7. **Optional, not asked for by the owner:**
   - Flak Sleds tracking the fighters with their barrels: drawing only, 0 calls if the whole sled yaws; it needs a
     turret mesh (+2 calls) to turn only the turret;
   - harmless anti-air tracers;
   - a "Breached" counter for units that leave the lane.
