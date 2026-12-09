// army.js — the enemy army on screen (ABILITY_SPEC 4.2-4.8, 5.1; army_readability.md 3, 5, 6).
// ============================================================================
// armyRules.js decides (deployment, patrols, damage, kills, retreats, refills); this module draws it: three unit meshes
// (trooper, sedan, SUV), all InstancedMeshes sharing ONE vertex-colour Lambert material, and ONE
// instanced health-bar mesh. Draw calls: 3 shadow-casting meshes + 1 bar mesh = 7 on HIGH, 4 on LOW, in every
// bar mode (a hidden unit or bar is a zero-scaled instance, never a hidden mesh). The cars are ordinary
// civilian cars, each in its own paint (PAINT, by hash: the instance colour).
//
// Rules of this file:
// - Every GPU resource (geometry, material, mesh, attribute) is made in the constructor; step/impact/draw only
//   write matrices, colours and attribute values. No random numbers and no clock (I-12): the constructor runs
//   inside the game's withRandom only because three.js draws random numbers for uuids.
// - Drawing is a closed form of the render time: every reaction reads `ms = (renderTime − t0)·1000` of a record
//   stored at an impact, positions are the sim's (prev → current, interpolated by the tick fraction).
// - A record whose t0 lies after the render time (the frame drawn just before an impact's fire starts) is not
//   drawn yet: that unit still stands with its old bar.
//
// Interface (ABILITY_SPEC 4.7, I-8): new Army(game); units, bars (.mesh), enabled, visible, setVisible(on),
// step(liveAims), impact(x, z, t0, yaw) -> { kills, hits, score }, draw(renderTime, camera), rockAvoid(),
// alive(). The game (js/core/game.js) wires it as I-8 / I-11 say:
//   init      this.army = withRandom(mulberry32(0xa2a1), () => new Army(this)) after _initFx;
//             this.healthBars = this.army.bars; rocks placed clear of this.army.rockAvoid(); then _warmUpShaders()
//             (with the army in the scene, renderer.compile builds its two programs: the Lambert variant and the bars)
//   tick      after the bombs and reticlePool.step(): this.army.step(liveAims), liveAims = every ability's
//             liveAims() (aims whose bomb has not landed, each with its own ability's yaw)
//   _detonate this.army.impact(x, z, _simTime + frac/60, this.stage._theta)
//   _frame    setVisible(settings.showArmy), then this.army.draw(this.renderTime, this.stage.camera) after
//             fx.update, before stage.render
// Reads game.settings.healthBars ('always' | 'damaged' | 'off'; anything else, such as the old 'sc2', means
// 'always'), game.simTime, game.stage.renderer and game.scene. Nothing here depends on game.view: bars and
// reactions are the same in the default view and the overview. Combat text reads TYPES from armyRules.js.
// enabled = false (harness --army none) means no army: nothing drawn, no damage, no steps, alive() 0.
// ============================================================================
import { clamp, key, sstep, hash } from '../vfx/common.js';
import {
    TYPES, TYPE_KEYS, deploy, applyImpact, stepUnits, refillSchedule, queueRefill, engulfRadius,
    HIDE_MS, ASH_SHOW_MS, ASH_HOLD_MS, ASH_SINK_MS, ASH_TINT,
} from './armyRules.js';
import { NavGrid } from './campusNav.js';

// No campus (it failed to load): open ground, six hotspots around the origin, four gates at the edges.
const FALLBACK_HOTSPOTS = Object.freeze([
    { x: 0, z: 0 }, { x: 70, z: -50 }, { x: -70, z: -50 }, { x: 0, z: -120 }, { x: 110, z: 40 }, { x: -110, z: 40 },
].map(Object.freeze));
const FALLBACK_GATES = Object.freeze([
    { x: 0, z: -300 }, { x: 300, z: 0 }, { x: -300, z: 0 }, { x: 0, z: 300 },
].map(Object.freeze));

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const easeOut = x => 1 - (1 - x) * (1 - x);

// ---- palette (army_readability.md 3.2; linear, used as authored) ------------------------------------------
const HULL = [0.17, 0.20, 0.24], TOP = [0.27, 0.31, 0.35], DARK = [0.085, 0.09, 0.10], WHEEL = [0.13, 0.14, 0.15];
const TEAM = [0.06, 0.46, 0.48], GLOW = [0.35, 0.95, 1.0];
// cars: the body is drawn BODY and painted by the instance colour (PAINT[hash]); glass, tyres, bumpers and lamps
// keep their own colour (dark parts stay dark under any paint)
const BODY = [0.80, 0.80, 0.80], GLASS = [0.035, 0.05, 0.065], LAMP = [0.95, 0.92, 0.75], TAIL = [0.55, 0.03, 0.02];
const PAINT = [[1, 1, 1], [0.72, 0.74, 0.76], [0.12, 0.12, 0.13], [0.62, 0.06, 0.05], [0.10, 0.20, 0.48],
               [0.42, 0.44, 0.46], [0.85, 0.80, 0.68], [0.12, 0.28, 0.16]];
