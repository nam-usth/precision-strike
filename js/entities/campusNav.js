// campusNav.js — campus geometry for the rules: building footprints and the walking grid (pure: no THREE, no
// DOM, no random numbers, no clock; loads in node, tools/test_army.mjs and tools/test_buildings.mjs use it).
// ============================================================================
// Footprints are convex hulls [[x, z], ...] in game coordinates (counter-clockwise or clockwise: both work).
// The grid covers the playable zone in CELL-u squares; each cell is BLOCKED (a building, plus a margin, or
// water), OPEN (lawn, trees, plaza) or ROAD (paved: vehicles keep to these). campus.js fills it in the browser
// from the building hulls and the campus ground texture; the tests fill it by hand.
// ============================================================================

export const BLOCKED = 0, OPEN = 1, ROAD = 2;

// ---- polygons -------------------------------------------------------------------------------------------------
// Convex hull of points [[x, z], ...] (monotone chain).
export function convexHull(points) {
    const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (pts.length < 3) return pts;
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    up.pop(); lo.pop();
    return lo.concat(up);
}

// Signed area / centroid of a polygon.
export function polygonArea(h) {
    let a = 0;
    for (let i = 0; i < h.length; i++) { const p = h[i], q = h[(i + 1) % h.length]; a += p[0] * q[1] - q[0] * p[1]; }
    return Math.abs(a / 2);
}
export function polygonCentroid(h) {
    let a = 0, cx = 0, cz = 0;
    for (let i = 0; i < h.length; i++) {
        const p = h[i], q = h[(i + 1) % h.length], c = p[0] * q[1] - q[0] * p[1];
        a += c; cx += (p[0] + q[0]) * c; cz += (p[1] + q[1]) * c;
    }
    if (Math.abs(a) < 1e-9) return { x: h[0][0], z: h[0][1] };
    return { x: cx / (3 * a), z: cz / (3 * a) };
}

// Distance from (x, z) to a convex polygon: 0 inside or on it.
export function polygonDistance(h, x, z) {
    const n = h.length;
    let inside = true, sign = 0, d = Infinity;
    for (let i = 0; i < n; i++) {
        const ax = h[i][0], az = h[i][1], bx = h[(i + 1) % n][0], bz = h[(i + 1) % n][1];
        const ex = bx - ax, ez = bz - az;
        const c = ex * (z - az) - ez * (x - ax);
        if (c !== 0) { const s = c > 0 ? 1 : -1; if (sign === 0) sign = s; else if (s !== sign) inside = false; }
        const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
        d = Math.min(d, Math.hypot(x - ax - t * ex, z - az - t * ez));
    }
    return inside ? 0 : d;
}

// findPath's tables: cost so far, the cell it came from, the stamp of the search that wrote them; and a binary heap
// (key f, cell k) in two typed arrays.
let _work = null;
function work(N) {
    if (!_work || _work.N !== N) _work = { N, g: new Float64Array(N), from: new Int32Array(N), stamp: new Int32Array(N), gen: 0, n: 0, f: new Float64Array(8192), k: new Int32Array(8192) };
    if (_work.gen > 2e9) { _work.stamp.fill(0); _work.gen = 0; }
    return _work;
}
function heapPush(W, f, k) {
    if (W.n === W.f.length) {   // full: twice the room
        const F = new Float64Array(2 * W.n), K = new Int32Array(2 * W.n);
        F.set(W.f); K.set(W.k); W.f = F; W.k = K;
    }
    const F = W.f, K = W.k;
    let i = W.n++;
    while (i > 0) { const p = (i - 1) >> 1; if (F[p] <= f) break; F[i] = F[p]; K[i] = K[p]; i = p; }
    F[i] = f; K[i] = k;
}
function heapPop(W) {
    const F = W.f, K = W.k, top = K[0], n = --W.n;
    if (n > 0) {
        const f = F[n], k = K[n];
        let i = 0;
        for (;;) {
            const l = 2 * i + 1, r = l + 1;
            let m = i, mf = f;
            if (l < n && F[l] < mf) { m = l; mf = F[l]; }
            if (r < n && F[r] < mf) m = r;
            if (m === i) break;
            F[i] = F[m]; K[i] = K[m]; i = m;
        }
        F[i] = f; K[i] = k;
    }
    return top;
}

// ---- the walking grid -------------------------------------------------------------------------------------------
export class NavGrid {
    // zone { x0, x1, z0, z1 } (game coordinates), cell size in u. All cells start OPEN.
    constructor(zone, cell = 2) {
        this.cell = cell;
        this.x0 = zone.x0; this.z0 = zone.z0;
        this.nx = Math.ceil((zone.x1 - zone.x0) / cell);
        this.nz = Math.ceil((zone.z1 - zone.z0) / cell);
        this.data = new Uint8Array(this.nx * this.nz).fill(OPEN);
    }

