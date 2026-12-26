// post.js — HDR post-processing (from Defense of the Dominion). The scene renders
// into a float target (R11G11B10F, RGBA16F if refused; 4x MSAA on HIGH), then a
// bloom chain and a composite pass (a hue-preserving tone curve, a vignette and a
// dither) write the canvas. Lit surfaces are clamped at 1 (sky-light.js), so only
// emitters — fire, flames, streaks, sparks — go past 1, and only they bloom.
// No float target (WebGL 1, no EXT_color_buffer_float, a refused allocation): the
// scene goes straight to the canvas and the fire simply clips.

export const HDR_SUPPORTED = (() => {
    try {
        const gl = document.createElement('canvas').getContext('webgl2'), ok = !!(gl && gl.getExtension('EXT_color_buffer_float'));
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
        return ok;
    } catch (e) { return false; }
})();

// per quality: MSAA samples, bloom levels, the first level's size (1/div of the scene), the bloom's gain
const QUALITY = {
    HIGH: { samples: 4, levels: 6, div: 2, gain: 1 },
    LOW:  { samples: 0, levels: 4, div: 4, gain: 1.3 },
};
const GRADE = { contrast: 0.35, saturation: 1.06 };   // the composite's S-curve (0: none) and saturation (1: none)
const FORMATS = [['R11F_G11F_B10F', THREE.RGBAFormat], [null, THREE.RGBAFormat]];   // (null: RGBA16F, twice the memory)

const VS = 'varying vec2 vUv;\nvoid main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

// Bloom level 0: the 13-tap downsample of Jimenez (CoD AW), its outer groups luma-weighted
// (Karis) so a lone hot spark does not flicker; then a soft threshold at 1.
// Each tap is clamped to [0, 64], max first: a NaN texel gives 0 (D3D's max returns the non-NaN operand), so one
// bad pixel cannot spread through the bloom. (It was an isnan() test, which ANGLE's D3D compiler flagged on
// every run with warning X3577 "value cannot be NaN, isnan() may not be necessary".)
const FS_PREFILTER = `uniform sampler2D uSrc; uniform vec2 uTexel; uniform vec4 uThr;   // T, T-K, 2K, 0.25/K
    varying vec2 vUv;
    vec3 S( vec2 d ) { return min( max( texture2D( uSrc, vUv + d * uTexel ).rgb, vec3( 0.0 ) ), vec3( 64.0 ) ); }
    float W( vec3 c ) { return 1.0 / ( 1.0 + 0.25 * dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ); }
    void main() {
      vec3 A = S( vec2( -1, -1 ) ), B = S( vec2( 1, -1 ) ), C = S( vec2( -1, 1 ) ), D = S( vec2( 1, 1 ) );
      vec3 E = S( vec2( -2, -2 ) ), F = S( vec2( 0, -2 ) ), G = S( vec2( 2, -2 ) ), H = S( vec2( -2, 0 ) ), I = S( vec2( 0, 0 ) );
      vec3 J = S( vec2( 2, 0 ) ), K = S( vec2( -2, 2 ) ), L = S( vec2( 0, 2 ) ), M = S( vec2( 2, 2 ) );
      vec3 g0 = ( A + B + C + D ) * 0.25, g1 = ( E + F + H + I ) * 0.25, g2 = ( F + G + I + J ) * 0.25;
      vec3 g3 = ( H + I + K + L ) * 0.25, g4 = ( I + J + L + M ) * 0.25;
      float w1 = 0.125 * W( g1 ), w2 = 0.125 * W( g2 ), w3 = 0.125 * W( g3 ), w4 = 0.125 * W( g4 );
      vec3 c = ( g0 * 0.5 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4 ) / ( 0.5 + w1 + w2 + w3 + w4 );
      float br = max( c.r, max( c.g, c.b ) );
      float rq = clamp( br - uThr.y, 0.0, uThr.z );
      rq = uThr.w * rq * rq;
      gl_FragColor = vec4( c * max( rq, br - uThr.x ) / max( br, 1e-4 ), 1.0 );
    }`;
