# Handoff: SC2 Precision Strike VFX job (history)

**2026-12-26: this file is history. Do not resume any workflow named here** (`wf_d2d3f928-b7b`, `wf_0e0e9146-a94`,
`wf_91add8fc-b0c`): the game was rewritten after them (one fighter per click, the old bombing profiles back as
options, the campus map, the nuke, the lakes), and their agents would write old code over the current one. The
current state is in `README.md` (what the game is and how it works) and `CHANGES.md` (newest entry first).

## Goal (owner's words, Vietnamese, paraphrased)
- Make the strike look like StarCraft II's Han & Horner Precision Strike in `F:/HH_PrecisionStrike.gif`, or a 85–90 % clone.
- The explosion must be scary and must convey the terrifying precision of Admiral Matt Horner's air force.
- Owner correction: the explosion is mainly a TALL, BRIGHT, WHITE-AND-ORANGE FIRE COLUMN; black soot is minor.
- Use many agents (multi-agent workflows). If the session runs out, resume automatically at 2 AM.

## DIRECTION CHANGE 2026-11-30 (owner, overrides older rules below and in SPEC.md)
- The project is a GAME that simulates SC2's Precision Strike ability, not a realistic bombing-technique sim.
- Rework it as the ability: click calls the strike, reticles, the 5-fighter squadron warps in, bombs on the
  GIF cadence, fire columns. Remove the Level / Dive-Level / Dive-Glide / Toss profiles, the release angle θ,
  and the Napalm and Flight-paths toggles from the game.
- The rule "physics, flight paths, release solver and damage must not change" is LIFTED. Bombs only need to
  fall nicely, land on their reticles and keep the GIF's timing. The old node tests are replaced by tests of
  the ability (cadence, bomb on reticle, smooth paths).
- Add SC2-style targets: an enemy army with health bars that dies when hit (original unit designs, generic
  sci-fi RTS style, no SC2 unit names). Not wanted: ability button with cooldown, SC2-like audio rework.
- 2026-12-01: the owner keeps every default of ABILITY_SPEC section 11 (Q1-Q12): 1.5 s click to first bomb,
  cap of 6 strikes in flight, health bars always shown (H cycles), no camera shake, refill on, ash in the fire.
- 2026-12-01 morning: build run reached the landing loop (land-0: 7 defects, land-1: 3 left, all needing a
  decision). Orchestrator decisions OD1-OD3 written into ABILITY_SPEC section 13 (dead-smoke hue bound 20 instead of 8,
  SPEC 3.1 column-top bars replaced by 10.10 C1 + ≤ 1.25 × GIF, perf p95 gate = median of three runs).
- Plan: workflow A (survey + design → `docs/sc2/rework/ABILITY_SPEC.md`), then workflow B (build, check,
  judged rounds, final). Refine run `wf_0e0e9146-a94` is superseded: do not resume it.

## Safety
- Backup of the whole project before any change: `backup_before_sc2_vfx_2026-11-14.zip` (project root).
- Backup before the ability rework: `backup_before_ability_rework_2026-11-30.zip` (project root; everything
  except `tools/harness/shots/`, which holds 1.4 GB of old captures).
- (Superseded 2026-11-30, see above.) Physics, flight paths, release solver and damage must not change;
  `node tools/test_accuracy.mjs` and `node tools/test_smoothness.mjs` must pass.

## Harness (in `tools/harness/`)
- `capture.mjs`: headless Chrome/Edge over CDP, virtual 60 Hz clock, frames at ms relative to the first impact.
  `node tools/harness/capture.mjs --out <dir> --prefix <p> --times -280,0,80 --cam sc2|close|side|top --technique level`
- `compare.ps1`: SC2 frame next to ours at the same ms (`-RefDir tools/harness/ref -RefImpact 16 -Times "0,80"`).
- `gif-frames.ps1`: GIF to `tools/harness/ref/f000.png…f109.png` (40 ms each). `recv.mjs`: frame receiver.

## Docs (`docs/sc2/`)
- `gif_impact_column.md`, `gif_aftermath_column.md`: column-first GIF analysis (prefer these).
- `gif_impact.md`, `gif_aftermath.md`: first versions (also found the vertical column).
- `gif_aircraft.md`: aircraft, squadron, camera (being rewritten after a network failure).
- `m3_layers.md`: SC2 m3 effect data in game units. `architecture.md`: module layout and file ownership
  (written before the column correction: where it says the fireball is elongated along the flight line, that is wrong).
- `SPEC.md`: the build spec (authoritative). Section 5 = open owner questions; 5.1 = interim answers used for the build.

