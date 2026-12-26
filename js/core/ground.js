// ground.js — the terrain, from Defense of the Dominion: a procedural field from
// three tiling maps (assets/textures/ground_*.png, read straight: they are data,
// not pictures), 3D grass in one mesh and chiselled boulders, instanced. No part
// of the field repeats visibly and no mesh detail is involved, so the ground can
// run far past the map into the fog. WORLD: this world is 16 × that game's.
import { SKY } from './sky-light.js';
import { Campus } from './campus.js';

const WORLD = 16;
const GROUND_EXTENT = 9000;    // the plane; everything past the fog is the sky colour anyway
const GRASS_R = 560, TUFTS = 10000;
const CLEARINGS = 8;           // burnt patches the grass stays away from

const flat = new THREE.DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1, THREE.RGBAFormat);
flat.needsUpdate = true;
const noLake = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat);   // (no lake ever boiled: b 0)
noLake.needsUpdate = true;
const U = {
    terrainTex: { value: flat }, grassTex: { value: flat }, soilTex: { value: flat },
    groundHD: { value: 1 }, uTime: { value: 0 },
    uDesert: { value: 0 },   // the theme: 1 desert / badlands, 0 grass (both palettes live in the one shader)
    fieldTint: { value: new THREE.Vector3(1, 1, 1) },   // the field's grass round the campus (_applyTheme)
    uGrassClear: { value: Array.from({ length: CLEARINGS }, () => new THREE.Vector3(0, 0, -1)) },   // x, z, radius
    // the lakes' timetable (Terrain.dryLake): per walking-grid cell r when its water boiled off, g when the water is
    // back, b 1 once it has ever boiled; lakeGrid (x0, z0, 1 / cell), lakeN (nx, nz); uDryT: the game time
    lakeTimes: { value: noLake }, lakeGrid: { value: new THREE.Vector4(0, 0, 1, 0) }, lakeN: { value: new THREE.Vector2(1, 1) },
    uDryT: { value: 0 },
};
// A nuke boils the lakes within its heat (2026-12-10, owner: "the water boils away; then the rest of the lake must
// flow in and fill it"; and a nuke on land boils a lake near it as well). Each water cell of the walking grid within
// r of ground zero boils off as the heat reaches it (DRY_GROW s from the centre out: a mud lakebed shows). Then the
// lake left around the hole pours in: INFLOW_DELAY s after the boiling ends, a front runs from the water that is
// left through the hole at INFLOW_SPEED u/s, along the lake (a Dijkstra over the dried cells from the wet cells
// next to them), so it fills a bay from its mouth. A pond boiled dry all over has nothing to flow in from: it
// refills (rain and ground water) after RAIN_REFILL s. The shader draws the front churning and the water it brings
// silty for a while (CAMPUS_FS).
export const DRY_GROW = 2.5, INFLOW_DELAY = 1.2, INFLOW_SPEED = 7, RAIN_REFILL = 70;
const LAKE_NEVER = -1e9;
// The timetable in the shader: per pixel the four nearest cells' states (dry, churning front, silty), blended
// bilinearly (their times are not: a cell that never boiled has none). The time is jittered ±0.3 s by the noise so
// the front is ragged, not the grid's.
const LAKE_FS = /* glsl */`
vec3 lakeState( vec2 p, float now ) {
  vec2 g = ( p - lakeGrid.xy ) * lakeGrid.z - 0.5, i0 = floor( g ), f = g - i0;
  vec3 acc = vec3( 0.0 );
  for ( int j = 0; j < 2; j++ ) for ( int i = 0; i < 2; i++ ) {
    vec4 T = texture2D( lakeTimes, ( i0 + vec2( float( i ), float( j ) ) + 0.5 ) / lakeN );
    float dry = smoothstep( T.r, T.r + 0.6, now ) * ( 1.0 - smoothstep( T.g - 1.2, T.g, now ) );
    float front = smoothstep( T.g - 0.35, T.g - 0.05, now ) * ( 1.0 - smoothstep( T.g + 0.05, T.g + 0.5, now ) );
    float silt = smoothstep( T.g - 1.0, T.g, now ) * ( 1.0 - smoothstep( T.g, T.g + 18.0, now ) );
    float w = ( i == 0 ? 1.0 - f.x : f.x ) * ( j == 0 ? 1.0 - f.y : f.y );
    acc += w * T.b * vec3( dry, front, silt );
  }
  return acc;
}`;

// Ground themes (key G, through stage.setTheme): the light each returns to the stage. Only colours,
// intensities and the sun's direction change; the field switches with the uDesert uniform.
// Desert: a low sun (30°) from the upper left of the default view, so shadows fall down-right as in
// SC2, and a strong warm ambient, so a shadow on sand is about 0.56 of the lit sand (SC2's f000:
// lit sand (130–150, 100–118, 70–85), shade (68–92, 56–73, 45–56)). Lit flat ground totals about
// (1.44, 1.37, 1.29), shade (0.76, 0.74, 0.72): the desert albedos below are SC2's displayed colours divided by that.
export const THEMES = {
    desert: { sky: 0xb9a78f, fogNear: 900, fogFar: 2600, ambient: [0xa89c8c, 1.0], sun: [0xfff0d8, 1.35],
              fill: [0x6688aa, 0.25], sunDir: [-0.83, 0.50, -0.25] },
    grass: { sky: 0x8fb8d8, fogNear: 900, fogFar: 2600, ambient: [0x99aabb, 0.7], sun: [0xfff4cc, 1.8],
             fill: [0x4488cc, 0.5] },   // (no sunDir: the stage keeps its own sun position)
    // USTH Hoa Lac (campus.js): the export's light — a pale haze and the sun at azimuth −68°, elevation 42°
    campus: { sky: 0xd4e2ea, fogNear: 1100, fogFar: 3400, ambient: [0xb8c4ce, 0.8], sun: [0xfff4e4, 1.45],
              fill: [0x6688aa, 0.3], sunDir: [-0.620, 0.743, 0.251] },
};
export const DEFAULT_THEME = 'campus';
export const THEME_ORDER = ['campus', 'desert', 'grass'];   // key G cycles them
// The sky a polished surface mirrors (sky-light.js), per theme: a warm haze over the desert.
const SKY_TINT = { desert: [[0.52, 0.53, 0.55], [0.74, 0.68, 0.60]], grass: [[0.36, 0.5, 0.68], [0.62, 0.7, 0.77]],
                   campus: [[0.55, 0.68, 0.80], [0.83, 0.88, 0.91]] };

