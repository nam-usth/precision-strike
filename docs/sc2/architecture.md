# SC2 Precision Strike VFX: architecture

Revision 2, 2026-11-15. It replaces the 2026-11-14 draft, which modelled a fireball stretched along the
flight line, a camera shake and a screen flash. The GIF and the model data show something else: a
**world-vertical fire column**, no shake and no screen flash. The numbers in this document come from
`docs/sc2/gif_impact.md`, `gif_impact_column.md`, `gif_aftermath.md` and `m3_layers.md`; read the
section of those files named for your layer. The code facts were checked against the tree in
`backup_before_sc2_vfx_2026-11-14.zip` (code files dated 2026-10-31, harness 2026-11-14).

Work happens in two phases.

- **Phase 0: one INTEGRATION agent, alone.** It makes every edit to shared files (section 11) and writes
  the hub, the shared modules, the stubs and the harness flags. It then checks that the game runs and
  the tests pass. After phase 0, the hub, `common.js`, the stubs and every shared file are frozen.
- **Phase 1: six builders at once.** Each builder owns a disjoint set of files (section 1) and replaces a
  stub with the real code. Nobody edits a file they do not own.

---

## 0. Ground rules for every agent

1. **One owner per file; there is no git.** Edit only the files your role owns. If you need a change in
   a file you do not own, write it under "Requests" in your notes file `docs/sc2/<role>.md` and work
   around it until the orchestrator relays the request.
2. **Publish only green files.** Edit a working copy `<name>.wip.js` next to the real file and test it
   with the harness flag `--swap <real>=<wip>` (section 12). Copy it over the real file only after a
   green run, both alone (`--fxonly <your layer>`) and with every layer on. Every agent loads every
   published file, so a broken published file breaks everyone's runs.
3. **Physics, flight paths, release solver and damage do not change** (section 9). Both node tests must
   print `PASS`.
4. **No `Math.random()` in any `js/vfx/*` file.** Use `hash(ev.seed, i)` from `common.js`. Gameplay draws
   from `Math.random` (the harness seeds it). A layer that draws from it moves the next aircraft and the
   infantry, so the scene would change whenever a layer is switched on or off.
5. **No wall clock in anything drawn.** No `performance.now()`, `Date.now()`, `setTimeout`, CSS
   transitions, AudioContext time, and no `dt` accumulated over frames. Everything drawn is a function
   of the render time `t` and the event's `t0` (section 4.2). `performance.now()` may only time your own
   code for `stats()`.
6. **No GPU resource is created after init.** Do not call `new THREE.*Material`, or create a texture,
   geometry, light or mesh, in `impact()`, `release()`, `spawn()`, `step()` or `update()`. Do not set
   `material.needsUpdate`, do not change `defines`, and do not change the number of lights during play.
   Create everything in `createLayer()`; the warm-up compiles it (section 4.4).
7. **Imports.** Layers import only `./common.js` and `./timeline.js`. The ground layer may also import
   `../core/ground.js`, which the same role owns. Everything else arrives through `ctx`. Never put a
   query string on a module import, because `./a.js?v=2` and `./a.js` are two module instances. Both
   servers (`tools/serve.mjs` and the harness) send `Cache-Control: no-store`.
8. **Colours are display-referred.** The renderer does no sRGB conversion. A GIF colour (0–255) divided
   by 255 is the value to write, as long as every channel is under 0.9. Values above about 0.85 bloom
   (section 10).
9. **Units.** World units (1 u ≈ 1 m; 1 SC2 model unit = 10 u, `MODEL_SCALE`). Seconds in code;
   milliseconds only in key tracks.
10. **English** in code, comments and notes.

### The look rules every layer obeys (the "frightening precision")

From the analysts' "what makes it scary" sections:

1. **Instant onset.** At ms = 0 the column is already at ≥ 90 % of its size and fully white. No impact
   layer fades or grows in over more than 40 ms. Only soot (from +160 ms) and cinders (from +320 ms) start
   later.
2. **No camera shake** (0 px in all 109 GIF frame pairs) and **no full-screen flash** (the ground beyond
   150 GIF px is unchanged). The light is local: an orange ground glow 40–60 u in radius.
3. **White comes from chroma, not from huge values.** Use near-equal channels at 1.2–2.0. Values of 4
   or more spread a bloom halo over 1/8 of the screen, which SC2 does not show: its white-to-orange edge
   is 8–16 GIF px wide.
4. **Every strike looks the same.** Do not scale by `ev.scale`. Seeded detail is the only variation.
5. **Hard edges.** Spokes, the decal edge and the dark crust are 1–2 px soft at the harness `sc2` camera.
6. **The outline holds.** The column keeps its silhouette to +600 ms and longer; only its colour changes
   until about +1.2 s.

---

## 1. Module layout and owners

New code lives in `js/vfx/`. "Stub" means that INTEGRATION writes a minimal working version in phase 0,
with the final exports and signatures. The owner then replaces its insides without changing them.

| File | Owner | After phase 0 | Contents |
|---|---|---|---|
| `js/vfx/strikeFx.js` | INTEGRATION | frozen | the hub: loads the layers, fans out events, frame lifecycle, light pool, legacy switch-off |
| `js/vfx/common.js` | INTEGRATION | frozen | constants `MODE BATCH BATCH_CAP PIECE CELL RAMP RAMP_OWNER`, `hash`, `key`, closed-form motion helpers |
| `js/vfx/timeline.js` | INTEGRATION | seeded; only the orchestrator edits it later | shared SC2 tracks: column shape, heat, light, decal timing, cadence, default ramps |
| `js/vfx/stub/sprites0.js`, `js/vfx/stub/textures0.js` | INTEGRATION | frozen | reference stubs; any builder can swap them in (section 12) |
| `js/vfx/textures.js` | TEXTURES | stub | procedural atlas of 96 cells (64 flipbook frames and 32 others) plus the colour ramps |
| `tools/atlas-view.html`, `tools/harness/atlas.mjs` | TEXTURES | new | a page that draws the atlas; a headless dump of it to PNG |
| `js/vfx/sprites.js` | SPRITES | stub | the sprite engine: 4 batches, one shader, sorting, flipbooks, ramps, cover blend |
| `tools/sprites-bench.html` | SPRITES | new | fixed-camera page with every mode, blend and flipbook |
| `js/vfx/impactCore.js` | CORE | stub layer `core` | light, light rays, fire-tail starburst, shock ring, sparks, rock debris and trails |
| `js/vfx/column.js` | COLUMN | stub layer `column` | the fire column (four flipbook emitters), its cooling, the dark smoke ring, the dead-column smoke, the napalm ground fire |
| `js/vfx/groundFx.js` | GROUND | stub layer `ground` | blast mark: spokes, crater glow, soot, static cinders |
| `js/core/ground.js` | GROUND | `THEME` export added | desert / badlands terrain theme |
| `assets/textures/desert_*.png`, `tools/gen-desert.mjs` | GROUND | new, optional | ground maps generated with Node |
| `js/vfx/aircraftFx.js` | AIRCRAFT | stub layer `aircraft` | engine pearls and glow, blue-white warp in/out, bomb look |
| `js/vfx/cameraFx.js` | AIRCRAFT | stub layer `camera` | SC2 default view; owns the shake piece and does not shake |
| `js/entities/squadron.js` | AIRCRAFT | working stub | a squadron with the GIF's cadence |
| `js/core/audio.js` | AIRCRAFT | unchanged API | a heavier boom; optional warp and fly-by sounds |
| `docs/sc2/<role>.md` | each role, its own | new | notes, measurements, requests |

The task brief called the column role "billows and smoke"; the file is `column.js` because the GIF and
`m3_layers.md` show that all four billow emitters build one column. One owner for the whole column keeps
its silhouette and its bottom-up cooling consistent.

**Shared files**, edited only by INTEGRATION in phase 0 (the exact edits are in section 11):
`js/core/game.js`, `js/entities/aircraft.js`, `js/entities/bomb.js`, `js/core/scene.js`,
`js/core/post.js`, `js/core/ground.js` (the `THEME` export only), `index.html`,
`tools/harness/capture.mjs`, `README.md`, `CHANGES.md`.

