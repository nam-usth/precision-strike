// game.js — game state, input and the fixed-timestep loop of the Precision Strike ability.
// ============================================================================
// One left-click casts one strike (js/entities/ability.js, SINGLE_STRIKE): one reticle, one fighter, one bomb landing
// dead on the reticle 1.5 s after the click, and an enemy army (js/entities/army.js)
// that takes the damage. The flight and the fall are scripted closed forms (js/entities/strikePlan.js,
// ABILITY_SPEC 3): nothing is simulated or solved, so nothing can miss.
//
// Simulation runs in fixed 1/60 s ticks; rendering runs at the display rate. Each tick, in order (I-11):
// abilities (may spawn fighters) → aircraft (may release bombs) → bombs (a bomb that landed in the previous
// tick is dropped; one that lands now is detonated and kept for one more frame) → bombs released this tick
// join → reticles → army (after this tick's impacts) → ground decals → simTime += 1/60 → the strike-VFX hub.
//
// Strike VFX: js/vfx/strikeFx.js (game.fx) is loaded dynamically at init(); if it fails (or with
// ?fxlegacy=1 / window.__fx.legacy), game.fx stays null and the old effects of js/core/vfx.js draw the
// explosion (crash fallback only). The hub's guards decide, piece by piece, whether those old calls draw.
//
// Determinism (I-12): nothing here draws Math.random or reads a clock for the simulation; three.js objects
// built at init (they draw Math.random for their uuids) are built inside withRandom on private seeded streams.
// ============================================================================
import { Stage, GROUND_SIZE } from './scene.js';
import { loadAssets } from './assets.js';
import { VFXManager } from './vfx.js';
import { SoundFX } from './audio.js';
import { Hud } from './hud.js';
import * as strikePlan from '../entities/strikePlan.js';
import { StrikeAbility } from '../entities/ability.js';
import { Aircraft } from '../entities/aircraft.js';
import { Bomb } from '../entities/bomb.js';
import { GroundDecals, ReticlePool } from '../entities/effects.js';
import { Army } from '../entities/army.js';
import { TYPES, topOf, DAMAGE, R_FULL, R_ZERO } from '../entities/armyRules.js';
import { hashInt, mulberry32 } from '../vfx/common.js';
import { ZONE } from './campus.js';
import { Buildings } from '../entities/buildings.js';
import { TECHNIQUES, TECHNIQUE_INFO, ANGLE_DEFAULT } from '../entities/dropProfiles.js';
import { PathViz } from '../entities/pathViz.js';
import { Plumes } from '../entities/plume.js';
import { Splashes } from '../entities/splash.js';
import { Nuke } from '../entities/nuke.js';
import { makeHangar, takeFighter, pickFighter, readyCount, nextReady, FIGHTERS, COOLDOWN_TICKS, CALLSIGNS } from '../entities/hangar.js';
import { KILL_R as NUKE_KILL_R, DAMAGE_R as NUKE_DAMAGE_R, WARN_TICKS as NUKE_WARN, COOLDOWN_TICKS as NUKE_COOLDOWN } from '../entities/nukeRules.js';
import { Minimap } from './minimap.js';
import { TreeFires } from '../entities/treeFire.js';
const OLD_TECHNIQUES = TECHNIQUES.filter(t => t !== 'sc2');   // what 'random' picks from

// One click calls one fighter with one bomb (owner's request, 2026-12-03): the five-lane plan of ABILITY_SPEC is
// kept in strikePlan.js (and its tests), the game casts only its first lane, aimed at the click itself.
const SINGLE_STRIKE = Object.freeze([Object.freeze([0, 0])]);

const { TICK_HZ, FALL_TICKS } = strikePlan;
const TICK = 1 / TICK_HZ;                 // s
const TICK_MS = 1000 / TICK_HZ;
const MAX_TICKS_PER_FRAME = 5;            // beyond this, drop time instead of spiralling
const RETICLES = 36;                      // pool size: 6 abilities in flight × 5, plus 6 fading last reticles (I-6)

// Screen feedback at an impact. The reference GIF has no full-screen flash and no score text: in the default
// view neither is shown; in the overview (key C) a faint flash (FLASH_MAX) and the combat text.
const FLASH_MAX = 0.08;
const KILL_COLOR = '#ffd24a', MULTI_COLOR = '#ff8844', BUILDING_COLOR = '#ff6a3a';
const MULTI_KILL_BONUS = 5;               // per kill, when one bomb kills 2 or more (5.3)

// Health bars (key H; settings.healthBars, read by army.js)
const BAR_MODES = ['always', 'damaged', 'off'];
const BAR_TEXT = { always: 'all units', damaged: 'damaged units', off: 'off' };

const _size = new THREE.Vector2();
const _ndc = new THREE.Vector3();         // _detonate: the impact projected to the screen (stereo pan)
const _txt = new THREE.Vector3();         // combat text anchor

// Run fn with Math.random swapped for rng (three.js draws Math.random for every uuid). Returns fn's value.
function withRandom(rng, fn) {
    const r = Math.random;
    Math.random = rng;
    try { return fn(); } finally { Math.random = r; }
}

