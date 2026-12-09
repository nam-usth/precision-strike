export const meta = {
  name: 'sc2-strike-build',
  description: 'Build the SC2 Precision Strike VFX: integration, 7 parallel builders, check, judged refine rounds, final docs',
  phases: [
    { title: 'Integrate', detail: 'one agent: shared-file edits, hub, stubs, harness' },
    { title: 'Build', detail: '7 builders in parallel, each owning disjoint files' },
    { title: 'Check', detail: 'integration check after the builders' },
    { title: 'Capture', detail: 'standard capture set and SC2-vs-ours sheets per round' },
    { title: 'Judge', detail: '4 judges with different lenses per round' },
    { title: 'Fix', detail: 'one fixer per role with findings, in parallel' },
    { title: 'Final', detail: 'tests, perf, README/CHANGES, result report' },
  ],
}

const S = 'C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad'
const P = 'F:/Code/Applications/Precision_strike_fable'
const MAX_ROUNDS = 3
const PASS_SCORE = 8.5

const COMMON = `
CONTEXT (shared by every agent in this build)
- Project: ${P} — a Three.js r128 browser demo (global THREE from CDN, ES modules, no build step, no npm deps) of precision bombing modelled on StarCraft II's Han & Horner "Strike Fighters" / Precision Strike. Read ${P}/README.md.
- Owner's goals (Vietnamese, paraphrased): clone the SC2 effect in F:/HH_PrecisionStrike.gif to 85–90% likeness; the explosion must be SCARY and must convey the TERRIFYING PRECISION of Admiral Matt Horner's air force. Owner correction that overrides everything older: the explosion is mainly a TALL, BRIGHT, WHITE-AND-ORANGE FIRE COLUMN standing on the impact point (gourd/snowman shape, appears almost full size in the first frame, clipped white for ~0.25–0.32 s, then cream -> peach -> saturated orange to ~1.3 s, then red-brown and dark); black soot is a MINOR layer.
- Interim owner decisions (owner asleep): SPEC.md section 5.1 — build with them.
- Documents, in order of authority: ${P}/docs/sc2/SPEC.md (the build spec: look, numbers, ownership, acceptance) > ${P}/docs/sc2/integration.md (what the integration agent actually built; exists after phase 0) > ${P}/docs/sc2/architecture.md (module layout, interfaces, rules; written before the owner's correction — where it says the fireball is elongated along the flight line / ev.fwd, that is WRONG: it is a vertical column). Measurements: docs/sc2/gif_impact_column.md, gif_aftermath_column.md (prefer these), gif_impact.md, gif_aftermath.md, gif_aircraft.md, m3_layers.md (SC2 model data in game units). Crops: docs/sc2/impact_crops/, docs/sc2/aftermath_crops/measured/, docs/sc2/img/.
- ROLE OWNERSHIP (orchestrator's final word; it overrides SPEC.md/architecture.md where they differ):
  INTEGRATION: js/core/game.js, js/entities/aircraft.js, js/entities/bomb.js, js/core/scene.js, js/core/post.js, index.html, css/styles.css, js/vfx/strikeFx.js, js/vfx/common.js, js/vfx/stubs/*, tools/harness/capture.mjs, README.md, CHANGES.md.
  TEXTURES: js/vfx/textures.js, tools/atlas-view.html, tools/harness/atlas.mjs.
  SPRITES: js/vfx/sprites.js, tools/sprites-bench.html, tools/harness/perf.mjs.
  COLUMN: js/vfx/billows.js and js/vfx/timeline.js — the ENTIRE fire column from 0 ms to its death (white-hot body, cream/peach/orange cauliflower billows with dark rims, cooling, dying, the dark smoke the dead column leaves), plus napalm's lingering fire. The headline layer.
  CORE: js/vfx/impactCore.js — everything at impact EXCEPT the column body: ground light / flash light, exposure punch, vertical light shafts, base ring / ground starburst (dark radial spokes with lit orange ground between), sparks, rock debris (m3: ~25 chips flung 73–119 u high, falling back after 1.7–2.4 s, ~10 with glowing dotted trails), embers, glow halo.
  GROUND: js/vfx/groundFx.js, js/core/ground.js, new assets/textures/desert_*.png — the scorch decal (secondary, tuned down) and an SC2-like desert/badlands terrain theme as the default, grass kept as an option (key G).
  AIRCRAFT: js/vfx/aircraftFx.js, js/vfx/cameraFx.js, js/entities/squadron.js — pearl-string exhaust, blue-white warp in/out, bomb look and drop cue, the "Squadron x5" mode (each fighter its own aim point and reticle, each bomb dead on its point), SC2 default camera, impact shake.
  AUDIO: js/core/audio.js — scarier per-bomb sound (sharp crack + deep sub rumble + debris crackle), jet fly-by, warp in/out, whistle; keep init(), setMuted(m), explosion(scale), whistle(durSec).
  Frozen for everyone: js/physics/ballistics.js, js/entities/flightPaths.js, js/entities/target.js, js/core/vfx.js (vfx-preview.html uses it), js/core/assets.js, js/core/sky-light.js, js/main.js, tools/test_*.mjs, tools/bench_*.js, tools/harness/compare.ps1, tools/harness/ref/*.
- RULES: edit only the files your role owns; anything you need elsewhere goes under "Requests" in docs/sc2/<role>.md (lower-case role name) — never "just fix one line" in another role's file, someone may be saving it right now. Physics, flight paths, the release solver and damage do not change; node tools/test_accuracy.mjs and node tools/test_smoothness.mjs must keep passing. No Math.random() and no wall clock (performance.now, Date.now, setTimeout, accumulated dt) in anything that draws: everything drawn is a function of render time t and the event's t0 (architecture.md section 3); use hash() from js/vfx/common.js. No GPU resource (material, texture, geometry, light, mesh) created after init; no shader compile during play. Colours are display-referred; values above 1 bloom (architecture.md section 15). Keep HIGH/LOW quality working. Write code comments and notes in English.
- KEEP YOUR LIVE FILES WORKING AT ALL TIMES: other agents capture frames from the same tree while you work. Develop risky rewrites in a scratch copy and swap in only when it loads; after every save run a quick capture and fix any page error coming from your files at once. Page errors from files you do not own are not yours: note them, do not fix them.
- HARNESS (ported from the owner's Defense of the Dominion): node ${P}/tools/harness/capture.mjs --out <dir> --prefix <p> [--times -280,0,80,...] [--cam sc2|close|side|top] [--technique level|dive-level|dive-glide|toss] [--squadron 0|1] [--quality HIGH|LOW] [--eval "<js run in the page before the strike>"] renders frames headless (Chrome over CDP, virtual 60 Hz clock, seeded Math.random) at ms relative to the first impact; it prints PAGE ERRORS and exits 1 on any. Isolate layers with --eval "window.__fxOnly=['column']" or "window.__fxOff=['core']" (names in integration.md). powershell -NoProfile -File ${P}/tools/harness/compare.ps1 -RefDir ${P}/tools/harness/ref -RefImpact 16 -OursDir <dir> -Prefix <p> -Times "-280,0,80,..." -Out <png> [-TileW 420] builds an SC2-vs-ours sheet (strike 1 hits at GIF frame f16, strike 4 — the cleanest — at f67). View any PNG with the Read tool and LOOK at it critically. Put your captures under ${S}/build/<your-role>/ (create it).
- No Python on this machine; Node 24 and Windows PowerShell 5.1 (System.Drawing) are available.
`

