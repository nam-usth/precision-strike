// nuke.js — the nuke (owner's request, 2026-12-08: "like Defense of the Dominion's nuke").
// ============================================================================
// A port of the owner's own Defense of the Dominion nuke (js/game.js there: nk::, NB, _nbCloud, the NK_* shaders),
// drawn in DotD's units and scaled by SCALE (nukeRules.js) to the campus's metres. What is ported, in order:
//   the launch (2 s): a red designator beam slanted away from the camera, a blinking target mark, a warning ring
//     growing to the kill radius, the warhead diving out of the sky down the beam with a white-hot streak;
//   the detonation: the flash (through the HDR composite the field blows out to white, then the eyes are dazzled),
//     the six-rayed flash star, the shock front racing over the ground under its dome, the fireball (soft fire
//     sprites) rising into the mushroom cloud (a stem, a cap of rolling fire tori), the base surge of dust with its
//     burning edge, the burn ring, the glow cards, the inrush streaks and embers, the fireball's light, and the
//     scar it leaves (cracks glowing red, fading by 16 s).
// Not ported: the heat haze (DotD bends the scene in its own composite pass). The warhead and the target mark are
// drawn here (DotD used StarCraft II's model and reticle).
//
// Rules (who dies, when the front reaches them) are nukeRules.js; game.js calls launch() and step() in its ticks,
// draw() each frame. The blast's clock is the game's render time, so everything reads the same blast.
// ============================================================================
import { SCALE, KILL_R, WARN_TICKS, COOLDOWN_TICKS, DAMAGE_R, frontR, frontT, unitRule, buildingRule } from './nukeRules.js';

const S = SCALE;
const TICK = 1 / 60;
const _sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const _puffHash = (i, salt) => { const s = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453; return s - Math.floor(s); };

// ── nk:: (DotD's closed-form blast, its units) ─────────────────────────────
const nk = (() => {
    const S_MAX = 30, S_TAU = .9;
    const fR = t => t <= 0 ? 0 : S_MAX * (1 - Math.exp(-t / S_TAU));
    const fireR = t => 3.3 * Math.sqrt(1 - Math.exp(-t / .16)) + .12 * t;
    const fireY = t => .42 * fireR(t) + 4.6 * (1 - Math.exp(-Math.max(0, t - .3) / 1.2));
    return {
        frontR: fR,
        surgeR: t => Math.max(0, Math.min(fR(t) - .6, 1.5 + 21 * (1 - Math.exp(-t / 1.2)))),
        surgeH: t => (.5 + 3.1 * (1 - Math.exp(-t / .7))) * (1 - .5 * _sstep(2, 6, t)),
        fireR, fireY,
        heat: t => Math.exp(-t / 2.4),
        capH: t => fireY(t) + .25 * Math.max(0, t - 2),
        capR: t => .8 * fireR(t) * (1 + .22 * _sstep(.6, 2.6, t)) + .1 * t,
        capTube: t => .42 * fireR(t),
        seqMs: t => t * 1000 + 130,
        flashK: t => t < 0 ? 0 : t < .025 ? t / .025 : Math.exp(-(t - .025) / .09),
        dazzle: t => .2 * _sstep(.15, .45, t) * (1 - _sstep(.9, 3, t)),
        FRONT_END: 2, FIRE_END: 4.2, FIRE_OUT0: 3.6, FIRE_OUT1: 5.4, SURGE_END: 6.5, SCAR_END: 16,
    };
})();
const NB_END = 13000;
const NB = {
    flashSide:  [[133, 1.27], [300, 7.3], [400, 13.5], [566, 19.6]],
    flashLight: [[133, 1], [366, .8], [566, 0]],
    flareSide:  [[0, 2.9], [113, 10.5], [433, 3.9]],
    flareLight: [[181, 1], [433, 0]],
    hazeSide:   [[333, 1.4], [433, 3.1], [700, 16.9], [933, 24.8], [1166, 24.4], [2000, 17.4], [3166, 3]],
    hazeLight:  [[333, 0], [633, 1], [5033, 0]],
    coreSide:   [[0, 1], [500, 4.1], [766, 14.4], [1066, 17.4], [1800, 13.9], [2400, 8.7], [3100, 2.6]],
    burstSide:  [[333, .7], [433, 1.4], [766, 9.5], [933, 11.5]],
    glowCool:   [[633, 1], [5033, 0]],
    light:      [[333, 0], [400, .1], [466, .35], [533, .65], [600, .9], [666, 1], [1966, 1], [2200, .96], [2466, .84], [2633, .75],
                 [2900, .57], [3266, .32], [3466, .19], [3633, .11], [3766, .05], [3900, .02], [4000, 0]],
    burnR:      [[633, 3.8], [1700, 9.3], [3000, 16]],
    burnLight:  [[633, 0], [933, 1], [1700, 2], [3000, 0]],
    toriLight:  [[1100, 0], [1433, 3], [3566, 1.6], [4700, 0]],
};
function _nbKey(tr, ms) {
    if (ms <= tr[0][0]) return tr[0][1];
    for (let i = 1; i < tr.length; i++)
        if (ms <= tr[i][0]) { const [a, va] = tr[i - 1], [b, vb] = tr[i]; return va + (vb - va) * (ms - a) / (b - a); }
    return tr[tr.length - 1][1];
}

