// Riviera: a street circuit between real buildings, with the harbour, the tunnel and the hills behind.
import * as THREE from '../../lib/three.module.min.js';
import { World, SUN, HAZE, MIRROR, COMMON, Strip, aged, patch } from './world.js';
import { City, STYLE } from './city.js';
import { MeshBuilder, canvasTex, rand, merge, tint, at, loft, split, strut } from './geo.js';
import { Props } from './props.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, up = (p, y) => [p[0], p[1] + y, p[2]];
/** The gloom of the tunnel: 1 outside, about a tenth of the daylight in the middle. */
const ROOF = 5.6;

export class Riviera extends World {
  constructor(track, scene) {
    super(track, scene); track.paved = true; this.scrub = false; this.sign = 'RIVIERA'; const M = this.M = track.data.MARKS; this.tun = M.tunnel; this.solids = [];
    const N = track.N, ix = s => Math.round(s / track.h / 2), run = (a, b, d) => { const o = []; for (let i = ix(a); i <= ix(b); i += d) o.push((i + N / 2) % (N / 2)); return o; };
    const L = track.length, st = (n, side, a, b, depth, top, roof = 0) => { const i = run(a, b, 4), off = i.map(k => track.bar[side][k * 2] - track.w[side][k * 2] + 1.1); return { n, side, i, a: off, b: off.map(v => v + depth), roof, top }; };
    this.data = { ...track.data, STANDS: [st('K', 0, M.quay + 50, M.pool1 - 25, 8, 6.5), st('L', 1, M.pool2 + 45, M.dock - 45, 9, 7.5), st('T', 1, 30, 130, 6, 5), st('V', 1, L - 180, L - 60, 5, 4)] };
  }
  steps(renderer, profile) {
    return [['Sky and light', () => this.sky(renderer)], ['Closing the streets', () => { this.road(profile); this.kerbs(); }], ['Raising the rock', () => { this.ground(); this.hills(); this.sea(); }],
      ['Bolting the barriers', () => { this.barriers(); this.tunnel(); }], ['Filling the stands', () => { this.stands(); this.furniture(); this.crowds(); }], ['Mooring the yachts', () => { this.yachts(); this.trees(); }], ['Raising the towers', () => this.town()]];
  }
  road(profile) { super.road(profile); this.dimmer()(this.roadMesh.material); }
  inTunnel(s, m = 0) { return s > this.tun[0] - m && s < this.tun[1] + m; }
  /** Share of daylight at a place on the lap. */
  day(s) { const [a, b] = this.tun, d = Math.min(s - a, b - s); return d < -4 ? 1 : 1 - .93 * clamp((d + 4) / 26, 0, 1); }

  /** How much of the engine comes back off the walls. */
  echo(car) { return this.inTunnel(car.p.s) ? 1.5 : .45; }

