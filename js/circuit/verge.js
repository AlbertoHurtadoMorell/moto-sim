// The edge of the road: kerbs cast in teeth, and grass that stands up blade by blade.
import * as THREE from '../../lib/three.module.min.js';
import { patch } from './world.js';
import { rand } from './geo.js';

const D = [0, 1, 2.6, 4.6, 7, 9.5, 12.5], SINK = [-.012, -.02, 0, 0, 0, 0, -.22];

/** Kerbs as they are poured: a low ramp, then teeth that climb with the traffic and drop, one or two to every painted block. */
export function kerbShape(w) {
  const T = w.track, N = T.N, L = T.skin, pos = [], uv = [], ak = [], ix = [], P = [[0, .003, 0], [.09, .014, .35], [.42, .040, 1], [1.12, .054, 1], [1.42, .046, .8], [1.62, -.12, 0]], n = P.length;
  const cyc = L.block * L.kerb.length, turns = Math.max(1, Math.round(T.length / cyc)), per = L.kerb.length * Math.max(1, Math.round(L.block / .85)), tl = T.length / (turns * per), TOOTH = .024;
  for (const side of [0, 1]) { const K = T.kerb[side], sg = side ? -1 : 1, near = new Float32Array(N + 1);
    for (let i = 0; i < N; i++) if (K[i]) { let d = 0; while (d < 9 && K[(i + d + 1) % N] && K[(i + N - d - 1) % N]) d++; near[i] = Math.min(1, (d + .4) * T.h / 5); } near[N] = near[0];
    const wide = i => Math.min(1, (T.bar[side][i] - T.w[side][i] - .06) / 1.62);
    for (let i = 0; i < N; i++) { if (!K[i]) continue; const a = i * T.h, b = a + T.h, q = (i + 1) % N, e0 = near[i], e1 = K[q] ? near[q] : 0, w0 = wide(i), w1 = wide(q), A = [], B = []; P.forEach(([d, y], k) => { for (const [o, j, e, wd] of [[A, i, e0, w0], [B, i + 1, e1, w1]]) o.push(w.P(j, sg * (T.w[side][j % N] + d * wd * (.35 + .65 * e)), y * (y > 0 ? .12 + .88 * e : 1))); });
      // A row at every tooth and at every sample of the road; each stretch has its own corners, so its faces stay flat and its edges sharp.
      let s = a; while (s < b - .02) { const tooth = Math.floor(s / tl + 1e-4), to = Math.min(b, (tooth + 1) * tl), base = pos.length / 3, last = to > b - .001 && (tooth + 1) * tl > b + .001;
        for (const at of [s, to]) { const f = (at - a) / T.h, ph = Math.min(1, Math.max(0, at / tl - tooth)), e = e0 + (e1 - e0) * f; for (let k = 0; k < n; k++) { const u = A[k], v = B[k]; pos.push(u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f + TOOTH * P[k][2] * ph * e, u[2] + (v[2] - u[2]) * f); uv.push(P[k][0] / 1.62, at / T.length * turns); ak.push(ph, P[k][2] * e, P[k][0]); } }
        for (let k = 0; k < n - 1; k++) { const g = base + k, r = g + n; side ? ix.push(g, r, g + 1, g + 1, r, r + 1) : ix.push(g, g + 1, r, g + 1, r + 1, r); }
        if (!last) { const top = base + n, low = pos.length / 3; for (const h of [1, 0]) for (let k = 0; k < n; k++) { const o = (top + k) * 3; pos.push(pos[o], pos[o + 1] - (1 - h) * TOOTH * P[k][2] * (e0 + (e1 - e0) * (to - a) / T.h), pos[o + 2]); uv.push(P[k][0] / 1.62, to / T.length * turns - .002); ak.push(h * .06, P[k][2], P[k][0]); } for (let k = 1; k < n - 1; k++) { const g = low + k, r = g + n; side ? ix.push(g, r, g + 1, g + 1, r, r + 1) : ix.push(g, g + 1, r, g + 1, r + 1, r); } }
        s = to; } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(ak, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export function kerbPaint(w, tex) {
  return patch(new THREE.MeshStandardMaterial({ map: tex, roughness: .6 }), { ...w.u }, 'attribute vec3 aK; varying vec3 vK;', 'vK=aK;', 'varying vec3 vK; float bareV=0.;', `#include <map_fragment>
  { vec2 p=vW.xz; vec4 a=texture2D(uNoise,p*.037), b=texture2D(uNoise,p*.71), c=texture2D(uNoise,p*3.3); float ph=vK.x, d=vK.z;
    // Paint goes first where wheels climb: the crest of every tooth and the road side. Under it is grey concrete.
    float hit=smoothstep(.55,1.,ph)*vK.y*.30+(1.-smoothstep(.05,.7,d))*.16; bareV=smoothstep(.66,.80,b.g*.62+c.r*.30+hit+(a.g-.5)*.34);
    vec3 stone=vec3(.225,.215,.195)*(.62+.75*c.r); diffuseColor.rgb=mix(diffuseColor.rgb*(.80+.34*a.b)*(.86+.24*c.g),stone,bareV*.82);
    float roll=texture2D(uNoise,vec2(d*.9,p.x*.012+p.y*.012)).b; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.028),smoothstep(.45,.75,roll+.16*(1.-smoothstep(.2,1.1,d)))*.46*(.5+.5*smoothstep(.2,.9,ph)));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.13,.085),smoothstep(1.0,1.6,d)*(.25+.5*b.b)); diffuseColor.rgb*=mix(.50,1.,smoothstep(0.,.16,ph))*groundShade(p)*(1.-.30*uWet); }`,
    'float roughnessFactor=mix(mix(.46,.86,bareV),.16,uWet*.85);');
}

/** Blades of grass along both sides of the road, thickest where nobody drives. They are kept in short stretches and drawn only near the eye and near the car it looks at. */
export class Carpet {
  constructor(w, splat, box) {
    const T = w.track, N = T.N, r = rand(1907), M = 96, root = [], pos = [], ix = []; this.world = w; this.parts = []; this.full = M * 3;
    for (let i = 0; i < M; i++) { const a = r(), b = r(), c = r(), d = r(); for (const k of [0, 1, 2]) { pos.push([-1, 1, 0][k], k === 2 ? 1 : 0, c); root.push(a, b, d); ix.push(i * 3 + k); } }
    const P = new THREE.Float32BufferAttribute(pos, 3), R = new THREE.Float32BufferAttribute(root, 3), room = w.room();
    this.u = { uSplat: { value: splat }, uB: { value: box }, uGrass: { value: w.pic.grass }, uTurf: { value: w.pic.turf }, uEye: { value: new THREE.Vector4() }, uSee: { value: new THREE.Vector4(30, .0016, 0, 0) } };
    const mat = this.mat = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), { ...w.u, ...this.u }, `attribute vec3 aR; attribute vec4 iP,iS; uniform sampler2D uSplatV,uNoiseV; uniform vec4 uB,uEye,uSee; uniform float uTime; varying vec4 vG; varying vec2 vR;`, '', 'varying vec4 vG; varying vec2 vR; uniform sampler2D uSplat,uGrass,uTurf; uniform vec4 uB;',
      `{ vec2 p=vR; float far=0.; vec4 sp=texture2D(uSplat,vec2((p.x-uB.x)/uB.z,(uB.y+p.y)/uB.w)); vec4 n0=texture2D(uNoise,p*.0037), n1=texture2D(uNoise,p*.027), n2=texture2D(uNoise,p*.19), n3=texture2D(uNoise,p*1.35);
        ${w.soil} if(leafy<.45) discard;
        vec3 t3=texture2D(uGrass,p*.031).rgb, t2=texture2D(uGrass,mat2(.8,.6,-.6,.8)*p*.16).rgb; c*=mix(vec3(1.),t3*t3*4.,.45)*mix(vec3(1.),t2*t2*4.,.55)*(.78+.44*n2.b);
        c=mix(c,vec3(dot(c,vec3(.45,.5,.05)))*vec3(1.45,1.22,.62),step(.80,vG.y)*.75); c*=(.64+.76*vG.x)*(.80+.42*fract(vG.y*7.3)); diffuseColor.rgb=c*groundShade(p)*(1.-.30*uWet); }`);
    const own = mat.onBeforeCompile; mat.onBeforeCompile = (s, q) => { own(s, q); s.uniforms.uSplatV = this.u.uSplat; s.uniforms.uNoiseV = w.u.uNoise;
      s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);').replace('#include <begin_vertex>', `vec3 transformed; {
        // iP: middle of a square metre, and the direction of the road there. iS: fall along and across, distance from the road, seed.
        float seed=abs(iS.w); vec2 q=fract(aR.xy+seed*vec2(7.13,3.71))-.5; vec2 al=vec2(cos(iP.w),sin(iP.w)), ac=vec2(-al.y,al.x); float o=iS.z+q.y, sd=fract(aR.z*13.7+seed*5.3);
        vec2 g=iP.xz+al*q.x*1.04+ac*q.y*sign(iS.w); vR=g;
        vec4 sp=texture2D(uSplatV,vec2((g.x-uB.x)/uB.z,(uB.y+g.y)/uB.w)); float gr=(sp.r-.502)*32., as=(sp.g-.502)*32., tuft=texture2D(uNoiseV,g*.33).g, wide=texture2D(uNoiseV,g*.027).g;
        float on=step(sd,smoothstep(0.,1.25,o)*(.55+.9*smoothstep(.30,.62,tuft)))*step(gr,-.12)*step(as,-.10);
        float e=min(distance(g,uEye.xy),distance(g,uEye.zw)), near=1.-smoothstep(uSee.x*.45,uSee.x,e*(.8+.4*aR.z)); on*=step(.02,near);
        float h=(.030+.050*sd*sd+.055*smoothstep(.50,.78,tuft)+.05*smoothstep(3.,8.,o))*(.7+.6*wide)*(.35+.65*near)*on;
        vec2 v=normalize(g-cameraPosition.xz+vec2(1e-4)), sideways=vec2(-v.y,v.x); float wd=(.0042+uSee.y*distance(g,cameraPosition.xz))*(.7+.6*aR.x)*on; float sway=sin(uTime*2.3+g.x*.8+g.y*.6)*.10+sin(uTime*5.1+g.x*3.)*.04;
        vec2 lean=vec2(cos(sd*37.),sin(sd*37.))*(.25+.55*aR.y)*h+al*sway*h;
        float y=iP.y+iS.x*q.x*1.04+iS.y*q.y-.006; vec2 at=g+sideways*position.x*wd*(1.-position.y)+lean*position.y; transformed=vec3(at.x,y+h*position.y,at.y); vG=vec4(position.y,sd,o,0.); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'); };
    const key = mat.customProgramCacheKey(); mat.customProgramCacheKey = () => key + 'g';
    const step = Math.max(1, Math.round(24 / T.h)), rows = [.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5];
    // The strip of ground beside the road is made of flat pieces between these distances: the blades must stand on that, not on the smooth land under it.
    const H = (i, d, side, sg) => { let k = 0; while (k < 5 && D[k + 1] < d) k++; const j = (i % N + N) % N, at = q => w.Q(j, sg * (T.w[side][j] + D[q]), SINK[q])[1], f = (d - D[k]) / (D[k + 1] - D[k]); return at(k) + (at(k + 1) - at(k)) * f; };
    for (const side of [0, 1]) { const sg = side ? -1 : 1;
      for (let i0 = 0; i0 < N; i0 += step) { const A = [], S = []; let cx = 0, cz = 0;
        for (let i = i0; i < Math.min(N, i0 + step); i++) { if (w.empty?.(side, i) || (side === w.ps && T.pit[i])) continue; const j = (i + 1) % N, n = Math.max(1, Math.round(T.h)), lo = Math.max(T.kerb[side][i] || T.kerb[side][j] ? 1.75 : .08, Math.max(T.hard[side][i], T.hard[side][j]) + .1), hi = Math.min(T.bar[side][i] - T.w[side][i], T.bar[side][j] - T.w[side][j], room[side][i]) - .25, curve = T.k[i] * (side ? 1 : -1);
          for (const d of rows) { const o = d + Math.max(0, lo - .1); if (o + .5 > hi || o > 9) break; if (curve > .005 && o > .8 / curve - T.w[side][i]) break; const a0 = w.P(i, sg * (T.w[side][i] + o)), a1 = w.P(j, sg * (T.w[side][j] + o)), y0 = H(i, o, side, sg), y1 = H(j, o, side, sg), yo = H(i, o + .5, side, sg), yi = H(i, Math.max(0, o - .5), side, sg);
            for (let k = 0; k < n; k++) { const f = (k + .5) / n, x = a0[0] + (a1[0] - a0[0]) * f, z = a0[2] + (a1[2] - a0[2]) * f, s = r(); if (this.bare(T, x, z)) continue; A.push(x, y0 + (y1 - y0) * f, z, Math.atan2(a1[2] - a0[2], a1[0] - a0[0])); S.push((y1 - y0) / n, yo - yi, d, (s + .001) * sg); cx += x; cz += z; } } }
        if (!A.length) continue; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', P); g.setAttribute('aR', R); g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iS', new THREE.InstancedBufferAttribute(new Float32Array(S), 4)); g.instanceCount = A.length / 4;
        const n = A.length / 4; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx / n, A[1] + .3, cz / n), 24); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.receiveShadow = true; m.visible = false; m.userData.at = [cx / n, cz / n]; w.scene.add(m); this.parts.push(m); } }
    this.on = true;
  }
  bare(T, x, z) { const b = T.bounds, u = (x - b[0]) / (b[2] - b[0]) * T.sw | 0, v = (b[3] + z) / (b[3] - b[1]) * T.sh | 0, k = (v * T.sw + u) * 4, S = T.splat; return S[k] > 134 || S[k + 1] > 134; }
  /** cam: where the eye is. car: what it looks at. */
  follow(cam, x, z) {
    const long = Math.max(1, Math.min(4, 34 / cam.fov)), R = 30 * (long > 1.4 ? 1.25 : 1), c = cam.position; this.u.uEye.value.set(c.x, c.z, x, z); this.u.uSee.value.set(R, .0019 / long, 0, 0); const lim = (R + 20) ** 2;
    for (const m of this.parts) { const [a, b] = m.userData.at; m.visible = this.on && Math.min((a - c.x) ** 2 + (b - c.z) ** 2, (a - x) ** 2 + (b - z) ** 2) < lim; }
  }
  set(on, share) { this.on = on; const n = Math.round(this.full / 3 * share) * 3; for (const m of this.parts) m.geometry.setDrawRange(0, n); }
}
