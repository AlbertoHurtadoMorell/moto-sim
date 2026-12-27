// Falling rain, and the water the cars throw up behind them.
import * as THREE from '../../lib/three.module.min.js';
import { NOW, HAZE, blend, sheen } from './look.js';
import { MIRROR } from './world.js';

/** Streaks in a box that travels with the camera; each is drawn along the path it covers while the shutter is open. */
export class Rain {
  constructor(scene, n = 1500, track = null) {
    this.n = n; this.n2 = NOW.storm ? 620 : 340;
    const night = NOW.look.night ? 1 : 0, S = NOW.storm, c = HAZE.clone().multiplyScalar(night ? 3.4 : 1.75), quad = (n, k) => { const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (let i = 0; i < n * 4; i++) a[i] = Math.random(); g.setAttribute(k, new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; return g; };
    this.u = { uP: { value: new THREE.Vector3() }, uV: { value: new THREE.Vector3() }, uC: { value: c }, uA: { value: this.a = (night ? .42 : .40) * (S ? 1.25 : 1) }, uT: { value: 0 }, uG: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3(0, 1, 0) } }; this.at = new THREE.Vector3(); this.t = 0;
    const end = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u, vertexShader: `attribute vec4 aR; uniform vec3 uP,uV; varying float vA; varying vec2 vQ; const vec3 B=vec3(24.,12.,24.);
      void main(){ vec3 q=mod(aR.xyz*B-uP,B)-B*.5; vec3 w=cameraPosition+q+vec3(0.,1.5,0.); float big=aR.w*aR.w*aR.w; vec3 st=uV*(.013+.010*aR.w); float d=length(q); vec3 e=normalize(cross(st,w-cameraPosition)+1e-5); float wd=(.0026+.0052*big)*(1.+d*.13); w+=st*position.y+e*position.x*wd; vQ=position.xy; vA=smoothstep(12.,5.,d)*smoothstep(.7,2.6,d)*(.55+.9*big); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: 'varying float vA; varying vec2 vQ; uniform vec3 uC; uniform float uA; void main(){ gl_FragColor=vec4(uC,uA*vA*(1.-abs(vQ.x))*sin(vQ.y*3.1416));' + end });
    this.m = new THREE.Mesh(quad(n, 'aR'), m); this.m.frustumCulled = false; this.m.renderOrder = 7; scene.add(this.m);
    // Drops bursting on the road around the car: a small crown that jumps up and is gone in a tenth of a second.
    const h = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u, vertexShader: `attribute vec4 aS; uniform float uT; uniform vec3 uG,uN; varying float vA; varying float vS,vF; varying vec2 vQ; float h(float n){ return fract(sin(n)*43758.5453); }
      void main(){ float t=uT*(5.+3.*aS.w)+aS.z*17., k=floor(t), f=fract(t), id=aS.x*91.7+aS.y*37.1+k*7.13; vec2 q=mod(vec2(h(id),h(id+3.1))*30.-uG.xz,30.)-15.; vec3 w=vec3(cameraPosition.x+q.x,0.,cameraPosition.z+q.y); w.y=uG.y-(uN.x*(q.x)+uN.z*(q.y))/max(.5,uN.y)+.012; vec2 s=normalize(cameraPosition.xz-w.xz); float d=length(q), g=(.05+.09*aS.w)*(.4+f)*(1.+d*.05); w+=vec3(s.y,0.,-s.x)*position.x*g*1.2; w.y+=position.y*g*1.35; vQ=position.xy; vS=h(id+5.7); vF=f; vA=(1.-f)*smoothstep(15.,8.,d)*smoothstep(2.2,3.6,d); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `varying float vA,vS,vF; varying vec2 vQ; uniform vec3 uC; uniform float uA;
      // A tuft of water: a few thin jets that lean outwards, beads torn off their tips, and a bright foot where the drop landed.
      void main(){ vec2 p=vec2(vQ.x,vQ.y); float an=atan(p.x,p.y+.10), r=length(vec2(p.x*.9,p.y)), jet=pow(abs(cos(an*(3.6+vS*2.)+vS*6.)),9.), reach=.45+.5*vF, a=jet*smoothstep(reach,reach*.25,r)*smoothstep(1.25,.8,abs(an)); vec2 b=vec2(an*3.4+vS*9.,(r-reach)*7.); float bead=smoothstep(.34,.10,length(vec2(fract(b.x)-.5,b.y)))*step(.45,fract(floor(b.x)*.37+vS*5.)); float foot=smoothstep(.55,.0,length(vec2(vQ.x*1.1,vQ.y*4.)))*(1.-vF); gl_FragColor=vec4(uC*1.12,min(1.,a*.7+bead*.8+foot*.6)*vA*uA*1.3);` + end });
    this.h = new THREE.Mesh(quad(S ? 620 : 340, 'aS'), h); this.h.frustumCulled = false; this.h.renderOrder = 5; scene.add(this.h);
  }
  /** Drops fall past the car, so they come from ahead as soon as it moves. The wind comes in gusts. */
  update(dt, car) {
    const F = NOW.fall; this.m.visible = this.h.visible = F > .01; if (F <= .01) return; const many = Math.min(1, F * 1.35); this.m.geometry.instanceCount = this.n * many | 0; this.h.geometry.instanceCount = this.n2 * many | 0; this.u.uA.value = this.a * Math.min(1, .45 + F); if (NOW.live) this.u.uC.value.copy(HAZE).multiplyScalar(NOW.look.night ? 3.4 : 1.75);
    this.t += dt; const S = NOW.storm, g = Math.sin(this.t * .43) * .6 + Math.sin(this.t * 1.31 + 2) * .4, v = this.u.uV.value.set(1.4 + (S ? 4.6 : 1.2) * g, S ? -10.5 : -9, .8 + (S ? 2.6 : .5) * Math.sin(this.t * .7)); this.at.addScaledVector(v, dt); this.u.uP.value.set(car.x - this.at.x, car.y - this.at.y, car.z - this.at.z); const s = Math.sin(car.yaw), c = Math.cos(car.yaw); v.x -= -s * car.vx - c * car.vy; v.z -= -c * car.vx + s * car.vy;
    this.u.uT.value = this.t % 600; this.u.uG.value.set(car.x, car.y, car.z); const a = car.slopePitch || 0; this.u.uN.value.set(s * a, 1, c * a);
  }
}