// desertGround(): an SC2 badlands field at xz (world units), after the reference GIF's ground:
//   - stone platforms: smooth light grey slabs with a fine grain and faint broad grey stains, engraved
//     only with long pale arcs in families of near-parallel sweeps (each a pale crest with a soft dark
//     partner on its shaded side, SC2's line work: no polygon seams), and sand blown on near their edges;
//   - a dark cobbled curb round every platform (outer face, top, inner face, a contact shadow);
//   - packed sand around them: an even tan with a fine grain, faint broad patches, sparse pebbles;
//   - darker badland rock patches, bumpy and cracked.
// One platform is a band through the map's centre, laid like the GIF's (lower left to upper right,
// about 100 u wide), so the default view frames a strike on slabs with a curb and sand in sight; noise
// places the rest. wpp: world units per pixel (detail that would alias fades to its mean).
const DESERT_FS = /* glsl */`
uniform float uDesert;
const vec3 D_PLATE = vec3( 0.422, 0.404, 0.392 ), D_SAND = vec3( 0.416, 0.338, 0.251 ), D_ROCK = vec3( 0.223, 0.194, 0.168 ), D_CURB = vec3( 0.235, 0.220, 0.208 ), D_CURB_TOP = vec3( 0.372, 0.348, 0.345 );
const vec3 D_PAD = vec3( 0.205, 0.178, 0.155 ), D_LIP = vec3( 0.47, 0.43, 0.375 ), D_WALL = vec3( 0.15, 0.13, 0.115 );
const vec2 BAND_C = vec2( 7.5, 13.0 ), BAND_D = vec2( 0.866, -0.5 ), BAND_N = vec2( 0.5, 0.866 );
const mat2 ROT4T_ = mat2( 0.545, -0.839, 0.839, 0.545 );
const vec2 SUN2 = vec2( -0.957, -0.288 );   // toward the desert sun, horizontally
vec2 dHash2( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.xx + p3.yz ) * p3.zy );
}
float dHash( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.x + p3.y ) * p3.z );
}
// smooth value noise in -1..1 (quintic: no kinks, so its iso-lines are smooth curves)
float vn( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ), u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
  return 2.0 * mix( mix( dHash( i ), dHash( i + vec2( 1.0, 0.0 ) ), u.x ), mix( dHash( i + vec2( 0.0, 1.0 ) ), dHash( i + vec2( 1.0, 1.0 ) ), u.x ), u.y ) - 1.0;
}
// > 0.5 on a platform: the centre band, and noise platforms elsewhere (about a quarter of the land)
float plateField( vec2 p ) {
  vec2 q = p - BAND_C;
  float wob = vn( p / 110.0 ) * 16.0 + vn( ROT2 * p / 45.0 + 3.1 ) * 3.0;
  float band = 0.5 + ( 50.0 - abs( dot( q, BAND_N ) + wob ) ) / 60.0 - smoothstep( 240.0, 380.0, abs( dot( q, BAND_D ) ) );
  float nz = 0.65 * vn( ROT7 * p / 300.0 + 1.7 ) + 0.35 * vn( ROT8 * p / 110.0 + 7.9 );
  // (no noise platform near the centre band: the default view frames the band, its curbs and the sand)
  return max( band, 0.5 + ( nz - 0.3 ) * 0.8 - 0.8 * ( 1.0 - smoothstep( 200.0, 340.0, length( q ) ) ) );
}
// The stone pad: SC2's dark raised stonework (the reference GIF's upper right), a rounded box in band
// coordinates (u along the band from 92 to 340 u, v across it from -260 to 120 u). Signed distance, > 0 inside.
float padField( vec2 p ) {
  vec2 q = p - BAND_C, d = abs( vec2( dot( q, BAND_D ), dot( q, BAND_N ) ) - vec2( 216.0, -70.0 ) ) - vec2( 124.0, 190.0 ) + 36.0;
  return 36.0 - length( max( d, 0.0 ) ) - min( max( d.x, d.y ), 0.0 ) + 4.0 * vn( p / 70.0 + 12.3 );
}
// Recesses in the pad's top (refine round 5: the judges found the pad a flat, featureless dark plateau; SC2's has sunken
// panels and sand-floored hollows): one per 52 u cell of band coordinates b (u along the band, v across it) in 7 cells of
// 10, a rounded box (half sizes 7-14 x 9-18 u, corner 4-7 u) or a disc (radius 8-13 u), its centre jittered by up to
// 3 u, so it never leaves its cell. Signed distance (u, > 0 inside the hollow); -99 where the cell has none or where it
// would come within 10 u of the pad's lip.
float recessD( vec2 b, vec2 cell ) {
  vec2 h = dHash2( cell + 5.3 ), h2 = dHash2( cell + 27.1 ), h3 = dHash2( cell + 63.7 );
  if ( h.x > 0.7 ) return -99.0;
  vec2 c = ( cell + 0.5 ) * 52.0 + ( h3 - 0.5 ) * 6.0;
  vec2 hs = vec2( mix( 7.0, 14.0, h.y ), mix( 9.0, 18.0, h2.x ) );
  float disc = step( h3.x, 0.35 ), rr = mix( 8.0, 13.0, h2.y ), cr = mix( 4.0, 7.0, h3.y );
  if ( padField( BAND_C + c.x * BAND_D + c.y * BAND_N ) < mix( max( hs.x, hs.y ), rr, disc ) + 10.0 ) return -99.0;
  vec2 d = abs( b - c ) - hs + cr;
  float box = cr - length( max( d, 0.0 ) ) - min( max( d.x, d.y ), 0.0 );
  return mix( box, rr - length( b - c ), disc );
}
// Voronoi slabs of about S u on the plane x: the distance to the nearest border (u), two hashes of the
// cell, and toB, the horizontal direction from inside the cell toward that border.
vec4 slabs( vec2 x, float S, out vec2 toB ) {
  x /= S;
  vec2 n = floor( x ), f = fract( x ), mg = vec2( 0.0 ), mr = vec2( 0.0 );
  float md = 8.0;
  for ( int j = -1; j <= 1; j++ ) for ( int i = -1; i <= 1; i++ ) {
    vec2 g = vec2( float( i ), float( j ) ), r = g + 0.12 + 0.76 * dHash2( n + g ) - f;
    float d = dot( r, r );
    if ( d < md ) { md = d; mr = r; mg = g; }
  }
  md = 8.0; toB = vec2( 1.0, 0.0 );
  vec2 mo = mg;
  for ( int j = -1; j <= 1; j++ ) for ( int i = -1; i <= 1; i++ ) {
    vec2 g = mg + vec2( float( i ), float( j ) ), r = g + 0.12 + 0.76 * dHash2( n + g ) - f, dr = r - mr;
    if ( dot( dr, dr ) > 1e-5 ) {
      vec2 u = normalize( dr );
      float d = dot( 0.5 * ( mr + r ), u );
      if ( d < md ) { md = d; toB = u; mo = g; }
    }
  }
  // w: a hash of that border, the same from both sides (a caller may leave some borders out)
  return vec4( md * S, dHash( n + mg ), dHash( n + mg + 17.0 ), dHash( 2.0 * n + mg + mo + 0.5 ) );
}
// a groove of half width w at distance e (u) from its border: x 1 at the bottom .. 0 at the rim; y how
// much of it a pixel of wpp u resolves (a thinner groove draws one pixel wide and shallower, unaliased)
vec2 groove( float e, float w, float wpp ) {
  float gw = max( w, 1.1 * wpp );
  return vec2( 1.0 - smoothstep( 0.3, 1.0, e / gw ), w / gw );
}
// an engraved line at distance e (u), toL pointing from here toward it: the wall on this side faces
// toL, so it is sunlit when toL points at the sun and in shade when it points away (SC2's thin pale
// line with a dark partner). Returns the albedo factor and the height gradient.
vec3 engrave( float e, vec2 toL, float w, float wpp, float depth ) {
  vec2 gv = groove( e, w, wpp );
  float k = gv.x * gv.y * depth, lit = dot( toL, SUN2 );
  return vec3( 1.0 + k * ( 0.30 * smoothstep( -0.3, 0.5, lit ) - 0.25 * smoothstep( 0.3, -0.5, lit ) - 0.05 ), -toL * ( 0.8 * k ) );
}
// SC2's slab lines (the reference GIF's f000): long, gently curved sweeps that read pale first, with a soft
// dark partner on the side away from the sun, in families of near-parallel lines that run along the band and
// cross the next family at a shallow angle; now and then a short tight "(" arc turned across the band.
// No polygon seams, no hairline cracks.
// One family per 72 u cell (its midpoint in the inner 60 % of the cell):
//   - sweeps (7 in 10): 3-5 concentric pieces of a circle of radius 120-360 u, 10-20 u apart (jittered), each
//     60-150 u long and staggered along the sweep, one in five left out, the family's tangent within 35 deg
//     of the band, so neighbouring families cross at shallow angles;
//   - "(" arcs (3 in 10): 1-2 pieces of a circle of radius 25-70 u, 4.5-7 u apart, 35-80 u long, turned
//     55-125 deg from the band.
// The 3 x 3 cells round p see every family whose midpoint lies within 1.2 cells of p on both axes; a line fades
// out before it reaches that bound, so no line is ever cut. Each line has its own strength (0.55-1).
// The profile across a line, s u from it: a pale crest exp(-1.4 (s/w)^2) of half width w = 0.5 u (+0.32: SC2's
// lines are about 1.3x the slab), and a dark partner 1.6 w off to the shade side, 1.1 w wide (-0.12, about half
// the old grooves' dark wall). A pixel of wpp u widens it to its footprint and dims it by the same factor, so it
// never aliases (far away, on LOW). Albedo only: the sun cannot crush it to black or clip it to white.
// Returns the albedo factor.
float arcFamilies( vec2 p, float wpp ) {
  const float CELL = 72.0, W = 0.5;
  vec2 n = floor( p / CELL );
  float acc = 0.0;
  float gw = max( W, 0.9 * wpp ), amp = W / gw, reach = 3.4 * gw;
  for ( int j = -1; j <= 1; j++ ) for ( int i = -1; i <= 1; i++ ) {
    vec2 cell = n + vec2( float( i ), float( j ) );
    vec2 h = dHash2( cell + 41.7 ), h2 = dHash2( cell + 83.1 ), h3 = dHash2( cell + 19.3 ), h4 = dHash2( cell + 61.9 );
    float tight = step( 0.7, h3.y );
    vec2 M = ( cell + 0.2 + 0.6 * h ) * CELL;                       // the family's midpoint
    float ta = mix( ( h2.x - 0.5 ) * 1.22, 1.5708 + ( h2.x - 0.5 ) * 1.22, tight );   // its tangent, from the band
    float R0 = mix( mix( 120.0, 360.0, h2.y ), mix( 25.0, 70.0, h2.y ), tight );
    vec2 t = mat2( cos( ta ), sin( ta ), -sin( ta ), cos( ta ) ) * BAND_D;
    vec2 nrm = vec2( -t.y, t.x ) * ( h3.x < 0.5 ? -1.0 : 1.0 );     // from M toward the circle's centre
    vec2 v = p - ( M + nrm * R0 );
    float L = max( length( v ), 1e-4 );
    float N = mix( 3.0 + floor( 2.999 * h4.x ), 1.0 + step( 0.5, h4.x ), tight );
    float sp = mix( mix( 10.0, 20.0, h4.y ), mix( 4.5, 7.0, h4.y ), tight );
    float k = clamp( floor( ( L - R0 ) / sp + 0.5 * ( N - 1.0 ) + 0.5 ), 0.0, N - 1.0 );   // the nearest line
    vec2 hk = dHash2( cell * 1.37 + k * 7.13 + 2.9 );
    float Rk = R0 + sp * ( k - 0.5 * ( N - 1.0 ) + 0.4 * ( hk.x - 0.5 ) ), s = L - Rk;
    if ( abs( s ) > reach ) continue;
    // where along the sweep: the signed angle from the midpoint's direction; each line its own length and stagger
    vec2 u = v / L, m = -nrm;
    float a = atan( m.x * u.y - m.y * u.x, dot( m, u ) );
    float hl = 0.5 * mix( mix( 60.0, 150.0, hk.y ), mix( 35.0, 80.0, hk.y ), tight ) / Rk;
    float ph = ( dHash( cell + k * 3.31 + 0.7 ) - 0.5 ) * 0.6 * hl;
    vec2 dm = abs( p - M );
    float hs = dHash( cell + k * 5.71 + 1.3 );                      // the line's strength; one sweep line in five left out
    float f = ( 1.0 - smoothstep( 0.8 * hl, hl, abs( a - ph ) ) ) * mix( 0.55, 1.0, hs ) * max( tight, step( 0.2, fract( hs * 7.3 ) ) )
            * ( 1.0 - smoothstep( 0.9, 1.0, max( dm.x, dm.y ) / ( 1.2 * CELL ) ) );   // (never past the 3 x 3 cells: no cut)
    if ( f <= 0.0 ) continue;
    // the dark partner lies on the side facing away from the sun; where the line runs along the sun it splits
    // faintly to both sides instead of jumping across
    float dt = dot( u, SUN2 ), one = smoothstep( 0.0, 0.4, abs( dt ) ), sh = dt < 0.0 ? 1.0 : -1.0;
    float c = s / gw, d1 = ( s * sh - 1.6 * gw ) / ( 1.1 * gw ), d2 = ( s * sh + 1.6 * gw ) / ( 1.1 * gw );
    float dark = exp( -1.4 * d1 * d1 ) * mix( 0.5, 1.0, one ) + exp( -1.4 * d2 * d2 ) * 0.5 * ( 1.0 - one );
    acc += f * ( 0.32 * exp( -1.4 * c * c ) - 0.12 * dark );
  }
  return 1.0 + amp * clamp( acc, -0.2, 0.35 );
}
Ground desertGround( vec2 p, float wpp ) {
  bool hd = groundHD > 0.5;
  float detail = 1.0 - smoothstep( 0.2, 0.45, wpp );
  // the platform edge: signed distance (u, > 0 inside) and the outward direction, by finite differences
  float f0 = plateField( p ), fx = plateField( p + vec2( 0.7, 0.0 ) ), fz = plateField( p + vec2( 0.0, 0.7 ) );
  vec2 gr = vec2( fx - f0, fz - f0 ) / 0.7;
  float gl = max( length( gr ), 1e-5 ), sd = ( f0 - 0.5 ) / gl;
  vec2 nOut = -gr / gl;
  // shared noise
  vec4 nA = texture2D( terrainTex, ROT1 * p / 170.0 + vec2( 0.37, 0.21 ) );
  vec4 nB = texture2D( terrainTex, ROT3 * p / 46.0 + vec2( 0.11, 0.63 ) );
  vec4 nC = hd ? texture2D( terrainTex, ROT4 * p / 12.0 ) : vec4( 0.5 );
  vec4 gF = hd ? texture2D( soilTex, ROT8 * p / 3.3 ) : vec4( 0.5 );
  vec4 gG = hd ? texture2D( grassTex, ROT6 * p / 1.7 ) : vec4( 0.5 );

  // packed sand: an even warm tan with a fine grain and a few pebbles (SC2's sand is uniform, broken only by ledges
  // and rock shelves). Refine round 4: the broad terms (nA's patches, 40-80 u, and the wind streaks drawn out along
  // the band) are at half their old strength, so they no longer read as soft dark blotches
  vec4 nW = texture2D( terrainTex, ( mat2( 0.866, -0.5, 0.5, 0.866 ) * p ) * vec2( 1.0 / 260.0, 1.0 / 70.0 ) + vec2( 0.53, 0.17 ) );
  float dk = smoothstep( 0.30, 0.95, 0.75 * nA.r + 0.25 * nW.g );
  vec3 sand = D_SAND * ( 0.97 + 0.06 * nA.g ) * ( 1.0 + 0.06 * ( nB.r - 0.5 ) + 0.07 * ( nC.g - 0.5 ) + 0.05 * ( nW.r - 0.5 ) )
            * ( 1.0 + mix( 0.04, 0.16, detail ) * ( gF.r - 0.5 ) + mix( 0.0, 0.10, detail ) * ( gG.g - 0.5 ) );
  sand *= mix( vec3( 1.0, 0.995, 0.99 ), vec3( 0.88, 0.87, 0.88 ), dk );   // (2 % under the old midpoint: the same mean tan)
  // grain (HIGH): value noise at 0.5 and 1.0 u, 1 and 2 GIF px at the sc2 camera, each octave fading out where a
  // pixel spans its cells (no aliasing when zoomed out)
  if ( hd ) sand *= 1.0 + 0.21 * ( 0.5 * vn( ROT2 * p / 0.5 + 7.7 ) * ( 1.0 - smoothstep( 0.2, 0.4, wpp ) )
                                  + 0.5 * vn( ROT3 * p / 1.0 + 1.9 ) * ( 1.0 - smoothstep( 0.4, 0.8, wpp ) ) );
  vec2 pc = floor( p / 1.4 ), po = fract( p / 1.4 ) - 0.2 - 0.6 * dHash2( pc + 3.7 );
  float peb = step( 0.93, dHash( pc ) ) * ( 1.0 - smoothstep( 0.10, 0.18, length( po ) ) ) * detail;
  sand *= 1.0 - 0.22 * peb;
  vec2 gSand = ROT8T * ( gF.ba * 2.0 - 1.0 ) * 0.22 * detail + ROT4T_ * ( nC.ba * 2.0 - 1.0 ) * 0.08;

  // badland rock patches
  float rk = smoothstep( 0.59, 0.67, 0.5 + 0.5 * ( 0.75 * vn( ROT2 * p / 210.0 + 4.4 ) + 0.25 * vn( p / 33.0 ) ) ) * smoothstep( 170.0, 280.0, length( p - BAND_C ) );
  vec3 rock = D_ROCK;
  vec2 gRock = vec2( 0.0 );
  if ( rk > 0.0 ) {   // the Voronoi only where rock shows (no texture fetch or derivative inside the branch)
    vec2 tR;
    vec4 rc = slabs( p + vec2( vn( p / 25.0 ), vn( p / 25.0 + 9.1 ) ) * 7.0, 17.0, tR );
    vec3 eR = engrave( rc.x, tR, 0.4, wpp, 0.75 * step( 0.55, rc.w ) );   // sparse cracks, not cobbles
    rock = D_ROCK * ( 0.82 + 0.36 * nC.r ) * ( 0.9 + 0.2 * nB.g ) * ( 0.96 + 0.08 * rc.y ) * ( 1.0 + 0.2 * ( gF.g - 0.5 ) ) * eR.x;
    gRock = ROT3T * ( nB.ba * 2.0 - 1.0 ) * 0.35 + ROT4T_ * ( nC.ba * 2.0 - 1.0 ) * 0.45 + eR.yz;
  }

  // stone slabs: smooth grey stone, fine grit, faint stains, the arc families, sand blown in at the edge
  float onPlate = smoothstep( 3.0, 3.3, sd );
  vec3 plate = D_PLATE;
  vec2 gPlate = vec2( 0.0 );
  if ( onPlate > 0.0 ) {   // only on a platform (no texture fetch or derivative inside the branch)
    // smooth light grey stone (SC2's slabs show no seams and no blotches): broad soft tone, faint grey stains,
    // fine grit, and the arc families as the only line work
    plate = D_PLATE * ( 0.95 + 0.10 * nA.b ) * ( 1.0 + 0.05 * ( nB.g - 0.5 ) + 0.02 * ( nC.r - 0.5 ) )
          * ( 1.0 + mix( 0.02, 0.05, detail ) * ( gF.g - 0.5 ) + mix( 0.0, 0.06, detail ) * ( gG.r - 0.5 ) );
    plate *= 1.0 - 0.07 * smoothstep( 0.62, 0.9, 0.7 * nA.g + 0.3 * nB.g );   // broad grey stains
    // grit: fine value noise at 0.55 and 1.1 u (SC2's slabs are finely grained, not mottled; the 2.6 u octave is
    // kept faint), each octave fading out where a pixel spans its cells
    if ( hd ) plate *= 1.0 + 0.22 * ( 0.60 * vn( ROT2 * p / 0.55 + 4.3 ) * ( 1.0 - smoothstep( 0.2, 0.4, wpp ) )
                                     + 0.30 * vn( ROT3 * p / 1.1 + 2.9 ) * ( 1.0 - smoothstep( 0.4, 0.8, wpp ) )
                                     + 0.10 * vn( ROT7 * p / 2.6 + 6.1 ) * ( 1.0 - smoothstep( 0.9, 1.8, wpp ) ) );
    // sand blown in near the edge (in broad drifts), and only a trace of it out on the slabs
    float dust = ( 1.0 - smoothstep( 2.0, 30.0, sd ) ) * ( 0.4 + 0.6 * smoothstep( 0.3, 0.8, 0.5 * nA.r + 0.5 * nB.r ) ) + 0.06 * smoothstep( 0.55, 0.85, nA.r );
    plate = mix( plate, sand * 1.04, 0.7 * clamp( dust, 0.0, 1.0 ) ) * arcFamilies( p, wpp );
    gPlate = ROT8T * ( gF.ba * 2.0 - 1.0 ) * 0.07 * detail;
  }

  // the curb, 6 u wide (SC2's: 11-13 GIF px): outer face -2.9..-1.7, top -1.7..2.1, inner groove 2.1..3.1 (u from
  // the edge). Refine round 5 (SC2's curb is a chain of chunky stones standing 1.5-2 u proud of the slabs): the top is
  // cut into blocks of about 4.4 u by the borders of small cells that run across it, with dark joints between them;
  // each block has a chamfer on every edge, lit where that edge faces the sun and shaded opposite (the top's long
  // edges too), on a paler lavender-grey stone, so the curb reads raised instead of painted on
  float onCurb = smoothstep( -3.1, -2.8, sd ) * ( 1.0 - smoothstep( 3.0, 3.3, sd ) );
  vec3 curb = D_CURB;
  vec2 gCurb = vec2( 0.0 );
  if ( onCurb > 0.0 ) {   // only on the curb (no texture fetch or derivative inside the branch)
    vec2 tC;
    vec4 cc = slabs( p, 4.4, tC );
    float across = 1.0 - smoothstep( 0.38, 0.6, abs( dot( tC, nOut ) ) );   // only borders that cut across the curb
    float outer = 1.0 - smoothstep( -1.8, -1.6, sd ), inner = smoothstep( 2.0, 2.2, sd );
    float top = ( 1.0 - outer ) * ( 1.0 - inner );
    float eO = smoothstep( -1.7, -1.45, sd ) * ( 1.0 - smoothstep( -1.15, -0.7, sd ) );   // the top's outer long edge
    float eI = smoothstep( 1.1, 1.55, sd ) * ( 1.0 - smoothstep( 1.8, 2.0, sd ) );        // its inner long edge
    float eB = ( 1.0 - smoothstep( 0.5, 1.0 + 0.5 * wpp, cc.x ) ) * across;              // a block's end (toward tC)
    float lO = dot( nOut, SUN2 ), lB = dot( tC, SUN2 );
    float bev = eO * ( 0.08 + 0.24 * lO ) + eI * ( 0.08 - 0.24 * lO ) + eB * ( 0.06 + 0.26 * lB );
    float joint = ( 1.0 - smoothstep( 0.16, 0.4 + 0.6 * wpp, cc.x ) ) * across * ( 0.45 + 0.55 * min( 1.0, 0.4 / max( wpp, 0.4 ) ) );
    vec3 cTop = D_CURB_TOP * ( 0.9 + 0.2 * nC.r ) * ( 0.88 + 0.24 * cc.y ) * ( 1.0 + 0.12 * ( gF.r - 0.5 ) );
    curb = mix( D_CURB * ( 0.85 + 0.3 * nC.r ) * ( 1.0 - 0.15 * inner ), cTop * ( 1.0 + clamp( bev, -0.22, 0.36 ) ), top )
         * ( 1.0 - 0.62 * joint * top );
    gCurb = -nOut * 1.0 * outer + nOut * 1.2 * inner - tC * ( 0.5 * eB ) + ROT8T * ( gF.ba * 2.0 - 1.0 ) * 0.1 * detail;
  }
  // the curb's foot on the sand: a contact shade all round, a wider shadow where the curb stands between the sun and the sand
  float away = smoothstep( 0.1, -0.7, dot( nOut, SUN2 ) );
  float contact = smoothstep( -6.5 - 5.0 * away, -2.9, sd ) * ( 0.45 + 0.55 * away );
  float contactIn = smoothstep( 3.0, 3.3, sd ) * ( 1.0 - smoothstep( 3.3, 5.0, sd ) );

  vec3 outside = mix( sand, rock, rk );
  // the stone pad: a pale rounded lip 5.5 u wide, a dark wall face just outside it where it faces the camera, a dark
  // slate top (darkest by the lip) with engraved arcs and panel lines
  float m0 = padField( p );
  float onPad = 0.0, onWall = 0.0;
  vec3 pad = D_ROCK;
  vec2 gPad = vec2( 0.0 );
  if ( m0 > -7.0 ) {   // (no texture fetch or derivative inside the branch)
    vec2 mg = vec2( padField( p + vec2( 0.7, 0.0 ) ) - m0, padField( p + vec2( 0.0, 0.7 ) ) - m0 ) / 0.7;
    vec2 mIn = mg / max( length( mg ), 1e-5 );                     // horizontal, pointing into the pad
    float face = smoothstep( -0.1, 0.4, -mIn.y );                  // its outward side faces the camera (+z)
    onPad = smoothstep( -0.3, 0.0, m0 );
    onWall = ( 1.0 - onPad ) * smoothstep( -5.0 * face - 0.3, -5.0 * face, m0 ) * step( 0.05, face );
    float lip = 1.0 - smoothstep( 5.0, 5.6, m0 );
    float roll = smoothstep( 0.0, 2.2, m0 ) * ( 1.0 - smoothstep( 3.2, 5.4, m0 ) );   // the lit crown of the lip
    // engraved arcs on the top: iso-lines of a smooth noise, and long panel lines parallel to the lip
    float a0 = vn( ROT7 * p / 64.0 + 9.4 ), ax = vn( ROT7 * ( p + vec2( 0.5, 0.0 ) ) / 64.0 + 9.4 ), az = vn( ROT7 * ( p + vec2( 0.0, 0.5 ) ) / 64.0 + 9.4 );
    vec2 ag = vec2( ax - a0, az - a0 ) / 0.5;
    float agl = max( length( ag ), 1e-5 );
    vec3 eA = engrave( abs( a0 ) / agl, -sign( a0 ) * ag / agl, 0.6, wpp, 0.9 );
    float pl = abs( mod( m0 - 14.0, 26.0 ) - 13.0 );
    vec3 eP = engrave( pl, mIn * sign( mod( m0 - 14.0, 26.0 ) - 13.0 ), 0.5, wpp, 0.8 * step( 14.0, m0 ) );
    vec3 top = D_PAD * ( 0.80 + 0.40 * nC.r ) * ( 0.9 + 0.2 * nB.g ) * ( 1.0 + 0.14 * ( gF.g - 0.5 ) )
             * mix( 0.72, 1.0, smoothstep( 5.5, 26.0, m0 ) ) * eA.x * eP.x;
    // low-frequency detail (refine round 5): broad lighter and darker stone (two octaves of 30 and 80 u, +-15-20 % at
    // their extremes, zero mean), and each 26 u course between the panel lines its own tone (+-7 %)
    top *= ( 1.0 + 0.24 * clamp( 0.6 * vn( ROT3 * p / 30.0 + 5.5 ) + 0.4 * vn( ROT6 * p / 80.0 + 2.1 ), -0.75, 0.75 ) )
         * ( 1.0 + 0.14 * ( dHash( vec2( floor( ( m0 - 14.0 ) / 26.0 ), 3.7 ) ) - 0.5 ) * step( 14.0, m0 ) );
    vec3 lipC = D_LIP * ( 0.9 + 0.2 * nC.g ) * ( 1.0 + 0.1 * ( gF.r - 0.5 ) ) * ( 0.88 + 0.16 * roll );
    pad = mix( top, lipC, lip );
    gPad = -mIn * ( 1.6 * ( 1.0 - smoothstep( 0.0, 1.6, m0 ) ) - 0.5 * smoothstep( 3.8, 5.5, m0 ) * lip ) + ( eA.yz + eP.yz ) * ( 1.0 - lip )
         + ROT8T * ( gF.ba * 2.0 - 1.0 ) * 0.08 * detail;
    // the recesses: a pale chamfered rim 2.2 u wide, the far inner wall (the one facing the camera, a 4 u deep hollow
    // shows 2.7 u of it), and a floor of drifted sand, shaded where the wall on the sun's side stands between it and the
    // sun (a 4 u wall at 30 deg throws about 7 u of shadow)
    vec2 qb = p - BAND_C, bq = vec2( dot( qb, BAND_D ), dot( qb, BAND_N ) ), rcell = floor( bq / 52.0 );
    float rd = recessD( bq, rcell );
    if ( rd > -2.4 && m0 > 6.0 ) {
      vec2 rg = vec2( recessD( bq + vec2( 0.606, 0.35 ), rcell ) - rd, recessD( bq + vec2( -0.35, 0.606 ), rcell ) - rd ) / 0.7;
      vec2 rIn = rg / max( length( rg ), 1e-5 );                      // horizontal, pointing into the hollow
      float rface = smoothstep( 0.1, 0.5, rIn.y );                     // that wall faces the camera (+z)
      float sh = 1.0 - smoothstep( -1.5, 1.0, recessD( bq + 6.5 * vec2( dot( SUN2, BAND_D ), dot( SUN2, BAND_N ) ), rcell ) );
      vec3 floorC = D_SAND * 0.95 * ( 0.94 + 0.12 * nB.r ) * ( 1.0 + 0.10 * ( gF.r - 0.5 ) ) * mix( 1.0, 0.6, sh );
      vec3 wallC = D_WALL * 1.25 * ( 0.85 + 0.3 * nC.r );
      vec3 rimC = D_LIP * 0.8 * ( 0.9 + 0.2 * nC.g ) * ( 1.0 + 0.18 * smoothstep( -0.3, 0.6, dot( rIn, SUN2 ) ) * smoothstep( -2.4, -1.2, rd ) );
      float inH = smoothstep( -0.15, 0.15, rd ), onW = inH * ( 1.0 - smoothstep( 2.5 * rface, 2.7 * rface + 0.01, rd ) ) * step( 0.05, rface );
      vec3 rc = mix( rimC, mix( floorC, wallC, onW ), inH );
      pad = mix( pad, rc, smoothstep( -2.4, -2.0, rd ) * ( 1.0 - lip ) );
      gPad = mix( gPad, mix( -rIn * 0.5, -rIn * 0.8 * onW, inH ), smoothstep( -2.4, -2.0, rd ) * ( 1.0 - lip ) );
    }
    pad = mix( D_WALL * ( 0.85 + 0.3 * nC.r ) * mix( 0.8, 1.0, smoothstep( -5.0 * face, -0.5, m0 ) ), pad, onPad );
    gPad = mix( mIn * 0.6, gPad, onPad );
  }
  vec2 gOut = mix( gSand, gRock, rk );
  Ground G;
  G.alb = mix( mix( outside * ( 1.0 - 0.42 * contact ), plate * ( 1.0 - 0.15 * contactIn ), onPlate ), curb, onCurb );
  vec2 g = mix( mix( gOut, gPlate, onPlate ), gCurb, onCurb );
  float pk = max( onPad, onWall );
  G.alb = mix( G.alb, pad, pk );
  g = mix( g, gPad, pk );
  G.N = normalize( vec3( -g.x, 1.0, -g.y ) );
  G.dirt = 1.0;
  return G;
}
`;