const ROLES = [
  { key: 'TEXTURES', prompt: `You are TEXTURES. Build the real procedural atlas and colour ramps exactly as SPEC.md sections 2.7, 1.1.5 and 1.1.6 define them (cell layout, channels, flipbooks, ramps; SPEC wins over architecture.md and over this prompt), replacing the stub in js/vfx/textures.js without changing its exports. Priorities: (1) the EXPLO and FUME flipbooks and the GOURD cells — cauliflower fire billows that read like SC2's FumeFx explosion billows: many small round lumps, a constant outer silhouette for frames 0–20 (no small first frame), boiling smoothly frame to frame, eroding into holes in frames 21–31, heat structure 1 in lump centres and 0 in the creases and the rim crust; the GOURD is a VERTICAL gourd (ball, neck, cap along +v); (2) the FIRE and FUME ramps with SPEC 1.1.6's stops, matched to colours sampled from the GIF; (3) every other cell SPEC lists. Deterministic (integer hash), built in at most 300 ms. Write tools/harness/atlas.mjs (headless dump of the atlas and ramps to PNG, modelled on capture.mjs) and tools/atlas-view.html; review your cells side by side with GIF crops from docs/sc2/impact_crops and docs/sc2/aftermath_crops/measured, and iterate until they look right. Then capture the game (--cam close and sc2) to see your cells in use.` },
  { key: 'SPRITES', prompt: `You are SPRITES. Turn the stub js/vfx/sprites.js into the real engine of SPEC.md section 2.6 (it wins over architecture.md and this prompt; e.g. no GPU emitter is required and the atlas has no normals) without changing a signature: instanced batches at fixed capacity, back-to-front sorting of VOLUME (with sortBias), the premultiplied "cover" blend, the modes, atlas cells and flipbook frames with frame blending, ramp lookup with heatK, boil, erode, pull, exact ground softness against y = 0, near fade, the HDR fallback (uHdr 0), LOW quality, no garbage per frame. Build tools/sprites-bench.html (a fixed-camera page showing every mode, blend and a stress test) and tools/harness/perf.mjs (headless: load the game, run tools/bench_page.js's __cost() and report median/p95 frame cost, draw calls and program count). Budgets: SPEC.md / architecture.md section 11 (<= 70 draw calls for one strike, <= 85 for a 5-plane squadron, no new programs during play, fx CPU <= 1.5 ms/frame with 5 live strikes). Verify sorting and blending visually with harness captures (fire over smoke over fire must interleave correctly).` },
  { key: 'COLUMN', prompt: `You are COLUMN, owner of the HEADLINE layer: the whole fire column, js/vfx/billows.js, plus js/vfx/timeline.js (the shared SC2 key tracks: you may retune them; CORE reads them, so keep their names and shapes). Build the column exactly as measured in docs/sc2/gif_impact_column.md and gif_aftermath_column.md and SPEC.md: a gourd/snowman pillar standing on the impact point (ground ball ~1.0–1.3 fighter wingspans wide, upper column ~0.4–0.9 wingspans, total height ~2–2.8 wingspans true height with SPEC's camera pitch), its axis vertical (never along the flight line), present at 75–98% of full size in the FIRST frame (no growth animation beyond the first ~80–160 ms), clipped white body for ~0.25–0.32 s with an orange skin/rim and cap from frame 0, then cream -> peach -> saturated orange billows until ~1.3 s, lumps churning in place (they barely rise: ~10–15 GIF px in 0.8 s, no drift), dying from the bottom up (base darkens 0.3–0.4 s before the cap), red-brown at ~1.4 s, dark by ~1.6 s, then opaque dark smoke where it stood that clears in ~1.3 s. It must look like ONE solid object built of dense cauliflower billows, not a spray of separate sprites; the white must bloom. Follow SPEC.md 1.1 (shape, appearance, colour by band, emitters, the recommended T/heatK/skin model) and 1.7.1–1.7.2; use the sprite engine through ctx (VOLUME batch, EXPLO/FUME/GOURD cells, RAMP.FIRE, heatK, boil, erode, pull) and stay inside the per-strike budget. Also the lingering napalm fire when ev.napalm (smaller, low, ends within 0.5 s of setNapalm(false)). Set replaces (architecture.md section 14) for the legacy pieces you supersede once yours looks right. Iterate with compare.ps1 against strike 1 (-RefImpact 16) and strike 4 (-RefImpact 67) at 0,40,80,120,200,280,360,480,640,800,1000,1200,1400,1600,2000 ms, plus --cam side to check the height, until it matches.` },
  { key: 'CORE', prompt: `You are CORE, owner of js/vfx/impactCore.js: everything that happens at the impact apart from the column body (COLUMN owns that). Build, as measured in docs/sc2/gif_impact_column.md, gif_impact.md, m3_layers.md and SPEC.md: the ground light (warm orange (215,145,70)-ish, radius ~1.2–2.0 wingspans, may start one frame early, full to ~+480 ms, gone by ~+1000 ms) through ctx.lights; an exposure punch only if it helps (the GIF has no full-screen flash); 3–6 thin peach-white vertical light shafts 2.5–3.9 wingspans tall, gone by ~+240–320 ms; the base ring / ground starburst (dark radial spokes 6–9 visible, 15–35 GIF px, with lit orange ground between them; pale rim needles); sparks (thin radial streaks +160..+480 ms); rock debris flung high with glowing dotted trails that falls back after ~1.7–2.4 s (m3 data); static embers/cinders from ~+240 ms. This is what makes the hit feel violent and exact — make it crisp and bright, never mushy. Set replaces for the legacy pieces you supersede once yours looks right. Iterate with compare.ps1 (strike 1 -RefImpact 16, strike 4 -RefImpact 67) and --cam close.` },
  { key: 'GROUND', prompt: `You are GROUND, owner of js/vfx/groundFx.js, js/core/ground.js and new assets/textures/desert_*.png (generate them with Node; no Python). (1) The blast decal per SPEC.md, secondary and tuned down: a scorch with a spiky radial edge that appears at the column's rim from ~+160–320 ms, reaches its size by ~+1 s, centre brown-black but not a huge black splat, a short orange glow under the fire, stays long and fades late (m3: holds ~15 s, fades ~12 s); overlapping marks do not stack darker past a floor. (2) An SC2-like desert/badlands terrain theme as the DEFAULT (pale sand, darker sand patches, stone slabs/plates and cracks, colours sampled from the GIF's ground), keeping the existing grass as the alternative behind setTheme / key G (integration wires the key); keep exports and signatures of ground.js, lit surfaces <= 1, no new lights. Compare the ground's colour and value range against the GIF frames until a sheet reads like the same world.` },
  { key: 'AIRCRAFT', prompt: `You are AIRCRAFT, owner of js/vfx/aircraftFx.js, js/vfx/cameraFx.js, js/entities/squadron.js. Build per docs/sc2/gif_aircraft.md and SPEC.md: (1) the pearl-string exhaust (per engine a string of glowing orange-yellow dots spaced along the recent path, shrinking and dimming with age; SC2's m3 emits ~35 puffs/s per engine, each living 0.2–0.25 s), replacing the cyan streaks; (2) the blue-white warp in/out flash where a fighter appears and leaves, hiding the fighter outside its warp window without changing its path; (3) the bomb's look, a drop cue, and its fall; (4) the "Squadron x5" mode — the owner wants the TERRIFYING PRECISION of Horner's air force: fighters one after another on the chosen profile and angle, gaps and aim-point layout as measured in the GIF, each with its own small countdown reticle, each bomb landing dead on its own point; aircraft 0 spawns at once (the harness relies on it); (5) the SC2 default camera view (pitch as SPEC.md decides) set once, user can still orbit, and an impact shake that is sized sensibly (the GIF camera does not shake, so keep it subtle). Verify with --squadron 1 captures against the GIF (-RefImpact 16 over -1500..3500 ms) and close-ups of the exhaust.` },
  { key: 'AUDIO', prompt: `You are AUDIO, owner of js/core/audio.js. Make the strike sound frightening: per bomb a sharp supersonic crack transient, a deep sub-bass rumble that rolls for ~1.5–2 s, a crackle/debris tail; a jet fly-by (rising then falling whoosh with a Doppler-like pitch drop); a short warp in/out zap; keep the bomb whistle. Keep init(), setMuted(m), explosion(scale), whistle(durSec) and add warpIn(), warpOut(), flyby(sec) (AIRCRAFT calls them as ctx.game.sound.warpIn?.()). Several strikes in a row must not clip: use a compressor/limiter on the master bus. Do not consume Math.random during play (it would change the harness's seeded scene); generate noise buffers once at init with your own PRNG. You cannot listen: render each sound with an OfflineAudioContext in a headless page (write a small node+CDP script like capture.mjs under ${S}/build/audio/, not in the project) and check peak level, RMS envelope over time and spectral balance (low end energy for the rumble, broadband for the crack) numerically; report those numbers.` },
]

