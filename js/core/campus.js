// campus.js — the USTH Hoa Lac campus as the game's map, from the campus project's web export
// (assets/campus/, copied by tools/import-campus.mjs): campus.glb (the buildings with baked textures, the
// campus slab ground_campus and its edge skirt), trees.json (tree positions), trees.glb (the tree prototypes)
// and scene.json (building table, version). Export of 2026-12-08: 37 buildings on a polygonal slab; nothing is
// modelled beyond the slab's edge.
// ============================================================================
// Frames. The export is in Blender metres, glTF Y-up: a Blender point (x, y, z) is (x, z, −y) in three.js,
// and trees.json keeps Blender (x, y, z). 1 m = 1 game unit, so the campus needs no scaling. The whole campus
// hangs off one group placed so that the campus point ANCHOR sits at the game's origin: the army's first
// hotspot and the default view's look-at point. ANCHOR is the paved palm plaza at the slab's south edge,
// in front of the USTH tower: the SC2 camera, looking north, has the tower and the courtyard behind it. The
// group is lifted so the slab's top is the game's y = 0 plane (the one strikes are aimed on and decals lie on).
//
// Colour. The export is authored for a linear pipeline with tone mapping; this game is display-referred
// (sky-light.js, post.js): textures are read as stored (no sRGB decode) and linear colours are converted
// to display values once, here.
// ============================================================================

import { NavGrid, BLOCKED, OPEN, ROAD, convexHull, polygonArea, polygonCentroid, polygonDistance } from '../entities/campusNav.js';

export const ANCHOR = Object.freeze({ x: -19, z: -42 });   // three.js coords of the export

// The campus viewer's home view (its web/main.js): scene.json's reference camera, the one the aerial picture the
// model was fitted to was taken from (Blender metres, z up), as a Stage view in game coordinates (owner's request
// 2026-12-09: "the camera look-at like the 3D campus"). null if the export has no camera.
export function homeViewOf(c) {
    if (!c || !c.position || !c.target) return null;
    const P = { x: c.position[0] - ANCHOR.x, y: c.position[2] - (c.target[2] || 0), z: -c.position[1] - ANCHOR.z };
    const T = { x: c.target[0] - ANCHOR.x, z: -c.target[1] - ANCHOR.z };
    const dx = P.x - T.x, dz = P.z - T.z, h = Math.hypot(dx, dz);
    const DEG = 180 / Math.PI;
    return { phi: Math.atan2(P.y, h) * DEG, theta: Math.atan2(dx, dz) * DEG, radius: Math.hypot(h, P.y), fov: c.vfov_deg || 30, target: T };
}
// The playable zone, game coordinates: the bounding box of the campus slab (three.js x −211.8..465.6,
// z −741.4..0) less a 20 u margin. The camera's look-at point, every aim and every unit stay inside it; clicks
// must also land on the slab itself (onGround), which is a polygon inside this box.
export const ZONE = Object.freeze({ x0: -173, x1: 465, z0: -679, z1: 22 });
const SLAB_BOX = Object.freeze({ x0: -211.8, x1: 465.6, z0: -741.4, z1: 0 });   // three.js; a warning if the export's differs
const NAV_CELL = 2;          // u, the walking grid's cell
const NAV_MARGIN = 1.5;      // u kept clear around a building
const WATER_MIN = 400;       // cells: smaller pale-blue patches of the ground texture are not water
const OFF_SLAB = 255;      // a walking-grid cell off the slab, while the grid is read (BLOCKED after)
const FILL_MIN = 0.5;       // a target's roof covers at least this share of its convex hull
const MIN_TOP = 1;           // m: flatter "buildings" (the pool) are ground, not targets
const SECTION_AREA = 2000;   // u²: scenery whose hull is this large (the covered walkway) is cut into sections
const SECTION_U = 48;        // u: ... cut along a grid this wide ...
const SECTION_MIN_AREA = 120; // u²: ... a piece with less roof than this joins the nearest larger one
// The army's hotspots (armyRules.deploy): the plaza (game origin, the default view) and the open ground
// nearest the middle of each of these building groups of scene.json, in the plaza's walkable area.
const HOTSPOT_GROUPS = Object.freeze(['Courtyard buildings', 'Central buildings', 'Villas', 'Academic row', 'Dormitories']);
const GATE_EDGE = 14, GATE_JOIN = 40;   // u: entrances are paved cells this close to the zone's edge, grouped
// The export's textures are baked colours, already what the eye should see in the sun. The campus theme's
// light on a sunlit flat surface sums to about 1.94 (sun 1.45 x 0.743 + ambient 0.8 x the sky-facing 1.07,
// ground.js THEMES.campus), so albedos are divided by it: sunlit ground shows the texture as baked, shade
// keeps about 0.44 of it, and nothing clips to white. Trees: vertex colours converted from linear, dimmed.
const ALBEDO = 1 / 1.94, TREE_ALBEDO = 0.8;
const DIR = 'assets/campus/';

const toDisplay = c => Math.pow(Math.max(0, c), 1 / 2.2);

// The trees' baked colours (an olive (0.36, 0.39, 0.25) on average, lime in the sun) made more like foliage
// (2026-12-10, owner: "nicer trees"): leaves (green at least as strong as red) turn a deeper, cooler green;
// trunks keep their brown. And a baked occlusion: darker low in the tree (FOLIAGE_AO at the foot, 1 at the top)
// and on faces turned down, so a crown reads round.
const LEAF = [0.64, 0.87, 0.66], FOLIAGE_AO = 0.55;
function foliage(c, geo) {
    const p = geo.attributes.position, n = geo.attributes.normal;
    let y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < p.count; i++) { y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i)); }
    const h = Math.max(1e-3, y1 - y0);
    for (let i = 0; i < p.count; i++) {
        const k = i * 3, leaf = c[k + 1] >= c[k] * 0.95;
        const up = (p.getY(i) - y0) / h, f = FOLIAGE_AO + (1 - FOLIAGE_AO) * Math.sqrt(up);
        const down = n ? 0.82 + 0.18 * (0.5 + 0.5 * n.getY(i)) : 1;
        for (let j = 0; j < 3; j++) c[k + j] *= (leaf ? LEAF[j] : 1) * f * down;
    }
}