const FS_DOWN = `uniform sampler2D uSrc; uniform vec2 uTexel;
    varying vec2 vUv;
    vec3 S( vec2 d ) { return texture2D( uSrc, vUv + d * uTexel ).rgb; }
    void main() {
      vec3 c = ( S( vec2( -1, -1 ) ) + S( vec2( 1, -1 ) ) + S( vec2( -1, 1 ) ) + S( vec2( 1, 1 ) ) ) * 0.125
             + ( S( vec2( -2, -2 ) ) + S( vec2( 2, -2 ) ) + S( vec2( -2, 2 ) ) + S( vec2( 2, 2 ) ) ) * 0.03125
             + ( S( vec2( 0, -2 ) ) + S( vec2( -2, 0 ) ) + S( vec2( 2, 0 ) ) + S( vec2( 0, 2 ) ) ) * 0.0625
             + S( vec2( 0, 0 ) ) * 0.125;
      gl_FragColor = vec4( c, 1.0 );
    }`;
// up the chain with a 3x3 tent, added into the next larger level
const FS_UP = `uniform sampler2D uSrc; uniform vec2 uTexel;
    varying vec2 vUv;
    vec3 S( vec2 d ) { return texture2D( uSrc, vUv + d * uTexel ).rgb; }
    void main() {
      vec3 c = S( vec2( 0, 0 ) ) * 4.0 + ( S( vec2( 1, 0 ) ) + S( vec2( -1, 0 ) ) + S( vec2( 0, 1 ) ) + S( vec2( 0, -1 ) ) ) * 2.0
             + S( vec2( 1, 1 ) ) + S( vec2( -1, 1 ) ) + S( vec2( 1, -1 ) ) + S( vec2( -1, -1 ) );
      gl_FragColor = vec4( c / 16.0, 1.0 );
    }`;
