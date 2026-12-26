// buildings.js — the campus buildings on screen as targets: damage, fire, collapse, rubble, rebuilding.
// ============================================================================
// buildingRules.js decides (HP, damage, collapse, rebuild); this module draws it. Each building is its own mesh
// from campus.glb (given its own copy of its material here), so damage is a colour on that material. A collapse is
// a cut, not a squash: the material's shader (RUIN_*) discards everything above a jagged, floor-stepped height
// field, and that front comes down from the roof to the ruin over COLLAPSE_S. What stands after it is a gutted
// shell: broken walls (soot-black at their torn edges, dark inside, embers glowing along the edge for a while)
// around a heap of debris, concrete slabs and beams that fell from the front under gravity, and a scorch mark on
// the ground. The fall starts with a blast (_collapseBlast): fire bursts out of the walls and the roof, the camera
// shakes, and debris (THROWN_*) is thrown out of the building on ballistic arcs, tumbling, to lie in a spill
// around it. A rebuild runs the cut back up. The mound, slabs and scorch are made here at start-up and hidden
// until needed. Fire and smoke come from two particle systems of its own: the strike-VFX hub hides
// the old effects' systems, and these must burn anyway.
//
// GPU resources are all made in the constructor; impact / step / draw only write values. The simulation
// (buildingRules) draws no random numbers; the drawing uses hash() and Math.random only for particles.
//
// Interface: new Buildings(game, campus.buildings); list (rule states), impact(x, z, t0, tick) ->
// { destroyed, hits, score }, step(tick), draw(renderTime, camera), standing().
// ============================================================================
import { makeBuildings, applyBlast, stepBuildings, standing, COLLAPSE_TICKS, RISE_TICKS } from './buildingRules.js';
import { ArmyBars } from './army.js';
import { GPUParticleSystem } from '../core/vfx.js';
import { hash, clamp } from '../vfx/common.js';

const TICK = 1 / 60;
const COLLAPSE_S = COLLAPSE_TICKS * TICK, RISE_S = RISE_TICKS * TICK;
const RUIN_MIN = 3.5, RUIN_MAX = 13, RUIN_K = 0.5;   // u: the tallest broken wall left, RUIN_K x the building's height
const RUIN_FLOOR = 3.4;            // u: storey height; the walls break along floor lines (stepped edges)
const SOOT_BAND = 1.8;             // u below the torn edge that is soot-black
const EMBER_S = 18;                // s the torn edges glow after the collapse
const GRAVITY = 9.8;               // u/s²: falling slabs (1 u = 1 m)
const SCORCH_W = 9;                // u: the scorch mark past the footprint
// contact shadow (ambient occlusion where the walls meet the ground): a band round each footprint, darkest at the
// wall, AO_W (+ AO_W_TOP × height, at most AO_W_MAX) wide; gone as the walls come down, back as they rise again
const AO_W = 3, AO_W_TOP = 0.22, AO_W_MAX = 9, AO_DARK = 0.5;
const CHAR = [0.30, 0.27, 0.25];   // colour multiplier of a building burnt to its last hit point
const HIT_FLASH_S = 0.25, HIT_FLASH = [1.2, 1.08, 0.95];   // (more, and a hit block turned flat orange like a selection)
const FIRE_BELOW = 0.75;           // a building burns below this fraction of its HP
const RUBBLE_SMOKE_S = 40, RUBBLE_FIRE_S = 12;
const MOUND_MAX = 4.5;             // u: the rubble mound's height (and a quarter of the building's at most)
const MOUND_STEP = 4;              // u between the mound's outline points
const CHUNKS_PER_M2 = 1 / 9, CHUNKS_MIN = 24, CHUNKS_MAX = 280;
// the blast that starts a collapse: debris thrown out (count per m² of footprint, clamped), launched from a point
// of the building between THROWN_Y of its height, outward at THROWN_H u/s and up at THROWN_V u/s (a taller
// building throws harder: × (top / 16)^½, at most THROWN_TALL)
const THROWN_PER_M2 = 1 / 15, THROWN_MIN = 16, THROWN_MAX = 90;
const THROWN_Y = [0.25, 0.9], THROWN_H = [2.5, 8], THROWN_V = [2, 9], THROWN_TALL = 1.4, THROWN_LAG = 0.25;
// The nuke's shock front (2026-12-10, owner: "the shock wave throws the debris out, a little physics"): a building
// it brings down has its debris blown away from ground zero instead (BLOWN_H u/s out, BLOWN_V up, × a strength
// falling with the distance, BLOWN_FAR), spread ±BLOWN_SPREAD rad, tumbling BLOWN_SPIN × faster; it lands, bounces
// once (BOUNCE_V of its vertical speed, BOUNCE_H of its horizontal) and slides to rest over SLIDE_S.
const BLOWN_H = [30, 78], BLOWN_V = [5, 22], BLOWN_FAR = 170, BLOWN_SPREAD = 0.35, BLOWN_SPIN = 3;
const BOUNCE_V = 0.28, BOUNCE_H = 0.42, SLIDE_H = 0.22, SLIDE_S = 0.6;
const BLAST_SHAKE = [0.12, 0.45];  // camera trauma of a collapse, small building .. the tower
const BLAST_FIRE = [24, 110];      // flame particles bursting out of the walls and roof
const CONCRETE = [0.50, 0.48, 0.45], SOOT = [0.07, 0.065, 0.06], RUST = [0.30, 0.16, 0.10];
const BAR_ABOVE = 5, BAR_H = 1.6, BAR_TICK_HP = 500;
const BAR_MODES = ['always', 'damaged', 'off'];
const easeIn = x => x * x, easeOut = x => 1 - (1 - x) * (1 - x);

// inside a convex hull (either winding)
function insideHull(hull, x, z) {
    let s = 0;
    for (let i = 0; i < hull.length; i++) {
        const a = hull[i], b = hull[(i + 1) % hull.length], c = (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]);
        if (c !== 0) { const t = c > 0 ? 1 : -1; if (s && t !== s) return false; s = t; }
    }
    return true;
}
// distance from (x, z) to the hull's outline
function edgeDist(hull, x, z) {
    let d = Infinity;
    for (let i = 0; i < hull.length; i++) {
        const [ax, az] = hull[i], [bx, bz] = hull[(i + 1) % hull.length], ex = bx - ax, ez = bz - az;
        const t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1);
        d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t));
    }
    return d;
}
function bbox(hull) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of hull) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { x0, x1, z0, z1 };
}

