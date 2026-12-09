// assets.js — loads the fighter and bomb models once; entities clone them.
// Clones share geometry and materials, so N aircraft cost N draw calls but no
// extra GPU memory. If a file fails to load, a simple stand-in mesh is used
// and the failure is reported (console + returned `warnings`).
// loadAssets() -> { planes: { fighter }, bomb, warnings } (ABILITY_SPEC I-7).

const FIGHTER_TEAM_COLOR = 0x00aaff;   // panels painted in the team colour (the afterburner too, aircraft.js)

const MODELS = {
    plane: {
        obj: 'assets/models/HH_StrikeFighter.obj',
        maps: {
            map:         'assets/textures/HH_strikefighter_diff.png',
            emissiveMap: 'assets/textures/HH_strikefighter_emis.png',
            normalMap:   'assets/textures/HH_strikefighter_norm.png',
        },
    },
    bomb: {
        obj: 'assets/models/HH_StrikeFighter_Bomb.obj',
        maps: {},
    },
};

const textureLoader = new THREE.TextureLoader();
const loadTexture = url => new Promise((resolve, reject) =>
    textureLoader.load(url, resolve, undefined, () => reject(new Error('texture ' + url))));
const loadObj = url => new Promise((resolve, reject) =>
    new THREE.OBJLoader().load(url, resolve, undefined, () => reject(new Error('model ' + url))));

async function loadModel(spec) {
    const { obj, maps } = spec;
    const names = Object.keys(maps);
    const [group, ...textures] = await Promise.all([loadObj(obj), ...names.map(n => loadTexture(maps[n]))]);
    const tex = Object.fromEntries(names.map((n, i) => [n, textures[i]]));
    group.sc2Tex = tex;   // (not userData: Object3D.clone would JSON-encode the images)
    return group;
}

// SC2's materials (as Defense of the Dominion's model-loader): normal maps are
// DXT5nm, X in alpha, Y in green and no Z, so Z is rebuilt; the diffuse alpha is
// a mask of the panels to paint in the team colour, scaled by the panel's
// luminance to keep its detail. Moderate metalness: with no environment map a
// very metallic surface has nothing to reflect and renders black.
const NORMAL_DXT5NM = THREE.ShaderChunk.normal_fragment_maps.replace(
    'vec3 mapN = texture2D( normalMap, vUv ).xyz * 2.0 - 1.0;',
    `vec4 nTex = texture2D( normalMap, vUv );
    vec3 mapN = vec3( nTex.a * 2.0 - 1.0, nTex.g * 2.0 - 1.0, 0.0 );
    mapN.z = sqrt( max( 0.0, 1.0 - dot( mapN.xy, mapN.xy ) ) );`);

function sc2Material(tex, teamHex) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.3,
        map: tex.map, normalMap: tex.normalMap, emissiveMap: tex.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.85 });
    const tc = new THREE.Color(teamHex);
    m.onBeforeCompile = shader => {
        shader.uniforms.teamColor = { value: tc };
        shader.fragmentShader = 'uniform vec3 teamColor;\n' + shader.fragmentShader
            .replace('#include <map_fragment>', `#ifdef USE_MAP
                vec4 texelColor = texture2D( map, vUv );
                texelColor = mapTexelToLinear( texelColor );
                float tcMask = smoothstep( 0.98, 0.55, texelColor.a );
                vec3 tcCol = teamColor * ( 0.3 + 1.2 * dot( texelColor.rgb, vec3( 0.299, 0.587, 0.114 ) ) );
                diffuseColor.rgb *= mix( texelColor.rgb, tcCol, tcMask );
            #endif`)
            .replace('#include <normal_fragment_maps>', NORMAL_DXT5NM);
    };
    m.customProgramCacheKey = () => 'sc2-tc';
    return m;
}

// The fighter: a clone of the plane with its panels in the team colour (one material, shared by every fighter).
function fighterFrom(template) {
    const g = template.clone();
    const tex = template.sc2Tex;
    if (tex) {
        const m = sc2Material(tex, FIGHTER_TEAM_COLOR);
        g.traverse(o => { if (o.isMesh) o.material = m; });
    }
    return g;
}

// HH_StrikeFighter_Bomb.png is solid black in every copy on disk (a failed
// export), so the bomb is plain gunmetal until a real texture is extracted.
function bombFrom(group) {
    const m = new THREE.MeshStandardMaterial({ color: 0x4a4e52, roughness: 0.45, metalness: 0.5 });
    group.traverse(o => { if (o.isMesh) o.material = m; });
    return group;
}

function fallbackPlane() {
    const mat = new THREE.MeshLambertMaterial({ color: 0x444444 });
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.8, 8), mat);
    body.rotation.x = Math.PI / 2;           // nose along +Z
    g.add(body);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.3), mat));
    return g;
}

function fallbackBomb() {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.5, 8),
        new THREE.MeshLambertMaterial({ color: 0x333333 }));
    mesh.rotation.x = Math.PI / 2;           // nose along +Z
    const g = new THREE.Group();
    g.add(mesh);
    return g;
}

export async function loadAssets() {
    const warnings = [];
    const attempt = (spec, fallback) => loadModel(spec).catch(err => {
        warnings.push(`${err.message} failed to load; using a placeholder`);
        console.warn(err);
        return fallback();
    });
    const [plane, bomb] = await Promise.all([
        attempt(MODELS.plane, fallbackPlane),
        attempt(MODELS.bomb, fallbackBomb),
    ]);
    return { planes: { fighter: fighterFrom(plane) }, bomb: bomb.sc2Tex ? bombFrom(bomb) : bomb, warnings };
}
