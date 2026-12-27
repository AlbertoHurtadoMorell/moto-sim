// Stand-in until the model from Blender is ready.
import * as THREE from '../../lib/three.module.min.js';
import { SPEC, WHEEL } from '../bike/spec.js';
export class Machine {
  async load() {
    const m = (c, r = .5) => new THREE.MeshStandardMaterial({ color: c, roughness: r }), put = (g, mat, x, y, z) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; this.root.add(o); return o; }; this.root = new THREE.Group(); this.hull = { a: new THREE.Vector3(), b: new THREE.Vector3(), r: .75 }; this.eyes = new THREE.Vector3();
    put(new THREE.BoxGeometry(.3, .5, 1.2), m(0x0b5b57), 0, 0, 0); this.man = put(new THREE.BoxGeometry(.4, .5, .5), m(0xeeeeee), 0, .45, .15); this.w = [WHEEL.f, WHEEL.r].map((S, i) => put(new THREE.TorusGeometry(S.R - S.r, S.r, 12, 32).rotateY(Math.PI / 2), m(0x111111, .8), 0, S.R - SPEC.height, i ? SPEC.rear : -SPEC.front)); return this;
  }
  update(s) { this.root.position.set(s.x, s.y, s.z); this.root.quaternion.set(s.q[1], s.q[2], s.q[3], s.q[0]); this.man.position.x = s.hx * 5; this.root.updateMatrixWorld(); this.hull.a.set(0, -.2, -.7).applyMatrix4(this.root.matrixWorld); this.hull.b.set(0, .1, .7).applyMatrix4(this.root.matrixWorld); this.eyes.set(0, .75, -.1).applyMatrix4(this.root.matrixWorld); }
}
