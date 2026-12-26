# CHANGES — Refinement pass: the hand-over to smoke, hits on roofs, water, sky, controls, no stalls (2026-12-26)

Owner: "refine". Four read-only reviews (the blast, the world, smoothness, play) and my own look at the game; what
they found and was confirmed in captures, worst first. No rule, damage or timing of a strike changed, except the
army's refill (below).

**The blast**
- **Fire to smoke** (`timeline.js` DEAD, `plume.js` COLUMN_SMOKE): the column died into a pale see-through grey slab
  with cut-out edges, then black smoke poked out of its top. Now the fire goes out from its foot up and dark puffs
  take its place at the same height and width: orange, soot, the black plume, one column all the way. This departs
  on purpose from the grey tuned to the reference GIF: the smoke rows C6 and C7 of `measure.mjs` no longer apply.
- **A bomb on a building bursts on its roof** (`buildings.roofUnder`, `ev.y` in the hub's layers): it burst on the
  ground inside, hidden by the walls, the roof cutting the column in two. Fire and smoke burn there too, and go
  down with the roof. A hit block no longer turns flat orange.
- **Roof fires sit on the roof under them** (a height per fire spot): the tower's burnt 30 u above its podium, and
  roof trees went on burning after their building had gone.
- **A building blown apart** throws rolling balls of fire, not rows of upright candle flames (`buildings.burst`,
  one more draw call); fire-coloured discs have ragged rims.
- **The nuke**: the flash is a warm white-out (the lawn went neon lime, the lakes cyan); its cap cools into a dark
  mushroom of smoke over a stem (`Plumes.addCloud`); it left nothing in the sky.
- The smoke column no longer tears in two 3 s after a strike, and puffs no longer show straight cut edges. Trees
  inside the fireball are black at once. Fires no longer bleach sunlit paving to cream (`sky-light.js`: they level
  off, and add little to what the sun already lights).

**The world**
- **Lakes** read as water from the opening view: darker shallows, a treeline low in the mirror, less glare.
- **Sky** (`scene.js` _addSky, one mesh, one program): haze to blue, drifting clouds, two ranges of hills; the field
  fades into the haze. It was one flat colour behind a hard horizon.
- **The slab's edge no longer shows** (on LOW a very faint line is left up close): its dark side wall and the stray border line hidden, no sheen on grass, its last
  40 u blended into the field (mask alpha), the field in the lawn's tone. Blades of grass are a third as long, bare patches
  fewer, and the lawn and the paving's rim no longer pink.
- **Broad-leaved crowns** have leaves and gaps (noise in `patchFoliage`); they were smooth lime balls.
- **Building health bars** show once a building is damaged: 45 full ones covered the opening view.
- **LOW** (and HIGH once the frame-rate guard drops MSAA) smooths edges in the composite (a short FXAA).

**Controls and rules**
- The gear closes the menu again; a click beside the menu only closes it (it also dropped a bomb).
- Side panels fold after a mouse click in them; in a low window an open one lies over the minimap, and the flight
  line no longer covers the minimap in a narrow one.
- A left click strikes while the right button orbits; letting go of the right button first no longer leaves the
  camera turning; a swipe on a touch screen looks around, a tap strikes.
- **Key C** always switches between the two views, and closes in on the spot the campus view was moved to
  (`Stage.goView`, was `resetView`). Holding a key no longer flips its setting over and over.
- **Start** is locked, and says so, until the campus is up (a black, dead screen); a failed start shows there too.
- **The enemy comes back under steady fire** (`armyRules.refillSchedule`): any bomb in the air held every door shut.
  Now only doors within 40 u of one.
- A strike's status line names the fighter and the seconds; a click outside the campus is a warning.

**Smoothness**
- **0.6–0.9 s stalls at a click are gone** (`pathViz.js`): each strike freed its path's materials, so three.js dropped
  the shader program and compiled it again for the next one. One hidden mesh of each kind now holds them.
- **Path search** (`campusNav.findPath`): the same paths (360 of 360 random searches equal to the old code) from
  kept typed arrays; it made ~3 MB of garbage a search and took up to 20 ms.
- **Settled debris** is left alone (with 28 ruins, 2.5 ms of every frame and 425 KB sent to the GPU).
- The harness closes its browser properly (`capture.mjs`, `perf.mjs`, `atlas.mjs`): killed ones left processes of ~300 MB each.

Checked: the six node tests (one check added, one changed in `test_army.mjs`), 20 control checks with real mouse,
key and touch input, captures HIGH and LOW with no page error and the program count unchanged through
strikes, a collapse and nukes. Not measured: the frame rate on the owner's own screen.

# CHANGES — Fire: temperature-coloured flames, sparks, fires that light their surroundings (2026-12-10, later)

Owner: "improve the fire effects too; make the VFX cooler, more realistic".
- **Flames by temperature** (`vfx.js` FLAME): a tongue's colour now comes from a blackbody-like ramp
  (`fireRamp`: dark red, orange, yellow, white-hot past 1 so it blooms) over a heat field, hottest low in its
  middle and cooling out and up; the emitter's colour sets how hot it burns. Its shape is domain-warped turbulence
  running up it (two noise reads): it twists, its tip splits into fingers, its cool edges thin out, and it fades
  before the sprite's edge (no straight cuts). Fire-coloured discs (fireballs) take the same ramp; the fighters'
  blue exhaust does not.
- **A fire bed**: burning roofs and ground fires add low, wide, hot sprites under their tongues, so a fire reads as
  one burning mass, not a row of candles; tongues are a little larger and taller. Sprites sit a fifth of their
  size above the surface (lower, the ground or roof cut a straight line through them).
- **Sparks** (EMBER, one shared system, one draw call): off burning roofs, trees and ground fires, and a burst
  thrown out when a building is blown apart; they rise, swirl wider as they climb, twinkle and cool to red; never
  under 2.6 px on screen.
- **Fires light their surroundings** (`sky-light.js` fireIrradiance, `VFXManager.fireLight`): every fire
  reports itself each frame; fires within 26 u merge into one light, and the 8 strongest near the camera light
  every standard and phong material per pixel and the trees per vertex, flickering, with a falloff to their reach
  and no wrap (a roof fire does not light the walls under its edge). No shadows, no new draw calls.
- The strike's own blast (the SC2 fire column, `js/vfx/`) is unchanged.

# CHANGES — Boiled lakes fill back in; a nuke on land boils the lakes near it (2026-12-10, later)

- **The lake flows back in** (`Terrain.dryLake`, owner: "the rest of the lake must flow in and fill it"): the dried
  patch no longer shrinks as a circle after 25 s. Each water cell of the walking grid gets a timetable (when it
  boils, when the water is back) in a float texture the campus shader reads. The boiling spreads from the centre
  out over 2.5 s; 1.2 s later the lake left around the hole pours in at 7 u/s along the lake's own shape (a
  Dijkstra from the wet cells next to the hole through the dried ones), so a bay fills from its mouth. The front
  is a thin foam line; the water it brings is brown with silt and clears over about 18 s. A pool boiled dry all
  over has nothing to flow in from and refills after 70 s. The 72 m patch fills in about 9 s.
