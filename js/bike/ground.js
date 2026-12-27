// What is under a wheel: height, slope and kind of ground, asked from the circuit.
import { KERB } from '../circuit/track.js';

/** The kerb as it is built, height by distance from the road's edge. Rounded, because a tyre bridges the teeth. */
const EDGE = [[0, 0], [.12, .012], [.42, .038], [1.05, .050], [1.40, .044], [KERB, .004]];
const kerb = d => { for (let i = 1; i < EDGE.length; i++) if (d < EDGE[i][0]) { const [a, p] = EDGE[i - 1], [b, q] = EDGE[i], t = (d - a) / (b - a); return p + (q - p) * t * t * (3 - 2 * t); } return 0; };

export class Ground {
  constructor(track) { this.T = track; this.q = track.proj(); }
  /** Height alone, at a point near sample `hint`. */
  height(x, z, hint) {
    const T = this.T, p = T.project(x, z, hint, this.q), side = p.lat > 0 ? 0 : 1, over = Math.abs(p.lat) - (side ? p.wL : p.wR);
    return T.ground(x, z, p) + (over > 0 && over < KERB && T.kerb[side][p.i] ? kerb(over) : 0);
  }
  /** Fills o: y, normal (nx, ny, nz), surf, p (place on the circuit). fx, fz: the way the wheel points. */
  under(x, z, fx, fz, hint, o) {
    const T = this.T, e = .3, y = this.height(x, z, hint), i = this.q.i, a = this.height(x + fx * e, z + fz * e, i), b = this.height(x - fx * e, z - fz * e, i), c = this.height(x - fz * e, z + fx * e, i), d = this.height(x + fz * e, z - fx * e, i);
    const up = (a - b) / (2 * e), side = (c - d) / (2 * e), l = 1 / Math.sqrt(1 + up * up + side * side);
    o.nx = -(up * fx - side * fz) * l; o.ny = l; o.nz = -(up * fz + side * fx) * l; T.project(x, z, i, o.p); o.surf = T.surface(x, z, o.p);
    o.y = y + this.grain(o.p, o.surf); o.x = x; o.z = z; return o;
  }
  /** The fine grain: joints and waves of the asphalt, ribs of the kerb, ruts in the grass. */
  grain(p, surf) { const h = this.T.bumps(p, surf); return surf === 1 ? .0035 * Math.sin(p.s * 7.1) : h * (surf === 0 ? .8 : 1); }
}