export class Game {
    constructor() {
        this.groundSize = GROUND_SIZE;
        this.strikePlan = strikePlan;   // the module namespace (the harness reads AIM_OFFSETS from it, I-3)
        // healthBars: 'always' | 'damaged' | 'off' (key H). showArmy: false hides the army's units and bars (they
        // still take damage; the harness's --army 0). combatText: 'overview' = floating score text only outside
        // the default view, 'always'. maxAbilities: abilities in flight at once (click to last impact; Q2).
        // unlimited: no hangar (the benches cast many strikes a frame)
        this.settings = { healthBars: 'always', showArmy: true, combatText: 'overview', unlimited: false, payload: 'bomb',
                          technique: 'sc2', angle: ANGLE_DEFAULT, showPaths: true };   // attack profile (panel, key T) and θ
        this.view = 'default';   // 'default' | 'overview': what key C last chose
        this.score = 0;
        this.stats = { strikes: 0, kills: 0, enemies: 0, buildings: 0, buildingsTotal: 0, destroyed: 0 };   // strikes = abilities cast; enemies = living units; buildings standing
        this.abilities = [];
        this.hangar = makeHangar();   // FIGHTERS fighters, each back COOLDOWN_TICKS after its sortie (hangar.js)
        this._hangarShown = -1;
        this._picked = 0;          // the fighter the player picked for the next strike (keys 1-0, the flight line)
        this._hudT = -Infinity;    // when the flight line and the minimap were last drawn (render seconds)
        this.minimap = null;
        this.aircraft = [];
        this.bombs = [];
        this._released = [];   // bombs released this tick; they start falling next tick
        this.renderTime = 0;   // the moment being drawn, between the last two ticks
        this.fx = null;        // the strike-VFX hub (js/vfx/strikeFx.js), or null: old effects only
        this.army = null;
        this.healthBars = null;   // = army.bars (the harness's ready check reads it)
        this.reticlePool = null;
        this._liveAims = [];      // this tick's { x, z, yaw } of every aim whose bomb has not landed
        this._reports = new Map();   // ability.id -> { n, kills, score } (the strike report, 5.4)
        this._impactCount = 0;
        this._tick = 0;           // game ticks so far (the buildings' rules count with it)
        this.buildings = null;    // the campus buildings as targets (js/entities/buildings.js), or null
        this._simTime = 0;
    }

    async init() {
        this.hud = new Hud();
        this.stage = new Stage(document.getElementById('game-container'));
        this.scene = this.stage.scene;
        this.vfx = new VFXManager(this.scene);
        this.sound = new SoundFX();
        withRandom(mulberry32(0x7e71c1), () => {
            this.decals = new GroundDecals(this.scene);
            this.reticlePool = new ReticlePool(this, RETICLES);
            this.pathViz = new PathViz(this.scene);   // flight paths and bomb falls (key P)
            this.plumes = new Plumes(this.scene, this.vfx.scale);
            this.plumes.vfx = this.vfx;   // ground fire and the smoke column each impact leaves
        });
        this._bindUI();

        this.hud.setStatus('Loading models and the campus…');
        const [assets, campusOk] = await Promise.all([loadAssets(), this.stage.terrain.campus.ready]);
        this.assets = assets;
        const warnings = [...assets.warnings];
        this.campus = campusOk ? this.stage.terrain.campus : null;
        if (campusOk) this.stage.setZone(ZONE);   // the map is the campus: the camera and every strike stay in it
        else {   // no campus: say so and draw the grassland instead
            warnings.push('the USTH campus did not load (' + this.stage.terrain.campus.error.message + '); showing the grassland');
            this.stage.setTheme('grass');
        }
        this.hud.setStatus(warnings.length ? warnings.join(' · ') : 'Ready', warnings.length > 0);
        await this._initFx();   // (the hub swaps Math.random out while it builds)
        // the game opens on the whole campus from high up (after the hub: its camera layer sets the close-up as the
        // default view, key C)
        if (campusOk && this.campus.homeView) this.stage.setOverview(this.campus.homeView);   // the campus viewer's home view
        if (campusOk) this.stage.fitShadow({ ...ZONE, top: Math.max(30, ...this.campus.buildings.map(b => b.top)) + 5 });   // a sharp shadow over the campus
        if (campusOk) this.view = this.stage.showOverview();

        if (this.campus) this.buildings = withRandom(mulberry32(0xb11d), () => new Buildings(this, this.campus.buildings));
        this.army = withRandom(mulberry32(0xa2a1), () => new Army(this, this.campus));
        this.splashes = withRandom(mulberry32(0x5b1a), () => new Splashes(this));   // bombs that land in a lake
        this.nuke = withRandom(mulberry32(0x9c1e), () => new Nuke(this));   // payload 'nuke' (key N)
        this.healthBars = this.army.bars;
        this.army.setVisible(this.settings.showArmy !== false);
        // the rocks on their own stream (addRocks draws Math.random), clear of the default view and the refill
        // corridor (I-8)
        withRandom(mulberry32(0x70c5), () => this.stage.terrain.addRocks([{ x: 0, z: -40, r: 170 }]));
        // the campus's trees
        if (campusOk) withRandom(mulberry32(0x73ee), () => this.stage.terrain.plantCampusTrees());
        // the trees catch fire around every explosion (treeFire.js)
        if (campusOk) this.treeFires = withRandom(mulberry32(0x7f1e), () => new TreeFires(this.scene, this.vfx.scale, this.campus));
        if (this.treeFires) this.treeFires.vfx = this.vfx;   // (sparks and glow; visuals only)
        withRandom(mulberry32(0x3a7f), () => this._warmUpShaders());
        this._updateStats();
        const mm = document.getElementById('minimap');
        if (mm) {   // the campus from above; a click or drag on it moves the camera's look-at point there
            this.minimap = new Minimap(mm, campusOk ? ZONE : { x0: -GROUND_SIZE / 2, x1: GROUND_SIZE / 2, z0: -GROUND_SIZE / 2, z1: GROUND_SIZE / 2 },
                (x, z) => this.stage.setView({ target: { x, z } }));
            this.minimap.setGround(this.campus?.nav || null, this.campus?.water || null);
        }
        this._syncSettings();
        this.hud.setPerf(false);   // (lights the menu's Performance: Off)

        this._acc = 0;
        this._last = null;   // the first frame's timestamp starts the clock (no clock read here, I-12)
        // 'mousedown', not 'pointerdown': a left click while the right button orbits fires no pointerdown, and on a
        // touch screen every swipe to look around would drop a bomb (a tap still gives a mousedown)
        this.stage.canvas.addEventListener('mousedown', e => this._onStrikeClick(e));
        requestAnimationFrame(t => this._frame(t));
        const start = document.getElementById('start-button');   // (disabled in index.html until the campus is up)
        if (start) { start.disabled = false; start.textContent = 'Start'; start.focus({ preventScroll: true }); }
    }

