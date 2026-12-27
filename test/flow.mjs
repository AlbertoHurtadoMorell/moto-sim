// A ride with a fall in it: the clock runs on, the rider is put back, and only honest laps become the best one.
import { circuit, ok, done, D } from './kit.mjs';
import { Bike } from '../js/bike/bike.js';
import { Laps, clockText, gapText } from '../js/play/laps.js';
import { Pilot } from '../js/play/pilot.js';
import { Ride, RESTART } from '../js/play/ride.js';
import { roll, GAS, BRAKE } from '../js/play/roll.js';

const T = await circuit(), P = new Pilot(T, T.line, .86);
const outing = () => { const b = new Bike(T), body = { still: 0, step(dt) { this.still = b.down ? this.still + dt * .3 : 0; } }, laps = new Laps(T), log = [], r = new Ride(b, body, laps, { fall: w => log.push('fall ' + w), back: () => { log.push('back'); r.back(); }, line: w => log.push(w) }); b.place(T.length - 60, T.at(T.line, T.length - 60), 0); return { b, laps, log, r }; };
{ const { laps, log, r, b } = outing(); let t = 0; while (laps.n < 2 && t < 300) { r.step(D, P.ride(b)); t += D; } ok(log.join(' ') === 'start part part lap part part lap', 'start, two sectors and the line, twice'); ok(Math.abs(laps.best.lap - laps.last) < 1e-9 && laps.gap < 0, `second lap ${clockText(laps.last)}, ${gapText(laps.gap)} on the first from a standing start`); ok(laps.best.parts.every(p => p > 20) && laps.best.parts.reduce((a, c) => a + c) <= laps.last + 1e-6, 'best sectors add up to no more than the lap'); }
{ const { laps, log, r, b } = outing(); let t = 0; while (b.p.s > 2000 || b.p.s < 950) { r.step(D, P.ride(b)); if ((t += D) > 60) break; } const t0 = laps.t, s0 = b.p.s; b.fall('rear'); let n = 0; while (b.down && n < 12) { r.step(D, { steer: 0, throttle: 0, brake: 0 }); n += D; } ok(log.includes('back') && n > 2 && n < 8, `fell, back on the road after ${n.toFixed(1)} s`); ok(Math.abs(laps.t - t0 - n) < .02, 'the clock did not stop'); ok(Math.abs(b.v - RESTART) < .5 && b.p.s >= s0 - 1 && Math.abs(b.lean) < .1, 'rolling, upright, where it happened'); for (let i = 0; i < 1200; i++) r.step(D, P.ride(b)); ok(!b.down, 'and rides on'); }
{ const l = new Laps(T); for (const s of [T.length - 5, 5, 1]) l.step(D, s); ok(l.on && l.step(D, T.length - 2) === '' && l.step(D, 3) === '', 'rolling back over the line and forth again is no lap'); }
ok(roll(GAS, 0) === .5 && roll(GAS, 1) === 1 && roll(BRAKE, 0) < .4 && roll(GAS, 0, .6) === 1 && roll(BRAKE, 2, -.8) < .25, 'a press begins with a part, rolls on to all, and a sliding thumb changes it');
done();
