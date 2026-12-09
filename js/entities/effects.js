// effects.js — ground effects of the strike ability: the aim reticles (a fixed pool) and the scorch decals.
// ============================================================================
// Timers count fixed ticks (60 Hz), so everything follows the simulation clock. No random numbers and no clock
// (I-12): a decal's look comes from hash(seed). Every mesh and material here is made once at init and never
// disposed, so each shader is compiled exactly once (ABILITY_SPEC I-6).
// ============================================================================
import { RETICLE_RADIUS, TICK_HZ } from './strikePlan.js';
import { hash } from '../vfx/common.js';

const TAU = Math.PI * 2;
const disc = new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2);   // shared, unit radius

const DECAL_VERT = /* glsl */`
    varying vec2 vP;
    void main() {
        vP = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

const NOISE = /* glsl */`
    // sine-free hash: sin() of large arguments loses precision on GPUs and
    // shows up as diagonal stripes
    float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
    }
    float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
        return v;
    }
`;

// ============================================================================
// Ground decal: blast mark with cooling emissive veins (SC2 "Blast Mark" +
// CraterSplat_Emissive). Units: the decal disc has radius DECAL_R.
// ============================================================================
const DECAL_R = 30;
const DECAL_LIFE = 7;   // s
const DECAL_FRAG = /* glsl */`
    uniform float uAge, uLife, uSeed, uCrater;
    varying vec2 vP;
    ${NOISE}
    void main() {
        vec2 p = vP;
        float r = length(p);
        vec2 dir = p / max(r, 1e-4);
        vec2 sd = vec2(uSeed, uSeed * 1.7);

        // blast mark: irregular splat with spiky rays
        float ray = pow(noise(dir * 6.0 + sd), 3.0);
        float edgeC = uCrater * (0.8 + 0.35 * fbm(dir * 2.5 + sd) + 0.5 * ray);
        float splat = 1.0 - smoothstep(edgeC * 0.6, edgeC, r);
        float grain = fbm(p * 7.0 + sd);
        float charA = splat * (0.9 - 0.4 * smoothstep(0.0, edgeC, r));

        // cooling crater glow
        float heat  = exp(-uAge * 1.1);
        float veins = smoothstep(0.55, 0.72, fbm(p * 6.0 + sd * 2.0));
        float glowC = splat * heat * (veins * 0.9 + exp(-r * r / (edgeC * edgeC * 0.12)) * 1.3);

        float glow = clamp(glowC, 0.0, 1.0);
        vec3 hot = mix(vec3(0.42, 0.04, 0.0), vec3(1.0, 0.36, 0.04), smoothstep(0.1, 0.65, glow));
        hot = mix(hot, vec3(1.9, 1.05, 0.35), smoothstep(0.8, 1.0, glow));   // past 1: it blooms
        vec3 charCol = mix(vec3(0.025, 0.02, 0.018), vec3(0.11, 0.09, 0.075), grain);

        float fade = 1.0 - smoothstep(uLife - 2.5, uLife, uAge);
        float a = max(charA, glow) * fade;
        if (a < 0.01) discard;
        gl_FragColor = vec4(mix(charCol, hot, glow), a);
    }
