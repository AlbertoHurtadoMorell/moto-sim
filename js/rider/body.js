// How the rider sits: where every joint is, worked out from what the bike does. In the bike's own axes, with the road at height nought.
// Hands stay on the grips and feet on the pegs because arms and legs are solved from there; the body between them follows the physics.
import * as THREE from '../../lib/three.module.min.js';
import { RIDER } from '../bike/spec.js';
import { SIDES, bend, frame } from './bones.js';

const V = (...a) => new THREE.Vector3(...a), clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = (r, dt) => 1 - Math.exp(-r * dt), mix = (a, b, k) => a + (b - a) * k;
const smooth = (x, a, b) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const M = new THREE.Matrix4(), N = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), A = V(), B = V(), C = V(), V1 = V();
const RAD = Math.PI / 180;

export class Body {
  constructor(bones, len) {
    this.bones = bones; this.len = len; this.fixed = {}; for (const s of SIDES) { this.fixed['hand' + s] = new THREE.Matrix4(); this.fixed['foot' + s] = new THREE.Matrix4(); }
    const r = bones.rest, d = (a, b) => r[a].distanceTo(r[b]), pitch = (a, b) => Math.atan2(r[b].y - r[a].y, r[a].z - r[b].z);
    this.long = [d('pelvis', 'waist'), d('waist', 'chest'), d('chest', 'neck')]; this.pitch = [pitch('pelvis', 'waist'), pitch('waist', 'chest'), pitch('chest', 'neck')];
    // Hips and shoulders, seen from the bone they hang on.
    this.own = {}; for (const [k, a, b] of [['hip', 'pelvis', 'waist'], ['shoulder', 'chest', 'neck']]) { frame(M, r[a], r[b], V(1, 0, 0)).invert(); for (const s of SIDES) this.own[k + s] = r[k + s].clone().applyMatrix4(M); }
    this.nape = V().subVectors(r.head, r.neck); this.headQ = new THREE.Quaternion(); this.eyes = V(); this.reset();
  }
  reset() { Object.assign(this, { side: 0, up: 0, low: 0, stand: 1, look: 0, roll: 0, open: [0, 0], out: [0, 0], y: 0, vy: 0, set: false }); }

  /** s: the blended Pose. steer: how the bars stand. floor: { n, d }, the road as a plane in the bike's axes. */
  update(dt, s, steer, floor) {
    const p = this.bones.p, r = this.bones.rest, k = v => this.set ? ease(v, dt) : 1;
    this.side += (clamp(s.hx / RIDER.hang, -1, 1) - this.side) * k(14); this.up += (s.brake - this.up) * k(7); this.low += (s.tuck - this.low) * k(8);
    this.stand += ((Math.abs(s.v) < 2.4 ? 1 : 0) - this.stand) * k(5); const wild = s.brake > (this.leg ? .12 : .32) && s.v > 14 && s.next ? 1 - smooth(Math.abs(s.lean), .20, .50) : 0; if (s.next) this.leg = s.next; if (!wild) this.leg = this.out[0] + this.out[1] < .05 ? 0 : this.leg;
    [-1, 1].forEach((n, i) => { this.out[i] += ((this.leg === n ? wild : 0) - this.out[i]) * k(wild ? 5.5 : 7); }); const h = this.side, a = Math.abs(h), up = Math.max(this.up, .7 * this.stand) * (1 - .55 * a), low = this.low; this.bounce(dt, s);

    // The spine: sits up against the brakes, lies on the tank when tucked, and goes over the inside of a corner.
    p.pelvis.set(h * .155, r.pelvis.y - .022 * a + this.y, r.pelvis.z + .030 * a + .045 * low - .035 * up);
    const bow = [[-3, 14, 0], [-10, 20, -2], [-17, 18, -4]], sit = [-6, -10, -12], over = [.20, .52, .60]; let from = p.pelvis; ['waist', 'chest', 'neck'].forEach((n, i) => {
      const [t, u, c] = bow[i], q = this.pitch[i] + RAD * (sit[i] + t * low + u * up + c * a), f = h * over[i], l = this.long[i]; p[n].set(Math.sin(f) * l, Math.cos(f) * Math.sin(q) * l, -Math.cos(f) * Math.cos(q) * l).add(from); from = p[n];
    });
    const hips = B.set(1, -.32 * h, .28 * h).normalize(), chest = C.set(1, -.40 * h, .22 * h).normalize(); this.hang(p, steer, hips, chest, floor); this.legs(p, r, h, floor); this.head(dt, s, p);
    this.bones.follow(p, this.fixed); this.set = true;
  }