    // cell index of (x, z), or −1 outside the grid
    index(x, z) {
        const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell);
        return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i;
    }
    centre(k, out = { x: 0, z: 0 }) {
        out.x = this.x0 + (k % this.nx + 0.5) * this.cell;
        out.z = this.z0 + (Math.floor(k / this.nx) + 0.5) * this.cell;
        return out;
    }
    kind(x, z) { const k = this.index(x, z); return k < 0 ? BLOCKED : this.data[k]; }
    walkable(x, z) { return this.kind(x, z) !== BLOCKED; }

    // Can one walk from (ax, az) to (bx, bz) at all? Connected areas of walkable cells (4-neighbour, which is
    // what 8 neighbours without corner cutting reach), labelled on the first call after a change of the grid.
    connected(ax, az, bx, bz) {
        const a = this.index(ax, az), b = this.index(bx, bz);
        if (a < 0 || b < 0 || this.data[a] === BLOCKED || this.data[b] === BLOCKED) return false;
        if (!this._comp) this._label();
        return this._comp[a] === this._comp[b];
    }
    _label() {
        const N = this.data.length, comp = new Int32Array(N).fill(-1), stack = [];
        let n = 0;
        for (let k0 = 0; k0 < N; k0++) {
            if (comp[k0] >= 0 || this.data[k0] === BLOCKED) continue;
            comp[k0] = n; stack.push(k0);
            while (stack.length) {
                const k = stack.pop(), i = k % this.nx, j = (k - i) / this.nx;
                const visit = q => { if (comp[q] < 0 && this.data[q] !== BLOCKED) { comp[q] = n; stack.push(q); } };
                if (i > 0) visit(k - 1);
                if (i < this.nx - 1) visit(k + 1);
                if (j > 0) visit(k - this.nx);
                if (j < this.nz - 1) visit(k + this.nx);
            }
            n++;
        }
        this._comp = comp;
    }

    // Block every cell whose centre lies within `margin` u of one of the polygons.
    blockPolygons(polys, margin = 1.5) {
        this._comp = null;
        const c = { x: 0, z: 0 };
        for (const h of polys) {
            let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
            for (const [x, z] of h) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
            const i0 = Math.max(0, Math.floor((x0 - margin - this.x0) / this.cell)), i1 = Math.min(this.nx - 1, Math.floor((x1 + margin - this.x0) / this.cell));
            const j0 = Math.max(0, Math.floor((z0 - margin - this.z0) / this.cell)), j1 = Math.min(this.nz - 1, Math.floor((z1 + margin - this.z0) / this.cell));
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
                const k = j * this.nx + i;
                this.centre(k, c);
                if (polygonDistance(h, c.x, c.z) <= margin) this.data[k] = BLOCKED;
            }
        }
    }

    // Is the straight segment a → b walkable: every cell it passes through, corners clipped included (grid
    // traversal, Amanatides & Woo)? roadOnly: every such cell is ROAD.
    clear(ax, az, bx, bz, roadOnly = false) {
        const ok = k => k !== BLOCKED && (!roadOnly || k === ROAD);
        const fx = (ax - this.x0) / this.cell, fz = (az - this.z0) / this.cell;
        const dx = (bx - ax) / this.cell, dz = (bz - az) / this.cell;
        let i = Math.floor(fx), j = Math.floor(fz);
        const i1 = Math.floor((bx - this.x0) / this.cell), j1 = Math.floor((bz - this.z0) / this.cell);
        const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
        const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity, tdz = dz !== 0 ? Math.abs(1 / dz) : Infinity;
        let tx = dx !== 0 ? (dx > 0 ? i + 1 - fx : fx - i) * tdx : Infinity;
        let tz = dz !== 0 ? (dz > 0 ? j + 1 - fz : fz - j) * tdz : Infinity;
        const at = (i, j) => (i < 0 || j < 0 || i >= this.nx || j >= this.nz ? BLOCKED : this.data[j * this.nx + i]);
        if (!ok(at(i, j))) return false;
        for (let guard = Math.abs(i1 - i) + Math.abs(j1 - j) + 2; (i !== i1 || j !== j1) && guard > 0; guard--) {
            if (Math.abs(tx - tz) < 1e-12) {   // through a cell corner exactly: both side cells count
                if (!ok(at(i + si, j)) || !ok(at(i, j + sj))) return false;
                i += si; j += sj; tx += tdx; tz += tdz;
            } else if (tx < tz) { i += si; tx += tdx; }
            else { j += sj; tz += tdz; }
            if (!ok(at(i, j))) return false;
        }
        return true;
    }

    // Path from (sx, sz) to (gx, gz): A* on 8 neighbours (no corner cutting), then shortened by line of sight.
    // Returns [[x, z], ...] ending at the goal cell's centre, or null (no path, or more than maxNodes expanded).
    // openCost: the cost of an OPEN cell relative to a ROAD cell (vehicles: > 1, they keep to the roads where
    // they can; Infinity: roads only). With openCost > 1 the shortcuts of the line-of-sight pass stay on roads.
    findPath(sx, sz, gx, gz, openCost = 1, maxNodes = 40000) {
        const s = this.index(sx, sz), g = this.index(gx, gz);
        if (s < 0 || g < 0) return null;
        const roadOnly = openCost > 1, data = this.data, nx = this.nx, nz = this.nz, open = openCost < Infinity;
        const ok = v => v === ROAD || (open && v === OPEN);
        if (!ok(data[g])) return null;
        // One search's tables, kept for the next (a search made ~3 MB of arrays and a heap of small ones: up to 20 ms
        // and the garbage after it). A cell's entry counts only if its stamp is this search's.
        const W = work(data.length), gScore = W.g, from = W.from, stamp = W.stamp;
        const seen = W.gen += 2, closed = seen + 1;
        const gi = g % nx, gj = Math.floor(g / nx);
        const h = (i, j) => { const di = Math.abs(i - gi), dj = Math.abs(j - gj); return Math.max(di, dj) + 0.4142 * Math.min(di, dj); };
        W.n = 0;
        gScore[s] = 0; from[s] = -1; stamp[s] = seen; heapPush(W, h(s % nx, Math.floor(s / nx)), s);
        let expanded = 0, found = false;
        while (W.n > 0) {
            const k = heapPop(W);
            if (stamp[k] === closed) continue;
            stamp[k] = closed;
            if (k === g) { found = true; break; }
            if (++expanded > maxNodes) break;
            const i = k % nx, j = Math.floor(k / nx), gk = gScore[k];
            for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
                if (!di && !dj) continue;
                const ii = i + di, jj = j + dj;
                if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
                const q = jj * nx + ii, v = data[q];
                if (stamp[q] === closed || !ok(v)) continue;
                if (di && dj && (!ok(data[j * nx + ii]) || !ok(data[jj * nx + i]))) continue;   // no corner cutting
                const t = gk + (di && dj ? 1.4142 : 1) * (v === ROAD ? 1 : openCost);
                if (stamp[q] !== seen || t < gScore[q]) { gScore[q] = t; from[q] = k; stamp[q] = seen; heapPush(W, t + h(ii, jj), q); }
            }
        }
        if (!found) return null;
        const cells = [];
        for (let k = g; k !== -1; k = from[k]) cells.push(k);
        cells.reverse();
        const pts = cells.map(k => { const c = this.centre(k); return [c.x, c.z]; });
        pts[0] = [sx, sz];
        // string pulling: keep a point only when the straight line past it is blocked
        const out = [pts[0]];
        let a = 0;
        while (a < pts.length - 1) {
            let b = pts.length - 1;
            while (b > a + 1 && !this.clear(pts[a][0], pts[a][1], pts[b][0], pts[b][1], roadOnly)) b--;
            out.push(pts[b]);
            a = b;
        }
        return out;
    }

    // A walkable (ROAD if roadOnly) cell centre within `radius` u of (x, z), picked by the number u (0..1)
    // and v (0..1) as polar coordinates, then searched outward in index order. null if none.
    pickNear(x, z, radius, u, v, roadOnly = false) {
        const a = u * Math.PI * 2, r = radius * Math.sqrt(v);
        const k0 = this.index(x + Math.cos(a) * r, z + Math.sin(a) * r);
        const ok = k => k >= 0 && (this.data[k] === ROAD || (!roadOnly && this.data[k] === OPEN));
        if (ok(k0)) return this.centre(k0);
        if (k0 < 0) return null;
        const i0 = k0 % this.nx, j0 = Math.floor(k0 / this.nx);
        for (let ring = 1; ring < 40; ring++) {
            for (let dj = -ring; dj <= ring; dj++) for (let di = -ring; di <= ring; di++) {
                if (Math.max(Math.abs(di), Math.abs(dj)) !== ring) continue;
                const i = i0 + di, j = j0 + dj;
                if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue;
                const k = j * this.nx + i;
                if (ok(k)) return this.centre(k);
            }
        }
        return null;
    }
}