// On ash remnants and wrecks the TEAM and GLOW parts (vertex attribute aTeam = 1) turn into this grey before the
// ash tint, so "the teal goes to ash" (4.5): the instance attribute iAsh.x mixes them in (0 live, 1 dead). The
// same mix folds the teal into the hull while a unit is in the hot flash or the fire light, so a hit unit glows
// as hot metal instead of turning its stripes neon green (round-1 fix).
// Dead units are PALE (round-1 fix: Q12 "the same pale char", not near-black): iAsh.y maps every vertex colour c
// to the grey ASH_PALE[0] + ASH_PALE[1]·luma(c) before the ash tint, so a remnant keeps the shading between its
// parts but reads as ash on the scorched ground, not as black debris (the owner's "little black soot"; 4.5).
// Ash remnants (killed inside the fire) take the full mix at ASH_K brightness and slump to ASH_SLUMP of their
// height (a heap of ash, not an intact model); flank wrecks ramp to WRECK_PALE of the mix with the charring, at
// WRECK_K brightness, so they read a little darker than the ash and lighter than the scorch, and slump to
// WRECK_SLUMP over the death pose. A live unit that is hot or lit folds its teal into HULL instead (iAsh.y = 0
// there), so its lit side is one hot-metal orange, with no lighter stripe.
// The dead are also CRUMPLED (round-1 fix: "board-game army", intact toy wrecks): in the
// vertex shader every model vertex of a dead unit drops by up to CRUMPLE_Y of its height and shifts by up to
// ±CRUMPLE_XZ/2 u, both from a hash of its model-space position (CRUMPLE_CELL u cells), scaled by
// min(1, CRUMPLE_K · iAsh.y). Equal positions move equally, so the low-poly parts stay closed; boxes come out
// dented and skewed, cylinder tops jagged. ASH_PALE keeps more of the shading between parts (0.30 + 1.6·luma),
// and the drawn ash tint is ASH_TINT taken half-way to grey (the full tint read as beige or tan).
const ASH_GREY = [0.28, 0.28, 0.28];
const ASH_PALE = [0.3, 1.6];
const CRUMPLE_Y = 0.45, CRUMPLE_XZ = 1.6, CRUMPLE_CELL = 0.8, CRUMPLE_K = 1.6;
const ASH_TINT_DRAWN = (() => { const m = (ASH_TINT[0] + ASH_TINT[1] + ASH_TINT[2]) / 3; return ASH_TINT.map(c => (c + m) / 2); })();
const ASH_K = 0.85, ASH_SLUMP = 0.5;
const WRECK_PALE = 0.62, WRECK_K = 0.92, WRECK_SLUMP = 0.75;

// ---- reactions (4.5; the hot flash and the fire light reworked in round 1) ------------------------------------
const BALL_HIDE_MS = HIDE_MS;   // 1300: a unit inside a fresh ball is not drawn
const TILT_TRACK = [[0, 0], [120, 1], [600, 1 / 3], [1600, 0]];   // survivor lean: TYPES[type].tiltDeg · f · track
// Hot flash within HOT_R: a short, mild warm multiplier of the albedo (teal folded into the hull), gone by 120 ms.
// It stays mild because the fire light below does the work: a strong multiplier pushed the light top plates past
// 1 in red, which turned them yellow-tan (the judges' "beige toys").
const HOT_R = 30, HOT_RGB = [1.35, 1.05, 0.8], HOT_TRACK = [[0, 1], [60, 1], [120, 0]];
// Fire light within LIT_R (full to 18 u, none from 40 u): the column lights the side of a unit that faces it, in
// a saturated orange. It is a light, not paint: the shader adds FIRE_RGB · LIT · wrap(n · l) to the unit's
// irradiance (vIndirectFront, so the unit's own shadow does not cut it), which the albedo then multiplies, so
// gunmetal glows hot orange on the fire side and stays dark on the far side. l points from the unit to the
// column at FIRE_Y. Survivors are back to gunmetal by +500 ms, when their bars return. FIRE_RGB is a saturated
// orange (G/R 0.3, no blue) sized so the brightest albedo (the top plates, 0.27-0.35) stays near 1 in red at
// full light, so the lit side reads orange, not yellow; the far side keeps the unit's own dark shading.
// While a unit is hot or lit the teal folds into the hull TEAL_FOLD times faster than the light rises, so a
// half-lit unit has no neon stripe left either.
const LIT_R = [18, 40], LIT_TRACK = [[0, 1], [220, 1], [380, 0.35], [500, 0]];
const FIRE_RGB = [2.5, 0.75, 0.0], FIRE_WRAP = 0.15, FIRE_Y = 14, TEAL_FOLD = 2.5;
const SCORCH_K = 0.55, SCORCH_MS = 250;
const REACT_R = 50;             // u: visual falloff f = 1 − d/50 (a reaction radius, independent of damage)

// ---- deaths (4.5) -------------------------------------------------------------------------------------------
const POSE_MS = 260;            // death poses ease in over this ...
const POSE_END_MS = 420;        // ... and are final here (the sedan's hop)
const CHAR_MS = 300;            // flank wreck: charring to ASH_TINT
const EMBER_MS = 2500, EMBER_K = 0.12, EMBER_RGB = [2, 0.8, 0];
const DEATH = {
    trooper: { fall: 90, slide: 4, lift: 1.5 },               // falls sideways on screen
    car: { roll: 105, slide: 6, hop: 4, lift: 3.4 },          // hops, rolls over about its long axis
    suv: { twist: 25, tilt: 7, frontSink: 1, lift: 0 },       // yaw twist, roll, nose down
};
// a car hit and not killed is jolted: it hops and slides away, then the sim's retreat takes over
const RECOIL_MS = 200, RECOIL_HOP = 0.8, RECOIL_SLIDE = 1.5, RECOIL_BACK_MS = 600;
const SWAY = 1 * DEG, SWAY_W = 1.3;   // trooper idle sway
const BOB = 0.3, BOB_STRIDE = 3.2;    // trooper march bob (u, u per step)

// ---- health bars (army_readability.md 6.1-6.3) --------------------------------------------------------------
const BAR_FRAME = 0.25;                  // u, dark frame around the fill
const BAR_BACK = [0.04, 0.05, 0.06];     // frame, alpha 0.85
const BAR_EMPTY = [0.13, 0.14, 0.15];    // the lost part, once the trail has gone (alpha 0.85)
const BAR_GREEN = [0.25, 0.85, 0.25], BAR_YELLOW = [0.95, 0.85, 0.2], BAR_RED = [0.95, 0.25, 0.15];
const BAR_TRAIL = [0.95, 0.92, 0.8];
const BAR_TRAIL_MS = [600, 900];         // the damage trail shrinks into the fill
const BAR_HIDE_R = 35, BAR_HIDE_MS = 400, BAR_FADE_MS = 150;   // no bar 0-400 ms after an impact within 35 u
const BAR_MIN_PX = 4;                    // minimum on-screen height
// Units are drawn at their real size (TYPES.size): their bars are the model's bar scaled by size and BAR_GROW,
// at least BAR_MIN_W × BAR_MIN_H u, BAR_LIFT u above the unit's scaled bar height.
const BAR_GROW = 1.8, BAR_MIN_W = 2.6, BAR_MIN_H = 0.45, BAR_LIFT = 0.6;
const BAR_ORDER = 15;                    // after the ground layers, before the fire sprites (20-22)
const BAR_TICK_HP = 100, BAR_TICK_MIN = 200, BAR_TICK_W = 0.12;   // separators every 100 HP on maxHp >= 200
const BAR_MODES = ['always', 'damaged', 'off'];

