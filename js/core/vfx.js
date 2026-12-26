// vfx.js — GPU-driven particle VFX
// ============================================================================
// Stateless GPU particles: every particle stores spawn position, velocity,
// birth time, life, sizes and colors as vertex attributes. The vertex shader
// computes position/size/alpha from uTime alone, so:
//   • per-frame CPU cost   = 0 (no JS position updates)
//   • draw calls           = 1 for ALL fire, 1 for ALL smoke in the scene
//   • allocations per emit = 0 (ring buffer over preallocated Float32Arrays)
// Compare with the old system: ~50 sphere Meshes (50 draw calls) plus fresh
// geometry+material allocations for EVERY explosion.
// ============================================================================

// The particles' look (2026-12-10, owner: "smoke and fire more spectacular, but performance first"): no extra
// draw call, one or two reads of a small tiling noise (puffNoise, 128², made once) per fragment.
//   SMOKE (the non-additive systems): each puff turned to its own angle and cut from the noise (a frayed billow,
//   not a disc), frayed further as it ages (it thins out); shaded as a lit ball (bright on the sun's side, dark
//   below; the sun's direction in view space: PARTICLE_SUN, set by the stage), and soot low over a fire glows
//   orange from below. Puffs wander a little as they rise (two slow sines).
//   FLAME (2026-12-10, owner: "fire effects cooler, more realistic"): coloured by temperature, not painted: a
//   blackbody-like ramp (fireRamp: dark red, orange, yellow, white-hot past 1 so it blooms) over a heat field that
//   is hottest low in the tongue's middle and cools out and up; the emitter's colour sets how hot the tongue
//   burns (its green over red: yellow is hot, red is cooling). The shape is domain-warped turbulence running up
//   it (two reads): it twists, its tip splits into licking fingers, and its cool edges thin out.
//   EMBER: glowing sparks that rise, swirl and twinkle (a soft dot, never under 2.6 px). (The light a fire casts on
//   what is round it is real light: fireLight, sky-light.js.)
//   Additive discs (fireballs, sparks): broken up by the noise; fire-coloured ones take the temperature ramp.
import { SKY, FIRE_LIGHTS } from './sky-light.js';
export const PARTICLE_SUN = new THREE.Vector3(-0.62, 0.74, 0.25).normalize();   // world, toward the sun
let _noise = null;
export function puffNoise() {
    if (_noise) return _noise;
    const N = 128, data = new Uint8Array(N * N * 4);
    // tiling value noise: lattice of period p, smoothstep interpolation, hashed corners
    const hash = (x, y, s) => { let h = Math.imul(x * 374761393 + y * 668265263 + s * 2147483647, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const vn = (x, y, p, s) => {
        const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
        const c = (i, j) => hash(((xi + i) % p + p) % p, ((yi + j) % p + p) % p, s);
        return (c(0, 0) * (1 - ux) + c(1, 0) * ux) * (1 - uy) + (c(0, 1) * (1 - ux) + c(1, 1) * ux) * uy;
    };
    const fbm = (x, y, p, s) => { let v = 0, a = 0.5, n = 0; for (let o = 0; o < 4; o++) { v += a * vn(x * p * (1 << o), y * p * (1 << o), p * (1 << o), s + o); n += a; a *= 0.5; } return v / n; };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const u = i / N, v = j / N, o = (j * N + i) * 4;
        const billow = fbm(u, v, 4, 11), fine = fbm(u, v, 8, 29);
        data[o] = Math.round(255 * Math.min(1, Math.max(0, (billow - 0.5) * 1.6 + 0.5)));
        data[o + 1] = Math.round(255 * Math.min(1, Math.max(0, (fine - 0.5) * 1.6 + 0.5)));
        data[o + 2] = Math.round(255 * fbm(u, v, 2, 47));
        data[o + 3] = 255;
    }
    _noise = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    _noise.wrapS = _noise.wrapT = THREE.RepeatWrapping;
    _noise.magFilter = THREE.LinearFilter;
    _noise.minFilter = THREE.LinearMipmapLinearFilter;
    _noise.generateMipmaps = true;
    _noise.needsUpdate = true;
    return _noise;
}

const VERTEX_SHADER = /* glsl */`
    uniform float uTime, uScale;
    attribute vec3  aVel;      // units / second
    attribute float aBirth;    // seconds
    attribute float aLife;     // seconds
    attribute float aSize;     // start size (world units)
    attribute float aSizeEnd;  // end size
    attribute float aGrav;     // gravity, units/s^2 (positive = down)
    attribute vec3  aCol;      // start color
    attribute vec3  aColEnd;   // end color
    attribute float aAlpha;    // peak-alpha multiplier (per-particle density)
    varying vec4 vColor;
    varying float vT, vSeed, vGlow;

    void main() {
        float age   = uTime - aBirth;
        float alive = step(0.0, age) * step(age, aLife);
        float t     = clamp(age / max(aLife, 0.0001), 0.0, 1.0);
        vT = t;
        vSeed = fract(sin(aBirth * 12.9898 + position.x * 0.731 + position.z * 0.419) * 43758.5453);

        vec3 pos = position + aVel * age;
        pos.y -= 0.5 * aGrav * age * age;
    #ifdef SMOKE
        // a puff wanders as it rises
        float w = 2.2 * sqrt(age);
        pos.x += w * sin(age * 0.7 + vSeed * 40.0);
        pos.z += w * cos(age * 0.55 + vSeed * 23.0);
        // soot (a dark puff) low over a fire, young: lit from below
        vGlow = (1.0 - smoothstep(3.0, 34.0, pos.y)) * (1.0 - smoothstep(0.0, 0.3, t)) * (1.0 - smoothstep(0.08, 0.2, max(aCol.r, max(aCol.g, aCol.b))));
    #else
        vGlow = 0.0;
    #endif
    #ifdef EMBER
        // a spark rides the fire's turbulence: a swirl that grows as it rises (the big glows stay put)
        float sw = (1.0 - step(2.5, aSize)) * (0.6 + 1.6 * age);
        pos.x += sw * sin(age * (2.3 + 2.0 * vSeed) + vSeed * 50.0);
        pos.z += sw * cos(age * (1.9 + 2.4 * vSeed) + vSeed * 31.0);
    #endif
        pos.y = max(pos.y, 0.15);          // particles never sink underground

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        float size = mix(aSize, aSizeEnd, t);
        gl_PointSize = size * (uScale / max(1.0, -mv.z)) * alive;
    #ifdef EMBER
        gl_PointSize = max(gl_PointSize, 2.6 * alive);   // (a far spark stays a spark)
    #endif

        // quick fade-in, smooth fade-out, scaled by per-particle density
        float a = smoothstep(0.0, 0.06, t) * pow(1.0 - t, 1.3) * alive * aAlpha;
    #ifdef EMBER
        a *= 0.55 + 0.45 * sin(uTime * (11.0 + 9.0 * vSeed) + vSeed * 60.0);   // twinkle / flicker
    #endif
        vColor = vec4(mix(aCol, aColEnd, t), a);
        gl_Position = projectionMatrix * mv;
    }
`;

const FRAGMENT_SHADER = /* glsl */`
    uniform float uCore;       // hot-core boost (fire > 0, smoke = 0)
    uniform float uOpacity;
    uniform float uSoft;       // disc edge: 0 = wispy/gaussian, higher = harder
    uniform float uTime;
    uniform sampler2D uNoise;
    uniform vec3 uSunV;        // toward the sun, view space
    varying vec4 vColor;
    varying float vT, vSeed, vGlow;

    // fire's colour by temperature (0 cold soot red ... 1 yellow ... past 1 white-hot, over 1 to bloom)
    vec3 fireRamp(float h) {
        vec3 c = mix(vec3(0.22, 0.02, 0.0), vec3(0.95, 0.20, 0.02), smoothstep(0.0, 0.32, h));
        c = mix(c, vec3(1.05, 0.50, 0.08), smoothstep(0.28, 0.58, h));
        c = mix(c, vec3(1.15, 0.86, 0.40), smoothstep(0.55, 0.85, h));
        return mix(c, vec3(1.7, 1.55, 1.25), smoothstep(0.85, 1.3, h));
    }

    void main() {
        vec2  uv = gl_PointCoord * 2.0 - 1.0;   // uv.y: -1 top, +1 bottom
    #ifdef FLAME
        // a tongue: wide at its base, narrowing to a tip, twisted by turbulence running up it (a domain warp),
        // its tip split into fingers; coloured by its heat
        float h  = 0.5 - 0.5 * uv.y;            // 0 bottom → 1 top
        vec2 q   = vec2(uv.x * 0.3 + vSeed, h * 0.38 - uTime * 1.15 + vSeed * 3.1);
        vec2 wp  = texture2D(uNoise, q).rg - 0.5;
        float nz = texture2D(uNoise, q * 2.1 + wp * 0.7 + vec2(0.37, -uTime * 0.6)).r;
        float w  = mix(0.95, 0.24, pow(h, 1.05));
        float dx = uv.x / w + wp.x * 1.1 * h + (nz - 0.5) * 0.6 * h;
        float body = (1.0 - smoothstep(0.15, 1.0, abs(dx) + (nz - 0.5) * 0.45 * h))
                   * (1.0 - smoothstep(0.5, 1.0, h + (nz - 0.5) * 0.7 + wp.y * 0.35)) * smoothstep(0.0, 0.2, h)
                   * (1.0 - smoothstep(0.7, 0.98, abs(uv.x)));   // (never cut by the sprite's edge)
        float T  = clamp(vColor.g / max(vColor.r, 0.05), 0.0, 1.0);   // how hot this tongue burns
        float core = (1.0 - smoothstep(0.0, 0.6, length(vec2(dx * 0.85, (h - 0.24) * 2.4)))) * uCore;
        float heat = body * (1.0 - 0.6 * h) * (0.5 + 0.85 * T) + core * 0.55 * (0.4 + T);
        float a = vColor.a * body * uOpacity * smoothstep(0.02, 0.22, heat);   // its cool edges thin out
        if (a < 0.012) discard;
        gl_FragColor = vec4(fireRamp(heat * 1.2) * clamp(vColor.r, 0.35, 1.6), a);
    #elif defined(EMBER)
        float d = dot(uv, uv);
        float a = vColor.a * exp(-d * 3.2) * uOpacity;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor.rgb * (1.0 + uCore * exp(-d * 14.0)), a);
    #elif defined(SMOKE)
        float ang = vSeed * 6.2832 + vT * (vSeed - 0.5) * 1.5;
        float ca = cos(ang), sa = sin(ang);
        vec2 r = vec2(ca * uv.x - sa * uv.y, sa * uv.x + ca * uv.y);
        vec4 nz = texture2D(uNoise, r * 0.32 + vec2(vSeed, fract(vSeed * 7.31)));
        float billow = nz.r * 0.7 + nz.g * 0.3;
        float d = length(uv);
        float dens = smoothstep(0.0, 0.6, (1.0 - d) + (billow - 0.5) * 1.1 - vT * 0.3)
                   * (1.0 - smoothstep(0.76, 0.99, d));   // (gone before the quad's side, which cut dense puffs in straight lines)
        float a = vColor.a * dens * uOpacity;
        if (a < 0.012) discard;
        // a lit ball, its surface roughened by the noise
        vec3 N = normalize(vec3(uv.x, -uv.y, sqrt(max(0.0, 1.0 - d * d)) + 0.25) + vec3(nz.g - 0.5, nz.r - 0.5, 0.0) * 0.9);
        float sunF = clamp(dot(N, uSunV), 0.0, 1.0);
        float lit = mix(0.58, 1.22, clamp(0.5 + 0.6 * dot(N, uSunV), 0.0, 1.0));
        // the sun's light scattered off the puff's lit side (even black soot shows a brown-grey rim in the sun),
        // the thin edges most; and soot over a fire lit orange from below
        vec3 c = vColor.rgb * lit + vec3(0.30, 0.28, 0.25) * sunF * sunF * (0.55 + 0.45 * (1.0 - dens))
               + vGlow * vec3(1.6, 0.62, 0.16) * smoothstep(-0.3, 0.9, uv.y) * (0.5 + 0.8 * billow);
        gl_FragColor = vec4(c, a);
    #else
        float d  = dot(uv, uv);
        float falloff = 1.0 - smoothstep(uSoft, 1.0, d);   // soft disc
        float core    = (1.0 - smoothstep(0.0, 0.3, d)) * uCore;
        float br = texture2D(uNoise, uv * 0.3 + vec2(vSeed, fract(vSeed * 5.7))).r;
        float a = vColor.a * falloff * uOpacity * mix(1.0, 0.45 + 1.1 * br, 0.55);
        // fire-coloured discs (fireballs; not the fighters' blue exhaust): the noise eats into the rim, more with age
        // (a clean disc looked like a lens blur), and the temperature ramp, hotter at the centre and in the
        // noise's bright billows
        float fireish = smoothstep(0.15, 0.45, vColor.r - vColor.b);
        a *= mix(1.0, smoothstep(0.05, 0.4, (1.0 - d) * 0.9 + (br - 0.5) * 2.2 - vT * 0.35), fireish);
        if (a < 0.012) discard;
        vec3 c = vColor.rgb * (1.0 + core);
        float heat = clamp(vColor.g / max(vColor.r, 0.05), 0.0, 1.0) * (0.55 + 0.45 * falloff) * (0.75 + 0.5 * br) + core * 0.4;
        c = mix(c, fireRamp(heat * 1.25) * max(vColor.r, 0.4) * (1.0 + 0.5 * core), 0.7 * fireish);
        gl_FragColor = vec4(c, a);
    #endif
    }
`;

// ============================================================================
// Light streaks along a recent path (Defense of the Dominion's rockets): each
// segment is an instance of a thin cylinder, a soft glow under a hot core, and
// its colour goes past 1 so it blooms through the HDR composite. The tail keeps
// burning out after its emitter is gone. 2 draw calls for all streaks.
// ============================================================================
const _sa = new THREE.Vector3(), _sb = new THREE.Vector3(), _sy = new THREE.Vector3(), _sx = new THREE.Vector3(), _sz = new THREE.Vector3(), _sm = new THREE.Matrix4();

class Streaks {
    constructor(scene, cap = 2048) {
        this.cap = cap;
        this.trails = [];
        const geo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
        const layer = (order) => {
            const im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide,
                blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), cap);
            im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
            im.frustumCulled = false; im.count = 0; im.renderOrder = order;
            scene.add(im);
            return im;
        };
        this.glow = layer(11);
        this.core = layer(12);
    }

    // A new trail: radius (u) at its head, how long a point burns (s).
    create(radius, dur, core = [2.5, 2.3, 1.7], glow = [0.9, 0.42, 0.13]) {
        const t = { radius, dur, core, glow, pts: [], head: null, ended: false,
            push(x, y, z, time) { this.pts.push(x, y, z, time); },
            setHead(x, y, z) { this.head = [x, y, z]; },
            end() { this.ended = true; this.head = null; } };
        this.trails.push(t);
        return t;
    }

    update(now) {
        let n = 0, w = 0;
        const put = (a, b, age, t) => {
            if (n >= this.cap) return;
            _sy.subVectors(b, a);
            const len = _sy.length();
            if (len < 1e-4) return;
            _sy.divideScalar(len);
            _sx.set(_sy.z, 0, -_sy.x);
            if (_sx.lengthSq() < 1e-6) _sx.set(1, 0, 0);
            _sx.normalize();
            _sz.crossVectors(_sx, _sy);
            const f = Math.max(0, 1 - age / t.dur), r = t.radius * (0.25 + 0.75 * f);
            const set = (im, k, c, a2) => {
                _sm.makeBasis(_sx, _sy, _sz);
                const e = _sm.elements;
                e[0] *= r * k; e[1] *= r * k; e[2] *= r * k;
                e[4] *= len;   e[5] *= len;   e[6] *= len;
                e[8] *= r * k; e[9] *= r * k; e[10] *= r * k;
                e[12] = (a.x + b.x) / 2; e[13] = (a.y + b.y) / 2; e[14] = (a.z + b.z) / 2;
                im.setMatrixAt(n, _sm);
                const C = im.instanceColor.array, i = n * 3;
                C[i] = c[0] * a2; C[i + 1] = c[1] * a2; C[i + 2] = c[2] * a2;
            };
            set(this.glow, 2.6, t.glow, 0.55 * f);
            set(this.core, 1, t.core, f * f);
            n++;
        };
        for (const t of this.trails) {
            const P = t.pts;
            let skip = 0;
            while (skip + 4 < P.length && now - P[skip + 3 + 4] > t.dur) skip += 4;   // a point goes once the next one is too old
            if (skip) P.splice(0, skip);
            for (let i = 0; i + 4 < P.length; i += 4) {
                _sa.set(P[i], P[i + 1], P[i + 2]); _sb.set(P[i + 4], P[i + 5], P[i + 6]);
                put(_sa, _sb, now - P[i + 3], t);
            }
            if (t.head && P.length >= 4) {
                _sa.set(P[P.length - 4], P[P.length - 3], P[P.length - 2]); _sb.set(t.head[0], t.head[1], t.head[2]);
                put(_sa, _sb, 0, t);
            }
            const gone = t.ended && (P.length < 4 || now - P[P.length - 1] > t.dur);
            if (!gone) this.trails[w++] = t;
        }
        this.trails.length = w;
        for (const im of [this.glow, this.core]) {
            im.count = n;
            im.instanceMatrix.needsUpdate = true;
            im.instanceColor.needsUpdate = true;
        }
    }
}