`;

function decalMaterial() {
    return new THREE.ShaderMaterial({
        uniforms: {
            uAge: { value: 0 }, uLife: { value: DECAL_LIFE },
            uSeed: { value: 0 }, uCrater: { value: 0.6 },
            // not in the shader: ground.js clears the grass under a decal whose uBurn is above 0 (the old burning
            // ground); scorch decals never burn, so it stays 0
            uBurn: { value: 0 },
        },
        vertexShader: DECAL_VERT, fragmentShader: DECAL_FRAG,
        transparent: true, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
}

// An integer key for hash() from any finite seed: an integer is used as it is (uint32), a fraction such as
// hash(n) in [0, 1) is spread over 32 bits (hash() would truncate it to 0).
const seedKey = seed => (Number.isInteger(seed) ? seed >>> 0 : Math.floor(Math.abs(seed) * 4294967296) >>> 0);

// Fixed pool; the oldest decal is recycled when all are in use. Materials are
// created once and never disposed, so the shader is compiled exactly once.
export class GroundDecals {
    constructor(scene, count = 20) {
        this.items = [];
        for (let i = 0; i < count; i++) {
            const m = new THREE.Mesh(disc, decalMaterial());
            m.scale.setScalar(DECAL_R);
            m.visible = false;
            m.renderOrder = 1;
            scene.add(m);
            this.items.push({ mesh: m, u: m.material.uniforms });
        }
        this._next = 0;
    }

    // A scorch mark at (x, z). seed (finite number; the hub's impact seed) sets its shape, size and turn.
    add(x, z, seed) {
        if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(seed))
            throw new Error(`GroundDecals.add: non-finite x, z or seed (${x}, ${z}, ${seed})`);
        const d = this.items[this._next], k = seedKey(seed);
        this._next = (this._next + 1) % this.items.length;
        d.mesh.position.set(x, 0.06 + this._next * 0.002, z);   // stagger to avoid z-fighting
        d.mesh.rotation.y = hash(k, 3) * TAU;
        d.mesh.visible = true;
        d.u.uAge.value = 0;
        d.u.uLife.value = DECAL_LIFE;
        d.u.uSeed.value = hash(k, 1) * 10;
        d.u.uCrater.value = 0.5 + hash(k, 2) * 0.2;
        return d;
    }

    step() {
        for (const d of this.items) {
            if (!d.mesh.visible) continue;
            d.u.uAge.value += 1 / TICK_HZ;
            if (d.u.uAge.value >= d.u.uLife.value) d.mesh.visible = false;
        }
    }
}

// ============================================================================
// Aim reticles: SC2's small double salmon ring, mottled, with a faint dark-red
// countdown arc whose track lights up over the last 300 ms, and a centre dot,
// no blinking. Drawn under CORE's lit ground and every fire sprite
// (RETICLE_ORDER). All reticles come from ReticlePool: one ShaderMaterial each
// (their own uniforms), one shared program, all made at init.
// ============================================================================
const RETICLE_FRAG = /* glsl */`
    uniform float uProgress, uAlpha, uR, uK, uLeft;
    uniform vec2 uC;
    varying vec2 vP;
    ${NOISE}
    // 1 inside the band [a, b] (world u), with a soft edge of e u
    float band(float r, float a, float b, float e) { return smoothstep(a - e, a + e, r) * (1.0 - smoothstep(b - e, b + e, r)); }
    // static value noise around the ring: n lobes over f in 0..1 (periodic), 0..1, seeded per ring
    float lobes(float f, float n, float seed) {
        float u = f * n, i = floor(u), k = fract(u);
        k = k * k * (3.0 - 2.0 * k);
        return mix(hash(vec2(mod(i, n), seed)), hash(vec2(mod(i + 1.0, n), seed)), k);
    }
    void main() {
        // aim ring (docs/sc2/gif_aircraft.md section 8): uR = ring radius, uK = the mesh's scale
        // (uR + 3.5, room for the haze outside the rim), uC = the aim point (world x, z),
        // uLeft = seconds to the impact tick (negative after it)
        float rw = length(vP) * uK;             // world u from the aim point
        float e = 0.4;
        // camera side: cosN = 1 at the point nearest the camera (the bottom on screen), -1 at the far
        // point; nearK = 1 on the near half, 0 on the far half
        vec2 toCam = cameraPosition.xz - uC;
        float cosN = dot(vP, toCam) / max(length(vP) * length(toCam), 1e-5);
        float nearK = smoothstep(-0.35, 0.35, cosN);
        float f = fract(atan(vP.x, -vP.y) / 6.2831853);           // 0..1 clockwise from screen-up
        // mottle (GIF rings are translucent and uneven, not clean vector bands): static angular noise,
        // 10 + 23 lobes, mean 1, 0.82..1.18, so a band's alpha varies 0.7..1.0 of its local peak and
        // its mean alpha (the +60 R over the floor of round 2) is unchanged
        float seed = fract(uC.x * 0.1371 + uC.y * 0.0713) * 97.0;
        float m = 0.82 + 0.36 * (0.7 * lobes(f, 10.0, seed) + 0.3 * lobes(f, 23.0, seed + 31.0));
        float outer = band(rw, uR - 2.5, uR, e);                  // 2.5 u band at the rim
        // inner band at 0.7 R: 1.5 u wide on the far side, widening to 3 u at the point nearest the
        // camera (GIF ring C: 4-5 px at the bottom, 3 px at the top)
        float hw = 0.75 + 0.75 * max(cosN, 0.0);
        float inner = band(rw, 0.7 * uR - hw, 0.7 * uR + hw, e);
        // countdown arc between the rings, dark red: full at the click, empty at the exact impact tick;
        // starts at screen-up (world -z), clockwise from above. Over the last 300 ms its whole track
        // lights up (a 0.1 -> 0.18): locked on. Refine round 4: the GIF's rings are static and carry no
        // arc, so it is only a faint hint (a <= 0.2; round 3 had 0.75) under the double ring.
        float track = band(rw, 0.83 * uR - 0.6, 0.83 * uR + 0.6, 0.25);
        float arc = track * step(f, 1.0 - uProgress) * step(uProgress, 0.999);
        float lockK = 1.0 - clamp(uLeft / 0.3, 0.0, 1.0);
        float aArc = max(arc * 0.18, track * step(0.0, uLeft) * step(1e-3, lockK) * (0.1 + 0.08 * lockK));
        float dotC = 1.0 - smoothstep(0.5 - 0.15, 0.5 + 0.15, rw);  // 1 u centre dot
        float aOut = outer * 0.65 * m;
        float aIn = inner * mix(0.65, 0.8, nearK) * m;
        float aRing = max(max(aOut, aIn), dotC * 0.65);
        // salmon bands (+60 R over the floor); on the near half they shift redder, the inner crescent
        // fully (GIF's strongest segments (210-232, 90-102, 65-80)), the outer band halfway
        vec3 cRed = vec3(0.93, 0.38, 0.28);
        vec3 cBand = mix(vec3(0.95, 0.53, 0.42), cRed, nearK * mix(0.5, 1.0, step(aOut, aIn)));
        vec3 cB = (cBand * aRing + vec3(0.75, 0.18, 0.12) * aArc) / max(aRing + aArc, 1e-5);
        float aBand = max(aRing, aArc) * uAlpha;
        // soft pink haze 3 u wide on both sides of the outer band
        float dOut = max(max(uR - 2.5 - rw, rw - uR), 0.0);
        float aHaze = (1.0 - smoothstep(1.0, 3.0, dOut)) * 0.18 * uAlpha;
        float a = aBand + aHaze * (1.0 - aBand);
        if (a < 0.01) discard;
        gl_FragColor = vec4((cB * aBand + vec3(0.90, 0.55, 0.50) * aHaze * (1.0 - aBand)) / a, a);
    }
