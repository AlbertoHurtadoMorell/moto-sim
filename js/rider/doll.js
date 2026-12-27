// The rider off the bike: points tied together by bones, falling, sliding and rolling over the ground.
// Stepped by the game's clock like the bike, and handed to the same skeleton that rides.
// Two rules keep it a body and not a toy: joints only bend the way a person's do, and nothing inside the body can make it fly.
import * as THREE from '../../lib/three.module.min.js';
import { G } from '../bike/spec.js';

const V = (...a) => new THREE.Vector3(...a), A = V(), B = V(), C = V(), D = V(), E = V(), FINE = 2, TURNS = 6, SIDES = ['R', 'L'];
/** Every point: how far its skin is from it, m, and its weight, kg. */
const BODY = {
  pelvis: [.115, 14], waist: [.105, 10], chest: [.120, 14], neck: [.080, 4], head: [.140, 6.5], shoulder: [.070, 3], elbow: [.052, 2],
  wrist: [.042, 1.2], grip: [.035, .6], hip: [.095, 4], knee: [.068, 4], ankle: [.052, 2.2], toe: [.035, .8],
};
/** Bones and braces between points of one side; s stands for the side. The number is how stiff. */
const TIES = [['pelvis', 'waist', 1], ['waist', 'chest', 1], ['chest', 'neck', 1], ['neck', 'head', 1], ['pelvis', 'chest', .35], ['waist', 'neck', .35], ['chest', 'head', .6], ['shoulderR', 'shoulderL', 1], ['hipR', 'hipL', 1]];
const SIDE = [
  ['chest', 'shoulder', 1], ['neck', 'shoulder', 1], ['waist', 'shoulder', .6], ['head', 'shoulder', .5], ['pelvis', 'hip', 1], ['waist', 'hip', 1], ['shoulder', 'hip', .25],
  ['shoulder', 'elbow', 1], ['elbow', 'wrist', 1], ['wrist', 'grip', 1], ['elbow', 'grip', .5], ['hip', 'knee', 1], ['knee', 'ankle', 1], ['ankle', 'toe', 1], ['knee', 'toe', .6],
];
/** Reach: least and most distance between two points of one side, m. */
const REACH = [['shoulder', 'wrist', .26, .50], ['hip', 'ankle', .42, .80], ['knee', 'chest', .34, .84], ['wrist', 'pelvis', .20, .78], ['elbow', 'pelvis', .20, .60], ['ankle', 'pelvis', .36, .86], ['grip', 'shoulder', .30, .60]];
/** And across the body. */
const WIDE = [['kneeR', 'kneeL', .17, .62], ['ankleR', 'ankleL', .15, .72], ['elbowR', 'elbowL', .30, .98], ['wristR', 'wristL', .16, 1.05], ['head', 'pelvis', .52, .80]];
/** How a rider lies when sliding: arms and legs a little bent and never far from the body. Muscles pull gently towards this. */
const EASE = [['shoulder', 'wrist', .42], ['hip', 'ankle', .70], ['knee', 'chest', .62], ['elbow', 'pelvis', .38], ['wrist', 'pelvis', .42]], EASEW = [['kneeR', 'kneeL', .30], ['ankleR', 'ankleL', .34], ['wristR', 'wristL', .62]];
const MU = [.62, .60, .72, .95];
/** The fastest a body leaves the bike upwards, m/s, by how it fell. */
const UP = { high: 4.6, wall: 2.6, flip: 3.2 };

