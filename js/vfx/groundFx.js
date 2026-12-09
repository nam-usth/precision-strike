// groundFx.js — strike-VFX layer 'ground' (owner: GROUND): the scorch decal. SPEC.md 1.7.3, 3.7.
// ============================================================================
// One mesh of 32 ground quads (one draw call, one program, made in createLayer), the oldest slot
// recycled. Everything is evaluated on the GPU from each slot's (x, z, t0) and uTime = render
// time, so the mark is a closed form of (t, ev.t0): no per-frame upload, no state.
//
// The look (the reference strike's blast mark, tuned down: SPEC 0.2 item 9, 5.1 item 6). Refine round 5:
//   - a soft, blotchy soot mass as wide as the column's base ball (core radius about 25 u: 46-55 u across),
//     its edge pushed in and out by low-frequency noise with 2-4 u features (SC2's soot is blotchy masses,
//     not a combed fringe: the round-3/4 hairs and radial streaks are gone);
//   - 10-14 soft wedge spikes, 2-4 u wide at the root, 7-17 u past the core's edge, on C.spokes(seed)'s
//     angles (those inside CORE's camera-side window first, so they continue CORE's dark spokes);
//   - it darkens only from +900 ms, under the dying ball, and is full by +1800 ms;
//   - an even brown-black at about 0.62 of the bare ground's luminance across the core (SPEC 5.1 item 6: half
//     the GIF's 0.28-0.35), never darker than 0.55 (SPEC 3.7), a little lighter in the spikes;
//   - held 15 s, faded over 10 s;
//   - a short orange crater glow (cracks and specks inside r 12 u, × 2 → 0 by +2000 ms), mostly
//     hidden by the column, showing for a moment after its base dies;
//   - overlaps never stack darker: each fragment evaluates every live mark at its point and only the
//     darkest one draws its soot (a max of darkness, not a product; SPEC 1.7.3).
// Drawn unlit before CORE's ground sprites (renderOrder 1 < 2): CORE's light disc and spokes lie on it.
// It replaces the legacy GroundDecals look ('decal'); those keep ageing for the grass clearings.
//
// Rules (SPEC 2.2): no Math.random, no wall clock, no GPU resource after createLayer(), nothing sized
// by ev.scale. Imports: './common.js' only; the timeline comes through ctx.TL.
// ============================================================================
import { TAU, PIECE, clamp, lerp, hash, spokes as spokeSet } from './common.js';

export const RAMPS = {};

const SLOTS = 32;
const PROF_W = 512;          // angle samples per slot
const R_ENC = 54;            // profile radius encoding: byte / 255 × R_ENC u (FX_SCALE 1)
const R_QUAD = 50;           // quad half size, u (FX_SCALE 1): the longest spike (about 47 u) plus margin
const DEAD = -1e9;           // t0 of an empty slot
const DEG = Math.PI / 180;

// ---- local tuning (GROUND). Distances in u at FX_SCALE 1, times in ms after impact.
const LOOK = {
    base: 25, baseVar: 1.0,              // the core radius: 1.0-1.2x the 46 u base ball across (round-5 judge)
    lobe: 1.4,                           // low-order lobes (u): the mark is not a circle
    blotch: 5.0, blotchK: [0.31, 0.62],  // the edge moves by up to +-blotch/2 u; noise frequencies (1/u): 2-4 u features
    edgeIn: 2.2, edgeOut: 1.2,           // the core's edge: a soft 3.4 u transition round the blotchy radius
    mottle: 0.22, mottleK: [0.17, 0.075], // interior tone: +-11 % in soft masses of about 6 and 13 u (no grain, no streaks)
    nSpikes: [10, 14],                   // soft wedges on C.spokes(seed)'s angles (LOW: all of CORE's 10)
    spikeLen: [8, 19],                   // past the core's edge, by the spoke's len: the soft tips read 7-14 u (judge: 7-17 u)
    spikeW: [2, 4],                      // full width at the root
    spikePow: 1.0,                       // wedge sides (1: straight)
    spikeSoft: 0.32,                     // the tip's and sides' softness, as a share of the spike's length
    spikeThin: 0.35,                     // density lost along the spike, root -> tip
    coreWin: 55,                         // CORE draws its spokes within this many degrees of the camera-down direction
    soot: [0.12, 0.095, 0.075],          // the core's colour, brown-black (SPEC 1.7.3: (0.18, 0.14, 0.11))
    sootEdge: [0.19, 0.14, 0.10],        // the fringe's: warmer, so the ground shows through brown, never grey
    aCore: 0.22,                         // soot cover across the core (joint pass 0.445 -> 0.40: core ratio at +3700 0.75 -> 0.80, 7.3 0.76-0.90;
                                         // rework phase 2, sheet M1: 0.40 -> 0.22, core 0.675 -> 0.78: the phase-1 0.80 was read against
                                         // a baseline with the old reticle's fill over the impact, M1's baseline is the bare ground)
    aEdge: 0.40,                         // ... at the core's edge and in the spikes (about 0.66)
    glow: [1.0, 0.43, 0.08], glowR: 12,  // crater glow colour and radius
    hold: 15000, fadeOut: 10000,         // ms: held, then faded (round-5 judge: hold >= 10 s, fade <= 10 s)
};
// Timing (ms). dark: the whole mark's cover (only under the dying ball); grow: its radius.
const T = {
    dark: [[900, 0], [1300, 0.45], [1800, 1]],
    grow: [[900, 0.86], [1400, 0.96], [1800, 1]],
};