`;
// The rings are there at the click (fade-in 4 ticks). In the GIF the ring is already washed out by the orange
// pre-light one frame before the hit (S4: f065 ring, f066 none) and is never seen over the fresh fire (f036,
// f067). So from 3 ticks (50 ms) before the impact tick they drop to a 0.5 at the tick, a 0.25 3 ticks (50 ms)
// after it, and are gone at 10 ticks (167 ms).
const SC2_FADE_IN = 4, SC2_FADE_PRE = 3, SC2_FADE_AT = 0.5, SC2_FADE_FAST = 3, SC2_FADE_REST = 0.25, SC2_FADE_OUT = 10;
const SC2_HAZE_PAD = 3.5;                   // u: the disc extends this far past the ring radius (haze)
// Drawn before CORE's ground sprites (renderOrder 2) and after the ground decals (1): the lit ground,
// the pre-light and the base band cover the ring the way SC2's ground light washes it out, and every
// fire sprite (VOLUME 20, GLOW 21, SPARK 22) draws over it.
const RETICLE_ORDER = 1.5;
const RETICLE_Y = 0.15;

// One pooled reticle. Hidden until ReticlePool.acquire starts it; the pool takes it back once faded out.
class Reticle {
    constructor(scene) {
        this.x = 0; this.z = 0;
        this.impactTick = 1;   // ticks from the acquire (the click) to its impact
        this.t = 0;            // ticks stepped since the acquire
        this.active = false;
        const radius = RETICLE_RADIUS, extent = radius + SC2_HAZE_PAD;
        this.mesh = new THREE.Mesh(disc, new THREE.ShaderMaterial({
            uniforms: { uProgress: { value: 0 }, uAlpha: { value: 0 }, uR: { value: radius }, uK: { value: extent },
                        uC: { value: new THREE.Vector2() }, uLeft: { value: 0 } },
            vertexShader: DECAL_VERT, fragmentShader: RETICLE_FRAG,
            transparent: true, depthWrite: false,
            polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        }));
        this.mesh.scale.setScalar(extent);
        this.mesh.position.y = RETICLE_Y;
        this.mesh.renderOrder = RETICLE_ORDER;
        this.mesh.visible = false;
        scene.add(this.mesh);
    }

    _start(x, z, impactTick) {
        this.x = x; this.z = z; this.impactTick = impactTick; this.t = 0; this.active = true;
        const u = this.mesh.material.uniforms;
        u.uProgress.value = 0; u.uAlpha.value = 0; u.uLeft.value = impactTick / TICK_HZ;
        u.uC.value.set(x, z);
        this.mesh.position.set(x, RETICLE_Y, z);
        this.mesh.visible = true;
    }

    // One tick. Returns false once faded out after the impact.
    step() {
        const t = ++this.t, u = this.mesh.material.uniforms;
        u.uProgress.value = Math.min(1, t / this.impactTick);
        u.uLeft.value = (this.impactTick - t) / TICK_HZ;
        const k = t - this.impactTick;           // ticks after the impact tick
        const fadeIn = Math.min(1, t / SC2_FADE_IN);
        u.uAlpha.value = k <= -SC2_FADE_PRE ? fadeIn
            : k <= 0 ? fadeIn * (1 - (1 - SC2_FADE_AT) * (k + SC2_FADE_PRE) / SC2_FADE_PRE)
            : k <= SC2_FADE_FAST ? SC2_FADE_AT - (SC2_FADE_AT - SC2_FADE_REST) * k / SC2_FADE_FAST
            : SC2_FADE_REST * (1 - (k - SC2_FADE_FAST) / (SC2_FADE_OUT - SC2_FADE_FAST));
        return t < this.impactTick + SC2_FADE_OUT;
    }

    // Back to the pool: hidden, uniforms reset. The material is kept (never disposed: its program stays).
    _stop() {
        this.active = false;
        this.t = 0;
        const u = this.mesh.material.uniforms;
        u.uProgress.value = 0; u.uAlpha.value = 0; u.uLeft.value = 0;
        u.uC.value.set(0, 0);
        this.mesh.position.set(0, RETICLE_Y, 0);
        this.mesh.visible = false;
    }
}

// The reticles of every ability, made at init: 6 abilities in flight x 5, plus one fading last reticle for
// each of up to 6 abilities that finished in the last 10 ticks (36), so with the in-flight cap acquire never
// fails. game.tick calls step() once per tick (after the bombs); it steps every reticle in use and takes back
// each one that has faded out. Nothing else steps or disposes a reticle.
//
// Warm-up: renderer.compile() compiles the hidden reticles' program, but only a drawn mesh uploads its geometry.
// So from construction until the first step() one free reticle is drawn at alpha 0 (every fragment discarded):
// the game's warm-up render at init uploads the shared disc (the reticles' and the decals'), and the first click
// uploads nothing (P5). The first step() hides it; setWarmUp(on) does the same by hand.
export class ReticlePool {
    constructor(game, size = 36) {
        this.game = game;
        this.items = [];                       // every reticle, in the order made
        for (let i = 0; i < size; i++) this.items.push(new Reticle(game.scene));
        this._free = this.items.slice();       // oldest taken back first
        this.live = [];                        // in use, in acquire order
        this._warm = null;                     // the free reticle drawn for the warm-up, if any
        this.setWarmUp(true);
    }

    get size() { return this.items.length; }

    // on = true: one free reticle is drawn at alpha 0 (nothing shows); on = false: it is hidden again.
    setWarmUp(on) {
        const w = this._warm;
        if (w && !w.active) w.mesh.visible = false;
        this._warm = null;
        if (!on) return;
        const r = this._free[0];
        if (!r) return;
        r.mesh.material.uniforms.uAlpha.value = 0;
        r.mesh.visible = true;
        this._warm = r;
    }

    // A reticle at (x, z) counting down to its impact `impactTick` ticks after now (the click; its first step is
    // the next tick's), or null when every reticle is in use.
    acquire(x, z, impactTick) {
        if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isInteger(impactTick) || impactTick < 1)
            throw new Error(`ReticlePool.acquire: bad aim or impact tick (${x}, ${z}, ${impactTick})`);
        const r = this._free.shift();
        if (!r) return null;
        r._start(x, z, impactTick);
        this.live.push(r);
        return r;
    }

    // Once per tick: step every reticle in use; take back the ones that have faded out.
    step() {
        if (this._warm) this.setWarmUp(false);
        const live = this.live;
        let w = 0;
        for (let i = 0; i < live.length; i++) {
            const r = live[i];
            if (r.step()) live[w++] = r;
            else { r._stop(); this._free.push(r); }
        }
        live.length = w;
    }
}