// ---------------------------------------------------------------- phase 0
phase('Integrate')
const integ = await agent(COMMON + `
YOUR ROLE: INTEGRATION, phase 0. You work ALONE before the builders start.
Do every edit in SPEC.md section 2.10 (the exact integration edits; it supersedes architecture.md), plus the interim owner decisions in SPEC.md section 5.1 that touch your files (napalm off and flight paths off by default, SC2 camera default with WASD/arrows/middle-drag panning and the old overview on key C, single strikes keep the blast-radius reticle), within the ROLE OWNERSHIP above. Specifically:
- js/vfx/strikeFx.js (hub), js/vfx/common.js, and a seeded js/vfx/timeline.js (from SPEC.md's column timeline), and WORKING STUBS with the final exports/signatures for every builder file (textures.js, sprites.js, billows.js, impactCore.js, groundFx.js, aircraftFx.js, cameraFx.js, squadron.js).
- Robustness for parallel work: the hub loads every layer with dynamic import() inside try/catch; it also loads sprites.js and textures.js dynamically and FALLS BACK to frozen copies of your stubs in js/vfx/stubs/ if the real module fails to import or throws while constructing (console.error, so the harness reports it). window.__fxOnly / window.__fxOff isolate layers by name.
- Shared-file hooks: game.js (fx calls at spawn/release/impact, update order, warm-up, a "Squadron x5" HUD checkbox in index.html — on by default — wired to js/entities/squadron.js, key G calling stage.terrain.setTheme?.(...) to switch desert/grass, quality switch reaching fx), aircraft.js / bomb.js (impact frac, nozzle positions, hooks to hide/replace legacy flame cones and streaks), scene.js (stage.setView for cameraFx, shake hook), post.js (exposure punch hook if section 16 asks for it). Leave legacy effects ON until each layer's replaces list takes them over (architecture.md section 14).
- tools/harness/capture.mjs: the timing fix and metadata from section 16 (effect age per frame, programs before/after, draw calls), --squadron working with the new Squadron, --eval kept.
Verify before you finish: node tools/test_accuracy.mjs and node tools/test_smoothness.mjs print PASS; harness captures (level, toss, --squadron 1, --quality LOW) run with NO page errors; renderer program count is the same before the strike and at the end of a capture; the old look is unchanged when every new layer is a stub. Write ${P}/docs/sc2/integration.md: everything you changed (file by file), the exact names for __fxOnly/__fxOff, the ctx object each layer receives, deviations from architecture.md, and gotchas for builders. Return a 300-word summary.`, { label: 'integration', phase: 'Integrate' })
log('integration done')