// a key track as the 4 vec2 arguments of key4() in the shader (padded by holding its last key)
const k4 = tr => { const t = tr.slice(0, 4); while (t.length < 4) t.push([t[t.length - 1][0] + 1, t[t.length - 1][1]]);
                   return t.map(([m, v]) => `vec2( ${m.toFixed(1)}, ${v.toFixed(3)} )`).join(', '); };
// spoke count: the same rule as CORE (impactCore.js), so the spikes sit on its spokes' angles
const spokeCount = (seed, low, SPK) => (low ? 10 : Math.round(lerp(SPK.n[0], SPK.n[1], hash(seed, 300))));
const f3 = v => v.map(x => x.toFixed(3)).join(', ');
const LIFE = (LOOK.hold + LOOK.fadeOut) / 1000;   // s

const VS = /* glsl */`precision highp float;
uniform mat4 projectionMatrix, modelViewMatrix;
uniform vec4 uDecal[ ${SLOTS} ];   // x, z, t0 (s), unused (0)
uniform float uTime, uScale;
attribute vec3 position;           // xz: the quad corner in -1..1
attribute float aSlot;
varying vec2 vP;                   // world xz
varying float vSlot;
void main() {
  vec4 d = uDecal[ int( aSlot ) ];
  float age = uTime - d.z;
  vSlot = aSlot;
  if ( age < 0.0 || age > ${(LIFE + 0.5).toFixed(1)} ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); vP = vec2( 0.0 ); return; }
  vP = d.xy + position.xz * ${R_QUAD.toFixed(1)} * uScale;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( vP.x, 0.05, vP.y, 1.0 );
}`;

