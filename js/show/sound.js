// All sound is made in the browser. The engine is worked out live, see motor.js.
// Sliding, wind and scraping are noise in the right place: they are how the rider hears that a tyre is about to go.
const SR = 44100, TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, rnd = () => Math.random() - .5;

function level(d, to = .9) { let m = 1e-6; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= to / m; return d; }
function noise(sec, soft = 0) { const n = SR * sec | 0, d = new Float32Array(n); let y = 0; for (let i = 0; i < n; i++) { y = y * soft + rnd() * 2 * (1 - soft); d[i] = y; } for (let i = 0; i < 2000; i++) { const k = i / 2000; d[i] = d[i] * k + d[n - 2000 + i] * (1 - k); } return level(d.slice(0, n - 2000)); }
function blow(sec, f, fall, dirt) { const n = SR * sec | 0, d = new Float32Array(n); let p = 0, y = 0; for (let i = 0; i < n; i++) { const t = i / SR; p += TAU * f * Math.exp(-t * fall) / SR; y += (rnd() * 2 - y) * .22; d[i] = (Math.sin(p) + y * dirt) * Math.exp(-t * 4.2 / sec) * Math.min(1, i / 60); } return level(d); }

export class Sound {
  constructor() { this.on = true; this.ready = false; }
  /** From a tap: browsers allow no sound before one. */
  wake() { if (this.c) { if (this.on && !this.quiet) this.c.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { this.c = new A({ latencyHint: 'interactive' }); } catch { return; } this.build(); if (this.on) this.c.resume(); }
  sleep(v) { this.quiet = v; if (this.c) v || !this.on ? this.c.suspend() : this.c.resume(); }
  set(on) { this.on = on; if (this.c) on && !this.quiet ? this.c.resume() : this.c.suspend(); }
  buf(d) { const b = this.c.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); return b; }
  loop(d, to, rate = 1) { const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = this.buf(d); s.loop = true; s.playbackRate.value = rate; g.gain.value = 0; s.connect(g).connect(to); s.start(0, Math.random() * s.buffer.duration); return { s, g }; }
  filter(type, f, q, to) { const n = this.c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; }
  build() {
    const c = this.c, out = this.out = c.createGain(), lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 5; lim.attack.value = .004; lim.release.value = .16; out.gain.value = .85; out.connect(lim).connect(c.destination);
    this.tone = this.filter('lowpass', 9000, .4, out); this.motor = c.createGain(); this.motor.gain.value = 0; this.motor.connect(this.tone); this.start(); const white = noise(2.2), dull = noise(2.6, .93);
    this.windF = this.filter('bandpass', 500, .5, out); this.wind = this.loop(white, this.windF); this.slideF = this.filter('bandpass', 1100, 2.6, out); this.slide = this.loop(white, this.slideF, .9); this.rough = this.loop(dull, out, .8); this.scrapeF = this.filter('bandpass', 2600, 1.1, out); this.scrape = this.loop(white, this.scrapeF, 1.1); this.leather = this.loop(dull, out, 1.7);
    this.hits = { fall: this.buf(blow(.6, 95, 5, .9)), wall: this.buf(blow(.8, 70, 4, 1.3)) }; this.ready = true;
  }
  /** The engine runs in the sound thread. A browser that has none stays without an engine. */
  async start() {
    const c = this.c; if (!c.audioWorklet) return; try { await c.audioWorklet.addModule(new URL('./motor.js', import.meta.url).href); this.eng = new AudioWorkletNode(c, 'motor', { numberOfInputs: 0, outputChannelCount: [1] }); this.eng.connect(this.motor); this.rpm = this.eng.parameters.get('rpm'); this.pull = this.eng.parameters.get('gas'); } catch (e) { console.warn('no engine sound', e); }
  }
  hit(name, k = 1) { if (!this.ready || !this.on) return; const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = this.hits[name]; g.gain.value = k; s.connect(g).connect(this.out); s.start(); }
  /** s: the blended Pose. o: { inside, doll } */
  update(s, o) {
    if (!this.ready || this.c.state !== 'running') return; const t = this.c.currentTime, to = (p, v, k = .03) => p.setTargetAtTime(v, t, k), v = Math.abs(s.v), rpm = Math.max(2600, s.rpm * (s.down ? .4 : 1)), pull = clamp(s.gas * 1.2, 0, 1), loud = (o.inside ? .62 : .54) * (.85 + .15 * pull) * (.7 + .3 * clamp(rpm / 14000, 0, 1)) * (s.down ? .4 : 1);
    if (this.eng) { to(this.rpm, rpm, .012); if (!(t < this.cut)) to(this.pull, s.down ? 0 : pull, .025); to(this.motor.gain, loud, .03); }
    to(this.tone.frequency, (o.inside ? 3800 : 6500) + 6500 * pull);
    const f = clamp(v / 92, 0, 1.1); to(this.wind.g.gain, f * f * (o.inside ? .55 - .2 * s.tuck : .26), .08); to(this.windF.frequency, 260 + 900 * f, .1);
    // The tyres speak up before they let go, and louder when they have.
    const soft = s.fsurf > 1 || s.rsurf > 1, slip = Math.max(s.fslip, s.rslip * .95), warn = clamp((slip - .78) / .5, 0, 1) * clamp(v / 9, 0, 1) * (soft ? .15 : 1) * (s.down ? 0 : 1); to(this.slide.g.gain, warn * warn * .5 + warn * .08, .025); to(this.slideF.frequency, 780 + 420 * warn + 4 * v, .04);
    const kerb = s.fsurf === 1 || s.rsurf === 1; to(this.rough.g.gain, clamp(v / 22, 0, 1) * (soft ? .75 : kerb ? .38 : .05), .04); to(this.rough.s.playbackRate, .5 + v * .012 + (kerb ? .5 : 0), .05); to(this.scrape.g.gain, s.down && !soft ? clamp(Math.hypot(s.vx, s.vz) / 26, 0, 1) * .42 : 0, .04); to(this.leather.g.gain, o.doll ? clamp(o.doll.speed / 20, 0, 1) * .4 : 0, .05);
    // A quick shift: the spark is cut for a blink, and the note drops a gear.
    if (this.eng && this.gear !== undefined && this.gear < s.gear && v > 3 && !s.down) { this.cut = t + .05; this.pull.cancelScheduledValues(t); this.pull.setValueAtTime(0, t); this.pull.setTargetAtTime(pull, t + .05, .01); } this.gear = s.gear;
  }
}
