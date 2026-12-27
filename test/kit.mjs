// A circuit without a picture: enough of a browser for the physics to run in node.
import { readFileSync } from 'node:fs';
import { Track, KERB } from '../js/circuit/track.js';
import { dress } from '../js/circuit/livery.js';
import { Bike } from '../js/bike/bike.js';

/** An endless flat road for clean experiments. */
export class Flat {
  constructor(o = {}) { this.N = 4000; this.h = 5; this.length = 20000; this.y = new Float32Array(this.N); this.o = o; const far = new Float32Array(this.N).fill(900); this.bar = [far, far]; this.kerb = [[], []]; }
  proj() { return { i: 0, f: 0, s: 0, lat: 0, y: 0, wR: 800, wL: 800, tx: 0, tz: -1 }; }
  project(x, z, hint, o) { o.s = -z; o.lat = x; o.i = ((Math.floor(-z / 5) % this.N) + this.N) % this.N; o.f = 0; return o; }
  ground(x, z) { return this.o.slope ? -z * this.o.slope : 0; } surface() { return this.o.surf || 0; } bumps() { return 0; }
  pos(s, lat) { return { i: 0, x: lat, z: -s, y: 0, yaw: 0, tx: 0, tz: -1 }; }
}
export const flat = (v, o) => { const b = new Bike(new Flat(o)); b.place(0, 0, v); return b; };
export async function circuit(id = 'valles') {
  const data = await import(`../js/circuit/track-${id}.js`), T = new Track(data); T.bumpy = 1; dress(T, id);
  T.sw = T.sh = 1; T.splat = new Uint8Array([0, 0, 0, 255]);   // without a browser the map of grass and gravel cannot be read: beyond the painted run-off everything counts as grass
  return T;
}
export const D = 1 / 120, KMH = 3.6, DEG = 180 / Math.PI;
let bad = 0; export const ok = (yes, name) => { if (typeof name !== 'string') throw Error('ok(condition, what it means)'); if (!yes) bad++; console.log((yes ? '  ok   ' : '  FAIL ') + name); };
export const done = () => { console.log(bad ? bad + ' failed' : 'all good'); process.exit(bad ? 1 : 0); };
export { KERB, readFileSync };
