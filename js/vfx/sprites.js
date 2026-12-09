// sprites.js — the strike-VFX sprite engine (SPEC.md 2.6, architecture.md 6). Owner: SPRITES.
// ============================================================================
// Immediate mode: layers put() every sprite every frame between begin(t) and
// end(camera). Four instanced batches at fixed capacity (BATCH_CAP), created
// once in the constructor and never reallocated, sharing ONE RawShaderMaterial
// (one program; a raw material's program key does not depend on shadows,
// lights or fog, so the quality and theme switches never recompile it).
//
//   batch    renderOrder  capacity  order
//   GROUND        2          256    as put
//   VOLUME       20         2048    back to front: view depth + sortBias (stable: ties keep put order)
//   GLOW         21         1024    as put
//   SPARK        22         4096    as put
//
// Blend (ONE, ONE_MINUS_SRC_ALPHA), premultiplied "cover": the fragment writes
// vec4(col * A, A * cover); cover 0 = additive light, 1 = alpha-over, between =
// a glow that also hides that much of what is behind it. Because one blend does
// all three, hot billows and dark smoke interleave correctly inside VOLUME.
//
// Per pixel (SPEC 2.6):
//   1. A = a * tex.r (no cell: an analytic soft disc); erode > 0:
//      A *= smoothstep(erode, erode + 0.2, tex.r)
//   2. T = temp * mix(1, tex.g, heatK) + boil * (noise(tex.b, tex.a, uTime) - 0.5)
//   3. colour = ramp >= 0 ? rampRGB(T) * rampBright(T) * rgb : rgb * mix(1, tex.g, heatK)
//   4. ground softness: A *= smoothstep(0, soft, d), d = distance along the view
//      ray from the pixel down to the plane y = 0 (exact against flat ground;
//      ignored for GROUND-mode sprites, which lie on the plane)
//   5. near fade: A *= smoothstep(1 + 0.5 w, 2 + 1.6 w, view depth)
//   6. uHdr = 0 (no float target): the composite's tone curve is applied here
//   7. discard when A < 0.003; out = vec4(col * A, A * cover)
// Flipbooks: frame f in [0, frames - 1]; HIGH blends cell + floor(f) with the
// next frame by fract(f); LOW takes the nearest frame. UVs are clamped half a
// texel inside the cell and the outer 3 % of the cell is faded out, so deep
// mip levels cannot bleed a neighbouring cell into a small sprite's border.
// pull (CPU, in end()): the quad's centre moves toward the camera by `pull` u
// along the view ray and w, h scale by (dist - pull) / dist (same screen size);
// the VOLUME sort key uses the centre BEFORE the pull.
//
// Determinism: nothing here reads Math.random; the only clock is uTime = the
// render time passed to begin(t) (wrapped at 20 s, where both boil waves
// complete a whole number of cycles, so the wrap is seamless). performance.now()
// is read for stats() timings only.
// No garbage per frame: put/end use preallocated typed arrays and a hand-written
// stable radix sort (TypedArray.sort with a comparator allocates a work copy).
// ============================================================================

const CAP = [256, 2048, 1024, 4096];          // = common.js BATCH_CAP (GROUND, VOLUME, GLOW, SPARK)
const ORDER = [2, 20, 21, 22];                // renderOrder per batch
const NAMES = ['ground', 'volume', 'glow', 'spark'];
const VOLUME = 1;
const STRIDE = 24;                            // floats per sprite: iPos, iSize, iAxis, iCol, iMat, iCell
const MIN_PX = 1;                             // pixel floor for BILLBOARD / AXIS quads (energy-preserving)
const BOIL_WRAP = 20;                         // s; 1.6 Hz x 20 = 32 and 1.1 Hz x 20 = 22 whole cycles

