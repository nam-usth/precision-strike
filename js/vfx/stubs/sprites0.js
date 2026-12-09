// stubs/sprites0.js — the phase-0 reference sprite engine (SPEC.md 2.6).
// ============================================================================
// FROZEN reference stub (owner: INTEGRATION). js/vfx/sprites.js started as a
// copy of this file; SPRITES replaces that copy without changing a signature.
// The hub falls back to this file when sprites.js fails to import or its
// constructor throws; any builder can test against it with
// --swap js/vfx/sprites.js=js/vfx/stubs/sprites0.js.
//
// Self-contained (no imports, so it works at either URL); THREE comes in the
// constructor. Immediate mode: layers put() every sprite every frame between
// begin(t) and end(camera). Four instanced batches at fixed capacity, created
// once, sharing ONE RawShaderMaterial (one program; a raw material's program
// key does not depend on shadows or lights, so the quality switch does not
// recompile it). Blend (ONE, ONE_MINUS_SRC_ALPHA): out = vec4(col*A, A*cover).
//
// What this stub does: the 3 modes, atlas cells, flipbooks (nearest frame),
// ramps with heatK, the cover blend, erode, pull, the VOLUME back-to-front
// sort with sortBias, and the uHdr = 0 tone curve.
// What it does NOT do (SPRITES adds them): frame blending, boil, ground
// softness (soft), near fade, LOW-specific behaviour, speed work.
// ============================================================================

const CAP = [256, 2048, 1024, 4096];          // = common.js BATCH_CAP (GROUND, VOLUME, GLOW, SPARK)
const ORDER = [2, 20, 21, 22];                // renderOrder per batch
const VOLUME = 1;
const STRIDE = 24;                            // floats per sprite: iPos, iSize, iAxis, iCol, iMat, iCell

const VS = /* glsl */`precision highp float;
uniform mat4 projectionMatrix, viewMatrix;
uniform vec3 cameraPosition;
uniform vec2 uGrid;
attribute vec3 position;
attribute vec4 iPos, iSize, iAxis, iCol, iMat, iCell;
varying vec2 vUv, vQ;
varying vec4 vCol, vMat, vBox;
varying float vErode, vHasCell;
void main() {
  vec2 q = position.xy;
  vec3 c = iPos.xyz;
  float rot = iPos.w, w = iSize.x, h = iSize.y > 0.0 ? iSize.y : iSize.x, mode = iSize.z;
  vec3 camR = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] );
  vec3 camU = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] );
  vec3 R, U;
  if ( mode > 1.5 ) {                          // AXIS: long side along the axis, turned to face the camera
    float L = length( iAxis.xyz );
    U = L > 1e-6 ? iAxis.xyz / L : vec3( 0.0, 1.0, 0.0 );
    vec3 toCam = cameraPosition - c;
    R = cross( U, toCam );
    float rl = length( R );
    if ( rl < 1e-4 * length( toCam ) ) { R = camR; U = camU; } else R /= rl;
  } else if ( mode > 0.5 ) {                   // GROUND: flat; long side along (cos rot, 0, sin rot)
    c.y = max( c.y, 0.05 );
    U = vec3( cos( rot ), 0.0, sin( rot ) );
    R = vec3( -sin( rot ), 0.0, cos( rot ) );
  } else {                                     // BILLBOARD: content turned by rot
    float cs = cos( rot ), sn = sin( rot );
    R = camR * cs + camU * sn;
    U = camU * cs - camR * sn;
  }
  vec3 p = c + R * ( q.x * w ) + U * ( q.y * h );
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
  vQ = q * 2.0;
  vHasCell = iCell.x >= 0.0 ? 1.0 : 0.0;
  float frames = max( iCell.y, 1.0 );
  float cell = iCell.x + clamp( floor( iCell.z + 0.5 ), 0.0, frames - 1.0 );   // nearest flipbook frame
  float col = mod( cell, uGrid.x ), row = floor( cell / uGrid.x );
  vBox = vec4( col, row, col + 1.0, row + 1.0 ) / uGrid.xyxy;
  vUv = ( vec2( col, row ) + q + 0.5 ) / uGrid;                                // +v (up) toward larger rows
  vCol = iCol; vMat = iMat; vErode = iSize.w;
}`;

