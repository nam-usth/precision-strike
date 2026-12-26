// sky-light.js — the light every lit material shares, as shader-chunk patches
// (from Defense of the Dominion's radial-fog.js). Import this before any material
// compiles.
//   - fog measured as horizontal distance from the map's centre, per fragment
//   - soft cloud shadows drifting over everything the sun lights
//   - ambient by which way a surface faces: sky above, dim field bounce below
//   - polished surfaces mirror the sky, for want of an environment map

THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
  varying vec2 vFogXZ;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vec4 _fw = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    _fw = instanceMatrix * _fw;
  #endif
  vFogXZ = ( modelMatrix * _fw ).xz;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying vec2 vFogXZ;
  uniform float fogNear;
  uniform float fogFar;
  // a read at a set mip (GLSL ES 1 has none in a fragment shader: there, a bias, near enough)
  #if __VERSION__ >= 300
    #define NOISE_LOD( t, u, l ) textureLod( t, u, l )
  #else
    #define NOISE_LOD( t, u, l ) texture2D( t, u, l )
  #endif
  uniform sampler2D cloudTex; uniform vec2 shadeDrift; uniform float cloudOn; uniform vec3 skyZen, skyHor;
  // The sun dims in soft irregular patches: two reads of the noise at rotated scales
  // (one read's lattice shows as bands; these have no period in common). World scale: 16 × the original field.
  float cloudShade( vec2 xz ) {
    if ( cloudOn < 0.5 ) return 1.0;
    xz /= 16.0;
    float n = 0.55 * NOISE_LOD( cloudTex, mat2( 0.825, 0.565, -0.565, 0.825 ) * xz / 240.0 + shadeDrift / 240.0, 1.5 ).r
            + 0.45 * NOISE_LOD( cloudTex, mat2( -0.320, 0.947, -0.947, -0.320 ) * xz / 160.0 + shadeDrift.yx / 160.0, 1.5 ).g;
    return 1.0 - 0.24 * smoothstep( 0.47, 0.66, n );
  }
  #ifdef STANDARD
  // What a polished surface mirrors: the sky above, the field below, on a fresnel edge a rough surface shows less of
  vec3 envSpec( vec3 N, vec3 V, vec3 f0, float rough ) {
    vec3 R = inverseTransformDirection( reflect( -V, N ), viewMatrix );
    vec3 sky = R.y >= 0.0 ? mix( skyHor, skyZen, sqrt( R.y ) ) : mix( skyHor, vec3( 0.16, 0.2, 0.1 ) * dot( skyHor, vec3( 0.299, 0.587, 0.114 ) ), min( 1.0, -3.0 * R.y ) );
    return ( f0 + ( max( vec3( 1.0 - rough ), f0 ) - f0 ) * pow( 1.0 - clamp( dot( N, V ), 0.0, 1.0 ), 5.0 ) ) * sky;
  }
  #endif
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, fogFar, length( vFogXZ ) ) );
#endif`;

// the sun (lit first: it casts the shadow) dims under the clouds
{
    const c = THREE.ShaderChunk.lights_fragment_begin, at = c.indexOf('RE_Direct', c.indexOf('directionalLightShadows[ i ]'));
    if (at < 0) console.error('sky-light: the sun loop was not found: no cloud shadows');
    else THREE.ShaderChunk.lights_fragment_begin = c.slice(0, at) + `#ifdef USE_FOG
		if ( UNROLLED_LOOP_INDEX == 0 ) directLight.color *= cloudShade( vFogXZ );
		#endif
		` + c.slice(at);
}
// the ambient by which way a surface faces
{
    const HEMI = 'mix( vec3( 0.6, 0.65, 0.52 ), vec3( 1.05, 1.05, 1.1 ), 0.5 + 0.5 * inverseTransformDirection( N_, viewMatrix ).y )';
    const f = 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );';
    if (!THREE.ShaderChunk.lights_fragment_begin.includes(f)) console.error('sky-light: the ambient was not found');
    THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(f, f + ' irradiance *= ' + HEMI.replace('N_', 'geometry.normal') + ';');
    THREE.ShaderChunk.lights_lambert_vertex = THREE.ShaderChunk.lights_lambert_vertex
        .replace('vIndirectFront += getAmbientLightIrradiance( ambientLightColor );', 'vIndirectFront += getAmbientLightIrradiance( ambientLightColor ) * ' + HEMI.replace('N_', 'geometry.normal') + ';')
        .replace('vIndirectBack += getAmbientLightIrradiance( ambientLightColor );', 'vIndirectBack += getAmbientLightIrradiance( ambientLightColor ) * ' + HEMI.replace('N_', 'backGeometry.normal') + ';');
}
// and a polished surface mirrors the sky
THREE.ShaderChunk.lights_fragment_end += `
#if defined( STANDARD ) && defined( USE_FOG )
	reflectedLight.indirectSpecular += envSpec( geometry.normal, geometry.viewDir, material.specularColor, material.specularRoughness );
#endif
`;

