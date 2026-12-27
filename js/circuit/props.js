// Things and people beside the road, modelled once and stood wherever a circuit needs them.
import * as THREE from '../../lib/three.module.min.js';
import { patch } from './world.js';
import { bytes } from './raw.js';

let kit = null, wait = null;
/** Loads the models. A circuit can be built without them: then nothing is stood there. */
export function loadProps() {
  return wait ??= import('./shape-props.js').then(m => { const b = bytes(m.default);
    const n = new DataView(b).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n))), o = 8 + n, get = ([at, len], K) => new K(b, o + at, len); kit = {};
    for (const [k, m] of Object.entries(head)) {
      const g = new THREE.BufferGeometry(), p = get(m.p, Int16Array), c = get(m.c, Uint8Array), v = p.length / 4, P = new Float32Array(v * 3), C = new Float32Array(v * 4); for (let i = 0; i < v; i++) for (let j = 0; j < 3; j++) { P[i * 3 + j] = p[i * 4 + j] / 32767 * m.s; C[i * 4 + j] = (c[i * 4 + j] / 255) ** 2; } for (let i = 0; i < v; i++) C[i * 4 + 3] = c[i * 4 + 3] / 255;
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(get(m.n, Int8Array), 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4)); g.setIndex(new THREE.BufferAttribute(get(m.i, Uint16Array), 1)); g.computeBoundingSphere(); g.userData.keep = true; kit[k] = g;
    } return kit; }).catch(() => { wait = null; return null; });
}
/** Everything stood round one circuit. Pieces far from the eye are not drawn. */
export class Props {
  constructor(w) {
    this.w = w; this.all = []; if (!kit) return;
    this.mat = patch(new THREE.MeshStandardMaterial({ roughness: 1 }), { ...w.u }, 'attribute vec4 aC; varying vec4 vC;', 'vC=aC;', 'varying vec4 vC;', `diffuseColor.rgb=vC.rgb; { vec4 a=texture2D(uNoise,vec2((vW.x+vW.z)*.37,vW.y*.21)), b=texture2D(uNoise,vW.xz*.9+vW.y*.8); diffuseColor.rgb*=mix(1.,(.78+.36*a.b)*(.90+.18*b.r),smoothstep(.12,.35,vC.a))*(1.-.22*uWet); diffuseColor.rgb*=cloudShade(vW.xz); }`, 'float roughnessFactor=clamp(vC.a,.05,1.);');
  }
  /** kind at x, y, z; dx, dz: the way the road runs there; side: 0 right, 1 left. The piece looks at the road; face: how far it is turned towards the cars that are coming, in radians. */
  put(kind, x, y, z, dx, dz, side, { face = 0, size = 1, far = 420 } = {}) {
    const g = kit?.[kind]; if (!g) return null; const m = new THREE.Mesh(g, this.mat), nx = side ? dz : -dz, nz = side ? -dx : dx;   // out from the road
    m.position.set(x, y, z); m.rotation.y = Math.atan2(nx * Math.cos(face) + dx * Math.sin(face), nz * Math.cos(face) + dz * Math.sin(face)); m.scale.setScalar(size); m.updateMatrix(); m.matrixAutoUpdate = false; m.castShadow = true; m.receiveShadow = true; m.userData = { x, z, far }; this.w.scene.add(m); this.all.push(m); return m;
  }
  /** The light panels beside the road: yellow and blinking wherever hot(s) says so. */
  signal(T, hot) {
    this.lit ??= this.all.filter(m => m.geometry === kit?.panel).map(m => { const g = new THREE.Mesh(this.glow ??= new THREE.PlaneGeometry(.95, .61), this.yellow ??= new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.75, .03) })); g.position.set(0, 2.44, -.255); g.rotation.y = Math.PI; g.visible = false; m.add(g); g.updateMatrix(); g.matrixAutoUpdate = false; return { g, s: T.project(m.userData.x, m.userData.z, -1, {}).i * T.h }; });
    const on = (performance.now() / 280 | 0) % 2 === 0; for (const q of this.lit) q.g.visible = on && !!hot?.(q.s);
  }
  follow(cam) { const k = Math.max(1, Math.min(4, 34 / cam.fov)), c = cam.position; for (const m of this.all) { const q = m.userData, d = Math.hypot(q.x - c.x, q.z - c.z); m.visible = d < q.far * k; m.castShadow = d < 90 * k; } }
}
export const has = () => !!kit;