// Scene + bloom × exposure, then a hue-preserving tone curve: the identity below the knee;
// above it the brightest channel rolls off and the others keep their ratio, so fire stays
// orange; only very hot light (> ~4) runs on to white. Then the vignette and a dither.
const FS_COMPOSITE = `uniform sampler2D uScene, uBloom; uniform vec2 uBloomTexel;
    uniform float uBloomStrength, uExposure, uKnee, uAspect, uVignette, uContrast, uSat;
    uniform vec3 uFlashColor; uniform vec2 uFlashPos; uniform float uFlashRadius, uFlashGlobal;   // the nuke's flash (nuke.js)
    varying vec2 vUv;
    uniform vec2 uSceneTexel; uniform float uFxaa;
    // Without MSAA (LOW, or HIGH on a slow GPU) the edges are smoothed here (FXAA, its short form): along the edge
    // through this pixel, two or four reads; a flat spot is returned as it is. Luma of at most 1: fire does not smear.
    float luma( vec3 c ) { return dot( min( c, vec3( 1.0 ) ), vec3( 0.299, 0.587, 0.114 ) ); }
    vec3 sceneAA( vec2 uv ) {
      vec3 m = texture2D( uScene, uv ).rgb;
      if ( uFxaa < 0.5 ) return m;
      vec2 t = uSceneTexel;
      float a = luma( texture2D( uScene, uv + vec2( -t.x, t.y ) ).rgb ), b = luma( texture2D( uScene, uv + t ).rgb );
      float c = luma( texture2D( uScene, uv - t ).rgb ), d = luma( texture2D( uScene, uv + vec2( t.x, -t.y ) ).rgb ), l = luma( m );
      float lo = min( l, min( min( a, b ), min( c, d ) ) ), hi = max( l, max( max( a, b ), max( c, d ) ) );
      if ( hi - lo < max( 0.04, 0.125 * hi ) ) return m;
      vec2 e = vec2( ( a + b ) - ( c + d ), ( a + c ) - ( b + d ) );
      e = clamp( e / ( min( abs( e.x ), abs( e.y ) ) + max( ( a + b + c + d ) * 0.03125, 0.0078125 ) ), -8.0, 8.0 ) * t;
      vec3 s = 0.5 * ( texture2D( uScene, uv - e / 6.0 ).rgb + texture2D( uScene, uv + e / 6.0 ).rgb );
      vec3 w = 0.5 * s + 0.25 * ( texture2D( uScene, uv - e * 0.5 ).rgb + texture2D( uScene, uv + e * 0.5 ).rgb );
      float lw = luma( w );
      return lw < lo || lw > hi ? s : w;
    }
    float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
    void main() {
      vec3 c = sceneAA( vUv );
      vec2 bt = uBloomTexel * 0.5;   // four bilinear taps: a tent over the bloom's first level
      vec3 b = texture2D( uBloom, vUv - bt ).rgb + texture2D( uBloom, vUv + bt ).rgb
             + texture2D( uBloom, vUv + vec2( bt.x, -bt.y ) ).rgb + texture2D( uBloom, vUv + vec2( -bt.x, bt.y ) ).rgb;
      c += b * ( 0.25 * uBloomStrength );
      vec2 fd = ( vUv - uFlashPos ) * vec2( uAspect, 1.0 );
      c = max( c * uExposure + uFlashColor * ( uFlashGlobal + exp( -dot( fd, fd ) / max( uFlashRadius * uFlashRadius, 1e-4 ) ) ), vec3( 0.0 ) );
      // a punched exposure (the nuke's flash) whites the frame out, warm: a brighter lawn or lake only went neon
      c = mix( c, vec3( 1.0, 0.97, 0.92 ) * max( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ), 1.0 ), 0.94 * pow( clamp( ( uExposure - 1.0 ) / 4.0, 0.0, 1.0 ), 0.35 ) );
      float m = max( c.r, max( c.g, c.b ) );
      if ( m > uKnee ) {
        float s = min( ( m - uKnee ) / ( 1.0 - uKnee ), 1e4 );
        float mt = uKnee + ( 1.0 - uKnee ) * s / ( 1.0 + s );
        c *= mt / m;
        c = mix( c, vec3( mt ), clamp( ( m - 4.0 ) / 8.0, 0.0, 1.0 ) );   // white-hot
      }
      // the grade: an S-curve on the luminance (deeper shadows, the hazy midtones firmer; the hue kept), a touch
      // more colour
      float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
      float ls = clamp( l, 0.0, 1.0 ), lc = mix( ls, ls * ls * ( 3.0 - 2.0 * ls ), uContrast );
      c *= ( lc + max( l - 1.0, 0.0 ) ) / max( l, 1e-4 );
      c = max( mix( vec3( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ), c, uSat ), vec3( 0.0 ) );
      float r = length( ( vUv - 0.5 ) * vec2( uAspect, 1.0 ) ) / length( vec2( 0.5 * uAspect, 0.5 ) );
      c *= 1.0 - uVignette * smoothstep( 0.6, 1.1, r );
      gl_FragColor = vec4( c + ( ign( gl_FragCoord.xy ) - 0.5 ) / 255.0, 1.0 );
    }`;

