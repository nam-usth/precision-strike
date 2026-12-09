// pathViz.js — draws each strike's flight path and its bomb's fall (key P), as the old game's path view did.
// ============================================================================
// For every ability: the fighter's whole path (lanePath: the SC2 lane or a dropProfiles run) as a thin tube in the
// technique's colour, its bomb's fall (bombAt, τ 0..N) as a yellow tube, a white ball on the release point and a
// small ring on the aim. Built once at the cast from the plan (pure numbers, nothing is predicted twice), shown
// until the impact, then faded out over FADE_S. Drawing only: the simulation never reads it.
// ============================================================================
import { lanePath, bombAt, fallTicksOf, TICK_HZ } from './strikePlan.js';
import { TECHNIQUE_INFO } from './dropProfiles.js';

const FADE_S = 1.5;
const PATH_R = 0.35, FALL_R = 0.28;   // u: tube radii (thin lines at the SC2 camera's distance)
const OPACITY = 0.7;
const FALL_COLOR = 0xffd24a, MARK_COLOR = 0xffffff;

const sphereGeo = new THREE.SphereGeometry(1.4, 12, 8);
const ringGeo = new THREE.RingGeometry(2.2, 3.0, 32).rotateX(-Math.PI / 2);

function tube(points, radius, color) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p.x, p.y, p.z)), false, 'centripetal');
    const segs = Math.min(400, Math.max(8, Math.round(curve.getLength() / 3)));
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: OPACITY, depthWrite: false, fog: false });
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 6, false), mat);
    m.renderOrder = 3;
    return m;
}

export class PathViz {
    constructor(scene) {
        this.scene = scene;
        this.visible = true;
        this.items = [];   // { group, mats, tEnd }
    }

    // ability: a StrikeAbility just cast; t0: the sim time of the click (s).
    add(ability, t0) {
        const group = new THREE.Group(), mats = [];
        const color = new THREE.Color(TECHNIQUE_INFO[ability.technique || 'sc2'].color);
        let last = 0;
        for (const lane of ability.plan) {
            const path = lanePath(lane);
            const pathMesh = tube(path.points, PATH_R, color);
            const N = fallTicksOf(lane), fall = [];
            for (let t = 0; t <= N; t++) fall.push(bombAt(lane, t, {}));
            const fallMesh = tube(fall, FALL_R, FALL_COLOR);
            const rel = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: MARK_COLOR, transparent: true, opacity: OPACITY, depthWrite: false }));
            rel.position.set(fall[0].x, fall[0].y, fall[0].z);
            const aim = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: FALL_COLOR, transparent: true, opacity: OPACITY, depthWrite: false, side: THREE.DoubleSide }));
            aim.position.set(lane.aim.x, 0.3, lane.aim.z);
            for (const m of [pathMesh, fallMesh, rel, aim]) { group.add(m); mats.push(m.material); }
            last = Math.max(last, lane.impactTick);
        }
        group.visible = this.visible;
        this.scene.add(group);
        this.items.push({ group, mats, tImpact: t0 + last / TICK_HZ });
    }

    setVisible(on) {
        this.visible = on;
        for (const it of this.items) it.group.visible = on;
    }

    // Each frame: fades a strike's paths out after its impact and drops them once faded.
    update(now) {
        let w = 0;
        for (const it of this.items) {
            const k = 1 - (now - it.tImpact) / FADE_S;
            if (k <= 0) { this._dispose(it); continue; }
            const a = OPACITY * Math.min(1, k);
            for (const m of it.mats) m.opacity = a;
            this.items[w++] = it;
        }
        this.items.length = w;
    }

    clear() { for (const it of this.items) this._dispose(it); this.items.length = 0; }

    _dispose(it) {
        this.scene.remove(it.group);
        it.group.traverse(o => { if (o.isMesh && o.geometry !== sphereGeo && o.geometry !== ringGeo) o.geometry.dispose(); });
        for (const m of it.mats) m.dispose();
    }
}