// ---------------------------------------------------------------- phase 1
phase('Build')
const builds = await parallel(ROLES.map(r => () =>
  agent(COMMON + `
Phase 0 is done. Integration's summary: ${String(integ).slice(0, 2500)}
Read docs/sc2/integration.md before you start.

YOUR ROLE: ${r.prompt}

Work loop: build -> capture -> compare against the GIF -> fix, at least 3 times and until your part matches SPEC.md's acceptance for it (or ~8 loops). Keep notes, measurements and Requests in ${P}/docs/sc2/${r.key.toLowerCase()}.md. Return: what you built, the path of your final SC2-vs-ours sheet, an honest likeness score 0–10 for your part with the reason, known gaps, and your Requests for other roles.`, { label: r.key.toLowerCase(), phase: 'Build' })
    .then(out => ({ role: r.key, out }))))
const built = builds.filter(Boolean)
log(`${built.length}/${ROLES.length} builders returned`)

// ---------------------------------------------------------------- check
phase('Check')
const check = await agent(COMMON + `
YOUR ROLE: INTEGRATION CHECKER, after the seven builders finished. You now own the INTEGRATION files.
Builders' reports: ${built.map(b => `\n--- ${b.role}: ${String(b.out).slice(0, 1800)}`).join('')}
1. Read every docs/sc2/<role>.md "Requests" section; do the ones that need INTEGRATION files; list the rest for the refine rounds.
2. Run node tools/test_accuracy.mjs and node tools/test_smoothness.mjs (must PASS); run captures for level/dive-level/dive-glide/toss, --squadron 1, --quality LOW, --cam side/close; fix every page error and integration bug you can within your files; report the rest by role.
3. Check budgets: draw calls (one strike <= 70, squadron <= 85), program count constant, no shader compile during play; run tools/harness/perf.mjs if SPRITES wrote it.
4. Make sure the legacy look is fully replaced where a new layer is good, and the game still works by hand-like use (start screen, click strike via game.callStrike, toggles, key G, Q quality).
Write ${P}/docs/sc2/check_round0.md and return a 300-word summary with remaining problems by role.`, { label: 'check', phase: 'Check' })