const VS = /* glsl */`precision highp float;
uniform mat4 projectionMatrix, viewMatrix;
uniform vec3 cameraPosition;
uniform vec2 uGrid;
uniform float uBlend, uViewH, uMinPx;
attribute vec3 position;
attribute vec4 iPos, iSize, iAxis, iCol, iMat, iCell;
varying vec2 vLocal;
varying vec4 vOrg, vCol, vMat, vMisc, vWorld;
varying vec3 vNear;
void main() {
  vec2 q = position.xy;
  vec3 c = iPos.xyz;
  float rot = iPos.w, w = iSize.x, h = iSize.y > 0.0 ? iSize.y : iSize.x, mode = iSize.z, soft = iAxis.w;
  float fade = 1.0;
  if ( mode < 0.5 || mode > 1.5 ) {            // pixel floor (not GROUND): a quad under uMinPx px is widened to it, alpha scaled down
    float pxPerU = projectionMatrix[1][1] * 0.5 * uViewH / max( -( viewMatrix * vec4( c, 1.0 ) ).z, 1e-3 );
    float wPx = w * pxPerU, hPx = h * pxPerU;
    if ( wPx < uMinPx ) { fade *= wPx / uMinPx; w = uMinPx / pxPerU; }
    if ( hPx < uMinPx ) { fade *= hPx / uMinPx; h = uMinPx / pxPerU; }
  }
  vec3 camR = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] );
  vec3 camU = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] );
  vec3 R, U;
  if ( mode > 1.5 ) {                          // AXIS: long side along the axis, turned about it to face the camera
    float L = length( iAxis.xyz );
    U = L > 1e-6 ? iAxis.xyz / L : vec3( 0.0, 1.0, 0.0 );
    vec3 toCam = cameraPosition - c;
    R = cross( U, toCam );
    float rl = length( R );
    if ( rl < 1e-4 * length( toCam ) ) { R = camR; U = camU; } else R /= rl;
  } else if ( mode > 0.5 ) {                   // GROUND: flat at max(y, 0.05); long side along (cos rot, 0, sin rot)
    c.y = max( c.y, 0.05 );
    U = vec3( cos( rot ), 0.0, sin( rot ) );
    R = vec3( -sin( rot ), 0.0, cos( rot ) );
    soft = 0.0;                                // it lies on the plane: no ground softness
  } else {                                     // BILLBOARD: camera-facing, content turned by rot
    float cs = cos( rot ), sn = sin( rot );
    R = camR * cs + camU * sn;
    U = camU * cs - camR * sn;
  }
  vec3 p = c + R * ( q.x * w ) + U * ( q.y * h );
  vec4 mv = viewMatrix * vec4( p, 1.0 );
  gl_Position = projectionMatrix * mv;
  vLocal = q + 0.5;                            // 0..1 across the cell, +v (up) toward larger rows
  vWorld = vec4( p, soft );
  vNear = vec3( -mv.z, 1.0 + 0.5 * w, 2.0 + 1.6 * w );
  vCol = vec4( iCol.rgb, iCol.a * fade ); vMat = iMat;
  float mixv = 0.0;
  if ( iCell.x >= 0.0 ) {
    float frames = max( floor( iCell.y + 0.5 ), 1.0 );
    float f = clamp( iCell.z, 0.0, frames - 1.0 );
    float fa = uBlend > 0.5 ? floor( f ) : floor( f + 0.5 );
    float fb = min( fa + 1.0, frames - 1.0 );
    if ( uBlend > 0.5 ) mixv = f - fa;
    float ca = floor( iCell.x + 0.5 ) + fa, cb = floor( iCell.x + 0.5 ) + fb;
    float ra = floor( ( ca + 0.5 ) / uGrid.x ), rb = floor( ( cb + 0.5 ) / uGrid.x );
    vOrg = vec4( ca - ra * uGrid.x, ra, cb - rb * uGrid.x, rb );
  } else vOrg = vec4( -1.0 );
  vMisc = vec4( iSize.w, mixv, iCell.w, fract( rot * 1.37 + iCell.x * 0.618 ) );   // erode, frame mix, boil, boil phase
}`;