export class Post {
    constructor(renderer, quality) {
        this.renderer = renderer;
        this.gl = renderer.getContext();
        this.ok = HDR_SUPPORTED && renderer.capabilities.isWebGL2;
        this.quality = quality;
        this.q = null; this.rt = null; this.bloom = []; this.w = 0; this.h = 0;
        this.exposure = 1;
        this.bloomGain = 1;
        // the nuke's flash: a white added over the frame (flashGlobal) and round flashPos (uv), radius in screen heights
        this.flashColor = new THREE.Color(0, 0, 0); this.flashPos = new THREE.Vector2(.5, .5); this.flashRadius = .35; this.flashGlobal = 0;   // multiplies the bloom strength (cameraFx may punch it for a frame or two; 1 = today)
        this._watch = { t: 0, n: 0, last: 0, slow: 0 };
        this.samples = { ...Object.fromEntries(Object.entries(QUALITY).map(([k, v]) => [k, v.samples])) };

        const mat = (fs, uniforms, add) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false,
            blending: add ? THREE.CustomBlending : THREE.NoBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
        const srcU = () => ({ uSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
        this.pre = mat(FS_PREFILTER, { ...srcU(), uThr: { value: new THREE.Vector4(1, 1 - .15, 2 * .15, .25 / .15) } });   // threshold 1, knee 0.15
        this.down = mat(FS_DOWN, srcU());
        this.up = mat(FS_UP, srcU(), true);
        this.comp = mat(FS_COMPOSITE, { uScene: { value: null }, uBloom: { value: null }, uBloomTexel: { value: new THREE.Vector2() },
            uBloomStrength: { value: .6 }, uExposure: { value: 1 }, uKnee: { value: .9 }, uAspect: { value: 1 }, uVignette: { value: .14 },
            uContrast: { value: GRADE.contrast }, uSat: { value: GRADE.saturation },
            uSceneTexel: { value: new THREE.Vector2() }, uFxaa: { value: 0 },
            uFlashColor: { value: new THREE.Color(0, 0, 0) }, uFlashPos: { value: new THREE.Vector2(.5, .5) }, uFlashRadius: { value: .35 }, uFlashGlobal: { value: 0 } });

        // one triangle over the whole target
        this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), this.comp);
        this.tri.frustumCulled = false;
        this.cam = new THREE.Camera();

        // three r128 will not allocate an RGB float target (it asks for RGBA), and
        // R11F_G11F_B10F takes only RGB: the upload's format is put right here
        const gl = this.gl, texImage2D = gl.texImage2D;
        gl.texImage2D = function (...a) { if (a.length === 9 && a[2] === gl.R11F_G11F_B10F) a[6] = gl.RGB; return texImage2D.apply(gl, a); };
        if (this.ok) for (const m of [this.pre, this.down, this.up, this.comp]) { this.tri.material = m; renderer.compile(this.tri, this.cam); }
    }

    get hdr() { return !!this.rt; }

    setQuality(q) { this.quality = q; this.ensure(true); }

    _target(w, h, fmt, sceneRT) {
        const o = { format: fmt[1], type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: sceneRT, stencilBuffer: sceneRT };
        const samples = this.samples[this.quality];
        const rt = sceneRT && samples ? new THREE.WebGLMultisampleRenderTarget(w, h, o) : new THREE.WebGLRenderTarget(w, h, o);
        if (rt.isWebGLMultisampleRenderTarget) rt.samples = Math.min(samples, this.renderer.capabilities.maxSamples);
        rt.texture.internalFormat = fmt[0];
        return rt;
    }

    _complete(rt) {   // allocates it; false: refused
        const r = this.renderer, gl = this.gl;
        r.setRenderTarget(rt);
        const ok = () => gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        let good = ok();
        if (good && rt.isWebGLMultisampleRenderTarget) {   // and the texture it resolves into
            const p = r.properties.get(rt);
            gl.bindFramebuffer(gl.FRAMEBUFFER, p.__webglFramebuffer); good = ok();
            gl.bindFramebuffer(gl.FRAMEBUFFER, p.__webglMultisampledFramebuffer);
        }
        return good && gl.getError() !== gl.OUT_OF_MEMORY;
    }

    _free() {
        for (const rt of [this.rt, ...this.bloom]) rt?.dispose();
        this.rt = this.q = null; this.bloom = []; this.w = this.h = 0;
    }

