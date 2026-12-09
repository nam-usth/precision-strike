// aircraftFx.js — strike-VFX layer 'aircraft' (owner: AIRCRAFT; SPEC.md 1.8, ABILITY_SPEC 7.4, docs/sc2/aircraft.md).
// ============================================================================
// Draws, for each of the ability's five fighters (straight level lanes at 37.5 u, 3 u per tick; the fighter and
// its bomb are drawn exactly where the sim puts them, strikePlan.js):
//   - the string-of-pearls exhaust (SPEC 1.8.1): per engine a row of discrete warm-white puffs, one born
//     every 5 u of flight, left in world space, cooling to light orange; life = 6 pearls' worth of flight,
//     so the trail stays 26–30 u long. A small warm hot spot sits on the nozzles.
//   - the release flare, the drop cue (1.8.2): one anchor at the nozzles 6 ticks (100 ms) before the bomb
//     separates plus two smaller trailing puffs: a 10 u warm yellow-white ball, a 14 x 10 u teardrop with an
//     orange rim, lavender from +250 ms, an irregular cloud, speckled, gone at +580 ms; then twin orange
//     streaks left in world space behind it for 140 ms.
//   - the warp in and out (1.8.3, ABILITY_SPEC 1.1): the fighter is hidden outside its warp window (path
//     unchanged): in at its spawn (800 ms before its impact), out 400 ms after its impact, or where it
//     crosses the frame edge (flying in, it is drawn once its nose is inside the frame); a lavender-white
//     burst where it appears (also where it flies in across the frame edge); blue wingtip glows right after
//     its own impact, and again as glints growing for 4 ticks before it leaves; where it leaves, a cyan
//     sparkle ball with a ragged pink-white cloud behind it, never before its own bomb has hit + 183 ms.
//   - the bomb's look (1.8.4): a dark four-armed star ~20 GIF px across, shrinking to 0.72 x over the last
//     300 -> 100 ms before its impact (GIF f8–f9: 21 x 19 px, f13–f14: 14 x 15 px), tail-on to the camera,
//     with nine soft-edged dark chips (a hub and two per arm), depth-sorted with the column billows; no
//     trail. It is styled while it is in game.bombs (its landed frame included) or game._released.
//   - Draw order: fighters are depth-tested with the strike sprites (a column hides a fighter behind or
//     inside it, its own fresh column included); only in the 100 ms before its own impact is a fighter drawn
//     after the billows and under the glows (OWN_ORDER).
// And darkens the shared fighter and bomb materials toward the GIF's warm dark brown-purple.
//
// Time: everything drawn is a closed form of render time t and per-event constants (the spawn's t0,
// the path's release tick, positions computed once in spawn()). The only history is the sim-time
// nozzle samples taken in step() (SPEC 2.2 rule 5). No Math.random, no wall clock, no GPU resource.
//
// Aircraft timing facts (ABILITY_SPEC 3.4, I-4): a fighter spawned at t0 is drawn at render time t0 + j/60
// exactly where its j-th tick put it, so its path position after j ticks is "time t0 + j/60". It reaches
// the release vertex after path.releaseTick (24) ticks (= ReleaseEvent.t0); its bomb lands after
// aircraft.impactTick (48) ticks (= the release event's impact.t0).
//
// Debug: globalThis.__acfxOff = ['pearls', 'nglow', 'flare', 'streaks', 'warpIn', 'warpOut', 'tips', 'lit', 'lobes', 'plane', 'bomb']
// skips those pieces ('plane' / 'bomb' hide the fighter / bomb meshes) for isolating a piece in captures; read
// every frame, draws only.
// ============================================================================
import { MODE, BATCH, CELL, PIECE, clamp, lerp, sstep, hash, key, keyColor } from './common.js';
import { CRAFT_SCALE } from './timeline.js';
const CK = v => v.map(x => x * CRAFT_SCALE);

export const RAMPS = {};   // PEARL / WARP rows: unused (pearls and flashes are drawn with direct colours)

// ---- model geometry (copied from aircraft.js: layers import only common.js and timeline.js)
// The pearl rows sit at x = ±1.5 u (the model's nozzles are ±2; m3: ±1.6): ~7 GIF px apart at the 37.5 u lane height,
// so the two 2.8 u pearls of a pair stay separate, as the GIF's paired string (rows 6–7 px apart, pearls 5–6 px).
// (all x CRAFT_SCALE: the model is drawn at that size)
const NOZZLES = [CK([1.5, 3, -11]), CK([-1.5, 3, -11])];      // u about the model origin, +z = nose
const NOZZLE_MID = CK([0, 3, -11]);
const WINGTIPS = [CK([14, -2.2, -9.3]), CK([-14, -2.2, -9.3])];
const MODEL_SCALE = 10;                               // bomb.js / aircraft.js
const TICK_HZ = 60;

// Draw order. Fighters are depth-tested with the strike sprites (renderOrder below the sprite batches' 2 / 20 / 21 /
// 22), so a column in front of a fighter covers it (GIF f44–f46: F3 half hidden behind S2's column). That holds over
// its own strike too: at its impact a fighter is PAST_AIM past the aim at ALTITUDE (strikePlan.js), at the top of its
// own column, so from the impact frame on the billows nearer the camera cover it and the fresh white column stays
// unbroken (GIF S2–S4: no fighter over the new flash; F1 shows above and beside S1's top). Only in the last OWN_WIN s
// before its impact is it drawn after the VOLUME billows (20) and before the GLOW / SPARK batches (21 / 22), so an
// older column's billows do not swallow it there. The shared fighter materials sit in the transparent list
// (opacity 1: the same pixels) so renderOrder can interleave them with the sprite batches. Restored in disable().
// Debug: globalThis.__acfxOnTop = true draws every fighter over everything (round 5's order; read every frame).
const OWN_ORDER = 20.5, OWN_WIN = [-0.1, 0], TOP_ORDER = 23;   // [from, to) s about its impact; to = 0: never over its own fire

// ---- tunables (SPEC 1.8; GIF measurements in docs/sc2/gif_aircraft.md §4–6)
// The fighters' shared materials (GIF f0–f1 over sand: silhouette mean (50–51, 39–40, 35–36), 65 % below lum 50, a
// sunlit upper wing ~(100, 83, 76), purple-grey panel lines, no cyan): a warm brown-violet diffuse (R:G:B ~ 1 : 0.8 :
// 0.72) and purple-grey team-colour panels (blue never above red).
// lit: over its own strike a fighter is lit by its fire (GIF f16–f19: F1 reads (93–98, 64–69, 55–59) over the
// column's glow, only 54–118 px of its box below lum 50): its meshes swap to a pre-built clone of the shared
// material with a brighter, warmer diffuse (same shader program, made at init), full from lit[0] to lit[1] s after
// its impact, half to lit[2] s.
const FIGHTER = { rgb: [0.88, 0.71, 0.66], panel: [0.36, 0.29, 0.33], litRgb: [[1.3, 1.0, 0.88], [1.85, 1.38, 1.18]], lit: [-0.03, 0.17, 0.27] };
const BOMB_SCALE = 1.8;                               // the SC2 bomb reads 1.8x our OBJ
const BOMB_TILT = 0.45;                               // nose direction = view ray + this much straight down (normalised)
// the bomb's four arms (GIF f8–f9: a 21–24 px dark four-armed star, arms ~6–8 px wide at the hub and tapering, the
// gaps between them at floor brightness, mean (57, 41, 31)): a hub chip and two chips per arm (`arm`: [out, radius]
// in u at scale 1, the outer one smaller), each a soft SMOKE skirt (fbm rim) under a crisp ROCK chip, alpha-over, in
// the VOLUME batch so they sort with the column billows (a bomb falling behind an older column is covered by it, as
// the mesh is). The hub is darker (the GIF's darkest core is (34, 17, 0)).
// pull: 5 u toward the camera near the ground (clear of the whole tail-on mesh, 9.6 u deep at full size, so the
// bomb reads on its aim point), 1.5 u while the drawn bomb is higher than highY (it falls past older columns
// there). While the bomb is still within a few u of its own fighter the pull ramps down further (near: [d0, d1] u,
// drawn distance), so the fighter hides the chips as it hides the mesh.
// size: the whole bomb (mesh and chips) is `size` x its scale-1 look until `shrinkAt[0]` s before its impact, then
// eases to size x shrink by `shrinkAt[1]` s before it (GIF: 21 x 19 px at f8–f9, 14 x 15 px at f13–f14).
const LOBES = { rgb: [0.22, 0.16, 0.12], hubK: 0.72, centre: 1.75, arm: [[2.05, 1.3], [3.55, 0.95]], finZ: -1.8, pull: 5, polyD: 0.64, pullMin: 0.3, near: [6, 14],
                pullHigh: 1.5, highY: [6, 10], core: 0.72, skirt: 1.0, skirtD: 0.7, skirtA: 0.85, size: 1.0, shrink: 0.72, shrinkAt: [0.3, 0.1] };