/** Spray: every car drags a wall of fine water behind it that hides the ones ahead. The clouds stay where they were thrown up and drift apart, like the real thing. */
export class Spray {
  /** cars: how many throw water at once. noise: the shared cloud picture that gives the plume its torn edges. */
  constructor(scene, cars, noise) {
    this.k = cars; this.per = Array.from({ length: cars }, (_, c) => c === 0 ? 8 : c < 4 ? 22 : c < 7 ? 14 : 9); this.far = this.per.map((q, c) => c && c < 5 ? 66 : c ? 27 : 0); const sum = L => L.reduce((a, b) => a + b, 0), n = this.n = Math.max(sum(this.per), sum(this.far)); this.few = sum(this.per); this.P = new Float32Array(n * 3); this.A = new Float32Array(n * 3); const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('a', new THREE.BufferAttribute(this.A, 3)); this.t = 0; this.rnd = Float32Array.from({ length: n * 2 }, Math.random); this.mist = 0;
    const night = NOW.look.night ? 1 : 0, c = HAZE.clone().multiplyScalar(night ? 2.5 : NOW.storm ? 1.5 : 1.34), end = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 400 }, c: { value: c }, t: { value: noise } }, vertexShader: 'attribute vec3 a; varying vec3 vA; uniform float k; void main(){ vA=a; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; float s=k*a.x/max(.6,-p.z); gl_PointSize=min(k*.5,s); vA.y*=smoothstep(1.5,7.,-p.z); }',
      fragmentShader: 'varying vec3 vA; uniform vec3 c; uniform sampler2D t; void main(){ vec2 q=gl_PointCoord-.5; float l=length(q)*2.; if(l>1.) discard; float an=vA.z*6.2832, s=sin(an), k=cos(an); vec2 r=mat2(k,s,-s,k)*q; vec4 n=texture2D(t,r*.16+vA.z*vec2(3.7,9.1)); float w=n.g*.55+n.b*.45, d=(1.-l*l)*(1.-l*.4), a=d*smoothstep(.16,.62,w+d*.34)*vA.y; if(a<.004) discard; gl_FragColor=vec4(c*(.74+.42*w-.24*(gl_PointCoord.y-.5)),a);' + end });
    this.p = new THREE.Points(g, this.m); this.p.frustumCulled = false; this.p.renderOrder = 6; this.p.layers.enable(MIRROR); scene.add(this.p); this.o = {};
    // The red lamp of each car, blooming in the wet air: often the only thing left to follow.
    const G = this.lg = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cars * 3), 3)); G.setAttribute('a', new THREE.BufferAttribute(new Float32Array(cars), 1));
    this.lm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 400 } }, vertexShader: 'attribute float a; varying float vA; uniform float k; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); float d=-p.z; p.xyz*=1.-min(.3,1.2/max(d,1.)); gl_Position=projectionMatrix*p; gl_PointSize=clamp(k*(1.1+d*.012)/max(d,1.),3.,k*.22); vA=a*exp(-d/75.)*smoothstep(3.,8.,d); }', fragmentShader: 'varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2., a=pow(max(0.,1.-r),2.6)*.55+smoothstep(.20,.05,r); gl_FragColor=vec4(vec3(1.9,.10,.06)*a*vA,1.);' + end });
    this.l = new THREE.Points(G, this.lm); this.l.frustumCulled = false; this.l.renderOrder = 7; scene.add(this.l);
  }
  /** list: things with a place on the lap (s, lat) and a speed; the first is the player. */
  update(dt, T, list, h, cam, air) {
    this.t += dt; this.m.uniforms.k.value = this.lm.uniforms.k.value = h; const { P, A, o } = this, per = air ? this.far : this.per, S = NOW.storm, soak = NOW.live ? Math.min(1, NOW.now * 2.1) : NOW.wet < .5 ? .62 : 1, LP = this.lg.attributes.position, LA = this.lg.attributes.a, me = list[0]; let i = 0, mist = 0;
    for (let c = 0; c < this.k; c++) { const q = list[c], v = q ? q.v : 0, far = q ? Math.hypot(q.x - cam.x, q.z - cam.z) : 1e9, on = q && v > 7 && far < 280, w = on ? Math.min(1, (v / 58) ** 1.5) * soak : 0, life = 1.15 + .35 * S;
      if (c && q) { let d = q.s - me.s; if (d < -T.length / 2) d += T.length; if (d > 0 && d < 95) mist += w * Math.exp(-d / (24 + 16 * S)) * Math.max(0, 1 - Math.abs(q.lat - me.lat) / (5 + d * .12)); T.pos(q.s - 2.6, q.lat, o); LP.setXYZ(c, o.x, o.y + .5, o.z); LA.setX(c, d > 0 && far < 240 ? (this.t * 4.3 + c * .37) % 1 < .55 ? 1 : .25 : 0); } else LA.setX(c, 0);
      for (let k = 0; k < per[c]; k++, i++) { if (!on) { A[i * 3 + 1] = 0; continue; }
        // Three plumes: one from each rear tyre, and the tall one the diffuser throws up between them.
        const r = this.rnd[i * 2], r2 = this.rnd[i * 2 + 1], ph = this.t / life + r + k / per[c], f = ph % 1, z = (r + Math.floor(ph) * .618) % 1, mid = k % 3 === 0, back = (c ? 1.7 : .6) + f * v * life * .93, wide = mid ? 0 : k % 3 === 1 ? .82 : -.82, up = mid ? 2.7 + 1.9 * S : 1.5 + .9 * S;
        T.pos(q.s - back, q.lat + wide * (1 + f * .7) + (z - .5) * (.4 + f * 3.4), o); const rise = 1 - (1 - f) ** 2.4; P[i * 3] = o.x; P[i * 3 + 1] = o.y + .2 + rise * up * w * (.55 + r2 * .6); P[i * 3 + 2] = o.z; A[i * 3] = 1.2 + rise * (3.6 + (mid ? 5.2 : 3.6) * w + 2.2 * S); A[i * 3 + 1] = (c ? (.80 + .20 * S) * (air ? .62 : 1) : .4) * w * Math.min(1, f * 14) * (1 - f) ** 1.15; A[i * 3 + 2] = z; } }
    this.g.setDrawRange(0, i); this.mist += (Math.min(1, mist) - this.mist) * Math.min(1, dt * 2.6);
    this.g.attributes.position.needsUpdate = this.g.attributes.a.needsUpdate = LP.needsUpdate = LA.needsUpdate = true;
  }
}

