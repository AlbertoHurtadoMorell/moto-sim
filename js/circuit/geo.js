// Small geometry helpers shared by scenery, cockpit and cars.
import * as THREE from '../../lib/three.module.min.js';

const col = new THREE.Color();

/** Collects flat-shaded quads, boxes and prisms into one non-indexed geometry. */
export class MeshBuilder {
  constructor() { this.p = []; this.u = []; this.c = []; }
  tri(a, b, c, ua = [0, 0], ub = [1, 0], uc = [1, 1], color = 0xffffff) {
    this.p.push(...a, ...b, ...c); this.u.push(...ua, ...ub, ...uc);
    col.set(color); for (let i = 0; i < 3; i++) this.c.push(col.r, col.g, col.b);
  }
  quad(a, b, c, d, uv = [0, 0, 1, 1], color = 0xffffff) {
    const [u0, v0, u1, v1] = uv || [0, 0, 1, 1];
    this.tri(a, b, c, [u0, v0], [u1, v0], [u1, v1], color);
    this.tri(a, c, d, [u0, v0], [u1, v1], [u0, v1], color);
  }
  /** Oriented box. o = centre of base, ax/az = unit [x,z] of its length and depth. */
  box(o, ax, len, dep, y0, y1, color = 0xffffff, uv) {
    const az = [-ax[1], ax[0]], P = (s, t, y) => [o[0] + ax[0] * s * len / 2 + az[0] * t * dep / 2, y, o[1] + ax[1] * s * len / 2 + az[1] * t * dep / 2];
    const f = (s0, t0, s1, t1) => this.quad(P(s0, t0, y0), P(s1, t1, y0), P(s1, t1, y1), P(s0, t0, y1), uv, color);
    f(-1, 1, 1, 1); f(1, 1, 1, -1); f(1, -1, -1, -1); f(-1, -1, -1, 1);
    this.quad(P(-1, 1, y1), P(1, 1, y1), P(1, -1, y1), P(-1, -1, y1), uv, color);
    this.quad(P(-1, -1, y0), P(1, -1, y0), P(1, 1, y0), P(-1, 1, y0), uv, color);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    return g;
  }
}

/** Smooth body made of super-ellipse sections: {z, y, w, h, e, x}. w/h are full sizes, e the exponent. */
export function loft(secs, seg = 24, caps = true) {
  const p = [], ix = [], uv = [], n = secs.length;
  secs.forEach((s, k) => {
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2, e = 2 / (s.e || 2.6), c = Math.cos(a), q = Math.sin(a);
      p.push((s.x || 0) + Math.sign(c) * Math.abs(c) ** e * s.w / 2, s.y + Math.sign(q) * Math.abs(q) ** e * s.h / 2, s.z);
      uv.push(i / seg, k / (n - 1));
    }
  });
  const m = seg + 1;
  for (let k = 0; k < n - 1; k++) for (let i = 0; i < seg; i++) {
    const a = k * m + i, b = a + 1, c = a + m, d = c + 1;
    ix.push(a, b, c, b, d, c);
  }
  if (caps) for (const k of [0, n - 1]) {
    const c = p.length / 3; p.push(secs[k].x || 0, secs[k].y, secs[k].z); uv.push(.5, k ? 1 : 0);
    for (let i = 0; i < seg; i++) k ? ix.push(c, k * m + i, k * m + i + 1) : ix.push(c, i + 1, i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix); g.computeVertexNormals();
  // Weld the shading seam where the ring closes.
  const N = g.attributes.normal;
  for (let k = 0; k < n; k++) {
    const a = k * m, b = a + seg, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1;
    N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}

/** Bakes a colour and an optional transform into a geometry, ready for merge(). */
export function tint(g, color, m) {
  g = g.index ? g.toNonIndexed() : g.clone();
  if (m) g.applyMatrix4(m);
  const n = g.attributes.position.count, a = new Float32Array(n * 3); col.set(color);
  for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

export function merge(list) {
  const out = new THREE.BufferGeometry();
  for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
    const total = list.reduce((t, g) => t + g.attributes.position.count, 0), a = new Float32Array(total * s);
    let o = 0; for (const g of list) { if (g.attributes[k]) a.set(g.attributes[k].array, o); o += g.attributes.position.count * s; }
    out.setAttribute(k, new THREE.BufferAttribute(a, s));
  }
  return out;
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
export const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

/** Straight strut between two points. flat < 1 squashes it into a wing profile. */
export function strut(a, b, r, flat = 1, seg = 10) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1);
  g.scale(1, 1, 1); g.rotateX(Math.PI / 2);          // axis along z
  g.scale(1, flat, 1);
  M.lookAt(new THREE.Vector3(), d, Math.abs(d.y) > .95 * d.length() ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0));
  g.applyMatrix4(M); A.add(B).multiplyScalar(.5); g.translate(A.x, A.y, A.z);
  return g;
}

