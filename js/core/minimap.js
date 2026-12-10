// minimap.js — the campus seen from above in the HUD's bottom-left corner (2026-12-09 layout).
// ============================================================================
// North-up map of ZONE: x to the right, z downward (game coordinates). A static layer is painted once from the
// walking grid (lawn, paths, water, off the campus); every draw adds the buildings (standing or ruined), the
// living army (red dots, cars larger), the bombs in flight (yellow rings on their aims), and the camera: what the
// screen shows of the ground (the four corners' rays met with the ground: a trapezoid, wide at the far edge; a ray
// at or above the horizon stops VIEW_FAR u out) and its look-at point (2026-12-10: was a fixed wedge). Click or drag on it: the camera looks there.
// DOM and 2D canvas only; no THREE.

import { BLOCKED, ROAD } from '../entities/campusNav.js';

const C_OFF = '#0b1720', C_LAWN = '#2f4a2c', C_ROAD = '#7d8a86', C_WATER = '#2d6d93';
const VIEW_FAR = 1400;   // u: how far out the view's outline goes where the screen shows the horizon
const _o = new THREE.Vector3(), _d = new THREE.Vector3();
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

    // The ground (y = 0) under the screen's corners for a THREE camera: [[x, z] x 4], bottom left, bottom right,
    // top right, top left. A corner whose ray misses the ground within VIEW_FAR (at or above the horizon) is
    // VIEW_FAR out along the ray's heading.
    static footprint(camera) {
        const out = [];
        for (const [nx, ny] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            _o.setFromMatrixPosition(camera.matrixWorld);
            _d.set(nx, ny, 0.5).unproject(camera).sub(_o).normalize();
            const t = _d.y < -1e-4 ? -_o.y / _d.y : Infinity;
            const h = Math.hypot(_d.x, _d.z) || 1e-6;
            const k = Math.min(t, VIEW_FAR / h);
            out.push([_o.x + _d.x * k, _o.z + _d.z * k]);
        }
        return out;
    }

    // s: { buildings: [{ hull, alive }], units: [{ x, z, alive, car }], aims: [{ x, z }], cam: { x, z, camera } }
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
            if (c.camera) {   // what the screen shows
                const P = Minimap.footprint(c.camera);
                g.fillStyle = 'rgba(63, 212, 255, 0.12)'; g.strokeStyle = C_CAM; g.lineWidth = 1.25;
                g.beginPath();
                P.forEach(([x, z], i) => (i ? g.lineTo : g.moveTo).call(g, this._u(x), this._v(z)));
                g.closePath(); g.fill(); g.stroke();
            }
            g.fillStyle = C_CAM; g.beginPath(); g.arc(this._u(c.x), this._v(c.z), 2.5, 0, Math.PI * 2); g.fill();
        }
        g.strokeStyle = 'rgba(120, 200, 235, 0.35)'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, W - 1, H - 1);
    }
}
