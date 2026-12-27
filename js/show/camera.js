// The eyes. Behind the bike: a camera on a spring that leans a little, falls back under gas and closes in under brakes.
// In the helmet: the rider's own head, which stays more level than the bike and looks into the corner.
import * as THREE from '../../lib/three.module.min.js';
const V = () => new THREE.Vector3(), clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = (r, dt) => 1 - Math.exp(-r * dt);
const UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4();

export class Camera {
  constructor(T) { this.T = T; this.kind = 'chase'; this.p = V(); this.at = V(); this.q = new THREE.Quaternion(); this.a = V(); this.b = V(); this.r = V(); this.f = V(); this.u = V(); this.quake = V(); this.o = T.proj(); this.reset(); }
  /** i: the sample of the circuit to start looking from. */
  reset(i = 0) { this.hint = i; this.set = false; Object.assign(this, { roll: 0, dist: 3.3, yaw: 0, look: 0, fov: 55, t: 0, shock: 0, dive: 0, lift: 0 }); }
  /** A jolt: kerbs, a bad landing, a fall. */
  hit(k) { this.shock = Math.min(1.6, this.shock + k); }

  /** s: the blended Pose. head: where the rider's eyes are, or null. Returns what View.draw wants. */
  update(dt, s, head, still = 1, focus = null) {
    this.t += dt; const w = this.w ??= V(); this.off = focus ? Math.min(1, (this.off || 0) + dt * 1.6) : 0; w.set(s.x, s.y, s.z); if (focus) w.lerp(focus, this.off * this.off * (3 - 2 * this.off) * .8); if (!this.set) { this.yaw = s.yaw; this.floor = null; }
    const fast = clamp(s.v / 90, 0, 1), long = clamp(-(s.ax * Math.sin(s.yaw) + s.az * Math.cos(s.yaw)) / 11, -1.4, 1.2), rough = (s.fsurf > 1 || s.rsurf > 1 ? .5 : s.fsurf === 1 || s.rsurf === 1 ? .16 : 0) * clamp(s.v / 25, 0, 1), loose = clamp(Math.max(s.fslip - .85, s.rslip - .9) * 1.2, 0, 1) * clamp(s.v / 12, 0, 1);
    this.shock *= Math.exp(-dt * 5); const k = (.12 * fast * fast + rough + loose * .55 + this.shock) * still, t = this.t; this.quake.set(Math.sin(t * 61) + Math.sin(t * 97 + 1), Math.sin(t * 73 + 2) + Math.sin(t * 113), Math.sin(t * 53 + 4) + Math.sin(t * 87)).multiplyScalar(k * .5);
    const out = this.kind === 'helmet' && head && !s.down ? this.helmet(dt, s, head, fast, long) : this.chase(dt, s, fast, long); this.set = true; return out;
  }

  chase(dt, s, fast, long) {
    // Behind where the bike is going, not where it points, so that a slide is seen as a slide.
    const go = Math.hypot(s.vx, s.vz) > 4 ? Math.atan2(-s.vx, -s.vz) : s.yaw, turn = d => d - Math.round(d / 6.2831853) * 6.2831853; let to = s.yaw + turn(go - s.yaw) * (s.down ? .2 : .65) + clamp(s.turnRate * .10, -.14, .14);
    const lag = this.set ? ease(s.down ? 1.4 : 7.5, dt) : 1; this.yaw += turn(to - this.yaw) * lag;
    this.roll += ((s.down ? 0 : s.lean * .27) - this.roll) * (this.set ? ease(5, dt) : 1); this.dist += (3.05 + .55 * fast + .42 * long + (s.down ? 1.6 : 0) - this.dist) * (this.set ? ease(3.4, dt) : 1);
    this.dive += (long - this.dive) * ease(5, dt); const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), side = clamp(s.lean * .34, -.4, .4);
    // The arm swings to the outside of the lean, so the inside of the corner stays in view.
    const x = this.w.x + sn * this.dist + cs * side, z = this.w.z + cs * this.dist - sn * side, g = this.ground(x, z), h = 1.16 + .10 * fast + (s.down ? .7 : 0);
    const y = Math.max(g + .55, this.w.y - .62 + h); this.floor = this.floor === null || !this.set ? y : this.floor + (y - this.floor) * ease(11, dt); this.p.set(x, this.floor, z);
    const far = s.down ? 0 : 5 + 5 * fast; this.look += (clamp(s.turnRate * .30, -.30, .30) - this.look) * ease(4, dt); this.at.set(this.w.x - Math.sin(s.yaw + this.look * .5) * far, this.w.y + (s.down ? -.3 : .42 - .16 * this.dive * .5), this.w.z - Math.cos(s.yaw + this.look * .5) * far);
    this.fov += (54 + 15 * fast * fast + 3 * clamp(long, 0, 1) - this.fov) * (this.set ? ease(3, dt) : 1); return this.aim(this.at, this.roll, .06, .25, 0);
  }

  helmet(dt, s, head, fast, long) {
    this.p.copy(head); const level = .52; this.roll += (s.lean * level - this.roll) * (this.set ? ease(9, dt) : 1); this.look += (clamp(s.turnRate * .24, -.30, .30) - this.look) * (this.set ? ease(3.6, dt) : 1); this.dive += (long - this.dive) * ease(6, dt);
    const go = s.yaw + this.look + s.slide * .5; this.at.set(this.p.x - Math.sin(go) * 10, this.p.y - 4.0 - 2.1 * s.brake - .22 * clamp(-this.dive, 0, 1.2) + s.tuck * .3 + this.slope(s) * 10, this.p.z - Math.cos(go) * 10);
    this.p.addScaledVector(this.f.copy(this.p).sub(this.at).normalize(), .22); this.p.y += .045; this.fov += (80 + 6 * fast * fast - this.fov) * (this.set ? ease(3, dt) : 1); return this.aim(this.at, this.roll, .012, .27, .35);
  }
  /** Rise of the road where the bike is heading. */
  slope(s) { const h = Math.hypot(s.vx, s.vz); this.rise = (this.rise || 0) * .9 + (h > 6 ? clamp(s.vy / h, -.2, .2) : 0) * .1; return this.rise; }
  ground(x, z) { const { T, o } = this; T.project(x, z, this.hint, o); this.hint = o.i; return T.ground(x, z, o) ?? o.y; }
  aim(at, roll, shake, near, own) {
    const q = this.quake; this.f.copy(at).sub(this.p).normalize(); this.p.x += q.x * shake; this.p.y += q.y * shake; M.lookAt(this.p, this.r.copy(this.p).add(this.f), UP); this.q.setFromRotationMatrix(M);
    this.q.multiply(Q.setFromAxisAngle(Z, roll + q.z * .006)); this.q.multiply(Q.setFromAxisAngle(X, q.y * .004)); return { p: this.p, q: this.q, fov: this.fov, near, own };
  }
}
const Q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0);
