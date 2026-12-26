# Precision Strike

A StarCraft II–style air-strike game that runs in the browser — Three.js, no build step — played on a 3D model
of the USTH Hoa Lac campus.

Armed men hold the campus: squads of troopers and their cars patrol between the buildings, at their real size.
Click a building or a spot on the ground and a fighter from your flight line of ten comes in and puts one bomb
dead on the reticle. Fly the SC2 Precision Strike lane or one of the classic runs (Level, Dive-Level, Dive-Glide,
Toss) and watch the fighter's path and the bomb's arc. A fire column rises from the ground and leaves a burning
patch and a smoke column; the trees around it catch fire and burn black; buildings burn, blow apart and collapse
into smouldering ruins, then rebuild. For the big moments there is a tactical nuke.

![The campus, the HUD and the flight line](docs/screenshots/campus.jpg)

| A strike on its way (the fighter's path and the bomb's arc) | The fire column and the burning trees |
|---|---|
| ![A strike on its way](docs/screenshots/strike.jpg) | ![Fire and burning trees](docs/screenshots/fire.jpg) |
| **The aftermath: a burning building, charred palms** | |
| ![The aftermath](docs/screenshots/aftermath.jpg) | |

## Running the game

**Play online:** <https://nam-usth.github.io/precision-strike/> — published by GitHub Pages on every push to `main`
(`.github/workflows/pages.yml`; only `index.html`, `css/`, `js/` and `assets/` go online). The repository settings
must have **Pages → Source: GitHub Actions**.

To run it locally you need a browser with WebGL 2 and, for the local server, Node.js 18 or newer. ES modules need
HTTP (not `file://`). No build step, no dependencies:

```bash
node tools/serve.mjs
```

Then open http://localhost:8765 and press **Start**. If port 8765 is taken (the campus project's own viewer uses it),
name another: `node tools/serve.mjs 8777`. An internet connection is needed for three.js (loaded from a CDN) and the
UI fonts (Google Fonts).

## How to play

| Input | Action |
|---|---|
| Left-click a building or the ground | call a strike, or launch the nuke (payload Nuke); outside the campus nothing happens |
| N | ordnance: bomb / nuke (also the Ordnance panel on the right) |
| T | next bombing method (also the Bombing method panel on the left) |
| P | flight paths on / off (also the switch at the top right) |
| 1-9, 0 | pick the fighter that flies the next strike (also a click on its card) |
| Click / drag the minimap | the camera looks there |
| Right-drag / wheel | orbit / zoom |
| WASD, arrow keys, middle-drag | pan |
| C | the close-up (pitch 56°, FOV 27°, 340 u) or the campus view (the game opens on it) |
| H | health bars: all units, damaged units, off (a building shows its bar once it is damaged) |
| Q | graphics HIGH / LOW |
| F | FPS, draw calls, geometry and shader counts |

The game opens on the campus viewer's home view (its `web/main.js`): the reference camera of the export's
`scene.json`, the one the aerial picture the model was fitted to was taken from (pitch 10.9°, yaw −17.2°, FOV
23.4°, 978 u from the look-at point; `campus.homeViewOf`). Key C switches between it and the close-up. Without a
camera in `scene.json` the overview is the old fitted one (pitch 38°, yaw −60°, FOV 40°).

**Fighters** (`js/entities/hangar.js`, pure): there are 10. A strike takes a ready one, and that fighter is back 5 s
after its sortie (or when its strike is over, if later). With none ready the click is refused and the status
line says when the next one is back. The flight line at the bottom shows the ten (callsigns ALPHA-JULIET) with a
cooldown dial each; keys 1-0 or a click pick the one that flies next (a rearming pick falls back to the lowest ready
one), and after a strike the pick moves on to the next ready fighter.

HUD (`index.html`, `css/styles.css`, `js/core/hud.js`, `js/core/minimap.js`): Score, Kills, Enemies (living units)
and Strikes (abilities cast and nukes launched) at the top left; campus destroyed (% of buildings down, and how
many stand) at the top centre; the flight-paths switch and a settings menu (sound, graphics, health bars, view,
performance, controls) at the top right; the Bombing method panel on the left and the Ordnance panel (with the
nuke's rearm dial and the payload's numbers) on the right, both folded to their current choice until hovered;
the minimap and the flight line at the bottom. There is no launch button: a click on the target strikes. One second after a strike's last
impact the status line reports it, e.g. `Strike 2: 1 building, 4 kills, +163`.

