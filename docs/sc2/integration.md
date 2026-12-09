# Integration (phase 0): what changed, the hub contract, flags and gotchas

Owner: INTEGRATION. Authority: `SPEC.md` > this file > `architecture.md`. Written 2026-11-15 after phase 0.
Everything here is live in the tree; the five layers, `sprites.js` and `textures.js` are working stubs
that builders replace.

## 1. Status: phase-0 checks (SPEC 2.10)

| Check | Result |
|---|---|
| `node tools/test_accuracy.mjs`, `node tools/test_smoothness.mjs` | both `PASS` |
| `capture.mjs --times -280,0,200,1000`: default (level), `--technique toss`, `--squadron 1`, `--quality LOW` | exit 0, no page errors; `fxLoaded` = core, column, ground, aircraft, camera; `programs == programsBefore` (24/24 HIGH, 41/41 after the LOW switch) |
| Draw calls (HIGH, single strike) | 59 at +1000 ms (baseline 59), 61–63 around the impact (legacy particles); LOW 23–27 |
| Stub layers: old effect still draws | stubs vs `--legacy 1`, napalm off: max 4/255 per pixel (the flash light's one-tick timing); see gotcha 4 for napalm on |
| `--legacy 1` vs the pre-phase-0 tree (`backup_before_sc2_vfx_2026-11-14.zip`, same new harness, `--cam sc2old --napalm 1`) | bit-identical, all 4 frames |
| `--squadron 1` | 5 aircraft; impacts at +0/48/91/122/190 ticks exactly; each within 1.2e-13 u of its aim point; aircraft 0 lands on S1's screen point (193.6, 169.5) GIF px |
| `--swap js/vfx/billows.js=js/vfx/stubs/throwing0.js` | exactly one error ("layer column.update threw; layer off for the session"), every frame still drawn (exit 1 only because of that logged error) |
| `--swap js/vfx/sprites.js=js/vfx/stubs/sprites0.js,js/vfx/textures.js=js/vfx/stubs/textures0.js` | exit 0, frames identical |
| G (theme) | no new program; with today's `ground.js` (no `setTheme`) a no-op with status "Ground: grass (no desert theme yet)" |
| Release-predicted impact (`ReleaseEvent.impact.t0`) vs `ImpactEvent.t0` | equal to 4e-15 s, x/z exact (level, toss, dive-glide) |
| `impactPx` at `--cam sc2 --anchor 1` / `--anchor 4` | (193.6, 169.5) vs GIF (193, 170); (325.2, 238.0) vs (324, 237) |
| `measure.mjs --ref 16` on the GIF itself | reproduces SPEC 3.0's S1 row at 0 ms exactly (top 101, white 3553, orange 3289, comp 7662, capW 63) |

Baseline in the new harness: single level strike, seed 1, impact tick 307, HIGH 59 draw calls at
+1000 ms. Squadron peak today: 86 draw calls (legacy effects of overlapping strikes + 5 reticles); the
SPEC budget is 85, which the sprite layers must meet once they replace the legacy pieces.

## 2. Files, one by one

### New
- `js/vfx/strikeFx.js` — the hub (SPEC 2.3), frozen. Details in section 3.
- `js/vfx/common.js` — SPEC 2.4 exactly, frozen. Plus `fract`, `hexRGB(hex, out)`.
- `js/vfx/timeline.js` — SPEC 2.5 values (owned by COLUMN from now on). Adds `CADENCE` (ms) and
  `SQUAD_OFFSETS` for reference; `squadron.js` keeps its own copy in ticks so a timeline edit cannot
  move gameplay.
- `js/vfx/sprites.js` = byte copy of `js/vfx/stubs/sprites0.js`; `js/vfx/textures.js` = byte copy of
  `js/vfx/stubs/textures0.js` (SPRITES / TEXTURES replace them).
- `js/vfx/impactCore.js`, `billows.js`, `groundFx.js`, `aircraftFx.js`, `cameraFx.js` — the layer
  template (SPEC 2.8) with no behaviour, header comments listing the pieces and ramp rows each may take.
- `js/vfx/stubs/` — frozen fallbacks: `sprites0.js`, `textures0.js`, `timeline0.js` (the seed timeline,
  importing `../common.js`), `layer0.js` (the template), `throwing0.js` (a test fixture whose `update()`
  throws after an impact).
- `js/entities/squadron.js` — working Squadron ×5 (section 6). AIRCRAFT owns it from now on.
- `tools/harness/measure.mjs` (Appendix A) and `tools/harness/png.mjs` (copy of
  `docs/sc2/impact_crops/scripts/png.mjs`).

### Edited
- `js/core/game.js`
  - settings: `showPaths: false, napalm: false, squadron: true` (SPEC 5.1); `this.fx`, `this.squadrons`, `this._Squadron`.
  - `init()`: `await this._initFx()` after the status line, before `_spawnTargets()` / `_warmUpShaders()`.
    `_initFx()` imports the hub (unless `window.__fx.legacy` or `?fxlegacy=1`) and `squadron.js`, each in
    try/catch. `get simTime()`.
  - Keys (ignored while a text field, slider or select has focus, or with Ctrl/Alt/Meta): Q →
    `game.setQuality(q)`; G → `stage.setTheme(desert|grass)` + status; C → `stage.resetView()` + status;
    WASD / arrows → `stage.panKey(code, down)` (keyup releases; window blur releases all).
  - `setQuality(q)` (new): `stage.setQuality`, `fx.setQuality`, then the warm-up again without the hub
    part, with `Math.random` swapped out (gotcha 1). Before, the first LOW strike compiled 4 programs mid-flight.
  - `_warmUpShaders(withFx = true)`: `fx.warmUp(...)` first, `fx.endWarmUp()` right after `stage.render()`.
  - Bindings: napalm also calls `fx.setNapalm`; new `enable-squadron`.
  - `_onPointerDown`: squadron if the box is on and the class loaded, else `callStrike`.
  - `callStrike(target, technique, opts)`: passes `opts` to `Aircraft`, reticle unless `opts.reticle === false`,
    `fx.spawn({ aircraft, t0: _simTime })`, returns the aircraft.
  - `callSquadron(target, technique)`: resolves "random" once; any throw falls back to `callStrike`.
  - `releaseBomb`: `bomb.technique`, `bomb.squad`, `sound.release?.()`, `fx.release({ aircraft, bomb, pos, vel, t0: _simTime + 1/60 })`.
  - `_detonate(bomb, x, z, frac)`: `fx.impact({...})` right after the `scale` draw (SPEC 2.10 item 9).
  - `tick()`: squadrons first (a throw drops that squadron), `impact.frac` to `_detonate`, `fx.step` after `vfx.now`.
  - `_frame()`: `fx.update(renderTime)` after `stage.updateCamera()`.
- `js/entities/aircraft.js` — `opts = {}` (rand, squad), `this.squad`. Nothing else.
- `js/entities/bomb.js` — `step()` also returns `frac`. Nothing else.
- `js/entities/effects.js` (Reticle only, no other role owns it) — `new Reticle(game, x, z, impactTick, { radius, style })`.
  `style: 'sc2'` = uniform `uStyle` 1 in the same shader (one program). Look as of refine round 2
  (section 11.1; the phase-0 salmon (0.80, 0.42, 0.33) at a 0.55 was too faint): outer band 2.5 u at the
  rim, inner band 1.5 u at 0.7 R widening to 2.2 u and redder on the camera side, a pink haze 3 u either
  side of the outer band, a thin countdown arc at 0.85 R that runs out clockwise from screen-up at the
  exact impact tick, a 1 u centre dot, no blink, fade-in 4 ticks, fade-out 10 ticks (167 ms). Default
  style unchanged.
- `js/core/scene.js` — themes, SC2 default view, pan, `setView`, `cameraOffset` (section 5).
- `js/core/post.js` — `this.bloomGain = 1`, multiplied into `uBloomStrength`.
- `index.html` — Flight paths and Napalm unchecked, "Squadron ×5" toggle (checked), hint line with
  WASD / C / G, `main.js?v=7`, `styles.css?v=6`, an empty favicon (`data:,`).
- `css/styles.css` — the hint shrinks to 11 px below 1250 px wide.
- `tools/harness/capture.mjs` — section 7.
- `README.md` (js/vfx layout, squadron, keys), `CHANGES.md` (phase-0 entry).

## 3. The hub (`js/vfx/strikeFx.js`)

### Loading order (`init()`)
1. WebGL2 required (else `init()` throws, `game.fx` stays null, old effects only).
2. `timeline.js`, falling back to `stubs/timeline0.js`.
3. Layer modules, each `import()` in its own try/catch; layers excluded by the init flags are not imported at all.
4. Ramps: `TL.RAMPS`, then each loaded layer's `export const RAMPS` rows, only for the rows
   `C.RAMP_OWNER` gives that layer (others: `console.warn`, ignored).
5. `textures.js` → `buildAtlas(renderer, { ramps })`, falling back to `stubs/textures0.js`.
6. `sprites.js` → `new SpriteEngine({ THREE, scene, renderer, atlas, quality, hdr })`, falling back to `stubs/sprites0.js`.
   Any object a failed attempt added to the scene is removed before the fallback runs.
7. `createLayer(ctx)` per layer in LAYERS order (core, column, ground, aircraft, camera); a throw skips
   that layer (and removes what it added to the scene).
8. The light pool takes `game.vfx`'s 4 PointLights; the legacy guards are installed; `__fxOnly/__fxOff` applied.

Every failure is `console.error` (so the harness exits 1) and listed in `fx.stats().errors`.
`fx.stats().modules` says which file each of timeline/textures/sprites came from.

### Flags (exact names)
| Where | Name | Effect |
|---|---|---|
| before load | `window.__fx = { only: [...], off: [...], legacy: true }` | read once at `init()`; excluded layers are not imported; `legacy` skips the hub entirely |
| URL | `?fx=core,column`, `?fxoff=ground`, `?fxlegacy=1` | the same |
| any time | `window.__fxOnly = ['column']`, `window.__fxOff = ['old']` (arrays or comma strings) | checked every `update()`, applied through `enable()` when they change |
| console | `game.fx.enable('column', false)` | off: calls the layer's `disable()` once and gives its legacy pieces back |
| harness | `--fxonly a,b`, `--fxoff a,b`, `--legacy 1` | set `window.__fx` before page scripts |

Names: `core`, `column`, `ground`, `aircraft`, `camera`, and the pseudo-layer **`old`** = every legacy
visual piece at once. `old` is on unless excluded: `--fxonly column` hides the legacy effect (add `old`
to keep it: `--fxonly column,old`), `--fxoff old` keeps all layers and hides the legacy effect.
A layer excluded at init cannot be enabled later (it was never imported).

### Events (read-only objects, one per event, same object to every layer)
- `ImpactEvent { id, seed, t0, x, y: 0, z, pos (Vector3), vel (u/s), speed, dir, fwd, side, heading, dip, scale, frac, technique, squad, napalm, burnSec }`.
  `t0 = _simTime + frac/60`. `vel` is in u/s (the bomb's u/tick × 60). `fwd` is horizontal, `side = (−fwd.z, 0, fwd.x)`.
- `ReleaseEvent { id, seed, t0, aircraft, bomb, pos, vel (u/s), fwd, technique, squad, impact: { x, z, t0 } }`.
  `t0 = _simTime + 1/60` (the tick the bomb first moves). `impact` comes from `flyToGround` with the
  bomb's own integrator; `impact.t0 = t0 + (ticks − 1 + frac)/60` equals the ImpactEvent's t0 (checked to 4e-15 s).
- `SpawnEvent { id, seed, t0, aircraft, technique, squad }`, `t0 = _simTime` (the start of the aircraft's first tick).
- `id` counts per kind from 0; `seed` = `hashInt(id + 1)` (+0x10000000 for releases, +0x20000000 for spawns).
- `squad` is `{ id, index, count }` or null.
- Draw from `ms = max(0, (t − ev.t0)·1000)` with `t` = `update(t)`'s render time. Never `Date.now()`.

### `ctx` (passed to `createLayer`)
`{ THREE, game, stage, scene, renderer, camera, sprites, atlas, C, TL, quality, lod, hdr, simTime(), lights: { flash(o), stop(tag) }, punch(o), shake(amount) }`
- `ctx.quality` / `ctx.lod` (1 HIGH, 0.5 LOW) and `ctx.hdr` are kept current by the hub.
- `lights.flash({ x, y, z, color, peak, dist, t0, track, flicker = 0, tag })` → handle `{ stop() }`.
  Intensity at render time t = `peak · key(track, (t − t0)·1000)`; freed after the last key. With all
  4 busy, the dimmest is taken. Idle lights: intensity 0, y −1000. `flicker` (0..1) uses `hash()`, not Math.random.
  `stop(tag)` frees every light with that tag. The legacy `vfx._flashLight` / `stopBurnLights` are shims onto
  this pool (tags `legacy` / `burn`).
- `punch({ t0, exposure: [[ms, k], ...] })` multiplies `stage.post.exposure` while it runs. For bloom, write
  `ctx.stage.post.bloomGain` yourself and restore it (only cameraFx should).
- `shake(amount)` is the original `stage.addShake`, callable whoever owns the `shake` piece.
- `frame` (2nd argument of `update`): `{ t, dt, camera, quality, lod, hdr, viewH, pxK }`; `pxK = viewH / (2·tan(fov/2))`
  turns world size / depth into pixels. The camera's matrices are current when `update` runs.

### Frame order
`game.tick()` → … → `fx.step(simTime)`. `game._frame()`: aircraft/bomb render → `vfx.update` → `terrain.update` →
`stage.updateCamera` → **`fx.update(renderTime)`**: isolation check, HDR check, camera matrices,
`sprites.begin(t)`, each live layer's `update(t, frame)` (timed into `stats().layers[name].ms`), lights,
punches, legacy visibility, `sprites.end(camera)` → `stage.render()`.

### Legacy switch-off
- Guards wrap `vfx.explosion` (explosion), `vfx.strikeDebris` (debris), `hud.flash` (flash),
  `stage.addShake` (shake), `vfx.releaseFlash` (releaseFlash), `vfx.engineExhaust` (exhaust),
  `vfx.flameTrail` (bombTrail), `vfx.napalmTail/Ignite/Burn/Smoulder` and `vfx.burnLight` (napalmFx).
  A guarded call does nothing while `fx.owns(piece)`: some live, enabled layer lists the piece in
  `replaces`, or `old` is off.
- Every frame: `vfx.fire.points` hidden when explosion, exhaust, bombTrail, releaseFlash and napalmFx are
  all owned; `vfx.smoke.points` when explosion, debris, bombTrail and napalmFx are; `vfx.flames.points`
  when napalmFx is; the engine/bomb streaks when exhaust is; the shock rings when explosion is; each
  `GroundDecals` item's **material** (not the mesh: `terrain.update` reads `d.mesh.visible` for the
  burned grass) when decal is.
- Gameplay never changes: the `Napalm` entities still burn and damage; only their drawing is guarded.

### Math.random isolation
three.js draws `Math.random` for every object's uuid. Everything the hub runs (`init()`, every layer
call, every sprite-engine call, the warm-up) runs with `Math.random` swapped for the hub's own
`mulberry32(0x5eed5c2)`, then restored. So adding meshes in `createLayer` no longer moves the targets or
the strike's flight path, and a layer that calls `Math.random` by mistake is still deterministic. Legacy
code still draws from the real `Math.random` exactly as before.

## 4. Stubs: what they do and do not do
- **`sprites0.js`**: the full SPEC 2.6 API; one `RawShaderMaterial` (GLSL ES 1.0; raw, so shadows on/off
  do not change its program) shared by 4 `InstancedBufferGeometry` meshes `fx-sprites-ground/volume/glow/spark`
  (renderOrder 2/20/21/22, hidden when empty). Modes, cells, flipbooks (nearest frame), ramps with
  `heatK`, cover blend, and also (beyond SPEC's stub list) `erode`, `pull` and a back-to-front VOLUME sort
  (+`sortBias`), and the composite's tone curve when `setHdr(false)`. No frame blending, boil, ground
  softness or near fade. `put()` returns false when a batch is full (`stats().dropped`).
  `stats()` adds `droppedTotal` and `stub: true`.
- **`textures0.js`**: CPU placeholders per cell class at **64 px** cells (`atlas.cellPx` = 64; the real
  atlas is 256 — always read `atlas.cellPx`, never assume), ramps 256 × 8 from the merged rows,
  `atlasCanvas()` for dumps, `stub: true`.
- **Layer stubs**: `replaces: []`, every method a no-op, `RAMPS = {}`.

## 5. Scene and camera (`js/core/scene.js`)
- **Default view: SC2's** (`VIEWS.sc2` = phi 56°, theta 0, radius 340, fov 27, target (0, 0)), set in the
  constructor, so it does not depend on cameraFx (SPEC 5.1 item 4). `VIEWS.overview` = the old view
  (45°, 566 u, fov 60).
- `stage.setView({ phi, theta, radius, fov, target: {x, z}, snap, asDefault, easeFov })` — **angles in degrees**.
  Eased targets (rate 9/s) unless `snap`. `fov` is applied at once (SPEC 2.10) unless `easeFov`.
  `asDefault` makes this view what C returns to. Clamps: phi 0.15 rad … 90° − 0.05 rad, radius
  120–1500, fov 5–120, target ±500 u. Missing fields keep their value. `stage.view` reads the targets back in the same units.
- `stage.resetView()` (key C): to the default view; if already there, to the overview. Returns
  `'default'` or `'overview'`. Eases the fov too.
- Pan: WASD / arrows at 0.9 × radius u/s (`stage.panKey(code, down)`, `panKey(null)` releases all);
  middle-drag grabs the ground (screen-vertical scaled by 1/sin(phi)). The camera looks at `(_tx, 0, _tz)`.
- `stage.cameraOffset` (Vector3, zero): added to the eye and the look-at point every frame. This is the
  hook for cameraFx's thump; the harness adds it to its camera too. The legacy `addShake` (Math.random)
  is unchanged and relative to the pan target.
- Themes: `stage.setTheme(name)` calls `terrain.setTheme?.(name)`. **Contract for GROUND:** return
  `{ sky, fogNear, fogFar, ambient: [hex, i], sun: [hex, i], fill: [hex, i], sunDir: [x, y, z] }` (any
  field may be missing: today's grass value is used), or null/undefined when the theme does not exist.
  The stage applies them to the background, fog and the three lights (`stage.ambient`, `stage.sun`,
  `stage.fill`; `sun.position = normalize(sunDir)·900`). No light is added, nothing recompiles.
  `stage.themeName` ('grass' until a theme applies). If `ground.js` exports `DEFAULT_THEME`, the
  constructor applies it.

## 6. Squadron (`js/entities/squadron.js`)
`new Squadron(game, target, technique, angleDeg)`; `step()` first in every tick, false when all 5 are out.
- Aim points: SPEC 1.9 offsets turned by `stage._theta` at the click. Heading 35° east of screen-north
  ±3° from `hash(k, seed)`; path draws [azimuth, 0.25, 0.2, 0.75, 0], then `mulberry32(seed + k)`.
  One `Math.random()` per squadron (the seed).
- All 5 paths are built at the click (pure), so `plan` is known at once:
  `squadron.plan = [{ index, aim: {x, z}, azimuth (rad), azFrac, own (the path's impact tick), spawnTick, impactTick }]`,
  `squadron.impactTicks`; ticks counted from the click (tick 1 = the first after it).
  A spawn delay of d ticks creates the aircraft in tick d + 1 (an aircraft created in a tick's squadron
  step first moves in that tick), so impacts land on I0 + [0, 48, 91, 122, 190] exactly.
- Aircraft only through `game.callStrike(aim, technique, { rand, squad: { id, index, count: 5 }, reticle: false })`.
- 5 reticles at the click: `new Reticle(game, x, z, impactTick, { radius: 24, style: 'sc2' })`.

## 7. Harness (`tools/harness/capture.mjs`, `measure.mjs`)
- Cameras: `sc2` (default) = fov 27, at = T, eye = T + (0, 281.9, 190.1), T = impact − G[anchor]
  (`--anchor 1..5`, SPEC 0.4), or with `--squadron 1` T = click − (1.8, 0, 7.4). `sc2old` = the old
  preset (`--cam sc2old` for comparisons with older captures). `follow` = aircraft 0 + (0, 60, 75), fov 32.
  `close`, `side`, `top` unchanged, centred on the first impact point.
- Timing: one tick per rendered frame (dt = 1000/60 + 1e-6 ms, alpha ≈ 0); ticks counted with
  `Math.round(game._simTime·60)`; the frame for label ms is rendered after tick `impact + 1 + round(ms·0.06)`.
  Its effect age is ms + (1 − frac)·16.7 ms (e.g. 14.07 ms at label 0 for seed 1).
- `--napalm` defaults to 0. `--quality LOW` goes through `game.setQuality`. `--swap real=wip[,...]`
  serves the wip file's bytes at the real URL (the meta lists `swapServed`). `--ruler 1`: a 120 u pole
  with 10 u bands at impact + 30 u screen-right, rendered before `programsBefore`. `--eval` runs before the strike.
- Meta: per frame `{ ms, tick, age (ms), calls }`; per capture `programsBefore`, `programs`, `fx`
  (`fx.stats()`), `fxLoaded`, `impactPx` (GIF px), `impacts` (tick, x, z, frac, t0, miss, squad index; recorded
  even with `--legacy 1`), `squadronPlan`, `warnings` (console warnings), `errors`.
- `measure.mjs --ours <dir> --prefix <p> --ref 16|36|54|67|95 [--times]`: needs a negative frame in the
  capture (our baseline); GIF baseline = ref − 3; GIF frame = ref + round(ms/40); writes `<p>_measure.json`.
- `compare.ps1` unchanged.

## 8. Deviations (from `architecture.md`, and where SPEC left room)
1. `setView` angles are in degrees (architecture wrote "phi: 55°" with no unit); SPEC 1.10's
   values (56°, 27°, 340 u) are used, not architecture's 55°/32°/400 u.
2. The SC2 view is the scene's own default, not set by cameraFx (SPEC 1.10 has cameraFx set it; SPEC
   5.1 makes it the game default). cameraFx may still call `setView({... snap: true, asDefault: true})`; it changes nothing.
3. C toggles default ↔ overview (SPEC 1.10 "C returns to the default view" and 5.1 "the old overview on
   key C" both hold). `easeFov` exists only so this glide is smooth.
4. The `old` pseudo-layer (not in SPEC): needed so `--fxonly column` shows a layer alone.
5. `js/entities/effects.js` (Reticle), `tools/harness/measure.mjs` and `png.mjs` were edited/created
   by INTEGRATION per SPEC 2.1 (outside the build prompt's list; no other role owns them).
6. `sprites0.js` implements erode, pull, the VOLUME sort and the tone curve (SPEC said the stub has
   none); `textures0.js` uses 64 px cells (per SPEC), so `cellPx` differs from the final 256.
7. The legacy-light shim ages lights by render time from `vfx.now − 1/60` (legacy aged them by frame dt);
   flicker uses `hash()`.
8. Math.random isolation in the hub (section 3) and in `game.setQuality`'s warm-up (not in any doc).
9. `game.setQuality(q)` is new (the Q key and the harness use it).
10. Event counters and seeds are per kind (impact/release/spawn), not shared.
11. `squadron.js` keeps its cadence in ticks and its offsets locally instead of reading `TL.CADENCE`, so
    COLUMN's timeline edits cannot move gameplay.

## 9. Gotchas
1. **uuid draws.** Any `new THREE.Object3D/Material/Geometry/Texture` draws `Math.random` 4×. Inside
   hub calls this is isolated; outside (e.g. a module top level that builds objects at import time) it
   is not, and moves the targets and flight paths. Build objects in `createLayer`, never at import time.
2. **Programs.** Every program must exist before the strike (`programs == programsBefore`). Put each
   material in the scene at `createLayer` (hidden is fine: `renderer.compile` traverses invisible
   objects) or show it in `warmUp()`. Raw shaders do not depend on shadows; `ShaderMaterial`s do, and
   are recompiled by `game.setQuality`'s warm-up only if they are in the scene.
3. **The harness overrides the camera** after `updateCamera` every frame (plus `stage.cameraOffset`).
   The legacy `addShake` jitter never shows in captures; `setView` from a layer is overridden too.
4. **Old look with napalm on.** The legacy burn-light flicker drew `Math.random` every frame; the shim
   uses `hash()`, so the legacy particle stream diverges once napalm burns (same statistics, ~2 % of
   pixels differ at +1000 ms). With napalm off (the default) stubs match legacy within 4/255.
5. **`--fxonly <layer>` hides the old effect** (including its explosion light, which lights most of
   the frame). Add `old` to keep it.
6. A layer's first throw kills it for the session (its `disable()` is called); there is no retry. Look
   at `fx.stats().dead` / `errors` in the meta.
7. `owns()` is true for every piece while `old` is off, so guarded legacy calls are skipped entirely
   (nothing is spawned and hidden).
8. Reticle materials are per strike (legacy design); the warm-up pins one, so the program never goes away.
   Both reticle styles share it.
9. The DevTools port file can be busy for a moment when several captures start at once; the harness retries.

## 10. Requests to other roles
- **GROUND:** implement `Terrain.setTheme(name)` with the return contract of section 5 and export
  `DEFAULT_THEME` (e.g. 'desert'); G toggles desert ↔ grass.
- **AIRCRAFT:** `squadron.js` is yours (keep `plan`, `impactTicks`, `step()` → bool, aircraft 0 at once).
  `stage.setView` takes degrees; the thump goes into `stage.cameraOffset` (restore it to zero).
  `game.sound.release?.()` is already called in `releaseBomb`.
- **SPRITES / TEXTURES:** keep the stub signatures; `atlas.cellPx` tells layers the cell size.
- **COLUMN:** `timeline.js` is yours; `squadron.js` does not read it.

## 11. Refine round 2 (2026-11-15): judges' fixes

Evidence folder: `C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/build/integration/r3/`
(`sqb_*` = before, `sqa_*` = after, same tree, same command:
`capture.mjs --squadron 1 --cam sc2 --times -1500,-600,-280,0,200,800`). Every capture below exited 0 with
no page errors and `programs 25 -> 25` (LOW 42 -> 42). `node tools/test_accuracy.mjs` and
`node tools/test_smoothness.mjs`: both PASS.

### 11.1 Squadron rings (`js/entities/effects.js`, Reticle style `sc2`): fixed

What changed (still one program, one shader for both styles; default style untouched, see `pair_toss.png`):
- Bands: colour (0.95, 0.53, 0.42) at a 0.65 (was (0.80, 0.42, 0.33) at 0.55). Outer band 2.5 u, now
  really 2.5 u: it used to end 0.3 u inside the rim and was clipped by the disc edge.
- Inner band 1.5 u at 0.7 R, a 0.8 and 2.2 u wide on the camera-side half, so it reads as the GIF's thick
  near crescent. "Camera side" comes from three's built-in `cameraPosition` against the aim point
  (new uniform `uC`), with a smoothstep over ±0.35 of the cosine, so it also holds at `--cam close` and
  after a pan or orbit.
- On the near half the colour shifts toward (0.93, 0.38, 0.28): fully for the inner crescent, halfway for
  the outer band. This matches the GIF's strongest segments; the judge's colour alone gave G about 30 too
  high there. Over a dark floor, (0.93, 0.38, 0.28) at 0.8 gives (213, 94, 69); GIF ring C's near side
  over its dark floor measures (215, 102, 68).
- Haze: colour (0.90, 0.55, 0.50) at a 0.18, 3 u either side of the outer band (flat for 1 u, then fading
  out by 3 u), composited under the bands. The disc now reaches R + 3.5 u (`SC2_HAZE_PAD`; new uniform `uK`
  = the mesh scale).
- The countdown arc is thinner (0.6 u) and fainter (a 0.4), so the double ring leads. The GIF has no arc;
  SPEC 1.9 asks for a thin one.

Measured on `sq*_tm1500.png`, vertical profile at x = 586 through S3 (3-px mean, every 2nd row):

| | before (`sqb`) | after (`sqa`) | GIF f000 (doc / x = 232 profile) |
|---|---|---|---|
| floor | (145–157, 127–135, 104–110) | same | (147–170, 130–136, 119) |
| outer band | (177–182, 115–118, 92–96) = +28, −14, −13 | (209–217, 132–135, 106–110) = **+60, +1, −3** | (204–217, 135–141, 108–126) = +60, +5, −5 |
| near inner crescent | (177–186, 112–117, 91–96) | **(217–219, 105–109, 80–87)** | strongest (210–232, 90–102, 65–80) |
| haze next to the outer band | none | +10 to +28 R over 3 u | "5–10 px pink haze" |

Sheets: `sheet_sqb_vs_f16.png` (before) and `sheet_sqa_vs_f16.png` (after) are compare.ps1 sheets at
-600, -280, 0, 200 and 800 ms. In the after sheet the rings read about as strongly as the GIF's at tile
scale. `zoom_before.png` and `zoom_after.png` put GIF f000 at 2x next to ours at 1x, the same scale.
`pair_close_low.png` shows `--cam close` (the crescent still faces the camera) and `--quality LOW`.
Still different: the GIF's rings are smudgier, with broken bands and more pink fill between the bands
where rings overlap. Ours are clean procedural bands. Nothing in the GIF numbers asks for texture noise,
so I left it out.

### 11.2 Stale live files (`tools/harness/capture.mjs`): fixed

- Before the browser starts, capture.mjs walks `js/**` (it skips `js/libs`). For every `X.wip.js` whose
  bytes differ from `X.js` and whose mtime is newer, it prints
  `STALE LIVE: js/vfx/impactCore.js (wip 06:56 vs live 03:41)`. If this run serves that wip through
  `--swap`, the line ends with `- this run serves the wip through --swap`.
- The list goes into `meta.staleWip` as `[{ live, wip, wipTime, liveTime (ISO), wipHHMM, liveHHMM, swapped }]`.
  The date is prefixed (`MM-DD hh:mm`) when the file was not saved today.
- After the summary line, a NOTE counts the stale files that this capture does not show.
- First run (`lvla`, 16:43): ground.js, groundFx.js and impactCore.js were stale. billows.js and
  textures.js had already been swapped in. A run with `--swap js/vfx/impactCore.js=...wip.js` (`log_lvlsw.txt`)
  marks that one as served. A later run (`log_pan.txt`) also caught timeline.js (wip 16:43 vs live 16:36).
- The check never changes the exit code; it only reports.

### 11.3 Stereo pan per bomb (`js/core/game.js` `_detonate`): fixed

- `this.sound.explosion(scale, { pan })`. Here `pan = clamp(NDC x, -0.8, 0.8)`, where NDC x = 2·sx − 1 and
  sx is the impact point projected through `stage.camera` (the camera as last drawn), normalised to 0..1.
- It uses a module scratch `Vector3` (`_ndc`), which draws no Math.random. A non-finite x gives 0.
  Nothing that draws or simulates reads it, and the `scale` draw is unchanged.
- Squadron run (`pan_meta.json` warnings, with `explosion` wrapped by `--eval`): the pans are
  -0.262, -0.099, +0.116, +0.239, +0.078 for S1..S5. S1 matches `impactPx` x = 193.6 / 525: 2·0.369 − 1 = -0.262.

## 12. Refine round 3 (2026-11-20): judges' fixes

Evidence folder: `C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/build/integration/r5/`
(`$R` below). `before/` = the live tree before this round, `after/` and `after2/` = the wips through `--swap`,
`live/` = the live tree after publishing (no swap). Commands (all from the project root, all exit 0, no page
errors, `programs 25 -> 25`, LOW `42 -> 42`):
`capture.mjs --squadron 1 --cam sc2 --times -1500,...,2200` (`sq`), `--cam side` (`side`), `--technique level --anchor 1`
(`lvl`), `--technique toss --anchor 1` (`toss`), `--squadron 1 --cam close` (`close`), `--quality LOW --squadron 1`
(`low`), `--technique dive-glide --angle 45` (`glide`). `node tools/test_accuracy.mjs` and `node tools/test_smoothness.mjs`: PASS.
Note: two captures of the same live tree minutes apart put one infantry unit at different places (`$R/c_inf.png`,
`$R/c_inf2.png`); `live2` (no swap) and every swapped run agree, so this came from a tree change by another role
between runs, not from these edits (nothing here draws `Math.random`).

### 12.1 Squadron ring over the fresh column (`effects.js`): fixed
- Cause: the ring already drew before the VOLUME sprites (renderOrder 3 < 20), but over the ball's soft,
  part-transparent edges and under the additive GLOW it still read, and it stayed at a 0.9 at +14 ms.
- Now both reticle styles draw at `RETICLE_ORDER = 1.5`: after the ground decals (1), **before CORE's GROUND
  sprites (2)**, so the lit ground, the pre-light disc and the red-orange base band lie over the ring (as SC2's
  ground light washes its ring out) and every fire sprite covers it.
- sc2 alpha: 1 until 3 ticks before the impact tick, 0.5 at the tick, 0.25 at +3 ticks (50 ms), 0 at +10 ticks
  (167 ms; SPEC 3.9: gone within 200 ms). GIF: ring B is visible at f015 and gone at f016-f019 (`$R/c_gB.png`);
  ring D is already washed at f066 (`$R/z_gif67.png`).
- Evidence: `$R/c_s2_ba.png` (S2 at age 14 and 94 ms: before / after / before / after; the pink arcs on the
  ball's lower left are gone, the arcs left on the right belong to S3/S4, still to come), `$R/c_s1b.png` (S1 at
  -40 / 0 / +40 / +80), `$R/sheet_sq_after_vs_f16.png` against `$R/sheet_sq_before_vs_f16.png`.

### 12.2 Health bars inside the column (`game.js`): fixed
- After `new HealthBars(...)`: `mesh.renderOrder = 15` (after the ground layers and the legacy particles 9/10,
  before the fire sprites 20-22) and `material.depthWrite = true` (the bar is 85 % opaque). Fire in front of a bar
  covers it; fire behind a bar stays behind it. State only: no new program, `target.js` untouched.
- Evidence: `$R/c_side.png` and `$R/c_side200.png` (before | after at side 0 and 200 ms: the bar in the middle
  of the column is gone), `$R/c_side_live.png` (live side 0 / 200 / 800).

### 12.3 Blast reticle fill under the pre-light (`effects.js`): fixed
- The blinking fill is multiplied by `smoothstep(0.06, 0.2, uLeft)` (new uniform `uLeft` = seconds to the impact
  tick): full until -200 ms, gone at -60 ms. The rings and the crosshair stay. Fade-out after impact 12 -> 9 ticks
  (150 ms).
- Mean colour over the 30-80 GIF px annulus at -40 ms (`$R/annulus.mjs`): before (186.1, 135.4, 90.1), after
  (183.7, 141.6, 94.8), GIF f066 around S4 (183.0, 137.4, 95.3): R - G 50.7 -> 42.1 (GIF 45.6). -200 ms unchanged
  (156.6, 118.5, 99.7). Crops: `$R/c_toss.png` (-400 before / after, -40 before / after). The B 90-94 vs the GIF's
  62-79 in the judge's core-only measure is CORE's pre-light colour, not the reticle.

### 12.4 Mottled sc2 ring with a thick near crescent (`effects.js`): fixed
- Inner band half-width `0.75 + 0.75 * max(cosN, 0)` u (1.5 u wide on the far side, 3 u at the point nearest the
  camera; `cosN` from three's `cameraPosition` against the aim point, so it holds at any view).
- Band alpha times `m = 0.82 + 0.36 * (0.7 * lobes(10) + 0.3 * lobes(23))`: static periodic value noise around
  the ring, seeded by the aim point, mean 1, 0.82-1.18 (0.7-1.0 of the local peak), so the round-2 mean (+60 R) holds.
  The outer band stays 2.5 u at a 0.65 x m (mean 0.65; the judge's 0.55 would undo round 2's measured +60 R).
- Profile at GIF x = 283 through S3 at -1500 (`$R/prof.mjs`): inner band bottom 3 px (107-109) -> 5 px (106-110),
  top 2 px (60-61, GIF 3 px); outer band (216-219, 118, 89-90) as before. Zoom `$R/ringzoom_ba.png` (3x, before |
  after), `$R/c_close.png` (close cam: the crescent faces the camera).

### 12.5 Countdown arc too faint (`effects.js`): fixed
- Arc at 0.83 R (was 0.85 R, so the wider arc keeps a gap to the outer band), +-0.6 u, dark red (0.75, 0.18, 0.12)
  at a 0.75. Over the last 300 ms the arc's whole track lights up, a 0.35 -> 0.6 (locked on), and goes out at the
  impact tick. Profile: the arc reads (172-184, 65-72, 45-51) against the bands' (216-226, 100-118, 72-90).
- Evidence: `$R/r0_all_before.png` vs `$R/r0_all_after.png` (reticle 0 at -1500 / -1000 / -600 / -280 / -40: the
  arc shrinks visibly frame to frame, the lock track shows at -280 and -40).

### 12.6 Single strikes keep the 55 u blast reticle (SPEC 5.1 item 5): not changed, owner decision
- The owner has not answered SPEC 5 question 5, so the default stays. New `game.settings.singleReticle`
  (`'blast'` default, `'sc2'` = the 24 u SC2 ring) so the owner can compare without a code change
  (harness: `--eval "game.settings.singleReticle='sc2'"`).
- Evidence for the owner: `$R/sheet_single_sc2_vs_f16.png` (SC2 ring) and `$R/sheet_single_blast_vs_f16.png`
  (blast reticle, before this round's fill fade), both against GIF f16 at -280..+160. The SC2 ring is much closer to
  the GIF; if approved, change the default in the `settings` line of `game.js`.

### 12.7 Harness filled C: (`tools/harness/capture.mjs`): fixed
- The profile rm in `cleanup()` sat in a `setTimeout` that never ran (process.exit came first), so every capture
  left its ~20 MB Chrome profile (`%TEMP%/ps-harness-*`) behind. 357 had piled up and C: was full (2.3 MB free;
  a crop write failed with ENOSPC).
- Now every planned exit goes through `shutdown()`: kill the browser, wait for its process (max 5 s) plus 300 ms,
  then `rmSync` with retries. A debug run confirmed its own profile was gone after exit. Each run also sweeps
  `ps-harness-XXXXXX` folders untouched for 2 hours (so a parallel capture never loses its profile): the first run
  removed 277 of them, C: free 2.3 GB -> 10.8 GB.

### 12.8 Requests
- **CORE:** the pre-light disc covers the ring only partly (cover 0.7 x a 0.325); in GIF f066 the ring is fully
  washed at -40 ms. A stronger pre-light cover would finish that without the reticle fading earlier.

## 13. Refine round 4 (2026-11-20): judges' fixes

Evidence folder: `C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/build/integration/r6/`
(`$R` below). Before = the round-4 captures in `.../build/round4/` and `$R/before/` (live tree, today). `after2/` = the wips
through `--swap`; `live2/` = the published tree, no swap (`$R/run.sh live2`: lvl, low, sq, side, glide, toss, hiR, loR, sqlow).
Every capture exited 0 with no page errors; programs constant (HIGH 25 -> 25, LOW 42 -> 42). `node tools/test_accuracy.mjs`
and `node tools/test_smoothness.mjs`: PASS. Files: `js/core/game.js`, `js/entities/effects.js` (wips byte-identical),
`README.md`, `CHANGES.md`.

### 13.1 Single strike heading (`game.js`): fixed
- `settings.sc2Heading` (default true). `callStrike` without `opts.rand` passes `_sc2PathRand(n)` (n = single strikes so far):
  draws `[azFrac, 0.25, 0.2, 0.25, 0.0]`, then `Math.random`. azFrac = 35° east of screen-north (`stage._theta` at the click,
  squadron.js's frame) ± 8° from `hash(n, 0x5c2a2)`; turn in from the left by 30°, break left by 45°. buildFlightPath draws
  exactly 5 values, so a single strike draws no `Math.random` for its path. Physics, solver, impact tick logic untouched.
- Level, seed 1: release / impact 256 / 307 -> 251 / 302 (miss 0). Warp-out star (lum >= 235 outside the column box,
  `$R/star.mjs`): before at GIF (331, 190) on the rock face at +280..+640; after at (260, 14), up-screen of the impact
  (GIF S1's blue warp flash is near (190, 30)). `$R/sheet_lvl_live2_vs_f16.png`: -280 fighter left of the target heading
  up-right, +80..+200 leaving at the top right, away from the camera. Glide/toss/LOW the same (`sheet_glide_live2_vs_f16.png`,
  `sheet_toss_live2_vs_f16.png`, `sheet_low_live2_vs_f16.png`).

### 13.2 Something to destroy at the impact (`game.js`): fixed
- **Garrison**: ordinary infantry `Target`s (same HP, same `_blastDamage`), placed greedily from hashed candidates so that
  the default aim point (the default view's look-at point, where the harness clicks) has >= 6 posts within 20 u and >= 4-5
  within 11 u, and each squadron aim point (squadron.js's `SQUAD_OFFSETS`, imported, fallback copy) has >= 6 within 20 u.
  Posts 10 u apart, clear of building footprints. Result today: 32 units, cover `[4 core, 9, 6, 6, 6, 6, 6]`. They mill at
  0.02-0.045 u/tick and are leashed to 5 u of their post (so within 25 u of their centres).
- **Determinism**: the garrison is built and stepped under its own `mulberry32(0x6a77150)` (`withRandom`), after the 25 random
  targets, so the game's stream is unchanged: squadron plan 299/347/390/421/489 and azimuths -52.9..-57.6 equal round 4;
  `hiR` (heading off) 256/307 equals round 4's HIGH.
- **Look**: every infantry unit (10 wanderers + garrison) is drawn by ONE `InstancedMesh` (13-box armoured trooper,
  vertex colours: gunmetal body, dark-red pads and helmet, 13.4 u tall, x1.4 of the 9.55 u model since the GIF's units are
  about 1/4 of the column's height); target.js's red cylinders leave the scene. Draw calls: single strike 57 -> 49,
  squadron peak 68 -> 60, LOW 23 -> 24 max. The program is compiled at init (programs equal before/after the strike).
- **Kills**: the default single strike kills 5 garrison units (before: 0 units within 50 u); the squadron kills 29 of 32
  (onKill hook, `$R/kills2/`). Killed by a strike: charred (instance colour x 0.25) and slumped (scale 1.2, 0.4, 1.2) for
  180 ticks (3 s), then target.js hides them; buildings get their material x 0.25 permanently.
  Crops: `$R/c_core.png` (-280 / 0 / 200 / 480 / 1600 / 2500: the ring of charred corpses at the centre from 1600),
  `$R/sheet_sq_live2_vs_f16.png` (the five strikes walk across the garrison; corpses strewn by +3200).
- **Health bars** (`settings.healthBars`, default `'sc2'`): none while `game.view === 'default'` (the SC2 view; the GIF
  shows none); in the overview (key C sets `game.view`) or with `'always'`, none within 35 u of an impact younger than 2 s
  (render time). Checked with `--eval "game.view='overview'"` at +200 side: 10 of 10 bars within 35 u hidden, 43 others shown
  (`$R/after3/bars_meta.json`); `$R/c_after3.png` row 1.
- Napalm on (`after3/nap_*`) and `--legacy 1` (`after3/leg_*`) run without errors; napalm burn tints a unit through the
  instance colour (target.js's emissive is on a material that is no longer drawn).

### 13.3 Reticles (`effects.js`): partly fixed
- sc2 style: the countdown arc a 0.75 -> 0.18, the lock-on track 0.35..0.6 -> 0.1..0.18 (`$R/c_ring_ba.png`, round-4 vs now
  at -1500: the dark arc is gone to a hint).
- Single-strike default stays `'blast'`: SPEC 5.1 item 5 is the owner's call and he has not signed it off. `--eval
  "game.settings.singleReticle='sc2'"` shows the alternative (round 3, `r5/sheet_single_sc2_vs_f16.png`).

### 13.4 LOW and HIGH like for like (`game.js` `setQuality`): fixed
- `stage.setQuality` (new render targets, terrain) drew `Math.random` for uuids outside the old swap. The whole of
  `setQuality` (stage, hub, warm-up) now runs under the private LCG. Same tree, heading off: before HIGH 256/307 vs LOW
  269/320 (`$R/before/`); after 256/307 both (`live2/hiR`, `live2/loR`); heading on 251/302 both (`live2/lvl`, `live2/low`).
- LOW's 42 programs vs HIGH's 25 are not the sprites': the program list (`$R/prog/`) shows the two sprite
  RawShaderMaterials once each in both; the 17 extra are the lit materials' shadow-off variants. three.js r128 keeps each
  material's earlier programs cached until the material is disposed, so after the switch every lit material holds its
  HIGH and LOW program. Both sets exist before the strike; nothing compiles during play.
- LOW's `endMsMax` 2.7 ms is load noise, not LOW: the same tree gave LOW 8.5 ms (`after2/low`, captured with two others in
  parallel) and 0.3-0.4 ms (`after2/loR`, `after2/sqlow`). No request to SPRITES.

### 13.5 Notes for other roles
- AIRCRAFT: `squadron.js` is unchanged (its wip of 16:06 is not live). The single strike now uses the break to the left
  (draw 0.25); the squadron uses 0.75 (right). If the squadron should leave up-screen too, change draw 4 there.
- Everyone measuring: see 13.6 (`--garrison 0`). `--fxonly` does not hide the units: they are not an fx layer. They
  draw in the opaque pass, so a unit standing in front of a column covers its lower edge there.

### 13.6 The garrison and `measure.mjs` (`capture.mjs`, `measure.mjs`, `game.js`): new, read this before measuring
- The troopers' red pads pass Appendix A's fire mask wherever they differ from the baseline frame (units mill, die, get
  lit by the fire). Same tree, `--anchor 1`, ref 16: +80 orange 9411 -> 10893, baseW 131 -> 118; +1200 comp 25 -> 4333
  (`$R/meas/L0_measure.json` without the garrison vs `L1_measure.json` with it).
- `capture.mjs --garrison 0` sets `game.settings.showGarrison = false` before the strike (units hidden, still take
  damage; meta `garrison: false`). `measure.mjs` prints a note when the capture had the garrison visible.
  **Column / core metrics: capture with `--garrison 0`.** Visual sheets for judges: leave it on (default).
