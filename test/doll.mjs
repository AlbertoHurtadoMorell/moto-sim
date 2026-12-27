// The rider off the bike must behave like a body: keep its length, slide to a halt, stay on top of the ground.
import { readFileSync } from 'node:fs';
import { ok, done, flat } from './kit.mjs';
import { Doll } from '../js/rider/doll.js';
import { points } from '../js/rider/bones.js';
import { SPEC } from '../js/bike/spec.js';

const b = readFileSync(new URL('../model/bike.glb', import.meta.url)), n = b.readUInt32LE(12), X = JSON.parse(b.subarray(20, 20 + n)).scenes[0].extras, rest = points(X.joints), D = 1 / 120;
for (const [name, v, roll] of [['low side at 150 km/h', 42, 1.5], ['thrown over at 110 km/h', 30, -6]]) {
  const bike = flat(v), T = bike.T; const at = {}, R = bike.R; bike.turn();
  for (const k in rest) { const x = rest[k].x, y = rest[k].y - SPEC.height, z = rest[k].z; at[k] = rest[k].clone().set(bike.x + R[0] * x + R[3] * y + R[6] * z, bike.y + R[1] * x + R[4] * y + R[7] * z, bike.z + R[2] * x + R[5] * y + R[8] * z); }
  bike.wx = bike.fx * roll; bike.wz = bike.fz * roll; const d = new Doll(T, bike.ground, rest); d.start(at, bike); let t = 0, far = 0, worst = 0, high = 0; const from = d.p[0].clone(), ground = bike.y - SPEC.height;
  for (; t < 12 && d.still < .3; t += D) { d.step(D); high = Math.max(high, d.p[4].y - ground); for (const [a, c, l, k] of d.ties) if (k === 1) worst = Math.max(worst, Math.abs(d.p[a].distanceTo(d.p[c]) - l) / l); } far = d.p[0].distanceTo(from);
  ok(t < 11 && far > 20 && far < 230, `${name}: stops after ${far.toFixed(0)} m and ${t.toFixed(1)} s`); ok(worst < .35, `${name}: bones hold, worst stretch ${(worst * 100).toFixed(0)}%`); ok(d.p.every(p => isFinite(p.x + p.y + p.z)) && high < 4, `${name}: head at most ${high.toFixed(1)} m up`);
}
done();
