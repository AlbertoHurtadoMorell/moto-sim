// How the bike behaves on an endless flat road.
import { flat, ok, done, D, DEG } from './kit.mjs';
const hold = (b, v, steer, brake = 0) => b.step(D, { steer, throttle: brake ? 0 : Math.max(0, Math.min(.8, .2 + (v - b.v) * .25)), brake });

// 1. In a steady corner the lean must be what gravity and the turn ask for.
for (const v of [20, 35, 55]) for (const stick of [.35, .7]) {
  const b = flat(v); let turn = 0, n = 0; for (let t = 0; t < 7; t += D) { hold(b, v, stick * Math.min(1, t)); if (t > 5) { turn += Math.abs(b.turnRate); n++; } }
  const g = turn / n * b.v / 9.81, thin = Math.atan(g) * DEG, lean = -b.lean * DEG;
  ok(!b.down && lean > thin - 1 && lean < thin + 6, `${v * 3.6 | 0} km/h, ${lean.toFixed(1)}° of lean, thin tyres would need ${thin.toFixed(1)}°`);
}

// 2. To lean right the bars must first turn left, and the reverse.
for (const side of [1, -1]) { const b = flat(40); let first = 0; for (let t = 0; t < .5; t += D) { hold(b, 40, side * .7); if (t < .3) first = Math.abs(b.bar) > Math.abs(first) ? b.bar : first; } ok(first * side > .003 && b.lean * side < -.15, `asked ${side > 0 ? 'right' : 'left'}, bars went ${(first * DEG).toFixed(1)}° the other way first`); }

// 3. Upright mistakes are survivable, leaning ones are not.
const slip = (v, stick, gas, brake, help = 1) => { const b = flat(v); b.help = help; for (let t = 0; t < 7 && !b.down; t += D) { if (t < 2.2) hold(b, v, stick * Math.min(1, t / .35)); else b.step(D, { steer: stick, throttle: gas, brake }); if (t > 2.3 && b.v < 8) break; } return b; };
ok(!slip(75, 0, 0, 1).down, 'full brake upright from 270 km/h: stays up'); ok(!slip(20, 0, 1, 0).down, 'full gas upright from 72 km/h: stays up');
ok(slip(40, 1, 0, 1).down, 'full brake at full lean: down'); ok(slip(22, 1, 0, .8).down, 'hard brake at full lean, slow corner: down'); ok(slip(22, 1, 1, 0, 0).down, 'full gas at full lean, slow corner, no help: down');
ok(!slip(40, 1, .2, 0).down, 'full lean on steady gas: stays up'); ok(!slip(40, .6, 0, .4).down, 'light brake at medium lean: stays up'); ok(!slip(40, 1, 0, .15).down, 'a touch of brake at full lean: stays up');

// 4. Weight moves.
{ const b = flat(70); for (let t = 0; t < 1; t += D) b.step(D, { steer: 0, throttle: 0, brake: 1 }); ok(b.w[0].load > 4 * b.w[1].load, `hard braking: ${b.w[0].load | 0} N in front, ${b.w[1].load | 0} N behind`); }
{ const b = flat(0); let far = 0, t = 0; for (; t < 9 && b.v < 27.8; t += D) { b.step(D, { steer: 0, throttle: 1, brake: 0 }); far = Math.max(far, b.nose); } ok(t < 4.2 && far < .35, `0 to 100 km/h in ${t.toFixed(1)} s, front lifts at most ${(far * DEG).toFixed(0)}°`); }
{ const b = flat(50); for (let t = 0; t < 40; t += D) b.step(D, { steer: 0, throttle: 1, brake: 0 }); ok(b.v * 3.6 > 320 && b.v * 3.6 < 365, `top speed ${(b.v * 3.6).toFixed(0)} km/h`); }
{ const b = flat(300 / 3.6); let d = 0, t = 0; for (; t < 9 && b.v > 100 / 3.6; t += D) { b.step(D, { steer: 0, throttle: 0, brake: 1 }); d += b.v * D; } ok(d > 160 && d < 330, `300 to 100 km/h in ${d.toFixed(0)} m, ${t.toFixed(1)} s`); }

// 5. Flick from side to side, at three speeds.
for (const v of [22, 40, 60]) { const b = flat(v); let t = 0; for (; t < 2.5; t += D) hold(b, v, .8); let u = 0; for (; u < 3 && b.lean < .7; u += D) hold(b, v, -.8); ok(!b.down && u > .5 && u < 1.6, `${v * 3.6 | 0} km/h: from 48° one side to 40° the other in ${u.toFixed(2)} s`); }

// 6. Stands and rolls away by itself.
{ const b = flat(0); for (let t = 0; t < 5; t += D) b.step(D, { steer: .5, throttle: 0, brake: 0 }); ok(!b.down && Math.abs(b.lean) < .2, 'stands still without falling over'); for (let t = 0; t < 3; t += D) b.step(D, { steer: 1, throttle: .25, brake: 0 }); ok(!b.down && b.v > 3, 'pulls away while turning'); }
done();