## The ability

One click casts one strike: one fighter, one bomb (the game passes the single aim offset (0, 0); the five-lane
plan below is kept in `strikePlan.js` and its tests, and the game casts only its first lane). The fighter and
its bomb are drawn at CRAFT_SCALE (0.4, `js/vfx/timeline.js`) of their old SC2 size.

**Attack profiles** (Bombing method panel on the left, key T; `js/entities/dropProfiles.js`, pure): *SC2 strike* (the lane
below), and the old game's *Level* (100 u, 2.5 u/tick), *Dive-Level* (150 → 50 u), *Dive-Glide* (a straight dive
at θ, release at 60 u), *Toss* (low approach, pull-up, release climbing at θ) and *Random*. θ is 15-60°. These
fly the old ballistics (`js/physics/ballistics.js`: gravity and drag, released `releaseRange()` before the aim);
the landing is fixed to the nearest whole tick and the sub-tick miss (at most 2.3 u) is closed smoothly, so the
bomb still lands exactly on the aim on a tick. **Key P** shows each strike's flight path (in the profile's colour),
the bomb's arc (yellow), the release point and the aim, until the impact (`js/entities/pathViz.js`).

The SC2 lane is scripted on a fixed 60 Hz tick from the click (`js/entities/strikePlan.js`,
pure numbers that load in Node; `js/entities/ability.js` runs one cast):

- **At the click:** the five aim points are fixed offsets around it in the camera
  frame (clamped so every aim stays inside the campus), and all five reticles appear.
  A click on a building aims at its centre with the offsets packed to its size, so
  most bombs fall on it.
- **Fighter k** warps in 800 ms before its impact, flies a straight lane at 37.5 u
  and 180 u/s, releases its bomb 400 ms before the impact and warps out 400 ms after it.
- **The bomb** leaves the pylon at the fighter's speed and follows a closed-form
  fall that ends exactly on its aim after 24 ticks, so every impact lands on a
  whole tick and nothing can miss.
- **Impacts** come 1.5, 2.3, 3.02, 3.53 and 4.67 s after the click (ticks 90, 138,
  181, 212, 280).

**After the impact** the fire column (the strike VFX) starts as a squat fireball on the ground and rises to its
height in ~0.5 s, about 0.7 x its old height (TL.COLUMN.lift). From +0.85 s the fire goes out from its foot up and dark smoke
takes its place at the same height and width (TL.DEAD, `plume.js` COLUMN_SMOKE). `js/entities/plume.js` keeps a ground fire
burning for 5 s and feeds a buoyant smoke column for 12 s: puffs rise, slow, widen and lean downwind, black at
the fire and grey up top, to ~100+ u. A bomb on a building bursts on its roof (`buildings.roofUnder`): the column,
the fire and the smoke start there, and go down with the roof if the building falls.

## The enemy army

37 units of original design (`js/entities/armyRules.js` rules, `js/entities/army.js`
drawing) hold the campus: 30 troopers in ten squads of three, 4 sedans and 3 SUVs,
all at their real size (a trooper is 1.8 m tall, a sedan 4.6 m long).
The cars are ordinary civilian cars, each in its own paint; a sedan burns from
one bomb, an SUV takes one and backs away. Each unit has a beat around one of six hotspots (the
palm plaza, the courtyard, the hall and tower, the villas, the academic row, the
dormitories). It walks a leg to a point of its beat along a path on the campus
walking grid (`js/entities/campusNav.js`: around buildings and lakes; cars
keep to the paved plaza and the footpaths where they can), waits a few seconds and walks the next one; a squad walks
together.

Each bomb deals 175 damage to every unit within 20 u
of its footprint edge, falling to 0 at 26 u. Units inside a fresh fire ball
vanish into it and are left as ash; others die as charred wrecks; survivors
flash, take the damage on their bars and fall back (never into a building or a
lake). A dead unit is replaced once its ash or wreck has gone: the reinforcement
comes out of a building door near its beat (never one within 40 u of an inbound
bomb) and walks there.