// Fires light what is round them (2026-12-10, owner: "fire VFX more realistic"): up to FIRE_LIGHTS warm point
// lights with no shadow and a falloff to their reach; only what faces a fire takes its light (no wrap: a fire on
// a roof would light the walls below it through the roof edge). Positions in view space (vfx.js gathers the fires
// each frame and fills fireL / fireI just before the scene draws). Per pixel for the standard and phong materials,
// per vertex for lambert (the trees).
export const FIRE_LIGHTS = 8;
THREE.ShaderChunk.lights_pars_begin += `
uniform vec4 fireL[ ${FIRE_LIGHTS} ];    // view-space position, reach (0: none)
uniform float fireI[ ${FIRE_LIGHTS} ];   // intensity (flickering)
vec3 fireIrradiance( vec3 P, vec3 N ) {
	vec3 E = vec3( 0.0 );
	for ( int i = 0; i < ${FIRE_LIGHTS}; i++ ) {
		if ( fireL[ i ].w <= 0.0 ) continue;
		vec3 d = fireL[ i ].xyz - P;
		float r = length( d ), f = clamp( 1.0 - r / fireL[ i ].w, 0.0, 1.0 );
		E += fireI[ i ] * f * sqrt( f ) * max( dot( N, d / max( r, 1e-3 ) ), 0.0 );
	}
	E *= 1.0 / ( 1.0 + 0.55 * E );   // (levels off: pale ground next to many fires went flat yellow-white)
	return E * vec3( 1.0, 0.43, 0.11 );
}
`;
THREE.ShaderChunk.lights_lambert_vertex += `
vLightFront += PI * fireIrradiance( geometry.position, geometry.normal );
#ifdef DOUBLE_SIDED
	vLightBack += PI * fireIrradiance( geometry.position, -geometry.normal );
#endif
`;
THREE.ShaderChunk.lights_fragment_end += `
#if defined( STANDARD ) || defined( PHONG )
	// a fire adds little to what the sun already lights brightly, and all of it in the shade
	reflectedLight.directDiffuse += material.diffuseColor * fireIrradiance( geometry.position, geometry.normal )
		* ( 1.0 - 0.8 * clamp( dot( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3( 0.3, 0.59, 0.11 ) ), 0.0, 1.0 ) );
#endif
`;

// Lit surfaces are clamped at 1 with emission on top, so only emitters go past 1
// in the HDR target and only they bloom; a sunlit roof never does.
THREE.ShaderChunk.emissivemap_pars_fragment += '\n#define LIT_CLAMP';
THREE.ShaderChunk.dithering_fragment = `#ifdef LIT_CLAMP
	gl_FragColor.rgb = min( gl_FragColor.rgb, 1.0 + totalEmissiveRadiance );
#endif
` + THREE.ShaderChunk.dithering_fragment;

// Uniforms every material gets through onBeforeCompile (wrapped, so a material's
// own hook still runs); ones its program lacks are ignored.
export const SKY = {
    cloudTex: { value: null }, shadeDrift: { value: new THREE.Vector2() }, cloudOn: { value: 1 },
    windTime: { value: 0 },   // s (game time mod 2048): the trees' sway (campus.js patchFoliage)
    fireL: { value: Array.from({ length: FIRE_LIGHTS }, () => new THREE.Vector4()) }, fireI: { value: new Array(FIRE_LIGHTS).fill(0) },
    skyZen: { value: new THREE.Color(0.36, 0.5, 0.68) }, skyHor: { value: new THREE.Color(0.62, 0.7, 0.77) },
};
const inject = shader => Object.assign(shader.uniforms, SKY);
Object.defineProperty(THREE.Material.prototype, 'onBeforeCompile', {
    configurable: true,
    get() { return this._ownBeforeCompile || inject; },
    set(fn) { this._ownBeforeCompile = function (shader, renderer) { fn.call(this, shader, renderer); inject(shader); }; },
});