export class GPUParticleSystem {
    constructor(scene, capacity, { additive, core, opacity, soft = 0.2, flame = false, ember = false }, scale) {
        this.capacity = capacity;
        this._write = 0;
        this._dirty = false;
        this._dirtyAll = true;   // first flush uploads everything
        this._min = 0; this._max = 0;

        const geo = new THREE.BufferGeometry();
        const mk = (item) => {
            const attr = new THREE.BufferAttribute(new Float32Array(capacity * item), item);
            attr.setUsage(THREE.DynamicDrawUsage);
            return attr;
        };
        this.aPos     = mk(3); this.aVel  = mk(3);
        this.aBirth   = mk(1); this.aLife = mk(1);
        this.aSize    = mk(1); this.aSizeEnd = mk(1);
        this.aGrav    = mk(1); this.aAlpha  = mk(1);
        this.aCol     = mk(3); this.aColEnd  = mk(3);

        // birth = -1e9 → every slot starts dead
        this.aBirth.array.fill(-1e9);
        this.aLife.array.fill(1);
        this.aAlpha.array.fill(1);

        geo.setAttribute('position', this.aPos);
        geo.setAttribute('aVel',     this.aVel);
        geo.setAttribute('aBirth',   this.aBirth);
        geo.setAttribute('aLife',    this.aLife);
        geo.setAttribute('aSize',    this.aSize);
        geo.setAttribute('aSizeEnd', this.aSizeEnd);
        geo.setAttribute('aGrav',    this.aGrav);
        geo.setAttribute('aAlpha',   this.aAlpha);
        geo.setAttribute('aCol',     this.aCol);
        geo.setAttribute('aColEnd',  this.aColEnd);

        this.material = new THREE.ShaderMaterial({
            uniforms: {
                uTime:    { value: 0 },
                uScale:   scale,
                uCore:    { value: core },
                uOpacity: { value: opacity },
                uSoft:    { value: soft },
                uNoise:   { value: puffNoise() },
                uSunV:    { value: new THREE.Vector3(0, 1, 0) },
            },
            defines: flame ? { FLAME: '' } : ember ? { EMBER: '' } : additive ? {} : { SMOKE: '' },
            vertexShader:   VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            transparent: true,
            depthWrite:  false,
            blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        });

        this.points = new THREE.Points(geo, this.material);
        this.points.frustumCulled = false;   // bounds change every frame
        this.points.renderOrder = additive ? 10 : 9;
        const sunV = this.material.uniforms.uSunV.value;   // the sun in this camera's view space
        this.points.onBeforeRender = (r, sc, cam) => sunV.copy(PARTICLE_SUN).transformDirection(cam.matrixWorldInverse);
        scene.add(this.points);
    }