// ── textures ───────────────────────────────────────────────────────────────
// The puffs: a 2x2 atlas of soft billows, 128² each. R density, GB its normal, A slow detail (DotD's, value for value)
function makePuffTex() {
    const N = 128, W = 2 * N, px = new Uint8Array(W * W * 4), hgt = new Float32Array(N * N);
    const hash = (x, y, s) => {
        let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2246822519)) >>> 0;
        n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
        return ((n ^ (n >>> 16)) & 0xffff) / 65535;
    };
    const noise = (x, y, s) => {
        const ix = Math.floor(x), iy = Math.floor(y);
        let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        const a = hash(ix, iy, s) + (hash(ix + 1, iy, s) - hash(ix, iy, s)) * fx, b = hash(ix, iy + 1, s) + (hash(ix + 1, iy + 1, s) - hash(ix, iy + 1, s)) * fx;
        return a + (b - a) * fy;
    };
    const fbm = (x, y, s, oct) => { let v = 0; for (let o = 0, a = .5; o < oct; o++, a *= .5) { v += a * noise(x, y, s + o * 17); x = x * 2.03 + 5.1; y = y * 2.03 + 1.3; } return v; };
    const clamp01 = v => Math.max(0, Math.min(1, v));
    for (let cell = 0; cell < 4; cell++) {
        const ox = (cell % 2) * N, oy = (cell >> 1) * N;
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
            const x = (i + .5) / N * 2 - 1, y = (j + .5) / N * 2 - 1, o = ((oy + j) * W + ox + i) * 4;
            const r = Math.hypot(x, y) * (1 + .3 * (fbm(x * 1.4 + cell * 3.1, y * 1.4, cell * 7, 2) - .45));
            const lump = fbm(x * 2.4 + cell * 5.3, y * 2.4, 100 + cell * 7, 3);
            hgt[j * N + i] = Math.sqrt(clamp01(1 - r * r)) * (.85 + .15 * lump);
            px[o] = Math.round(255 * clamp01((1 - _sstep(.05, .92, r)) * (.7 + .5 * lump)));
            px[o + 3] = Math.round(255 * clamp01(fbm(x * 3 + cell, y * 3, 300 + cell, 2) * 1.3));
        }
        const H = (a, b) => hgt[Math.max(0, Math.min(N - 1, b)) * N + Math.max(0, Math.min(N - 1, a))];
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
            const nx = (H(i - 1, j) - H(i + 1, j)) * 10, ny = (H(i, j - 1) - H(i, j + 1)) * 10, l = Math.hypot(nx, ny, 1), o = ((oy + j) * W + ox + i) * 4;
            px[o + 1] = Math.round(255 * (nx / l * .5 + .5));
            px[o + 2] = Math.round(255 * (ny / l * .5 + .5));
        }
    }
    const t = new THREE.DataTexture(px, W, W, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
}
// an even soft disc dying away to nothing (the fireball's glow on the ground)
function makeWashTex() {
    const N = 64, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), img = g.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = (i + .5) / N * 2 - 1, y = (j + .5) / N * 2 - 1, r = Math.hypot(x, y), o = (j * N + i) * 4;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = 255;
        img.data[o + 3] = Math.round(255 * (1 - THREE.MathUtils.smoothstep(r, .25, 1)));
    }
    g.putImageData(img, 0, 0);
    return new THREE.CanvasTexture(c);
}
// the target mark (drawn here): a red reticle, a hazard trefoil inside it, on black (drawn added)
function makeTargetTex() {
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), m = N / 2;
    g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
    g.strokeStyle = '#ff2a10'; g.fillStyle = '#ff2a10'; g.lineCap = 'round';
    g.lineWidth = 9; g.beginPath(); g.arc(m, m, 112, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 4; g.beginPath(); g.arc(m, m, 92, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 8;
    for (let k = 0; k < 4; k++) {   // ticks across the rings
        const a = k * Math.PI / 2 + Math.PI / 4;
        g.beginPath(); g.moveTo(m + Math.cos(a) * 84, m + Math.sin(a) * 84); g.lineTo(m + Math.cos(a) * 124, m + Math.sin(a) * 124); g.stroke();
    }
    for (let k = 0; k < 3; k++) {   // the trefoil: three blades round a hub
        const a0 = -Math.PI / 2 + k * 2 * Math.PI / 3 - Math.PI / 6, a1 = a0 + Math.PI / 3;
        g.beginPath(); g.moveTo(m + Math.cos(a0) * 22, m + Math.sin(a0) * 22);
        g.arc(m, m, 70, a0, a1); g.arc(m, m, 22, a1, a0, true); g.closePath(); g.fill();
    }
    g.beginPath(); g.arc(m, m, 13, 0, Math.PI * 2); g.fill();
    return new THREE.CanvasTexture(c);
}

// ── shaders (DotD's nuke_fx.cpp shaders). vW: the blast's own frame in DotD's units (ground zero at the origin) ──
const NK_NOISE = `
    uniform float uHdr;
    float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float h13(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
    float n2(vec2 x) {
      vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
      return mix(mix(h12(i), h12(i + vec2(1., 0.)), f.x), mix(h12(i + vec2(0., 1.)), h12(i + vec2(1., 1.)), f.x), f.y);
    }
    float n3(vec3 x) {
      vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
      return mix(mix(mix(h13(i), h13(i + vec3(1., 0., 0.)), f.x), mix(h13(i + vec3(0., 1., 0.)), h13(i + vec3(1., 1., 0.)), f.x), f.y),
                 mix(mix(h13(i + vec3(0., 0., 1.)), h13(i + vec3(1., 0., 1.)), f.x), mix(h13(i + vec3(0., 1., 1.)), h13(i + vec3(1., 1., 1.)), f.x), f.y), f.z);
    }
    float fbm2(vec2 p, int o) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { if (i >= o) break; s += a * n2(p); p = p * 2.03 + vec2(5.1, 1.3); a *= .5; } return s; }
    vec3 fireCol(float T) {
      T = clamp(T, 0., 1.15);
      float k = min(T, 1.) * 4.;
      vec3 c = k < 1. ? mix(vec3(.18, .14, .12), vec3(.54, .16, .05), k) : k < 2. ? mix(vec3(.54, .16, .05), vec3(.94, .42, .09), k - 1.)
             : k < 3. ? mix(vec3(.94, .42, .09), vec3(1., .71, .23), k - 2.) : mix(vec3(1., .71, .23), vec3(1., .94, .75), k - 3.);
      return c * (uHdr > .5 ? exp2(3. * T * T) : 1. + .25 * T);
    }
    varying vec3 vW; varying vec3 vWw; varying vec3 vN;
`;
const NK_VS = `uniform vec3 uO; uniform float uS;
    varying vec3 vW; varying vec3 vWw; varying vec3 vN; varying vec2 vUV;
    void main() { vec4 w = modelMatrix * vec4(position, 1.); vWw = w.xyz; vW = (w.xyz - uO) / uS; vN = mat3(modelMatrix) * normal; vUV = uv; gl_Position = projectionMatrix * viewMatrix * w; }`;
const NK_FRONT_FS = `
    uniform vec2 uC; uniform float uR, uW, uI, uTime, uSeed;
    void main() {
      vec2 dv = vW.xz - uC; float r = length(dv);
      float x0 = (r - uR) / uW;
      if (x0 > 3. || x0 < -8.) discard;
      vec2 dir = dv / max(r, 1e-4);
      float R = uR * (1. + .03 * (n2(dir * 3. + vec2(uSeed, uTime * 2.)) - .5) + .012 * (n2(dir * 11. + uSeed) - .5));
      float x = (r - R) / uW;
      float clump = .6 + .4 * n2(dir * 9. + vec2(uTime * 1.3, uSeed));
      float trail = .3 * smoothstep(-7., -.5, x) * step(x, 0.) * smoothstep(.5, .8, r / max(uR, 1e-3)) * (.5 + .5 * n2(dir * 14. + vec2(r * .8)));
      float k = uI * (exp(-x * x * 3.) * clump + trail);
      gl_FragColor = vec4(vec3(1., .86, .62) * k, clamp(.5 * k, 0., .85));
    }`;
const NB_COVER = .55;
const NK_DOME_FS = `
    uniform float uA, uTime;
    void main() {
      vec3 N = normalize(vN), V = normalize(cameraPosition - vWw);
      float c = abs(dot(N, V));
      float w = .7 + .3 * n3(vW * .7 + vec3(uTime * 3.));
      if (uHdr > .5) { gl_FragColor = vec4(vec3(1., .95, .88) * uA * (pow(1. - c, 3.) + .04) * w, 0.); return; }
      float a = uA * (2.6 * pow(1. - c, 3.) + .04) * smoothstep(0., .35, c) * w;
      gl_FragColor = vec4(vec3(1., .95, .88) * a, a * ${NB_COVER.toFixed(2)});
    }`;
const NK_BURN_FS = `
    uniform vec2 uC; uniform float uR, uW, uK, uTime, uSeed;
    void main() {
      vec2 dv = vW.xz - uC; float r = length(dv);
      float x = (r - uR) / uW;
      if (abs(x) > 3.) discard;
      vec2 dir = dv / max(r, 1e-4);
      float tear = fbm2(dir * 5. + vec2(uSeed, r * .35 - uTime * .4), 3);
      float band = exp(-x * x * 2.2) * smoothstep(.25, .6, tear) + .3 * exp(-x * x * 7.) * tear;
      float T = .6 + .25 * n2(dir * 13. + vec2(r * 1.3, uTime * 2.));
      if (uHdr > .5) { float e = uK * band; gl_FragColor = vec4(fireCol(T) * .3 * e, clamp(.35 * e, 0., .7)); return; }
      float k = 1. - exp(-2. * uK * band);
      gl_FragColor = vec4(fireCol(T - .15) * k, k);
    }`;
const NK_SCAR_FS = `
    uniform vec2 uC; uniform float uAge, uSeed, uFront, uK, uLit;
    const float TAU = 6.2831853;
    float adiff(float a, float b) { return mod(a - b + 3.14159265, TAU) - 3.14159265; }
    float ln1(float x) { float i = floor(x); return mix(h12(vec2(i, uSeed)), h12(vec2(i + 1., uSeed)), fract(x)); }
    float wander(float r, float i) { return (ln1(r * 2.4 + i * 7.31) - .5) * .4 + (ln1(r * 7.5 + i * 3.17 + 40.) - .5) * .11; }
    float line(float x, float h, float px) { float w = max(h, px); return (1. - smoothstep(w * .35, w + .5 * px, x)) * h / w; }
    void main() {
      vec2 d = vW.xz - uC; float r = length(d), px = fwidth(r);
      if (r > 4.) discard;
      float ang = atan(d.y, d.x);
      float mott = fbm2(vW.xz * .8 + uSeed, 3);
      float pit = 1. - smoothstep(.5, 1.2 + .4 * mott, r);
      float soil = 1. - smoothstep(1.6, 2.4 + .8 * mott, r);
      float tint = 1. - smoothstep(2.3, 3.8, r);
      float crack = 0.;
      for (int i = 0; i < 10; i++) {
        float fi = float(i);
        float len = 1.3 + 1.2 * h12(vec2(fi + 31., uSeed));
        if (r > len + .2) continue;
        float phi = (fi + .7 * h12(vec2(fi, uSeed))) * TAU / 10.;
        float da = adiff(ang, phi) * r;
        if (abs(da) > 1.4) continue;
        float w = wander(r, fi);
        float taper = 1. - smoothstep(.2, len, r);
        float wid = .025 + .045 * taper;
        crack = max(crack, line(abs(da - w), wid, px) * smoothstep(.2, .45, r) * sqrt(taper));
        float rb = .6 + .4 * len * h12(vec2(fi + 7., uSeed));
        if (r > rb) {
          float side = h12(vec2(fi + 13., uSeed)) < .5 ? -1. : 1.;
          float tb = 1. - smoothstep(rb, rb + len * (.35 + .25 * h12(vec2(fi + 17., uSeed))), r);
          float xb = abs(da - w - side * (r - rb) * .5 - (ln1(r * 6. + fi * 5.1 + 90.) - .5) * .12);
          float wb = .018 + .035 * tb;
          crack = max(crack, line(xb, wb, px) * tb);
        }
      }
      if (r < 1.8) {
        vec2 x = vW.xz * 3.2 + uSeed * 3.; vec2 g = floor(x), f = fract(x); float F1 = 8., F2 = 8.;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 o = vec2(float(i), float(j)); vec2 dd = o + h22(g + o) - f; float q = dot(dd, dd);
          if (q < F1) { F2 = F1; F1 = q; } else if (q < F2) F2 = q;
        }
        crack = max(crack, line((sqrt(F2) - sqrt(F1)) / 3.2, .028, px) * (1. - smoothstep(.8, 1.7, r)));
      }
      crack *= 1. - smoothstep(uFront * .9 - .3, uFront * .9, r);
      float E = .85 * exp(-uAge / 3.) + .15 * exp(-uAge / 8.);
      float T = E * (1. - .12 * r) * (.75 + .5 * n2(vW.xz * 3. + uAge * .6));
      float Tc = clamp(T, 0., 1.);
      vec3 hot = mix(vec3(.54, .1, .03), vec3(1., .23, .06), Tc) * (uHdr > .5 ? 1. + 1.2 * Tc : 1.), earth = vec3(.3, .19, .11);
      float under = mix(.35, 1., smoothstep(1., 3., uAge));
      vec3 glow = mix(earth * .5, hot, .65) * crack * smoothstep(0., .25, T) * under * (uHdr > .5 ? 1.5 : 1.);
      glow += hot * .22 * pit * E * under * (.5 + .5 * mott);
      float a = clamp(uK * (pit * .35 + soil * (.45 + .25 * mott) + tint * .12 + crack * .35), 0., .9);
      vec3 ch = mix(vec3(.16, .11, .07), vec3(.07, .05, .035), max(pit, crack)) * uLit;
      gl_FragColor = vec4(ch * a + glow * uK, a);
    }`;
const NK_TORUS_VS = `varying vec3 vO; varying vec3 vN; varying vec3 vV;
    void main() { vec4 mv = modelViewMatrix * vec4(position, 1.); vO = position; vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const NK_TORUS_FS = `
    uniform float uB, uTime, uSeed;
    varying vec3 vO; varying vec3 vV;
    void main() {
      float phi = atan(vO.z, vO.x);
      vec2 cs = vec2(length(vO.xz) - 1., vO.y);
      float th = atan(cs.y, cs.x) + uTime * 2.9;
      vec3 q = vec3(cos(phi) * (3. + cos(th)), sin(phi) * (3. + cos(th)), sin(th)) * 1.3 + uSeed;
      float T = .62 * n3(q) + .38 * n3(q * 2.3 + 7.);
      float f = abs(dot(normalize(vN), normalize(vV)));
      if (uHdr > .5) { gl_FragColor = vec4(fireCol(.45 + .5 * T) * clamp(.22 * uB * smoothstep(.25, .8, T) * pow(f, .4), 0., 1.), 0.); return; }
      float a = clamp(.22 * uB * smoothstep(.25, .8, T) * pow(f, 1.5), 0., 1.);
      gl_FragColor = vec4(fireCol(.45 + .5 * T) * a, a);
    }`;
const NK_STAR_FS = `
    uniform vec3 uCol;
    varying vec2 vUV;
    void main() {
      vec2 p = vUV * 2. - 1.; float r = length(p);
      if (r > 1.) discard;
      float th = atan(p.y, p.x), fall = (1. - r) * (1. - r);
      float k = exp(-8. * r) + exp(-9. * abs(sin(3. * th))) * fall + .45 * exp(-22. * abs(cos(3. * th))) * fall * (1. - r);
      gl_FragColor = vec4(uCol * k, 1.);
    }`;
// The cloud's sprites: quads facing the camera, instanced, rebuilt every frame. iPos: xyz, the world diameter;
// iCol: rgb (past 1 through the HDR composite), alpha; iCell: the atlas cell (< 0: a plain soft disc), its turn.
// uS: metres per DotD unit (the near-lens and ground fades are DotD's, in its units)
const NK_PUFF_VS = `
    attribute vec4 iPos; attribute vec4 iCol; attribute vec2 iCell;
    uniform float uS;
    varying vec2 vUv; varying vec4 vCol; varying vec2 vCell; varying float vWy;
    void main() {
      vec4 mv = viewMatrix * vec4(iPos.xyz, 1.);
      float a = iCol.a * smoothstep(uS + .5 * iPos.w, 2. * uS + 1.6 * iPos.w, -mv.z);
      vec2 q = position.xy;
      mv.xy += q * iPos.w;
      vWy = (iPos.y + iPos.w * (q.x * viewMatrix[1][0] + q.y * viewMatrix[1][1])) / uS;
      vUv = position.xy; vCol = vec4(iCol.rgb, a); vCell = iCell;
      gl_Position = projectionMatrix * mv;
    }`;
const NK_PUFF_FS = `
    uniform sampler2D uPuff; uniform vec3 uLightV; uniform float uCover;
    varying vec2 vUv; varying vec4 vCol; varying vec2 vCell; varying float vWy;
    void main() {
      float d = length(vUv) * 2., cell = max(floor(vCell.x + .5), 0.), s = sin(vCell.y), co = cos(vCell.y);
      vec4 t = texture2D(uPuff, (vec2(mod(cell, 2.), floor(cell / 2.)) + mat2(co, s, -s, co) * vUv + .5) * .5);
      vec3 col = vCol.rgb;
      float a;
      if (vCell.x >= 0.) {
        a = vCol.a * t.r * step(d, 1.);
        vec2 n = mat2(co, -s, s, co) * (t.gb * 2. - 1.);
        vec3 N = vec3(n, sqrt(max(0., 1. - dot(n, n))));
        col *= .8 + .3 * max(dot(N, uLightV), 0.) + .1 * (t.a - .5);
      } else a = vCol.a * (1. - smoothstep(.15, 1., d));
      a *= smoothstep(-.05, .6, vWy);
      if (a < .004) discard;
      gl_FragColor = uCover < 0. ? vec4(col, a) : vec4(col * a, a * uCover);
    }`;
// The flash without the HDR composite: the field whitens under a quad drawn over the scene (DotD's)
const NK_FLASH_VS = `uniform vec3 uPos; varying vec2 vUv; varying vec2 vC;
    void main() { vec4 c = projectionMatrix * viewMatrix * vec4(uPos, 1.); vC = c.xy / max(c.w, 1e-3) * .5 + .5; vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
const NK_FLASH_FS = `
    uniform float uK, uDim, uAspect;
    varying vec2 vUv; varying vec2 vC;
    void main() {
      vec2 d = (vUv - vC) * vec2(uAspect, 1.);
      float g = exp(-dot(d, d) / .2025);
      float w = 1. - exp(-2.4 * uK * sqrt(uK) - 3. * uK * g);
      gl_FragColor = vec4(mix(vec3(1., .98, .96), vec3(1., .93, .82), g) * w, 1. - (1. - w) * (1. - uDim * (1. - g)));
    }`;

const _nkU = o => { const u = {}; for (const k in o) u[k] = { value: o[k] }; return u; };
const _NB_FIRE = [0x2e2420, 0x8a2a0c, 0xf06a18, 0xffb43a, 0xfff0c0].map(c => new THREE.Color(c));
function _nbFireRamp(T, out) { T = Math.max(0, Math.min(1, T)) * 4; const i = Math.min(3, Math.floor(T)); return out.copy(_NB_FIRE[i]).lerp(_NB_FIRE[i + 1], T - i); }
const _nbC = new THREE.Color(), _nbC2 = new THREE.Color(), _v = new THREE.Vector3();
const _nbEmb0 = new THREE.Color(0xf0941d), _nbEmb1 = new THREE.Color(0xd11d1d), _nbSuck0 = new THREE.Color(0xffc46a), _nbSuck1 = new THREE.Color(0xff4a10);
const _nbCell = (i, salt) => Math.floor(_puffHash(i, salt + 1) * 3.999);
const _nbTurn = (i, salt, turn) => _puffHash(i, salt) * 6.2831853 + turn;
const _nbBirths = tr => { const out = []; for (let ms = tr[0][0], n = 0; ms < tr[tr.length - 1][0]; ms += 5) for (n += _nbKey(tr, ms) * .005; n >= 1; n--) out.push(ms); return out; };
const NB_INRUSH = _nbBirths([[1533, 0], [1540, 200], [3100, 200], [3110, 0]]), NB_EMBERS = _nbBirths([[866, 0], [1266, 44], [2866, 44], [9100, 0]]);

const MAX_BLASTS = 3;   // sprite capacity: three blasts at once (a launch every 8 s, a blast lives 13 s)
const SKY_Y = 30 * S, FALL_AT = 0.4, SLANT = 0.55, TRAIL_FADE = 0.5, WARN_S = WARN_TICKS / 60;
const LIGHT_DUR = 4;
// Lakes (2026-12-10, owner: "no scar in the water; the water boils away, the rest of the lake flows back in"; "a nuke
// on land must boil the lake near it too"): the lake water within DRY_R boils off wherever ground zero is
// (ground.js dryLake, which also runs the inflow) and steam rises off it for STEAM_S, STEAM_RATE puffs/s at first.
// In a lake there is no scar.
const DRY_R = 0.75 * KILL_R, STEAM_S = 9, STEAM_RATE = 70;

export class Nuke {
    constructor(game) {
        this.game = game;
        const scene = this.scene = game.scene;
        this.launches = [];   // { x, z, tick0, t0, det, parts: launch meshes, hit: { r0, done }, kills, buildings, score }
        this.blasts = [];     // { x, z, t0, seed, group, parts }
        this.scars = [];      // { t0, group, mesh }
        this.steams = [];     // { x, z, t0, acc }: lakes boiling off
        this.readyTick = 0;   // a launch may follow from this tick
        this._hdr = { value: 0 };
        this._uS = { value: S };
        this._lightV = { value: new THREE.Vector3() };
        this._puffTex = makePuffTex();
        this._washTex = makeWashTex();
        this._targetTex = makeTargetTex();
        this._quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
        this._domeGeo = new THREE.SphereGeometry(.5, 64, 16, 0, Math.PI * 2, 0, Math.PI / 2);
        this._torusGeo = new THREE.TorusGeometry(1, .5, 16, 48).rotateX(-Math.PI / 2);
        this._ringGeo = new THREE.RingGeometry(.5, 1.12, 192).rotateX(-Math.PI / 2);
        this._warnGeo = new THREE.RingGeometry(.95, 1, 128).rotateX(-Math.PI / 2);
        this._trailGeo = new THREE.CylinderGeometry(0.25, 1, 1, 10);
        this._flareGeo = new THREE.SphereGeometry(1, 12, 8);
        this._laserGeo = new THREE.CylinderGeometry(0.04 * S, 0.04 * S, 28 * S, 5);
        this._markGeo = new THREE.PlaneGeometry(2.6 * S, 2.6 * S).rotateX(-Math.PI / 2);
        this._warhead = this._makeWarhead();
        // the sprite systems: the smoke and the fire's body blended, back to front; the hot glows premultiplied over
        // them; the glow cards under the cloud
        this._puffs = this._sys(1000 * MAX_BLASTS, 2, -1, true);
        this._glow = this._sys(16 * MAX_BLASTS, 1.6, .85, false);
        this._fire = this._sys(1000 * MAX_BLASTS, 3, .5, false);
        // the fireball's light (always in the scene: a light added later would recompile every lit material)
        this.light = new THREE.PointLight(0xfff8da, 0, 24 * S, 1.5);
        this.light.position.set(0, -1000, 0);
        scene.add(this.light);
        this._lightT = -1;
        // the flash without the HDR composite
        this._flashQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: _nkU({ uPos: new THREE.Vector3(), uK: 0, uDim: 0, uAspect: 1 }),
            vertexShader: NK_FLASH_VS, fragmentShader: NK_FLASH_FS, transparent: true, depthTest: false, depthWrite: false,
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
        this._flashQuad.frustumCulled = false; this._flashQuad.renderOrder = 99; this._flashQuad.visible = false;
        scene.add(this._flashQuad);
        this._surged = false; this._amb0 = null;
        // kept hidden for good: one set of every material, so renderer.compile (the game's warm-up) builds their
        // programs at load and a blast's own materials, disposed with it, never take the program with them
        this._keep = this._makeBlast(0, 0, 0);
        this._keep.group.visible = false;
        this._keepScar = this._makeScar(0, 0, 0);
        this._keepScar.group.visible = false;
        this._keepLaunch = this._makeLaunch(0, 0);
        for (const m of Object.values(this._keepLaunch.m)) if (m.isObject3D) m.visible = false;
    }

    // ---------------------------------------------------------------- rules
    // Can a nuke be launched now? Returns null, or why not (the status line).
    refusal(tick) {
        if (tick < this.readyTick) return `Nuke rearming: ${((this.readyTick - tick) / 60).toFixed(1)} s`;
        return null;
    }

    // Launch at (x, z) in tick `tick` (game coordinates). The detonation follows WARN_TICKS later.
    launch(x, z, tick) {
        this.readyTick = tick + COOLDOWN_TICKS;
        const t0 = this.game.simTime;
        const L = { x, z, tick0: tick, t0, det: tick + WARN_TICKS, r0: -1, done: false, shockAt: Infinity, kills: 0, buildings: 0, score: 0, parts: this._makeLaunch(x, z) };
        this.launches.push(L);
        this.game.sound.nuke?.('warn');
        return L;
    }

    // One game tick (after the bombs' impacts): detonations, and the front's damage ring by ring.
    step(tick) {
        const g = this.game;
        this._steam();
        for (const L of this.launches) {
            if (tick === L.det) this._detonate(L);
            if (tick < L.det || L.done) continue;
            const age = (tick - L.det + 1) * TICK, r1 = frontR(age);
            const hit = g.army.impact(L.x, L.z, g.simTime, g.stage._theta || 0, unitRule(L.r0, r1));
            const res = g.buildings ? g.buildings.impact(L.x, L.z, g.simTime, tick, buildingRule(L.x, L.z, L.r0, r1), L) : null;
            g._scoreNuke(L, hit, res);
            L.r0 = r1;
            if (r1 > DAMAGE_R + 1) {
                L.done = true;
                g.hud.setStatus(`Nuclear strike: ${L.buildings} building${L.buildings === 1 ? '' : 's'} and ${L.kills} unit${L.kills === 1 ? '' : 's'} destroyed, +${L.score}`);
            }
            if (tick === L.shockAt) {   // the front passes the middle of the view: the crack, the thud, the rumble
                g.sound.nuke?.('shock');
                g.stage.addShake?.(0.55);
            }
            if (tick === L.shockAt + 18) g.sound.nuke?.('rumble');
        }
        // a launch is dropped once its trail has faded and its front is done
        this.launches = this.launches.filter(L => {
            const keep = !L.done || tick < L.det + Math.ceil(TRAIL_FADE * 60) + 1 || tick <= L.shockAt + 18;
            if (!keep) this._dropLaunch(L);
            return keep;
        });
    }

    _detonate(L) {
        const g = this.game, t0 = g.simTime;
        const seed = (Math.imul(L.tick0 + 1, 2654435761) >>> 0) % 5000 / 100;
        g.sound.nuke?.('boom');
        g.sound.explosion(1.5);
        g.stage.addShake?.(0.75);
        const d = Math.hypot(g.stage._txT - L.x, g.stage._tzT - L.z);
        L.shockAt = L.det + Math.max(6, Math.round(frontT(Math.min(d, 170)) * 60));
        if (this.blasts.length >= MAX_BLASTS) this._dropBlast(this.blasts.shift());
        this.blasts.push({ x: L.x, z: L.z, t0, seed, ...this._makeBlast(L.x, L.z, seed) });
        // the heat boils the lake water within DRY_R away, ground zero in a lake or on land by one (and the steam
        // rises); in a lake there is no scar
        const wet = !!g.campus?.isWater(L.x, L.z) && !g.stage.terrain.isDry?.(L.x, L.z, t0);
        if (g.stage.terrain.dryLake?.(L.x, L.z, DRY_R, t0)) this.steams.push({ x: L.x, z: L.z, t0, acc: 0 });
        if (!wet) {
            if (this.scars.length >= MAX_BLASTS) this._dropScar(this.scars.shift());
            this.scars.push({ t0, ...this._makeScar(L.x, L.z, seed) });
        }
        g.plumes?.addCloud(L.x, L.z, t0, t => ({ y: S * nk.capH(t), r: S * nk.capR(t), tube: S * nk.capTube(t) }));   // what the fireball cools into
        this._lightT0 = t0;
        // every tree in the kill radius burns through, out to the damage radius scorched, as the front reaches it
        g.treeFires?.ignite(L.x, L.z, t0, { burn: KILL_R, scorch: DAMAGE_R, delay: d => frontT(d) });
        g.hud.setStatus('Nuclear detonation');
    }

    // Steam off a boiling lake: white puffs from the water (where the lake was, inside the dried patch), rising
    // and spreading, fewer as it goes. Through the splashes' spray system (drawing only: Math.random).
    _steam() {
        const g = this.game, sp = g.splashes?.spray;
        if (!sp) { this.steams.length = 0; return; }
        const now = g.simTime, R = Math.random;
        this.steams = this.steams.filter(s => now - s.t0 < STEAM_S);
        for (const s of this.steams) {
            const age = now - s.t0;
            s.acc += STEAM_RATE * (1 - age / STEAM_S) * TICK;
            for (; s.acc >= 1; s.acc--) {
                const a = R() * 6.283, r = DRY_R * Math.sqrt(R()) * Math.min(1, 0.3 + age / 2.5);
                const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
                if (!g.campus.isWater(x, z)) continue;
                const k = 0.78 + 0.15 * R();
                sp.emit(now, x, 1, z, (R() - 0.5) * 4 + 2, 9 + 12 * R(), (R() - 0.5) * 4 - 1, 5 + 4 * R(), 14 + 8 * R(), 55 + 35 * R(),
                    k, k, k * 1.02, k * 0.92, k * 0.93, k * 0.95, -0.4, 0, 0.55);
            }
        }
    }

    // ---------------------------------------------------------------- meshes
    _sys(cap, order, cover, sorted) {
        const geo = new THREE.InstancedBufferGeometry(), at = k => new THREE.InstancedBufferAttribute(new Float32Array(cap * k), k).setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3));
        geo.setIndex([0, 1, 2, 0, 2, 3]);
        geo.setAttribute('iPos', at(4)); geo.setAttribute('iCol', at(4)); geo.setAttribute('iCell', at(2));
        geo.instanceCount = 0;
        const mat = new THREE.ShaderMaterial({ uniforms: { uPuff: { value: this._puffTex }, uLightV: this._lightV, uCover: { value: cover }, uS: this._uS },
            vertexShader: NK_PUFF_VS, fragmentShader: NK_PUFF_FS, transparent: true, depthWrite: false });
        if (cover >= 0) Object.assign(mat, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false; mesh.renderOrder = 20 + order; mesh.visible = true;   // (visible at load: the warm-up compiles it)
        this.scene.add(mesh);
        const A = geo.attributes, s = { cap, n: 0, mesh, P: A.iPos.array, C: A.iCol.array, L: A.iCell.array };
        if (sorted) Object.assign(s, { out: [s.P, s.C, s.L], P: new Float32Array(cap * 4), C: new Float32Array(cap * 4), L: new Float32Array(cap * 2), key: new Float32Array(cap), idx: [] });
        return s;
    }
    // one sprite, in the blast's frame (DotD units round ground zero, this._ox, this._oz)
    _put(s, x, y, z, size, c, a, cell = -1, turn = 0) {
        if (s.n >= s.cap || a < .004) return;
        const i = s.n++, i4 = i * 4;
        s.P[i4] = this._ox + S * x; s.P[i4 + 1] = S * y; s.P[i4 + 2] = this._oz + S * z; s.P[i4 + 3] = S * size;
        s.C[i4] = c.r; s.C[i4 + 1] = c.g; s.C[i4 + 2] = c.b; s.C[i4 + 3] = a;
        s.L[i * 2] = cell; s.L[i * 2 + 1] = turn;
    }
    _upload(s, v) {
        const n = s.n, A = s.mesh.geometry.attributes;
        if (s.key) {
            const [P, C, L] = s.out, idx = s.idx;
            idx.length = n;
            for (let i = 0; i < n; i++) { idx[i] = i; s.key[i] = v[2] * s.P[i * 4] + v[6] * s.P[i * 4 + 1] + v[10] * s.P[i * 4 + 2]; }
            idx.sort((a, b) => s.key[a] - s.key[b]);
            for (let j = 0; j < n; j++) {
                const i = idx[j];
                for (let c = 0; c < 4; c++) { P[j * 4 + c] = s.P[i * 4 + c]; C[j * 4 + c] = s.C[i * 4 + c]; }
                L[j * 2] = s.L[i * 2]; L[j * 2 + 1] = s.L[i * 2 + 1];
            }
        }
        s.mesh.geometry.instanceCount = n;
        if ((s.mesh.visible = n > 0)) for (const a of [A.iPos, A.iCol, A.iCell]) { a.updateRange.count = n * a.itemSize; a.needsUpdate = true; }
    }
    _mat(fs, uniforms, o) {
        uniforms.uHdr = this._hdr; uniforms.uS = this._uS;
        if (!uniforms.uO) uniforms.uO = { value: new THREE.Vector3() };
        return new THREE.ShaderMaterial(Object.assign({ uniforms, vertexShader: NK_VS, fragmentShader: NK_NOISE + fs,
            transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }, o));
    }
    // the blast's meshes, in a group at ground zero scaled to metres (their own frame is DotD's)
    _makeBlast(x, z, seed) {
        const group = new THREE.Group();
        group.position.set(x, 0, z); group.scale.setScalar(S);
        this.scene.add(group);
        const O = new THREE.Vector3(x, 0, z);
        const add = (geo, mat, order, y = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(0, y, 0); m.renderOrder = order; m.visible = false; m.frustumCulled = false; if (mat.uniforms?.uO) mat.uniforms.uO.value.copy(O); group.add(m); return m; };
        const wash = new THREE.MeshBasicMaterial({ map: this._washTex, color: 0xff8c38, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
        wash.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>',
            '#include <dithering_fragment>\n  gl_FragColor = vec4(gl_FragColor.rgb * gl_FragColor.a, gl_FragColor.a * ' + NB_COVER.toFixed(2) + ');'); };
        wash.customProgramCacheKey = () => 'nbCoverGlow';
        const star = add(this._quad, this._mat(NK_STAR_FS, _nkU({ uCol: new THREE.Color() }), { side: THREE.DoubleSide, blendDst: THREE.OneFactor }), 14, .87);
        star.rotation.y = .532;
        const parts = {
            burn: add(this._quad, this._mat(NK_BURN_FS, _nkU({ uC: new THREE.Vector2(), uR: 0, uW: 1, uK: 0, uTime: 0, uSeed: seed })), 11, .06),
            wash: add(this._quad, wash, 11, .045),
            front: add(this._ringGeo, this._mat(NK_FRONT_FS, _nkU({ uC: new THREE.Vector2(), uR: 0, uW: 1, uI: 0, uTime: 0, uSeed: seed })), 11, .12),
            tori: [0, 1, 2].map(i => add(this._torusGeo, this._mat(NK_TORUS_FS, _nkU({ uB: 0, uTime: 0, uSeed: seed + 3.1 * i }), { vertexShader: NK_TORUS_VS }), 11)),
            dome: add(this._domeGeo, this._mat(NK_DOME_FS, _nkU({ uA: 0, uTime: 0 })), 14),
            star,
        };
        return { group, parts };
    }
    _dropBlast(b) {
        const P = b.parts;
        for (const m of [P.burn, P.wash, P.front, ...P.tori, P.dome, P.star]) m.material.dispose();
        this.scene.remove(b.group);
    }
    _makeScar(x, z, seed) {
        const group = new THREE.Group();
        group.position.set(x, 0, z); group.scale.setScalar(S);
        const mat = this._mat(NK_SCAR_FS, _nkU({ uC: new THREE.Vector2(), uAge: 0, uSeed: seed, uFront: 0, uK: 0, uLit: 1 }),
            { polygonOffset: true, polygonOffsetFactor: -2, extensions: { derivatives: true } });
        mat.uniforms.uO.value.set(x, 0, z);
        const mesh = new THREE.Mesh(this._quad, mat);
        mesh.position.y = .03; mesh.scale.set(8.5, 1, 8.5); mesh.renderOrder = 10; mesh.frustumCulled = false;
        group.add(mesh);
        this.scene.add(group);
        return { group, mesh };
    }
    _dropScar(s) { s.mesh.material.dispose(); this.scene.remove(s.group); }

    // the warhead (drawn here): a dark body, a nose cone, a yellow band, four fins; modelled nose down along −y,
    // its middle at the origin
    _makeWarhead() {
        const g = new THREE.Group(), L = 1.7 * S, R = 0.16 * S;
        const body = new THREE.MeshLambertMaterial({ color: 0x4a4f4a }), band = new THREE.MeshLambertMaterial({ color: 0xd8b020 }), nose = new THREE.MeshLambertMaterial({ color: 0x2f3330 });
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L * 0.62, 14), body); cyl.position.y = L * 0.06;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(R, L * 0.3, 14), nose); cone.rotation.x = Math.PI; cone.position.y = -L * 0.4;
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.02, R * 1.02, L * 0.06, 14), band); ring.position.y = -L * 0.18;
        g.add(cyl, cone, ring);
        for (let k = 0; k < 4; k++) {
            const fin = new THREE.Mesh(new THREE.BoxGeometry(R * 0.12, L * 0.2, R * 1.6), body);
            fin.position.set(Math.cos(k * Math.PI / 2) * R * 1.1, L * 0.3, Math.sin(k * Math.PI / 2) * R * 1.1);
            fin.rotation.y = -k * Math.PI / 2;
            g.add(fin);
        }
        g.userData.half = L * 0.5;
        g.visible = false;
        this.scene.add(g);
        return g;
    }
    // the launch's meshes: the beam slanted away from the camera, the mark, the warning ring, the streak, the flare
    _makeLaunch(x, z) {
        const cam = this.game.stage.camera, scene = this.scene;
        const away = new THREE.Vector2(x - cam.position.x, z - cam.position.z).normalize();
        const up = new THREE.Vector3(away.x * SLANT, 1, away.y * SLANT).normalize();
        const tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
        const glow = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
        const laser = new THREE.Mesh(this._laserGeo, new THREE.MeshBasicMaterial({ color: 0xff0000, transparent: true, opacity: 0.85, fog: false }));
        const dot = new THREE.Mesh(this._markGeo, new THREE.MeshBasicMaterial({ map: this._targetTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        const warn = new THREE.Mesh(this._warnGeo, new THREE.MeshBasicMaterial({ color: 0xff2200, side: THREE.DoubleSide, transparent: true, opacity: 0.6, depthWrite: false, fog: false }));
        const trailGlow = new THREE.Mesh(this._trailGeo, glow(0xff6a1a, 0.45));
        const trailCore = new THREE.Mesh(this._trailGeo, glow(0xfff2d0, 0.95));
        const flare = new THREE.Mesh(this._flareGeo, glow(0xffd28a, 0.9));
        const along = (h, out = new THREE.Vector3()) => out.set(x, 0, z).addScaledVector(up, h / up.y);
        laser.position.copy(along(14 * S * up.y)); laser.quaternion.copy(tilt);
        dot.position.set(x, 0.3, z); dot.renderOrder = 12;
        warn.position.set(x, 0.35, z); warn.renderOrder = 12; warn.scale.setScalar(0.1);
        [trailGlow, trailCore, flare].forEach((m, i) => { m.renderOrder = 15 + i; m.visible = false; });
        for (const m of [laser, dot, warn, trailGlow, trailCore, flare]) { m.frustumCulled = false; scene.add(m); }
        return { up, tilt, along, m: { laser, dot, warn, trailGlow, trailCore, flare } };
    }
    _dropLaunch(L) {
        for (const m of Object.values(L.parts.m)) { this.scene.remove(m); m.material.dispose(); }
        L.parts = null;
    }

    // ---------------------------------------------------------------- frame
    draw(now) {
        const g = this.game, stage = g.stage, cam = stage.camera, hdr = !!stage.post?.hdr;
        this._hdr.value = hdr ? 1 : 0;
        this._low = stage.quality !== 'HIGH';
        let warhead = false;
        for (const L of this.launches) if (L.parts) warhead = this._drawLaunch(L, now) || warhead;
        if (!warhead) this._warhead.visible = false;
        this._puffs.n = this._fire.n = this._glow.n = 0;
        this.blasts = this.blasts.filter(b => { const keep = nk.seqMs(now - b.t0) < NB_END; if (!keep) this._dropBlast(b); return keep; });
        for (const b of this.blasts) {
            const t = Math.max(0, now - b.t0), ms = nk.seqMs(t);
            this._ox = b.x; this._oz = b.z;
            const vis = now >= b.t0;
            b.group.visible = vis;
            if (!vis) continue;
            this._pose(b, t, ms, hdr);
            this._cloud(t, hdr);
            this._glowCards(ms, hdr);
            this._sparks(ms);
        }
        this.scars = this.scars.filter(s => { const keep = now - s.t0 < nk.SCAR_END; if (!keep) this._dropScar(s); return keep; });
        for (const s of this.scars) {
            const age = Math.max(0, now - s.t0), U = s.mesh.material.uniforms;
            U.uAge.value = age; U.uFront.value = nk.frontR(age);
            U.uK.value = _sstep(.1, .45, age) * (1 - _sstep(nk.SCAR_END - 5, nk.SCAR_END, age));
        }
        if (this.blasts.length) this._lightV.value.copy(stage.sun.position).sub(stage.sun.target.position).transformDirection(cam.matrixWorldInverse);
        for (const s of [this._puffs, this._glow, this._fire]) this._upload(s, cam.matrixWorldInverse.elements);
        this._drawLight(now, hdr);
        this._drawFlash(now, hdr);
    }

    // the launch: the beam, the mark and the ring blinking, the warhead diving; after the detonation, the streak fades
    _drawLaunch(L, now) {
        const P = L.parts, M = P.m, t = now - L.t0;
        if (t < 0) return false;
        if (t < WARN_S) {
            const prog = Math.min(1, t / WARN_S);
            M.warn.scale.setScalar(Math.max(0.1, prog * KILL_R));
            M.warn.material.opacity = 0.4 + Math.sin(t * 12) * 0.3;
            M.dot.material.opacity = Math.sin(t * (6 + prog * 14)) > 0 ? 0.9 : 0.1;
            M.laser.material.opacity = 0.5 + Math.sin(t * 8) * 0.35;
            const fall = Math.max(0, Math.min(1, (t - FALL_AT) / (WARN_S - FALL_AT)));
            const half = this._warhead.userData.half, y = half + SKY_Y * (1 - Math.pow(fall, 1.6)), tail = y + half * P.up.y;
            const W = this._warhead;
            W.visible = fall > 0;
            P.along(y, W.position);
            W.quaternion.copy(P.tilt).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), t * 4));
            M.trailGlow.visible = M.trailCore.visible = M.flare.visible = fall > 0;
            this._setTrail(P, tail);
            P.along(tail, M.flare.position);
            M.flare.scale.setScalar(S * (0.28 + 0.06 * Math.sin(t * 40)));
            return fall > 0;
        }
        for (const k of ['laser', 'dot', 'warn', 'flare']) M[k].visible = false;
        this._setTrail(P, 0);
        const k = Math.max(0, 1 - (t - WARN_S) / TRAIL_FADE);
        M.trailGlow.material.opacity = 0.45 * k; M.trailCore.material.opacity = 0.95 * k;
        M.trailGlow.visible = M.trailCore.visible = k > 0;
        return false;
    }
    _setTrail(P, bottom) {
        const top = SKY_Y + 8 * S, len = (top - bottom) / P.up.y;
        for (const [m, r] of [[P.m.trailGlow, 0.24], [P.m.trailCore, 0.07]]) {
            P.along((top + bottom) / 2, m.position); m.quaternion.copy(P.tilt); m.scale.set(r * S, len, r * S);
        }
    }

    _pose(b, t, ms, hdr) {
        const P = b.parts, K = tr => _nbKey(tr, ms), on = (m, from, to) => (m.visible = ms >= from && ms < to);
        const flat = (m, d, k = 1) => m.scale.set(d, k, d);
        if (on(P.star, 133, 566)) { flat(P.star, K(NB.flashSide)); P.star.material.uniforms.uCol.value.setRGB(1, .96, .85).multiplyScalar((hdr ? 6 : 1) * K(NB.flashLight)); }
        const R0 = nk.frontR(t);
        if ((P.front.visible = t < nk.FRONT_END)) {
            const w = .45 + .04 * R0, U = P.front.material.uniforms;
            flat(P.front, Math.max(.05, R0 + 2 * w) / 1.12);
            U.uR.value = R0; U.uW.value = w; U.uTime.value = t;
            const I = (6 * Math.exp(-t / .3) + .9) * (1 - _sstep(1.2, nk.FRONT_END, t));
            U.uI.value = hdr ? I : Math.min(1.2, I);
        }
        if ((P.dome.visible = t < .8 && !this._low)) {
            const U = P.dome.material.uniforms;
            P.dome.scale.setScalar(2 * Math.max(.05, R0));
            const A = 2.2 * _sstep(0, .04, t) * (1 - _sstep(.2, .8, t));
            U.uA.value = hdr ? A : Math.min(.8, A); U.uTime.value = t;
        }
        if (on(P.burn, 633, 3000)) {
            const r = K(NB.burnR), w = .9 + .06 * r, U = P.burn.material.uniforms;
            flat(P.burn, 2 * (r + 3 * w));
            U.uR.value = r; U.uW.value = w; U.uK.value = K(NB.burnLight); U.uTime.value = t;
        }
        const wk = nk.heat(t) * (1 - _sstep(1.5, 3.5, t));
        if ((P.wash.visible = wk > .01)) { flat(P.wash, 5.6 * nk.fireR(t)); P.wash.material.color.setHex(0xff8c38).multiplyScalar(hdr ? 2 : 1); P.wash.material.opacity = wk; }
        const h = nk.capH(t), cr = nk.capR(t), tb = nk.capTube(t), B = K(NB.toriLight);
        const tori = [[h, cr, 2 * tb], [h + 1.2, .7 * cr, 1.4 * tb], [h - .4 * tb, .35 * cr, 3.2 * tb]];
        P.tori.forEach((m, i) => {
            if (!on(m, 1100, 4700) || !(m.visible = !this._low)) return;
            const [y, r, s] = tori[i], U = m.material.uniforms;
            m.position.y = y; m.scale.set(r, s, r);
            U.uB.value = B * (i === 2 ? .7 : 1); U.uTime.value = t;
        });
    }

    // The fire and smoke as soft sprites (DotD's _nbCloud, value for value; ground zero at the origin)
    _cloud(t, hdr) {
        if (t >= nk.SURGE_END) return;
        const step = this._low ? 2 : 1, big = this._low ? 1.3 : 1, PI2 = Math.PI * 2, lit = 1;
        const g = 1 - Math.exp(-t / .9), heat = Math.exp(-t / 3.6);
        const fr = nk.fireR(t), gF = _sstep(.6, 2.6, t), sxz = 1 + .22 * gF;
        const capH = nk.capH(t), capR = nk.capR(t), tube = nk.capTube(t), puff = (1.3 + 1.6 * g) * big;
        const fade = Math.min(1, t / .15) * (1 - _sstep(nk.SURGE_END - 2.5, nk.SURGE_END, t));
        const burn = 1 - _sstep(nk.FIRE_OUT0, nk.FIRE_OUT1, t);
        const capIn = _sstep(1.5, 3, t) * burn, stemIn = _sstep(.4, 1.4, t) * burn;
        const puffs = this._puffs, fire = this._fire;
        let n = 0;
        const add = (x, y, z, size, a, inner) => {
            const i = n++, T = heat * inner * (.9 + .2 * _puffHash(i, 1)), sz = size * (.85 + .3 * _puffHash(i, 2));
            let alpha = a * fade * (.6 + .4 * Math.min(1, T * 2));
            _nbFireRamp(T, _nbC).multiplyScalar(hdr ? 1 + 2 * Math.max(0, T - .5) : 1);
            if (T < .3) {
                if (y > 2) alpha *= _sstep(.15, .35, T);
                else _nbC.setHex(0x6a5a4c).multiplyScalar(lit).lerp(_nbFireRamp(.3, _nbC2), T / .3);
            }
            this._put(puffs, x, y, z, sz, _nbC, alpha, _nbCell(i, 40), _nbTurn(i, 40, t * (_puffHash(i, 42) - .5) * .8));
            if (T < .45) return;
            _nbFireRamp(Math.min(1, T + .2), _nbC).multiplyScalar(hdr ? 1 + 5 * T * T : 1);
            this._put(fire, x, y, z, sz * .5, _nbC, .9 * a * fade * Math.min(1, (T - .45) / .55));
        };
        const stemTop = Math.max(.5, capH - tube * .6);
        for (let i = 0; i < 22; i += step) {
            const f = i / 21, a = _puffHash(i, 3) * PI2 + t * .7, r = (.12 + .25 * (1 - f)) * _puffHash(i, 4);
            add(Math.cos(a) * r, .3 + f * (stemTop - .3), Math.sin(a) * r, (1.2 + .9 * (1 - f)) * (.6 + .4 * g) * big, .6 * stemIn, 1.05 - .15 * f);
        }
        for (let k = 0; k < 90; k += step) {
            const a = PI2 * k / 90 + _puffHash(k, 5) * .1, phi = -t * 1.4 + k * 2.39996, s = Math.sin(phi), c = Math.cos(phi), rr = capR + tube * c;
            add(Math.cos(a) * rr, capH + tube * .8 * s, Math.sin(a) * rr, puff * .85, .75 * capIn, .85 + .2 * s - .1 * c);
        }
        for (let k = 0; k < 18; k += step) {
            const a = PI2 * _puffHash(k, 6), r = capR * .7 * Math.sqrt(_puffHash(k, 7));
            add(Math.cos(a) * r, capH + tube * (.2 + .6 * _puffHash(k, 8)), Math.sin(a) * r, puff * 1.1, .75 * capIn, 1.1 - .3 * r / Math.max(capR, .1));
        }
        const hk = fade * burn * _sstep(.08, .3, heat), widen = 1.6 - .6 * heat;
        for (let i = 0; i < 7 && hk > 0; i++) {
            const a = PI2 * _puffHash(i, 60), r = capR * .25 * Math.sqrt(_puffHash(i, 61));
            _nbFireRamp(Math.min(1, heat * (1.6 + .4 * _puffHash(i, 64))), _nbC).multiplyScalar(hdr ? .6 + 7 * heat * heat : 1);
            this._put(fire, Math.cos(a) * r, capH + tube * (.1 + .4 * _puffHash(i, 62)), Math.sin(a) * r, capR * (.6 + .3 * _puffHash(i, 63)) * widen, _nbC, .55 * hk * capIn * (.6 + .4 * heat));
        }
        const stemK = .15 * hk * stemIn * _sstep(.3, .5, heat);
        for (let i = 0; i < 6 && stemK > 0; i++) {
            const f = (i + .5) / 6;
            _nbFireRamp(Math.min(1, heat * (1.6 - .3 * f)), _nbC).multiplyScalar(hdr ? 1 + 4 * heat : 1);
            this._put(fire, 0, .4 + f * (stemTop - .4), 0, 1.1 + .5 * (1 - f), _nbC, stemK);
        }
        if (t < nk.FIRE_END) {   // the fireball: soft fire in a ball, flattening as it rises
            const rx = fr * sxz, ry = fr * (1 - .38 * gF), Cy = nk.fireY(t);
            const hot = Math.min(1.2, 1.7 * Math.exp(-t / 2.8)), out = fade * (1 - _sstep(2.3, nk.FIRE_END, t)), BALL = 44;
            for (let k = 0; k < BALL; k += step) {
                const h1 = _puffHash(k, 70), h2 = _puffHash(k, 71), h3 = _puffHash(k, 72);
                const yy = 1 - 2 * (k + .5) / BALL, ring = Math.sqrt(1 - yy * yy), a = k * 2.39996 + t * (h2 - .5) * .8, u = .3 + .55 * Math.sqrt(h1);
                const T = hot * (1.05 - .6 * u * (.3 + .7 * ring)) * (.9 + .2 * h3);
                const size = fr * (.75 + .35 * h2) * big, x = Math.cos(a) * ring * rx * u, y = Math.max(Cy + yy * ry * u, .35 * size), z = Math.sin(a) * ring * rx * u;
                _nbFireRamp(T, _nbC).multiplyScalar(hdr ? 1 + 3 * T * T : 1);
                this._put(puffs, x, y, z, size, _nbC, .85 * out, _nbCell(k, 73), _nbTurn(k, 73, t * (h2 - .5)));
                if (T < .45) continue;
                _nbFireRamp(Math.min(1, T + .2), _nbC).multiplyScalar(hdr ? 1 + 5 * T * T : 1);
                this._put(fire, x, y, z, size * .55, _nbC, .7 * out * Math.min(1, (T - .45) / .4));
            }
        }
        // the base surge: dust rolling out past the kill radius with a burning leading edge
        const Rd = nk.surgeR(t), Hd = nk.surgeH(t), grow = 1 + .5 * _sstep(1.5, nk.SURGE_END, t);
        const sa = _sstep(.03, .2, t) * (1 - _sstep(2, 4.5, t));
        const rim = Math.exp(-t / 2.2), rimHeat = Math.exp(-t / 1.8), rimIn = _sstep(.03, .15, t);
        for (let k = 0, NW = 130; k < NW && sa > 0; k += step) {
            const h1 = _puffHash(k, 30), h2 = _puffHash(k, 31), h3 = _puffHash(k, 32), h4 = _puffHash(k, 33);
            const a = PI2 * (k + .5 * h1) / NW, q = Rd - (.2 + .25 * Rd) * h2 * h2, x = Math.cos(a) * q, z = Math.sin(a) * q;
            _nbC.setHex(0x6a5c4e).lerp(_nbC2.setHex(0x9a8872), h3).multiplyScalar(lit);
            this._put(puffs, x, .5 + .55 * Hd * (.3 + .7 * h3) * (1 - .5 * h2), z, (1.6 + .13 * Rd) * (.75 + .5 * h4) * grow * big, _nbC, .65 * sa, _nbCell(k, 34), _nbTurn(k, 34, t * (h1 - .5) * .8));
        }
        for (let k = 0, NF = 96; k < NF && rim * rimIn > .02; k++) {
            const h1 = _puffHash(k, 50), h3 = _puffHash(k, 52), h4 = _puffHash(k, 53);
            const a = PI2 * (k + .6 * h1) / NF, q = Rd + .2 + .3 * h4, x = Math.cos(a) * q, z = Math.sin(a) * q, T = .35 + .6 * rimHeat * (.6 + .4 * h4);
            _nbFireRamp(T, _nbC).multiplyScalar(hdr ? 1 + 4 * T * T : 1);
            this._put(puffs, x, .45 + .3 * Hd * h3, z, (1.1 + .1 * Rd) * (.8 + .4 * h3), _nbC, .8 * Math.min(1, 1.3 * rim) * rimIn * (.5 + .5 * h1), _nbCell(k, 54), _nbTurn(k, 54, t * (h1 - .5) * 2));
        }
    }

    // the glow cards: the flare of the flash, a white haze, a yellow core, a burst cut short at 1 s
    _glowCards(ms, hdr) {
        if (ms >= 3233) return;
        const K = tr => _nbKey(tr, ms), k = hdr ? 1 : .45, cool = K(NB.glowCool);
        const card = (y, size, r, g, bl, a) => { if (size > 0) this._put(this._glow, 0, y, 0, size, _nbC.setRGB(r * k, g * k, bl * k), a); };
        if (ms < 433) card(.9, K(NB.flareSide), 4, 3.88, 3.6, K(NB.flareLight));
        if (ms >= 333) card(2.6, K(NB.hazeSide), 1.5, 1.425, 1.32, .6 * K(NB.hazeLight));
        if (ms >= 300) card(2.8, K(NB.coreSide), 2.5, 1.95, .875, .7 * cool);
        if (ms >= 333 && ms < 966) card(3.3, K(NB.burstSide), 3, 2.55, 1.5, .7 * cool);
    }

    // the inrush streaks pulled toward ground zero, and the embers rising off the crater
    _sparks(ms) {
        const F = this._fire;
        for (let k = 0; k < NB_INRUSH.length; k++) {
            const age = (ms - NB_INRUSH[k]) / 1000, life = .45 + .2 * _puffHash(k, 80), f = age / life;
            if (f < 0 || f >= 1) continue;
            const a = Math.PI * 2 * _puffHash(k, 81), r = 1.6 + 3.6 * _puffHash(k, 82), y = .3 + .9 * _puffHash(k, 83);
            const dx = -Math.cos(a) * r, dy = 1 - y, dz = -Math.sin(a) * r, v = (5 + 2 * _puffHash(k, 84)) / Math.hypot(dx, dy, dz), go = (1 - Math.exp(-4 * age)) / 4;
            _nbC.copy(_nbSuck0).lerp(_nbSuck1, f);
            for (let j = 0; j < 3; j++) {
                const m = (go - .03 * j) * v;
                this._put(F, Math.cos(a) * r + dx * m, y + dy * m, Math.sin(a) * r + dz * m, .22 - .05 * j + (.05 - .22 + .05 * j) * f, _nbC, (.5 - .12 * j) * (1 - f));
            }
        }
        for (let k = 0; k < NB_EMBERS.length; k++) {
            const late = _sstep(866, 9100, NB_EMBERS[k]), life = 2.5 + 2 * late + 2.6 * _puffHash(k, 90), age = (ms - NB_EMBERS[k]) / 1000, f = age / life;
            if (f < 0 || f >= 1) continue;
            const a = Math.PI * 2 * _puffHash(k, 91), r = 2.8 * Math.sqrt(_puffHash(k, 92));
            this._put(F, Math.cos(a) * r, .2 + (.7 + 2 * _puffHash(k, 93)) * age, Math.sin(a) * r, .12 - .08 * f, _nbC.copy(_nbEmb0).lerp(_nbEmb1, f), 1 - f);
        }
    }

    // the fireball's light: white in the flash, orange as it rises, dull red as it cools
    _drawLight(now, hdr) {
        const b = this.blasts[this.blasts.length - 1];
        const t = b ? now - b.t0 : -1;
        if (!b || t < 0 || t >= LIGHT_DUR) { this.light.intensity = 0; this.light.position.y = -1000; return; }
        this.light.intensity = _nbKey(NB.light, nk.seqMs(t)) * (hdr ? 1.3 : 1) * 2 + (hdr ? 30 : 10) * nk.flashK(t);
        this.light.position.set(b.x, S * Math.max(3, nk.fireY(t)), b.z);
        this.light.color.setHex(0xfff4e0).lerp(_nbC2.setHex(0xffa050), _sstep(.1, 1, t)).lerp(_nbC2.setHex(0xc04010), _sstep(1.5, 5, t));
    }

    // the flash: through the HDR composite the field blows out to white under a bloom over ground zero, then the
    // eyes are dazzled; without it, the quad. The ambient light surges with it.
    _drawFlash(now, hdr) {
        const stage = this.game.stage, post = stage.post;
        let k = 0, dim = 0, b = null;
        for (const n of this.blasts) { const t = now - n.t0; if (t < 0) continue; k = Math.max(k, nk.flashK(t)); dim = nk.dazzle(t); b = n; }
        const on = k > .002;
        if (post) {
            // (only while it lasts: the strike hub punches the exposure too)
            if (hdr && b && now - b.t0 < 3.2) { post.exposure = (1 + 5 * nk.flashK(now - b.t0)) * (1 - dim); this._exposed = true; }
            else if (this._exposed) { post.exposure = 1; this._exposed = false; }
            post.flashColor.setRGB(1, .96, .9).multiplyScalar(hdr ? 2.5 * k : 0);
            if (hdr && k > .001) {
                _v.set(b.x, S * Math.max(3, nk.fireY(now - b.t0)), b.z).project(stage.camera);
                post.flashPos.set(_v.x * .5 + .5, _v.y * .5 + .5); post.flashRadius = .45; post.flashGlobal = .3;
            }
        }
        const Q = this._flashQuad;
        if ((Q.visible = !hdr && !!b && (on || dim > .002))) {
            const U = Q.material.uniforms;
            U.uPos.value.set(b.x, S * Math.max(3, nk.capH(now - b.t0)), b.z); U.uK.value = k; U.uDim.value = dim; U.uAspect.value = stage.camera.aspect;
        }
        const amb = stage.ambient;
        if (!amb) return;
        if (on && !this._surged) { this._amb0 = { c: amb.color.clone(), i: amb.intensity }; this._surged = true; }
        if (!this._surged) return;
        amb.color.copy(this._amb0.c).multiplyScalar(this._amb0.i).add(_nbC.setRGB(1, .97, .92).multiplyScalar((hdr ? 6 : 1.5) * k));
        amb.intensity = 1;
        if (!on) { amb.color.copy(this._amb0.c); amb.intensity = this._amb0.i; this._surged = false; }
    }
}
