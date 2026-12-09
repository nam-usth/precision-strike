export const meta = {
  name: 'sc2-ability-design',
  description: 'Survey the game and write the spec that turns it into the SC2 Precision Strike ability with an enemy army',
  phases: [
    { title: 'Survey', detail: '4 readers: gameplay+tests, targets, VFX+wips, SC2 ability reference' },
    { title: 'Army', detail: '2 independent enemy-army proposals' },
    { title: 'Spec', detail: 'write docs/sc2/rework/ABILITY_SPEC.md' },
    { title: 'Review', detail: '2 critics with different lenses, then revise' },
  ],
}

const P = 'F:/Code/Applications/Precision_strike_fable'
const S = 'C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad'
const OUT = P + '/docs/sc2/rework'
const JOURNAL = 'C:/Users/nam-usth/.claude/projects/F--Code-Applications-Precision-strike-fable/dd135e72-932c-40b0-9ad8-e77e4c400446/subagents/workflows/wf_0e0e9146-a94/journal.jsonl'

const COMMON = `
PROJECT: ${P} — a Three.js r128 game (global THREE from CDN, ES modules, no build step, fixed 60 Hz tick).
It was built as a realistic precision-bombing simulator "in the style of StarCraft II's Precision Strike":
four attack profiles (Level, Dive-Level, Dive-Glide, Toss), a release angle θ, a ballistic bomb with drag whose
release point is solved so it lands on the clicked point, Napalm and Flight-paths toggles, a "Squadron x5"
toggle (default on) that calls five fighters on SC2's aim pattern and cadence, buildings and infantry as targets.
From 2026-11-14 to 11-28 multi-agent workflows rebuilt the explosion (js/vfx/) to match the reference GIF
F:/HH_PrecisionStrike.gif (frames in ${P}/tools/harness/ref/f000.png..f109.png, 40 ms each).

OWNER DIRECTION, 2026-11-30 (authoritative; it overrides docs/sc2/SPEC.md where they conflict):
- Owner's words (Vietnamese): "đây là chúng ta đang làm game mô phỏng precision strike ability trong StarCraft 2 mà"
  = "we are making a game that simulates the Precision Strike ability in StarCraft 2".
- Chosen: REWORK IT AS THE SC2 ABILITY. Clicking calls the Precision Strike as in SC2: reticles, the 5-fighter
  squadron warps in, bombs fall on the GIF's cadence, fire columns. REMOVE from the game the four attack profiles,
  the release angle θ, the Napalm and Flight-paths toggles. The old rule "physics, flight paths, the release solver
  and damage stay exactly as they are" is LIFTED: bombs only need to fall nicely, land on their reticles and keep the
  GIF's timing. tools/test_accuracy.mjs and test_smoothness.mjs are no longer gates; new tests of the ability replace them.
- Chosen: SC2-STYLE TARGETS. Replace the current soldiers and buildings with an enemy army that has health bars
  and dies when hit.
- Not chosen: an ability button with cooldown; SC2-like audio rework.
- Earlier owner feedback that still holds: the explosion is mainly a TALL, BRIGHT, WHITE-AND-ORANGE FIRE COLUMN,
  little black soot; it must feel SCARY and convey the terrifying PRECISION of the air force (several fighters in
  turn, each bomb dead on its own point).

ORIGINALITY RULE: enemy units must be ORIGINAL designs in a generic sci-fi RTS style. No copies or look-alikes of
StarCraft units, and no StarCraft unit or character names in the game or its user-facing text. Do not extract or add
any more game assets; the files already in assets/ stay as they are.

ENGINEERING RULES: determinism (the harness seeds Math.random and steps a virtual clock; drawing must not use
Math.random or wall time); no GPU resource creation after init in js/vfx layers; HIGH/LOW quality; keep draw calls low
(the strike currently costs about 44 draw calls in the SC2 view); ?v= cache-busters on changed modules; English
for code, comments and docs.

HARNESS: node tools/harness/capture.mjs --out <dir> --prefix <p> --times -1500,0,200,800 [--cam sc2|close|side|top]
[--anchor 1..5] [--squadron 1] ... captures PNG frames headlessly at ms relative to the first impact (options are
documented at the top of the file). Comparison sheets: powershell -NoProfile -ExecutionPolicy Bypass -File
tools/harness/compare.ps1 -RefDir tools/harness/ref -RefImpact 16 -OursDir <dir> -Prefix <p> -Times "0,200" -Out <png>.
Put any images you make under ${S}/rework/. Windows: Bash and PowerShell are both available.

THIS WORKFLOW IS DESIGN ONLY: do not edit any project file. The only file you may write is the one your task names
(under ${OUT}/). Read the code yourself; cite files and line numbers.`

