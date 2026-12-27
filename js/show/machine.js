// The bike and rider on screen. It only follows: every angle in here is read from the physics.
import * as THREE from '../../lib/three.module.min.js';
import { GLTFLoader } from '../../lib/gltf/GLTFLoader.js';
import { HARD, SPEC, WHEEL } from '../bike/spec.js';
import { Bones } from '../rider/bones.js';
import { Body } from '../rider/body.js';
import { Doll } from '../rider/doll.js';
import { glass, paint, plain } from './coat.js';
import { Dash } from './dash.js';

const V = (...a) => new THREE.Vector3(...a), A = V(), B = V(), M = new THREE.Matrix4(), T = new THREE.Matrix4(), Q = new THREE.Quaternion();
/** m = a turn by q about the point p, then a shift by d. */
const about = (m, p, q, d) => { m.makeRotationFromQuaternion(q); A.copy(p).applyQuaternion(q).negate().add(p); if (d) A.add(d); return m.setPosition(A); };

export class Machine {
  async load(view, u, track, ground) {
    const g = await new GLTFLoader().loadAsync(new URL('../../model/bike.glb', import.meta.url).href), X = g.scene.userData, k = view.r.capabilities.getMaxAnisotropy();
    this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; this.own = new THREE.Group(); this.root.add(this.own); this.man = new THREE.Group(); this.man.matrixAutoUpdate = false; this.all = new THREE.Group(); this.all.add(this.root, this.man); this.n = {}; this.dash = new Dash(); this.mats = {}; this.at = Object.fromEntries(Object.entries(X.points).map(([n, p]) => [n, V(...p)]));
    for (const n of ['body', 'steer', 'legs', 'wheelF', 'swing', 'wheelR', 'rider', 'helmet']) this.n[n] = g.scene.getObjectByName(n);
    const make = { bike: m => paint(m.map, u, k, true), rider: m => paint(m.map, u, k, false), plain: () => plain(u), glass, dash: () => this.dash.mat };
    g.scene.traverse(o => { if (!o.isMesh) return; const n = o.material.name, G = o.geometry; if (G.attributes.color) { G.setAttribute('aC', G.attributes.color); G.deleteAttribute('color'); } o.material = this.mats[n] ??= make[n](o.material); o.castShadow = n !== 'glass' && n !== 'dash'; o.receiveShadow = n !== 'dash'; o.frustumCulled = false; if (n === 'glass') o.renderOrder = 5; });
    for (const o of Object.values(this.n)) { o.matrixAutoUpdate = false; this.own.add(o); }
    // The rider's leathers become a skinned mesh; everything on the skeleton is worked out in the bike's axes.
    this.bones = new Bones(X.joints, X.names); this.body = new Body(this.bones, X.len); this.suit = [];
    const parts = this.n.rider.isMesh ? [this.n.rider] : [...this.n.rider.children]; for (const o of parts) { const s = new THREE.SkinnedMesh(o.geometry, o.material); s.bindMode = 'detached'; s.bind(this.bones.skeleton, new THREE.Matrix4()); s.castShadow = s.receiveShadow = true; s.frustumCulled = false; s.matrixAutoUpdate = false; this.man.add(s); this.suit.push(s); }
    this.own.remove(this.n.rider); this.man.add(this.n.helmet); this.doll = new Doll(track, ground, this.bones.rest); this.hard = HARD.map(() => V()); this.ground = 0; this.air = new THREE.Matrix4(); this.apart = V(); this.focus = null; this.seen = V(); this.own.updateMatrix(); this.hull = { a: V(), b: V(), r: .62 }; this.eyes = V(); this.middle = V(); this.wide = 1.75; this.near = 1; this.floor = { n: V(0, 1, 0), d: 0 }; this.steer = new THREE.Matrix4(); this.contact = [V(), V()]; this.steering = Math.atan2(this.at.axis.z, this.at.axis.y); this.sag = [WHEEL.f, WHEEL.r].map((S, i) => this.sagOf(S, i)); return this;
  }
  reset() { this.body.reset(); this.doll.stop(); this.focus = null; }
  /** The rider comes off. From now on the body is a thing of its own, starting from where it sat and how fast it moved. */
  let(bike, pose) {
    if (this.doll.on) return; this.update(pose, 0); const at = {}; for (const [k, p] of Object.entries(this.bones.p)) at[k] = p.clone().applyMatrix4(this.root.matrix); this.doll.start(at, bike);
  }
  sagOf(S, i) { return (SPEC.mass * 9.81 * (i ? SPEC.front : SPEC.rear) / (SPEC.front + SPEC.rear) - S.pre) / S.k; }

