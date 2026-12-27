// A computer rider. It uses the same bike and the same hands as the player: it only says how far to lean, how much gas and how much brake.
// A bike needs a while to lean, so everything is decided for where the bike will be by then.
import { HELP } from '../bike/spec.js';
import { G } from '../circuit/track.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const FAT = 1.0;                                                    // wide tyres ask for more lean than thin ones, hanging off for less: together they cancel out

/** What this bike can do, for working out how fast each metre of the circuit can be taken. share: how much of the grip to use. */
export const able = share => ({ mu: 1.40 * share, mass: 242, lift: .05, drag: .245, power: 198e3, vmax: 98, flip: 5 });

export class Pilot {
  /** line: metres right of the middle, one for every sample of the circuit. */
  constructor(track, line, share = .9) {
    this.T = track; this.line = line;
    const keep = track.line; track.line = line; this.v = track.speedProfile(able(share), 1, .60).v; track.line = keep;
    this.draw();
  }

  /** The line as points on the ground, with its direction and its bend. */
  draw() {
    const T = this.T, n = T.N, q = {}, X = new Float64Array(n), Z = new Float64Array(n), k = new Float64Array(n), W = 4;
    for (let i = 0; i < n; i++) { T.pos(i * T.h, this.line[i], q); X[i] = q.x; Z[i] = q.z; }
    for (let i = 0; i < n; i++) {
      const a = (i - W + n) % n, b = (i + W) % n, ax = X[i] - X[a], az = Z[i] - Z[a], bx = X[b] - X[i], bz = Z[b] - Z[i], la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
      k[i] = Math.asin(clamp((ax * bz - az * bx) / (la * lb), -1, 1)) / ((la + lb) / 2);                             // positive: bends to the right
    }
    this.X = X; this.Z = Z; this.k = new Float64Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let j = -5; j <= 5; j++) s += k[(i + j + n) % n]; this.k[i] = s / 11; }
  }

  ride(b, out = {}) {
    const T = this.T, n = T.N, v = Math.max(b.v, 3), s = b.p.s, late = .40, at = d => Math.floor((s + d) / T.h + n) % n;
    const i = at(0), j = (i + 2) % n, tx = this.X[j] - this.X[i], tz = this.Z[j] - this.Z[i], l = Math.hypot(tx, tz) || 1, ux = tx / l, uz = tz / l;
    const off = -(b.x - this.X[i]) * uz + (b.z - this.Z[i]) * ux, slip = -b.vx * uz + b.vz * ux;                      // how far right of the line, and how fast that grows
    const now = v * v * this.k[at(v * late * .5)], pull = -G * Math.tan(b.lean) / FAT - now;                          // sideways pull the bike has now, beyond what the line needs
    const e = off + slip * late + pull * late * late / 2, r = slip + pull * late, soon = Math.min(v + 2, Math.max(4, v + this.v[at(v * late)] - this.v[at(0)])), want = soon * soon * this.k[at((v + soon) / 2 * late)] - 1.4 * e - 2.2 * r;
    out.steer = clamp(Math.atan(FAT * want / G) / HELP[b.help ?? 1].lean, -1, 1);
    const goal = this.v[at(v * .10)], next = this.v[at(v * .55)], gap = goal - v, turn = Math.min(1, Math.abs(b.lean) / 1.02);
    out.throttle = gap > 0 && next > v - 3 ? clamp(.12 + gap * .35, 0, 1 - .72 * turn * turn) : 0;
    out.brake = gap < -.4 ? clamp(-gap * .22, 0, 1 - .8 * turn) : 0; return out;
  }
}