const FS = /* glsl */`precision highp float;
uniform sampler2D uAtlas, uRamps;
uniform vec2 uTexel;
uniform float uHdr;
varying vec2 vUv, vQ;
varying vec4 vCol, vMat, vBox;
varying float vErode, vHasCell;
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
  vec4 tex = vHasCell > 0.5 ? texture2D( uAtlas, clamp( vUv, vBox.xy + uTexel, vBox.zw - uTexel ) )
                            : vec4( 1.0 - smoothstep( 0.15, 1.0, length( vQ ) ), 1.0, 0.5, 0.5 );
  float A = vCol.a * tex.r;
  if ( vErode > 0.0 ) A *= smoothstep( vErode, vErode + 0.2, tex.r );
  if ( A < 0.003 ) discard;
  float shade = mix( 1.0, tex.g, vMat.w );
  vec3 col;
  if ( vMat.y >= 0.0 ) {
    float T = vMat.z * shade;
    vec4 rr = texture2D( uRamps, vec2( ( clamp( T / 1.25, 0.0, 1.0 ) * 255.0 + 0.5 ) / 256.0, ( vMat.y + 0.5 ) / 8.0 ) );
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

export class SpriteEngine {
    constructor({ THREE, scene, renderer, atlas, quality = 'HIGH', hdr = true }) {
        this.THREE = THREE;
        this.quality = quality;
        const img = atlas.texture.image;
        this.material = new THREE.RawShaderMaterial({
            vertexShader: VS, fragmentShader: FS,
            uniforms: {
                uAtlas: { value: atlas.texture }, uRamps: { value: atlas.ramps },
                uGrid: { value: new THREE.Vector2(atlas.cols, atlas.rows) },
                uTexel: { value: new THREE.Vector2(0.5 / img.width, 0.5 / img.height) },
                uHdr: { value: hdr ? 1 : 0 }, uTime: { value: 0 },
            },
            transparent: true, depthTest: true, depthWrite: false,
            blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
            blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        });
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
            mesh.name = 'fx-sprites-' + ['ground', 'volume', 'glow', 'spark'][b];
            scene.add(mesh);
            return {
                cap, geo, buf, mesh, n: 0,
                gpu: data,                                                 // what the GPU reads
                rows: b === VOLUME ? new Float32Array(cap * STRIDE) : data, // what put() writes (VOLUME: sorted into gpu at end)
                aux: new Float32Array(cap * 2),                            // pull, sortBias (CPU only)
                keys: b === VOLUME ? new Float32Array(cap) : null,
                idx: b === VOLUME ? new Uint32Array(cap) : null,
            };
        });
        this.dropped = 0; this.droppedTotal = 0;
        this._sortMs = 0; this._uploadMs = 0;
    }

    // A new SpriteSpec with the defaults; a layer keeps one and reuses it.
    spec() { return { ...DEFAULTS }; }

    begin(t) {
        for (const B of this.batches) B.n = 0;
        this.dropped = 0;
        this.material.uniforms.uTime.value = t;
    }

    // Copies s into the batch. False (and dropped++) when the batch is full; false when s.a < 0.003.
    put(batch, s) {
        const B = this.batches[batch];
        if (!B || !(s.a >= 0.003)) return false;
        if (B.n >= B.cap) { this.dropped++; this.droppedTotal++; return false; }
        const i = B.n++, o = i * STRIDE, d = B.rows;
        d[o] = s.x; d[o + 1] = s.y; d[o + 2] = s.z; d[o + 3] = s.rot || 0;
        d[o + 4] = s.w; d[o + 5] = s.h || 0; d[o + 6] = s.mode || 0; d[o + 7] = s.erode || 0;
        d[o + 8] = s.ax ?? 0; d[o + 9] = s.ay ?? 1; d[o + 10] = s.az ?? 0; d[o + 11] = s.soft || 0;
        d[o + 12] = s.r ?? 1; d[o + 13] = s.g ?? 1; d[o + 14] = s.b ?? 1; d[o + 15] = s.a;
        d[o + 16] = s.cover || 0; d[o + 17] = s.ramp ?? -1; d[o + 18] = s.temp || 0; d[o + 19] = s.heatK || 0;
        d[o + 20] = s.cell ?? -1; d[o + 21] = s.frames || 1; d[o + 22] = s.frame || 0; d[o + 23] = s.boil || 0;
        B.aux[i * 2] = s.pull || 0; B.aux[i * 2 + 1] = s.sortBias || 0;
        return true;
    }

    // Applies pull, sorts VOLUME back to front (view depth + sortBias), uploads, hides empty batches.
    end(camera) {
        const e = camera.matrixWorld.elements;
        const cx = e[12], cy = e[13], cz = e[14], fx = -e[8], fy = -e[9], fz = -e[10];
        for (let b = 0; b < this.batches.length; b++) {
            const B = this.batches[b], n = B.n, d = B.rows;
            if (!n) { B.mesh.visible = false; B.geo.instanceCount = 0; continue; }
            for (let i = 0; i < n; i++) {
                const pull = B.aux[i * 2];
                if (pull <= 0) continue;
                // toward the camera along the view ray, scaled so the screen footprint stays the same
                const o = i * STRIDE, dx = d[o] - cx, dy = d[o + 1] - cy, dz = d[o + 2] - cz, L = Math.hypot(dx, dy, dz);
                const k = L > 1e-6 ? Math.max(0.05, (L - pull) / L) : 1;
                d[o] = cx + dx * k; d[o + 1] = cy + dy * k; d[o + 2] = cz + dz * k;
                d[o + 4] *= k; d[o + 5] *= k;
            }
            if (b === VOLUME) {
                const t0 = performance.now(), keys = B.keys, idx = B.idx;
                for (let i = 0; i < n; i++) {
                    const o = i * STRIDE;
                    keys[i] = (d[o] - cx) * fx + (d[o + 1] - cy) * fy + (d[o + 2] - cz) * fz + B.aux[i * 2 + 1];
                    idx[i] = i;
                }
                idx.subarray(0, n).sort((p, q) => keys[q] - keys[p]);   // far first
                const g = B.gpu;
                for (let k = 0; k < n; k++) { const so = idx[k] * STRIDE, go = k * STRIDE; for (let j = 0; j < STRIDE; j++) g[go + j] = d[so + j]; }
                this._sortMs = performance.now() - t0;
            }
            const t1 = performance.now();
            B.buf.updateRange.offset = 0;
            B.buf.updateRange.count = n * STRIDE;
            B.buf.needsUpdate = true;
            B.geo.instanceCount = n;
            B.mesh.visible = true;
            this._uploadMs = performance.now() - t1;
        }
    }

    setQuality(q) { this.quality = q; }
    setHdr(on) { this.material.uniforms.uHdr.value = on ? 1 : 0; }

    clear() {
        for (const B of this.batches) { B.n = 0; B.geo.instanceCount = 0; B.mesh.visible = false; }
    }

    stats() {
        const [g, v, gl, s] = this.batches.map(B => B.n);
        return { ground: g, volume: v, glow: gl, spark: s, dropped: this.dropped, droppedTotal: this.droppedTotal,
                 sortMs: this._sortMs, uploadMs: this._uploadMs, stub: true };
    }
}
