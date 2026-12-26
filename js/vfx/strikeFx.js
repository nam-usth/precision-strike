// strikeFx.js — the strike-VFX hub (SPEC.md 2.3; docs/sc2/integration.md; events per ABILITY_SPEC I-9).
// ============================================================================
// Owner: INTEGRATION. game.js imports this module dynamically inside
// try/catch; if it fails, game.fx stays null and the old effects
// (js/core/vfx.js) draw the explosion (crash fallback only).
//
// The hub loads the layers, the atlas and the sprite engine, builds the `ctx`
// every layer receives, stamps and fans out the events, runs the frame (sprite
// batches, the light pool, exposure punches) and switches the old effect off
// piece by piece as layers take the pieces over (`replaces`).
//
// Robustness for parallel work: every module is imported in its own
// try/catch, every call into a layer goes through _call() (the first throw
// switches that layer off for the session), and the atlas, the sprite engine
// and timeline.js fall back to the frozen copies in ./stubs/ when the real
// module fails to import or throws while constructing. Every failure goes to
// console.error, so the harness reports it and exits 1.
//
// Math.random isolation: three.js draws Math.random for every object's uuid,
// so building the layers' meshes would shift whatever else draws from the
// page's random stream every time a builder adds one. Everything the hub runs
// (init, every layer call, the sprite engine) runs with Math.random swapped
// for the hub's own seeded generator, so layers stay deterministic.
//
// Events (I-9): spawn { aircraft, t0 }, release { aircraft, bomb, t0, impact:
// { x, z, t0 } } (the exact planned impact: the fall is scripted, so nothing
// is predicted here), impact { x, z, t0, squad }. The hub adds id and seed.
// ============================================================================
import * as C from './common.js';

// name -> module, loaded and called in this order
const LAYERS = [['core', './impactCore.js'], ['column', './billows.js'], ['ground', './groundFx.js'],
                ['aircraft', './aircraftFx.js'], ['camera', './cameraFx.js']];
export const LAYER_NAMES = LAYERS.map(l => l[0]);
// Layers whose sprites a full batch never drops (ABILITY_SPEC 7.4: drops come only from the oldest strikes).
// The aircraft layer draws the fighters and the falling bombs, which belong to the newest strikes, but it puts
// after the column, so with six abilities in flight the VOLUME batch was full before a falling bomb's sprites
// went in. Each frame such a layer's update() runs first with its puts held and counted per batch; the other
// layers then run with every batch's capacity lowered by that count, and the held puts go in at the layer's own
// place in LAYERS. The put order, and so every pixel, stays as it was; a full batch now drops the column's last
// puts (billows puts the newest strike first, so those are the oldest strikes') instead of the bomb.
const PRIORITY = ['aircraft'];
// A held put keeps a copy of the layer's sprite spec. The fields are those of sprites.js's spec() (what put()
// reads), copied by name: with six abilities in flight (about 480 held puts) a loop of keyed copies added up to
// 0.24 ms per frame, the named copy about 0.02 ms. If spec() ever has other fields, _initHold falls back to the
// keyed copy.
const SPEC_FIELDS = ['x', 'y', 'z', 'w', 'h', 'rot', 'mode', 'ax', 'ay', 'az', 'cell', 'frames', 'frame', 'r', 'g', 'b',
                     'a', 'cover', 'ramp', 'temp', 'heatK', 'soft', 'boil', 'sortBias', 'pull', 'erode'];
