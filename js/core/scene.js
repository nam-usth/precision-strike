// scene.js — renderer, lights, terrain and the orbit camera. The scene is
// display-referred (as Defense of the Dominion): colours go to the screen as
// authored, and post.js rolls off only what emitters push past 1.
import { SKY } from './sky-light.js';   // (patches the shader chunks: before any material compiles)
import { Post, HDR_SUPPORTED } from './post.js';
import * as Ground from './ground.js';
import { PARTICLE_SUN } from './vfx.js';   // a namespace import: a missing export cannot break the link

export const GROUND_SIZE = 1000;

// Today's grass look. A terrain theme (Terrain.setTheme) returns any of these fields; missing ones keep these.
const GRASS_THEME = { sky: 0x8fb8d8, fogNear: 900, fogFar: 2600, ambient: [0x99aabb, 0.7], sun: [0xfff4cc, 1.8],
                      fill: [0x4488cc, 0.5], sunDir: null };
const SUN_POS = [420, 720, 270], SUN_DIST = 900;
const SHADOW_MAP = 4096;          // texels a side (HIGH only: LOW has no shadows)
const SHADOW_NORMAL_BIAS = 0.25;  // u, once fitShadow has made the texels small (0.6 for the ±800 field)

const CAMERA_RATE = 9;   // 1/s: how fast the view eases to where the input put it
const DEG = Math.PI / 180;
// Camera views (angles in degrees, like fov). sc2: SC2's default game camera (SPEC 0.3), the default
// (interim owner decision, SPEC 5.1). overview: the old view, on key C.
export const VIEWS = {
    sc2: { phi: 56, theta: 0, radius: 340, fov: 27, target: { x: 0, z: 0 } },
    overview: { phi: 45, theta: 0, radius: Math.hypot(400, 400), fov: 60, target: { x: 0, z: 0 } },
};
const ZONE_VIEW = { phi: 38, theta: -60, fov: 40 };   // the overview of a zone (setZone): its pitch, yaw, fov
const PAN_LIMIT = 500;    // u: the look-at point stays within ±500 u of the map centre (until setZone)
const PAN_RATE = 0.9;     // keyboard pan speed, in view radii per second
const PAN_KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
                   KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class Stage {
    constructor(container) {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(GRASS_THEME.sky);
        this.scene.fog = new THREE.Fog(GRASS_THEME.sky, GRASS_THEME.fogNear, GRASS_THEME.fogFar);   // the ground fades into the sky

        this.camera = new THREE.PerspectiveCamera(VIEWS.sc2.fov, window.innerWidth / window.innerHeight, 2, 5000);

        this.renderer = new THREE.WebGLRenderer({ antialias: !HDR_SUPPORTED, powerPreference: 'high-performance' });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.info.autoReset = false;   // the post passes render too: count the whole frame
        container.appendChild(this.renderer.domElement);

        this.quality = 'HIGH';
        this.post = new Post(this.renderer, this.quality);
        this.post.ensure();

        this._addLights();
        this.terrain = new Ground.Terrain(this.scene, this.renderer, GROUND_SIZE);
        this.themeName = 'grass';   // what the ground shows; setTheme() changes it only if the terrain has that theme
        if (Ground.DEFAULT_THEME) this.setTheme(Ground.DEFAULT_THEME);
        this._initCamera();
        window.addEventListener('resize', () => this.resize());
    }

    get canvas() { return this.renderer.domElement; }

    _addLights() {
        // neutral ambient, a low warm sun (long shadows: the shapes stand out), a cool fill
        this.ambient = new THREE.AmbientLight(GRASS_THEME.ambient[0], GRASS_THEME.ambient[1]);
        this.scene.add(this.ambient);

        this.sun = new THREE.DirectionalLight(GRASS_THEME.sun[0], GRASS_THEME.sun[1]);
        this.sun.position.set(...SUN_POS);
        this.sun.castShadow = true;
        this.sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
        this.scene.add(this.sun.target);   // (fitShadow moves it to the campus's middle)
        this._shadowBox = null;
        const s = this.sun.shadow.camera;
        s.left = s.bottom = -800;
        s.right = s.top = 800;
        s.near = 50; s.far = 1800;
        this.sun.shadow.bias = -0.0005;
        this.sun.shadow.normalBias = 0.6;
        this.scene.add(this.sun);

        this.fill = new THREE.DirectionalLight(GRASS_THEME.fill[0], GRASS_THEME.fill[1]);
        this.fill.position.set(-8, 10, -6);
        this.scene.add(this.fill);
    }

    // Ground theme (key G). Terrain.setTheme(name) returns the theme's
    // { sky, fogNear, fogFar, ambient: [hex, i], sun: [hex, i], fill: [hex, i], sunDir: [x, y, z] }
    // or nothing (no such theme, or a terrain without themes): then nothing changes and this returns null.
    // Only colours, intensities and positions change: no light is added and nothing recompiles.
    setTheme(name) {
        let th = null;
        try { th = this.terrain.setTheme?.(name) || null; }
        catch (e) { console.error(`Terrain.setTheme('${name}') threw`, e); th = null; }
        if (!th) return null;
        this.themeName = name;
        const t = { ...GRASS_THEME, ...th };
        this.scene.background.setHex(t.sky);
        this.scene.fog.color.setHex(t.sky);
        this.scene.fog.near = t.fogNear; this.scene.fog.far = t.fogFar;
        this.ambient.color.setHex(t.ambient[0]); this.ambient.intensity = t.ambient[1];
        this.sun.color.setHex(t.sun[0]); this.sun.intensity = t.sun[1];
        this.fill.color.setHex(t.fill[0]); this.fill.intensity = t.fill[1];
        if (t.sunDir) this.sun.position.set(...t.sunDir).normalize().multiplyScalar(SUN_DIST);
        else this.sun.position.set(...SUN_POS);
        this.sun.position.add(this.sun.target.position);
        PARTICLE_SUN.copy(this.sun.position).sub(this.sun.target.position).normalize();
        if (this._shadowBox) this.fitShadow(this._shadowBox);
        return th;
    }

    // HIGH / LOW, as Defense of the Dominion: LOW drops shadows, MSAA, the grass and
    // the cloud shadows and draws the field from its broad layers.
    setQuality(q) {
        const hi = q === 'HIGH', r = this.renderer;
        this.quality = q;
        this.terrain.setQuality(hi);
        this.post.setQuality(q);
        r.shadowMap.enabled = hi;
        r.setPixelRatio(hi ? Math.min(window.devicePixelRatio, 1.5) : 1);
        r.setSize(window.innerWidth, window.innerHeight);
        this.post.ensure(true);
        this.releasePrograms();   // (shadows change the programs)
    }

    // Shadows on/off change every lit material's program. three.js r128 keeps a material's earlier programs
    // until the material is disposed, so with needsUpdate each lit material held its HIGH and its LOW program
    // after a switch (LOW: 42 programs, HIGH: 25). Disposing a material frees its programs and nothing else
    // (its textures and uniforms stay); it is rebuilt on its next use. game.setQuality calls this again once
    // its warm-up's throwaway aircraft, bomb and reticle are in the scene (their shared materials live outside
    // it), then compiles everything before play goes on.
    releasePrograms(root = this.scene) {
        const seen = new Set();
        root.traverse(o => {
            const m = o.material;
            if (!m) return;
            for (const x of Array.isArray(m) ? m : [m]) if (!seen.has(x)) { seen.add(x); x.dispose(); }
        });
    }

    // ---------------------------------------------------------------- camera
    // Orbit around a look-at point on the ground: right-drag rotates, wheel zooms,
    // middle-drag and WASD / arrow keys pan, C toggles the default view and the
    // overview. Left click is reserved for calling strikes.
    _initCamera() {
        const v = VIEWS.sc2;
        this._default = { ...v, target: { ...v.target } };   // what goView('default') returns to (setView asDefault replaces it)
        // the current view eases toward these targets (input only moves the targets)
        this._radius = this._radiusT = v.radius;
        this._theta = this._thetaT = v.theta * DEG;
        this._phi = this._phiT = v.phi * DEG;
        this._fovT = v.fov; this._setFov(v.fov);
        this._tx = this._txT = v.target.x;
        this._tz = this._tzT = v.target.z;
        this._trauma = 0;   // shake energy 0..1
        this._keys = new Set();
        this._zone = { x0: -PAN_LIMIT, x1: PAN_LIMIT, z0: -PAN_LIMIT, z1: PAN_LIMIT };
        this._overview = VIEWS.overview;
        // Added to the eye and the look-at point every frame (cameraFx's thump may write it; zero by default).
        this.cameraOffset = new THREE.Vector3();

        const dom = this.canvas;
        let drag = null, pan = null;
        dom.addEventListener('contextmenu', e => e.preventDefault());
        dom.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });   // no autoscroll
        dom.addEventListener('pointerdown', e => {
            if (e.button === 2) { drag = { x: e.clientX, y: e.clientY }; dom.setPointerCapture(e.pointerId); }
            else if (e.button === 1) { pan = { x: e.clientX, y: e.clientY }; dom.setPointerCapture(e.pointerId); e.preventDefault(); }
        });
        dom.addEventListener('pointermove', e => {
            // a button let go while another is still down gives no pointerup, only this
            if (!(e.buttons & 2)) drag = null;
            if (!(e.buttons & 4)) pan = null;
            if (drag) {
                this._thetaT -= (e.clientX - drag.x) * 0.005;
                this._phiT = clamp(this._phiT - (e.clientY - drag.y) * 0.005, 0.15, Math.PI / 2 - 0.05);
                drag.x = e.clientX; drag.y = e.clientY;
            }
            if (pan) {
                // grab the ground: world units per pixel at the look-at point; screen-vertical is foreshortened
                const k = 2 * this._radius * Math.tan(this._fov * DEG / 2) / Math.max(1, dom.clientHeight);
                this._panBy(-(e.clientX - pan.x) * k, (e.clientY - pan.y) * k / Math.max(0.2, Math.sin(this._phi)));
                pan.x = e.clientX; pan.y = e.clientY;
            }
        });
        dom.addEventListener('pointerup', e => { if (e.button === 2) drag = null; if (e.button === 1) pan = null; });
        dom.addEventListener('pointercancel', () => { drag = pan = null; });
        dom.addEventListener('wheel', e => {
            e.preventDefault();
            this._radiusT = clamp(this._radiusT * (1 + Math.sign(e.deltaY) * 0.1), 120, 1500);
        }, { passive: false });

        this.updateCamera(0);
    }

    // Move the look-at target by `right` u to screen-right and `up` u to screen-up (on the ground).
    _panBy(right, up) {
        const c = Math.cos(this._thetaT), s = Math.sin(this._thetaT);
        const Z = this._zone;
        this._txT = clamp(this._txT + right * c - up * s, Z.x0, Z.x1);
        this._tzT = clamp(this._tzT - right * s - up * c, Z.z0, Z.z1);
    }

    // WASD / arrow keys: code is a KeyboardEvent.code; true if it is a pan key. panKey(null, false) releases all.
    panKey(code, down) {
        if (code === null) { this._keys.clear(); return false; }
        if (!PAN_KEYS[code]) return false;
        if (down) this._keys.add(code); else this._keys.delete(code);
        return true;
    }

    // Set the view. Angles in DEGREES (phi: pitch below the horizon, theta: yaw, 0 = camera on +z looking
    // at −z), radius in u, fov in degrees (vertical), target {x, z}. Eased unless snap; fov is applied at
    // once (SPEC 2.10) unless easeFov (goView uses it, so key C glides). asDefault: goView('default') (key C)
    // returns here. Missing fields keep their current value.
    setView({ phi, theta, radius, fov, target, snap = false, asDefault = false, easeFov = false } = {}) {
        if (phi != null) this._phiT = clamp(phi * DEG, 0.15, Math.PI / 2 - 0.05);
        if (theta != null) this._thetaT = theta * DEG;
        if (radius != null) this._radiusT = clamp(radius, 120, 1500);
        if (fov != null) { this._fovT = clamp(fov, 5, 120); if (!easeFov) this._setFov(this._fovT); }
        if (target) {
            this._txT = clamp(target.x ?? this._txT, this._zone.x0, this._zone.x1);
            this._tzT = clamp(target.z ?? this._tzT, this._zone.z0, this._zone.z1);
        }
        if (snap) {
            this._phi = this._phiT; this._theta = this._thetaT; this._radius = this._radiusT;
            this._setFov(this._fovT); this._tx = this._txT; this._tz = this._tzT;
        }
        if (asDefault) this._default = this.view;
        if (snap) this.updateCamera(0);
    }

    _setFov(f) { this._fov = f; this.camera.fov = f; this.camera.updateProjectionMatrix(); }

    // The view being eased to, in setView's units.
    get view() {
        return { phi: this._phiT / DEG, theta: this._thetaT / DEG, radius: this._radiusT, fov: this._fovT,
                 target: { x: this._txT, z: this._tzT } };
    }

    // Key C and the settings menu: glide to the campus view ('overview') or the close-up ('default'). The close-up
    // opens where the campus view was looking, if it was moved (a click on the minimap, a pan); else on the plaza.
    goView(name) {
        const o = this._overview, d = this._default;
        if (name === 'overview') { this.setView({ ...o, easeFov: true }); return 'overview'; }
        const at = { x: this._txT, z: this._tzT }, zoomedOut = this._radiusT > 0.6 * o.radius;
        const moved = zoomedOut && Math.hypot(at.x - o.target.x, at.z - o.target.z) > 1;
        this.setView({ ...d, target: moved ? at : d.target, easeFov: true });
        return 'default';
    }

    // The playable zone { x0, x1, z0, z1 }: the look-at point stays inside it, and the overview (key C) frames
    // all of it from the south, at the default view's yaw.
    setZone(zone) {
        this._zone = { ...zone };
        this.terrain.setBorder?.(zone);
        // the fog well past the zone: the overview looks at it from ~1.5 km and must stay crisp
        const span = Math.hypot(zone.x1 - zone.x0, zone.z1 - zone.z0);
        this.scene.fog.near = Math.max(this.scene.fog.near, 2.5 * span); this.scene.fog.far = Math.max(this.scene.fog.far, 5 * span);
        this._addSky();
        // the overview (the game opens on it, owner's request 2026-12-08): the whole campus from high up at an angle,
        // from the south-west (the dormitories on the left, the villas in front, the academic row at the back), as
        // close as keeps every corner of the zone (and 30 u above it) on screen
        const o = { ...ZONE_VIEW, target: { x: (zone.x0 + zone.x1) / 2, z: (zone.z0 + zone.z1) / 2 } };
        const cam = new THREE.PerspectiveCamera(o.fov, this.camera.aspect || 16 / 9, 2, 5000), p = new THREE.Vector3();
        const fits = r => {
            const ph = o.phi * DEG, th = o.theta * DEG;
            cam.position.set(o.target.x + r * Math.cos(ph) * Math.sin(th), r * Math.sin(ph), o.target.z + r * Math.cos(ph) * Math.cos(th));
            cam.lookAt(o.target.x, 0, o.target.z); cam.updateMatrixWorld();
            for (const x of [zone.x0, zone.x1]) for (const z of [zone.z0, zone.z1]) for (const y of [0, 30]) {
                p.set(x, y, z).project(cam);
                if (Math.abs(p.x) > 0.92 || Math.abs(p.y) > 0.86) return false;
            }
            return true;
        };
        let r = 200;
        while (r < 1500 && !fits(r)) r += 20;
        this._overview = { ...o, radius: r };
        this.setView({ target: { x: this._txT, z: this._tzT }, snap: true });
    }

    // Replace the overview (key C's other view, and the one the game opens on) by view v, in setView's units:
    // the campus viewer's home view (campus.homeView).
    // The sun's shadow over just this box (game coordinates { x0, x1, z0, z1, top }: the campus) rather than the
    // whole ±800 field: the shadow map's texels go to the campus (2048² over 1600 u was 0.8 u a texel, the walls'
    // shadows soft and pale; this, with SHADOW_MAP 4096, about 0.2 u). The light keeps its direction.
    fitShadow(box) {
        this._shadowBox = { ...box };
        const sun = this.sun, dir = sun.position.clone().sub(sun.target.position).normalize();
        const c = new THREE.Vector3((box.x0 + box.x1) / 2, 0, (box.z0 + box.z1) / 2);
        sun.target.position.copy(c);
        sun.position.copy(c).addScaledVector(dir, SUN_DIST);
        sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
        const view = new THREE.Matrix4().lookAt(sun.position, c, new THREE.Vector3(0, 1, 0)).setPosition(sun.position).invert();
        const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = lo.clone().negate(), p = new THREE.Vector3();
        for (const x of [box.x0, box.x1]) for (const z of [box.z0, box.z1]) for (const y of [0, box.top]) {
            p.set(x, y, z).applyMatrix4(view); lo.min(p); hi.max(p);
        }
        const s = sun.shadow.camera, pad = 4;
        s.left = lo.x - pad; s.right = hi.x + pad; s.bottom = lo.y - pad; s.top = hi.y + pad;
        s.near = Math.max(1, -hi.z - 50); s.far = -lo.z + 50;
        s.updateProjectionMatrix();
        sun.shadow.normalBias = SHADOW_NORMAL_BIAS;
        PARTICLE_SUN.copy(dir);   // (the smoke is lit from here)
        sun.shadow.needsUpdate = true;
    }

    // The sky over the campus: haze at the horizon to blue overhead, drifting clouds and two ranges of hills in the
    // haze (the campus lies at the foot of real ones); before, one flat pale colour behind everything. One mesh round
    // the camera, drawn first, behind everything. The hills stand on the field's horizon from any height.
    _addSky() {
        if (this.sky) return;
        const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
            uniforms: { cloudTex: SKY.cloudTex, windTime: SKY.windTime, haze: { value: this.scene.fog.color } },
            vertexShader: `varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); }`,
            fragmentShader: `#if __VERSION__ >= 300
  #define NOISE_LOD( t, u, l ) textureLod( t, u, l )
#else
  #define NOISE_LOD( t, u, l ) texture2D( t, u, l )
#endif
varying vec3 vDir;
uniform sampler2D cloudTex; uniform float windTime; uniform vec3 haze;
// a skyline: whole turns of the noise round the horizon, so it closes; at a set mip (atan jumps behind the camera)
float ridge( float turn, float f, float row ) {
  return NOISE_LOD( cloudTex, vec2( turn * f, row ), 1.0 ).r * 0.7 + NOISE_LOD( cloudTex, vec2( turn * f * 3.0, row + 0.37 ), 1.0 ).r * 0.3;
}
void main() {
  vec3 d = normalize( vDir );
  vec3 c = mix( haze, vec3( 0.42, 0.60, 0.80 ), smoothstep( 0.0, 0.55, d.y ) );
  vec2 p = d.xz / max( d.y + 0.08, 0.05 ), w = vec2( 1.0, 0.4 ) * windTime / 2048.0;   // (windTime wraps at 2048: whole tiles)
  float n = 0.6 * texture2D( cloudTex, p * 0.045 + w * 5.0 ).g + 0.4 * texture2D( cloudTex, p * 0.13 + w * 10.0 ).r;
  c = mix( c, vec3( 0.97, 0.975, 0.98 ), 0.75 * smoothstep( 0.46, 0.68, n ) * smoothstep( 0.03, 0.18, d.y ) );
  float turn = atan( d.z, d.x ) / 6.2831853, foot = -cameraPosition.y / 4000.0;
  float far = foot + 0.012 + 0.062 * ridge( turn, 2.0, 0.13 ), near = foot + 0.002 + 0.036 * ridge( turn, 4.0, 0.61 );
  c = mix( c, mix( haze, vec3( 0.50, 0.60, 0.68 ), 0.5 ), smoothstep( 0.0012, -0.0012, d.y - far ) * smoothstep( foot + 0.004, foot + 0.045, d.y ) );
  c = mix( c, mix( haze, vec3( 0.33, 0.45, 0.42 ), 0.55 ), smoothstep( 0.0012, -0.0012, d.y - near ) * smoothstep( foot + 0.004, foot + 0.030, d.y ) );
  gl_FragColor = vec4( c, 1.0 );
}` });
        this.sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), m);
        this.sky.frustumCulled = false; this.sky.renderOrder = -100;
        this.scene.add(this.sky);
    }

    setOverview(v) { this._overview = { ...v, target: { ...v.target } }; }

    // Open on the overview (the game calls it once the campus is in). Returns 'overview'.
    showOverview() { this.setView({ ...this._overview, snap: true }); return 'overview'; }

    // Explosions add trauma; the offset scales with trauma² and decays.
    addShake(amount) { this._trauma = Math.min(1, this._trauma + amount); }

    updateCamera(dtSec) {
        if (this._keys.size && dtSec > 0) {
            let ix = 0, iy = 0;
            for (const c of this._keys) { ix += PAN_KEYS[c][0]; iy += PAN_KEYS[c][1]; }
            const L = Math.hypot(ix, iy);
            if (L > 0) { const s = PAN_RATE * this._radiusT * dtSec / L; this._panBy(ix * s, iy * s); }
        }
        const ease = 1 - Math.exp(-dtSec * CAMERA_RATE);
        this._radius += (this._radiusT - this._radius) * ease;
        this._theta += (this._thetaT - this._theta) * ease;
        this._phi += (this._phiT - this._phi) * ease;
        this._fov += (this._fovT - this._fov) * ease;
        this._tx += (this._txT - this._tx) * ease;
        this._tz += (this._tzT - this._tz) * ease;
        if (Math.abs(this.camera.fov - this._fov) > 1e-6) { this.camera.fov = this._fov; this.camera.updateProjectionMatrix(); }
        const r = this._radius, phi = this._phi, theta = this._theta, o = this.cameraOffset;
        let x = this._tx + r * Math.cos(phi) * Math.sin(theta);
        let y = r * Math.sin(phi);
        let z = this._tz + r * Math.cos(phi) * Math.cos(theta);
        let lx = this._tx, lz = this._tz;
        if (this._trauma > 0) {
            this._trauma = Math.max(0, this._trauma - dtSec * 1.5);
            const s = this._trauma * this._trauma * 11, R = Math.random;
            x += (R() * 2 - 1) * s; y += (R() * 2 - 1) * s * 0.6; z += (R() * 2 - 1) * s;
            lx += (R() * 2 - 1) * s * 0.5; lz += (R() * 2 - 1) * s * 0.5;
        }
        this.camera.position.set(x + o.x, y + o.y, z + o.z);
        this.camera.lookAt(lx + o.x, o.y, lz + o.z);
    }

    resize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.post.ensure();
    }

    render() {
        this.renderer.info.reset();
        this.post.render(this.scene, this.camera);
    }
}