Score per kill: trooper 10, sedan 20, SUV 35, plus
5 per kill when one bomb kills two or more. Floating score text and a faint
screen flash appear only in the overview (C).

## The buildings

The campus's 34 buildings and the 11 sections of the covered walkway are targets (`js/entities/buildingRules.js` rules,
`js/entities/buildings.js` drawing). A building has hit points from its size,
HP = clamp(200 + area × height / 50, 300, 3000): a small block falls to one bomb,
a villa or a dormitory to two, the hall to five, the USTH tower to seven. A bomb deals 400 to a
building when it lands on it or within 4 u of it, falling to nothing at 18 u.
A damaged building chars and its roof burns; at 0 HP it blows apart (fire
bursts out of its walls and roof, debris is thrown out on ballistic arcs and
lies around it, the camera shakes with the building's size) and comes down from the roof
over 2.6 s (a shader cut on its own material) and leaves a gutted shell: jagged
broken walls, soot-black at the torn edges with embers glowing along them, the
floors fallen in, a lumpy heap of debris inside, concrete slabs and beams that
fell under gravity, and a scorch mark; trees on its roof go with it. 90 s later the walls run back up. A destroyed building
scores HP / 10.

**Bombs in a lake** (`js/entities/splash.js`): no fireball, fire column, scorch mark or smoke plume. A short
yellow flash under the surface, a white column of water (some of it muddy) thrown ~45 m up that falls back, a
crown of jets, spray, a low mist rolling out as it comes down, a foam patch and three rings of waves that run out
over the water only (clipped to the lake mask), a muffled boom and a splash. The bomb still hurts what stands on
the shore.

## The trees

The campus's 2,229 trees and shrubs catch fire around every explosion (`js/entities/treeFire.js`, drawing only).
A tree inside the fireball (15 u) is black at once. Within 30 u of a bomb they burn through, out to 48 u they are scorched, less the farther they stand, each a
moment later as the blast travels out. A burning tree has flames licking out of its crown for 5-11 s and a thin
dark smoke trail leaning downwind, and it chars as it burns: its colour goes to black and its crown thins. The nuke
burns every tree within its kill radius (96 m) and scorches them out to 134 m, as its front reaches them. Burnt
trees stand as black skeletons and green again 90 s after they caught fire. Flames from all trees share one
budget (1,100/s), so a nuke that sets hundreds alight costs no more than a few bombs.

## The nuke

Payload **Nuke** (key N): a port of the owner's Defense of the Dominion nuke (`js/entities/nuke.js` draws it,
`js/entities/nukeRules.js` rules it, pure), drawn in DotD's units and scaled ×6 to metres. A launch: two seconds of
warning (a red designator beam slanted away from the camera, a blinking target mark, a warning ring growing to
the kill radius, the warhead diving down the beam with a white-hot streak, four beeps), then the detonation: the
flash (the HDR composite blows the frame out to white, then the eyes are dazzled), the six-rayed flash star, the
shock front racing over the ground under its dome, the fireball rising into the mushroom cloud of rolling fire,
the base surge of dust with its burning edge, the burn ring, embers, the fireball's light and a scar of glowing
cracks that fades by 16 s. As the fireball burns out its cap turns to dark smoke that drifts up and apart over a
stem fed from the ground (`plume.js` addCloud), in the sky until ~20 s. Sounds: DotD's synthesized boom, shock and rumble.

Damage follows the front ring by ring (it passes the kill radius at ~0.7 s): every unit and building within
96 m is destroyed (units within 21 m burn to ash), and to 134 m they take a falling share (175 to a unit, 1200
to a building). One launch every 8 s; the status line sums it up (`Nuclear strike: 10 buildings and 4 units
destroyed, +466`). Not ported: DotD's heat haze (a pass of its own composite).

## The map: USTH Hoa Lac campus

The default map is the USTH campus at Hoa Lac, from the campus project's web export of 2026-12-08 (37
buildings with baked photo textures on a polygonal campus slab, lakes, about 2,200 trees from the real tree
prototypes of `trees.glb`, some on roofs). `js/core/campus.js` loads it from `assets/campus/`; to bring in a new
export:

```bash
node tools/import-campus.mjs "%USERPROFILE%/OneDrive/Documents/Campus Hoa Lac USTH/web"
```

The campus is placed, not scaled (1 m = 1 u): its point (−19, −42) — the paved palm plaza at the slab's
south edge, in front of the USTH tower — sits at the game's origin, where the default view looks. The map is
the campus only: the camera's look-at point and every aim stay inside the zone x −173..465, z −679..22 (the
slab's bounding box less a 20 u margin), and a click must land on the slab itself. Past the slab lies a plain
of the lawn's colour (over its last 40 u the slab's lawn blends into it), fading into haze; round it a sky with drifting
clouds and two ranges of hills (`scene.js` _addSky). The walking grid (2 u cells) is built at load from the building footprints (each
building's roof seen from above, plus a cell) and the slab texture (black is off the campus, pale blue is
water, pale grey is paved, beige is a footpath). The army's hotspots are the plaza and the open ground
nearest the middle of five building groups of `scene.json` (courtyard, central, villas, academic row,
dormitories), so a re-export moves them with the buildings. A building whose roof covers less than half of
its convex hull (the long covered walkway, the sports court) is scenery: it blocks the walking grid where it
stands but is not a target as a whole; the pool is ground. A large one (the walkway: two perpendicular legs) is
cut into sections, each a target: its triangles are clipped along a 48 u grid turned to the walkway's own
direction and shifted so each leg runs down the middle of a row of cells (`campus._sections`), so a bomb
brings down the stretch it hits and the rest stands. If the export's slab moves, the console warns that ZONE and
ANCHOR in `campus.js` need a new look. GLTFLoader comes from the three.js 0.128 CDN, like three.js itself. If the campus fails to load,
the status line says so, the grassland is drawn and the army patrols open ground around the origin.

## Graphics

Ported from the author's Defense of the Dominion (`F:/Code/Applications/defense-of-the-dominion`), scaled to this world (16 × that game's).

- **HDR** (`js/core/post.js`): the scene renders into a float target (R11G11B10F, 4× MSAA on HIGH), then a bloom chain and a hue-preserving tone curve. Lit surfaces are clamped at 1, so only emitters bloom. MSAA switches itself off for the session if the game stays under 45 FPS.
- **Shadows**: the sun's shadow map (4096² on HIGH) covers just the campus (`Stage.fitShadow`), about 0.2 u a texel; every building has a soft contact shadow where its walls meet the ground, which fades as it collapses (`buildings.js`, one mesh for all).
- **Grade** (`post.js`): an S-curve on the luminance and a touch more saturation in the composite, so the hazy midtones read firmer and the hue is kept.
- **Water and grass** (`ground.js patchCampusGround`): the campus lakes mirror the sky and its clouds through rippled water with a fresnel, a sun glint and a foam line; the lawn takes the field's procedural grass as detail; the field runs on past the campus. A nuke boils the lake water within 72 m of it, in a lake or on land (a mud bed, steam); the rest of the lake then flows back in along its own shape behind a foam line, silty for a while, and a pool boiled dry all over refills slowly.
- **Trees**: deeper greens with baked occlusion, swaying in the wind.
- **Smoke and fire** (`vfx.js`): noise-cut, sun-lit smoke puffs that fray as they age, soot lit orange from below by its fire. Flames are coloured by temperature (white-yellow core, orange body, red tips) and twisted by turbulence, over a wide fire bed; sparks rise and swirl off every fire; and fires light what is round them: up to 8 flickering warm lights in every lit material (`sky-light.js` fireIrradiance), nearby fires merged into one.
- **Light** (`js/core/sky-light.js`): a low sun with long shadows, drifting cloud shadows, ambient by which way a surface faces, the sky mirrored on polished surfaces, fog by distance from the map's centre.
- **Terrain** (`js/core/ground.js`): the field is drawn by a shader from three tiling maps and runs on into the fog; 3D grass tufts; instanced chiselled boulders kept clear of the army's posts.
- **Fighter materials** (`js/core/assets.js`): DXT5nm normal maps with Z rebuilt, and the diffuse alpha as a team-colour mask.
- **LOW** turns off shadows, MSAA, grass and cloud shadows and drops HiDPI.
- Every shader is compiled and every texture uploaded at start-up (and again at a HIGH / LOW switch), and no geometry, material, texture or light is created during play.