const FS = /* glsl */`precision highp float;
uniform sampler2D uAtlas, uRamps;
uniform vec2 uInvGrid, uRampSize;
uniform float uInset, uHdr, uTime;
uniform vec3 cameraPosition;
varying vec2 vLocal;
varying vec4 vOrg, vCol, vMat, vMisc, vWorld;
varying vec3 vNear;
vec3 tone( vec3 c ) {                          // the composite's tone curve (post.js), for uHdr = 0
  float m = max( c.r, max( c.g, c.b ) );
  if ( m > 0.9 ) {
    float s = min( ( m - 0.9 ) / 0.1, 1e4 ), mt = 0.9 + 0.1 * s / ( 1.0 + s );
    c *= mt / m;
    c = mix( c, vec3( mt ), clamp( ( m - 4.0 ) / 8.0, 0.0, 1.0 ) );
  }
  return c;
}
void main() {
  vec4 tex;
  if ( vOrg.x >= 0.0 ) {
    vec2 l = clamp( vLocal, uInset, 1.0 - uInset );
    tex = texture2D( uAtlas, ( vOrg.xy + l ) * uInvGrid );
    if ( vMisc.y > 0.004 ) tex = mix( tex, texture2D( uAtlas, ( vOrg.zw + l ) * uInvGrid ), vMisc.y );
    vec2 e = smoothstep( 0.0, 0.03, vLocal ) * smoothstep( 0.0, 0.03, 1.0 - vLocal );   // no mip bleed at the border
    tex.r *= e.x * e.y;
  } else {
    tex = vec4( 1.0 - smoothstep( 0.15, 1.0, length( vLocal * 2.0 - 1.0 ) ), 1.0, 0.5, 0.5 );
  }
  float A = vCol.a * tex.r;
  if ( vMisc.x > 0.0 ) A *= smoothstep( vMisc.x, vMisc.x + 0.2, tex.r * ( 0.4 + 0.6 * tex.g ) );   // holes open along the creases first
  if ( vWorld.w > 0.0 ) {                      // ground softness, exact against y = 0
    vec3 d = vWorld.xyz - cameraPosition;
    float g = d.y < -1e-4 ? vWorld.y * length( d ) / -d.y : 1e6;
    A *= smoothstep( 0.0, vWorld.w, g );
  }
  A *= smoothstep( vNear.y, vNear.z, vNear.x );   // near fade
  if ( A < 0.003 ) discard;
  float shade = mix( 1.0, tex.g, vMat.w );
  vec3 col;
  if ( vMat.y >= 0.0 ) {
    float T = vMat.z * shade;
    if ( vMisc.z > 0.0 ) {
      float ph = vMisc.w + uTime;
      float n = 0.5 + 0.25 * sin( 6.2831853 * ( 2.0 * tex.b + 1.6 * ph ) ) + 0.25 * sin( 6.2831853 * ( 2.0 * tex.a - 1.1 * ph ) );
      T += vMisc.z * ( n - 0.5 );
    }
    vec4 rr = texture2D( uRamps, vec2( ( clamp( T / 1.25, 0.0, 1.0 ) * ( uRampSize.x - 1.0 ) + 0.5 ) / uRampSize.x,
                                       ( vMat.y + 0.5 ) / uRampSize.y ) );
    col = rr.rgb * ( rr.a * 4.0 ) * vCol.rgb;
  } else col = vCol.rgb * shade;
  if ( uHdr < 0.5 ) col = tone( col );
  gl_FragColor = vec4( col * A, A * vMat.x );
}`;

const DEFAULTS = {
    x: 0, y: 0, z: 0, w: 1, h: 0, rot: 0, mode: 0, ax: 0, ay: 1, az: 0,
    cell: -1, frames: 1, frame: 0, r: 1, g: 1, b: 1, a: 1, cover: 0,
    ramp: -1, temp: 0, heatK: 0, soft: 0, boil: 0, sortBias: 0, pull: 0, erode: 0,
};