function copySpec(d, s) {
    d.x = s.x; d.y = s.y; d.z = s.z; d.w = s.w; d.h = s.h; d.rot = s.rot; d.mode = s.mode;
    d.ax = s.ax; d.ay = s.ay; d.az = s.az; d.cell = s.cell; d.frames = s.frames; d.frame = s.frame;
    d.r = s.r; d.g = s.g; d.b = s.b; d.a = s.a; d.cover = s.cover; d.ramp = s.ramp; d.temp = s.temp;
    d.heatK = s.heatK; d.soft = s.soft; d.boil = s.boil; d.sortBias = s.sortBias; d.pull = s.pull; d.erode = s.erode;
}
// Pseudo-layer: every legacy visual piece at once. Default on; `--fxonly column` (no 'old' in the
// list) or `__fxOff = ['old']` hides the whole old effect, so a layer can be seen alone.
export const OLD = 'old';
const PIECES = Object.values(C.PIECE);
// The legacy napalm calls stay guarded (js/core/vfx.js keeps them for the fallback; nothing calls them now).
const NAPALM_METHODS = ['napalmTail', 'napalmIgnite', 'napalmBurn', 'napalmSmoulder', 'burnLight'];
const TICK_HZ = 60;
const H = 1 / TICK_HZ;
const _v2 = new THREE.Vector2();

const toList = x => (Array.isArray(x) ? x.map(String) : typeof x === 'string' && x ? x.split(',').map(s => s.trim()).filter(Boolean) : null);
const included = (name, only, off) => (!only || only.includes(name)) && !(off && off.includes(name));

// window.__fx = { only, off, legacy } (the harness sets it before any page script), or the URL:
// ?fx=core,column&fxoff=ground. Read once at init(): excluded layers are not even imported.
function initFlags() {
    const f = (typeof window !== 'undefined' && window.__fx) || {};
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
    return { only: toList(f.only) || toList(q.get('fx')), off: toList(f.off) || toList(q.get('fxoff')) };
}

export class StrikeFX {
    constructor(game) {   // no GPU work here
        this.game = game;
        this.layers = [];            // { name, L, on, dead, ms }
        this.firstImpactT0 = null;   // t0 of the first impact since load (harness meta)
        this.modules = { timeline: null, textures: null, sprites: null };   // which file each came from
        this.errors = [];            // messages logged with console.error
        this.counts = { impact: 0, release: 0, spawn: 0 };
        this.TL = null; this.atlas = null; this.sprites = null; this.ctx = null;
        this._mods = {};
        this._pool = [];             // { l: PointLight, f: flash | null, cur }
        this._punches = [];
        this._guards = [];
        this._oldInit = true;        // 'old' allowed by the init flags
        this._oldRun = true;         // 'old' allowed by window.__fxOnly / __fxOff
        this._oldManual = true;      // enable('old', on)
        this._sig = null;            // last __fxOnly/__fxOff applied
        this._lastT = null;
        this._ms = 0;
        this._spritesBroken = false;
        this._pin = null;            // keeps the sprite program alive across quality switches (_pinSpriteProgram)
        this._holding = null;        // the PRIORITY layer whose puts are being held (its rec.hold)
        this._holdPut = (b, s) => this._hold(b, s);
        this._specKeys = null;       // the sprite spec's fields (what put() reads), copied into a held put
        this._copy = null;           // copySpec, or a keyed copy of _specKeys if spec() has other fields
        this._capBatches = null;     // the engine's batches whose capacity the hub lowers while puts are held
        this._caps = null;           // their own capacities
        this._baseExposure = 1;
        this._frame = { t: 0, dt: 0, camera: null, quality: 'HIGH', lod: 1, hdr: true, viewH: 1, pxK: 1 };
        this._rng = C.mulberry32(0x5eed5c2);   // stands in for Math.random while hub code runs
    }

    // ------------------------------------------------------------------ init
    async init() {
        const r = Math.random;
        Math.random = this._rng;
        try { await this._init(); } finally { Math.random = r; }
    }

