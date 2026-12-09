export const meta = {
  name: 'sc2-ability-build',
  description: 'Build the Precision Strike ability rework from ABILITY_SPEC.md: harness, parallel roles, switch-over, landing checks, judged rounds, final',
  phases: [
    { title: 'Harness', detail: 'INTEGRATION adds --preload, measure outputs, check_meta' },
    { title: 'Phase 1', detail: 'ABILITY, ARMY, AIRCRAFT, EXPLOSION work on today\'s game' },
    { title: 'Phase 2', detail: 'switch-over: all roles code against the interfaces' },
    { title: 'Land', detail: 'INTEGRATION lands, deletes old files, runs checks; owners fix defects' },
    { title: 'Capture', detail: 'sheets of ABILITY_SPEC 8.7 per round' },
    { title: 'Judge', detail: '4 judges with different lenses' },
    { title: 'Fix', detail: 'owners fix judged findings' },
    { title: 'Final', detail: 'tests, perf, README/CHANGES, RESULT.md' },
  ],
}

const P = 'F:/Code/Applications/Precision_strike_fable'
const S = 'C:/Users/nam-usth/AppData/Local/Temp/claude/7e45ae4d49d981cd/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad'
const SPEC = P + '/docs/sc2/rework/ABILITY_SPEC.md'
const NOTES = P + '/docs/sc2/rework'
const MAX_ROUNDS = 3
const MAX_LAND = 3
const PASS_SCORE = 8.5

const COMMON = `
CONTEXT (shared by every agent in this build)
- Project ${P}: a Three.js r128 browser game (global THREE from CDN, ES modules, no build step, no npm deps, fixed 60 Hz tick).
- OWNER DIRECTION 2026-11-30: the project is a GAME that simulates StarCraft II's Precision Strike ability. One click casts
  the ability: 5 reticles, the 5-fighter squadron warps in, bombs on the reference GIF's cadence land dead on their reticles,
  each impact is a TALL, BRIGHT, WHITE-AND-ORANGE FIRE COLUMN (little black soot). It must feel SCARY and show TERRIFYING
  PRECISION. The old realistic bombing-technique sim (Level / Dive-Level / Dive-Glide / Toss, release angle, napalm, flight
  paths, ballistic solver) is removed; an ORIGINAL enemy army with health bars replaces the soldiers and buildings.
- THE BUILD SPEC IS ${SPEC} (revision 2, authoritative; read section 0, section 9 for your role, the interfaces 9.3, and
  every section your work items cite). docs/sc2/SPEC.md stays authoritative for the LOOK of the explosion where
  ABILITY_SPEC 0.3 says so. Survey and proposal files in ${NOTES}/ explain the reasoning. Reference GIF frames:
  ${P}/tools/harness/ref/f000.png..f109.png (40 ms each; first impact f016).
- OWNERSHIP is ABILITY_SPEC 9.2 exactly: INTEGRATION, ABILITY, ARMY, AIRCRAFT, EXPLOSION. Edit, create or delete ONLY files
  your role owns. Anything you need elsewhere goes under "Requests" in ${NOTES}/notes_<role>.md (lower-case role name) —
  never fix a line in another role's file, someone may be saving it right now. Files with no owner (9.2) stay unchanged.
- RULES: ABILITY_SPEC I-12 determinism (no Math.random / Date.now / performance.now in the listed files; drawing is a
  closed form of render time); no GPU resource (material, texture, geometry, mesh, light) created after init and no shader
  compile during play; HIGH and LOW quality both work; import lines carry no query string (cache-busting is the import map,
  I-10); English for code, comments and notes; no StarCraft unit, character or commander names in code comments you
  touch or in user-facing text; enemy units are original designs.
- Keep your notes in ${NOTES}/notes_<role>.md: what you did, evidence (command + result), open problems, Requests.
- HARNESS: node ${P}/tools/harness/capture.mjs (options documented at its top; ABILITY_SPEC 8.3 lists the new ones) renders
  frames headless (Chrome over CDP, virtual 60 Hz clock, seeded Math.random), prints PAGE ERRORS and exits 1 on any.
  Sheets: powershell -NoProfile -ExecutionPolicy Bypass -File ${P}/tools/harness/compare.ps1 -RefDir ${P}/tools/harness/ref
  -RefImpact 16 -OursDir <dir> -Prefix <p> -Times "0,200" -Out <png>. Metrics: node tools/harness/measure.mjs. Always run
  .ps1 files with -ExecutionPolicy Bypass (process scope only; never change the machine policy). No Python; Node 24 and
  Windows PowerShell 5.1 (System.Drawing) are available. Look at every PNG you make with the Read tool, critically.
  Put captures under ${S}/ab/<role>/ (create it).`