const FS = /* glsl */`precision highp float;
uniform vec4 uDecal[ ${SLOTS} ];
uniform float uTime, uScale;
uniform sampler2D uProf;
varying vec2 vP;
varying float vSlot;
const float TAU_ = 6.2831853;
float hs( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }
float vnz( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ), u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hs( i ), hs( i + vec2( 1.0, 0.0 ) ), u.x ), mix( hs( i + vec2( 0.0, 1.0 ) ), hs( i + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}
float key4( float ms, vec2 a, vec2 b, vec2 c, vec2 d ) {   // piecewise linear through 4 keys, held at both ends
  if ( ms <= a.x ) return a.y;
  if ( ms <= b.x ) return mix( a.y, b.y, ( ms - a.x ) / ( b.x - a.x ) );
  if ( ms <= c.x ) return mix( b.y, c.y, ( ms - b.x ) / ( c.x - b.x ) );
  if ( ms <= d.x ) return mix( c.y, d.y, ( ms - c.x ) / ( d.x - c.x ) );
  return d.y;
}
// soot cover of slot row (decal data d) at offset q (u) from its centre
float soot( vec2 q, vec4 d, float row ) {
  float ms = ( uTime - d.z ) * 1000.0;
  float S = uScale, r = length( q );
  if ( r > ${R_QUAD.toFixed(1)} * S ) return 0.0;
  float a = 0.0;
  if ( ms > ${T.dark[0][0].toFixed(1)} ) {
    // profile: R the reach (core or spike), G the lobed core radius, B the spike's length past the core
    vec4 pf = texture2D( uProf, vec2( atan( q.y, q.x + 1e-6 ) / TAU_, ( row + 0.5 ) / ${SLOTS.toFixed(1)} ) );
    float grow = key4( ms, ${k4(T.grow)} );
    float Re = pf.r * ${R_ENC.toFixed(1)} * S * grow, R0 = pf.g * ${R_ENC.toFixed(1)} * S * grow, L = max( pf.b * ${R_ENC.toFixed(1)} * S * grow, 0.5 * S );
    vec2 qs = q / S + row * vec2( 5.1, 2.3 );
    // the blotchy edge: low-frequency noise (2-4 u features) moves it in and out
    float bl = 0.65 * vnz( qs * ${LOOK.blotchK[0].toFixed(3)} ) + 0.35 * vnz( qs * ${LOOK.blotchK[1].toFixed(3)} + 7.3 ) - 0.5;
    float core = 1.0 - smoothstep( R0 - ${LOOK.edgeIn.toFixed(2)} * S, R0 + ${LOOK.edgeOut.toFixed(2)} * S, r - ${LOOK.blotch.toFixed(2)} * S * bl );
    // soft wedge spikes: the reach falls off across the wedge, so (Re - r) fades the sides and the tip alike
    float t = clamp( ( r - R0 ) / L, 0.0, 1.0 );
    float sp = step( 0.3 * S, Re - R0 ) * smoothstep( 0.0, ${LOOK.spikeSoft.toFixed(2)} * L + 0.6 * S, Re - r + 2.0 * S * bl )
             * ( 1.0 - ${LOOK.spikeThin.toFixed(2)} * t );
    float mott = 1.0 + ${LOOK.mottle.toFixed(3)} * ( 0.55 * vnz( qs * ${LOOK.mottleK[0].toFixed(3)} + 3.7 ) + 0.45 * vnz( qs * ${LOOK.mottleK[1].toFixed(3)} + 9.2 ) - 0.5 ) * 2.0;
    float aMax = mix( ${LOOK.aEdge.toFixed(3)}, ${LOOK.aCore.toFixed(3)}, 1.0 - smoothstep( 0.55 * R0, R0, r ) );
    a = max( core * aMax, sp * ${LOOK.aEdge.toFixed(3)} ) * mott * key4( ms, ${k4(T.dark)} );
  }
  float fade = 1.0 - clamp( ( ms - ${LOOK.hold.toFixed(1)} ) / ${LOOK.fadeOut.toFixed(1)}, 0.0, 1.0 );
  return min( a, 0.95 ) * fade;
}
void main() {
  int me = int( vSlot + 0.5 );
  vec4 dm = vec4( 0.0 );
  for ( int j = 0; j < ${SLOTS}; j++ ) if ( j == me ) dm = uDecal[ j ];
  vec2 q = vP - dm.xy;
  float A = soot( q, dm, vSlot );
  // the darkest mark at this point draws its soot; the others leave it (ties: the lower slot)
  if ( A > 0.002 ) {
    for ( int j = 0; j < ${SLOTS}; j++ ) {
      if ( j == me ) continue;
      vec4 dj = uDecal[ j ];
      vec2 qj = vP - dj.xy;
      if ( dot( qj, qj ) > ${(R_QUAD * R_QUAD).toFixed(1)} * uScale * uScale || uTime - dj.z > ${(LIFE + 1).toFixed(1)} || uTime < dj.z ) continue;
      float Aj = soot( qj, dj, float( j ) );
      if ( Aj > A + 1e-4 || ( Aj > A - 1e-4 && j < me ) ) { A = 0.0; break; }
    }
  }
  // crater glow: orange cracks and specks inside r 12, x2 -> 0 by +2000 ms
  float ms = ( uTime - dm.z ) * 1000.0, r = length( q ), S = uScale;
  vec3 glow = vec3( 0.0 );
  float gk = 2.0 * pow( clamp( 1.0 - ms / 2000.0, 0.0, 1.0 ), 2.2 );
  if ( gk > 0.0 && r < ${LOOK.glowR.toFixed(1)} * S ) {
    vec2 sq = q / S + dm.xy * 0.013;
    // thin glowing cracks (ridges of a smooth noise, in pieces) and hot specks
    float veins = ( 1.0 - smoothstep( 0.015, 0.05, abs( vnz( sq * 0.42 ) * 0.7 + vnz( sq * 1.3 + 3.0 ) * 0.3 - 0.5 ) ) ) * smoothstep( 0.35, 0.6, vnz( sq * 0.2 + 7.0 ) );
    vec2 sc = floor( sq / 0.9 );
    float speck = step( 0.9, hs( sc + 11.0 ) ) * ( 1.0 - smoothstep( 0.15, 0.4, length( fract( sq / 0.9 ) - 0.5 ) ) );
    float rr = 1.0 - smoothstep( 0.5 * ${LOOK.glowR.toFixed(1)}, ${LOOK.glowR.toFixed(1)}, r / S );
    glow = vec3( ${f3(LOOK.glow)} ) * gk * rr * ( max( veins, speck ) + 0.12 * rr );
  }
  if ( A <= 0.0 && dot( glow, glow ) <= 0.0 ) discard;
  vec3 sc = mix( vec3( ${f3(LOOK.soot)} ), vec3( ${f3(LOOK.sootEdge)} ), smoothstep( 14.0 * S, 34.0 * S, r ) );
  gl_FragColor = vec4( sc * A + glow, A );
}`;