- **A nuke on land boils the lakes near it** (owner: "a nuke on land does not boil the lake next to it"): the
  heat boils every lake cell within 72 m whatever ground zero is; steam rises off it. Ground zero on land still
  leaves its scar. The small pools the walking grid leaves out (`campus.wetAny`) boil too, and the lakebed now
  also covers the pale-blue rim the slab texture draws round its water.

# CHANGES — Water, grass, trees, smoke; the nuke blows debris and boils lakes (2026-12-10)

- **Water** (`ground.js patchCampusGround`): the campus slab's lakes were pale blue pixels of its baked
  texture. A mask is built from that texture at load (`campus.groundMask`: water blurred 2 px and 9 px, lawn),
  and the slab's shader draws the water: a dark teal body (shallow: the baked colour, darker), its own rippled
  normal from two drifting reads of the noise, the sky and its clouds mirrored with a fresnel, a sun glint that
  blooms, a lapping foam line at the shore. The mirror goes in as emission (not shadowed, not clamped).
- **Grass**: the field's procedural grass (`ground()`: blades, two tones, worn patches, a fine slope)
  modulates the slab's lawn, so it keeps the campus's greens from afar and shows grass close up; the
  terrain's field now runs on past the slab instead of a flat colour (drawn after the slab, 0.4 u under it with a
  polygon offset, so the depth test drops what the slab covers before the field's shader runs).
- **Trees** (`campus.foliage`, `patchFoliage`): leaves a deeper, cooler green (trunks keep their
  brown), a baked occlusion darker low in the tree and on faces turned down, and a sway in the wind
  (`SKY.windTime`; ~0.3 m at the top of a 10 m palm).
- **Smoke and fire** (`vfx.js`, no extra draw call): smoke puffs are cut from a tiling noise (`puffNoise`,
  128²), each turned its own way and frayed as it ages, shaded as a lit ball (`PARTICLE_SUN`) with the sun
  scattered off its lit side, wandering as they rise; soot over a fire is lit orange from below. Flame tongues
  are torn by noise running up them; fireballs are broken up a little.
- **The nuke's shock front throws the debris** (`buildings._blow`): a building it brings down has its debris
  blown away from ground zero (30–78 u/s out, 5–22 up, weaker with distance), tumbling 3× faster; each piece
  lands, bounces once and slides to rest. Debris and slabs now sink into the ground as they shrink away during
  the rebuild.
- **A nuke in a lake** leaves no scar: the water within 72 m boils away (`Terrain.dryLake`, a mud lakebed in
  the shader, steam for 9 s), stays dry 25 s, then the lake fills back from the shore over 45 s. A bomb on the
  dry lakebed explodes as on land (`Terrain.isDry`).
- **Minimap camera**: the fixed wedge is now what the screen shows of the ground (`Minimap.footprint`: the four
  corners' rays met with the ground, a trapezoid that follows zoom, pitch and yaw; a ray at the horizon stops
  1400 u out) and the look-at point.

# CHANGES — The walkway can be destroyed, sharper light (2026-12-10)

- **The covered walkway is a target** (owner: it was immortal). It was scenery because its roof fills only 8% of
  its convex hull. Now it is cut into 11 sections (`campus._sections`): its triangles are clipped along a 48 u
  grid turned to the walkway's direction (its roof edges' mean angle modulo 90°) and shifted so that each leg runs
  down the middle of a row of cells, every vertex attribute interpolated; each section is its own mesh and
  record, 300 HP. A bomb on the walkway brings down the section it hits. The HUD counts 45 targets.
- **Sharper shadows**: the sun's shadow camera fits the campus (`Stage.fitShadow`, 898 × 675 u) instead of
  ±800 u, and the map is 4096² on HIGH: 0.22 u a texel, was 0.78. Normal bias 0.6 → 0.25. The nuke's light
  direction now subtracts the sun's target.
- **Contact shadows**: a soft dark band round each building's footprint (3 u + 0.22 × height, at most 9 u),
  darkest at the wall; one mesh for all, faded per building as it collapses and back as it is rebuilt.
- **Grade**: the composite adds an S-curve on the luminance (0.35) and saturation 1.06; vignette 0.08 → 0.14.

# CHANGES — The new HUD, the campus viewer's camera (2026-12-09)

- HUD laid out after the owner's mock-up: score card top left, campus destruction top centre, flight-paths switch
  and a settings menu top right, Bombing method (left) and Ordnance (right) panels that fold to their choice and
  open on hover, a minimap (`js/core/minimap.js`: ground from the walking grid, buildings, units, live aims, the
  camera; click to look there) and the flight line of ten fighters with cooldown dials (keys 1-0 pick the next
  one; `hangar.pickFighter`, `takenAt`, `CALLSIGNS`). No launch button (owner's call): a click strikes.
- The game opens on the campus viewer's home view (`scene.json`'s reference camera, `campus.homeViewOf`,
  `Stage.setOverview`).
- **Burning trees** (`js/entities/treeFire.js`): trees within 30 u of a bomb burn through, out to 48 u they are
  scorched; the nuke burns them out to 96 m and scorches them to 134 m. Flames from the crown, a smoke trail, the
  tree chars black and thins; it greens again after 90 s.
- Repository: `.github/workflows/pages.yml` publishes the game to GitHub Pages (as Defense of the Dominion);
  `.gitignore` keeps the harness frames and the backup zips out; README opens with screenshots and the online link.

# CHANGES — No fuel dumps (2026-12-09)

- Owner's call: "only people and cars move". The fuel dump type (the silo-like tanks on a pad) is gone from
  `armyRules.js` (type, slots D1-D3, the +225 structure damage, the rebuild in place) and from `army.js` (model,
  death pose, rise, `rockAvoid`). The army is now 37 units: 30 troopers, 4 sedans, 3 SUVs; 3 unit meshes (7 draw
  calls on HIGH, 4 on LOW). Rocks and trees no longer keep clear of dump posts. Tests updated (`test_army`,
  `test_nuke`).

# CHANGES — Nuke, 10 fighters, bombs in the lakes, the overview start (2026-12-08, later)