const ROLE_ENUM = ['INTEGRATION', 'ABILITY', 'ARMY', 'AIRCRAFT', 'EXPLOSION']
const DONE_SCHEMA = { type: 'object', properties: {
  status: { type: 'string', enum: ['done', 'partial', 'blocked'] },
  summary: { type: 'string' },
  checks: { type: 'array', items: { type: 'string' }, description: 'each check run: command -> result' },
  requests: { type: 'array', items: { type: 'string' }, description: 'requests to other roles' } },
  required: ['status', 'summary', 'checks', 'requests'] }
const LAND_SCHEMA = { type: 'object', properties: {
  ok: { type: 'boolean', description: 'true only if every non-judged check of ABILITY_SPEC 10 passes' },
  summary: { type: 'string' },
  defects: { type: 'array', items: { type: 'object', properties: {
    role: { type: 'string', enum: ROLE_ENUM }, check: { type: 'string' }, issue: { type: 'string' },
    command: { type: 'string' } }, required: ['role', 'check', 'issue', 'command'] } } },
  required: ['ok', 'summary', 'defects'] }
const JUDGE_SCHEMA = { type: 'object', properties: {
  score: { type: 'number', description: 'likeness to the SC2 ability in the GIF for your lens, 0-10' },
  scary: { type: 'number', description: 'how frightening and precise it feels, 0-10' },
  verdict: { type: 'string' },
  findings: { type: 'array', items: { type: 'object', properties: {
    role: { type: 'string', enum: ROLE_ENUM }, severity: { type: 'string', enum: ['high', 'medium', 'low'] },
    issue: { type: 'string' }, evidence: { type: 'string' }, fix: { type: 'string' } },
    required: ['role', 'severity', 'issue', 'evidence', 'fix'] } } },
  required: ['score', 'scary', 'verdict', 'findings'] }

const run = (role, label, phaseName, task) => agent(COMMON + `\n\nYOUR ROLE: ${role}. ${task}\nReturn status, a summary, every check you ran (command -> result) and your requests to other roles.`,
  { label, phase: phaseName, schema: DONE_SCHEMA }).then(r => r && ({ role, label, ...r }))
const brief = rs => rs.filter(Boolean).map(r => `- ${r.label} [${r.status}]: ${r.summary}\n  requests: ${JSON.stringify(r.requests)}`).join('\n')

// ---------------------------------------------------------------- phase 0: harness
phase('Harness')
const h0 = await run('INTEGRATION', 'integration-harness', 'Harness', `PHASE 1, work item 1 of ABILITY_SPEC 9.4 INTEGRATION, the
harness part only (other roles are waiting for it): the additive --preload <module> option of capture.mjs (8.3), the
darkFrac, core and smoke outputs of measure.mjs (8.6), and the new tools/harness/check_meta.mjs (8.4). Leave every existing
option and output as it is. Do NOT edit any live game file. Run the item's checks (byte-identical capture before/after,
measure.mjs old numbers unchanged plus the new ones vs ${S}/rework/rev2/dark.mjs, check_meta fails on each rule with a
hand-made meta). Be quick and exact: this unblocks ARMY and EXPLOSION.`)
log('harness: ' + (h0 ? h0.status : 'FAILED'))