// Smooth periodic noise in angle: a sum of a few seeded sines (whole cycles, so it wraps).
function angleNoise(seed, salt, th) {
    let v = 0;
    for (let k = 0; k < 4; k++) {
        const f = 3 + k * 2 + Math.floor(hash(seed, salt + k) * 3), ph = hash(seed, salt + 10 + k) * TAU;
        v += Math.sin(f * th + ph) / (k + 1);
    }
    return v / 2.08;   // ≈ -1..1
}

// Low-order lobes of the core radius (u): one to three bulges, so no two marks are the same circle.
function lobes(seed, th) {
    return LOOK.lobe * (0.6 * Math.sin(th + hash(seed, 8600) * TAU) + 0.55 * Math.sin(2 * th + hash(seed, 8601) * TAU)
                      + 0.35 * Math.sin(3 * th + hash(seed, 8602) * TAU));
}

// The spikes: 10-14 of C.spokes(seed, n) (n by CORE's rule), those within CORE's camera-side window first
// (CORE draws its dark spokes there, so the decal continues them), then the longest. nearA: the direction
// from the impact toward the camera on the ground (as CORE's), or null.
function spikeSet(seed, low, SPK, nearA) {
    const all = spokeSet(seed, spokeCount(seed, low, SPK));
    const nKeep = Math.min(all.length, low ? all.length : Math.round(lerp(LOOK.nSpikes[0], LOOK.nSpikes[1], hash(seed, 8001))));
    const off = a => (nearA == null ? Math.PI : Math.abs(((((a - nearA) % TAU) + 3 * Math.PI) % TAU) - Math.PI));
    return all.map(o => ({ ...o, win: off(o.a) <= LOOK.coreWin * DEG ? 1 : 0 }))
              .sort((p, q) => (q.win - p.win) || (q.len - p.len))
              .slice(0, nKeep)
              .map(o => ({ a: o.a, L: lerp(LOOK.spikeLen[0], LOOK.spikeLen[1], o.len), hw: 0.5 * lerp(LOOK.spikeW[0], LOOK.spikeW[1], o.w), win: o.win }));
}