export class Doll {
  constructor(track, ground, rest) {
    this.T = track; this.ground = ground; this.on = false; this.t = 0; this.names = []; const at = {};
    for (const k in BODY) for (const s of rest[k] ? [''] : SIDES) { at[k + s] = this.names.length; this.names.push(k + s); }
    const n = this.names.length, of = k => BODY[k] || BODY[k.slice(0, -1)]; this.at = at; this.r = this.names.map(k => of(k)[0]); this.m = this.names.map(k => of(k)[1]); this.w = this.m.map(m => 1 / m); this.all = this.m.reduce((a, b) => a + b);
    this.p = this.names.map(() => V()); this.o = this.names.map(() => V()); this.was = this.names.map(() => V()); this.touch = new Float32Array(n);
    const put = (k, s) => k in at ? k : k + s, tie = (a, b, k) => [at[a], at[b], rest[a].distanceTo(rest[b]), k], both = list => SIDES.flatMap(s => list.map(([a, b, ...x]) => [put(a, s), put(b, s), ...x])), num = ([a, b, ...x]) => [at[a], at[b], ...x];
    this.ties = [...TIES, ...both(SIDE)].map(x => tie(...x)); this.reach = [...both(REACH), ...WIDE].map(num); this.ease = [...both(EASE), ...EASEW].map(num);
    this.q = track.proj(); this.now = Object.fromEntries(this.names.map(k => [k, V()])); this.now.ballR = V(); this.now.ballL = V(); this.speed = 0; this.surf = 0; this.rub = 0; this.knock = 0;
  }
  /** joints: where every joint is in the world. bike: what it was doing when the rider lost it. */
  start(joints, bike) {
    this.on = true; this.t = 0; this.still = 0; this.knock = 0; this.hint = bike.hint; const h = 1 / 120 / FINE; this.names.forEach((k, i) => this.p[i].copy(joints[k]));
    // First let the body find a shape it can hold. Whatever moves here is not speed.
    for (let i = 0; i < 40; i++) { this.tie(); this.limits(); } this.names.forEach((k, i) => this.was[i].copy(this.p[i]));
    // Every part leaves with the speed the bike had there, but a body turns slower than a bike flicks.
    const spin = Math.min(1, 4.5 / (Math.hypot(bike.wx, bike.wy, bike.wz) + 1e-6)), wx = bike.wx * spin, wy = bike.wy * spin, wz = bike.wz * spin, S = C.set(0, 0, 0), v = this.names.map((k, i) => {
      const x = this.p[i].x - bike.x, y = this.p[i].y - bike.y, z = this.p[i].z - bike.z, u = V(bike.vx + wy * z - wz * y, bike.vy + wz * x - wx * z, bike.vz + wx * y - wy * x); S.addScaledVector(u, this.m[i] / this.all); return u;
    }), most = UP[bike.why] ?? 1.2, over = Math.max(0, S.y - most); v.forEach((u, i) => { u.y -= over; this.o[i].copy(this.p[i]).addScaledVector(u, -h); });
  }
  stop() { this.on = false; }