/** Water thrown up by the player's own front tyres: sheets of drops that arc over the wheel and are torn away by the wind. */
export class Splash {
  constructor(scene, n = 150) {
    this.n = n; this.i = 0; this.d = Array.from({ length: n }, () => ({ t: 9, L: 1, x: 0, y: 0, z: 0, u: 0, v: 0, w: 0, s: 1 })); const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.P = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.V = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aP', this.P); g.setAttribute('aV', this.V); g.instanceCount = 0; this.o = 0;
    this.u = { c: { value: HAZE.clone().multiplyScalar(NOW.look.night ? 3 : 1.75) }, uC: { value: new THREE.Vector3() } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u, vertexShader: 'attribute vec4 aP,aV; uniform vec3 uC; varying float vA; varying vec2 vQ; void main(){ vec3 w=aP.xyz, V=aV.xyz-uC, e=normalize(cross(V,w-cameraPosition)+1e-5); float d=distance(w,cameraPosition); w+=V*.012*(position.y-.5); w+=e*position.x*aV.w*(.010+d*.0012); vA=aP.w; vQ=vec2(position.x,position.y*2.-1.); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }', fragmentShader: 'varying float vA; varying vec2 vQ; uniform vec3 c; void main(){ gl_FragColor=vec4(c,vA*(1.-vQ.x*vQ.x)*(1.-vQ.y*vQ.y));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; this.m.renderOrder = 8; scene.add(this.m);
  }
  update(dt, car) {
    const s = Math.sin(car.yaw), c = Math.cos(car.yaw), v = car.vx, X = -s * v, Z = -c * v; this.u.uC.value.set(X, 0, Z);
    // How much water stands under each front wheel decides whether it is a fine mist or a wall.
    if (dt > 0 && v > 8) for (const k of [0, 1]) { const w = car.wheels[k], pool = w.pool ?? .4, e = k ? 1 : -1; let m = Math.min(1, v / 55) * (.35 + pool * 1.5) * NOW.now * dt * 190; m = Math.floor(m) + (Math.random() < m % 1 ? 1 : 0); const wx = w.px ?? car.x - s * 1.6 + c * .8 * e, wz = w.pz ?? car.z - c * 1.6 - s * .8 * e, sd = ((wx - car.x) * c - (wz - car.z) * s) > 0 ? 1 : -1;
      while (m-- > 0) { const o = this.d[this.i = (this.i + 1) % this.n], a = Math.random(), out = sd * (1.2 + Math.random() * 5.5 * (.5 + pool)), carry = v * (.55 + .40 * a); Object.assign(o, { t: 0, L: .12 + Math.random() * .22, x: wx + c * sd * (.12 + Math.random() * .25) - s * .1, y: (w.gy ?? car.y) + .05 + a * .42, z: wz - s * sd * (.12 + Math.random() * .25) - c * .1, u: -s * carry + c * out, v: 1.4 + Math.random() * 5 * (.4 + pool), w: -c * carry - s * out, s: .5 + Math.random() ** 3 * 2.6 }); } }
    let k = 0; for (const o of this.d) { o.t += dt; if (o.t >= o.L) continue; o.x += o.u * dt; o.y += o.v * dt; o.z += o.w * dt; o.v -= 9.8 * dt; this.P.setXYZW(k, o.x, o.y, o.z, .55 * (1 - o.t / o.L) * Math.min(1, o.t * 60 + .3)); this.V.setXYZW(k++, o.u, o.v, o.w, o.s); } this.g.instanceCount = k; this.P.needsUpdate = this.V.needsUpdate = true; this.m.visible = k > 0;
  }
}

/** A thunderstorm: a flash that lights the whole valley, sometimes a bolt you can see, and thunder when the sound gets here. */
export class Storm {
  constructor(scene, calm) { this.calm = calm; this.next = 5 + Math.random() * 9; this.t = 9; this.light = 0; this.late = []; const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(90 * 18), 3)); this.m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 9.6, 12), fog: false, side: THREE.DoubleSide, transparent: true, depthWrite: false })); this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = -2; scene.add(this.m); }
  bolt(car, far) {
    const a = car.yaw + (Math.random() - .5) * 1.5, P = this.g.attributes.position, s = Math.sin(a), c = Math.cos(a), X = car.x - s * far, Z = car.z - c * far, H = 520 + Math.random() * 260; let n = 0; const seg = (x0, y0, x1, y1, w) => { if (n + 6 > P.count) return; const A = (x, y) => P.setXYZ(n++, X + c * x, car.y + y, Z - s * x); A(x0 - w, y0); A(x0 + w, y0); A(x1 + w, y1); A(x0 - w, y0); A(x1 + w, y1); A(x1 - w, y1); };
    const run = (x, y, w, lean, end) => { while (y > end) { const d = 14 + Math.random() * 34, x1 = x + (Math.random() - .5) * d * 1.5 + lean * d; seg(x, y, x1, y - d, w); if (w > 1.2 && Math.random() < .22) run(x1, y - d, w * .42, (Math.random() - .5) * 2.2, y - d - 60 - Math.random() * 160); x = x1; y -= d; } }; run(0, H, 1.5 + far / 900, 0, -20); this.g.setDrawRange(0, n); P.needsUpdate = true;
  }
  /** Returns how much brighter everything is this instant; boom(k, loud) plays the thunder. */
  update(dt, car, boom) {
    if ((this.next -= dt) < 0) { const far = 500 + Math.random() ** 1.4 * 3600; this.next = 9 + Math.random() * 20; this.t = 0; this.far = far; this.pow = Math.min(1, 900 / far + .25); this.late.push([far / 343, this.pow]); if (Math.random() < .7 && far < 2600) { this.bolt(car, Math.max(900, far)); this.show = 1; } else this.show = 0; }
    this.t += dt; const t = this.t, f = t < .9 ? Math.max(Math.exp(-t * 22), t > .13 ? .75 * Math.exp(-(t - .13) * 16) : 0, t > .31 ? .5 * Math.exp(-(t - .31) * 7) : 0) : 0; this.light = f * (this.pow || 0) * (this.calm ? .25 : 1); this.m.visible = !!this.show && t < .45; if (this.m.visible) this.m.material.opacity = Math.min(1, f * 1.6);
    for (let i = this.late.length; i--;) if ((this.late[i][0] -= dt) < 0) boom(this.late.splice(i, 1)[0][1]); return this.light;
  }
}

