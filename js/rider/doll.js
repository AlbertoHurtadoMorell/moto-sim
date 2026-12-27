// The rider off the bike: points tied together by bones, falling, sliding and rolling over the ground.
// Stepped by the game's clock like the bike, and handed to the same skeleton that rides.
import * as THREE from '../../lib/three.module.min.js';
import { G } from '../bike/spec.js';

const V = (...a) => new THREE.Vector3(...a), A = V(), B = V(), C = V(), FINE = 2, TURNS = 6;
/** Every point: how far its skin is from it, m, and its weight, kg. */
const BODY = { pelvis: [.115, 14], waist: [.105, 10], chest: [.120, 14], neck: [.080, 4], head: [.140, 6.5], shoulder: [.070, 3], elbow: [.052, 2], wrist: [.042, 1.2], grip: [.035, .6], hip: [.095, 4], knee: [.068, 4], ankle: [.052, 2.2], toe: [.035, .8] };
/** Bones and braces between points of one side; s stands for the side. The number is how stiff. */
const TIES = [['pelvis', 'waist', 1], ['waist', 'chest', 1], ['chest', 'neck', 1], ['neck', 'head', 1], ['pelvis', 'chest', .35], ['waist', 'neck', .35], ['chest', 'head', .5], ['shoulderR', 'shoulderL', 1], ['hipR', 'hipL', 1]];
const SIDE = [['chest', 'shoulder', 1], ['neck', 'shoulder', 1], ['waist', 'shoulder', .5], ['head', 'shoulder', .4], ['pelvis', 'hip', 1], ['waist', 'hip', 1], ['shoulder', 'hip', .15], ['shoulder', 'elbow', 1], ['elbow', 'wrist', 1], ['wrist', 'grip', 1], ['elbow', 'grip', .5], ['hip', 'knee', 1], ['knee', 'ankle', 1], ['ankle', 'toe', 1], ['knee', 'toe', .3]];
/** Never closer than this, m. */
const APART = [['shoulder', 'wrist', .16], ['hip', 'ankle', .30], ['knee', 'chest', .26], ['wrist', 'pelvis', .15], ['ankle', 'pelvis', .24]];
const MU = [.62, .60, .72, .95];

export class Doll {
  constructor(track, ground, rest) {
    this.T = track; this.ground = ground; this.on = false; this.t = 0; this.names = []; const at = {};
    for (const k in BODY) for (const s of rest[k] ? [''] : ['R', 'L']) { at[k + s] = this.names.length; this.names.push(k + s); }
    const n = this.names.length, of = k => BODY[k] || BODY[k.slice(0, -1)]; this.at = at; this.r = this.names.map(k => of(k)[0]); this.w = this.names.map(k => 1 / of(k)[1]);
    this.p = this.names.map(() => V()); this.o = this.names.map(() => V()); this.was = this.names.map(() => V()); this.touch = new Float32Array(n);
    const tie = (a, b, k) => [at[a], at[b], rest[a].distanceTo(rest[b]), k], put = (k, s) => k in at ? k : k + s; this.ties = TIES.map(([a, b, k]) => tie(a, b, k)); for (const s of ['R', 'L']) for (const [a, b, k] of SIDE) this.ties.push(tie(put(a, s), put(b, s), k));
    this.apart = []; for (const s of ['R', 'L']) for (const [a, b, l] of APART) this.apart.push([at[put(a, s)], at[put(b, s)], l]);
    this.q = track.proj(); this.now = Object.fromEntries(this.names.map(k => [k, V()])); this.now.ballR = V(); this.now.ballL = V(); this.speed = 0; this.surf = 0; this.rub = 0; this.knock = 0;
  }
  /** joints: where every joint is in the world. bike: what it was doing when the rider lost it. */
  start(joints, bike) {
    this.on = true; this.t = 0; this.still = 0; this.knock = 0; const h = 1 / 120 / FINE;
    this.names.forEach((k, i) => {
      const p = this.p[i].copy(joints[k]), x = p.x - bike.x, y = p.y - bike.y, z = p.z - bike.z;
      A.set(bike.vx + bike.wy * z - bike.wz * y, bike.vy + bike.wz * x - bike.wx * z, bike.vz + bike.wx * y - bike.wy * x); this.o[i].copy(p).addScaledVector(A, -h); this.was[i].copy(p);
    }); this.hint = bike.hint;
  }
  stop() { this.on = false; }