const BAR_VERT = /* glsl */`
attribute vec4 aBar;    // fill, trail, alpha, tick step (fraction of the bar; 0 = none)
attribute vec2 aSize;   // w, h (u)
uniform float uViewH;   // drawing-buffer height (px)
varying vec2 vUv;
varying vec4 vBar;
varying vec4 vFrame;    // frame thickness (uv x, uv y), tick half-width (fraction of the inner width)
void main() {
    vec3 centre = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float shown = length(instanceMatrix[0].xyz);   // 0: a hidden bar (zero-scaled instance)
    vec4 mv = modelViewMatrix * vec4(centre, 1.0);
    float pxPerU = projectionMatrix[1][1] * 0.5 * uViewH / max(1e-3, -mv.z);
    float grow = max(1.0, ${BAR_MIN_PX.toFixed(1)} / max(1e-3, aSize.y * pxPerU));
    // far away the height grows to the minimum, the width only by its square root (squad bars stay apart)
    mv.xy += position.xy * aSize * vec2(sqrt(grow), grow) * shown;   // billboard: view-space right and up
    vUv = uv;
    vBar = aBar;
    float fr = min(${BAR_FRAME.toFixed(2)}, 0.2 * aSize.y);   // frame: thinner on small bars
    float inner = max(1e-3, aSize.x - 2.0 * fr);
    vFrame = vec4(fr / aSize, ${(BAR_TICK_W / 2).toFixed(3)} / inner, 0.0);
    gl_Position = projectionMatrix * mv;
}`;

const v3 = c => `vec3(${c.map(x => x.toFixed(3)).join(', ')})`;
const BAR_FRAG = /* glsl */`
varying vec2 vUv;
varying vec4 vBar;
varying vec4 vFrame;
void main() {
    vec3 col = ${v3(BAR_BACK)};
    float alpha = 0.85;
    vec2 f = vFrame.xy;
    if (vUv.x > f.x && vUv.x < 1.0 - f.x && vUv.y > f.y && vUv.y < 1.0 - f.y) {
        float t = (vUv.x - f.x) / (1.0 - 2.0 * f.x);   // 0 at the left end of the fill (left-anchored)
        float fill = vBar.x, trail = max(vBar.y, fill);
        if (t < fill) {
            col = fill > 0.6 ? ${v3(BAR_GREEN)} : (fill > 0.3 ? ${v3(BAR_YELLOW)} : ${v3(BAR_RED)});
            alpha = 1.0;
            if (vBar.w > 0.0) {   // separators every 100 HP
                float k = t / vBar.w;
                if (k > 0.5 && abs(k - floor(k + 0.5)) * vBar.w < vFrame.z) col *= 0.3;
            }
        } else if (t < trail) {
            col = ${v3(BAR_TRAIL)};
            alpha = 1.0;
        } else {
            col = ${v3(BAR_EMPTY)};
        }
    }
    gl_FragColor = vec4(col, alpha * vBar.z);
}`;

