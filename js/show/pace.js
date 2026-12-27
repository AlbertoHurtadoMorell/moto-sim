// How good the picture can be on this phone, found out while driving, and a record of how it really ran. No drawing in here, so it can be tested with invented phones.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/** From best to lightest: which kind of picture, and how finely it is drawn. "fine" needs no programs that "medium" has not already prepared, so a phone can step up in the middle of a lap without a stutter. */
export const LADDER = {
  desk: [['high', 1], ['high', .84], ['medium', 1], ['medium', .85], ['medium', .72], ['low', 1], ['low', .84], ['low', .7]],
  phone: [['fine', 1.25], ['fine', 1], ['medium', 1], ['medium', .85], ['medium', .72], ['low', 1], ['low', .84], ['low', .7]] };

/** Watches how long pictures take and why. If the drawing is too much, it is drawn less finely. If the thinking is too much, there is less to think about.
    If neither helps, nothing is taken away for nothing. A phone saving battery draws thirty pictures a second whatever we do: that becomes the new beat. */
export class Pace {
  /** set(k): use step k of the ladder. thin(n): 0 everything, 1 and 2 less to work out per picture. */
  constructor({ phone, set, thin }) { this.steps = LADDER[phone ? 'phone' : 'desk']; this.phone = phone; this.put = set; this.lean = thin; this.k = phone ? 2 : 0; this.floor = 0; this.reset(); }
  reset() { Object.assign(this, { t: 0, n: 0, c: 0, good: 0, wait: 8, skip: 0, slow: 0, tried: null, idle: 0, up: 0, top: 0, missed: 0, saver: false, thinned: 0, cuts: 0, avg: 0, cpu: 0, why: '' }); this.lean(0); }
  /** Begins a drive at step k. */
  start(k, top = 0) { this.reset(); this.top = top; this.go(Math.max(this.floor, k ?? this.k)); }
  go(k) { this.k = clamp(k, 0, this.steps.length - 1); this.put(this.k); this.skip = .6; }
  /** calm: no first lap in traffic, so a finer picture may be tried. d: milliseconds since the last picture. cpu: how many of them the game itself was working. */
  tick(d, cpu, auto = true, calm = true) {
    if (d <= 0 || d > 4000 || (this.skip -= Math.min(d, 100) / 1000) > 0) return;
    // Drowning: seven pictures a second or fewer. Cut hard and at once, whatever the setting says, before the browser gives up on the page.
    this.slow = d > 140 ? this.slow + 1 : 0; if (this.slow >= 3) { this.slow = 0; this.t = this.n = this.c = this.good = 0; if (this.k < this.steps.length - 1) { this.why = 'drowning'; this.cuts++; this.go(this.k + 2); this.floor = Math.max(this.floor, 2); } return; }
    if (!auto || d > 250) return; this.t += d; this.c += cpu; this.n++; if (this.t < 2000) return;
    const avg = this.avg = this.t / this.n, work = this.cpu = this.c / this.n, last = this.steps.length - 1; this.t = this.n = this.c = 0; if (this.saver && avg < 27) this.saver = false; const late = avg > (this.saver ? 39 : this.up || this.k < 2 ? 17.8 : 18.8);
    if (!late) { this.tried = null; this.idle = 0; this.good += 2; if (calm && this.good >= this.wait && this.k > Math.max(this.floor, this.top, this.saver ? 2 : 0)) { this.good = 0; this.up = 1; this.go(this.k - 1); } else if (this.good > 20) this.up = 0; return; }
    this.good = 0; if (this.up) { this.up = 0; this.wait = Math.min(120, this.wait * 2.5); this.missed++; this.top = this.k + 1; this.learnt?.(this.top); this.go(this.k + 1); return; }   // a step up that did not hold is not tried again until several drives have gone well
    // The game's own work fills the time: a coarser picture would change nothing.
    // Screens show pictures on fixed beats, so work that just misses one waits for the next: judged by the beat it needs, not by its share of the time.
    if (work > 14 || (work > 12.5 && work > avg * .62)) { const beat = Math.ceil((work + 1.5) / 16.67) * 16.67; if (this.thinned < 2) { this.why = 'work'; this.lean(++this.thinned); this.skip = .6; return; } if (avg < beat * 1.1) { this.why = 'work'; this.tried = null; return; } }
    // Did the last cut help? Twice for nothing, and the picture is put back.
    if (this.tried && avg > this.tried.avg * .94) { if (++this.idle >= 2) { const { k } = this.tried; this.tried = null; this.idle = 0; if (avg > 30 && avg < 36.5) { this.saver = true; this.why = 'battery saver'; } else if (this.thinned < 2) { this.why = 'work'; this.lean(++this.thinned); } else this.floor = Math.min(this.floor, k); this.wait = Math.max(this.wait, 40); this.go(k); return; } }
    else this.tried = { avg, k: this.k }; this.tried ??= { avg, k: this.k };
    if (this.k < last) { this.why = 'picture'; this.cuts++; this.go(this.k + (avg > 30 && !this.saver ? 2 : 1)); } else if (this.thinned < 2) this.lean(++this.thinned);
  }
}

/** How the last drive ran, in numbers that fit on one screenshot. */
export class Meter {
  constructor() { this.clear(); }
  clear() { this.h = new Uint32Array(120); this.n = 0; this.worst = 0; this.cpu = 0; this.sum = 0; }
  add(d, cpu) { if (d <= 0 || d > 2000) return; this.h[Math.min(119, Math.round(d))]++; this.n++; this.sum += d; this.cpu += cpu; if (d > this.worst) this.worst = d; }
  part(q) { let a = 0; for (let i = 0; i < 120; i++) if ((a += this.h[i]) >= this.n * q) return i; return 0; }
  /** Nothing to say about less than ten seconds. */
  sum10() { return this.sum < 10000 ? null : { fps: +(1000 * this.n / this.sum).toFixed(1), mid: this.part(.5), p99: this.part(.99), worst: Math.round(this.worst), work: +(this.cpu / this.n).toFixed(1), secs: Math.round(this.sum / 1000) }; }
}