Known gap: `HH_StrikeFighter_Bomb.png` is solid black in every copy on disk, so the bomb is plain gunmetal until the texture is extracted again.

## Strike VFX (`js/vfx/`)

`js/vfx/strikeFx.js` is a hub that `game.js` loads dynamically; if it fails (or
with `?fxlegacy=1`), the old effects of `js/core/vfx.js` draw the explosion as a
fallback. The hub loads five layers, each optional and switched off for the
session on its first throw, a sprite engine and a procedural texture atlas (each
falls back to a frozen stub in `js/vfx/stubs/`). Isolate layers with
`?fx=column,old` / `?fxoff=ground`, or at run time with
`window.__fxOnly = ['column']` / `window.__fxOff = ['old']` (`old` is the whole
legacy effect). Details: `docs/sc2/integration.md`, `docs/sc2/SPEC.md`.

```
js/vfx/strikeFx.js         hub: loading, events (spawn, release, impact), ctx, light pool, legacy switch-off
js/vfx/common.js           shared constants and helpers: hash, key tracks, drag
js/vfx/timeline.js         every timing, size and colour of the effect
js/vfx/sprites.js          batched camera-facing / ground / axis sprites (4 draw calls)
js/vfx/textures.js         procedural flipbook atlas and colour ramps, built at load
js/vfx/impactCore.js       flash, ground light, light shafts, starburst, sparks, embers
js/vfx/billows.js          the fire column, dark base ring, dead smoke
js/vfx/groundFx.js         scorch decal
js/vfx/aircraftFx.js       engine pearls, release flare, warp in / out, bomb styling
js/vfx/cameraFx.js         the default view; the camera never shakes
js/vfx/stubs/              frozen fallbacks (atlas, sprite engine, timeline, layer template, test fixture)
```

## Tests and harness

Node tests (no browser):

```bash
node tools/test_ability.mjs    # the plan, the lanes, the fall, the tick contract, determinism
node tools/test_army.mjs       # damage, deployment, patrols on a test campus, retreats, refills, determinism
node tools/test_buildings.mjs  # footprints, hit points, blast falloff, collapse and rebuild
node tools/test_drops.mjs      # attack profiles: release on its tick, the bomb on the aim, altitude, determinism
node tools/test_hangar.mjs     # 10 fighters, 5 s cooldown from the sortie
node tools/test_nuke.mjs       # the nuke's front: who dies in what order, ash or thrown, edge damage, buildings
```

Headless captures drive Chrome or Edge over the DevTools protocol with a
virtual clock (no browser pane, no server needed). Every run casts the whole
ability at the origin:

```bash
node tools/harness/capture.mjs --out <dir> --prefix <p> [--times -1600,-40,-17,0,800] [--strike 1..5]
     [--army 1|0|none] [--solo k] [--quality HIGH|LOW] [--legacy 1] [--cam sc2|follow|close|side|top]
node tools/harness/check_meta.mjs <dir>/<p>_meta.json [--army 1]   # timing, bomb on reticle, kills, programs
node tools/harness/measure.mjs --ours <dir> --prefix <p> --ref 16 [--gate] [--maskdir <dir>]   # column metrics against the reference GIF
node tools/harness/perf.mjs [--quality LOW] [--gpu high|default] [--settle 23]   # draw calls, frame cost, army cost, budgets
```