    // Spawn one particle. All velocities in units/second, times in seconds.
    emit(now, px, py, pz, vx, vy, vz, life, size, sizeEnd,
         r, g, b, r2, g2, b2, grav, delay = 0, alphaMul = 1) {
        const i = this._write;
        this._write = (this._write + 1) % this.capacity;

        this.aPos.array[i*3] = px; this.aPos.array[i*3+1] = py; this.aPos.array[i*3+2] = pz;
        this.aVel.array[i*3] = vx; this.aVel.array[i*3+1] = vy; this.aVel.array[i*3+2] = vz;
        this.aBirth.array[i]   = now + delay;
        this.aLife.array[i]    = life;
        this.aSize.array[i]    = size;
        this.aSizeEnd.array[i] = sizeEnd;
        this.aGrav.array[i]    = grav;
        this.aAlpha.array[i]   = alphaMul;
        this.aCol.array[i*3]    = r;  this.aCol.array[i*3+1]    = g;  this.aCol.array[i*3+2]    = b;
        this.aColEnd.array[i*3] = r2; this.aColEnd.array[i*3+1] = g2; this.aColEnd.array[i*3+2] = b2;

        if (!this._dirty) { this._dirty = true; this._min = i; this._max = i; }
        else if (i === 0 || i < this._min) {
            // ring buffer wrapped within this frame → upload whole buffer once
            this._dirtyAll = true;
        } else if (i > this._max) this._max = i;
    }