**Frozen for everyone:** `js/physics/ballistics.js`, `js/entities/flightPaths.js`,
`js/entities/effects.js`, `js/entities/target.js`, `js/core/vfx.js`, `js/core/assets.js`,
`js/core/hud.js`, `js/core/sky-light.js`, `js/main.js`, `tools/test_*.mjs`, `tools/bench_*.js`,
`vfx-preview.html` (it imports `js/core/vfx.js`, so that file's API stays as it is).

---

## 2. The effect, layer by layer

SC2's ground impact is entirely the Explosion model (`m3_layers.md` section 2). Every layer starts at
33 ms in model time, which is 0 ms here. Sizes are in game units at `K = 1` (section 5.2).

| What | SC2 source | Owner | Batch | Window (ms) | Key numbers |
|---|---|---|---|---|---|
| Main column, white-hot then dark-rimmed | M3 P0 (Storm_FB_ExplosionTest, emissive ×5) | COLUMN | VOLUME | 0–2700 | ~45 sprites in a cylinder r 5.2, y 4.6–35, 15→21 u wide, rise 10–40 u/s with drag 2; flipbook 0→end over life |
| Orange cauliflower billows | M3 P3 (FumeFX, emissive ×3) | COLUMN | VOLUME | 0–2200 | ~37 sprites, r 3.4, y 0–36, 5–15 → 10–20 u wide; pop out 6–9 u in 0.25 s, then hang |
| Hot centre of the column | M3 P8 | COLUMN | VOLUME | 0–1130 | ~17 sprites, r 1, y 4–22, straight up 6–9 u |
| Fat base of the column | M3 P10 | COLUMN | VOLUME | 0–2030 | 40 sprites from a ring r 4.5–5.4, y 2–5, radial, at rest r 10.5–14; 5–15 → 20–30 u |
| Dark smoke ring at the base | M3 P1 (smokeLit, grey 0.30) | COLUMN | VOLUME | 0–3030 | 40 puffs radial at 79–100 u/s, drag 6, stop at r 13–17 by 0.5 s; rise to 12.5 u at 2 s; 8–15 → 35–45 u |
| Dead column turns to opaque smoke and clears | GIF (`gif_aftermath.md` section 2) | COLUMN | VOLUME | 1520–3200 | (55, 50, 47), clears 0.50 → 1.04 of ground luminance by +3200 |
| Napalm ground fire (when napalm is on) | M3 Fire model | COLUMN | VOLUME | `ev.burnSec` | patch r 17–25 u; flames 6–11 u tall; smoke to 35 u. Not in the GIF: low priority |
| Orange point light | M3 light, #FF6C00 | CORE | light pool | 0–1366 | y 13.2, falloff to 0 at 40 u; 3 → 2.6 (333) → 1.5 (700) → 0 (1366) |
| Vertical light rays | M3 P5 (SmokeTail1, additive); GIF | CORE | GLOW | 0–320 | 3–6 bright shafts (M3 has 40 faint ones) from a ring r 8–10, 44–88 u long; GIF luminance ×1.5 to +120, ×1.2 at +240, gone by +320 |
| Fire-tail starburst | M3 P7 (FireStreak7, drawn over everything) | CORE | SPARK | 0–830 | 40 streaks radial at 47–95 u/s, drag 1; 1.1–1.7 u wide, 17–26 u long; white ↔ red (215, 49, 49) |
| Ground shock ring | M3 P2 | CORE | GROUND | 0–580 | 1 flat ring 13 → 45 u; white α 0.69 → steel blue (69, 110, 195) |
| Sparks / rim needles | M3 P4 (×12 emissive); GIF needles | CORE | SPARK | 0–2500 | 40 sparks at 150–180 u/s within a 72° cone, drag 5.5, gravity 144 u/s², bounce 1, friction 0.67; 0.5–0.9 u wide, stretch 2 |
| Rock debris and glowing trails | M3 P6, P9 | CORE | SPARK | 0–7000 | 25 chips at 250–350 u/s within ±22° of vertical, drag 1.5, gravity 200; peak 73–119 u; dotted trails on 10 of them until 433 ms |
| Pre-impact pop (optional) | GIF S4, f66 | CORE | GLOW | −40–0 | white 15 × 13 GIF px at the impact point plus the ground glow; uses `ReleaseEvent.impact` |
| Blast mark | M3 projector, 55 × 55 u, alpha ×4 | GROUND | own decal mesh | 0–27800 | fade in 0.8 s, hold 15 s, fade out 12 s; hard spiky edge |
| Dark radial spokes | GIF | GROUND | decal | from 0 | 14–20 spokes, 7–17 u past the column base, 1.5–3 u wide, (60, 40, 25); they become the soot's spiky edge |
| Crater glow | M3 Storm_CraterSplat emissive | GROUND | decal | 0–2000 | ×2 at 0, falling linearly to 0 at 2000 |
| Soot (low weight, by owner direction) | GIF | GROUND | decal | 160 → end | hidden under the column until the base dims (+900); core luminance ratio measured at 0.25–0.32; build it lighter |
| Static cinders | GIF | GROUND | decal or SPARK | 320 → 3000+ | 20–25 dots 0.5–1.5 u, (175, 128, 102), 15–40 u from the base; they do not move |
| Engine pearls | fighter jets3, 35/s per engine | AIRCRAFT | SPARK | in flight | world-space puffs, life 0.2–0.25 s, 3.7–4.5 → 2.4–3.7 u, white → (244, 84, 84); about 5–6 alive per engine |
| Engine glow | fighter jets glow, 10/s | AIRCRAFT | GLOW | in flight | 4.2 → 6.6 → 1.4 u, life 0.25–0.35 s |
| Blue-white warp in / out | GIF only (in no model) | AIRCRAFT | GLOW | at appear / vanish | blue-white sparkle; the aircraft is hidden outside the warp window |
| Bomb | M3: no particles, no trail | AIRCRAFT | – | – | look of the bomb model only |

Not built in this round: the refraction ring (M3, 0–333 ms; it needs a distortion pass that `post.js`
does not have), the per-unit burn (M3 Impact model), and the Protoss units and map art.

---

## 3. The hub: `js/vfx/strikeFx.js` (INTEGRATION)

`game.js` loads the hub with a dynamic `import()` inside `try/catch`. If the import or `init()` throws,
`game.fx` stays `null`, the error goes to `console.error` (so the harness exits 1) and the old effects run
as before. The hub refuses to start without WebGL2 (`renderer.capabilities.isWebGL2`).

```js
import * as C from './common.js';
import * as TL from './timeline.js';
import { flyToGround } from '../physics/ballistics.js';   // read-only: predicts the impact at release

// name -> module, loaded in this order
const LAYERS = [['core', './impactCore.js'], ['column', './column.js'], ['ground', './groundFx.js'],
                ['aircraft', './aircraftFx.js'], ['camera', './cameraFx.js']];

export class StrikeFX {
    constructor(game)                  // no GPU work; takes over game.vfx's 4 PointLights (section 4.6)
    async init()                       // section 3.1
    // events: called by game.js inside game.tick(); they only record data
    impact(info)                       // -> ImpactEvent (section 4.1)
    release(info)                      // -> ReleaseEvent
    spawn(info)                        // -> SpawnEvent
    step(simTime)                      // end of every tick: each layer's step(simTime)
    // frame
    update(renderTime)                 // after stage.updateCamera(), before stage.render()
    warmUp(renderer, scene, camera)    // first thing in game._warmUpShaders()
    endWarmUp()                        // last thing in it
    // settings
    setQuality(q)                      // 'HIGH' | 'LOW'
    setNapalm(on)
    enable(name, on)                   // run-time A/B from the console; off calls the layer's disable()
    owns(piece)                        // true: a live, enabled layer lists this legacy piece in its replaces
    stats()                            // { ms, layers: {name: ms}, sprites: {...}, lights, dead: [...], loaded: [...] }
    get loaded()                       // names of the layers that loaded
    firstImpactT0                      // t0 of the first impact since load (harness meta); null before
}
```

### 3.1 `init()`

1. Read the flags (section 3.3).
2. Import every enabled layer module (`import()`, each in its own `try/catch`; a failure is logged with
   `console.error('StrikeFX: layer <name> did not load', e)` and the layer is skipped). Layers that the
   flags exclude are not imported at all.
3. Collect the ramp rows. Start from `TL.RAMPS` and let each loaded module's optional export
   `RAMPS = { [RAMP.X]: stops }` override the rows that `RAMP_OWNER` assigns to it. A row claimed by
   the wrong module is ignored, with a `console.warn`.
4. `this.atlas = await (await import('./textures.js')).buildAtlas(renderer, { ramps })`. If this throws,
   log it and use the stub `./stub/textures0.js`.
5. `this.sprites = new (await import('./sprites.js')).SpriteEngine({ THREE, scene, renderer, atlas, quality,
   hdr })`. If this throws, log it and use `./stub/sprites0.js`. If that throws too, `init()` throws.
6. Build `ctx` (section 3.4), then call each module's `createLayer(ctx)` in `try/catch` and set
   `layer.name`.
7. Install the legacy guards (section 4.6).

### 3.2 Calling layers

Every call into a layer goes through one wrapper. The first throw marks the layer dead for the session
and logs the stack once. Its sprites vanish from the next frame on, because the batches are rebuilt
every frame.

```js
_call(layer, fn, ...args) {
    if (!layer[fn] || layer.dead || !layer.on) return;
    try { layer[fn](...args); }
    catch (e) { layer.dead = true; console.error(`StrikeFX: ${layer.name}.${fn} threw`, e); try { layer.disable?.(); } catch {} }
}
```

`update(t)`:

```
frame = { t, dt: max(0, t − lastT), camera, quality, lod, hdr: stage.post.hdr,
          viewH: drawing-buffer height (px), pxK: viewH / (2·tan(fov/2)) }   // pixels = pxK · size / depth
camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
sprites.begin(t)
for each layer: _call(layer, 'update', t, frame)          // timed for stats
lights.update(t); exposure punches -> stage.post.exposure
legacy visibility (section 4.6)
sprites.end(camera)                                        // sort + upload
```

### 3.3 Isolation flags

They are read once at `init()` from `window.__fx` (the harness sets it before any page script runs) or
from the URL (`?fx=core,column&fxoff=ground&fxlegacy=1`).

- `__fx.only = ['core', 'column']`: only these layers load.
- `__fx.off = ['ground']`: these layers do not load.
- `__fx.legacy = true`: `game.js` does not create the hub at all, so the old effect runs exactly as it
  did, for A/B.

`fx.enable(name, on)` switches a loaded layer at run time (browser console). Switching it off calls its
`disable()` once, so it can undo what it did to entities (for example make a hidden aircraft visible
again), and gives its legacy pieces back.

### 3.4 `ctx`, the only thing a layer receives

```js
ctx = {
    THREE, game, stage, scene, renderer,
    camera,                          // stage.camera
    sprites,                         // SpriteEngine (section 6)
    atlas,                           // { texture, ramps, cols: 8, rows: 12, cellPx: 256 }
    C,                               // common.js namespace (the same module layers import)
    TL,                              // timeline.js namespace
    quality: 'HIGH', lod: 1,         // LOW: 'LOW', 0.5; updated before layers get setQuality
    hdr: true,                       // stage.post.hdr, refreshed every frame
    simTime: () => game._simTime,
    lights: {                        // the pool of 4 PointLights (section 4.3)
        flash({ x, y, z, color, peak, dist, t0, track, flicker = 0, tag = '' }),   // -> handle
        stop(tag),
    },
    punch({ t0, exposure }),         // optional: [[ms, k], ...] multiplies stage.post.exposure (SC2 needs none)
    shake(amount),                   // the original stage.addShake (SC2 needs none)
};
```

`lights.flash`: the intensity at render time `t` is `peak * key(track, (t − t0)·1000)`. When `flicker`
is set, it is also multiplied by `1 − flicker·(0.25 − 0.2·sin(age·20) − 0.1·hash(frameIndex))`. A light
is free again after the last key of its track. With all 4 busy, a new flash takes the light with the
lowest current intensity. Idle lights sit at intensity 0 and y = −1000.

---

## 4. Data, time, pools, warm-up, quality, legacy

### 4.1 Events

The hub builds each event; the same object goes to every layer. Treat it as read-only.

```js
ImpactEvent = {
    id,                    // 0, 1, 2 ... since page load
    seed,                  // hashInt(id + 1): the root of every per-impact choice
    t0,                    // s, sim time of the hit inside its tick (section 4.2)
    x, y: 0, z, pos,       // pos: THREE.Vector3(x, 0, z), the interpolated ground hit
    vel: { x, y, z },      // bomb velocity at impact, u/s (= u/tick × 60)
    speed, dir,            // |vel| (u/s); vel / speed
    fwd: { x, y: 0, z },   // horizontal heading, unit
    side: { x, y: 0, z },  // (−fwd.z, 0, fwd.x)
    heading,               // atan2(vel.z, vel.x), rad
    dip,                   // atan2(−vel.y, |vel.xz|), rad
    scale,                 // 0.9–1.2 from game._detonate; SC2 strikes are identical: do not size by it
    technique,             // 'level' | 'dive-level' | 'dive-glide' | 'toss'
    squad,                 // { id, index, count } or null
    napalm, burnSec,       // napalm on? how long it burns (NAPALM_BURN_SEC = 3)
}
ReleaseEvent = { id, seed, t0, aircraft, bomb, pos: {x,y,z}, vel: {x,y,z} (u/s), fwd, technique, squad,
                 impact: { x, z, t0 } }   // predicted with flyToGround: the same integrator, so it is exact
SpawnEvent   = { id, seed, t0, aircraft, technique, squad }
```

Live objects that layers may read: `aircraft.object` (a Group, in its drawn pose; read it in
`update()`), `aircraft.pos/prevPos/quat/prevQuat` (tick state; read them in `step()`),
`aircraft.released`, `aircraft.mover` (`speed`, `position(out, ahead)`), `aircraft.path`
(`points`, `releaseIndex`, `releaseTick`), `aircraft.flameGlow/flameCore`, `aircraft.impactTick`;
`bomb.object`, `bomb.body` (`x y z vx vy vz`, u/tick), `bomb.laser`; `game.aircraft`, `game.bombs`.
Never write a physics field. A layer may set `visible` on these objects (a cosmetic change only), and
must restore it in `disable()`.

### 4.2 Time

- `game._simTime` (s) is the time at the end of the last tick. A new getter `game.simTime` returns it.
- During a tick, `_simTime` still holds the **start** of that tick. The hub stamps events as follows:
  - impact: `t0 = _simTime + frac/60`, where `frac` (0..1) is where inside the tick the bomb crossed
    y = 0 (`Bomb.step()` returns it after the phase-0 edit);
  - release: `t0 = _simTime + 1/60` (the aircraft reaches the release vertex at the end of the tick);
  - spawn: `t0 = _simTime`.
- `renderTime = _simTime − 1/60 + alpha/60` is the moment being drawn; aircraft and bombs are drawn at
  that same moment.
- **A layer draws from `ms = max(0, (t − ev.t0)·1000)`.** An event exists only after the tick that made
  it, so it can be drawn at most one tick early. That is the GIF's "light leads the fire by one frame",
  and it avoids a blank frame between the bomb vanishing and the fire appearing.
- **No state that integrates over frames.** Positions come from closed forms in `(ev, ms)`
  (`common.js` has the drag and gravity helpers). Two things may keep history: samples stamped with
  sim time in `step()` (engine pearls), and per-particle constants computed once in `impact()` (for
  example the time a spark first hits the ground).
- Pausing works for free: no `_frame` call means nothing changes. In a hidden tab `dt` is clamped to
  100 ms and the simulation runs at most 5 ticks per frame, and the effect follows the simulation.
- The harness drives `_frame` with synthetic 60 Hz timestamps (`rAF` stubbed, `Math.random` seeded), so two
  captures of the same scene give the same pixels. After the phase-0 harness edit, the frame labelled
  `ms` has an effect age of `(round(ms·0.06) + 1 − frac)/60` s, which is 0–17 ms after the label.
  `<prefix>_meta.json` records the exact `age` of every frame. GIF frames are 40 ms apart, and the GIF's
  "+0" frame came 0–40 ms after the impact.

### 4.3 Pools, draw calls, programs, cost

Measured before any change (harness, one Level strike, +1000 ms): **58 draw calls, 23 programs**.

| Pool | Size | Notes |
|---|---|---|
| GROUND / VOLUME / GLOW / SPARK sprite batches | 256 / 2048 / 1024 / 4096 (`BATCH_CAP`) | fixed; overflow is dropped and counted in `stats().dropped` |
| decal instances (GROUND layer) | 32 | the oldest is recycled |
| point lights | 4 | `game.vfx`'s lights, taken over by the hub; the light count never changes |

Sprite budgets per strike on HIGH (LOW: half the count, section 4.5):

| Layer | GROUND | VOLUME | GLOW | SPARK |
|---|---|---|---|---|
| core | ≤ 4 | 0 | ≤ 60 | ≤ 500 (tails 40, sparks 40, rocks 25, trail dots ≤ 384) |
| column | 0 | ≤ 260 (+ ≤ 120 with napalm) | ≤ 10 | 0 |
| ground | 0 (own mesh) | 0 | 0 | ≤ 30 (if the cinders are sprites) |
| aircraft, per aircraft | 0 | 0 | ≤ 20 | ≤ 40 |

- **Draw calls.** The new code adds at most 4 (sprite batches; an empty batch is hidden and costs 0) plus
  1 (decals). Hiding the legacy objects saves up to 5, plus one per visible legacy decal. Budget: ≤ 60
  calls for one strike, ≤ 70 for a squadron at its peak.
- **Programs.** At most +2: one sprite program shared by all 4 batches, and one decal program. The
  harness meta must show `programs` at the end equal to `programsBefore` (right before the strike).
- **CPU.** `fx.stats().ms` ≤ 1.5 ms per frame with 5 live strikes on HIGH, ≤ 0.4 ms per layer; sort and
  upload ≤ 0.5 ms for 3000 sprites.
- **GPU.** `window.__cost()` from `tools/bench_page.js` (16 strikes): the median frame cost rises by at
  most 4 ms against the same run before the change (16.7 ms without MSAA on an Iris Xe at 2100 × 1290).

Why the sprites are rebuilt on the CPU every frame (Defense of the Dominion's `_nbSys/_nbPut/_nbUpload`)
rather than evaluated on the GPU from birth attributes: every sprite is a closed form of `(ev, ms)`, so
the effect is deterministic, pauses for free and can follow SC2's key tracks value for value. Sorting
needs CPU positions anyway. The cost is about 100 ns per sprite. The decal is the one part evaluated
on the GPU over time.

### 4.4 Warm-up: no shader compile or texture upload during play

`game._warmUpShaders()` gains two lines (section 11):

1. `fx.warmUp(renderer, scene, camera)`: `sprites.begin(0)`. The hub puts one sprite in each of the 4
   batches at (0, 10, 0). Each layer's `warmUp()` puts one sprite in every batch it uses and shows one
   instance of each of its own meshes. Then `sprites.end(camera)`.
2. The existing `renderer.compile(scene, camera)` and `stage.render()` compile every program and upload
   the atlas, the ramps and the buffers. In r128 a texture uploads on its first draw, not on compile.
3. `fx.endWarmUp()`: every layer's `clear()`, then `sprites.clear()`.

Check: `renderer.info.programs.length` does not change after the first strike, and `__cost().compiles`
is 0. Materials are never disposed during play, because three.js frees a program with its last material.
`stage.setQuality()` sets `needsUpdate` on every material; the sprite and decal programs come back from
the cache, so nothing compiles.

### 4.5 Quality HIGH / LOW

`Q` calls `stage.setQuality(q)` and then `fx.setQuality(q)`. The hub sets `ctx.quality` and `ctx.lod`
(1 or 0.5), then calls `sprites.setQuality(q)` and each layer's `setQuality(q)`. On LOW: half the sprites
per emitter (loops step by 2), sizes × 1.25, no flipbook frame blending. Nothing is reallocated, and the
same 4 lights stay (changing the light count would recompile every lit shader). The first switch to LOW
still costs the one long frame it costs today (shadows change the lit programs). The VFX programs are
not affected.

### 4.6 Switching off the old effect

The old code stays, and it still runs the gameplay: napalm damage and the decal bookkeeping for the
grass clearings. Its visuals are switched off piece by piece. A piece is switched off only while the
layer that replaces it is loaded, enabled, not dead, and lists the piece in its `replaces` array. A stub,
a broken layer or `__fx.off` therefore brings the old piece back, and `__fx.legacy` brings back all of
them.

| PIECE | Old code | Owner layer | How the hub switches it off |
|---|---|---|---|
| `explosion` | `vfx.explosion` (fireball, smoke column, shockwave ring, flash light) | column | wraps the method |
| `debris` | `vfx.strikeDebris` | core | wraps the method |
| `flash` | `hud.flash` (the CSS overlay) | core | wraps the method |
| `shake` | `stage.addShake` | camera | wraps the method; `ctx.shake` keeps the original |
| `releaseFlash` | `vfx.releaseFlash` | aircraft | wraps the method |
| `exhaust` | `vfx.engineExhaust` and the light streaks of engines and bombs | aircraft | wraps the method; `vfx.streaks.glow/core.visible = false` every frame |
| `bombTrail` | `vfx.flameTrail` | aircraft | wraps the method |
| `napalmFx` | `vfx.napalmTail/Ignite/Burn/Smoulder`, `vfx.burnLight` | column | wraps the methods |
| `decal` | `GroundDecals` meshes | ground | `item.mesh.material.visible = false` every frame (the decals keep ageing, so the grass clearings still work) |

The wrap, installed in `init()` and decided at call time:

```js
const guard = (obj, name, piece) => { const orig = obj[name];
    obj[name] = function (...a) { if (!hub.owns(piece)) return orig.apply(this, a); }; };
// guard(game.vfx, 'explosion', 'explosion'); guard(game.hud, 'flash', 'flash'); guard(game.stage, 'addShake', 'shake'); ...
```

- The hub also hides the legacy `Points` systems while every piece that feeds them is owned:
  - `vfx.fire.points`: explosion, exhaust, bombTrail, releaseFlash, napalmFx;
  - `vfx.smoke.points`: explosion, debris, bombTrail, napalmFx;
  - `vfx.flames.points`: napalmFx.
- **Lights.** The hub moves the 4 lights out of `vfx._lights` into its pool. It replaces three legacy
  methods with shims onto that pool, keyed on render time:
  - `vfx._flashLight(pos, color, peak, dist, life, flicker)` becomes a track `[[0,1],[life·1000,0]]`
    (quadratic fade when not flickering);
  - `vfx.burnLight` keeps calling `_flashLight` with tag `'burn'`;
  - `vfx.stopBurnLights()` becomes `stop('burn')`.
- **Random draws.** Wrapped legacy methods draw from `Math.random` when they run. Switching a piece off
  therefore changes later gameplay draws: infantry walk, `_detonate`'s `scale` for later bombs, the
  napalm sources. The first strike's path and scale do not change, because they are drawn before any
  legacy effect runs. Compare configurations on the first strike, or with `--squadron 1`, whose paths
  come from their own seeded generator (section 8.4).

---

## 5. Shared modules (INTEGRATION)

### 5.1 `common.js` (pure, stateless, frozen)

```js
export const TAU = Math.PI * 2;
export const MODE  = { BILLBOARD: 0, GROUND: 1, AXIS: 2 };
export const BATCH = { GROUND: 0, VOLUME: 1, GLOW: 2, SPARK: 3 };
export const BATCH_CAP = [256, 2048, 1024, 4096];
export const PIECE = { EXPLOSION: 'explosion', DEBRIS: 'debris', FLASH: 'flash', SHAKE: 'shake',
    RELEASE: 'releaseFlash', EXHAUST: 'exhaust', BOMB_TRAIL: 'bombTrail', NAPALM: 'napalmFx', DECAL: 'decal' };
export const CELL = {
    EXPLO: 0,   EXPLO_N: 32,     // flipbook: SC2 Storm_FB_ExplosionTest (P0 main column)
    FUME: 32,   FUME_N: 32,      // flipbook: FumeFX cauliflower billows (P3, P8, P10)
    SMOKE: 64,  SMOKE_N: 4,      // smokeLit puffs, 64–67
    GLOW: 68, STAR4: 69, STAR6: 70, RAY: 71, FIRESTREAK: 72, RING: 73,
    ROCK: 74,   ROCK_N: 4,       // rock chips, 74–77
    PEARL: 78,  PEARL_N: 8,      // flipbook: Fireblast09Anim frames 4→22 resampled to 8, 78–85
    FLAME: 86,  FLAME_N: 4,      // flame tongues, 86–89
    WARP: 90, DOT: 91, NOISE: 92, SPARK: 93, SPARE_0: 94, SPARE_1: 95,
};
export const RAMP = { FIRE: 0, FUME: 1, SMOKE: 2, SPARK: 3, PEARL: 4, WARP: 5, TAIL: 6, EMBER: 7 };
export const RAMP_OWNER = ['column', 'column', 'column', 'core', 'aircraft', 'aircraft', 'core', 'ground'];
export const clamp = (x, a, b) => …, lerp = (a, b, t) => …, sstep = (a, b, x) => …;   // smoothstep
export function hashInt(n)                 // uint32 integer hash (no sin: identical in JS and on every GPU)
export function hash(i, salt = 0)          // [0, 1) from two integers
export function key(track, ms)             // [[ms, v], ...] piecewise linear, held at both ends (DotD _nbKey)
export function keyColor(track, ms, out)   // [[ms, r, g, b], ...] -> out {r, g, b}
export function births(rateTrack, stepMs = 5)   // birth times (ms) from a rate track [[ms, per_s], ...] (DotD _nbBirths)
export function local(ev, f, s, u, out)    // out = ev.pos + ev.fwd·f + ev.side·s + (0, u, 0)
export function dragPos(p0, v0, k, a, t)   // 1-D closed form of dv/dt = a − k·v: p0 + (v0 − a/k)(1 − e^(−kt))/k + a·t/k (k = 0: p0 + v0 t + a t²/2)
export function dragVel(v0, k, a, t)
export function firstHit(y0, vy0, k, a)    // s until y crosses 0 (bisection, 1e-4 s), Infinity if never; call in impact(), not per frame
export function mulberry32(seed)           // () -> [0, 1): seeded generator for gameplay code that must not use Math.random's order (squadron)
```

### 5.2 `timeline.js` (seeded by INTEGRATION, tuned by the orchestrator)

Timeline.js holds the tracks that more than one layer must agree on: where the column stands, when it
cools, when the base dies (the soot waits for it), the light, the decal timing and the squadron cadence.
Builders read it and never copy its numbers into their own files. If a number is wrong for your layer,
request a change and meanwhile use a local constant named `TL_OVERRIDE_<NAME>`.

```js
// ms after impact; sizes in game units (1 SC2 unit = 10 u)
export const K = 1.0;            // size multiplier on the M3 sizes; the GIF suggests 1.0–1.3 (column top)
// Screen targets at the harness sc2 camera, 1050 × 658 (= GIF px × 2), from gif_impact_column.md / gif_aftermath.md
export const SCREEN = { baseW: [128, 164], neckW: [80, 110], capW: [70, 90], top: [164, 204] };   // px; top above the impact point
export const COLUMN = { baseD: 36, baseY: 12, neckD: 22, neckY: 34, capD: 17, capY: 58, top: 72,   // u
                        rise: [[0, 0], [280, 0], [800, 8]] };    // the cap creeps up 6–9 u, then holds; no sideways drift
// Temperature of the cap (ramp FIRE input). GIF: white 0–300, cream 320, pale yellow 400, peach 480–560,
// orange 680–1280, red-orange 1360, red-brown 1440, dark brown 1520–1600, smoke 1760.
export const HEAT_CAP = [[0, 1.25], [240, 1.1], [300, 0.97], [320, 0.88], [400, 0.86], [480, 0.8], [560, 0.74],
    [680, 0.65], [960, 0.57], [1280, 0.53], [1360, 0.42], [1440, 0.28], [1560, 0.12], [1760, 0]];
export const BASE_LEAD = 350;    // ms: the base runs the cap's track this much earlier (it dies bottom-up)
export const heatAt = (ms, h) => key(HEAT_CAP, ms + BASE_LEAD * (1 - h));   // h: 0 base … 1 cap
export const SMOKE_CLEAR = [[1520, 1], [1760, 1], [2240, 0.6], [2560, 0.3], [2880, 0.1], [3200, 0]];   // opacity of the dead column
export const LIGHT = { color: 0xff6c00, y: 13.2, dist: 40, peak: 2.5,          // peak: to tune on the ground
    track: [[0, 0], [17, 1], [133, 0.98], [333, 0.87], [466, 0.75], [700, 0.5], [933, 0.25], [1166, 0.06], [1366, 0]] };
export const GROUND_GLOW = [[-40, 1], [400, 1], [480, 0.8], [640, 0.55], [800, 0.3], [1000, 0]];   // GIF
export const RAYS_A = [[0, 1], [120, 1], [160, 0.85], [240, 0.4], [320, 0]];                        // GIF
export const DECAL = { size: 55, fadeIn: 800, hold: 15000, fadeOut: 12000, crater: [[0, 2], [2000, 0]] };
export const SOOT = { from: 160, dark: [[160, 0], [900, 0.25], [1900, 0.5]], rCore: 20, rSpike: 34 };   // dark = 1 − luminance ratio; measured 0.7, built lighter
export const CINDERS = { from: 320, count: [20, 25], r: [15, 40] };
export const CADENCE = [0, 800, 1520, 2040, 3160];   // squadron impacts (GIF f16, f36, f54, f67, f95)
export const RAMPS = [ /* 8 rows: [[T, r, g, b (0–255), bright], ...], T in 0–1.25; defaults below */ ];
```

Default ramp rows (the owner layer may override its rows through `export const RAMPS`):

| Row | Stops `T: (r, g, b) × bright` |
|---|---|
| FIRE | 0: (55,50,47); 0.10: (80,62,54); 0.25: (150,90,72); 0.40: (213,124,80); 0.55: (215,150,92); 0.70: (220,170,120); 0.85: (231,219,185); 0.95: (243,237,235); 1.10: (255,250,240)×1.5; 1.25: (255,250,242)×2.2 |
| FUME | 0: (40,28,22); 0.2: (110,50,18); 0.45: (205,135,95); 0.6: (219,150,101); 0.75: (235,215,175); 0.9: (243,237,235); 1.1: (255,248,236)×1.4; 1.25: ×2 |
| SMOKE | 0: (20,18,16); 0.5: (55,50,47); 1: (96,90,84) |
| SPARK | 0: (232,117,40)×1.5; 0.5: (255,200,140)×2.5; 1: (255,245,230)×3.5; 1.25: ×4 |
| PEARL | 0: (244,84,84); 0.5: (255,140,60)×1.5; 1: (255,240,210)×2.5; 1.25: ×3 |
| WARP | 0: (30,60,160); 0.5: (110,170,255)×1.5; 1: (220,235,255)×2.5; 1.25: (255,255,255)×3.5 |
| TAIL | 0: (215,49,49)×1.2; 0.6: (255,140,60)×2; 1: (255,240,220)×3 |
| EMBER | 0: (120,40,20); 0.5: (175,128,102); 1: (230,170,120)×1.6 |

Scale reference (harness `--cam sc2`: 1050 × 658, fov 32°, pitch 53.9°, 275 u to the target): one GIF
pixel (525 × 329) is about 0.48 u across the screen, 0.59 u of ground along the screen's vertical, and
0.81 u of height.

---

## 6. Sprite engine: `js/vfx/sprites.js` (SPRITES)

The engine is immediate mode only. Layers `put()` every sprite every frame between `begin()` and `end()`.
The CPU computes centre, size, colour and frame. The GPU expands the quads, orients them, samples the
atlas (with flipbook blending), looks up the ramp, fades them softly against the ground and blends them.

```js
export class SpriteEngine {
    constructor({ THREE, scene, renderer, atlas, quality, hdr })   // all 4 batches at BATCH_CAP, created once
    spec()            // -> a new SpriteSpec with defaults; a layer keeps one and reuses it
    begin(t)          // every batch to 0 sprites; uTime = t (s)
    put(batch, s)     // copies s; returns false (stats.dropped++) if the batch is full or s.a < 0.003
    end(camera)       // sorts VOLUME back to front by view depth + s.sortBias; uploads used ranges; empty batch -> visible = false
    setQuality(q)     // HIGH: flipbook frames blended; LOW: nearest frame. Never reallocates
    setHdr(on)        // false: the shader applies the composite's tone curve itself (no float target)
    clear()           // every batch to 0 (after warm-up, on reset)
    stats()           // { ground, volume, glow, spark, dropped, sortMs, uploadMs }
}

SpriteSpec = {                 // defaults in brackets
    x, y, z,                   // centre, u                                                    [0, 0, 0]
    w, h,                      // width, length (u); h = 0 means h = w                          [1, 0]
    rot,                       // turn of the cell's content (rad); GROUND: long side along (cos rot, 0, sin rot) [0]
    mode,                      // MODE.*                                                        [BILLBOARD]
    ax, ay, az,                // AXIS: world direction of the long side (unit)                 [0, 1, 0]
    cell, frames, frame,       // first atlas cell; frames in the strip; frame 0..frames−1 (float) [−1, 1, 0]
    r, g, b,                   // colour, or a tint on the ramp colour; > 1 blooms              [1, 1, 1]
    a,                         // opacity 0..1                                                  [1]
    cover,                     // 0 additive … 1 alpha-over (6.2)                               [0]
    ramp, temp, heatK,         // ramp row (−1: none), temperature 0..1.25, how much the cell's G modulates it [−1, 0, 0]
    soft,                      // u: fade where the sprite meets the ground (M3: 2 u)           [0]
    boil,                      // 0..0.3: in-place churn of the temperature by the cell's B/A noise and uTime [0]
    sortBias,                  // u added to the view depth for sorting (VOLUME only)           [0]
}
```

Velocity-stretched particles (M3 rays, sparks, tails) are AXIS sprites: the axis is the velocity
direction and `h = w · stretch` or `w + |v|·dt`, computed by the layer.

### 6.1 Batches (frozen)

| BATCH | renderOrder | Capacity | Order | Used for |
|---|---|---|---|---|
| GROUND | 2 | 256 | as put | flat on the ground: the shock ring, ground glow discs |
| VOLUME | 20 | 2048 | sorted back to front | the column, billows, smoke, the napalm fire |
| GLOW | 21 | 1024 | as put | rays, halos, the engine glow, warp sparkles, the pre-pop |
| SPARK | 22 | 4096 | as put | fire tails, sparks, rocks, trail dots, pearls, cinders |

All batches use the same premultiplied blend `(ONE, ONE_MINUS_SRC_ALPHA)`, `depthTest: true`,
`depthWrite: false`, `fog: false`, `frustumCulled = false`, and none casts shadows. Fog is off on purpose:
it starts 900 u from the map centre and every strike is within 707 u. The existing render orders are:
legacy decals 1, new decals 1 (GROUND layer), reticle 3, aircraft flame cones 5, legacy particles and
streaks 9–12. SPARK draws after VOLUME, so the fire tails sit over the column as M3's priority 44 does.
All four batches share one program.

### 6.2 One blend for glow and smoke (premultiplied "cover")

The fragment writes `vec4(col · A, A · cover)` with the blend `(ONE, ONE_MINUS_SRC_ALPHA)`:

- `cover = 0`: `dst += col·A`, pure additive light;
- `cover = 1`: `dst = col·A + dst·(1 − A)`, ordinary alpha-over (dark smoke, the dead column);
- in between: a glow that also hides that much of what lies behind it. This is Defense of the Dominion's
  `_nbCoverGlow`: added light alone only tints bright ground, while this whitens and warms it.

Because one blend does all three, hot billows and dark smoke sit in the same sorted VOLUME batch and
interleave correctly. The target (R11G11B10F) has no alpha channel; this blend never reads the
destination alpha.

### 6.3 Shader contract

- **BILLBOARD**: a camera-facing quad `w × h`. The cell's content is turned by `rot`.
- **GROUND**: a flat quad at height `max(y, 0.05)`. The long side (`h`, the cell's +v) lies along
  `(cos rot, 0, sin rot)` and the short side along `(−sin rot, 0, cos rot)`, so `rot = ev.heading`
  points +v along `ev.fwd`.
- **AXIS**: a quad whose long side (`h`, the cell's +v) lies along the world direction `(ax, ay, az)` and
  which turns about that axis to face the camera (a cylindrical billboard), `w` wide. It falls back to
  BILLBOARD when the axis points at the camera.
- **Atlas lookup**: cell `c` is at column `c % 8`, row `floor(c / 8)`, of 8 × 12. The flipbook cell is
  `cell + floor(frame)`; on HIGH it is blended with `cell + min(floor(frame) + 1, frames − 1)` by
  `fract(frame)`. UVs are clamped inside the cell.
- **Per pixel**:
  1. `tex = atlas(uv)`; coverage `A = a · tex.r` (with `cell < 0`, an analytic soft disc:
     `a · (1 − smoothstep(0.15, 1, r))`).
  2. Tone: `T = temp · mix(1, tex.g, heatK) + boil · (noise(tex.b, tex.a, uTime) − 0.5)`.
  3. Colour: `ramp ≥ 0` gives `rampRGB(ramp, T) · rampBright(ramp, T) · rgb`; otherwise
     `rgb · mix(1, tex.g, heatK)`, which is how the baked shade of smoke and rock cells shows.
  4. Ground softness: `A *= smoothstep(0, soft, d)`, where `d` is the distance along the view ray from the
     pixel down to the plane y = 0. This is exact against the flat ground; buildings and rocks still cut
     hard.
  5. Near fade: `A *= smoothstep(1 + 0.5w, 2 + 1.6w, viewDepth)`.
  6. `discard` when `A < 0.003`; output `vec4(col · A, A · cover)`.
- **`uHdr = 0`**: before the output, apply the composite's tone curve (section 10) to `col`, so the hue
  survives clipping.
- Suggested per-instance layout (internal to SPRITES, free to change): six `vec4`s, 96 bytes per sprite:
  `iPos(x, y, z, rot)`, `iSize(w, h, mode, −)`, `iAxis(ax, ay, az, soft)`, `iCol(r, g, b, a)`,
  `iMat(cover, ramp, temp, heatK)`, `iCell(cell, frames, frame, boil)`.

### 6.4 The phase-0 stub (`stub/sprites0.js`, also published as `sprites.js`)

INTEGRATION's stub implements the full API: the 4 batches as instanced quads, all three modes, atlas
cells and flipbook frames (nearest frame, no blending), the ramp lookup and the cover blend. It has no
sort, no ground softness, no near fade, no boil and no HDR fallback. SPRITES then adds those, plus
speed, without changing a signature.

---

## 7. Atlas: `js/vfx/textures.js` (TEXTURES)

```js
export async function buildAtlas(renderer, { ramps })   // -> { texture, ramps, cols: 8, rows: 12, cellPx: 256, pixels, ms }
export function atlasCanvas(atlas, { channel = 'rgba', cells = null } = {})   // debug: an HTMLCanvasElement
```

- **`texture`**: a `THREE.DataTexture` of 2048 × 3072 RGBA8 (8 × 12 cells of 256 × 256 px). Cell
  `c = row · 8 + col`; row 0 is the first 256 rows of the data. Mipmaps on, `LinearMipmapLinearFilter`,
  clamp to edge, `flipY = false`, `premultiplyAlpha = false`, read as data. WebGL2 only, which is why
  the hub requires it (the texture is not a power of two).
- **Size**: 25 MB plus 8 MB of mipmaps. `pixels` is the `Uint8Array` behind it.
- **Bake**: render the cells once with shaders into a `WebGLRenderTarget` (no mipmaps), read it back
  with `renderer.readRenderTargetPixels`, wrap the bytes in the `DataTexture`, then dispose the target and
  the bake materials. It must stay deterministic (integer hash, no `Math.random`) and take ≤ 300 ms
  (returned as `ms`). A CPU fill of 6.3 M pixels with fbm would take seconds.
- **Layout inside a cell**: "up" (+v, the long axis in AXIS and GROUND modes) is toward larger row
  indices of the data. Content stays inside a disc of radius 120 px about the cell centre, which leaves
  an 8 px empty border against mip bleeding. The long cells (RAY, FIRESTREAK, SPARK, FLAME) span v from
  8 to 248 px.
- **Channels**:
  - **R**: coverage 0..1.
  - **G**: tone 0..1. In fire cells it is heat: 1 in lump centres, 0 in the creases and in a 3–6 px crust
    at the rim (the GIF's dark crust and salmon crevices). In smoke and rock cells it is the baked shade,
    lit from the upper left. In glow cells it is 1.
  - **B, A**: two independent static noises in fire and smoke cells (they drive the boil); 0 elsewhere.

| Cells | Name | Recipe (`m3_layers.md` section 7) | Notes |
|---|---|---|---|
| 0–31 | EXPLO | Storm_FB_ExplosionTest: 8–12 soft balls on a cluster plus fbm; t = frame/31 grows the ball and cools it | the main column (P0); frame 0 a small white burst, the last frames thin smoke |
| 32–63 | FUME | FumeFX: 14–18 smaller balls, ridged fbm, strong rim darkening | the cauliflower: 6–12 lumps across a cell (the GIF's lumps are 1/20 of the column height) |
| 64–67 | SMOKE | smokeLit: `fbm(3p)·(1 − r²)`, shade in G | the dark smoke ring and the dead column |
| 68 | GLOW | `exp(−6r²)` | |
| 69, 70 | STAR4, STAR6 | 4- and 6-spike flares with a small core | warp sparkles |
| 71 | RAY | SmokeTail1: thin streak, bright head, wispy tail along +v | light rays |
| 72 | FIRESTREAK | FireStreak7: tapered streak, white core and orange edge in G | fire tails |
| 73 | RING | Shockwave1_Burn1: thin bright rim at r 0.88, ragged | shock ring |
| 74–77 | ROCK | irregular 6–9-gon chips, shade in G | debris |
| 78–85 | PEARL | Fireblast09Anim frames 4→22 resampled to 8 | engine pearls (flipbook) |
| 86–89 | FLAME | teardrop flame tongues | napalm fire |
| 90 | WARP | blue-white crackle: small stars and arcs | |
| 91 | DOT | hard dot (core radius 25 px) with a soft halo to 120 px | cinders, trail dots |
| 92 | NOISE | tileable value noise, 4 independent channels | |
| 93 | SPARK | capsule streak along +v, hot head near v = 0.85 | sparks |
| 94, 95 | spare | – | |

- **`ramps`**: a `DataTexture` of 256 × 8 RGBA8, linear filtering, clamp. Row `r` sits at
  v = (r + 0.5) / 8, and temperature T ∈ [0, 1.25] maps to u = T / 1.25. RGB is the hue (0..1);
  **A is the brightness divided by 4**, so a row reaches 4× (HDR) in 8 bits. The stops are those given to
  `buildAtlas` (section 3.1).
- **The phase-0 stub** fills every cell at its final size with a simple placeholder of the right class
  (a lumpy disc with radial heat for EXPLO and FUME, growing over the frames; a gaussian; a capsule for
  the long cells; a ring; a polygon), on the CPU at 64 px, scaled up. It builds the ramps from the stops.

---

## 8. The layers

Every layer file exports `createLayer(ctx)` and may export `RAMPS` (its own rows only). Every method
except `update` is optional.

```js
import { CELL, RAMP, MODE, BATCH, PIECE, hash, key, sstep, local, dragPos } from './common.js';
import * as TL from './timeline.js';

export const RAMPS = { /* [RAMP.FIRE]: [[0, 55, 50, 47, 1], ...] */ };

export function createLayer(ctx) {             // create materials, meshes and specs here and nowhere else
    const live = [];                           // events this layer still draws
    const S = ctx.sprites.spec();              // one reusable spec
    return {
        replaces: [],                          // PIECEs this layer takes over; list them only once it looks better than the old piece
        impact(ev) { live.push(ev); },         // record; precompute per-particle constants; may ctx.lights.flash
        release(ev) {}, spawn(ev) {},
        step(simTime) {},                      // end of each tick (sim-time samples, e.g. engine pearls)
        update(t, frame) {
            for (let i = live.length - 1; i >= 0; i--) {
                const ev = live[i], ms = Math.max(0, (t - ev.t0) * 1000);
                if (ms > LIFE_MS) { live.splice(i, 1); continue; }
                // ... fill S; ctx.sprites.put(BATCH.VOLUME, S) ...
            }
        },
        warmUp() {},                           // one sprite in each batch you use, at (0, 10, 0); show one of your meshes
        clear() { live.length = 0; },          // after warm-up and on reset
        setQuality(q) {}, setNapalm(on) {},
        disable() {},                          // undo every change you made to entities
        stats() { return {}; },
    };
}
```

Each builder works in milestones. Each milestone is one harness comparison sheet, looked at and noted in
`docs/sc2/<role>.md`, before the next one starts.

### 8.1 TEXTURES: `textures.js`

- M1: all 96 cells with recognisable placeholders at their final size, ramps from the stops,
  `tools/atlas-view.html` and `tools/harness/atlas.mjs` (dump to PNG). Publish early, because every
  layer looks through this atlas.
- M2: EXPLO and FUME flipbooks baked on the GPU. Check them against the GIF's texture crops
  (`docs/sc2/aftermath_crops/measured/ruler_f085_texture.png`, `s3_light_column_3x.jpg`, `s1_impact_0-560ms.jpg`): cream lump centres, salmon creases, a dark crust on the rim.
- M3: the remaining cells. Measure the bake time on the harness machine (≤ 300 ms).

### 8.2 SPRITES: `sprites.js`

- M1: on top of the stub: VOLUME sort with `sortBias`, ground softness, near fade, flipbook blending,
  boil, the `uHdr = 0` tone curve.
- M2: speed: partial uploads (`updateRange`), no garbage per frame; ≤ 0.5 ms for sort and upload of 3000
  sprites (log it in `stats()`).
- M3: `tools/sprites-bench.html`: a fixed camera with every mode, blend and flipbook, capturable by the
  harness with `--eval`.

### 8.3 CORE: `impactCore.js`, name `core`, replaces `debris`, `flash`

- **Light**: one `ctx.lights.flash({ ...TL.LIGHT, x: ev.x, z: ev.z, t0: ev.t0 })` per impact. Tune `peak`
  until the lit sand at 45–60 u reads (205–217, 131–162, 60–106) in the `sc2` capture, about +44/+20/−3 over
  bare ground (the point light lights the ground, rocks, buildings and aircraft; sprites are unlit).
- **Ground glow**: GROUND-batch discs under the column, fading by `TL.GROUND_GLOW`, only if the light
  alone does not reach the GIF's 40–60 u radius.
- **Rays**: 3–6 bright AXIS shafts (RAY cell, GLOW batch, `cover` 0, peach-white (223–239, 186–219,
  160–195) at 1.2–1.6), 70–110 u tall, leaning ±5–10° like the column. Alpha by `TL.RAYS_A`. M3 has
  40 faint ones; the GIF shows a few bright ones.
- **Fire tails**: 40 AXIS streaks along their velocity (FIRESTREAK, ramp TAIL), radial from the base,
  with the M3 motion; `dragPos` for the position.
- **Shock ring**: one GROUND sprite (RING), 13 → 45 u, white → steel blue, additive.
- **Sparks**: 40 AXIS sparks (SPARK cell, ramp SPARK, `temp` falling from 1.25 to 0 over life), with the
  first bounce from `firstHit` computed in `impact()`. The GIF's rim needles: 1 px × 10–25 GIF px,
  (235, 215, 175), from +80 to +480.
- **Rocks and trails**: 25 chips (ROCK cells, `cover` 1, glowing until 833 ms by a ramp tint), on the
  ground after landing, fading over the last 30 % of a 4–7 s life. Trail dots (DOT) stay where they were
  born, for 0.2–0.4 s each.
- **Pre-pop** (optional): at `ReleaseEvent.impact.t0 − 40 ms`, a white dot 7 × 6 u and the ground glow
  (GIF S4).
- Replaces `flash`: SC2 has no screen flash. Leave `ctx.punch` unused unless the orchestrator asks.

### 8.4 COLUMN: `column.js`, name `column`, replaces `explosion`, `napalmFx`; owns ramp rows FIRE, FUME, SMOKE

- **M1, the silhouette**: P0, P3, P8 and P10 placed in the `TL.COLUMN` shape: a ground ball, a neck and a
  cap, all at ≥ 90 % of their size at ms 0. Check it against `TL.SCREEN` in the `sc2` capture at +0, +120
  and +600 ms. Tune `TL.K` through a request if the M3 sizes come out short (the M3 column tops out near
  45–65 u; the GIF measures 56–89 u).
- **M2, colour over time**: `temp = TL.heatAt(ms, h)` per sprite (h from its height), `heatK` 0.6–0.9 for
  the creases and the crust, `boil` about 0.15 (the GIF: 10–20 RGB of in-place churn per 80 ms, no
  translation). White (near-equal channels at 1.2–2.0) to +240–320, then cream, peach and orange. The
  base dies 350 ms before the cap.
- **M3, death**: below T = 0.12 the sprites become opaque dark smoke (`cover` 1, SMOKE cells, ramp
  SMOKE) and clear by `TL.SMOKE_CLEAR`. P1, the dark smoke ring, sits at the base (`sortBias` +5 u, so it
  stays behind the fire). Napalm fire when `ev.napalm` (M3 Fire model, `m3_layers.md` section 4; scale it
  by ×1.4 for the game's 25 u napalm radius); `setNapalm(false)` ends it within 0.5 s. The napalm damage
  stays in `effects.js`.

### 8.5 GROUND: `groundFx.js` and `js/core/ground.js`, name `ground`, replaces `decal`; owns ramp row EMBER

- **Decal**: one `InstancedMesh` of ground quads (32 instances, one draw call, `renderOrder` 1,
  y = 0.05, `polygonOffset`) with a procedural shader evaluated over time on the GPU. Per-instance
  attributes are `(x, z, heading, t0, seed)` and the uniform is `uTime = t`. A recycled slot is the
  oldest. The layer may bake its own blast-mark texture in `createLayer()` (canvas or shader) or compute
  it in the shader. It may also sample `ctx.atlas.texture` (NOISE cell).
- The decal draws, by `TL.DECAL` and `TL.SOOT`:
  - spokes from ms 0;
  - the crater glow;
  - the blast mark with its hard spiky edge (alpha × 4);
  - soot that grows only after the column's base dims, kept within 1.2 × the base diameter, and lighter
    than measured;
  - static cinders from +320 ms.
  Soot does not stack: where strikes overlap, take the darker one (max), not the product.
- **Desert / badlands theme** in `ground.js`. The SC2 reference ground (f000) is sand about
  (0.47–0.53, 0.40, 0.27), pale stone slabs about (0.60, 0.60, 0.53), and shadowed edges 0.13–0.27.
  - Keep these exports and signatures: `Terrain(scene, renderer, mapSize)`, `.update(time, decals)`,
    `.setQuality(hi)`, `.addRocks(avoid)`, `concreteMaterial(color)`, `THEME`.
  - Keep lit surfaces ≤ 1.
  - The grass may go (no grass in the reference).
  - Set `THEME` (sky, fog, light colours; `scene.js` reads it) and `SKY.skyZen/skyHor` at module load.
  - No new lights.
  - `ground.js` is statically imported by `scene.js`: a broken copy stops the whole page for every
    agent, so the wip/swap rule (section 12) is mandatory here.

### 8.6 AIRCRAFT: `aircraftFx.js`, `cameraFx.js`, `squadron.js`, `audio.js`; owns ramp rows PEARL, WARP

`aircraftFx`, name `aircraft`, replaces `exhaust`, `bombTrail`, `releaseFlash`:

- **Pearls**: per engine, world-space puffs born at 35/s on the sim clock. In `step()`, record the nozzle
  position of each tick: M3 places it at (±1.6, 2.65, −9.9) about the model origin, near today's
  `NOZZLES`. Each birth is interpolated between ticks and stamped with its sim time; no `Math.random`.
  - Draw: PEARL flipbook, ramp PEARL, additive, size 3.7–4.5 → 2.4–3.7 u, life 0.2–0.25 s, 1.1–2.2 u/s
    aft.
  - Engine glow: 10/s, GLOW cell.
  - Hide `aircraft.flameGlow/flameCore` if they clash with the pearls (restore them in `disable()`).
- **Warp in / out**: a blue-white sparkle (WARP and STAR cells, ramp WARP, GLOW batch) where an aircraft
  appears and where it vanishes. The aircraft is hidden (`object.visible = false`) outside that window.
  The two points are chosen along the existing path; the path itself does not change.
- **Bomb**: SC2's bomb carries no effect. Tune its look once in `createLayer()` (the bomb template's
  material, shared by all clones). The red laser and the path lines may be hidden.

`cameraFx`, name `camera`, replaces `shake` and does not shake (SC2: 0 px). Once, in `createLayer()`, it
sets the SC2 default view with `stage.setView({ phi: 55°, fov: 32, radius })`, choosing the radius so
about 400 u of ground fits the screen height. The user can still orbit and zoom. The harness overrides
the camera every frame, so captures do not show it.

`squadron.js` (INTEGRATION writes a working stub; AIRCRAFT refines it):

```js
export class Squadron {
    constructor(game, target, technique, angleDeg)   // spawns aircraft 0 at once (the harness relies on it)
    step()                                           // per tick, called first in game.tick(); false when done
    dispose() {}
}
```

- It creates aircraft only through `game.callStrike(aim_k, technique, { rand, squad: { id, index, count } })`.
- One `Math.random()` at construction seeds the squadron. Each aircraft's `rand` is
  `mulberry32(seed + k)`. `buildFlightPath` is pure, so the squadron can build each path ahead of time,
  read its `impactTick`, and schedule the spawn so that the impacts land on `TL.CADENCE`. Then a fresh
  `mulberry32(seed + k)` gives the aircraft exactly that path.
- Today `buildFlightPath` draws 5 values: azimuth, turn-in side, turn-in angle, break side, break angle.
  An azimuth of −45° (first value 0.875) makes the fighters cross the default view bottom-left to top-right,
  as in the GIF.
- Stub aim offsets from the clicked point, from the GIF (approximate): (0, 0), (+21, +45), (+50, +3),
  (+64, +43), (+45, −55) u in (x, z).

`audio.js`: keep `init()`, `setMuted(m)`, `explosion(scale)` and `whistle(durSec)`. New optional methods
(`warpIn()`, `warpOut()`, `flyby(sec)`) are called as `ctx.game.sound.warpIn?.()`. Audio may use
AudioContext time; it is not drawn.

---

## 9. What must not change

- `js/physics/ballistics.js` and `js/entities/flightPaths.js` are not touched.
- These stay as they are:
  - `Aircraft.step()`, `_attitude()`, `_release()` and the release tick;
  - `Bomb.step()` physics (only its return value gains `frac`);
  - the order inside `game.tick()` (squadrons are stepped first, before the aircraft; section 11);
  - `impactTick` and the reticle countdown.
- Damage: `_blastDamage` (50 u, 75 at the centre, linear), napalm (25 u, 15 damage/s for 3 s, every 18
  ticks), kills and score.
- How often gameplay calls `Math.random()`, and in what order, for a single strike. Nothing in
  `js/vfx/` calls it. Section 4.6 explains how switching legacy pieces off moves later draws.
- `Game.callStrike(target, technique)` keeps working with two arguments. `VFXManager`'s API stays,
  because `vfx-preview.html` uses it.
- `node tools/test_accuracy.mjs` and `node tools/test_smoothness.mjs` print `PASS`. They import only
  `flightPaths.js` and `ballistics.js`, so a failure means one of those changed.

---

## 10. HDR facts (`js/core/post.js`, `js/core/sky-light.js`)

- **Target.** The scene renders into R11G11B10F (RGBA16F if that is refused), with 4× MSAA on HIGH
  (switched off for the session after two 1.5 s windows under 45 FPS) and none on LOW.
  - It has **no alpha channel**: do not rely on destination alpha.
  - It holds **no negative values**: darkening must come from `cover`, not from negative colour.
  - Its mantissa is 6 bits (R, G) and 5 bits (B), steps of about 1.5 % / 3 %, hidden by the composite's
    dither.
- **What blooms.**
  - Lit materials are clamped at `1 + emissive` (`LIT_CLAMP` in `sky-light.js`), so only emitters go
    past 1. The orange point light can saturate the sand to 1, but never makes it bloom.
  - Bloom prefilter: 13 taps, Karis-weighted, input clamped at 64, threshold 1 with a soft knee of 0.15.
    Bloom starts when the brightest channel passes 0.85 and is linear above 1.15.
  - Levels: HIGH has 6, from half resolution; LOW has 4, from quarter resolution.
  - The composite adds the chain × `0.6 / (levels − 1) × gain`: 0.12 on HIGH, 0.26 on LOW (gain 1.3).
    That is about 0.7× (HIGH) to 1.0× (LOW) of a large area's excess over 1, spread up to about 1/8 of
    the screen width.
- **Tone curve.** It runs in the composite, per pixel, on scene + bloom, after `× exposure`.
  - It is the identity while the brightest channel `m < 0.9`.
  - Above that, `m` rolls off toward 1 (`1.0 → 0.95`, `1.5 → 0.986`, `2 → 0.992`) and the other
    channels keep their ratio to it, so fire stays orange.
  - For `m` from 4 to 12 the colour is mixed toward white (fully white at 12).
  - Then a vignette (0.08, from r 0.6 to 1.1) and a ±0.5/255 dither.
- **What this means for the look.**
  - GIF colours below 0.9 pass through unchanged. The orange skin (215, 150, 92) is written as
    (0.84, 0.59, 0.36): exact, and it does not bloom.
  - The clipped white of the GIF, (243, 237, 235), is best made as near-equal channels at 1.2–2.0. For
    example (1.6, 1.55, 1.45) shows as (252, 244, 228) with a modest halo (excess 0.6).
  - A core at 8–16 would show the same white with a halo 1/8 of the screen wide, which SC2 does not have.
  - Soot and smoke sit at 0.02–0.22.
- **Exposure.** `stage.post.exposure` is read every frame (`uExposure`, default 1); nothing else writes it.
  The hub's optional `ctx.punch` uses it. It brightens everything, the ground included. SC2 needs none.
- **Bloom gain.** There is no hook today. Phase 0 adds `post.bloomGain` (default 1), so the orchestrator
  can make the halos crisper without touching the chain.
- **Screen flash.** The only one is the DOM overlay `#screen-flash` (`Hud.flash`).
  - It is faded by a CSS transition started inside a `requestAnimationFrame` callback: wall clock, outside
    the canvas.
  - The harness never sees it, and under the harness's stubbed `rAF` it stays at its first opacity.
  - SC2 has no screen flash: CORE owns the `flash` piece and drops it.
- **Depth texture: none.** The multisampled target's depth is a renderbuffer, and nothing else renders
  depth. Soft particles are faked analytically against the flat ground (y = 0 everywhere except rocks and
  buildings): `soft` in SpriteSpec, the near fade and the cover blend.
- **No float target** (no `EXT_color_buffer_float`, or a refused allocation): the scene goes straight to
  the canvas and clips at 1, and `post.hdr` is false.
  - The hub calls `sprites.setHdr(false)` and the sprite shader applies the tone curve itself.
  - Layers should scale their HDR boosts down when `ctx.hdr` is false, as Defense of the Dominion does
    with `hdr ? 1 + k·T² : 1`.

---

## 11. Phase 0: the exact edits by INTEGRATION

Before anything else:
1. Confirm that `backup_before_sc2_vfx_2026-11-14.zip` exists.
2. Run both node tests.
3. Take one baseline capture.

### `js/core/game.js`

1. Constructor: `this.fx = null; this.squadrons = []; this._Squadron = null;`, and add `squadron: true`
   to `settings`.
2. `init()`: right after the `this.hud.setStatus(...)` that follows `loadAssets()`, add
   `await this._initFx();`. It must come before `_spawnTargets()` and `_warmUpShaders()`; the hub draws no
   `Math.random`, so the targets land where they do today.
   ```js
   async _initFx() {
       const flags = window.__fx || {};
       if (!flags.legacy && !/[?&]fxlegacy=1/.test(location.search)) {
           try { const { StrikeFX } = await import('../vfx/strikeFx.js'); const fx = new StrikeFX(this); await fx.init(); this.fx = fx; }
           catch (e) { console.error('StrikeFX did not start; drawing the old effects', e); this.fx = null; }
       }
       try { this._Squadron = (await import('../entities/squadron.js')).Squadron; }
       catch (e) { console.error('Squadron did not load; single strikes only', e); }
   }
   get simTime() { return this._simTime; }
   ```
3. `_bindUI()`:
   - in the Q handler, after `this.stage.setQuality(q);`, add `this.fx?.setQuality(q);`;
   - in the `enable-napalm` binding, add `this.fx?.setNapalm(el.checked);`;
   - add a new binding: `bind('enable-squadron', el => { this.settings.squadron = el.checked; });`.
4. `_warmUpShaders()`: make `this.fx?.warmUp(this.stage.renderer, this.scene, this.stage.camera);` its
   first line, and add `this.fx?.endWarmUp();` right after `this.stage.render();`.
5. `_onPointerDown()`: replace `this.callStrike(hit);` with
   `if (this.settings.squadron && this._Squadron) this.callSquadron(hit); else this.callStrike(hit);`.
6. `callStrike(target, technique = this.settings.technique, opts = {})`:
   - construct `new Aircraft(this, technique, target, this.settings.angleDeg, opts)`;
   - after pushing the reticle, add `this.fx?.spawn({ aircraft, t0: this._simTime });`;
   - end with `return aircraft;`.
7. New method:
   ```js
   callSquadron(target, technique = this.settings.technique) {
       if (!this._Squadron) return this.callStrike(target, technique);
       if (technique === 'random') technique = TECHNIQUES[Math.floor(Math.random() * TECHNIQUES.length)];
       const s = new this._Squadron(this, target, technique, this.settings.angleDeg);
       this.squadrons.push(s);
       return s;
   }
   ```
8. `releaseBomb(aircraft, pos, vel, arc)`: after `this._released.push(bomb);`, add
   `bomb.technique = aircraft.technique; bomb.squad = aircraft.squad;`. At the end of the method add
   `this.fx?.release({ aircraft, bomb, pos, vel, t0: this._simTime + 1 / PHYSICS.TICK_HZ });`.
   The `vfx.releaseFlash` line stays; the hub's guard decides whether it runs.
9. `_detonate(bomb, x, z, frac = 0)`: right after `const scale = …` (the same `Math.random` call, in the
   same place), add:
   ```js
   this.fx?.impact({ x, z, vel: { x: bomb.body.vx, y: bomb.body.vy, z: bomb.body.vz }, frac, scale,
                     t0: this._simTime + frac / PHYSICS.TICK_HZ, technique: bomb.technique, squad: bomb.squad,
                     napalm: this.settings.napalm, burnSec: NAPALM_BURN_SEC });
   ```
   Everything else stays, in the same order. The hub's guards decide `explosion`, `strikeDebris`,
   `addShake` and `hud.flash`.
10. `tick()`:
    - first line: `stepAll(this.squadrons, s => s.step());`;
    - the bombs pass the fraction: `this._detonate(b, impact.x, impact.z, impact.frac);`;
    - after `this.vfx.now = this._simTime;`, add `this.fx?.step(this._simTime);`.
11. `_frame()`: right after `this.stage.updateCamera(dt / 1000);`, add `this.fx?.update(this.renderTime);`.

### `js/entities/aircraft.js`

- `constructor(game, technique, target, angleDeg, opts = {})`; add `this.squad = opts.squad || null;`; use
  `buildFlightPath(technique, this.target, angleDeg, opts.rand || Math.random)`. Nothing else.

### `js/entities/bomb.js`

- In `step()`: `return { x: px + (b.x - px) * t, z: pz + (b.z - pz) * t, frac: t };`. Nothing else.

### `js/core/scene.js`

- Use `import * as Ground from './ground.js';`, a namespace import, so a missing `THEME` export cannot
  break the module link, and `new Ground.Terrain(...)`.
- Build the theme as `{ sky: 0x8fb8d8, fogNear: 900, fogFar: 2600, ambient: [0x99aabb, 0.7],
  sun: [0xfff4cc, 1.8], fill: [0x4488cc, 0.5], ...Ground.THEME }` and use it for the background, the
  fog and the three lights. These are today's values, so nothing changes visibly.
- New method `setView({ phi, theta, radius, fov } = {})`:
  - it sets the eased targets `_phiT` (clamped as the drag clamps it), `_thetaT` and `_radiusT`
    (120–1500);
  - it sets `fov` at once, followed by `updateProjectionMatrix()`.
  The defaults are unchanged.

### `js/core/post.js`

- In the constructor: `this.bloomGain = 1;`. In `render()`:
  `u.uBloomStrength.value = 0.6 / Math.max(1, n - 1) * this.q.gain * this.bloomGain;`. Nothing else.

### `js/core/ground.js` (before GROUND takes it over)

- `export const THEME = { sky: 0x8fb8d8, fogNear: 900, fogFar: 2600, ambient: [0x99aabb, 0.7], sun: [0xfff4cc, 1.8], fill: [0x4488cc, 0.5] };`
  These are today's values: no visible change.

### `index.html`

- In `.toggles`, add
  `<label class="toggle"><input type="checkbox" id="enable-squadron" checked><span></span>Squadron</label>`.
- Change the entry script to `js/main.js?v=7`. No new script tags: the new modules are imported
  dynamically.

### `tools/harness/capture.mjs`

1. **Flags** `--fxonly a,b`, `--fxoff a,b` and `--legacy 1`: set
   `window.__fx = { only, off, legacy }` in the `addScriptToEvaluateOnNewDocument` source.
2. **`--swap real=wip[,real=wip]`**: the harness's static server serves the wip file's bytes at the real
   file's URL (paths relative to the project root). Relative imports inside the file still resolve from
   the real URL.
3. **The default napalm becomes 0**, because the GIF shows none; `--napalm 1` shows it. Say so in the
   usage comment.
4. **Robust stepping.** Count simulated ticks, not frames: the frame-to-frame `dt` can round below
   `TICK_MS`.
   ```js
   const simTick = () => Math.round(game._simTime * 60);
   const step = n => { const goal = simTick() + n; for (let g = 0; simTick() < goal && g < 3 * n + 10; g++) { T += 1000 / 60; game._frame(T); } };
   ```
   Measure the ticks relative to `simTick()` at the moment of the strike call.
5. **One more tick per frame.** The target tick for a label `ms` is `impact + 1 + Math.round(ms * 60 / 1000)`
   (section 4.2).
6. **Meta.**
   - per frame: `age = game.renderTime − game.fx?.firstImpactT0` (null before the impact) and `calls`;
   - per capture: `programsBefore` (right before the strike call) and `programs` (at the end),
     `fx: game.fx?.stats()`, `fxLoaded: game.fx?.loaded`.

### New files

- `js/vfx/strikeFx.js`, `js/vfx/common.js` and `js/vfx/timeline.js`: final versions (sections 3 and 5).
- `js/vfx/stub/textures0.js` and `js/vfx/stub/sprites0.js` (sections 7 and 6.4), each copied as the
  initial `textures.js` and `sprites.js`.
- One stub per layer: `export function createLayer(ctx) { return { replaces: [], update() {} }; }`.
- A working `js/entities/squadron.js`: 5 aircraft on `TL.CADENCE` with the aim offsets of section 8.6.
  Aircraft 0 spawns at once and aims at the clicked point, so the harness's first impact stays at the
  camera centre.
- `README.md`: add the `js/vfx/` files to "Layout" and a short "Strike VFX" section. `CHANGES.md`: an
  entry for the hub.

### Phase-0 checks (all must hold before the builders start)

1. `node tools/test_accuracy.mjs` and `node tools/test_smoothness.mjs` print `PASS`.
2. `node tools/harness/capture.mjs --out <dir> --prefix p0 --times -280,0,200,1000` exits 0 with no page
   errors.
   - `fxLoaded` lists all 5 layers;
   - `programs == programsBefore`;
   - the draw calls are within 58 ± 2;
   - the frames look like the baseline: the stubs replace nothing, so the old effect still draws.
3. The same with `--legacy 1` gives the same frames as before phase 0.
4. `--squadron 1` writes frames, the first impact is aircraft 0's, and the meta shows 5 aircraft spawned
   over the run.
5. A layer copy with a deliberate `throw` in `update`, loaded with `--swap`, logs one error and the page
   keeps drawing.
6. `--swap js/vfx/sprites.js=js/vfx/stub/sprites0.js` runs green.

---

## 12. How builders test, and parallel safety

```
node tools/harness/capture.mjs --out <scratch>/<role> --prefix <role> --fxonly <layer> \
     --swap js/vfx/<file>.js=js/vfx/<file>.wip.js \
     --times -280,0,40,80,120,200,280,360,480,640,800,1000,1200,1600,2000,2500
powershell -NoProfile -File tools/harness/compare.ps1 -RefDir tools/harness/ref -RefImpact 16 \
     -OursDir <scratch>/<role> -Prefix <role> -Times "-280,0,40,80,120,200,280,360,480,640,800,1000,1200,1600,2000,2500" -Out <png>
```

- Scratch folder: `C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/analysis/<role>/`.
- `--cam close|side|top` shows shapes, `--quality LOW` shows LOW, and `--squadron 1` runs the whole
  sequence (compare later impacts with `-RefImpact 36`, 54, 67, 95).
- **S4 (`-RefImpact 67`) lands on bare ground and is the cleanest reference.**
- The harness picks a free port and a temporary browser profile, so any number of agents can run it at
  once. Each run takes about 20–40 s.
- To work against the reference stubs instead of a sprite engine or atlas that is changing, add
  `--swap js/vfx/sprites.js=js/vfx/stub/sprites0.js` or `--swap js/vfx/textures.js=js/vfx/stub/textures0.js`.

Before publishing, a builder checks:

- exit code 0 and no page errors, alone (`--fxonly <self>`) and with every layer on;
- `programs == programsBefore` in the meta (nothing compiled during play);
- `fx.stats()` within the budgets of section 4.3, and no sprites dropped;
- `replaces` lists a piece only once the layer looks better than the old piece;
- both node tests still `PASS` (only GROUND and AIRCRAFT edit files they could affect);
- `docs/sc2/<role>.md` says what was built, which numbers were chosen and why (GIF frame, measured value),
  links the comparison sheets, and lists any requests for files the role does not own.

---

## 13. Decisions left to the owner or the orchestrator

1. **Scale against gameplay.** SC2's visual footprint (decal 55 u, column base 36 u) is smaller than the
   game's 50 u blast radius. This design keeps SC2's proportions against the 28 u fighter (×1). The M3
   analyst notes that ×1.8 on the ground layers would match the damage radius instead.
2. **Napalm.** The GIF shows none, and the harness defaults to napalm off. The game's checkbox stays on
   by default; the owner may want it off for the SC2 look.
3. **Reticle and path lines.** SC2 shows neither. They stay (gameplay UI); `show-paths` stays checked
   by default.
4. **`TL.K`, the bloom gain, the light peak** and the soot darkness are tuned in phase 2 against the
   comparison sheets.