    async _init() {
        const g = this.game, stage = g.stage, renderer = stage.renderer;
        if (!renderer.capabilities.isWebGL2) throw new Error('StrikeFX needs WebGL2');
        const flags = initFlags();
        this._initOnly = flags.only; this._initOff = flags.off;
        this._oldInit = included(OLD, flags.only, flags.off);

        // 1. timeline.js (falls back to the frozen seed)
        this.TL = await this._load('timeline', './timeline.js', './stubs/timeline0.js', m => m);

        // 2. layer modules (each in its own try/catch; excluded layers are not imported)
        for (const [name, path] of LAYERS) {
            if (!included(name, flags.only, flags.off)) continue;
            try { this._mods[name] = await import(path); }
            catch (e) { this._error(`StrikeFX: layer ${name} (${path}) did not load`, e); }
        }

        // 3. ramps: the timeline's defaults, overridden row by row by the owner layers' RAMPS
        const ramps = this._ramps();

        // 4. atlas and 5. sprite engine (each falls back to its stub)
        this.atlas = await this._load('textures', './textures.js', './stubs/textures0.js', m => m.buildAtlas(renderer, { ramps }));
        const quality = stage.quality, hdr = !!stage.post.hdr;
        this.sprites = await this._load('sprites', './sprites.js', './stubs/sprites0.js',
            m => new m.SpriteEngine({ THREE, scene: g.scene, renderer, atlas: this.atlas, quality, hdr }));

        // 6. ctx, then the layers
        const self = this, shake = stage.addShake.bind(stage);
        this.ctx = {
            THREE, game: g, stage, scene: g.scene, renderer, camera: stage.camera,
            sprites: this.sprites, atlas: this.atlas, C, TL: this.TL,
            quality, lod: quality === 'LOW' ? 0.5 : 1, hdr,
            simTime: () => g._simTime,
            lights: { flash: o => self._flash(o), stop: tag => self._stopLights(tag) },
            punch: o => self._punch(o),
            shake: amount => shake(amount),   // the original stage.addShake, whoever owns the piece
        };
        for (const [name] of LAYERS) {
            const m = this._mods[name];
            if (!m) continue;
            try {
                if (typeof m.createLayer !== 'function') throw new Error('no createLayer export');
                const L = await this._sceneSafe(() => m.createLayer(this.ctx));
                if (!L || typeof L !== 'object') throw new Error('createLayer returned ' + L);
                const hold = PRIORITY.includes(name) ? { n: 0, batch: [], specs: [], need: C.BATCH_CAP.map(() => 0), out: false, dropped: 0 } : null;
                this.layers.push({ name, L, on: true, dead: false, ms: 0, hold });
            } catch (e) { this._error(`StrikeFX: layer ${name} createLayer threw; skipped`, e); }
        }
        this._initHold();

        // 7. the light pool and the legacy guards
        this._baseExposure = stage.post.exposure ?? 1;
        this._takeLights();
        this._installGuards();
        this._applyIsolation(true);
    }

    // import(path) and make(module); on any failure log it, remove what it added to the scene, use the stub.
    async _load(kind, path, stubPath, make) {
        try {
            const m = await import(path);
            const r = await this._sceneSafe(() => make(m));
            this.modules[kind] = path;
            return r;
        } catch (e) {
            this._error(`StrikeFX: ${path} failed; using the stub ${stubPath}`, e);
        }
        const m = await import(stubPath);   // a stub failure is fatal: init() throws, game.fx stays null
        const r = await this._sceneSafe(() => make(m));
        this.modules[kind] = stubPath;
        return r;
    }

    async _sceneSafe(fn) {
        const scene = this.game.scene, before = new Set(scene.children);
        try { return await fn(); }
        catch (e) { for (const o of [...scene.children]) if (!before.has(o)) scene.remove(o); throw e; }
    }

    _ramps() {
        const rows = (this.TL.RAMPS || []).map(r => r && r.slice());
        for (const [name] of LAYERS) {
            const R = this._mods[name]?.RAMPS;
            if (!R) continue;
            for (const k of Object.keys(R)) {
                const row = Number(k);
                if (C.RAMP_OWNER[row] !== name) { console.warn(`StrikeFX: layer ${name} may not override ramp row ${k}; ignored`); continue; }
                if (Array.isArray(R[k]) && R[k].length) rows[row] = R[k];
            }
        }
        return rows;
    }

    _error(msg, e) {
        console.error(msg, e);
        this.errors.push(msg + (e ? ': ' + (e.message || e) : ''));
    }

    // ------------------------------------------------------------------ calling layers
    _call(rec, fn, ...args) {
        if (!rec.on || rec.dead) return;
        const f = rec.L[fn];
        if (typeof f !== 'function') return;
        const r = Math.random;
        Math.random = this._rng;
        try { f.apply(rec.L, args); }
        catch (e) { this._kill(rec, `StrikeFX: layer ${rec.name}.${fn} threw; layer off for the session`, e); }
        finally { Math.random = r; }
    }

