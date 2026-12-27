// The rider's hands and body. The player asks for a lean; this rider gets the bike there the only way there is: by turning the bars, briefly the wrong way, and letting the tyres push the wheels out from under it.
// Nothing here moves the bike. It only decides where the bars point, how the brakes are shared and where the body sits.
import { HELP, RIDER, SPEC, WHEEL } from './spec.js';
import { ask } from './tyre.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = (r, dt) => 1 - Math.exp(-r * dt);

export const TUNE = { k: 4.4, d: 2.6, p: 16, y: 280 };
export class Hands {
  constructor() { this.reset(); }
  reset() { Object.assign(this, { goal: 0, gas: 0, brake: 0, x: 0, y: 0, z: 0, tuck: 0, front: 0, rear: 0, full: false, ease: 1, save: 0, pace: 0, calm: 0, edge: 0 }); }

  /** b.help: 0 none, 1 a little, 2 more. See HELP in spec.js.
      Once a step: what the player asks, turned into what a body can do in that time. */
  feel(dt, input, b) {
    const help = HELP[b.help ?? 1], v = Math.max(0, b.v), [f, r] = b.w, loose = f.surf > 1 || r.surf > 1 ;
    this.calm = Math.max(0, this.calm - dt / 1.6);                      // just put back on the road: the first moments are gentle
    // No rider lies down on grass: there the ground decides how far.
    let most = help.lean * clamp(.30 + v / 17, 0, 1) * (1 - .6 * this.calm); this.edge += ((loose ? 1 : b.edge ? .8 : 0) - this.edge) * ease(loose ? 14 : b.edge ? 7 : 4, dt); if (most > help.grass) most += (help.grass - most) * this.edge;
    const to = -clamp(input.steer, -1, 1) * most, gap = to - this.goal, back = gap * this.goal < 0 ? (1.35 + .9 * this.edge) : 1;   // stick right is a lean to the right, which counts as negative
    // A body moves over; it does not jump over. Standing the bike up goes a little quicker than laying it down.
    this.pace += (clamp(gap * help.soft * (back > 1 ? 1 + .6 * this.edge : 1), -help.pace * back, help.pace * back) - this.pace) * ease(14, dt); this.goal += this.pace * dt;
    // Feeling a tyre let go, the rider picks the bike up a little. It buys a moment, no more.
    const lost = clamp((Math.max(f.slip, r.slip * .95) - .85) * 1.6, 0, 1) * (Math.abs(b.lean) > .35 ? 1 : 0); this.save += (lost - this.save) * ease(lost > this.save ? 9 : 3, dt); this.goal *= 1 - RIDER.save * help.save * this.save * dt * 9;
    this.gas += clamp((input.brake > .03 ? 0 : input.throttle * (1 - .5 * this.save * help.save) * (1 - .6 * this.calm) * (1 - .4 * this.edge)) - this.gas, -12 * dt, 4.6 * dt);
    this.brake += clamp(input.brake - this.brake, -14 * dt, 7.5 * dt);
    // One lever, shared by an experienced hand: most of it in front while upright, less in front the further the bike leans.
    const lean = Math.min(1, Math.abs(b.lean) / 1.05), k = this.brake, up = clamp(b.stop * 6 - .3, 0, 1); this.ease += (1 - .75 * up - this.ease) * ease(b.stop > .05 ? 16 : 5, dt);
    this.front = k * (1 - .42 * lean * lean) * this.ease; this.rear = Math.min(1, k * (.55 + .5 * lean)) * clamp(b.w[1].load / 700, .06, 1) * clamp(1.6 + b.w[1].kappa * 9, .1, 1);
    // The body: inside of the corner, back on the brakes, forward and low on the gas.
    const go = ease(RIDER.move, dt), side = clamp(b.lean / 1.0 * .7 + this.goal / 1.0 * .45, -1, 1);
    this.x += (-side * RIDER.hang - this.x) * go; const tuck = v > 38 && k < .05 && Math.abs(this.goal) < .22 && this.gas > .5 ? 1 : 0; this.tuck += (tuck - this.tuck) * ease(tuck ? 3 : 7, dt);
    this.z += (k * RIDER.back - this.gas * (.35 + .65 * this.tuck) * RIDER.fore - this.z) * go; this.y += (-(Math.abs(side) + this.tuck) * RIDER.drop - this.y) * go;
  }

  /** Many times a step: the rate at which the bars turn. q: what the bike feels, see bike.js. */
  steer(q) {
    const most = clamp(3.0 - q.v * .017, 1.5, 2.45), off = this.goal - q.lean, rate = Math.sign(off) * Math.min(most, Math.abs(off) * TUNE.k, Math.sqrt(2 * TUNE.d * Math.abs(off))), acc = clamp((rate - q.leanRate) * TUNE.p, -15, 15);
    // Sideways push that gives this roll: weight tips the bike in, the tyres push it up, the spinning wheels resist.
    const need = clamp((q.load * q.over - q.roll * acc + q.gyro) / Math.max(.18, q.tall), -2 * q.load, 2 * q.load), turn = need / (q.mass * Math.max(q.v, 4));
    const front = need - q.rearPush + TUNE.y * (turn - q.turn), a = ask(WHEEL.f, front / Math.max(q.frontLoad, 120), q.frontSlip, q.frontLean, q.frontGrip); this.full = a.full && q.v > 8;
    const flat = Math.max(.3, Math.cos(q.lean)) / Math.cos(SPEC.caster), fast = clamp((q.frontLoad / 300), 0, 1) * (a.alpha - q.frontAlpha) * flat * 62;
    // Walking pace: steer like anybody would, by where the bike should go.
    const bend = clamp(9.81 * Math.tan(clamp(this.goal, -.9, .9)) / Math.max(q.v * q.v, 9), -.22, .22), slow = (Math.atan(bend * (SPEC.front + SPEC.rear)) - q.bar) * 9, w = clamp((q.v - 4) / 4, 0, 1);
    return clamp(slow + (fast - slow) * w, -RIDER.bar, RIDER.bar);
  }
}