    flush(nowSec) {
        this.material.uniforms.uTime.value = nowSec;
        if (!this._dirty && !this._dirtyAll) return;
        const attrs = [this.aPos, this.aVel, this.aBirth, this.aLife,
                       this.aSize, this.aSizeEnd, this.aGrav, this.aAlpha,
                       this.aCol, this.aColEnd];
        for (const a of attrs) {
            if (this._dirtyAll) {
                a.updateRange.offset = 0; a.updateRange.count = -1;
            } else {
                a.updateRange.offset = this._min * a.itemSize;
                a.updateRange.count  = (this._max - this._min + 1) * a.itemSize;
            }
            a.needsUpdate = true;
        }
        this._dirty = false; this._dirtyAll = false;
    }
}

// ============================================================================
// VFXManager — owns the two particle systems plus small pools of reusable
// PointLights and shockwave rings. One instance per Game.
// ============================================================================
const FIRE_CELL = 26, FIRE_LIGHT_K = 2.8;   // u: fires closer merge into one light; the lights' strength
const _fv = new THREE.Vector3();
export class VFXManager {
    static LIGHT_POOL = 4;
    static SIZE_K = 0.55;

    constructor(scene) {
        this.scene = scene;
        this.now = 0;   // seconds, set by Game every frame BEFORE emissions

        this.scale = { value: 320 };   // sprite pixels at depth 1 per world unit of size (setViewHeight)
        this.fire  = new GPUParticleSystem(scene, 7000, { additive: true,  core: 1.3, opacity: 1.0,  soft: 0.16 }, this.scale);
        this.smoke = new GPUParticleSystem(scene, 6000, { additive: false, core: 0.0, opacity: 0.72, soft: 0.0  }, this.scale);
        this.streaks = new Streaks(scene);
        // flame tongues for napalm fires (drawn after smoke, additive)
        this.flames = new GPUParticleSystem(scene, 6000, { additive: true, core: 0.6, opacity: 0.85, flame: true }, this.scale);
        // sparks off every fire and the glow fires cast (shared by the buildings, trees and ground fires: one draw call)
        this.embers = new GPUParticleSystem(scene, 6000, { additive: true, core: 1.2, opacity: 1.0, ember: true }, this.scale);
        // the fires that light their surroundings this frame (fireLight), lit just before the scene draws
        this._fires = [];
        this._fireCells = new Map();
        this._t = 0;
        scene.onBeforeRender = (r, s, cam) => this._lightFires(cam);

        // ---- pooled lights (created once, intensity animated) ----
        // The light COUNT never changes after construction: adding or removing
        // a light makes three.js recompile every lit material (a visible hitch).
        this._lights = [];
        this._activeLights = [];
        for (let i = 0; i < VFXManager.LIGHT_POOL; i++) {
            const l = new THREE.PointLight(0xffb066, 0, 200);
            l.position.y = -1000;
            scene.add(l);
            this._lights.push(l);
        }

        // ---- pooled shockwave rings ----
        this._rings = [];
        this._activeRings = [];
        const ringGeo = new THREE.RingGeometry(0.9, 1.0, 64);
        for (let i = 0; i < 8; i++) {
            const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
                color: 0xffc080, transparent: true, opacity: 0,
                blending: THREE.AdditiveBlending, depthWrite: false,
                side: THREE.DoubleSide,
            }));
            m.rotation.x = -Math.PI / 2;
            m.visible = false;
            scene.add(m);
            this._rings.push(m);
        }

        this._color = new THREE.Color(); // scratch
    }

    // ------------------------------------------------------------------ utils
    // Take a light from the pool; when all are busy, reuse the oldest one.
    _flashLight(pos, color, peak, dist, life, flicker = false) {
        let l = this._lights.pop();
        if (!l) l = this._activeLights.shift().l;
        l.color.setHex(color);
        l.position.set(pos.x, pos.y + 4, pos.z);
        l.distance = dist;
        this._activeLights.push({ l, t: 0, life, peak, flicker });
    }

    // Sustained flickering glow over a burning area (napalm).
    burnLight(pos, radius, life) {
        this._flashLight(pos, 0xff5500, 2.4, radius * 2.6, life, true);
    }

    // Put out every napalm glow (napalm toggled off); expires next update.
    stopBurnLights() {
        for (const a of this._activeLights) if (a.flicker) a.t = a.life;
    }

    _shockwave(pos, radius, life) {
        const m = this._rings.pop();
        if (!m) return;
        m.position.set(pos.x, 0.25, pos.z);
        m.visible = true;
        this._activeRings.push({ m, t: 0, life, radius });
    }

    // -------------------------------------------------------------- EXPLOSION
    // Layered blast tuned to read as a real fire+smoke COLUMN from the high
    // tactical camera (borrowing IOW's rising-billow smoke + warm orange fire):
    //   flash → fireball → rolling secondary → fire column → sparks → embers
    //   → ground dust ring → fire-lit smoke base → rising smoke column →
    //   billowing crown.
    // The smoke is fed in staggered waves (per-particle `delay`) so the column
    // GROWS upward and lingers ~6 s instead of popping once, and per-particle
    // `alphaMul` lets overlapping puffs build into opaque dark smoke while the
    // crown stays soft. Still ZERO extra draw calls — just more slots in the
    // two preallocated Points buffers.
    explosion(pos, scale = 1) {
        const now = this.now;
        const F = this.fire, S = this.smoke;
        const s  = scale, sp = Math.sqrt(scale);
        const R  = () => Math.random();
        const x = pos.x, y = Math.max(pos.y, 0.5), z = pos.z;

        // 1) Core flash — white-hot, gone in a blink
        for (let i = 0; i < 4; i++) {
            F.emit(now, x, y + 2, z, (R()-0.5)*4, 3+R()*4, (R()-0.5)*4,
                0.14 + R()*0.06, (58 + R()*32)*s, 14*s,
                1.0, 0.98, 0.92,  1.0, 0.55, 0.18,  0);
        }

        // 2) Fireball — dense cluster bursting out and up
        for (let i = 0; i < 54; i++) {
            const th = R()*Math.PI*2, ph = Math.acos(2*R()-1);
            const spd = (6 + R()*22) * sp;
            const vx = Math.sin(ph)*Math.cos(th)*spd;
            const vz = Math.sin(ph)*Math.sin(th)*spd;
            const vy = Math.abs(Math.cos(ph))*spd*0.9 + 4 + R()*7;
            const hot = R();
            const size = (7 + R()*6) * s;
            F.emit(now, x+(R()-0.5)*3, y+R()*2, z+(R()-0.5)*3, vx, vy, vz,
                0.55 + R()*0.6, size, size*2.4,
                1.0, 0.95 - hot*0.3, 0.5 - hot*0.32,
                0.5, 0.07, 0.02,  2);
        }

        // 3) Rolling secondary fireball — slightly delayed, makes flame "boil"
        for (let i = 0; i < 24; i++) {
            const th = R()*Math.PI*2;
            const spd = (5 + R()*14) * sp;
            F.emit(now, x+(R()-0.5)*4, y+1+R()*3, z+(R()-0.5)*4,
                Math.cos(th)*spd, 5 + R()*9, Math.sin(th)*spd,
                0.5 + R()*0.5, (8 + R()*5)*s, (16 + R()*8)*s,
                1.0, 0.7, 0.28,  0.4, 0.06, 0.02,  3, 0.06 + R()*0.1);
        }

        // 4) Fire column — tight central flames rising from the blast point
        for (let i = 0; i < 30; i++) {
            F.emit(now, x+(R()-0.5)*1.5, y, z+(R()-0.5)*1.5,
                (R()-0.5)*3, (15 + R()*26)*sp, (R()-0.5)*3,
                0.9 + R()*0.7, (8 + R()*5)*s, (17 + R()*9)*s,
                1.0, 0.72, 0.28,  0.42, 0.09, 0.03,  3, R()*0.18);
        }

        // 5) Sparks — fast hot debris streaks with strong gravity
        for (let i = 0; i < 46; i++) {
            const th = R()*Math.PI*2;
            const up = 0.35 + R()*0.6;
            const spd = (35 + R()*55) * sp;
            F.emit(now, x, y + 1, z,
                Math.cos(th)*spd*(1-up), spd*up, Math.sin(th)*spd*(1-up),
                0.45 + R()*0.6, 1.8*s, 0.3,
                1.0, 0.85, 0.5,  1.0, 0.3, 0.05,  70);
        }

        // 6) Embers — a few slow flames lingering in the crater
        for (let i = 0; i < 8; i++) {
            F.emit(now, x+(R()-0.5)*6, 0.6, z+(R()-0.5)*6,
                (R()-0.5)*3, 2 + R()*4, (R()-0.5)*3,
                0.8 + R()*0.8, (4 + R()*3)*s, 1.5*s,
                1.0, 0.45, 0.12,  0.5, 0.05, 0.0,  -1.5, R()*0.2);
        }

        // 7) Ground dust ring — low warm-brown wave racing outward, hugging the
        //    deck so the column gets a dusty skirt at its foot.
        for (let i = 0; i < 26; i++) {
            const th = (i / 26) * Math.PI * 2 + R()*0.3;
            const spd = (15 + R()*16) * sp;
            S.emit(now, x + Math.cos(th)*4, 1.2, z + Math.sin(th)*4,
                Math.cos(th)*spd, 2 + R()*3, Math.sin(th)*spd,
                1.0 + R()*0.9, (5 + R()*4)*s, (15 + R()*9)*s,
                0.42, 0.35, 0.28,  0.22, 0.19, 0.16,  9, 0, 0.7);
        }

        // 8) Column FOOT — slow, long-lived puffs that stay LOW (≈0–25 u) for the
        //    whole effect. They keep the rising column ANCHORED to the ground so
        //    it never tears off into a floating blob (the old smoke-column bug).
        for (let i = 0; i < 16; i++) {
            S.emit(now, x+(R()-0.5)*2, 0.6 + R()*2.5, z+(R()-0.5)*2,
                (R()-0.5)*1.4, (2 + R()*3)*sp, (R()-0.5)*1.4,
                3.6 + R()*2.0, (8 + R()*4)*s, (22 + R()*8)*s,
                0.34, 0.28, 0.23,  0.13, 0.12, 0.12,  -0.5,
                R()*1.2, 0.55);
        }

        // 9) Smoke COLUMN — one coherent population fed as a CONTINUOUS stream:
        //    each puff's `delay` is spread across ~2 s, so while the first puffs
        //    rise, fresh ones keep being born at the base → an unbroken column
        //    from the ground up, instead of a single clump that lifts off and
        //    leaves a gap. Every puff rises at a similar speed (column stays
        //    vertical) and GROWS with age, so the oldest, highest puffs are the
        //    widest — that size-with-age gradient gives a tapered trunk plus a
        //    billowing crown for free. Lighter warm-grey + low per-particle
        //    alpha so overlapping puffs build into grey smoke, not a black egg.
        for (let i = 0; i < 64; i++) {
            const delay = (i / 64) * 2.0 + R()*0.12;   // continuous feed over ~2 s
            const g = 0.30 + R()*0.06;                 // warm mid-grey, NOT black
            S.emit(now, x+(R()-0.5)*2.2, 0.8 + R()*2, z+(R()-0.5)*2.2,
                (R()-0.5)*1.3, (14 + R()*6)*sp, (R()-0.5)*1.3,
                2.8 + R()*1.4, (5 + R()*3)*s, (26 + R()*12)*s,
                g, g*0.95, g*0.9,  0.14, 0.135, 0.14,  -0.4,
                delay, 0.5);
        }

        this._shockwave(pos, 50 * s, 0.55);
        this._flashLight(pos, 0xffb066, 12 * s, 190 * s, 0.45);
    }

    // -------------------------------------------------------- ENGINE EXHAUST
    // Sparks shed along one engine's path over the last tick (from a to b); the
    // continuous stream itself is its streak.
    engineExhaust(a, b, dir, speedUps, colorHex) {
        const c = this._color.setHex(colorHex);
        const now = this.now, R = Math.random;
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        if (R() < 0.5) {
            const f = R();
            this.fire.emit(now, a.x + dx*f, a.y + dy*f, a.z + dz*f,
                -dir.x*speedUps*0.3 + (R()-0.5)*8,
                -dir.y*speedUps*0.3 + (R()-0.5)*8,
                -dir.z*speedUps*0.3 + (R()-0.5)*8,
                0.25 + R()*0.25, 1.1, 0.3,
                c.r, c.g, c.b,  0.4, 0.12, 0.05,  0, f / 60);
        }
    }

    // ----------------------------------------------------------- BOMB TRAIL
    // Fire and thin smoke along the bomb's path over the last tick (a to b).
    flameTrail(a, b, body) {
        const now = this.now, R = Math.random;
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        const n = Math.max(1, Math.min(5, Math.ceil(Math.hypot(dx, dy, dz) / 1.6)));
        for (let i = 1; i <= n; i++) {
            const f = i / n, x = a.x + dx*f, y = a.y + dy*f, z = a.z + dz*f;
            this.fire.emit(now, x + (R()-0.5)*0.5, y + (R()-0.5)*0.5, z + (R()-0.5)*0.5,
                body.vx*9, body.vy*9 + 2, body.vz*9,
                0.22 + R()*0.12, 2.2, 0.5,
                1.0, 0.8, 0.45,  0.6, 0.15, 0.05,  0, f / 60);
            const g = 0.42 + R()*0.08;
            this.smoke.emit(now, x, y, z, (R()-0.5)*1.5, 1 + R()*1.5, (R()-0.5)*1.5,
                0.7 + R()*0.3, 1.4, 5,  g, g, g,  0.3, 0.3, 0.3,  -0.5, f / 60, 0.3);
        }
    }

    // ---------------------------------------------------------- RELEASE FLASH
    // Small bright puff at the bomb release point (replaces the old per-drop
    // PointLight + setTimeout, which leaked GPU lighting cost for 200 ms each)
    releaseFlash(pos) {
        const now = this.now, R = Math.random;
        for (let i = 0; i < 4; i++) {
            this.fire.emit(now,
                pos.x + (R()-0.5)*1.5, pos.y + (R()-0.5)*1.5, pos.z + (R()-0.5)*1.5,
                (R()-0.5)*6, (R()-0.5)*6, (R()-0.5)*6,
                0.18 + R()*0.1, 6 + R()*4, 1.5,
                1.0, 0.95, 0.75,  1.0, 0.5, 0.15,  0);
        }
    }

    // ================================================================
    // PRECISION STRIKE (the reference bomb, legacy effect). Layers follow the
    // reference effect's explosion, fire and impact parts:
    //   explosion: fire_tails, Smoke_Tendril, Debris + RockTrail, smoke_ring
    //   fire:      main flame, flame core, yellow flame, smoke, embers
    // ================================================================

    // Rock debris with dust trails, and a dark smoke ring hugging the ground.
    strikeDebris(pos, scale = 1) {
        const now = this.now, R = Math.random, S = this.smoke;
        const x = pos.x, z = pos.z, G = 80;
        for (let i = 0; i < 14; i++) {
            const th = R() * Math.PI * 2, out = (15 + R() * 30) * scale, vy = 25 + R() * 22;
            const T = 2 * vy / G;                       // dies as it lands
            const vx = Math.cos(th) * out, vz = Math.sin(th) * out;
            S.emit(now, x, 1, z, vx, vy, vz, T, 2.2 + R(), 2.2,
                0.13, 0.10, 0.08,  0.10, 0.08, 0.06,  G, 0, 1.0);
            for (let j = 1; j <= 5; j++) {              // RockTrail: dust behind the chunk
                S.emit(now, x, 1, z, vx, vy, vz, T * 0.9, 2.5, 7 + j,
                    0.36, 0.31, 0.26,  0.30, 0.27, 0.24,  G, j * 0.035, 0.28);
            }
        }
        for (let i = 0; i < 30; i++) {                  // smoke_ring
            const th = (i / 30) * Math.PI * 2 + R() * 0.2, sp = (24 + R() * 10) * scale;
            const g = 0.16 + R() * 0.05;
            S.emit(now, x + Math.cos(th) * 6, 3 + R() * 2, z + Math.sin(th) * 6,
                Math.cos(th) * sp, 1 + R() * 2, Math.sin(th) * sp,
                1.1 + R() * 0.5, 8, 22 + R() * 6,  g, g, g,  0.1, 0.1, 0.1,  0, 0.05, 0.55);
        }
    }

    // fire_tails: a burning glob thrown on a ballistic arc from (x0,z0) to
    // (x1,z1), landing after T seconds — the napalm fire ignites there.
    // A Smoke_Tendril peels off half of them.
    napalmTail(x0, z0, x1, z1, T, tendril) {
        const now = this.now, F = this.fire, S = this.smoke, R = Math.random;
        const G = 70, vy = G * T / 2;
        const vx = (x1 - x0) / T, vz = (z1 - z0) / T;
        for (let j = 0; j < 14; j++) {
            const k = j / 13;                           // 0 = head, 1 = end of trail
            F.emit(now, x0, 1, z0, vx, vy, vz, T, 6.5 - 4 * k, 3.5 - 2 * k,
                1.0, 0.9 - 0.4 * k, 0.5 - 0.4 * k,  1.0, 0.3, 0.05,  G, j * 0.022);
        }
        if (!tendril) return;
        for (let j = 0; j < 8; j++) {
            const g = 0.12 + R() * 0.05;
            S.emit(now, x0, 2, z0, vx * 0.6, vy * 0.75, vz * 0.6, 1.3 + R() * 0.5, 4, 14 + R() * 6,
                g, g, g,  0.08, 0.08, 0.08,  18, 0.05 + j * 0.05, 0.5);
        }
    }

    // Birth: a source catches fire with a whoosh of big flames and sparks.
    napalmIgnite(x, z, scale) {
        const now = this.now, R = Math.random;
        for (let i = 0; i < 8; i++) {
            const s = (20 + R() * 8) * scale;
            this.flames.emit(now, x + (R() - 0.5) * 6 * scale, 0.5, z + (R() - 0.5) * 6 * scale,
                (R() - 0.5) * 6, 6 + R() * 7, (R() - 0.5) * 6, 0.5 + R() * 0.25, s, s * 0.5,
                1.0, 0.7, 0.25,  0.6, 0.08, 0.02,  -4, 0, 0.55);
        }
        for (let i = 0; i < 6; i++) {
            const th = R() * Math.PI * 2, sp = 10 + R() * 20;
            this.fire.emit(now, x, 1, z, Math.cos(th) * sp, 15 + R() * 20, Math.sin(th) * sp,
                0.5 + R() * 0.4, 1.5, 0.4,  1.0, 0.85, 0.5,  1.0, 0.3, 0.05,  60);
        }
    }

    // Stand: one tick of a burning source. k = burn intensity 0..1.
    napalmBurn(x, z, scale, k, tick) {
        const now = this.now, R = Math.random, s = scale * (0.6 + 0.4 * k);
        const jx = () => x + (R() - 0.5) * 7 * scale, jz = () => z + (R() - 0.5) * 7 * scale;
        if (R() < 0.6) {                                // main flame (red / orange)
            const sz = (15 + R() * 6) * s;
            this.flames.emit(now, jx(), 0.4, jz(), (R() - 0.5) * 3, 9 + R() * 6, (R() - 0.5) * 3,
                0.6 + R() * 0.3, sz, sz * 0.5,  1.0, 0.42, 0.08,  0.4, 0.03, 0.01,  -4, 0, 0.5);
        }
        if (R() < 0.3) {                                // yellow tongues, faster and taller
            const sz = (10 + R() * 4) * s;
            this.flames.emit(now, jx(), 1, jz(), (R() - 0.5) * 2, 16 + R() * 8, (R() - 0.5) * 2,
                0.35 + R() * 0.2, sz, sz * 0.35,  1.5, 1.15, 0.5,  1.0, 0.35, 0.05,  -6, 0, 0.75);
        }
        if (R() < 0.25) {                               // flame core: hot, low, short
            this.fire.emit(now, jx(), 1, jz(), 0, 2 + R() * 2, 0,
                0.25 + R() * 0.1, 5 * s, 2 * s,  1.6, 1.3, 0.85,  1.0, 0.5, 0.15,  0, 0, 0.8);
        }
        if (R() < 0.12) {                               // embers drifting up
            this.fire.emit(now, jx(), 2, jz(), (R() - 0.5) * 12, 8 + R() * 8, (R() - 0.5) * 12,
                1.2 + R() * 0.8, 1.0 + R() * 0.6, 0.5,  1.0, 0.5, 0.15,  0.7, 0.08, 0.0,  -1.5);
        }
        if (tick % 5 === 0) {                           // thick black napalm smoke
            const g = 0.06 + R() * 0.04;
            this.smoke.emit(now, jx(), 10 + R() * 4, jz(), (R() - 0.5) * 3, 10 + R() * 4, (R() - 0.5) * 3,
                2.2 + R() * 0.8, 9 * scale, (26 + R() * 8) * scale,  g, g, g,  0.05, 0.05, 0.05,  -0.5, 0, 0.6);
        }
    }

    // Death and afterwards: a thin grey wisp from smouldering ground.
    napalmSmoulder(x, z, scale) {
        const R = Math.random, g = 0.2 + R() * 0.05;
        this.smoke.emit(this.now, x + (R() - 0.5) * 6 * scale, 1, z + (R() - 0.5) * 6 * scale,
            (R() - 0.5) * 2, 5 + R() * 3, (R() - 0.5) * 2, 2.0 + R(), 4, 14,
            g, g, g,  0.12, 0.12, 0.12,  -0.3, 0, 0.35);
    }

    // ------------------------------------------------------------ FIRE EXTRAS
    // A glowing spark off a fire at (x, y, z): it rises, swirls and cools from yellow to red. k: its size / energy.
    ember(now, x, y, z, k = 1, wx = 0, wz = 0) {
        const R = Math.random, hot = R();
        this.embers.emit(now, x, y, z, wx + (R() - 0.5) * 3 * k, (5 + R() * 9) * k, wz + (R() - 0.5) * 3 * k,
            1.4 + R() * 2.4, (0.3 + R() * 0.35) * k, 0.18 * k,
            3.2, 1.5 + 0.9 * hot, 0.4 + 0.4 * hot, 1.1, 0.16, 0.02, 1.2, 0, 1);
    }

    // A fire burning at (x, y, z) this frame lights what is within reach (u) of it, k its strength (about 1: a
    // building's roof fire). Every fire owner calls it from its draw; nearby fires are merged into one light (cells
    // of FIRE_CELL u) and the FIRE_LIGHTS strongest near the camera are lit (sky-light.js fireIrradiance).
    fireLight(x, y, z, reach, k) {
        if (k > 0.01) this._fires.push(x, y, z, reach, k);
    }

    _lightFires(cam) {
        const F = this._fires, cells = this._fireCells, L = SKY.fireL.value, I = SKY.fireI.value;
        cells.clear();
        for (let i = 0; i < F.length; i += 5) {
            const key = Math.floor(F[i] / FIRE_CELL) * 4096 + Math.floor(F[i + 2] / FIRE_CELL);
            let c = cells.get(key);
            if (!c) cells.set(key, c = { x: 0, y: 0, z: 0, w: 0, reach: 0, n: 0, key });
            const k = F[i + 4];
            c.x += F[i] * k; c.y += F[i + 1] * k; c.z += F[i + 2] * k; c.w += k;
            c.reach = Math.max(c.reach, F[i + 3]); c.n++;
        }
        F.length = 0;
        const cx = cam.position.x, cz = cam.position.z, list = [...cells.values()];
        for (const c of list) {
            c.x /= c.w; c.y /= c.w; c.z /= c.w;
            c.reach *= Math.min(1.5, 1 + 0.08 * (c.n - 1));   // many fires together reach further
            c.k = Math.min(1.8, c.w);
            c.score = c.k * c.reach / (60 + Math.hypot(c.x - cx, c.z - cz));
        }
        list.sort((a, b) => b.score - a.score);
        const t = this._t;
        for (let i = 0; i < FIRE_LIGHTS; i++) {
            const c = list[i];
            if (!c) { L[i].w = 0; I[i] = 0; continue; }
            const ph = (c.key * 0.6180339) % 6.2832;   // each fire flickers on its own
            const fl = 0.78 + 0.12 * Math.sin(t * 9.3 + ph) + 0.07 * Math.sin(t * 23.1 + ph * 2.3) + 0.05 * Math.sin(t * 41.7 + ph * 0.7);
            _fv.set(c.x, c.y, c.z).applyMatrix4(cam.matrixWorldInverse);
            L[i].set(_fv.x, _fv.y, _fv.z, c.reach);
            I[i] = FIRE_LIGHT_K * c.k * fl;
        }
    }

    // ----------------------------------------------------------------- FRAME
    // Sprites keep their size on screen at any resolution. SIZE_K: the recipes'
    // sizes are soft discs whose visible part is about half their nominal size.
    setViewHeight(pixels, fovDeg) {
        this.scale.value = VFXManager.SIZE_K * pixels / (2 * Math.tan(fovDeg * Math.PI / 360));
    }

    // renderTime: the moment being drawn (between two ticks); particles and
    // streaks age with it, so they move at the display's rate, not the tick's.
    update(dtSec, renderTime = this.now) {
        this._t = renderTime;
        // animate pooled lights
        for (let i = this._activeLights.length - 1; i >= 0; i--) {
            const a = this._activeLights[i];
            a.t += dtSec;
            const t = a.t / a.life;
            if (t >= 1) {
                a.l.intensity = 0; a.l.position.y = -1000;
                this._lights.push(a.l);
                this._activeLights.splice(i, 1);
            } else if (a.flicker) {
                a.l.intensity = a.peak * (1 - t) * (0.75 + 0.2 * Math.sin(a.t * 20) + 0.1 * Math.random());
            } else {
                a.l.intensity = a.peak * (1 - t) * (1 - t);
            }
        }
        // animate shockwave rings (ease-out expansion)
        for (let i = this._activeRings.length - 1; i >= 0; i--) {
            const a = this._activeRings[i];
            a.t += dtSec;
            const t = a.t / a.life;
            if (t >= 1) {
                a.m.visible = false; a.m.material.opacity = 0;
                this._rings.push(a.m);
                this._activeRings.splice(i, 1);
            } else {
                const e = 1 - Math.pow(1 - t, 3);
                const r = Math.max(0.001, a.radius * e);
                a.m.scale.set(r, r, 1);
                a.m.material.opacity = 0.6 * Math.pow(1 - t, 1.5);
            }
        }
        this.fire.flush(renderTime);
        this.smoke.flush(renderTime);
        this.flames.flush(renderTime);
        this.embers.flush(renderTime);
        this.streaks.update(renderTime);
    }
}