// The warp window (ABILITY_SPEC 1.1, 7.4). With the lane's releaseTick 24 and impactTick 48: warp-in at the spawn
// (I_k − 48 ticks), warp-out 48 ticks after the release (I_k + 24), then the frame-edge rule below.
const WARP = {
    inLead: 24,        // ticks of flight before the release vertex (0.4 s): the spawn
    outMin: 48,        // ticks after the release vertex (0.8 s) ...
    afterImpact: 11,   // ...and never before its own bomb has hit + 183 ms (GIF F1: the departure sparkle from f20, +160 ms) ...
    hideLag: 5,        // the fighter stays drawn this many ticks after its departure sparkle fires (GIF F1: sparkle f20, fighter gone f22–f23)
    outMax: 72,        // ...but never more than 1.2 s after the release
    // On screen (the render camera, at the fighter's first update): if the warp-in point is outside the view,
    // the fighter warps in where it first enters the view instead (GIF: arrivals flash at the frame edge), but
    // at least minLead ticks before the release; likewise it warps out where it leaves the view, but at least
    // minLag ticks after the release. Only ever shortens the window, and only off screen, so everything the
    // camera sees of the run is shown. A fighter whose release is off screen flies in from the edge (warping in
    // after the release would show its bomb falling before it); its burst then fires where it crosses the frame
    // edge, half cut by the edge as the GIF's F3 and F5 arrivals are.
    // out: the sparkle's centre stays ~26 GIF px inside the frame, so it shows whole (GIF F3 f60–f64: centre 27 px from the top;
    // F1 f22–f24: the pink cloud ~30 px, its cyan ball ~15 px from the top)
    minLead: 6, minLag: 30, edge: [0.95, 0.93, 0.93, 0.84],   // NDC |x|, |y| inside which "on screen" holds: in, out
    burstEdge: 0.97,   // an edge burst fires when its centre (WARP_IN.behind u aft of the nozzles) is this far inside the frame (NDC)
    // A fighter that flies in across the frame edge and is on screen by the release − minLead is drawn from the tick
    // its nose (this many u ahead of the model origin: the OBJ nose at z 1.05 x scale 10) is inside the frame, not
    // from the tick its centre is `edge` inside: it slides in over the edge as the GIF's do (F1 at −640 ms, f000).
    nose: 10.5 * CRAFT_SCALE,
    // A fighter still in view at its warp-out flies on to the frame edge and warps out there, if it gets there within
    // edgeMore ticks (GIF: fighters leave off the frame edge 240–480 ms after their own impact); else it warps out in view.
    // 12, not 18: with 18 three fighters (F2, F3, F4) are drawn at once at tick 182 in the default view; with 12 never
    // more than two (ABILITY_SPEC 1.2, 7.4). A fighter is drawn at most to j = 72 + edgeMore + hideLag = 89.
    edgeMore: 12,
};
const PEARL = {
    step: 5.0,         // u of nozzle travel per pearl (GIF: 12–15 px = 5–6 u apart)
    count: 6.5,        // life = count * step / speed: 5 bright + 1 fading pearl behind the nozzle glow at any speed ...
    lifeMin: 0.12, lifeMax: 0.23,   // ... clamped (s)
    drift: 1.5,        // u aft over the life
    // mostly alpha-over: warm white over bare floor, still visible over soot. Young pearls (< 100 ms nominal) hide
    // more of the floor (0.85), so warm sand / pavement no longer tints their warm-white cores peach (refine round 4)
    cover: [[0, 0.85], [100, 0.85], [165, 0.6]],
    // colour keys in nominal ms: a pearl's age is scaled to a 230 ms life before the keys are read.
    // displayed core = c + (1 - cover) * floor (+ the halo); the GIF's pearl centres are (233–242, 208–221, 165–184)
    // young values are held flat to youngMs and ease to the cooling ones by coolMs (refine round 5: 3 full pairs)
    youngMs: 100, coolMs: 165,
    rgb: [[0, 0.815, 0.75, 0.61], [100, 0.815, 0.75, 0.61], [165, 0.69, 0.59, 0.45], [190, 0.64, 0.51, 0.38], [230, 0.56, 0.41, 0.29]],
    core: [2.8, 4.4],  // visible core diameter clamp (u): 0.5 x step, at least 2.8 (GIF pairs 5–6 x 6–7 px)
    heatK: 0.45,       // the PEARL cell's heat channel: hot centre x1, core edge ~x0.85, halo ring ~x0.75
    a: [[0, 1], [115, 1], [145, 0.92], [180, 0.72], [210, 0.45], [230, 0]],
    // a faint additive warm halo round each pearl (the rims read yellow-orange); fainter on young pearls
    halo: 2.6, haloA: [[0, 0.35], [100, 0.35], [165, 0.5]], haloRgb: [[0, 0.50, 0.33, 0.15], [130, 0.48, 0.28, 0.11], [230, 0.36, 0.19, 0.06]],
    // the white-hot centre of a young pearl: additive GLOW, w = hotW x core, full to youngMs, gone at coolMs (nominal)
    hotW: 1.7, hotRgb: [0.40, 0.38, 0.33],
};
// the warm hot spot on the nozzles (GIF f74/f75: a 15 x 12 px, 64–68 px glow ahead of the first pair). SPEC's
// 4.2 → 6.6 → 1.4 u, scaled 0.9x (round 4's 1.33x read 96–158 px with the first pearls on it).
// The two engines' glows sit closer together than the pearl rows (x = ±spread u), so they merge into one hot spot as the GIF's.
const NGLOW = { rate: 10, life: [0.25, 0.35], size: [[0, 3.8], [0.4, 5.9], [1, 1.3]], a: [[0, 0.4], [0.35, 1], [1, 0]], rgb: [0.85, 0.66, 0.40], spread: 0.6 };
const NGLOW_AT = [[NGLOW.spread * CRAFT_SCALE, NOZZLES[0][1], NOZZLES[0][2]], [-NGLOW.spread * CRAFT_SCALE, NOZZLES[1][1], NOZZLES[1][2]]];
// Release flare (GIF F1 f4–f16, measured in docs/sc2/aircraft.md "Refine round 3"). Puff 0 = the anchor
// (nozzle midpoint at release tick − lead), puffs 1, 2 = the nozzle midpoint one and two ticks later
// (3 u and 6 u ahead at 3 u per tick), smaller: a ~10 u ball at once, a teardrop ~13 x 10 u (round end aft) by
// +60 ms, all left where they were born. A warm yellow-white ball, alpha-over to +160 ms, lavender from +250 ms
// (then additive), an irregular lavender cloud, speckled from +300 ms, gone at +580 ms (refine round 6: warmer and
// longer, after GIF F5 f81–f87; no sparkle rays).
const FLARE = {
    lead: 6,           // ticks before the release
    life: 580,         // ms
    scale: [1, 0.85, 0.7],                            // puff i's size factor (the later puffs poke out forward: a teardrop)
    // white-hot core: the analytic soft disc (alpha > 0.5 inside ~0.57 w), alpha-over while white (the orange rim
    // under it never tints it), cooling to lavender while it hands over to the cloud
    coreW: [[0, 10.5], [80, 12.5], [180, 13.5]],
    // warm yellow-white for its first 160 ms (GIF F5 f81–f83: (225–229, 197–207, 149–165)), lavender only from
    // ~250 ms (GIF F1 f9: lavender at ~240 ms); the HDR part is a white-hot centre that clips over the warm rim
    rgb: [[0, 1.5, 1.32, 1.0], [60, 1.3, 1.12, 0.84], [160, 0.95, 0.82, 0.62], [250, 0.81, 0.84, 0.93]],
    a: [[0, 1], [160, 1], [230, 0.5], [280, 0.15], [320, 0]],
    cover: [[0, 1], [160, 1], [240, 0.35]],
    // the orange rim: a larger alpha-over GLOW under the core, shifted aft (GIF f5–f7: rim 3–5 px), gone by +190 ms
    rimW: [[0, 16.5], [80, 19], [240, 20]], rim: [0.98, 0.58, 0.27], rimA: [[0, 0.95], [120, 0.8], [240, 0]], rimBack: 2.2,
    // the lavender cloud (GIF f7–f11: an irregular 30–40 x 25–33 px blob, (202, 204, 230)): soft SMOKE puffs
    // spread over the teardrop, a glow that hides part of the floor; their faint skirts erode a little as it fades
    cloud: 4, cloudW: [7.5, 9.5], cloudA: [[150, 0], [240, 0.6], [320, 0.5], [420, 0.26], [530, 0.06], [575, 0]], cloudCover: 0.6,
    cloudErode: [[280, 0], [520, 0.3]],
    lavRgb: [0.66, 0.69, 0.90],
    // then speckled (GIF f10–f16: 25 x 20 px of lavender speckle, faint by f16): the FUME flipbook's last frames
    speck: 3, speckW: [8.5, 10.5], speckA: [[230, 0], [310, 0.36], [440, 0.26], [580, 0]], speckCover: 0.8,
    speckRgb: [0.72, 0.80, 1.15],   // over the floor's 40 % left: GIF (186, 189, 218) over its grey floor
    speckFrame: [[230, 22], [560, 29.5]],
    // twin orange streaks (GIF F5 f84–f86: two parallel streaks 20–25 px long, 3–4 px wide, (200–230, 100–155, 60–90),
    // left behind the ball where the pearls were): one per engine, from streakBack u behind the engine's position at the
    // flare's anchor tick, streakLen u further aft, left in world space; shown `lead` ticks after the flare starts, for
    // streakMs: a GLOW cell stretched along the track (a soft-ended bar, like stretched pearls), mostly alpha-over so it
    // reads orange over sand too. streakW is the sprite width (the GLOW cell's bright core is about 0.45 of it).
    streakMs: 140, streakLen: 10, streakW: 3.6, streakBack: 3 * CRAFT_SCALE, streakA: 0.85, streakCover: 0.55, streakRgb: [0.95, 0.55, 0.30],
};
const LAV = [0.81, 0.84, 0.93];
// arrival burst (GIF F5 f72–f75, burst only: 204–227 px lum >= 195, (221–225, 216–219, 226–229): a diffuse lavender
// spray of thin arcs left behind the fighter). Centred `behind` u aft of the nozzle midpoint, clear of the hot spot.
// The halo is lavender and mostly alpha-over, the core only just HDR, the star and rays faint (glowA), the WARP-cell
// arcs strong (arcK).
const WARP_IN = { ms: 400, w: 17, rays: [6, 10], rayLen: [5, 7.5], coreW: 0.5, core: [1.1, 1.1, 1.25], lav: [0.80, 0.83, 0.95], halo: [0.62, 0.71, 1.08],
                  haloW: 1.45, haloA: 0.42, glowA: 0.4, glowCover: 0.8, rayK: 1.15, arcK: 1.5, behind: 8 * CRAFT_SCALE };