    // (Re)allocate the targets for the drawing buffer's size and the quality.
    ensure(force = false) {
        if (!this.ok) return;
        const v = this.renderer.getDrawingBufferSize(new THREE.Vector2()), q = QUALITY[this.quality];
        if (!force && this.rt && v.x === this.w && v.y === this.h) return;
        this._free();
        if (v.x < 16 || v.y < 16) return;   // minimised: no post until the next resize
        for (const fmt of FORMATS) {
            this.q = q;
            this.rt = this._target(v.x, v.y, fmt, true);
            let ok = this._complete(this.rt), bw = Math.max(1, Math.round(v.x / q.div)), bh = Math.max(1, Math.round(v.y / q.div));
            for (let i = 0; ok && i < q.levels && Math.min(bw, bh) >= 8; i++) {
                const l = this._target(bw, bh, fmt, false);
                this.bloom.push(l); ok = this._complete(l);
                bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1);
            }
            this.renderer.setRenderTarget(null);
            if (ok && this.bloom.length) { this.w = v.x; this.h = v.y; return; }
            this._free();
        }
        console.warn(`Post-processing: no float target at ${v.x}x${v.y}: drawing without it`);
        this.ok = false;
    }

    _pass(mat, dst, src) {
        if (src) { mat.uniforms.uSrc.value = src.texture; mat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height); }
        this.tri.material = mat;
        this.renderer.setRenderTarget(dst);
        this.renderer.render(this.tri, this.cam);
    }

    // 4x MSAA is the dearest thing in the frame on an integrated GPU (Iris Xe at 2100×1290:
    // 36 ms with it, 17 ms without). Under 45 FPS for two windows of 1.5 s with it on: off,
    // for the session. (Frames over 250 ms are not counted: a hidden tab, a hitch.)
    _watchFrameRate() {
        const w = this._watch, now = performance.now(), d = now - w.last;
        w.last = now;
        if (!this.samples[this.quality] || d > 250) return;
        w.t += d; w.n++;
        if (w.t < 1500) return;
        w.slow = w.t / w.n > 1000 / 45 ? w.slow + 1 : 0;
        w.t = w.n = 0;
        if (w.slow < 2) return;
        this.samples[this.quality] = 0;
        this.ensure(true);
        console.info('Post-processing: under 45 FPS with 4x MSAA: drawing without it');
    }

    render(scene, camera) {
        const r = this.renderer;
        this._watchFrameRate();
        if (!this.rt) { r.setRenderTarget(null); r.render(scene, camera); return; }
        const B = this.bloom, n = B.length, u = this.comp.uniforms;
        r.setRenderTarget(this.rt);
        r.render(scene, camera);   // (and resolves the MSAA)
        r.autoClear = false;
        // bloom: prefilter into level 0, down the chain, then back up adding each level into the larger one
        this._pass(this.pre, B[0], this.rt);
        for (let i = 1; i < n; i++) this._pass(this.down, B[i], B[i - 1]);
        for (let i = n - 1; i >= 1; i--) this._pass(this.up, B[i - 1], B[i]);
        u.uScene.value = this.rt.texture; u.uBloom.value = B[0].texture; u.uBloomTexel.value.set(1 / B[0].width, 1 / B[0].height);
        u.uBloomStrength.value = 0.6 / Math.max(1, n - 1) * this.q.gain * this.bloomGain;
        u.uExposure.value = this.exposure;
        u.uFlashColor.value.copy(this.flashColor); u.uFlashPos.value.copy(this.flashPos); u.uFlashRadius.value = this.flashRadius; u.uFlashGlobal.value = this.flashGlobal;
        u.uAspect.value = this.rt.width / this.rt.height;
        u.uSceneTexel.value.set(1 / this.rt.width, 1 / this.rt.height); u.uFxaa.value = this.samples[this.quality] ? 0 : 1;
        this._pass(this.comp, null);
        r.autoClear = true;
    }
}
