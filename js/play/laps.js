// The stopwatch: laps, three sectors, and how each compares with the best so far.
export class Laps {
  /** best: { lap, parts } from earlier rides, or nothing. */
  constructor(track, best) { this.T = track; this.best = best?.lap ? { lap: best.lap, parts: [...best.parts] } : { lap: 0, parts: [0, 0, 0] }; this.reset(); }
  reset() { Object.assign(this, { n: 0, t: 0, part: 0, parts: [0, 0, 0], from: 0, last: 0, gap: null, on: false, clean: true, s: null, far: 0 }); }
  /** s: place along the lap, m. Returns 'part', 'lap' or 'start' at a line, otherwise ''. */
  step(dt, s) {
    const L = this.T.length, was = this.s ?? s; let d = s - was; if (d < -L / 2) d += L; else if (d > L / 2) d -= L; this.s = s; if (this.on) this.t += dt;
    if (d <= 0) { this.far = Math.min(0, this.far + d); return ''; } if (this.far < 0) { this.far += d; if (this.far < 0) return ''; d = this.far; this.far = 0; }   // whoever rolls back must first make up the ground
    const line = was + d >= L, cut = (this.part + 1) * L / 3, early = dt * Math.min(1, (line ? was + d - L : was + d - cut) / (d || 1));
    if (line) {
      if (!this.on || this.part !== 2) { this.open(0, early); this.on = true; return 'start'; }
      const t = this.t - early; this.close(t); this.last = t; const b = this.best; this.record = this.clean && (!b.lap || t < b.lap); this.gap = b.lap ? t - b.lap : null; if (this.record) b.lap = t; this.n++; this.open(0, early); return 'lap';
    }
    if (this.on && this.part < 2 && was < cut && was + d >= cut) { this.close(this.t - early); this.part++; return 'part'; } return '';
  }
  open(part, t) { this.part = part; this.t = t; this.from = 0; this.parts = [0, 0, 0]; this.clean = true; }
  close(t) { const i = this.part, p = t - this.from, b = this.best.parts; this.from = t; this.parts[i] = p; this.gapPart = b[i] ? p - b[i] : null; this.lastPart = i; if (this.clean && (!b[i] || p < b[i])) b[i] = p; }
  /** The lap no longer counts as a best one: the bike was put back on the road. */
  spoil() { this.clean = false; }
}
/** 1:43.207 */
export const clockText = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${(Math.floor(s * 1000 + 1e-6) / 1000).toFixed(3)}`; };
export const gapText = g => (g < 0 ? '−' : '+') + Math.abs(g).toFixed(3);