    _kill(rec, msg, e) {
        rec.dead = true;
        this._error(msg, e);
        try { rec.L.disable?.(); } catch (e2) { console.error(`StrikeFX: ${rec.name}.disable threw`, e2); }
    }

    // ------------------------------------------------------------------ events
    // info: { x, y, z, t0, squad } (y: the height it bursts at, a roof's; default 0). Layers read x, y, z, t0 and seed (the column is world-vertical: no direction).
    impact(info) {
        const id = this.counts.impact++;
        const ev = { id, seed: C.hashInt(id + 1), t0: info.t0, x: info.x, y: info.y || 0, z: info.z, squad: info.squad ?? null };
        if (this.firstImpactT0 === null) this.firstImpactT0 = ev.t0;
        for (const rec of this.layers) this._call(rec, 'impact', ev);
        return ev;
    }

    // info: { aircraft, bomb, t0, impact: { x, z, t0 } }: t0 = S + R_k/60, impact.t0 = S + I_k/60 (exact, I-9).
    release(info) {
        const id = this.counts.release++, a = info.aircraft, im = info.impact;
        const ev = {
            id, seed: C.hashInt(id + 1 + 0x10000000), t0: info.t0,
            aircraft: a, bomb: info.bomb, squad: a?.squad ?? null,
            impact: im ? { x: im.x, z: im.z, t0: im.t0 } : null,
        };
        for (const rec of this.layers) this._call(rec, 'release', ev);
        return ev;
    }

    // info: { aircraft, t0 }
    spawn(info) {
        const id = this.counts.spawn++, a = info.aircraft;
        const ev = { id, seed: C.hashInt(id + 1 + 0x20000000), t0: info.t0, aircraft: a, squad: a?.squad ?? null };
        for (const rec of this.layers) this._call(rec, 'spawn', ev);
        return ev;
    }

    step(simTime) {
        for (const rec of this.layers) this._call(rec, 'step', simTime);
    }

    // ------------------------------------------------------------------ frame
    // After stage.updateCamera(), before stage.render().
    update(renderTime) {
        const t0 = performance.now();   // (timing for stats only)
        const t = renderTime, stage = this.game.stage, cam = stage.camera, ctx = this.ctx;
        this._applyIsolation(false);
        const hdr = !!stage.post.hdr;
        if (hdr !== ctx.hdr) { ctx.hdr = hdr; this._sprites('setHdr', hdr); }
        cam.updateMatrixWorld();
        cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
        const viewH = stage.renderer.getDrawingBufferSize(_v2).y || 1;
        const fr = this._frame;
        fr.dt = this._lastT === null ? 0 : Math.max(0, t - this._lastT);
        fr.t = t; fr.camera = cam; fr.quality = ctx.quality; fr.lod = ctx.lod; fr.hdr = hdr;
        fr.viewH = viewH; fr.pxK = viewH / (2 * Math.tan(cam.fov * Math.PI / 360));
        this._sprites('begin', t);
        // the PRIORITY layers first, their puts held; then every layer in LAYERS order, the held puts in their place
        for (const rec of this.layers) if (rec.hold) this._update(rec, t, fr);
        this._reserve();
        try {
            for (const rec of this.layers) {
                if (rec.hold) this._putHeld(rec);
                else this._update(rec, t, fr);
            }
        } finally { this._capsBack(); }
        this._updateLights(t);
        this._updatePunch(t);
        this._legacyVisibility();
        this._sprites('end', cam);
        this._lastT = t;
        this._ms = performance.now() - t0;
    }

