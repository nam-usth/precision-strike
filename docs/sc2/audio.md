# Audio (AUDIO role): notes, measurements, requests

Owner: AUDIO. File: `js/core/audio.js` (only). Authority: `SPEC.md` 1.11 / 3.12 / checklist item 13.
Written 2026-11-15. The GIF is silent, so "likeness" here means: every part SPEC 1.11 asks for is there,
the five cracks land on the GIF's five impact frames, nothing clips, and gameplay does not move.

## 1. What is built

`SoundFX` (same class name and import as before; `game.js` is unchanged):

| Method | Called by | What it plays |
|---|---|---|
| `init([{ context }])` | `game.js` on the first gesture | master chain; 1 s white + pink noise buffers (main thread); 5 impact variants (3 before round 3, section 9) baked in a Blob worker (`sfx.ready` resolves when they are in). `context` is for the offline test rig only. |
| `setMuted(m)` | Sound checkbox | master gain 0 / 0.8 |
| `explosion(scale[, { pan }])` | `_detonate` | one baked impact (2 nodes, +1 panner if `pan`), round-robin over the 5 variants, each blast at its own rate within ±2 % (section 9); ducks jets/whistles 9 dB for ~0.5 s (14 dB when it ends a pre-impact silence); dips older blasts 3 dB |
| `whistle(durSec)` | `releaseBomb` | (round 5, section 10) a near-static air rush: white noise through a band-pass, Q 2.5, centre 1.2 -> 1.4 kHz, no tone; steady at -8 dB, then a +8 dB swell over the last 0.4 s to the envelope peak 0.03. It stops 60 ms before the predicted impact and opens the **pre-impact silence** (section 8; older blasts fade from 200 ms before, section 10). Max 5 at once. |
| `release()` | `releaseBomb` | clunk: 180 + 430 Hz sines over 60 ms + a 2.6 kHz tick, 0.35 (round 2: skipped inside a pre-impact silence, cut where one starts) |
| `flyby(sec[, relSec])` | `aircraftFx` at warp-in, sec = warp window | pink-noise roar (Doppler-resampled, band-pass 1.05 kHz -> 0.42 kHz) + low engine body + soft saw whine 1.5 -> 0.9 kHz; loudest at the release (relSec, default min(0.6, sec/2)); pans L -> R; gone by warp-out + 0.5 s |
| `warpIn()`, `warpOut()` | `aircraftFx` | zip sine 300 -> 2400 Hz (out: 2400 -> 300) in 140 ms, 3 detuned sines at 3.1-3.9 kHz decaying over 250 ms, a band-passed whoosh, a soft 150 -> 55 Hz thump; gain 0.2 (round 2: skipped inside a pre-impact silence, cut where one starts) |

Every method is a no-op before `init()`, while muted, or while a realtime context is not `running`
(a suspended context has a frozen clock: every call would queue at one instant and all fire together on resume).