Every capture also writes `<p>_base.png`, the scene just before the click (no reticle, no fighter), drawn without
moving the clock. `measure.mjs` uses it as its baseline, takes the light shafts out of the fire mask and, with
`--gate`, checks the column rows of ABILITY_SPEC 10.10 (exit 1 on a failing or missing row; the smoke rows C6 and C7 are
out of date since 2026-12-26: the column dies into dark smoke, not the GIF's grey). The column-metrics
runs:

```bash
node tools/harness/capture.mjs --out <dir> --prefix M1 --strike 1 --solo 1 --times -280,0,120,200,360,480,720,960,1200,1280,1760,2000,2880,3700
node tools/harness/measure.mjs --ours <dir> --prefix M1 --ref 16 --gate
node tools/harness/capture.mjs --out <dir> --prefix M4 --strike 4 --solo 4 --times -280,0,1120
node tools/harness/measure.mjs --ours <dir> --prefix M4 --ref 67 --gate
```

`perf.mjs`'s frame times are only meaningful when nothing else loads the machine: it prints how many seconds
another harness browser (a `capture.mjs` run, another `perf.mjs`) ran beside it, how busy all CPUs were and the GPU
state, per phase. Run it alone, on AC power, with no other program in use. The harness puts its browser profiles
in the temp folder (`TEMP`); when that drive is full, point `TEMP` and `TMP` at another drive for the run.

```bash
powershell -NoProfile -ExecutionPolicy Bypass -File tools/harness/compare.ps1 ...   # side-by-side sheets
```

Each script documents its options at the top. `tools/bench_page.js` and
`tools/bench_view.js` are in-page helpers (`__pacing`, `__cost`, `__view(k)`,
`__chase`) for the browser console.

## Layout

```
index.html                 page, HUD, start screen, import map (cache-busting, see below)
js/main.js                 entry point
js/core/game.js            state, input, fixed-timestep loop, score and stats
js/core/hud.js             DOM overlay
js/core/scene.js           renderer, lights, ground theme, orbit / pan camera, quality
js/core/post.js            HDR target, bloom, tone curve
js/core/sky-light.js       shared light and fog (shader-chunk patches)
js/core/ground.js          terrain, grass, boulders
js/core/vfx.js             GPU particles, light streaks, pooled lights; the legacy explosion (fallback)
js/core/assets.js          OBJ + texture loading with placeholders on failure
js/core/audio.js           procedural WebAudio explosion, whistle and flyby
js/entities/strikePlan.js  the ability as pure numbers: aims, lanes, ticks, the fall
js/entities/ability.js     one cast: reticles, fighters on cue, the in-flight state
js/entities/aircraft.js    a fighter on its lane (pooled)
js/entities/bomb.js        a falling bomb (pooled)
js/entities/effects.js     reticle pool and scorch decals
js/entities/dropProfiles.js  the old attack profiles (Level, Dive-Level, Dive-Glide, Toss) as lanes (pure)
js/physics/ballistics.js   the old bomb physics: gravity, drag, release range (pure)
js/entities/pathViz.js     flight paths and bomb arcs (key P)
js/entities/plume.js       ground fire and the smoke column an impact leaves
js/core/campus.js          the USTH campus: loading, building footprints, walking grid, hotspots, gates
js/entities/campusNav.js   footprints and the walking grid: A*, line of sight, connected areas (pure)
js/entities/armyRules.js   the army's rules: types, deployment, patrols, damage, refills (pure)
js/entities/army.js        the army's drawing: instanced units at real size, health bars, deaths
js/entities/buildingRules.js  the buildings as targets: hit points, blast damage, collapse, rebuild (pure)
js/entities/buildings.js   the buildings' drawing: char, roof fires, collapse, rubble, health bars
js/vfx/                    strike VFX (see above)
tools/serve.mjs            static dev server
tools/test_ability.mjs     ability tests
tools/test_army.mjs        army tests
tools/test_buildings.mjs   building tests
tools/test_drops.mjs       attack-profile tests
tools/import-campus.mjs    copies the campus project's web export into assets/campus/
tools/bench_page.js        in-page frame pacing and frame cost measurements
tools/bench_view.js        in-page helpers to step the game and frame the camera
tools/harness/             headless capture, meta checks, column metrics, perf, comparison sheets
vfx-preview.html           explosion VFX test bench
```

Cache-busting: module imports carry no query string. The import map in
`index.html` gives every module changed in the ability rework its version
(`?v=ab1`, `?v=ab2` and so on); bump a module's entry whenever it changes. `main.js` and
`styles.css` carry their own `?v=` in the page.

`airstrike-fixed.html` and `starcraft-airstrike.html` are older single-file
versions and are not used by `index.html`.