// ---------------------------------------------------------------- refine rounds
const JUDGE_SCHEMA = {
  type: 'object',
  properties: {
    score: { type: 'number', description: 'likeness to the SC2 GIF for your lens, 0-10' },
    scary: { type: 'number', description: 'how frightening and precise it feels, 0-10' },
    verdict: { type: 'string' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          role: { type: 'string', enum: ['INTEGRATION', 'TEXTURES', 'SPRITES', 'COLUMN', 'CORE', 'GROUND', 'AIRCRAFT', 'AUDIO'] },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
          issue: { type: 'string' },
          evidence: { type: 'string', description: 'sheet path + ms, or measurement' },
          fix: { type: 'string', description: 'concrete change with numbers' },
        },
        required: ['role', 'severity', 'issue', 'evidence', 'fix'],
      },
    },
  },
  required: ['score', 'scary', 'verdict', 'findings'],
}

const LENSES = [
  { key: 'column', text: 'THE FIRE COLUMN (headline): shape (gourd/snowman, vertical), true height and width vs the fighter, instant appearance, white duration and bloom, orange skin, cauliflower billow texture and dark creases, cooling colours over time (sample pixels and compare numbers), dying bottom-up, dark smoke afterwards. Compare against strike 1 (f16) and strike 4 (f67) and the side view.' },
  { key: 'impact', text: 'THE IMPACT EXTRAS: ground light (radius, colour, duration), light shafts, base ring / starburst spokes, sparks, rock debris with dotted trails, embers, scorch decal (must stay secondary: penalise a big black splat), terrain look vs the GIF ground.' },
  { key: 'aircraft', text: 'THE AIRCRAFT AND SQUADRON: pearl exhaust, warp in/out flashes, bomb and drop, squadron timing and aim layout vs the GIF (5 impacts at f16, f36, f54, f67, f95), each reticle and each bomb dead on its point, default camera vs the GIF view.' },
  { key: 'scary', text: 'THE WHOLE as a player would feel it: is it frightening, violent and surgically precise like Horner\'s air force, or toy-like? Also regressions: page errors, broken toggles, LOW quality look, other techniques (toss, dive-glide) and odd angles, perf numbers in the capture metadata (draw calls, programs). Read js/core/audio.js and judge the sound design on paper.' },
]

