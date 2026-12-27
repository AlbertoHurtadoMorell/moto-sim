// Riders with human limits: they see everything a fifth of a second late, their hands shake, and their pedals are keys or thumbs.
// Not a pass or fail of physics but of rideability: a careful one must get round, on every kind of control.
import { circuit, ok, done, D } from './kit.mjs';
import { Bike } from '../js/bike/bike.js';
import { Pilot } from '../js/play/pilot.js';
import { smooth } from '../js/play/feel.js';
import { Ride } from '../js/play/ride.js';
import { roll, GAS, BRAKE } from '../js/play/roll.js';

const T = await circuit(), LATE = 24; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 - .5;
export function outing(kind, share, help, laps) {
  const b = new Bike(T), P = new Pilot(T, T.line, share), aid = new Ride(b, null, null, {}, new Pilot(T, T.line, .68)), q = [], st = { s: 0, g: 0, r: 0, n: 0, h: {} }; b.help = help; b.place(T.length - 60, T.at(T.line, T.length - 60), 20); let t = 0, falls = 0, far = 0, was = b.p.s, why = {}, turns = 0, side = 0;
  while (far < laps * T.length + 60 && t < laps * 220) {
    const w = P.ride(b); q.push([w.steer, w.throttle, w.brake]); const [steer, gas, brk] = q.length > LATE ? q.shift() : q[0], o = { steer: 0, throttle: 0, brake: 0 };
    if (kind === 'keys') { const off = steer - st.s, goal = Math.abs(steer) < .10 ? 0 : off > .10 ? 1 : off < -.10 ? -1 : null; if (goal === null) st.s = st.s; else { const rate = (goal === 0 || goal * st.s < 0 ? 4.6 : 2.1) * D; st.s += Math.max(-rate, Math.min(rate, goal - st.s)); } o.steer = smooth(st.h, st.s, D); }
    else { st.n += (rnd() * 1.6 - st.n) * D * 6; o.steer = smooth(st.h, Math.max(-1, Math.min(1, steer + st.n * .10)), D); }
    const press = brk > .22; st.r = press ? st.r + D : 0; st.g = !press && gas > .25 ? st.g + D : 0; const slide = kind === 'keys' ? 0 : -.5; o.brake = press ? Math.min(roll(BRAKE, st.r), kind === 'keys' ? 1 : Math.max(.25, brk + .15)) : 0; o.throttle = st.g ? Math.min(roll(GAS, st.g), kind === 'keys' ? 1 : Math.max(.3, gas + .15)) : 0;
    b.step(D, help === 2 ? aid.care(o) : o); b.events.length = 0; t += D; const d = b.p.s - was; was = b.p.s; if (Math.abs(d) < 100) far += d; else far += d + (d < 0 ? T.length : -T.length); if (b.down) { falls++; why[b.why] = (why[b.why] || 0) + 1; const s = b.p.s; b.place(s, T.at(T.line, s), 14); q.length = 0; t += 5; was = b.p.s; }
  } return { falls: falls / laps, lap: t / laps, why };
}
if (process.argv[2] === 'one') { const [, , , kind, help] = process.argv; console.log(kind, 'help', help, [.74, .77, .80, .83].map(s => { const r = outing(kind, s, +help, 6); return `${s}: ${r.falls.toFixed(1)} a lap ${JSON.stringify(r.why)}`; }).join(' | ')); process.exit(0); }
if (process.argv[2] === 'table') { for (const kind of ['keys', 'tilt']) for (const help of [0, 1, 2]) console.log(kind, 'help', help, [.6, .7, .8].map(s => { const r = outing(kind, s, help, 2); return `${s}: ${r.falls} falls, ${r.lap.toFixed(0)} s ${JSON.stringify(r.why)}`; }).join(' | ')); process.exit(0); }
for (const [kind, share] of [['keys', .6], ['tilt', .7]]) { const r = outing(kind, share, 1, 2); ok(r.falls <= .5, `${kind}, careful: ${r.falls} falls a lap, ${r.lap.toFixed(0)} s`); }
done();