// wingtip glows (GIF F1 f17–f19, +40 … +120 ms after its own impact: two 8–10 px blue-violet glows on the wingtips,
// growing until the departure sparkle bursts out of them at f20):
//  - the flash: from ms[0] to ms[1] ms after the fighter's own impact, w[0] -> w[1] u, alpha 1 -> 0;
//  - the departure glints: from `lead` ticks before its warp-out star (wherever the frame-edge rule puts it), growing
//    leadW[0] -> leadW[1] u and brightening leadA[0] -> 1, turning cyan (WARP_OUT.cyan) as the star's cyan ball takes
//    over; they fade over leadFade ms after the star fires. The left-wing glint is the larger (GIF f18–f19: the left
//    one grows into the cyan ball), the right one rightK x its size.
const TIPS = { ms: [40, 160], w: [9, 4], rgb: [0.55, 0.65, 1.05], lead: 4, leadW: [5, 11], leadA: [0.55, 1], leadFade: 60, rightK: 0.7 };
// warp-out (GIF F1 f20–f28, F3 f58–f70): a saturated cyan sparkle ball (bluest (91, 176, 215), ~25 px) ahead of a
// ragged, vertically stretched pink-white sparkle cloud (242, 215, 239), 40 x 50 px at its largest, soft edges, no
// rim line. Both stay where they were born. Cyan: a `cyanW` u ball (HDR cyanK x `cyan`, a soft halo, 6–10 short
// radial sparkle streaks) up-left of it, on the left-wing side. Cloud: `w` u, growing from
// grow[0] to 1 over grow[1] ms (GIF F1: small at f20, largest at f22, 80 ms later), a pink-white core 0.6 w, 3–4
// SMOKE puffs spread +/-0.35 w (mostly screen-vertical),
// a faint halo, 6–10 ragged rays (rayLen u) at rayA. Full until hold ms, shrinking and fading out by ms.
const WARP_OUT = { ms: 420, hold: 320, w: 21, grow: [0.7, 80], rays: [6, 10], rayLen: [5.5, 12], rayA: 0.9, puffA: 0.42,
                   core: [1.0, 0.92, 0.98], halo: [0.78, 0.70, 0.84], haloW: 1.3, haloA: 0.3, fuzz: [0.84, 0.80, 0.92], puffs: [3, 4],
                   speck: [0.95, 0.88, 1.05],
                   cyan: [0.36, 0.69, 0.84], cyanK: 1.05, cyanW: 12, ahead: 4, cyanLeft: 6, cyanUp: 3, cyanRays: [6, 10], cyanRay: [3, 5.5],
                   cyanLite: [0.64, 0.84, 0.92] };