  step(dt) {
    if (!this.on) return; this.t += dt; const h = dt / FINE; for (let i = 0; i < this.p.length; i++) this.was[i].copy(this.p[i]); this.rub = 0; this.touch.fill(0);
    for (let f = 0; f < FINE; f++) {
      const had = this.drift(E).clone();
      for (let i = 0; i < this.p.length; i++) { const p = this.p[i], o = this.o[i]; A.subVectors(p, o); const l = A.length() / h, k = 1 - Math.min(.02, .0016 * l * h); o.copy(p); p.addScaledVector(A, k); p.y -= G * h * h; }
      for (let j = 0; j < TURNS; j++) { this.limits(); this.tie(); } this.relax(h); this.tie(); this.tie(); this.calm(h); this.land(h); this.honest(had, h);
    }
    const c = this.p[0], q = this.o[0]; this.speed = c.distanceTo(q) / h; this.still = this.speed < .6 ? this.still + dt : 0;
  }
  /** How far the body as a whole moved in the last fine step. */
  drift(out) { out.set(0, 0, 0); for (let i = 0; i < this.p.length; i++) out.addScaledVector(A.subVectors(this.p[i], this.o[i]), this.m[i] / this.all); return out; }
  /** Nobody jumps off the ground while falling: the body as a whole rises no faster than it did, or than the ground does plus a small bounce, and slides no faster either. */
  honest(had, h) {
    const T = this.T, now = this.drift(E), c = this.p[0], q = this.q, y = (x, z) => { T.project(x, z, this.hint, q); return T.ground(x, z, q) ?? q.y; }, climb = Math.max(0, y(c.x + now.x * 8, c.z + now.z * 8) - y(c.x, c.z)) / 8, up = now.y - Math.max(had.y, Math.min(climb, 4 * h) + .5 * h), l = Math.hypot(now.x, now.z), was = Math.hypot(had.x, had.z), k = l > was + 1e-9 ? 1 - was / l : 0;
    if (up > 0 || k > 0) for (const o of this.o) { if (up > 0) o.y += up; o.x += now.x * k; o.z += now.z * k; }
  }
  /** Moves two points towards or away from each other; the heavier one moves less, and their common centre not at all. */
  pull(a, b, d, k) { const w = this.w[a] + this.w[b]; this.p[a].addScaledVector(d, k * this.w[a] / w); this.p[b].addScaledVector(d, -k * this.w[b] / w); }
  tie() {
    for (const [a, b, l, k] of this.ties) { B.subVectors(this.p[b], this.p[a]); const d = B.length() || 1e-5; this.pull(a, b, B, k * (d - l) / d); }
    for (const [a, b, lo, hi] of this.reach) { B.subVectors(this.p[b], this.p[a]); const d = B.length() || 1e-5; if (d < lo) this.pull(a, b, B, .5 * (d - lo) / d); else if (d > hi) this.pull(a, b, B, .5 * (d - hi) / d); }
  }
  /** Muscles: slow, and too weak to throw anything about. */
  relax(h) { const tone = .4 + 3.4 * Math.min(1, this.speed / 5); for (const [a, b, l] of this.ease) { B.subVectors(this.p[b], this.p[a]); const d = B.length() || 1e-5; this.pull(a, b, B, tone * h * (d - l) / d); } }
  /** What holds the body together may turn it and bend it, but not blow it up: no part gets faster than a limb can swing. */
  calm(h) {
    const most = 7 * h, S = C.set(0, 0, 0); for (let i = 0; i < this.p.length; i++) S.addScaledVector(A.subVectors(this.p[i], this.o[i]), this.m[i] / this.all);
    for (let i = 0; i < this.p.length; i++) { A.subVectors(this.p[i], this.o[i]).sub(S); const l = A.length(), k = l > most ? 1 - most / l : .004; this.o[i].addScaledVector(A, k); }
  }
  /** Knees bend backwards, elbows forwards, thighs do not swing behind the back or out to the side, arms do not reach behind it, and feet point forwards. */
  limits() {
    const p = this.p, a = this.at, hipF = this.f1 ??= V(), chestF = this.f2 ??= V(), hipR = this.f3 ??= V(), cheR = this.f4 ??= V();
    hipR.subVectors(p[a.hipR], p[a.hipL]).normalize(); hipF.crossVectors(B.subVectors(p[a.waist], p[a.pelvis]), hipR).normalize(); cheR.subVectors(p[a.shoulderR], p[a.shoulderL]).normalize(); chestF.crossVectors(B.subVectors(p[a.neck], p[a.chest]), cheR).normalize();
    // Shoulders over hips: a back twists about thirty degrees, no more, and always the short way back.
    const u = B.subVectors(p[a.neck], p[a.pelvis]).normalize(), twist = Math.atan2(D.crossVectors(hipR, cheR).dot(u), hipR.dot(cheR) - hipR.dot(u) * cheR.dot(u)), over = Math.abs(twist) - .5;
    if (over > 0) { const e = -Math.sign(twist) * Math.min(over, 1) * .022; D.crossVectors(u, cheR).normalize(); this.spin(a.shoulderR, a.shoulderL, D, e); D.crossVectors(u, hipR).normalize(); this.spin(a.hipR, a.hipL, D, -e); }
    // The head looks forwards from the chest, never far back or down.
    this.stay(a.head, a.neck, chestF, -.06, .15);
    for (const [s, k] of [['R', 1], ['L', -1]]) {
      this.hinge(a['hip' + s], a['knee' + s], a['ankle' + s], hipF, .035); this.hinge(a['shoulder' + s], a['elbow' + s], a['wrist' + s], chestF, -.05, -1);
      this.stay(a['knee' + s], a['hip' + s], hipF, -.03, .45); this.stay(a['knee' + s], a['hip' + s], A.copy(hipR).multiplyScalar(k), -.10, .24);
      this.stay(a['elbow' + s], a['shoulder' + s], chestF, -.10, .30); this.stay(a['elbow' + s], a['shoulder' + s], A.copy(cheR).multiplyScalar(k), -.02, .30);
      const shin = B.subVectors(p[a['ankle' + s]], p[a['knee' + s]]).normalize(), toe = D.copy(hipF).addScaledVector(shin, -hipF.dot(shin)); if (toe.lengthSq() > .04) this.stay(a['toe' + s], a['ankle' + s], toe.normalize(), .07, .3);
    }
  }
  /** Turns a pair of points about their middle. */
  spin(i, j, way, e) { this.p[i].addScaledVector(way, e); this.p[j].addScaledVector(way, -e); }
  /** Moves point i along way and point j the other way. */
  shift(i, j, way, e) { const w = this.w[i] + this.w[j]; this.p[i].addScaledVector(way, e * this.w[i] / w * 2); this.p[j].addScaledVector(way, -e * this.w[j] / w * 2); }
  /** Keeps point i between lo and hi in front of point j, measured along way. */
  stay(i, j, way, lo, hi) { const W = this.keep ??= V(); W.copy(way); const d = W.dot(this.p[i]) - W.dot(this.p[j]), e = d < lo ? lo - d : d > hi ? hi - d : 0; if (e) this.shift(i, j, W, e * .2); }
  /** Keeps the middle joint on the side of its limb that way points to (or away from it), by at least l. */
  hinge(a, m, b, way, l, sign = 1) {
    const p = this.p; A.addVectors(p[a], p[b]).multiplyScalar(.5); const d = B.subVectors(p[m], A).dot(way) * sign, e = (Math.abs(l) - d) * .3; if (e <= 0) return;
    const ends = this.m[a] + this.m[b], mid = this.m[m], k = e * sign / (ends + mid); p[m].addScaledVector(way, k * ends); p[a].addScaledVector(way, -k * mid); p[b].addScaledVector(way, -k * mid);
  }