    // One layer's update(); a PRIORITY layer's puts are held (_hold) while it runs. The layer must call
    // ctx.sprites.put() (aircraftFx does), not a copy of the function taken earlier.
    _update(rec, t, fr) {
        const h = rec.hold;
        if (h) { h.n = 0; h.need.fill(0); h.out = false; }
        if (!rec.on || rec.dead) { rec.ms = 0; return; }
        const a = performance.now();
        if (h) {
            const sp = this.sprites, prev = sp.put;   // the engine's put, or a harness probe's wrapper around it
            this._holding = h; sp.put = this._holdPut;
            try { this._call(rec, 'update', t, fr); } finally { sp.put = prev; this._holding = null; }
        } else this._call(rec, 'update', t, fr);
        rec.ms = performance.now() - a;
    }

    // sprites.put() while a PRIORITY layer updates. It refuses what the engine's put refuses (nothing to draw, no
    // such batch) and otherwise keeps a copy of the spec for _putHeld. It returns true for a held put; the put
    // itself can still fail only if this one layer puts more than a whole batch holds.
    _hold(b, s) {
        const h = this._holding;
        if (!h || !(s.a >= 0.003) || !(b >= 0 && b < h.need.length)) return false;
        const i = h.n++;
        // A pool that grows to the busiest frame's count and is then reused (no garbage). Each entry comes from
        // spec(), so it has the layers' spec shape and the copy only overwrites fields: a plain {} given 26
        // fields by keyed stores turns into a dictionary-mode object (V8), and put() then reads every spec slowly
        // and allocates (perf's 3000-sprite bench: 0.23 ms and 20 KB of heap per frame, against 0.1 ms and 12 B).
        let d = h.specs[i];
        if (d === undefined) d = h.specs[i] = this.sprites.spec();
        this._copy(d, s);
        h.batch[i] = b; h.need[b]++;
        return true;
    }

    // Each batch takes from the other layers only its capacity minus the puts still held for it.
    _reserve() {
        const B = this._capBatches;
        if (!B) return;
        for (let b = 0; b < B.length; b++) {
            let need = 0;
            for (const rec of this.layers) if (rec.hold && !rec.hold.out) need += rec.hold.need[b];
            B[b].cap = Math.max(0, this._caps[b] - need);
        }
    }

    // A PRIORITY layer's place in LAYERS: its share of the capacity comes back and its held puts go in, in order.
    _putHeld(rec) {
        const h = rec.hold;
        h.out = true;
        this._reserve();
        if (!h.n) return;
        const a = performance.now(), sp = this.sprites;
        try { for (let i = 0; i < h.n; i++) if (!sp.put(h.batch[i], h.specs[i])) h.dropped++; }   // (only a full batch refuses one)
        catch (e) { if (!rec.dead) this._kill(rec, `StrikeFX: sprites.put threw for layer ${rec.name}; layer off for the session`, e); }
        rec.ms += performance.now() - a;
    }

    _capsBack() {
        const B = this._capBatches;
        if (B) for (let b = 0; b < B.length; b++) B[b].cap = this._caps[b];
    }

    // After the sprite engine and the layers exist. Holding needs the spec's fields and each batch's capacity
    // (sprites.js: put() refuses a sprite once batch.n reaches batch.cap); an engine without them gets the layers'
    // puts directly, as before.
    _initHold() {
        const sp = this.sprites, bs = sp && sp.batches;
        let keys = null;
        try { keys = Object.keys(sp.spec()); } catch (e) { keys = null; }
        if (keys && keys.length && Array.isArray(bs) && bs.length === C.BATCH_CAP.length && bs.every(B => B && Number.isInteger(B.cap))) {
            this._specKeys = keys; this._capBatches = bs; this._caps = bs.map(B => B.cap);
            const same = keys.length === SPEC_FIELDS.length && SPEC_FIELDS.every(k => keys.includes(k));
            this._copy = same ? copySpec : (d, s) => { for (let k = 0; k < keys.length; k++) d[keys[k]] = s[keys[k]]; };
        } else {
            for (const rec of this.layers) rec.hold = null;
        }
    }

    // The sprite engine's frame calls; the first throw is logged and the engine is skipped from then on.
    _sprites(fn, arg) {
        if (this._spritesBroken) return;
        const r = Math.random;
        Math.random = this._rng;
        try { this.sprites[fn](arg); }
        catch (e) { this._spritesBroken = true; this._error(`StrikeFX: sprites.${fn} threw; sprites off for the session`, e); }
        finally { Math.random = r; }
    }