## Workflows
| Step | Run ID / script | State |
|---|---|---|
| 1. Analyse + spec | `wf_823701ca-ebd`, script `C:/Users/nam-usth/.claude/projects/F--Code-Applications-Precision-strike-fable/dd135e72-932c-40b0-9ad8-e77e4c400446/workflows/scripts/sc2-strike-spec-wf_823701ca-ebd.js` | resumed 2026-11-15 00:0x after 2 agents died on ECONNRESET. All 5 analyses done (gif_aircraft.md 00:27, architecture.md and m3_layers.md rewritten 00:24–00:25). The spec writer hit the 5-hour usage limit at 00:38, was retried by the runtime at 01:40 and was still working at 02:03 (checked by the 2 AM resume): left running |
| 1 (cont.) | same run | COMPLETED 02:08: `SPEC.md` written, column-first (76 u gourd column, white >= 240 ms, camera pitch 56°/FOV 27°/340 u). 8 owner questions answered provisionally in SPEC 5.1 |
| 2. Build (integration, 7 builders, check, up to 3 judged refine rounds, final) | run `wf_91add8fc-b0c`, script `docs/sc2/workflows/build.js` | ENDED with failures: integration, sprites, aircraft, audio built; column/core/ground/textures builders, check and round 1 died on ENOTFOUND; round 2 judged (stale, before the column existed) and its fixers built and published column/core/ground/textures; round 3 and final hit the usage limit. Do not resume it |
| 3. Refine rounds 3–5 + final, on the live tree | run `wf_0e0e9146-a94`, script `docs/sc2/workflows/refine.js` | launched 2026-11-16. Round 3 judged: column 6, impact 5, aircraft 6.5, scary-lens 6 (scary 5–6.5). Round-3 fixers were cut off when the session ended (16th, ~13:51; ground.js and aircraftFx.js wips unpublished). Resumed 2026-11-20 14:35 (same run id); live tree loads clean and both tests PASS before the resume |

| 4. Rework design (survey, 2 army proposals, ABILITY_SPEC.md, 2 critics, revise) | run `wf_30b47da1-b1c`, script `C:/Users/nam-usth/.claude/projects/F--Code-Applications-Precision-strike-fable/dd135e72-932c-40b0-9ad8-e77e4c400446/workflows/scripts/sc2-ability-design-wf_30b47da1-b1c.js` | COMPLETED 2026-11-30 22:52: `docs/sc2/rework/ABILITY_SPEC.md` revision 2 (scripted 400 ms bomb fall, ballistics retired; 26-unit original army; roles INTEGRATION/ABILITY/ARMY/AIRCRAFT/EXPLOSION; open owner questions in its section 11, built with their defaults). Copy of the script: `docs/sc2/workflows/ability_design.js` |
| 5. Rework build (harness, phase 1, switch-over, landing loop, up to 3 judged rounds, final) | run `wf_d2d3f928-b7b`, script `C:/Users/nam-usth/.claude/projects/F--Code-Applications-Precision-strike-fable/dd135e72-932c-40b0-9ad8-e77e4c400446/workflows/scripts/sc2-ability-build-wf_d2d3f928-b7b.js` (copy: `docs/sc2/workflows/ability_build.js`) | launched 2026-11-30 ~23:00. The game is broken on purpose during phase 2 until the landing step; notes per role in `docs/sc2/rework/notes_<role>.md`; result in `docs/sc2/rework/RESULT.md` |

Resume a failed workflow: `Workflow({scriptPath, resumeFromRunId})` (completed agents replay from cache;
the journal is in `C:/Users/nam-usth/.claude/projects/F--Code-Applications-Precision-strike-fable/dd135e72-932c-40b0-9ad8-e77e4c400446/subagents/workflows/<runId>/journal.jsonl`).

## Next steps (current, 2026-11-30)
1. Wait for build run `wf_d2d3f928-b7b`; if it stops (network, usage limit, session end), resume it with
   `Workflow({scriptPath: "C:/Users/nam-usth/.claude/projects/F--Code-Applications-Precision-strike-fable/dd135e72-932c-40b0-9ad8-e77e4c400446/workflows/scripts/sc2-ability-build-wf_d2d3f928-b7b.js", resumeFromRunId: "wf_d2d3f928-b7b"})`.
   If it stops in phase 2, the game does not load until the landing step finishes: resume rather than restore.
2. Then read `docs/sc2/rework/RESULT.md`, look at the final sheets, run `node tools/test_ability.mjs` and
   `node tools/test_army.mjs`, and report to the owner in Vietnamese with the ABILITY_SPEC section 11 questions.

## Older next steps (superseded)
1. Wait for run `wf_0e0e9146-a94`; if it stops, resume it with `Workflow({scriptPath: "F:/Code/Applications/Precision_strike_fable/docs/sc2/workflows/refine.js", resumeFromRunId: "wf_0e0e9146-a94"})`. Note: .ps1 files must run with `-ExecutionPolicy Bypass`.
2. Role notes appear as `docs/sc2/<role>.md`; round sheets under the scratchpad `build/round<k>/INDEX.md`; final report `docs/sc2/RESULT.md`.
3. Ask the owner the SPEC 5 questions (interim answers in 5.1).
4. After step 2: review the comparison sheets, run the tests, update README.md and CHANGES.md, report to the owner.