    // The strike-VFX hub, optional, in its own try/catch.
    async _initFx() {
        const flags = window.__fx || {};
        if (flags.legacy || /[?&]fxlegacy=1/.test(location.search)) return;
        try {
            const { StrikeFX } = await import('../vfx/strikeFx.js');
            const fx = new StrikeFX(this);
            await fx.init();
            this.fx = fx;
        } catch (e) { console.error('StrikeFX did not start; drawing the old effects', e); this.fx = null; }
    }

    get simTime() { return this._simTime; }

    _bindUI() {
        const $ = id => document.getElementById(id);
        const unlockAudio = () => this.sound.init();
        window.addEventListener('pointerdown', unlockAudio, { once: true });
        $('start-button').addEventListener('click', () => { $('start-screen').hidden = true; unlockAudio(); });

        // keys typed into a text field or a list belong to it, not to the game
        const typing = e => {
            const el = e.target;
            if (!el || !el.tagName) return false;
            if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable) return true;
            return el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'range'].includes(el.type);
        };
        window.addEventListener('keydown', e => {
            if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
            const k = e.key;
            // a held key pans; it does not flip a setting again and again
            if (e.repeat) { if (this.stage.panKey(e.code, true)) e.preventDefault(); return; }
            if (k === 'q' || k === 'Q') {
                this._setQualityUI(this.stage.quality === 'HIGH' ? 'LOW' : 'HIGH');
            } else if (k === 'c' || k === 'C') {
                this.view = this.stage.goView(this.view === 'overview' ? 'default' : 'overview');
                this.hud.setStatus(this.view === 'overview' ? 'View: the whole campus (C: back to the close-up)' : 'View: close-up');
                this._syncSettings();
            } else if (k === 't' || k === 'T') {   // next bombing method
                const list = [...TECHNIQUES, 'random'], next = list[(list.indexOf(this.settings.technique) + 1) % list.length];
                this.setTechnique(next);
            } else if (k === 'n' || k === 'N') {   // payload: bomb / nuke
                this.setPayload(this.settings.payload === 'nuke' ? 'bomb' : 'nuke');
            } else if (k === 'p' || k === 'P') {   // flight paths on / off
                this.setShowPaths(!this.settings.showPaths);
            } else if (k === 'h' || k === 'H') {
                const cur = BAR_MODES.includes(this.settings.healthBars) ? this.settings.healthBars : 'always';
                this._setBarsUI(BAR_MODES[(BAR_MODES.indexOf(cur) + 1) % BAR_MODES.length]);
            } else if (/^Digit[0-9]$/.test(e.code)) {   // 1-9, 0: pick the fighter for the next strike
                this.pickFighter((+e.code.slice(5) + 9) % 10);
            } else if (k === 'Escape') {
                this._openMenu(false);
            }
            if (this.stage.panKey(e.code, true)) e.preventDefault();   // WASD / arrow keys pan the view
        });
        window.addEventListener('keyup', e => { this.stage.panKey(e.code, false); });
        window.addEventListener('blur', () => this.stage.panKey(null, false));

        // side panels: bombing method (and θ) on the left, ordnance on the right. They fold on their own (CSS);
        // a tap on the title opens or folds one (touch screens have no hover; with a mouse the click would pin it open).
        for (const b of document.querySelectorAll('[data-technique]')) b.addEventListener('click', () => this.setTechnique(b.dataset.technique));
        for (const b of document.querySelectorAll('[data-payload]')) b.addEventListener('click', () => this.setPayload(b.dataset.payload));
        for (const h of document.querySelectorAll('.side h3')) h.addEventListener('click', e => { if (e.pointerType !== 'mouse') h.parentElement.classList.toggle('open'); });
        const angle = $('release-angle');
        if (angle) angle.addEventListener('input', () => this.setAngle(+angle.value));
        this.setTechnique(this.settings.technique, false);
        this.setPayload(this.settings.payload, false);
        this.setAngle(this.settings.angle);

        // top right: flight paths, the settings menu
        const paths = $('show-paths');
        if (paths) paths.addEventListener('change', () => this.setShowPaths(paths.checked));
        const gear = $('settings-button'), menu = $('settings-menu');
        if (gear && menu) {
            gear.addEventListener('click', e => { e.stopPropagation(); this._openMenu(menu.hidden); });
            // a press anywhere else closes the menu and does only that (no strike: _onStrikeClick); the gear's own
            // click toggles it
            window.addEventListener('pointerdown', e => {
                const own = !!e.target.closest?.('#settings-button, #settings-menu');
                this._menuClosed = !own && !menu.hidden;
                if (!own) this._openMenu(false);
            }, true);
        }
        for (const seg of document.querySelectorAll('.seg')) for (const b of seg.querySelectorAll('button')) b.addEventListener('click', () => {
            const v = b.dataset.v;
            switch (seg.dataset.setting) {
                case 'quality': this._setQualityUI(v); break;
                case 'bars': this._setBarsUI(v); break;
                case 'view':
                    this.view = this.stage.goView(v); this._syncSettings(); break;
                case 'perf': this.hud.setPerf(v === 'on'); break;
            }
        });
        const help = $('help-button');
        if (help) help.addEventListener('click', () => { this._openMenu(false); $('start-screen').hidden = false; });
        this.hud.buildFleet(i => this.pickFighter(i));

        const sound = $('enable-sound');
        if (sound) {
            const apply = () => this.sound.setMuted(!sound.checked);
            apply();
            sound.addEventListener('change', apply);
        }
    }

    _openMenu(open) {
        const menu = document.getElementById('settings-menu'), gear = document.getElementById('settings-button');
        if (!menu) return;
        menu.hidden = !open;
        gear.setAttribute('aria-expanded', open);
        document.body.classList.toggle('menu-open', open);
        if (open) this._syncSettings();
    }
    // The settings menu's segmented buttons show the current values.
    _syncSettings() {
        const on = { quality: this.stage?.quality, bars: this.settings.healthBars, view: this.view };
        for (const seg of document.querySelectorAll('.seg')) {
            if (!(seg.dataset.setting in on)) continue;
            for (const b of seg.querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === on[seg.dataset.setting]);
        }
    }
    _setQualityUI(q) { this.setQuality(q); this.hud.setStatus('Graphics: ' + q); this._syncSettings(); }
    _setBarsUI(mode) { this.settings.healthBars = mode; this.hud.setStatus('Health bars: ' + BAR_TEXT[mode]); this._syncSettings(); }

    setShowPaths(on) {
        this.settings.showPaths = on;
        this.pathViz?.setVisible(on);
        const cb = document.getElementById('show-paths');
        if (cb) cb.checked = on;
        this.hud.setStatus('Flight paths: ' + (on ? 'on' : 'off'));
    }

    // The fighter the next strike takes (keys 1-0, the flight line); a rearming one is taken once it is back.
    pickFighter(i) {
        this._picked = i;
        const now = pickFighter(this.hangar, this._tick, i);
        this.hud.setStatus(now === i ? `${CALLSIGNS[i]} flies the next strike`
            : `${CALLSIGNS[i]} is rearming` + (now >= 0 ? `: ${CALLSIGNS[now]} flies the next strike` : ''), now !== i);
        this._hudT = -Infinity;   // redraw the flight line now
    }

    // The attack profile of the next strikes: a dropProfiles.TECHNIQUES name or 'random'. Syncs the panel.
    setTechnique(t, say = true) {
        if (t !== 'random' && !TECHNIQUES.includes(t)) throw new Error('unknown technique ' + t);
        this.settings.technique = t;
        for (const b of document.querySelectorAll('[data-technique]')) b.classList.toggle('active', b.dataset.technique === t);
        document.querySelector('.side .angle')?.classList.toggle('off', !['dive-glide', 'toss', 'random'].includes(t));
        if (say) this.hud.setStatus('Bombing method: ' + (t === 'random' ? 'Random' : TECHNIQUE_INFO[t].label));
    }
    // What a click calls: 'bomb' (a fighter and its bomb, the attack profile) or 'nuke'. Syncs the panel.
    setPayload(p, say = true) {
        if (p !== 'bomb' && p !== 'nuke') throw new Error('unknown payload ' + p);
        this.settings.payload = p;
        for (const b of document.querySelectorAll('[data-payload]')) {
            b.classList.toggle('active', b.dataset.payload === p);
            const s = b.querySelector('small');
            if (s && b.dataset.payload === 'bomb') s.textContent = p === 'bomb' ? 'Armed' : 'Ready';
        }
        this.hud._nukeKey = null;   // the nuke's line says Armed / Ready / Rearming
        const specs = document.getElementById('ordnance-specs');
        if (specs) specs.innerHTML = p === 'nuke'
            ? `<dt>Kill radius</dt><dd>${Math.round(NUKE_KILL_R)} m</dd><dt>Damage to</dt><dd>${Math.round(NUKE_DAMAGE_R)} m</dd>` +
              `<dt>Warning</dt><dd>${NUKE_WARN / 60} s</dd><dt>Rearm</dt><dd>${NUKE_COOLDOWN / 60} s</dd>`
            : `<dt>Damage</dt><dd>${DAMAGE}</dd><dt>Full within</dt><dd>${R_FULL} m</dd><dt>None from</dt><dd>${R_ZERO} m</dd>` +
              `<dt>Fighters</dt><dd>${FIGHTERS} · ${COOLDOWN_TICKS / 60} s</dd>`;
        document.body.classList.toggle('payload-nuke', p === 'nuke');
        if (say) this.hud.setStatus(p === 'nuke' ? 'Payload: NUKE (2 s warning, 96 m kill radius)' : 'Payload: guided bomb');
    }

    // Launch the nuke at the ground point (x, z). Returns the launch, or null while it rearms (the status says so).
    launchNuke(point) {
        if (!this.nuke) return null;
        const why = this.nuke.refusal(this._tick);
        if (why) { this.hud.setStatus(why, true); return null; }
        this.stats.strikes++;
        this._updateStats();
        this.hud.setStatus('NUCLEAR LAUNCH DETECTED', true);
        return this.nuke.launch(point.x, point.z, this._tick);
    }

    // What the nuke's front did in one tick (nuke.step): score, kills, buildings, summed on the launch L.
    _scoreNuke(L, hit, res) {
        let gain = hit.score || 0;
        for (const u of hit.kills) {
            const T = TYPES[u.type];
            this._combatText(_txt.set(u.x, topOf(T) + 3, u.z), `+${T.score} ${T.label}`, KILL_COLOR);
        }
        this.stats.kills += hit.kills.length;
        L.kills += hit.kills.length;
        if (res && res.destroyed.length) {
            gain += res.score;
            this.stats.destroyed += res.destroyed.length;
            L.buildings += res.destroyed.length;
            for (const b of res.destroyed) this.hud.combatText(_txt.set(b.cx, b.top + 10, b.cz), `+${Math.round(b.maxHp / 10)} ${b.label.toUpperCase()}`, BUILDING_COLOR, this.stage.camera);
        }
        L.score += gain;
        this.score += gain;
        if (gain || hit.kills.length) this._updateStats();
    }

    // Release angle θ (degrees) for Dive-Glide and Toss.
    setAngle(deg) {
        this.settings.angle = deg;
        const el = document.getElementById('release-angle'), out = document.getElementById('release-angle-value');
        if (el && +el.value !== deg) el.value = deg;
        if (out) out.textContent = deg + '°';
    }

    // HIGH / LOW (key Q; the harness calls it too). Shadows on/off change the lit materials' programs, so they
    // are compiled again here, not at the next strike. All of it (the stage's new render targets, the hub, the
    // warm-up) runs with Math.random swapped out (three.js draws it for every uuid).
    setQuality(q) {
        let s = 0x2545f491;
        withRandom(() => (s = Math.imul(s, 1664525) + 1013904223 >>> 0) / 4294967296, () => {
            this.stage.setQuality(q);   // (disposes the scene's materials: frees the other quality's programs)
            this.fx?.setQuality(q);
            try { this._warmUpShaders(false); }
            catch (e) { console.error('warm-up after the quality switch failed', e); }
        });
    }

    // Compile every shader and upload every texture up front; three.js otherwise does it on first use,
    // stalling the frame of the first strike. A throwaway fighter and bomb are rendered once in view (behind
    // the start screen); compile() covers everything else in the scene, visible or not: the 36 pooled
    // reticles (one program, never disposed), the army's instanced Lambert variant and its bar material.
    // The hub first puts one sprite in each batch and lets each layer show its meshes (withFx false: after a
    // quality switch, where compile() covers the hub's meshes and the running effects must not be cleared).
    _warmUpShaders(withFx = true) {
        if (withFx) this.fx?.warmUp(this.stage.renderer, this.scene, this.stage.camera);
        const lane = strikePlan.planStrike({ x: 0, z: 0 }, 0).plan[0];
        const a = new Aircraft(this, lane, null);
        a.object.position.set(0, 50, 0);   // in view, so its textures upload
        a.object.visible = true;
        const b = new Bomb(this, a);
        b.object.position.set(12, 50, 0);
        b.object.visible = true;
        // the army's meshes too (hidden with --army 0 / none, they would miss the shadow pass of the warm-up render)
        const army = this.army, armyShown = army ? army.visible : true, armyOn = army ? army.enabled : true;
        if (army && (!armyShown || !armyOn)) { army.enabled = true; army.setVisible(true); }
        // after a quality switch: the fighter's and bomb's shared materials were outside the scene when the stage
        // freed the old quality's programs; free them now that they are in it (stage.releasePrograms)
        if (!withFx) this.stage.releasePrograms?.();
        this.stage.renderer.compile(this.scene, this.stage.camera);
        this.stage.render();
        if (army && (!armyShown || !armyOn)) { army.enabled = armyOn; army.setVisible(armyShown); }
        if (withFx) this.fx?.endWarmUp();
        a.dispose();
        b.dispose();
    }

    // ---------------------------------------------------------------- input
    _onStrikeClick(e) {
        if (e.button !== 0 || this._menuClosed) return;   // (that press only closed the settings menu)
        const ndc = new THREE.Vector2(
            (e.clientX / window.innerWidth) * 2 - 1,
            -(e.clientY / window.innerHeight) * 2 + 1);
        const ray = new THREE.Raycaster();
        ray.setFromCamera(ndc, this.stage.camera);
        // a building under the cursor: the whole strike goes onto it
        const pick = this.campus && this.campus.pickBuilding(ray);
        const nuke = this.settings.payload === 'nuke';
        if (pick) {
            const b = pick.building;
            if (nuke) { if (this.launchNuke({ x: b.cx, z: b.cz })) this.hud.crosshair(e.clientX, e.clientY); return; }
            if (this.castStrike({ x: b.cx, z: b.cz }, { target: b.id })) {
                this.hud.crosshair(e.clientX, e.clientY);
                this.hud.setStatus('Strike on ' + b.label);
            }
            return;
        }
        const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
        if (!hit) return;
        const Z = this.campus ? ZONE : { x0: -GROUND_SIZE / 2, x1: GROUND_SIZE / 2, z0: -GROUND_SIZE / 2, z1: GROUND_SIZE / 2 };
        if (hit.x < Z.x0 || hit.x > Z.x1 || hit.z < Z.z0 || hit.z > Z.z1 || (this.campus && !this.campus.onGround(hit.x, hit.z))) { this.hud.setStatus('Outside the campus', true); return; }
        const cast = nuke ? this.launchNuke(hit) : this.castStrike(hit);
        if (!cast) return;
        this.hud.crosshair(e.clientX, e.clientY);
        if (!nuke) this.hud.setStatus(`${cast.callsign || 'Fighter'} inbound: ${((cast.impactTicks[cast.count - 1]) / 60).toFixed(1)} s`);
    }

    // Cast the ability at the ground point (x, z read; the ability clamps the centre so every aim stays on the
    // map), oriented by the camera yaw now. Returns the StrikeAbility, or null when no fighter of the hangar is
    // ready (then the only effect is the status line). Each fighter is back 5 s after its sortie.
    // opts: { offsets } camera-frame aim offsets (default SINGLE_STRIKE: one bomb on the point); the campus zone is added here.
    castStrike(point, opts = {}) {
        if (!this.settings.unlimited && readyCount(this.hangar, this._tick) === 0) {
            this.hud.setStatus(`All ${FIGHTERS} fighters are rearming: next one in ${(nextReady(this.hangar, this._tick) / 60).toFixed(1)} s`, true);
            return null;
        }
        let technique = opts.technique || this.settings.technique || 'sc2';
        if (technique === 'random') technique = OLD_TECHNIQUES[hashInt(this.stats.strikes + 0x51) % OLD_TECHNIQUES.length];
        const ability = new StrikeAbility(this, point, this.stage._theta || 0, { offsets: opts.offsets || SINGLE_STRIKE,
            zone: this.campus ? ZONE : null, technique, angle: opts.angle ?? this.settings.angle });
        let who = -1;
        if (!this.settings.unlimited) {
            who = takeFighter(this.hangar, this._tick, ability.impactTicks[ability.count - 1], this._picked);
            // the pick moves on to the next fighter in line that is ready (or simply the next one)
            const n = this.hangar.readyAt.length;
            let next = (who + 1) % n;
            for (let k = 1; k <= n; k++) { const j = (who + k) % n; if (this.hangar.readyAt[j] <= this._tick) { next = j; break; } }
            this._picked = next;
            this._hudT = -Infinity;
        }
        ability.callsign = who >= 0 ? CALLSIGNS[who] : null;
        this.abilities.push(ability);
        this.stats.strikes++;
        this.pathViz?.add(ability, this._simTime);
        this._reports.set(ability.id, { n: this.stats.strikes, kills: 0, buildings: 0, score: 0 });
        this._updateStats();
        return ability;
    }

    // ---------------------------------------------------------- game events
    // Called by the ability in the tick its fighter appears (tick W_k + 1, 3.4). Returns the aircraft.
    spawnFighter(lane, squad) {
        const aircraft = new Aircraft(this, lane, squad);
        this.aircraft.push(aircraft);
        this.fx?.spawn({ aircraft, t0: this._simTime });
        return aircraft;
    }

    // Called by a fighter in its release tick R_k. The bomb starts falling next tick and lands exactly
    // FALL_TICKS later on its aim (strikePlan.bombAt), so the hub gets the exact impact with the release.
    releaseBomb(aircraft) {
        const bomb = new Bomb(this, aircraft);
        this._released.push(bomb);
        const t0 = this._simTime + TICK;   // end of this tick: S + R_k/60
        const aim = bomb.target || aircraft.target;
        const fall = bomb.fallTicks || FALL_TICKS;
        this.sound.whistle(fall * TICK);
        this.vfx.releaseFlash(bomb.pos);
        this.sound.release?.();
        this.fx?.release({ aircraft, bomb, t0, impact: { x: aim.x, z: aim.z, t0: t0 + fall * TICK } });
        return bomb;
    }

    // One impact (ABILITY_SPEC 1.3). frac: where inside this tick the bomb landed (1 for every scripted bomb,
    // so t0 = S + I_k/60 exactly).
    _detonate(bomb, x, z, frac = 1) {
        const t0 = this._simTime + frac * TICK;
        const n = this._impactCount++;
        // in a lake: a column of water and waves instead of the fireball, the fire column and the scorch mark
        const wet = !!(this.splashes?.ok && this.campus.isWater(x, z)) && !this.stage.terrain.isDry?.(x, z, t0);   // (not a lakebed a nuke boiled dry)
        const roof = !wet && this.buildings ? this.buildings.roofUnder(x, z) : null;   // a bomb on a building bursts on its roof
        const ev = this.fx && !wet ? this.fx.impact({ x, y: roof ? roof.y : 0, z, t0, squad: bomb.squad || null }) : null;
        if (wet) this.splashes.add(x, z, t0);
        else { this.plumes?.add(x, z, t0, roof); this.treeFires?.ignite(x, z, t0); }
        const hit = this.army.impact(x, z, t0, this.stage._theta || 0);
        this._score(bomb, x, z, hit);
        if (this.buildings) this._scoreBuildings(bomb, this.buildings.impact(x, z, t0, this._tick));
        const pos = new THREE.Vector3(x, 0, z);
        if (!wet) {
            this.vfx.explosion(pos, 1);      // (the hub's layers own these pieces: they draw only in the fallback)
            this.vfx.strikeDebris(pos, 1);
        }
        if (this.view !== 'default') this.hud.flash(FLASH_MAX);
        // stereo pan from the impact's NDC x, clamped to ±0.8 (the camera as last drawn; sound only)
        const ndcX = _ndc.set(x, 0, z).project(this.stage.camera).x;
        const pan = Number.isFinite(ndcX) ? Math.max(-0.8, Math.min(0.8, ndcX)) : 0;
        this.sound.explosion(wet ? 0.75 : 1, { pan });
        if (wet) this.sound.splash({ pan });
        else this.decals.add(x, z, ev && Number.isFinite(ev.seed) ? ev.seed : hashInt(n + 1));
    }

    // Score, kills and combat text of one bomb (5.3): the unit scores plus +5 per kill when it kills 2 or more.
    _score(bomb, x, z, hit) {
        const kills = hit.kills.length;
        let gain = hit.score || 0;
        for (const u of hit.kills) {
            const T = TYPES[u.type];
            this._combatText(_txt.set(u.x, topOf(T) + 3, u.z), `+${T.score} ${T.label}`, KILL_COLOR);
        }
        if (kills > 1) {
            const bonus = MULTI_KILL_BONUS * kills;
            gain += bonus;
            this._combatText(_txt.set(x, 35, z), `MULTI-KILL ×${kills} +${bonus}`, MULTI_COLOR);
        }
        this.score += gain;
        this.stats.kills += kills;
        const rep = bomb.squad ? this._reports.get(bomb.squad.id) : null;
        if (rep) { rep.kills += kills; rep.score += gain; }
        this._updateStats();
    }

    // Buildings destroyed by one bomb: their score, a combat text each, the strike report.
    _scoreBuildings(bomb, res) {
        if (!res.destroyed.length) return;
        this.score += res.score;
        this.stats.destroyed += res.destroyed.length;
        for (const b of res.destroyed) {
            this.hud.combatText(_txt.set(b.cx, b.top + 10, b.cz), `+${Math.round(b.maxHp / 10)} ${b.label.toUpperCase()}`, BUILDING_COLOR, this.stage.camera);
        }
        const rep = bomb.squad ? this._reports.get(bomb.squad.id) : null;
        if (rep) { rep.buildings += res.destroyed.length; rep.score += res.score; }
        this._updateStats();
    }

    // Floating score text: only outside the default view, unless settings.combatText is 'always'.
    _combatText(worldPos, text, color) {
        if (this.view === 'default' && this.settings.combatText !== 'always') return;
        this.hud.combatText(worldPos, text, color, this.stage.camera);
    }

    // The flight line, the nuke's dial and the minimap, about 8 times a second (DOM and a 2D canvas).
    _drawHud() {
        const now = this.renderTime;   // (no clock read, I-12)
        if (now - this._hudT < 0.12) return;
        this._hudT = now;
        const tick = this._tick;
        this.hud.updateFleet(this.hangar, tick, pickFighter(this.hangar, tick, this._picked), this._picked);
        if (this.nuke) this.hud.setNukeCooldown(Math.max(0, this.nuke.readyTick - tick), NUKE_COOLDOWN);
        if (this.minimap) this.minimap.draw({
            buildings: this.buildings ? this.buildings.list : [],
            units: this.army ? this.army.units.map(u => ({ x: u.x, z: u.z, alive: u.alive, car: u.type !== 'trooper' })) : [],
            aims: this._liveAims,
            cam: { x: this.stage._tx, z: this.stage._tz, camera: this.stage.camera },
        });
    }

    _updateStats() {
        this.stats.enemies = this.army ? this.army.alive() : 0;
        this.stats.fighters = this._hangarShown = readyCount(this.hangar, this._tick);
        if (this.buildings) { this.stats.buildings = this.buildings.standing(); this.stats.buildingsTotal = this.buildings.list.length; }
        this.hud.setStats(this.score, this.stats);
    }

    // The strike report, when the ability ends (60 ticks after its last impact).
    _report(ability) {
        const r = this._reports.get(ability.id);
        if (!r) return;
        this._reports.delete(ability.id);
        const bt = r.buildings ? `${r.buildings} building${r.buildings === 1 ? '' : 's'}, ` : '';
        this.hud.setStatus(`Strike ${r.n}: ${bt}${r.kills} kill${r.kills === 1 ? '' : 's'}, +${r.score}`);
    }

    // ----------------------------------------------------------------- loop
    tick() {
        stepAll(this.abilities, a => {
            try { return a.step(); }
            catch (e) { console.error('StrikeAbility.step threw; ability dropped', e); return false; }
        }, a => this._report(a));
        stepAll(this.aircraft, a => a.step());
        stepAll(this.bombs, b => {
            if (b.landed) return false;   // landed in the previous tick: drawn for one frame, now dropped
            const hit = b.step();
            if (hit) {
                b.landed = true;
                this._detonate(b, hit.x, hit.z, hit.frac ?? 1);
            }
            return true;
        });
        this.nuke?.step(this._tick);   // the nuke's front: after the bombs, before the army moves (I-11)
        for (const b of this._released) this.bombs.push(b);
        this._released.length = 0;
        this.reticlePool.step();
        const aims = this._liveAims;
        aims.length = 0;
        for (const a of this.abilities) a.liveAims(aims);
        this.army.step(aims);
        if (this.buildings) {
            this.buildings.step(this._tick);
            if (this.buildings.standing() !== this.stats.buildings) this._updateStats();   // (rebuilt)
        }
        this.plumes?.step(this._simTime);
        if (this.army.alive() !== this.stats.enemies) this._updateStats();   // (refills)
        if (readyCount(this.hangar, this._tick) !== this._hangarShown) this._updateStats();   // (a fighter is back)
        this.decals.step();
        this._simTime += TICK;
        this._tick++;
        this.vfx.now = this._simTime;   // particles spawned this tick use sim time
        this.fx?.step(this._simTime);
    }

    _frame(now) {
        requestAnimationFrame(t => this._frame(t));
        const dt = this._last === null ? 0 : Math.max(0, Math.min(now - this._last, 100));   // background tabs: no catch-up burst
        this._last = now;

        this._acc += dt;
        let n = 0;
        while (this._acc >= TICK_MS && n < MAX_TICKS_PER_FRAME) { this.tick(); this._acc -= TICK_MS; n++; }
        if (n === MAX_TICKS_PER_FRAME) this._acc = 0;

        // Draw between the last two ticks. The simulation stays on its fixed step; this is what makes the
        // motion even at any display rate.
        const alpha = this._acc / TICK_MS;
        this.renderTime = this._simTime - TICK + alpha * TICK;
        for (const a of this.aircraft) a.render(alpha);
        for (const b of this.bombs) b.render(alpha);
        const showArmy = this.settings.showArmy !== false;
        if (this.army.visible !== showArmy) this.army.setVisible(showArmy);

        this.vfx.setViewHeight(this.stage.renderer.getDrawingBufferSize(_size).y, this.stage.camera.fov);
        this.vfx.update(dt / 1000, this.renderTime);
        this.stage.terrain.update(this.renderTime, this.decals);   // (scorch decals never burn: no grass is cleared)
        this.stage.updateCamera(dt / 1000);
        this.fx?.update(this.renderTime);
        this.army.draw(this.renderTime, this.stage.camera);
        this.buildings?.draw(this.renderTime, this.stage.camera);
        this.pathViz?.update(this.renderTime);
        this.plumes?.draw(this.renderTime);
        this.treeFires?.draw(this.renderTime);
        this.splashes?.draw(this.renderTime);
        this.nuke?.draw(this.renderTime);
        this._drawHud();
        this.stage.render();
        this.hud.frame(dt, this.stage.renderer, { aircraft: this.aircraft.length, bombs: this.bombs.length });
    }
}

// Step every entity; drop (and dispose) the ones whose step returns false. onDrop(e) runs before dispose().
function stepAll(list, step, onDrop = null) {
    let w = 0;
    for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (step(e)) list[w++] = e;
        else { if (onDrop) onDrop(e); e.dispose?.(); }
    }
    list.length = w;
}