    // ------------------------------------------------------------------ warm-up
    // First line of game._warmUpShaders(): one sprite in each batch, then each layer's warmUp(), so the
    // following renderer.compile() + render compile every program and upload every texture.
    warmUp(renderer, scene, camera) {
        this._sprites('begin', 0);
        if (!this._spritesBroken) {
            const r = Math.random;
            Math.random = this._rng;
            try {
                const s = this.sprites.spec();
                Object.assign(s, { x: 0, y: 10, z: 0, w: 1, a: 0.01, cell: C.CELL.GLOW, cover: 0 });
                for (let b = 0; b < C.BATCH_CAP.length; b++) this.sprites.put(b, s);
            } catch (e) { this._spritesBroken = true; this._error('StrikeFX: sprites.put threw during warm-up', e); }
            finally { Math.random = r; }
        }
        for (const rec of this.layers) this._call(rec, 'warmUp');
        this._pinSpriteProgram(scene, true);
        camera.updateMatrixWorld();
        this._sprites('end', camera);
    }

    // Right after the warm-up render: every layer forgets, every batch empties.
    endWarmUp() {
        for (const rec of this.layers) this._call(rec, 'clear');
        this._sprites('clear');
        this._pinSpriteProgram(null, false);
    }

    // The sprite program must survive the quality switch (ABILITY_SPEC 10.5 P4). stage.setQuality disposes every
    // material in the scene (scene.releasePrograms), the sprite material too, and three.js frees a program with its
    // last material, so each switch built the sprite program again. A clone of the material (same shaders: same
    // program) on a hidden mesh joins the scene for the init warm-up's compile() only, then stays outside it and
    // keeps the program alive. Made once, at init; never disposed.
    _pinSpriteProgram(scene, add) {
        if (add) {
            if (this._pin || this._spritesBroken || !this.sprites || !this.sprites.material) return;
            const m = new THREE.Mesh(new THREE.BufferGeometry(), this.sprites.material.clone());
            m.name = 'fx-sprites-pin';
            m.visible = false; m.frustumCulled = false;   // never drawn; renderer.compile() visits hidden objects too
            this._pin = m;
            scene.add(m);
        } else if (this._pin && this._pin.parent) {
            this._pin.parent.remove(this._pin);
        }
    }

    // ------------------------------------------------------------------ settings
    setQuality(q) {
        this.ctx.quality = q; this.ctx.lod = q === 'LOW' ? 0.5 : 1;
        this._sprites('setQuality', q);
        for (const rec of this.layers) this._call(rec, 'setQuality', q);
    }

    // Run-time A/B from the console. Off calls the layer's disable() once and gives its legacy pieces back.
    // enable('old', false) hides every legacy visual piece.
    enable(name, on) {
        on = !!on;
        if (name === OLD) { this._oldManual = on; return; }
        const rec = this.layers.find(r => r.name === name);
        if (!rec || rec.on === on) return;
        rec.on = on;
        if (!on && !rec.dead) {
            try { rec.L.disable?.(); } catch (e) { this._kill(rec, `StrikeFX: layer ${name}.disable threw`, e); }
        }
    }

    // window.__fxOnly / window.__fxOff (arrays or comma strings), checked every frame, applied when they change.
    _applyIsolation(force) {
        const w = typeof window !== 'undefined' ? window : {};
        const only = toList(w.__fxOnly), off = toList(w.__fxOff);
        const sig = JSON.stringify([only, off]);
        if (!force && sig === this._sig) return;
        this._sig = sig;
        for (const rec of this.layers) this.enable(rec.name, included(rec.name, only, off));
        this._oldRun = included(OLD, only, off);
    }

    get oldOn() { return this._oldInit && this._oldRun && this._oldManual; }

    // True while a live, enabled layer lists `piece` in its replaces, or while the old effect is switched off.
    owns(piece) {
        if (!this.oldOn) return true;
        for (const rec of this.layers) {
            if (rec.on && !rec.dead && Array.isArray(rec.L.replaces) && rec.L.replaces.includes(piece)) return true;
        }
        return false;
    }