// ---------------------------------------------------------------- phase 1
phase('Phase 1')
const p1 = await parallel([
  () => run('ABILITY', 'ability-p1', 'Phase 1', `PHASE 1: work items 1-2 of ABILITY_SPEC 9.4 ABILITY: js/entities/strikePlan.js
(3.2-3.3, derived constants computed in code) and js/entities/ability.js (I-2, no THREE at module scope), and
tools/test_ability.mjs (8.1, driving the real StrikeAbility with a fake game). Do not touch aircraft.js, bomb.js,
effects.js or assets.js yet (today's game still imports them). Checks: strikePlan.js loads in node with no THREE;
test_ability passes and fails when a constant is perturbed or the spawn tick is shifted by one.`),
  () => run('ARMY', 'army-rules-p1', 'Phase 1', `PHASE 1: work items 1-2 of ABILITY_SPEC 9.4 ARMY: js/entities/armyRules.js
(4.2-4.7, the revised slots of 4.3) and tools/test_army.mjs (8.2). Its layout validator must reproduce
${S}/rework/rev2/layout.mjs: all rules pass, kills per bomb [3, 4, 6, 3, 4], H3 killed by S3 at 26.2 u. armyRules.js
imports AIM_OFFSETS from ./strikePlan.js, which ABILITY is writing right now: if it does not exist yet, write your code
against the names in 3.3 and run your test once it appears (check every few minutes while you work on the test).`)
    .then(async r1 => [r1, await run('ARMY', 'army-mesh-p1', 'Phase 1', `PHASE 1: work item 3 of ABILITY_SPEC 9.4 ARMY:
js/entities/army.js (meshes with the tank turret separate, palette, reactions, deaths with turret blow-off, ash remnants,
flank wrecks, health bars per army_readability.md 6.1-6.3 with modes always/damaged/off by zero-scaled instances, refill
4.6) and tools/harness/army_preload.js, verified on TODAY's page with
node tools/harness/capture.mjs --squadron 1 --preload tools/harness/army_preload.js --times -1500,0,400,1600,2400,3200
and close views. armyRules.js and test_army.mjs were just written (state: ${r1 ? r1.status + ' — ' + r1.summary : 'FAILED, write what you need'}).
Look at the frames: do the units read clearly from the SC2 camera, are the bars readable, are deaths visible, is the bomb's
landing spot bare? Iterate until they do. Draw-call target 11 HIGH / 6 LOW.`)]),
  () => run('AIRCRAFT', 'aircraft-p1', 'Phase 1', `PHASE 1: work item 1 of ABILITY_SPEC 9.4 AIRCRAFT: publish
js/vfx/aircraftFx.wip.js over js/vfx/aircraftFx.js unchanged, delete the wip; cameraFx.js SHAKE_U = 0; delete
cameraFx.wip.js. Check: today's capture.mjs --squadron 1 loads with no page errors and no STALE warning for these files.
Then prepare work item 2 (strip the Level remaps, WARP edgeMore 12, header comment) as a DRAFT in ${S}/ab/aircraft/
aircraftFx.next.js coded against interface I-4 — do not put it live: today's game still uses the old Aircraft.`),
  () => run('EXPLOSION', 'explosion-p1', 'Phase 1', `PHASE 1: work items 1-4 of ABILITY_SPEC 9.4 EXPLOSION: napalm removal
with the byte-identical proof (7.4) and the groundFx.js:7 rewording; the joint tuning pass on billows.wip.js +
timeline.wip.js + impactCore.dev.js + textures.dev.js (minus _setFire) with capture.mjs --swap to the targets of 7.3 —
the shape rows (top, baseW, top/baseW, orange at +0/+200) and the dark rows (darkFrac, core, smoke) FIRST, then the rest;
keep the newest-first put order; then publish into the live files and delete the wip/dev/dbg files you own and
timeline.js:106-108; then C10 dead smoke (hue only) and optionally I7, I8. Compare against the GIF with compare.ps1 at
strike 1 (-RefImpact 16) and strike 4 (-RefImpact 67). The column is the headline: tall, white-hot, orange billows, little
soot. measure.mjs now has darkFrac/core/smoke (INTEGRATION: ${h0 ? h0.status : 'unknown'}).`),
])
const p1flat = p1.flat().filter(Boolean)
log('phase 1: ' + p1flat.map(r => r.label + '=' + r.status).join(', '))

