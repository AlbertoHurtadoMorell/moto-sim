// Thumbs, tilt, keyboard, gamepad and a far phone, all reduced to three numbers: steer, throttle, brake.
import { tilt, smooth } from './feel.js';
import { BRAKE, GAS, roll } from './roll.js';

const $ = i => document.getElementById(i), clamp = (v, a, b) => v < a ? a : v > b ? b : v, KIND = { gas: GAS, brk: BRAKE };

export class Input {
  constructor(stage) {
    this.state = { steer: 0, throttle: 0, brake: 0 }; this.stage = stage; this.pt = new Map(); this.keys = {}; this.taps = []; this.active = true; this.useTilt = false; this.sens = 1; this.ksteer = 0; this.since = { gas: 0, brk: 0 };
    this.tilt = null; this.tiltT = -1e9; this.centre = 0; this.gyro = [0, 1, 2].map(() => ({ xx: 0, xy: 0, x: 0 })); this.gyy = 0; this.gt = 0; this.gr = null; this.axis = -1;
    const pad = $('pads'), hard = { passive: false }; this.zones = ['gas', 'brk', 'pad', 'steer'].map(i => $('z-' + i)); this.padEl = $('z-pad'); this.rail = $('rail'); this.knob = $('knob');
    pad.addEventListener('pointerdown', e => { e.preventDefault(); this.down(e); }, hard); addEventListener('pointermove', e => { if (this.pt.has(e.pointerId)) { e.preventDefault(); this.move(e); } }, hard);
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => this.up(e)); for (const n of ['touchstart', 'touchmove', 'contextmenu', 'gesturestart']) pad.addEventListener(n, e => e.preventDefault(), hard);
    const keys = { p: 'pause', escape: 'pause', r: 'back', c: 'camera' };
    addEventListener('keydown', e => { if (!this.active) return; const k = e.key.toLowerCase(); if (k.startsWith('arrow') || k === ' ') e.preventDefault(); if (e.repeat) return; this.keys[k] = 1; if (keys[k]) this.taps.push(keys[k]); });
    addEventListener('keyup', e => { this.keys[e.key.toLowerCase()] = 0; }); addEventListener('blur', () => { this.keys = {}; });
  }
  // ---- thumbs. The stage is turned sideways when the phone is held upright.
  pos(e) { return this.stage.classList.contains('turned') ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY]; }
  hit(e) { for (const z of this.zones) { const r = z.getBoundingClientRect(); if (r.width && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return z.id.slice(2); } return null; }
  down(e) {
    const z = this.hit(e), [x, y] = this.pos(e); if (!z) return; const p = { z, x, y, x0: x, y0: y, t: performance.now() };
    if (z === 'steer') { if ([...this.pt.values()].some(q => q.z === 'steer')) return; this.railAt(x, y); } if (z === 'pad') { p.pad = true; this.side(p); } this.pt.set(e.pointerId, p); this.paint();
  }
  move(e) {
    const p = this.pt.get(e.pointerId); [p.x, p.y] = this.pos(e); if (p.pad) { const was = p.z; this.side(p); if (p.z !== was) { p.t = performance.now(); p.y0 = p.y; this.paint(); } }
    if (p.z !== 'steer') { const far = this.travel(); p.y0 = clamp(p.y0, p.y - far, p.y + far); }
  }
  /** One pad for the right thumb: brake on its left, throttle on its right. */
  side(p) { const L = this.padEl.offsetLeft, d = p.x - (L + this.padEl.offsetWidth * .42); if (p.z === 'pad' || (p.z === 'gas' ? d < -9 : d > 9)) p.z = d >= 0 ? 'gas' : 'brk'; }
  up(e) { const p = this.pt.get(e.pointerId); if (!p) return; this.pt.delete(e.pointerId); if (p.z === 'steer') this.railAt(); this.paint(); }
  travel() { return clamp(this.stage.clientHeight / 390, .85, 1.25) * 64; }
  press(p, now) { return roll(KIND[p.z], (now - p.t) / 1000, (p.y0 - p.y) / this.travel()); }
  /** The steering rail appears under the thumb, wherever it lands. */
  railAt(x, y) { const r = this.rail; if (x === undefined) { r.style.transform = ''; return; } const w = r.offsetWidth, h = r.offsetHeight, W = this.stage.clientWidth, H = this.stage.clientHeight; r.style.transform = `translate(${clamp(x - w / 2, 8, W / 2 - w) - r.offsetLeft}px,${clamp(y - h / 2, 8, H - h - 8) - r.offsetTop}px)`; }
  paint() { const on = new Set([...this.pt.values()].map(p => p.z)); for (const z of this.zones) z.classList.toggle('on', on.has(z.id.slice(2))); }
  /** Shows how hard each pedal is pressed, whatever presses it. */
  level(gas, brk) { const f = this.feet ??= [['#z-gas .ped', '#z-pad .ped:not(.br)'], ['#z-brk .ped', '#z-pad .ped.br']].map(q => ({ n: q.map(s => this.stage.querySelector(s)), v: -1 })); [gas, brk].forEach((v, i) => { if (Math.abs(f[i].v - v) > .015 || (v === 0 && f[i].v !== 0)) { f[i].v = v; for (const n of f[i].n) n?.style.setProperty('--v', v.toFixed(2)); } }); }
  clear() { this.pt.clear(); this.taps.length = 0; this.ksteer = 0; this.hands = null; this.railAt(); this.paint(); this.level(0, 0); }

  // ---- tilt. Call from a tap. Resolves to 'ok', 'denied' or 'none'.
  async enableTilt() {
    if (this.tiltLive()) return 'ok'; if (!window.DeviceMotionEvent) return 'none'; if (DeviceMotionEvent.requestPermission) { try { if (await DeviceMotionEvent.requestPermission() !== 'granted') return 'denied'; } catch { return 'none'; } }
    if (!this.listening) { this.listening = true; addEventListener('devicemotion', e => this.motion(e)); } for (let i = 0; i < 12 && !this.tiltLive(); i++) await new Promise(r => setTimeout(r, 100)); return this.tiltLive() ? 'ok' : 'none';
  }
  tiltLive() { return this.tilt !== null && performance.now() - this.tiltT < 1500; }
  /** How far the phone is turned like a handlebar, measured from gravity. Works for either landscape side. */
  motion(e) {
    const g = e.accelerationIncludingGravity; if (!g || g.x == null || g.y == null) return; this.tiltT = performance.now(); const now = this.tiltT, dt = clamp((now - (this.mt || now - 16)) / 1000, .002, .1); this.mt = now;
    if (Math.hypot(g.x, g.y) < 2) { if (this.tilt === null) this.tilt = 0; return; }   // lying flat: no usable angle
    const a = Math.atan2(g.y, g.x), wrap = v => v - 2 * Math.PI * Math.round(v / (2 * Math.PI)); if (this.base === undefined) this.base = Math.abs(a) < Math.PI / 2 ? 0 : Math.PI;
    let d = wrap(a - this.base); if (Math.abs(d) > 2) { this.base = this.base ? 0 : Math.PI; d = wrap(a - this.base); this.tilt = null; } const w = this.learn(e.rotationRate, d, dt); if (this.tilt === null) { this.tilt = d; return; }
    const shake = Math.abs(Math.hypot(g.x, g.y, g.z || 0) - 9.81), trust = 1 / (1 + (shake > 1.2 ? shake - 1.2 : 0) * .8);   // a shaken phone reads more or less than 1 g
    if (w !== null) { this.tilt += w * dt; this.tilt += (d - this.tilt) * (1 - Math.exp(-dt * 4 * trust)); } else { this.gap = (this.gap || 0) + ((d - this.tilt) - (this.gap || 0)) * .3; this.tilt += (d - this.tilt) * (1 - Math.exp(-6.283 * dt * (2.6 + 11 * clamp((Math.abs(this.gap) - .026) * 20, 0, 1)))); }
  }
  /** Phones disagree about gyroscope axes, signs and units, so match them to the gravity angle while riding. Returns rad/s, or null until sure. */
  learn(r, d, dt) {
    const q = r && [r.alpha, r.beta, r.gamma]; if (!q || q.some(v => v == null || !isFinite(v))) return null; if (this.gr === null) { this.gr = d; return null; } q.forEach((v, i) => { this.gyro[i].x += v * .0174533 * dt; });
    if ((this.gt += dt) > .2) {
      const y = d - this.gr, keep = .97; this.gr = d; this.gt = 0; this.gyy = this.gyy * keep + y * y; let best = this.axis, fit = .62;
      this.gyro.forEach((o, i) => { o.xx = o.xx * keep + o.x * o.x; o.xy = o.xy * keep + o.x * y; o.x = 0; const c = o.xy * o.xy / (o.xx * this.gyy + 1e-9), k = Math.abs(o.xy / (o.xx + 1e-9)); if (o.xx > .02 && c > fit && k > .6 && k < 1.6) { fit = c; best = i; } });
      if (this.axis >= 0 && fit === .62 && this.gyro[this.axis].xx > .1) best = -1; this.axis = best; if (best >= 0 && this.gyro[best].xx > .02) this.gain = this.gyro[best].xy / this.gyro[best].xx;
    } return this.axis < 0 ? null : q[this.axis] * .0174533 * this.gain;
  }
  /** The way the phone is held now becomes straight ahead, within reason: a phone that is not held sideways yet says nothing, and level is never far off. */
  recentre() { this.onCentre?.(); this.centre = this.tilt === null || Math.abs(this.tilt) > .5 ? 0 : clamp(this.tilt, -.14, .14); }

  // ---- once a picture
  read(dt) {
    const s = this.state, now = performance.now(), k = this.keys, val = { gas: 0, brk: 0 }; let steer = 0, touch = false;
    for (const p of this.pt.values()) { if (p.z !== 'steer') { val[p.z] = Math.max(val[p.z], this.press(p, now)); continue; } const span = Math.min(110, this.stage.clientWidth * .125) / this.sens; let d = (p.x - p.x0) / span; if (Math.abs(d) > 1.15) { p.x0 = p.x - Math.sign(d) * span * 1.15; } steer = clamp(d, -1, 1); touch = true; }
    if (this.useTilt && this.tilt !== null && !touch) { const t = this.tilt - this.centre; steer = tilt(t, this.sens); if (this.straight && Math.abs(t) < .09) this.centre = clamp(this.centre + t * dt / 9, -.2, .2); }   // arms sink over a ride: a small steady lean on a straight becomes the new middle
    const goal = (k.arrowright || k.d ? 1 : 0) - (k.arrowleft || k.a ? 1 : 0), rate = (goal === 0 || goal * this.ksteer < 0 ? 3.6 : 1.5) * dt; this.ksteer += clamp(goal - this.ksteer, -rate, rate); if (Math.abs(this.ksteer) > .001) steer = this.ksteer;
    for (const [n, a, b] of [['gas', 'arrowup', 'w'], ['brk', 'arrowdown', 's']]) { if (k[a] || k[b]) { this.since[n] += dt; val[n] = Math.max(val[n], roll(KIND[n], this.since[n])); } else this.since[n] = 0; }
    const g = navigator.getGamepads?.()[0]; if (g) { const a = g.axes[0] || 0, was = this.gp || {}, b = n => !!g.buttons[n]?.pressed; if (Math.abs(a) > .08) steer = Math.sign(a) * ((Math.abs(a) - .08) / .92) ** 1.5; val.gas = Math.max(val.gas, g.buttons[7]?.value || 0); val.brk = Math.max(val.brk, g.buttons[6]?.value || 0); [[9, 'pause'], [3, 'camera'], [1, 'back']].forEach(([n, t]) => { if (b(n) && !was[n]) this.taps.push(t); was[n] = b(n); }); this.gp = was; }
    steer = smooth(this.hands ??= {}, steer, dt); const f = this.far; if (f && now - f.t < (f.keep || 450)) { if (Math.abs(this.ksteer) <= .001) steer = f.steer; val.gas = Math.max(val.gas, f.gas); val.brk = Math.max(val.brk, f.brk); }
    this.level(val.gas, val.brk); s.steer = clamp(steer, -1, 1); s.throttle = val.gas; s.brake = val.brk; this.knob.style.transform = `translateX(${steer * 100}%)`; return s;
  }
}
