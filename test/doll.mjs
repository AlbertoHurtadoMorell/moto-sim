// The rider off the bike must behave like a body. Sixty falls all round the circuit, of every kind the bike knows, starting from the pose the rider was in.
import { readFileSync } from 'node:fs';
import * as THREE from '../lib/three.module.min.js';
import { circuit, ok, done, D } from './kit.mjs';
import { Bike } from '../js/bike/bike.js';
import { SPEC } from '../js/bike/spec.js';
import { Pilot } from '../js/play/pilot.js';
import { Body } from '../js/rider/body.js';
import { Bones, points } from '../js/rider/bones.js';
import { Doll } from '../js/rider/doll.js';
import { Pose } from '../js/show/pose.js';

const T = await circuit(), P = new Pilot(T, T.line, .8), file = readFileSync(new URL('../model/bike.glb', import.meta.url)), X = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12))).scenes[0].extras, rest = points(X.joints), V = (...a) => new THREE.Vector3(...a);
const why = {}, high = [], bikes = [], far = [], stretch = [], twist = []; let lost = 0;
for (let c = 0; c < 60; c++) {
  const b = new Bike(T), s = 100 + c * 57 % 4500, bones = new Bones(X.joints, X.names), body = new Body(bones, X.len), pose = new Pose(), steer = new THREE.Matrix4(), floor = { n: V(0, 1, 0), d: 0 }, side = c % 2 ? 1 : -1; b.help = c % 3; b.place(s, T.at(T.line, s), 25 + c % 7 * 7);
  const go = i => { b.step(D, i); pose.read(b); body.update(D, pose, steer, floor); }; for (let i = 0; i < 200 + c % 5 * 40 && !b.down; i++) go(P.ride(b)); for (let i = 0; i < 300 && !b.down; i++) go({ steer: side, throttle: c % 4 ? 0 : 1, brake: c % 4 ? 1 : 0 }); if (!b.down) b.fall(['rear', 'high', 'front'][c % 3]); why[b.why] = (why[b.why] || 0) + 1;
  const M = new THREE.Matrix4().compose(V(b.x, b.y, b.z), new THREE.Quaternion(b.q[1], b.q[2], b.q[3], b.q[0]), V(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(-pose.hx, -pose.hy - SPEC.height, -pose.hz)), at = {}; for (const k in bones.p) at[k] = bones.p[k].clone().applyMatrix4(M);
  const d = new Doll(T, b.ground, rest), q = T.proj(), v0 = b.speed; d.start(at, b); const from = d.p[0].clone(), a = d.at; let hi = 0, hb = 0, n = 0, bad = 0;
  for (; n < 1200 && d.still < .4; n++) {
    d.step(D); b.step(D, { steer: 0, throttle: 0, brake: 0 }); const c0 = d.p[0]; T.project(c0.x, c0.z, d.hint, q); hi = Math.max(hi, c0.y - (T.ground(c0.x, c0.z, q) ?? q.y)); hb = Math.max(hb, b.y - b.w[1].g.y); for (const [i, j, l, k] of d.ties) if (k === 1 && Math.abs(d.p[i].distanceTo(d.p[j]) - l) / l > .25) lost++;
    const u = V().subVectors(d.p[a.neck], d.p[a.pelvis]).normalize(), h = V().subVectors(d.p[a.hipR], d.p[a.hipL]).projectOnPlane(u), w = V().subVectors(d.p[a.shoulderR], d.p[a.shoulderL]).projectOnPlane(u); if (h.angleTo(w) > 1.25) bad++; stretch.push(d.p.every(p => isFinite(p.x + p.y + p.z)) ? 0 : 1);
  } high.push(hi); bikes.push(hb); twist.push(bad / n); if (v0 > 20) far.push(d.p[0].distanceTo(from) / v0);
}
const top = l => Math.max(...l), mean = l => l.reduce((a, b) => a + b) / l.length;
ok(Object.keys(why).length > 3, 'kinds of fall: ' + JSON.stringify(why)); ok(top(high) < 2.2 && mean(high) < 1.1, `hips at most ${top(high).toFixed(1)} m above the ground, ${mean(high).toFixed(1)} m on average`); ok(top(bikes) < 2, `the bike at most ${top(bikes).toFixed(1)} m`);
ok(!top(stretch) && lost / stretch.length < .02, `bones hold: overstretched in ${(100 * lost / stretch.length).toFixed(2)}% of the steps`); ok(mean(twist) < .03, `the back twisted too far in ${(100 * mean(twist)).toFixed(1)}% of the time`); ok(mean(far) > .8 && mean(far) < 6, `slides ${mean(far).toFixed(1)} m for every m/s`);
done();