// ---------------------------------------------------------------- phase 2: switch-over
phase('Phase 2')
const P1BRIEF = brief(p1flat) + (h0 ? `\n- integration-harness [${h0.status}]: ${h0.summary}` : '')
const SWITCH = `PHASE 2 (switch-over). All five roles work at the same time, each coding against ABILITY_SPEC 9.3; the live game
will NOT load until every role has finished and INTEGRATION lands, so verify what you can in node or in isolation and do not
chase page errors from files you do not own. Phase 1 results:\n${P1BRIEF}\n`
const p2 = await parallel([
  () => run('INTEGRATION', 'integration-p2', 'Phase 2', SWITCH + `Your work items 2-5 of ABILITY_SPEC 9.4 INTEGRATION
(game.js, strikeFx.js and stubs, hud.js, index.html with the import map and start screen, styles.css, main.js, the
comment-only edits, the atlas/sprites tool options, the harness and bench per 8.3-8.6). Also draft README and CHANGES.`),
  () => run('ABILITY', 'ability-p2', 'Phase 2', SWITCH + `Your work items 3-7 of ABILITY_SPEC 9.4 ABILITY (ability.js to I-3,
aircraft.js I-4, bomb.js I-5, effects.js I-6 ReticlePool, assets.js I-7, delete effects.wip.js). Keep test_ability passing.`),
  () => run('ARMY', 'army-p2', 'Phase 2', SWITCH + `Your work item 4 of ABILITY_SPEC 9.4 ARMY: adjust army.js to I-8 as
INTEGRATION lands it; keep army_preload.js until the integrated game loads, then delete it. Keep test_army passing.`),
  () => run('AIRCRAFT', 'aircraft-p2', 'Phase 2', SWITCH + `Your work item 2 of ABILITY_SPEC 9.4 AIRCRAFT: put your draft
from ${S}/ab/aircraft/aircraftFx.next.js live (strip the Level remaps, WARP edgeMore 12, header comment), coded against I-4,
I-5 and I-9.`),
  () => run('EXPLOSION', 'explosion-p2', 'Phase 2', SWITCH + `Your work item 5 of ABILITY_SPEC 9.4 EXPLOSION: remove billows'
no-op setNapalm and impactCore's setNapalm(){}; any event field your layers read must be one of I-9's. Then, once the
integrated game loads (check every few minutes with a capture), re-run 7.3 on sheet M1 (--strike 1 --army 0 --solo 1).`),
])
log('phase 2: ' + p2.filter(Boolean).map(r => r.label + '=' + r.status).join(', '))

// ---------------------------------------------------------------- landing
phase('Land')
const P2BRIEF = brief(p2)
let land = await agent(COMMON + `\n\nYOUR ROLE: INTEGRATION, LANDING. Phase 2 results:\n${P2BRIEF}\n
Do ABILITY_SPEC 9.4 INTEGRATION items 6-7: make the integrated game load (fix your own files; for other roles' files file a
defect), delete the obsolete files of 9.2 once grep shows no importer, then run EVERY non-judged check of section 10
(10.1-10.8 and 10.10) on HIGH and LOW, plus the removal greps, and finish README and CHANGES (new top entry dated
2026-11-30). Report ok=true only if every check passes. Each defect names the owning role, the failing check, the issue
and the exact command to reproduce it.`, { label: 'land-0', phase: 'Land', schema: LAND_SCHEMA })
let landTry = 0
while (land && !land.ok && landTry < MAX_LAND) {
  landTry++
  const byRole = {}
  for (const d of land.defects) (byRole[d.role] = byRole[d.role] || []).push(d)
  log(`landing ${landTry}: ${land.defects.length} defects for ${Object.keys(byRole).join(', ')}`)
  await parallel(Object.keys(byRole).map(role => () => run(role, `landfix-${role.toLowerCase()}-${landTry}`, 'Land',
    `LANDING FIX ${landTry}. INTEGRATION's checks failed in your files:\n${JSON.stringify(byRole[role], null, 1)}\nFix them in your own files only, rerun each failing command until it passes, and keep your other checks passing.`)))
  land = await agent(COMMON + `\n\nYOUR ROLE: INTEGRATION, LANDING re-check ${landTry}. The owners just fixed these defects:
${JSON.stringify(land.defects, null, 1)}\nRe-run every non-judged check of ABILITY_SPEC section 10 (10.1-10.8, 10.10) on HIGH and
LOW and the removal greps; fix your own files; report the remaining defects per owner.`,
    { label: `land-${landTry}`, phase: 'Land', schema: LAND_SCHEMA })
}
log('landing: ' + (land ? (land.ok ? 'all checks pass' : `${land.defects.length} defects left`) : 'FAILED'))