// ground(): the field at xz (in the original game's units), from the noise at rotated
// scales: tiles of 150 and 36 for the broad layers, 6 for the fine one and 1.3 for a
// speckle, and the detail maps: single blades and pebbles close up, read as clumps from
// afar. Two grass tones in soft patches, soft dirt patches frayed by the blades with a
// darker seam, and a fine slope for the light. Every fine term is zero-mean, so a softer
// read keeps the tone. HD: all layers; SD: the broad layers a mip softer. lod >= 0:
// blurred mips (the grass, coloured from the ground at its root).
const GROUND_FS = /* glsl */`uniform sampler2D terrainTex, grassTex, soilTex;
uniform float groundHD, uTime;
const mat2 ROT1 = mat2( 0.825, 0.565, -0.565, 0.825 ), ROT2 = mat2( -0.320, 0.947, -0.947, -0.320 ), ROT3 = mat2( 0.199, -0.980, 0.980, 0.199 ), ROT4 = mat2( 0.545, 0.839, -0.839, 0.545 );
const mat2 ROT6 = mat2( 0.921, 0.389, -0.389, 0.921 ), ROT7 = mat2( -0.600, 0.800, -0.800, -0.600 ), ROT8 = mat2( 0.309, 0.951, -0.951, 0.309 );
const mat2 ROT3T = mat2( 0.199, 0.980, -0.980, 0.199 ), ROT6T = mat2( 0.921, -0.389, 0.389, 0.921 ), ROT7T = mat2( -0.600, -0.800, 0.800, -0.600 ), ROT8T = mat2( 0.309, -0.951, 0.951, 0.309 );
const vec3 GRASS_LUSH = vec3( .184, .290, .102 ), GRASS_DRY = vec3( .290, .310, .133 ), DIRT_DARK = vec3( .290, .224, .141 ), DIRT_LIGHT = vec3( .431, .353, .227 );
uniform vec3 fieldTint;   // (the field round the campus, _applyTheme: its grass, not its bare earth)
struct Ground { vec3 alb; vec3 N; float dirt; };
Ground ground( vec2 xz, float lod, float wpp ) {
  float detail = 1.0 - smoothstep( 0.004, 0.008, wpp ), soft = 0.5 * ( 1.0 - smoothstep( 0.02, 0.03, wpp ) );
  vec2 u1 = ROT1 * xz / 150.0 + vec2( 0.89, 0.85 ), u2 = ROT2 * xz / 36.0, u3 = ROT3 * xz / 6.0;
  vec4 a, b, c = vec4( 0.5 ), gf = vec4( 0.5 ), gc = vec4( 0.5 ), sf = vec4( 0.5 );
  float s = 0.5;
  bool hd = lod < 0.0 && groundHD > 0.5;
  if ( lod >= 0.0 ) { a = NOISE_LOD( terrainTex, u1, lod ); b = NOISE_LOD( terrainTex, u2, lod ); }
  else if ( hd ) {
    a = texture2D( terrainTex, u1 ); b = texture2D( terrainTex, u2 ); c = texture2D( terrainTex, u3, soft );
    s = texture2D( terrainTex, ROT4 * xz / 0.6 ).r;
    gf = texture2D( grassTex, ROT6 * xz / 0.9 ); gc = texture2D( grassTex, ROT7 * xz / 2.6, soft ); sf = texture2D( soilTex, ROT8 * xz / 3.1 );
  } else { a = texture2D( terrainTex, u1, 1.0 ); b = texture2D( terrainTex, u2, 1.0 ); }
  float blade = ( gf.r - 0.5 ) * mix( 0.3, 1.0, detail ) + ( gc.r - 0.5 ) * mix( 1.0, 0.5, detail );
  float tone = ( gf.g - 0.5 ) * mix( 0.3, 1.0, detail ) + ( gc.g - 0.5 ) * mix( 0.9, 0.3, detail );
  vec3 grass = mix( GRASS_LUSH, GRASS_DRY, smoothstep( 0.36, 0.70, 0.6 * b.g + 0.4 * a.g + ( c.g - 0.5 ) * 0.12 + tone * 0.28 ) )
             * ( 0.8 + 0.4 * a.r ) * ( 1.0 + 0.16 * ( c.r - 0.5 ) ) * ( 1.0 + mix( 0.06, 0.24, detail ) * ( s - 0.5 ) ) * ( 1.0 + 0.55 * blade );
  float dn = a.g * 0.65 + b.r * 0.35;
  float dirt = smoothstep( 0.675, 0.775, dn + ( c.r - 0.5 ) * 0.05 - blade * 0.09 );
  float seam = 0.64 * dirt * ( 1.0 - dirt ) * smoothstep( 0.15, 0.5, smoothstep( 0.675, 0.775, dn ) );
  vec3 soil = mix( DIRT_DARK, DIRT_LIGHT, clamp( 0.5 + ( b.g - 0.5 ) * 1.2 + ( c.r - 0.5 ) * 1.0 + ( sf.g - 0.5 ) * 0.55, 0.0, 1.0 ) ) * ( 0.9 + 0.2 * a.r ) * ( 1.0 + 0.4 * ( sf.r - 0.5 ) );
  Ground G;
  G.alb = mix( grass, soil, dirt ) * ( 1.0 - seam );
  vec2 g = ROT3T * ( c.ba * 2.0 - 1.0 ) * mix( mix( 0.3, 0.45, detail ), 0.75, dirt );
  if ( hd ) {
    vec2 gg = ROT6T * ( gf.ba * 2.0 - 1.0 ) * mix( 0.15, 0.7, detail ) + ROT7T * ( gc.ba * 2.0 - 1.0 ) * mix( 0.4, 0.25, detail );
    g += mix( gg, ROT8T * ( sf.ba * 2.0 - 1.0 ) * mix( 0.35, 0.9, detail ), dirt );
  }
  G.N = normalize( vec3( -g.x, 1.0, -g.y ) );
  G.dirt = dirt;
  return G;
}
${DESERT_FS}`;

