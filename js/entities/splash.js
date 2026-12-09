// splash.js — a bomb that lands in one of the campus's lakes (owner's request, 2026-12-08: water must not look
// like ground). No fireball, fire column, scorch mark or smoke plume: a short yellow flash under the surface, a
// white column of water thrown ~45 m up that falls back, a crown of jets round its foot, spray, a low mist rolling
// out over the lake as the column comes down, a patch of foam, and rings of waves running out over the water only
// (clipped to the lake mask: they never cross onto the lawn).
//
// Drawing only: the bomb still damages what stands near the shore (game._detonate). Particles go through two GPU
// systems of its own (spray: blended, glow: added; the strike hub hides the game's shared ones); the waves and the foam are a few pooled quads (WAVES), each
// one shader reading the lake mask (campus.water on the nav grid) as a texture.
// ============================================================================
import { GPUParticleSystem } from '../core/vfx.js';

const WAVES = 16;                 // pooled wave / foam quads (four splashes at once)
const WAVE_SET = [                // per splash: [delay s, life s, end radius u, band width (fraction), strength]
    [0.00, 2.6, 46, 0.10, 1.0],
    [0.35, 3.2, 58, 0.07, 0.7],
    [0.80, 3.6, 66, 0.06, 0.5],
];
const FOAM = [0.05, 7, 16];       // [delay s, life s, radius u]: the churned patch over the burst
const COLUMN_G = 28;              // u/s²: the column falls back

const VS = `varying vec2 vUv; varying vec2 vW;
    void main() { vUv = uv * 2. - 1.; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`;
// uMode 0: a wave ring (its crest at radius 1 - uBand/2), 1: the foam patch. uMask: the lake mask over the zone
const FS = `uniform sampler2D uMask; uniform vec4 uZone; uniform float uA, uBand, uMode, uSeed;
    varying vec2 vUv; varying vec2 vW;
    float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main() {
        float r = length(vUv);
        if (r > 1.) discard;
        float water = texture2D(uMask, (vW - uZone.xy) / uZone.zw).r;
        float k;
        if (uMode < .5) {
            float x = (r - (1. - .5 * uBand)) / (.5 * uBand);
            k = exp(-x * x * 2.5) * (.75 + .25 * n(vUv * 14.));
        } else {
            k = (1. - smoothstep(.35, 1., r)) * smoothstep(.35, .75, n(vW * .35) * .6 + n(vW * 1.3) * .4 + .2 * (1. - r));
        }
        float a = uA * k * smoothstep(.35, .65, water);
        if (a < .004) discard;
        gl_FragColor = vec4(vec3(.92, .96, 1.) * a, a);
    }`;

export class Splashes {
    // game: { scene, vfx, sound, stage, campus }. Without a lake mask (no campus) it draws nothing.
    constructor(game) {
        this.game = game;
        const c = game.campus, nav = c && c.nav;
        this.ok = !!(nav && c.water);
        this._live = [];   // { m, t0, life, r0, r1, a, mode }
        this._free = [];
        if (!this.ok) return;
        this.spray = new GPUParticleSystem(game.scene, 3000, { additive: false, core: 0, opacity: 0.85, soft: 0 }, game.vfx.scale);
        this.glow = new GPUParticleSystem(game.scene, 200, { additive: true, core: 1.3, opacity: 1.0, soft: 0.16 }, game.vfx.scale);
        const mask = new Uint8Array(nav.nx * nav.nz);
        for (let k = 0; k < mask.length; k++) mask[k] = c.water[k] ? 255 : 0;
        const tex = new THREE.DataTexture(mask, nav.nx, nav.nz, THREE.LuminanceFormat);
        tex.magFilter = tex.minFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        const zone = new THREE.Vector4(nav.x0, nav.z0, nav.nx * nav.cell, nav.nz * nav.cell);
        const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
        for (let i = 0; i < WAVES; i++) {
            const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false,
                uniforms: { uMask: { value: tex }, uZone: { value: zone }, uA: { value: 0 }, uBand: { value: 0.1 }, uMode: { value: 0 }, uSeed: { value: i * 7.3 } },
                blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
            const m = new THREE.Mesh(geo, mat);
            m.renderOrder = 2; m.visible = false; m.frustumCulled = false;
            game.scene.add(m);
            this._free.push(m);
        }
    }

    // The game's renderer.compile covers the quads (they are in the scene, hidden).

