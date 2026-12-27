// What flies when bike and ground meet: sparks, stones, dust and smoke.
import * as THREE from '../../lib/three.module.min.js';
import { Smoke } from './view.js';

const rnd = (a = 1) => (Math.random() - .5) * 2 * a;

/** Short bright streaks that bounce once and die. */
class Sparks {
  constructor(scene, n = 220) {
    this.n = n; this.i = 0; this.d = Array.from({ length: n }, () => ({ t: 9, L: 1, p: [0, 0, 0], v: [0, 0, 0], g: 0 })); const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    this.o = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false })); this.o.frustumCulled = false; this.o.renderOrder = 7; scene.add(this.o);
  }
  emit(p, vx, vy, vz, ground, k = 1) { const o = this.d[this.i = (this.i + 1) % this.n]; o.t = 0; o.L = .18 + Math.random() * .5; o.g = ground; o.p = [p.x, p.y, p.z]; o.v = [vx + rnd(2.4 * k), vy + Math.random() * 3 * k, vz + rnd(2.4 * k)]; }
  update(dt) {
    const P = this.g.attributes.position, C = this.g.attributes.color; let live = 0;
    this.d.forEach((o, i) => {
      o.t += dt; const k = o.t < o.L ? 1 - o.t / o.L : 0; if (!k) { C.setXYZ(i * 2, 0, 0, 0); C.setXYZ(i * 2 + 1, 0, 0, 0); return; } live++; const { p, v } = o; v[1] -= 9.8 * dt; for (let j = 0; j < 3; j++) p[j] += v[j] * dt; if (p[1] < o.g + .01) { p[1] = o.g + .01; v[1] = Math.abs(v[1]) * .4; }
      P.setXYZ(i * 2, p[0], p[1], p[2]); P.setXYZ(i * 2 + 1, p[0] - v[0] * .018, p[1] - v[1] * .018, p[2] - v[2] * .018); C.setXYZ(i * 2, 2.6 * k, 1.5 * k * k, .5 * k * k); C.setXYZ(i * 2 + 1, .5 * k, .16 * k, 0);
    }); this.o.visible = live > 0; P.needsUpdate = C.needsUpdate = true;
  }
}
/** Stones from the gravel and tufts of grass. */
class Stones {
  constructor(scene, n = 160) {
    this.n = n; this.i = 0; this.d = Array.from({ length: n }, () => ({ t: 9, L: 1, p: [0, 0, 0], v: [0, 0, 0], g: 0, s: 0, a: 0 })); const m = this.o = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), n);
    m.frustumCulled = false; for (let i = 0; i < n; i++) m.setColorAt(i, C.set(0xffffff)); m.visible = false; scene.add(m);
  }
  emit(p, vx, vy, vz, ground, grass) { const o = this.d[this.i = (this.i + 1) % this.n]; o.t = 0; o.L = .5 + Math.random() * .6; o.g = ground; o.s = (grass ? .008 : .006) + Math.random() * .010; o.a = Math.random() * 9; o.p = [p.x + rnd(.08), p.y, p.z + rnd(.08)]; o.v = [vx + rnd(1.8), vy + Math.random() * 3.4, vz + rnd(1.8)]; const c = .75 + Math.random() * .4; this.o.setColorAt(this.i, grass ? C.setRGB(.10 * c, .15 * c, .04 * c) : C.setRGB(.46 * c, .37 * c, .25 * c)); this.o.instanceColor.needsUpdate = true; }
  update(dt) {
    let live = 0; this.d.forEach((o, i) => { o.t += dt; const on = o.t < o.L; if (on) { live++; o.v[1] -= 9.8 * dt; for (let j = 0; j < 3; j++) o.p[j] += o.v[j] * dt; if (o.p[1] < o.g) { o.p[1] = o.g; o.v[1] *= -.25; o.v[0] *= .5; o.v[2] *= .5; } } Q.setFromAxisAngle(AX, o.a + o.t * 14); this.o.setMatrixAt(i, M.compose(P.set(...o.p), Q, S.setScalar(on ? o.s : 0))); });
    this.o.visible = live > 0; if (live) this.o.instanceMatrix.needsUpdate = true;
  }
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), AX = new THREE.Vector3(.5, .7, .5).normalize(), C = new THREE.Color();

export class Grit {
  constructor(scene) { this.smoke = new Smoke(scene, 160); this.sparks = new Sparks(scene); this.stones = new Stones(scene); this.owe = 0; }
  /** s: the blended Pose. touch: where the two tyres stand. doll: the rider on the ground, or null. */
  update(dt, s, machine, doll, size) {
    const [f, r] = machine.contact, D = Math.min(dt, .05), chance = n => Math.random() < n * D, v = Math.abs(s.v), go = Math.hypot(s.vx, s.vz);
    if (!s.down) [[f, s.fsurf, s.fslip, 0], [r, s.rsurf, s.rslip, 1]].forEach(([p, surf, slip, rear]) => {
      if (surf < 0) return; const u = s.vx, w = s.vz; if (surf > 1 && v > 4) { if (chance(26 + v)) this.stones.emit(p, u * .45, 1 + v * .05, w * .45, p.y, surf === 2); if (chance(16)) this.smoke.emit(p.x, p.y + .1, p.z, u * .3, w * .3, true, surf === 3 ? .55 : .3); }
      else if (surf < 2 && slip > 1.05 && v > 5 && chance(38)) this.smoke.emit(p.x, p.y + .06, p.z, u * .35, w * .35, false, rear ? .34 : .22);
    });
    else if (go > 3) {
      const soft = s.rsurf > 1 || (s.rsurf < 0 && machine.soft); for (const p of machine.hard) { const low = p.y - machine.ground < .07; if (!low) continue; if (soft) { if (chance(60)) this.stones.emit(p, s.vx * .5, 1 + go * .08, s.vz * .5, machine.ground, false); if (chance(26)) this.smoke.emit(p.x, p.y + .1, p.z, s.vx * .35, s.vz * .35, true, .8); } else for (let i = 0; i < 3; i++) if (chance(75 * Math.min(1, go / 12))) this.sparks.emit(p, s.vx * .75, .6, s.vz * .75, machine.ground, .5 + go * .03); }
    }
    if (doll && doll.speed > 2.5) { const p = doll.now.hipR.y < doll.now.hipL.y ? doll.now.hipR : doll.now.hipL, soft = doll.surf > 1; if (soft ? chance(40) : chance(20)) { if (soft) this.stones.emit(p, 0, 1 + doll.speed * .08, 0, p.y - .1, doll.surf === 2); this.smoke.emit(p.x, p.y, p.z, s.vx * .1, s.vz * .1, soft, soft ? .7 : .25); } }
    this.smoke.update(dt, size); this.sparks.update(dt); this.stones.update(dt);
  }
}
