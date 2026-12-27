// One rider's outing: the bike, the stopwatch, and what happens after a fall. No picture and no page in here, so it can be tested.
import { KERB } from '../circuit/track.js';
export const RESTART = 14;   // m/s when put back on the road
export class Ride {
  /** on: { fall(why), wall(speed), back(), line(what) }. body: the rider off the bike, with .on, .still and .step(dt). */
  constructor(bike, body, laps, on = {}) { this.bike = bike; this.body = body; this.laps = laps; this.on = on; this.clear(); }
  clear() { this.t = 0; this.out = 0; this.stuck = 0; this.wait = 0; this.let = false; }
  step(dt, input) {
    const b = this.bike, T = b.T; this.t += dt; b.step(dt, input); this.body.step(dt);
    for (const e of b.events) { if (e === 'fall') this.on.fall?.(b.why); else if (e === 'wall') this.on.wall?.(b.hit); } b.events.length = 0;
    const what = this.laps.step(dt, b.p.s); if (what) this.on.line?.(what);
    // Cutting over the grass: that lap counts no more as a best one.
    const over = Math.abs(b.p.lat) - (b.p.lat > 0 ? b.p.wR : b.p.wL) > KERB + .5; this.out = over ? this.out + dt : 0; if (this.out > .6) this.laps.spoil();
    if (!b.down) { this.wait = 0; this.stuck = b.v < 2 && b.w[1].surf > 1 ? this.stuck + dt : 0; return; }
    if (input.throttle < .1) this.let = true; this.wait += dt; const lies = this.body.still > .5 && Math.hypot(b.vx, b.vz) < 1.5, asked = this.let && input.throttle > .4 && this.wait > 1.3;
    if (!this.gone && ((lies && this.wait > 2.4) || this.wait > 7 || asked)) { this.gone = true; this.on.back?.(); }
  }
  /** Back on the line, rolling, at the place where it happened. The clock has not stopped. */
  back() { const b = this.bike, T = b.T, s = b.p.s; b.place(s, T.at(T.line, s), RESTART); this.gone = false; this.wait = this.stuck = this.out = 0; this.let = false; }
}