export function createLayer(ctx) {
    const { THREE, game, sprites } = ctx;
    const S = sprites.spec(), DEF = sprites.spec();
    const planes = [];      // per aircraft (spawn)
    const bombs = [];       // per bomb (release)
    let nPut = 0;
    const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
    const _nose = new THREE.Vector3(0, 0, 1);
    const _c = { r: 0, g: 0, b: 0 }, _c2 = { r: 0, g: 0, b: 0 };
    const camR = { x: 1, y: 0, z: 0 }, camU = { x: 0, y: 1, z: 0 }, camPos = { x: 0, y: 300, z: 300 };
    let off = null;   // debug: pieces to skip

    // ---------------------------------------------------------------- materials (cosmetic, restored in disable)
    const mats = [];
    const litOf = new Map();   // shared fighter material -> its lit clones [half, full]
    try {
        const seen = new Set();
        const planeMats = [];
        for (const tpl of Object.values(game.assets?.planes || {})) tpl.traverse(o => { if (o.isMesh && o.material && !seen.has(o.material)) { seen.add(o.material); planeMats.push(o.material); } });
        for (const m of planeMats) {
            // the team colour lives in onBeforeCompile's closure: run it on a dummy shader to get the Color object
            let tc = null;
            if (typeof m.onBeforeCompile === 'function') {
                const fake = { uniforms: {}, vertexShader: '', fragmentShader: '#include <map_fragment>\n#include <normal_fragment_maps>' };
                try { m.onBeforeCompile(fake, ctx.renderer); tc = fake.uniforms.teamColor?.value || null; } catch (e) { tc = null; }
            }
            mats.push({ m, color: m.color?.clone(), emissiveIntensity: m.emissiveIntensity, tc, tcOld: tc ? tc.clone() : null, transparent: m.transparent });
            // the lit clones (half, full): the same shader (onBeforeCompile and the cache key copied), other uniforms
            if (m.color && m.isMeshStandardMaterial) {
                const lit = FIGHTER.litRgb.map(c => {
                    const q = m.clone();
                    q.onBeforeCompile = m.onBeforeCompile; q.customProgramCacheKey = m.customProgramCacheKey;
                    q.color.setRGB(c[0], c[1], c[2]); q.transparent = true; q.emissiveIntensity = 0.12;
                    return q;
                });
                litOf.set(m, lit);
            }
        }
        const bseen = new Set();
        game.assets?.bomb?.traverse(o => { if (o.isMesh && o.material && !bseen.has(o.material)) { bseen.add(o.material); mats.push({ m: o.material, color: o.material.color?.clone(), bomb: true, metalness: o.material.metalness, roughness: o.material.roughness }); } });
    } catch (e) { /* materials stay as they are */ }
    function darken(on) {
        for (const r of mats) {
            const m = r.m;
            if (r.bomb) {
                if (!r.color) continue;
                if (on) { m.color.setRGB(0.10, 0.075, 0.06); m.metalness = 0.05; m.roughness = 0.92; }   // matte: no bright tail-cone highlight in the star's hub
                else { m.color.copy(r.color); m.metalness = r.metalness; m.roughness = r.roughness; }
                continue;
            }
            if (r.color) { if (on) m.color.setRGB(FIGHTER.rgb[0], FIGHTER.rgb[1], FIGHTER.rgb[2]); else m.color.copy(r.color); }
            m.transparent = on ? true : r.transparent;   // in the transparent list, so renderOrder interleaves it with the sprites (OWN_ORDER)
            if (r.emissiveIntensity !== undefined) m.emissiveIntensity = on ? 0.12 : r.emissiveIntensity;
            // the team-colour panels: a purple-grey instead of the team colour (0x00aaff read as a teal rim)
            if (r.tc) { if (on) r.tc.setRGB(FIGHTER.panel[0], FIGHTER.panel[1], FIGHTER.panel[2]); else r.tc.copy(r.tcOld); }
        }
    }
    let darkened = false;
    function setDark(on) { if (on !== darkened) { darkened = on; darken(on); } }
    setDark(true);

    // ---------------------------------------------------------------- sprite helpers (no garbage)
    function reset() { for (const k in DEF) S[k] = DEF[k]; }
    const hdrK = v => (ctx.hdr ? v : 1 + 0.3 * (v - 1));
    function bb(batch, cell, x, y, z, w, r, g, b, a, rot = 0, cover = 0, frames = 1, frame = 0) {
        reset();
        S.x = x; S.y = y; S.z = z; S.w = w; S.mode = MODE.BILLBOARD; S.rot = rot;
        S.cell = cell; S.frames = frames; S.frame = frame;
        S.r = r; S.g = g; S.b = b; S.a = a; S.cover = cover;
        if (sprites.put(batch, S)) nPut++;
    }
    // AXIS sprite from foot (x, y, z) along unit (dx, dy, dz) for length h, width w
    function ray(batch, cell, x, y, z, dx, dy, dz, h, w, r, g, b, a) {
        reset();
        S.x = x + dx * h * 0.5; S.y = y + dy * h * 0.5; S.z = z + dz * h * 0.5;
        S.w = w; S.h = h; S.mode = MODE.AXIS; S.ax = dx; S.ay = dy; S.az = dz;
        S.cell = cell; S.r = r; S.g = g; S.b = b; S.a = a; S.cover = 0;
        if (sprites.put(batch, S)) nPut++;
    }
    const skip = name => off !== null && off.includes(name);

    // world point of a model-space offset on an object (Object3D or {pos, quat})
    function modelPoint(pos, quat, off3, out) {
        _v.set(off3[0], off3[1], off3[2]).applyQuaternion(quat);
        out.x = pos.x + _v.x; out.y = pos.y + _v.y; out.z = pos.z + _v.z;
        return out;
    }

    // ---------------------------------------------------------------- per aircraft
    const RING = 32;   // nozzle samples kept (0.53 s; a pearl needs 0.25 s)
    function makePlane(ev) {
        const a = ev.aircraft, path = a.path, rt = path.releaseTick;
        // the lane's exact positions per tick, from a fresh copy of the aircraft's own mover (LaneMover, pure): the
        // window, the flare, the bursts and the pearls' clock all follow the fighter as the sim flies it
        const M = a.mover.constructor;
        const m = new M(path.points, path.speed, path.releaseIndex);
        const outMax = path.outMax ?? WARP.outMax, inLead = path.inLead ?? WARP.inLead;   // a dropProfiles lane sets its own
        let maxT = rt + outMax + 2;
        const track = new Float32Array((maxT + 1) * 3), p = { x: 0, y: 0, z: 0 };
        const dist = new Float64Array(maxT + 1);   // flight distance after j ticks (the pearls' clock)
        const fall = Number.isFinite(a.impactTick) ? a.impactTick - rt : 0;   // ticks from the release to the impact (24)
        m.position(p); track[0] = p.x; track[1] = p.y; track[2] = p.z;
        let px = p.x, py = p.y, pz = p.z;
        for (let j = 1; j <= maxT; j++) {
            m.step();
            if (m.done) { maxT = j - 1; break; }
            m.position(p);
            track[j * 3] = p.x; track[j * 3 + 1] = p.y; track[j * 3 + 2] = p.z;
            dist[j] = dist[j - 1] + Math.hypot(p.x - px, p.y - py, p.z - pz);
            px = p.x; py = p.y; pz = p.z;
        }
        const jIn0 = clamp(Math.round(rt - inLead), 0, rt);
        let outAfter = WARP.outMin;
        if (fall > 0) outAfter = Math.max(outAfter, fall + WARP.afterImpact);
        const jOut0 = clamp(rt + Math.min(outAfter, outMax), rt + 1, maxT);
        // the drop cue's anchor tick: `lead` ticks (100 ms) before the release
        const jA = rt - FLARE.lead;
        const jS = jA + FLARE.lead;   // the twin streaks: `lead` ticks after the flare starts (the release)
        const rec = {
            ev, a, seed: ev.seed, t0: ev.t0, rt, jIn0, jOut0, track, dist, maxT, jA,
            tStreak: ev.t0 + jS / TICK_HZ, streak: [],
            tImp: fall > 0 ? ev.t0 + (rt + fall) / TICK_HZ : Infinity,   // its own bomb's impact
            jHit: fall > 0 ? Math.min(rt + fall + WARP.afterImpact, jOut0) : 0,   // the star never fires before this tick
            tRel: ev.t0 + rt / TICK_HZ,
            ring: new Float64Array(RING * 10).fill(NaN),   // [j, n0xyz, n1xyz, fwdxyz]
            lastJ: -1, alive: true, soundIn: false, soundOut: false, camSet: false,
            inPos: {}, outPos: {}, outDir: {},
            flare: [],
        };
        applyWindow(rec, ctx.camera);   // provisional; redone with the render camera at the first update()
        // the draw order (OWN_ORDER): every model mesh with its own renderOrder, not the (hidden) legacy flames
        rec.orders = []; rec.orderNow = -1;
        a.object.traverse(o => { if (o.isMesh && o !== a.flameGlow && o !== a.flameCore) rec.orders.push(o, o.renderOrder); });
        // the lit swap (FIGHTER.lit): each mesh's own material, restored when the light is off and in disable()
        rec.mats = []; rec.litNow = 0;
        a.object.traverse(o => { if (o.isMesh && litOf.has(o.material)) rec.mats.push(o, o.material); });
        // the twin streaks' feet: streakBack u behind the nozzles at the anchor tick jA (wings level), in world space
        if (jA >= 0 && jA <= maxT) {
            const c = trackPoint(track, jA, maxT, {}), f = trackDir(track, jA, maxT, {}), up = upOf(f);
            const h = Math.hypot(f.x, f.z) || 1, sx = f.z / h, sz = -f.x / h, bk = nzBack => nzBack - FLARE.streakBack;   // the model's +x (wings level)
            for (const nz of NOZZLES) rec.streak.push({ x: c.x + sx * nz[0] + up.x * nz[1] + f.x * bk(nz[2]), y: c.y + up.y * nz[1] + f.y * bk(nz[2]),
                                                        z: c.z + sz * nz[0] + up.z * nz[1] + f.z * bk(nz[2]), fx: f.x, fy: f.y, fz: f.z });
        }
        // flare puffs: the nozzle midpoint at ticks jA ... jA + 2, from the path (wings level there)
        for (let k = 0; k < FLARE.scale.length; k++) {
            const j = jA + k;
            if (j < 0) continue;
            const c = trackPoint(track, j, maxT, {}), f = trackDir(track, j, maxT, {});
            const up = upOf(f);
            rec.flare.push({ k, tb: ev.t0 + j / TICK_HZ, x: c.x + up.x * NOZZLE_MID[1] + f.x * NOZZLE_MID[2],
                             y: c.y + up.y * NOZZLE_MID[1] + f.y * NOZZLE_MID[2], z: c.z + up.z * NOZZLE_MID[1] + f.z * NOZZLE_MID[2],
                             fx: f.x, fy: f.y, fz: f.z });
        }
        sample(rec, 0);   // the spawn pose = tick 0
        return rec;
    }
    // The warp window for camera `cam` (see WARP). Sets jIn, jOut, the burst tick and the derived times.
    function applyWindow(rec, cam) {
        const { rt, track, maxT } = rec;
        let jIn = rec.jIn0, jOut = rec.jOut0, jBurst = jIn;
        if (cam) {
            cam.updateMatrixWorld();
            cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
            const seenAt = (x, y, z, ex, ey) => {
                _v.set(x, y, z).project(cam);
                return _v.z > -1 && _v.z < 1 && Math.abs(_v.x) < ex && Math.abs(_v.y) < ey;
            };
            const seen = (j, ex, ey) => seenAt(track[j * 3], track[j * 3 + 1], track[j * 3 + 2], ex, ey);
            const burstSeen = (j, e) => { burstAt(rec, j, _bp); return seenAt(_bp.x, _bp.y, _bp.z, e, e); };
            const noseSeen = j => {
                trackPoint(track, j, maxT, _np); trackDir(track, j, maxT, _nf);
                return seenAt(_np.x + _nf.x * WARP.nose, _np.y + _nf.y * WARP.nose, _np.z + _nf.z * WARP.nose, 1, 1);
            };
            const [ix, iy, ox, oy] = WARP.edge;
            if (!seen(jIn, ix, iy)) {
                jBurst = -1;
                for (let j = jIn + 1; j <= rt - WARP.minLead; j++) if (seen(j, ix, iy)) {
                    // the burst where its centre is in view (as before); the fighter itself is drawn from the tick its
                    // nose crosses the frame edge, so it slides in across the edge (GIF f000: F1 in view with its pearls)
                    jBurst = j;
                    let jN = j;
                    while (jN - 1 >= rec.jIn0 && noseSeen(jN - 1)) jN--;
                    jIn = jN;
                    break;
                }
                // still off screen: it flies in from beyond the frame; flash where it crosses the frame edge (when the
                // burst's centre, behind the fighter, is just inside the edge: partly cut, clear of the hull)
                if (jBurst < 0) for (let j = jIn + 1; j < jOut; j++) if (burstSeen(j, WARP.burstEdge)) { jBurst = j; break; }
                if (jBurst < 0) jBurst = jIn;   // never in this view (a camera that moves, e.g. a follow cam): at the warp-in point
            }
            if (!seen(jOut, ox, oy)) { for (let j = jOut - 1; j >= rt + WARP.minLag; j--) if (seen(j, ox, oy)) { jOut = j; break; } }
            else {
                const jHit = Math.max(jOut, rec.jHit);
                for (let j = jHit + 1; j <= Math.min(jHit + WARP.edgeMore, maxT); j++) if (!seen(j, ox, oy)) { jOut = j - 1; break; }
            }
        }
        // a fighter that leaves the frame before its bomb has hit + 267 ms flies on off screen; its star then
        // fires at the point where it left, at that time (GIF F1: the star follows the impact flash)
        const jStar = Math.max(jOut, rec.jHit);
        trackPoint(track, jOut, maxT, rec.outPos); trackDir(track, jOut, maxT, rec.outDir);
        jOut = jStar;
        rec.jIn = jIn; rec.jOut = jOut; rec.jBurst = jBurst;
        rec.tIn = rec.t0 + jIn / TICK_HZ; rec.tOut = rec.t0 + jOut / TICK_HZ;
        rec.tGlint = rec.tOut - TIPS.lead / TICK_HZ;   // the departure glints lead into the star (TIPS)
        rec.tHide = rec.t0 + Math.min(jOut + WARP.hideLag, maxT) / TICK_HZ;   // the fighter flies on a little past its sparkle
        rec.tBurst = jBurst >= 0 ? rec.t0 + jBurst / TICK_HZ : -1;
        if (jBurst >= 0) burstAt(rec, jBurst, rec.inPos);
        rec.tEnd = rec.tOut + WARP_OUT.ms / 1000 + 0.05;
    }
    // the arrival burst's centre for warp-in tick j: WARP_IN.behind u aft of the nozzle midpoint (wings level)
    const _bp = { x: 0, y: 0, z: 0 }, _bf = { x: 0, y: 0, z: 0 }, _np = { x: 0, y: 0, z: 0 }, _nf = { x: 0, y: 0, z: 0 };
    function burstAt(rec, j, out) {
        trackPoint(rec.track, j, rec.maxT, out); trackDir(rec.track, j, rec.maxT, _bf);
        const up = upOf(_bf), bk = WARP_IN.behind - NOZZLE_MID[2];
        out.x += up.x * NOZZLE_MID[1] - _bf.x * bk; out.y += up.y * NOZZLE_MID[1] - _bf.y * bk; out.z += up.z * NOZZLE_MID[1] - _bf.z * bk;
        out.fx = _bf.x; out.fy = _bf.y; out.fz = _bf.z;
        return out;
    }
    function trackPoint(track, j, maxT, out) {
        j = clamp(j, 0, maxT);
        out.x = track[j * 3]; out.y = track[j * 3 + 1]; out.z = track[j * 3 + 2];
        return out;
    }
    function trackDir(track, j, maxT, out) {
        const j0 = clamp(j - 1, 0, maxT - 1), j1 = j0 + 1;
        const dx = track[j1 * 3] - track[j0 * 3], dy = track[j1 * 3 + 1] - track[j0 * 3 + 1], dz = track[j1 * 3 + 2] - track[j0 * 3 + 2];
        const L = Math.hypot(dx, dy, dz) || 1;
        out.x = dx / L; out.y = dy / L; out.z = dz / L;
        return out;
    }
    // the model's up for a nose direction f with wings level
    function upOf(f) {
        const h = Math.hypot(f.x, f.z);
        if (h < 1e-6) return { x: 0, y: 0, z: 1 };
        // up = side x f, side = normalize(f x worldUp)
        const sx = -f.z / h, sz = f.x / h;   // (f x up) normalised, y = 0
        return { x: -sz * f.y, y: sz * f.x - sx * f.z, z: sx * f.y };
    }
    // flight distance at tick-float jf, and its inverse (dist is non-decreasing)
    function distAt(rec, jf) {
        const D = rec.dist, n = rec.maxT;
        if (jf <= 0) return 0;
        if (jf >= n) return D[n];
        const j = Math.floor(jf);
        return D[j] + (D[j + 1] - D[j]) * (jf - j);
    }
    function tickAt(rec, s) {
        const D = rec.dist;
        let lo = 0, hi = rec.maxT;
        if (s <= 0) return 0;
        if (s >= D[hi]) return hi;
        while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (D[mid] <= s) lo = mid; else hi = mid; }
        const d = D[hi] - D[lo];
        return lo + (d > 1e-9 ? (s - D[lo]) / d : 0);
    }

    // nozzle sample of the aircraft's current tick (state at time t0 + j/60)
    function sample(rec, j) {
        const a = rec.a, o = (j % RING) * 10, R = rec.ring;
        R[o] = j;
        for (let e = 0; e < 2; e++) {
            modelPoint(a.pos, a.quat, NOZZLES[e], _w);
            R[o + 1 + e * 3] = _w.x; R[o + 2 + e * 3] = _w.y; R[o + 3 + e * 3] = _w.z;
        }
        _v.copy(_nose).applyQuaternion(a.quat);
        R[o + 7] = _v.x; R[o + 8] = _v.y; R[o + 9] = _v.z;
        rec.lastJ = j;
    }
    // offset of tick j's sample in the ring, or -1
    function slot(rec, j) {
        if (j < 0 || j > rec.lastJ) return -1;
        const o = (j % RING) * 10;
        return rec.ring[o] === j ? o : -1;
    }

    function safeSound(fn, ...args) {
        try { const s = game.sound; if (s && typeof s[fn] === 'function') s[fn](...args); } catch (e) { /* sound never breaks the layer */ }
    }

    // ---------------------------------------------------------------- drawing
    const _p2 = { x: 0, y: 0, z: 0 };

    function drawPearls(rec, t, lodK) {
        const t0 = rec.t0, jNow = (t - t0) * TICK_HZ, step = PEARL.step;
        const k0 = Math.ceil(distAt(rec, jNow - PEARL.lifeMax * TICK_HZ) / step - 1e-9);
        const k1 = Math.floor(distAt(rec, jNow) / step + 1e-9);
        const core = clamp(0.5 * step, PEARL.core[0], PEARL.core[1]);   // SPEC 1.8.1: visible core = half the spacing
        const w = core / 0.3 * lodK, hw = core * PEARL.halo * lodK, cw = core * PEARL.hotW * lodK;
        const D = rec.dist, R = rec.ring;
        for (let k = Math.max(k0, 1); k <= k1; k++) {
            const jf = tickAt(rec, k * step), tb = t0 + jf / TICK_HZ, age = t - tb;
            // the window in ticks, with a tolerance: a pearl born on the warp-in or warp-out tick itself (every 5th
            // tick at 3 u per tick) is drawn, whatever the last bits of the replayed track distance are
            if (age < 0 || jf < rec.jIn - 1e-6 || jf > rec.jOut + 1e-6) continue;
            const j = Math.floor(jf), f = jf - j;
            const spd = (D[Math.min(j + 1, rec.maxT)] - D[j]) * TICK_HZ;
            const life = clamp(PEARL.count * step / Math.max(spd, 1), PEARL.lifeMin, PEARL.lifeMax);
            if (age >= life) continue;
            const o0 = slot(rec, j);
            if (o0 < 0) continue;
            let o1 = slot(rec, j + 1);
            if (o1 < 0) o1 = o0;
            const u = age / life, ms = u * 230, A = key(PEARL.a, ms);
            keyColor(PEARL.rgb, ms, _c);
            keyColor(PEARL.haloRgb, ms, _c2);
            const fx = lerp(R[o0 + 7], R[o1 + 7], f), fy = lerp(R[o0 + 8], R[o1 + 8], f), fz = lerp(R[o0 + 9], R[o1 + 9], f);
            // the flipbook (it swells, dims and cools over its 8 frames) and the hot centre hold their young look
            // to youngMs, then run out by the end of the life / coolMs
            const yM = PEARL.youngMs, cM = PEARL.coolMs;
            const dr = PEARL.drift * u, frame = ms <= yM ? 0 : Math.min(7, (ms - yM) / (230 - yM) * 8);
            const hot = ms <= yM ? 1 : ms >= cM ? 0 : 1 - (ms - yM) / (cM - yM);
            for (let e = 0; e < 2; e++) {
                const b = 1 + e * 3;
                const x = lerp(R[o0 + b], R[o1 + b], f) - fx * dr, y = lerp(R[o0 + b + 1], R[o1 + b + 1], f) - fy * dr,
                      z = lerp(R[o0 + b + 2], R[o1 + b + 2], f) - fz * dr;
                bb(BATCH.GLOW, CELL.GLOW, x, y, z, hw, _c2.r, _c2.g, _c2.b, A * key(PEARL.haloA, ms), 0, 0);
                reset();
                S.x = x; S.y = y; S.z = z; S.w = w; S.mode = MODE.BILLBOARD;
                S.cell = CELL.PEARL; S.frames = CELL.PEARL_N; S.frame = frame; S.heatK = PEARL.heatK;
                S.r = _c.r; S.g = _c.g; S.b = _c.b; S.a = A; S.cover = key(PEARL.cover, ms);
                if (sprites.put(BATCH.SPARK, S)) nPut++;
                if (hot > 0) bb(BATCH.SPARK, CELL.GLOW, x, y, z, cw, PEARL.hotRgb[0], PEARL.hotRgb[1], PEARL.hotRgb[2], hot, 0, 0);
            }
        }
    }

    function drawNozzleGlow(rec, t, lodK) {
        const o = rec.a.object, t0 = rec.t0;
        if (!o.visible) return;
        _v.copy(_nose).applyQuaternion(o.quaternion);
        const fx = _v.x, fy = _v.y, fz = _v.z;
        for (let e = 0; e < 2; e++) {
            modelPoint(o.position, o.quaternion, NGLOW_AT[e], _p2);
            const kNow = Math.floor((t - t0) * NGLOW.rate - 0.37 * e);
            for (let k = kNow - 4; k <= kNow; k++) {
                const tb = t0 + (k + 0.37 * e) / NGLOW.rate, L = lerp(NGLOW.life[0], NGLOW.life[1], hash(rec.seed, 100 + k * 2 + e));
                const u = (t - tb) / L;
                if (u < 0 || u >= 1 || tb < rec.tIn) continue;
                const w = key(NGLOW.size, u) * lodK, A = key(NGLOW.a, u), back = 0.6 + 2.0 * u;
                bb(BATCH.GLOW, CELL.GLOW, _p2.x - fx * back, _p2.y - fy * back, _p2.z - fz * back, w,
                   NGLOW.rgb[0], NGLOW.rgb[1], NGLOW.rgb[2], A, 0, 0);
            }
        }
    }

    function drawFlare(rec, t, lodK) {
        const fl = rec.flare;
        if (!fl.length || rec.jIn > rec.jA) return;   // it warped in after the flare would start
        const age0 = (t - fl[0].tb) * 1000;
        if (age0 < 0 || age0 > FLARE.life) return;
        const n = fl.length, seed = rec.seed;
        // the orange rim first (alpha-over, under the cores), shifted a little aft
        for (let i = 0; i < n; i++) {
            const P = fl[i], ms = (t - P.tb) * 1000;
            if (ms < 0) continue;
            const ra = key(FLARE.rimA, ms) * (1 - 0.15 * i);
            if (ra < 0.003) continue;
            const w = key(FLARE.rimW, ms) * FLARE.scale[i] * lodK, bk = FLARE.rimBack * FLARE.scale[i];
            bb(BATCH.GLOW, CELL.GLOW, P.x - P.fx * bk, P.y - P.fy * bk, P.z - P.fz * bk, w,
               FLARE.rim[0], FLARE.rim[1], FLARE.rim[2], ra, 0, 0.9);
        }
        // the cores: white-hot and alpha-over, then a lavender glow that still hides part of the floor
        for (let i = 0; i < n; i++) {
            const P = fl[i], ms = (t - P.tb) * 1000;
            if (ms < 0) continue;
            const A = key(FLARE.a, ms) * (i === 0 ? 1 : 0.9);
            if (A < 0.003) continue;
            keyColor(FLARE.rgb, ms, _c);
            bb(BATCH.GLOW, -1, P.x, P.y, P.z, key(FLARE.coreW, ms) * FLARE.scale[i] * lodK,
               hdrK(_c.r), hdrK(_c.g), hdrK(_c.b), A, 0, key(FLARE.cover, ms));
        }
        // the lavender cloud round the teardrop's middle, then its speckled remains, then sparkle rays
        const P = fl[0], half = ctx.lod < 1 ? 0.5 : 1, L = FLARE.lavRgb;
        const sx = -P.fz, sz = P.fx, sh = Math.hypot(sx, sz) || 1;   // side (horizontal)
        const ca = key(FLARE.cloudA, age0);
        if (ca > 0.003) {
            const nC = Math.max(2, Math.round(FLARE.cloud * half)), grow = 0.9 + 0.2 * sstep(70, 400, age0);
            const er = key(FLARE.cloudErode, age0);
            for (let i = 0; i < nC; i++) {
                const along = lerp(-1.5, 4.5, (i + hash(seed, 300 + i * 4)) / nC), side = (hash(seed, 301 + i * 4) * 2 - 1) * 2.2;
                const w = lerp(FLARE.cloudW[0], FLARE.cloudW[1], hash(seed, 303 + i * 4)) * grow * lodK;
                reset();
                S.x = P.x + P.fx * along + sx / sh * side; S.y = P.y + P.fy * along + (hash(seed, 302 + i * 4) * 2 - 1);
                S.z = P.z + P.fz * along + sz / sh * side; S.w = w; S.mode = MODE.BILLBOARD;
                S.rot = hash(seed, 320 + i) * 6.283; S.cell = CELL.SMOKE + ((seed + i) & 3);
                S.r = L[0]; S.g = L[1]; S.b = L[2]; S.a = ca * (0.8 + 0.2 * hash(seed, 304 + i * 4));
                S.cover = FLARE.cloudCover; S.erode = er;
                if (sprites.put(BATCH.GLOW, S)) nPut++;
            }
        }
        const pa = key(FLARE.speckA, age0);
        if (pa > 0.003) {
            const nS = Math.max(1, Math.round(FLARE.speck * half)), fr = key(FLARE.speckFrame, age0);
            for (let i = 0; i < nS; i++) {
                const along = lerp(-1, 4, (i + hash(seed, 330 + i * 4)) / nS), side = (hash(seed, 331 + i * 4) * 2 - 1) * 1.8;
                const w = lerp(FLARE.speckW[0], FLARE.speckW[1], hash(seed, 333 + i * 4)) * lodK;
                reset();
                S.x = P.x + P.fx * along + sx / sh * side; S.y = P.y + P.fy * along;
                S.z = P.z + P.fz * along + sz / sh * side; S.w = w; S.mode = MODE.BILLBOARD;
                S.rot = hash(seed, 335 + i) * 6.283; S.cell = CELL.FUME; S.frames = CELL.FUME_N;
                S.frame = Math.min(CELL.FUME_N - 1, fr + i * 0.6);
                S.r = FLARE.speckRgb[0]; S.g = FLARE.speckRgb[1]; S.b = FLARE.speckRgb[2]; S.a = pa; S.cover = FLARE.speckCover;
                if (sprites.put(BATCH.GLOW, S)) nPut++;
            }
        }
        // (no sparkle rays: the GIF's flare has no star glints)
    }

    // the twin orange streaks: one per engine, from its nozzle at tick jS, streakLen u aft, left in world space
    function drawStreaks(rec, t, lodK) {
        const ms = (t - rec.tStreak) * 1000;
        if (ms < 0 || ms > FLARE.streakMs || !rec.streak.length || rec.jIn > rec.jA) return;
        const A = FLARE.streakA * key([[0, 1], [0.5 * FLARE.streakMs, 0.8], [FLARE.streakMs, 0]], ms), c = FLARE.streakRgb;
        const L = FLARE.streakLen * lodK;
        for (const P of rec.streak) {
            reset();
            S.x = P.x - P.fx * L * 0.5; S.y = P.y - P.fy * L * 0.5; S.z = P.z - P.fz * L * 0.5;
            S.w = FLARE.streakW * lodK; S.h = L * 1.7; S.mode = MODE.AXIS; S.ax = P.fx; S.ay = P.fy; S.az = P.fz;
            S.cell = CELL.GLOW; S.r = c[0]; S.g = c[1]; S.b = c[2]; S.a = A; S.cover = FLARE.streakCover;
            if (sprites.put(BATCH.GLOW, S)) nPut++;
        }
    }

    // a star of n thin rays in the camera plane around (x, y, z)
    function starRays(seed, salt, x, y, z, n, len0, len1, r0, w, r, g, b, A) {
        for (let i = 0; i < n; i++) {
            const ang = (i + 0.5 * hash(seed, salt + i)) / n * 6.2832 + hash(seed, salt + 50) * 6.2832;
            const ca = Math.cos(ang), sa = Math.sin(ang);
            const dx = camR.x * ca + camU.x * sa, dy = camR.y * ca + camU.y * sa, dz = camR.z * ca + camU.z * sa;
            const L = lerp(len0, len1, hash(seed, salt + 100 + i));
            ray(BATCH.GLOW, CELL.RAY, x + dx * r0, y + dy * r0, z + dz * r0, dx, dy, dz, L, w, r, g, b, A * (0.7 + 0.3 * hash(seed, salt + 200 + i)));
        }
    }

    function drawWarpIn(rec, t, lodK) {
        if (rec.tBurst < 0) return;
        const ms = (t - rec.tBurst) * 1000;
        if (ms < 0 || ms > WARP_IN.ms) return;
        // centred WARP_IN.behind u aft of the nozzle midpoint (burstAt), clear of the nozzle hot spot
        const P = rec.inPos, u = ms / WARP_IN.ms, x = P.x, y = P.y, z = P.z;
        const seed = rec.seed, W = WARP_IN.w * lodK, Lv = WARP_IN.lav, gA = WARP_IN.glowA;
        // the lavender halo first, mostly alpha-over so warm sand under it reads bluish (GIF rim (205–213, 212–218, 233–239))
        const Hl = WARP_IN.halo;
        bb(BATCH.GLOW, CELL.GLOW, x, y, z, W * WARP_IN.haloW, Hl[0], Hl[1], Hl[2], (1 - u) * WARP_IN.haloA, 0, WARP_IN.glowCover);
        // the white-hot core: its HDR part stays inside ~0.3 W (the GLOW cell's visible disc is ~0.45 of the sprite)
        const coreA = key([[0, 1], [60, 1], [200, 0.25], [400, 0]], ms), Cc = WARP_IN.core;
        bb(BATCH.GLOW, CELL.GLOW, x, y, z, W * WARP_IN.coreW * (0.85 + 0.15 * sstep(0, 120, ms)), hdrK(Cc[0]), hdrK(Cc[1]), hdrK(Cc[2]), coreA, 0, 0);
        bb(BATCH.GLOW, CELL.STAR6, x, y, z, W * (0.9 + 0.3 * u), Lv[0] * 1.1, Lv[1] * 1.1, Lv[2] * 1.15, key([[0, 1], [150, 0.6], [400, 0]], ms) * gA,
           hash(seed, 400) * 6.283, 0);
        // the crackle (WARP cell arcs, as the GIF's)
        bb(BATCH.GLOW, CELL.WARP, x, y, z, W * (0.8 + 0.5 * u), LAV[0], LAV[1], LAV[2], Math.min(1, (1 - u) * (1 - u) * WARP_IN.arcK), hash(seed, 401) * 6.283 + u * 0.8, 0);
        const nR = Math.round(lerp(WARP_IN.rays[0], WARP_IN.rays[1], hash(seed, 402)) * (ctx.lod < 1 ? 0.5 : 1));
        const reach = 1 + 2.5 * sstep(0, 250, ms), rk = WARP_IN.rayK;
        starRays(seed, 410, x, y, z, nR, WARP_IN.rayLen[0] * lodK, WARP_IN.rayLen[1] * lodK, reach * lodK, 1.6 * lodK,
                 Lv[0] * rk, Lv[1] * rk, Lv[2] * rk, key([[0, 1], [250, 0]], ms) * gA);
        // the wisp it leaves, drifting aft
        const wa = key([[150, 0], [220, 0.4], [400, 0]], ms);
        if (wa > 0.003) {
            const d = 3 + 6 * u;
            bb(BATCH.GLOW, CELL.SMOKE + (rec.seed & 3), x - P.fx * d, y - P.fy * d + 1, z - P.fz * d, W * 0.7, LAV[0], LAV[1], LAV[2], wa, hash(seed, 403) * 6.283, 0);
        }
    }

    // two blue-violet wingtip glows (TIPS): the flash right after the fighter's own impact, and the departure glints
    // that lead into its warp-out star (the stronger of the two where they overlap)
    function drawTips(rec, t, lodK) {
        const o = rec.a.object;
        if (!o.visible) return;
        let A = 0, w = 0, lead = false;
        const ms = (t - rec.tImp) * 1000;
        if (ms >= TIPS.ms[0] && ms <= TIPS.ms[1]) {
            const u = (ms - TIPS.ms[0]) / (TIPS.ms[1] - TIPS.ms[0]);
            A = 1 - sstep(0, 1, u); w = lerp(TIPS.w[0], TIPS.w[1], u);
        }
        const leadMs = TIPS.lead / TICK_HZ * 1000, mg = (t - rec.tGlint) * 1000;
        if (mg >= 0 && mg <= leadMs + TIPS.leadFade) {
            const u = sstep(0, leadMs, mg);
            const Ag = mg <= leadMs ? lerp(TIPS.leadA[0], TIPS.leadA[1], u) : 1 - sstep(leadMs, leadMs + TIPS.leadFade, mg);
            if (Ag > A) { A = Ag; w = lerp(TIPS.leadW[0], TIPS.leadW[1], u); lead = true; }
        }
        if (A < 0.003) return;
        // the glints turn from blue-violet to the star's cyan as they grow into it
        const k = lead ? sstep(0, leadMs, mg) : 0, c = TIPS.rgb, cy = WARP_OUT.cyan;
        const r = lerp(c[0], cy[0], k), g = lerp(c[1], cy[1], k), b = lerp(c[2], cy[2], k);
        for (let e = 0; e < 2; e++) {
            modelPoint(o.position, o.quaternion, WINGTIPS[e], _p2);   // e = 0: the left wing (model +x)
            const we = w * (lead && e === 1 ? TIPS.rightK : 1) * lodK;
            bb(BATCH.GLOW, CELL.GLOW, _p2.x, _p2.y, _p2.z, we, r, g, b, A, 0, 0);
        }
    }

    // the departure sparkle (WARP_OUT): a ragged lavender-white cloud, a saturated cyan sparkle ball ahead of it
    function drawWarpOut(rec, t, lodK) {
        const ms = (t - rec.tOut) * 1000, Wo = WARP_OUT;
        if (ms < 0 || ms > Wo.ms) return;
        const seed = rec.seed, P = rec.outPos, D = rec.outDir, half = ctx.lod < 1 ? 0.5 : 1;
        const g = lerp(Wo.grow[0], 1, sstep(0, Wo.grow[1], ms)) * lerp(1, 0.4, sstep(Wo.hold, Wo.ms, ms));
        const A = key([[0, 1], [Wo.hold, 0.95], [Wo.ms, 0]], ms), W = Wo.w * g * lodK;
        const C = Wo.core, Hl = Wo.halo, Fz = Wo.fuzz, Sp = Wo.speck;
        // the cloud: a faint halo, 3–4 ragged SMOKE puffs spread mostly screen-vertically (fuzzy edges, no rim line),
        // a soft core, speckles, a six-point star and ragged rays
        bb(BATCH.GLOW, CELL.GLOW, P.x, P.y, P.z, W * Wo.haloW, Hl[0], Hl[1], Hl[2], A * Wo.haloA, 0, 0);
        const nP = Math.round(lerp(Wo.puffs[0], Wo.puffs[1] + 0.99, hash(seed, 520)));
        for (let i = 0; i < nP; i++) {
            const v = ((i + 0.5) / nP * 2 - 1) * 0.35 + (hash(seed, 521 + i) - 0.5) * 0.12, hzt = (hash(seed, 530 + i) - 0.5) * 0.3;
            const x = P.x + (camU.x * v + camR.x * hzt) * W, y = P.y + (camU.y * v + camR.y * hzt) * W, z = P.z + (camU.z * v + camR.z * hzt) * W;
            bb(BATCH.GLOW, CELL.SMOKE + ((seed + i) & 3), x, y, z, W * lerp(0.5, 0.62, hash(seed, 540 + i)), Fz[0], Fz[1], Fz[2],
               A * Wo.puffA, hash(seed, 550 + i) * 6.283, 0.25);
        }
        bb(BATCH.GLOW, CELL.GLOW, P.x, P.y, P.z, W * 0.5, hdrK(C[0]), hdrK(C[1]), hdrK(C[2]), A, 0, 0);
        reset();
        S.x = P.x; S.y = P.y; S.z = P.z; S.w = W * 0.95; S.mode = MODE.BILLBOARD; S.rot = hash(seed, 505) * 6.283;
        S.cell = CELL.FUME; S.frames = CELL.FUME_N; S.frame = Math.min(CELL.FUME_N - 1, 23 + 5 * ms / Wo.ms);
        S.r = Sp[0]; S.g = Sp[1]; S.b = Sp[2]; S.a = A * 0.55; S.cover = 0;
        if (sprites.put(BATCH.GLOW, S)) nPut++;
        bb(BATCH.GLOW, CELL.STAR6, P.x, P.y, P.z, W * 1.0, C[0] * 0.85, C[1] * 0.85, C[2] * 0.9, A * 0.85, hash(seed, 500) * 6.283, 0);
        const nR = Math.round(lerp(Wo.rays[0], Wo.rays[1], hash(seed, 502)) * half);
        starRays(seed, 510, P.x, P.y, P.z, nR, Wo.rayLen[0] * g * lodK, Wo.rayLen[1] * g * lodK, 0.2 * W, 1.3 * lodK,
                 C[0], C[1], C[2], A * Wo.rayA);
        // the cyan sparkle ball on the left-wing side (GIF F1 f19: the left wingtip glow grows into it), `ahead` u along
        // the (horizontal) flight direction, `cyanLeft` u to its left and `cyanUp` u screen-up: a blue
        // halo, a saturated core drawn mostly alpha-over (so the cloud under it does not wash it white), light-cyan
        // speckles and 6–10 short radial sparkle streaks
        const h = Math.hypot(D.x, D.z) || 1, fx = D.x / h, fz = D.z / h, Cy = Wo.cyan, Cl = Wo.cyanLite, k = Wo.cyanK;
        const cg = lerp(0.6, 1, sstep(0, 80, ms)) * lerp(1, 0.55, sstep(Wo.hold, Wo.ms, ms)), Wc = Wo.cyanW * cg * lodK;
        const cx = P.x + fx * Wo.ahead + fz * Wo.cyanLeft + camU.x * Wo.cyanUp, cy = P.y + camU.y * Wo.cyanUp,
              cz = P.z + fz * Wo.ahead - fx * Wo.cyanLeft + camU.z * Wo.cyanUp;
        bb(BATCH.GLOW, CELL.GLOW, cx, cy, cz, Wc * 2.1, Cy[0] * 0.55, Cy[1] * 0.55, Cy[2] * 0.6, A * 0.6, 0, 0);
        bb(BATCH.GLOW, CELL.GLOW, cx, cy, cz, Wc * 1.45, hdrK(Cy[0] * k), hdrK(Cy[1] * k), hdrK(Cy[2] * k), A, 0, 0.85);
        reset();
        S.x = cx; S.y = cy; S.z = cz; S.w = Wc * 1.25; S.mode = MODE.BILLBOARD; S.rot = hash(seed, 565) * 6.283;
        S.cell = CELL.FUME; S.frames = CELL.FUME_N; S.frame = Math.min(CELL.FUME_N - 1, 22 + 6 * ms / Wo.ms);
        S.r = Cl[0]; S.g = Cl[1]; S.b = Cl[2]; S.a = A * 0.5; S.cover = 0;
        if (sprites.put(BATCH.GLOW, S)) nPut++;
        const nC = Math.round(lerp(Wo.cyanRays[0], Wo.cyanRays[1], hash(seed, 561)) * half);
        starRays(seed, 570, cx, cy, cz, nC, Wo.cyanRay[0] * cg * lodK, Wo.cyanRay[1] * cg * lodK, 0.4 * Wc, 1.0 * lodK,
                 Cl[0] * 1.2, Cl[1] * 1.2, Cl[2] * 1.2, A * 0.85);
    }

    // ---------------------------------------------------------------- bombs
    function styleBomb(rec, t) {
        const b = rec.b, o = b.object;
        if (!o) return;
        // LOBES.size until shrinkAt[0] s before its impact, then down to size x shrink by shrinkAt[1] s before it
        rec.sf = CRAFT_SCALE * LOBES.size * lerp(1, LOBES.shrink, sstep(rec.tImp - LOBES.shrinkAt[0], rec.tImp - LOBES.shrinkAt[1], t));
        o.scale.setScalar(MODEL_SCALE * BOMB_SCALE * rec.sf);
        // Within ~0.2 s the nose turns down and away along the view ray, fins turned by a seeded angle: seen
        // tail-on it reads as the GIF's dark four-armed cross (21 x 19 GIF px). Cosmetic: bomb.render() sets
        // the quaternion again every frame, so nothing needs undoing.
        const ms = (t - rec.t0) * 1000, k = rec.b.lane && rec.b.lane.fall ? 0 : sstep(-20, 200, ms);   // (an old-profile bomb keeps its flight attitude)
        if (k > 0) {
            _w.set(o.position.x - camPos.x, o.position.y - camPos.y, o.position.z - camPos.z).normalize();
            _w.y -= BOMB_TILT; _w.normalize();   // a little past the view ray toward straight down: the fins show some chord (chunkier arms)
            _q.setFromUnitVectors(_nose, _w);
            _q2.setFromAxisAngle(_w, rec.spin);
            _q.premultiply(_q2);
            o.quaternion.slerp(_q, k);
        }
    }
    // The dark four-armed star (alpha-over ROCK chips over soft SMOKE skirts, flat colour): a hub and two chips
    // along each fin (the OBJ's fins run along the model's diagonals), the outer one smaller (a tapering arm),
    // pulled toward the camera so they sit over the whole bomb (with a smaller pull, billows in front of the mesh
    // showed through it). About 9 u from arm tip to arm tip at size 1.
    function drawLobes(rec, lodK) {
        const o = rec.b.object;
        if (!o || !o.visible) return;
        const L = LOBES, sf = rec.sf ?? 1, q = o.quaternion;
        let pull = lerp(L.pull, L.pullHigh, sstep(L.highY[0], L.highY[1], o.position.y));
        const ao = rec.a && rec.a.object;
        if (ao && ao.visible && game.aircraft.includes(rec.a)) {
            const dist = Math.hypot(ao.position.x - o.position.x, ao.position.y - o.position.y, ao.position.z - o.position.z);
            pull = Math.min(pull, lerp(L.pullMin, L.pull, sstep(L.near[0], L.near[1], dist)));
        }
        const nA = L.arm.length;
        for (let i = 0; i < 1 + 4 * nA; i++) {
            const arm = i === 0 ? null : L.arm[(i - 1) % nA], q4 = (i - 1) / nA | 0;   // q4: which fin
            const d = arm ? arm[0] * Math.SQRT1_2 * sf : 0;
            const lx = i === 0 ? 0 : (q4 & 1 ? d : -d), ly = i === 0 ? 0 : (q4 & 2 ? d : -d);
            _v.set(lx, ly, L.finZ * sf).applyQuaternion(q);
            const x = o.position.x + _v.x, y = o.position.y + _v.y, z = o.position.z + _v.z;
            const r = (i === 0 ? L.centre : arm[1]) * sf * lodK, k = i === 0 ? L.hubK : 1;
            // the soft fbm skirt ...
            reset();
            S.x = x; S.y = y; S.z = z; S.w = 2 * r * L.skirt / L.skirtD; S.mode = MODE.BILLBOARD;
            S.rot = hash(rec.seed, 70 + i) * 6.283; S.cell = CELL.SMOKE + ((rec.seed + i) & 3);
            S.r = L.rgb[0] * k; S.g = L.rgb[1] * k; S.b = L.rgb[2] * k; S.a = L.skirtA; S.cover = 1; S.pull = pull;
            if (sprites.put(BATCH.VOLUME, S)) nPut++;
            // ... under a smaller crisp chip
            reset();
            S.x = x; S.y = y; S.z = z; S.w = 2 * r * L.core / L.polyD; S.mode = MODE.BILLBOARD;
            S.rot = hash(rec.seed, 60 + i) * 6.283; S.cell = CELL.ROCK + ((rec.seed + i) & 3);
            S.r = L.rgb[0] * k; S.g = L.rgb[1] * k; S.b = L.rgb[2] * k; S.a = 1; S.cover = 1; S.pull = pull;
            if (sprites.put(BATCH.VOLUME, S)) nPut++;
        }
    }

    // ---------------------------------------------------------------- layer
    return {
        replaces: [PIECE.EXHAUST, PIECE.BOMB_TRAIL, PIECE.RELEASE],

        spawn(ev) {
            const a = ev.aircraft;
            if (!a || !a.path || !a.mover || !a.object) return;
            planes.push(makePlane(ev));
        },

        release(ev) {
            if (!ev.bomb) return;
            // the impact time is exact in the event (I-9: impact.t0 = S + I_k/60); the fighter's own timing is a fallback only
            const a = ev.aircraft, fallT = a && Number.isFinite(a.impactTick) && a.path ? (a.impactTick - a.path.releaseTick) / TICK_HZ : 0.4;
            const tImp = ev.impact && Number.isFinite(ev.impact.t0) ? ev.impact.t0 : ev.t0 + fallT;
            bombs.push({ b: ev.bomb, a: a || null, t0: ev.t0, tImp, sf: 1, seed: ev.seed, spin: hash(ev.seed, 7) * Math.PI * 2 });
        },

        step(simTime) {
            const list = game.aircraft;
            for (let i = 0; i < planes.length; i++) {
                const rec = planes[i];
                if (!rec.alive) continue;
                if (!list.includes(rec.a)) { rec.alive = false; continue; }
                const j = Math.round((simTime - rec.t0) * TICK_HZ);
                if (j <= rec.lastJ) continue;
                sample(rec, j);
                if (!rec.soundIn && j >= rec.jIn) {
                    rec.soundIn = true;
                    safeSound('warpIn');
                    // window length and the release (closest pass) after warp-in; both vary per path and camera
                    safeSound('flyby', (rec.jOut - rec.jIn) / TICK_HZ, (rec.rt - rec.jIn) / TICK_HZ);
                }
                if (!rec.soundOut && j >= rec.jOut) { rec.soundOut = true; safeSound('warpOut'); }
            }
        },

        update(t, frame) {
            nPut = 0;
            setDark(true);   // (again after a disable/enable cycle)
            const o = globalThis.__acfxOff;
            off = Array.isArray(o) && o.length ? o : null;
            const lodB = ctx.lod < 1 ? 1.25 : 1, lodK = lodB * CRAFT_SCALE;   // fighter effects at the fighter's size
            const e = frame.camera.matrixWorld.elements;
            camR.x = e[0]; camR.y = e[1]; camR.z = e[2];
            camU.x = e[4]; camU.y = e[5]; camU.z = e[6];
            camPos.x = e[12]; camPos.y = e[13]; camPos.z = e[14];
            let w = 0;
            for (let i = 0; i < planes.length; i++) {
                const rec = planes[i], a = rec.a;
                // the window from the camera that renders it (the harness and the player may move it after the click)
                if (!rec.camSet) { rec.camSet = true; applyWindow(rec, frame.camera); }
                if (rec.alive) {
                    a.object.visible = t >= rec.tIn && t < rec.tHide && !skip('plane');
                    // draw order (OWN_ORDER): depth-tested with the sprites, after the billows over its own strike
                    const want = globalThis.__acfxOnTop === true ? TOP_ORDER
                               : t >= rec.tImp + OWN_WIN[0] && t < rec.tImp + OWN_WIN[1] ? OWN_ORDER : -1;
                    if (want !== rec.orderNow) {
                        rec.orderNow = want;
                        for (let k = 0; k < rec.orders.length; k += 2) rec.orders[k].renderOrder = want < 0 ? rec.orders[k + 1] : want;
                    }
                    // lit by its own fire (FIGHTER.lit)
                    const dt = t - rec.tImp, lit = skip('lit') ? 0 : dt >= FIGHTER.lit[0] && dt < FIGHTER.lit[1] ? 2 : dt >= FIGHTER.lit[1] && dt < FIGHTER.lit[2] ? 1 : 0;
                    if (lit !== rec.litNow) {
                        rec.litNow = lit;
                        for (let k = 0; k < rec.mats.length; k += 2) rec.mats[k].material = lit ? litOf.get(rec.mats[k + 1])[lit - 1] : rec.mats[k + 1];
                    }
                    if (a.flameGlow) a.flameGlow.visible = false;
                    if (a.flameCore) a.flameCore.visible = false;
                }
                if (!skip('pearls')) drawPearls(rec, t, lodK);
                if (rec.alive) {
                    if (!skip('nglow')) drawNozzleGlow(rec, t, lodK);
                    if (!skip('streaks')) drawStreaks(rec, t, lodK);
                }
                if (!skip('flare')) drawFlare(rec, t, lodK);
                if (rec.alive && !skip('tips')) drawTips(rec, t, lodK);
                if (!skip('warpIn')) drawWarpIn(rec, t, lodK);
                if (!skip('warpOut')) drawWarpOut(rec, t, lodK);
                if (rec.alive || t < rec.tEnd) planes[w++] = rec;
            }
            planes.length = w;
            w = 0;
            for (let i = 0; i < bombs.length; i++) {
                const rec = bombs[i];
                // styled while in game.bombs (a landed bomb stays there for its impact tick, so its last frame, labelled
                // −17 ms, is styled too; I-5) or still waiting in game._released
                if (!game.bombs.includes(rec.b) && !(game._released && game._released.includes(rec.b))) continue;
                styleBomb(rec, t);
                if (skip('bomb') && rec.b.object) rec.b.object.visible = false;
                if (!skip('lobes') && !skip('bomb')) drawLobes(rec, lodB);
                bombs[w++] = rec;
            }
            bombs.length = w;
        },

        warmUp() {},

        clear() { planes.length = 0; bombs.length = 0; },

        disable() {
            for (const rec of planes) {
                const a = rec.a;
                for (let i = 0; i < rec.orders.length; i += 2) rec.orders[i].renderOrder = rec.orders[i + 1];
                for (let i = 0; i < rec.mats.length; i += 2) rec.mats[i].material = rec.mats[i + 1];
                if (a.object) a.object.visible = true;
                if (a.flameGlow) a.flameGlow.visible = true;
                if (a.flameCore) a.flameCore.visible = true;
            }
            for (const rec of bombs) {
                const b = rec.b;
                if (b.object) b.object.scale.setScalar(MODEL_SCALE * CRAFT_SCALE);
            }
            planes.length = 0; bombs.length = 0;
            setDark(false);
        },

        stats() {
            return { planes: planes.length, bombs: bombs.length, sprites: nPut,
                     windows: planes.map(r => ({ in: +(r.tIn - r.tRel).toFixed(3), out: +(r.tOut - r.tRel).toFixed(3),
                                                 burst: r.tBurst < 0 ? null : +(r.tBurst - r.tRel).toFixed(3) })) };
        },
    };
}