    get loaded() { return this.layers.map(r => r.name); }

    stats() {
        const layers = {};
        for (const rec of this.layers) {
            let extra = {};
            if (rec.on && !rec.dead && typeof rec.L.stats === 'function') {
                try { extra = rec.L.stats() || {}; } catch (e) { extra = { statsError: String(e) }; }
            }
            layers[rec.name] = { ms: rec.ms, on: rec.on, dead: rec.dead,
                                 replaces: Array.isArray(rec.L.replaces) ? rec.L.replaces.slice() : [], ...extra };
            if (rec.hold) {   // last frame's held puts per batch; held puts a full batch refused since load
                layers[rec.name].held = rec.hold.need.slice();
                layers[rec.name].heldDropped = rec.hold.dropped;
            }
        }
        let sprites = null;
        try { sprites = this.sprites?.stats?.() ?? null; } catch (e) { sprites = { error: String(e) }; }
        return {
            ms: this._ms, layers, sprites,
            lights: this._pool.filter(r => r.f).length,
            loaded: this.loaded, dead: this.layers.filter(r => r.dead).map(r => r.name),
            modules: { ...this.modules }, old: this.oldOn, owned: PIECES.filter(p => this.owns(p)),
            counts: { ...this.counts }, errors: this.errors.slice(),
        };
    }

    // ------------------------------------------------------------------ light pool
    // game.vfx's 4 PointLights move into the pool; the light count never changes. The legacy
    // _flashLight / stopBurnLights become shims onto the pool, keyed on render time.
    _takeLights() {
        const vfx = this.game.vfx, hub = this;
        const lights = [...(vfx._lights || []), ...(vfx._activeLights || []).map(a => a.l)];
        if (vfx._lights) vfx._lights.length = 0;
        if (vfx._activeLights) vfx._activeLights.length = 0;
        for (const l of lights) { l.intensity = 0; l.position.y = -1000; this._pool.push({ l, f: null, cur: 0 }); }
        // Legacy lights aged by frame dt from the frame of the call, i.e. one tick ahead of render time.
        vfx._flashLight = function (pos, color, peak, dist, life, flicker = false) {
            hub._flash({ x: pos.x, y: pos.y + 4, z: pos.z, color, peak, dist, t0: hub.game.vfx.now - H,
                         track: [[0, 1], [life * 1000, 0]], pow: flicker ? 1 : 2, flicker: flicker ? 1 : 0,
                         tag: flicker ? 'burn' : 'legacy' });
        };
        vfx.stopBurnLights = function () { hub._stopLights('burn'); };
    }

    // o: { x, y, z, color, peak, dist, t0, track, flicker = 0, tag = '' } -> handle { stop() }.
    // Intensity at render time t: peak * key(track, (t - t0) * 1000) [* flicker]. Free after the last key.
    _flash(o) {
        if (!this._pool.length) return { stop() {} };
        let rec = this._pool.find(r => !r.f);
        if (!rec) rec = this._pool.reduce((m, r) => (r.cur < m.cur ? r : m), this._pool[0]);
        const track = o.track && o.track.length ? o.track : [[0, 1], [1000, 0]];
        const f = { t0: o.t0 ?? this.game._simTime, track, end: track[track.length - 1][0], peak: o.peak ?? 1,
                    flicker: o.flicker || 0, pow: o.pow || 1, tag: o.tag || '' };
        f.stop = () => { if (rec.f === f) this._freeLight(rec); };
        rec.f = f; rec.cur = 0;
        const l = rec.l;
        l.color.setHex(o.color ?? 0xffffff);
        l.position.set(o.x ?? 0, o.y ?? 0, o.z ?? 0);
        l.distance = o.dist ?? 0;
        l.intensity = 0;
        return f;
    }

    _freeLight(rec) { rec.f = null; rec.cur = 0; rec.l.intensity = 0; rec.l.position.y = -1000; }

