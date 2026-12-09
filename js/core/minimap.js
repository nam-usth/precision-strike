// minimap.js — the campus seen from above in the HUD's bottom-left corner (2026-12-09 layout).
// ============================================================================
// North-up map of ZONE: x to the right, z downward (game coordinates). A static layer is painted once from the
// walking grid (lawn, paths, water, off the campus); every draw adds the buildings (standing or ruined), the
// living army (red dots, cars larger), the bombs in flight (yellow rings on their aims), and the camera (its
// look-at point and a wedge pointing where it looks). Click or drag on it: the camera looks there.
// DOM and 2D canvas only; no THREE.

import { BLOCKED, ROAD } from '../entities/campusNav.js';

const C_OFF = '#0b1720', C_LAWN = '#2f4a2c', C_ROAD = '#7d8a86', C_WATER = '#2d6d93';
const C_BLD = '#9fb4c2', C_RUIN = '#5a2a1e', C_UNIT = '#ff4a3a', C_AIM = '#ffd24a', C_CAM = '#3fd4ff';

export class Minimap {
    // canvas: the HUD's <canvas>; zone { x0, x1, z0, z1 }; onPick(x, z): called while the player clicks or drags.
    constructor(canvas, zone, onPick) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.zone = zone;
        this.base = null;   // the static layer (a canvas of the same size)
        const W = canvas.width, H = canvas.height;
        this.sx = W / (zone.x1 - zone.x0);
        this.sz = H / (zone.z1 - zone.z0);
        let down = false;
        const pick = e => {
            const r = canvas.getBoundingClientRect();
            const u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
            onPick(zone.x0 + u * (zone.x1 - zone.x0), zone.z0 + v * (zone.z1 - zone.z0));
        };
        canvas.addEventListener('pointerdown', e => { if (e.button !== 0) return; down = true; canvas.setPointerCapture(e.pointerId); pick(e); });
        canvas.addEventListener('pointermove', e => { if (down) pick(e); });
        canvas.addEventListener('pointerup', () => { down = false; });
    }

    // The static layer from the walking grid (nav: NavGrid over the zone; water: Uint8Array per cell or null).
    setGround(nav, water) {
        const W = this.canvas.width, H = this.canvas.height;
        const base = document.createElement('canvas');
        base.width = W; base.height = H;
        const g = base.getContext('2d');
        g.fillStyle = C_OFF; g.fillRect(0, 0, W, H);
        if (nav) {
            const img = g.createImageData(W, H), d = img.data;
            const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
            const OFF = rgb(C_OFF), LAWN = rgb(C_LAWN), RD = rgb(C_ROAD), WT = rgb(C_WATER);
            for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
                const x = this.zone.x0 + (px + 0.5) / this.sx, z = this.zone.z0 + (py + 0.5) / this.sz;
                const k = nav.index(x, z);
                const c = k < 0 ? OFF : water && water[k] === 1 ? WT : nav.data[k] === ROAD ? RD : nav.data[k] === BLOCKED ? OFF : LAWN;
                const o = 4 * (py * W + px);
                d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
            }
            g.putImageData(img, 0, 0);
        }
        this.base = base;
    }

    _u(x) { return (x - this.zone.x0) * this.sx; }
    _v(z) { return (z - this.zone.z0) * this.sz; }

    // s: { buildings: [{ hull, alive }], units: [{ x, z, alive, car }], aims: [{ x, z }], cam: { x, z, theta } }
    draw(s) {
        const g = this.ctx, W = this.canvas.width, H = this.canvas.height;
        if (this.base) g.drawImage(this.base, 0, 0); else { g.fillStyle = C_OFF; g.fillRect(0, 0, W, H); }
        for (const b of s.buildings || []) {
            if (!b.hull || b.hull.length < 3) continue;
            g.beginPath();
            b.hull.forEach(([x, z], i) => (i ? g.lineTo : g.moveTo).call(g, this._u(x), this._v(z)));
            g.closePath();
            g.fillStyle = b.alive ? C_BLD : C_RUIN;
            g.fill();
        }
        g.fillStyle = C_UNIT;
        for (const u of s.units || []) {
            if (!u.alive) continue;
            const r = u.car ? 2.2 : 1.4;
            g.fillRect(this._u(u.x) - r, this._v(u.z) - r, 2 * r, 2 * r);
        }
        g.strokeStyle = C_AIM; g.lineWidth = 1.5;
        for (const a of s.aims || []) { g.beginPath(); g.arc(this._u(a.x), this._v(a.z), 4, 0, Math.PI * 2); g.stroke(); }
        const c = s.cam;
        if (c) {
            // the camera at yaw θ looks along −toward(θ) = (−sin θ, −cos θ) on the ground
            const u = this._u(c.x), v = this._v(c.z), dx = -Math.sin(c.theta), dz = -Math.cos(c.theta);
            const a = Math.atan2(dz * this.sz, dx * this.sx), L = 26, h = 0.45;
            g.fillStyle = 'rgba(63, 212, 255, 0.16)'; g.strokeStyle = C_CAM; g.lineWidth = 1;
            g.beginPath(); g.moveTo(u, v);
            g.lineTo(u + L * Math.cos(a - h), v + L * Math.sin(a - h));
            g.lineTo(u + L * Math.cos(a + h), v + L * Math.sin(a + h));
            g.closePath(); g.fill(); g.stroke();
            g.fillStyle = C_CAM; g.beginPath(); g.arc(u, v, 2.5, 0, Math.PI * 2); g.fill();
        }
        g.strokeStyle = 'rgba(120, 200, 235, 0.35)'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, W - 1, H - 1);
    }
}