const history = []
let round = 0
let lastScores = null
while (round < MAX_ROUNDS) {
  round++
  phase('Capture')
  const dir = `${S}/build/round${round}`
  const cap = await agent(COMMON + `
YOUR ROLE: CAPTURER for refine round ${round}. Do not edit any project file.
Create ${dir}. Run these captures (one --prefix each) and build SC2-vs-ours sheets with compare.ps1:
- lvl: --technique level --cam sc2 --times -280,-120,0,40,80,120,200,280,360,480,640,800,1000,1200,1400,1600,2000,2500,3000 ; sheets vs -RefImpact 16 (times -280..1600) and vs -RefImpact 67 (times 0..1000).
- sq: --squadron 1 --cam sc2 --times -1500,-1000,-600,-280,0,200,400,800,1200,1600,2000,2400,2800,3200 ; sheet vs -RefImpact 16.
- side: --cam side --times 0,80,200,480,800,1200,1600 ; close: --cam close --times 0,80,200,480,800,1600 ; low: --quality LOW --times 0,200,800 ; toss: --technique toss --times -400,0,200,800 ; glide: --technique dive-glide --angle 45 --times 0,200,800. For these build plain contact sheets (System.Drawing montage, labelled).
Record every command's exit code and PAGE ERRORS, and the metadata (draw calls, programs). Write ${dir}/INDEX.md listing every sheet with what it shows, the errors and the metadata. Return the INDEX.md content.`, { label: `capture-r${round}`, phase: 'Capture' })

  phase('Judge')
  const verdicts = (await parallel(LENSES.map(l => () =>
    agent(COMMON + `
YOUR ROLE: JUDGE (${l.key}) for refine round ${round}. Do not edit any project file. Be strict and specific; the owner wants 85-90% likeness to the GIF and a frightening, precise strike.
Captures and sheets for this round are listed in ${dir}/INDEX.md:
${String(cap).slice(0, 4000)}
Your lens: ${l.text}
Look at the sheets with the Read tool, crop/zoom with System.Drawing when needed, sample pixels to compare colours with the GIF numbers in the docs. ${lastScores ? 'Previous round scores: ' + JSON.stringify(lastScores) + '.' : ''}
Give a likeness score 0-10 for your lens, a scary/precise score 0-10, and findings: each assigned to the ONE role that owns the fix, with evidence (sheet + ms) and a concrete fix with numbers. At most 12 findings, most important first.`, { label: `judge-${l.key}-r${round}`, phase: 'Judge', schema: JUDGE_SCHEMA })
      .then(v => v && ({ lens: l.key, ...v }))))).filter(Boolean)

  const scores = Object.fromEntries(verdicts.map(v => [v.lens, { score: v.score, scary: v.scary }]))
  lastScores = scores
  const all = verdicts.flatMap(v => v.findings.map(f => ({ ...f, lens: v.lens })))
  const high = all.filter(f => f.severity === 'high')
  const minScore = verdicts.length ? Math.min(...verdicts.map(v => v.score)) : 0
  log(`round ${round}: scores ${JSON.stringify(scores)}, ${all.length} findings (${high.length} high)`)
  history.push({ round, scores, findings: all.length, high: high.length, index: `${dir}/INDEX.md` })
  if (verdicts.length === LENSES.length && minScore >= PASS_SCORE && high.length === 0) { log('pass bar reached'); break }

  phase('Fix')
  const byRole = {}
  for (const f of all) (byRole[f.role] = byRole[f.role] || []).push(f)
  const roles = Object.keys(byRole)
  await parallel(roles.map(role => () =>
    agent(COMMON + `
YOUR ROLE: ${role} fixer, refine round ${round}. Edit only ${role}'s files (see ROLE OWNERSHIP). Read docs/sc2/${role.toLowerCase()}.md (your role's notes) and docs/sc2/integration.md first.
The judges found these problems in your files (most severe first):
${JSON.stringify(byRole[role].sort((a, b) => ['high', 'medium', 'low'].indexOf(a.severity) - ['high', 'medium', 'low'].indexOf(b.severity)), null, 1).slice(0, 9000)}
The round's sheets: ${dir}/INDEX.md. Fix them, verifying each with captures and compare.ps1 against the GIF; keep everything else of yours working. Append what you changed and the before/after evidence to docs/sc2/${role.toLowerCase()}.md. Return a short list: fixed / partly fixed / not fixed (why).`, { label: `fix-${role.toLowerCase()}-r${round}`, phase: 'Fix' })))
}

// ---------------------------------------------------------------- final
phase('Final')
const final = await agent(COMMON + `
YOUR ROLE: FINALISER (you own the INTEGRATION files). Refine history: ${JSON.stringify(history)}
1. node tools/test_accuracy.mjs and node tools/test_smoothness.mjs must PASS; harness captures with no page errors; perf within budget (tools/harness/perf.mjs if it exists).
2. Produce the final evidence under ${S}/build/final/: SC2-vs-ours sheets for strike 1 (-RefImpact 16) and strike 4 (-RefImpact 67), a squadron sheet, side and close views.
3. Update README.md (Graphics, Precision Strike effect, Squadron, harness, layout) and CHANGES.md (a new top entry dated 2026-11-15: what changed and why, measured numbers, known gaps), in the existing plain style. Bump the ?v= cache-busters in index.html for changed files.
4. Write ${P}/docs/sc2/RESULT.md: final scores per lens with evidence paths, what matches the GIF, what does not, and what the owner should look at.
Return RESULT.md's content.`, { label: 'final', phase: 'Final' })

return { history, final }