// The shared hooks of the ground and the grass: colour and normal from ground()
const hooks = (fs, colour) => fs
    .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${GROUND_FS}`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n${colour}
  diffuseColor.rgb = G.alb;`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize( ( viewMatrix * vec4( G.N, 0.0 ) ).xyz );`);

// The campus slab (campus.glb's ground_campus, its texture baked colours) patched with the field's shading
// (2026-12-10, owner: "realistic grass, water that mirrors the sky"). campusMask (campus.groundMask, the slab's uv):
// r water (blurred: the shore is a ramp), g lawn, b water blurred wide (deep toward the middle of a lake).
//   - lawn: the field's grass (blades, two tones, worn patches, its fine slope) modulates the baked colour, so
//     the campus keeps its own greens at a distance and shows grass close up;
//   - water: the body dark teal (shallow: greener), its own rippled normal from two drifting
//     reads of the noise, the sky (and its clouds) mirrored with a fresnel, a glint of the sun that blooms, a
//     lapping foam line at the shore. The mirror goes in as emission, so it is neither shadowed nor clamped.
const CAMPUS_FS = /* glsl */`
  float wpp = max( length( dFdx( vGroundW.xz ) ), length( dFdy( vGroundW.xz ) ) ) / 16.0;
  vec4 mk = texture2D( campusMask, vUv );
  float wat = smoothstep( 0.40, 0.62, mk.r ), lawn = mk.g * ( 1.0 - wat );
  // boiled dry by a nuke, and the lake flowing back in (lakeTimes): x dry, y the churning front, z silty
  vec3 ls = vec3( 0.0 );
  float lakeJit = ( texture2D( terrainTex, vGroundW.xz / 13.0 ).g - 0.5 ) * 0.6;   // (a mipmapped read: outside the branch)
  if ( mk.r > 0.08 ) ls = lakeState( vGroundW.xz, uDryT + lakeJit );
  float bed = smoothstep( 0.08, 0.45, mk.r ) * ls.x;   // (wider than the water: it covers the texture's pale-blue rim)
  wat *= 1.0 - ls.x;
  Ground G = ground( vGroundW.xz / 16.0, -1.0, wpp );
  vec3 baked = diffuseColor.rgb;
  // the texture's black border, a hair of it along the outline: grass too (the paving that reaches it stays)
  lawn = max( lawn, ( 1.0 - wat ) * ( 1.0 - smoothstep( 0.03, 0.09, mk.a ) ) * ( 1.0 - smoothstep( 0.42, 0.55, dot( baked, vec3( 0.3, 0.6, 0.1 ) ) ) ) );
  // the grass lightens and darkens the baked green, without its hue (per channel, bare earth turned the lawn mauve
  // and the paving's edge pink); its worn patches colour only what the texture has green
  diffuseColor.rgb = mix( baked, baked * mix( 1.0, dot( G.alb, vec3( 0.3, 0.6, 0.1 ) ) / 0.262, 0.8 ), lawn );
  diffuseColor.rgb = mix( diffuseColor.rgb, baked * G.alb / vec3( 0.235, 0.30, 0.118 ), lawn * G.dirt * step( baked.r * 1.1, baked.g ) * 0.8 );
  // toward the slab's edge (mask alpha: 1 from 40 u in) the lawn becomes the field it lies on, along a ragged line
  float slabIn = smoothstep( 0.0, 1.0, mk.a + ( texture2D( terrainTex, vGroundW.xz / 60.0 ).r - 0.5 ) * 0.5 );
  diffuseColor.rgb = mix( diffuseColor.rgb, mix( G.alb * mix( fieldTint, vec3( 0.9 ), G.dirt ), diffuseColor.rgb, slabIn ), lawn );
  // the water's surface: two drifting ripple fields (the noise's slope channels)
  vec2 wq = vGroundW.xz;
  vec2 rg = ( texture2D( terrainTex, ROT1 * wq / 26.0 + vec2( 0.011, 0.004 ) * uTime ).ba * 2.0 - 1.0 ) * 0.09
          + ( texture2D( terrainTex, ROT2 * wq / 7.5 - vec2( 0.004, -0.013 ) * uTime ).ba * 2.0 - 1.0 ) * 0.05;
  // the inflow churns: steeper, faster ripples at its front and while the water it brought settles
  rg += ( texture2D( terrainTex, ROT3 * wq / 4.0 - vec2( 0.05, 0.03 ) * uTime ).ba * 2.0 - 1.0 ) * ( 0.12 * ls.y + 0.03 * ls.z );
  vec3 wN = normalize( vec3( -rg.x, 1.0, -rg.y ) );
  vec3 wV = normalize( cameraPosition - vGroundW );
  vec3 wR = reflect( -wV, wN );
  wR.y = abs( wR.y );
  float wFres = 0.05 + 0.95 * pow( 1.0 - clamp( dot( wN, wV ), 0.0, 1.0 ), 5.0 );
  vec3 wSky = mix( skyHor, skyZen, sqrt( wR.y ) );
  float wCloud = smoothstep( 0.5, 0.78, texture2D( terrainTex, wR.xz / max( wR.y, 0.12 ) * 0.06 + shadeDrift / 480.0 ).g );
  wSky = mix( wSky, vec3( 0.95, 0.96, 0.97 ), 0.55 * wCloud );
  // low in the mirror stand the trees and walls of the far shore (a lake seen from high up was pale milk)
  wSky = mix( vec3( 0.17, 0.24, 0.19 ), wSky, smoothstep( 0.02, 0.30, wR.y ) );
  float deep = smoothstep( 0.55, 0.95, mk.b );
  vec3 body = mix( vec3( 0.10, 0.15, 0.115 ), vec3( 0.035, 0.10, 0.11 ), deep );
  float shore = 1.0 - smoothstep( 0.0, 0.09, abs( mk.r - 0.47 ) );
  float lap = 0.5 + 0.5 * sin( uTime * 1.3 - mk.r * 40.0 + texture2D( terrainTex, wq / 40.0 ).r * 6.0 );
  body = mix( body, vec3( 0.72, 0.76, 0.74 ), shore * lap * 0.35 * smoothstep( 0.4, 0.7, texture2D( terrainTex, wq / 3.0 ).r ) );
  // the water that flowed back in: brown with the lakebed's silt, clearing; white foam where its front breaks
  body = mix( body, vec3( 0.17, 0.135, 0.085 ), 0.75 * ls.z );
  body = mix( body, vec3( 0.78, 0.77, 0.72 ), 0.7 * ls.y * smoothstep( 0.3, 0.7, texture2D( terrainTex, wq / 6.0 + uTime * 0.25 ).r ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, body, wat );
  // the lakebed: wet dark mud, mottled, cracking paler as it dries
  float mn = texture2D( terrainTex, wq / 11.0 ).r, cr = texture2D( terrainTex, ROT3 * wq / 2.3 ).g;
  vec3 mud = mix( vec3( 0.13, 0.105, 0.075 ), vec3( 0.27, 0.22, 0.15 ), smoothstep( 0.3, 0.8, mn ) ) * ( 0.85 + 0.3 * smoothstep( 0.45, 0.6, cr ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, mud, bed );`;

export function patchCampusGround(m, mask) {
    m.extensions = { derivatives: true };
    m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U, { campusMask: { value: mask } });
        sh.vertexShader = 'varying vec3 vGroundW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vGroundW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`);
        sh.fragmentShader = 'varying vec3 vGroundW;\nuniform sampler2D campusMask, lakeTimes;\nuniform vec4 lakeGrid;\nuniform vec2 lakeN;\nuniform float uDryT;\n' + sh.fragmentShader
            .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>
${GROUND_FS}
${LAKE_FS}`)
            .replace('#include <map_fragment>', `#include <map_fragment>
${CAMPUS_FS}`)
            .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  material.specularColor *= 1.0 - lawn;   // (grass has no sheen: it paled the slab against the field)`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix( roughnessFactor, 1.0, wat );   // (the sky in the water is its own, below)`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize( mix( normal, ( viewMatrix * vec4( G.N, 0.0 ) ).xyz, lawn ) );
  normal = normalize( mix( normal, ( viewMatrix * vec4( wN, 0.0 ) ).xyz, wat ) );`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  #if NUM_DIR_LIGHTS > 0
  {
    vec3 wL = inverseTransformDirection( directionalLights[ 0 ].direction, viewMatrix );
    float glint = pow( max( dot( wR, wL ), 0.0 ), 700.0 ) * 9.0 * ( 1.0 - 0.8 * max( ls.y, ls.z ) );   // (silty, churning water: dull)
    totalEmissiveRadiance += wat * ( ( 0.05 + 1.0 * wFres ) * wSky + glint * directionalLights[ 0 ].color * 0.45 );
  }
  #endif`);
    };
    m.customProgramCacheKey = () => 'campus-ground';
    m.needsUpdate = true;
}