// ---------------------------------------------------------------- judged rounds
const LENSES = [
  { key: 'ability', text: `THE ABILITY AND ITS PRECISION: the click-to-impact flow vs the GIF (reticles, fighters warping in
and out, release, the dark bomb reading on its ring centre just before the fire, cadence 0/800/1520/2040/3160 ms, the zig-zag
aim layout, at most two fighters at once, reticles fading), the default camera, the HUD and controls. Anything left of the old
bombing-technique sim (profiles, angle, paths, napalm, accuracy wording) is a high finding.` },
  { key: 'column', text: `THE FIRE COLUMN (headline): shape (gourd, vertical), height and width vs the fighter, instant
appearance, white duration and bloom, orange billows with dark creases, cooling colours over time (sample pixels, compare
with the GIF), dying bottom-up, dead smoke; the impact extras (ground light, shafts, starburst, sparks, rocks, embers,
scorch). Black must never be the headline (ABILITY_SPEC 10.10). Strike 1 vs f016 and strike 4 vs f067.` },
  { key: 'army', text: `THE ENEMY ARMY: readability from the SC2 camera (silhouettes, sizes, colours vs the ground), health
bars (style, colours, readable, behaviour after hits), deaths (engulfed units, flank deaths, the tank's turret, ash and
wrecks), the hunted tank H3, refill, originality (no unit may resemble a specific StarCraft unit), perf (draw calls in the
meta). Does the army make each bomb's precision visible and satisfying?` },
  { key: 'scary', text: `THE WHOLE as a player feels it: is it frightening, violent and surgically precise, or toy-like?
Play it as a player would: several casts in a row, overlapping strikes, the cap message, LOW quality, other camera angles
(C key overview, orbit), refills. Regressions: page errors, broken keys, perf (perf.mjs), determinism. Read js/core/audio.js
and judge the sound on paper.` },
]
const history = []
let lastScores = null
for (let round = 1; round <= MAX_ROUNDS; round++) {
  phase('Capture')
  const dir = `${S}/ab/round${round}`
  const cap = await agent(COMMON + `\n\nYOUR ROLE: CAPTURER for judged round ${round}. Do not edit any project file. Create ${dir}.
Produce every sheet ABILITY_SPEC 8.7 lists (SC2-vs-ours sheets with compare.ps1 where the GIF has a counterpart, labelled
contact sheets otherwise), plus: a LOW-quality sheet, an overview (C key) sheet, a two-casts-in-a-row sheet, and a refill
sheet up to +12 s. Run check_meta.mjs and measure.mjs on the captures and perf.mjs once. Record every command's exit code,
PAGE ERRORS and the meta (draw calls, programs, fighters, kills). Write ${dir}/INDEX.md listing every sheet with what it
shows and every number. Return the INDEX.md content.`, { label: `capture-r${round}`, phase: 'Capture' })

  phase('Judge')
  const verdicts = (await parallel(LENSES.map(l => () => agent(COMMON + `\n\nYOUR ROLE: JUDGE (${l.key}), round ${round}. Do not
edit any project file. Be strict and specific: the owner wants the SC2 ability at 85-90 % likeness, frightening and precise.
Sheets for this round (${dir}/INDEX.md):\n${String(cap).slice(0, 5000)}\nYour lens: ${l.text}
Look at the sheets with the Read tool, crop and zoom with System.Drawing when needed, run extra captures under ${dir}/judge-${l.key}/
if a question needs one. ${lastScores ? 'Previous round scores: ' + JSON.stringify(lastScores) + '.' : ''}
Give a likeness score 0-10 for your lens, a scary/precise score 0-10, and at most 12 findings, most important first, each
assigned to the ONE role that owns the fix (ABILITY_SPEC 9.2), with evidence (sheet + ms or number) and a concrete fix.`,
    { label: `judge-${l.key}-r${round}`, phase: 'Judge', schema: JUDGE_SCHEMA }).then(v => v && ({ lens: l.key, ...v }))))).filter(Boolean)

  const scores = Object.fromEntries(verdicts.map(v => [v.lens, { score: v.score, scary: v.scary }]))
  lastScores = scores
  const all = verdicts.flatMap(v => v.findings.map(f => ({ ...f, lens: v.lens })))
  const high = all.filter(f => f.severity === 'high')
  const minScore = verdicts.length ? Math.min(...verdicts.map(v => Math.min(v.score, v.scary))) : 0
  log(`round ${round}: ${JSON.stringify(scores)}; ${all.length} findings (${high.length} high)`)
  history.push({ round, scores, findings: all.length, high: high.length, index: `${dir}/INDEX.md` })
  if (verdicts.length === LENSES.length && minScore >= PASS_SCORE && high.length === 0) { log('pass bar reached'); break }

  phase('Fix')
  const byRole = {}
  for (const f of all) (byRole[f.role] = byRole[f.role] || []).push(f)
  const order = ['high', 'medium', 'low']
  const fixes = await parallel(Object.keys(byRole).map(role => () => run(role, `fix-${role.toLowerCase()}-r${round}`, 'Fix',
    `FIXER, judged round ${round}. Read ${NOTES}/notes_${role.toLowerCase()}.md first. The judges found these problems in your
files (most severe first):\n${JSON.stringify(byRole[role].sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity)), null, 1).slice(0, 9000)}
The round's sheets: ${dir}/INDEX.md. Fix them, verifying each with captures against the GIF; keep every check of
ABILITY_SPEC section 10 that touches your files passing (node tests, check_meta, draw calls, no page errors, determinism).`)))
  history[history.length - 1].fixes = fixes.filter(Boolean).map(f => `${f.label}: ${f.status}`)
}

