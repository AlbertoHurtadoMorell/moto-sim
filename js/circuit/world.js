// Builds everything outside the car: road, kerbs, ground, barriers, stands, pit building, trees, hills, sky.
import * as THREE from '../../lib/three.module.min.js';
import { MeshBuilder, canvasTex, noiseTexture, rand, strut, merge, tint, at, split } from './geo.js';
import { Carpet, kerbPaint, kerbShape } from './verge.js';
import { Props } from './props.js';

import { alive, person, peopleTex } from './people.js';
import { NOW, SUN, HAZE, GLOW } from './look.js';
export { SUN, HAZE };
const GROUND = 5;                                                      // the ground itself, for the picture of its shade
export const MIRROR = 1;                                               // layer also drawn in the mirrors

// Shared by everything outdoors: noise, drifting cloud shadows by day, the reach of the floodlights by night, and how wet it is.
export const COMMON = `
uniform sampler2D uNoise,uLit; uniform float uTime,uNight,uWet,uShade,uLine; uniform vec4 uLB,uBox; uniform vec3 uSH[9]; varying vec3 vW;
vec3 skyLight(vec3 n){ return max(vec3(0.),uSH[0]+uSH[1]*n.y+uSH[2]*n.z+uSH[3]*n.x+uSH[4]*(n.x*n.y)+uSH[5]*(n.y*n.z)+uSH[6]*(3.*n.z*n.z-1.)+uSH[7]*(n.x*n.z)+uSH[8]*(n.x*n.x-n.y*n.y)); }
vec3 cloudShade(vec2 p){ if(uNight>.5){ vec3 l=texture2D(uLit,(p-uLB.xy)*uLB.zw).rgb; return l*l*1.55; } float c=texture2D(uNoise,p*.00055+vec2(uTime*.0011,uTime*.0006)).g; return vec3(mix(1.-uShade,1.,smoothstep(.34,.56,c))); }
// The ground also knows the shade of whatever stands on it beyond the reach of the moving shadow map: see farShade.
vec3 groundShade(vec2 p){ vec3 l=cloudShade(p); if(uNight<.5&&uBox.w>.01) l*=mix(1.,texture2D(uLit,(p-uLB.xy)*uLB.zw).r,uBox.w*smoothstep(uBox.z*.82,uBox.z,distance(p,uBox.xy))); return l; }
float puddle(vec2 p){ return smoothstep(.50,.66,texture2D(uNoise,p*.021).g*.62+texture2D(uNoise,p*.083).b*.38); }`;

/** Sun-bleached, rain-streaked surfaces: nothing outdoors is one flat colour. */
export const aged = (u, mat, k = 1) => patch(mat, u, '', '', '', `#include <map_fragment>
  { vec4 a0=texture2D(uNoise,vec2((vW.x+vW.z)*.09,vW.y*.011)), a1=texture2D(uNoise,vW.xz*.031+vW.y*.05), a2=texture2D(uNoise,vec2(vW.x+vW.z,vW.y)*.6); diffuseColor.rgb*=mix(vec3(1.),(.80+.32*a0.b)*(.86+.26*a1.g)*(.93+.14*a2.r)*vec3(1.01,1.,.985),${k.toFixed(2)})*cloudShade(vW.xz)*(1.-.22*uWet);${mat.vertexColors && k === 1 ? `
    // Plain walls and slabs: cast panels with dark joints, rain streaks from the top edges and a fine grain.
    vec3 fn=normalize(cross(dFdx(vW),dFdy(vW))); vec2 q=abs(fn.y)>.7?vW.xz:vec2(abs(fn.x)>abs(fn.z)?vW.z:vW.x,vW.y); vec2 f=fract(q/vec2(2.6,1.3)), w=fwidth(q)/vec2(2.6,1.3)*.8+.004; float jn=max(1.-smoothstep(.004,.004+w.x,min(f.x,1.-f.x)),1.-smoothstep(.008,.008+w.y,min(f.y,1.-f.y)))*(1.-smoothstep(.06,.3,max(w.x,w.y)));
    float pn=texture2D(uNoise,(floor(q/vec2(2.6,1.3))+.5)/61.).g, rn=texture2D(uNoise,vec2(q.x*.31,vW.y*.022)).b, gn=texture2D(uNoise,q*1.9).r; diffuseColor.rgb*=(1.-.42*jn)*(.86+.24*pn)*(1.-.34*smoothstep(.52,.8,rn)*(1.-abs(fn.y)))*(.9+.2*gn);` : ''} }`);