function groundMaterial() {
    const m = new THREE.MeshPhongMaterial({ color: 0x2d4a18, specular: 0x080808, shininess: 4 });   // (the colour: unused)
    m.extensions = { derivatives: true };
    m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = 'varying vec3 vGroundW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vGroundW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`);
        // the close-up detail by the pixel's footprint: crisp grass close up, calm where a
        // pixel spans more of the fine layer (no hatching)
        // the open field melts into the haze of the sky with its distance from the campus (measured from the map,
        // not the camera: next to the slab it keeps the slab's clarity in every view); the horizon was a hard line
        sh.fragmentShader = 'varying vec3 vGroundW;\n' + hooks(sh.fragmentShader.replace('#include <fog_fragment>', `#include <fog_fragment>
  #ifdef USE_FOG
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, 0.95 * smoothstep( 450.0, 2300.0, length( vGroundW.xz - vec2( 146.0, -328.0 ) ) ) );
  #endif`), `
  float wpp = max( length( dFdx( vGroundW.xz ) ), length( dFdy( vGroundW.xz ) ) ) / ${WORLD.toFixed(1)};
  Ground G;
  if ( uDesert > 0.5 ) G = desertGround( vGroundW.xz, wpp * ${WORLD.toFixed(1)} );
  else G = ground( vGroundW.xz / ${WORLD.toFixed(1)}, -1.0, wpp );
  G.alb *= mix( fieldTint, vec3( min( 1.0, 0.7 + 0.3 * fieldTint.r ) ), G.dirt );`);
    };
    m.customProgramCacheKey = () => 'ground';
    return m;
}