/** Titanium sparks from the floor of a car that touches the road at speed. */
export class Sparks {
  constructor(scene, n = 170, carbon = false) {
    this.carbon = carbon;
    this.n = n; this.i = 0; this.d = Array.from({ length: n }, () => ({ t: 9, L: 1, x: 0, y: 0, z: 0, u: 0, v: 0, w: 0 })); const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.P = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.V = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('aP', this.P); g.setAttribute('aV', this.V); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 aP; attribute vec3 aV; varying float vA,vT; void main(){ vec3 w=aP.xyz, e=normalize(cross(aV,w-cameraPosition)+1e-5); float d=distance(w,cameraPosition); w-=aV*.013*position.y; w+=e*position.x*(.004+d*.0017/projectionMatrix[1][1]); vA=aP.w; vT=position.y; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }', fragmentShader: 'varying float vA,vT; void main(){ gl_FragColor=vec4(mix(vec3(7.,4.6,2.2),vec3(5.,1.5,.25),vT)*vA*(1.-vT*.8),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    if (carbon) { m.blending = THREE.NormalBlending; m.vertexShader = m.vertexShader.replace('w-=aV*.013*position.y; w+=e*position.x*(.004+d*.0017/projectionMatrix[1][1]);', 'float h=fract(aP.w*7.3+length(aV)*.37), q=h*40.+aP.w*30.; vec3 r=vec3(cos(q),sin(q*1.3),sin(q)), f=normalize(cross(r,vec3(.3,.8,.5))); w+=(r*position.x*(.02+h*.06)+f*(position.y-.5)*(.05+h*.14));'); m.fragmentShader = m.fragmentShader.replace('vec4(mix(vec3(7.,4.6,2.2),vec3(5.,1.5,.25),vT)*vA*(1.-vT*.8),1.)', 'vec4(vec3(.018+.05*vT),min(1.,vA*4.))'); }
    this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; this.m.renderOrder = 6; this.m.layers.enable(MIRROR); scene.add(this.m);
  }
  /** x, y, z: under the car's tail. u, w: how the car moves over the ground. */
  emit(x, y, z, u, w, n) { if (this.carbon) { for (let k = 0; k < n; k++) { const o = this.d[this.i = (this.i + 1) % this.n], q = .5 + Math.random() * .7, s = Math.random() * 9 + 1, a = Math.random() * 6.28; Object.assign(o, { t: 0, L: .8 + Math.random() * 1.2, x, y: y + Math.random() * .4, z, u: u * q + Math.cos(a) * s, v: 1.5 + Math.random() * 6.5, w: w * q + Math.sin(a) * s, f: y - .3 }); } return; } for (let k = 0; k < n; k++) { const o = this.d[this.i = (this.i + 1) % this.n], q = .35 + Math.random() * .45, s = Math.random() ** 2 * 5 + .5, a = Math.random() * 6.28; Object.assign(o, { t: 0, L: .14 + Math.random() * .5, x: x + (Math.random() - .5) * .9, y: y + .03, z: z + (Math.random() - .5) * .9, u: u * q + Math.cos(a) * s, v: Math.random() ** 1.6 * 5.5, w: w * q + Math.sin(a) * s }); } }
  update(dt) { let k = 0; for (const o of this.d) { o.t += dt; if (o.t >= o.L) continue; o.x += o.u * dt; o.y += o.v * dt; o.z += o.w * dt; o.v -= 9.8 * dt; if (o.v < 0 && o.y < o.f) { o.v *= -.4; } o.u *= 1 - dt * 1.4; o.w *= 1 - dt * 1.4; this.P.setXYZW(k, o.x, o.y, o.z, (1 - o.t / o.L) ** .7); this.V.setXYZ(k++, o.u, o.v, o.w); } this.g.instanceCount = k; this.P.needsUpdate = this.V.needsUpdate = true; this.m.visible = k > 0; }
}

const S = (a, b, p) => { const t = Math.min(1, Math.max(0, (p - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Weather that turns while the race is on. p: share of the race that is run. Either the rain moves off and a dry line grows, or cloud builds and the first drops fall. */
export function front(kind, p) {
  return kind === 'dries' ? { k: 1 - S(.14, .60, p), fall: .72 * (1 - S(.08, .24, p)), water: .5 - .46 * S(.16, .92, p), line: S(.24, .72, p) }
    : { k: S(.16, .44, p), fall: .62 * S(.34, .50, p), water: .30 * S(.37, .96, p), line: 0 };
}
export class Front {
  constructor() { this.p = 0; this.set(front(NOW.live.kind, 0)); }
  set(f) { Object.assign(this, f); blend(f.k); NOW.fall = f.fall; NOW.now = sheen(f.water) * (f.water < .06 ? f.water / .06 : 1); }
  /** Eases towards the weather of this moment in the race, so a rewind never makes the sky jump. */
  update(dt, p) { this.p += (p - this.p) * Math.min(1, dt * .8); this.set(front(NOW.live.kind, this.p)); return this; }
}