// ---------------------------------------------------------------- final
phase('Final')
const final = await agent(COMMON + `\n\nYOUR ROLE: FINALISER (you own the INTEGRATION files). Judged history: ${JSON.stringify(history)}
Landing state: ${land ? JSON.stringify({ ok: land.ok, defects: land.defects.length }) : 'unknown'}
1. node tools/test_ability.mjs and node tools/test_army.mjs pass; every non-judged check of ABILITY_SPEC 10 passes on HIGH and
   LOW (fix your files; list anything in other roles' files you could not fix); no STALE / wip / dev files left in js/.
2. Final evidence under ${S}/ab/final/: the sheets of 8.7 (strike 1 vs f016, strike 4 vs f067, the full ability, the army).
3. README.md and CHANGES.md complete and accurate for the rework (top CHANGES entry dated 2026-11-30); import-map entries
   bumped for every module changed since the landing.
4. Write ${NOTES}/RESULT.md: what the player now sees, final scores per lens with evidence paths, the checks and their
   results, what matches the GIF and what does not, the open owner questions of ABILITY_SPEC 11 with the defaults used, and
   what the owner should try first.
Return RESULT.md's content.`, { label: 'final', phase: 'Final' })

return { harness: h0 && h0.status, phase1: p1flat.map(r => `${r.label}: ${r.status}`), phase2: p2.filter(Boolean).map(r => `${r.label}: ${r.status}`),
  land: land && { ok: land.ok, defects: land.defects.length, summary: land.summary }, history, final }