### The impact (baked, stereo, 3.2 s, peak-normalised to 0.95)
| Part | Recipe | SPEC 1.11 |
|---|---|---|
| crack | 1.5 ms N-wave + Friedlander blast pulse (3.5 ms) + white noise through 2 x 1.2 kHz HP (2.5 ms attack, 14 ms decay constant, about 80 ms to silence) + 2.5 kHz sizzle (3 ms), tanh | 1.2 kHz HP, 2-3 ms attack, 60-90 ms decay, peak 1.0 |
| kick | sine 120 -> 42 Hz (45 ms sweep), 80 ms decay, 0.75 | (added: chest punch) |
| slap | noise, 480 Hz band-pass Q 0.9, 15 ms attack, 90 ms decay constant (about 400 ms audible), saturated, 0.6 | 300-700 Hz, 15 ms, 350 ms, 0.6 |
| roar | pink noise, 2 x LP sweeping 2.6 kHz -> 320 Hz over 1.4 s, HP 90 Hz, 450 ms decay, 12 Hz flutter, saturated, 0.75 | (added: the fire column's whoomph; mid band a laptop can play) |
| sub | sine 52 -> 26 Hz over 0.9 s, gone by 1.9 s, extra onset weight (250 ms), 5 Hz rolling AM | 52 -> 26 Hz / 0.9 s, gone by 1.4 s |
| tail | brown noise, LP sweeping 120 -> 40 Hz over 2 s, 1.5 s decay, 6 Hz rolling AM, gone by 2.85 s | 120 -> 40 Hz over 2 s, 0.5 |
| (sub + tail) | summed and saturated together (0.5 tanh 2.2x): 80-360 Hz harmonics carry the rumble on small speakers | |
| crackle | 25-40 clicks, 2-4 ms bursts, 2-5 kHz BP, 0.25-1.4 s, denser early, random pan | same |
| rocks | 7-11 soft thuds (140-320 Hz) at 1.7-2.4 s: CORE's m3 chips falling back | (added) |
| grit | 3 kHz HP noise, stereo-decorrelated, 0.1-1.8 s, very low | (added) |
| echo | 5 early reflections 43-421 ms (each darker) + 4-line FDN (RT60 1.8 s), stereo | (added: rolling, outdoor) |

### Master chain
`bus -> DynamicsCompressor (-14 dB, knee 8, ratio 3, attack 15 ms, release 150 ms) -> WaveShaper soft-clip
limiter (linear to 0.8, tanh knee to 0.98, 2x oversampling) -> master gain 0.8 -> destination`. Jets,
whistles, release and warps go through an `amb` gain (ducked by each blast) into the bus. The output can
never exceed 0.98 x 0.8 = -2.1 dBFS.

### Determinism and cost
- No call to the global random generator anywhere in the file (`grep Math.random js/core/audio.js` -> 0).
  All noise is from a private mulberry32 baked once at init.
- Main thread at init: 5.6-38 ms across runs (noise buffers, nodes, worker start; it varies with machine load).
  Worker bake: 0.21-1.46 s for 3 variants (off the main thread). Until the first variant is in, `explosion()`
  plays a simple live boom (noise LP sweep + 70 -> 28 Hz sine); in play the first impact comes seconds later.
- Per explosion: 2-3 nodes. Per fly-by: 12 nodes with 64-point curves. Per warp: ~14 small nodes.

## 2. Test rig (scratch, not in the project)
`C:/Users/nam-usth/AppData/Local/Temp/claude/492a8ce6a506ccf9/dd135e72-932c-40b0-9ad8-e77e4c400446/scratchpad/build/audio/`
- `audiotest.mjs` (node + CDP, after `capture.mjs`): `node audiotest.mjs --mode unit|game|all --mod <file>|live --tag <t>`.
  - `unit`: renders each call in an `OfflineAudioContext` (48 kHz) in headless Chrome and measures it.
  - `game`: loads the real game (virtual 60 Hz clock, seeded Math.random), runs a squadron strike with
    sound on and off, logs every sound call at its sim time, and compares impacts and Math.random draw counts.
    It then replays the log offline through the module.
- `analyze.js` / `tests.js` measure peak, clipped samples, RMS envelopes (full, < 150 Hz, 200 Hz-4 kHz, > 2 kHz),
  band shares, spectral flatness and centroid, K-weighted (BS.1770) 10 ms loudness, onset times, Doppler pitch track,
  stereo balance and soft-clip knee time. They also draw the sheets.
- `sum.mjs <report.json>` prints the key numbers.

## 3. Final measurements (live file, rig run `final3`)
Single impact, through the master chain (dBFS):
- Peak -3.8 dBFS = the crack (the body after 25 ms peaks at -4.9). 0 clipped samples. Onset +6.7 ms (compressor look-ahead).
- The K-weighted 10 ms loudness peaks at the crack: -11.4 at 15 ms. It is -15.2 at 40 ms, -17.2 at 100 ms and -20.5 at 300 ms.
- RMS (50 ms windows) at 0.01 / 0.05 / 0.1 / 0.25 / 0.5 / 1.0 / 1.5 / 2.0 / 2.5 s:
  - full -16.9 / -13.9 / -15.7 / -17.4 / -20.4 / -26.5 / -35.3 / -38.1 / -53.7
  - < 150 Hz -22.0 / -16.4 / -19.5 / -20.4 / -23.1 / -27.1 / -35.6 / -38.2 / -54.4
  - 200 Hz-4 kHz -24.9 / -18.8 / -19.3 / -22.4 / -26.5 / -38.9 / -52.9 / -64.2 / -70.4
  - > 2 kHz -22.8 / -27.7 / -31.0 / -38.3 / -41.0 / -46.4 / -60.9 / -108 / -107
- **Rumble:** the < 150 Hz band stays within 10 / 20 / 30 dB of its peak until 0.85 / 1.93 / 2.43 s.
- **Spectral balance** (% energy in 20-60 / 60-150 / 150-500 / 500-2k / 2k-6k / 6k-20k Hz):
  - crack 0-20 ms: 7.4 / 44.2 / 7.7 / 7.6 / 10.6 / 22.7. That is 33 % above 2 kHz, flatness 0.29, centroid 4.1 kHz: broadband.
  - body 30-400 ms: 35.6 / 12.6 / 24.7 / 24.7 / 2.1 / 0.3. Centroid 426 Hz.
  - rumble 0.4-1.8 s: 54 / 12.5 / 23.3 / 9.3 / 0.4 / 0.5. 67 % below 150 Hz.
  - tail 1.8-2.6 s: 82 / 9 / 9 / 0 / 0 / 0.
- **Five bombs at 0 / 800 / 1520 / 2040 / 3160 ms:** peak -2.7 dBFS, 0 clipped. All 5 onsets detected, each +6.7 ms after its call.
- **Stress test, 10 bombs in 1 s:** peak -2.3 dBFS, 0 clipped.
- **Fly-by `flyby(1.4)`:**
  - Peak -14.4 dBFS, loudest at 575 ms (release at 600 ms).
  - RMS -36 dB at warp-in, -26 dB at the pass, -43 dB at warp-out + 0.1 s.
  - Whine 1500 -> 902 Hz (x 1.66 Doppler drop). Centroid 549 -> 302 Hz.
  - Pan R-L -9.2 dB early -> +10.4 dB late.
- **Warps:**
  - warpIn: peak -15.4 dBFS, 250 ms above -40 dB of its peak, zip tracked 281 -> 1.5 kHz, then the shimmer at 3.1 kHz.
  - warpOut: peak -15.3 dBFS, 155 ms, zip 2.25 kHz -> 0.33 kHz.
- **Release + whistle:** peak -12.3 dBFS (the clunk); whistle RMS -31.7 dB.
- **Mute:** peak 0. `pan 0.6` gives R-L +9.7 dB.

Game-driven (real squadron, level, seed 1; AIRCRAFT's own calls, nothing synthetic):
- **Calls:** warpIn 5, flyby 5 (sec 1.333 / 1.467), whistle 5, release 5, explosion 5, warpOut 5. Errors: none.
- **Timing:** explosion calls at -3 / 797 / 1514 / 2031 / 3164 ms against the GIF's 0 / 800 / 1520 / 2040 / 3160.
  The crack onsets come 7-8.7 ms after each call: all inside one frame (16.7 ms).
- **Levels:** whole squadron peak -2.6 dBFS, 0 clipped. The soft-clip knee is engaged for 10 samples (0.2 ms) in 8.3 s.
- **Punch of each bomb** (K-weighted jump over the 150 ms before it): +10.4 / +10.9 / +10.9 / +8.7 / +19.9 dB.
  The < 150 Hz jump is +5.6 / +4.4 / +6.4 / -1.5 / +9.4 dB. Bomb 4 lands 520 ms into bomb 3's rumble, so only its crack stands out.
- **Determinism:** impacts identical with sound on and off. Math.random calls during init 0; during play, sound on = sound off (19424 = 19424).
- `capture.mjs --squadron 1 --eval "game.sound.init()"` against the same command without sound: exit 0 both,
  0 page errors, programs 25 -> 25, frames pixel-identical (max diff 0, 4 frames). `--quality LOW` with sound init: exit 0.
- `node tools/test_accuracy.mjs`, `node tools/test_smoothness.mjs`: PASS.

Sheets (final): `.../scratchpad/build/audio/out/FINAL_squadron_sheet.png` (SC2 GIF frames f16/f36/f54/f67/f95 over
our waveform, RMS bands and spectrogram, with every call marked), `FINAL_impact_sheet.png`, `FINAL_five_sheet.png`,
`FINAL_flywarp_sheet.png`.

## 4. Loop history (what changed and what the numbers did)
1. **First build** (everything baked on the main thread; compressor + brick-wall limiter):
   - The bake blocked the main thread for 251 ms.
   - The body was 95 % below 60 Hz, and the < 150 Hz RMS sat flat at -10..-14 dB for 1 s: a drone.
   - The crack had 17 % of its energy above 2 kHz, flatness 0.19.
   - The 5th crack was masked by the 4th bomb's crackle (not detected).
   - warpIn peaked at -4.7 dBFS.
2. **Bake moved to a Blob worker, first rebalance:**
   - Main thread 17.7 ms. All 5 cracks detected.
   - Still, the 200 Hz-4 kHz band was 18 dB under the full level at 0.25 s: on a laptop it would be a click and a hiss.
   - The low band stayed within 20 dB of its peak only until 1.2 s.
3. **Roar made brighter, longer and saturated; sub and tail saturated as one; rocks -6 dB:**
   - Mid band at 0.1 s went to -19.6 dB, against -24.6 before. The low band now holds within 20 dB until 2.2 s.
   - The crack reached 40 % of its energy above 2 kHz, flatness 0.33.
4. **Impact gain 0.55 -> 0.8:** single impact -3.3 dBFS, five bombs -2.8, stress test -2.7.
5. **K-weighted loudness added; release and warps quieter; first game-driven run:** AIRCRAFT's calls are live; sound on/off does not move gameplay.
6. **Older blasts dip under a new one; stronger fly-by swell (14 dB):** the per-bomb punch barely moved (within 1 dB).
7. **Kick 0.75, sub with extra onset weight, compressor release 0.15 s:** the < 150 Hz jump of bombs 2/3 went from +3.0/+4.1 to +7.9/+6.2 dB.
8. **1.5 ms N-wave and hotter sizzle on the crack:** 500 Hz-2 kHz share 2.2 -> 6.8 %, > 2 kHz 28.5 -> 34.8 %, with a vertical attack edge.
9. **Plumbing:**
   - `flyby` got `relSec`. aircraftFx windows are 1.333 or 1.467 s and its release always comes 0.583 s after warp-in, so the default became min(0.6, sec/2).
   - Noise buffers shortened to 1 s.
   - The suspended-context guard was added.
   - The rig's onset detection now looks near each call: a warp-out zap 100 ms before bomb 1 had fooled the global detector.
10. **Limiter removed** (the soft clipper alone):
    - Latency 12.7 -> 6.7 ms.
    - The crack became the loudest sample (-3.8 vs -4.9 dBFS for the body).
    - Punch rose by 0.3-1.5 dB.
    - The squadron peak stays at -2.6 dBFS with 0.2 ms in the clipper knee.
11. **Optional `pan` on `explosion`.**

## 5. Acceptance (SPEC 3.12, checklist 13)
| Check | Result |
|---|---|
| No console errors with sound on | 0 page errors: game-driven run (running context, every path) and capture.mjs with `game.sound.init()` |
| `grep Math.random js/core/audio.js` | 0 hits |
| 5 cracks on the 5 impact frames ± 1 frame | measured offline from the real game's call log: crack onset 7-8.7 ms after each call, calls inside the impact tick (manual listen in the browser pane not done: I cannot listen) |
| Rumble ≥ 1 s | < 150 Hz within 20 dB of its peak until 1.93 s, within 30 dB until 2.43 s |
| DynamicsCompressor present | yes (`sfx._comp`), plus the soft-clip limiter |
| `release`, `flyby`, `warpIn`, `warpOut` exist and are safe before `init()` | yes (all 7 methods called before init: no throw) |
| No clipping with 5 bombs | peak -2.6 dBFS in the real squadron, -2.3 with 10 bombs in 1 s; 0 samples ≥ 0.999 |

## 6. Known gaps
- **Not listened to.** Timbre is judged from numbers and spectrograms only. A procedural impact is not SC2's sampled
  Strike Fighter sound; it will be less realistic than a recording. Somebody should listen once (Sound box on, Squadron x5).
- **Speakers.** The rumble below 60 Hz is inaudible on laptop speakers. The saturated 80-360 Hz harmonics and the roar
  (200 Hz-4 kHz at -19 dB at 0.1 s) are what a laptop plays.
- **Bomb 4.** It lands 520 ms into bomb 3's rumble and gets no low-band rise (-1.5 dB). Its crack still jumps +8.7 dB
  K-weighted. A squadron's rumble is one continuous roar from the first bomb to about 5.5 s.
- **Panning and distance.** Impacts are centred until INTEGRATION passes `pan`. There is no distance attenuation (camera zoom does not change loudness).
- **Fallback.** About 0.2-1.5 s after `init()`, until the worker has delivered, `explosion()` plays the plain fallback boom.
- **Per-bomb variation.** `scale` (game.js's own random draw) changes gain by ±0.4 dB and pitch by ±1.4 %. That is deterministic per seed but varies from bomb to bomb.
- **Init hitch.** The main-thread cost at init is 5.6-38 ms, depending on load, on the start-button click.

## 7. Requests
- **AIRCRAFT** (`aircraftFx.js`, optional): pass the release time so the jet is loudest exactly at the drop:
  `safeSound('flyby', (rec.jOut - rec.jIn) / TICK_HZ, (rec.rt - rec.jIn) / TICK_HZ);` The default min(0.6, sec/2) already
  matches today's 0.583 s, so this only matters if the warp-in lead changes.
- **INTEGRATION** (`game.js`, optional): place each bomb in stereo:
  `const v = pos.clone().project(this.stage.camera); this.sound.explosion(scale, { pan: Math.max(-0.6, Math.min(0.6, v.x * 0.6)) });`
  It is pure math, no Math.random and no GPU resource. The squadron then walks left-right in the ears as it does on screen.
- **INTEGRATION** (`CHANGES.md` / `README.md`): one line for the audio rewrite (crack/rumble/roar/crackle impacts baked in a worker,
  jets with Doppler, warp zips, compressor + soft-clip limiter, new optional `release/flyby/warpIn/warpOut`, `explosion(scale, {pan})`).
- **INTEGRATION** (observation, not audio's): the number of Math.random draws during a squadron run differs between
  back-to-back identical page loads with sound **off** (20760 vs 20762, 19396 vs 19422), while impacts stay identical.
  Some code draws a timing-dependent number of times. This could matter for the seeded harness.
- **INTEGRATION** (optional): if the owner wants the audio rig kept, copy `audiotest.mjs, analyze.js, tests.js, unit.html,
  sum.mjs` from the scratch folder above to `tools/harness/audio/` (scratch can be cleared). They only read the project.

## 8. Refine round 2: the whistle and the pre-impact silence (2026-11-15, ~16:40-17:20)
Judge finding (low, lens "scary"): the whistle was a triangle wave (1900 -> 420 Hz) with a 16 Hz vibrato, the cartoon
"falling bomb" cue, and it ran straight into the crack, so the impact did not land out of silence.

### What changed (`js/core/audio.js` only)
1. **Whistle, as the judge asked.** White noise (`_noiseBuf`) goes through a band-pass at Q 8 that sweeps 2.4 kHz -> 700 Hz.
   A sine core follows the same sweep at 0.25 of the noise's RMS. There is no vibrato.
   - Level compensation: band-passed white noise has RMS sigma * sqrt(pi f / (Q sr)), so as the band narrows it fades
     by 5.4 dB. A gain ramp that follows f^-1/2 holds the source at the RMS of the unit triangle it replaces (1/sqrt 3).
   - "Peak 0.03" is the envelope peak, the same convention as the old `peak = 0.035`. The envelope swells from 0.6 x to
     1 x the peak (+4.4 dB) as the bomb falls.
   - The whistle stops at `dur - 0.06 s`, with a 12 ms linear fade that ends there. It is locked to the predicted impact
     and is at most 4 s long: a longer fall starts the whistle later instead of ending it early.
2. **Pre-impact silence, as the judge asked.** Each `whistle()` schedules the amb bus (jets, whistles, warps, release)
   to drop to 0.2 (`setTargetAtTime`, 15 ms) over the last 60 ms before its predicted impact. `explosion()` consumes that
   dip, taking the nearest predicted impact within 0.4 s. It then ducks to 0.2 instead of 0.35, so the bus does not lift
   under the crack, and lets the bus back as before.
   - In the game the crack comes 12-14 ms after the prediction (one tick of release latency), so the gap is about 72-75 ms.
3. **Added: warps and the release clunk respect the silence.** The judge's fix alone left the gap full. A level-bombing
   fighter warps out about 100 ms before its own bomb lands, and its 170 ms zip covered the whole gap even at 0.2 (see the
   numbers below). Now a warp or release clunk that would run into a pre-impact silence is cut where the silence starts
   (10 ms / 5 ms fade), and one that would start inside a silence is not played.
4. **Added: earlier blasts pre-duck.** In a squadron the gaps of bombs 2-5 hold the rumble of the earlier bombs, which is
   on the bus, not the amb bus. During each gap the older blast voices drop to 0.5 (-6 dB). The new bomb's usual dip of
   older blasts (to 0.56 x, back to 0.8 x) then takes over.
5. **Safety.** If a bomb never lands (strike cancelled, game reset), its dip goes stale. Every amb user (`whistle`,
   `release`, `flyby`, `warp`, `explosion`) first calls `_ambCheck(t)`. That call drops dips more than 0.4 s past their
   impact and, if nothing has let the bus back since, lets it back. The bus is never left low for a new sound.
   An invalid `durSec` (not finite or <= 0) plays nothing; it no longer falls back to a 1 s whistle.
   - No Math.random, no wall clock: every time is `ctx.currentTime` plus the caller's flight time. All nodes are
     created per call, as before.

### Evidence (rig, `OfflineAudioContext` 48 kHz, through the full master chain)
All levels are dBFS after the master chain, so they include the compressor's fixed make-up gain (about +4 dB). Before =
the live file at 16:39 (`audio.r2base.js`), after = the live file now.

**The whistle alone** (`whistle(0.836)`, the level technique's flight time):

| | before | after |
|---|---|---|
| peak / RMS (0.15 s .. dur - 0.12 s) | -27.0 / -31.7 dB | -22.8 / -34.9 dB |
| RMS early / late in the fall | -31.8 / -32.3 | -37.4 / -33.0 (the swell; late is 0.7 dB under the old level) |
| spectral peak at 0.1 / 0.3 / 0.5 / 0.7 s | 1594 / 1078 / 750 / 563 Hz | 2063 / 1500 / 1102 / 727 Hz |
| spectral flatness 300 Hz-4 kHz, mid-fall | 0.000: a pure tone plus odd harmonics, with the 16 Hz wobble visible | 0.115: one band of air, no harmonics |
| last sound above -50 dB of its peak | 833.5 ms (the impact is predicted at 835.9) | 785.5 ms (= 776 + 6.7 ms compressor delay + half a window) |

**One bomb, no jets** (whistle + release, then the crack 850 ms after the release call, as in the game):
- Last 60 ms before the crack: -62.1 dB before -> digital silence after. Last 30 ms: -74.4 dB -> silence.
- The output is exactly zero for about 74 ms between the whistle's end and the crack.

**One fighter, game timing** (warpIn + flyby, release + whistle 583 ms later, warpOut 100 ms before the crack, crack):

| | last 60 ms | last 30 ms | K-weighted 10 ms contrast (crack max vs last 60 ms) | quiet run before the crack (15 dB under the level before) |
|---|---|---|---|---|
| before | -23.7 dB | -23.8 dB | 12.4 dB | 3 ms |
| the judge's fix only (whistle + amb 0.2) | -31.4 | -36.2 | 19.5 | 3 ms: the warp-out zip fills the gap |
| after (+ warp cut) | -49.9 | -53.9 | 41.4 | 48 ms |

What is left in the gap is the fighter's own jet tail at 0.2.

**Squadron x5, game-driven.** These are the real game's 30 calls (seed 1, level), replayed offline. The five columns
are bombs 1-5, at -3 / 797 / 1514 / 2031 / 3164 ms.

| | B1 | B2 | B3 | B4 | B5 |
|---|---|---|---|---|---|
| last 60 ms before the crack, before | -19.8 | -21.2 | -19.9 | -16.3 | -25.7 |
| last 60 ms, after | -34.5 | -27.7 | -28.4 | -21.3 | -30.8 |
| K contrast (crack max vs last 60 ms), before | 9.5 | 14.2 | 10.5 | 9.1 | 20.5 |
| K contrast, after | 25.5 | 19.8 | 20.0 | 13.1 | 25.4 |
| punch (K max vs the 150 ms before), before | 10.4 | 10.7 | 10.8 | 8.8 | 18.7 |
| punch, after | 14.7 | 11.9 | 13.8 | 9.9 | 19.8 |
| < 150 Hz jump, before | 5.5 | 4.2 | 5.7 | -2.2 | 7.6 |
| < 150 Hz jump, after | 6.7 | 7.0 | 7.7 | -1.0 | 8.5 |

- Whole squadron: peak -2.2 -> -2.5 dBFS, 0 clipped samples, soft-clip knee 48 -> 64 samples (1.3 ms).
- Crack onsets 7-8.7 ms after each call (unchanged: inside one frame).
- What the gate did in this run:
  - Bomb 2's release clunk (-53 ms) falls inside bomb 1's gap and is skipped.
  - The warp-outs at -103 and 1414 ms are cut after about 26 ms.
  - The warp-ins at 597 and 1731 ms are cut at bombs 2 and 4's gaps, after 126 and 226 ms.
  - The other warp-outs (831, 2064, 3197 ms, all just after a crack) play in full.

**Edge cases** (after):
- **A bomb that never lands:** a fly-by 1.5 s later plays at -28.0 dB, the same as the reference with the same voice
  offset (-28.0). The amb gain is 1.0 at the end.
- **10 bombs in 1 s,** each with its whistle and release, plus a fly-by and warps: peak -2.3 dBFS, 0 clipped, the amb
  bus ends at 1.0, no dips left.
- **A 5 s fall:** the whistle starts at 0.99 s (4 s long). The last 60 ms are silent.
- **A 0.35 s fall (dive-glide):** the whistle plays (-36 dB RMS). The last 60 ms are silent.

**Unchanged** (identical numbers to section 3): single impact, the 5-bomb cadence, the 10-bomb stress test, the fly-by,
warpIn/warpOut alone, mute, and pan 0.6.

**Game and harness:**
- Determinism: impacts identical with sound on and off. Math.random draws equal (7742 = 7742). 0 draws at init and in play.
- `capture.mjs --squadron 1 --cam sc2 --times -280,0,80,800,2040`, with and without `--eval "game.sound.init()"`:
  exit 0 both, 0 page errors, programs 25 -> 25, all 5 frames pixel-identical (max diff 0).
  - In the harness the context stays suspended, so the running path is covered by the rig's game run: 0 page errors there.
- `--quality LOW --eval "game.sound.init()"`: exit 0.
- compare.ps1 sheet (frames only; audio does not change pixels): `.../build/audio/cap_r2/sheet_snd_vs_f16.png`.
- `node tools/test_accuracy.mjs`, `node tools/test_smoothness.mjs`: PASS.

**Sheets and reports** (`.../scratchpad/build/audio/out_r2/`):
- `final_r2w_whistleAB.png`: before/after waveform, 5 ms RMS and spectrogram of one fighter's timeline, plus a zoom on the
  last 300 ms. The old whistle shows its harmonic stack and wobble; the new one is a single band; the gap is flat.
- `final_r2_squadron.png`: the squadron. A notch is visible in the RMS and spectrogram before every crack.
- `w2_whistleAB.png`: the judge's fix alone, with the warp-out still filling the gap.
- Reports: `final_r2_report.json`, `final_r2w_report.json`, `base_report.json`.
- Rig additions:
  - `whistle.js` and `node audiotest.mjs --mode whistle --mod <file>|live [--old audio.r2base.js]`.
  - `runReplay` now also reports `pre` (the last 60 / 30 ms and K contrast per bomb).
  - The rig now deletes its Chrome profile before it exits. Earlier runs had leaked 31 profiles (875 MB) into %TEMP%.
    I removed them when drive C: hit 0 bytes free.

### Known gaps after round 2
- **Not listened to,** as before.
- **Squadron gaps are not empty.** In a squadron, the gaps of bombs 2-5 still hold the earlier bombs' rumble, at -6 dB.
  Bomb 4 lands 520 ms into bomb 3's rumble, so its gap is -21 dB, not silent. A single strike has a true gap.
- **Shorter warp-out zap.** The warp-out of a fighter whose bomb lands within 0.4 s is now a 26 ms zap (zip attack and
  thump) instead of the full 170 ms zip.
- **Release clunk skipped in squadrons.** The clunk of a bomb released inside another bomb's gap is not played (bomb 2's
  in the squadron).
- **The gap depends on the prediction.** It relies on `game.js` passing the predicted flight time to `whistle()`
  (`flightTime(pos, vel)`), which it does. If a bomb landed more than 60 ms *earlier* than predicted, the crack would
  land inside the whistle's fade. In the game it lands 12-14 ms *later*.

### Notes for other roles (no request)
- **INTEGRATION:** drive C: (temp) was at 0 bytes free at about 17:10. About 168 other `ps-*` browser profiles
  (harness/atlas, 3.2 GB) sit in %TEMP%. They come from tools whose cleanup may not run before `process.exit` (the same
  bug my rig had: a `setTimeout` rmSync after exit). I did not touch them: they are not mine.

## 9. Refine round 3: five impact variants and a per-blast rate (2026-11-20, ~14:30-15:15)
Judge finding (low, lens "scary"): only 3 baked impacts, played round-robin, so in a squadron bomb 4 replays bomb 1's
samples and bomb 5 replays bomb 2's within 3.2 s; the repeated crackle pattern can give the loop away. Fix asked for:
5 variants with 5 seeds, plus a deterministic ±2 % playbackRate offset per voice so overlapping blasts never phase-lock.

An earlier round-3 AUDIO run (2026-11-16, 13:55-14:03) wrote a draft (`build/audio/audio.r3.js`) and the rig's
`variants` / `seeds` modes, then stopped before publishing. I reviewed that draft line by line, checked its claims,
re-measured everything below myself, and published it on 2026-11-20 at 14:40 (plus one comment fix at ~15:10).

### What changed (`js/core/audio.js` only)
1. **`IMPACT_VARIANTS = 5`.** Seeds `0x1b0b + k * 7919` for k = 0, 1, 2 (the original three, so those buffers are
   bit-identical to before), 6 and 10. k = 6 and 10 were picked from k = 3..11 (rig `seeds` mode,
   `out_r3/seeds_report.json`) as the two whose K-weighted level over 0-2.5 s and 30-400 ms is closest to the mean of
   the first three. The set keeps the old 2.0 dB level spread; k = 3, 4 would have widened it to 2.3 dB.
2. **`blastRate(n)`**: each blast's playbackRate is `scale^-0.15 * blastRate(n)`, where n is the blast counter.
   - Lap 0 (blasts 0-4) gets 0, +0.8, +1.6, -1.6 and -0.8 %. Each later lap is shifted by 0.309 of the range (an
     irrational step, so no lap repeats an earlier one).
   - Checked over 1000 blasts: range -2.00..+2.00 %; a variant that comes back is at least 1.24 % from its previous
     rate; any six blasts in a row are at least 0.36 % apart.
   - It is keyed on the blast counter, not `_voice` as the judge suggested. Whistles, warps and fly-bys also advance
     `_voice`, so it would give no spacing guarantee.
3. **Blast lifetime follows the rate.** A blast at rate < 1 plays longer than 3.2 s. The "older blasts" list and the
   pre-impact pre-duck now use each voice's real end, `t + 3.2 / rate`, instead of `t0 + 3.2`.
4. **Fallback unchanged in cost.** Without a Worker, only 3 variants are baked inline (`IMPACT_INLINE = 3`), so that
   main-thread hitch is no bigger than before. Checked in a capture with `Worker` hidden: `baked=3 worker=false`.
5. Each variant is playable as soon as the worker delivers it, as before. No Math.random (0 hits), no wall clock outside
   the init stats, no new node types, no change to the API.

### Evidence (rig, `build/audio/out_r3/`; before = round-2 file `audio.r3base.js`, after = live file)
**Variants, real squadron** (`v2_variants.png`, `v2_report.json`). These are the game's five scales (seed 1, level),
each bomb rendered alone through the master chain:

| | before | after |
|---|---|---|
| buffers bombs 1-5 | 0 1 2 **0 1** | 0 1 2 3 4 |
| rates bombs 1-5 | .9737 .9877 .9884 1.0109 .9811 | .9737 .9956 1.0042 .9947 .9732 |
| crackle similarity (> 2 kHz envelope, best r over x0.94-1.06), max off-diagonal | **0.99** (bombs 1/4 and 2/5) | 0.69 (unrelated pairs: 0.60-0.69) |
| whole-band envelope similarity, max off-diagonal | 1.00 (2/5) | 0.90 |

- **Phase lock.** Two blasts started together at scale 1; the number is the energy of their sum over the sum of their
  energies (2 = locked, 1 = independent). Windows are 0-20 ms / 20-100 ms / 0.1-0.5 s / 0.5-1.5 s / 1.5-2.8 s.

  | | before | after |
  |---|---|---|
  | same buffer, one lap later | 1.99 / 2 / 2 / 2 / 2 | 1.65 / 1.56 / 1.15 / 0.91 / 0.73 |
  | next blast | 1.54 / 1.49 / 1.28 / 1.34 / 1.05 | 1.6 / 1.49 / 1.27 / 1.1 / 1.16 |

  The first 20 ms stay partly coherent because the N-wave, blast pulse and kick are the same in every variant. Two real
  blasts never start on the same sample.
- **Levels of the five variants** (K-weighted crack / body / rumble / 0-2.5 s, dB):
  - variant 0: -8.8 / -16.7 / -29.8 / -22.8
  - variant 1: -7.8 / -15.8 / -29.0 / -21.9
  - variant 2: -7.0 / -14.4 / -27.8 / -20.8
  - variant 3: -8.7 / -15.9 / -29.0 / -22.2
  - variant 4: -7.8 / -16.0 / -28.7 / -22.0

  Every variant peaks at its crack (14-24 ms) and has 21-26 detected crackle clicks.
- **Bake (worker, off the main thread):** 3 variants 0.70 s -> 5 variants 2.61 s in the same run, under heavy machine
  load; 1.49 s in the unit run. One variant alone takes 0.21-0.44 s. Main thread at init: 24.8 -> 33.9 ms (noise
  only; noisy). The first variant is playable after about 0.2-0.5 s.

**Unit suite** (`u3base_report.json` vs `u3_report.json`, same session):
- Single impact identical (blast 0 = variant 0 at rate 1): peak -3.8 dBFS, 0 clipped, onset 6.7 ms.
- Five bombs at the GIF cadence: peak -2.7 -> -3.1 dBFS, 0 clipped, all 5 onsets +6.7 ms.
- 10 bombs in 1 s: -2.3 -> -2.4 dBFS, 0 clipped.
- Fly-by, warps, release + whistle, mute and pan: identical numbers.

**Game-driven squadron** (`g_r3base_report.json` vs `g_r3_report.json`, real calls replayed offline;
sheet `g_r3_squadron.png`):
- Impacts identical with sound on and off; Math.random draws 7742 = 7742 (0 at init); 0 page errors.
- Whole squadron: peak -2.5 dBFS, 0 clipped, soft-clip knee 62 samples, both before and after.
- Crack onsets 7-8.7 ms after each call (inside one frame).
- Punch per bomb (K-weighted jump, dB):
  - before 18.0 / 11.6 / 15.1 / 9.9 / 19.8; after 18.0 / 11.6 / 15.2 / 9.9 / 19.0.
  - < 150 Hz jump, before 6.7 / 6.4 / 8.0 / **-0.9** / 8.5; after 6.7 / 6.4 / 8.5 / **+1.6** / 8.3. Bomb 4 now gets a
    low-band rise: it is a fresh buffer, no longer bomb 1's rumble played again under bomb 3's.
- Pre-impact gaps (last 60 ms, dB) unchanged within 1 dB: -34.5 / -26.6 / -27.1 / -21.9 / -31.6.

**Harness and tests:**
- `capture.mjs --squadron 1 --cam sc2 --anchor 1 --times -280,0,80,800,2040`, with and without `--eval "game.sound.init()"`:
  exit 0, 0 page errors, programs 25 -> 25.
- `--quality LOW --eval "game.sound.init()"`: exit 0.
- After the final save, `--times 0,800 --eval "game.sound.init()"`: exit 0, 0 page errors.
- compare.ps1 sheet: `build/audio/cap_r3/sheet_snd_vs_f16.png`. Audio draws nothing; the sheet only records the frames checked.
- `node tools/test_accuracy.mjs`, `node tools/test_smoothness.mjs`: PASS.
- `grep Math.random js/core/audio.js`: 0.

### Finding outside my files: harness frames depend on CPU load (post.js MSAA watchdog)
With sound initialised, 3 of 4 captures with the new file differed from the sound-off frames at +800 and +2040 ms.
The difference is a thin outline on every object's edge (`cap_r3/diff_t800.png`, `diff_t2040.png`). Runs with the old
file, with `setMuted(true)`, or with the watchdog disabled matched the sound-off frames. Audio is not the cause:
- **Every sound call in the capture is a no-op.** I instrumented all 25 calls: the context is `suspended`, `_live()` is
  false, and no variant has arrived, because the capture loop is synchronous.
- **The cause is `js/core/post.js` `_watchFrameRate()`.** It reads `performance.now()` and switches 4x MSAA off for
  the session after two 1.5 s windows under 45 FPS. CPU load on another thread slows the harness's synchronous frames
  enough to trip it. I caught the switch with an `ensure()` wrapper, at sim 4.117 and 4.350 s in two runs with sound
  init.
- **No audio needed:** a 3 s busy Blob worker from `--eval` trips it too (sim 4.850 s) and changes the frames far more.
- The 5-variant bake is simply a longer CPU load than the 3-variant one, so the switch now lands inside the capture.

Normal captures never call `sound.init()` (no click, no pointer event), so other roles' captures are not affected by
audio. They are exposed to any other CPU load, though: this machine runs many agents' headless Chromes at once.

### Known gaps after round 3
- **Not listened to,** as before.
- **Longer bake.** About 1-2.6 s instead of 0.7-1.5 s, off the main thread, starting at the start-button click. Until
  all five are in, the round-robin uses the ones already delivered. On a weak machine that already runs near 45 FPS,
  the longer worker load could help tip the MSAA watchdog during the bake.
- **Shared transient.** The N-wave, blast pulse, kick and sub sweep are the same recipe in every variant (only the noise
  differs), so the first 20 ms of any two variants are partly coherent (1.5-1.65 above). The rate offset handles
  overlaps; per-variant variation of the transient would need a recipe change.
- **Six or more blasts in 3.2 s** (two strikes overlapping) bring a variant back. It comes back at a rate at least
  1.24 % away (crackle timing stretched, pitch about 21 cents off), not as a bit-exact copy.

### Requests
- **INTEGRATION** (`js/core/post.js`): make `_watchFrameRate()` skip while `window.__harness` is set (capture.mjs sets
  it), or otherwise keep it out of harness frames. As written, any CPU load (another agent's capture, a worker) can
  flip MSAA off mid-capture, and the frames then differ from an unloaded run: 0.4-0.57 M of the 2.76 M RGBA channel
  values in my runs (MSAA off before the first impact), or an outline on every edge (MSAA off later).
  This breaks the "everything drawn is a function of t" rule for every role's sheets.
- **INTEGRATION** (disk): drive C: hit 0 MB free at about 14:55 during this round, which broke one of my captures
  (truncated PNG). At 15:00 there were 357 `ps-harness-*` profiles (about 1.8 GB) and 15 `ps-atlas-*` profiles
  (about 0.2 GB) in %TEMP%. I deleted only my own two stale `ps-audio-*` profiles from 11-16 and my diagnostic frames.
  Free space was back to 11 GB by 15:05, through someone else's cleanup.

## 10. Refine round 5: an air rush instead of a whistle, and a low-end hole for every bomb (2026-11-20, ~21:50-22:50)
Judge finding (low, lens "scary"): the falling-bomb sound still used the descending-pitch cartoon trope (band-pass Q 8
sweeping 2.4 kHz -> 700 Hz over the whole fall, 5 times per squadron), and in a squadron bomb 4 got no low-end punch
(its < 150 Hz band rose only -1.5..+2 dB, because it lands 520 ms into bomb 3's rumble). Nobody had listened.
Fix asked for: a near-static air rush (band-pass 1.3 kHz, Q 2.5, sweep <= 20 %, +8 dB swell over the last 0.4 s only),
keep the 60 ms pre-impact silence, BLAST_PRE 0.5 -> 0.3 held 150 ms past the crack so that every bomb's < 150 Hz band
rises >= +5 dB, and one listen with Squadron x5 on laptop speakers.

### What changed (`js/core/audio.js` only; published 22:39, final save 22:43)
1. **`whistle()` is an air rush.** White noise through a band-pass at Q 2.5 whose centre drifts from 1.2 to 1.4 kHz
   (x1.17, about 1.3 kHz on average; slightly *up*, so it reads as something closing in, not the cartoon fall). The
   sine core is gone (4 nodes per call instead of 6). The level compensation for the band-pass is kept.
   - Envelope: fade in to a steady level 8 dB under the peak, hold, then swell +8 dB over the last 0.4 s
     (`setValueCurveAtTime`, 24 points, dB rise = 8 u^2, so most of it comes in the last ~0.15 s), and the same 12 ms
     linear fade to 0 at `tImp - 0.06 s`. Peak `WHISTLE_PEAK` 0.03, unchanged.
   - Falls shorter than 0.4 s swell from the end of the fade-in. The 60 ms gap, the 4 s cap and the impact lock are unchanged.
2. **`BLAST_PRE` 0.5 -> 0.3 and `BLAST_HOLD` 0.15 s, as asked.** At a crack every older blast drops to 0.3 of its level
   (8 ms) and stays there until 150 ms past the crack, then comes back to 0.8 of its old level (tau 0.3 s). Before,
   the new blast took older ones to 0.56 and let them back after 120 ms.
3. **Added: the older rumble fades from 200 ms before the predicted impact** (`BLAST_LEAD` 0.2 s, `BLAST_TAU` 0.05 s;
   -9 dB when the amb bus goes silent 60 ms before the impact, -10.5 dB at the crack). The asked fix alone, with the
   fade over the last 60 ms only, left bomb 4 at **+2.0 dB** below 150 Hz (table below). The jets/whistles bus still dips only over
   the last 60 ms, so the air rush keeps its swell: the rumble bed recedes under the incoming rush, then 60 ms of
   near-silence, then the crack.
4. **Blast gain scheduling is re-planned, not stacked.** Each older voice's future events are cancelled at the crack
   (`cancelScheduledValues(t)`) and re-planned by `_planBlast()`: the recovery at the end of the hold is skipped when
   another bomb's fade has begun by then, and the fades of bombs still falling are re-added at the voice's new level.
   Before, a pre-duck scheduled before a crack kept the voice's stale (2 dB higher) level.
5. **Stale dips release the blasts too.** A bomb that never lands (strike cancelled, game reset) used to leave ringing
   blasts at 0.5 for the rest of their life. `_ambCheck()` now re-plans every ringing blast without the stale dip.
- No Math.random (0 hits), no wall clock, no new node types; API unchanged.

### Evidence (rig `build/audio/`, `OfflineAudioContext` 48 kHz through the full master chain; before = round-3 file `audio.r5base.js`)
**The falling-bomb sound alone** (`whistle(0.836)`, the level technique's flight time; `out_r5/r5d_rushAB.png`):

| | before | after |
|---|---|---|
| band centre per 100 ms (smoothed spectrum peak, Hz) | 2098 1805 1500 1336 1066 949 773: x2.71 | 1254 1160 1406 1336 1219 1348 1336: x1.21 (nominal x1.17; a broad noise band measures noisily) |
| spectral centroid 0.3-4 kHz per 100 ms (Hz) | 2161 -> 876: x2.47 | 1403 .. 1613: x1.15 |
| -3 dB width per 100 ms (Hz) | 551 -> 234 (narrowing tone-like band) | 422-832 (a broad hiss) |
| 100 ms RMS levels (dB) | -50.3 -37.5 -35.7 -35.5 -33.8 -34.3 -33.6 | -54.8 -42.1 -41.2 -41.0 -40.3 -38.7 -36.4 |
| steady part / top (last 48 ms before the stop) / swell | -36.2 / -32.0 / +3.2 dB | -41.4 / -33.8 / **+7.3 dB** (+8 at the very top) |
| peak / RMS | -22.8 / -34.6 dB | -23.7 / -38.8 dB |
| last sound above -50 dB of its peak (impact predicted at 835.9 ms) | 785.5 ms | 786.5 ms |
| a 1.6 s fall: swell | +0.8 dB | +6.8 dB |

- The spectrogram shows the old falling line (2 kHz -> 700 Hz) and the new flat band at 1-2 kHz with the swell at the end.
- One bomb, no jets: the last 60 ms before the crack are digital silence, before and after.
- One fighter (the rig's fixed round-2 timing): the last 60 / 30 ms are -49.9 / -53.9 dB and the K-weighted contrast is
  41.4 dB, before and after. The "quiet gap" metric went 48 -> 27 ms only because its reference (300-120 ms before the
  crack) is 2 dB lower now that the steady part is quieter. The gap itself has the same content.

**Squadron x5, the real game's 30 calls** (seed 1, level, log `out_r5/g_r5_report.json`; bombs at -3 / 797 / 1514 / 2031 / 3164 ms;
sheets `out_r5/rp_base_same_squadron.png` and `out_r5/rp_final_squadron.png`):

| | B1 | B2 | B3 | B4 | B5 |
|---|---|---|---|---|---|
| < 150 Hz jump (dB), before | 6.7 | 6.6 | 8.2 | **2.0** | 8.5 |
| < 150 Hz jump, the asked fix only (60 ms dip at 0.3 + 150 ms hold; `audio.r5a.js`) | 6.8 | 6.7 | 8.7 | **2.0** | 10.0 |
| < 150 Hz jump, with a 120 ms fade (tau 0.03) | 6.8 | 7.8 | 10.6 | 4.9 | 12.3 |
| **< 150 Hz jump, after (200 ms fade, final)** | **6.8** | **8.9** | **14.1** | **8.4** | **14.6** |
| K-weighted punch (dB), before -> after | 18.1 -> 18.2 | 12.0 -> 13.3 | 15.9 -> 20.6 | 9.4 -> 15.2 | 18.8 -> 22.9 |
| last 60 ms before the crack (dB), before -> after | -34.5 -> -34.5 | -26.7 -> -29.7 | -27.4 -> -32.2 | -21.1 -> -26.5 | -30.9 -> -35.7 |
| K contrast (crack max vs last 60 ms), before -> after | 25.5 -> 25.5 | 20.6 -> 24.0 | 20.3 -> 25.2 | 12.8 -> 18.5 | 25.2 -> 30.0 |

(The two middle rows were replayed from the round-start log `g_r5base_report.json`. It has the same calls; the final
file on it gives 6.8 / 8.9 / 14.2 / 8.0 / 15.4.)
- Every bomb's < 150 Hz band now rises by at least +6.8 dB, against >= +5 asked.
- Whole squadron: peak -2.46 -> -2.53 dBFS, 0 clipped samples, soft-clip knee 75 -> 73 samples. Crack onsets are
  9 / 9 / 10 / 7 / 8 ms after each call, identical before and after.
- Diagnostic only (compressor threshold set to 0 dB): the jumps would be 9.3 / 11.3 / 16.6 / 10.1 / 16.7 dB, so the
  master compressor takes about 2-2.5 dB off each jump. I left the compressor alone.
- The < 150 Hz trace shows a notch before every crack and a vertical rise at it. Between bombs the rumble sits at
  -20..-25 dB as before, and the tail after bomb 5 is unchanged.

**Unit suite** (`out_r5/u_r5base_report.json` vs `u_r5_report.json`):
- Identical: the single impact (peak -3.8 dBFS, crack/body/rumble numbers, band shares), the five-bomb cadence (-3.1 dBFS),
  the fly-by, warpIn/warpOut, mute and pan 0.6.
- Changed: the 10-bombs-in-1-s stress test -2.4 -> -2.5 dBFS (0 clipped), and the release + whistle mid-fall RMS
  (-38.9 / -37.7 / -32.4 -> -40.2 / -42.1 / -35.6 dB: the quieter steady part of the rush).

**Edge cases** (`out_r5/r5d_report.json`):
- A bomb that never lands while a blast rings: the < 150 Hz band 1.75-2.05 s is -36.0 dB against -33.2 dB without
  the stale whistle (it is coming back, tau 0.3 s). Before it stayed 6 dB down (-39.3).
- A whistle called inside another blast's hold, and two bombs predicted 50 ms apart: 0 errors, 0 dips left, 0 clipped.
- The 10-bomb stress test with whistles, releases, jets and warps: peak -2.4 dBFS, 0 clipped, amb bus back at 1.0, no dips left.
- A 5 s fall: the rush starts at 0.99 s; a 0.35 s fall: -40.3 dB; the last 60 ms are silent in both.
- Fly-by after a stale whistle: -28.0 dB, the same as before.

**Game and harness:**
- Game-driven runs (`--mode game`, running context): impacts identical with sound on and off, 0 page errors,
  0 Math.random draws at init.
  - The play draw counts were equal in 2 of 4 runs (7762 = 7762) and 7792 vs 7762 in the other two. With sound off
    in both runs they also differ (7788 vs 7792), so the variance is not audio's (see section 7).
- `capture.mjs --squadron 1 --cam sc2 --anchor 1 --times -280,0,80,800,2040`, with and without `--eval "game.sound.init()"`:
  exit 0, 0 page errors, programs 25 -> 25, all frames pixel-identical (max diff 0). After the final save:
  `--times 0,800,2040`, with and without sound, again identical (max diff 0) and 0 page errors.
- `--quality LOW --times 0,200,800 --eval "game.sound.init()"`: exit 0, 0 page errors, programs 42 -> 42.
- compare.ps1 sheet: `build/audio/cap_r5/sheet_snd_vs_f16.png`. Audio draws nothing; the sheet only records the frames checked.
- `node tools/test_accuracy.mjs`, `node tools/test_smoothness.mjs`: PASS.
- The captures printed STALE LIVE for 9 other roles' files (game, ground, post, scene, squadron, aircraftFx, billows,
  groundFx, timeline). `js/core/audio.js` has no .wip.js.

### Listening: not done
I cannot hear audio in this environment, so the laptop-speaker listen the judge asked for is **not done**. For whoever
can listen, the real squadron's calls are rendered to 16-bit 48 kHz stereo WAVs (8.7 s, first impact at 1.84 s):
- `build/audio/out_r5/listen/squadron_r5base.wav` (before)
- `build/audio/out_r5/listen/squadron_r5.wav` (after)

The game itself works the same: tick Sound, Squadron x5, strike.
Things to listen for:
- Does the rush read as a bomb coming in, or as wind or static?
- Is the 200 ms rumble fade before each bomb heard as tension or as pumping?
- Does bomb 4 now land as its own hit?

### Known gaps after round 5
- **Not listened to,** as before.
- **Pumping.** In a squadron the older rumble now dips about -10 dB for ~350 ms around every impact (200 ms before,
  150 ms after) and takes ~0.5 s to come back. This is a deliberate film-style "suck-out" before each hit. If a listener
  finds it pumps, shorten `BLAST_LEAD`. At 0.12 s it still gives every bomb about +5 dB.
- **Quieter fall.** The rush's steady part is about 5 dB under the old whistle; its top is 1.8 dB under it.
- **Compressor.** The master compressor still takes about 2 dB off each bomb's low-end rise.

### Notes for other roles (no request)
- **INTEGRATION / AIRCRAFT:** the section 7 requests are in. `game.js` passes `explosion(scale, { pan })` (clamped
  to +-0.8), and `aircraftFx.js` passes `relSec` to `flyby`. In the current game the warp-outs come 230-280 ms
  *after* each impact, so the warp cut (section 8) rarely triggers now.
