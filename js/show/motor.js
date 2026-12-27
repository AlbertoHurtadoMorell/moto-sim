// The engine's voice, worked out one combustion at a time. Runs in the browser's sound thread; in Node it can be measured.
// Four cylinders, crank pins a quarter turn apart: the gaps between combustions are 270, 180, 90 and 180 degrees. That unevenness is the growl.
const FIRE = [0, .375, .625, .75], PIPE = [0, 1, 1, 0], TAU = Math.PI * 2;

/** A ringing part of the exhaust or the airbox: f Hz, q how long it rings. */
class Ring {
  constructor(sr, f, q, gain) { const w = TAU * f / sr, a = Math.sin(w) / (2 * q); this.b = a / (1 + a) * gain; this.a1 = -2 * Math.cos(w) / (1 + a); this.a2 = (1 - a) / (1 + a); this.x1 = this.x2 = this.y1 = this.y2 = 0; }
  run(x) { const y = this.b * (x - this.x2) - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
/** One exhaust pipe: a pulse runs to the open end, comes back upside down and duller, and meets the next one. */
class Pipe {
  constructor(sr, sec, back) { this.d = new Float32Array(Math.round(sr * sec)); this.i = 0; this.back = back; this.dull = 0; }
  run(x) { const y = this.d[this.i]; this.dull += (y - this.dull) * .42; this.d[this.i] = x - this.dull * this.back; this.i = (this.i + 1) % this.d.length; return x + y * .38; }
}

export class Motor {
  constructor(sr) {
    this.sr = sr; this.turn = 0; this.rpm = 3000; this.gas = 0; this.cyl = FIRE.map(() => ({ t: 9, a: 0 })); this.last = 0; this.pipes = [new Pipe(sr, .00310, .50), new Pipe(sr, .00365, .50)];
    this.rings = [new Ring(sr, 118, .8, 2.6), new Ring(sr, 290, .9, 2.3), new Ring(sr, 780, 1.1, 1.5), new Ring(sr, 1700, 1.2, 2.1), new Ring(sr, 3300, 1.1, 2.3), new Ring(sr, 6200, 1, 1.4)]; this.air = new Ring(sr, 620, 1.6, 1); this.low = 0; this.hiss = 0; this.dc = 0; this.pop = 0; this.whine = 0; this.seed = 1;
  }
  noise() { this.seed = this.seed * 16807 % 2147483647; return this.seed / 1073741824 - 1; }
  /** Fills out with sound at these revs and this much gas, reached smoothly within the block. */
  render(out, rpm, gas) {
    const n = out.length, sr = this.sr, dr = (rpm - this.rpm) / n, dg = (gas - this.gas) / n;
    for (let i = 0; i < n; i++) {
      this.rpm += dr; this.gas += dg; const r = this.rpm, g = this.gas, before = this.turn; this.turn += r / 120 / sr; const wrap = this.turn >= 1; if (wrap) this.turn -= 1;
      // A valve opens: a sharp push of hot gas. Off the gas it is weak, and now and then unburnt fuel goes off in the pipe.
      for (let c = 0; c < 4; c++) { const f = FIRE[c]; if (wrap ? f > before || f <= this.turn : f > before && f <= this.turn) { const q = this.cyl[c]; q.t = 0; q.a = (.34 + .66 * g) * (1 + this.noise() * (.07 + .10 * (1 - g))); if (g < .06 && r > 7500 && this.noise() > .93) q.a += .9; } }
      const rise = .00005 + .42 / r, exhaust = [0, 0], step = 1 / sr; let rush = 0;
      for (let c = 0; c < 4; c++) { const q = this.cyl[c]; q.t += step; const x = q.t / rise; if (x < 26) { const e = x * Math.exp(1 - x); exhaust[PIPE[c]] += q.a * (e - .34 * Math.exp(-x * .16) * (x > 1 ? 1 : x)); rush += q.a * Math.exp(-x * .16); } }
      const w = this.noise(); this.hiss += (w - this.hiss) * .55; const dirt = this.hiss * rush * (.16 + .30 * g); let e = this.pipes[0].run(exhaust[0] + dirt) + this.pipes[1].run(exhaust[1] + dirt * .8);
      let y = e * .42; for (const k of this.rings) y += k.run(e); y += this.air.run(rush * .35 + this.hiss * .3) * g * .9;
      this.whine += r / 60 * 17.4 / sr; if (this.whine > 1) this.whine -= 1; y += Math.sin(this.whine * TAU) * .018 * (.4 + g);
      this.dc += (y - this.dc) * (TAU * 38 / sr); y -= this.dc; const drive = 1.1 + 1.3 * g; out[i] = Math.tanh(y * drive * .50) * .8;
    }
    return out;
  }
}
if (typeof registerProcessor === 'function') registerProcessor('motor', class extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'rpm', defaultValue: 3000, minValue: 500, maxValue: 20000, automationRate: 'k-rate' }, { name: 'gas', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }]; }
  constructor() { super(); this.m = new Motor(sampleRate); }
  process(_, out, p) { this.m.render(out[0][0], p.rpm[0], p.gas[0]); return true; }
});