// a point inside a convex hull from an integer seed (rejection inside its bounding box, by hash)
function pointIn(hull, seed) {
    const { x0, x1, z0, z1 } = bbox(hull);
    for (let k = 0; k < 24; k++) {
        const x = x0 + (x1 - x0) * hash(seed, 2 * k), z = z0 + (z1 - z0) * hash(seed, 2 * k + 1);
        if (insideHull(hull, x, z)) return [x, z];
    }
    return [(x0 + x1) / 2, (z0 + z1) / 2];
}

// the footprint's outline resampled every MOUND_STEP u (so a box gives many points, not four corners)
function outline(hull) {
    const out = [];
    for (let i = 0; i < hull.length; i++) {
        const [ax, az] = hull[i], [bx, bz] = hull[(i + 1) % hull.length];
        const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / MOUND_STEP));
        for (let k = 0; k < n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
    }
    return out;
}

// value noise 0..1 on a unit lattice (integer seed)
function vnoise(x, z, seed) {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    const c = (a, b) => hash(Math.imul(ix + a, 7919) ^ Math.imul(iz + b, 104729) ^ seed, 5);
    return (c(0, 0) * (1 - u) + c(1, 0) * u) * (1 - v) + (c(0, 1) * (1 - u) + c(1, 1) * u) * v;
}
const SPILL = 2.5;   // u: debris spilled past the footprint
// The heap's height at (x, z): rising from the walls into a lumpy pile (two octaves of noise), spilling SPILL u
// past the footprint; < 0 where there is none.
function moundHeight(hull, h, seed, x, z) {
    const d = edgeDist(hull, x, z), n = 0.65 * vnoise(x * 0.16, z * 0.16, seed) + 0.35 * vnoise(x * 0.5, z * 0.5, seed + 1);
    if (insideHull(hull, x, z)) return h * Math.min(1, 0.3 + d / 7) * (0.35 + 0.75 * n);
    if (d >= SPILL) return -1;
    return h * 0.35 * (1 - d / SPILL) * (0.3 + 0.9 * n);
}