// ---- geometry recipes (army_readability.md 3.3; base at y = 0, facing +x) -----------------------------------
// part = { g: () => BufferGeometry, c: colour, m: Matrix4, team: 0 | 1 }
function recipes() {
    const M = () => new THREE.Matrix4();
    const team = c => (c === TEAM || c === GLOW ? 1 : 0);
    const box = (w, h, d, x, y, z, c, rz = 0, lx = 0, ly = 0) => ({ g: () => new THREE.BoxGeometry(w, h, d), c, team: team(c),
        m: M().makeTranslation(x, y, z).multiply(M().makeRotationZ(rz)).multiply(M().makeTranslation(lx, ly, 0)) });
    const cylZ = (r, len, x, y, z, c, seg = 10) => ({ g: () => new THREE.CylinderGeometry(r, r, len, seg), c, team: team(c),
        m: M().makeTranslation(x, y, z).multiply(M().makeRotationX(Math.PI / 2)) });
    const cylX = (r, len, x, y, z, c, seg = 8) => ({ g: () => new THREE.CylinderGeometry(r, r, len, seg), c, team: team(c),
        m: M().makeTranslation(x, y, z).multiply(M().makeRotationZ(Math.PI / 2)) });
    // rectangular frustum: bottom bx × bz, top = bottom · s, height h, centre (x, y, z)
    const frus = (bx, bz, s, h, x, y, z, c) => ({ c, team: team(c),
        g: () => new THREE.CylinderGeometry(Math.SQRT2 * s, Math.SQRT2, h, 4, 1).rotateY(Math.PI / 4),
        m: M().makeTranslation(x, y, z).multiply(M().makeScale(bx / 2, 1, bz / 2)) });
    return {
        // lean armoured soldier: plate skirt, tall backpack with antenna, long rifle (14 boxes)
        trooper: [
            box(1.3, 4.2, 1.3, 0, 2.1, -0.95, DARK), box(1.3, 4.2, 1.3, 0, 2.1, 0.95, DARK),
            box(2.4, 1.6, 3.0, 0, 4.6, 0, HULL), box(2.2, 3.0, 2.9, 0.1, 6.8, 0, TOP),
            box(1.6, 3.6, 2.2, -1.8, 7.0, 0, DARK), box(0.3, 3.2, 0.3, -2.3, 10.2, -0.7, DARK),
            box(1.8, 0.7, 1.2, 0, 8.5, -1.85, TEAM), box(1.8, 0.7, 1.2, 0, 8.5, 1.85, TEAM),
            box(1.0, 2.8, 0.9, 0.6, 6.6, -1.85, HULL), box(1.0, 2.8, 0.9, 0.6, 6.6, 1.85, HULL),
            box(1.8, 1.7, 1.7, 0.2, 9.6, 0, TOP), box(2.0, 0.4, 0.9, 0.1, 10.6, 0, TEAM),
            box(0.25, 0.5, 1.4, 1.15, 9.7, 0, GLOW), box(5.4, 0.7, 0.7, 2.0, 6.4, 1.3, DARK),
        ],
        // sedan, 4.6 × 1.8 × 1.45 m (4 model units to the metre): body, glass cabin, roof, four wheels, lamps, bumpers
        car: [
            box(18.4, 2.6, 7.2, 0, 2.3, 0, BODY), frus(9.6, 6.6, 0.72, 2.2, -0.8, 4.7, 0, GLASS),
            box(6.4, 0.3, 4.9, -1.0, 5.85, 0, BODY),
            ...[-5.8, 5.8].flatMap(x => [cylZ(1.35, 1.0, x, 1.35, -3.3, WHEEL), cylZ(1.35, 1.0, x, 1.35, 3.3, WHEEL)]),
            box(0.3, 0.6, 1.4, 9.2, 3.0, -2.5, LAMP), box(0.3, 0.6, 1.4, 9.2, 3.0, 2.5, LAMP),
            box(0.3, 0.6, 1.4, -9.2, 3.1, -2.6, TAIL), box(0.3, 0.6, 1.4, -9.2, 3.1, 2.6, TAIL),
            box(0.6, 0.8, 7.0, 9.1, 1.5, 0, DARK), box(0.6, 0.8, 7.0, -9.1, 1.5, 0, DARK),
        ],
        // SUV, 4.8 × 1.9 × 1.9 m: tall body, long glass cabin, roof with rails, big wheels, spare wheel at the back
        suv: [
            box(19.2, 3.6, 7.6, 0, 3.2, 0, BODY), frus(14, 7.2, 0.9, 2.2, -1.6, 6.1, 0, GLASS),
            box(12.2, 0.3, 6.5, -1.8, 7.25, 0, BODY),
            box(11, 0.3, 0.3, -1.8, 7.55, -2.8, DARK), box(11, 0.3, 0.3, -1.8, 7.55, 2.8, DARK),
            ...[-6.2, 6.2].flatMap(x => [cylZ(1.6, 1.2, x, 1.6, -3.5, WHEEL), cylZ(1.6, 1.2, x, 1.6, 3.5, WHEEL)]),
            cylX(1.4, 0.6, -9.9, 3.8, 0, WHEEL),
            box(0.3, 0.7, 1.6, 9.6, 4.0, -2.6, LAMP), box(0.3, 0.7, 1.6, 9.6, 4.0, 2.6, LAMP),
            box(0.3, 0.8, 1.2, -9.6, 4.4, -3.0, TAIL), box(0.3, 0.8, 1.2, -9.6, 4.4, 3.0, TAIL),
            box(0.7, 1.0, 7.4, 9.5, 1.9, 0, DARK), box(0.7, 1.0, 7.4, -9.5, 1.9, 0, DARK),
        ],
    };
}

// One merged, non-indexed geometry with flat normals, vertex colours and the aTeam mask.
function merge(parts) {
    const pos = [], nor = [], col = [], tm = [];
    for (const p of parts) {
        let g = p.g().applyMatrix4(p.m);
        if (g.index) { const n = g.toNonIndexed(); g.dispose(); g = n; }
        g.computeVertexNormals();   // non-indexed: one normal per triangle
        const P = g.attributes.position.array, N = g.attributes.normal.array;
        for (let i = 0; i < P.length; i++) { pos.push(P[i]); nor.push(N[i]); }
        for (let k = 0; k < g.attributes.position.count; k++) { col.push(p.c[0], p.c[1], p.c[2]); tm.push(p.team); }
        g.dispose();
    }
    return new THREE.BufferGeometry()
        .setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
        .setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
        .setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
        .setAttribute('aTeam', new THREE.Float32BufferAttribute(tm, 1));
}

// The shared Lambert material: vertex colours × instance colour, with the ash mixes of iAsh (see ASH_GREY,
// ASH_PALE) and the fire light of iFire (xyz: world direction to the fire, w: strength; see FIRE_RGB), added to
// the per-vertex irradiance after three.js's own Lambert lighting. One program, compiled in the warm-up (three.js
// keys it by the callback's text); every attribute exists from the constructor on.
function armyMaterial() {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    m.onBeforeCompile = sh => {
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute float aTeam;\nattribute vec2 iAsh;\nattribute vec4 iFire;')
            .replace('#include <begin_vertex>', [
                '#include <begin_vertex>',
                'if ( iAsh.y > 0.0 ) {',
                `\tfloat crK = min( 1.0, ${CRUMPLE_K.toFixed(3)} * iAsh.y );`,
                `\tvec3 crC = floor( transformed / ${CRUMPLE_CELL.toFixed(3)} + 0.5 );`,
                '\tvec3 crH = fract( sin( vec3( dot( crC, vec3( 12.9898, 78.233, 37.719 ) ), dot( crC, vec3( 39.347, 11.135, 83.155 ) ),',
                '\t\tdot( crC, vec3( 73.156, 52.235, 9.151 ) ) ) ) * 43758.5453 );',
                `\ttransformed.y *= 1.0 - ${CRUMPLE_Y.toFixed(3)} * crK * crH.x;`,
                `\ttransformed.xz += ( crH.yz - 0.5 ) * ${CRUMPLE_XZ.toFixed(3)} * crK;`,
                '}',
            ].join('\n'))
            .replace('#include <color_vertex>', [
                `vec3 armyC = mix( color, mix( ${v3(HULL)}, ${v3(ASH_GREY)}, iAsh.y ), aTeam * iAsh.x );`,
                `armyC = mix( armyC, vec3( ${ASH_PALE[0].toFixed(3)} + ${ASH_PALE[1].toFixed(3)} * dot( armyC, vec3( 0.299, 0.587, 0.114 ) ) ), iAsh.y );`,
                'vColor = armyC;',
                '#ifdef USE_INSTANCING_COLOR',
                '\tvColor *= instanceColor.xyz;',
                '#endif',
            ].join('\n'))
            .replace('#include <lights_lambert_vertex>', [
                '#include <lights_lambert_vertex>',
                'if ( iFire.w > 0.0 ) {',
                '\tvec3 fireL = normalize( ( viewMatrix * vec4( iFire.xyz, 0.0 ) ).xyz );',
                `\tfloat fireNL = clamp( ( dot( geometry.normal, fireL ) + ${FIRE_WRAP.toFixed(3)} ) / ${(1 + FIRE_WRAP).toFixed(3)}, 0.0, 1.0 );`,
                `\tvIndirectFront += ( PI * iFire.w * fireNL ) * ${v3(FIRE_RGB)};`,
                '}',
            ].join('\n'));
    };
    return m;
}