  /** Shoulders and arms. If the bars are out of reach the whole body comes along. */
  hang(p, steer, hips, chest, floor) {
    const { upper, fore } = this.len, most = (upper + fore) * .975, r = this.bones.rest;
    for (const s of SIDES) { this.fixed['hand' + s].copy(steer); p['wrist' + s].copy(r['wrist' + s]).applyMatrix4(steer); p['grip' + s].copy(r['grip' + s]).applyMatrix4(steer); }
    for (let i = 0; i < 3; i++) {
      frame(M, p.chest, p.neck, chest); for (const s of SIDES) p['shoulder' + s].copy(this.own['shoulder' + s]).applyMatrix4(M);
      for (const s of SIDES) { A.subVectors(p['wrist' + s], p['shoulder' + s]); const l = A.length() - most; if (l > 0) { A.setLength(l * .8); for (const n of ['waist', 'chest', 'neck']) p[n].addScaledVector(A, n === 'waist' ? .5 : 1); } }
    }
    frame(M, p.chest, p.neck, chest); frame(N, p.pelvis, p.waist, hips);
    for (const s of SIDES) {
      const k = s === 'R' ? 1 : -1, inside = Math.max(0, this.side * k); p['shoulder' + s].copy(this.own['shoulder' + s]).applyMatrix4(M); p['hip' + s].copy(this.own['hip' + s]).applyMatrix4(N);
      const pole = A.set(k * (1.1 - .3 * this.low), -.55 - .55 * inside - .25 * this.low + .35 * this.up, .15 + .3 * inside); bend(p['elbow' + s], p['shoulder' + s], p['wrist' + s], upper, fore, pole);
      for (let j = 0; j < 6 && floor && p['elbow' + s].dot(floor.n) - floor.d < .085; j++) bend(p['elbow' + s], p['shoulder' + s], p['wrist' + s], upper, fore, pole.normalize().addScaledVector(floor.n, .22));   // the road is in the way
    }
  }

  /** The inside knee opens until it meets the road; the outside one holds on to the tank. */
  legs(p, r, h, floor) {
    const { thigh, shin } = this.len;
    SIDES.forEach((s, i) => {
      const k = i ? -1 : 1, inside = Math.max(0, h * k); let open = smooth(inside, .18, .85); const ball = r['ball' + s], knee = p['knee' + s];
      const solve = o => {
        E.set(.10 * o, -k * .55 * o, 0); Q.setFromEuler(E); M.makeRotationFromQuaternion(Q).setPosition(A.copy(ball).applyQuaternion(Q).negate().add(ball).add(B.set(k * .022 * o, 0, 0))); this.fixed['foot' + s].copy(M);
        for (const n of ['ankle', 'ball', 'toe']) p[n + s].copy(r[n + s]).applyMatrix4(M);
        bend(knee, p['hip' + s], p['ankle' + s], thigh, shin, A.set(k * mix(.24, 1.15, o), mix(.14, -.22, o), mix(-1, -.62, o)));
        return knee.dot(floor.n) - floor.d - .098;          // how far the slider is from the road
      };
      if (solve(open) < 0) { let a = 0, b = open; for (let j = 0; j < 6; j++) { const m = (a + b) / 2; if (solve(m) < 0) b = m; else a = m; } open = a; solve(open); }
      this.open[i] = open; const out = smooth(this.out[i], 0, 1), stand = i ? smooth(this.stand, 0, 1) : 0;
      if (out > .001) this.foot(s, k, out, open, .57, .33, -.09, .10, .42, V1.set(k * 1.1, .25, -.8)); else if (stand > .001) this.foot(s, k, stand, open, .285, .040, .225, .10, .05, V1.set(k * .45, .1, -1));
    });
  }

  /** A foot off its peg, on its way to a place beside the bike. On the brakes the inside leg hangs out in the wind, as racers do; standing still the left one reaches for the road. */
  foot(s, k, on, open, x, y, z, lift, turn, pole) {
    const p = this.bones.p, r = this.bones.rest, ball = r['ball' + s]; E.set(.10 * open * (1 - on) - .10 * on, -k * (.55 * open * (1 - on) + turn * on), k * turn * .4 * on); Q.setFromEuler(E); M.makeRotationFromQuaternion(Q);
    B.set(ball.x + k * .022 * open + (k * x - ball.x) * on, ball.y + (y - ball.y) * on + Math.sin(on * Math.PI) * lift, ball.z + (z - ball.z) * on); A.subVectors(B, p['hip' + s]); const far = A.length(), most = (this.len.thigh + this.len.shin) * .97; if (far > most) B.addScaledVector(A, most / far - 1);
    M.setPosition(A.copy(ball).applyQuaternion(Q).negate().add(B)); this.fixed['foot' + s].copy(M); for (const n of ['ankle', 'ball', 'toe']) p[n + s].copy(r[n + s]).applyMatrix4(M);
    const o = open * (1 - on); A.set(k * mix(.24, 1.15, o), mix(.14, -.22, o), mix(-1, -.62, o)).lerp(pole, on); bend(p['knee' + s], p['hip' + s], p['ankle' + s], this.len.thigh, this.len.shin, A); if (on > .5) this.open[k > 0 ? 0 : 1] = 0;
  }
  /** The head looks where the road goes and stays more level than the bike. */
  head(dt, s, p) {
    const k = v => this.set ? ease(v, dt) : 1; this.look += (clamp(s.turnRate * .42 + s.lean * .22, -.85, .85) - this.look) * k(5); this.roll += (s.lean * .50 - this.roll) * k(9);
    P.set(s.q[1], s.q[2], s.q[3], s.q[0]).invert(); E.set(-.06 - .05 * this.low, s.yaw + this.look, this.roll); this.headQ.setFromEuler(E).premultiply(P);
    p.head.copy(this.nape).applyQuaternion(this.headQ).add(p.neck); this.eyes.set(0, .012, -.085).applyQuaternion(this.headQ).add(p.head);
  }
  /** Legs are springs too: over a kerb the bike comes up faster than the rider does. */
  bounce(dt, s) { const n = 3, h = dt / n, push = clamp(s.ay, -25, 25); for (let i = 0; i < n; i++) { this.vy += (-push * .5 - this.y * 420 - this.vy * 26) * h; this.y = clamp(this.y + this.vy * h, -.035, .05); } }
}