export function createLayer(ctx) {
    const { THREE, scene } = ctx;
    const TLx = () => ctx.TL;

    // the angle profile: one row per slot. R: reach (core or spike tip), G: core radius, B: spike length.
    const prof = new Uint8Array(PROF_W * SLOTS * 4);
    const profTex = new THREE.DataTexture(prof, PROF_W, SLOTS, THREE.RGBAFormat, THREE.UnsignedByteType);
    profTex.wrapS = THREE.RepeatWrapping; profTex.wrapT = THREE.ClampToEdgeWrapping;
    profTex.magFilter = profTex.minFilter = THREE.LinearFilter;
    profTex.generateMipmaps = false; profTex.flipY = false;
    profTex.needsUpdate = true;

    // 32 quads, one draw call; a slot's quad collapses while it is empty
    const P = new Float32Array(SLOTS * 4 * 3), A = new Float32Array(SLOTS * 4), I = [];
    for (let s = 0; s < SLOTS; s++) {
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, z], k) => {
            P.set([x, 0, z], (s * 4 + k) * 3); A[s * 4 + k] = s;
        });
        const b = s * 4;
        I.push(b, b + 2, b + 1, b, b + 3, b + 2);   // wound to face up (+y)
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
    geo.setAttribute('aSlot', new THREE.BufferAttribute(A, 1));
    geo.setIndex(I);
    const decals = Array.from({ length: SLOTS }, () => new THREE.Vector4(0, 0, DEAD, 0));
    const U = { uDecal: { value: decals }, uTime: { value: 0 }, uScale: { value: 1 }, uProf: { value: profTex } };
    const mat = new THREE.RawShaderMaterial({
        uniforms: U, vertexShader: VS, fragmentShader: FS,
        transparent: true, depthTest: true, depthWrite: false,
        blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'fx-scorch';
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    scene.add(mesh);

    let next = 0, live = 0;

    // the direction from a ground point toward the camera, as CORE computes it (its spokes' window centre)
    function cameraNearA() {
        const cam = ctx.camera;
        if (!cam || !cam.matrixWorld) return null;
        const e = cam.matrixWorld.elements, bx = e[8], bz = e[10];
        return Math.hypot(bx, bz) > 1e-6 ? Math.atan2(bz, bx) : null;
    }

    // Write slot s's profile row from the impact's seed.
    function writeProfile(s, seed, low, nearA) {
        const TL = TLx(), SPK = TL.SPOKES || { n: [14, 20] };
        const spikes = spikeSet(seed, low, SPK, nearA);
        const row = s * PROF_W * 4;
        for (let i = 0; i < PROF_W; i++) {
            const th = (i + 0.5) / PROF_W * TAU;
            const R0 = LOOK.base + LOOK.baseVar * angleNoise(seed, 8400, th) + lobes(seed, th);
            let R = R0, L = 0;
            for (const o of spikes) {
                let d = Math.abs(th - o.a); if (d > Math.PI) d = TAU - d;
                const du = d * R0;                                  // arc length from the spike's axis at its root
                if (du >= o.hw) continue;
                const r = R0 + o.L * Math.pow(1 - du / o.hw, LOOK.spikePow);
                if (r > R) { R = r; L = o.L; }
            }
            prof[row + i * 4] = clamp(Math.round(R / R_ENC * 255), 0, 255);
            prof[row + i * 4 + 1] = clamp(Math.round(R0 / R_ENC * 255), 0, 255);
            prof[row + i * 4 + 2] = clamp(Math.round(L / R_ENC * 255), 0, 255);
            prof[row + i * 4 + 3] = 255;
        }
        profTex.needsUpdate = true;   // (an upload into the texture made at createLayer: no new resource)
    }

    return {
        replaces: [PIECE.DECAL],
        impact(ev) {
            const s = next; next = (next + 1) % SLOTS; live = Math.min(SLOTS, live + 1);
            writeProfile(s, ev.seed >>> 0, ctx.quality === 'LOW', cameraNearA());
            decals[s].set(ev.x, ev.z, ev.t0, 0);
        },
        update(t) {
            mesh.visible = true;
            U.uTime.value = t;
            U.uScale.value = TLx().FX_SCALE ?? 1;
        },
        warmUp() {   // one live mark, so the warm-up render draws (and uploads) everything
            writeProfile(0, 1, false, null);
            decals[0].set(0, 0, 0, 0); U.uTime.value = 2.0;
            mesh.visible = true;
        },
        clear() {
            for (const d of decals) d.set(0, 0, DEAD, 0);
            next = 0; live = 0;
        },
        disable() { mesh.visible = false; },
        stats() { return { live, next }; },
    };
}