  /** Ground and barriers. Rubbing takes away no more speed than the weight on the spot allows. */
  land(h) {
    const T = this.T, q = this.q; for (let i = 0; i < this.p.length; i++) {
      const p = this.p[i], o = this.o[i]; T.project(p.x, p.z, this.hint, q); if (i === 0) this.hint = q.i; const surf = T.surface(p.x, p.z, q), y = (T.ground(p.x, p.z, q) ?? q.y) + this.r[i], deep = y - p.y; if (i === 0) this.surf = surf;
      if (deep > 0) {
        const fall = (o.y - p.y) / h; p.y = y; o.y = fall > 2.5 ? y - fall * h * (surf > 1 ? .03 : .08) : y; if (fall > 2.5) this.knock = Math.max(this.knock, fall); this.touch[i] = 1;
        const x = p.x - o.x, z = p.z - o.z, l = Math.hypot(x, z) || 1e-6, most = MU[surf] * (Math.max(0, fall) * h * .5 + 1.5 * G * h * h), k = Math.min(1, most / l); p.x -= x * k; p.z -= z * k; this.rub += l / h;
      }
      const side = q.lat > 0 ? 0 : 1, lim = T.bar[side][q.i] - this.r[i] - .1, over = Math.abs(q.lat) - lim; if (over > 0) { const g = q.lat > 0 ? 1 : -1, nx = q.tz * g, nz = -q.tx * g, vn = (p.x - o.x) * nx + (p.z - o.z) * nz, e = Math.min(over, .2); p.x += nx * e; p.z += nz * e; o.x += nx * e; o.z += nz * e; if (vn < 0) { o.x += vn * nx * 1.15; o.z += vn * nz * 1.15; this.knock = Math.max(this.knock, -vn / h); } }
    }
  }
  /** Where the joints are between the last two steps, k from 0 to 1. */
  between(k) { this.names.forEach((n, i) => this.now[n].lerpVectors(this.was[i], this.p[i], k)); for (const s of SIDES) this.now['ball' + s].lerpVectors(this.now['ankle' + s], this.now['toe' + s], .6); return this.now; }
}