    _stopLights(tag) { for (const r of this._pool) if (r.f && r.f.tag === tag) this._freeLight(r); }

    _updateLights(t) {
        const fi = Math.floor(t * 60);
        for (let i = 0; i < this._pool.length; i++) {
            const r = this._pool[i], f = r.f;
            if (!f) continue;
            const ms = (t - f.t0) * 1000;
            if (ms > f.end) { this._freeLight(r); continue; }
            let k = Math.max(0, C.key(f.track, ms));
            if (f.pow !== 1) k = Math.pow(k, f.pow);
            if (f.flicker) k *= 1 - f.flicker * (0.25 - 0.2 * Math.sin(Math.max(0, ms) / 1000 * 20) - 0.1 * C.hash(fi, i + 1));
            r.cur = f.peak * k;
            r.l.intensity = r.cur;
        }
    }

    // ------------------------------------------------------------------ exposure punch
    // o: { t0, exposure: [[ms, k], ...] } multiplies stage.post.exposure while it runs (SC2 needs none).
    _punch(o) {
        if (o && o.exposure && o.exposure.length) this._punches.push({ t0: o.t0 ?? this.game._simTime, track: o.exposure });
    }

    _updatePunch(t) {
        const post = this.game.stage.post;
        if (!this._punches.length) { if (post.exposure !== this._baseExposure && this._punched) post.exposure = this._baseExposure; this._punched = false; return; }
        let k = 1;
        for (let i = this._punches.length - 1; i >= 0; i--) {
            const p = this._punches[i], ms = (t - p.t0) * 1000;
            if (ms > p.track[p.track.length - 1][0]) { this._punches.splice(i, 1); continue; }
            k *= C.key(p.track, ms);
        }
        post.exposure = this._baseExposure * k;
        this._punched = true;
    }

    // ------------------------------------------------------------------ legacy switch-off
    _installGuards() {
        const g = this.game, vfx = g.vfx, hub = this;
        const guard = (obj, name, piece) => {
            const orig = obj && obj[name];
            if (typeof orig !== 'function') return;
            obj[name] = function (...a) { if (!hub.owns(piece)) return orig.apply(this, a); };
            this._guards.push({ obj, name, orig, piece });
        };
        guard(vfx, 'explosion', C.PIECE.EXPLOSION);
        guard(vfx, 'strikeDebris', C.PIECE.DEBRIS);
        guard(g.hud, 'flash', C.PIECE.FLASH);
        guard(g.stage, 'addShake', C.PIECE.SHAKE);
        guard(vfx, 'releaseFlash', C.PIECE.RELEASE);
        guard(vfx, 'engineExhaust', C.PIECE.EXHAUST);
        guard(vfx, 'flameTrail', C.PIECE.BOMB_TRAIL);
        for (const n of NAPALM_METHODS) guard(vfx, n, C.PIECE.NAPALM);
    }

    // Every frame: hide the legacy meshes whose every feeding piece is owned.
    _legacyVisibility() {
        const g = this.game, vfx = g.vfx, own = p => this.owns(p);
        const ex = own(C.PIECE.EXPLOSION), deb = own(C.PIECE.DEBRIS), exh = own(C.PIECE.EXHAUST), bt = own(C.PIECE.BOMB_TRAIL);
        const rf = own(C.PIECE.RELEASE), nap = own(C.PIECE.NAPALM), dec = own(C.PIECE.DECAL);
        if (vfx.fire) vfx.fire.points.visible = !(ex && exh && bt && rf && nap);
        if (vfx.smoke) vfx.smoke.points.visible = !(ex && deb && bt && nap);
        if (vfx.flames) vfx.flames.points.visible = !nap;
        if (vfx.streaks) vfx.streaks.glow.visible = vfx.streaks.core.visible = !exh;
        if (vfx._rings) for (const m of vfx._rings) if (ex) m.visible = false;
        if (vfx._activeRings && ex) for (const a of vfx._activeRings) a.m.visible = false;
        if (g.decals && g.decals.items) for (const d of g.decals.items) if (d.mesh) d.mesh.material.visible = !dec;
    }
}