// Stable back-to-front order of idx[0..n) by keys[i] (far first; ties keep put order): a 2-pass LSD
// radix sort (11 + 11 bits) on the key quantised to a FIXED world grid of 1/1024 u, counted from this
// frame's nearest key (keys more than 4096 u behind it share the last bucket). The grid does not move
// with the frame's depth range, so two sprites closer than 0.001 u keep one order from frame to frame
// instead of flickering. About 3x faster than a merge sort for 2048 sprites in random order.
// Writes the order into idx (tmp is scratch). No allocation.
const QK = 1024, QMAX = (1 << 22) - 1, HIST = new Uint32Array(4096);
function sortFarFirst(idx, tmp, keys, q, n) {
    let mn = Infinity;
    for (let i = 0; i < n; i++) if (keys[i] < mn) mn = keys[i];
    const base = Math.floor(mn * QK);
    HIST.fill(0);
    for (let i = 0; i < n; i++) {
        let v = Math.floor(keys[i] * QK) - base;
        v = QMAX - (v < QMAX ? v : QMAX);                   // far (large depth) first
        q[i] = v; HIST[v & 2047]++; HIST[2048 + (v >>> 11)]++;
    }
    let lo = 0, hi = 0;
    for (let i = 0; i < 2048; i++) { const cl = HIST[i], ch = HIST[2048 + i]; HIST[i] = lo; HIST[2048 + i] = hi; lo += cl; hi += ch; }
    for (let i = 0; i < n; i++) tmp[HIST[q[i] & 2047]++] = i;
    for (let i = 0; i < n; i++) { const v = tmp[i]; idx[HIST[2048 + (q[v] >>> 11)]++] = v; }
    return idx;
}

