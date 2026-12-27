// Engine, clutch, gearbox and the electronics that watch the rear wheel.
import { ENGINE as E, AIDS } from './spec.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, RPM = 30 / Math.PI;

export function torque(rpm) {
  const c = E.curve; if (rpm <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) if (rpm < c[i][0]) { const [a, p] = c[i - 1], [b, q] = c[i]; return p + (q - p) * (rpm - a) / (b - a); }
  return 0;
}

export class Drive {
  constructor() { this.reset(1, 0); }
  reset(gear, wheel) { Object.assign(this, { gear, rpm: Math.max(E.idle, wheel * E.ratios[gear - 1] * RPM), wait: 0, since: 9, cut: 0, lift: 0, hold: 0, grip: 1, auto: true, events: this.events || [] }); this.events.length = 0; }
  get ratio() { return E.ratios[this.gear - 1]; }
  at(gear, wheel) { return wheel * E.ratios[gear - 1] * RPM; }
  shift(d, wheel) {
    const g = this.gear + d; if (this.wait > 0 || g < 1 || g > 6) return false;
    if (d < 0 && this.at(g, wheel) > E.limit) { this.events.push('refuse'); return false; }
    this.gear = g; this.wait = d > 0 ? E.cut : E.blip; this.since = 0; this.events.push(d > 0 ? 'up' : 'down'); return true;
  }
  /** Automatic gears: up near the limit, down early on the brakes, and never in the middle of a slide. */
  think(dt, wheel, hand, brake, lean, slip) {
    this.since += dt; if (!this.auto || this.wait > 0) return;
    const calm = Math.abs(lean) < .9 || hand > .3;
    if (this.at(this.gear, wheel) > E.shift && this.gear < 6 && slip < .2 && this.since > .18) this.shift(1, wheel);
    else if (this.gear > 1 && this.since > (brake > .1 ? .17 : .45) && calm && this.at(this.gear - 1, wheel) < (brake > .1 ? 14200 : hand > .8 ? 13800 : 10500)) this.shift(-1, wheel);
  }
  /** Torque at the rear wheel. hand: how far the throttle is open. s: { wheel, slip, lean, nose, noseRate, light } */
  pull(dt, hand, s) {
    if (this.wait > 0) this.wait -= dt;
    const geared = this.at(this.gear, s.wheel), start = E.idle + hand * 7600, slipping = geared < start && hand > .01;
    const goal = this.wait > 0 ? Math.max(E.idle, geared) : slipping ? Math.max(start, geared) : Math.max(E.idle, geared);
    this.rpm += (goal - this.rpm) * Math.min(1, dt * (slipping ? 14 : 70)); this.clutch = slipping ? 0 : 1;
    // Traction control reads the slip a moment late and allows less of it the further the bike leans. It helps; it does not work miracles.
    const over = s.slip - (s.room ? s.room * .62 : .105 - .045 * Math.min(1, Math.abs(s.lean) / 1.05)); this.cut += (clamp(over * (s.room ? 26 : 9), 0, s.room ? .97 : .85) * AIDS.traction - this.cut) * Math.min(1, dt * 22);
    // Wheelie control watches how much weight the front wheel still carries, and wants more of it the further the bike leans.
    const wish = 170 + 620 * Math.min(1, Math.abs(s.lean)), short = (wish - s.front) / wish; this.hold = clamp((this.hold || 0) + dt * (short > 0 ? 3.2 : 1.6) * short, 0, .8);
    const up = clamp(this.hold + short * .28 + (s.front < 60 ? clamp(s.nose * 5 + s.noseRate * .55, 0, .9) : 0), 0, .95); this.lift += (up * AIDS.wheelie - this.lift) * Math.min(1, dt * 40);
    if (this.wait > 0) return 0;
    const drag = clamp(1.7 + s.slip * 14, .05, 1) * this.clutch * (E.drag[0] + (E.drag[1] - E.drag[0]) * Math.min(1, this.rpm / E.limit)) * (geared < 4200 ? Math.max(0, geared / 4200) : 1);
    const t = geared > E.limit ? -drag : hand * torque(this.rpm) * (1 - Math.max(this.cut, this.lift)) - drag * (1 - hand);
    return t * this.ratio * E.eff;
  }
  /** What the spinning engine adds to the wheel's own inertia. */
  get drum() { return this.wait > 0 || !this.clutch ? 0 : E.inertia * this.ratio * this.ratio * .5; }
}