export function canvasTex(w, h, draw, opt = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: !!opt.read }); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = opt.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = opt.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.anisotropy = opt.aniso ?? 8;
  return t;
}

/** Repeatable random numbers, so the scenery is the same on every load. */
export function rand(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/** Tileable noise: R fine grain, G soft clouds, B second clouds, A streaky speckle. */
export function noiseTexture(size = 512) {
  const r = rand(11), data = new Uint8Array(size * size * 4);
  const octave = f => { const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = r(); return (x, y) => {
    const u = x / size * f, v = y / size * f, i = u | 0, j = v | 0; let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
    const i1 = (i + 1) % f, j1 = (j + 1) % f; return (g[j * f + i] * (1 - a) + g[j * f + i1] * a) * (1 - b) + (g[j1 * f + i] * (1 - a) + g[j1 * f + i1] * a) * b; }; };
  const fine = [octave(256), octave(128)], g1 = [octave(4), octave(8), octave(16), octave(32), octave(64)], g2 = [octave(8), octave(16), octave(32), octave(64), octave(128)];
  const W = [.4, .26, .17, .1, .07];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4; let a = 0, b = 0;
    for (let k = 0; k < 5; k++) { a += g1[k](x, y) * W[k]; b += g2[k](x, y) * W[k]; }
    data[i] = 255 * (r() * .5 + fine[0](x, y) * .3 + fine[1](x, y) * .2);
    data[i + 1] = 255 * Math.min(1, Math.max(0, (a - .5) * 1.9 + .5));
    data[i + 2] = 255 * Math.min(1, Math.max(0, (b - .5) * 1.9 + .5));
    data[i + 3] = r() ** 3 * 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

/** Cuts one big mesh into square tiles, so whatever is out of view costs nothing. Shading is kept exactly as computed. */
export function split(g, size = 320) {
  const P = g.attributes.position.array, ix = g.index ? g.index.array : null, n = ix ? ix.length : P.length / 3, cells = new Map(), at = i => ix ? ix[i] : i;
  for (let t = 0; t < n; t += 3) { const a = at(t) * 3, b = at(t + 1) * 3, c = at(t + 2) * 3, k = Math.floor((P[a] + P[b] + P[c]) / 3 / size) * 4096 + Math.floor((P[a + 2] + P[b + 2] + P[c + 2]) / 3 / size); (cells.get(k) || cells.set(k, []).get(k)).push(at(t), at(t + 1), at(t + 2)); }
  const names = Object.keys(g.attributes);
  return [...cells.values()].map(list => {
    const o = new THREE.BufferGeometry(), map = new Map(), idx = list.map(v => { let q = map.get(v); if (q === undefined) map.set(v, q = map.size); return q; }), from = [...map.keys()];
    for (const k of names) { const s = g.attributes[k], z = s.itemSize, A = new Float32Array(from.length * z); from.forEach((v, i) => { for (let j = 0; j < z; j++) A[i * z + j] = s.array[v * z + j]; }); o.setAttribute(k, new THREE.BufferAttribute(A, z)); }
    o.setIndex(idx); return o;
  });
}