// Thousands of little tufts of blades, one static mesh. Each vertex carries its tuft's root
// and sway in its normal, its tint and how far up the blade it is in its uv. The wind runs
// through in slow gusts. A blade takes the ground's colour at its root, dark at the root,
// pale at the tip; none on bare earth or where the field has burnt.
function grassMesh() {
    let st = 0x2545f491;
    const rn = () => { st ^= st << 13; st ^= st >>> 17; st ^= st << 5; return (st & 0xffffff) / 16777216; };
    const BLADES = 4, nv = TUFTS * BLADES * 5;
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), UV = new Float32Array(nv * 2), I = new Uint32Array(TUFTS * BLADES * 9);
    let v = 0, ii = 0;
    for (let t = 0; t < TUFTS; t++) {
        const a0 = rn() * 2 * Math.PI, r0 = GRASS_R * Math.sqrt(rn()), rx = Math.cos(a0) * r0, rz = Math.sin(a0) * r0;
        const h0 = (.14 + .16 * rn()) * WORLD, tint = .84 + .32 * rn();
        for (let b = 0; b < BLADES; b++) {
            const a = rn() * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), h = h0 * (.7 + .3 * rn()), lean = (.25 + .5 * rn()) * h, w = (.016 + .012 * rn()) * WORLD;
            const oa = rn() * 2 * Math.PI, od = .08 * rn() * WORLD, bx = rx + Math.cos(oa) * od, bz = rz + Math.sin(oa) * od, i = v;
            const put = (x, y, z, f) => {
                P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z;
                N[v * 3] = rx; N[v * 3 + 1] = .45 * h * f * f; N[v * 3 + 2] = rz;
                UV[v * 2] = tint; UV[v * 2 + 1] = f;
                v++;
            };
            const ml = lean * .35, mw = w * .65;
            put(bx + s * w, 0, bz - c * w, 0);
            put(bx - s * w, 0, bz + c * w, 0);
            put(bx + c * ml + s * mw, .55 * h, bz + s * ml - c * mw, .55);
            put(bx + c * ml - s * mw, .55 * h, bz + s * ml + c * mw, .55);
            put(bx + c * lean, h, bz + s * lean, 1);
            for (const q of [0, 1, 3, 0, 3, 2, 2, 3, 4]) I[ii++] = i + q;
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    const m = new THREE.MeshPhongMaterial({ color: 0x2d4a18, specular: 0x080808, shininess: 4, side: THREE.DoubleSide });
    m.extensions = { derivatives: true };
    m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = `uniform float uTime;\nvarying vec2 vRoot; varying vec2 vTuft;\n` + sh.vertexShader
            .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );')
            .replace('#include <begin_vertex>', `vec2 root = normal.xz;
  vec2 rootG = root / ${WORLD.toFixed(1)};
  float gust = 0.65 + 0.35 * sin( dot( rootG, vec2( 0.21, 0.13 ) ) + uTime * 1.3 ) + 0.2 * sin( dot( rootG, vec2( -0.43, 0.57 ) ) + uTime * 2.9 );
  vec3 transformed = position;
  transformed.xz += vec2( 0.8, 0.6 ) * ( gust * normal.y );
  vRoot = root; vTuft = uv;`);
        sh.fragmentShader = `varying vec2 vRoot; varying vec2 vTuft;\nuniform vec3 uGrassClear[ ${CLEARINGS} ];\n` + hooks(sh.fragmentShader, `
  Ground G = ground( vRoot / ${WORLD.toFixed(1)}, 1.5, 1.0 );
  if ( G.dirt > 0.3 ) discard;
  for ( int i = 0; i < ${CLEARINGS}; i++ ) if ( distance( vRoot, uGrassClear[ i ].xy ) < uGrassClear[ i ].z ) discard;
  G.alb *= mix( 0.62, 1.32, vTuft.y ) * vTuft.x;`);
    };
    m.customProgramCacheKey = () => 'tuft';
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    return mesh;
}

