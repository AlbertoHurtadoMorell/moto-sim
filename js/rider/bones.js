// The rider's skeleton. Bones follow points in space: whoever moves the points moves the rider, be it a riding position or a tumble.
import * as THREE from '../../lib/three.module.min.js';

const V = (...a) => new THREE.Vector3(...a), X = V(), Y = V(), Z = V(), T = V(), U = V();
export const SIDES = ['R', 'L'];
export const SPINE = ['pelvis', 'waist', 'chest', 'neck', 'head'];
export const LIMBS = ['shoulder', 'elbow', 'wrist', 'grip', 'hip', 'knee', 'ankle', 'ball', 'toe'];

/** All joints at rest: the middle ones by name, the paired ones with R or L behind. */
export function points(rest) {
  const o = {}; for (const k of SPINE) o[k] = V(...rest[k]);
  for (const k of LIMBS) { const [x, y, z] = rest[k]; o[k + 'R'] = V(x, y, z); o[k + 'L'] = V(-x, y, z); }
  return o;
}

/** An upright frame that starts in a, points at b, and turns its first axis towards ref. */
export function frame(m, a, b, ref) {
  Y.subVectors(b, a).normalize(); X.copy(ref).addScaledVector(Y, -ref.dot(Y));
  if (X.lengthSq() < 1e-8) X.set(1, 0, 0).addScaledVector(Y, -Y.x);
  X.normalize(); Z.crossVectors(X, Y); return m.makeBasis(X, Y, Z).setPosition(a);
}

/** Where an elbow or a knee is, for a joint pulled towards pole. */
export function bend(out, a, b, la, lb, pole) {
  U.subVectors(b, a); const l = Math.min(U.length(), (la + lb) * .999), x = (la * la - lb * lb + l * l) / (2 * l); U.normalize();
  T.copy(pole).addScaledVector(U, -pole.dot(U)).normalize(); return out.copy(a).addScaledVector(U, x).addScaledVector(T, Math.sqrt(Math.max(la * la - x * x, 0)));
}

export class Bones {
  /** names: the order the model's corners count the bones in. */
  constructor(rest, names) {
    this.names = names; this.rest = points(rest); this.p = points(rest); this.now = {}; this.ref = {}; for (const n of names) this.now[n] = new THREE.Matrix4();
    this.wide = {}; this.fixed = {}; this.follow(this.rest); this.first = {}; for (const n of names) this.first[n] = this.now[n].clone();
    this.skeleton = new THREE.Skeleton(names.map(n => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; b.matrixWorld = this.now[n]; return b; }), names.map(n => this.first[n].clone().invert()));
  }
  /** Lays every bone along its two joints. fixed: matrices that move a bone from its rest place, for hands on a grip and feet on a peg. */
  follow(p = this.p, fixed = null) {
    const m = this.now, hips = T1.subVectors(p.hipR, p.hipL), chest = T2.subVectors(p.shoulderR, p.shoulderL), mid = T3.addVectors(hips, chest);
    frame(m.pelvis, p.pelvis, p.waist, hips); frame(m.belly, p.waist, p.chest, mid); frame(m.chest, p.chest, p.neck, chest); frame(m.head, p.neck, p.head, chest);
    for (const s of SIDES) {
      const [a, e, w, g] = [p['shoulder' + s], p['elbow' + s], p['wrist' + s], p['grip' + s]], [h, k, n, t] = [p['hip' + s], p['knee' + s], p['ankle' + s], p['toe' + s]];
      const arm = this.plane('arm' + s, a, e, w), leg = this.plane('leg' + s, h, k, n);
      frame(m['upper' + s], a, e, arm); frame(m['fore' + s], e, w, arm); frame(m['thigh' + s], h, k, leg); frame(m['shin' + s], k, n, leg);
      if (fixed) { m['hand' + s].multiplyMatrices(fixed['hand' + s], this.first['hand' + s]); m['foot' + s].multiplyMatrices(fixed['foot' + s], this.first['foot' + s]); }
      else { frame(m['hand' + s], w, g, arm); frame(m['foot' + s], n, t, leg); }
    }
  }
  /** Square to the plane an arm or a leg bends in. Kept from before when the limb is straight and has no such plane. */
  plane(name, a, b, c) { const n = this.ref[name] ??= V(1, 0, 0); T.subVectors(b, a); U.subVectors(c, b); X.crossVectors(T, U); if (X.lengthSq() > 1e-6) n.copy(X).normalize(); return n; }
}
const T1 = V(), T2 = V(), T3 = V();