    // One bomb in the water at (x, z), sim time t0 (s).
    add(x, z, t0) {
        const g = this.game, R = Math.random, S = this.spray, F = this.glow, now = t0;
        // the flash under the surface
        for (let i = 0; i < 10; i++) {
            const s = 8 + R() * 6;
            F.emit(now, x + (R() - 0.5) * 6, 0.6 + R() * 1.5, z + (R() - 0.5) * 6, (R() - 0.5) * 4, 2 + R() * 4, (R() - 0.5) * 4,
                0.18 + R() * 0.12, s, s * 1.6, 1.6, 1.3, 0.85, 1.0, 0.45, 0.12, 0, 0, 0.8);
        }
        g.vfx._flashLight({ x, y: 1, z }, 0xffd8a0, 6, 130, 0.35);
        // the column: white water (some of it muddy) thrown straight up, falling back
        for (let i = 0; i < 110; i++) {
            const a = R() * Math.PI * 2, rr = R() * 3.5, out = 0.6 + R() * 2.6, vy = 22 + R() * 28;
            const mud = R() < 0.2, w = 0.9 + R() * 0.08, s = 12 + R() * 8;
            const c0 = mud ? [0.74, 0.71, 0.62] : [w, w + 0.03, w + 0.08], c1 = mud ? [0.62, 0.6, 0.54] : [0.78, 0.83, 0.88];
            S.emit(now, x + Math.cos(a) * rr, 1 + R() * 2, z + Math.sin(a) * rr, Math.cos(a) * out, vy, Math.sin(a) * out,
                2.1 + R() * 0.9, s, s * 1.8 + R() * 10, c0[0], c0[1], c0[2], c1[0], c1[1], c1[2], COLUMN_G, R() * 0.12, 1);
        }
        // the crown: jets round the column's foot, leaning out
        for (let i = 0; i < 48; i++) {
            const a = (i / 48) * Math.PI * 2 + R() * 0.1, rr = 3 + R() * 3, out = 7 + R() * 9, s = 6 + R() * 4;
            S.emit(now, x + Math.cos(a) * rr, 0.8, z + Math.sin(a) * rr, Math.cos(a) * out, 14 + R() * 16, Math.sin(a) * out,
                1.5 + R() * 0.8, s, s * 2.4, 0.95, 0.97, 1.0, 0.82, 0.87, 0.92, COLUMN_G, R() * 0.08, 0.9);
        }
        // spray: small fast drops in every direction
        for (let i = 0; i < 70; i++) {
            const a = R() * Math.PI * 2, out = 10 + R() * 16, s = 2.5 + R() * 2;
            S.emit(now, x + Math.cos(a) * 2, 1.5 + R() * 3, z + Math.sin(a) * 2, Math.cos(a) * out, 10 + R() * 26, Math.sin(a) * out,
                1.4 + R() * 1.2, s, s * 0.7, 1, 1, 1, 0.85, 0.9, 0.95, 32, R() * 0.15, 1);
        }
        // the mist rolling out as the column comes down
        for (let i = 0; i < 40; i++) {
            const a = (i / 40) * Math.PI * 2 + R() * 0.15, sp = 7 + R() * 10, c = 0.86 + R() * 0.06;
            S.emit(now, x + Math.cos(a) * 5, 2 + R() * 3, z + Math.sin(a) * 5, Math.cos(a) * sp, 0.5 + R() * 2, Math.sin(a) * sp,
                3.5 + R() * 1.8, 14, 40 + R() * 14, c, c + 0.03, c + 0.07, c - 0.08, c - 0.05, c - 0.02, -0.2, 0.55 + R() * 0.5, 0.5);
        }
        // the waves and the foam
        for (const [d, life, r1, band, a] of WAVE_SET) this._quad(x, z, t0 + d, life, 3, r1, band, a, 0);
        this._quad(x, z, t0 + FOAM[0], FOAM[1], FOAM[2] * 0.5, FOAM[2], 1, 0.85, 1);
        g.stage.addShake?.(0.25);
    }

    _quad(x, z, t0, life, r0, r1, band, a, mode) {
        let m = this._free.pop();
        if (!m) { const o = this._live.shift(); if (!o) return; m = o.m; }   // all busy: the oldest goes
        m.position.set(x, 0.3 + 0.02 * mode, z);
        const U = m.material.uniforms;
        U.uBand.value = band; U.uMode.value = mode; U.uA.value = 0;
        this._live.push({ m, t0, life, r0, r1, a, mode });
    }

    // Each frame, with the render time (s).
    draw(now) {
        if (!this.ok) return;
        this.spray.flush(now);
        this.glow.flush(now);
        for (let i = this._live.length - 1; i >= 0; i--) {
            const w = this._live[i], f = (now - w.t0) / w.life;
            if (f >= 1) { w.m.visible = false; this._free.push(w.m); this._live.splice(i, 1); continue; }
            if ((w.m.visible = f >= 0)) {
                const e = 1 - Math.pow(1 - f, 2.2);   // fast out, slowing
                w.m.scale.setScalar(w.r0 + (w.r1 - w.r0) * e);
                w.m.material.uniforms.uA.value = w.a * Math.min(1, f * 12) * Math.pow(1 - f, w.mode ? 1.2 : 1.6);
            }
        }
    }
}