const SURVEY_SCHEMA = { type: 'object', properties: {
  file: { type: 'string' }, summary: { type: 'string' }, keyFacts: { type: 'array', items: { type: 'string' } } },
  required: ['file', 'summary', 'keyFacts'] }
const CRITIC_SCHEMA = { type: 'object', properties: {
  verdict: { type: 'string' },
  findings: { type: 'array', items: { type: 'object', properties: {
    severity: { type: 'string', enum: ['blocker', 'major', 'minor'] }, section: { type: 'string' },
    issue: { type: 'string' }, fix: { type: 'string' } }, required: ['severity', 'issue', 'fix'] } } },
  required: ['verdict', 'findings'] }
const SPEC_SCHEMA = { type: 'object', properties: {
  file: { type: 'string' }, summary: { type: 'string' },
  roles: { type: 'array', items: { type: 'string' } }, openQuestions: { type: 'array', items: { type: 'string' } } },
  required: ['file', 'summary', 'roles', 'openQuestions'] }

const SURVEYS = [
  { key: 'gameplay', prompt: `TASK: map how a strike is called and run end to end, and what the rework removes or changes.
Read js/main.js, js/core/game.js, js/core/hud.js, index.html, css/styles.css, js/entities/squadron.js (and diff it with
squadron.wip.js), aircraft.js, bomb.js, flightPaths.js, js/physics/ballistics.js, js/entities/effects.js (Reticle).
Give: the call graph of one squadron strike (input -> schedule -> aircraft -> release -> bomb -> impact -> damage -> fx
events); every place that uses technique, release angle, napalm, flight paths, the squadron toggle or the release solver;
what can be deleted, what the ability still needs (e.g. the level profile geometry, the SC2 heading, the warp window),
and the risks. Then the tools: tools/test_accuracy.mjs, test_smoothness.mjs, tools/harness/capture.mjs (its options:
technique, angle, squadron, napalm, garrison, anchor, cam ...), measure.mjs, perf.mjs, tools/bench_*.js, compare.ps1:
what breaks when the profiles go, and which new node tests the ability needs (cadence, bomb on reticle, smooth paths).
Write ${OUT}/survey_gameplay.md.` },
  { key: 'targets', prompt: `TASK: map the current target system and what replacing it with an enemy army touches.
Read js/entities/target.js, the damage / kill / score / garrison / health-bar / combat-text code in js/core/game.js,
js/entities/effects.js, the buildings and boulders in js/core/ground.js, js/core/hud.js stats, and every js/vfx file
that reads units or targets (grep for infantry, targets, units, garrison, scorch, healthBars). Give: data structures,
instancing and draw calls, layout (random + garrison on the 5 squadron aim points), damage model (blast radius,
falloff), death and survivor reactions, what the VFX layers expect from units (units vanish inside the fresh fire ball,
no unit on the camera side of an aim point, ...), how the harness controls targets (--garrison, anchors), and a list of
every touch point a new enemy-army module must keep or replace. Capture a few frames of the current game in the SC2
view to see how the units read at that camera (e.g. --times -1500,400,2000 --squadron 1). Write ${OUT}/survey_targets.md.` },
  { key: 'vfx', prompt: `TASK: map the explosion code's coupling to the parts the rework changes, and the unfinished VFX work.
Read js/vfx/strikeFx.js (the event payloads), timeline.js, billows.js, impactCore.js, groundFx.js, aircraftFx.js,
cameraFx.js, sprites.js, textures.js, common.js and js/core/vfx.js. Give: which fields of the strike events each layer
reads, and what depends on technique, release solver, bomb velocity, aircraft path, napalm or the single-strike mode.
Then the state of every *.wip.js, *.dev.js and *.dbg.js file in js/ against its live file: identical or not, which is
newer, and in 2-4 lines what differs (the harness reports STALE LIVE for js/entities/squadron.js, js/vfx/aircraftFx.js,
js/vfx/billows.js, js/vfx/timeline.js: say whether each wip looks like an improvement that should be published, using
the role notes docs/sc2/<role>.md and any capture you make with tools/harness/capture.mjs --swap live=wip).
Then read the last refine run's journal ${JOURNAL} (JSON lines; judge results are the objects with score / scary /
findings) and list the round-5 judge findings (lenses column, impact, aircraft, scary) that were never fixed, by role,
with severity, plus the round-3..5 scores. Write ${OUT}/survey_vfx.md.` },
  { key: 'sc2ref', prompt: `TASK: define the Precision Strike ability exactly as the reference shows it, so the game can play like it.
Read docs/sc2/gif_aircraft.md, gif_impact_column.md, gif_aftermath_column.md, and docs/sc2/SPEC.md sections 1.8, 1.9,
3.9, 4, 5 and 5.1. Look at the reference frames ${P}/tools/harness/ref/f000.png..f109.png yourself (40 ms each, first
impact in f016, fourth anchor in f067). Give a timeline from the first frame to the last: when each reticle appears,
when each fighter warps in and out, headings, flight height, when each bomb is visible and where, each impact's ms and
position (SPEC: 0/800/1520/2040/3160 ms, zig-zag 40-50 u apart), what the camera does, what the units on screen do.
Add what the game's own data says about the co-op ability (damage, radius, delay from cast to first impact, cooldown,
targeting); you may use WebSearch (load it with ToolSearch) to confirm, cite each source and mark anything unconfirmed.
Send no personal data. Output an "ability definition": what the player does, what happens on screen in order, timings
in ms, sizes in game units (1 SC2 unit = 10 game units), and which parts come from the GIF and which from game data.
Write ${OUT}/survey_sc2ref.md.` },
]