  /** s: the blended Pose. k: how far the picture is between two steps. */
  update(s, dt, k = 1) {
    const n = this.n, at = this.at, R = this.root; Q.set(s.q[1], s.q[2], s.q[3], s.q[0]);
    // The physics moves the shared centre of mass; the bike hangs from it on the other side from the rider.
    R.quaternion.copy(Q); R.position.set(-s.hx, -s.hy - SPEC.height, -s.hz).applyQuaternion(Q); R.position.x += s.x; R.position.y += s.y; R.position.z += s.z; R.updateMatrix(); R.matrixWorldNeedsUpdate = true;
    const f = s.f - this.sag[0], r = s.r - this.sag[1];
    // Bars turn about the steering axis, the lower legs slide along it, the swinging arm turns about its pivot.
    n.body.matrix.identity(); about(this.steer, at.head, Q.setFromAxisAngle(at.axis, s.bar)); n.steer.matrix.copy(this.steer); B.copy(at.axis).multiplyScalar(f / at.axis.y); T.makeTranslation(B.x, B.y, B.z); n.legs.matrix.multiplyMatrices(this.steer, T);
    n.wheelF.matrix.multiplyMatrices(n.legs.matrix, M.makeRotationX(-s.fa).setPosition(at.front)); A.subVectors(at.rear, at.pivot); const l = Math.hypot(A.y, A.z), a0 = Math.asin(A.y / l), a1 = Math.asin(Math.max(-.6, Math.min(.6, (A.y + r) / l)));
    about(n.swing.matrix, at.pivot, Q.setFromAxisAngle(B.set(1, 0, 0), a0 - a1)); n.wheelR.matrix.multiplyMatrices(n.swing.matrix, M.makeRotationX(-s.ra).setPosition(at.rear));
    this.road(s); this.dash.update(dt, s); if (this.doll.on) this.tumble(k); else this.ride(s, dt); this.all.updateMatrixWorld(true); const W = R.matrixWorld;
    this.middle.set(0, .62, 0).applyMatrix4(W); this.wide = 1.75; this.near = 1; if (s.down) this.fallen(s); this.hull.a.set(0, .42, -.62).applyMatrix4(W); this.hull.b.set(0, .82, .42).applyMatrix4(W);
  }
  /** The rider in the saddle. */
  ride(s, dt) { const b = this.body, h = this.n.helmet; b.update(dt, s, this.steer, this.floor); this.man.matrix.copy(this.root.matrix); this.man.matrixWorldNeedsUpdate = true; h.matrix.makeRotationFromQuaternion(b.headQ).setPosition(this.bones.p.head); this.eyes.copy(b.eyes).applyMatrix4(this.root.matrix); }

  /** The rider on the ground, drawn round the hips so that the numbers stay small. */
  tumble(k) {
    const p = this.doll.between(k), o = this.man.matrix.makeTranslation(p.pelvis.x, p.pelvis.y, p.pelvis.z), c = this.apart.copy(p.pelvis), q = this.bones.p; this.man.matrixWorldNeedsUpdate = true; for (const n in q) q[n].subVectors(p[n], c);
    this.bones.follow(q, null); const i = this.air.copy(this.bones.first.head).invert(); this.n.helmet.matrix.multiplyMatrices(this.bones.now.head, i).multiply(T.makeTranslation(this.bones.rest.head.x, this.bones.rest.head.y, this.bones.rest.head.z)); this.eyes.copy(p.head);
  }
  /** Bike and rider apart: the shadow and the camera have to take in both. */
  fallen(s) {
    HARD.forEach((h, i) => this.hard[i].set(h[0], h[1] + SPEC.height, h[2]).applyMatrix4(this.root.matrixWorld)); this.ground = this.contact[1].y; this.near = 0; let low = 1e9; for (const h of this.hard) low = Math.min(low, h.y); this.ground = Math.min(this.ground, low + .02);
    if (!this.doll.on) return; const c = this.apart, d = c.distanceTo(this.middle); this.focus = this.seen.copy(c); this.soft = this.doll.surf > 1; if (d < 9) { this.middle.lerp(c, .5); this.wide = 1.75 + d / 2; } else this.middle.copy(c);
  }

  /** The road under the bike as a plane in the bike's own axes, and where the two tyres touch it. */
  road(s) {
    const F = this.floor; F.n.set(s.nx, s.ny, s.nz).normalize().applyQuaternion(Q.copy(this.root.quaternion).invert()); const up = B.set(0, F.n.y, F.n.z).normalize();
    [this.n.wheelF, this.n.wheelR].forEach((w, i) => { const S = i ? WHEEL.r : WHEEL.f; this.contact[i].setFromMatrixPosition(w.matrix).addScaledVector(up, S.r - S.R).addScaledVector(F.n, -S.r); }); F.d = this.contact[1].dot(F.n);
    for (const c of this.contact) c.applyMatrix4(this.root.matrix);
  }
  /** From inside the helmet its own shell must not be in the picture, but its shadow stays. */
  inside(on) { for (const o of this.n.helmet.isMesh ? [this.n.helmet] : this.n.helmet.children) o.visible = !on; }
}
