// What lies over the picture: stopwatch, map, speed, and the few pages. Nothing in here decides anything.
import { clockText, gapText } from '../play/laps.js';
const $ = i => document.getElementById(i), put = (n, t) => { if (n.textContent !== t) n.textContent = t; };

export class Screen {
  /** set: the choices kept between visits. on: { ride, go, change(name), pair, touch }. */
  constructor(stage, track, set, on) {
    this.stage = stage; this.T = track; this.set = set; this.on = on; this.c = $('map'); this.g = this.c.getContext('2d'); this.wait = 0; this.note = 0;
    for (const b of stage.querySelectorAll('[data-do]')) b.addEventListener('click', () => on.do(b.dataset.do)); for (const s of stage.querySelectorAll('[data-set]')) for (const b of s.querySelectorAll('button')) b.addEventListener('click', () => { set[s.dataset.set] = b.dataset.v; this.marks(); on.change(s.dataset.set); }); this.marks();
  }
  marks() { for (const s of this.stage.querySelectorAll('[data-set]')) for (const b of s.querySelectorAll('button')) b.setAttribute('aria-pressed', String(this.set[s.dataset.set]) === b.dataset.v); this.stage.classList.toggle('tilt', this.set.steer === 'tilt'); }
  /** home, drive, pause, setup or pair. */
  page(p) { this.now = p; this.stage.dataset.p = p; }
  update(dt, s, laps, stuck) {
    if ((this.wait -= dt) > 0) return; this.wait = .05; put($('k-time'), clockText(laps.on ? laps.t : 0)); $('clock').classList.toggle('void', !laps.clean); put($('g-gear'), String(s.gear)); put($('g-kmh'), String(Math.round(Math.abs(s.v) * 3.6))); put($('g-lean'), Math.round(Math.min(90, Math.abs(s.lean) * 57.3)) + '°'); $('back').hidden = stuck < 2.5;
    if (this.note > 0 && (this.note -= .05) <= 0) $('k-gap').hidden = true; this.map(s);
  }
  /** A line was crossed: how that compares with the best. */
  line(what, laps) {
    const n = $('k-gap'), g = what === 'lap' ? laps.gap : laps.gapPart; if (what === 'start') return; n.hidden = false; this.note = what === 'lap' ? 7 : 3.5; const best = what === 'lap' ? laps.record : g !== null && g < 0; n.className = 'num' + (best || g === null ? ' good' : ' slow');
    put(n, what === 'lap' ? clockText(laps.last) + (g === null ? '' : '  ' + gapText(g)) : `S${laps.lastPart + 1}  ` + (g === null ? laps.parts[laps.lastPart].toFixed(3) : gapText(g))); put($('k-best'), laps.best.lap ? 'Best ' + clockText(laps.best.lap) : '');
  }
  best(laps) { put($('k-best'), laps.best.lap ? 'Best ' + clockText(laps.best.lap) : ''); }
  /** Close by, and turning with the bike: the next corner is always at the top. */
  map(s) {
    const g = this.g, W = this.c.width, T = this.T, k = W / 330, c = Math.cos(s.yaw), n = Math.sin(s.yaw), P = (x, z) => { const a = x - s.x, b = z - s.z; return [W / 2 + (a * c - b * n) * k, W * .66 + (a * n + b * c) * k]; }; g.clearRect(0, 0, W, W); const i0 = Math.round(s.s / T.h);
    g.beginPath(); for (let j = -90; j <= 190; j += 2) { const i = ((i0 + j) % T.N + T.N) % T.N, [x, y] = P(T.x[i], T.z[i]); j === -90 ? g.moveTo(x, y) : g.lineTo(x, y); } g.lineJoin = g.lineCap = 'round'; g.strokeStyle = 'rgba(20,30,30,.55)'; g.lineWidth = 15 * W / 260; g.stroke(); g.strokeStyle = '#F5F5F0'; g.lineWidth = 7 * W / 260; g.stroke();
    if (Math.abs((i0 + 90) % T.N) < 280) { const [x, y] = P(T.x[0], T.z[0]); g.fillStyle = '#A8265C'; g.beginPath(); g.arc(x, y, 5 * W / 260, 0, 7); g.fill(); }
    const u = W / 260; g.fillStyle = '#BCC63A'; g.strokeStyle = '#201E20'; g.lineWidth = 2 * u; g.beginPath(); g.moveTo(W / 2, W * .66 - 13 * u); g.lineTo(W / 2 + 9 * u, W * .66 + 9 * u); g.lineTo(W / 2, W * .66 + 4 * u); g.lineTo(W / 2 - 9 * u, W * .66 + 9 * u); g.closePath(); g.fill(); g.stroke();
  }
  /** Dark for a moment, and do something meanwhile. */
  blink(what) { const n = $('veil'); n.classList.add('on'); setTimeout(() => { what(); setTimeout(() => n.classList.remove('on'), 90); }, 260); }
  say(t, ms = 3000) { const n = $('say'); put(n, t); n.hidden = !t; clearTimeout(this.sayT); if (t) this.sayT = setTimeout(() => { n.hidden = true; }, ms); }
}