// Three rock shapes, each a sphere chiselled by random planes into faces that meet in
// ridges. A corner's normal averages the faces round it within 40°: smooth across a face,
// a crease along a ridge.
export function rockGeometry(k) {
    let st = Math.imul(0x5bd1e995, k + 1);
    const rn = () => { st ^= st << 13; st ^= st >>> 17; st ^= st << 5; return (st & 0xffffff) / 16777216; };
    const cuts = [];
    for (let i = 0; i < 16; i++) {
        const y = 2 * rn() - 1, a = rn() * 2 * Math.PI, h = Math.sqrt(1 - y * y), d = .62 + .33 * rn();
        cuts.push([Math.cos(a) * h, y, Math.sin(a) * h, d]);
    }
    const s1 = rn() * 6.28, s2 = rn() * 6.28, g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, n = p.count;
    const d = new THREE.Vector3(), corners = new Map();
    for (let i = 0; i < n; i++) {
        d.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
        const key = `${Math.round(d.x * 2000)},${Math.round(d.y * 2000)},${Math.round(d.z * 2000)}`;
        (corners.get(key) || corners.set(key, []).get(key)).push(i);
        let rad = 1;
        for (const c of cuts) { const dc = d.x * c[0] + d.y * c[1] + d.z * c[2]; if (dc > .05) rad = Math.min(rad, c[3] / dc); }
        rad *= 1 + .045 * Math.sin(3.1 * d.x + s1) * Math.sin(2.7 * d.y + s2) + .025 * Math.sin(7.3 * d.z + s2) * Math.sin(6.1 * d.x + s1);
        p.setXYZ(i, d.x * rad, Math.min(d.y * rad, .55) * .68, d.z * rad * .85);   // a flattish top
    }
    g.computeVertexNormals();
    const N = g.attributes.normal, faces = N.array.slice(), out = new THREE.Vector3();
    for (const list of corners.values())
        for (const i of list) {
            out.set(0, 0, 0);
            for (const j of list)
                if (faces[i * 3] * faces[j * 3] + faces[i * 3 + 1] * faces[j * 3 + 1] + faces[i * 3 + 2] * faces[j * 3 + 2] > .766) { out.x += faces[j * 3]; out.y += faces[j * 3 + 1]; out.z += faces[j * 3 + 2]; }
            out.normalize();
            N.setXYZ(i, out.x, out.y, out.z);
        }
    return g;
}

// Stone: the ground's maps projected on three axes. Mottled, grainy, faintly banded, a
// chipped surface, lichen on the faces turned up, darker at the foot where the earth is damp.
export function stoneMaterial(instanced, lichen) {
    const m = new THREE.MeshPhongMaterial({ specular: 0x0a0a0a, shininess: 8 });
    m.extensions = { derivatives: true };
    m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U);
        const inst = instanced ? 'instanceMatrix * ' : '';
        sh.vertexShader = 'varying vec3 vGroundW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vGroundW = ( modelMatrix * ${inst}vec4( transformed, 1.0 ) ).xyz;`);
        sh.fragmentShader = 'varying vec3 vGroundW;\n' + sh.fragmentShader
            .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${GROUND_FS}`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  vec3 Nw = inverseTransformDirection( normal, viewMatrix );
  if ( groundHD > 0.5 ) {
    vec3 G_ = vGroundW / ${WORLD.toFixed(1)};
    vec3 w = Nw * Nw; w *= w; w /= w.x + w.y + w.z;
    vec2 u1 = G_.zy, u2 = G_.xz, u3 = G_.xy;
    vec4 t = texture2D( terrainTex, u1 / 2.3 ) * w.x + texture2D( terrainTex, u2 / 2.3 ) * w.y + texture2D( terrainTex, u3 / 2.3 ) * w.z;
    vec4 f1 = texture2D( soilTex, u1 / 1.4 ), f2 = texture2D( soilTex, u2 / 1.4 ), f3 = texture2D( soilTex, u3 / 1.4 );
    float grain = f1.r * w.x + f2.r * w.y + f3.r * w.z;
    vec3 stone = diffuseColor.rgb * ( 0.62 + 0.76 * t.r ) * ( 1.0 + 0.55 * ( grain - 0.5 ) ) * ( 1.0 + 0.09 * sin( G_.y * 17.0 + t.g * 6.0 ) );
    float mo = ${lichen ? 'smoothstep( 0.62, 0.92, Nw.y + ( t.g - 0.5 ) * 1.3 ) * 0.6' : '0.0'};
    diffuseColor.rgb = mix( stone, mix( GRASS_DRY * ( 0.55 + 0.7 * t.r ), D_SAND * ( 0.8 + 0.5 * t.r ), uDesert ), mo ) * mix( 0.55, 1.0, smoothstep( 0.0, 0.32, G_.y ) );
    Nw = normalize( Nw - 0.7 * ( ( vec3( 0.0, f1.a, f1.b ) - vec3( 0.0, 0.5, 0.5 ) ) * w.x + ( vec3( f2.b, 0.0, f2.a ) - vec3( 0.5, 0.0, 0.5 ) ) * w.y + ( vec3( f3.b, f3.a, 0.0 ) - vec3( 0.5, 0.5, 0.0 ) ) * w.z ) );
    normal = normalize( ( viewMatrix * vec4( Nw, 0.0 ) ).xyz );
  }`);
    };
    m.customProgramCacheKey = () => `stone${instanced ? 'I' : ''}${lichen ? 'L' : ''}`;
    return m;
}

// Building material: a fresh one per call (no building uses it since the ability rework; kept exported).
export const concreteMaterial = color => {
    const m = new THREE.MeshPhongMaterial({ color, specular: 0x0a0a0a, shininess: 6 });
    m.extensions = { derivatives: true };
    m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = 'varying vec3 vGroundW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vGroundW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`);
        sh.fragmentShader = 'varying vec3 vGroundW;\n' + sh.fragmentShader
            .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${GROUND_FS}`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  vec3 Nw = inverseTransformDirection( normal, viewMatrix );
  vec3 w = Nw * Nw; w *= w; w /= w.x + w.y + w.z;
  vec3 P = vGroundW;
  vec4 t = texture2D( terrainTex, P.zy / 90.0 ) * w.x + texture2D( terrainTex, P.xz / 90.0 ) * w.y + texture2D( terrainTex, P.xy / 90.0 ) * w.z;
  vec3 wall = diffuseColor.rgb * ( 0.84 + 0.32 * t.r );
  if ( abs( Nw.y ) < 0.5 ) {
    // rows of windows; a pixel that spans several blends to their mean instead of shimmering
    vec2 q = vec2( abs( Nw.x ) > abs( Nw.z ) ? P.z : P.x, P.y ) / vec2( 6.5, 8.0 );
    vec2 f = abs( fract( q ) - 0.5 ), fw = fwidth( q );
    float win = ( 1.0 - smoothstep( 0.27 - fw.x, 0.27 + fw.x, f.x ) ) * ( 1.0 - smoothstep( 0.2 - fw.y, 0.2 + fw.y, f.y ) );
    win = mix( win, 0.22, smoothstep( 0.3, 0.8, max( fw.x, fw.y ) ) );
    wall = mix( wall, vec3( 0.05, 0.07, 0.1 ), win * 0.85 );
    wall *= mix( 0.62, 1.0, smoothstep( 0.0, 7.0, P.y ) );   // grimy at the foot
  } else wall *= 0.72;                                       // tar on the roof
  diffuseColor.rgb = wall;`);
    };
    m.customProgramCacheKey = () => 'concrete';
    return m;
};

export class Terrain {
    constructor(scene, renderer, mapSize) {
        for (const [u, file] of [['terrainTex', 'ground_noise'], ['grassTex', 'ground_grass'], ['soilTex', 'ground_soil']])
            new THREE.TextureLoader().load(`assets/textures/${file}.png?v=1`, t => {
                t.wrapS = t.wrapT = THREE.RepeatWrapping;
                t.flipY = false;
                t.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy());
                t.needsUpdate = true;
                U[u].value = t;
                if (u === 'terrainTex') SKY.cloudTex.value = t;
            }, undefined, () => console.warn(`Ground map ${file}.png did not load: the field stays plain`));

        const geo = new THREE.PlaneGeometry(GROUND_EXTENT, GROUND_EXTENT).rotateX(-Math.PI / 2);
        this.mesh = new THREE.Mesh(geo, groundMaterial());
        this.mesh.receiveShadow = true;
        scene.add(this.mesh);

        this.grass = grassMesh();
        scene.add(this.grass);