// ---- the health bars --------------------------------------------------------------------------------------
export class ArmyBars {
    constructor(scene, n) {
        const geo = new THREE.PlaneGeometry(1, 1);
        this.aBar = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
        this.aSize = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('aBar', this.aBar);
        geo.setAttribute('aSize', this.aSize);
        this.material = new THREE.ShaderMaterial({
            uniforms: { uViewH: { value: 658 } }, vertexShader: BAR_VERT, fragmentShader: BAR_FRAG,
            transparent: true, depthTest: true, depthWrite: true,
        });
        this.mesh = new THREE.InstancedMesh(geo, this.material, n);
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = BAR_ORDER;
        this.mesh.name = 'army-bars';
        this._m = new THREE.Matrix4();
        for (let i = 0; i < n; i++) this.hide(i);
        scene.add(this.mesh);
    }

    set(i, x, y, z, fill, trail, alpha, tickStep, w, h) {
        this.mesh.setMatrixAt(i, this._m.makeTranslation(x, y, z));
        this.aBar.setXYZW(i, fill, trail, alpha, tickStep);
        this.aSize.setXY(i, w, h);
    }

    hide(i) {
        this.mesh.setMatrixAt(i, this._m.makeScale(0, 0, 0));   // (the vertex shader collapses a zero-scaled bar)
        this.aBar.setXYZW(i, 0, 0, 0, 0);
    }

    commit() {
        this.mesh.instanceMatrix.needsUpdate = true;
        this.aBar.needsUpdate = true;
        this.aSize.needsUpdate = true;
    }
}

// ---- scratch objects (no allocation per frame) --------------------------------------------------------------
const _HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const _m4 = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _q = new THREE.Quaternion(), _qt = new THREE.Quaternion();
const _ax = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0);
const _size = new THREE.Vector2();
const _slump = new THREE.Matrix4(), _about = new THREE.Matrix4();
const _pose = { x: 0, y: 0, z: 0, ash: 0, pale: 0, yaw: 0, slump: 1 };