// the rubble heap: a jittered height grid over the footprint and its spill (cells 1.2-2.5 u), flat-shaded, coloured
// concrete grey (a little of the building's own colour) with soot-black patches, ash and a few rust flecks
function moundGeometry(b, h, seed, tint) {
    const hull = b.hull, { x0, x1, z0, z1 } = bbox(hull);
    const cell = clamp(Math.sqrt(b.area) / 45, 1.2, 2.5);
    const nx = Math.ceil((x1 - x0 + 2 * SPILL) / cell) + 1, nz = Math.ceil((z1 - z0 + 2 * SPILL) / cell) + 1;
    const P = [], C = [], keep = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const k = j * nx + i, jit = cell * 0.35;
        const x = x0 - SPILL + i * cell + (hash(seed + k, 1) - 0.5) * jit, z = z0 - SPILL + j * cell + (hash(seed + k, 2) - 0.5) * jit;
        const H = moundHeight(hull, h, seed, x, z);
        keep.push(H >= 0);
        P.push(x, Math.max(0, H + (H > 0 ? (hash(seed + k, 3) - 0.5) * 0.5 : 0)), z);
        const soot = vnoise(x * 0.22, z * 0.22, seed + 7), l = 0.75 + 0.35 * hash(seed + k, 4);
        let c = [0, 1, 2].map(q => (CONCRETE[q] * 0.8 + tint[q] * 0.2) * 0.52);
        const sk = clamp((0.56 - soot) / 0.2, 0, 1);   // soot where the noise is low
        c = c.map((v, q) => (v * (1 - sk) + SOOT[q] * 1.4 * sk) * l);
        if (hash(seed + k, 6) < 0.04) c = RUST.map(v => v * l);
        C.push(c[0], c[1], c[2]);
    }
    const idx = [];
    for (let j = 0; j + 1 < nz; j++) for (let i = 0; i + 1 < nx; i++) {
        const a = j * nx + i, b2 = a + 1, c = a + nx, d = c + 1;
        if (!keep[a] && !keep[b2] && !keep[c] && !keep[d]) continue;
        if ((i + j) & 1) idx.push(a, c, b2, b2, c, d); else idx.push(a, c, d, a, d, b2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

// The ruin cut, shared by a building's material and its shadow (depth) material: discard above ruinCut(x, z) + uLift.
// ruinCut is 28-100 % of uCut by low-frequency noise, roughened, then pulled 55 % of the way onto the storey line
// below it, so walls end in broken floors and jagged teeth, not a smooth wave.
const RUIN_GLSL = `
uniform float uCut, uLift, uRuined, uEmber, uSeed;
varying vec3 vRuinW;
float rHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rNoise(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(rHash(i), rHash(i + vec2(1.0, 0.0)), u.x), mix(rHash(i + vec2(0.0, 1.0)), rHash(i + vec2(1.0, 1.0)), u.x), u.y); }
float ruinCut(vec2 p) {
  float n1 = rNoise(p * 0.085 + uSeed), n2 = rNoise(p * 0.33 + uSeed * 1.7), n3 = rNoise(p * 1.3 + uSeed * 0.3);
  float h = uCut * (0.28 + 0.72 * n1) + uCut * 0.22 * (n2 - 0.5) + 0.9 * (n3 - 0.5);
  float fl = floor(h / ${RUIN_FLOOR.toFixed(2)}) * ${RUIN_FLOOR.toFixed(2)} + 0.3;
  return max(mix(h, fl, 0.55), 0.5);
}
`;
function patchRuin(mat, uniforms, lit) {
    mat.customProgramCacheKey = () => lit ? 'ruin-lit3' : 'ruin-depth3';
    mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, uniforms);
        let v = 'varying vec3 vRuinW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vRuinW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`);
        if (lit) v = 'varying vec3 vRuinN;\n' + v.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  vRuinN = normalize( mat3( modelMatrix ) * objectNormal );`);
        sh.vertexShader = v;
        let f = RUIN_GLSL + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  float rCut = ruinCut( vRuinW.xz ) + uLift;
  if ( vRuinW.y > rCut ) discard;`);
        // floors and slabs left open (faces up or down) lie under grey ash; walls blacken toward their torn edge,
        // and only the walls' torn edges glow
        if (lit) f = 'varying vec3 vRuinN;\n' + f.replace('#include <color_fragment>', `#include <color_fragment>
  float rFlat = smoothstep( 0.6, 0.85, abs( vRuinN.y ) );
  // the floors fell in with the roof: of a floor above the ground only broken pieces stay, well below the edge
  if ( uRuined > 0.5 && abs( vRuinN.y ) > 0.7 && vRuinW.y > 0.8
       && ( vRuinW.y > rCut - 1.2 || rNoise( vRuinW.xz * 0.13 + uSeed * 2.3 ) < 0.7 ) ) discard;
  float rN =rNoise( vRuinW.xz * 0.9 + vRuinW.y );
  float rEdge = smoothstep( rCut - ${SOOT_BAND.toFixed(2)}, rCut, vRuinW.y ) * ( 0.55 + 0.45 * rN ) * ( 1.0 - rFlat );
  vec3 rAsh = vec3( 0.25, 0.235, 0.22 ) * ( 0.55 + 0.6 * rNoise( vRuinW.xz * 0.45 + 3.1 ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, rAsh, rFlat * uRuined );
  diffuseColor.rgb *= mix( 1.0, 0.22, rEdge * uRuined );
  diffuseColor.rgb *= mix( 1.0, gl_FrontFacing ? 0.85 : 0.42, uRuined * ( 1.0 - rFlat ) );`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  float rHot = smoothstep( rCut - 0.55, rCut - 0.04, vRuinW.y ) * ( 1.0 - rFlat ) * smoothstep( 0.45, 0.8, rNoise( vRuinW.xz * 0.7 + vRuinW.y * 0.5 ) );
  totalEmissiveRadiance += uEmber * rHot * vec3( 1.3, 0.38, 0.06 );`);
        sh.fragmentShader = f;
    };
    mat.needsUpdate = true;
}

// a slab: a unit box with its corners nudged (shared corners move together), flat-shaded
function slabGeometry() {
    const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = (x > 0 ? 1 : 0) + (y > 0 ? 2 : 0) + (z > 0 ? 4 : 0);
        p.setXYZ(i, x * (0.8 + 0.4 * hash(k, 1)), y * (0.7 + 0.6 * hash(k, 2)), z * (0.8 + 0.4 * hash(k, 3)));
    }
    g.computeVertexNormals();
    return g;
}

// The contact shadows of all the buildings in one mesh: per building a band from its hull outward (each corner moved
// out along the mean of its two edges' normals), attributes aA (1 at the wall, 0 outside) and aB (the building's
// index: uAlive[aB] scales it).
function contactGeometry(list) {
    const P = [], A = [], B = [];
    list.forEach((b, i) => {
        const h = b.hull, n = h.length, w = Math.min(AO_W_MAX, AO_W + AO_W_TOP * b.top);
        let area2 = 0;
        for (let k = 0; k < n; k++) { const [ax, az] = h[k], [bx, bz] = h[(k + 1) % n]; area2 += ax * bz - bx * az; }
        const s = area2 >= 0 ? 1 : -1;   // outward normal of edge (dx, dz): s × (dz, -dx)
        const nrm = k => { const [ax, az] = h[k], [bx, bz] = h[(k + 1) % n], L = Math.hypot(bx - ax, bz - az) || 1; return [s * (bz - az) / L, -s * (bx - ax) / L]; };
        const out = h.map((p, k) => {
            const a = nrm((k - 1 + n) % n), c = nrm(k);
            let mx = a[0] + c[0], mz = a[1] + c[1];
            const L = Math.hypot(mx, mz) || 1, cos = Math.max(0.5, (mx * c[0] + mz * c[1]) / L);
            mx /= L; mz /= L;
            return [p[0] + mx * w / cos, p[1] + mz * w / cos];
        });
        const v = (x, z, a) => { P.push(x, 0, z); A.push(a); B.push(i); };
        for (let k = 0; k < n; k++) {
            const j = (k + 1) % n;
            v(h[k][0], h[k][1], 1); v(out[k][0], out[k][1], 0); v(out[j][0], out[j][1], 0);
            v(h[k][0], h[k][1], 1); v(out[j][0], out[j][1], 0); v(h[j][0], h[j][1], 1);
        }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 1));
    g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 1));
    return g;
}
function contactMaterial(n) {
    return new THREE.ShaderMaterial({
        uniforms: { uAlive: { value: new Float32Array(n) } },
        vertexShader: `#define N ${Math.max(1, n)}
uniform float uAlive[N]; attribute float aA, aB; varying float vA;
void main() { vA = aA * uAlive[int(aB + 0.5)]; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying float vA;
void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, vA * vA * ${AO_DARK.toFixed(3)}); }`,
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    });
}

// the scorch mark: the footprint (alpha 1) and a band SCORCH_W past it fading out, one triangle fan
function scorchGeometry(hull, cx, cz, seed) {
    const ring = outline(hull), n = ring.length, P = [], A = [];
    const out = ring.map(([x, z], k) => { const d = Math.hypot(x - cx, z - cz) || 1, w = SCORCH_W * (0.6 + 0.8 * hash(seed, k));
        return [x + (x - cx) / d * w, z + (z - cz) / d * w]; });
    const v = (x, z, a) => { P.push(x, 0, z); A.push(a); };
    for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        v(cx, cz, 1); v(ring[j][0], ring[j][1], 1); v(ring[i][0], ring[i][1], 1);
        v(ring[i][0], ring[i][1], 1); v(ring[j][0], ring[j][1], 1); v(out[j][0], out[j][1], 0);
        v(ring[i][0], ring[i][1], 1); v(out[j][0], out[j][1], 0); v(out[i][0], out[i][1], 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 1));
    return g;
}
function scorchMaterial() {
    return new THREE.ShaderMaterial({
        uniforms: { uOpacity: { value: 0 } },
        vertexShader: `attribute float aA; varying float vA; varying vec2 vP;
void main() { vA = aA; vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float uOpacity; varying float vA; varying vec2 vP;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), u.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), u.x), u.y); }
void main() { float m = 0.55 * n(vP * 0.12) + 0.3 * n(vP * 0.5) + 0.15 * n(vP * 2.1);
  float a = smoothstep(0.0, 1.0, vA) * smoothstep(0.15, 0.6, m + 0.35 * vA) * uOpacity;
  gl_FragColor = vec4(vec3(0.045, 0.04, 0.035) * (0.7 + 0.6 * m), a * 0.85); }`,
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
const _size = new THREE.Vector2(), _ray = new THREE.Raycaster(), _from = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);

// The height of a building's roof over the point (x, z): 0 where there is none.
function roofY(mesh, x, z) {
    _ray.set(_from.set(x, 400, z), DOWN);
    const hit = _ray.intersectObject(mesh, false)[0];
    return hit ? Math.max(0, hit.point.y) : 0;
}

export class Buildings {
    constructor(game, records) {
        this.game = game;
        this.list = makeBuildings(records);
        const scene = game.scene;

        // fire and smoke of their own (the hub hides the old effects' systems)
        this.flames = new GPUParticleSystem(scene, 4000, { additive: true, core: 0.6, opacity: 0.85, flame: true }, game.vfx.scale);
        this.smoke = new GPUParticleSystem(scene, 4000, { additive: false, core: 0, opacity: 0.72, soft: 0 }, game.vfx.scale);
        this.burst = new GPUParticleSystem(scene, 1200, { additive: true, core: 0.4, opacity: 0.9, soft: 0.1 }, game.vfx.scale);   // round fire: the blast that brings one down

        // rubble: a mound per building, falling slabs and beams, a scorch mark; all made now and hidden
        const moundMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0, flatShading: true });
        const chunkCount = this.list.map(b => clamp(Math.round(b.area * CHUNKS_PER_M2), CHUNKS_MIN, CHUNKS_MAX));
        const thrownCount = this.list.map(b => clamp(Math.round(b.area * THROWN_PER_M2), THROWN_MIN, THROWN_MAX));
        const total = chunkCount.reduce((a, b) => a + b, 0) + thrownCount.reduce((a, b) => a + b, 0);
        this.chunks = new THREE.InstancedMesh(slabGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, flatShading: true }), total);
        this.chunks.castShadow = this.chunks.receiveShadow = true;
        this.chunks.frustumCulled = false;
        this.chunks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.chunks.name = 'rubble';
        const hidden = new THREE.Matrix4().makeScale(0, 0, 0), col = new THREE.Color();
        let next = 0;
        this._vis = this.list.map((b, i) => {
            const rec = records[i], mesh = rec.mesh;
            // its own material, patched with the ruin cut (and the same cut for its shadow)
            const mat = mesh.material = mesh.material.clone();
            mat.side = THREE.DoubleSide;   // a gutted shell shows the inside of its walls
            const ruin = { uCut: { value: clamp(b.top * RUIN_K, RUIN_MIN, RUIN_MAX) }, uLift: { value: 1e5 }, uRuined: { value: 0 },
                           uEmber: { value: 0 }, uSeed: { value: 17.3 * hash(i, 0x7e1) } };
            patchRuin(mat, ruin, true);
            const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
            patchRuin(depth, ruin, false);
            mesh.customDepthMaterial = depth;
            const tint = [mat.color.r, mat.color.g, mat.color.b].map(x => Math.min(1, x));
            const h = Math.min(MOUND_MAX, b.top * 0.25);
            const mound = new THREE.Mesh(moundGeometry(b, h, i * 97 + 5, tint), moundMat);
            mound.visible = false;
            mound.castShadow = mound.receiveShadow = true;
            mound.name = 'mound_' + b.id;
            scene.add(mound);
            const scorch = new THREE.Mesh(scorchGeometry(b.hull, b.cx, b.cz, i * 31 + 3), scorchMaterial());
            scorch.position.y = 0.06;
            scorch.visible = false;
            scorch.renderOrder = -1;
            scorch.name = 'scorch_' + b.id;
            scene.add(scorch);
            // slabs (floor plates) and every fifth a beam; each falls from where the collapse front passes it
            // (higher ones first) onto the heap, tilted
            const n = chunkCount[i], slabs = [];
            for (let k = 0; k < n; k++) {
                const [x, z] = pointIn(b.hull, Math.imul(i + 1, 7919) + 0x5ab + k), beam = k % 6 === 5;
                const big = hash(i * 131 + k, 9) < 0.12;   // a few big floor plates among the small debris
                const s = (big ? 2.2 + 1.8 * hash(i * 131 + k, 7) : 0.45 + 1.1 * hash(i * 131 + k, 7)) * (0.6 + 0.4 * Math.min(1, b.top / 16));
                const y = Math.max(0, moundHeight(b.hull, h, i * 97 + 5, x, z)) + s * 0.08;
                const y0 = b.top * (0.35 + 0.65 * hash(i * 7 + k, 51));
                const tilt = beam ? 0.9 : 0.55;
                slabs.push({ x, y, z, y0, d: COLLAPSE_S * 0.75 * (1 - y0 / b.top) + 0.15 * hash(k, i + 61),
                             sx: beam ? s * 1.7 : s, sy: beam ? s * 0.13 : s * 0.2, sz: beam ? s * 0.16 : s * 0.75,
                             rx: (hash(k, i + 11) - 0.5) * 2 * tilt, ry: hash(k, i + 23) * 6.3, rz: (hash(k, i + 37) - 0.5) * 2 * tilt,
                             spin: (hash(k, i + 71) - 0.5) * 4 });
                this.chunks.setMatrixAt(next + k, hidden);
                const r = hash(k, i + 41), l = 0.6 + 0.4 * hash(k, i + 43);
                if (beam) col.setRGB(RUST[0] * l, RUST[1] * l, RUST[2] * l);
                else if (r < 0.3) col.setRGB(SOOT[0] * 1.6, SOOT[1] * 1.6, SOOT[2] * 1.6);
                else col.setRGB(...[0, 1, 2].map(c => (CONCRETE[c] * 0.75 + tint[c] * 0.25) * l * 0.6));
                this.chunks.setColorAt(next + k, col);
            }
            next += n;
            // debris the blast throws out: from a point of the building, away from its centre, on a ballistic arc
            // onto the ground (or the heap) around it, tumbling; then it lies there
            const thrown = [], m = thrownCount[i], hard = Math.min(THROWN_TALL, Math.sqrt(b.top / 16));
            for (let k = 0; k < m; k++) {
                const q = i * 977 + k, [px, pz] = pointIn(b.hull, Math.imul(i + 1, 6007) + 0x7b1 + k), beam = k % 5 === 4;
                let dx = px - b.cx, dz = pz - b.cz;
                const L = Math.hypot(dx, dz);
                if (L > 0.5) { dx /= L; dz /= L; } else { const a = hash(q, 3) * Math.PI * 2; dx = Math.cos(a); dz = Math.sin(a); }
                const a = (hash(q, 5) - 0.5) * 0.7, ca = Math.cos(a), sa = Math.sin(a);   // spread about "outward"
                const ox = dx * ca - dz * sa, oz = dx * sa + dz * ca;
                const vh = hard * (THROWN_H[0] + (THROWN_H[1] - THROWN_H[0]) * hash(q, 7));
                const vy = hard * (THROWN_V[0] + (THROWN_V[1] - THROWN_V[0]) * hash(q, 11));
                const y0 = b.top * (THROWN_Y[0] + (THROWN_Y[1] - THROWN_Y[0]) * hash(q, 13));
                const sz = (0.4 + 1.0 * hash(q, 17)) * (0.6 + 0.4 * Math.min(1, b.top / 16));
                const sx = beam ? sz * 1.8 : sz, sy = beam ? sz * 0.14 : sz * 0.35, sz2 = beam ? sz * 0.16 : sz * 0.8;
                // where it comes down: the first time its arc meets the ground (or the heap, inside the footprint)
                let tl = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * y0)) / GRAVITY;
                let lx = px + ox * vh * tl, lz = pz + oz * vh * tl;
                const yr = Math.max(0, moundHeight(b.hull, h, i * 97 + 5, lx, lz)) + sy * 0.5;
                tl = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * Math.max(0, y0 - yr))) / GRAVITY;
                lx = px + ox * vh * tl; lz = pz + oz * vh * tl;
                thrown.push({ px, pz, y0, vx: ox * vh, vz: oz * vh, vy, tl, lx, lz, yr, d: THROWN_LAG * hash(q, 19),
                              sx, sy, sz: sz2, rx: hash(q, 23) * 6.3, ry: hash(q, 29) * 6.3, rz: hash(q, 31) * 6.3,
                              wx: (hash(q, 37) - 0.5) * 14, wz: (hash(q, 41) - 0.5) * 14 });
                this.chunks.setMatrixAt(next + k, hidden);
                const l = 0.55 + 0.4 * hash(q, 43);
                if (beam) col.setRGB(RUST[0] * l, RUST[1] * l, RUST[2] * l);
                else if (hash(q, 47) < 0.35) col.setRGB(SOOT[0] * 1.6, SOOT[1] * 1.6, SOOT[2] * 1.6);
                else col.setRGB(...[0, 1, 2].map(c => (CONCRETE[c] * 0.6 + tint[c] * 0.4) * l * 0.7));
                this.chunks.setColorAt(next + k, col);
            }
            const v = { rec, mesh, mat, ruin, scorch, base: mat.color.clone(), mound, chunk0: next - n, slabs, thrown0: next, thrown,
                        hitT0: -Infinity, fellT0: Infinity, riseT0: -Infinity, bar: null, fireSpots: [] };
            next += m;
            // fire spots on the roof: up to 6, spread over the footprint, each at the height of the roof there (a low
            // wing's, not the tower's); a point over a courtyard or a gap is passed over
            const spots = clamp(Math.round(b.area / 250), 1, 6);
            mesh.updateMatrixWorld(true);
            for (let s = 0; v.fireSpots.length < spots && s < spots + 12; s++) {
                const [x, z] = pointIn(b.hull, Math.imul(i + 1, 7919) + 0xf17 + s), y = roofY(mesh, x, z);
                if (y >= 3) v.fireSpots.push([x, z, y]);
            }
            if (!v.fireSpots.length) v.fireSpots.push([b.cx, b.cz, b.top]);
            return v;
        });
        this.chunks.instanceMatrix.needsUpdate = true;
        if (this.chunks.instanceColor) this.chunks.instanceColor.needsUpdate = true;
        scene.add(this.chunks);
        this.contact = new THREE.Mesh(contactGeometry(this.list), contactMaterial(this.list.length));
        this.contact.material.uniforms.uAlive.value.fill(1);
        this.contact.position.y = 0.04;
        this.contact.renderOrder = -2;
        this.contact.frustumCulled = false;
        this.contact.name = 'contact-shadows';
        scene.add(this.contact);
        this.bars = new ArmyBars(scene, this.list.length);
        this.bars.mesh.name = 'building-bars';
        this._rubbleDirty = false;
    }

    standing() { return standing(this.list); }

    // The standing building under the game point (x, z) and the height of its roof there: { b, y }, or null.
    roofUnder(x, z) {
        let best = null;
        for (const b of this.list) {
            if (!b.alive || !insideHull(b.hull, x, z)) continue;
            const y = roofY(this._vis[b.index].mesh, x, z);
            if (y >= 3 && (!best || y > best.y)) best = { b, y };
        }
        return best;
    }

    // One bomb (game._detonate). t0: the impact's time (s), tick: the game tick it lands in.
    // damageOf: buildingRules.applyBlast's (the nuke's damage), or null (a bomb's).
    // blast: { x, z }, ground zero of a nuke (its shock front blows the debris away), or null.
    impact(x, z, t0, tick, damageOf = null, blast = null) {
        const before = this.list.map(b => b.hp);
        const res = applyBlast(this.list, x, z, tick, damageOf);
        for (const b of res.hits) {
            const v = this._vis[b.index];
            v.hitT0 = t0;
            v.bar = { t0, from: before[b.index] / b.maxHp };
        }
        for (const b of res.destroyed) {
            const v = this._vis[b.index];
            v.hitT0 = t0;
            v.fellT0 = t0;
            v.bar = null;
            v.dust = false;
            v.blown = blast ? this._blow(v, b, blast.x, blast.z) : false;
            // when the last slab lies still (draw writes the debris until then, and leaves it alone after)
            v.still = false;
            v.stillS = Math.max(0, ...v.slabs.map(S => S.d + Math.sqrt(2 * Math.max(0, S.y0 - S.y) / GRAVITY)),
                ...v.thrown.map(S => S.d + (v.blown ? S.b.t1 + S.b.t2 + SLIDE_S : S.tl)));
        }
        return res;
    }

    // The debris of building b blown away from ground zero (bx, bz): each piece's flight, bounce and slide (drawing
    // only: the seed is the piece's own hash, so the same blast throws the same way). Returns true.
    _blow(v, b, bx, bz) {
        const f = clamp(1.25 - Math.hypot(b.cx - bx, b.cz - bz) / BLOWN_FAR, 0.35, 1);
        v.thrown.forEach((S, k) => {
            const q = b.index * 977 + k;
            let dx = S.px - bx, dz = S.pz - bz;
            const L = Math.hypot(dx, dz);
            if (L > 0.5) { dx /= L; dz /= L; } else { const a = hash(q, 3) * Math.PI * 2; dx = Math.cos(a); dz = Math.sin(a); }
            const a = (hash(q, 53) - 0.5) * 2 * BLOWN_SPREAD, ca = Math.cos(a), sa = Math.sin(a);
            const ox = dx * ca - dz * sa, oz = dx * sa + dz * ca;
            const vh = f * (BLOWN_H[0] + (BLOWN_H[1] - BLOWN_H[0]) * hash(q, 59));
            const vy = f * (BLOWN_V[0] + (BLOWN_V[1] - BLOWN_V[0]) * hash(q, 61));
            const rest = S.sy * 0.5;
            const t1 = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * Math.max(0, S.y0 - rest))) / GRAVITY;
            const x1 = S.px + ox * vh * t1, z1 = S.pz + oz * vh * t1;
            const vy2 = BOUNCE_V * Math.abs(vy - GRAVITY * t1), vh2 = BOUNCE_H * vh, t2 = 2 * vy2 / GRAVITY;
            const x2 = x1 + ox * vh2 * t2, z2 = z1 + oz * vh2 * t2;
            const vh3 = SLIDE_H * vh, d3 = vh3 * SLIDE_S / 2;   // decelerating evenly to rest
            S.b = { ox, oz, vh, vy, t1, x1, z1, vy2, vh2, t2, x2, z2, vh3, rest, fx: x2 + ox * d3, fz: z2 + oz * d3 };
        });
        return true;
    }

    // One fixed tick: rebuilding (rules), fire on damaged roofs, smoke over rubble.
    step(tick) {
        for (const b of stepBuildings(this.list, tick)) {
            const v = this._vis[b.index];
            v.riseT0 = this.game.simTime + TICK;
            v.fellT0 = Infinity;
            v.bar = null;
            this._rubbleDirty = true;
        }
        const now = this.game.simTime, R = Math.random;
        for (const b of this.list) {
            const v = this._vis[b.index];
            if (b.alive) {
                const lost = 1 - b.hp / b.maxHp;
                if (lost <= 1 - FIRE_BELOW || now < v.riseT0 + RISE_S) continue;
                const k = (lost - (1 - FIRE_BELOW)) / FIRE_BELOW;   // 0..1 as it burns down
                for (const [x, z, y] of v.fireSpots) if (R() < 0.35 + 0.5 * k) this._flame(now, x, y, z, 0.6 + 0.6 * k);
                if (tick % 4 === 0) for (const [x, z, y] of v.fireSpots) this._smoke(now, x, y + 3, z, 0.8 + k, 0.08);
                continue;
            }
            const since = now - v.fellT0;
            if (since < 0) continue;
            if (!v.dust && since >= 0) { v.dust = true; this._collapseBlast(now, b); this._collapseDust(now, b); }
            if (since < COLLAPSE_S) {   // the collapse: dust pouring off the sinking walls
                if (tick % 2 === 0) for (const [x, z] of v.fireSpots) this._smoke(now, x + (R() - 0.5) * 10, 2 + R() * b.top * 0.5, z + (R() - 0.5) * 10, 1.6, 0.45, true);
            } else if (since < COLLAPSE_S + RUBBLE_SMOKE_S) {   // the rubble smoulders
                const k = 1 - (since - COLLAPSE_S) / RUBBLE_SMOKE_S;
                if (since < COLLAPSE_S + RUBBLE_FIRE_S) for (const [x, z] of v.fireSpots) if (R() < 0.3 * k) this._flame(now, x, 2, z, 0.5 * k + 0.3);
                if (tick % 6 === 0) for (const [x, z] of v.fireSpots) this._smoke(now, x, 3, z, 0.7 + 0.5 * k, 0.1);
            }
        }
    }

    // A fire spot's flames this tick: a tall tongue licking up (cooling as it rises), now and then a hot one, a low
    // wide fire bed under them that joins the tongues into one burning mass, and sparks. (Each sprite's centre sits
    // a fifth of its size above the roof: lower, the roof cuts a straight line through it.)
    _flame(now, x, y, z, s) {
        const R = Math.random, sz = (6.5 + R() * 5.5) * s;
        this.flames.emit(now, x + (R() - 0.5) * 6, y + 0.15 * sz, z + (R() - 0.5) * 6, (R() - 0.5) * 2, 7 + R() * 7, (R() - 0.5) * 2,
            0.6 + R() * 0.35, sz, sz * 0.6, 1.0, 0.5, 0.1, 0.45, 0.05, 0.01, -3, 0, 0.6);
        if (R() < 0.5) {
            const w = sz * (1.3 + 0.5 * R());
            this.flames.emit(now, x + (R() - 0.5) * 7, y + 0.22 * w, z + (R() - 0.5) * 7, (R() - 0.5) * 1.5, 2 + R() * 2, (R() - 0.5) * 1.5,
                0.45 + R() * 0.25, w, w * 0.8, 1.3, 0.85, 0.3, 0.9, 0.3, 0.04, 0, 0, 0.55);
        }
        if (R() < 0.3) this.flames.emit(now, x + (R() - 0.5) * 4, y, z + (R() - 0.5) * 4, 0, 10 + R() * 6, 0,
            0.4 + R() * 0.2, sz * 0.7, sz * 0.25, 1.5, 1.1, 0.5, 1.0, 0.35, 0.05, -5, 0, 0.75);
        if (R() < 0.6) this.game.vfx?.ember(now, x + (R() - 0.5) * 6, y + 2 + R() * 5, z + (R() - 0.5) * 6, 0.8 + 0.4 * s);
    }

    _smoke(now, x, y, z, s, grey, dust = false) {
        const R = Math.random, g = grey + R() * 0.04;
        const c = dust ? [g + 0.05, g, g - 0.05] : [g, g, g];
        this.smoke.emit(now, x + (R() - 0.5) * 3, y, z + (R() - 0.5) * 3, (R() - 0.5) * 3, (dust ? 3 : 7) + R() * 4, (R() - 0.5) * 3,
            (dust ? 2.4 : 3.2) + R(), 6 * s, (20 + R() * 10) * s, c[0], c[1], c[2], c[0] * 0.6, c[1] * 0.6, c[2] * 0.6, -0.4, 0, dust ? 0.5 : 0.55);
    }

    // the blast that brings a building down: fire bursting out of its walls (outward, at every height) and its
    // roof (up), a flash of light, a short dark burst after the fire, and the camera shaking with its size
    _collapseBlast(now, b) {
        const R = Math.random, ring = outline(b.hull), size = clamp(b.area * b.top / 60000, 0, 1);
        const n = Math.round(BLAST_FIRE[0] + (BLAST_FIRE[1] - BLAST_FIRE[0]) * size);
        for (let i = 0; i < n; i++) {
            const roof = i % 4 === 3;
            let x, z, y, vx, vy, vz;
            if (roof) {
                [x, z] = pointIn(b.hull, Math.floor(R() * 1e6));
                y = b.top; vx = (R() - 0.5) * 6; vy = 14 + R() * 14; vz = (R() - 0.5) * 6;
            } else {
                const p = ring[Math.floor(R() * ring.length)];
                let dx = p[0] - b.cx, dz = p[1] - b.cz;
                const L = Math.hypot(dx, dz) || 1;
                dx /= L; dz /= L;
                x = p[0]; z = p[1]; y = b.top * (0.1 + 0.85 * R());
                const sp = 9 + R() * 12;
                vx = dx * sp + (R() - 0.5) * 4; vy = 3 + R() * 8; vz = dz * sp + (R() - 0.5) * 4;
            }
            // rolling balls of fire, two to a point (flame tongues stood on the walls like candles)
            const sz = (9 + R() * 7) * (0.7 + 0.6 * size), lag = R() * 0.12;
            for (const q of [0, 1]) {
                const f = 1.4 - 0.45 * q;
                this.burst.emit(now, x + (R() - 0.5) * 3, y + (R() - 0.5) * 3, z + (R() - 0.5) * 3, vx * f, vy * f, vz * f, 0.5 + R() * 0.45,
                    sz * (0.5 + 0.15 * q), sz * (1.3 + 0.3 * q), 1.0, 0.5, 0.14, 0.6, 0.12, 0.02, -2, lag, 0.6);
            }
        }
        for (let i = 0; i < Math.round(n / 3); i++) {   // dark smoke chasing the fire out
            const p = ring[Math.floor(R() * ring.length)], dx = p[0] - b.cx, dz = p[1] - b.cz, L = Math.hypot(dx, dz) || 1;
            const g = 0.16 + R() * 0.06, sp = 5 + R() * 6;
            this.smoke.emit(now, p[0], b.top * (0.2 + 0.7 * R()), p[1], dx / L * sp, 4 + R() * 6, dz / L * sp,
                3 + R() * 2, 10, 28 + R() * 12, g, g, g, 0.1, 0.1, 0.1, -0.3, 0.25 + R() * 0.3, 0.7);
        }
        const g = this.game;
        if (g.vfx) for (let i = 0; i < n; i++) {   // a burst of sparks thrown out with the fire
            const p = ring[Math.floor(R() * ring.length)], dx = p[0] - b.cx, dz = p[1] - b.cz, L = Math.hypot(dx, dz) || 1, sp = 6 + R() * 14;
            g.vfx.ember(now, p[0], b.top * (0.2 + 0.8 * R()), p[1], 1.3, dx / L * sp, dz / L * sp);
        }
        if (g.stage && g.stage.addShake) g.stage.addShake(BLAST_SHAKE[0] + (BLAST_SHAKE[1] - BLAST_SHAKE[0]) * size);
        if (g.vfx && g.vfx._flashLight) g.vfx._flashLight({ x: b.cx, y: b.top * 0.6, z: b.cz }, 0xffa050, 5, 40 + Math.sqrt(b.area) * 2, 0.7);
    }

    // a building comes down: a ring of dust rolling out over its footprint and a dark plume
    _collapseDust(now, b) {
        const R = Math.random, r = Math.sqrt(b.area / Math.PI), n = clamp(Math.round(r * 1.5), 16, 60);
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + R() * 0.2, sp = 10 + R() * 10;
            const g = 0.42 + R() * 0.08;
            this.smoke.emit(now, b.cx + Math.cos(a) * r * 0.8, 2 + R() * 3, b.cz + Math.sin(a) * r * 0.8,
                Math.cos(a) * sp, 2 + R() * 3, Math.sin(a) * sp, 2.2 + R(), 10, 30 + R() * 10,
                g, g * 0.95, g * 0.88, 0.3, 0.29, 0.27, 0, R() * 0.4, 0.55);
        }
        for (let i = 0; i < 12; i++) {
            const g = 0.22 + R() * 0.05;
            this.smoke.emit(now, b.cx + (R() - 0.5) * r, b.top * 0.5, b.cz + (R() - 0.5) * r, (R() - 0.5) * 3, 8 + R() * 6, (R() - 0.5) * 3,
                4 + R() * 2, 14, 40 + R() * 14, g, g, g, 0.12, 0.12, 0.12, -0.5, i * 0.12, 0.6);
        }
    }

    draw(renderTime, camera) {
        const now = renderTime, game = this.game;
        // the fires light the roof, the walls and the ground round them (vfx.fireLight)
        if (game.vfx) for (const b of this.list) {
            const v = this._vis[b.index];
            if (!v.fireSpots?.length) continue;
            let k = 0, roof = false;
            if (b.alive) {
                const lost = 1 - b.hp / b.maxHp;
                if (lost > 1 - FIRE_BELOW && now >= v.riseT0 + RISE_S) { k = 0.6 + 0.6 * (lost - (1 - FIRE_BELOW)) / FIRE_BELOW; roof = true; }
            } else {
                const since = now - v.fellT0;
                if (since >= COLLAPSE_S && since < COLLAPSE_S + RUBBLE_FIRE_S) k = 0.3 + 0.5 * (1 - (since - COLLAPSE_S) / RUBBLE_FIRE_S);
            }
            if (k > 0) for (const [x, z, y] of v.fireSpots) game.vfx.fireLight(x, roof ? y + 3 : 4, z, 26 + 12 * k, 0.6 * k);
        }
        const mode = BAR_MODES.includes(game.settings?.healthBars) ? game.settings.healthBars : 'always';
        const hidden = _m.makeScale(0, 0, 0).clone();
        let chunksDirty = this._rubbleDirty;
        this._rubbleDirty = false;
        for (const b of this.list) {
            const v = this._vis[b.index], mesh = v.mesh;
            const fell = now - v.fellT0, rise = now - v.riseT0;
            // ---- the building
            let char = 1 - b.hp / b.maxHp;
            const U = v.ruin, high = b.top + 2;
            if (fell >= 0) {   // the collapse front comes down from the roof (accelerating), then the ruin
                const t = Math.min(1, fell / COLLAPSE_S);
                U.uLift.value = high * (1 - easeIn(t));
                U.uRuined.value = Math.min(1, 0.4 + t);
                U.uEmber.value = t * clamp(1 - (fell - COLLAPSE_S) / EMBER_S, 0, 1) * (0.85 + 0.15 * Math.sin(now * 7.1 + b.index));
                char = 1;
            } else if (rise >= 0 && rise < RISE_S) {   // rebuilt: the walls run back up out of the ruin
                const t = rise / RISE_S;
                U.uLift.value = high * easeOut(t);
                U.uRuined.value = 1 - t;
                U.uEmber.value = 0;
            } else { U.uLift.value = 1e5; U.uRuined.value = 0; U.uEmber.value = 0; }
            mesh.userData.ruin = !b.alive;
            // its contact shadow: fades as the walls come down, back as they rise
            this.contact.material.uniforms.uAlive.value[b.index] = fell >= 0 ? 1 - clamp(fell / COLLAPSE_S, 0, 1)
                : rise >= 0 && rise < RISE_S ? rise / RISE_S : 1;
            // trees on its roof (campus.plantTrees): gone from the first moment of the collapse until it stands again
            const roofUp = fell < 0 && !(rise >= 0 && rise < RISE_S);
            for (const t of v.rec.roofTrees || []) t.visible = roofUp;
            const c = v.base, k = char;
            let r = c.r * (1 + (CHAR[0] - 1) * k), g = c.g * (1 + (CHAR[1] - 1) * k), bl = c.b * (1 + (CHAR[2] - 1) * k);
            const hit = now - v.hitT0;
            if (hit >= 0 && hit < HIT_FLASH_S) { const f = 1 - hit / HIT_FLASH_S; r *= 1 + (HIT_FLASH[0] - 1) * f; g *= 1 + (HIT_FLASH[1] - 1) * f; bl *= 1 + (HIT_FLASH[2] - 1) * f; }
            v.mat.color.setRGB(r, g, bl);

            // ---- the rubble: grows in as the walls come down, gone when it is rebuilt
            // (while rebuilt: the heap, slabs and scorch shrink and fade away over RISE_S)
            const clearing = fell < 0 && rise >= 0 && rise < RISE_S ? 1 - easeOut(rise / RISE_S) : 0;
            const showRubble = fell >= 0 || clearing > 0;
            const rub = fell >= 0 ? clamp((fell / COLLAPSE_S - 0.2) / 0.8, 0, 1) : clearing;
            v.mound.visible = rub > 0;
            if (rub > 0) v.mound.scale.y = Math.max(0.01, easeOut(rub));
            v.scorch.visible = showRubble;
            v.scorch.material.uniforms.uOpacity.value = fell >= 0 ? clamp(fell / 0.6, 0, 1) : clearing;
            if ((showRubble || v.rubbleShown) && !(fell >= 0 && v.still)) {
                v.still = fell > v.stillS;
                for (let k = 0; k < v.slabs.length; k++) {
                    const S = v.slabs[k];
                    let y = S.y, k2 = 1, sp = 0;
                    if (fell >= 0) {   // falls from the front under gravity, tumbling, and lands on the heap
                        const tf = fell - S.d;
                        if (tf < 0) { this.chunks.setMatrixAt(v.chunk0 + k, hidden); continue; }
                        y = Math.max(S.y, S.y0 - 0.5 * GRAVITY * tf * tf);
                        const land = Math.sqrt(2 * Math.max(0, S.y0 - S.y) / GRAVITY);
                        sp = S.spin * Math.max(0, land - tf);
                    } else k2 = clearing;
                    if (k2 <= 0) { this.chunks.setMatrixAt(v.chunk0 + k, hidden); continue; }
                    y -= (1 - k2) * S.sy * 1.5;
                    _m.compose(_p.set(S.x, y, S.z), _q.setFromEuler(_e.set(S.rx + sp, S.ry, S.rz + sp * 0.6)), _s.set(S.sx * k2, S.sy * k2, S.sz * k2));
                    this.chunks.setMatrixAt(v.chunk0 + k, _m);
                }
                for (let k = 0; k < v.thrown.length; k++) {   // thrown out by the blast, then lying in the spill
                    const S = v.thrown[k], B = v.blown ? S.b : null;
                    let x = B ? B.fx : S.lx, y = B ? B.rest : S.yr, z = B ? B.fz : S.lz, t = B ? B.t1 + B.t2 + SLIDE_S : S.tl, k2 = 1, spin = B ? BLOWN_SPIN : 1;
                    if (fell >= 0) {
                        t = fell - S.d;
                        if (t < 0) { this.chunks.setMatrixAt(v.thrown0 + k, hidden); continue; }
                        if (B) {   // blown: the flight, one bounce, a slide to rest
                            if (t < B.t1) { x = S.px + B.ox * B.vh * t; z = S.pz + B.oz * B.vh * t; y = S.y0 + B.vy * t - 0.5 * GRAVITY * t * t; }
                            else if (t < B.t1 + B.t2) { const u = t - B.t1; x = B.x1 + B.ox * B.vh2 * u; z = B.z1 + B.oz * B.vh2 * u; y = B.rest + B.vy2 * u - 0.5 * GRAVITY * u * u; }
                            else if (t < B.t1 + B.t2 + SLIDE_S) { const u = t - B.t1 - B.t2, d = B.vh3 * (u - 0.5 * u * u / SLIDE_S); x = B.x2 + B.ox * d; z = B.z2 + B.oz * d; }
                            else t = B.t1 + B.t2 + SLIDE_S;
                        } else if (t < S.tl) { x = S.px + S.vx * t; z = S.pz + S.vz * t; y = S.y0 + S.vy * t - 0.5 * GRAVITY * t * t; }
                        else t = S.tl;
                    } else k2 = clearing;
                    if (k2 <= 0) { this.chunks.setMatrixAt(v.thrown0 + k, hidden); continue; }
                    y -= (1 - k2) * S.sy * 1.5;   // cleared away: it shrinks and sinks into the ground
                    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(S.rx + S.wx * spin * t, S.ry, S.rz + S.wz * spin * t)), _s.set(S.sx * k2, S.sy * k2, S.sz * k2));
                    this.chunks.setMatrixAt(v.thrown0 + k, _m);
                }
                chunksDirty = true;
                v.rubbleShown = showRubble;
            }

            // ---- the health bar
            // (only once damaged, also in the mode 'always': 45 full bars hid the campus and the enemies' own bars)
            const want = b.alive && fell < 0 && mode !== 'off' && b.hp < b.maxHp && !(rise >= 0 && rise < RISE_S);
            if (!want) { this.bars.hide(b.index); continue; }
            let fill = b.hp / b.maxHp, trail = fill;
            if (v.bar) {
                if (v.bar.t0 > now) fill = trail = v.bar.from;
                else trail = v.bar.from + (fill - v.bar.from) * clamp(((now - v.bar.t0) * 1000 - 600) / 300, 0, 1);
            }
            const w = clamp(Math.sqrt(b.area) * 0.5, 8, 26);
            this.bars.set(b.index, b.cx, b.top + BAR_ABOVE, b.cz, fill, trail, 1, BAR_TICK_HP / b.maxHp, w, BAR_H);
        }
        if (chunksDirty) this.chunks.instanceMatrix.needsUpdate = true;
        const r = game.stage && game.stage.renderer;
        if (r) this.bars.material.uniforms.uViewH.value = r.getDrawingBufferSize(_size).y;
        this.bars.commit();
        this.flames.flush(now);
        this.burst.flush(now);
        this.smoke.flush(now);
    }
}