// The leaves move in the wind (tree material, vertex shader): each tree its own phase (from its position), the
// sway growing with the square of the height above its foot (a 10 m palm's top moves ~0.3 m), two slow
// frequencies. (Its shadow does not sway: the depth material is the plain one.)
function patchFoliage(m) {
    m.onBeforeCompile = sh => {
        sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
  {
    vec2 tp = instanceMatrix[ 3 ].xz;
    float ph = dot( tp, vec2( 0.13, 0.07 ) ), hh = max( transformed.y, 0.0 );
    float sw = 0.0032 * hh * hh;
    transformed.x += sw * ( sin( windTime * 1.1 + ph ) + 0.4 * sin( windTime * 2.7 + ph * 1.7 ) );
    transformed.z += sw * 0.6 * sin( windTime * 0.9 + ph * 1.3 );
  }
  vLeafP = transformed * length( instanceMatrix[ 0 ].xyz ) + instanceMatrix[ 3 ].xyz;
  #else
  vLeafP = transformed;
  #endif`).replace('#include <fog_vertex>', `#include <fog_vertex>
  vLeafD = -mvPosition.z;`);
        sh.vertexShader = 'uniform float windTime;\nvarying vec3 vLeafP;\nvarying float vLeafD;\n' + sh.vertexShader;
        // clumps of leaves with dark gaps between them (a crown was a smooth shiny ball), fading out before they
        // get smaller than a pixel; and the lit green held to an olive, never lime
        sh.fragmentShader = `varying vec3 vLeafP;
varying float vLeafD;
float leafH( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float leafN( vec3 p ) {
  vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( leafH( i ), leafH( i + vec3( 1, 0, 0 ) ), f.x ), mix( leafH( i + vec3( 0, 1, 0 ) ), leafH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( leafH( i + vec3( 0, 0, 1 ) ), leafH( i + vec3( 1, 0, 1 ) ), f.x ), mix( leafH( i + vec3( 0, 1, 1 ) ), leafH( i + vec3( 1 ) ), f.x ), f.y ), f.z );
}
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  {
    float leaf = smoothstep( 0.0, 0.08, diffuseColor.g - diffuseColor.r );   // (not the trunks, not a burnt tree)
    float n1 = leafN( vLeafP * 1.9 ), n2 = leafN( vLeafP * 5.3 + 7.0 ), n3 = leafN( vLeafP * 11.0 + 3.0 );
    float k = mix( 1.0, 0.68 + 0.6 * smoothstep( 0.3, 0.7, n1 ), 1.0 - smoothstep( 300.0, 800.0, vLeafD ) );
    k *= mix( 1.0, 0.62 + 0.72 * smoothstep( 0.25, 0.7, n2 ), 1.0 - smoothstep( 120.0, 320.0, vLeafD ) );
    k *= mix( 1.0, 0.65 + 0.7 * n3, 1.0 - smoothstep( 50.0, 150.0, vLeafD ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) ), diffuseColor.rgb, 0.82 ) * vec3( 0.95, 0.83, 1.0 ) * k, leaf );
  }`);
    };
    m.customProgramCacheKey = () => 'foliage';
}

// The slab texture's classes as a texture on the slab's uv (ground.js patchCampusGround): r water blurred by
// MASK_BLUR[0] px (the shore a ramp), g lawn (MASK_BLUR[1]), b water blurred by MASK_BLUR[2] (deep in the middle
// of a lake). Water, paved and footpath: the walking grid's colour rules (_buildNav); lawn is the rest of the slab.
// a: how far inside the slab's outline, 0 on it to 1 from EDGE_BLEND u in (there the lawn runs into the field).
const MASK_BLUR = [2, 1, 9], EDGE_BLEND = 40;
function groundMask({ px, W, H, toUv }, slab) {
    // the outline: the sides only one of the slab's triangles has
    const sides = new Map();
    for (const t of slab) for (const [a, b] of [[0, 2], [2, 4], [4, 0]]) {
        const key = [[t[a], t[a + 1]], [t[b], t[b + 1]]].map(p => p.map(v => v.toFixed(1)).join()).sort().join('|');
        sides.set(key, sides.has(key) ? null : [t[a], t[a + 1], t[b], t[b + 1]]);
    }
    const outline = [...sides.values()].filter(Boolean);
    const [ua, va] = toUv(0, 0), [ub, vb] = toUv(100, 100);
    const inside = (i, j) => {   // of pixel (i, j)
        const x = 100 * ((i + 0.5) / W - ua) / (ub - ua), z = 100 * ((j + 0.5) / H - va) / (vb - va);
        let d2 = EDGE_BLEND * EDGE_BLEND;
        for (const [ax, az, bx, bz] of outline) {
            const dx = bx - ax, dz = bz - az, k = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
            const ex = x - ax - k * dx, ez = z - az - k * dz;
            d2 = Math.min(d2, ex * ex + ez * ez);
        }
        return Math.sqrt(d2) / EDGE_BLEND;
    };
    const layer = (test, blur) => {
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const g = c.getContext('2d'), img = g.createImageData(W, H);
        for (let o = 0; o < px.length; o += 4) {
            const v = test(px[o], px[o + 1], px[o + 2]) ? 255 : 0;
            img.data[o] = img.data[o + 1] = img.data[o + 2] = v; img.data[o + 3] = 255;
        }
        g.putImageData(img, 0, 0);
        const out = document.createElement('canvas');
        out.width = W; out.height = H;
        const g2 = out.getContext('2d');
        g2.filter = `blur(${blur}px)`;
        g2.drawImage(c, 0, 0);
        return g2.getImageData(0, 0, W, H).data;
    };
    const water = (r, g, b) => b > 200 && b > r + 25 && b > g + 5;
    const lawn = (r, g, b) => {
        const lo = Math.min(r, g, b), hi = Math.max(r, g, b);
        return hi >= 40 && !water(r, g, b) && !(lo > 175 && hi - lo < 30) && !(r > 160 && r > g && g > b && r - b > 30);
    };
    const R = layer(water, MASK_BLUR[0]), G = layer(lawn, MASK_BLUR[1]), B = layer(water, MASK_BLUR[2]);
    const data = new Uint8Array(W * H * 4);
    for (let o = 0; o < data.length; o += 4) { data[o] = R[o]; data[o + 1] = G[o]; data[o + 2] = B[o]; data[o + 3] = 255 * inside((o / 4) % W, Math.floor(o / 4 / W)); }
    const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    t.flipY = false;   // (as the export's map: row 0 is v = 0)
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
}

// the campus viewer's PRNG (main.js), so the trees grow the same as there
function mulberry32(seed) {
    return () => {
        seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ---- trees: the campus viewer's low-poly prototypes (sizes from campus/vegetation.py, metres) ----------
function painted(geo, colour) {
    geo = geo.index ? geo.toNonIndexed() : geo;
    const n = geo.attributes.position.count, c = new Float32Array(n * 3), d = colour.map(toDisplay);
    for (let i = 0; i < n; i++) { c[i * 3] = d[0]; c[i * 3 + 1] = d[1]; c[i * 3 + 2] = d[2]; }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    geo.deleteAttribute('uv');
    return geo;
}

function lumpy(geo, amount, seed) {   // displace an icosphere so crowns are not perfect spheres
    const rnd = mulberry32(seed), p = geo.attributes.position, seen = new Map();
    for (let i = 0; i < p.count; i++) {
        const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
        if (!seen.has(key)) seen.set(key, 1 + (rnd() * 2 - 1) * amount);
        const s = seen.get(key);
        p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s);
    }
    geo.computeVertexNormals();
    return geo;
}

function merge(parts) {
    const n = parts.reduce((s, g) => s + g.attributes.position.count, 0), out = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color']) {
        const a = new Float32Array(n * 3);
        let o = 0;
        for (const g of parts) { a.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
        out.setAttribute(name, new THREE.BufferAttribute(a, 3));
    }
    return out;
}

const TRUNK = [0.30, 0.24, 0.18];
function treeGeometry(kind) {
    const parts = [];
    if (kind === 'broadleaf' || kind === 'round') {
        const [h, w, ch, r] = kind === 'broadleaf' ? [14.5, 10.5, 12.0, 0.38] : [7.3, 5.7, 5.3, 0.2];
        parts.push(painted(new THREE.CylinderGeometry(r * 0.7, r, h - ch * 0.6, 6).translate(0, (h - ch * 0.6) / 2, 0), TRUNK));
        const crown = lumpy(new THREE.IcosahedronGeometry(1, 1), 0.16, kind.length).scale(w / 2, ch / 2, w / 2).translate(0, h - ch / 2, 0);
        parts.push(painted(crown, kind === 'broadleaf' ? [0.05, 0.11, 0.025] : [0.09, 0.15, 0.03]));
    } else if (kind === 'palm') {
        const h = 9.5;
        parts.push(painted(new THREE.CylinderGeometry(0.16, 0.24, h, 6).translate(0, h / 2, 0), [0.32, 0.30, 0.26]));
        for (let i = 0; i < 9; i++) {   // drooping fronds
            parts.push(painted(new THREE.ConeGeometry(0.45, 3.2, 3).rotateZ(-Math.PI / 2 - 0.35)
                .translate(1.6, -0.5, 0).rotateY((i / 9) * Math.PI * 2).translate(0, h, 0), [0.10, 0.20, 0.04]));
        }
    } else {   // shrub
        parts.push(painted(lumpy(new THREE.IcosahedronGeometry(1, 1), 0.2, 7).scale(1.4, 0.75, 1.4).translate(0, 0.6, 0), [0.07, 0.13, 0.03]));
    }
    return merge(parts.map(g => (g.index ? g.toNonIndexed() : g)));
}

export class Campus {
    constructor(scene, renderer) {
        this.root = new THREE.Group();
        this.root.name = 'campus';
        this.root.position.set(-ANCHOR.x, 0, -ANCHOR.z);   // y: set at load, the slab's top at 0
        this.root.visible = false;
        scene.add(this.root);
        this.meta = null;
        this.error = null;
        this._trees = null;
        this._treeMeshes = [];
        // resolves true when the campus is in the scene, false (this.error set) when it could not load
        this.ready = this._load(renderer).then(() => true, e => {
            this.error = e;
            console.error('The campus did not load:', e);
            return false;
        });
    }

    async _load(renderer) {
        if (!THREE.GLTFLoader) throw new Error('THREE.GLTFLoader is missing (its <script> in index.html did not load)');
        const json = async f => {
            const r = await fetch(f, f.endsWith('scene.json') ? { cache: 'no-store' } : {});
            if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`);
            return r.json();
        };
        const meta = await json(DIR + 'scene.json');
        const v = meta.version;   // re-exports bust the cache of the other files
        this.homeView = homeViewOf(meta.camera);
        const glb = (f, optional) => new Promise((res, rej) => new THREE.GLTFLoader().load(`${DIR}${f}?v=${v}`, res, undefined,
            e => (optional ? res(null) : rej(new Error(`${DIR}${f}: ${e && e.message || e}`)))));
        const [trees, gltf, protos] = await Promise.all([json(`${DIR}trees.json?v=${v}`), glb('campus.glb'), glb('trees.glb', true)]);
        if (!protos) console.warn('campus: trees.glb did not load; drawing the simple low-poly trees');

        const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        const ids = new Set(meta.buildings.map(b => b.id));
        gltf.scene.traverse(o => {
            if (!o.isMesh) return;
            const m = o.material;
            if (m.map) { m.map.encoding = THREE.LinearEncoding; m.map.anisotropy = aniso; m.map.needsUpdate = true; }
            m.metalness = 0;
            m.color.multiplyScalar(ALBEDO);
            if (o.name === 'ground_edge') { o.visible = false; return; }   // the slab's dark side wall: the field meets the slab instead (it read as a tray on a lawn)
            if (o.name.startsWith('ground_')) { o.receiveShadow = true; m.side = THREE.FrontSide; return; }
            if (ids.has(o.name)) { o.castShadow = o.receiveShadow = true; o.userData.building = true; }
        });
        const ground = gltf.scene.getObjectByName('ground_campus');
        if (!ground) throw new Error('campus.glb has no ground_campus mesh');
        ground.geometry.computeBoundingBox();
        const gb = ground.geometry.boundingBox;
        this.root.position.y = -gb.max.y;   // the slab's top at y = 0
        if (Math.abs(gb.min.x - SLAB_BOX.x0) > 1 || Math.abs(gb.max.x - SLAB_BOX.x1) > 1 || Math.abs(gb.min.z - SLAB_BOX.z0) > 1 || Math.abs(gb.max.z - SLAB_BOX.z1) > 1)
            console.warn('campus: the slab is not where ZONE and ANCHOR expect it (re-export?): x', gb.min.x, gb.max.x, 'z', gb.min.z, gb.max.z);
        this.root.add(gltf.scene);
        this._slab = this._slabTriangles(ground);
        const groundPx = this._groundPixels(ground);
        // the slab's shading (ground.js patchCampusGround): where its texture shows water and lawn. Past the slab
        // the terrain's field runs on (ground.js _applyTheme), drawn first and writing no depth
        this.groundMesh = ground;
        this.groundMask = groundPx ? groundMask(groundPx, this._slab) : null;

        this.meta = meta;
        this._trees = trees;
        this._protos = protos;
        const records = this._buildingRecords(gltf.scene, meta);
        this.nav = this._buildNav(groundPx, records);
        // targets: what fills at least FILL_MIN of its hull; the rest (a long covered walkway, the basketball court)
        // is scenery that still blocks the walking grid where it stands, but takes no damage as a whole (its hull
        // would be a vast, mostly empty polygon)
        this.buildings = records.filter(b => b.fill >= FILL_MIN);
        this.scenery = records.filter(b => b.fill < FILL_MIN);
        for (const b of this.scenery) b.mesh.userData.building = false;
        this.hotspots = this._hotspots();
        this.gates = this._gates();
        // ... except a long one (the covered walkway): it becomes a row of sections, each a target (the walking
        // grid keeps the whole walkway's footprint; hotspots and gates are the whole buildings', above)
        const long = this.scenery.filter(b => b.area >= SECTION_AREA);
        this.scenery = this.scenery.filter(b => b.area < SECTION_AREA);
        for (const b of long) this.buildings.push(...this._sections(b));
    }

    // The slab's triangles, game coordinates [[ax, az, bx, bz, cx, cz], ...] (onGround).
    _slabTriangles(mesh) {
        this.root.updateMatrixWorld(true);
        const g = mesh.geometry, p = g.attributes.position, idx = g.index, out = [], v = new THREE.Vector3();
        const n = idx ? idx.count : p.count, at = i => (idx ? idx.getX(i) : i);
        for (let t = 0; t + 2 < n; t += 3) {
            const tri = [];
            for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, at(t + k)).applyMatrix4(mesh.matrixWorld); tri.push(v.x, v.z); }
            out.push(tri);
        }
        return out;
    }

    // Is the game point (x, z) on the campus slab?
    onGround(x, z) {
        if (!this._slab) return true;
        const side = (ax, az, bx, bz) => (bx - ax) * (z - az) - (bz - az) * (x - ax);
        return this._slab.some(([ax, az, bx, bz, cx, cz]) => {
            const s1 = side(ax, az, bx, bz), s2 = side(bx, bz, cx, cz), s3 = side(cx, cz, ax, az);
            return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
        });
    }

    // The slab texture's pixels, read once (the walking grid and the plain's colour): { px, W, H, toUv(x, z), lawn }
    // with toUv mapping a game point to texture (u, v), lawn the per-channel median of the slab's pixels (0..1).
    _groundPixels(ground) {
        const img = ground.material.map && ground.material.map.image;
        if (!img || !img.width) { console.warn('campus: no ground texture to read water and paths from'); return null; }
        // the slab's uv → campus-frame (x, z), from its extreme vertices (the texture is axis-aligned)
        const pos = ground.geometry.attributes.position, uv = ground.geometry.attributes.uv;
        let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, xa = 0, xb = 0, za = 0, zb = 0;
        for (let i = 0; i < pos.count; i++) {
            const u = uv.getX(i), w = uv.getY(i);
            if (u < u0) { u0 = u; xa = pos.getX(i); } if (u > u1) { u1 = u; xb = pos.getX(i); }
            if (w < v0) { v0 = w; za = pos.getZ(i); } if (w > v1) { v1 = w; zb = pos.getZ(i); }
        }
        const W = Math.min(1024, img.width), H = Math.round(img.height * W / img.width);
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const g = cv.getContext('2d');
        g.drawImage(img, 0, 0, W, H);
        const px = g.getImageData(0, 0, W, H).data;
        const ox = this.root.position.x, oz = this.root.position.z;
        const toUv = (x, z) => [u0 + (u1 - u0) * (x - ox - xa) / (xb - xa), v0 + (v1 - v0) * (z - oz - za) / (zb - za)];
        const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
        let n = 0;
        for (let o = 0; o < px.length; o += 4 * 7) {
            if (Math.max(px[o], px[o + 1], px[o + 2]) < 40) continue;   // off the slab
            hist[0][px[o]]++; hist[1][px[o + 1]]++; hist[2][px[o + 2]]++; n++;
        }
        const median = h => { let s = 0; for (let i = 0; i < 256; i++) if ((s += h[i]) >= n / 2) return i / 255; return 0.5; };
        return { px, W, H, toUv, lawn: hist.map(median) };
    }

    // Hotspot 0 is the plaza (the game origin); one more per HOTSPOT_GROUPS group: the walkable cell nearest the
    // mean centre of the group's buildings, among the cells one can walk to from the plaza.
    _hotspots() {
        const nav = this.nav, h0 = nav.pickNear(0, 0, 0, 0, 0) || { x: 0, z: 0 }, out = [h0], c = { x: 0, z: 0 };
        for (const name of HOTSPOT_GROUPS) {
            const bs = this.buildings.filter(b => b.group === name);
            if (!bs.length) { console.warn('campus: no building in group', name, '(no hotspot there)'); continue; }
            const mx = bs.reduce((s, b) => s + b.cx, 0) / bs.length, mz = bs.reduce((s, b) => s + b.cz, 0) / bs.length;
            let best = null, bd = Infinity;
            for (let k = 0; k < nav.data.length; k++) {
                if (nav.data[k] === BLOCKED) continue;
                nav.centre(k, c);
                const d = Math.hypot(c.x - mx, c.z - mz);
                if (d < bd && nav.connected(c.x, c.z, h0.x, h0.z)) { bd = d; best = { x: c.x, z: c.z }; }
            }
            if (best) out.push(best);
        }
        return out;
    }

    // Where reinforcements come in (armyRules.gateFor takes one near the unit's beat): a door of every building
    // (the walkable cell nearest its centre: they come out of the buildings they hold) and the campus's
    // entrances. Only gates one can walk from to the plaza (hotspot 0) are kept.
    _gates() {
        const doors = this.buildings.map(b => this.nav.pickNear(b.cx, b.cz, 0, 0, 0)).filter(Boolean);
        const h0 = this.hotspots[0];
        const gates = [...doors, ...this._entrances()].filter(g => this.nav.connected(g.x, g.z, h0.x, h0.z));
        if (gates.length) return gates;
        console.warn('campus: no gate connected to the plaza; reinforcements come in at the hotspots');
        return this.hotspots.slice();
    }

    // The campus's entrances: paved cells within GATE_EDGE u of the zone's edge, grouped (cells within GATE_JOIN u
    // of a group's first cell join it), each group's cell nearest its mean.
    _entrances() {
        const nav = this.nav, c = { x: 0, z: 0 }, groups = [];
        for (let k = 0; k < nav.data.length; k++) {
            if (nav.data[k] !== ROAD) continue;
            nav.centre(k, c);
            const edge = Math.min(c.x - ZONE.x0, ZONE.x1 - c.x, c.z - ZONE.z0, ZONE.z1 - c.z);
            if (edge > GATE_EDGE) continue;
            const g = groups.find(g => Math.hypot(g.x0 - c.x, g.z0 - c.z) < GATE_JOIN);
            if (g) g.cells.push([c.x, c.z]);
            else groups.push({ x0: c.x, z0: c.z, cells: [[c.x, c.z]] });
        }
        return groups.filter(g => g.cells.length >= 4).map(g => {
            const mx = g.cells.reduce((s, p) => s + p[0], 0) / g.cells.length, mz = g.cells.reduce((s, p) => s + p[1], 0) / g.cells.length;
            let best = g.cells[0];
            for (const p of g.cells) if (Math.hypot(p[0] - mx, p[1] - mz) < Math.hypot(best[0] - mx, best[1] - mz)) best = p;
            return { x: best[0], z: best[1] };
        });
    }

    // One record per building, in scene.json order: { id, label, group, mesh, hull, top, area, cx, cz, tris }, the
    // hull (convex, game coordinates) of the mesh's vertices above the ground, tris its triangles seen from above
    // ([[ax, az, bx, bz, cx, cz], ...], game coordinates; _buildNav rasterizes them into its footprint).
    _buildingRecords(root, meta) {
        const ox = this.root.position.x, oz = this.root.position.z, out = [];
        this.root.updateMatrixWorld(true);
        for (const b of meta.buildings) {
            const mesh = root.getObjectByName(b.id);
            if (!mesh || !mesh.isMesh) { console.warn('campus: building in scene.json but not in campus.glb:', b.id); continue; }
            const rec = this._recordOf(mesh, b);
            if (rec) out.push(rec);
        }
        return out;
    }

    // The record of one building mesh (b: its scene.json entry { id, label, group }), or null if it is flat (the
    // pool: ground, not a target) or has no footprint.
    _recordOf(mesh, b) {
        const ox = this.root.position.x, oz = this.root.position.z;
        const p = mesh.geometry.attributes.position, idx = mesh.geometry.index, pts = [], P = [];
        let top = 0;
        mesh.updateWorldMatrix(true, false);
        const v = new THREE.Vector3(), inv = this.root.matrixWorld.clone().invert();
        for (let i = 0; i < p.count; i++) {
            v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);   // in the campus frame
            P.push(v.x + ox, v.y, v.z + oz);
            if (v.y > 0.3) pts.push([+(v.x + ox).toFixed(2), +(v.z + oz).toFixed(2)]);
            top = Math.max(top, v.y);
        }
        const tris = [], n = idx ? idx.count : p.count, at = i => (idx ? idx.getX(i) : i);
        for (let t = 0; t + 2 < n; t += 3) {
            const a = at(t), b2 = at(t + 1), c2 = at(t + 2);
            if (Math.max(P[a * 3 + 1], P[b2 * 3 + 1], P[c2 * 3 + 1]) > 0.3) tris.push([P[a * 3], P[a * 3 + 2], P[b2 * 3], P[b2 * 3 + 2], P[c2 * 3], P[c2 * 3 + 2]]);
        }
        if (top < MIN_TOP) return null;
        const hull = convexHull(pts);
        if (hull.length < 3) { console.warn('campus: building with no footprint:', b.id); return null; }
        const c = polygonCentroid(hull);
        return { id: b.id, label: b.label, group: b.group, mesh, hull, top, area: polygonArea(hull), cx: c.x, cz: c.z, tris, fill: 1 };
    }

    // A long, thin structure (the covered walkway, owner 2026-12-10: "it is immortal") as a row of targets: its
    // mesh cut along the lines of a SECTION_U grid on the ground (each triangle clipped to the cells it crosses,
    // every attribute interpolated), each cell's piece its own mesh (same material, same transform) and record; a
    // piece whose roof covers less than SECTION_MIN_AREA joins the nearest larger one. The grid is turned to the
    // structure's own square (its longest edges' direction, modulo 90°) and shifted so that its two main runs (the
    // walkway's two legs) lie along the middle of a row and of a column of cells: the cuts go straight across.
    // A bomb brings down the sections it reaches, not the whole walkway.
    _sections(rec) {
        const src = rec.mesh, geo = src.geometry.index ? src.geometry.toNonIndexed() : src.geometry;
        const names = Object.keys(geo.attributes), A = names.map(n => geo.attributes[n]);
        src.updateWorldMatrix(true, false);
        const toCampus = this.root.matrixWorld.clone().invert().multiply(src.matrixWorld);
        const ox = this.root.position.x, oz = this.root.position.z, v = new THREE.Vector3();
        const P = geo.attributes.position, nt = P.count / 3, G = [];
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(toCampus); G.push(v.x + ox, v.z + oz, v.y); }
        // the structure's square: the direction (mod 90°, 1° bins, smoothed over ±2°) its roof edges run, by length
        const bins = new Float64Array(90);
        for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
            const a = 3 * t + k, b = 3 * t + (k + 1) % 3;
            if (G[a * 3 + 2] < 0.3 || G[b * 3 + 2] < 0.3) continue;
            const dx = G[b * 3] - G[a * 3], dz = G[b * 3 + 1] - G[a * 3 + 1], L = Math.hypot(dx, dz);
            const deg = ((Math.atan2(dz, dx) * 180 / Math.PI) % 90 + 90) % 90;
            bins[Math.floor(deg) % 90] += L;
        }
        let peak = 0, best = -1;
        for (let d = 0; d < 90; d++) {
            let w = 0;
            for (let e = -2; e <= 2; e++) w += bins[(d + e + 90) % 90];
            if (w > best) { best = w; peak = d + 0.5; }
        }
        const ca = Math.cos(peak * Math.PI / 180), sa = Math.sin(peak * Math.PI / 180);
        const U = SECTION_U;
        // where the runs lie: the most-roofed line across each axis (2 u bins of the rotated coordinates)
        const hu = new Map(), hw = new Map();
        for (let i = 0; i < P.count; i++) {
            if (G[i * 3 + 2] < 0.3) continue;
            const u = G[i * 3] * ca + G[i * 3 + 1] * sa, w = -G[i * 3] * sa + G[i * 3 + 1] * ca;
            const ku = Math.round(u / 2), kw = Math.round(w / 2);
            hu.set(ku, (hu.get(ku) || 0) + 1); hw.set(kw, (hw.get(kw) || 0) + 1);
        }
        const mode = h => { let k0 = 0, n0 = -1; for (const [k, n] of h) if (n > n0) { n0 = n; k0 = k; } return k0 * 2; };
        const u0 = mode(hu) - U / 2, w0 = mode(hw) - U / 2;   // grid lines at u0 + iU, w0 + jU
        // a vertex: [u, w, gy, ...every attribute's components] (u, w: the turned, shifted ground coordinates)
        const vert = i => {
            const x = G[i * 3], z = G[i * 3 + 1];
            const out = [x * ca + z * sa - u0, -x * sa + z * ca - w0, G[i * 3 + 2]];
            for (const a of A) for (let j = 0; j < a.itemSize; j++) out.push(a.array[i * a.itemSize + j]);
            return out;
        };
        const lerp = (p, q, t) => p.map((x, k) => x + (q[k] - x) * t);
        // the part of a polygon where coordinate c (0: x, 1: z) is >= lo (sign 1) or <= hi (sign -1)
        const clip = (poly, c, at, sign) => {
            const out = [];
            for (let k = 0; k < poly.length; k++) {
                const p = poly[k], q = poly[(k + 1) % poly.length];
                const dp = sign * (p[c] - at), dq = sign * (q[c] - at);
                if (dp >= 0) out.push(p);
                if ((dp >= 0) !== (dq >= 0)) out.push(lerp(p, q, dp / (dp - dq)));
            }
            return out;
        };
        const cells = new Map();
        for (let t = 0; t < P.count; t += 3) {
            const tri = [vert(t), vert(t + 1), vert(t + 2)];
            const xs = tri.map(p => p[0]), zs = tri.map(p => p[1]);
            const i0 = Math.floor(Math.min(...xs) / U), i1 = Math.floor(Math.max(...xs) / U);
            const j0 = Math.floor(Math.min(...zs) / U), j1 = Math.floor(Math.max(...zs) / U);
            for (let i = i0; i <= i1; i++) {
                let px = tri;
                if (i0 !== i1) px = clip(clip(tri, 0, i * U, 1), 0, (i + 1) * U, -1);
                if (px.length < 3) continue;
                for (let j = j0; j <= j1; j++) {
                    let pz = px;
                    if (j0 !== j1) pz = clip(clip(px, 1, j * U, 1), 1, (j + 1) * U, -1);
                    if (pz.length < 3) continue;
                    const key = i + ',' + j;
                    if (!cells.has(key)) cells.set(key, { polys: [], roof: 0, x: (i + 0.5) * U, z: (j + 0.5) * U });
                    const c = cells.get(key);
                    c.polys.push(pz);
                    if (Math.max(...pz.map(p => p[2])) > 0.3) {   // its area seen from above (roofs, decks)
                        let ar = 0;
                        for (let k = 1; k + 1 < pz.length; k++) ar += Math.abs((pz[k][0] - pz[0][0]) * (pz[k + 1][1] - pz[0][1]) - (pz[k + 1][0] - pz[0][0]) * (pz[k][1] - pz[0][1])) / 2;
                        c.roof += ar;
                    }
                }
            }
        }
        const parts = [...cells.values()], big = parts.filter(c => c.roof >= SECTION_MIN_AREA);
        if (!big.length) return [rec];
        for (const c of parts) {
            if (c.roof >= SECTION_MIN_AREA) continue;
            let best = big[0];
            for (const d of big) if (Math.hypot(d.x - c.x, d.z - c.z) < Math.hypot(best.x - c.x, best.z - c.z)) best = d;
            best.polys.push(...c.polys);
        }
        // numbered from one end of the walkway (along its longer side)
        const spanX = Math.max(...big.map(c => c.x)) - Math.min(...big.map(c => c.x));
        const spanZ = Math.max(...big.map(c => c.z)) - Math.min(...big.map(c => c.z));
        big.sort((p, q) => spanX >= spanZ ? p.x - q.x || p.z - q.z : p.z - q.z || p.x - q.x);
        const out = [];
        big.forEach((c, k) => {
            const tris = [];
            for (const p of c.polys) for (let q = 1; q + 1 < p.length; q++) tris.push(p[0], p[q], p[q + 1]);
            const g = new THREE.BufferGeometry();
            let o = 3;
            A.forEach((a, n) => {
                const m = a.itemSize, arr = new Float32Array(tris.length * m);
                tris.forEach((p, w) => { for (let j = 0; j < m; j++) arr[w * m + j] = p[o + j]; });
                o += m;
                g.setAttribute(names[n], new THREE.BufferAttribute(arr, m));
            });
            const m = new THREE.Mesh(g, src.material);
            m.name = `${rec.id}_${k + 1}`;
            m.position.copy(src.position); m.quaternion.copy(src.quaternion); m.scale.copy(src.scale);
            m.castShadow = src.castShadow; m.receiveShadow = src.receiveShadow;
            m.userData.building = true;
            src.parent.add(m);
            const r = this._recordOf(m, { id: m.name, label: `${rec.label}, section ${k + 1}`, group: rec.group });
            if (r) out.push(r); else { src.parent.remove(m); g.dispose(); }
        });
        if (!out.length) return [rec];
        src.parent.remove(src);
        if (geo !== src.geometry) geo.dispose();
        src.geometry.dispose();
        return out;
    }

    // The walking grid over ZONE: off the slab blocked, buildings (plus NAV_MARGIN) blocked, water blocked,
    // paved ground and footpaths ROAD (cars prefer them). Read from the slab's texture (groundPx): black is off
    // the slab, pale blue is water, pale grey is paved, beige is a footpath, the rest is lawn.
    // Is (x, z) on one of the campus's lakes? (the nav grid's cells, NAV_CELL u)
    isWater(x, z) {
        if (!this.water || !this.nav) return false;
        const k = this.nav.index(x, z);
        return k >= 0 && this.water[k] === 1;
    }

    _buildNav(groundPx, records) {
        const nav = new NavGrid(ZONE, NAV_CELL);
        if (groundPx) {
            const { px, W, H, toUv } = groundPx, c = { x: 0, z: 0 };
            for (let k = 0; k < nav.data.length; k++) {
                nav.centre(k, c);
                if (!this.onGround(c.x, c.z)) { nav.data[k] = OFF_SLAB; continue; }
                const [u, w] = toUv(c.x, c.z);
                if (u < 0 || u > 1 || w < 0 || w > 1) { nav.data[k] = OFF_SLAB; continue; }
                const i = Math.min(W - 1, Math.floor(u * W)), j = Math.min(H - 1, Math.floor(w * H)), o = (j * W + i) * 4;
                const r = px[o], gg = px[o + 1], b = px[o + 2], lo = Math.min(r, gg, b), hi = Math.max(r, gg, b);
                if (b > 200 && b > r + 25 && b > gg + 5) nav.data[k] = BLOCKED;                    // water
                else if (lo > 175 && hi - lo < 30) nav.data[k] = ROAD;                              // paved
                else if (r > 160 && r > gg && gg > b && r - b > 30) nav.data[k] = ROAD;             // footpath (beige)
                else nav.data[k] = OPEN;
            }
            // every cell the texture paints as water, small pools included (a nuke's heat boils them: ground.js)
            this.wetAny = new Uint8Array(nav.data.length);
            for (let k = 0; k < nav.data.length; k++) if (nav.data[k] === BLOCKED) this.wetAny[k] = 1;
            // The texture also has many small pale-blue streaks (shade the export coloured as water): only
            // connected bodies of at least WATER_MIN cells are water, the rest is open ground.
            const seen = new Uint8Array(nav.data.length), stack = [], comp = [];
            for (let k0 = 0; k0 < nav.data.length; k0++) {
                if (nav.data[k0] !== BLOCKED || seen[k0]) continue;
                comp.length = 0; stack.push(k0); seen[k0] = 1;
                while (stack.length) {
                    const k = stack.pop(); comp.push(k);
                    const i = k % nav.nx, j = (k - i) / nav.nx;
                    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                        const ii = i + di, jj = j + dj;
                        if (ii < 0 || jj < 0 || ii >= nav.nx || jj >= nav.nz) continue;
                        const q = jj * nav.nx + ii;
                        if (!seen[q] && nav.data[q] === BLOCKED) { seen[q] = 1; stack.push(q); }
                    }
                }
                if (comp.length < WATER_MIN) for (const k of comp) nav.data[k] = OPEN;
            }
            // the lakes, kept apart from the buildings' footprints (a bomb that lands in one splashes: splash.js)
            this.water = new Uint8Array(nav.data.length);
            for (let k = 0; k < nav.data.length; k++) if (nav.data[k] === BLOCKED) this.water[k] = 1;
            for (let k = 0; k < nav.data.length; k++) if (nav.data[k] === OFF_SLAB) nav.data[k] = BLOCKED;
        } else console.warn('campus: no ground texture to read water and roads from; every cell is open ground');
        this._blockFootprints(nav, records);
        return nav;
    }

    // Each building's footprint on the walking grid: the cells whose centre lies under one of its triangles
    // seen from above (roofs, decks), grown by one cell (NAV_MARGIN), blocked. Sets b.fill, the footprint's
    // share of the hull's area.
    _blockFootprints(nav, records) {
        const c = { x: 0, z: 0 }, cell = nav.cell, grow = Math.max(1, Math.round(NAV_MARGIN / cell));
        const inTri = (x, z, t) => {
            const s1 = (t[2] - t[0]) * (z - t[1]) - (t[3] - t[1]) * (x - t[0]);
            const s2 = (t[4] - t[2]) * (z - t[3]) - (t[5] - t[3]) * (x - t[2]);
            const s3 = (t[0] - t[4]) * (z - t[5]) - (t[1] - t[5]) * (x - t[4]);
            return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
        };
        for (const b of records) {
            const under = new Set();
            for (const t of b.tris) {
                const i0 = Math.max(0, Math.floor((Math.min(t[0], t[2], t[4]) - nav.x0) / cell)), i1 = Math.min(nav.nx - 1, Math.floor((Math.max(t[0], t[2], t[4]) - nav.x0) / cell));
                const j0 = Math.max(0, Math.floor((Math.min(t[1], t[3], t[5]) - nav.z0) / cell)), j1 = Math.min(nav.nz - 1, Math.floor((Math.max(t[1], t[3], t[5]) - nav.z0) / cell));
                for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
                    const k = j * nav.nx + i;
                    if (under.has(k)) continue;
                    nav.centre(k, c);
                    if (inTri(c.x, c.z, t)) under.add(k);
                }
            }
            b.fill = b.area > 0 ? Math.min(1, under.size * cell * cell / b.area) : 0;
            for (const k of under) {
                const i = k % nav.nx, j = (k - i) / nav.nx;
                for (let dj = -grow; dj <= grow; dj++) for (let di = -grow; di <= grow; di++) {
                    const ii = i + di, jj = j + dj;
                    if (ii >= 0 && jj >= 0 && ii < nav.nx && jj < nav.nz) nav.data[jj * nav.nx + ii] = BLOCKED;
                }
            }
        }
        nav._comp = null;
    }

    // The standing building under a ray (THREE.Raycaster), or null.
    pickBuilding(raycaster) {
        const meshes = [];
        for (const b of this.buildings) if (b.mesh.visible && !b.mesh.userData.ruin) meshes.push(b.mesh);   // not a ruin (its cut-away walls still raycast)
        const hit = raycaster.intersectObjects(meshes, false)[0];
        return hit ? { building: this.buildings.find(b => b.mesh === hit.object), point: hit.point } : null;
    }

    // The tree prototypes of trees.glb (nodes tree_<kind>_<i>, foliage shading baked into linear vertex colours,
    // converted to display values here): { kind: [geometry, ...] }; {} without trees.glb.
    _protoTable() {
        const t = {};
        if (!this._protos) return t;
        this._protos.scene.updateMatrixWorld(true);
        this._protos.scene.traverse(o => {
            const m = /^tree_([a-z]+)_(\d+)$/.exec(o.name);
            if (!m) return;
            let mesh = o.isMesh ? o : null;
            o.traverse(c => { if (!mesh && c.isMesh) mesh = c; });
            if (!mesh) return;
            const geo = mesh.geometry.clone(), col = geo.attributes.color;
            if (col) {   // to a float display-valued rgb attribute (COLOR_0 may be rgba and normalized integers)
                const scale = col.normalized ? (col.array instanceof Uint8Array ? 255 : col.array instanceof Uint16Array ? 65535 : 1) : 1;
                const out = new Float32Array(col.count * 3);
                for (let i = 0; i < col.count; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = toDisplay(col.array[i * col.itemSize + c] / scale);
                foliage(out, geo);
                geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
            }
            (t[m[1]] ??= [])[+m[2]] = geo;
        });
        return t;
    }

    // Plant the trees, leaving out every one within `avoid` ([{ x, z, r }] in game coordinates: the army's
    // posts), so no unit stands inside a palm. Each group picks one of its kind's prototypes per tree with the
    // campus viewer's seeded draws (main.js addTrees), so the campus grows the same trees as there. A tree
    // standing above the ground on a building (the tower's roof palms, the courtyard decks) goes into that
    // building's roofTrees, which buildings.js hides while the building is down. Returns { planted, cleared }.
    plantTrees(avoid = []) {
        if (!this._trees || this._treeMeshes.length) return { planted: 0, cleared: 0 };
        const protos = this._protoTable();
        const real = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color(TREE_ALBEDO, TREE_ALBEDO, TREE_ALBEDO) });
        patchFoliage(real);
        const simple = new THREE.MeshLambertMaterial({ vertexColors: true, color: new THREE.Color(TREE_ALBEDO, TREE_ALBEDO, TREE_ALBEDO) });
        const fallback = {}, m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
        const up = new THREE.Vector3(0, 1, 0), tint = new THREE.Color();
        for (const b of this.buildings) b.roofTrees = [];
        const onRoof = (gx, gz) => this.buildings.find(b => polygonDistance(b.hull, gx, gz) === 0) || null;
        let planted = 0, cleared = 0;
        for (const g of this._trees.groups) {
            const dim = g.xyz ? 3 : 2, pts = g.xyz || g.xy, n = pts.length / dim;
            if (!n) continue;
            const geos = (protos[g.kind] || []).filter(Boolean);
            const variants = geos.length ? geos : [(fallback[g.kind] ??= treeGeometry(g.kind))];
            const rnd = mulberry32(1000 + g.seed * 7 + n);
            const pick = Array.from({ length: n }, () => Math.floor(rnd() * variants.length));
            variants.forEach((geo, vi) => {
                const r2 = mulberry32(5000 + g.seed * 13 + vi * 101 + n);
                const sets = new Map();   // building (or null: the ground) → [[x, y, z, k, yaw, r, gg, b]]
                for (let i = 0; i < n; i++) {
                    if (pick[i] !== vi) continue;
                    const x = pts[dim * i], y = dim === 3 ? pts[dim * i + 2] : 0, z = -pts[dim * i + 1];
                    const k = g.scale[0] + (g.scale[1] - g.scale[0]) * r2(), yaw = r2() * Math.PI * 2;
                    const v = 0.88 + 0.24 * r2(), tr = v * (0.97 + 0.06 * r2()), tb = v * (0.92 + 0.08 * r2());
                    const gx = x - ANCHOR.x, gz = z - ANCHOR.z;
                    const home = y > MIN_TOP ? onRoof(gx, gz) : null;
                    if (!home && avoid.some(a => Math.hypot(gx - a.x, gz - a.z) < a.r + 2)) { cleared++; continue; }
                    if (!sets.has(home)) sets.set(home, []);
                    sets.get(home).push([x, y, z, k, yaw, tr, v, tb]);
                }
                for (const [home, list] of sets) {
                    const mesh = new THREE.InstancedMesh(geo, geos.length ? real : simple, list.length);
                    list.forEach(([x, y, z, k, yaw, tr, tg, tb], i) => {
                        mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromAxisAngle(up, yaw), s.set(k, k, k)));
                        mesh.setColorAt(i, tint.setRGB(tr, tg, tb));
                    });
                    mesh.castShadow = g.kind !== 'shrub';
                    mesh.receiveShadow = true;
                    mesh.name = `trees_${g.name}_${vi}` + (home ? '_' + home.id : '');
                    this.root.add(mesh);
                    this._treeMeshes.push(mesh);
                    if (home) home.roofTrees.push(mesh);
                    planted += list.length;
                }
            });
        }
        return { planted, cleared };
    }

    setVisible(on) { this.root.visible = !!on; }
}