// ---- the army ---------------------------------------------------------------------------------------------
export class Army {
    // campus: { nav, hotspots, gates } (campus.js), or null: open ground around the origin.
    constructor(game, campus = null) {
        this.game = game;
        if (campus) {
            this.nav = campus.nav; this.hotspots = campus.hotspots; this.gates = campus.gates;
        } else {
            this.nav = new NavGrid({ x0: -500, x1: 500, z0: -500, z1: 500 }, 2);
            this.hotspots = FALLBACK_HOTSPOTS;
            this.gates = FALLBACK_GATES;
        }
        this.units = deploy(this.nav, this.hotspots);
        this.ticks = 0;            // army steps so far (the tick counter armyRules is driven with)
        this.wave = 0;             // refill waves scheduled so far
        this._impacts = [];        // { x, z, t0, yaw } of impacts younger than 2 s (render time)
        this._hpBefore = new Float64Array(this.units.length);   // impact(): each unit's hp before the damage
        this._enabled = true;
        this.visible = true;

        // per type: instance index of each unit
        this._inst = new Int32Array(this.units.length);
        const count = {};
        for (const k of TYPE_KEYS) count[k] = 0;
        for (const u of this.units) this._inst[u.index] = count[u.type]++;
        // drawing records per unit (see impact / step)
        this._vis = this.units.map(u => ({
            spawnTick: u.spawnTick,
            react: null, scorch: 1,          // latest impact within REACT_R; scorch product of every hit
            bar: null,                       // { t0, from }: the last damaging hit and the bar fraction before it
            deathT0: Infinity, fallX: 0, fallZ: 0, side: 1,
            paint: PAINT[Math.floor(hash(u.index, 0xca7) * PAINT.length)],   // a car's colour (the slot keeps it)
        }));

        // GPU resources: all here, none later
        const R = recipes();
        this.material = armyMaterial();
        this.meshes = {};
        const mk = (name, parts, n) => {
            const geo = merge(parts);
            const ash = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 2), 2).setUsage(THREE.DynamicDrawUsage);
            geo.setAttribute('iAsh', ash);
            const fire = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 4), 4).setUsage(THREE.DynamicDrawUsage);
            for (let i = 0; i < Math.max(1, n); i++) fire.setXYZW(i, 0, 1, 0, 0);   // (no fire: a valid direction, strength 0)
            geo.setAttribute('iFire', fire);
            const mesh = new THREE.InstancedMesh(geo, this.material, Math.max(1, n));
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3).fill(1), 3)
                .setUsage(THREE.DynamicDrawUsage);
            mesh.castShadow = mesh.receiveShadow = true;
            mesh.frustumCulled = false;   // (r128 culls an InstancedMesh by its geometry's bounds alone)
            mesh.name = 'army-' + name;
            for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, _HIDDEN);
            game.scene.add(mesh);
            return mesh;
        };
        for (const k of TYPE_KEYS) this.meshes[k] = mk(k, R[k], count[k]);
        this._allMeshes = TYPE_KEYS.map(k => this.meshes[k]);
        this.bars = new ArmyBars(game.scene, this.units.length);
        this.draw(0, null);
    }

    get enabled() { return this._enabled; }
    set enabled(on) { this._enabled = !!on; this._applyVisible(); }

    setVisible(on) { this.visible = !!on; this._applyVisible(); }

    // All five meshes on or off together (draw calls: 9 HIGH / 5 LOW when on, in every bar mode; 0 when off).
    // The game owns settings.showArmy and passes it through setVisible every frame; its _warmUpShaders turns
    // enabled and visible on for one render (shadow pass) and back, so only these two flags decide here.
    _applyVisible() {
        const on = this._enabled && this.visible;
        for (const k of TYPE_KEYS) this.meshes[k].visible = on;
        this.bars.mesh.visible = on;
    }

    // Living units (the HUD's Enemies). 0 when the army is disabled: there is no army then.
    alive() {
        if (!this._enabled) return 0;
        let n = 0;
        for (const u of this.units) if (u.alive) n++;
        return n;
    }

    // One fixed tick, after this tick's impacts (I-11). liveAims = [{ x, z, yaw }] of every aim whose bomb has
    // not landed, each in its own ability's yaw.
    step(liveAims = []) {
        if (!this._enabled) return;
        const tick = ++this.ticks;
        const entries = refillSchedule(this.units, tick, liveAims, this.wave, this.gates);
        if (entries.length) { queueRefill(this.units, entries); this.wave++; }
        stepUnits(this.units, liveAims, tick, this.nav);
        for (const u of this.units) {
            const v = this._vis[u.index];
            if (u.spawnTick === v.spawnTick) continue;   // (re)appeared this tick: a refill
            v.spawnTick = u.spawnTick;
            v.react = null; v.scorch = 1; v.bar = null; v.aim = null; v.deathT0 = Infinity;
        }
    }

    // One bomb at (x, z) with fire time t0 (render-time seconds), judged in the camera yaw at the impact
    // (game.stage._theta: the vaporise rule and the sideways falls are about what is on screen now). Called from
    // the game's _detonate, inside the tick, before this tick's step (I-11). A non-finite argument is a caller bug
    // and throws (it would otherwise turn every matrix it touches into NaN).
    // rule: armyRules.applyImpact's (the nuke's damage), or null (a bomb's).
    impact(x, z, t0, yaw, rule = null) {
        if (!this._enabled) return { kills: [], hits: [], score: 0 };
        if (!(Number.isFinite(x) && Number.isFinite(z) && Number.isFinite(t0) && Number.isFinite(yaw))) {
            throw new Error(`army.impact: non-finite argument (x ${x}, z ${z}, t0 ${t0}, yaw ${yaw})`);
        }
        // drawing records first (the hp before the damage; every unit within the reaction radius)
        const before = this._hpBefore;
        for (const u of this.units) {
            before[u.index] = u.hp;
            if (u.state === 'queued' || (!u.alive && !u.death)) continue;
            const dx = u.x - x, dz = u.z - z, d = Math.hypot(dx, dz);
            if (d >= REACT_R) continue;
            const v = this._vis[u.index];
            let ux = dx / d, uz = dz / d;
            if (!(d > 1e-3)) { const a = hash(u.index, 0xa21) * TAU; ux = Math.cos(a); uz = Math.sin(a); }
            const f = 1 - d / REACT_R, s0 = v.scorch, s1 = u.alive ? s0 * (1 - SCORCH_K * f) : s0;
            v.scorch = s1;
            v.react = { t0, x, z, dx: ux, dz: uz, d, f, s0, s1 };
        }
        const { kills, hits } = applyImpact(this.units, x, z, yaw, this.ticks + 1, rule);
        const rx = Math.cos(yaw), rz = -Math.sin(yaw);   // camera right at the impact
        for (const u of hits) {
            const v = this._vis[u.index];
            v.bar = { t0, from: before[u.index] / u.maxHp };
        }
        let score = 0;
        for (const u of kills) {
            const v = this._vis[u.index];
            score += TYPES[u.type].score;
            v.bar = { t0, from: before[u.index] / u.maxHp };
            v.deathT0 = t0;
            const dx = u.x - x, dz = u.z - z, d = Math.hypot(dx, dz);
            let ux = d > 1e-3 ? dx / d : -Math.cos(u.heading), uz = d > 1e-3 ? dz / d : -Math.sin(u.heading);
            // sideways fall on screen: fall = normalize(sign(dir · right)·right + 0.4·dir)
            const side = ux * rx + uz * rz >= 0 ? 1 : -1;
            let fx = side * rx + 0.4 * ux, fz = side * rz + 0.4 * uz;
            const L = Math.hypot(fx, fz) || 1;
            v.fallX = fx / L; v.fallZ = fz / L; v.side = side;
        }
        this._impacts.push({ x, z, t0, yaw });
        let w = 0;   // keep the impacts of the last 2 s
        for (const c of this._impacts) if (t0 - c.t0 < 2) this._impacts[w++] = c;
        this._impacts.length = w;
        return { kills, hits, score };
    }

    // Is a unit of type T centred at (x, z) inside a ball younger than BALL_HIDE_MS at render time now?
    _engulfed(T, x, z, now) {
        const r = engulfRadius(T);
        for (const c of this._impacts) {
            const ms = (now - c.t0) * 1000;
            if (ms >= 0 && ms < BALL_HIDE_MS && (x - c.x) ** 2 + (z - c.z) ** 2 < r * r) return true;
        }
        return false;
    }

    // Bar opacity from the impacts near (x, z): 0 for 0-400 ms after one within 35 u, then a 150 ms fade-in.
    _barAlpha(x, z, now) {
        let a = 1;
        for (const c of this._impacts) {
            const ms = (now - c.t0) * 1000;
            if (ms < 0 || (x - c.x) ** 2 + (z - c.z) ** 2 > BAR_HIDE_R * BAR_HIDE_R) continue;
            a = Math.min(a, clamp((ms - BAR_HIDE_MS) / BAR_FADE_MS, 0, 1));
        }
        return a;
    }

    // Everything as drawn at render time `renderTime` (seconds), after the camera update and before the render.
    draw(renderTime, camera) {
        if (!this._enabled || !this.visible) return;
        const now = renderTime, game = this.game;
        const a = clamp((now - (game.simTime ?? 0)) * 60 + 1, 0, 1);   // the tick fraction drawn
        const mode = BAR_MODES.includes(game.settings?.healthBars) ? game.settings.healthBars : 'always';
        for (const u of this.units) this._drawUnit(u, now, a, mode);
        for (const m of this._allMeshes) {
            m.instanceMatrix.needsUpdate = true;
            m.instanceColor.needsUpdate = true;
            m.geometry.attributes.iAsh.needsUpdate = true;
            m.geometry.attributes.iFire.needsUpdate = true;
        }
        const r = game.stage && game.stage.renderer;
        if (r) this.bars.material.uniforms.uViewH.value = r.getDrawingBufferSize(_size).y;
        this.bars.commit();
    }

    _hideUnit(u) {
        this.meshes[u.type].setMatrixAt(this._inst[u.index], _HIDDEN);
        this.bars.hide(u.index);
    }

    _drawUnit(u, now, a, mode) {
        const T = TYPES[u.type], v = this._vis[u.index];
        if (u.state === 'queued' || (!u.alive && !u.death)) { this._hideUnit(u); return; }
        const dead = !u.alive && v.deathT0 <= now;   // (killed this tick but before its fire: still standing)
        const x0 = dead ? u.x : u.prevX + (u.x - u.prevX) * a, z0 = dead ? u.z : u.prevZ + (u.z - u.prevZ) * a;
        if (this._engulfed(T, x0, z0, now)) { this._hideUnit(u); return; }
        const dms = dead ? (now - v.deathT0) * 1000 : 0;
        const fire = dead && u.death.how !== 'flank';
        if (dead && (fire ? dms < ASH_SHOW_MS || dms >= ASH_HOLD_MS + ASH_SINK_MS
                          : dms >= (T.wreck.life + T.wreck.sink) * 1000)) { this._hideUnit(u); return; }

        // ---- pose
        const P = _pose;
        P.x = x0; P.y = 0; P.z = z0; P.ash = 0; P.pale = 0; P.yaw = u.heading; P.slump = 1;
        _q.setFromAxisAngle(_Y, -u.heading);
        let r = 1, g = 1, b = 1;
        const R = v.react && v.react.t0 <= now ? v.react : null, rms = R ? (now - R.t0) * 1000 : 0;
        if (dead) {
            this._deathPose(u, T, v, dms, fire);
            const w = fire ? 1 : Math.min(1, dms / CHAR_MS);
            const k = fire ? ASH_K : 1 + (WRECK_K - 1) * w;
            r = (1 + (ASH_TINT_DRAWN[0] - 1) * w) * k; g = (1 + (ASH_TINT_DRAWN[1] - 1) * w) * k; b = (1 + (ASH_TINT_DRAWN[2] - 1) * w) * k;
            P.ash = w;
            P.pale = fire ? 1 : WRECK_PALE * w;
            P.slump = fire ? ASH_SLUMP : 1 + (WRECK_SLUMP - 1) * easeOut(Math.min(1, dms / POSE_MS));
            if (!fire && dms < EMBER_MS) {
                const e = EMBER_K * (1 - dms / EMBER_MS) * (0.6 + 0.4 * Math.sin(dms * 0.013 + u.index));
                r += e * EMBER_RGB[0]; g += e * EMBER_RGB[1]; b += e * EMBER_RGB[2];
            }
        } else {
            if (u.type === 'trooper') {   // idle sway (drawing only)
                _q.setFromAxisAngle(_Y, -u.heading + SWAY * Math.sin(now * SWAY_W * TAU + TAU * hash(u.index, 0x5a1)));
                if (u.state === 'march') P.y += BOB * Math.abs(Math.sin(Math.PI * Math.hypot(x0 - u.stageX, z0 - u.stageZ) / BOB_STRIDE));
            }
            if (R) {   // lean away from the blast, scorched for good
                const tilt = T.tiltDeg * DEG * R.f * key(TILT_TRACK, rms);
                if (tilt > 0) { _qt.setFromAxisAngle(_ax.set(R.dz, 0, -R.dx), tilt); _q.premultiply(_qt); }
                r = g = b = R.s0 + (R.s1 - R.s0) * Math.min(1, rms / SCORCH_MS);
            } else r = g = b = v.scorch;
            if (T.role === 'car' && v.bar && v.bar.t0 <= now) {   // jolt: hop and slide away, then the sim retreat
                const ms = (now - v.bar.t0) * 1000, dx = R ? R.dx : 0, dz = R ? R.dz : 0;
                const s = ms < RECOIL_MS ? RECOIL_SLIDE * easeOut(ms / RECOIL_MS)
                    : RECOIL_SLIDE * Math.max(0, 1 - (ms - RECOIL_MS) / (RECOIL_BACK_MS - RECOIL_MS));
                P.x += dx * s; P.z += dz * s;
                if (ms < RECOIL_MS) P.y += RECOIL_HOP * Math.sin(Math.PI * ms / RECOIL_MS);
            }
        }
        // hot flash and fire light (survivors and wrecks; ash remnants appear after both are over)
        let heat = 0, lit = 0;
        if (R) {
            const hot = R.d < HOT_R ? key(HOT_TRACK, rms) : 0;
            lit = key(LIT_TRACK, rms) * (1 - sstep(LIT_R[0], LIT_R[1], R.d));
            r *= 1 + hot * (HOT_RGB[0] - 1); g *= 1 + hot * (HOT_RGB[1] - 1); b *= 1 + hot * (HOT_RGB[2] - 1);
            heat = Math.max(hot, lit);
        }
        const teal = Math.max(P.ash, Math.min(1, TEAL_FOLD * heat));   // iAsh.x: teal folds into the hull while dead, hot or lit
        // direction to the column (world, at FIRE_Y above the ground); lit = strength
        let lx = 0, ly = 1, lz = 0;
        if (lit > 0) {
            lx = R.x - P.x; ly = FIRE_Y; lz = R.z - P.z;
            const L = Math.hypot(lx, ly, lz) || 1;
            lx /= L; ly /= L; lz /= L;
        }
        const sc = T.scale;
        const mesh = this.meshes[u.type], i = this._inst[u.index];
        _m4.compose(_p.set(P.x, P.y, P.z), _q, _s.set(sc, sc, sc));
        if (P.slump !== 1) {   // slumps in world y about the ground (any pose)
            _slump.set(1, 0, 0, 0, 0, P.slump, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
            _m4.premultiply(_slump);
        }
        // the whole pose (model, slides, lifts) shrunk to the unit's real size about its ground point
        const k = T.size;
        _about.set(k, 0, 0, x0 * (1 - k), 0, k, 0, 0, 0, 0, k, z0 * (1 - k), 0, 0, 0, 1);
        _m4.premultiply(_about);
        mesh.setMatrixAt(i, _m4);
        if (T.role === 'car') { const c = v.paint; r *= c[0]; g *= c[1]; b *= c[2]; }
        mesh.setColorAt(i, _c.setRGB(r, g, b));
        mesh.geometry.attributes.iAsh.setXY(i, teal, P.pale);
        mesh.geometry.attributes.iFire.setXYZW(i, lx, ly, lz, lit);

        // ---- health bar
        const standing = !dead;
        let fill = u.alive ? Math.floor(u.hp) / u.maxHp : 0, trail = fill;
        if (v.bar) {
            if (v.bar.t0 > now) fill = trail = v.bar.from;
            else trail = v.bar.from + (fill - v.bar.from) * clamp((now - v.bar.t0) * 1000 - BAR_TRAIL_MS[0], 0, BAR_TRAIL_MS[1] - BAR_TRAIL_MS[0]) / (BAR_TRAIL_MS[1] - BAR_TRAIL_MS[0]);
        }
        const want = standing && mode !== 'off' && (mode === 'always' || fill < 1);
        const alpha = want ? this._barAlpha(P.x, P.z, now) : 0;
        if (!(alpha > 0)) { this.bars.hide(u.index); return; }
        // the bar over the real-size unit; no narrower than BAR_MIN_W, so a trooper's still reads
        const B = T.bar, bx = x0 + (P.x - x0) * k, bz = z0 + (P.z - z0) * k;
        this.bars.set(u.index, bx, (B.y + Math.min(0, P.y)) * k + BAR_LIFT, bz, fill, trail, alpha,
                      u.maxHp >= BAR_TICK_MIN ? BAR_TICK_HP / u.maxHp : 0,
                      Math.max(BAR_MIN_W, B.w * k * BAR_GROW), Math.max(BAR_MIN_H, B.h * k * BAR_GROW));
    }

    // The final (fire) or easing (flank) death pose of a dead unit into _pose and _q, plus its sinking.
    _deathPose(u, T, v, dms, fire) {
        const P = _pose, D = DEATH[u.type];
        const k = fire ? 1 : easeOut(Math.min(1, dms / POSE_MS));
        const fx = v.fallX, fz = v.fallZ, hx = Math.cos(u.heading), hz = Math.sin(u.heading);
        const sc = T.scale;   // the model's drawn size: lifts and slides grow with it
        let lift = 0;
        if (u.type === 'trooper') {
            _qt.setFromAxisAngle(_ax.set(fz, 0, -fx), D.fall * DEG * k);   // top falls along `fall`
            _q.premultiply(_qt);
            P.x += fx * D.slide * sc * k; P.z += fz * D.slide * sc * k;
            lift = D.lift * sc * k;
        } else if (u.type === 'car') {
            // roll about the long axis, top toward the fall side
            const along = fx * hx + fz * hz;
            let sx = fx - along * hx, sz = fz - along * hz;
            const L = Math.hypot(sx, sz);
            if (L > 1e-6) { sx /= L; sz /= L; } else { sx = -hz * v.side; sz = hx * v.side; }
            _qt.setFromAxisAngle(_ax.set(sz, 0, -sx), D.roll * DEG * k);
            _q.premultiply(_qt);
            P.x += fx * D.slide * sc * k; P.z += fz * D.slide * sc * k;
            lift = D.lift * sc * k;
            if (!fire && dms < POSE_END_MS) P.y += D.hop * sc * Math.sin(Math.PI * dms / POSE_END_MS);
        } else {   // suv
            const yaw = u.heading + v.side * D.twist * DEG * k;
            const cx = Math.cos(yaw), cz = Math.sin(yaw);
            _q.setFromAxisAngle(_Y, -yaw);
            _qt.setFromAxisAngle(_ax.set(cz, 0, -cx), Math.atan2(D.frontSink, 14.3) * k);   // nose down: the front sinks 1 u
            _q.premultiply(_qt);
            _qt.setFromAxisAngle(_ax.set(cx, 0, cz), -v.side * D.tilt * DEG * k);         // roll toward the fall side
            _q.premultiply(_qt);
        }
        P.y += lift;
        // sinking: ash from ASH_HOLD_MS over ASH_SINK_MS, a wreck after its life over its sink time
        const sinkK = fire ? clamp((dms - ASH_HOLD_MS) / ASH_SINK_MS, 0, 1)
                           : clamp((dms - T.wreck.life * 1000) / (T.wreck.sink * 1000), 0, 1);
        P.y -= sinkK * (0.6 * T.h + lift);
    }
}
