// hud.js — DOM overlay: score and stats, campus destruction, the flight line (ten fighters with their cooldown
// dials), the side panels' state, the status line, combat text, screen flash, crosshair and the FPS / draw-call
// readout (key F). Stats (ABILITY_SPEC 5.3): Score, Strikes (abilities cast), Kills, Enemies (living units).
// No hit rate: every bomb lands on its reticle by construction. Layout: index.html and css/styles.css.

import { FIGHTERS, CALLSIGNS } from '../entities/hangar.js';

const $ = id => document.getElementById(id);
const _proj = new THREE.Vector3();
const TICK_HZ = 60;

export class Hud {
    constructor() {
        this.el = {
            score: $('score'), strikes: $('stat-strikes'), kills: $('stat-kills'), enemies: $('stat-enemies'), buildings: $('stat-buildings'), fighters: $('stat-fighters'),
            destruction: $('destruction'), destructionBar: $('destruction-bar'),
            flash: $('screen-flash'), crosshair: $('crosshair'), status: $('status'), perf: $('perf'), fleet: $('fleet'),
            nukeOpt: document.querySelector('[data-payload=nuke]'), nukeState: $('nuke-state'),
        };
        this._crosshairTimer = 0;
        this._perfOn = false;
        this._perfFrames = 0;
        this._perfTime = 0;
        this._cards = [];
        this._fleetKey = '';
        window.addEventListener('keydown', e => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.key === 'f' || e.key === 'F') this.setPerf(!this._perfOn);
        });
    }

    setPerf(on) {
        this._perfOn = on;
        this.el.perf.hidden = !on;
        for (const b of document.querySelectorAll('[data-setting=perf] button')) b.classList.toggle('on', b.dataset.v === (on ? 'on' : 'off'));
    }

    // s: { strikes, kills, enemies, fighters, buildings, buildingsTotal }
    setStats(score, s) {
        const set = (el, v) => { if (el) el.textContent = v; };
        set(this.el.score, score);
        set(this.el.strikes, s.strikes);
        set(this.el.kills, s.kills);
        set(this.el.enemies, s.enemies);
        if (s.fighters != null) set(this.el.fighters, s.fighters + '/' + FIGHTERS);   // ready / all
        if (s.buildingsTotal) {
            set(this.el.buildings, s.buildings + '/' + s.buildingsTotal);   // standing / all
            const pct = Math.round(100 * (s.buildingsTotal - s.buildings) / s.buildingsTotal);
            set(this.el.destruction, pct + '%');
            if (this.el.destructionBar) this.el.destructionBar.style.width = pct + '%';
        }
    }

    // The flight line: one card per fighter; onPick(i) when the player clicks one.
    buildFleet(onPick) {
        const row = this.el.fleet;
        if (!row) return;
        row.textContent = '';
        this._cards = CALLSIGNS.slice(0, FIGHTERS).map((cs, i) => {
            const b = document.createElement('button');
            b.className = 'ftr';
            b.title = `${cs}: key ${(i + 1) % 10}. Picks the fighter for the next strike`;
            b.innerHTML = `<span class="key">${(i + 1) % 10}</span><span class="cs">${cs}</span>` +
                `<span class="dial"><svg class="ico"><use href="#i-jet"/></svg><em></em></span><span class="st">Ready</span>`;
            b.addEventListener('click', () => onPick(i));
            row.appendChild(b);
            return { b, em: b.querySelector('em'), st: b.querySelector('.st') };
        });
    }

    // hangar { readyAt, takenAt }, tick now, next: the fighter the next strike takes (-1: none ready), picked:
    // the player's pick. Cheap: the DOM changes only when a shown value does.
    updateFleet(h, tick, next, picked) {
        for (let i = 0; i < this._cards.length; i++) {
            const c = this._cards[i], left = h.readyAt[i] - tick, busy = left > 0;
            const span = Math.max(1, h.readyAt[i] - h.takenAt[i]);
            const p = busy ? (1 - left / span).toFixed(2) : '1';
            const txt = busy ? Math.ceil(left / TICK_HZ) + '' : '';
            const key = `${busy}|${p}|${txt}|${i === next}|${i === picked}`;
            if (c.key === key) continue;
            c.key = key;
            c.b.classList.toggle('busy', busy);
            c.b.classList.toggle('next', i === next || (next < 0 && i === picked));
            c.b.style.setProperty('--p', p);
            c.em.textContent = txt;
            c.st.textContent = busy ? 'Rearming' : 'Ready';
        }
    }

    // The nuke's rearm dial on the ordnance panel: left / total ticks (0: ready).
    setNukeCooldown(left, total) {
        const o = this.el.nukeOpt;
        if (!o) return;
        const k = left > 0 ? `${Math.ceil(left / TICK_HZ)}|${(left / total).toFixed(2)}` : 'ready';
        if (this._nukeKey === k) return;
        this._nukeKey = k;
        o.classList.toggle('cooling', left > 0);
        o.style.setProperty('--p', left > 0 ? (left / total).toFixed(2) : 0);
        this.el.nukeState.textContent = left > 0 ? `Rearming ${Math.ceil(left / TICK_HZ)} s` : (o.classList.contains('active') ? 'Armed' : 'Ready');
    }

    setStatus(text, isWarning = false) {
        this.el.status.textContent = text;
        this.el.status.classList.toggle('warn', isWarning);
    }

    flash(strength) {
        const el = this.el.flash;
        el.style.transition = 'none';
        el.style.opacity = Math.min(strength, 0.75);
        requestAnimationFrame(() => {
            el.style.transition = 'opacity 0.5s ease-out';
            el.style.opacity = '0';
        });
    }

    crosshair(x, y) {
        const el = this.el.crosshair;
        el.style.left = x + 'px';
        el.style.top = y + 'px';
        el.hidden = false;
        clearTimeout(this._crosshairTimer);
        this._crosshairTimer = setTimeout(() => { el.hidden = true; }, 1000);
    }

    combatText(worldPos, text, color, camera) {
        _proj.copy(worldPos).project(camera);
        if (_proj.z > 1) return;   // behind the camera
        const el = document.createElement('div');
        el.className = 'combat-text';
        el.textContent = text;
        el.style.color = color;
        el.style.left = ((_proj.x * 0.5 + 0.5) * window.innerWidth) + 'px';
        el.style.top = ((-_proj.y * 0.5 + 0.5) * window.innerHeight) + 'px';
        el.addEventListener('animationend', () => el.remove());
        document.body.appendChild(el);
    }

    frame(dtMs, renderer, counts) {
        if (!this._perfOn) return;
        this._perfFrames++;
        this._perfTime += dtMs;
        if (this._perfTime < 500) return;
        const fps = Math.round(1000 * this._perfFrames / this._perfTime);
        const i = renderer.info;
        this.el.perf.textContent =
            `${fps} FPS · ${i.render.calls} draw calls · ${i.memory.geometries} geometries · ` +
            `${i.programs.length} shaders · ${counts.aircraft} aircraft · ${counts.bombs} bombs`;
        this._perfFrames = 0;
        this._perfTime = 0;
    }
}