const ARMY = [
  { key: 'readability', angle: `READABILITY FIRST: units that read clearly from the SC2 camera (pitch 56 deg, FOV 27 deg, 340 u)
against the desert ground and inside or next to a 36 u wide, 76 u tall white/orange fire column; clear silhouettes and
sizes; health bars that stay readable; deaths that read at a glance.` },
  { key: 'drama', angle: `DRAMA FIRST: an army that makes the 5-bomb zig-zag feel scary and precise: a dense advancing
wave, mixed sizes (a swarm of light units plus a few heavies that survive one bomb but not two), reactions to near
misses, deaths and wrecks that show exactly where each bomb hit.` },
]

phase('Survey')
const surveys = await parallel(SURVEYS.map(s => () =>
  agent(COMMON + '\n\n' + s.prompt + '\nReturn: the file path, a summary (<= 15 lines) and the key facts a spec writer needs.',
    { label: 'survey:' + s.key, phase: 'Survey', schema: SURVEY_SCHEMA })))
const okSurveys = SURVEYS.map((s, i) => ({ key: s.key, r: surveys[i] })).filter(x => x.r)
if (okSurveys.length < SURVEYS.length) log('Missing surveys: ' + SURVEYS.filter((s, i) => !surveys[i]).map(s => s.key).join(', '))
const surveyList = okSurveys.map(x => `- ${x.r.file} (${x.key}): ${x.r.summary}`).join('\n')

phase('Army')
const armies = await parallel(ARMY.map(a => () =>
  agent(COMMON + `\n\nSURVEYS DONE (read the ones you need):\n${surveyList}\n
TASK: propose the enemy army that replaces the current soldiers and buildings. Angle: ${a.angle}
Cover: 3-4 unit types, each with a procedural Three.js r128 geometry recipe (instanced; give the draw-call count for the
whole army), size in game units, colours, HP; the damage model per bomb (blast radius and falloff, so that light units
die in one hit and heavies need two); behaviour (formation, advance, wave spawning and respawn so the player always has
targets, reaction to near misses), health bars (style, when shown: SC2's default shows them on damaged units), death and
wreck visuals and how long they stay, score; the interface the VFX layers need (units vanish inside the fresh fire ball,
scorched survivors, no unit on the camera side of an aim point in the SC2 view); determinism (seeded layout, a
deterministic layout for the harness anchors, a harness switch for 'no army'); perf on LOW; and an originality check
(say why no unit resembles a specific StarCraft unit). Write ${OUT}/army_${a.key}.md and return its path and summary.`,
    { label: 'army:' + a.key, phase: 'Army', schema: SURVEY_SCHEMA })))
const armyList = ARMY.map((a, i) => armies[i] ? `- ${armies[i].file} (${a.key}): ${armies[i].summary}` : `- (${a.key} failed)`).join('\n')