  groundMat() {
    const T = this.track, tex = new THREE.Texture(T.splatImage), b = T.bounds; tex.flipY = false; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    // Splat: red = water, green over half = paving, under half = garden.
    const gm = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), { ...this.u, uSplat: { value: tex }, uGrass: { value: this.pic.grass }, uTurf: { value: this.pic.turf }, uAsph: { value: this.pic.asphalt }, uB: { value: new THREE.Vector4(b[0], b[3], b[2] - b[0], b[3] - b[1]) } }, '', '', 'uniform sampler2D uSplat,uGrass,uTurf,uAsph; uniform vec4 uB;', `{
        vec2 p=vW.xz; vec4 sp=texture2D(uSplat,vec2((p.x-uB.x)/uB.z,(uB.y+p.y)/uB.w)); if(sp.r>.502) discard;
        vec3 a1=texture2D(uAsph,p*.4).rgb, t1=texture2D(uTurf,p*.42).rgb, t2=texture2D(uGrass,p*.16).rgb; vec4 n1=texture2D(uNoise,p*.027), n2=texture2D(uNoise,p*.19), n3=texture2D(uNoise,p*1.35); float g1=a1.r*a1.r*4.; t1*=t1*4.; t2*=t2*4.;
        // Pavements: pale slabs with dark joints, stained; gardens watered and green.
        vec2 q=p*mat2(.93,.36,-.36,.93)/1.2, f=abs(fract(q)-.5), w=fwidth(q)*.7+.008; float joint=1.-(1.-smoothstep(.5-w.x-.012,.5-.004,f.x))*(1.-smoothstep(.5-w.y-.012,.5-.004,f.y)); joint*=1.-smoothstep(.12,.5,max(w.x,w.y));
        float slab=texture2D(uNoise,(floor(q)+.5)/97.).r; vec3 c=mix(vec3(.30,.275,.24),vec3(.20,.195,.19),n1.g)*(.82+.3*slab)*(.7+.5*n2.b)*mix(1.,g1,.35)*(1.-.5*joint);
        c=mix(c,vec3(.115,.113,.114)*mix(1.,g1,.6)*(.75+.5*n2.g),smoothstep(.5,.62,n1.b));
        vec3 gr=mix(vec3(.035,.075,.014),vec3(.085,.125,.03),n1.g)*mix(vec3(1.),t1,.7)*mix(vec3(1.),t2,.6)*(.8+.4*n2.b); c=mix(gr,c,smoothstep(.46,.52,sp.g));
        // Too steep to walk on: bare limestone, cracked and layered, or old masonry holding the street above.
        vec3 sn=normalize(cross(dFdx(vW),dFdy(vW))); float steep=1.-abs(sn.y); if(steep>.2){ vec2 w2=vec2(abs(sn.x)>abs(sn.z)?p.y:p.x,vW.y); vec4 r1=texture2D(uNoise,w2*vec2(.05,.09)), r2=texture2D(uNoise,w2*vec2(.33,.21)+r1.g*.2), r3=texture2D(uNoise,w2*1.1); float g3=texture2D(uAsph,w2*.35).r; float crack=smoothstep(.035,.0,abs(r2.g-.5))*.6; vec3 rk=mix(vec3(.30,.275,.235),vec3(.42,.39,.34),r1.b)*(.55+.7*r2.b)*(.75+.5*r3.r)*(.5+g3)*(1.-crack); rk=mix(rk,vec3(.05,.075,.025)*(.6+.9*r3.g),smoothstep(.56,.68,r2.g*.5+r1.r*.5)*.85); c=mix(c,rk,smoothstep(.2,.36,steep)); }
        diffuseColor.rgb=c*groundShade(p); }`); gm.userData.ground = 1; return gm;
  }
  hills() {
    const T = this.track, f = T.far, b = T.bounds, pos = [], ix = [], S = 2, nx = (f.nx - 1) * S + 1;
    const near = this.track.trees; for (let j = 0; j < nx; j++) for (let i = 0; i < nx; i++) { const x = f.x0 + i * f.s / S, y = f.y0 + j * f.s / S, inb = x > b[0] + 4 && x < b[2] - 4 && y > b[1] + 4 && y < b[3] - 4, h = this.farY(x, -y); pos.push(x, inb ? Math.min(h, 0) - 16 : h - (h < 2 ? 6 : 2.2), -y); }
    for (let j = 0; j < nx - 1; j++) for (let i = 0; i < nx - 1; i++) { const q = j * nx + i; ix.push(q, q + 1, q + nx, q + 1, q + nx + 1, q + nx); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
    // White limestone where it is steep, dark scrub elsewhere, and the pale speckle of villas climbing the lower slopes.
    this.add(g, patch(new THREE.MeshLambertMaterial(), this.u, 'varying vec3 vNn;', 'vNn=normal;', 'varying vec3 vNn;', `{ vec2 p=vW.xz; vec4 a=texture2D(uNoise,p*.0016), b=texture2D(uNoise,p*.0085), e=texture2D(uNoise,p*.045+vW.y*.02); float st=1.-normalize(vNn).y; vec3 scrub=mix(vec3(.040,.055,.022),vec3(.105,.105,.05),b.g)*(.6+.9*e.b), rock=vec3(.36,.335,.30)*(.55+.8*e.g)*(.7+.5*b.b);
      vec3 c=mix(scrub,rock,smoothstep(.14,.36,st+(b.g-.5)*.34+(e.g-.5)*.2)); float low=1.-smoothstep(120.,330.,vW.y+(a.g-.5)*160.); vec2 q=p/vec2(17.,15.); vec2 id=floor(q), u=fract(q); float r=texture2D(uNoise,(id+.5)/211.).r, box=step(.42,r)*smoothstep(.1,.16,u.x)*smoothstep(.92,.86,u.x)*smoothstep(.16,.22,u.y)*smoothstep(.86,.8,u.y);
      vec3 wall=mix(vec3(.62,.52,.40),vec3(.70,.66,.58),fract(r*17.)); wall=mix(wall,vec3(.42,.19,.11),step(.62,u.y)); c=mix(c,wall*(.7+.4*e.r),box*low*.85*(1.-smoothstep(.2,.4,st))); diffuseColor.rgb=c*cloudShade(p); }`), { mirror: false });
  }
  sea() {
    const T = this.track, g = new THREE.PlaneGeometry(13000, 13000, 1, 1).rotateX(-Math.PI / 2);
    const m = new THREE.ShaderMaterial({ fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...this.u, t: { value: this.pic.sky }, sun: { value: SUN } },
      vertexShader: 'varying vec3 vP;\n#include <fog_pars_vertex>\nvoid main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: `varying vec3 vP; uniform sampler2D t,uNoise; uniform float uTime,uWet; uniform vec3 sun;\n#include <common>\n#include <fog_pars_fragment>
        vec2 grad(vec2 p,float e){ float a=texture2D(uNoise,p).g+.5*texture2D(uNoise,p*2.7).b, x=texture2D(uNoise,p+vec2(e,0.)).g+.5*texture2D(uNoise,(p+vec2(e,0.))*2.7).b, y=texture2D(uNoise,p+vec2(0.,e)).g+.5*texture2D(uNoise,(p+vec2(0.,e))*2.7).b; return vec2(x-a,y-a); }
        void main(){ vec3 v=vP-cameraPosition; float d=length(v); v/=d; vec2 p=vP.xz; vec2 n2=grad(p*.021+uTime*vec2(.006,.003),.004)*1.5+grad(p*.052-uTime*vec2(.009,.012),.004)*1.1+grad(p*.0047+uTime*.0012,.003); n2*=mix(1.,.35,smoothstep(150.,1600.,d));
          vec3 n=normalize(vec3(-n2.x*1.5,1.,-n2.y*1.5)), r=reflect(v,n); r.y=abs(r.y)+.02; r=normalize(r); float el=asin(min(r.y,1.)); vec3 sky=pow(textureLod(t,vec2(atan(r.z,r.x)*.15915494+.5,clamp((el*57.29578+4.)/94.,.002,.998)),2.).rgb,vec3(2.2))*2.6;
          float F=.02+.98*pow(1.-max(dot(-v,n),0.),5.), port=1.-smoothstep(320.,900.,length(p-vec2(20.,190.))); vec3 body=mix(vec3(.008,.062,.115),vec3(.018,.10,.105),port)*(.8+.5*texture2D(uNoise,p*.0031).g); float gl=(pow(max(dot(r,sun),0.),420.)*26.+pow(max(dot(r,sun),0.),60.)*.7)*(1.-uWet);
          vec3 c=mix(body,sky*vec3(.86,.95,1.03),min(F,.72))+vec3(1.,.94,.82)*gl*smoothstep(0.,.05,F+.03); gl_FragColor=vec4(min(c,vec3(9.)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` });
    const s = this.add(g, m); s.position.y = .12; s.updateMatrix(); s.frustumCulled = false; s.renderOrder = -1;
    // Quay walls: weathered stone with a dark tide line.
    const q = new Strip(), cap = new MeshBuilder(); for (const [a, b, c, d] of T.data.COAST) { const p = [a / 2, -b / 2], r = [c / 2, -d / 2], y = e => { const i = e[0] > T.bounds[0] && e[0] < T.bounds[2] && -e[1] > T.bounds[1] && -e[1] < T.bounds[3]; return i ? clamp(T.gridY(e[0], e[1]) + .15, 1.2, 14) : 1.7; }, A = y(p), B = y(r), L = Math.hypot(r[0] - p[0], r[1] - p[1]) / 5; q.quad([p[0], -1, p[1]], [r[0], -1, r[1]], [r[0], B, r[1]], [p[0], A, p[1]], 0, L, 0); if (L > .1) { const n = [-(r[1] - p[1]) / L / 5, (r[0] - p[0]) / L / 5]; cap.quad([p[0] - n[0] * .3, A, p[1] - n[1] * .3], [r[0] - n[0] * .3, B, r[1] - n[1] * .3], [r[0] + n[0] * .3, B, r[1] + n[1] * .3], [p[0] + n[0] * .3, A, p[1] + n[1] * .3], undefined, 0xb9b2a4); } }
    const rr = rand(3), st = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#9b9384'; x.fillRect(0, 0, w, h); for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const l = 130 + rr() * 50 | 0; x.fillStyle = `rgb(${l},${l * .95 | 0},${l * .84 | 0})`; x.fillRect((i + (j % 2) * .5) * w / 6 + 2, j * h / 4 + 2, w / 6 - 3, h / 4 - 3); } const g = x.createLinearGradient(0, h, 0, h * .4); g.addColorStop(0, 'rgba(18,28,18,.95)'); g.addColorStop(1, 'rgba(30,36,24,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
    this.add(q.build(), aged(this.u, new THREE.MeshLambertMaterial({ map: st, side: THREE.DoubleSide })), { tiles: 500 }); this.add(cap.build(), aged(this.u, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), { tiles: 500 });
  }

  barriers() {
    const T = this.track, N = T.N, L = T.length, M = this.M, r = rand(9), armco = new Strip(), wall = new MeshBuilder(), fence = new Strip(), lean = new Strip(), posts = new MeshBuilder(), P4 = Math.max(1, Math.round(4 / T.h)), cap = new Strip(), back = new Strip(), kerbS = new Strip();
    const banner = s => s > L - 330 || s < 190 || (s > M.chic + 40 && s < M.quay - 40) || (s > M.pool1 - 30 && s < M.pool2 + 60);
    for (const side of [0, 1]) { const sg = side ? -1 : 1, bar = T.bar[side];
      for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = bar[i], b = bar[j], s0 = i * T.h, s1 = s0 + T.h, tun = this.inTunnel(s0), S = (q, l, y) => this.Q(q, sg * l, y);
        armco.quad(S(i, a, -.25), S(i + 1, b, -.25), S(i + 1, b, 1.12), S(i, a, 1.12), s0 / 4, s1 / 4, side); cap.quad(S(i, a, 1.12), S(i + 1, b, 1.12), S(i + 1, b + .22, 1.12), S(i, a + .22, 1.12), 0, 1, side); back.quad(S(i, a + .22, -.3), S(i + 1, b + .22, -.3), S(i + 1, b + .22, 1.12), S(i, a + .22, 1.12), 0, 1, side);
        if (tun) continue;
        fence.quad(S(i, a + .12, 1.05), S(i + 1, b + .12, 1.05), S(i + 1, b + .12, 3.7), S(i, a + .12, 3.7), i / P4, (i + 1) / P4, side); lean.quad(S(i, a + .12, 3.7), S(i + 1, b + .12, 3.7), S(i + 1, b - .43, 4.35), S(i, a - .43, 4.35), i / P4, (i + 1) / P4, side); if (i % P4 === 0) this.post(posts, i, side, a + .12);
        if (Math.abs(a - b) < .9 && (banner(s0) || Math.floor(s0 / 130 + side * 1.7) % 3)) { const [e, n] = this.board(s0), k = side ? 1 : -1; wall.quad(S(i, a - .03, .06), S(i + 1, b - .03, .06), S(i + 1, b - .03, 1.10), S(i, a - .03, 1.10), [s0 / 8.6 * k, 1 - (e + .985) / n, s1 / 8.6 * k, 1 - (e + .015) / n]); } } }
    const dirt = (x, w, h, n, a) => { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(40,34,26,${r() * a})`; x.fillRect(r() * w, r() * h, 1 + r() * 16, 1 + r() * 5); } };
    // Three stacked rails, bolted, scuffed with tyre rubber along the bottom.
    const A = canvasTex(512, 256, (x, w, h) => { x.fillStyle = '#4c5054'; x.fillRect(0, 0, w, h); for (let k = 0; k < 3; k++) { const y = 6 + k * 82, q = x.createLinearGradient(0, y, 0, y + 78); [['#f1f3f3', 0], ['#a9afb2', .16], ['#6f767a', .3], ['#dfe3e4', .42], ['#c9cecf', .56], ['#777e82', .7], ['#cfd4d5', .84], ['#4d5255', 1]].forEach(([c, t]) => q.addColorStop(t, c)); x.fillStyle = q; x.fillRect(0, y, w, 78); x.fillStyle = 'rgba(30,32,34,.55)'; x.fillRect(250, y, 3, 78); for (const [a, b] of [[238, 20], [238, 58], [266, 20], [266, 58]]) { x.fillStyle = '#3b3f42'; x.beginPath(); x.arc(a, y + b, 4, 0, 7); x.fill(); x.fillStyle = '#d5d9da'; x.beginPath(); x.arc(a - 1, y + b - 1, 2, 0, 7); x.fill(); } }
      for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(12,12,13,${.1 + r() * .4})`; x.fillRect(r() * w, h * (.45 + r() * .5), 10 + r() * 120, 1 + r() * 4); } for (let i = 0; i < 40; i++) { const X = r() * w, Y = 6 + (r() * 3 | 0) * 82 + 70, q = x.createLinearGradient(0, Y, 0, Y + 26); q.addColorStop(0, 'rgba(120,70,30,.35)'); q.addColorStop(1, 'rgba(120,70,30,0)'); x.fillStyle = q; x.fillRect(X, Y, 2 + r() * 5, 26); } dirt(x, w, h, 150, .2); });
    const ads = [['TRAMUNTANA', '#4a2a9c', '#fff'], ['LLAMP ENERGIA', '#ffd23a', '#20180a'], ['Gregal Pneumàtics', '#f2efe7', '#c3281f'], ['PENYAL CAFÈ', '#7a2e1c', '#ffe9cf'], ['NÚVOL DADES', '#0f4fa8', '#fff'], ['Aigua Montsec', '#e8f5f2', '#0b6b62']];
    const W = this.adTex = canvasTex(2048, 64, (x, w, h) => { const n = ads.length, k = w / n; ads.forEach(([t, b, f], i) => { x.fillStyle = b; x.fillRect(i * k, 0, k, h); x.fillStyle = f; x.font = '700 38px "Saira Condensed", "Arial Narrow", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, (i + .5) * k, h * .5, k * .86); }); dirt(x, w, h, 200, .14); });
    const dim = this.dimmer(), std = (map, rough, metal = 0) => dim(aged(this.u, new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: metal, side: THREE.DoubleSide }), .75)), o = { receive: true, cast: true, tiles: 260 };
    this.add(armco.build(), std(A, .38, .6), o); this.add(wall.build(), std(this.boardTex(), .55), o); const plain = dim(aged(this.u, new THREE.MeshLambertMaterial({ color: 0x777b7d, side: THREE.DoubleSide }))); this.add(cap.build(), plain, { tiles: 500 }); this.add(back.build(), plain, { tiles: 500, mirror: false });
    for (const [g, h] of [[fence, 2.65], [lean, .85]]) for (const f of this.add(g.build(), this.netMat(P4 * T.h, h), { mirror: false, tiles: 260 })) f.renderOrder = 4; this.add(posts.build(), aged(this.u, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), .5), { cast: true, mirror: false, tiles: 260 });
  }
  /** Things standing in the tunnel lose the sky's light with it. Sea level tells the tunnel from the streets above it. */
  dimmer() {
    const T = this.track, [a, b] = this.tun, pts = []; for (let k = 0; k < 24; k++) { const q = T.pos(a + (b - a) * k / 23, 0); pts.push(new THREE.Vector4(q.x, q.z, q.y, Math.min(k, 23 - k) / 1.4)); }
    const u = { uTn: { value: pts } }; return mat => { const was = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { was?.call(mat, s, r); Object.assign(s.uniforms, u); if (!s.vertexShader.includes('varying vec3 vW')) { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;'); }
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec4 uTn[24]; float dimT(){ float d=1e9; vec4 q=vec4(0.); for(int i=0;i<24;i++){ vec2 e=vW.xz-uTn[i].xy; float l=dot(e,e); if(l<d){ d=l; q=uTn[i]; } } return d<220.&&vW.y<q.z+6.?clamp(q.w,0.,1.):0.; }\nvoid main() {').replace('#include <opaque_fragment>', 'float dT=dimT(); outgoingLight*=1.-.90*dT; outgoingLight+=diffuseColor.rgb*dT*vec3(.62,.60,.53);\n#include <opaque_fragment>'); }; return mat; };
  }

  tunnel() {
    const T = this.track, [s0, s1] = this.tun, i0 = Math.round(s0 / T.h), i1 = Math.round(s1 / T.h), m = new MeshBuilder(), glow = new MeshBuilder(), out = new MeshBuilder(), r = rand(12), col = (i, c) => c, openAt = i => { const s = i * T.h; return s > s1 - 175 && s < s1 - 12; };
    const wl = i => T.bar[1][i] + .55, wr = i => T.bar[0][i] + .55, P = (i, l, y) => this.P(i, l, y);
    for (let i = i0; i < i1; i++) { const a = i, b = i + 1, u = i * T.h;
      m.quad(P(a, wr(a), -.3), P(b, wr(b), -.3), P(b, wr(b), 1.9), P(a, wr(a), 1.9), undefined, 0x6a6a64); m.quad(P(a, wr(a), 1.9), P(b, wr(b), 1.9), P(b, wr(b), ROOF), P(a, wr(a), ROOF), undefined, 0xb8b3a4);
      // The sea side opens into an arcade towards the exit.
      if (!openAt(i)) { m.quad(P(a, -wl(a), -.3), P(b, -wl(b), -.3), P(b, -wl(b), 1.9), P(a, -wl(a), 1.9), undefined, 0x6a6a64); m.quad(P(a, -wl(a), 1.9), P(b, -wl(b), 1.9), P(b, -wl(b), ROOF), P(a, -wl(a), ROOF), undefined, 0xb8b3a4); }
      else { m.quad(P(a, -wl(a), -.3), P(b, -wl(b), -.3), P(b, -wl(b), 1.2), P(a, -wl(a), 1.2), undefined, 0x8a8880); m.quad(P(a, -wl(a), 4.5), P(b, -wl(b), 4.5), P(b, -wl(b), ROOF), P(a, -wl(a), ROOF), undefined, 0x9c988c); if (i % 4 === 0) m.box([P(a, -wl(a) - .3)[0], P(a, -wl(a) - .3)[2]], [T.tx[a], T.tz[a]], .8, .9, T.y[a] - .3, T.y[a] + ROOF, 0xa39f93); }
      m.quad(P(a, -wl(a) - .6, ROOF), P(b, -wl(b) - .6, ROOF), P(b, wr(b) + .3, ROOF), P(a, wr(a) + .3, ROOF), undefined, i % 6 ? 0x8d897d : 0x6d695f);
      out.quad(P(a, -wl(a) - .8, ROOF + 1), P(b, -wl(b) - .8, ROOF + 1), P(b, wr(b) + 1, ROOF + 1), P(a, wr(a) + 1, ROOF + 1), undefined, 0xb0aca0); out.quad(P(a, -wl(a) - .8, ROOF - .1), P(b, -wl(b) - .8, ROOF - .1), P(b, -wl(b) - .8, ROOF + 1.6), P(a, -wl(a) - .8, ROOF + 1.6), undefined, 0xd8d2c2);
      // Two unbroken lines of light with a gap every few metres.
      if (i % 5) for (const l of [-2.7, 2.7]) glow.quad(P(a, l - .16, ROOF - .12), P(b, l - .16, ROOF - .12), P(b, l + .16, ROOF - .12), P(a, l + .16, ROOF - .12), undefined, 0xffffff);
      if (i % 9 === 0) for (const e of [-wl(a) + .1, wr(a) - .1]) if (e > 0 || !openAt(i)) glow.quad(P(a, e, 2.9), P(b, e, 2.9), P(b, e, 3.05), P(a, e, 3.05), undefined, 0x7fdc9a); }
    // Portals.
    for (const [i, f] of [[i0, -1], [i1, 1]]) { const d = [T.tx[i], T.tz[i]], q = (l, y) => { const p = this.P(i, l, y); return p; }, W = 0xcfc7b4; out.quad(q(-wl(i) - 9, ROOF - .1), q(wr(i) + 9, ROOF - .1), q(wr(i) + 9, ROOF + 4.6), q(-wl(i) - 9, ROOF + 4.6), undefined, W); for (const [a, b] of [[-wl(i) - 9, -wl(i)], [wr(i), wr(i) + 9]]) out.quad(q(a, -2), q(b, -2), q(b, ROOF), q(a, ROOF), undefined, W);
      const c = q((wr(i) - wl(i)) / 2, 0); out.box([c[0] + d[0] * f * .3, c[2] + d[1] * f * .3], [-d[1], d[0]], wl(i) + wr(i) + 2, .7, c[1] + ROOF - .15, c[1] + ROOF + .55, 0x9a9486); }
    const inner = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); patch(inner, { ...this.u, uSpan: { value: new THREE.Vector4(...[i0, i1].flatMap(i => { const p = this.P(i, 0); return [p[0], p[2]]; })) } }, '', '', 'uniform vec4 uSpan;', `{ vec4 a=texture2D(uNoise,vec2((vW.x+vW.z)*.05,vW.y*.04)), b=texture2D(uNoise,vec2((vW.x+vW.z)*.5,vW.y*.5)); float e=min(length(vW.xz-uSpan.xy),length(vW.xz-uSpan.zw)), day=exp(-e*.085); diffuseColor.rgb*=(.55+.6*a.g)*(.85+.3*b.r)*(vec3(.40,.375,.32)+vec3(.95,1.,1.08)*day*1.2); }`);
    this.add(m.build(), inner, { tiles: 220 }); this.add(glow.build(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color(5.2, 4.7, 3.7) }), { tiles: 220 });
    this.solids.push(...this.add(out.build(), aged(this.u, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), { cast: true, tiles: 220 }));
  }

  stands() { const keep = this.solids; super.stands(); this.solids = [...keep, ...this.solids]; }
  furniture() {
    const T = this.track, m = new MeshBuilder(), ad = new MeshBuilder(), r = rand(33), M = this.M; this.gantry(m); this.boards(m, .35);
    const lamp = canvasTex(8, 8, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 8, 8); });
    // Street lamps; marshals, light panels and photographers behind the rail.
    for (let j = 14; j < T.N; j += 19) { const s = j * T.h; if (this.inTunnel(s, 14)) continue; const side = (j / 19 | 0) % 2, sg = side ? -1 : 1, q = this.Q(j, sg * (T.bar[side][j] + 1.1)), n = [-T.tz[j] * -sg, T.tx[j] * -sg]; m.box([q[0], q[2]], [1, 0], .14, .14, q[1] - .5, q[1] + 8.6, 0x4c5054); m.box([q[0] + n[0] * .9, q[2] + n[1] * .9], n, 2, .12, q[1] + 8.5, q[1] + 8.62, 0x4c5054); m.box([q[0] + n[0] * 1.8, q[2] + n[1] * 1.8], n, .8, .3, q[1] + 8.4, q[1] + 8.52, 0xe9e7df); }
    const W = this.props = new Props(this); for (let j = 40, n = 0; j < T.N; j += 86, n++) { const s = j * T.h; if (this.inTunnel(s, 20)) continue; const side = r() < .5 ? 0 : 1, sg = side ? -1 : 1, d = [T.tx[j], T.tz[j]], P = (e, o) => { const q = this.Q(j, sg * (T.bar[side][j] + o)); return [q[0] + d[0] * e, q[1], q[2] + d[1] * e]; }; for (const [kind, e, o, face] of [['flag', .5, .95, .7], ['idle', -.6, 1.05, .2], ['panel', -5, .55, 1.15], ...(n % 3 ? [] : [['lens', 3, .9, .5]])]) { const q = P(e, o); if (this.gap(q[0], q[2], 1) < .4) continue; W.put(kind, ...q, ...d, side, { face, far: kind === 'panel' ? 220 : 150 }); } }
    // Footbridges carrying sponsors, their shadows falling across the street.
    for (const [s, k] of [[150, 0], [M.climb - 130, 1], [M.chic + 130, 3], [M.pool1 + 60, 4]]) { const i = Math.round(s / T.h) % T.N, d = [T.tx[i], T.tz[i]], n = [-d[1], d[0]], A = this.Q(i, -(T.bar[1][i] + 1)), B = this.Q(i, T.bar[0][i] + 1), y = T.y[i] + 5.8, len = Math.hypot(A[0] - B[0], A[2] - B[2]), c = [(A[0] + B[0]) / 2, (A[2] + B[2]) / 2]; for (const q of [A, B]) for (const e of [-1, 1]) m.box([q[0] + d[0] * e, q[2] + d[1] * e], d, .25, .4, q[1] - 1, y, 0xc9ccce); m.box(c, n, len + 1.4, 2.4, y, y + .3, 0x8f9396); for (const f of [-1, 1]) { const Z = (l, h) => [c[0] + n[0] * l + d[0] * 1.22 * f, y + h, c[1] + n[1] * l + d[1] * 1.22 * f], a = -len / 2 * f; ad.quad(Z(-a, .05), Z(a, .05), Z(a, 1.7), Z(-a, 1.7), [k / 6, 0, (k + 1) / 6, 1]); } }
    this.solids.push(...this.add(m.build(), aged(this.u, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), { cast: true, receive: true, tiles: 300 })); this.add(ad.build(), new THREE.MeshLambertMaterial({ map: this.adTex, side: THREE.DoubleSide }), { cast: true, receive: true });
  }
  /** People standing two deep behind the fences wherever there is a pavement. */
  crowds() {
    const T = this.track, r = rand(64), taken = [0, 1].map(side => new Set(this.data.STANDS.filter(s => s.side === side).flatMap(s => s.i.flatMap(i => [0, 1, 2, 3, 4, 5, 6, 7].map(k => i * 2 + k))))), on = [0, 0];
    this.audience((side, j) => { if (j % 12 === 0) on[side] = r() < .55 ? 1 + (r() * 1.7 | 0) : 0; return !on[side] || taken[side].has(j) || this.inTunnel(j * T.h, 25) ? 0 : on[side]; }, 1.5, .22);
  }

  yachts() {
    const T = this.track, r = rand(8), bow = (L, W, H) => { const p = [], S = []; for (let k = 0; k <= 10; k++) { const t = k / 10; S.push({ z: -L * .5 + L * t, y: H * (.5 + .16 * (1 - t) ** 2), w: W * Math.min(1, Math.pow(t * 1.9 + .02, .55)), h: H * (1 + .3 * (1 - t) ** 2), e: 2.6 + t * 2 }); } return loft(S, 16); };
    const make = (L, decks) => { const W = L * .2, H = L * .085, o = [tint(bow(L, W, H), 0xf4f4f1), tint(bow(L * .985, W * 1.01, H * .16).translate(0, H * .52, 0), 0x1a2230)]; let y = H * 1.02, l = L * .62, z = L * .1; for (let d = 0; d < decks; d++) { const h = L * .052 + .5, w = W * (.84 - d * .13); o.push(tint(loft([{ z: z - l / 2, y: y + h * .35, w: w * .5, h: h * .7, e: 5 }, { z: z - l * .32, y: y + h / 2, w, h, e: 7 }, { z: z + l * .44, y: y + h / 2, w, h, e: 7 }], 16), 0xf7f7f4), tint(loft([{ z: z - l * .46, y: y + h * .56, w: w * .62, h: h * .36, e: 5 }, { z: z - l * .31, y: y + h * .56, w: w * 1.012, h: h * .38, e: 7 }, { z: z + l * .36, y: y + h * .56, w: w * 1.012, h: h * .38, e: 7 }], 16), 0x0d141c)); y += h; z += l * .06; l *= .74; } o.push(tint(new THREE.BoxGeometry(W * .5, .16, L * .02), 0xeeeeee, at(0, y + 1.1, z)), strut([0, y, z], [0, y + 3 + L * .05, z + .6], .09));
      // A rail round the bow and along both sides, on posts, following the hull; and the shade cloth over the stern deck.
      if (L > 20) { const edge = (t, up) => [W * .5 * Math.min(1, Math.pow(t * 1.9 + .02, .55)) * .93, H * (1.0 + .16 * (1 - t) ** 2 + .15 * (1 - t) ** 2) + up, -L * .5 + L * t]; for (const g of [1, -1]) for (let k = 0; k < 7; k++) { const p = edge(.02 + k * .09, .95), q = edge(.11 + k * .09, .95), b0 = edge(.02 + k * .09, 0); p[0] *= g; q[0] *= g; b0[0] *= g; o.push(tint(strut(p, q, .035), 0xc9cdd2), tint(strut(b0, p, .03), 0xc9cdd2)); } o.push(tint(new THREE.BoxGeometry(W * .72, .07, L * .13), 0xe9e2d2, at(0, H * 1.02 + 2.3, L * .40))); for (const g of [1, -1]) o.push(tint(strut([g * W * .33, H * 1.0, L * .455], [g * W * .33, H * 1.02 + 2.3, L * .455], .05), 0xc9cdd2)); }
      return merge(o.map(g => g.attributes.color ? g : tint(g, 0xdadada))); };
    const kinds = [make(16, 1), make(28, 2), make(46, 3)], len = [16, 28, 46], spots = [[], [], []], used = [], b = T.bounds, port = this.port || { x: 20, z: 230, r: 330 }, wet = this.port ? v => v < 40 : v => v > 128, water = (x, z) => { const u = (x - b[0]) / (b[2] - b[0]) * T.sw | 0, v = (b[3] + z) / (b[3] - b[1]) * T.sh | 0; return u >= 0 && v >= 0 && u < T.sw && v < T.sh && wet(T.splat[(v * T.sw + u) * 4]); };
    for (const [a, c, d, e] of T.data.COAST) { const p = [a / 2, -c / 2], q = [d / 2, -e / 2], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 7) continue; const t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L]; if (Math.hypot((p[0] + q[0]) / 2 - port.x, (p[1] + q[1]) / 2 - port.z) > port.r) continue;
      for (let s = 3; s < L - 2;) { const k = L > 60 && r() < .45 ? 2 : r() < .55 ? 1 : 0, W = len[k] * .2 + 1.2, X = p[0] + t[0] * (s + W / 2), Z = p[1] + t[1] * (s + W / 2); s += W; if (r() < .1) continue; for (const f of [1, -1]) { const n = [-t[1] * f, t[0] * f], c0 = [X + n[0] * (len[k] / 2 + 1.5), Z + n[1] * (len[k] / 2 + 1.5)]; if (![.05, .3, .6, 1, 1.15].every(g => water(X + n[0] * (2 + len[k] * g), Z + n[1] * (2 + len[k] * g)))) continue; if (used.some(u => Math.hypot(u[0] - c0[0], u[1] - c0[1]) < (u[2] + len[k]) * .13 + 1.4 || Math.hypot(u[0] - c0[0], u[1] - c0[1]) < (u[2] + len[k]) * .42 && Math.abs((u[0] - c0[0]) * n[0] + (u[1] - c0[1]) * n[1]) > 4)) continue; used.push([...c0, len[k]]); spots[k].push([c0[0], c0[1], Math.atan2(-n[0], -n[1])]); break; } } }
    // Close to, a boat is glass between posts, planked decks, a dark line of water along the hull, and shade under every overhang.
    const coat = L => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .22, metalness: 0, envMapIntensity: .9 }), H = (L * .085).toFixed(2), night = this.look.night ? '1.' : '0.'; m.onBeforeCompile = q => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 bP, bN; varying float bI;').replace('#include <begin_vertex>', '#include <begin_vertex>\nbP=position; bN=normal; bI=0.;\n#ifdef USE_INSTANCING\nbI=fract(instanceMatrix[3].x*.137+instanceMatrix[3].z*.071);\n#endif');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 bP, bN; varying float bI; float bRough;').replace('#include <color_fragment>', `#include <color_fragment>
        { float g=dot(vColor.rgb,vec3(.333)), px=max(fwidth(bP.z),fwidth(bP.y)), up=smoothstep(.75,.92,bN.y), near=1.-smoothstep(.10,.45,px); bRough=.22; vec3 c=diffuseColor.rgb; float pane=abs(fract(bP.z*.42+.5)-.5);
          if(g<.06&&bP.y>${H}*.95){ float post=smoothstep(.055,.035,pane); float id=fract(sin(floor(bP.z*.42)*12.9+floor(bP.y)*7.7+bI*91.)*4375.); c=mix(vec3(.012,.019,.027)*(1.+id),vec3(.55),post*near); c+=${night}*step(.45,id)*(1.-post)*vec3(.9,.62,.32); bRough=mix(.06,.4,post*near); }
          else if(up>.0&&bP.y<${H}*1.45&&bP.y>${H}*.8){ float plank=smoothstep(.40,.5,abs(fract(bP.x*7.)-.5)); vec3 t=vec3(.36,.245,.145)*(1.-.35*plank*near)*(.9+.2*bI); c=mix(c,t,up); bRough=mix(.22,.7,up); }
          else if(g>.4){ c*=mix(1.,.62,smoothstep(.1,-.6,bN.y)); c*=1.-.35*smoothstep(${H}*.32,${H}*.10,bP.y); float seam=smoothstep(.985,1.,abs(fract(bP.z*.14)-.5)*2.); c*=1.-.12*seam*near; c*=vec3(1.,.985,.955); }
          diffuseColor.rgb=c; }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=bRough;'); }; m.customProgramCacheKey = () => 'boat' + H + night; return m; }, M4 = new THREE.Matrix4(), c = new THREE.Color(); spots.forEach((s, k) => { if (!s.length) return; const o = new THREE.InstancedMesh(kinds[k], coat(len[k]), s.length); s.forEach(([x, z, a], i) => { M4.makeRotationY(a).setPosition(x, (this.level ?? 0) - .35, z); o.setMatrixAt(i, M4); o.setColorAt(i, c.setHex(r() < .82 ? 0xffffff : r() < .5 ? 0x8fa3bb : 0x3a4660)); }); o.receiveShadow = true; o.computeBoundingSphere(); this.scene.add(o); }); this.boats = used.length;
  }
  trees() {
    const T = this.track, all = [...T.trees], rest = [], palms = []; for (let i = 0; i < all.length; i += 3) Math.floor(all[i + 2] / 100) === 3 ? palms.push(all[i], all[i + 1], all[i + 2]) : rest.push(all[i], all[i + 1], all[i + 2]);
    T.trees = rest; super.trees(); T.trees = all;
    // Palms: a ringed trunk and arching fronds, each a strip cut into leaflets.
    const r = rand(23), S = 256, tex = canvasTex(S, 64, (x, w, h) => { x.clearRect(0, 0, w, h); x.lineCap = 'round'; for (let i = 0; i < 64; i++) { const X = i / 64 * w, t = i / 64, L = h * .48 * Math.sin(Math.min(1, t * 3 + .12) * 1.57) * (1 - t * t * .55); for (const e of [-1, 1]) { const g = 70 + r() * 70 | 0; x.strokeStyle = `rgb(${g * .82 | 0},${g},${g * .38 | 0})`; x.lineWidth = 2.6; x.beginPath(); x.moveTo(X, h / 2); x.lineTo(Math.min(w - 2, X + 16), h / 2 + e * L); x.stroke(); } } x.strokeStyle = '#8f8f52'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w - 6, h / 2); x.stroke(); }, { clamp: true });
    const leaf = [], P = [], U = [], N = [], n = 22; for (let k = 0; k < n; k++) { const a = k * 2.4 + r(), lift = 1.15 - k / n * 1.75, L = 2.5 + r() * .7, seg = 3, W = .52, ca = Math.cos(a), sa = Math.sin(a); let x = 0, y = 0, e = lift; const pt = []; for (let i = 0; i <= seg; i++) { pt.push([x, y]); x += Math.cos(e) * L / seg; y += Math.sin(e) * L / seg; e -= .6; } for (let i = 0; i < seg; i++) for (const s of [-1, 1]) { const q = (j, w) => [ca * pt[j][0] - sa * w * W, pt[j][1] - Math.abs(w) * .16, sa * pt[j][0] + ca * w * W], v = [[i, 0], [i + 1, 0], [i + 1, s], [i, 0], [i + 1, s], [i, s]]; for (const [j, w] of v) { P.push(...q(j, w)); U.push(j / seg, .5 + w * .5); const nn = new THREE.Vector3(ca * pt[j][0], 1.4 + pt[j][1], sa * pt[j][0]).normalize(); N.push(nn.x, nn.y, nn.z); } } }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); fg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    const trunk = new THREE.CylinderGeometry(.17, .26, 1, 6, 8), tp = trunk.attributes.position; for (let i = 0; i < tp.count; i++) { const k = Math.round((tp.getY(i) + .5) * 8), f = k % 2 ? 1.1 : .93; tp.setX(i, tp.getX(i) * f); tp.setZ(i, tp.getZ(i) * f); } trunk.translate(0, .5, 0); trunk.computeVertexNormals();
    const fm = new THREE.MeshLambertMaterial({ map: tex, alphaTest: .42, alphaToCoverage: true, side: THREE.DoubleSide, color: 0xffffff }), tm = aged(this.u, new THREE.MeshLambertMaterial({ color: 0x8a7458 })), fd = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .42, side: THREE.DoubleSide }), cells = new Map(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    fm.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'); };
    for (let i = 0; i < palms.length; i += 3) { const x = palms[i] / 2, z = -palms[i + 1] / 2, k = Math.floor(x / 260) + ',' + Math.floor(z / 260); (cells.get(k) || cells.set(k, []).get(k)).push([x, z, palms[i + 2] % 100 / 100]); }
    for (const a of cells.values()) { const A = new THREE.InstancedMesh(trunk, tm, a.length), B = new THREE.InstancedMesh(fg, fm, a.length); a.forEach(([x, z, v], i) => { const h = 5.5 + v * 5.5, y = T.gridY(x, z) - .2, w = 1 + r() * .5; M.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(Y, r() * 6.28), new THREE.Vector3(w, h, w)); A.setMatrixAt(i, M); const f = .95 + r() * .5; M.compose(new THREE.Vector3(x, y + h - .05, z), q.setFromAxisAngle(Y, r() * 6.28), new THREE.Vector3(f, f, f)); B.setMatrixAt(i, M); B.setColorAt(i, c.setScalar(.75 + r() * .5)); }); B.customDepthMaterial = fd; for (const o of [A, B]) { o.castShadow = true; o.computeBoundingSphere(); o.layers.enable(MIRROR); this.scene.add(o); } }
  }

  /** Real footprints and heights, dressed as Riviera façades: windows with reveals, shutters, balconies, awnings and stains. */
  town() {
    const T = this.track, r = rand(4), b = T.bounds, o = T.proj(), C = this.kit = new City(this);
    const old = [0xe9d3a6, 0xe6c08a, 0xe8b99a, 0xf0e2c4, 0xdfa883, 0xefd9c0, 0xe3cf9f, 0xf2ead6, 0xd99f7c], mod = [0xe9e6de, 0xdcd8ce, 0xefece4, 0xcfcac0, 0xe4dccb, 0xc9b9a0], tile = [0xa8583a, 0xb56a48, 0x9c5236], flat = [0xa9a498, 0x9c9a94, 0xb8b0a0];
    for (const B of T.data.BUILDINGS) { const H = B[0] / 10, over = B[1], p = []; for (let i = 2; i < B.length; i += 2) p.push([B[i] / 10, -B[i + 1] / 10]); const n = p.length, cx = p.reduce((a, q) => a + q[0], 0) / n, cz = p.reduce((a, q) => a + q[1], 0) / n, inb = (x, z) => x > b[0] && x < b[2] && -z > b[1] && -z < b[3], ys = p.map(([x, z]) => inb(x, z) ? T.gridY(x, z) : this.farY(x, z)); let y0 = Math.min(...ys), top = Math.max(...ys) * .5 + y0 * .5 + H;
      if (over) { T.project(cx, cz, -1, o); y0 = o.y + ROOF + 1; top = Math.max(top, y0 + 5); }
      const tower = H > 36, seed = Math.round(r() * 511) / 512, kind = over || tower || r() >= .68, near = Math.min(...p.map(q => this.gap(q[0], q[1]))); let area = 0; p.forEach((q, i) => { const s = p[(i + 1) % n]; area += q[0] * s[1] - s[0] * q[1]; }); area = Math.abs(area) / 2;
      // Belle epoque stone in the big old blocks, shutters and render in the small ones, long balconies on everything newer.
      const st = tower ? seed < .82 ? STYLE.modern : STYLE.glass : kind ? STYLE.modern : area > 320 && H > 11 ? seed < .55 ? STYLE.classic : seed < .72 ? STYLE.grand : STYLE.plain : STYLE.plain, pal = kind ? mod : old, tint = st === STYLE.glass ? 0xd2dae0 : C.c.setHex(pal[r() * pal.length | 0]).multiplyScalar(.86 + r() * .14).getHex(), roofed = !kind && H < 26, hip = roofed && n < 9;
      C.block(p, y0, top, st, tint, { near: near < 26 ? 2 : 0, seed, deep: over ? 0 : 4, floor: st === STYLE.plain ? 3.2 : st === STYLE.modern ? 3.3 : undefined, roof: hip ? null : (roofed ? tile : flat)[r() * 3 | 0], parapet: roofed ? 0 : 1 });
      if (hip) C.hip(p, top, Math.min(3.2, Math.sqrt(area) * .16), tile[r() * 3 | 0], .4); else if (H > 14 && r() < .7) C.roof.box([cx, cz], [1, 0], 3 + r() * 4, 3 + r() * 3, top - 1, top + 2.6, 0xd8d3c6); }
    this.solids.push(...C.finish(this.look.rain ? .16 : 0, 0));
  }
}