  step(dt) {
    if (!this.on) return; this.t += dt; const h = dt / FINE; for (let i = 0; i < this.p.length; i++) this.was[i].copy(this.p[i]); this.rub = 0; this.touch.fill(0);
    for (let f = 0; f < FINE; f++) {
      for (let i = 0; i < this.p.length; i++) { const p = this.p[i], o = this.o[i]; A.subVectors(p, o); const l = A.length() / h, k = 1 - Math.min(.02, .0016 * l * h); o.copy(p); p.addScaledVector(A, k); p.y -= G * h * h; }
      for (let j = 0; j < TURNS; j++) { this.tie(); if (j % 3 === 2) this.limits(); } this.land(h);
    }
    const c = this.p[0], q = this.o[0]; this.speed = c.distanceTo(q) / h; this.still = this.speed < .6 ? this.still + dt : 0;
  }
  pull(a, b, d, k) { const w = this.w[a] + this.w[b]; this.p[a].addScaledVector(d, k * this.w[a] / w); this.p[b].addScaledVector(d, -k * this.w[b] / w); }
  tie() {
    for (const [a, b, l, k] of this.ties) { B.subVectors(this.p[b], this.p[a]); const d = B.length() || 1e-5; this.pull(a, b, B, k * (d - l) / d); }
    for (const [a, b, l] of this.apart) { B.subVectors(this.p[b], this.p[a]); const d = B.length() || 1e-5; if (d < l) this.pull(a, b, B, (d - l) / d); }
  }
  /** Knees bend backwards only, elbows forwards only. */
  limits() {
    const p = this.p, a = this.at; for (const s of ['R', 'L']) {
      A.subVectors(p[a.hipR], p[a.hipL]); B.subVectors(p[a.waist], p[a.pelvis]); C.crossVectors(B, A).normalize(); this.hinge(a['hip' + s], a['knee' + s], a['ankle' + s], C, .02);
      A.subVectors(p[a.shoulderR], p[a.shoulderL]); B.subVectors(p[a.neck], p[a.chest]); C.crossVectors(A, B).normalize(); this.hinge(a['shoulder' + s], a['elbow' + s], a['wrist' + s], C, -.03);
    }
  }
  /** Keeps the middle joint on the side of its limb that way points to, by at least l. */
  hinge(a, m, b, way, l) { const p = this.p; A.addVectors(p[a], p[b]).multiplyScalar(.5); const d = B.subVectors(p[m], A).dot(way); if (d >= l) return; const e = (l - d) * .3; p[m].addScaledVector(way, e); p[a].addScaledVector(way, -e * .4); p[b].addScaledVector(way, -e * .4); }

  /** Ground and barriers. Rubbing takes away no more speed than the weight on the spot allows. */
  land(h) {
    const T = this.T, q = this.q; for (let i = 0; i < this.p.length; i++) {
      const p = this.p[i], o = this.o[i]; T.project(p.x, p.z, this.hint, q); if (i === 0) this.hint = q.i; const surf = T.surface(p.x, p.z, q), y = (T.ground(p.x, p.z, q) ?? q.y) + this.r[i], deep = y - p.y; if (i === 0) this.surf = surf;
      if (deep > 0) {
        const fall = (o.y - p.y) / h; p.y = y; if (fall > 2.5) { o.y = y + (y - o.y) * 0 - fall * h * (surf > 1 ? .05 : .18); this.knock = Math.max(this.knock, fall); } else o.y = y; this.touch[i] = 1;
        const x = p.x - o.x, z = p.z - o.z, l = Math.hypot(x, z) || 1e-6, most = MU[surf] * (Math.max(0, fall) * h * .5 + 1.5 * G * h * h), k = Math.min(1, most / l); p.x -= x * k; p.z -= z * k; this.rub += l / h;
      }
      const side = q.lat > 0 ? 0 : 1, lim = T.bar[side][q.i] - this.r[i] - .1, over = Math.abs(q.lat) - lim; if (over > 0) { const g = q.lat > 0 ? 1 : -1, nx = q.tz * g, nz = -q.tx * g, vn = (p.x - o.x) * nx + (p.z - o.z) * nz; p.x += nx * Math.min(over, .2); p.z += nz * Math.min(over, .2); if (vn < 0) { o.x += vn * nx * 1.25; o.z += vn * nz * 1.25; this.knock = Math.max(this.knock, -vn / h); } }
    }
  }
  /** Where the joints are between the last two steps, k from 0 to 1. */
  between(k) { this.names.forEach((n, i) => this.now[n].lerpVectors(this.was[i], this.p[i], k)); for (const s of ['R', 'L']) this.now['ball' + s].lerpVectors(this.now['ankle' + s], this.now['toe' + s], .6); return this.now; }
}
