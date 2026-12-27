// The rider's hands and body. The player asks for a lean; this rider gets the bike there the only way there is: by turning the bars, briefly the wrong way, and letting the tyres push the wheels out from under it.
// Nothing here moves the bike. It only decides where the bars point, how the brakes are shared and where the body sits.
import { RIDER, SPEC, WHEEL } from './spec.js';
import { ask } from './tyre.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = (r, dt) => 1 - Math.exp(-r * dt);

/** How much of the brake and gas is held back at full lean: none, a little, more. */
const CARE = [0, .4, .7];
export const TUNE = { k: 4.4, d: 2.6, p: 16, y: 280 };
export class Hands {
  constructor() { this.reset(); }
  reset() { Object.assign(this, { goal: 0, gas: 0, brake: 0, x: 0, y: 0, z: 0, tuck: 0, front: 0, rear: 0, full: false, ease: 1, save: 0 }); }

  /** b.help: 0 none, 1 a little, 2 more: picks up a sliding bike, and holds back brake and gas while leaning.
      Once a step: what the player asks, turned into what a body can do in that time. */
  feel(dt, input, b) {
    const help = b.help ?? 1, care = CARE[help] * Math.min(1, (b.lean / 1.1) ** 2), v = Math.max(0, b.v), most = RIDER.lean * (help === 2 ? .96 : 1) * clamp(.30 + v / 17, 0, 1), to = -clamp(input.steer, -1, 1) * most;   // stick right is a lean to the right, which counts as negative
    this.goal += clamp(to - this.goal, -7 * dt, 7 * dt) ; this.goal = this.goal + (to - this.goal) * ease(9, dt);
    // Feeling a tyre let go, the rider picks the bike up a little. It buys a moment, no more.
    const lost = clamp((Math.max(b.w[0].slip, b.w[1].slip * .95) - .85) * 1.6, 0, 1) * (Math.abs(b.lean) > .35 ? 1 : 0); this.save += (lost - this.save) * ease(lost > this.save ? 9 : 3, dt); this.goal *= 1 - RIDER.save * [0, .6, 1][help] * this.save * dt * 9;
    this.gas += clamp((input.brake > .03 ? 0 : input.throttle * (1 - .5 * this.save) * (1 - .55 * care)) - this.gas, -12 * dt, 4.6 * dt);
    this.brake += clamp(input.brake * (1 - .82 * care) - this.brake, -14 * dt, 7.5 * dt);
    // One lever, shared by an experienced hand: most of it in front while upright, less in front the further the bike leans.
    const lean = Math.min(1, Math.abs(b.lean) / 1.05), k = this.brake, up = clamp(b.stop * 6 - .3, 0, 1); this.ease += (1 - .75 * up - this.ease) * ease(b.stop > .05 ? 16 : 5, dt);
    this.front = k * (1 - .42 * lean * lean) * this.ease; this.rear = Math.min(1, k * (.55 + .5 * lean)) * clamp(b.w[1].load / 700, .06, 1) * clamp(1.6 + b.w[1].kappa * 9, .1, 1);
    // The body: inside of the corner, back on the brakes, forward and low on the gas.
    const r = ease(RIDER.move, dt), side = clamp(b.lean / 1.0 * .7 + this.goal / 1.0 * .45, -1, 1);
    this.x += (-side * RIDER.hang - this.x) * r; const tuck = v > 38 && k < .05 && Math.abs(this.goal) < .22 && this.gas > .5 ? 1 : 0; this.tuck += (tuck - this.tuck) * ease(tuck ? 3 : 7, dt);
    this.z += (k * RIDER.back - this.gas * (.35 + .65 * this.tuck) * RIDER.fore - this.z) * r; this.y += (-(Math.abs(side) + this.tuck) * RIDER.drop - this.y) * r;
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