        // the edge of the map you can call strikes on
        const h = mapSize / 2;
        const border = new THREE.LineLoop(
            new THREE.BufferGeometry().setFromPoints([[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, z]) => new THREE.Vector3(x, 0.4, z))),
            new THREE.LineBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.35, depthWrite: false }));
        scene.add(border);
        this.border = border;
        this._scene = scene;
        this._mapSize = mapSize;
        this._rocks = [];
        this.campus = new Campus(scene, renderer);   // loads in the background; campus.ready says how it went
        this.campus.ready.then(ok => { if (ok && this.campus.groundMesh) patchCampusGround(this.campus.groundMesh.material, this.campus.groundMask); });
        this.theme = 'grass';   // until setTheme(); the stage applies DEFAULT_THEME right after construction
        this._hi = true;
    }

    // Clusters of rocks scattered over the map, clear of `avoid` ({x,z,r}).
    addRocks(avoid) {
        const geos = [0, 1, 2].map(rockGeometry);
        const COL = [0x4a3f32, 0x423e39, 0x534735], rocks = [[], [], []], o = new THREE.Object3D();
        const rock = (x, z, s) => {
            const k = Math.min(2, Math.floor(Math.random() * 3));
            o.position.set(x, .42 * s, z);
            o.rotation.set((Math.random() - .5) * .5, Math.random() * 2 * Math.PI, (Math.random() - .5) * .5);
            o.scale.setScalar(s);
            o.updateMatrix();
            rocks[k].push([o.matrix.clone(), new THREE.Color(COL[k]).multiplyScalar(.9 + .2 * Math.random())]);
        };
        const R = this._mapSize * 0.75;
        for (let i = 0, placed = 0; i < 400 && placed < 36; i++) {
            const cx = (Math.random() - .5) * 2 * R, cz = (Math.random() - .5) * 2 * R;
            if (avoid.some(a => Math.hypot(a.x - cx, a.z - cz) < a.r + 34)) continue;
            placed++;
            rock(cx, cz, (.55 + .3 * Math.random()) * WORLD);
            for (let j = 0, n = 2 + (Math.random() < .5); j < n; j++) {
                const b = Math.random() * 2 * Math.PI, d = (.5 + .5 * Math.random()) * WORLD;
                rock(cx + Math.cos(b) * d, cz + Math.sin(b) * d, (.18 + .22 * Math.random()) * WORLD);
            }
        }
        const mat = stoneMaterial(true, true);
        rocks.forEach((list, k) => {
            if (!list.length) return;
            const im = new THREE.InstancedMesh(geos[k], mat, list.length);
            list.forEach(([m, c], i) => { im.setMatrixAt(i, m); im.setColorAt(i, c); });
            im.castShadow = im.receiveShadow = true;
            im.visible = this.theme !== 'campus';
            this._scene.add(im);
            this._rocks.push(im);
        });
    }

    // Move the edge line to the playable zone { x0, x1, z0, z1 }.
    setBorder(z) {
        const p = this.border.geometry.attributes.position;
        [[z.x0, z.z0], [z.x1, z.z0], [z.x1, z.z1], [z.x0, z.z1]].forEach(([x, w], i) => p.setXYZ(i, x, 0.4, w));
        p.needsUpdate = true;
        this.border.geometry.computeBoundingSphere();
    }

    // The campus's trees, clear of `avoid` (the army's posts): see Campus.plantTrees.
    plantCampusTrees(avoid) { return this.campus.plantTrees(avoid); }

    // A frame's values: the wind and the clouds (game seconds), the burnt patches.
    update(time, decals) {
        U.uTime.value = time % 2048;
        const dx = 1.1 * time, dz = .45 * time;
        SKY.shadeDrift.value.set(dx % 480, dz % 480);
        SKY.windTime.value = time % 2048;
        U.uDryT.value = time;
        let n = 0;
        for (const d of decals.items) {
            if (!d.mesh.visible || n >= CLEARINGS || d.u.uBurn.value <= 0) continue;
            U.uGrassClear.value[n++].set(d.mesh.position.x, d.mesh.position.z, 25 * Math.min(1, d.u.uAge.value / 0.7));
        }
        for (; n < CLEARINGS; n++) U.uGrassClear.value[n].z = -1;
    }

    // The lakes' timetable over the campus's walking grid (made on the first boil): T per cell [boiled at, water
    // back at, ever boiled, 0], a float texture of it for the shader. null without the campus.
    _lakeInit() {
        if (this._lake !== undefined) return this._lake;
        const c = this.campus;
        if (!c?.nav || !c.water) return (this._lake = null);   // (wetAny: the lakes and the small pools)
        const nav = c.nav, n = nav.nx * nav.nz, T = new Float32Array(n * 4);
        for (let k = 0; k < n; k++) { T[k * 4] = LAKE_NEVER; T[k * 4 + 1] = LAKE_NEVER; }
        const tex = new THREE.DataTexture(T, nav.nx, nav.nz, THREE.RGBAFormat, THREE.FloatType);
        tex.magFilter = tex.minFilter = THREE.NearestFilter;
        tex.needsUpdate = true;
        U.lakeTimes.value = tex;
        U.lakeGrid.value.set(nav.x0, nav.z0, 1 / nav.cell, 0);
        U.lakeN.value.set(nav.nx, nav.nz);
        return (this._lake = { nav, water: c.wetAny || c.water, T, tex });
    }

    // A nuke's heat boils the lake water within r of (x, z) (ground zero may be on land) at game time t0, and the
    // lake left around it flows back in (see INFLOW_SPEED). Returns how many cells boiled (0: no water near).
    dryLake(x, z, r, t0) {
        const L = this._lakeInit();
        if (!L) return 0;
        const { nav, water, T } = L, nx = nav.nx, nz = nav.nz, cell = nav.cell, c = { x: 0, z: 0 };
        const dryAt = (k, t) => T[k * 4 + 2] > 0 && T[k * 4] <= t && t < T[k * 4 + 1];
        const nbrs = (k, f) => {
            const i = k % nx, j = (k - i) / nx;
            for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
                if (!di && !dj) continue;
                const ii = i + di, jj = j + dj;
                if (ii >= 0 && jj >= 0 && ii < nx && jj < nz) f(jj * nx + ii, di && dj ? Math.SQRT2 * cell : cell);
            }
        };
        // the water that boils: centre first, the edge DRY_GROW s later
        const boil = new Map();
        const i0 = Math.max(0, Math.floor((x - r - nav.x0) / cell)), i1 = Math.min(nx - 1, Math.floor((x + r - nav.x0) / cell));
        const j0 = Math.max(0, Math.floor((z - r - nav.z0) / cell)), j1 = Math.min(nz - 1, Math.floor((z + r - nav.z0) / cell));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const k = j * nx + i;
            if (!water[k]) continue;
            nav.centre(k, c);
            const d = Math.hypot(c.x - x, c.z - z);
            if (d <= r) boil.set(k, t0 + DRY_GROW * d / r);
        }
        if (!boil.size) return 0;
        // the inflow: from the wet water next to the hole, through the hole (Dijkstra, distances in u)
        const tIn = t0 + DRY_GROW + INFLOW_DELAY, dist = new Map(), heap = [];
        const push = (d, k) => {
            heap.push([d, k]);
            for (let a = heap.length - 1; a > 0;) { const p = (a - 1) >> 1; if (heap[p][0] <= heap[a][0]) break; [heap[p], heap[a]] = [heap[a], heap[p]]; a = p; }
        };
        const pop = () => {
            const top = heap[0], last = heap.pop();
            if (heap.length) {
                heap[0] = last;
                for (let a = 0; ;) {
                    const l = 2 * a + 1, rr = l + 1;
                    let m = a;
                    if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
                    if (rr < heap.length && heap[rr][0] < heap[m][0]) m = rr;
                    if (m === a) break;
                    [heap[m], heap[a]] = [heap[a], heap[m]]; a = m;
                }
            }
            return top;
        };
        for (const k of boil.keys()) nbrs(k, (q, w) => {
            if (!boil.has(q) && water[q] && !dryAt(q, tIn) && w < (dist.get(k) ?? Infinity)) { dist.set(k, w); push(w, k); }
        });
        while (heap.length) {
            const [d, k] = pop();
            if (d > dist.get(k)) continue;
            nbrs(k, (q, w) => {
                if (!boil.has(q) || d + w >= (dist.get(q) ?? Infinity)) return;
                dist.set(q, d + w); push(d + w, q);
            });
        }
        // the timetable (a cell still dry from an earlier blast keeps its boil time and is back no sooner)
        const set = (k, tb, tg) => {
            const o = k * 4, was = dryAt(k, t0);
            T[o] = was ? T[o] : tb;
            T[o + 1] = Math.max(was ? T[o + 1] : -Infinity, tg);
            T[o + 2] = 1;
        };
        for (const [k, tb] of boil) {
            const d = dist.get(k);
            set(k, tb, Math.max(tb + 0.6, d === undefined ? t0 + DRY_GROW + RAIN_REFILL : tIn + d / INFLOW_SPEED));
        }
        // the shore: two rings of land cells round the boiled water take its times (the slab's water, blurred,
        // runs a little past the grid's water cells)
        let ring = [...boil.keys()];
        for (let pass = 0; pass < 2; pass++) {
            const next = new Set();
            for (const k of ring) nbrs(k, q => {
                if (water[q] || boil.has(q) || next.has(q)) return;
                const o = k * 4;
                set(q, T[o], T[o + 1]);
                next.add(q);
            });
            for (const q of next) boil.set(q, T[q * 4]);
            ring = next;
        }
        L.tex.needsUpdate = true;
        return boil.size;
    }

    // Is (x, z) a boiled-dry lakebed at game time t?
    isDry(x, z, t) {
        const L = this._lake;
        if (!L) return false;
        const k = L.nav.index(x, z), o = k * 4;
        return k >= 0 && L.T[o + 2] > 0 && L.T[o] <= t && t < L.T[o + 1];
    }

    setQuality(hi) {
        this._hi = !!hi;
        U.groundHD.value = hi ? 1 : 0;
        this._applyTheme();
    }

    // Ground theme: 'desert' or 'grass'. Returns that theme's light for the stage (a copy), or null when
    // there is no such theme. Uniforms and visibility only: nothing is created and nothing recompiles.
    setTheme(name) {
        const th = THEMES[name];
        if (!th) return null;
        this.theme = name;
        this._applyTheme();
        return { ...th, ambient: [...th.ambient], sun: [...th.sun], fill: [...th.fill], ...(th.sunDir ? { sunDir: [...th.sunDir] } : {}) };
    }

    _applyTheme() {
        const desert = this.theme === 'desert', campus = this.theme === 'campus';
        U.uDesert.value = desert ? 1 : 0;
        // round the campus the field takes the tone of the slab's own lawn (it was a neon green next to it), and
        // the edge line goes: it ran out over the field, where no strike can be called, and read as a stray line
        if (campus) U.fieldTint.value.set(0.80, 0.84, 1.05); else U.fieldTint.value.set(1, 1, 1);
        this.border.visible = !campus;
        // the campus brings its own ground, trees and buildings: the procedural field, grass and rocks go
        // the campus brings its own ground, but the field runs on past its slab, in place of a plain colour: just
        // under it, drawn after it and pushed back in depth (polygon offset), so the depth test drops every pixel
        // of the field the slab covers before its (costly) shader runs. (Drawn first with no depth write, it was
        // shaded under the whole campus and then painted over.)
        const m = this.mesh.material;
        this.mesh.visible = true;
        this.mesh.position.y = campus ? -0.4 : 0;
        this.mesh.renderOrder = campus ? 1 : 0;
        m.polygonOffset = campus;
        m.polygonOffsetFactor = campus ? 2 : 0;
        m.polygonOffsetUnits = campus ? 8 : 0;
        for (const r of this._rocks) r.visible = !campus;
        this.campus.setVisible(campus);
        this.grass.visible = this._hi && !desert && !campus;    // SC2's badlands have no grass
        SKY.cloudOn.value = this._hi && !desert ? 1 : 0;   // nor drifting cloud shadows
        const [zen, hor] = SKY_TINT[this.theme] || SKY_TINT.grass;
        SKY.skyZen.value.setRGB(...zen); SKY.skyHor.value.setRGB(...hor);
    }
}
