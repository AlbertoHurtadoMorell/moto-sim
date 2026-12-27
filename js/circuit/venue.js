// The circuits built from map data: façades, water, floodlights, bridges, and what makes each place itself.
import * as THREE from '../../lib/three.module.min.js';
import { World, SUN, HAZE, MIRROR, Strip, aged, patch, WOODS } from './world.js';
import { Riviera } from './riviera.js';
import { GLOW } from './look.js';
import { MeshBuilder, canvasTex, rand, merge, tint, at, strut } from './geo.js';
import { HOMES } from './homes.js';
import { City, STYLE } from './city.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, FONT = '"Saira Condensed","Arial Narrow",sans-serif', up = (p, y) => [p[0], p[1] + y, p[2]];
const flat = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o });
/** Something that shines by itself. */
const shine = (r, g, b, o = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide, ...o });

/** Which kind of house stands at which circuit. The rest keep the fronts of the big city. */
const LAND = { valles: 'med', meseta: 'med', brianza: 'med', ardennes: 'ardennes', midlands: 'england', dunes: 'dutch', isebay: 'japan', murtal: 'alpine', danubia: 'hungary', ileverte: 'quebec', southlake: 'boards', redhill: 'boards', palms: 'stucco', altiplano: 'latin', represa: 'latin', sahra: 'gulf', marsa: 'gulf', pearl: 'gulf', jiangnan: 'east' };

export class Venue extends World {
  constructor(track, scene) {
    super(track, scene); const D = track.data; this.data = { ...D, STANDS: this.pickStands(D.STANDS) }; if (this.street) track.paved = true; this.scrub = this.bushes ?? !this.street;
    this.blocks = D.BUILDINGS.map(B => typeof B[1] === 'number' && Number.isInteger(B[1]) && B.length % 2 === 0 && D.DATA ? { h: B[0] / 10, kind: B[1], p: this.ring(B, 2, 10) } : { h: B[0], kind: 1, p: this.ring(B, 1, 1) });
    // Mapped buildings that the pits and stands already stand for would show twice.
    const o = track.proj(), zone = this.data.STANDS.map(s => [s.side, s.i[0] * 2 * track.h, s.i.at(-1) * 2 * track.h, Math.min(...s.a) - 3, Math.max(...s.b) + 4]), pb = this.data.PIT_BUILDING; if (pb) zone.push([this.ps, pb.i0 * 2 * track.h - 25, pb.i1 * 2 * track.h + 25, pb.a - 14, pb.b + 6]);
    this.blocks.forEach((b, i) => { const c = b.p.reduce((a, q) => [a[0] + q[0] / b.p.length, a[1] + q[1] / b.p.length], [0, 0]); let n = 0; const pts = [c, ...b.p, ...b.p.map(q => [(q[0] + c[0]) / 2, (q[1] + c[1]) / 2])]; for (const q of pts) { track.project(q[0], q[1], -1, o); const sd = o.lat > 0 ? 0 : 1, over = Math.abs(o.lat) - (sd ? o.wL : o.wR); if (over < track.bar[sd][o.i] - (sd ? o.wL : o.wR) + .4 && over < 60) { n = 99; break; } if (zone.some(([k, a, e, u, v]) => k === sd && (a <= e ? o.s >= a && o.s <= e : o.s >= a || o.s <= e) && over > u && over < v)) n++; } if (n > pts.length * .3) b.gone = 1; });
  }
  ring(B, from, k) { const p = []; for (let i = from; i < B.length; i += 2) p.push([B[i] / k, -B[i + 1] / k]); return p; }
  get level() { return this.track.data.DATA?.water ?? null; }
  get street() { return false; }
  /** People per metre of fence on open banks. */
  get banks() { return .35; }
  get neon() { return 0; }
  pickStands(l) { return l; }
  /** A stand invented along the wall, kept clear of real buildings. */
  st(n, side, a, b, depth, top, roof = 0) {
    const T = this.track, N = T.N / 2, i = [], h = T.h * 2; if (b < a) b += T.length; for (let s = a; s <= b; s += h * 4) i.push(Math.round(s / h) % N);
    const off = i.map(k => T.bar[side][k * 2] - T.w[side][k * 2] + 1.6); return { n, side, i, a: off, b: off.map(v => v + depth), roof, top };
  }
  steps(renderer, profile) {
    return [['Sky and light', () => this.sky(renderer)], ['Laying asphalt', () => { this.road(profile); this.kerbs(); }], ['Shaping the land', () => { this.ground(); this.hills(); if (this.level != null) this.water(); }],
      ['Setting barriers', () => { this.barriers(); if (!this.street) this.tufts(); }], ['Filling the stands', () => { this.stands(); this.pits(); this.furniture(); this.details(); this.crowds(); }], ['Raising the buildings', () => this.town()], [this.look.night ? 'Switching on the lights' : 'Planting the trees', () => { this.trees(); if (this.look.night) this.floods(); this.marks(); }]];
  }
  marks() {}