phase('Spec')
const SPEC_TASK = `TASK: write ${OUT}/ABILITY_SPEC.md, the authoritative build spec for workflow B (a team of builder agents
with non-overlapping files, then judged fix rounds against the GIF). Inputs:
${surveyList}
${armyList}
Also read docs/sc2/SPEC.md (VFX spec; still authoritative for the look of the explosion except where this spec changes it)
and docs/sc2/HANDOFF.md.
Sections:
0. Owner direction (quote it) and what it overrides in SPEC.md.
1. The ability, step by step from the click to the last smoke, with timings in ms and sizes in game units.
2. What is removed (UI, code, files, docs, harness options) and what stays; nothing of the bombing-technique sim may stay
   visible in the game. Old code may move to a clearly marked legacy place only if something still needs it.
3. The flight and bomb model: what replaces the physics lock. Decide whether to keep js/physics/ballistics.js for one
   profile or script the fall, and justify it (exact tick, bomb dead on its reticle, looks like the GIF).
4. The enemy army: pick one proposal or merge the two, with full numbers.
5. Damage, kills, score and the HUD (stats that make sense for the ability; no technique panel).
6. Camera and controls.
7. VFX carry-over: the unfixed round-5 findings, a decision for each stale wip, and what must change because profiles
   and napalm go.
8. Tests and harness: new node tests (replace test_accuracy / test_smoothness), capture.mjs and perf.mjs changes, and
   which sheets the judges compare.
9. Roles for workflow B: name, owned files (no overlaps; every file that changes has exactly one owner), work items in
   order, and acceptance checks each role runs before it finishes. Include an INTEGRATION role that owns game.js, main.js,
   index.html, css, hud.js and the harness, and say which interfaces other roles code against.
10. Acceptance checklist: measurable items (timing, bomb on reticle, units die, frame budget, draw calls on HIGH and LOW,
    no page errors, determinism) plus the "scary and precise" checklist and the column-first look.
11. Open questions for the owner, each with the default used if nobody answers.
Be concrete: file names, function names, numbers. Return the file path, a summary, the role names and the open questions.`
let spec = await agent(COMMON + '\n\n' + SPEC_TASK, { label: 'spec-writer', phase: 'Spec', schema: SPEC_SCHEMA })

phase('Review')
const LENSES = [
  { key: 'feasibility', text: `FEASIBILITY AND CONSISTENCY: check the spec against the code (read it): wrong file or function
names, interfaces that cannot work, ownership overlaps or files that change with no owner, missing steps that would leave
the game broken between roles, perf and draw-call budget, determinism and harness, tests that cannot be written as stated.` },
  { key: 'owner', text: `OWNER INTENT AND SC2 LIKENESS: does the result play and look like the SC2 ability in the GIF (look at
the frames in tools/harness/ref)? Is anything of the old bombing-technique sim still visible? Is the explosion column-first,
white/orange, scary and precise? Does the enemy army make the strike satisfying, read well at the SC2 camera and obey the
originality rule? Is anything the owner chose missing, or anything added that the owner did not ask for?` },
]
const critiques = await parallel(LENSES.map(l => () =>
  agent(COMMON + `\n\nTASK: review ${OUT}/ABILITY_SPEC.md with this lens: ${l.text}
Inputs you may read: ${OUT}/survey_*.md, ${OUT}/army_*.md, docs/sc2/SPEC.md, the code. Default to finding problems; each
finding names the spec section, the issue and a concrete fix. Verdict: one line.`,
    { label: 'critic:' + l.key, phase: 'Review', schema: CRITIC_SCHEMA })))
const findings = critiques.filter(Boolean).flatMap((c, i) => c.findings.map(f => ({ lens: LENSES[i].key, ...f })))
log(`${findings.length} review findings (${findings.filter(f => f.severity === 'blocker').length} blockers)`)

const revised = await agent(COMMON + `\n\nTASK: revise ${OUT}/ABILITY_SPEC.md (you wrote nothing yet in this session: read it first)
to resolve these review findings. Fix every blocker and major; take a minor if it is cheap. Where you reject a finding,
say why. Append a section "Review log" listing each finding and what you did.
FINDINGS (JSON):
${JSON.stringify(findings, null, 1)}
Return the file path, a summary of the changes, the final role names and the open questions for the owner.`,
  { label: 'spec-reviser', phase: 'Review', schema: SPEC_SCHEMA })

return { surveys: okSurveys.map(x => ({ key: x.key, file: x.r.file, summary: x.r.summary })),
  armies: armies.filter(Boolean).map(a => ({ file: a.file, summary: a.summary })),
  spec, critiques: critiques.filter(Boolean).map((c, i) => ({ lens: LENSES[i].key, verdict: c.verdict, n: c.findings.length })),
  revised }