- **Nuke** (owner's request: "like Defense of the Dominion's"): payload switch on the panel and key N.
  `js/entities/nuke.js` ports DotD's nuke (nk:: curves, SC2-timed key tracks, puff atlas, the NK_* shaders, the
  sprite systems, the warning and the warhead's dive, the flash, the light, the scar) at ×6 scale; the warhead and
  the target mark are drawn here, not SC2's. `js/entities/nukeRules.js` (pure) and `tools/test_nuke.mjs`: kill
  radius 96 m, edge damage to 134 m, applied ring by ring as the front passes. `armyRules.applyImpact` and
  `buildingRules.applyBlast` take an optional damage rule for it. `post.js` composite: a flash colour, position,
  radius and global term. `audio.js`: `nuke(kind)` (DotD's synth sounds) and `splash()`. Heat haze not ported.
- **10 fighters, 5 s cooldown** (`js/entities/hangar.js`, `tools/test_hangar.mjs`): replaces the "6 strikes
  inbound" cap; Fighters counter in the HUD; `settings.unlimited` for the benches.
- **Bombs in a lake** (`js/entities/splash.js`): water column, crown, spray, mist, foam and waves clipped to the
  water instead of fire, plume and scorch. `campus.water` / `campus.isWater(x, z)` keep the lake mask.
- **The game opens on the whole campus** from high up at an angle (`scene.js` ZONE_VIEW: pitch 38°, yaw −60°,
  FOV 40°, fitted to the zone); key C still goes to the close-up. The fog moves out past the campus.
- **Fix:** the lawn plane past the slab hid the campus ground from 340 u and further (depth precision 0.15 u
  under the slab): it is now drawn first and writes no depth.

# CHANGES — The new campus export, ordinary cars, buildings that blow apart (2026-12-08)

- **New campus export** (campus project, 2026-12-08: 37 buildings with baked photo textures, a polygonal slab
  with lakes and footpaths, real tree prototypes in `trees.glb`). The campus was refitted, so every building
  moved and the old placement no longer held. Backup of the old data and code:
  `backup_before_campus_v2_2026-12-08.zip`. `tools/import-campus.mjs` also copies `trees.glb`.
- `js/core/campus.js`: ANCHOR is now the paved palm plaza (three.js −19, −42); ZONE is the slab's bounding box
  less 20 u; the slab's top is y = 0 (read from the mesh); clicks off the slab are refused ("Outside the
  campus", `onGround`); a plain of the slab's lawn colour (texture median × 0.8) lies past it (the export no
  longer has `beyond_colour`, the far ground or the mountains). A warning if a re-export moves the slab.
- Walking grid: footprints are each building's roof seen from above (rasterized, one cell of margin) instead
  of its convex hull, so the 352 m covered walkway no longer blocks a vast triangle; off-slab cells are
  blocked; beige footpaths count as paths for cars. Buildings filling < 50 % of their hull (walkway, sports
  court) are scenery, not targets; the pool (0.3 m) is ground. 34 targets.
- Hotspots are computed from `scene.json` groups (courtyard, central, villas, academic row, dormitories: the
  walkable cell nearest each group's middle, connected to the plaza) instead of fixed coordinates.
- Trees: the viewer's real prototypes from `trees.glb` (vertex colours converted to display values), its
  seeded picks, and heights (`xyz`): palms on the tower's roof, shrubs on the courtyard decks. Roof trees
  belong to their building and vanish while it is down.
- Bombs needed now (the buildings are bigger): small blocks 1, villas and dormitories 2, academic blocks 2–4,
  the hall 5, the tower 7.
- **Ordinary cars instead of military vehicles** (owner's call): rocket trucks → sedans (4.6 m, 140 HP, score
  20), heavy tanks → SUVs (4.8 m, 260 HP, score 35, back away when hit), each car in its own paint. The tank
  turret (mesh, gun aim, blow-off arc: `TURRET_*`, `turretThrow`, `turretFlight`) is removed; draw calls
  9 HIGH / 5 LOW. `tools/test_army.mjs` uses an SUV where it used a tank. Fuel dumps stay.
- **Buildings blow apart before they fall** (`js/entities/buildings.js` `_collapseBlast`, `THROWN_*`): fire
  bursts out of the walls and the roof, a flash, dark smoke chasing it, camera shake by size, and debris thrown
  out on ballistic arcs (tumbling) that lies around the building until the rebuild.
- Tests: all four pass. Not re-run: the harness (`tools/harness/`; `check_meta.mjs` still names the old
  formation's slots).

---

# CHANGES — One fighter per click, the old attack profiles, ruins, a rising fire and smoke column (2026-12-03)

- **One click, one fighter, one bomb.** The game casts only lane 0 of the plan, aimed at the click (a building's
  centre). `planStrike` takes as many lanes as offsets; the five-lane plan and its tests are unchanged.
- **Smaller fighter and bomb:** CRAFT_SCALE 0.4 (`js/vfx/timeline.js`) scales the models and every effect tied
  to them (nozzles, wingtips, flares, warp bursts, the bomb's lobes). Flight and fall are unchanged.
- **The old attack profiles are back** (`js/entities/dropProfiles.js`, `js/physics/ballistics.js` restored from
  the 2026-11-30 backup): Level, Dive-Level, Dive-Glide, Toss and Random beside the SC2 strike, with the release
  angle θ (panel on the right, key T). Old ballistics, release solved by `releaseRange`; the landing is rounded
  to a whole tick and the sub-tick miss closed smoothly, so the impact stays exact. `strikePlan.bombAt` /
  `lanePath` / `fallTicksOf` read a profile lane's own path and fall; `aircraftFx` takes its warp window from
  the path. New `tools/test_drops.mjs` (320 lanes: release tick, exact landing, altitude, determinism).
- **Flight paths (key P, `js/entities/pathViz.js`):** the fighter's path in the profile's colour, the bomb's arc,
  the release point and the aim, faded out after the impact.
- **Ruins instead of a sinking box** (`js/entities/buildings.js`): the building's own material discards above a
  jagged, floor-stepped height field that comes down from the roof; what stays is a gutted shell (soot-black torn
  edges, embers along them, floors fallen in), a lumpy heightfield heap inside, slabs and beams falling under
  gravity, a scorch mark; a rebuild runs the cut back up. Ruins are not pickable. Fixed: `pointIn` took a float
  seed, so every slab and roof fire of a building sat on the same point.
- **Fire column rises from the ground and stands lower:** TL.COLUMN.lift / `liftAt(ms)` multiplies the column's
  heights (billows; impactCore's halo, shafts and needles): a squat ground fireball at the impact, ~95 % up by
  0.5 s, settling at 0.7 x the old height.
- **A ground fire and a smoke column stay** (`js/entities/plume.js`): flames for 5 s, a buoyant plume fed for
  12 s that rises to ~100+ u, widens, leans downwind and greys with height.
- Not re-measured: the harness's perf budgets and the VFX metrics (the column is now lower than the GIF's).

# CHANGES — Strike the campus: buildings as targets, a real-size army holding USTH (2026-12-03)

- **The map is the campus only.** The camera's look-at point, every click and every aim stay inside the campus
  zone (x −260..480, z −625..235); the overview (C) frames it. Key G and the desert and grassland maps are gone
  from play (the grassland is drawn only if the campus fails to load).
- **Buildings are targets** (`js/entities/buildingRules.js`, `js/entities/buildings.js`). Click one to strike it:
  the five aims pack onto it. Hit points from size (a villa 1 bomb, the hall 4, the tower 6); a damaged building
  chars and its roof burns; at 0 HP it sinks into a jagged heap of rubble that smoulders, and is rebuilt 90 s
  later. Destroyed buildings score HP / 10; the HUD counts standing buildings.
- **The army holds the campus at real size** (`js/entities/armyRules.js` rewritten, `js/entities/army.js`):
  40 units (10 squads of three troopers, 4 rocket trucks, 3 tanks, 3 fuel dumps), a trooper 1.8 m tall. They
  patrol beats around six hotspots of the campus along paths on a walking grid built from the building
  footprints and the ground texture (`js/entities/campusNav.js`: A*, exact line of sight, connected areas);
  vehicles keep to the roads. Retreats stop at buildings and water. Reinforcements come out of a building door
  near their beat. Damage rules are unchanged but measured from the real footprint.
- The fixed formation, the default strike's scripted kill story (20 kills, +440) and its test are gone; the old
  test is replaced by a new `tools/test_army.mjs` on a test campus (deployment, patrols never on blocked ground,
  retreats, refills, pockets, determinism). New `tools/test_buildings.mjs`. `test_ability` passes unchanged.
- Not done: the harness budgets (`tools/harness/perf.mjs`) and `docs/sc2/rework/ABILITY_SPEC.md` (4.3 formation,
  8.2 tests) still describe the formation army.

---

# CHANGES — The map is the USTH Hoa Lac campus (2026-12-03)

- New default map: the USTH Hoa Lac campus (`js/core/campus.js`, `assets/campus/`, imported with
  `tools/import-campus.mjs` from the campus project's web export). Key G cycles campus, desert, grassland.
- The campus point (0, −15), the palm plaza in front of the USTH tower, sits at the game's origin, so the army,
  the default view, the strike plan and their tests are unchanged (`test_ability`, `test_army` pass; the
  default strike still scores 20 kills, +440). Chosen by checking every unit post and aim against the real
  building footprints of campus.glb.
- Colour: the export's baked textures are read as stored and divided by the campus light's sum on sunlit
  ground (1.94), so they show as baked instead of clipping to white; tree colours are converted from linear.
- Cost on an Iris Xe at 2100×1290, default view: 16.9 ms a frame on the campus, 18.2 ms on the desert
  (about 0.77 M triangles against 0.14 M; 97 draw calls against 32).
- Not done: bombs aimed at a building land at its foot (the aim is the ground plane); the harness budgets
  (`tools/harness/perf.mjs`) were not re-run with the campus.

---

# CHANGES — The Precision Strike ability and an enemy army (2026-11-30)

The game is now one ability, as in StarCraft II, instead of a bombing simulator. Design and acceptance:
`docs/sc2/rework/ABILITY_SPEC.md`.

- **One click, the whole ability:** five reticles appear at once around the click; five fighters warp in one after
  another (impacts 1.5, 2.3, 3.02, 3.53 and 4.67 s after the click), each flying a straight, level lane at 37.5 u,
  and every bomb lands exactly on its reticle on a whole tick. Up to 6 strikes can be inbound at once; a seventh
  click is refused with "6 strikes already inbound". There is no cooldown.
- **Scripted flight and fall** (`js/entities/strikePlan.js`, `js/entities/ability.js`): closed forms replace the
  physics, the release solver and the four attack profiles. Fighters and bombs are pooled; nothing is created during
  play.
- **An enemy army** (`js/entities/armyRules.js`, `js/entities/army.js`) of original design replaces the buildings,
  the infantry and the garrison: 26 units (troopers, rocket trucks, heavy tanks, fuel dumps) in a fixed formation.
  175 damage per bomb (+225 against fuel dumps) within 20 u, falling to 0 at 26 u. Units vanish into the fire ball,
  die as ash or charred wrecks, survivors flash and fall back, empty slots refill and dumps are rebuilt. The default
  strike kills 20 and scores 440. Health bars: key **H** (all units, damaged units, off).
- **HUD:** Score, Strikes, Kills, Enemies and a strike report (`Strike 1: 20 kills, +440`) one second after the last
  impact. The technique, angle, napalm, flight-path and squadron controls are gone; Sound stays. New start screen
  with the controls.
- **Removed:** napalm, the four attack profiles, the physics (`js/physics/ballistics.js`), the flight paths, the
  single-strike mode and the old targets. The legacy effects in `js/core/vfx.js` stay as the crash fallback of the
  strike VFX.
- **Deleted files** (nothing imports them; the pre-rework tree is in `backup_before_ability_rework_2026-11-30.zip`):
  `js/entities/flightPaths.js`, `js/physics/ballistics.js` (and `js/physics/`), `js/entities/squadron.js`,
  `js/entities/target.js`, `tools/test_accuracy.mjs`, `tools/test_smoothness.mjs`,
  `tools/harness/army_preload.js`, and every `*.wip.js`, `*.dev.js` and `*.dbg.js` work copy (`game`, `ground`,
  `post`, `scene`, `sprites`, `squadron`, `effects`, `aircraftFx`, `cameraFx`, `billows`, `timeline`, `textures`,
  `impactCore`, `groundFx`).
- **Cache-busting:** an import map in `index.html` versions every changed module (`?v=ab1`); import lines carry no
  query string.
- **Strike VFX hub:** the release event carries the exact planned impact (`{ x, z, t0 }`) instead of a prediction;
  the sprite program now survives the HIGH / LOW switch (it was rebuilt at every switch).
- **Harness:** `capture.mjs` always casts the ability (`--strike k`, `--army 1|0|none`, `--solo k`; `--technique`,
  `--angle`, `--napalm`, `--squadron` are ignored with a note), keeps stepping to the last impact, turns the MSAA
  watchdog off and writes the ability, impacts, army, aim and bomb positions and drawn fighters to the meta; frames
  before the click are possible (a baseline without reticles). New `check_meta.mjs`. `perf.mjs` measures one, two,
  three and six abilities, the army's draw calls and time, and fails on a thrown `__cost`. `measure.mjs` reads
  `meta.army`, takes `--base <ms>` and prints `smokeRB` (the dead smoke's hue). New node tests `tools/test_ability.mjs` and `tools/test_army.mjs`.
- **Open at landing (2026-12-01; details in `docs/sc2/rework/notes_integration.md`):**
  - the column and the core layers draw the impact one frame early (frame −17 ms), which hides the falling bomb;
  - the column metrics miss white at +720, orange at +1280, cap SD at +360 and the dead smoke's hue;
  - the column alone is about 102 GIF px tall at +200 (the GIF's is 149);
  - on HIGH, frame times are above 16.7 ms on the test machine (the idle scene alone costs 19 ms there).
- **Landing fix 1 (2026-12-01):**
  - **The falling bombs keep their sprites with six strikes inbound.** The hub (`js/vfx/strikeFx.js`) holds the
    aircraft layer's sprites back each frame and lowers each sprite batch's room for the other layers by that
    many, so a full batch now drops only the oldest columns' sprites (the column puts the newest strike first).
    The put order is unchanged, so every capture with fewer strikes is byte-identical. Import map:
    `strikeFx.js?v=ab2`.
  - **`perf.mjs`:** measures on the discrete GPU where there is one (`--gpu high`, the default; `--gpu default`
    keeps Chrome's choice) and prints which GPU it used. It first renders 25 s of frames (`--warm`), so a laptop GPU
    is timed at its sustained clock and not during its first boost. Each run, and `__cost`, also times the idle
    scene just before its first cast. Every run now fails if a fighter's or a falling bomb's sprite is dropped.
  - Still open: on HIGH the 16.7 ms frame p95 is not met reliably on the test laptop. On the RTX 3050 Ti at its
    sustained 20 W the idle scene alone takes 9-15 ms and climbs during a run; on the Iris Xe it takes 19 ms.
  - **The column (EXPLOSION):** nothing of an impact draws before its tick any more, so the falling bomb reads on
    its reticle in the last frame before the fire; the column is taller (134 GIF px at +200 ms against 102), and
    the white, orange and cap rows of the column metrics now pass. The impact's light shafts are separate thin
    streaks instead of one wide beam. Import map: `billows.js`, `timeline.js`, `impactCore.js` at `?v=ab2`.
- **Landing re-check 1 (2026-12-01):** every measured acceptance check passes on HIGH and LOW (timing, bomb on
  reticle, kills, draw calls, compiles, GPU memory, no page errors, determinism, removal, column shape and
  darkness), with three items waiting for a decision (details in `docs/sc2/rework/notes_integration.md`):
  - the dead smoke's hue on the composite frame (R − B 39.8 at +2000 ms; the bound is 8, the reference GIF reads 13);
  - the column is taller than the older SPEC 3.1 height rows allow (121-145 GIF px from +0 to +720 ms), as the
    newer ≥ 130 at +200 ms rule needs;
  - the HIGH 16.7 ms frame p95: met in 2 of 3 runs with three strikes (15.8, 15.9, 19.1 ms) and in 3 of 3 for
    `__cost` on the RTX 3050 Ti; missed on the Iris Xe (25.8 / 23.2 ms, idle scene 18.8 ms). LOW meets every budget.
- **Landing fix 2 (2026-12-01):**
  - **`perf.mjs` measures each run from a clean state.** Between runs, and now also before `__cost`, it renders
    23 s of frames (`--settle`, was 7 s and none before `__cost`), each synced to the GPU as a timed frame is. The
    old settle left the run before's scorch marks on the ground (0.7-0.9 ms of GPU per frame) and kept the GPU
    busier than the timed frames do. `--settle 7` gives the old length.
  - **`perf.mjs` prints the GPU's power state** when `nvidia-smi` is there: P-state, clocks, power limit and how
    often the driver capped the clocks (`result.gpuState`). The gates do not read it.
  - Import map: `billows.js` and `timeline.js` at `?v=ab3` (EXPLOSION's landing fix 2).
  - Still open: the HIGH 16.7 ms frame p95 is met in 4 of 5 runs with three strikes (15.1-16.9 ms) and 5 of 5 for
    `__cost` (14.1-15.1 ms) on the RTX 3050 Ti, but with 0-1.6 ms to spare. That GPU runs at a 20 W power limit
    (35 W default), and its idle scene took 9 to 16 ms across sessions. The Iris Xe still misses (24.6 / 23.9 ms,
    idle scene 18.6 ms). LOW meets every budget.
- **Landing re-check 2 (2026-12-01):** every measured acceptance check passes on HIGH and LOW except the two items
  below. It now includes the dead smoke's hue (R − B 2.9 at +2000 ms) and the column's early height rows (117-123
  GIF px at +0…+120 ms).
  - **`capture.mjs --ruler 1`** stands the pole 30 u to the camera's right, so it is beside the column in every
    camera (it stood behind the column in the side view); sc2 captures are unchanged.
  - Still open (details in `docs/sc2/rework/notes_integration.md`):
    - the older SPEC 3.1 height bars against the newer ≥ 130 GIF px rule: 134-145 px at +240…+720 ms, and in the
      side view the column runs above 89 u at +800 ms (bar 80-88 u) with a ball about 25 u wide (bar 32-40 u);
    - the HIGH 16.7 ms frame p95 was missed in all 7 runs (three strikes 20-28 ms on the RTX 3050 Ti) on unchanged
      code: a game ran on the test machine during the first runs, and later runs found the idle scene alone at
      9.5-16 ms with the CPU throttled. The strikes add about the same as before over the idle scene (+3 to +8 ms).
- **Landing fix 3 (2026-12-01):**
  - **`perf.mjs` reports what else loaded the machine.** Every second it counts the other live harness browsers
    (another `capture.mjs` or `perf.mjs`) and how busy all CPUs are, and prints both per phase, with the GPU state per
    phase (`result.load`, `result.phases`, `result.gpuState.phases`). The JSON also keeps each run's per-frame times
    (`msSeries`, `idleSeries`). The gates, budgets and timed steps are unchanged and read none of it.
  - Import map: `billows.js` and `timeline.js` at `?v=ab4` (EXPLOSION's landing fix 3).
  - Still open: on the RTX 3050 Ti the HIGH 16.7 ms frame p95 passes in every run on a quiet machine (5 of 5: three
    strikes 15.0-16.7 ms, `__cost` 14.0-16.1, fx ms 0.6-1.2) and fails in every run with outside load (9 of 9: other
    roles' captures, the owner's programs), which lifts the idle scene from about 9-10 ms to 11-20 ms. The Iris Xe
    misses (idle scene 14-24 ms). LOW meets every budget.
- **Landing re-check 3 (2026-12-01):** every measured acceptance check passes on HIGH and LOW except one item below.
  No project file changed.
  - The HIGH 16.7 ms frame p95 passes in 3 of 3 runs on a quiet machine (RTX 3050 Ti): three strikes 15.2 / 16.6 /
    15.9 ms (median 15.9), `__cost` 13.7 / 15.2 / 15.0 (median 15.0). The Iris Xe misses (20.1 / 18.2 ms).
  - The column's height passes the newer rule (at most 1.25 × the reference GIF's height at every frame up to
    +1200 ms). The side view passes its height bars: 79.5 u at +120 ms, 84.8 u at +800 ms.
  - Still open (details in `docs/sc2/rework/notes_integration.md`): in the side view the column's ground ball is
    27.7-28.7 u wide, against the older 32-40 u bar. A ball that wide breaks the newer narrow-column rule, so this
    waits for a decision.
- **Judged round 1, INTEGRATION fixes (2026-12-01):** harness only; no game file changed.
  - **`capture.mjs` writes `<prefix>_base.png`:** the scene just before the click (no reticle, no fighter), drawn
    without moving the clock. The strike frames stay byte-identical. The meta gains `base { file, tick, calls }` and
    `gpu` (the adapter that drew the frames).
  - **`measure.mjs`:**
    - It measures against `_base.png` by default (the old default was the earliest negative frame, which holds the
      reticles). `--base <ms>` restores the old baseline. The glow ring keeps a baseline from after the click, as
      the GIF's does.
    - It drops the light shafts from the fire mask: chains of runs at most 6 px wide that are at least 40 px tall
      and twice as tall as wide (`--shafts keep` keeps them).
    - New outputs: `litLo`, `litHi`, `litRun` (the rows above the impact whose ±10 px axis mean has R ≥ 170 and
      L ≥ 130).
    - `--gate` checks the column rows of ABILITY_SPEC 10.10 plus the judged round 1 rows (`litLo` ≥ 16 / 24 px at
      +960 / +1200, smoke R − B 5-20 at +2000, S4 lit run ≤ 60 px at +1120). It exits 1 on a failing or missing
      row. `--maskdir` writes a mask image per frame.
  - **`perf.mjs`** also watches `%LOCALAPPDATA%/Temp` for other harness browsers when `TEMP` points elsewhere.
    This is a diagnostic; no gate changed.
  - Still open (EXPLOSION): measured this way, the column fails C1 baseW +200 (62 > 60), C1 top/baseW +120 (1.76),
    C2 orange +1280 (1125 > 700) and the new rows: smoke R − B 2.9, `litLo` −4 / 8 px, S4 lit run 108 px. Details
    in `docs/sc2/rework/notes_integration.md`.

---

# CHANGES — SC2 strike VFX, refine round 5: integration fixes (2026-11-20)

- **The strike now hurts what it hits (drawing only; damage is unchanged):** units inside the fresh fire ball (18 u) are not drawn until its base dies (+1.3 s) and then lie there as charred wrecks; survivors flash hot (0-200 ms), are lit orange by the fire to about +600 ms, lean away from the blast (30° x f at 120 ms, upright by 1.6 s) and stay scorched; the dead topple away from the blast and slide 3-5 u outward instead of slumping, and stay 5 s.
- **Quieter garrison:** muted armour and dull brown-red pads (saturated red before the strike: 2.1 % of the SC2 view -> 0.6 %, all of it the reticle), 21 units instead of 30, and none on the camera side within 32 u of the default aim point (24 u of a squadron aim point), so no unit stands in front of the column's base.
- **No screen flash and no score pop-ups in the SC2 view** (the GIF has neither). In the overview the combat text stays and the flash is at most 0.08.
- **LOW quality holds 25 shader programs, like HIGH** (was 42): the quality switch frees the other quality's programs. The bloom's NaN guard no longer uses isnan(), which logged a D3D compiler warning on every run.
- **Harness:** `capture.mjs --anchor <n>` hides the garrison unless `--garrison 1` is given, so the GIF sheets show the column's base.

---

# CHANGES — SC2 strike VFX, refine round 4: integration fixes (2026-11-20)

- **Single strikes fly SC2's heading:** 35° east of screen-north (the camera yaw at the click) ± 8° per strike, turning in from the left and breaking left by 45°, so the fighter leaves up-screen and its warp-out no longer lands on the rock beside the target. `game.settings.sc2Heading = false` restores the random azimuth. Physics, the solver and damage are unchanged.
- **Something to destroy:** a garrison of idle infantry (30 units, at least 6 within 20 u of the default aim point and of each squadron aim point, milling within 5 u of their posts). Same infantry targets, HP and damage. All infantry are drawn as one instanced armoured trooper instead of red cylinders (draw calls: single strike 57 -> 49, squadron peak 68 -> 60). Units killed by a strike are charred (colour x 0.25) and slumped for 3 s; buildings stay charred.
- **Health bars:** none in the SC2 view (the GIF shows none); in the overview none within 35 u of a column younger than 2 s.
- **HIGH and LOW are like for like:** the quality switch runs on a private random stream, so both fly the same path and hit on the same tick (before: LOW released and hit 13 ticks later, from another side).
- **Squadron rings:** the countdown arc is a faint hint (alpha <= 0.2), as SC2's rings carry none.
- **Harness:** `capture.mjs --garrison 0` hides the garrison (`game.settings.showGarrison = false`); `measure.mjs` prints a note when the units were visible, since their red pads pass the fire mask.

---

# CHANGES — SC2 strike VFX, refine round 3: integration fixes (2026-11-20)

- **Reticles under the fire:** both reticle styles now draw under the lit ground and every fire sprite. The squadron ring fades from 50 ms before its impact (0.5 at the hit, 0.25 at +50 ms, gone at +167 ms), so it no longer shows over the fresh white column.
- **Health bars** draw before the fire sprites and write depth: a bar inside a column is hidden, a bar in front of one still shows.
- **Blast-radius reticle (Squadron off):** the blinking fill is gone 60 ms before the impact (it tinted the orange pre-light pink); the reticle is gone 150 ms after it. `game.settings.singleReticle = 'sc2'` gives single strikes the SC2 ring instead (default unchanged until the owner decides).
- **Squadron rings:** mottled bands, an inner crescent 3 u thick on the camera side, and a dark-red countdown arc that is readable, with its track lighting up over the last 300 ms.
- **Harness:** `capture.mjs` now removes its Chrome profile on exit (each run left about 20 MB in %TEMP%; 357 had filled C:) and sweeps leftovers older than 2 hours.

---

# CHANGES — SC2 strike VFX, refine round 2: integration fixes (2026-11-15)

- **Squadron rings** read about as strongly as SC2's. The salmon bands are brighter (+60 R over the floor). The inner band thickens into a red crescent on the camera side. A soft pink haze surrounds the outer band, and the countdown arc is thinner. The blast-radius reticle (Squadron off) is unchanged.
- **Stereo:** each bomb's explosion is panned by its screen position (±0.8), so a squadron's five blasts spread left to right.
- **Harness:** `capture.mjs` prints `STALE LIVE: <file>` for every `.wip.js` that is newer than its live file and differs from it, and lists them in `meta.staleWip`. Captures can no longer silently show stubs while the real work sits in a wip.

---

# CHANGES — SC2 strike VFX, phase 0: integration (2026-11-15)

The previous version is in `backup_before_sc2_vfx_2026-11-14.zip`. Physics, flight paths, the release solver and damage are unchanged (both node tests pass); with `?fxlegacy=1` (harness `--legacy 1`) the frames are bit-identical to the backup's.

**New: the strike-VFX framework** (`js/vfx/`, see `docs/sc2/integration.md`). A hub (`strikeFx.js`) loads five optional layers (core, column, ground, aircraft, camera), a sprite engine and a procedural atlas, each with a frozen stub fallback in `js/vfx/stubs/`, and switches the old effect off piece by piece as layers take pieces over. All layers are stubs for now, so the old effect still draws: with napalm off the frames match the old ones within 4/255. The hub runs with `Math.random` swapped for its own seeded generator, so the targets and flight paths are where they always were. A layer that throws is logged once and switched off; the game keeps drawing.

**New: Squadron ×5** (checkbox, on by default). A click calls five fighters on SC2's aim pattern (40–49 u apart, within 60 u of the click) with impacts at +0, 0.8, 1.52, 2.04 and 3.16 s, each counted down by a small salmon SC2 ring and landing within 1e-13 u of it. With the checkbox off, a click calls one strike with today's blast-radius reticle.

**Camera:** SC2's default view (pitch 56°, FOV 27°, 340 u) is the default; WASD / arrow keys and middle-drag pan (±500 u); C toggles back to the old overview. Right-drag orbit and the wheel are unchanged.

**Defaults:** Napalm and Flight paths are off (SC2 shows neither); the checkboxes stay. **G** switches the ground theme once `ground.js` provides one (a no-op until then).

**Fixes on the way:** switching graphics (Q) now compiles the LOW/HIGH variants of the lit shaders at once instead of at the next strike (before, the first LOW strike compiled 4 programs mid-flight); the page has an empty favicon (one 404 less).

**Harness** (`tools/harness/`): `capture.mjs` gains the reconstructed SC2 camera (`--cam sc2`, the old preset is `sc2old`, plus `follow`), `--anchor`, `--fxonly` / `--fxoff` / `--legacy`, `--swap`, `--ruler`, tick-exact frame timing and per-frame effect age, draw calls and program counts in the meta; napalm defaults to off. New `measure.mjs` (column metrics against the GIF) and `png.mjs`.

---

# CHANGES — Motion and graphics from Defense of the Dominion (2026-10-31)

The previous version is in `backup_before_dotd_graphics_2026-10-31.zip`. Gravity, drag, the integrator, `releaseRange` and the inherited velocity are unchanged; release heights and distances from the target too. What changed is how an aircraft gets to the release point and leaves it, and everything drawn.

**Smoothness** (measured with `tools/bench_page.js`; frame-to-frame step of the drawn aircraft, std/mean)

| Display | Before | After |
|---|---|---|
| 144 Hz | 1.19, 126 of 215 frames frozen | 0.087, 1 frozen |
| 75 Hz | 0.49, 22 of 112 frozen | 0.035, 0 frozen |
| 60 Hz, ±1 ms jitter | 0 | 0.037 |

At exactly 60 Hz the old fixed step was already even; the small value now is the jitter passing through the interpolation.

**Flight paths** (`tools/test_smoothness.mjs`): worst change of direction per tick 20–180° → 2.6–4.6°; paths ending inside the map, so the aircraft vanished in view, 17–52 of 60 → 0 of 200 per profile. Worst miss stays ~1e-12 u.

**Bugs found on the way**
- The aircraft looked black because its normal map is DXT5nm (X in alpha, no Z) and was read as RGB. The earlier ×1.8 brightening hid this; it is gone, as is the unused specular map.
- Particle sizes used a constant (320), so effects shrank with resolution; they now follow the view height.
- `HH_StrikeFighter_Bomb.png` is solid black in every copy on disk. The bomb is plain gunmetal for now.

**Frame cost** (16 strikes, Iris Xe, 2100×1290, with a GPU sync per frame): 15.5 ms before; now 35.6 ms with 4× MSAA, 16.7 ms without. MSAA turns itself off within about 3 s on such a GPU. LOW at 1400×860: 16.7 ms; the first switch to LOW costs one frame of about 0.9 s (shaders recompile).

---

# CHANGES — Inherited velocity & Precision Strike effect (2026-10-10)

**Bombs inherit the aircraft's velocity.** Previously the solver picked a
release *velocity* to hit the target (e.g. a Dive-Glide bomb left at 0.46 u/tick
from an aircraft doing 3.0). Now the bomb leaves with the aircraft's own
velocity and the release *point* is solved (`releaseRange`). Integrator,
gravity and drag are unchanged. Consequences:
- Release points moved: Dive-Level now uses the real 3.0 u/tick (was 2.0);
  Toss releases where the range of a 3.5 u/tick throw at θ puts it (was
  140 + 1.5·θ); Dive-Glide releases at h = 60 where a 3.0 u/tick dive at θ
  lands on target (this also replaces the earlier 70 % cap).
- Dive-Glide gets a short straight dive on the θ line before release, so the
  aircraft's heading at release matches the bomb's (was up to 14° off).
- The aircraft reaches the release vertex exactly on a tick and the bomb starts
  falling the tick after, so it peels away from the aircraft (0.08–0.5 u apart
  after one tick) and impact happens on a tick known when the strike is called.
- `tools/test_accuracy.mjs` flies the real `PathMover`; worst miss over all
  profiles and angles is ~1e-12 u.

**Precision Strike effect (Han & Horner).** Rebuilt after the layers in the SC2
models `MiraHorner_NapalmBomb_Coop_{Explosion,Fire,Impact}.m3`: blast-radius
targeting reticle with countdown, rock debris + dust trails, smoke ring, fire
tails that seed the napalm fire where they land, shader ground decal (cooling
blast mark, spreading fire carpet, embers), and napalm sources with
ignite/burn/die phases using new teardrop flame particles. Napalm gameplay
(25 u, 15 damage/s, 3 s) is unchanged. No shader compiles during play;
GPU geometry count stays constant.

---

# CHANGES — Rework (2026-10-10)

Full rewrite of the code base (≈5,200 → ≈2,600 lines). The previous version is
in `backup_before_rework_2026-10-10.zip`.

**Physics kept.** Gravity, linear + quadratic drag, step order and the release
solvers are unchanged: over 666 solver cases the new `ballistics.js` returns
bit-identical velocities and release distances to the old one.

**One geometry fix (Dive-Glide, θ ≥ 45°).** The release point sat `h·tanθ`
before the target, but a bomb thrown down at θ can never land farther than
`h/tanθ`; past 45° the solver had no solution and bombs missed by 3–69 u
(the "≤ 0.07 u at every angle" claim below was not true for Dive-Glide). The
offset is now capped at 70 % of that limit — unchanged for θ ≤ 39° — and the
dive's last curve segment ends on the θ line, so the aircraft is pitched at θ
when it releases. All profiles now land within 0.07 u (`node tools/test_accuracy.mjs`).

**Bugs fixed**
- The physics worker skipped ticks while a request was in flight and lagged a
  frame; removed (main-thread cost for a few bombs is microseconds).
- Mobile targets were never moved between spatial-grid cells, so blasts could
  miss infantry standing in the crater; the grid is gone (25 targets → a plain loop).
- Clicking the Start button or the side panel also called a strike.
- The aircraft dropped the leftover distance at each path vertex (stutter) and
  released one tick early, away from the point the predicted arc was drawn from.
- Destroyed buildings kept rotating through the ground; they now topple over a base edge.
- The "LEVEL" label for Dive-Level was never positioned (stuck at the top-left corner).
- Colours were not converted sRGB → linear, so the scene rendered washed out.
- The Orbitron `@font-face` pointed at a CSS file (font decode errors).

**Performance** (same 16-strike scenario, 700 ticks + renders, old → new)
- Worst frame 1,848 ms → 70 ms: each napalm added/removed a PointLight, which
  makes three.js recompile every lit shader. Lights are now a fixed pool, and
  all shaders and textures are compiled/uploaded once behind the start screen.
- Shader programs 51 → 11; no shader compiles during play.
- GPU geometries 44 → 297 (leak) before; now constant at 17 across rounds —
  shared geometries, and per-entity resources are disposed.
- Peak draw calls 248 → 197; health bars are one instanced mesh.
- `logarithmicDepthBuffer` was still on despite the note below; removed.

---

# CHANGES — Bản cải thiện (2026-06-13)

## Bug nghiêm trọng đã sửa

1. **Vật lý bom bị tích phân 2 lần mỗi frame** (`game.js animate()`):
   trước đây bom được update bởi worker/fallback rồi LẠI được update lần nữa
   trong vòng lặp "Update bombs" phía dưới → trọng lực hiệu dụng gấp đôi,
   bom rơi lệch hoàn toàn khỏi quỹ đạo mà `ballistics.js` đã tính.
   → Giờ chỉ còn **một** bước tích phân duy nhất: worker là nguồn vật lý duy nhất
   (main thread chỉ cập nhật visual qua `updateVisuals()` mới thêm vào pool bomb),
   hoặc một vòng update đơn luồng khi không có worker.

2. **Nổ trùng lặp khi dùng worker** (`workerManager.js`): worker vừa gọi
   `bomb.explode()` vừa gửi danh sách `explosions` để tạo nổ lần hai
   (mà còn crash vì `game.createExplosion` thiếu import `Explosion`).
   → Bỏ nhánh tạo nổ thứ hai; thêm import `Explosion`.

3. **Bom đã nổ không bị xóa khỏi `game.bombs`** → mảng phình to vô hạn,
   worker xử lý rác mãi. → `animate()` splice bom đã nổ/inactive.

4. `createBomb()` dùng `this.scene` (undefined) → sửa thành `this.sceneSetup.scene`.
5. `frameTimeSum` chưa khởi tạo → FPS hiển thị NaN; xóa khối FPS thứ hai
   ghi đè `lastUpdateTime` gây deltaTime sai.

## Cải thiện độ chính xác đạn đạo

- **Nội suy điểm chạm đất** trong `_landDist`, `simulateTrajectory` (ballistics.js),
  trong bom (pools.js) và trong physicsWorker.js: trước đây vị trí nổ là vị trí
  *sau khi* xuyên qua mặt đất (lệch tới ~|vx| ≈ 3u mỗi frame); giờ nội suy đúng
  giao điểm y = 0 trong bước cuối.
- Tăng vòng lặp hiệu chỉnh lực cản 4 → 10 (quỹ đạo ném xiên lên bay lâu hơn,
  drag tích lũy nhiều hơn).
- Kiểm chứng số (test offline): sai số chạm đích ≤ 0.15u ở mọi góc 15–60°
  cho cả ba họ đường ném.

## Tính năng mới

- **Ném xiên lên (Toss / loft bombing)**: máy bay tiếp cận tầm thấp (h ≈ 40),
  kéo lên theo cung Bezier có tiếp tuyến cuối đúng góc θ, thả bom khi đang
  leo → bom vẽ cung parabol lên đỉnh rồi rơi trúng mục tiêu. Dùng
  `calcAngledThrowVelocity` với góc âm (đã tổng quát hóa cho góc hướng lên).
- **Slider góc ném θ (15–60°)** áp dụng cho cả ném xiên xuống (dive-glide)
  và ném xiên lên (toss); trước đây dive-glide bị hard-code 30°.
- **Panel HUD vật lý**: mỗi lần thả bom hiển thị h, D, v₀, θ thực tế,
  thời gian rơi (giây/frame) — tiện demo giảng dạy chuyển động ném.
- **Đường dự đoán quỹ đạo bom là cung đạn đạo thật** (mô phỏng cùng physics
  step) thay cho đường thẳng đứt nét từ điểm thả tới mục tiêu.
- **Camera xoay/zoom**: kéo chuột phải để xoay quanh tâm bản đồ, lăn chuột
  để zoom (tự cài, không phụ thuộc OrbitControls).
- UI song ngữ Việt/Anh; chế độ Random nay gồm cả 4 kỹ thuật; màu đường bay:
  xanh dương = ném ngang, cam = dive, xanh lá = toss.

## Cách chạy

Cần serve qua HTTP (ES modules + worker không chạy từ file://):

```bash
cd Precision_strike
python3 -m http.server 8000
# mở http://localhost:8000
```

---

# CHANGES — Bản nâng cấp VFX & hiệu năng (turn 2)

## Hiệu ứng nổ "uy lực" (kiểu Precision Strike — Matt Horner)

Mỗi vụ nổ giờ là tổ hợp 6 lớp particle + hiệu ứng phụ:

1. **Core flash** — lóe trắng cực lớn, tắt trong chớp mắt
2. **Fireball** — 55 particle lửa bung cầu, đổi màu nóng→nguội theo tuổi
3. **Cột lửa** — 22 particle đẩy thẳng lên cho vụ nổ có chiều cao
4. **Sparks** — 45 tia mảnh vỡ nóng bay vọt với trọng lực mạnh
5. **Vòng bụi đất** — 26 particle nâu lan tỏa sát mặt đất
6. **Cột khói đen** — 32 particle khói chậm, lưu lại lâu sau khi lửa tắt

Cộng thêm: **vòng sóng xung kích** (shockwave ring) lan trên mặt đất,
**PointLight** lóe sáng cam, **rung camera** (trauma² decay),
**screen flash** overlay, và **floating combat text** (+10 MỤC TIÊU…).

## Âm thanh (WebAudio, không cần file)

- `audio.js`: tiếng nổ tổng hợp = noise burst (lowpass sweep) + **sub-bass**
  sine 72→26 Hz cho cảm giác "thụi vào ngực"; tiếng bom rít (whistle) có
  thời lượng đúng bằng thời gian rơi dự đoán; nút bật/tắt Sound trên HUD.
- Khởi tạo sau user gesture (click đầu tiên / nút Start) đúng chuẩn autoplay.

## VFX engine mới (`vfx.js`) — GPU-stateless

- TOÀN BỘ particle (lửa, khói, bụi, sparks, exhaust, trail, napalm) tính
  trong **vertex shader từ uTime** → CPU không update particle nào mỗi frame.
- **2 draw call cho toàn bộ hệ particle** (1 fire + 1 smoke, additive vs
  normal blending), thay cho ~200 mesh/sprite của hệ cũ.
- Particle lửa động cơ máy bay (`engineExhaust`) màu theo kỹ thuật ném:
  xanh dương = ném ngang, đỏ = bổ nhào, xanh lá = toss; vệt lửa đuôi bom
  (`flameTrail`); lửa napalm cháy theo vùng (`napalmFlames`).
- Pool 6 PointLight + 8 shockwave ring tái sử dụng, không cấp phát runtime.

## Vật lý chuẩn hơn

- **Mô hình cản khí mới: tuyến tính + bậc hai** `v *= 1 − (k₁ + k₂|v|)` —
  vật tốc cao chịu cản nhiều hơn, đúng bản chất drag ∝ v² ở số Reynolds lớn.
- **Fixed timestep 60 Hz** với accumulator: tốc độ game không còn phụ
  thuộc màn hình 30/144/240 Hz; guard chống spiral-of-death (max 5 tick/frame).
- Worker vật lý viết lại: nhận đúng `steps` tick mỗi frame, nội suy giao
  điểm mặt đất, và **bỏ detectCollisions trùng lặp** (trước đây mỗi bom gây
  damage 2 lần: một từ worker, một từ bomb.explode).
- Kiểm chứng số: sai số chạm đích ≤ 0.07u ở mọi góc 15–60°, cả 3 họ ném.

## Hiệu năng

- Bỏ pool 200 object explosion legacy (mỗi cái 1 mesh + material).
- Bỏ `logarithmicDepthBuffer` (tốn fragment shader) — không cần với scale này.
- Bỏ PointLight + setTimeout mỗi lần thả bom (thay bằng 4 particle GPU).
- Xóa toàn bộ `console.log` trong hot path (pools, plane); xóa file *_backup.
- ACES filmic tone mapping + fog: đẹp hơn mà gần như miễn phí.

## HUD / GUI

- **Thanh chỉ số trận đánh**: PHI VỤ / BOM / TIÊU DIỆT / HIỆU QUẢ (% trúng).
- Floating combat text khi diệt mục tiêu, "ĐA MỤC TIÊU ×n" khi 1 bom diệt nhiều.
- Chấm màu legend cạnh từng kiểu ném; panel vật lý giữ nguyên từ bản trước.
- Screen flash overlay khi nổ (cường độ theo scale bom).