  // ---------- land ----------
  /** [fields a, fields b, woods, share of wood 0..1] */
  get country() { return [[.20, .165, .082], [.115, .13, .048], [.030, .044, .016], .5]; }
  ridges() { this.ridge(4700, 60, 250, .8, 21, 1.5); this.ridge(3000, 10, 105, .56, 8, .5); }
  hills() {
    const T = this.track, f = T.far, b = T.bounds, pos = [], ix = [], S = f.s > 400 ? 6 : 4, nx = (f.nx - 1) * S + 1, ny = (f.ny - 1) * S + 1, [A, B, W, share] = this.country, v3 = a => `vec3(${a.map(v => v.toFixed(4))})`, L = this.look, wet = this.level != null;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = f.x0 + i * f.s / S, y = f.y0 + j * f.s / S, inb = x > b[0] + 10 && x < b[2] - 10 && y > b[1] + 10 && y < b[3] - 10, h = this.farY(x, -y); pos.push(x, h - (inb ? 14 : wet && h < this.level + .4 ? 5 : .4), -y); }
    // The coarse land far away must never rise above a road that comes near its edge.
    const C = f.s / S, K = Math.ceil(30 / C) + 1; for (let q = 0; q < T.N; q += 2) { const u = Math.round((T.x[q] - f.x0) / C), v = Math.round((-T.z[q] - f.y0) / C); for (let j = Math.max(0, v - K); j <= Math.min(ny - 1, v + K); j++) for (let i = Math.max(0, u - K); i <= Math.min(nx - 1, u + K); i++) { const k = (j * nx + i) * 3 + 1; if (pos[k] > T.y[q] - 2.5) pos[k] = T.y[q] - 2.5; } }
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const q = j * nx + i; ix.push(q, q + 1, q + nx, q + 1, q + nx + 1, q + nx); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
    // Woods are lit as canopy: every crown has a sunny side and a dark gap behind it. At night the plain is a carpet of small lights.
    const mat = patch(new THREE.MeshLambertMaterial(), { ...this.u, uS: { value: SUN } }, '', '', 'uniform vec3 uS; vec3 gLt; float hh(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }', `{ gLt=vec3(0.); vec2 p=vW.xz; vec4 a=texture2D(uNoise,p*.0011), b=texture2D(uNoise,p*.0062), e=texture2D(uNoise,p*.031); float d=length(vW-cameraPosition), nearK=1.-smoothstep(900.,2600.,d);
      float wood=smoothstep(${(.60 - share * .3).toFixed(3)},${(.70 - share * .3).toFixed(3)},a.g*.55+b.b*.45); vec3 field=mix(${v3(A)},${v3(B)},smoothstep(.35,.65,b.g)); vec2 c0=p*.045; float h0=texture2D(uNoise,c0).b, h1=texture2D(uNoise,c0+uS.xz*.012).b, cr=clamp(.62+(h0-h1)*5.,.15,1.4)*mix(1.,.55+.9*h0,.8);
      diffuseColor.rgb=mix(field*(.8+.4*e.g),${v3(W)}*mix(1.,cr*1.15,nearK),wood)*cloudShade(p);
      ${L.night ? `vec2 q=p/34., id=floor(q), u=fract(q)-.5; float r=hh(id), on=step(${(1 - (L.city ?? .16)).toFixed(3)},r)*smoothstep(.40,.62,a.b*.5+b.g*.5); float w=clamp(length(fwidth(q)),.02,1.), s=smoothstep(.09+w*.5,.02,length(u-.6*(vec2(hh(id+3.),hh(id+9.))-.5))); gLt=mix(vec3(1.,.62,.28),vec3(.85,.92,1.),step(.7,hh(id+5.)))*on*s*min(1.6,.05/(w*w+.02))*1.3;` : ''} }`);
    if (L.night) { const was = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { was(s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gLt;'); }; }
    this.add(g, mat, { mirror: false }); this.ridges();
  }

  /** Lake or sea. Mirrors the sky, breaks the lights of the shore into long streaks after dark. */
  water() {
    const T = this.track, Y = this.level, L = this.look, day = !L.night, pic = this.pic.sky, g = new THREE.PlaneGeometry(13000, 13000).rotateX(-Math.PI / 2), body = this.waterCol || [[.012, .048, .062], [.022, .070, .066]], v3 = a => `vec3(${a.map(v => v.toFixed(4))})`;
    const m = new THREE.ShaderMaterial({ fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...this.u, t: { value: pic }, sun: { value: GLOW }, glow: { value: new THREE.Vector3(...(L.glow || HAZE.toArray())) } },
      vertexShader: 'varying vec3 vP;\n#include <fog_pars_vertex>\nvoid main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: `varying vec3 vP; uniform sampler2D t,uNoise; uniform float uTime,uWet; uniform vec3 sun,glow;\n#include <common>\n#include <fog_pars_fragment>
        vec2 grad(vec2 p,float e){ float a=texture2D(uNoise,p).g+.5*texture2D(uNoise,p*2.7).b, x=texture2D(uNoise,p+vec2(e,0.)).g+.5*texture2D(uNoise,(p+vec2(e,0.))*2.7).b, y=texture2D(uNoise,p+vec2(0.,e)).g+.5*texture2D(uNoise,(p+vec2(0.,e))*2.7).b; return vec2(x-a,y-a); }
        void main(){ vec3 v=vP-cameraPosition; float d=length(v); v/=d; vec2 p=vP.xz; vec2 n2=grad(p*.024+uTime*vec2(.004,.002),.004)*1.1+grad(p*.058-uTime*vec2(.007,.009),.004)*.8; n2*=mix(1.,.3,smoothstep(120.,1200.,d))*(1.+uWet);
          vec3 n=normalize(vec3(-n2.x*1.1,1.,-n2.y*1.1)), r=reflect(v,n); r.y=abs(r.y)+.02; r=normalize(r); float el=asin(min(r.y,1.));
          vec3 sky=${pic ? 'pow(textureLod(t,vec2(atan(r.z,r.x)*.15915494+.5,clamp((el*57.29578+4.)/94.,.002,.998)),2.).rgb,vec3(2.2))*2.6' : 'glow*exp(-r.y*6.)*1.4+vec3(.004,.005,.009)'};
          ${day ? '' : `float az=atan(r.z,r.x); vec4 l0=texture2D(uNoise,vec2(az*3.1,.31)), l1=texture2D(uNoise,vec2(az*9.7,.77)); sky+=(mix(vec3(1.,.66,.34),vec3(.62,.72,1.),step(.55,l1.b))*smoothstep(.56,.74,l0.g*.5+l1.g*.5)*2.6)*exp(-r.y*9.);`}
          float F=.02+.98*pow(1.-max(dot(-v,n),0.),5.); vec3 body=mix(${v3(body[0])},${v3(body[1])},texture2D(uNoise,p*.0051).g)*${day ? '1.' : '.12'}; float gl=${day ? '(pow(max(dot(r,sun),0.),420.)*22.+pow(max(dot(r,sun),0.),60.)*.6)*(1.-uWet)' : '0.'};
          vec3 c=mix(body,sky*${(day ? L.dome : 1).toFixed(2)},min(F,.8))+vec3(1.,.94,.82)*gl*smoothstep(0.,.05,F+.03); gl_FragColor=vec4(min(c,vec3(9.)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` });
    const s = this.add(g, m); s.position.y = Y; s.updateMatrix(); s.frustumCulled = false; s.renderOrder = -1;
    const q = new Strip(), cap = new MeshBuilder(); for (const [a, b, c, d] of T.data.COAST || []) { const p = [a / 2, -b / 2], r = [c / 2, -d / 2], top = e => clamp(T.gridY(e[0], e[1]) + .15, Y + .5, Y + 6), A = top(p), B = top(r), l = Math.hypot(r[0] - p[0], r[1] - p[1]); if (l < .3) continue; q.quad([p[0], Y - 1, p[1]], [r[0], Y - 1, r[1]], [r[0], B, r[1]], [p[0], A, p[1]], 0, l / 5, 0); const n = [-(r[1] - p[1]) / l * .35, (r[0] - p[0]) / l * .35]; cap.quad([p[0] - n[0], A, p[1] - n[1]], [r[0] - n[0], B, r[1] - n[1]], [r[0] + n[0], B, r[1] + n[1]], [p[0] + n[0], A, p[1] + n[1]], undefined, this.bankCol || 0xb9b2a4); }
    if (!q.p.length) return; const rr = rand(3), st = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#9b9384'; x.fillRect(0, 0, w, h); for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const l = 130 + rr() * 50 | 0; x.fillStyle = `rgb(${l},${l * .95 | 0},${l * .84 | 0})`; x.fillRect((i + (j % 2) * .5) * w / 6 + 2, j * h / 4 + 2, w / 6 - 3, h / 4 - 3); } const g = x.createLinearGradient(0, h, 0, h * .4); g.addColorStop(0, 'rgba(18,28,18,.95)'); g.addColorStop(1, 'rgba(30,36,24,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
    this.add(q.build(), this.rippled(aged(this.u, new THREE.MeshLambertMaterial({ map: st, side: THREE.DoubleSide })), Y), { tiles: 500 }); this.add(cap.build(), aged(this.u, flat()), { tiles: 500 });
  }

  // ---------- people ----------
  crowds() {
    const T = this.track, r = rand(64), dens = this.banks; if (!dens) return; const taken = [0, 1].map(side => new Set(this.data.STANDS.filter(s => s.side === side).flatMap(s => s.i.flatMap(i => [-4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => i * 2 + k))))), on = [0, 0];
    this.audience((side, j) => { if (j % 14 === 0) on[side] = r() < dens ? 1 + (r() * 2.4 | 0) : 0; return !on[side] || this.empty?.(side, j) || taken[side].has(j) || (side === this.ps && T.pit[j]) || Math.abs(T.bar[side][j] - T.bar[side][(j + 1) % T.N]) > .5 ? 0 : on[side]; }, 3, .02);
  }

  // ---------- buildings ----------
  get walls() { return [[0xe9d3a6, 0xe6c08a, 0xe8b99a, 0xf0e2c4, 0xdfa883, 0xefd9c0, 0xf2ead6], [0xe9e6de, 0xdcd8ce, 0xcfcac0, 0xb9bec2, 0xd8c9b0, 0xc9b9a0], [0xdfe2e4, 0xc9ced2, 0xb8c2c9]]; }
  get roofs() { return [0xa8583a, 0xb56a48, 0x9c5236, 0x8e4a34]; }
  /** What people live in here (homes.js). */
  get home() { return HOMES[LAND[this.track.id]]; }
  /** Real footprints and heights. Windows have depth, reflections and curtains by day, and people at home by night. */
  /** Light thrown up by the water: thin bright threads that crawl over whatever stands just above it. */
  rippled(mat, Y) {
    const was = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { was(s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `{ vec2 q=vec2(vW.x+vW.z*.83,vW.y*1.6+(vW.x-vW.z)*.21)*.085; vec2 w=(texture2D(uNoise,q*.6+uTime*.008).rg-.5)*.16; float a=texture2D(uNoise,q+w+uTime*vec2(.011,.006)).g, b=texture2D(uNoise,q*1.31-w-uTime*vec2(.009,-.008)).b, k=pow(max(0.,1.-abs(a-b)*7.),3.); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.98,.88)*k*exp(-max(0.,vW.y-${Y.toFixed(2)})*.55)*mix(1.5,.35,uNight)*(1.-uWet); }`); }; return mat;
  }
  /** Which kinds of front stand here, for houses, blocks and towers: rows of the sheet in city.js. */
  get fronts() { return [[STYLE.plain], [STYLE.modern, STYLE.plain, STYLE.glass, STYLE.shed, STYLE.modern], [STYLE.glass, STYLE.modern, STYLE.glass]]; }
  town() {
    const T = this.track, r = rand(4), b = T.bounds, L = this.look, skip = new Set(this.special || []), C = this.kit = new City(this), F = this.fronts, home = this.home, fract = x => x - Math.floor(x);
    this.blocks.forEach((B, id) => { if (B.gone || skip.has(id)) return; const p = B.p, n = p.length, cx = p.reduce((a, q) => a + q[0], 0) / n, cz = p.reduce((a, q) => a + q[1], 0) / n, inb = (x, z) => x > b[0] && x < b[2] && -z > b[1] && -z < b[3], ys = p.map(([x, z]) => inb(x, z) ? T.gridY(x, z) : this.farY(x, z)), kind = B.kind === 3 ? 3 : B.h > 42 ? 2 : B.kind === 2 ? 1 : B.kind, low = Math.min(...ys), y0 = low + (kind < 2 ? Math.min(2.8, Math.max(0, Math.max(...ys) - low - .15)) : 0), top = kind < 2 ? y0 + B.h : Math.max(...ys) * .5 + y0 * .5 + B.h, seed = Math.round(r() * 511) / 512; B.c = [cx, cz]; B.y0 = y0; B.top = top;
      if (kind === 3) { const t = Math.max(top, y0 + 3.4); C.cap(p, t, 0xe9e7e1); p.forEach((q, i) => { const s = p[(i + 1) % n]; C.roof.quad([q[0], t - .5, q[1]], [s[0], t - .5, s[1]], [s[0], t, s[1]], [q[0], t, q[1]], undefined, 0xd5d3cd); if (n < 9 || i % 3 === 0) C.roof.box(q, [1, 0], .28, .28, y0 - 1, t, 0xb9bbbb); }); return; }
      const pal = home && !kind ? home.tints : this.walls[kind], near = Math.min(...p.map(q => this.gap(q[0], q[1]))), tint = C.c.setHex(pal[r() * pal.length | 0]).multiplyScalar(.84 + r() * .16).getHex(), rows = F[kind]; let area = 0; p.forEach((q, i) => { const s = p[(i + 1) % n]; area += q[0] * s[1] - s[0] * q[1]; }); area = Math.abs(area) / 2;
      let st = rows[Math.floor(seed * rows.length * .999)]; if (home && (!kind || st === STYLE.plain)) st = fract(seed * 7.77) < home.share ? STYLE.gothic : STYLE.plain; if (st === STYLE.shed && B.h > 16) st = STYLE.modern; if (kind === 1 && B.h < 9 && area > 1400 && seed < .6) st = STYLE.shed;
      const flatly = home && !kind && (home.flat || home.some && fract(seed * 5.31) > home.some), hip = kind === 0 && n < 9 && !flatly, reds = home?.roofs || this.roofs; const made = C.block(p, y0, top, st, st === STYLE.glass ? 0xd2dae0 : tint, { near: near < 24 ? kind ? 2 : 1 : 0, seed, deep: 4 + y0 - low, roof: hip ? null : kind || flatly ? [0xa9a498, 0x9c9a94, 0xb8b0a0][r() * 3 | 0] : reds[r() * reds.length | 0], parapet: kind ? 1 : 0, floor: kind ? undefined : 3 });
      if (hip && home && C.pitch(p, top, home, reds[r() * reds.length | 0], near < 90, { st, y0, tint, seed: Math.floor(seed * 512 + .5) / 512, nf: made.nf })); else if (hip) C.hip(p, top, Math.min(4, Math.sqrt(p.reduce((v, q) => Math.min(v, Math.hypot(q[0] - cx, q[1] - cz)), 99)) * .95), reds[r() * reds.length | 0], .45); else if (kind && B.h > 9 && n < 40) for (let k = 0; k < 1 + B.h / 30; k++) C.roof.box([cx + (r() - .5) * 6, cz + (r() - .5) * 6], [1, 0], 2 + r() * 4, 2 + r() * 3, top - .3, top + 1.4 + r() * 2, 0xc9c5ba); });
    C.finish(L.night ? this.neon ? .44 : .30 : L.rain ? .16 : 0, this.neon);
  }
  // ---------- night ----------
  /** Where the masts stand: [x, z, height, towards x, towards z]. */
  masts(gap = 58, h = 17, off = 3.2) {
    const T = this.track, o = [], q = T.proj(), step = Math.round(gap / T.h); for (let j = 8, k = 0; j < T.N; j += step, k++) { let side = k % 2; if (side === this.ps && T.pit[j]) side = 1 - side; const p = this.Q(j, (side ? -1 : 1) * (T.bar[side][j] + off)); T.project(p[0], p[2], -1, q); if (Math.abs(q.lat) < (q.lat > 0 ? q.wR : q.wL) + 2.2 || this.gap(p[0], p[2], 1) < .5) continue; o.push([p[0], p[2], h, T.x[j] - p[0], T.z[j] - p[2]]); } return o;
  }
  floods(list) {
    const T = this.track, q = T.proj(); list ??= this.tall ? this.masts(92, 34, 15) : this.masts(); if (T.data.LAMPS?.length > 40) list = T.data.LAMPS.map(([x, y]) => { x /= 2; y /= -2; T.project(x, y, -1, q); return [x, y, 32, T.x[q.i] - x, T.z[q.i] - y]; });
    // Every mast stands outside the barriers.
    list = list.filter(m => { const l = Math.hypot(m[3], m[4]) || 1; for (let k = 0; k < 30 && this.gap(m[0], m[1], 1) < .8; k++) { m[0] -= m[3] / l; m[1] -= m[4] / l; } return this.gap(m[0], m[1], 1) >= .8; });
    const n = list.length, big = list[0][2] > 25, w = big ? 7 : 3.4, h = big ? 3.4 : .9, rows = big ? 3 : 1, cols = big ? 7 : 5, pole = [], lamp = new MeshBuilder(), M = new THREE.Matrix4(), S = new THREE.Vector3(1, 1, 1), Qt = new THREE.Quaternion(), Yx = new THREE.Vector3(0, 1, 0), H = list[0][2], halo = [], size = [];
    pole.push(tint(new THREE.CylinderGeometry(.12, big ? .42 : .2, H, 8), 0xa4a8ab, at(0, H / 2, 0)), tint(new THREE.BoxGeometry(w, .18, .3), 0x4b5055, at(0, H + .1, 0)), tint(new THREE.BoxGeometry(w + .3, h, .22), 0x3a3e42, at(0, H + h / 2, .25, .5)));
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const X = ((i + .5) / cols - .5) * w, y = H + (j + .5) / rows * h - .06, z = .46 - (j + .5) / rows * h * .48 + h * .24, e = big ? .36 : .27; lamp.quad([X - e, y - e * .88, z + e * .48 + .04], [X + e, y - e * .88, z + e * .48 + .04], [X + e, y + e * .88, z - e * .48 + .04], [X - e, y + e * .88, z - e * .48 + .04]); }
    const A = new THREE.InstancedMesh(merge(pole), patch(flat(), this.u, '', '', '', '#include <map_fragment>\n{ float g=texture2D(uNoise,vec2(vW.x+vW.z,vW.y)*.13).g; diffuseColor.rgb*=(.78+.4*g)*max(cloudShade(vW.xz),vec3(.34))*(1.-.2*uWet); }'), n), B = new THREE.InstancedMesh(lamp.build(), shine(26, 25.4, 24), n);
    list.forEach(([x, z, hh, dx, dz], i) => { const y = this.track.gridY(x, z) - .3; M.compose(new THREE.Vector3(x, y, z), Qt.setFromAxisAngle(Yx, Math.atan2(dx, dz)), S); A.setMatrixAt(i, M); B.setMatrixAt(i, M); halo.push(x + dx / Math.hypot(dx, dz) * .8, y + H + h / 2, z + dz / Math.hypot(dx, dz) * .8); size.push(big ? 13 : 7); });
    for (const o of [A, B]) { o.computeBoundingSphere(); o.frustumCulled = false; o.layers.enable(MIRROR); this.scene.add(o); } this.lampPos = list;
    // The air around each bank of lamps glows.
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(halo, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(size, 1));
    const m = this.haloMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uK: { value: 600 }, uF: { value: this.look.fog }, uP: { value: this.look.rain ? 1.7 : 1 } }, vertexShader: 'attribute float aS; uniform float uK,uF,uP; varying float vA; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); float d=-m.z; m.xyz*=1.-min(.4,3./max(d,1.)); gl_Position=projectionMatrix*m; float s=aS*uP*uK/max(d,1.); gl_PointSize=clamp(s,3.,420.); vA=exp(-uF*uF*d*d*.35)*min(1.,s/4.); }',
      fragmentShader: 'varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=pow(max(0.,1.-r),2.4); gl_FragColor=vec4(vec3(.62,.61,.58)*a*vA,0.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    const pt = new THREE.Points(g, m); pt.frustumCulled = false; pt.renderOrder = 6; pt.layers.enable(MIRROR); this.scene.add(pt);
  }
  /** How strongly the lamps light the cockpit at this place: it swells and fades as each mast goes by. */
  day(s) { if (!this.look.night) return 1; const g = this.street ? 58 : 64; return .82 + .18 * Math.cos(s / g * 6.2832); }

  // ---------- structures ----------
  /** A bridge over the road, square to it. o: width along the track, depth, deck colour, legs, sponsor index or text drawn on both faces. */
  over(s, { width = 3, y = 6.2, thick = .5, col = 0xc9c7c0, rail = 0x8f9396, ad = null, legs = 1, more = 3, glow = null, roof = 0 } = {}) {
    const T = this.track, i = Math.round(s / T.h) % T.N, d = [T.tx[i], T.tz[i]], n = [-d[1], d[0]], reach = k => { let v = 0; const e = Math.ceil(width * .6 / T.h) + 1; for (let q = -e; q <= e; q++) v = Math.max(v, T.bar[k][(i + q + T.N) % T.N]); v += more; for (let c = 0; legs && c < 24; c++, v++) { const p = this.P(i, k ? -v : v); if ([-1, 1].every(e => this.gap(p[0] + d[0] * e * width * .4, p[2] + d[1] * e * width * .4, 1) > .6)) break; } return v; }, A = this.Q(i, -reach(1)), B = this.Q(i, reach(0)), Y = T.y[i] + y, len = Math.hypot(A[0] - B[0], A[2] - B[2]), c = [(A[0] + B[0]) / 2, (A[2] + B[2]) / 2], m = this.mb ??= new MeshBuilder(), a2 = this.ab ??= new MeshBuilder();
    if (legs) for (const q of [A, B]) for (const e of [-1, 1]) m.box([q[0] + d[0] * e * width * .4, q[2] + d[1] * e * width * .4], d, Math.min(1.6, .3 + width * .08), .7, q[1] - 2, Y, col);
    m.box(c, n, len + 2, width, Y, Y + thick, col); for (const f of [-1, 1]) { const o = [c[0] + d[0] * width / 2 * f, c[1] + d[1] * width / 2 * f]; m.box(o, n, len + 2, .12, Y + thick, Y + thick + 1.1, rail); if (roof) m.box(o, n, len + 2, .12, Y + thick + 2.5, Y + thick + 2.7, rail);
      const Z = (l, h) => [o[0] + n[0] * l + d[0] * .09 * f, Y + h, o[1] + n[1] * l + d[1] * .09 * f], a = -(len / 2) * f; if (ad != null) a2.quad(Z(-a, -.1), Z(a, -.1), Z(a, thick + 1.15), Z(-a, thick + 1.15), [ad / 6, 0, (ad + 1) / 6, 1]); if (glow) (this.gb ??= new MeshBuilder()).quad(Z(-a, -.02), Z(a, -.02), Z(a, .16), Z(-a, .16), undefined, glow); }
    if (roof) m.box(c, n, len + 2, width + .6, Y + thick + 2.7, Y + thick + 2.9, 0xeceae4);
  }
  /** Adds everything over() collected. */
  finish() {
    if (this.mb?.p.length) this.add(this.mb.build(), aged(this.u, flat()), { cast: true, receive: true, tiles: 500 }); if (this.ab?.p.length) this.add(this.ab.build(), new THREE.MeshLambertMaterial({ map: this.adTex, side: THREE.DoubleSide, ...(this.look.night ? { emissiveMap: this.adTex, emissive: 0x9a9a9a } : {}) }), { cast: true, receive: true }); if (this.gb?.p.length) this.add(this.gb.build(), shine(3, 3, 3, { vertexColors: true }), { tiles: 600 });
  }
  /** Distant towers standing on the horizon as a ring of silhouettes. */
  skyline(R, height, w, draw, y = -8) {
    const tex = canvasTex(w, 256, draw), g = new THREE.CylinderGeometry(R, R, height, 96, 1, true), m = this.add(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.BackSide, depthWrite: false, fog: false, color: this.look.night ? 0xffffff : HAZE.clone().multiplyScalar(1.02) }), { mirror: false }); tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping; /* or its foot shows again as a dashed line above it */ m.position.y = height / 2 + y; m.updateMatrix(); m.frustumCulled = false; m.renderOrder = -4; return m;
  }
}

const GRASS = (a, b, d1, d2, dry) => `float leafy=1.; vec3 green=mix(vec3(${a}),vec3(${b}),n1.g), dry=mix(vec3(${d1}),vec3(${d2}),n2.g); vec3 c=mix(green,dry,clamp(smoothstep(.5,.88,n0.g+n1.b*.32-.12)*${dry},0.,1.));`;

// ---------- Valles keeps its own land and gains the new façades ----------
export class Valles extends Venue {
  get wild() { return .08; }
  get banks() { return .3; }
  get places() { return Object.getOwnPropertyDescriptor(World.prototype, 'places').get.call(this); }
  hills() { World.prototype.hills.call(this); }
  get walls() { return [[0xe2ded3, 0xd8c9b0, 0xc4563f], [0xe2ded3, 0xcfcac0, 0xb9bec2, 0xd8c9b0, 0x8fa3b3, 0xf0eee8], [0xdfe2e4]]; }
}

// ---------- Ardennes: spruce forest on steep wet hills ----------
export class Ardennes extends Venue {
  get fronts() { return [[STYLE.plain], [STYLE.plain, STYLE.shed, STYLE.plain], [STYLE.modern]]; }
  get wild() { return .16; }
  fenced(side, i) { return this.built[side].has(i) || (side === this.ps && this.track.pit[i]) || Math.sin(Math.floor(i * this.track.h / 190) * 12.99 + side * 47.3) * 43758.5 % 1 > .05; }
  get sign() { return 'ARDENNES'; }
  get wood() { return WOODS.forest; }
  kind(k, r) { return k === 0 ? 0 : k === 1 ? 1 : r() < .7 ? 2 : 3; }
  get under() { return 2; }
  get banks() { return .5; }
  get soil() { return GRASS('.066,.096,.018', '.128,.156,.034', '.205,.200,.068', '.160,.172,.052', '.5'); }
  get country() { return [[.075, .115, .032], [.105, .125, .042], [.018, .033, .014], 1.02]; }
  get roofs() { return [0x4a4c52, 0x5a5552, 0x3f4349, 0x7a4a3a]; }
  get walls() { return [[0xe9e4d8, 0xd9cdb8, 0xb98f73, 0xf0ede6, 0x9b8f82], [0xdcd8ce, 0xc9c5bb, 0xb0aca4], [0xdfe2e4]]; }
  get places() { return { bridges: [[2060, 0], [4320, 1], [6350, 3]], gear: [[500, 0, 0], [1000, 0, 2], [1420, 1, 1], [1900, 0, 0], [2330, 1, 2], [2700, 0, 1], [3130, 1, 0], [3700, 0, 2], [4050, 1, 1], [4480, 0, 0], [4900, 1, 2], [5300, 0, 1], [6100, 1, 0], [6650, 1, 2]] }; }
  ridges() { this.ridge(4300, 120, 300, .74, 5, .5, [.05, .062, .036], [.022, .036, .018], 2); this.ridge(2700, 70, 190, .48, 12, .4, [.045, .06, .03], [.018, .032, .014], 4); }
  marks() { this.over(837, { width: 4, ad: 0, y: 6.4 }); this.over(5650, { width: 3, ad: 2 }); this.finish(); }
}

// ---------- Brianza: an old park and the banked oval nobody races on any more ----------
export class Brianza extends Venue {
  get fronts() { return [[STYLE.plain], [STYLE.classic, STYLE.plain, STYLE.grand, STYLE.shed, STYLE.plain], [STYLE.modern]]; }
  get wild() { return .11; }
  fenced(side, i) { return this.built[side].has(i) || (side === this.ps && this.track.pit[i]) || Math.sin(Math.floor(i * this.track.h / 190) * 12.99 + side * 47.3) * 43758.5 % 1 > -.1; }
  get sign() { return 'BRIANZA'; }
  get wood() { return WOODS.park; }
  kind(k, r) { return k === 0 ? 0 : k === 1 ? 2 : r() < .5 ? 1 : 3; }
  get under() { return 3; }
  get soil() { return GRASS('.066,.094,.020', '.124,.146,.036', '.225,.200,.088', '.170,.168,.062', '.6'); }
  get country() { return [[.17, .16, .075], [.10, .125, .045], [.026, .042, .015], .7]; }
  get places() { return { bridges: [[1250, 3], [3080, 0], [5000, 1]], gear: [[700, 1, 0], [1120, 1, 2], [1500, 1, 1], [1900, 0, 0], [2230, 1, 2], [2480, 1, 1], [2700, 0, 0], [3010, 1, 2], [3300, 0, 1], [3860, 1, 2], [4200, 1, 0], [4700, 0, 1], [5230, 1, 2], [5480, 1, 0]] }; }
  ridges() { this.ridge(5000, 40, 520, .90, 9, 1.1, [.17, .17, .17], [.10, .11, .10], 5.2); this.ridge(3200, 4, 26, .70, 3, 0, [.10, .11, .06], [.03, .045, .02]); }
  /** The banking passes overhead on concrete frames, stained and streaked by a century of rain. */
  marks() {
    const T = this.track, m = this.mb = new MeshBuilder(); for (const [s, ang, w] of [[3598, .62, 11], [4580, .5, 9]]) { const i = Math.round(s / T.h), d = [T.tx[i], T.tz[i]], n = [-d[1], d[0]], a = [n[0] * Math.cos(ang) + d[0] * Math.sin(ang), n[1] * Math.cos(ang) + d[1] * Math.sin(ang)], b = [-a[1], a[0]], y = T.y[i] + 6.1, mid = (T.bar[0][i] - T.bar[1][i]) / 2, c = [T.x[i] + n[0] * mid, T.z[i] + n[1] * mid]; let W = (T.bar[0][i] + T.bar[1][i]) / 2 / Math.cos(ang) + 4; for (let k = 0; k < 40; k++, W++) if ([-1, 1].every(e => [-.5, -.25, 0, .25, .5].every(q => { const l = (W - .6) * e, t = q * (w + 1) + W * W / 900; return this.gap(c[0] + a[0] * l + b[0] * t, c[1] + a[1] * l + b[1] * t, 1) > .3; }))) break; const P = (l, t, h) => [c[0] + a[0] * l + b[0] * t, y + h, c[1] + a[1] * l + b[1] * t], N = 26, ext = W + 95;
      const R = (l, t) => { const bend = l * l / 900; return [t + bend, Math.max(0, t / w + .5) ** 2 * 5.6]; }; for (let k = -N; k < N; k++) { const l0 = k / N * ext, l1 = (k + 1) / N * ext, drop = l => -Math.max(0, Math.abs(l) - W) * .018; for (let q = 0; q < 6; q++) { const t0 = (q / 6 - .5) * w, t1 = ((q + 1) / 6 - .5) * w, F = (l, t, e) => { const [T1, h] = R(l, t); return P(l, T1, h + e + drop(l)); }; m.quad(F(l0, t0, .5), F(l1, t0, .5), F(l1, t1, .5), F(l0, t1, .5), undefined, 0xaaa79e); m.quad(F(l0, t0, -.15), F(l1, t0, -.15), F(l1, t1, -.15), F(l0, t1, -.15), undefined, 0x7d7a72); if (q === 0) m.quad(F(l0, t0, -.6), F(l1, t0, -.6), F(l1, t0, 1), F(l0, t0, 1), undefined, 0xb5b2a8); if (q === 5) m.quad(F(l0, t1, -1), F(l1, t1, -1), F(l1, t1, 1.1), F(l0, t1, 1.1), undefined, 0xb5b2a8); }
        if (Math.abs(l0) > W - 1 && k % 2 === 0) for (const t of [-w * .42, 0, w * .42]) { const [T1, h] = R(l0, t), p = P(l0, T1, h + drop(l0)), g = T.gridY(p[0], p[2]); m.box([p[0], p[2]], a, .5, .7, g - 1, p[1], 0x9d9a90); } }
      for (const l of [-W, W]) m.box([P(l, l * l / 900, 0)[0], P(l, l * l / 900, 0)[2]], b, w + 1, 1.2, T.y[i] - 2, y + .4, 0xa39f95); }
    this.finish();
  }
}

// ---------- Represa: a bowl between two lakes with the city all round ----------
export class Represa extends Venue {
  get fronts() { return [[STYLE.plain], [STYLE.modern, STYLE.plain, STYLE.modern], [STYLE.modern, STYLE.modern, STYLE.glass]]; }
  get wild() { return .09; }
  fenced(side, i) { return this.built[side].has(i) || (side === this.ps && this.track.pit[i]) || Math.sin(Math.floor(i * this.track.h / 190) * 12.99 + side * 47.3) * 43758.5 % 1 > -.1; }
  get sign() { return 'REPRESA'; }
  get wood() { return WOODS.tropic; }
  kind(k, r) { const q = r(); return k === 3 ? 2 : q < .52 ? 0 : q < .9 ? 1 : 2; }
  get under() { return 3; }
  get banks() { return .55; }
  get waterCol() { return [[.030, .046, .034], [.050, .066, .044]]; }
  get bankCol() { return 0x8a6a4c; }
  get soil() { return GRASS('.058,.100,.018', '.114,.152,.036', '.200,.178,.078', '.155,.160,.056', '.4') + ' float red=smoothstep(.66,.80,n1.r*.35+n1.b*.65); leafy*=1.-red; c=mix(c,vec3(.26,.115,.055),red);'; }
  get country() { return [[.12, .125, .062], [.09, .12, .04], [.028, .048, .016], .55]; }
  get roofs() { return [0xa8583a, 0xb56a48, 0x9c5236, 0x8d8a84, 0xb9b4aa]; }
  get walls() { return [[0xd9a27a, 0xe8d9bd, 0xc98d74, 0xe4e0d6, 0xb8c4c8, 0xd8b95f, 0xa95f45], [0xe9e6de, 0xdcd8ce, 0xd8c9b0, 0xc9b9a0, 0xe0c9a8], [0xe6e6e2, 0xd8cdb9, 0xc6d0d4, 0xe8dcc4]]; }
  get places() { return { bridges: [[900, 0], [1800, 3], [3300, 1]], gear: [[420, 1, 1], [700, 0, 2], [1100, 1, 0], [1500, 0, 1], [1900, 1, 2], [2250, 0, 0], [2650, 1, 1], [2900, 0, 2], [3100, 1, 0], [3480, 0, 1], [3900, 0, 0]] }; }
  pickStands(l) { return [...l, this.st('Reta Oposta', 0, 960, 1180, 11, 8), this.st('Lago', 0, 1330, 1400, 9, 7), this.st('Subida', 0, 3700, 3960, 13, 10, 1)]; }
  ridges() { this.ridge(4600, 40, 70, .82, 14, .5, [.09, .10, .06], [.045, .065, .035], 1); }
  marks() {
    this.over(289, { width: 3.4, ad: 1 }); this.finish(); const r = rand(77);
    // Thousands of towers fading into the haze: the skyline of a huge city.
    for (const [R, h, a, y] of [[2900, 330, .34, -20], [1900, 235, .62, -14]]) this.skyline(R, h, 4096, (x, w, H) => { x.clearRect(0, 0, w, H); for (let i = 0; i < 620; i++) { const X = r() * w, c = .55 + .45 * Math.sin(X / w * 12.6 + 1) * Math.sin(X / w * 31), W = 6 + r() * 16, t = H * (.10 + (.16 + .62 * r() ** 1.7) * c), l = 205 + r() * 50 | 0; x.fillStyle = `rgba(${l},${l},${l + 4},${a * (.6 + r() * .4)})`; x.fillRect(X, H - t, W, t); x.fillStyle = `rgba(120,132,148,${a * .5})`; for (let q = H - t + 3; q < H; q += 5) x.fillRect(X + 1, q, W - 2, 1.6); x.fillRect(X + W * .62, H - t, W * .38, t); } }, y);
  }
}

// ---------- Sahra: a floodlit bowl of light in black desert ----------
export class Sahra extends Venue {
  get fronts() { return [[STYLE.plain], [STYLE.modern, STYLE.shed, STYLE.arcade], [STYLE.glass]]; }
  get sign() { return 'AL SAHRA'; }
  get wood() { return WOODS.palms; }
  kind(k, r) { const q = r(); return k === 3 || k === 2 ? q < .5 ? 0 : 1 : q < .7 ? 3 : 1; }
  get bushes() { return false; }
  get banks() { return .10; }
  pickStands(l) { return l.filter(s => s.n !== 'Stand'); }
  get soil() { return 'float leafy=smoothstep(.46,.54,sp.b); vec3 sand=mix(vec3(.46,.355,.235),vec3(.34,.265,.18),n1.g)*(.72+.5*n2.b)*(.86+.28*n3.r)*(.94+.10*sin(p.x*1.7+n2.g*9.+p.y*.6)); vec3 c=mix(sand,mix(vec3(.040,.080,.018),vec3(.075,.115,.030),n1.g),leafy);'; }
  get country() { return [[.30, .235, .16], [.24, .19, .13], [.20, .16, .11], .1]; }
  get walls() { return [[0xe6dcc8, 0xd9c9ab], [0xe9e2d2, 0xdccfb6, 0xcfc0a4, 0xefe9dc], [0xdfe2e4]]; }
  get places() { return { bridges: [[1250, 0], [3300, 3], [4500, 1]], gear: [[560, 0, 1], [900, 0, 2], [1400, 1, 0], [1750, 0, 1], [2100, 1, 2], [2650, 1, 0], [3000, 1, 1], [3500, 0, 2], [3950, 1, 0], [4300, 0, 1], [4900, 0, 2]] }; }
  ridges() { this.ridge(4200, 14, 34, .82, 6, 0, [.24, .19, .13], [.17, .135, .095]); }
  marks() {
    const T = this.track, m = this.mb = new MeshBuilder(), g = this.gb = new MeshBuilder();
    // A six-sided lookout by the first corner, with lit balconies under a flat roof.
    const [x, z] = this.clear(690, 0, 36, 70), y = T.gridY(x, z), ring = (R0, R1, y0, y1, col, b = m, n = 6) => { for (let k = 0; k < n; k++) { const a = k / n * 6.2832, c = (k + 1) / n * 6.2832, p = (R, t, h) => [x + Math.cos(t) * R, h, z + Math.sin(t) * R]; b.quad(p(R0, a, y0), p(R0, c, y0), p(R1, c, y1), p(R1, a, y1), undefined, col); } };
    ring(7.5, 7.5, y - 1, y + 44, 0xcdbfa4); for (let k = 0; k < 9; k++) { const h = y + 5 + k * 4.2; ring(0, 11, h, h, 0xe9e2d2); ring(11, 11, h, h + 1, 0xf1ece0); ring(11.02, 11.02, h + .05, h + .22, k % 2 ? 0xffb066 : 0xffe0b0, g); ring(7.6, 7.6, h + 1.2, h + 3.4, 0x584028, g); } ring(0, 13, y + 44, y + 44, 0x9c9484); ring(13, 13, y + 44, y + 45.2, 0xe9e2d2); ring(13, 0, y + 45.2, y + 46.4, 0xd8d0bf);
    this.finish();
  }
  /** Open ground beside the lap: metres past the wall that is far from every other piece of road. */
  clear(s, side, from, to) { const T = this.track, o = T.proj(), i = Math.round(s / T.h) % T.N; let best = null, bd = 0; for (let d = from; d <= to; d += 5) for (let e = -60; e <= 60; e += 15) { const p = this.P(i + Math.round(e / T.h), (side ? -1 : 1) * (T.bar[side][i] + d)); T.project(p[0], p[2], -1, o); const k = Math.min(60, Math.abs(o.lat) - T.bar[o.lat > 0 ? 0 : 1][o.i]) - d * .2; if (k > bd) { bd = k; best = [p[0], p[2]]; } } const p = this.P(i, (side ? -1 : 1) * (T.bar[side][i] + from)); return best || [p[0], p[2]]; }
}

// ---------- Marsa Marina: a harbour at sunset and a hotel wrapped in light ----------
export class Marsa extends Venue {
  get fronts() { return [[STYLE.modern], [STYLE.modern, STYLE.glass, STYLE.modern, STYLE.shed], [STYLE.glass, STYLE.glass, STYLE.modern]]; }
  get sign() { return 'AL MARSA'; }
  get wood() { return WOODS.palms; }
  kind(k, r) { const q = r(); return k === 3 || k === 2 ? q < .55 ? 0 : 1 : q < .5 ? 3 : 2; }
  get bushes() { return false; }
  get banks() { return .16; }
  get neon() { return 0; }
  get waterCol() { return [[.010, .055, .070], [.016, .080, .085]]; }
  get special() { return [0, 1]; }
  get soil() { return 'float leafy=smoothstep(.46,.54,sp.b); vec3 sand=mix(vec3(.42,.345,.25),vec3(.33,.275,.205),n1.g)*(.75+.45*n2.b)*(.86+.28*n3.r); vec3 c=mix(sand,mix(vec3(.034,.078,.016),vec3(.070,.115,.028),n1.g),leafy);'; }
  get country() { return [[.27, .22, .155], [.17, .16, .10], [.045, .062, .03], .25]; }
  get walls() { return [[0xe6dcc8], [0xe9e2d2, 0xdccfb6, 0xe4e2dc, 0xc9ccc9], [0xdfe2e4, 0xc9ced2, 0xe6d9c0]]; }
  get places() { return { bridges: [[1000, 0], [1900, 3], [3850, 1]], gear: [[420, 0, 2], [900, 1, 1], [1500, 1, 0], [2200, 1, 2], [2480, 1, 1], [3250, 1, 0], [3700, 1, 2], [4000, 1, 1], [4600, 1, 0], [4900, 1, 2]] }; }
  wallKind(side, i, s, room) { return side === this.ps && this.track.pit[i] === 1 ? 2 : room > 22 ? 1 : (s > 2500 && s < 3600) || s > 4600 || s < 700 ? (Math.floor(s / 48) % 4 ? 2 : 3) : 3; }
  ridges() {}
  get port() { const p = this.P(Math.round(3050 / this.track.h), 0); return { x: p[0], z: p[2], r: 520 }; }
  marks() {
    this.over(1500, { width: 3, ad: 0 }); this.over(4618, { width: 9, ad: 3, y: 6.6 }); this.finish(); Riviera.prototype.yachts.call(this); this.hotel(); const r = rand(31);
    this.skyline(3600, 300, 4096, (x, w, H) => { x.clearRect(0, 0, w, H); for (let i = 0; i < 300; i++) { const X = r() * w, c = Math.max(0, Math.sin(X / w * 6.28 * 2 + 2)) ** 2 * .8 + .1, W = 6 + r() * 16, t = H * (.05 + .55 * r() ** 2 * c); x.fillStyle = 'rgb(33,27,38)'; x.fillRect(X, H - t, W, t); for (let q = H - t + 3; q < H - 2; q += 4) for (let k = 1; k < W - 2; k += 3) if (r() < .34) { x.fillStyle = r() < .7 ? 'rgba(255,196,120,.9)' : 'rgba(190,215,255,.85)'; x.fillRect(X + k, q, 1.5, 1.6); } } x.fillStyle = 'rgba(255,190,120,.35)'; for (let i = 0; i < 900; i++) x.fillRect(r() * w, H - 3 - r() * 8, 1.6, 1.6); }, -6);
  }
  /** Two low towers behind a row of lit canvas sails; the track runs beneath. */
  hotel() {
    const T = this.track, i = Math.round(2754 / T.h), d = [T.tx[i], T.tz[i]], n = [-d[1], d[0]], base = T.y[i], P = [], U = [], N = [], C = this.blocks.slice(0, 2).map(b => [b.p.reduce((a, q) => a + q[0], 0) / b.p.length, b.p.reduce((a, q) => a + q[1], 0) / b.p.length]), ok = C.length > 1 && Math.hypot(C[0][0] - T.x[i], C[0][1] - T.z[i]) < 160, len = 112, seg = 84, rows = 30;
    const mid = l => { const t = l / len; return [T.x[i] + n[0] * l + d[0] * Math.sin(t * 2.4) * 13, T.z[i] + n[1] * l + d[1] * Math.sin(t * 2.4) * 13]; };
    const pt = (u, v) => { const l = (u * 2 - 1) * len, t = Math.abs(u * 2 - 1), end = Math.sqrt(Math.max(0, 1 - t ** 3.2)), sail = Math.abs(Math.sin(u * Math.PI * 7)) ** .55, R = 21 * (.55 + .45 * sail) * end + .1, H = (17 + 19 * sail) * (.3 + .7 * end), a = -.42 + v * (Math.PI + .84), low = 8.6 + 2.5 * (1 - end), c = mid(l), X = Math.cos(a) * R; return [c[0] + d[0] * X, base + low + 6 + Math.max(Math.sin(a) * (Math.sin(a) > 0 ? H - 6 : 8), -6), c[1] + d[1] * X]; };
    for (let a = 0; a < seg; a++) for (let b = 0; b < rows; b++) { const q = [[a, b], [a + 1, b], [a + 1, b + 1], [a, b], [a + 1, b + 1], [a, b + 1]]; for (const [e, f] of q) { P.push(...pt(e / seg, f / rows)); U.push(e, f); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals();
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...this.u, glow: { value: new THREE.Vector3(...(this.look.glow || [.3, .3, .3])) } }, vertexShader: 'varying vec2 vU; varying vec3 vP,vN; void main(){ vU=uv; vP=position; vN=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vU; varying vec3 vP,vN; uniform sampler2D uNoise; uniform float uTime; uniform vec3 glow; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
        void main(){ vec2 q=vec2(vU.x*.25,vU.y*.5), w=fwidth(q)*.8, f=abs(fract(q)-.5); vec2 id=floor(q); float e=max(smoothstep(.5-.055-w.x,.5-.035,f.x),smoothstep(.5-.055-w.y,.5-.035,f.y)), far=smoothstep(.25,.7,max(w.x,w.y)); float r=h(id);
          vec3 v=normalize(cameraPosition-vP), n=normalize(vN); if(dot(n,v)<0.) n=-n; 
          float t=uTime*.16+vU.x*.030+texture2D(uNoise,vU*.012+uTime*.004).g*1.5; vec3 c=mix(vec3(1.,.55,.22),vec3(1.,.80,.52),.5+.5*sin(t*.6+vU.x*.1)); float pulse=.62+.10*sin(uTime*.5+vU.x*.16);
          vec3 pane=c*(.16+.55*pulse*step(.35,r))+glow*.35*pow(1.-max(dot(n,v),0.),2.); vec3 rib=vec3(.09,.09,.11)+c*.16; vec3 o=mix(pane,rib,mix(e,.35,far)); o+=c*1.9*smoothstep(.12,.05,length(abs(fract(q)-.5)-vec2(.5,.5)))*(1.-far); gl_FragColor=vec4(o,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    const s = this.add(g, m); s.frustumCulled = false;
    // The two rounded towers inside, and the bridge between them over the track.
    const B = new MeshBuilder(); for (const [a, b] of [[-len * .9, -24], [24, len * .9]]) for (let k = 0; k < 10; k++) { const l0 = a + (b - a) * k / 10, l1 = a + (b - a) * (k + 1) / 10, c = mid((l0 + l1) / 2); let D = 21; while (D > 6 && [-1, 0, 1].some(e => [-1, 1].some(f => this.gap(c[0] + n[0] * e * 5.4 + d[0] * f * D / 2, c[1] + n[1] * e * 5.4 + d[1] * f * D / 2, 1) < 1))) D -= 1.5; if (D <= 6) continue; B.box(c, n, (b - a) / 10 + .6, D, base - 1, base + 33 - Math.abs((l0 + l1) / 2) * .09, 0x2b2f36, [0, 0, 3, 11]); } B.box([T.x[i], T.z[i]], n, 60, 12, base + 9.5, base + 17, 0x2b2f36, [0, 0, 12, 3]);
    const r = rand(5), tex = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#0d1015'; x.fillRect(0, 0, w, h); for (let j = 0; j < 8; j++) for (let k = 0; k < 8; k++) if (r() < .55) { x.fillStyle = r() < .75 ? `rgba(255,190,115,${.4 + r() * .6})` : `rgba(160,190,255,${.4 + r() * .5})`; x.fillRect(k * 32 + 4, j * 32 + 6, 24, 19); } }); this.add(B.build(), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  }
}

// ---------- Mojave: a desert boulevard, closed to traffic for one night ----------
export class Mojave extends Venue {
  get fronts() { return [[STYLE.modern], [STYLE.modern, STYLE.glass, STYLE.grand, STYLE.modern], [STYLE.glass, STYLE.modern, STYLE.glass]]; }
  get sign() { return 'MOJAVE'; }
  get wood() { return WOODS.palms; }
  kind(k, r) { const q = r(); return k === 3 || k === 2 ? q < .6 ? 2 : 0 : q < .6 ? 3 : 2; }
  get street() { return true; }
  get neon() { return 1; }
  get banks() { return .34; }
  get special() { const N = this.track.data.NAMES; return ['ball', 'mast', 'balloon'].map(k => N[k]).filter(v => v != null); }
  get soil() { return `float leafy=smoothstep(.46,.54,sp.b); vec2 sq=p*mat2(.995,.1,-.1,.995)/1.5, sf=abs(fract(sq)-.5), sw2=fwidth(sq)*.7+.006; float jt=1.-(1.-smoothstep(.5-sw2.x-.01,.5-.004,sf.x))*(1.-smoothstep(.5-sw2.y-.01,.5-.004,sf.y)); jt*=1.-smoothstep(.12,.5,max(sw2.x,sw2.y)); vec3 pave=mix(vec3(.27,.245,.22),vec3(.19,.18,.175),n1.g)*(.8+.4*n2.b)*(.86+.28*n3.r)*(1.-.45*jt); pave=mix(pave,vec3(.085,.084,.088)*(.7+.6*n2.g)*(.7+.6*n3.r),smoothstep(.46,.56,n1.b)); vec3 c=mix(pave,mix(vec3(.034,.078,.016),vec3(.070,.115,.028),n1.g),leafy);`; }
  get country() { return [[.22, .18, .13], [.16, .14, .11], [.10, .085, .065], .2]; }
  get walls() { return [[0xd9cdb8], [0xd8c9b0, 0xcfc0a4, 0xc4b39a, 0xb9b0a4, 0xe0d6c4], [0xd9c49a, 0xcab07a, 0xc9ced2, 0xe2d3b4, 0xb08a5a]]; }
  get places() { return { bridges: [[1000, 0], [2700, 3], [5400, 1]], gear: [[300, 1, 1], [820, 1, 2], [1450, 0, 1], [1980, 1, 0], [2480, 0, 2], [3150, 0, 1], [4980, 0, 2], [5480, 1, 1], [5800, 0, 0]] }; }
  wallKind(side, i, s) { return side === this.ps && this.track.pit[i] === 1 ? 2 : Math.floor(s / 48 + side * 2) % 5 < 2 ? 3 : 2; }
  pickStands() { const L = this.track.length; return [this.st('Principal', 0, L - 205, L - 12, 17, 15, 1), this.st('Principal B', 0, 14, 82, 15, 13, 1), this.st('T3', 0, 455, 640, 13, 11), this.st('Esfera', 1, 1090, 1290, 13, 11), this.st('Koval', 0, 2180, 2330, 10, 8), this.st('T14', 1, 5110, 5330, 13, 11)].filter(s => s.i.length > 3); }
  ridges() { this.ridge(5200, 40, 210, .55, 17, .8, [.020, .016, .016], [.016, .013, .014], 4); }
  marks() {
    const T = this.track, N = T.data.NAMES, at0 = k => { const p = this.blocks[N[k]]?.p; return p && [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length]; };
    let last = -99; for (const s of T.data.BRIDGES) { if (s - last < 15) continue; last = s; this.over(s, { width: 5, y: 6.4, thick: .7, ad: s % 5 | 0, glow: s % 2 ? 0xff3a7a : 0x3aa0ff, roof: 1, col: 0xb9b2a6 }); }
    this.finish(); this.lantern(at0('ball')); this.lattice(at0('mast')); this.fountains(); this.signs(); this.wheel(at0('wheel'));
    const r = rand(52); this.skyline(4200, 190, 4096, (x, w, H) => { x.clearRect(0, 0, w, H); const g = x.createLinearGradient(0, H, 0, H * .6); g.addColorStop(0, 'rgba(255,150,80,.30)'); g.addColorStop(1, 'rgba(255,120,90,0)'); x.fillStyle = g; x.fillRect(0, 0, w, H); for (let i = 0; i < 5200; i++) { x.fillStyle = r() < .72 ? `rgba(255,180,100,${.3 + r() * .7})` : `rgba(200,220,255,${.3 + r() * .6})`; x.fillRect(r() * w, H - 2 - r() ** 2.4 * 46, 1.7, 1.7); } }, -10);
  }
  /** A paper lantern as tall as a cathedral, folded from flat panels of light. */
  lantern(c) {
    if (!c) return; const T = this.track, R = 62, y = T.gridY(c[0], c[1]) + 58, g = new THREE.CylinderGeometry(1, 1, 1, 10, 8, false), m = new THREE.ShaderMaterial({ fog: false, uniforms: this.u, vertexShader: 'varying vec3 vN,vP; void main(){ vN=normalize(position); vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 vN,vP; uniform sampler2D uNoise; uniform float uTime; vec3 pal(float t,vec3 d){ return .5+.5*cos(6.2832*(t+d)); }
        void main(){ vec3 n=normalize(vN); vec3 v=normalize(cameraPosition-vP); float T=uTime/14., k=mod(floor(T),3.), f=fract(T), az=atan(n.z,n.x), el=asin(clamp(n.y,-1.,1.)); vec2 q=vec2(az/6.2832*6.,el*1.6); vec3 c;
          vec3 side=normalize(cross(vec3(0.,1.,0.),v)); vec2 e=vec2(dot(n,side),n.y-.12); // seen from the car
          if(k<.5){ float a=texture2D(uNoise,q*.11+vec2(uTime*.012,0.)).g, b=texture2D(uNoise,q*.23-vec2(0.,uTime*.017)+a*.6).b; c=pal(a*1.4+b*.9+uTime*.05,vec3(.0,.33,.67))*vec3(1.2,.8,1.5)*smoothstep(.18,.62,b); }
          else if(k<-1.){ vec2 g=e-.22*vec2(sin(uTime*.9),.4*sin(uTime*1.3)); float r=length(g), an=atan(g.y,g.x); float ir=smoothstep(.40,.38,r), pu=smoothstep(.17+.03*sin(uTime),.15+.03*sin(uTime),r); vec3 iris=mix(vec3(.02,.35,.75),vec3(.15,.95,.9),texture2D(uNoise,vec2(an*.8,r*.25)).g)*(.6+.8*smoothstep(.15,.4,r)); c=mix(vec3(.92,.90,.86)*(1.-.35*length(e))+vec3(.5,.02,.02)*smoothstep(.62,.7,texture2D(uNoise,e*.5).b)*smoothstep(.45,.8,r),iris,ir); c=mix(c,vec3(.01),pu); c+=smoothstep(.07,.05,length(g-vec2(-.12,.14)))*1.2; float lid=smoothstep(.02,.0,abs(fract(uTime*.21)-.5)*2.-.985+.0); c*=1.-lid*.0; }
          else if(k<1.5){ vec2 b=vec2(az*7.,el*7.); float row=floor(b.y), s=texture2D(uNoise,vec2(floor(b.x)*.013+.3,row*.017)).r; c=pal(floor(b.x+row)*.07+uTime*.12,vec3(.0,.10,.20))*step(.32,fract(s*9.+uTime*.35))*smoothstep(.5,.40,max(abs(fract(b.x)-.5),abs(fract(b.y)-.5))); }
          else { float w=sin(el*9.+sin(az*3.+uTime*.7)*1.4-uTime*1.6), z=sin(az*8.+el*4.+uTime); c=mix(vec3(.02,.05,.4),vec3(.1,.8,1.4),smoothstep(-.2,.9,w))+vec3(1.4,.3,.9)*smoothstep(.75,1.,z*w); }
          vec2 px=vec2(az*90.,el*90.), fw=fwidth(px), d=abs(fract(px)-.5); float dots=mix(smoothstep(.46,.30,length(d)),.62,smoothstep(.25,.7,max(fw.x,fw.y))); c*=dots*smoothstep(0.,.03,f)*smoothstep(1.,.97,f); gl_FragColor=vec4(c*2.1+.004,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getY(i) * 2, w = R * (.50 + .50 * Math.sqrt(Math.max(0, 1 - v * v * .92))) * (Math.round((v + 1) * 4) % 2 ? 1 : .93); p.setXYZ(i, p.getX(i) * w, v * 62, p.getZ(i) * w); } g.computeVertexNormals(); const s = this.add(g, m); s.position.set(c[0], y, c[1]); s.updateMatrix(); this.sphere = s;
  }
  /** A radio mast on four straight legs, lit from inside. */
  lattice(c) {
    if (!c) return; const T = this.track, y0 = T.gridY(c[0], c[1]), H = 158, o = [], half = h => 8.5 * (1 - h / H) + 1.1, L = [0, 12, 24, 36, 48, 60, 72, 84, 96, 108, 120, 132, 144, 154], K = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
    for (let k = 0; k < L.length - 1; k++) { const a = L[k], b = L[k + 1], A = half(a), B = half(b), iA = 0, iB = 0, r = .3; K.forEach(([x, z], q) => { o.push(strut([x * A, a, z * A], [x * B, b, z * B], r, 1, 5)); if (iA) { o.push(strut([x * iA, a, z * A], [x * iB, b, z * B], r * .8, 1, 4), strut([x * A, a, z * iA], [x * B, b, z * iB], r * .8, 1, 4), strut([x * A, a, z * A], [x * iB, b, z * B], .2, 1, 4), strut([x * iA, a, z * A], [x * B, b, z * B], .2, 1, 4), strut([x * A, a, z * A], [x * B, b, z * iB], .2, 1, 4), strut([x * A, a, z * iA], [x * B, b, z * B], .2, 1, 4)); } else { const [x2, z2] = K[(q + 1) % 4]; o.push(strut([x * A, a, z * A], [x2 * B, b, z2 * B], .16, 1, 4), strut([x2 * A, a, z2 * A], [x * B, b, z * B], .16, 1, 4)); } }); }
    const g = merge([...o.map(e => tint(e, 0xffffff)), ...[[60, 1.2], [120, 1.2], [150, 1.6]].map(([h, e]) => tint(new THREE.BoxGeometry(half(h) * 2 + 3, e, half(h) * 2 + 3), 0xffffff, at(0, h, 0))), tint(new THREE.CylinderGeometry(.2, .5, 14, 6), 0xffffff, at(0, H - 2, 0))]);
    const m = patch(new THREE.MeshBasicMaterial({ color: 0xffffff }), this.u, '', '', '', `{ float n=texture2D(uNoise,vW.xz*.31+vW.y*.17).r, h=vW.y; float sp=step(.86,fract(n*7.+uTime*1.7)); diffuseColor.rgb=mix(vec3(1.2,.16,.12),vec3(1.05,1.,.95),step(.5,fract(h/44.)))*(.6+.5*n); }`), s = this.add(g, m); s.position.set(c[0], y0, c[1]); s.rotation.y = .1; s.updateMatrix(); s.layers.enable(MIRROR);
  }
  /** Rows of jets swaying over the lake in front of the hotel. */
  fountains() {
    const T = this.track, b = T.bounds, spots = [], Y = this.level ?? 0, wet = (x, z) => { const u = (x - b[0]) / (b[2] - b[0]) * T.sw | 0, v = (b[3] + z) / (b[3] - b[1]) * T.sh | 0; return u >= 0 && v >= 0 && u < T.sw && v < T.sh && T.splat[(v * T.sw + u) * 4] < 30; };
    let sx = 0, sz = 0, n = 0; for (let x = b[0]; x < b[2]; x += 8) for (let z = -b[3]; z < -b[1]; z += 8) if (wet(x, z) && [[24, 0], [-24, 0], [0, 24], [0, -24]].every(([e, f]) => wet(x + e, z + f))) { sx += x; sz += z; n++; } if (!n) return; const cx = sx / n, cz = sz / n;
    for (let k = 0; k < 120; k++) { const a = k / 120 * 6.2832, x = cx + Math.cos(a) * 34, z = cz + Math.sin(a) * 82; if (wet(x, z)) spots.push([x, z, k]); } for (let k = -26; k <= 26; k++) { const z = cz + k * 3; if (wet(cx, z)) spots.push([cx, z, k + 200]); } if (!spots.length) return;
    const g = new THREE.PlaneGeometry(1, 1); g.translate(0, .5, 0); const k = new Float32Array(spots.length); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u, vertexShader: `attribute float aK; uniform float uTime; varying vec2 vU; varying float vA; void main(){ vec3 c=instanceMatrix[3].xyz; vec2 d=normalize(cameraPosition.xz-c.xz); float t=uTime*.55, h=mix(5.,38.,pow(.5+.5*sin(t+aK*.11+2.*sin(t*.23)),2.))*(aK>150.?1.35:1.), sw=sin(t*1.7+aK*.21)*.16; vec3 p=c+vec3(d.y*position.x*(2.2+position.y*3.),position.y*h,-d.x*position.x*(2.2+position.y*3.)); p.xz+=vec2(sw,-sw)*h*position.y*position.y; vU=uv; vA=aK; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec2 vU; varying float vA; uniform sampler2D uNoise; uniform float uTime; void main(){ float x=abs(vU.x-.5)*2., n=texture2D(uNoise,vec2(vU.x*.35+vA*.13,vU.y*.8-uTime*.9)).g*.6+texture2D(uNoise,vec2(vU.x*1.1+vA*.3,vU.y*2.1-uTime*1.7)).b*.6; float w=mix(.16,.95,vU.y*vU.y), a=smoothstep(w,w*.2,x)*smoothstep(1.,.72,vU.y+n*.25)*n*1.15; gl_FragColor=vec4(vec3(1.05,.95,.80)*(1.25-vU.y*.5),a*.85);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    const s = new THREE.InstancedMesh(g, m, spots.length), M = new THREE.Matrix4(); spots.forEach(([x, z, q], i) => { s.setMatrixAt(i, M.makeTranslation(x, Y, z)); k[i] = q; }); g.setAttribute('aK', new THREE.InstancedBufferAttribute(k, 1)); s.frustumCulled = false; s.renderOrder = 5; this.scene.add(s);
  }
  wheel(c) {
    if (!c) return; const T = this.track, y = T.gridY(c[0], c[1]), R = 76, o = [tint(new THREE.TorusGeometry(R, .9, 6, 96), 0xffffff), tint(new THREE.TorusGeometry(R - 5, .5, 6, 96), 0xffffff)]; for (let k = 0; k < 28; k++) { const a = k / 28 * 6.2832; o.push(tint(strut([0, 0, 0], [Math.cos(a) * R, Math.sin(a) * R, 0], .12, 1, 4), 0x999999), tint(new THREE.SphereGeometry(3.2, 10, 8), 0xffffff, at(Math.cos(a) * (R + 4), Math.sin(a) * (R + 4), 0))); }
    const m = patch(new THREE.MeshBasicMaterial({ vertexColors: true }), this.u, '', '', '', '{ vec3 a=.5+.5*cos(uTime*.4+atan(vW.y-90.,vW.x)*2.+vec3(0.,2.1,4.2)); diffuseColor.rgb*=mix(a,vec3(1.,.15,.6),.35)*1.7; }'), s = this.add(merge(o), m); s.position.set(c[0], y + 90, c[1]); s.rotation.y = .6; s.updateMatrix(); const l = new MeshBuilder(); for (const e of [-1, 1]) for (const f of [-1, 1]) l.box([c[0] + e * 22, c[1] + f * 12], [1, 0], 2, 2, y, y + 30, 0xd9d9d9); this.add(l.build(), flat());
  }
  /** Names in lights. All of them invented. */
  signs() {
    const T = this.track, W = 1024, H = 2048, cells = [['EL FAR', '#ff2f74', '#12061a'], ['LA VOLTA', '#ffd23a', '#2a0c5a'], ['EL PALAU', '#ffb347', '#3a0d10'], ['NOCTURN', '#5ad1ff', '#06122e'], ['GREGAL', '#ff5a3c', '#1a0a08'], ['ORQUÍDIA', '#ff86d3', '#2a0a2a'], ['GRAN CASINO', '#ffe9a8', '#5a0c18'], ['LLAMP', '#ffd23a', '#20180a']], r = rand(88);
    const tex = canvasTex(W, H, (x, w, h) => { cells.forEach(([t, a, b], i) => { const X = (i % 4) * w / 4, Y = (i >> 2) * h / 2, cw = w / 4, ch = h / 2, g = x.createLinearGradient(X, Y, X + cw, Y + ch); g.addColorStop(0, b); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(X, Y, cw, ch); x.save(); x.translate(X + cw / 2, Y + ch * .30); x.rotate(-Math.PI / 2); x.font = `800 ${t.length > 8 ? 96 : 128}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = a; x.shadowBlur = 34; x.strokeStyle = a; x.lineWidth = 7; x.strokeText(t, 0, 0, ch * .52); x.shadowBlur = 0; x.fillStyle = '#fff'; x.fillText(t, 0, 0, ch * .52); x.restore();
        x.save(); x.beginPath(); x.rect(X + 16, Y + ch * .60, cw - 32, ch * .37); x.clip(); for (let k = 0; k < 26; k++) { const q = x.createRadialGradient(X + r() * cw, Y + ch * (.6 + r() * .37), 0, X + r() * cw, Y + ch * (.6 + r() * .37), 40 + r() * 130); q.addColorStop(0, k % 2 ? a : '#fff'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.globalAlpha = .16 + r() * .3; x.fillStyle = q; x.fillRect(X, Y + ch * .6, cw, ch * .4); } x.restore(); x.globalAlpha = 1;
        x.strokeStyle = a; x.lineWidth = 6; x.strokeRect(X + 8, Y + 8, cw - 16, ch - 16); x.fillStyle = '#fff6d8'; for (let k = 0; k < 34; k++) { const q = k / 34; for (const e of [X + 8, X + cw - 8]) { x.beginPath(); x.arc(e, Y + 8 + q * (ch - 16), 4.5, 0, 7); x.fill(); } } }); }, { aniso: 8 });
    const m = new MeshBuilder(), pole = new MeshBuilder(), o = T.proj(), poly = this.blocks, inside = (x, z) => poly.some(b => { if (Math.abs(b.p[0][0] - x) > 160 || Math.abs(b.p[0][1] - z) > 160) return false; let c = false; for (let i = 0, j = b.p.length - 1; i < b.p.length; j = i++) { const p = b.p[i], q = b.p[j]; if ((p[1] > z) !== (q[1] > z) && x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0]) c = !c; } return c; });
    // Tall signs along the boulevard, turned to face the cars coming.
    let k = 0; for (let s = 3130; s < 4960; s += 96) for (const side of [k % 2, 1 - k % 2]) { const i = Math.round(s / T.h), sg = side ? -1 : 1; let put = null; for (let d = 6; d < 26; d += 4) { const p = this.P(i, sg * (T.bar[side][i] + d)); T.project(p[0], p[2], -1, o); if (!inside(p[0], p[2]) && Math.abs(o.lat) > T.bar[o.lat > 0 ? 0 : 1][o.i] + 4) { put = p; break; } } if (!put) continue; const d = [T.tx[i], T.tz[i]], n = [-d[1] * .94 + d[0] * .34 * -sg, d[0] * .94 + d[1] * .34 * -sg], w = 5.5 + r() * 3, h = w * 3.4 + r() * 6, y = T.gridY(put[0], put[2]) + 5 + r() * 4, c = k++ % 8, u0 = (c % 4) / 4, v0 = 1 - ((c >> 2) + 1) / 2, L = (e, q) => [put[0] + n[0] * e, y + q, put[2] + n[1] * e]; m.quad(L(w / 2, 0), L(-w / 2, 0), L(-w / 2, h), L(w / 2, h), [u0 + .25, v0, u0, v0 + .5].map((v, i) => i === 0 ? u0 : i === 2 ? u0 + .25 : v)); for (const e of [-.3, .3]) pole.box([put[0] + d[0] * .5 + n[0] * e * w, put[2] + d[1] * .5 + n[1] * e * w], [1, 0], .7, .7, y - 10, y + h * .9, 0x55504a); break; }
    this.add(m.build(), shine(2.3, 2.3, 2.3, { map: tex })); this.add(pole.build(), aged(this.u, flat()));
    // Moving light on the big façades that face the road.
    const led = []; for (const b of poly) { if (b.h < 9 || !b.top) continue; for (let i = 0; i < b.p.length; i++) { const p = b.p[i], q = b.p[(i + 1) % b.p.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 16) continue; const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; T.project(mx, mz, -1, o); const D = Math.hypot(mx - T.x[o.i], mz - T.z[o.i]); if (D > 75 || r() < .35) continue; const nn = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l], f = nn[0] * (T.x[o.i] - mx) + nn[1] * (T.z[o.i] - mz) > 0 ? 1 : -1; led.push([p, q, l, nn[0] * f * .5, nn[1] * f * .5, b]); } }
    if (led.length) { const P = [], U = [], A = []; for (const [p, q, l, nx, nz, b] of led) { const w = Math.min(l - 4, 12 + r() * 34), t0 = r() * (1 - w / l), h = Math.min(b.top - b.y0 - 4, w * (.35 + r() * .4), 22), y = b.y0 + Math.min(5 + r() * 6, b.top - b.y0 - h - .5), a = t0, e = t0 + w / l, Z = (t, v) => [p[0] + (q[0] - p[0]) * t + nx, y + v, p[1] + (q[1] - p[1]) * t + nz], id = r(); if (h < 4) continue; for (const [t, v] of [[a, 0], [e, 0], [e, h], [a, 0], [e, h], [a, h]]) { P.push(...Z(t, v)); U.push((t - a) * l, v); A.push(id, w, h); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aL', new THREE.Float32BufferAttribute(A, 3));
      this.add(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: 'attribute vec3 aL; varying vec3 vL; varying vec2 vU; void main(){ vL=aL; vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec3 vL; varying vec2 vU; uniform sampler2D uNoise; uniform float uTime; vec3 pal(float t){ return .5+.5*cos(6.2832*(t+vec3(0.,.33,.67))); }
        void main(){ vec2 q=vU/vL.yz; float t=uTime*.25+vL.x*40., k=floor(mod(t*.2+vL.x*4.,4.)); float hu=floor(fract(vL.x*7.13+floor(t*.2)*.31)*6.); vec3 a=hu<1.?vec3(1.,.05,.28):hu<2.?vec3(.04,.35,1.):hu<3.?vec3(1.,.42,.04):hu<4.?vec3(.0,.85,.75):hu<5.?vec3(.55,.08,1.):vec3(1.,.85,.62), b=a.bgr*.55+vec3(.02), c; if(k<1.) c=mix(a,b,smoothstep(.3,.7,texture2D(uNoise,q*.35+vec2(t*.03,0.)).g))*1.1; else if(k<2.) c=mix(b*.25,a,smoothstep(.04,.0,abs(fract(q.x*3.-q.y*.8-t*.5)-.5)-.18)); else if(k<3.) c=mix(vec3(.02),a,smoothstep(.42,.40,length((q-vec2(.5+.3*sin(t),.5))*vec2(vL.y/vL.z,1.))))+b*.18; else c=mix(a,b,q.y)*(.5+.5*step(.5,fract(q.y*9.+t)));
          vec2 d=vU/.18, w=fwidth(d); float dots=mix(.45+.75*smoothstep(.5,.2,length(fract(d)-.5)),.8,smoothstep(.2,.6,max(w.x,w.y))); float ed=step(.0,min(min(vU.x,vL.y-vU.x),min(vU.y,vL.z-vU.y))-.12); gl_FragColor=vec4(c*dots*1.7*ed+.01,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }), { tiles: 500 }); }
  }
}
