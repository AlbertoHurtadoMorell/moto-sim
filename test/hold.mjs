// What a person does and a computer rider never would: hold the phone somewhere and keep it there. Light turns must never end in a fall.
import { circuit, flat, ok, done, D, DEG } from './kit.mjs';
import { Bike } from '../js/bike/bike.js';
import { Laps } from '../js/play/laps.js';
import { Ride } from '../js/play/ride.js';
import { tilt } from '../js/play/feel.js';

const G = 9.81, hold = (v, steer, throttle, brake, help = 1, sec = 4) => { const b = flat(v); b.help = help; for (let i = 0; i < sec * 120 && !b.down; i++) b.step(D, { steer: i < 60 ? 0 : steer, throttle, brake: i < 60 ? 0 : brake }); return b; };
const V = [8, 14, 22, 35, 50, 70], count = (steers, pedals, help) => { let n = 0; const all = []; for (const v of V) for (const s of steers) for (const [g, r] of pedals) { n++; const b = hold(v, s, g, r, help); if (b.down) all.push(`${v} m/s, steer ${s}, gas ${g}, brake ${r}: ${b.why}`); } return [n, all]; };
{ const [n, f] = count([.1, .2, .35, .5, -.35], [[0, 0], [.5, 0], [1, 0], [0, .5], [0, 1]], 1); ok(!f.length, `up to half a turn, any gas or brake, any speed: ${f.length} falls in ${n} ${f.slice(0, 3).join('; ')}`); }
{ const [n, f] = count([.75, 1, -1], [[0, 0], [.5, 0], [1, 0]], 1); ok(!f.length, `turned all the way, any gas: ${f.length} falls in ${n} ${f.slice(0, 3).join('; ')}`); }
{ const f = [35, 50, 70].filter(v => hold(v, 1, 0, 1, 1).down); ok(f.length === 3, 'full brake at full lean still ends on the ground'); }
{ const deg = d => tilt(d / DEG) * 57; ok(deg(2) < 1 && deg(5) < 5 && deg(10) > 7 && deg(10) < 14 && deg(20) > 22 && deg(20) < 34 && deg(33) > 56, `phone to lean: 5° asks for ${deg(5).toFixed(0)}°, 10° for ${deg(10).toFixed(0)}°, 20° for ${deg(20).toFixed(0)}°, 32° for ${deg(32).toFixed(0)}°`); }
{ const b = flat(33); let t = 0, most = 0; for (; Math.abs(b.lean) < .7 && t < 3; t += D) { b.step(D, { steer: 1, throttle: .2, brake: 0 }); most = Math.max(most, Math.abs(b.leanRate)); } ok(t > .45 && t < 1.1 && most < 1.9, `to 40° of lean in ${t.toFixed(2)} s, at most ${(most * DEG).toFixed(0)}° a second`); }
{ // Steady corner: the sideways pull must be what the lean says, and full lean must reach what racers reach.
  const b = flat(35); let g = 0, n = 0; for (let i = 0; i < 720; i++) { b.step(D, { steer: Math.min(1, i / 120), throttle: Math.max(0, Math.min(1, .15 + (35 - b.v) * .3)), brake: 0 }); if (i > 420) { g += Math.abs(b.turnRate) * b.speed / G; n++; } } g /= n; const r = b.speed ** 2 / g / G; ok(!b.down && g > 1.4 && g < 1.75, `full lean at 126 km/h: ${(Math.abs(b.lean) * DEG).toFixed(0)}°, ${g.toFixed(2)} g sideways, a bend of ${r.toFixed(0)} m`); }
{ // Back after a fall, still holding whatever caused it.
  const T = await circuit(); let n = 0; const bad = []; for (let s = 60; s < 4600; s += 230) for (const steer of [-1, -.5, 0, .5, 1]) for (const [g, r] of [[0, 0], [1, 0], [0, 1]]) { const b = new Bike(T), ride = new Ride(b, { on: false, still: 0, step() {} }, new Laps(T)); b.place(s, 0, 20); b.step(D, { steer: 0, throttle: 0, brake: 0 }); b.fall('front'); ride.back(); let i = 0; for (; i < 300 && !b.down; i++) b.step(D, { steer, throttle: g, brake: r }); n++; if (b.down && b.why !== 'wall') bad.push(`${s} m ${steer} ${g} ${r} ${b.why}`); }
  ok(!bad.length, `put back with any hands, 2.5 s: ${bad.length} falls in ${n} (barriers aside) ${bad.slice(0, 3).join('; ')}`); }
done();