export class SpriteEngine {
    constructor({ THREE, scene, renderer, atlas, quality = 'HIGH', hdr = true }) {
        this.THREE = THREE;
        this.renderer = renderer;
        this._v2 = new THREE.Vector2();
        this.quality = quality;
        this.hdr = !!hdr;
        const img = atlas.texture.image || {};
        const cols = atlas.cols || 8, rows = atlas.rows || 12;
        const cellPx = atlas.cellPx || (img.width ? img.width / cols : 256);
        const rimg = (atlas.ramps && atlas.ramps.image) || {};
        this.uniforms = {
            uAtlas: { value: atlas.texture }, uRamps: { value: atlas.ramps },
            uGrid: { value: new THREE.Vector2(cols, rows) },
            uInvGrid: { value: new THREE.Vector2(1 / cols, 1 / rows) },
            uInset: { value: 0.5 / cellPx },
            uRampSize: { value: new THREE.Vector2(rimg.width || 256, rimg.height || 8) },
            uHdr: { value: this.hdr ? 1 : 0 },
            uBlend: { value: quality === 'LOW' ? 0 : 1 },
            uTime: { value: 0 },
            uViewH: { value: 1 },        // drawing-buffer height (px), set in end()
            uMinPx: { value: MIN_PX },
        };
        this.material = new THREE.RawShaderMaterial({
            vertexShader: VS, fragmentShader: FS, uniforms: this.uniforms,
            transparent: true, depthTest: true, depthWrite: false, fog: false,
            blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
            blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        });
        this.material.name = 'fx-sprites';
        const quad = new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]);
        this.batches = CAP.map((cap, b) => {
            const geo = new THREE.InstancedBufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(quad, 3));
            geo.setIndex([0, 1, 2, 0, 2, 3]);
            const data = new Float32Array(cap * STRIDE);
            const buf = new THREE.InstancedInterleavedBuffer(data, STRIDE, 1).setUsage(THREE.DynamicDrawUsage);
            ['iPos', 'iSize', 'iAxis', 'iCol', 'iMat', 'iCell'].forEach((name, k) =>
                geo.setAttribute(name, new THREE.InterleavedBufferAttribute(buf, 4, k * 4)));
            geo.instanceCount = 0;
            const mesh = new THREE.Mesh(geo, this.material);
            mesh.frustumCulled = false; mesh.renderOrder = ORDER[b]; mesh.visible = false;
            mesh.castShadow = mesh.receiveShadow = false;
            mesh.matrixAutoUpdate = false;
            mesh.name = 'fx-sprites-' + NAMES[b];
            scene.add(mesh);
            const sorted = b === VOLUME;
            return {
                cap, geo, buf, mesh, n: 0, peak: 0,
                gpu: data,                                         // what the GPU reads
                rows: sorted ? new Float32Array(cap * STRIDE) : data, // what put() writes (VOLUME: sorted into gpu in end())
                pull: new Float32Array(cap),                       // CPU only
                bias: sorted ? new Float32Array(cap) : null,       // sortBias (VOLUME only)
                anyPull: false,
                keys: sorted ? new Float64Array(cap) : null,
                idx: sorted ? new Uint32Array(cap) : null,
                tmp: sorted ? new Uint32Array(cap) : null,
                q: sorted ? new Uint32Array(cap) : null,
            };
        });
        this.dropped = 0; this.droppedTotal = 0;
        this._sortMs = 0; this._uploadMs = 0; this._endMs = 0;
        this._sortMsMax = 0; this._endMsMax = 0;
    }

    // A new SpriteSpec with the defaults; a layer keeps one and reuses it.
    spec() { return { ...DEFAULTS }; }

    begin(t) {
        for (let b = 0; b < 4; b++) { const B = this.batches[b]; B.n = 0; B.anyPull = false; }
        this.dropped = 0;
        const tt = +t || 0;
        this.uniforms.uTime.value = tt - Math.floor(tt / BOIL_WRAP) * BOIL_WRAP;
    }

    // Copies s into the batch. False (and dropped++) when the batch is full; false when s.a < 0.003.
    put(batch, s) {
        const B = this.batches[batch];
        if (B === undefined || !(s.a >= 0.003)) return false;
        if (B.n >= B.cap) { this.dropped++; this.droppedTotal++; return false; }
        const i = B.n++, o = i * STRIDE, d = B.rows;
        d[o] = s.x; d[o + 1] = s.y; d[o + 2] = s.z; d[o + 3] = s.rot || 0;
        d[o + 4] = s.w; d[o + 5] = s.h || 0; d[o + 6] = s.mode || 0; d[o + 7] = s.erode || 0;
        d[o + 8] = s.ax ?? 0; d[o + 9] = s.ay ?? 1; d[o + 10] = s.az ?? 0; d[o + 11] = s.soft || 0;
        d[o + 12] = s.r ?? 1; d[o + 13] = s.g ?? 1; d[o + 14] = s.b ?? 1; d[o + 15] = s.a;
        d[o + 16] = s.cover || 0; d[o + 17] = s.ramp ?? -1; d[o + 18] = s.temp || 0; d[o + 19] = s.heatK || 0;
        d[o + 20] = s.cell ?? -1; d[o + 21] = s.frames || 1; d[o + 22] = s.frame || 0; d[o + 23] = s.boil || 0;
        const p = s.pull || 0;
        B.pull[i] = p;
        if (p > 0) B.anyPull = true;
        if (B.bias !== null) B.bias[i] = s.sortBias || 0;
        return true;
    }

    // Sorts VOLUME back to front (view depth + sortBias, before pull), applies pull, uploads the used
    // ranges, hides empty batches.
    end(camera) {
        const tEnd = performance.now();
        if (this.renderer) this.uniforms.uViewH.value = this.renderer.getDrawingBufferSize(this._v2).y || 1;
        const e = camera.matrixWorld.elements;
        const cx = e[12], cy = e[13], cz = e[14], fx = -e[8], fy = -e[9], fz = -e[10];
        let sortMs = 0, uploadMs = 0;
        for (let b = 0; b < 4; b++) {
            const B = this.batches[b], n = B.n;
            if (n === 0) { B.mesh.visible = false; B.geo.instanceCount = 0; continue; }
            if (n > B.peak) B.peak = n;
            const t1 = performance.now();
            if (b === VOLUME) {
                const d = B.rows, keys = B.keys, idx = B.idx, bias = B.bias;
                for (let i = 0; i < n; i++) {
                    const o = i * STRIDE;
                    const k = (d[o] - cx) * fx + (d[o + 1] - cy) * fy + (d[o + 2] - cz) * fz + bias[i];
                    keys[i] = k > -1e9 && k < 1e9 ? k : 0;   // (NaN or infinity would spoil the range for every other sprite)
                }
                const order = sortFarFirst(idx, B.tmp, keys, B.q, n);
                const t2 = performance.now();
                sortMs += t2 - t1;
                const g = B.gpu, pull = B.pull;
                for (let k = 0; k < n; k++) {
                    const src = order[k], so = src * STRIDE, go = k * STRIDE;
                    g[go] = d[so]; g[go + 1] = d[so + 1]; g[go + 2] = d[so + 2]; g[go + 3] = d[so + 3];
                    g[go + 4] = d[so + 4]; g[go + 5] = d[so + 5]; g[go + 6] = d[so + 6]; g[go + 7] = d[so + 7];
                    g[go + 8] = d[so + 8]; g[go + 9] = d[so + 9]; g[go + 10] = d[so + 10]; g[go + 11] = d[so + 11];
                    g[go + 12] = d[so + 12]; g[go + 13] = d[so + 13]; g[go + 14] = d[so + 14]; g[go + 15] = d[so + 15];
                    g[go + 16] = d[so + 16]; g[go + 17] = d[so + 17]; g[go + 18] = d[so + 18]; g[go + 19] = d[so + 19];
                    g[go + 20] = d[so + 20]; g[go + 21] = d[so + 21]; g[go + 22] = d[so + 22]; g[go + 23] = d[so + 23];
                    if (B.anyPull && pull[src] > 0) pullRow(g, go, pull[src], cx, cy, cz);
                }
                uploadMs += performance.now() - t2;
            } else {
                if (B.anyPull) {
                    const d = B.gpu, pull = B.pull;
                    for (let i = 0; i < n; i++) if (pull[i] > 0) pullRow(d, i * STRIDE, pull[i], cx, cy, cz);
                }
                uploadMs += performance.now() - t1;
            }
            const t3 = performance.now();
            B.buf.updateRange.offset = 0;
            B.buf.updateRange.count = n * STRIDE;
            B.buf.needsUpdate = true;
            B.geo.instanceCount = n;
            B.mesh.visible = true;
            uploadMs += performance.now() - t3;
        }
        this._sortMs = sortMs; this._uploadMs = uploadMs;
        this._endMs = performance.now() - tEnd;
        if (sortMs > this._sortMsMax) this._sortMsMax = sortMs;
        if (this._endMs > this._endMsMax) this._endMsMax = this._endMs;
    }

    setQuality(q) { this.quality = q; this.uniforms.uBlend.value = q === 'LOW' ? 0 : 1; }
    setHdr(on) { this.hdr = !!on; this.uniforms.uHdr.value = on ? 1 : 0; }

    clear() {
        for (const B of this.batches) { B.n = 0; B.anyPull = false; B.geo.instanceCount = 0; B.mesh.visible = false; }
    }

    stats() {
        const [g, v, gl, s] = this.batches.map(B => B.n);
        return { ground: g, volume: v, glow: gl, spark: s, dropped: this.dropped, droppedTotal: this.droppedTotal,
                 sortMs: this._sortMs, uploadMs: this._uploadMs, endMs: this._endMs,
                 sortMsMax: this._sortMsMax, endMsMax: this._endMsMax,
                 peak: this.batches.map(B => B.peak), quality: this.quality, hdr: this.hdr,
                 frameBlend: this.uniforms.uBlend.value === 1 };
    }
}

// pull: toward the camera along the view ray, scaled so the screen footprint stays the same.
function pullRow(d, o, pull, cx, cy, cz) {
    const dx = d[o] - cx, dy = d[o + 1] - cy, dz = d[o + 2] - cz, L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(L > 1e-6)) return;
    const k = Math.max(0.05, (L - pull) / L);
    d[o] = cx + dx * k; d[o + 1] = cy + dy * k; d[o + 2] = cz + dz * k;
    d[o + 4] *= k; d[o + 5] *= k;
}