export function patch(mat, uniforms, vertHead, vertBody, fragHead, color, rough, bump) {
  // Two materials with different words in them must never share one compiled program.
  let id = 5381; for (const t of [vertHead, vertBody, fragHead, color, rough, bump]) { const q = t || '-'; for (let i = 0; i < q.length; i++) id = (id * 33 ^ q.charCodeAt(i)) >>> 0; } mat.customProgramCacheKey = () => id.toString(36) + mat.onBeforeCompile.toString().length;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${vertHead}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;\n${vertBody}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}\n${fragHead}`).replace('#include <map_fragment>', color);
    if (s.fragmentShader.includes('#define LAMBERT')) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nirradiance+=skyLight(inverseTransformDirection(normal,viewMatrix));');
    if (bump) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', bump);
    if (rough) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', rough);
  };
  mat.userData.sky = 1; return mat;
}
/** The light of the sky for a plain material that has nothing else special: without it, whatever stands in the shade is black. */
function skyLit(mat, u) {
  const own = Object.hasOwn(mat, 'onBeforeCompile') ? mat.onBeforeCompile : null; patch(mat, u, '', '', '', '#include <map_fragment>\ndiffuseColor.rgb*=cloudShade(vW.xz);'); if (!own) return;
  const sky = mat.onBeforeCompile, key = mat.customProgramCacheKey; mat.onBeforeCompile = (s, r) => { own(s, r); sky(s, r); }; mat.customProgramCacheKey = () => key() + 'x' + own.toString().length;
}

const WOODS = { med: { pic: 'med', w: [.849, 1.19, .515, .92], h: [15, 9, 13, 14] }, forest: { pic: 'forest', w: [.515, .515, .756, .578], h: [25, 27, 23, 19] }, park: { pic: 'park', w: [1.12, .756, .95, .706], h: [21, 25, 19, 22] }, tropic: { pic: 'tropic', w: [1.3, .6, .515, 1.5], h: [15, 24, 17, 4] }, palms: { pic: 'palms', w: [.7, .708, .515, 1.1], h: [10, 8.5, 15, 7] } };
export { WOODS };

/** Leaves the strength of the water's mirror in the alpha channel; the picture is reflected there afterwards, see view.js. Without that pass the sky alone is reflected. */
export function mirrorWet(mat, amount) {
  const was = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { was?.call(mat, s, r); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float wm=clamp(${amount},0.,1.); { vec3 nv=normalize(vViewPosition); float fz=.025+.975*pow(1.-clamp(dot(normalize(normal),nv),0.,1.),5.); ${mat.isMeshStandardMaterial ? 'if(uSSR>.5&&wm>.01) outgoingLight-=(reflectedLight.indirectSpecular)*min(1.,wm*1.6);' : ''} wm*=fz; } outgoingLight=max(outgoingLight,vec3(0.)); gl_FragColor=vec4(outgoingLight,1.-sqrt(wm*.92)*step(.5,uSSR));`); }; const key = mat.customProgramCacheKey.bind(mat); mat.customProgramCacheKey = () => key() + amount; return mat;
}
/** The boards round every circuit: name, ground, letters, mark. */
const BOARDS = [['TRAMUNTANA', '#1b2c44', '#eef4f8', 0], ['PENYAL CAFÈ', '#0c4a33', '#f3ead2', 1], ['LLAMP ENERGIA', '#f2bd0c', '#b3161c', 2], ['GREGAL', '#b3151b', '#ffffff', 3], ['NÚVOL DADES', '#1b4c9c', '#ffffff', 1], ['AIGUA MONTSEC', '#e4e9e7', '#0b6b62', 0], ['LLAMP', '#101113', '#e9ebee', 2], ['VOLTA', '#dfe1e3', '#b3151c', 3], ['PENYAL', '#4a1230', '#f0e4e8', 1], ['GREGAL', '#121316', '#f1f1ef', 3], ['NÚVOL', '#2b1a4d', '#e9c76a', 1], ['MONTSEC', '#0f1f3c', '#dfe8f2', 0]], ROWS = BOARDS.length;
/** No two trees alike: each place turns its tree round, makes it slimmer or fuller, and lets it lean a little. */
const VARY = `vec3 hs=fract(sin(vec3(dot(c0.xz,vec2(12.989,78.233)),dot(c0.xz,vec2(39.346,11.135)),dot(c0.xz,vec2(73.156,52.235))))*43758.5453); float mir=hs.x>.5?-1.:1., px=position.x*(.84+.34*hs.y)+position.y*position.y*(hs.z-.5)*.16;`;
/** Seats across one picture of the crowd, 26 m wide. */
const CHAIRS = 52;
/** The colours a crowd comes in, circuit by circuit. */
const FANS = { brianza: [[184, 26, 28], [196, 34, 32], [170, 22, 26], [206, 40, 36], [226, 196, 60]], represa: [[222, 190, 48], [40, 120, 70], [226, 200, 70], [40, 74, 140]], isebay: [[178, 38, 36], [40, 60, 118], [198, 120, 54], [90, 150, 170]], midlands: [[196, 110, 44], [40, 92, 86], [38, 54, 110], [170, 36, 40]], valles: [[186, 34, 34], [214, 172, 52], [40, 110, 84], [170, 30, 34]], meseta: [[186, 34, 34], [214, 172, 52], [40, 110, 84]], ileverte: [[190, 34, 36], [222, 214, 204], [44, 70, 130]], altiplano: [[34, 112, 76], [186, 40, 46], [204, 92, 130], [38, 56, 116]], danubia: [[176, 40, 40], [48, 112, 74], [200, 112, 48], [40, 60, 120]], murtal: [[204, 104, 38], [40, 56, 112], [178, 36, 38]], ardennes: [[210, 100, 36], [204, 168, 52], [40, 56, 112], [172, 36, 38]], jiangnan: [[182, 36, 38], [206, 160, 52], [40, 100, 96]] };
export class World {
  static pics = {};
  constructor(track, scene) {
    this.data = track.data;
    this.track = track; this.scene = scene; this.noise = World.noise ??= noiseTexture();
    this.look = NOW.look; this.ps = track.data.PIT_BUILDING?.side ?? 0; const b = track.bounds;
    this.u = { uNoise: { value: this.noise }, uTime: { value: 0 }, uSH: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) }, uLit: { value: this.noise }, uNight: { value: this.look.night ? 1 : 0 }, uWet: { value: NOW.now }, uLine: { value: 0 }, uShade: { value: this.look.shade }, uLB: { value: new THREE.Vector4(b[0], -b[3], 1 / (b[2] - b[0]), 1 / (b[3] - b[1])) }, uBox: { value: new THREE.Vector4(0, 0, 78, 0) } };
    if (this.look.night) this.u.uLit.value = this.floodMap();
    this.lit = { value: 1 }; this.assist = { uAssist: { value: 1 }, uSpeed: { value: 0 }, uCarS: { value: 0 } };
    { const d = this.noise.image.data, z = this.noise.image.width, at = (u, v, c) => { u = (u - Math.floor(u)) * z; v = (v - Math.floor(v)) * z; const i = u | 0, j = v | 0, a = u - i, b = v - j, i1 = (i + 1) % z, j1 = (j + 1) % z, g = (x, y) => d[(y * z + x) * 4 + c] / 255; return (g(i, j) * (1 - a) + g(i1, j) * a) * (1 - b) + (g(i, j1) * (1 - a) + g(i1, j1) * a) * b; };
      // The same puddles the road shader draws, for the tyres to float on.
      track.pool = (x, y, s) => { const p = x + s * .02, t = Math.max(0, Math.min(1, (at(p * .021, y * .021, 1) * .62 + at(p * .083, y * .083, 2) * .38 - .50) / .16)); return t * t * (3 - 2 * t); }; }
    this.ssr = { value: 0 }; this.blockers = []; this.scrub = true;          // undergrowth between the trunks
  }
  /** Photographs and scans: sky, asphalt, grass, gravel, trees. */
  async load(renderer) {
    const one = (n, o = {}) => World.pics[n] ??= new Promise((ok, no) => { const im = new Image(); im.onload = () => { const t = new THREE.Texture(im); Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), ...o }); t.needsUpdate = true; ok(t); }; im.onerror = () => { delete World.pics[n]; no(new Error('tex/' + n + ' did not load')); }; im.src = new URL('../../tex/' + n, import.meta.url).href; });
    const edge = { wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: false, minFilter: THREE.LinearFilter, anisotropy: 1 }, cut = { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, premultiplyAlpha: false, anisotropy: 2 }, w = this.wood.pic, sky = NOW.live ? NOW.live.a.pic : this.look.pic, sky2 = NOW.live ? NOW.live.b.pic : null;
    const [asphalt, grass, turf, gravel, trees, bumps, dome, dome2] = await Promise.all([one('asphalt.jpg'), one('grass.jpg'), one('turf.jpg'), one('gravel.jpg'), one(`trees-${w}.webp`, { ...cut, colorSpace: THREE.SRGBColorSpace }), one(`trees-${w}-n.webp`, cut), sky ? one(sky + '.jpg', edge) : null, sky2 ? one(sky2 + '.jpg', edge) : null]);
    // Pictures only other circuits use are dropped from memory.
    for (const k of Object.keys(World.pics)) if (/^(sky|trees)/.test(k) && k !== sky + '.jpg' && k !== sky2 + '.jpg' && !k.startsWith(`trees-${w}`)) { World.pics[k].then(t => t.dispose()).catch(() => {}); delete World.pics[k]; }
    World.pic = this.pic = { sky: dome, sky2: dome2, asphalt, grass, turf, gravel, trees, bumps };
  }
  /** Which trees grow here: the picture sheet, the width of each kind for its height, and its usual height in metres. */
  get wood() { return WOODS.med; }
  /** Night: how much light reaches the ground, drawn once. Pools under the masts along the road, falling away into the dark. */
  floodMap(extra) {
    const T = this.track, b = T.bounds, W = b[2] - b[0], H = b[3] - b[1], k = 1024 / Math.max(W, H), c = document.createElement('canvas'), x = (c.width = W * k | 0, c.height = H * k | 0, c.getContext('2d')), f = this.look.floor ?? .05, P = (wx, wz) => [(wx - b[0]) * k, (wz + b[3]) * k], g = this.look.glow, m = Math.max(...g);
    x.fillStyle = `rgb(${g.map(v => 255 * Math.sqrt(f) * (.55 + .45 * v / m) | 0)})`; x.fillRect(0, 0, c.width, c.height); x.lineJoin = 'round'; x.globalCompositeOperation = 'lighten';
    const p = new Path2D(); for (let i = 0; i < T.N; i += 3) p.lineTo(...P(T.x[i], T.z[i])); p.closePath(); const reach = [[150, .13], [115, .20], [86, .31], [66, .45], [50, .60], [38, .74], [28, .84]];
    x.filter = 'blur(5px)'; for (const [w, l] of reach) { const v = 255 * l | 0; x.strokeStyle = `rgb(${v},${v},${v * .99 | 0})`; x.lineWidth = w * k; x.stroke(p); } extra?.(x, k, P);
    if (this.masts !== 0) { const G = this.street ? 58 : 64, R = G * .62 * k; x.filter = 'none'; x.globalCompositeOperation = 'multiply'; for (let s = 0; s < T.length; s += G) { const i = Math.round(s / T.h) % T.N, [u, v] = P(T.x[i], T.z[i]), g = x.createRadialGradient(u, v, 0, u, v, R); g.addColorStop(0, '#d9d9dc'); g.addColorStop(.45, '#e4e4e6'); g.addColorStop(1, '#fff'); x.fillStyle = g; x.beginPath(); x.arc(u, v, R, 0, 7); x.fill(); } } x.filter = 'none';
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
  }
  add(geo, mat, { cast = false, receive = false, mirror = true, tiles = 0 } = {}) {
    if (mat.isMeshLambertMaterial && !mat.userData.sky) skyLit(mat, this.u);
    if (tiles) return split(geo, tiles).map(g => this.add(g, mat, { cast, receive, mirror }));
    const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false; if (mirror) m.layers.enable(MIRROR); if (mat.userData.ground) m.layers.enable(GROUND); this.scene.add(m); return m;
  }
  /** Every tree, house and stand is seen once from the sun, and the shade they throw is kept as a picture of the ground. Beyond the moving shadow map the ground reads its shade from there, so nothing far away floats. */
  async farShade(r) {
    const T = this.track, b = T.bounds, W = b[2] - b[0], H = b[3] - b[1], sun = this.sun, S = sun.shadow, C = S.camera, U = this.u; if (this.look.night) return;
    const size = Math.min(2048, r.capabilities.maxTextureSize), map = this.far = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4, depthBuffer: false }), keep = { was: S.map, m: S.mapSize.x, box: [C.left, C.right, C.top, C.bottom, C.near, C.far], target: r.getRenderTarget(), clear: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha(), auto: r.shadowMap.autoUpdate, on: r.shadowMap.enabled };
    // One camera that sees nothing, so that only the shadow map is drawn, and one that looks straight down at the ground alone.
    const blind = new THREE.PerspectiveCamera(1, 1, .1, .2), dot = new THREE.WebGLRenderTarget(1, 1), top = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 1, 5000); blind.position.y = 1e5; blind.rotation.x = Math.PI / 2; top.position.set((b[0] + b[2]) / 2, 2500, -(b[1] + b[3]) / 2); top.rotation.x = -Math.PI / 2; top.layers.set(GROUND); for (const c of [blind, top]) c.updateMatrixWorld();
    const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: { uLB: U.uLB, m: { value: S.matrix }, t: { value: null }, e: { value: new THREE.Vector2() } }, vertexShader: 'uniform vec4 uLB; varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=vec4((vW.xz-uLB.xy)*uLB.zw*2.-1.,-vW.y*.001,1.); }',
      fragmentShader: '#include <packing>\nvarying vec3 vW; uniform mat4 m; uniform sampler2D t; uniform vec2 e; void main(){ vec3 q=(m*vec4(vW,1.)).xyz; float l=0.; for(int i=0;i<16;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+.5)/16.)*1.9; l+=step(q.z-e.y,unpackRGBAToDepth(texture2D(t,q.xy+vec2(cos(a),sin(a))*r*e.x))); } gl_FragColor=vec4(l/16.,0.,0.,1.); }' });
    r.shadowMap.autoUpdate = r.shadowMap.enabled = true; S.map = null; S.mapSize.set(size, size); const E = Math.hypot(W, H) / 4 + 34, far = 2 * E + 420; Object.assign(C, { left: -E, right: E, top: E, bottom: -E, near: 1, far }); C.updateProjectionMatrix(); mat.uniforms.e.value.set(1 / size, .55 / far);
    r.setRenderTarget(map); r.setClearColor(0xffffff, 1); r.clear();
    for (const i of [0, 1]) for (const j of [0, 1]) { const x = b[0] + W * (i + .5) / 2, z = -b[3] + H * (j + .5) / 2; sun.target.position.set(x, T.gridY(x, z), z); sun.position.copy(sun.target.position).addScaledVector(SUN, E + 210); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
      r.setRenderTarget(dot); r.render(this.scene, blind); if (!S.map) break; mat.uniforms.t.value = S.map.texture;
      const h = size / 2; map.viewport.set(0, 0, size, size); map.scissor.set(i * h, j * h, h, h); map.scissorTest = true; r.shadowMap.autoUpdate = false; this.scene.overrideMaterial = mat; r.setRenderTarget(map); r.render(this.scene, top); this.scene.overrideMaterial = null; r.shadowMap.autoUpdate = true; r.setRenderTarget(null); await new Promise(ok => setTimeout(ok, 12)); /* a breath between the quarters: a phone loses patience with one long job */ }
    S.map?.dispose(); S.map = keep.was; S.mapSize.set(keep.m, keep.m); [C.left, C.right, C.top, C.bottom, C.near, C.far] = keep.box; C.updateProjectionMatrix(); r.shadowMap.autoUpdate = keep.auto; r.shadowMap.enabled = keep.on; r.setClearColor(keep.clear, keep.alpha); r.setRenderTarget(keep.target); dot.dispose(); mat.dispose();
    U.uLit.value = map.texture; this.leaves();
  }
  /** Runs the build in steps so the loading bar can move. */
  steps(renderer, profile) {
    return [['Sky and light', () => this.sky(renderer)], ['Laying asphalt', () => { this.road(profile); this.kerbs(); }], ['Shaping the hills', () => { this.ground(); this.hills(); }],
      ['Setting barriers', () => { this.barriers(); this.tufts(); }], ['Filling the stands', () => { this.stands(); this.pits(); this.furniture(); this.details(); }], ['Planting pines', () => { this.trees(); this.town(); }]];
  }
  P(i, lat, y = 0) { const T = this.track; i = (i % T.N + T.N) % T.N; return [T.x[i] - T.tz[i] * lat, T.y[i] + y, T.z[i] + T.tx[i] * lat]; }
  /** Same, but sitting on the terrain. */
  Q(i, lat, y = 0) {
    const T = this.track; i = (i % T.N + T.N) % T.N; const p = this.P(i, lat), over = Math.abs(lat) - T.w[lat > 0 ? 0 : 1][i];
    if (over > 1) { const t = Math.min(1, (over - 1) / 7), f = t * t * (3 - 2 * t); p[1] += (T.gridY(p[0], p[2]) - p[1]) * f; } p[1] += y; return p;
  }

  sky(renderer) {
    // Pictures cover 4 degrees below the horizon to straight up; their light is stored to the power 1/2.2, 2.6 at full white. Clear nights are drawn: glow, stars, and floodlights that only reflections see.
    const L = this.look, day = !L.night, V = NOW.live, A = V ? V.a : L, B = V && day ? V.b : null;
    /** One sky as a function of direction. n: its name, t: which picture. */
    const one = (n, t, L) => `vec3 ${n}(vec3 n){ ${L.pic ? `vec2 u=vec2(atan(n.z,n.x)*.15915494+.5,clamp((el0(n)*57.29578+4.)/94.,.002,.998)); vec3 c=pow(textureLod(${t},u,0.).rgb,vec3(2.2))*2.6;${L.pic === 'sky' ? '' : ' { float l=dot(c,vec3(.25,.6,.15)); c*=mix(1.12,.62,smoothstep(.35,2.3,l)); }'}${L.clear ? ` { float y=clamp(n.y,0.,1.); vec3 g=mix(vec3(.47,.64,.92),vec3(.135,.30,.70),1.-exp(-y*2.6)); vec2 q=n.xz/(y+.22)+vec2(dr,dr*.6); float wisp=smoothstep(.50,.92,texture2D(nz,q*vec2(.045,.12)+.2).g*.7+texture2D(nz,q*vec2(.16,.30)).b*.3)*smoothstep(.03,.30,y); g=mix(g,vec3(1.),wisp*.36); c=mix(c,g,${L.clear.toFixed(2)}); }` : ''}` : `float e=max(n.y,0.), a=atan(n.z,n.x); vec2 q=n.xz/(e+.16)+vec2(dr,dr*.6); float cl=texture2D(nz,q*.09).g*.6+texture2D(nz,q*.23).b*.4; vec3 c=glow*(exp(-e*6.5)*(1.+.45*texture2D(nz,vec2(a*.6,.3)).g)+${L.over ? '.42*(.45+1.1*smoothstep(.35,.75,cl))' : '.055+.10*smoothstep(.56,.8,cl)*exp(-e*2.)'})+vec3(.0035,.0045,.0085);`}
      ${day && !L.rain && !L.dull ? 'float mu=max(dot(n,sun),0.); c+=vec3(1.,.93,.8)*(pow(mu,1400.)*9.+pow(mu,160.)*1.1+pow(mu,14.)*.12);' : ''} return c; }`;
    const look = `uniform sampler2D t,t2,nz; uniform vec3 sun,glow; uniform float kk,dr; float el0(vec3 n){ return asin(clamp(n.y,-1.,1.)); } float hs(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      ${one('skyA', 't', A)} ${B ? one('skyB', 't2', B) : ''} vec3 skyAt(vec3 n){ ${B ? 'return kk<.004?skyA(n):kk>.996?skyB(n):mix(skyA(n),skyB(n),kk);' : 'return skyA(n);'} }`;
    const uniforms = this.skyU = { t: { value: this.pic.sky }, t2: { value: this.pic.sky2 || this.pic.sky }, nz: { value: this.noise }, sun: { value: GLOW }, glow: { value: new THREE.Vector3(...(L.glow || [0, 0, 0])) }, kk: { value: NOW.k }, dr: { value: 0 } };
    if (World.envKey !== NOW.key || V) { World.kiln?.dispose(); World.kiln = null; World.envKey = NOW.key; World.oven?.close();
      const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: `varying vec2 vU; ${look} void main(){ float az=(vU.x-.5)*6.2831853, el=(vU.y-.5)*3.1415927; vec3 d=vec3(cos(az)*cos(el),sin(el),sin(az)*cos(el)), c=skyAt(d);${day ? ' c=mix(vec3(dot(c,vec3(.28,.58,.14))),c,.16);' : ''} float hz=.035+.075*texture2D(nz,vec2(az*.35,.21)).g+.03*texture2D(nz,vec2(az*1.7,.6)).b; c=mix(c,${day ? 'c*.10+vec3(.055,.062,.048)' : 'vec3(.020,.021,.024)'},.88*(1.-smoothstep(hz,hz+.018,el))*smoothstep(-.03,-.005,el)); ${L.night ? 'float k=az*2.864789, w=abs(fract(k)-.5), row=exp(-pow((el-.34)/.035,2.))*(1.-smoothstep(.10,.16,w)); c+=vec3(1.,.99,.95)*row*15.+vec3(.9,.92,1.)*exp(-pow((el-.10)/.09,2.))*.30; c=mix(c,vec3(.085,.082,.08),smoothstep(.0,-.06,d.y));' : `c=mix(c,vec3(.17,.175,.14)${B ? '*mix(1.,.8,kk)' : L.rain ? '*.8' : ''},smoothstep(.0,-.06,d.y));`} gl_FragColor=vec4(min(c,vec3(${L.night ? '16.' : '9.'})),1.); }` });
      const ball = new THREE.WebGLRenderTarget(V ? 512 : 1024, V ? 256 : 512, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, depthBuffer: false }), sc = new THREE.Scene(), cam = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; sc.add(quad); ball.texture.mapping = THREE.EquirectangularReflectionMapping;
      // The same sky boiled down to nine colours: what a wall in the shade receives from every direction. The sun itself is left out.
      const W = 64, H = 32, low = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }), px = new Uint8Array(W * H * 4), enc = mat.clone(); enc.uniforms = uniforms; enc.fragmentShader = mat.fragmentShader.replace(/gl_FragColor=vec4\(min\(c,vec3\([0-9.]+\)\),1\.\);/, 'gl_FragColor=vec4(sqrt(min(c,vec3(16.))/16.),1.);');
      const boil = k => { uniforms.kk.value = k; quad.material = enc; renderer.setRenderTarget(low); renderer.render(sc, cam); renderer.readRenderTargetPixels(low, 0, 0, W, H, px); renderer.setRenderTarget(null); quad.material = mat;
        const Y = Array.from({ length: 9 }, () => [0, 0, 0]); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const az = ((i + .5) / W - .5) * 2 * Math.PI, el = ((j + .5) / H - .5) * Math.PI, dw = Math.cos(el) * (Math.PI / H) * (2 * Math.PI / W), x = Math.cos(az) * Math.cos(el), y = Math.sin(el), z = Math.sin(az) * Math.cos(el), B = [.282095, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)]; for (let c = 0; c < 3; c++) { const v = (px[(j * W + i) * 4 + c] / 255) ** 2 * 16 * dw; for (let k = 0; k < 9; k++) Y[k][c] += v * B[k]; } }
        const A = [Math.PI * .282095, ...[1, 2, 3].map(() => 2.0944 * .488603), .785398 * 1.092548, .785398 * 1.092548, .785398 * .315392, .785398 * 1.092548, .785398 * .546274];
        // A camera balanced for daylight sees shade as grey, not as the blue of the sky.
        return Y.map((v, k) => { const g = v[0] * .28 + v[1] * .58 + v[2] * .14; return v.map(q => (day ? g + (q - g) * .75 : q) * A[k]); }); };
      const k0 = NOW.k; World.sh = boil(V ? 0 : k0); World.sh2 = V ? boil(1) : null; uniforms.kk.value = k0; low.dispose(); enc.dispose();
      const pm = new THREE.PMREMGenerator(renderer); let out = null; const bake = () => { renderer.setRenderTarget(ball); renderer.render(sc, cam); renderer.setRenderTarget(null); World.kiln = out = pm.fromEquirectangular(ball.texture, out); return out.texture; };
      World.env = bake(); const close = () => { pm.dispose(); ball.dispose(); mat.dispose(); quad.geometry.dispose(); World.oven = null; }; if (V) World.oven = { bake, close }; else close(); }
    this.ambient(); this.env = World.env; this.scene.environment = this.env; this.scene.environmentIntensity = L.env;
    const flat = day ? this.skyU.gr = { value: V ? 0 : L.rain ? 1 : 0 } : { value: 0 }, dome = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...uniforms, haze: { value: HAZE }, gr: flat, dm: this.skyU.dm = { value: L.dome }, lw: this.skyU.lw = { value: L.low } }, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 haze; uniform float gr,dm,lw; ${look} void main(){ vec3 n=normalize(d), c=skyAt(n); ${day ? `float l=dot(c,vec3(.25,.6,.15)), low=exp(-max(n.y,0.)*5.5), near=pow(max(dot(n,sun),0.),2.5); c=mix(vec3(l),c,.90)*dm; c=mix(c,mix(${A.dull ? 'haze*1.04' : 'vec3(.78,.85,.93)'},haze*1.04,gr),low*lw); c=mix(c,haze,exp(-max(n.y,0.)*16.)*${A.dull ? 'max(gr,.55)' : 'gr'}); ${A.dull || (!V && L.rain) ? '' : 'c+=vec3(.26,.24,.19)*near*(1.-gr);'}` : A.pic ? '' : A.over ? 'c=mix(c,haze*1.1,exp(-max(n.y,0.)*14.)*.8);' : `vec2 g=vec2(atan(n.z,n.x)*95.,n.y*150.), id=floor(g), f=fract(g)-.5; float r=hs(id), s=step(.965,r)*smoothstep(.20,.02,length(f-vec2(hs(id+3.),hs(id+7.))*.5+.25))*smoothstep(.10,.55,n.y); c+=vec3(.75,.82,1.)*s*(.05+.5*pow(fract(r*917.),6.));${L.city ? ` c+=vec3(.120,.078,.050)*${L.city.toFixed(2)}*exp(-max(n.y,0.)*8.5)*(.72+.28*sin(atan(n.z,n.x)*3.+1.7));` : ''}`} gl_FragColor=vec4(min(c,vec3(12.)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
    dome.renderOrder = -10; dome.layers.enable(MIRROR); dome.frustumCulled = false; this.dome = dome; this.scene.add(dome);
    this.scene.fog = new THREE.FogExp2(HAZE, L.fog);
    const sun = this.sun = new THREE.DirectionalLight(...L.key); sun.castShadow = true; sun.layers.enable(MIRROR);
    Object.assign(sun.shadow.camera, { left: -78, right: 78, top: 78, bottom: -78, near: 10, far: 420 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; sun.shadow.intensity = this.soft();
    this.scene.add(sun, sun.target); this.sunC = new THREE.Vector3(); this.skyC = new THREE.Vector3(); this.leaves();
  }
  /** Under cloud a shadow is a smudge, not a shape. */
  soft() { const L = this.look; return L.night ? .64 : L.soft ?? (L.rain ? .55 : 1); }
  /** Light from the whole sky, in nine colours. */
  ambient() { const L = this.look, k = L.env * (L.shadeUp ?? 1), A = World.sh, B = World.sh2; A.forEach((v, i) => { const u = this.u.uSH.value[i].set(...v); if (B) u.lerp(new THREE.Vector3(...B[i]), NOW.k); u.multiplyScalar(k); }); }
  /** The same light in plain numbers, for the trees, which work out their own shading. */
  leaves() { const L = this.look, c = new THREE.Color(L.key[0]).multiplyScalar(L.key[1] / Math.PI), S = this.u.uSH.value; this.sunC.set(c.r, c.g, c.b); this.skyC.copy(S[0]).addScaledVector(S[1], .55).addScaledVector(S[8], -.3).addScaledVector(S[6], -1).divideScalar(Math.PI).multiplyScalar(1.15);
    // How much of the light on level ground is taken away where the sun does not reach.
    if (this.far) { const s = (this.sunC.x + this.sunC.y + this.sunC.z) * SUN.y, a = this.skyC.x + this.skyC.y + this.skyC.z; this.u.uBox.value.w = this.soft() * s / (s + a); } }
  /** The weather has moved: carry the new light, air and water to everything that is drawn. dry: how far the racing line has dried. */
  turn(dry) {
    const L = this.look, U = this.skyU; U.kk.value = NOW.k; U.dm.value = L.dome; U.lw.value = L.low; if (U.gr) U.gr.value = NOW.k; if (L.glow) U.glow.value.set(...L.glow); this.scene.fog.density = L.fog; this.scene.environmentIntensity = L.env; this.sun.color.copy(L.key[0]); this.sun.intensity = L.key[1]; this.sun.shadow.intensity = this.soft();
    this.u.uShade.value = L.shade; this.u.uWet.value = NOW.now; this.u.uLine.value = dry; this.lit.value = L.night ? 1 : 1 - .62 * NOW.k; this.ambient(); this.leaves();
    // The picture in every reflection is painted again only now and then: it costs a few milliseconds.
    if (World.oven && Math.abs(NOW.k - (this.baked ?? -1)) > .085) { this.baked = NOW.k; World.oven.bake(); }
  }
  /** Keeps the shadow map centred on the piece of track in view, snapped so edges do not crawl. */
  follow(x, y, z, yaw) {
    const s = this.sun, px = x - Math.sin(yaw) * 42, pz = z - Math.cos(yaw) * 42, step = 156 / s.shadow.mapSize.x * 4;
    const tx = Math.round(px / step) * step, tz = Math.round(pz / step) * step;
    this.u.uBox.value.x = tx; this.u.uBox.value.y = tz; s.target.position.set(tx, y, tz); s.position.copy(s.target.position).addScaledVector(SUN, 210); s.target.updateMatrixWorld(); this.dome.position.set(x, 0, z);
  }

  road(profile) {
    const T = this.track, N = T.N, L = T.length, pos = [], a = [], b = [], ix = [], cols = 3;
    const brake = new Float32Array(N), v = profile.v; for (let i = 0; i < N; i++) brake[i] = Math.max(0, Math.min(1, (v[i] - v[(i + 10) % N]) / 3));
    const soft = new Float32Array(N); for (let i = 0; i < N; i++) { let t = 0; for (let k = -12; k <= 12; k++) t += brake[(i + k + N) % N]; soft[i] = t / 25; }
    for (let i = 0; i <= N; i++) { const j = i % N; for (let c = 0; c < cols; c++) { const lat = -T.w[1][j] + (T.w[0][j] + T.w[1][j]) * c / (cols - 1); pos.push(...this.P(j, lat)); a.push(i * T.h, lat, -T.w[1][j], T.w[0][j]); b.push(T.line[j], soft[j], profile.brakeLimited[j] * .97, T.k[j]); } }
    for (let i = 0; i < N; i++) for (let c = 0; c < cols - 1; c++) { const q = i * cols + c; ix.push(q, q + 1, q + cols, q + 1, q + cols + 1, q + cols); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(a, 4)); g.setAttribute('aB', new THREE.Float32BufferAttribute(b, 4)); g.setIndex(ix); g.computeVertexNormals();
    const mat = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: NOW.wet ? 1 : .35 }), { ...this.u, ...this.assist, uSSR: this.ssr, uL: { value: L }, uAsph: { value: this.pic.asphalt }, uTone: { value: new THREE.Vector3(...T.skin.tone) }, uLane: { value: T.skin.lanes || 0 } }, 'attribute vec4 aA,aB; varying vec4 vA,vB;', 'vA=aA; vB=aB;',
      `varying vec4 vA,vB; uniform float uAssist,uSpeed,uCarS,uL,uSSR,uLane; uniform vec3 uTone; uniform sampler2D uAsph; float rubberV,wetV=0.,poolV=0.; vec2 bumpV;
       float bar(float x,float c,float w){ float f=fwidth(x)*.75+.004; return smoothstep(-w-f,-w+f,x-c)*(1.-smoothstep(w-f,w+f,x-c)); }`,
      `{
        float s=vA.x, x=vA.y, off=x-vB.x; vec2 p=vW.xz;
        vec3 as1=texture2D(uAsph,p*.55).rgb, as2=texture2D(uAsph,mat2(.8,.6,-.6,.8)*p*.137).rgb; float gr1=as1.r*as1.r*4., gr2=as2.r*as2.r*4.; vec4 n1=texture2D(uNoise,p*.021), n2=texture2D(uNoise,p*.17), n3=vec4(clamp(gr1*.5,0.,1.)), st=texture2D(uNoise,vec2(x*.55,s*.0042)), st2=texture2D(uNoise,vec2(x*1.7+.4,s*.011));
        // Laid in three lanes, each its own shade of grey, with darker repairs and tar joints.
        float lane=floor((x+5.9)/3.7), part=floor(s/46.), slab=texture2D(uNoise,vec2(lane*.31+floor(s/388.)*.173,.7)).b;
        vec3 c=uTone*(.86+.24*slab)*(.80+.40*n1.g)*(.90+.20*n2.b)*mix(1.,gr1,.60+.38*(1.-smoothstep(4.,26.,length(vW-cameraPosition))))*mix(1.,gr2,.36); bumpV=(as1.gb-.5)*2.+(as2.gb-.5)*.7;
        float close=1.-smoothstep(0.,.09,fwidth(p.x)+fwidth(p.y)); 
        float seam=bar(x+.05*(n2.g-.5),1.5,.02)+bar(x+.05*(n2.b-.5),-2.2,.02); c*=1.-.42*seam;
        float repair=step(.8,texture2D(uNoise,vec2(part*.137,.31)).g)*step(0.,x*sin(part*7.)), joint=bar(mod(s,46.),23.+3.*sin(part*3.),.03); c*=1.-.3*repair; c*=1.-.45*joint;
        float line=exp(-off*off/5.4)*.80+exp(-(off-.85)*(off-.85)/.16)*.3+exp(-(off+.85)*(off+.85)/.16)*.3;
        float rub=clamp(line*(.84+.60*vB.y)*(.58+.9*st.g),0.,.94); rubberV=rub;
        // Tar poured into cracks: dark threads that wander, in the older stretches only. And patches cut out and laid again.
        float vein=abs(n1.b+.10*(n2.r-.5)-.5), vw=fwidth(n1.b)*1.2+.0035, crack=(1.-smoothstep(vw*.5,vw*1.5,vein))*smoothstep(.52,.64,texture2D(uNoise,vec2(s*.0031,.71)).g)*(1.-smoothstep(.02,.10,fwidth(p.x)+fwidth(p.y))); c*=1.-.52*crack;
        vec2 cell=vec2(floor(s/23.),floor((x+20.)/3.7)); vec4 cut=texture2D(uNoise,cell*vec2(.137,.231)+.11); vec2 inb=vec2(fract(s/23.)*23.,fract((x+20.)/3.7)*3.7); float w0=5.+13.*cut.b, patchy=step(.70,cut.g)*smoothstep(0.,.05,inb.x-2.)*smoothstep(0.,.05,w0+2.-inb.x)*smoothstep(0.,.04,inb.y-.35)*smoothstep(0.,.04,3.35-inb.y); c*=mix(vec3(1.),vec3(.60,.61,.63)*(.92+.2*gr1),patchy);
        c=mix(c,(vec3(.019,.019,.020)+uTone*.11)*mix(1.,gr1,.45),rub*.86);
        // Black marks where brakes lock: few, thin, and only in the stopping zones.
        float skid=smoothstep(.60,.76,st2.b)*exp(-off*off/8.)*smoothstep(.18,.6,vB.y); c=mix(c,vec3(.013),skid*.60);
        c=mix(c,uTone*1.9+vec3(.022,.018,.010),smoothstep(2.4,5.5,abs(off))*.22*n2.g); c*=1.-.45*step(.8,texture2D(uNoise,p*2.3).a)*smoothstep(1.8,3.2,abs(off))*close;   // dust and marbles off line
        float edge=min(x-vA.z,vA.w-x); c=mix(c,vec3(.20,.165,.105),(1.-smoothstep(.0,.16+.5*n2.g*n2.g,edge))*.6);
        float white=bar(x,vA.z+.22,.075)+bar(x,vA.w-.22,.075);
        float ds=s>uL*.5?s-uL:s;
        white+=bar(ds,0.,.3);                                                        // start line
        float slot=mod(-ds-3.,16.), row=mod(floor((-ds-3.)/8.),2.);                  // staggered grid boxes
        if(ds<-3.&&ds>-163.){ float q=mod(-ds-3.,8.), cx=row<.5?-2.6:2.6; float ins=1.-smoothstep(1.24,1.28,abs(x-cx)); white+=bar(q,.4,.07)*ins+(bar(x,cx-1.2,.06)+bar(x,cx+1.2,.06))*step(q,1.9)*step(.35,q); }
        // Streets keep the paint of everyday traffic: dashed lanes, here and there a solid one.
        if(uLane>.01){ float seg=texture2D(uNoise,vec2(floor(s/210.)*.173,.37)).g, W=vA.w-vA.z, lx=(x-vA.z)/W*3.; float on=step(1.-uLane,fract(seg*7.3)), dash=smoothstep(.0,.03,fract(s/9.)-.02)*(1.-smoothstep(.36,.39,fract(s/9.))); white+=on*(bar(x,vA.z+W/3.,.065)*dash+bar(x,vA.z+W*2./3.,.065)*mix(dash,1.,step(.62,seg)))*.55*(1.-.6*rub); }
        float wear=.76+.34*n2.g-.26*rub; c=mix(c,vec3(.72,.72,.69)*wear,clamp(white,0.,1.)*.92);
        // Rain: the stone darkens, water lies off line and in the dips, and the tyres keep the line a little clearer.
        if(uWet>.01){ // Tyres clear a line: at first a little lighter, in the end a dry lane with ragged edges.
          float lane2=smoothstep(2.3,1.1,abs(off)+(n2.g-.5)*1.1+(n1.b-.5)*.8), dryish=mix(exp(-off*off/5.)*.35,1.,lane2*uLine), pud=puddle(p+vec2(s*.02,0.)); poolV=smoothstep(0.,1.,pud*(1.-dryish)*smoothstep(.0,.5,edge)*mix(1.,1.25,uWet))*smoothstep(.02,.40,uWet); wetV=uWet*(1.-dryish*mix(.45,1.,uLine))*mix(1.,.72+.5*pud,uLine); c*=mix(1.,.50,wetV); c=mix(c,c*vec3(.62,.66,.70),poolV*uWet*.6); vec2 rp=p*2.6; vec4 r0=texture2D(uNoise,rp*.11+uTime*.71), r1=texture2D(uNoise,rp*.13-uTime*.83); bumpV=mix(bumpV,(vec2(r0.r,r1.r)-.5)*.16*close,clamp(wetV*.75+poolV,0.,1.)); }
        // Stone looked at along its surface: dark at the wheels, pale and silky towards the horizon, most of all where the rubber has polished it.
        { float nv=clamp(normalize(cameraPosition-vW).y,0.,1.), gz=pow(1.-nv,6.)*(1.-wetV); c*=mix(mix(.90,.60,uNight),1.,wetV); c+=(uTone*.5+vec3(.030))*gz*mix(.36,.74,uNight)*(.86-.52*rub+.36*st.g)*(.8+.4*n2.b); }
        c*=groundShade(p);
        if(uAssist>.5){
          float ahead=mod(s-uCarS+uL,uL), fade=smoothstep(6.,16.,ahead)*(1.-smoothstep(150.,230.,ahead));
          float dash=smoothstep(.0,.12,fract(s/3.2)-.02)*(1.-smoothstep(.62,.74,fract(s/3.2))), chev=1.-smoothstep(.24,.34,abs(off));
          float over=(uSpeed-vB.z)/max(vB.z,1.); vec3 g=mix(vec3(.03,.72,.26),vec3(1.,.72,.04),smoothstep(-.05,.02,over)); g=mix(g,vec3(1.,.07,.04),smoothstep(.03,.12,over));
          c=mix(c,g,fade*dash*chev*.62);
        }
        diffuseColor.rgb=c;
      }`,
      'float roughnessFactor=clamp(mix(.86,.58,rubberV)-(texture2D(uAsph,vW.xz*.55).r-.5)*.35,.3,1.); roughnessFactor=mix(roughnessFactor,mix(.30,.05,poolV),wetV);', 'normal=normalize(normal+(viewMatrix*vec4(bumpV.x,0.,bumpV.y,0.)).xyz*(1.-.55*rubberV));'); mirrorWet(mat, 'wetV*mix(.55,1.,poolV)');
    mat.userData.ground = 1; this.roadMesh = this.add(g, mat, { receive: true });
  }

  /** Repaints the braking line for the way the player is driving. */
  paintLine(profile) { const a = this.roadMesh.geometry.attributes.aB, N = this.track.N; if (this.painted === profile) return; this.painted = profile; for (let i = 0; i < a.count; i++) a.setZ(i, profile.brakeLimited[Math.floor(i / 3) % N] * 1.01); a.needsUpdate = true; }

  kerbs() {
    const T = this.track, L = T.skin, g = kerbShape(this);
    // One turn of the picture is one turn of the colours. Paint is chipped at the road side, black with rubber where wheels ride, and grey with dust behind.
    const r = rand(5), H = 256 * Math.min(4, Math.ceil(L.kerb.length / 2)), tex = canvasTex(256, H, (x, w, h) => { const b = h / L.kerb.length;
      L.kerb.forEach((c, i) => { x.fillStyle = c; x.fillRect(0, h - (i + 1) * b, w, b + 1); });
      if (L.rim) { x.fillStyle = L.rim; x.fillRect(w * .80, 0, w * .2, h); }
      x.fillStyle = 'rgba(30,29,28,.55)'; for (let i = 0; i < L.kerb.length; i++) x.fillRect(0, i * b - 1, w, 2);
      for (let i = 0; i < 700; i++) { const u = r() ** 1.6; x.fillStyle = `rgba(26,24,23,${r() * .16})`; x.fillRect(u * w, r() * h, 1 + r() * 3, 3 + r() * 24); }
      const q = x.createLinearGradient(0, 0, w, 0); q.addColorStop(0, 'rgba(22,22,23,.50)'); q.addColorStop(.22, 'rgba(22,22,23,.16)'); q.addColorStop(.7, 'rgba(40,38,34,.04)'); q.addColorStop(1, 'rgba(70,64,50,.30)'); x.fillStyle = q; x.fillRect(0, 0, w, h);
    });
    this.add(g, kerbPaint(this, tex), { receive: true, tiles: 400 });
    if (L.logo) this.letters();
  }
  /** Names painted on the wide run-offs, each letter as tall as a car is long, to be read from the road and from the air. */
  letters() {
    const T = this.track, N = T.N, m = new MeshBuilder(), names = ['TRAMUNTANA', 'GREGAL', 'NÚVOL DADES'], long = 38, n = Math.round(long / T.h); let k = 0;
    for (const side of [0, 1]) { const sg = side ? -1 : 1, H = T.hard[side], W = T.w[side]; for (let i = 0; i < N; i++) { let lo = 99; for (let q = 0; q <= n && lo > 6; q++) lo = Math.min(lo, H[(i + q) % N]); if (lo < 6 || T.kerb[side][i] === 0 && T.kerb[side][(i + n) % N] === 0) continue;
      const a = 3.1, b = Math.min(lo - .5, 8.4), e = k++ % names.length; for (let q = 0; q < n; q++) { const j = i + q, P = (g, l) => this.Q(g, sg * (W[g % N] + l), .022), u = g => side ? g / n : 1 - g / n; const A = P(j, a), B = P(j + 1, a), C = P(j + 1, b), D = P(j, b), v0 = 1 - (e + 1) / 3, v1 = 1 - e / 3, u0 = u(q), u1 = u(q + 1); side ? (m.tri(A, B, C, [u0, v0], [u1, v0], [u1, v1]), m.tri(A, C, D, [u0, v0], [u1, v1], [u0, v1])) : (m.tri(A, C, B, [u0, v0], [u1, v1], [u1, v0]), m.tri(A, D, C, [u0, v0], [u0, v1], [u1, v1])); }
      i += n + Math.round(46 / T.h); } }
    if (!m.p.length) return; const tex = canvasTex(1024, 384, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#eceae4'; x.font = 'italic 800 118px "Saira","Saira Condensed",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; names.forEach((t, i) => x.fillText(t, w / 2, (i + .54) * 128, w * .96)); x.globalCompositeOperation = 'destination-out'; const r = rand(8); for (let i = 0; i < 1600; i++) { x.fillStyle = `rgba(0,0,0,${r() * .32})`; x.fillRect(r() * w, r() * h, 2 + r() * 30, 1 + r() * 3); } });
    this.add(m.build(), aged(this.u, new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }), .5), { receive: true, tiles: 500, mirror: false });
  }

  /** Colour of open ground: green, and leafy = share that is grass and not bare earth. sp.b tells how dry it is. */
  get soil() { return `vec3 green=mix(vec3(.046,.076,.018),vec3(.094,.124,.036),n1.g), dry=mix(vec3(.235,.195,.10),vec3(.155,.145,.062),n2.g); float leafy=1.; vec3 c=mix(green,dry,clamp(smoothstep(.5,.88,n0.g+n1.b*.32-.12)*.7+sp.b*.55,0.,1.));`; }
  /** Paint on the run-off tarmac. */
  get tar() { return ''; }
  groundMat(verge) {
    const T = this.track, tex = new THREE.Texture(T.splatImage); tex.flipY = false; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true; const b = T.bounds;
    // Close to the road the ground knows its distance from the edge: worn earth, painted strips behind the kerbs, mown bands.
    const near = verge ? `float o=vV.y, wob=(n2.g-.5)*1.1; if(gr<-.05){ c=mix(c,vec3(.215,.17,.105)*(.6+.8*n3.r),(1.-smoothstep(.2,1.15,o+wob))*(1.-smoothstep(-.1,.1,as))*${(.95 * (T.skin.earth ?? .5)).toFixed(2)}); c*=1.+.05*sin(o*.9)*smoothstep(1.,3.,o)*(1.-smoothstep(-.1,.1,as)); }
          // Painted run-off: tarmac first, then up to three colours by distance, or stripes along the road. Rubber, dust and the grain of the stone show through.
          float w1=abs(vP0.w), w2=abs(vP1.w), w3=abs(vP2.w), wm=max(w1,max(w2,w3)), fo=fwidth(o)*.8+.012, inside=(1.-smoothstep(wm-fo,wm+fo,o))*step(.05,wm); if(inside>.001){
            vec3 pc=vP2.w<-.01?mix(vP0.rgb,vP1.rgb,smoothstep(-fo,fo,abs(fract(o/2.1)-.5)*2.1-.525)):mix(mix(vP0.rgb,vP1.rgb,smoothstep(w1-fo,w1+fo,o)*step(w1,w2)),vP2.rgb,smoothstep(max(w1,w2)-fo,max(w1,w2)+fo,o)*step(max(w1,w2),w3));
            float grain=mix(n3.r,.5,far), track=texture2D(uNoise,vec2(o*.55,vV.x*.0045)).g, scuff=smoothstep(.56,.74,texture2D(uNoise,vec2(o*1.3+.2,vV.x*.010)).b)*exp(-o*.32); pc*=(.80+.24*n1.b)*(.76+.48*grain); pc=mix(pc,vec3(.058,.056,.054),.12+.20*smoothstep(.45,.75,track)*exp(-o*.16)+.34*scuff); c=mix(c,pc,inside); as=mix(as,1.,inside); gr=mix(gr,-1.,inside); }` : '';
    const gm = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), { ...this.u, uSSR: this.ssr, uSplat: { value: this.splatT = tex }, uGrass: { value: this.pic.grass }, uTurf: { value: this.pic.turf }, uGrav: { value: this.pic.gravel }, uB: { value: this.splatB = new THREE.Vector4(b[0], b[3], b[2] - b[0], b[3] - b[1]) } }, verge ? 'attribute vec3 aV; attribute vec4 aP0,aP1,aP2; varying vec3 vV; varying vec4 vP0,vP1,vP2;' : '', verge ? 'vV=aV; vP0=aP0; vP1=aP1; vP2=aP2;' : '', 'uniform sampler2D uSplat,uGrass,uTurf,uGrav; uniform vec4 uB; uniform float uSSR; vec2 bumpV; float poolV=0.;' + (verge ? 'varying vec3 vV; varying vec4 vP0,vP1,vP2;' : ''),
      `{
        vec2 p=vW.xz; vec4 sp=texture2D(uSplat,vec2((p.x-uB.x)/uB.z,(uB.y+p.y)/uB.w)); ${this.level != null ? 'if(sp.r<.19) discard;' : ''}
        vec3 t1=texture2D(uTurf,p*.42).rgb, t2=texture2D(uGrass,mat2(.8,.6,-.6,.8)*p*.16).rgb, t3=texture2D(uGrass,p*.031).rgb, g1=texture2D(uGrav,p*.5).rgb, g2=texture2D(uGrav,mat2(.6,.8,-.8,.6)*p*.13).rgb; t1*=t1*4.; t2*=t2*4.; t3*=t3*4.; vec4 n0=texture2D(uNoise,p*.0037), n1=texture2D(uNoise,p*.027), n2=texture2D(uNoise,p*.19), n3=texture2D(uNoise,p*1.35);
        float far=smoothstep(40.,190.,length(vW-cameraPosition));
        float gr=(sp.r-.502)*32.+(n2.g-.5)*1.5+(n3.r-.5)*.5, as=(sp.g-.502)*32.+(n2.b-.5)*.25;
        ${this.soil}
        c=mix(c*(.7+.6*n2.b),c*mix(t1,vec3(dot(t1,vec3(.4,.5,.1))),.35)*mix(vec3(1.),t2,.75)*mix(vec3(1.),t3,.55)*(.78+.44*n2.b),leafy); c=mix(c,vec3(.19,.145,.085),smoothstep(.68,.9,n1.b)*.45*leafy);
        vec3 gv=mix(vec3(.46,.375,.262),vec3(.38,.305,.21),n1.g)*(.62+.76*mix(texture2D(uNoise,p*2.4).r,.5,far)); gv=mix(vec3(.43,.365,.27),vec3(.36,.30,.215),n1.g)*(g1.r*g1.r*4.)*mix(1.,g2.r*g2.r*4.,.5); float rake=sin(p.x*2.2+p.y*1.1+n2.g*6.)*(1.-far); gv*=.94+.12*rake; bumpV=((g1.gb-.5)*2.2+(g2.gb-.5)*.8+vec2(.13,.065)*rake)*smoothstep(-.12,.12,gr);
        c=mix(c,vec3(.24,.19,.115),smoothstep(-1.7,-.2,gr)*.7); c=mix(c,gv,smoothstep(-.12,.12,gr));
        vec3 av=vec3(${T.skin.tone.map((v, k) => (v * 1.12 + [.012, .011, .010][k]).toFixed(4))})*(.78+.42*n1.b)*(.7+.6*mix(n3.r,.5,far)); ${this.tar} c=mix(c,av,smoothstep(-.1,.1,as));
        ${near}
        float hard=smoothstep(-.1,.1,as)*(1.-smoothstep(-.12,.12,gr)); poolV=hard*mix(.30,1.,puddle(p))*uWet; c*=1.-uWet*mix(.30,.48,hard);
        diffuseColor.rgb=c*groundShade(p);
      }`, null, 'normal=normalize(normal+(viewMatrix*vec4(bumpV.x,0.,bumpV.y,0.)).xyz);'); gm.userData.ground = 1; return mirrorWet(gm, 'poolV');
  }
  /** How far the verge may reach on each side before it would lie over another piece of road. */
  room() {
    const T = this.track, N = T.N, cell = 24, key = (x, z) => Math.floor(x / cell) * 8192 + Math.floor(z / cell), map = new Map(); for (let i = 0; i < N; i += 2) { const k = key(T.x[i], T.z[i]); (map.get(k) || map.set(k, []).get(k)).push(i); }
    return [0, 1].map(side => { const o = new Float32Array(N).fill(99), sg = side ? -1 : 1; for (let i = 0; i < N; i++) for (const d of [1, 2.6, 4.6, 7, 9.5, 12.5]) { const p = this.P(i, sg * (T.w[side][i] + d)); let hit = false; for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) for (const j of map.get(key(p[0] + a * cell, p[2] + b * cell)) || []) { const g = Math.abs(i - j), gap = Math.min(g, N - g) * T.h; if (gap < 34) continue; const x = p[0] - T.x[j], z = p[2] - T.z[j]; if (Math.abs(x * T.tx[j] + z * T.tz[j]) < 4 && Math.abs(-x * T.tz[j] + z * T.tx[j]) < T.w[0][j] * .5 + T.w[1][j] * .5 + .6) { hit = true; break; } } if (hit) { o[i] = Math.max(.6, d - 2.2); break; } } return o; });
  }
  ground() {
    const T = this.track, N = T.N, mat = this.groundMat(), g = T.grid, p = T.proj(), info = [];
    // Verge: a strip that carries the road's exact edge height out into the coarser terrain.
    const paint = [[], [], []], pos = [], ix = [], D = [0, 1, 2.6, 4.6, 7, 9.5, 12.5], m = D.length, room = this.room();
    for (const side of [0, 1]) { const sg = side ? -1 : 1, base = pos.length / 3;
      for (let i = 0; i <= N; i++) { const j = i % N, inner = T.k[j] * (side ? 1 : -1), max = Math.min(room[side][j], inner > .005 ? .8 / inner - T.w[side][j] : 99);
        D.forEach((d, k) => { info.push(i * T.h, Math.min(d, max), T.kerb[side][j]); for (let b = 0; b < 3; b++) { const o = j * 12 + b * 4, B = T.band[side]; paint[b].push(B[o], B[o + 1], B[o + 2], B[o + 3]); } pos.push(...this.Q(j, sg * (T.w[side][j] + Math.min(d, max)), k === 0 ? -.012 : k === m - 1 ? -.22 : k === 1 ? -.02 : 0)); }); }
      for (let i = 0; i < N; i++) for (let k = 0; k < m - 1; k++) { const q = base + i * m + k; side ? ix.push(q, q + m, q + 1, q + 1, q + m, q + m + 1) : ix.push(q, q + 1, q + m, q + 1, q + m + 1, q + m); } }
    const v = new THREE.BufferGeometry(); v.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); v.setAttribute('aV', new THREE.Float32BufferAttribute(info, 3)); paint.forEach((a, b) => v.setAttribute('aP' + b, new THREE.Float32BufferAttribute(a, 4))); v.setIndex(ix); v.computeVertexNormals(); this.add(v, this.groundMat(true), { receive: true, tiles: 330 });
    // Terrain in tiles, dipped under the road.
    const Y = Float32Array.from(g.h, v => v - .05), near = 3.4;
    for (let q = 0; q < N; q += 2) { const R = Math.max(T.w[0][q], T.w[1][q]) + 14, i0 = Math.max(0, Math.floor((T.x[q] - R - g.x0) / g.s)), i1 = Math.min(g.nx - 1, Math.ceil((T.x[q] + R - g.x0) / g.s)), j0 = Math.max(0, Math.floor((-T.z[q] - R - g.y0) / g.s)), j1 = Math.min(g.ny - 1, Math.ceil((-T.z[q] + R - g.y0) / g.s));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = g.x0 + i * g.s - T.x[q], z = -(g.y0 + j * g.s) - T.z[q], al = x * T.tx[q] + z * T.tz[q]; if (Math.abs(al) > g.s) continue; const lat = -x * T.tz[q] + z * T.tx[q], over = Math.abs(lat) - T.w[lat > 0 ? 0 : 1][q], k = j * g.nx + i; if (over > 14) continue; const cap = over < near ? T.y[q] - .72 : T.y[q] - .72 + (over - near) * .95; if (Y[k] > cap) Y[k] = cap; } }
    const tile = 32, nrm = (i, j) => { const I = q => Math.min(g.nx - 1, Math.max(0, q)), J = q => Math.min(g.ny - 1, Math.max(0, q)), h = (a, b) => g.h[J(b) * g.nx + I(a)]; const n = new THREE.Vector3(h(i - 1, j) - h(i + 1, j), 2 * g.s, h(i, j + 1) - h(i, j - 1)).normalize(); return n; };
    for (let tj = 0; tj < g.ny - 1; tj += tile) for (let ti = 0; ti < g.nx - 1; ti += tile) {
      const w = Math.min(tile, g.nx - 1 - ti), h = Math.min(tile, g.ny - 1 - tj), P = [], Nn = [], I = [];
      for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const a = ti + i, b = tj + j, n = nrm(a, b); P.push(g.x0 + a * g.s, Y[b * g.nx + a], -(g.y0 + b * g.s)); Nn.push(n.x, n.y, n.z); }
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * (w + 1) + i; I.push(q, q + 1, q + w + 1, q + 1, q + w + 2, q + w + 1); }
      const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); t.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); t.setIndex(I); this.add(t, mat, { receive: true });
    }
  }
  hills() {
    const T = this.track, f = T.far, b = T.bounds, pos = [], col = [], ix = [], c = new THREE.Color(), r = rand(3);
    // Countryside beyond the detailed terrain, from the same elevation survey.
    const S = 3, nx = (f.nx - 1) * S + 1, ny = (f.ny - 1) * S + 1, H = (i, j) => { const u = i / S, v = j / S, a = Math.min(f.nx - 2, u | 0), d = Math.min(f.ny - 2, v | 0), p = u - a, q = v - d, k = d * f.nx + a, h = f.h; return (h[k] * (1 - p) + h[k + 1] * p) * (1 - q) + (h[k + f.nx] * (1 - p) + h[k + f.nx + 1] * p) * q; };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = f.x0 + i * f.s / S, y = f.y0 + j * f.s / S, inb = x > b[0] + 8 && x < b[2] - 8 && y > b[1] + 8 && y < b[3] - 8; pos.push(x, H(i, j) - (inb ? 14 : .3), -y); const t = r(); c.setHex(t < .36 ? 0x4c5c2c : t < .6 ? 0x7f7a45 : t < .8 ? 0x9a8a58 : 0x3a4a26); col.push(c.r, c.g, c.b); }
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const q = j * nx + i; ix.push(q, q + 1, q + nx, q + 1, q + nx + 1, q + nx); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals();
    this.add(g, patch(new THREE.MeshLambertMaterial({ vertexColors: true }), this.u, '', '', '', `{ vec2 p=vW.xz; vec4 a=texture2D(uNoise,p*.0011), b=texture2D(uNoise,p*.0062), e=texture2D(uNoise,p*.031); float wood=smoothstep(.46,.58,a.g*.55+b.b*.45); vec3 field=mix(vec3(.20,.165,.082),vec3(.115,.13,.048),smoothstep(.35,.65,b.g)); diffuseColor.rgb=mix(field,vec3(.030,.044,.016)*(.6+.9*e.b),wood)*(.8+.4*e.g)*cloudShade(p); }`), { mirror: false });
    // Mountain silhouettes: a high massif to the north-east, lower coastal ridge to the south.
    this.ridge(4700, 60, 250, .8, 21, 1.5); this.ridge(3000, 10, 105, .56, 8, .5);
  }
  /** A line of hills on the horizon. R distance, base and top heights, far 0..1 share of haze, peak an extra massif, rock and wood their colours. */
  ridge(R, base, top, far, seed, peak, rock = [.115, .105, .075], wood = [.034, .050, .024], dir = 5.5) {
    const L = NOW.live ? NOW.live.a : this.look, day = L.night ? .0 : L.rain || L.dull ? .55 : 1, lit = [(L.rain || L.dull ? .2 : 1.7) * day, .26 * (day || .02), .32 * (day || .02), .42 * (day || .03)], v3 = a => `vec3(${a.map(v => v.toFixed(4))})`;
    const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthWrite: false, uniforms: { ...this.u, sun: { value: SUN }, haze: { value: HAZE }, lit: this.lit, far: { value: Math.min(1, far * (L.rain ? 1.5 : 1)) } }, vertexShader: 'varying vec3 vP; varying float vT; attribute float t; void main(){ vP=position; vT=t; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 vP; varying float vT; uniform sampler2D uNoise; uniform vec3 sun,haze; uniform float far,lit;
        float hgt(vec2 q){ return texture2D(uNoise,q).g*.62+texture2D(uNoise,q*3.7).b*.27+texture2D(uNoise,q*11.).g*.11; }
        void main(){ float az=atan(vP.z,vP.x); vec2 q=vec2(az*1.3+vP.y*.0002,vP.y*.00115+az*.2); float h0=hgt(q), hx=hgt(q+vec2(.006,0.)), hy=hgt(q+vec2(0.,.006)); vec3 inw=vec3(-cos(az),.75,-sin(az)), side=vec3(-sin(az),0.,cos(az)); vec3 n=normalize(inw-side*(hx-h0)*15.+vec3(0.,1.,0.)*(h0-hy)*11.);
          float wood=smoothstep(.3,.52,h0+.16*(1.-vT)); vec3 c=mix(${v3(rock)},${v3(wood)},wood)*lit*(max(dot(n,sun),0.)*${lit[0].toFixed(3)}+${v3(lit.slice(1))});
          float air=far*(1.-.38*vT); gl_FragColor=vec4(mix(c,haze${L.night ? '' : '*vec3(.86,.95,1.06)'},air),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    const rr = rand(seed), o = Array.from({ length: 9 }, (_, k) => [Math.round(3 * 1.9 ** k) + (k ? 1 : 0), rr() * 6.28, .52 ** k]), P = [], C = [], I = [], M = 900, rows = 6;
    for (let i = 0; i <= M; i++) { const a = i / M * Math.PI * 2; let n = 0; for (const [q, ph, am] of o) n += (1 - Math.abs(Math.sin(a * q / 2 + ph))) * am; const big = Math.exp(-(((a - dir + 9.42) % 6.283 - 3.14) ** 2) / .5) * peak, y = base + (n * .5 + big) * top;
      for (let k = 0; k <= rows; k++) { const t = k / rows, rad = R + t * R * .2; P.push(Math.cos(a) * rad, -60 + (y + 60) * Math.pow(t, .85), Math.sin(a) * rad); C.push(t); } }
    for (let i = 0; i < M; i++) for (let k = 0; k < rows; k++) { const q = i * (rows + 1) + k; I.push(q, q + rows + 1, q + 1, q + 1, q + rows + 1, q + rows + 2); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('t', new THREE.Float32BufferAttribute(C, 1)); G.setIndex(I);
    const m = this.add(G, mat, { mirror: false }); m.renderOrder = far > .7 ? -6 : -5; m.frustumCulled = false;
  }
  /** 0 steel rail, 1 tyres, 2 concrete with advertising. room: metres between road and wall. */
  wallKind(side, i, s, room) { return side === this.ps && this.track.pit[i] === 1 ? 2 : room > 17 ? 1 : side !== this.ps && (s > this.track.length - 310 || s < 700) ? 2 : 0; }
  /** Whether a catch fence stands behind the barrier here. */
  fenced() { return true; }
  /** Bushes per metre of open bank, 0 for none. */
  get wild() { return 0; }
  /** Steps of the lap where a stand is built, one set per side. */
  get built() { return this._built ??= [0, 1].map(side => new Set((this.data.STANDS || []).filter(q => q.side === side).flatMap(q => q.i.flatMap(i => [-4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => i * 2 + k))))); }
  barriers() {
    const T = this.track, N = T.N, armco = new Strip(), tyre = new Strip(), wall = new MeshBuilder(), fence = new Strip(), cap = new Strip(), bare = new Strip(), lean = new Strip(), sand = new Strip(), posts = new MeshBuilder(), P4 = Math.max(1, Math.round(4 / T.h));
    const PANEL = 8.6, fits = [new Map(), new Map()], whole = (side, c) => { const m = fits[side]; if (m.has(c)) return m.get(c); let ok = c >= 0 && (c + 1) * PANEL <= T.length; const bar = T.bar[side]; for (let i = Math.floor(c * PANEL / T.h + 1e-6); ok && i * T.h < (c + 1) * PANEL - .01; i++) ok = i < N && Math.abs(bar[i] - bar[(i + 1) % N]) <= 1.6 && !this.crossed(side, i) && this.wallKind(side, i, i * T.h, bar[i] - T.w[side][i]) === 2; m.set(c, ok); return ok; };
    for (const side of [0, 1]) { const sg = side ? -1 : 1, bar = T.bar[side];
      for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = bar[i], b = bar[j]; if (Math.abs(a - b) > 1.6 || this.crossed(side, i)) continue;
        const s0 = i * T.h, s1 = s0 + T.h, ty = this.wallKind(side, i, s0, a - T.w[side][i]);
        const A = this.Q(i, sg * a), B = this.Q(i + 1, sg * b), up = (p, y) => [p[0], p[1] + y, p[2]], set = (i, l, y) => this.Q(i, sg * l, y);
        if (ty === 0) { const on = (l, y) => [this.Q(i, sg * (a - l), y), this.Q(i + 1, sg * (b - l), y)]; let [u, v] = on(STEEL[0][0], STEEL[0][1]); for (let k = 1; k < STEEL.length; k++) { const [m, n] = on(STEEL[k][0], STEEL[k][1]); armco.quad(u, v, n, m, s0 / 4, s1 / 4, side, (STEEL[k - 1][1] + .3) / 1.37, (STEEL[k][1] + .3) / 1.37); u = m; v = n; } }
        if (ty === 1) { { const n = Math.max(8, Math.round(T.h * 4)), P = f => { const s = s0 + f * T.h, l = .13 * Math.abs(Math.sin(s / .5 * Math.PI)), p = this.Q(i, sg * (a - l)), q = this.Q(i + 1, sg * (b - l)); return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f]; }; for (let k = 0, u = P(0); k < n; k++) { const v = P((k + 1) / n); tyre.quad(up(u, -.3), up(v, -.3), up(v, 1.12), up(u, 1.12), (s0 + k / n * T.h) / 4, (s0 + (k + 1) / n * T.h) / 4, side); u = v; } } cap.quad(up(A, 1.12), up(B, 1.12), set(i + 1, b + .9, 1.12), set(i, a + .9, 1.12), 0, 1, side); }
        if (ty > 1) { if (ty === 3) (this.sandy?.(s0) ? sand : bare).quad(up(A, -.3), up(B, -.3), up(B, 1.15), up(A, 1.15), s0 / 48, s1 / 48, side); else { const k = side ? 1 : -1, mix = (p, q, f) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f];
            // Boards are whole panels: one name each, and plain concrete where a panel does not fit.
            for (let u = s0; u < s1 - .01;) { const c = Math.floor(u / PANEL + 1e-6), v = Math.min(s1, (c + 1) * PANEL), P = u > s0 ? mix(A, B, (u - s0) / T.h) : A, R = v < s1 ? mix(A, B, (v - s0) / T.h) : B; if (whole(side, c)) { const e = this.zone((c + .5) * PANEL); wall.quad(up(P, -.3), up(R, -.3), up(R, 1.15), up(P, 1.15), [u / PANEL * k, 1 - (e + 1.05) / ROWS, v / PANEL * k, 1 - (e + .015) / ROWS]); } else bare.quad(up(P, -.3), up(R, -.3), up(R, 1.15), up(P, 1.15), u / 48, v / 48, side); u = v; } } cap.quad(up(A, 1.15), up(B, 1.15), set(i + 1, b + .35, 1.15), set(i, a + .35, 1.15), 0, 1, side); }
        if ((ty !== 0 || side !== this.ps || T.pit[i] === 0) && this.fenced(side, i)) { const o = ty === 1 ? 1.3 : ty > 1 ? .2 : .25; if (!(ty === 2 && side === this.ps && T.pit[i])) {
            // A tall net on steel posts whose heads lean over the track.
            const u0 = i / P4, u1 = (i + 1) / P4; fence.quad(set(i, a + o, .9), set(i + 1, b + o, .9), set(i + 1, b + o, 3.7), set(i, a + o, 3.7), u0, u1, side); lean.quad(set(i, a + o, 3.7), set(i + 1, b + o, 3.7), set(i + 1, b + o - .55, 4.35), set(i, a + o - .55, 4.35), u0, u1, side);
            if (i % P4 === 0) this.post(posts, i, side, a + o);
          } }
      } }
    const r = rand(9), dirt = (x, w, h, n, a) => { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(40,34,26,${r() * a})`; x.fillRect(r() * w, r() * h, 1 + r() * 16, 1 + r() * 5); } };
    const A = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#6b7075'; x.fillRect(0, 0, w, h); for (let k = 0; k < 3; k++) { const y = 6 + k * 34, q = x.createLinearGradient(0, y, 0, y + 32); [['#e8ebec', 0], ['#9aa1a5', .22], ['#d3d7d9', .45], ['#7d8488', .7], ['#c0c5c8', .9], ['#565b5f', 1]].forEach(([c, t]) => q.addColorStop(t, c)); x.fillStyle = q; x.fillRect(0, y, w, 32); } x.fillStyle = 'rgba(50,54,58,.8)'; x.fillRect(120, 0, 12, h); dirt(x, w, h, 90, .22); });
    const Y = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#17181a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) for (let k = 0; k < 4; k++) { const q = x.createLinearGradient(i * 32, 0, i * 32 + 32, 0); q.addColorStop(0, '#0b0b0c'); q.addColorStop(.45, '#3a3b3e'); q.addColorStop(1, '#0b0b0c'); x.fillStyle = q; x.fillRect(i * 32 + 1, k * 32 + 2, 30, 28); }
      const Q = T.skin.tyre; if (Q) Q.forEach((c, i) => { x.fillStyle = c; x.fillRect(i * w / Q.length, 0, w / Q.length + 1, h); }); else { x.fillStyle = '#dcd8ce'; x.fillRect(0, 30, w, 50); x.fillStyle = '#a8231d'; x.fillRect(0, 30, w / 2, 50); } dirt(x, w, h, 120, .25); });
    const ads = [['TRAMUNTANA', '#4a2a9c', '#fff'], ['LLAMP ENERGIA', '#ffd23a', '#20180a'], ['Gregal Pneumàtics', '#f2efe7', '#c3281f'], ['PENYAL CAFÈ', '#7a2e1c', '#ffe9cf'], ['NÚVOL DADES', '#1f6fd1', '#fff'], ['Aigua Montsec', '#e8f5f2', '#0b6b62']];
    const W = canvasTex(2048, 64, (x, w, h) => { const n = ads.length, k = w / n; ads.forEach(([t, b, f], i) => { x.fillStyle = b; x.fillRect(i * k, 0, k, h); x.fillStyle = f; x.font = '700 34px "Saira Condensed", "Arial Narrow", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, (i + .5) * k, h * .5, k * .86); }); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, h - 6, w, 6); dirt(x, w, h, 160, .12); });
    this.adTex = W; const std = (map, rough, metal = 0) => aged(this.u, new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: metal, side: THREE.DoubleSide }), .7);
    const o = { receive: true, cast: true, tiles: 400 }; this.add(armco.build(), std(A, .42, .55), o); this.add(tyre.build(), std(Y, .9), o); if (wall.p.length) this.add(wall.build(), std(this.boardTex(), .55), o);
    if (bare.p.length) { const B = canvasTex(1024, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#b3b1aa'); g.addColorStop(.7, '#9a9892'); g.addColorStop(1, '#6f6d68'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 12; i++) { x.fillStyle = 'rgba(40,40,38,.7)'; x.fillRect(i * w / 12, 0, 3, h); x.fillStyle = 'rgba(255,255,250,.18)'; x.fillRect(i * w / 12 + 3, 0, 2, h); } dirt(x, w, h, 260, .2); for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(18,18,20,${.1 + r() * .35})`; x.fillRect(r() * w, h * (.4 + r() * .45), 40 + r() * 200, 1 + r() * 5); } }); this.add(bare.build(), std(B, .75), o); if (sand.p.length) { const m = std(B, .8); m.color.set(0xfff0d2); this.add(sand.build(), m, o); } }
    this.add(cap.build(), new THREE.MeshLambertMaterial({ color: 0x8d8f90, side: THREE.DoubleSide }), { tiles: 600 });
    for (const [g, y0, y1] of [[fence, 0, 2.8], [lean, 0, .85]]) if (g.p.length) for (const f of this.add(g.build(), this.netMat(P4 * T.h, y1), { mirror: false, tiles: 400 })) f.renderOrder = 4;
    if (posts.p.length) this.add(posts.build(), aged(this.u, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), .5), { cast: true, mirror: false, tiles: 260 });
  }

  /** One post of the catch fence, its head bent over the track. */
  post(m, i, side, l, y0 = .5, h = 3.7) {
    const T = this.track, sg = side ? -1 : 1, p = this.Q(i, sg * (l + .07)), t = [T.tx[i % T.N], T.tz[i % T.N]], n = [-t[1] * sg, t[0] * sg], col = 0xb4b9bc, q = (e, f, y) => [p[0] + t[0] * e - n[0] * f, p[1] + y, p[2] + t[1] * e - n[1] * f]; m.box([p[0], p[2]], t, .09, .13, p[1] + y0, p[1] + h + .02, col);
    for (const e of [-.045, .045]) m.quad(q(e, -.06, h - .02), q(e, .07, h - .02), q(e, .66, h + .66), q(e, .58, h + .72), undefined, col); m.quad(q(-.045, .07, h - .02), q(.045, .07, h - .02), q(.045, .66, h + .66), q(-.045, .66, h + .66), undefined, col);
  }
  /** Galvanised net: five-centimetre squares and steel cables, averaged exactly at every distance, so it is a net up close and a pale veil far away. */
  netMat(post, high) {
    return patch(new THREE.MeshLambertMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false }), this.u, 'varying vec2 vF;', 'vF=uv;', `varying vec2 vF; float gl(float p,float w,float N){ float a=p+.5*w, b=p-.5*w; return (floor(a)+min(fract(a)*N,1.)-floor(b)-min(fract(b)*N,1.))/(N*w); } float bar(float d,float t,float w){ float W=max(t,w); return clamp((W*.5+w*.5-d)/w,0.,1.)*t/W; }`,
      `{ vec2 m=vec2(vF.x*${post.toFixed(3)},vF.y*${high.toFixed(2)}), w=max(fwidth(m),vec2(1e-4)); vec3 fn=normalize(cross(dFdx(vW),dFdy(vW))), v=normalize(cameraPosition-vW); float edge=1./clamp(abs(dot(fn,v)),.22,1.); float x=gl(m.x/.075,w.x/.075,8.), y=gl(m.y/.075,w.y/.075,9.); float net=1.-(1.-min(.85,x*edge))*(1.-y), cable=max(bar(abs(m.y-1.*floor(m.y+.5)),.016,w.y),bar(abs(m.y-${high.toFixed(2)}),.05,w.y));
        float k=max(net*.92,cable); diffuseColor=vec4(mix(vec3(.56,.58,.59),vec3(.66,.68,.69),cable)*(.86+.28*texture2D(uNoise,vec2(m.x*.02,m.y*.2)).g)*cloudShade(vW.xz)*(1.-.2*uWet),k); }`);
  }

  /** Puts people behind the fences. each(side, j): how many rows stand there. o0: distance from the barrier. y0: height of the ground they stand on. */
  /** Whether the barrier line here runs over the tarmac of some other stretch: then there is none. */
  crossed(side, i) { const c = this._cross ??= [new Int8Array(this.track.N).fill(-1), new Int8Array(this.track.N).fill(-1)]; if (c[side][i] < 0) { let hit = 0; for (const [k, o] of [[i, 0], [i, .5], [i + 1, 0]]) { const p = this.P(k, (side ? -1 : 1) * (this.track.bar[side][k % this.track.N] + o)); if (this.gap(p[0], p[2]) < .15) hit = 1; } c[side][i] = hit; } return c[side][i] === 1; }
  /** Whether another stretch of the circuit lies right behind the barrier here, so nothing can stand there. */
  shared(side, j) {
    const T = this.track, N = T.N; if (!this._shared) { const cell = 40, key = (x, z) => Math.floor(x / cell) * 8192 + Math.floor(z / cell), map = new Map(); for (let i = 0; i < N; i += 2) { const k = key(T.x[i], T.z[i]); (map.get(k) || map.set(k, []).get(k)).push(i); }
      this._shared = [0, 1].map(sd => { const o = new Uint8Array(N), sg = sd ? -1 : 1; for (let i = 0; i < N; i++) for (const d of [1, 3.4, 6.5]) { const [x, , z] = this.P(i, sg * (T.bar[sd][i] + d)); for (let a = -1; a <= 1 && !o[i]; a++) for (let b = -1; b <= 1 && !o[i]; b++) for (const q of map.get(key(x + a * cell, z + b * cell)) || []) { const g = Math.abs(i - q); if (Math.min(g, N - g) * T.h < 60) continue; const dx = x - T.x[q], dz = z - T.z[q], l = -dx * T.tz[q] + dz * T.tx[q]; if (Math.abs(dx * T.tx[q] + dz * T.tz[q]) < 4 && l < T.bar[0][q] && l > -T.bar[1][q]) { o[i] = 1; break; } } } return o; }); }
    return this._shared[side][(j % N + N) % N] === 1;
  }
  audience(each, o0, y0) {
    const T = this.track, m = new MeshBuilder(), r = rand(64); let n = 0; for (const side of [0, 1]) { const sg = side ? -1 : 1; for (let j = 0; j < T.N; j++) { const rows = each(side, j); if (!rows || this.shared(side, j)) continue; for (let row = 0; row < rows; row++) for (let q = r() * .5; q < T.h; q += .56 + r() * r() * 1.6) { const f = q / T.h, k = (j + 1) % T.N, o = o0 + row * .85 + r() * .35, a = this.Q(j, sg * (T.bar[side][j] + o)), b = this.Q(k, sg * (T.bar[side][k] + o)); const px = a[0] + (b[0] - a[0]) * f, pz = a[2] + (b[2] - a[2]) * f; if (this.gap(px, pz, 1) < .4) continue; person(m, [px, a[1] + (b[1] - a[1]) * f + y0 + row * .16, pz], [T.tx[j], T.tz[j]], r); n++; } } }
    if (n) this.add(m.build(), aged(this.u, new THREE.MeshLambertMaterial({ map: peopleTex(), side: THREE.DoubleSide, alphaTest: .4, ...(this.look.night ? { emissive: 0x141210 } : {}) }), .15), { tiles: 300 }); this.people = n;
  }
  /** Sixteen rows of people as they sit on a grandstand, for the steps to wear. Friends come in the same colours, seats stay empty in patches, and behind every row it is dark. */
  crowdTex() {
    const r = rand(17), calm = [[222, 218, 208], [200, 197, 190], [226, 224, 218], [52, 62, 94], [62, 62, 68], [84, 90, 100], [96, 116, 150], [140, 146, 150], [48, 50, 58], [178, 168, 150], [206, 200, 186]], loud = this.shirts || FANS[this.track.id] || [[178, 40, 34], [206, 162, 58], [44, 92, 142], [54, 98, 72], [190, 96, 50], [138, 40, 42]], skins = [[205, 158, 126], [176, 124, 92], [218, 178, 148], [120, 78, 54]], hair = [[38, 28, 22], [70, 50, 34], [24, 22, 22], [130, 100, 64], [96, 92, 88]], of = a => a[r() * a.length | 0], css = (c, l) => `rgb(${c.map(v => Math.min(255, v * l) | 0)})`;
    return canvasTex(2048, 1024, (x, w, h) => {
      const rows = 16, rh = h / rows, seats = CHAIRS, sw = w / seats, full = Array.from({ length: 8 * 14 }, () => r()), taste = Array.from({ length: 8 * 14 }, () => of(loud)); x.lineCap = 'round';
      // Nothing between the people: through the gaps one sees the row behind. The clear part still carries a colour, or every head would get a black rim from far away.
      x.clearRect(0, 0, w, h); x.fillStyle = 'rgba(120,112,104,.06)'; x.fillRect(0, 0, w, h);
      for (let j = 0; j < rows; j++) { const y0 = j * rh; x.fillStyle = '#7d7b75'; x.fillRect(0, y0 + rh * .84, w, rh * .16); x.fillStyle = '#a3a19a'; x.fillRect(0, y0 + rh * .84, w, rh * .025);
        for (let i = 0; i < seats; i++) { const l = .88 + r() * .24, X = i * sw, block = (j >> 1) * 14 + (i / 4 | 0) % 14; if (i % 26 > 23) { x.fillStyle = i % 2 ? '#a19f98' : '#928f89'; x.fillRect(X, y0 + rh * .42, sw + 1, rh * .58); x.fillStyle = 'rgba(16,16,18,.45)'; x.fillRect(X, y0 + rh * .68, sw + 1, 4); continue; }
          x.fillStyle = css([64, 78, 116], l); x.beginPath(); x.roundRect(X + 4, y0 + rh * .46, sw - 8, rh * .40, 6); x.fill(); if (r() < (full[block] > .84 ? .7 : .06)) continue;
          const cx = X + sw * .5 + (r() - .5) * 7, y = y0 + rh * (.05 + r() * .12), c = r() < .40 ? taste[block] : r() < .24 ? of(loud) : of(calm), bw = sw * (.36 + r() * .09), sk = of(skins);
          const g = x.createLinearGradient(cx - bw, 0, cx + bw, 0); g.addColorStop(0, css(c, l * 1.12)); g.addColorStop(.6, css(c, l)); g.addColorStop(1, css(c, l * .68)); x.fillStyle = g; x.beginPath(); x.moveTo(cx - bw * .5, y + rh * .29); x.quadraticCurveTo(cx - bw, y + rh * .33, cx - bw, y + rh * .56); x.lineTo(cx - bw * .85, y0 + rh * .86); x.lineTo(cx + bw * .85, y0 + rh * .86); x.lineTo(cx + bw, y + rh * .56); x.quadraticCurveTo(cx + bw, y + rh * .33, cx + bw * .5, y + rh * .29); x.fill();
          x.strokeStyle = css(r() < .5 ? sk : c, l * .84); x.lineWidth = 6; const up = r() < .08; for (const e of [-1, 1]) { x.beginPath(); x.moveTo(cx + e * bw * .9, y + rh * .42); x.lineTo(cx + e * bw * (up ? 1.1 : .35), y + rh * (up ? .02 : .66)); x.stroke(); }
          x.fillStyle = css(sk, l); x.beginPath(); x.ellipse(cx, y + rh * .17, sw * .15, rh * .128, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(20,12,8,.24)'; x.beginPath(); x.ellipse(cx + sw * .05, y + rh * .2, sw * .10, rh * .1, 0, 0, 7); x.fill();
          x.fillStyle = r() < .34 ? css(r() < .5 ? taste[block] : of(calm), l) : css(of(hair), l); x.beginPath(); x.ellipse(cx, y + rh * .13, sw * .168, rh * .118, 0, Math.PI, 0); x.fill(); } }
    }, { aniso: 8 });
  }
  stands() {
    const T = this.track, seats = new MeshBuilder(), solid = new MeshBuilder(), scaf = new MeshBuilder(), conc = new MeshBuilder(), N0 = T.N / 2;
    for (const st of this.fitted(this.data.STANDS)) {
      const sg = st.side ? -1 : 1, n = st.i.length, rows = []; const top = st.top || (st.n.includes('principal') ? 17 : 11);
      for (let k = 0; k < n; k++) { const i = st.i[k] * 2, w = T.w[st.side][i], a = st.a[k] + w, b = Math.max(st.a[k] + 4, st.b[k]) + w; const F = this.Q(i, sg * a), B = this.Q(i, sg * b), y = Math.min(F[1], T.y[i] + 6); rows.push({ F: [F[0], y, F[2]], B: [B[0], y, B[2]], s: i * T.h }); }
      const up = (p, y) => [p[0], p[1] + y, p[2]], mix = (p, q, t, y) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + y, p[2] + (q[2] - p[2]) * t]; let run = 0; const mid = rows[n >> 1], R = Math.max(5, Math.min(24, Math.round(Math.min(Math.hypot(mid.F[0] - mid.B[0], mid.F[2] - mid.B[2]) * .92 / .86, (top - 2.6) / .34)))), tall = Math.max(1.02, (top - 2.6) / R + .42), k0 = st.i[0] % 16;
      for (let k = 0; k < n - 1; k++) { let p = rows[k], q = rows[k + 1]; const len = Math.hypot(p.F[0] - q.F[0], p.F[2] - q.F[2]), u0 = run / 26, u1 = (run += len) / 26; 
        const Q = (m, a, b, c, d, uv, col) => st.side ? m.quad(b, a, d, c, uv && [uv[2], uv[1], uv[0], uv[3]], col) : m.quad(a, b, c, d, uv, col);
        // Real steps: every row of people stands upright behind the one in front, half a metre higher.
        for (let e = 0; e < R; e++) { const t = e / R * .92, t2 = (e + 1) / R * .92, y = 2.6 + (top - 2.6) * e / R, v = (e * 5 + k0) % 16 / 16; Q(seats, mix(p.F, p.B, t, y), mix(q.F, q.B, t, y), mix(q.F, q.B, t, y + tall), mix(p.F, p.B, t, y + tall), [u0 + e * .137, v, u1 + e * .137, v + 1 / 16]); Q(solid, mix(p.F, p.B, t, y + .02), mix(q.F, q.B, t, y + .02), mix(q.F, q.B, t2, y + .02), mix(p.F, p.B, t2, y + .02), 0, 0x4a4a4c); }
        Q(solid, up(p.F, -2), up(q.F, -2), up(q.F, 3.4), up(p.F, 3.4), 0, 0xc6c5bf); Q(st.roof ? conc : scaf, up(q.B, -4), up(p.B, -4), up(p.B, top + 1.4), up(q.B, top + 1.4), [u1 * 26, -4, u0 * 26, top + 1.4], 0xffffff);
        Q(solid, mix(p.F, p.B, .92, top), mix(q.F, q.B, .92, top), up(q.B, top), up(p.B, top), 0, 0x9b9d9e);
        if (st.roof) { const h = top + 6.5; Q(solid, mix(p.F, p.B, .12, h + 1.4), mix(q.F, q.B, .12, h + 1.4), up(q.B, h), up(p.B, h), 0, 0xf3f2ee); Q(solid, up(p.B, h - .4), up(q.B, h - .4), mix(q.F, q.B, .12, h + .9), mix(p.F, p.B, .12, h + .9), 0, 0xc9cacb); Q(solid, mix(p.F, p.B, .12, h + .7), mix(q.F, q.B, .12, h + .7), mix(q.F, q.B, .12, h + 1.5), mix(p.F, p.B, .12, h + 1.5), 0, 0x4a2a9c);
          const c = mix(p.F, p.B, .8, 0), dir = [(q.F[0] - p.F[0]) / len, (q.F[2] - p.F[2]) / len]; solid.box([c[0], c[2]], dir, .5, .5, c[1] + top * .7, c[1] + h, 0xd6d6d2); } }
      for (const e of [rows[0], rows[n - 1]]) { const a = up(e.F, -2), b = up(e.B, -4), c = up(e.B, top + 1.4), d = up(e.F, 3.4); (st.roof ? conc : scaf).quad(a, b, c, d, [0, -3, Math.hypot(e.F[0] - e.B[0], e.F[2] - e.B[2]), top + 1.4], 0xffffff); }
      const m = rows[n >> 1]; this.blockers.push({ len: run, x: (m.F[0] + m.B[0]) / 2, z: (m.F[2] + m.B[2]) / 2 }); for (let k = 0; k < n; k += 6) (this.seats ??= []).push([rows[k].F[0], rows[k].F[2], Math.min(1, run / 90) * (6 * T.h * 2 / 40)]);
    }
    // People catch the light on heads, shoulders and knees, not only on the chest: they are lit as if they leaned back.
    const sit = seats.build(); { const N = sit.attributes.normal; for (let i = 0; i < N.count; i++) { const x = N.getX(i), z = N.getZ(i), s = N.getY(i) < -.2 ? -1 : 1; N.setXYZ(i, x * .62, .78 * s, z * .62); } }
    this.add(sit, alive(aged(this.u, new THREE.MeshLambertMaterial({ map: this.crowd = this.crowdTex(), side: THREE.DoubleSide, color: new THREE.Color(1.35, 1.35, 1.36), alphaTest: .45, alphaToCoverage: true, emissiveMap: this.crowd, emissive: this.look.night ? 0x6a6660 : this.look.rain ? 0x2c2d30 : 0x5c5a55 }), .35), this.look.night), { receive: true });
    for (const [m, k] of [[scaf, 1], [conc, 0]]) if (m.p.length) this.add(m.build(), this.standBack(k), { cast: true, receive: true, tiles: 400 });
    this.solids = this.add(solid.build(), aged(this.u, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), { cast: true, receive: true, tiles: 400 });
  }

  pits() {
    const T = this.track, b = this.data.PIT_BUILDING || { i0: 0, i1: 0, a: 9, b: 20 }, i0 = b.i0 * 2, i1 = b.i1 * 2 + (b.i1 < b.i0 ? T.N : 0), m = new MeshBuilder(), face = new MeshBuilder(), ps = this.ps, sd = ps ? -1 : 1, w = i => T.w[ps][(i % T.N + T.N) % T.N], up = (p, y) => [p[0], p[1] + y, p[2]];
    const base = i => { const p = this.Q(i, sd * (b.a + w(i))); return p; }, back = i => { const p = this.Q(i, sd * (b.b + w(i))); return [p[0], base(i)[1], p[2]]; }, over = i => { const p = this.P(i, sd * (b.a - 5.5 + w(i))); return [p[0], base(i)[1], p[2]]; };
    if (!b) return; const step = 8, bay = 24;
    for (let i = i0; i < i1; i += step) { const j = Math.min(i1, i + step), A = base(i), B = base(j), C = back(i), D = back(j), u = (i - i0) * T.h / bay, v = (j - i0) * T.h / bay;
      face.quad(A, B, up(B, 12), up(A, 12), [u, 0, v, 1]); m.quad(D, C, up(C, 12), up(D, 12), undefined, 0xd9d8d3); const O = over(i), P = over(j);
      m.quad(up(O, 13), up(P, 13), up(D, 12.4), up(C, 12.4), undefined, 0xf1f0ec); m.quad(up(C, 12), up(D, 12), up(P, 12.5), up(O, 12.5), undefined, 0xb7b9bb); m.quad(up(O, 12.45), up(P, 12.45), up(P, 13.05), up(O, 13.05), undefined, 0x4a2a9c);
      if ((i - i0) % 24 === 0) { m.box([O[0], O[2]], [1, 0], .35, .35, O[1] + 4.2, O[1] + 12.6, 0xe4e4e0); } }
    for (const i of [i0, i1]) { const A = base(i), C = back(i); m.quad(A, C, up(C, 12.4), up(A, 12.4), undefined, 0xe2e0da); m.quad(C, A, up(A, 12.4), up(C, 12.4), undefined, 0xe2e0da); }
    const cols = ['#4a2a9c', '#d8432e', '#1f6fd1', '#e3a21a', '#1c8b6d', '#33363d'];
    const tex = canvasTex(1024, 512, (x, W, H) => { x.fillStyle = '#e6e4de'; x.fillRect(0, 0, W, H); const gy = H * .63;
      for (let k = 0; k < 4; k++) { const X = k * W / 4, bw = W / 4; const g = x.createLinearGradient(0, gy, 0, H); g.addColorStop(0, '#d8dde0'); g.addColorStop(.16, '#77808a'); g.addColorStop(1, '#23262b'); x.fillStyle = g; x.fillRect(X + 12, gy + 14, bw - 24, H - gy - 14); x.fillStyle = cols[(k >> 1) * 2]; x.fillRect(X + 12, gy - 10, bw - 24, 26); x.fillStyle = 'rgba(255,255,255,.85)'; for (let q = 0; q < 3; q++) x.fillRect(X + 34 + q * 66, gy + 22, 46, 5); x.fillStyle = '#c33'; x.fillRect(X + 26, H - 60, 34, 60); x.fillStyle = '#3c4047'; x.fillRect(X + bw - 70, H - 78, 44, 78); x.fillStyle = cols[(k >> 1) * 2]; x.fillRect(X + 90, H - 34, 84, 16); }
      const glass = (y, h) => { const g = x.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#6f93b2'); g.addColorStop(.5, '#38536b'); g.addColorStop(1, '#1f3040'); x.fillStyle = g; x.fillRect(0, y, W, h); x.fillStyle = 'rgba(235,238,240,.9)'; for (let k = 0; k <= 16; k++) x.fillRect(k * W / 16 - 2, y, 4, h); }; glass(H * .06, H * .2); glass(H * .34, H * .19); x.fillStyle = '#c8c7c1'; x.fillRect(0, H * .29, W, 8); x.fillRect(0, H * .56, W, 8); });
    this.add(face.build(), new THREE.MeshStandardMaterial({ map: tex, roughness: .3, metalness: .1, side: THREE.DoubleSide }), { cast: true, receive: true });
    // Pit-wall stands, one per garage pair.
    for (let i = i0 + 10; i < i1 - 10; i += 22) { const j = i % T.N, p = this.Q(i, sd * (T.bar[ps][j] + 1.3)), d = [T.tx[j], T.tz[j]]; m.box([p[0], p[2]], d, 5.5, 1.3, p[1], p[1] + 1.05, 0x2b2d33); for (const e of [-2.5, 2.5]) m.box([p[0] + d[0] * e, p[2] + d[1] * e], d, .1, .1, p[1] + 1, p[1] + 2.6, 0xd0d0cc); m.box([p[0], p[2]], d, 6, 1.9, p[1] + 2.6, p[1] + 2.75, [0x4a2a9c, 0xd8432e, 0x1f6fd1, 0xe3a21a, 0x1c8b6d, 0x33363d][(i / 22 | 0) % 6]); m.box([p[0], p[2]], d, 4.6, .1, p[1] + 1.35, p[1] + 1.95, 0x101216); }
    // Control tower at the line end of the pits.
    const q = this.Q(i0 - 8, sd * (b.a + 8 + w(i0))), d = [T.tx[i0], T.tz[i0]]; m.box([q[0], q[2]], d, 13, 14, q[1] - 2, q[1] + 23, 0xe7e5df); m.box([q[0], q[2]], d, 13.6, 14.6, q[1] + 15, q[1] + 18.4, 0x2c4356); m.box([q[0], q[2]], d, 13.6, 14.6, q[1] + 19.4, q[1] + 22.2, 0x2c4356); m.box([q[0], q[2]], d, 15.5, 16.5, q[1] + 23, q[1] + 23.8, 0xf4f3ef);
    this.add(m.build(), aged(this.u, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), { cast: true, receive: true });
  }

  /** Start gantry; m collects the plain parts. */
  gantry(m) {
    const T = this.track, d0 = [T.tx[0], T.tz[0]], n0 = [-d0[1], d0[0]];
    // Start gantry with five light panels.
    const wl = T.bar[1][0] + 1, i = 5, ww = 13, p = this.P(i, 0), leg = l => this.Q(i, l), A = leg(-wl), B = leg(T.bar[0][i] + .6);
    m.box([A[0], A[2]], d0, .7, .7, A[1] - .5, p[1] + 8.4, 0xd9d9d4); m.box([B[0], B[2]], d0, .7, .7, B[1] - .5, p[1] + 8.4, 0xd9d9d4);
    const c = [(A[0] + B[0]) / 2, (A[2] + B[2]) / 2], len = Math.hypot(A[0] - B[0], A[2] - B[2]); m.box(c, n0, len, 1.1, p[1] + 6.9, p[1] + 8.4, 0x3c2388);
    this.lamps = []; const back = new MeshBuilder();
    for (let k = 0; k < 5; k++) { const l = (k - 2) * 1.5, q = this.P(i, l); back.box([q[0] - d0[0] * .75, q[2] - d0[1] * .75], n0, 1, .35, p[1] + 5.35, p[1] + 6.9, 0x111214);
      const mat = new THREE.MeshBasicMaterial({ color: 0x2a0606 }), g = merge([tint(new THREE.CircleGeometry(.27, 20), 0xffffff, at(0, .36, 0)), tint(new THREE.CircleGeometry(.27, 20), 0xffffff, at(0, -.3, 0))]), s = new THREE.Mesh(g, mat); s.position.set(q[0] - d0[0] * .95, p[1] + 6.1, q[2] - d0[1] * .95); s.rotation.y = Math.atan2(-d0[0], -d0[1]); this.scene.add(s); this.lamps.push(mat); }
    const sign = canvasTex(1024, 64, (x, w, h) => { x.fillStyle = '#3c2388'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '800 50px "Saira Condensed","Arial Narrow",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(this.sign || 'VALLÈS', w * .5, h * .54); x.fillStyle = '#ff5a3c'; x.fillRect(0, 0, 150, h); x.fillRect(w - 150, 0, 150, h); });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.4), new THREE.MeshLambertMaterial({ map: sign })); s.position.set(c[0] - d0[0] * .58, p[1] + 7.65, c[1] - d0[1] * .58); s.rotation.y = Math.atan2(-d0[0], -d0[1]); this.scene.add(s);
    this.add(back.build(), aged(this.u, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  }
  /** The chequered flag, out for the last lap: hung from the gantry and waved. */
  chequer(m) {
    const T = this.track, i = 5, d = [T.tx[i], T.tz[i]], n = [-d[1], d[0]], p = this.P(i, T.at(T.line, i * T.h) > 0 ? -1.2 : 1.2), g = new THREE.PlaneGeometry(3.6, 2.4, 18, 10); const tex = canvasTex(192, 128, (x, w, h) => { for (let a = 0; a < 6; a++) for (let b = 0; b < 4; b++) { x.fillStyle = (a + b) % 2 ? '#f6f6f4' : '#0c0d10'; x.fillRect(a * 32, b * 32, 32, 32); } });
    const f = this.flag = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, ...(this.look.night ? { emissiveMap: tex, emissive: 0x8a8a88 } : {}) })); f.position.set(p[0] - d[0] * 1.1, p[1] + 5.5, p[2] - d[1] * 1.1); f.rotation.y = Math.atan2(-d[0], -d[1]); f.frustumCulled = false; f.visible = false; this.flat = g.attributes.position.array.slice(); this.scene.add(f);
  }
  wave(t) { const f = this.flag; if (!f?.visible) return; const P = f.geometry.attributes.position, A = this.flat, sw = Math.sin(t * 5.2) * .5; for (let i = 0; i < P.count; i++) { const x = A[i * 3] + 1.8, y = A[i * 3 + 1], k = x / 3.6, a = sw * k; P.setXYZ(i, (x * Math.cos(a) - (y - 1.2) * Math.sin(a)) - 1.8, x * Math.sin(a) + (y - 1.2) * Math.cos(a) + 1.2 - k * .25, Math.sin(t * 11 - x * 2.6 + y) * .30 * k); } P.needsUpdate = true; f.geometry.computeVertexNormals(); }
  /** Braking boards before the slow corners. */
  boards(m, off = 3.2) {
    const T = this.track;
    const boards = {}, tex = canvasTex(384, 128, (x) => ['150', '100', '50'].forEach((t, k) => { x.fillStyle = '#f7f6f2'; x.fillRect(k * 128, 0, 128, 128); x.fillStyle = '#15161a'; x.font = '800 78px "Saira Condensed","Arial Narrow",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, k * 128 + 64, 68); }));
    const bm = new MeshBuilder(), v = this.brakeV; let last = -1e9;
    for (const st of this.brakePoints) [150, 100, 50].forEach((d, k) => { const j = Math.round((st - d + 40) / T.h), jj = (j + T.N) % T.N, turn = T.k[(Math.round(st / T.h) + 40) % T.N] > 0 ? 0 : 1, n = [-T.tz[jj], T.tx[jj]];
      for (const side of [turn, 1 - turn]) { const sg = side ? -1 : 1, w = T.w[side][jj], bar = T.bar[side][jj], tight = bar < w + off + 1, a = this.Q(j, sg * (tight ? bar + .75 : Math.min(bar - .9, w + 7))), y = tight ? 1.25 : .7; if (this.gap(a[0], a[2]) < .9 || (side === this.ps && T.pit[jj])) continue;
        const L = (e, y) => [a[0] + n[0] * e, a[1] + y, a[2] + n[1] * e]; bm.quad(L(-.6, y), L(.6, y), L(.6, y + 1.2), L(-.6, y + 1.2), [k / 3, 0, (k + 1) / 3, 1]); m.box([a[0], a[2]], n, .08, .08, a[1] - .3, a[1] + y, 0x44474c); break; } });
    this.add(bm.build(), new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
  }
  /** Everyone and everything that works beside the road: posts with marshals, light panels, camera towers, photographers. */
  workers() {
    const T = this.track, W = this.props = new Props(this), r = rand(33), N = T.N, near = m => Math.round(m / T.h);
    const at = (j, side, out) => { const sg = side ? -1 : 1; j = (j % N + N) % N; return { j, side, p: this.Q(j, sg * (T.bar[side][j] + out)), dx: T.tx[j], dz: T.tz[j] }; };
    const free = (j, side) => { j = (j % N + N) % N; for (let k = -3; k <= 3; k++) if (Math.abs(T.bar[side][(j + k + N) % N] - T.bar[side][j]) > .9) return false; return !((side === this.ps && T.pit[j]) || this.shared(side, j) || this.crossed(side, j) || this.empty?.(side, j)); }, roomy = (q, a, b = 1.3) => { const nx = q.side ? q.dz : -q.dz, nz = q.side ? -q.dx : q.dx; for (const e of [-a, 0, a]) for (const o of [0, b]) if (this.gap(q.p[0] + q.dx * e + nx * o, q.p[2] + q.dz * e + nz * o, 1) < .5) return false; for (const m of W.all) if (Math.hypot(m.userData.x - q.p[0], m.userData.z - q.p[2]) < 1.2 + a * 1.5) return false; return true; };
    const put = (kind, q, e = 0, o = 0, up = 0, opt) => { const nx = q.side ? q.dz : -q.dz, nz = q.side ? -q.dx : q.dx; return W.put(kind, q.p[0] + q.dx * e + nx * o, q.p[1] + up, q.p[2] + q.dz * e + nz * o, q.dx, q.dz, q.side, opt); }, built = (side, j) => { for (let k = -2; k <= 2; k++) if (this.built[side].has((j + k + N) % N)) return true; return false; };
    // A post every three hundred metres or so, always on the side with room for it.
    for (let j = near(170); j < N - near(60); j += near(250 + r() * 90)) { let side = r() < .5 ? 0 : 1, q = null; for (let t = 0; t < 2 && !q; t++, side = 1 - side) { if (!free(j, side)) continue; const c = at(j, side, this.street ? 1.0 : 2.9); if (this.street ? roomy(c, .8, .4) : !built(side, j) && roomy(c, 1.9, 2.2)) q = c; } if (!q) continue;
      if (!this.street) { put('post', q); put('flag', q, .5, -.15, 1.25, { face: .7, far: 190 }); put('idle', q, -.45, .15, 1.25, { face: .3, far: 190 }); } else { put('flag', q, .5, 0, 0, { face: .7, far: 170 }); put('idle', q, -.6, .1, 0, { face: .2, far: 170 }); }
      const f = at(j - near(9), q.side, .55); if (free(f.j, q.side)) put('panel', f, 0, 0, .15, { face: 1.15, far: 260 }); }
    // A camera at the way into the slowest corners, on the outside, and photographers where the cars come closest.
    const slow = [], v = i => Math.abs(T.k[(i + N) % N]); for (let i = 0; i < N; i++) if (v(i) > .012) { let top = true; for (let k = -near(70); k <= near(70) && top; k++) if (v(i + k) > v(i)) top = false; if (top) slow.push(i); }
    slow.forEach((i, n) => { const out = T.k[i] > 0 ? 1 : 0, a = i - near(24); for (const side of [out, 1 - out]) { const j = (a + N) % N; if (this.street || built(side, j) || !free(j, side)) continue; const q = at(j, side, 3.0); if (!roomy(q, 1.5, 1.6)) continue; put('tower', q, 0, 0, 0, { face: .45 }); put('idle', q, .15, .42, 2.36, { far: 200 }); break; }
      for (const side of [out, 1 - out]) for (let k = 0; k < 2 + (n & 1); k++) { const j = (i + near(4 + k * 5) + N) % N; if (!free(j, side) || this.wallKind(side, j, j * T.h, T.bar[side][j] - T.w[side][j]) === 1) continue; const q = at(j, side, .95); if (roomy(q, .4, .3)) put('lens', q, 0, 0, 0, { face: .4 + .3 * r(), far: 170 }); } });
  }
  furniture() {
    const T = this.track, m = new MeshBuilder(); this.gantry(m); this.boards(m); this.chequer(m);
    this.workers();
    for (let j = 30; j < T.N; j += 150) { const side = j % 300 ? 1 : 0, sg = side ? -1 : 1; if (this.look.night || (side === this.ps && T.pit[j]) || this.shared(side, j)) continue; const q = this.Q(j, sg * (T.bar[side][j] + 4)); if (this.gap(q[0], q[2], 1) < .8) continue; m.box([q[0], q[2]], [1, 0], .3, .3, q[1] - 1, q[1] + 21, 0xa7abad); m.box([q[0], q[2]], [T.tx[j], T.tz[j]], 3, .5, q[1] + 20.6, q[1] + 21.9, 0x6c7074); }
    this.add(m.build(), aged(this.u, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), { cast: true, receive: true });
    // Flags above the main straight.
    const flags = new MeshBuilder(), pal = [0xffd23a, 0xc3281f, 0x4a2a9c, 0xf4f3ef, 0x1f6fd1];
    for (let j = 40, k = 0; j < 330; j += 17, k++) { const q = this.Q(j, (this.ps ? 1 : -1) * (T.bar[1 - this.ps][j] + 2.2)); flags.box([q[0], q[2]], [1, 0], .09, .09, q[1], q[1] + 8, 0xdddddd); const a = [q[0], q[1] + 8, q[2]], e = [.86, -.5]; for (const f of [1, -1]) flags.quad([a[0], a[1] - 1.5, a[2]], [a[0] + e[0] * 2.4, a[1] - 1.75, a[2] + e[1] * 2.4], [a[0] + e[0] * 2.4, a[1] - .25, a[2] + e[1] * 2.4], a, undefined, pal[k % 5]); }
    this.add(flags.build(), aged(this.u, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), .3), { cast: true });
  }
  /** Grass along the edge of the road, and tall weeds behind the fences: close things rushing past are what speed looks like. */
  tufts() {
    const T = this.track, r = rand(91), p = [], u = [], c = [], N = [], col = new THREE.Color();
    this.carpet = new Carpet(this, this.splatT, this.splatB); if (!this.wild) return;
    for (const side of [0, 1]) { const sg = side ? -1 : 1;
      for (let j = 0; j < T.N; j++) { if (this.empty?.(side, j) || this.built[side].has(j) || (side === this.ps && T.pit[j]) ) continue; for (let n = 0; n < 2; n++) { const A = this.Q(j, sg * (T.bar[side][j] + .5 + r() ** 1.4 * 11)), x = A[0] + (r() - .5) * T.h, z = A[2] + (r() - .5) * T.h, y = A[1] - .04, a = r() * 3.14, w = this.gap(x, z, 1) < .35 ? 0 : .45 + r() * .5, h = .32 + r() ** 1.5 * .62, dx = Math.cos(a) * w, dz = Math.sin(a) * w, k = (r() * 4 | 0) / 4; if (!w) continue; col.setHSL(.175 + r() * .065, .34 + r() * .16, .11 + r() * .09);
        for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { p.push(x + dx * s, y + t * h, z + dz * s); u.push(k + (s + 1) / 8, t); c.push(col.r, col.g, col.b); N.push(0, 1, 0); } } } }
    const S = 64; let tex = canvasTex(S * 4, S, (x, w, h) => { x.clearRect(0, 0, w, h); for (let k = 0; k < 4; k++) for (let i = 0; i < 26; i++) { const a = k * S + 6 + r() * (S - 12), t = h * (.2 + r() * .75), b = (r() - .5) * 22, l = 150 + r() * 105 | 0; x.strokeStyle = `rgb(${l},${l},${l * .8 | 0})`; x.lineWidth = 2 + r() * 2.4; x.beginPath(); x.moveTo(a, h); x.quadraticCurveTo(a, h - t * .6, Math.min(k * S + S - 3, Math.max(k * S + 3, a + b)), h - t); x.stroke(); } }, { clamp: true, read: true });
    { const c = tex.image, q = c.getContext('2d').getImageData(0, 0, S * 4, S), d = q.data, o = new Uint8Array(d.length); for (let y = 0; y < S; y++) for (let x = 0; x < S * 4; x++) { const a = (y * S * 4 + x) * 4, b = ((S - 1 - y) * S * 4 + x) * 4, f = d[a + 3] > 40; for (let k = 0; k < 3; k++) o[b + k] = f ? d[a + k] : k === 2 ? 160 : 200; o[b + 3] = d[a + 3]; } tex = new THREE.DataTexture(o, S * 4, S); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    const gm = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, alphaTest: .4, side: THREE.DoubleSide }); gm.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'); };
    this.grass = this.add(g, gm, { mirror: false, receive: true, tiles: 160 });
  }

  /** Boards belong to one name for hundreds of metres at a time, on both sides of the road, as they are sold. */
  get zones() { if (this._zones) return this._zones; const T = this.track, A = T.skin.ads || [0, 6, 9, 3], r = rand(T.N % 9973 + 7), z = []; let at = 0, k = 0; while (at < T.length) { const l = 230 + r() * 330; z.push([at, at + l > T.length - 160 ? T.length + 9 : at + l, A[k++ % A.length]]); at = z.at(-1)[1]; } return this._zones = z; }
  board(s) { return [this.zone(s), ROWS]; }
  zone(s) { return (this.zones.find(q => s < q[1]) || this.zones[0])[2]; }
  zoneEnd(s) { return Math.ceil((this.zones.find(q => s < q[1]) || this.zones.at(-1))[1] / this.track.h); }
  boardTex() {
    return this._boards ??= canvasTex(1024, 128 * ROWS, (x, w, h) => BOARDS.forEach(([t, bg, fg, mark], i) => { const y = i * 128, twin = t.length < 8; x.fillStyle = bg; x.fillRect(0, y, w, 128); x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(0, y, w, 5); x.fillStyle = 'rgba(0,0,0,.20)'; x.fillRect(0, y + 118, w, 10); x.fillStyle = 'rgba(0,0,0,.16)'; for (const e of [0, w / 2]) x.fillRect(e, y, 3, 128);
      for (const c of twin ? [w * .25, w * .75] : [w * .5]) { x.save(); x.translate(c, y + 64); x.fillStyle = x.strokeStyle = fg; x.font = `italic 800 ${twin ? 84 : 86}px "Saira","Saira Condensed",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; const max = twin ? 270 : 660, tw = Math.min(max, x.measureText(t).width); x.fillText(t, 46, 5, max); x.translate(46 - tw / 2 - 58, 0); x.lineWidth = 9; x.beginPath();
        if (mark === 0) { x.arc(0, 0, 32, 0, 7); x.stroke(); x.beginPath(); x.arc(0, 0, 12, 0, 7); x.fill(); } if (mark === 1) { x.arc(-10, 0, 24, .6, 5.7); x.stroke(); x.beginPath(); x.arc(14, 0, 24, 3.8, 8.8); x.stroke(); } if (mark === 2) { x.moveTo(12, -40); x.lineTo(-24, 8); x.lineTo(-2, 8); x.lineTo(-12, 40); x.lineTo(24, -8); x.lineTo(2, -8); x.closePath(); x.fill(); } if (mark === 3) { x.moveTo(-34, -28); x.lineTo(0, 32); x.lineTo(34, -28); x.lineTo(14, -28); x.lineTo(0, 0); x.lineTo(-14, -28); x.closePath(); x.fill(); } x.restore(); } }));
  }

  /** Things that belong at a circuit: sponsor bridges, boards on the barriers, marshals, screens, cranes and vans. */
  get places() { return { bridges: [[1990, 0], [2960, 1], [4180, 3]], gear: [[840, 0, 2], [905, 0, 0], [1130, 1, 1], [1430, 1, 0], [1700, 0, 2], [1880, 1, 1], [2230, 1, 0], [2420, 0, 1], [2700, 0, 2], [3140, 1, 1], [3480, 0, 2], [3560, 1, 0], [3900, 1, 1], [4060, 0, 0], [4240, 0, 1]] }; }
  details() {
    const T = this.track, m = new MeshBuilder(), ad = new MeshBuilder(), r = rand(57), wrap = j => (j % T.N + T.N) % T.N, at = s => Math.round(s / T.h);
    // Bridges: their shadow on the road matters as much as the thing itself.
    for (const [s, k] of this.places.bridges) { const i = wrap(at(s)), d = [T.tx[i], T.tz[i]], n = [-d[1], d[0]], A = this.Q(i, -(T.bar[1][i] + 1.4)), B = this.Q(i, T.bar[0][i] + 1.4), y = T.y[i] + 6.2, len = Math.hypot(A[0] - B[0], A[2] - B[2]), c = [(A[0] + B[0]) / 2, (A[2] + B[2]) / 2];
      for (const q of [A, B]) for (const e of [-1.1, 1.1]) m.box([q[0] + d[0] * e, q[2] + d[1] * e], d, .28, .5, Math.min(q[1], y) - 1, y, 0xc9ccce);
      m.box(c, n, len + 1.4, 2.6, y, y + .35, 0x8f9396); m.box(c, n, len + 1.4, .16, y + 2.3, y + 2.45, 0xdadcdd);
      const nAd = Math.max(1, Math.round(len / 15)); for (const f of [-1, 1]) for (let q = 0; q < nAd; q++) { const a = (q / nAd - .5) * len * f, b = ((q + 1) / nAd - .5) * len * f, P = (l, h) => [c[0] + n[0] * l + d[0] * 1.32 * f, y + h, c[1] + n[1] * l + d[1] * 1.32 * f], e = (k + q) % 6; ad.quad(P(b, .05), P(a, .05), P(a, 2.2), P(b, 2.2), [e / 6, 0, (e + 1) / 6, 1]); } }
    // Sponsor boards: long unbroken runs of one name along the barriers, with bare rail between them.
    const run = new MeshBuilder(), REP = 8.6, plain = (side, j) => !((side === this.ps && T.pit[j]) || this.crossed(side, j) || this.wallKind(side, j, j * T.h, 0) > 1 || Math.abs(T.bar[side][j] - T.bar[side][wrap(j + 1)]) > .9);
    for (const side of [0, 1]) { const sg = side ? -1 : 1; let j = 6 + (r() * 20 | 0); while (j < T.N - 6) { const e = this.zone(j * T.h), n = Math.max(4, Math.min(this.zoneEnd(j * T.h) - j, Math.round((110 + r() * 260) / T.h))), v0 = 1 - (e + .985) / ROWS, v1 = 1 - (e + .015) / ROWS;
        const from = j, end = Math.min(j + n, T.N - 2), cells = Math.floor((end - from) * T.h / REP), up = (p, y) => [p[0], p[1] + y, p[2]], k = side ? 1 : -1, at = (f, l, y) => { const i = Math.min(T.N - 2, Math.floor(f)), t = f - i, p = this.Q(i, sg * (T.bar[side][i] + l), y), o = this.Q(i + 1, sg * (T.bar[side][i + 1] + l), y); return [p[0] + (o[0] - p[0]) * t, p[1] + (o[1] - p[1]) * t, p[2] + (o[2] - p[2]) * t]; };
        // Whole boards only: a name is never cut by the end of a run or by a gap in the rail.
        for (let c = 0; c < cells; c++) { const f0 = from + c * REP / T.h, f1 = f0 + REP / T.h; let ok = true; for (let i = Math.floor(f0); i < f1; i++) ok &&= plain(side, i); if (!ok) continue; for (let p = f0; p < f1 - .001;) { const o = Math.min(f1, Math.floor(p + 1.001)), u = (p - from) * T.h / REP, w = (o - from) * T.h / REP, I = Math.min(T.N - 2, Math.floor(p)), deep = this.wallKind(side, I, I * T.h, T.bar[side][I] - T.w[side][I]) === 1 ? -.17 : -.10, a = at(p, deep), b = at(o, deep); run.quad(up(a, .06), up(b, .06), up(b, 1.10), up(a, 1.10), [u * k, v0, w * k, v1]); run.quad(up(a, 1.10), up(b, 1.10), at(o, .02, 1.10), at(p, .02, 1.10), [u * k, v1 - .004, w * k, v1 - .002]); p = o; } }
        j = end;
        j += r() < .55 ? 1 : Math.round((16 + r() * 60) / T.h); } }
    if (run.p.length) this.add(run.build(), aged(this.u, new THREE.MeshLambertMaterial({ map: this.boardTex(), side: THREE.DoubleSide }), .35), { receive: true, cast: true, tiles: 500 });
    for (let j = 60; j < T.N; j += 59) for (const side of [0, 1]) { if (r() < .55 || (side === this.ps && T.pit[j]) || this.shared(side, j)) continue; const n = 1 + (r() * 2.4 | 0), d = [T.tx[j], T.tz[j]]; for (let q = 0; q < n; q++) { const p = this.Q(j, (side ? -1 : 1) * (T.bar[side][j] + 1.9 + r())), e = q * 1.1 - 1; if (this.gap(p[0] + d[0] * e, p[2] + d[1] * e, 1) < .6) continue; this.props?.put('idle', p[0] + d[0] * e, p[1], p[2] + d[1] * e, d[0], d[1], side, { face: (r() - .3) * 1.4, far: 170, size: .95 + r() * .09 }); } }
    // Recovery cranes, vans and screens behind the fences.
    for (const [s, side, kind] of this.places.gear) { if (this.shared(side, wrap(at(s)))) continue; const j = wrap(at(s)), sg = side ? -1 : 1, d = [T.tx[j], T.tz[j]], n = [-d[1] * sg, d[0] * sg], p = this.Q(j, sg * (T.bar[side][j] + 6)), tight = [-3.5, 0, 3.5].some(e => this.gap(p[0] + d[0] * e, p[2] + d[1] * e, 1) < 1.8), B = (e, f, L, D, y0, y1, c) => tight || m.box([p[0] + d[0] * e + n[0] * f, p[2] + d[1] * e + n[1] * f], d, L, D, p[1] + y0, p[1] + y1, c);
      if (kind < 2 && !tight) this.props?.put(kind ? 'car' : 'loader', p[0], p[1], p[2], d[0], d[1], side, { face: Math.PI / 2 * (r() < .5 ? 1 : -1) + (r() - .5) * .3 });
      if (kind === 2 && !tight) { for (const e of [-3.4, 3.4]) B(e, .4, .4, .4, -1, 7.4, 0x55595e); B(0, .4, 8, .5, 3, 7.6, 0x101114); const P = (l, h) => [p[0] + d[0] * l + n[0] * .1, p[1] + h, p[2] + d[1] * l + n[1] * .1]; for (const [e, h] of [[0, 5.3], [4, 3.3]]) ad.quad(P(3.7 * sg, h), P(-3.7 * sg, h), P(-3.7 * sg, h + 2), P(3.7 * sg, h + 2), [e / 6, 0, (e + 1) / 6, 1]); } }
    this.add(m.build(), aged(this.u, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), { cast: true, receive: true, tiles: 500 });
    this.add(ad.build(), new THREE.MeshLambertMaterial({ map: this.adTex, side: THREE.DoubleSide }), { receive: true, cast: true, tiles: 500 });
  }
  /** How boxed in the car is by walls and stands, for the sound. */
  echo(car) { const T = this.track, i = car.p.i, near = k => Math.max(0, 1 - Math.max(0, T.bar[k][i] - 8) / 14); return near(0) * near(1); }
  /** How much of a crowd is heard from here, and from which side. */
  murmur(car) { let g = 0, p = 0; const s = Math.sin(car.yaw), c = Math.cos(car.yaw); for (const [x, z, w] of this.seats || []) { const dx = x - car.x, dz = z - car.z, d2 = dx * dx + dz * dz; if (d2 > 25600) continue; const d = Math.sqrt(d2), v = w / (1 + (d / 26) ** 2); g += v; p += v * (c * dx - s * dz) / Math.max(4, d); } return { crowd: Math.min(1, g * .55), side: g ? p / g : 0 }; }
  lights(n) { this.lamps.forEach((m, k) => m.color.setRGB(...(k < n ? [6, .15, .08] : [.03, .008, .008]))); }

  /** Every tree is a picture of a real 3D tree from four sides, with its shape and the sky it can see kept beside the colours, so sun, cloud, dusk and floodlights all fall on it correctly. */
  trees() {
    const T = this.track, r = rand(71), L = this.look, wood = this.wood, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const lit = { uN: { value: this.pic.bumps }, uSun: { value: SUN }, uSC: { value: this.sunC }, uAC: { value: this.skyC }, uLeaf: { value: new THREE.Vector3(...(T.skin.leaf || [1, 1, 1])).multiply(new THREE.Vector3(.80, .84, .90)) } };
    const turn = s => { Object.assign(s.uniforms, this.u, lit);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute vec3 aK; varying vec2 vM2,vG,vD; varying float vMx,vH,vA,vMir;').replace('#include <begin_vertex>', `vec3 c0=instanceMatrix[3].xyz; vec2 dv=normalize(cameraPosition.xz-c0.xz); vD=dv; ${VARY} vMir=mir; float wh=length(instanceMatrix[1].xyz), gust=.5+.5*sin(uTime*.55-dot(c0.xz,vec2(.021,.013))+sin(uTime*.21+c0.x*.007)*1.7); float bend=uv.y*uv.y*((.10+.42*gust*gust)+(.05+.16*gust)*sin(uTime*(1.35+fract(c0.x*.37)*.5)+c0.x*1.7+c0.z*2.3))*min(1.,wh/9.)/max(1.,length(instanceMatrix[0].xyz)); vec3 transformed=vec3(dv.y*px+bend,position.y,-dv.x*px+bend*.4); vG=c0.xz; vH=uv.y; vA=aK.z;
        float fr=mod(mir*atan(dv.x,dv.y)*.63661977+aK.y+16.,4.), f0=floor(fr); vMx=smoothstep(.3,.7,fr-f0); float vv=(3.-aK.x+.012+uv.y*.976)*.25, uu=.012+(mir<0.?1.-uv.x:uv.x)*.976; vMapUv=vec2((f0+uu)*.25,vv); vM2=vec2((mod(f0+1.,4.)+uu)*.25,vv);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vM2,vG,vD; varying float vMx,vH,vA,vMir; uniform sampler2D uN; uniform vec3 uSun,uSC,uAC,uLeaf; ${COMMON.replace('varying vec3 vW;', '')}`).replace('#include <map_fragment>', `vec2 dq=vMapUv*2048.; float lod=max(0.,.5*log2(max(dot(dFdx(dq),dFdx(dq)),dot(dFdy(dq),dFdy(dq))))); vec4 q0=texture2D(map,vMapUv), q1=texture2D(map,vM2); vec4 q=mix(q0,q1,vMx); q.a=max(q.a,max(q0.a*(1.-vMx),q1.a*vMx))*(1.+lod*.24);
        vec3 m0=mix(texture2D(uN,vMapUv).rgb,texture2D(uN,vM2).rgb,vMx); vec2 nx=m0.xy*2.-1.; nx.x*=vMir; vec3 n=vec3(vD.y,0.,-vD.x)*nx.x+vec3(0.,1.,0.)*nx.y+vec3(vD.x,0.,vD.y)*sqrt(max(.05,1.-dot(nx,nx))); float ao=m0.b*mix(1.,smoothstep(-.15,.75,vH),vA), nl=dot(n,uSun);
        float back=pow(max(dot(vec3(-vD.x,0.,-vD.y),uSun),0.),2.)*uSun.y; vec3 leaf=q.rgb; float gl=max(0.,leaf.g-max(leaf.r,leaf.b)); vec3 E=uSC*clamp(nl*.8+.2,0.,1.)*smoothstep(.10,.80,ao)+uAC*(.35+.65*ao)*(.66+.34*n.y); leaf=mix(vec3(dot(leaf,vec3(.3,.6,.1))),leaf,mix(.74,.46,uNight))*uLeaf; diffuseColor.rgb*=leaf*E*vec3(1.08,1.10,1.04)+vec3(.55,.92,.24)*gl*uSC*(.28+1.05*back)*smoothstep(.1,.7,ao)*mix(1.3,.35,uNight); diffuseColor.a*=q.a; diffuseColor.rgb*=cloudShade(vG)*(1.-.25*uWet);`); };
    const mat = new THREE.MeshBasicMaterial({ map: this.pic.trees, alphaTest: .42, alphaToCoverage: true }), deep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.pic.trees, alphaTest: .42 }); mat.onBeforeCompile = turn; mat.shadowSide = THREE.DoubleSide; this.leaf = mat;
    deep.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aK;').replace('#include <begin_vertex>', `vec3 c0=instanceMatrix[3].xyz; vec2 dv=normalize(vec2(${SUN.x.toFixed(4)},${SUN.z.toFixed(4)})+.0001); ${VARY} vec3 transformed=vec3(dv.y*px,position.y,-dv.x*px); float f0=floor(mod(aK.y+16.,4.)); vMapUv=vec2((f0+.012+(mir<0.?1.-uv.x:uv.x)*.976)*.25,(3.-aK.x+.012+uv.y*.976)*.25);`);
      // Seen small, leaves and gaps blur into one grey: without help a whole crown would fall below the threshold and throw no shade.
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 dq=vMapUv*2048.; diffuseColor.a*=1.+.34*max(0.,.5*log2(max(dot(dFdx(dq),dFdx(dq)),dot(dFdy(dq),dFdy(dq))))); }'); };
    const cells = new Map(), b = T.bounds; for (let i = 0; i < T.trees.length; i += 3) { const x = T.trees[i] / 2, z = -T.trees[i + 1] / 2, k = Math.floor(x / 330) + ',' + Math.floor(z / 330), t = [x, z, T.trees[i + 2] % 100 / 100, this.kind(Math.floor(T.trees[i + 2] / 100), r)]; cells.has(k) ? cells.get(k).push(t) : cells.set(k, [t]); if (this.scrub && r() < .55) cells.get(k).push([x + (r() - .5) * 5, z + (r() - .5) * 5, r() * .8, this.under, 1]); }
    if (this.wild) for (const side of [0, 1]) { const sg = side ? -1 : 1; for (let j = 0; j < T.N; j++) { if (r() > this.wild * T.h || this.built[side].has(j) || (side === this.ps && T.pit[j])) continue; const far = r(), p = this.Q(j, sg * (T.bar[side][j] + 5.5 + far * 20)), young = far > .35 && r() < .28, k = Math.floor(p[0] / 330) + ',' + Math.floor(p[2] / 330), t = [p[0] + (r() - .5) * 4, p[2] + (r() - .5) * 4, young ? -.55 + r() * .4 : -.62 + r() * .75, young ? this.kind(r() < .5 ? 1 : 2, r) : this.under, young ? 0 : 1]; if (this.blocks?.some(B => !B.gone && Math.hypot(B.p[0][0] - t[0], B.p[0][1] - t[1]) < 9)) continue; cells.has(k) ? cells.get(k).push(t) : cells.set(k, [t]); } }
    for (const t of this.plant?.(r) || []) { const k = Math.floor(t[0] / 330) + ',' + Math.floor(t[1] / 330); cells.has(k) ? cells.get(k).push(t) : cells.set(k, [t]); }
    const M = new THREE.Matrix4(), c = new THREE.Color(), close = this.dense ?? .6;
    for (const a of cells.values()) { const q = g.clone(), K = new Float32Array(a.length * 3), m = new THREE.InstancedMesh(q, mat, a.length); a.forEach(([x, z, v, row, low], i) => { let h = (low ? 3.6 : wood.h[row]) * (.68 + v * .58), w = h * wood.w[row] * (.88 + r() * .26) * (low ? 1.5 : 1); const wall = this.gap(x, z, 1), room = low ? Math.min(this.gap(x, z) - .5, wall) : Math.min(this.gap(x, z) - .5, wall + 1.2); if (wall < (low ? .5 : .9)) h = w = 0; else if (room < w * .46) { const k = room / (w * .46); if (k < (low ? .3 : .42)) h = w = 0; else { h *= Math.max(k, .62); w *= k; } } const inb = x > b[0] && x < b[2] && -z > b[1] && -z < b[3];
        M.makeScale(w, h, w).setPosition(x, T.gridY(x, z) - (inb ? .25 : .7) - (low ? h * .22 : 0), z); m.setMatrixAt(i, M); K[i * 3] = row; K[i * 3 + 1] = r() * 4; K[i * 3 + 2] = close; const l = .80 + r() * .36, hue = r(); m.setColorAt(i, c.setRGB(l * (.84 + hue * .34), l * (.95 + r() * .1), l * (.82 + r() * .3))); });
      q.setAttribute('aK', new THREE.InstancedBufferAttribute(K, 3)); m.customDepthMaterial = deep; m.castShadow = true; m.layers.enable(MIRROR); m.computeBoundingSphere(); this.scene.add(m); }
  }
  /** Clear ground between a place and the edge of the nearest road, whichever part of the lap that is (or, with bar, the nearest barrier line). More than 26 m counts as 26. */
  gap(x, z, bar) {
    const T = this.track, S = 48, W = bar ? T.bar : T.w, key = (a, b) => a * 65536 + b + 32768; if (!this._gap) { const g = this._gap = new Map(); for (let i = 0; i < T.N; i++) { const k = key(Math.floor(T.x[i] / S), Math.floor(T.z[i] / S)), a = g.get(k); a ? a.push(i) : g.set(k, [i]); } }
    const u = Math.floor(x / S), v = Math.floor(z / S); let best = 26; for (let a = u - 1; a <= u + 1; a++) for (let b = v - 1; b <= v + 1; b++) for (const i of this._gap.get(key(a, b)) || []) { const dx = x - T.x[i], dz = z - T.z[i], al = dx * T.tx[i] + dz * T.tz[i]; if (al < -T.h * 1.5 || al > T.h * 1.5) continue; const q = Math.abs(dz * T.tx[i] - dx * T.tz[i]) - W[dz * T.tx[i] - dx * T.tz[i] > 0 ? 0 : 1][i]; if (q < best) best = q; } return best;
  }
  /** What a stand shows from behind: a forest of steel tubes in its own shade with screens at the foot, or the open floors of a concrete one. */
  standBack(tubes) {
    return patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), this.u, 'varying vec2 vQ;', 'vQ=uv;', 'varying vec2 vQ; float hq(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float tb(float x,float per,float t){ float w=fwidth(x)+1e-4, d=abs(fract(x/per+.5)-.5)*per, W=max(t,w); return clamp((W*.5+w*.5-d)/w,0.,1.)*min(1.,t/W); }',
      `{ vec2 q=vQ; vec4 a0=texture2D(uNoise,q*vec2(.09,.013)), a1=texture2D(uNoise,q*.21); ${tubes ? `
        vec2 cell=vec2(2.4,2.), id=floor(q/cell), f=q-id*cell; vec3 c=vec3(.040,.042,.046)*(.5+.9*a1.g); vec2 r=q+vec2(.9,.55); float in2=max(max(tb(r.x,2.4,.06),tb(r.y,2.,.05)),tb(r.x+r.y*1.2,2.4,.05)*.8); c=mix(c,vec3(.13,.135,.14),in2*.8);
        float dg=mod(id.x+id.y,2.)<.5?f.x-f.y*1.2:f.x+f.y*1.2-2.4, w=fwidth(q.x)+fwidth(q.y)+1e-4, dl=clamp((max(.075,w)*.5+w*.5-abs(dg))/w,0.,1.)*min(1.,.075/w); float s=max(max(tb(q.x,2.4,.075),tb(q.y,2.,.06)),dl*step(.25,hq(id))); c=mix(c,vec3(.44,.455,.47)*(.8+.35*a0.b),s);
        if(q.y<2.3){ vec2 k=vec2(floor(q.x/2.4),1.); float h=hq(k); vec3 cloth=h<.45?vec3(.50,.51,.51):h<.62?vec3(.055,.10,.23):h<.75?vec3(.10,.12,.11):vec3(0.); if(h<.75) c=mix(c,cloth*(.78+.34*a1.r)*(.9+.12*sin(q.x*9.+a1.g*6.)),.96*smoothstep(0.,.05,f.x)*(1.-smoothstep(2.35,2.4,f.x))); }` : `
        float lv=4.4, y=q.y/lv, fy=fract(y)*lv, pw=6.; float px=abs(fract(q.x/pw)-.5)*pw; vec3 c=vec3(.40,.395,.38)*(.76+.34*a0.b)*(.88+.24*a1.g); float wx=fwidth(q.x), wy=fwidth(q.y), open=smoothstep(.95,.95+wy+.01,fy)*(1.-smoothstep(3.55,3.55+wy+.01,fy))*(1.-smoothstep(2.62-wx,2.62,px)); vec3 in0=vec3(.055,.056,.060)*(.7+.8*a1.r)+vec3(.16,.155,.14)*smoothstep(3.0,3.5,fy)*.5; float rail=max(tb(fy-1.10,9.,.06),tb(q.x,.14,.02)*step(fy,1.95)*.7); in0=mix(in0,vec3(.30,.31,.32),rail*step(.95,fy)); c=mix(c,in0,open); c*=1.-.22*smoothstep(3.55,3.6,fy)*(1.-smoothstep(3.6,3.9,fy)); c*=1.-.35*tb(q.y-4.1,lv,.05);`}
        diffuseColor.rgb=c*mix(.62,1.,smoothstep(0.,1.6,q.y))*cloudShade(vW.xz)*(1.-.22*uWet); }`);
  }
  /** Stands are cut back wherever they would reach over another stretch of the lap, and split where nothing fits. */
  fitted(list) {
    const T = this.track, out = [], N2 = T.N / 2; for (let st of list) {
      // Round a bend a stand follows the curve instead of cutting across it.
      const f = { ...st, i: [], a: [], b: [] }; st.i.forEach((q, k) => { f.i.push(q); f.a.push(st.a[k]); f.b.push(st.b[k]); if (k === st.i.length - 1) return; const g = (st.i[k + 1] - q + N2) % N2; if (g < 2 || g > 40) return; let c = 0; for (let e = 0; e <= g; e++) c = Math.max(c, Math.abs(T.k[(q + e) % N2 * 2])); const m = Math.min(g, c > .012 ? g : c > .004 ? Math.ceil(g / 2) : 1); for (let e = 1; e < m; e++) { const t = Math.round(e / m * g) / g; f.i.push((q + Math.round(t * g)) % N2); f.a.push(st.a[k] + (st.a[k + 1] - st.a[k]) * t); f.b.push(st.b[k] + (st.b[k + 1] - st.b[k]) * t); } }); st = f;
      // Its front row never crosses the barrier, not even where the barrier steps out between two rows.
      f.i.forEach((q, k) => { const lo = k ? Math.min(20, Math.ceil(((q - f.i[k - 1] + N2) % N2) * 1.1)) : 1, hi = k < f.i.length - 1 ? Math.min(20, Math.ceil(((f.i[k + 1] - q + N2) % N2) * 1.1)) : 1; let need = 0; for (let e = -lo; e <= hi; e++) { const j = (q * 2 + e + T.N) % T.N; need = Math.max(need, T.bar[st.side][j] - T.w[st.side][j] + .45); } if (need > f.a[k]) { f.b[k] = Math.max(f.b[k], need + 5.5); f.a[k] = need; } });
      const sg = st.side ? -1 : 1; let cur = null; const end = () => { if (cur && cur.i.length > 3) out.push(cur); cur = null; };
      st.i.forEach((q, k) => { const i = q * 2, w = T.w[st.side][i], a = st.a[k] + w, b = Math.max(st.a[k] + (st.top ? 1 : 9), st.b[k]) + w; let d = a, ok = true; for (; d <= b + .4; d += .5) { const p = this.P(i, sg * d); if (this.gap(p[0], p[2]) < 1.5 || (d > a + .8 && this.gap(p[0], p[2], 1) < .7)) { ok = false; break; } } const e = ok ? b : d - .9; if (e - a < 5) return end(); cur ??= { ...st, i: [], a: [], b: [] }; cur.i.push(q); cur.a.push(st.a[k]); cur.b.push(e - w); }); end(); } return out;
  }
  /** Tree data counts kinds 0 to 3; sheets are ordered the same way here. under: what grows between the trunks. */
  kind(k) { return k === 0 ? 0 : k === 1 ? 3 : 1; }
  get under() { return 1; }
  town() {
    const T = this.track, m = new MeshBuilder(), r = rand(4), walls = [0xe2ded3, 0xcfcac0, 0xb9bec2, 0xd8c9b0, 0xc4563f, 0x8fa3b3, 0xf0eee8], b = T.bounds;
    for (const B of this.data.BUILDINGS) { const h = B[0], pts = []; for (let i = 1; i < B.length; i += 2) pts.push([B[i], -B[i + 1]]); let area = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; }); if (area > 0) pts.reverse();
      const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length, g = T.gridY(cx, cz), out = cx < b[0] || cx > b[2] || -cz < b[1] || -cz > b[3], y = out ? this.farY(cx, cz) : g, col = walls[r() * walls.length | 0], roof = [0xa9a7a2, 0x8c8f91, 0xc2bdb2, 0xa86a4c][r() * 4 | 0];
      pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; m.quad([p[0], y - 5, p[1]], [q[0], y - 5, q[1]], [q[0], y + h, q[1]], [p[0], y + h, p[1]], undefined, col); m.quad([p[0], y + h * .72, p[1]].map((v, k) => k === 1 ? v : v + (v - (k ? cz : cx)) * .002), [q[0], y + h * .72, q[1]].map((v, k) => k === 1 ? v : v + (v - (k ? cz : cx)) * .002), [q[0], y + h * .86, q[1]].map((v, k) => k === 1 ? v : v + (v - (k ? cz : cx)) * .002), [p[0], y + h * .86, p[1]].map((v, k) => k === 1 ? v : v + (v - (k ? cz : cx)) * .002), undefined, 0x4b5b69); });
      THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []).forEach(t => { const [a, q, c] = t.map(i => [pts[i][0], y + h, pts[i][1]]); m.tri(a, q, c, undefined, undefined, undefined, roof); }); }
    this.add(m.build(), aged(this.u, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), { cast: true, mirror: false, tiles: 700 });
  }
  farY(x, z) { const f = this.track.far, u = Math.min(f.nx - 1.01, Math.max(0, (x - f.x0) / f.s)), v = Math.min(f.ny - 1.01, Math.max(0, (-z - f.y0) / f.s)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * f.nx + i, h = f.h; return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + f.nx] * (1 - a) + h[k + f.nx + 1] * a) * b; }
}

/** Ribbon along the track, wound so it faces the circuit. */
/** The section of a steel barrier, [out towards the road, height]: three folded rails one above the other. */
const STEEL = [[0, -.3], [0, .10], ...[0, 1, 2].flatMap(k => { const y = .11 + k * .32; return [[.03, y], [.085, y + .075], [.02, y + .155], [.085, y + .235], [.03, y + .305]]; }), [0, 1.07]];
export class Strip {
  constructor() { this.p = []; this.u = []; }
  quad(a, b, c, d, u0, u1, side, y0 = 0, y1 = 1) { const v = side ? [[a, u0, y0], [d, u0, y1], [c, u1, y1], [a, u0, y0], [c, u1, y1], [b, u1, y0]] : [[a, u0, y0], [b, u1, y0], [c, u1, y1], [a, u0, y0], [c, u1, y1], [d, u0, y1]]; for (const [p, s, t] of v) { this.p.push(...p); this.u.push(side ? s : -s, t); } }
  build(flip) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(flip ? this.u.map((v, i) => i % 2 ? v : v) : this.u, 2)); g.computeVertexNormals(); return g; }
}
