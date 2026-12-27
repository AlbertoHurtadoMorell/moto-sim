// The circuit as data: where the road is, what is under each wheel, how high the ground is.

const bytes = b => Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer;
const i16 = (b, m) => Float32Array.from(new Int16Array(bytes(b)), v => v / m);
const i32 = (b, m) => Float32Array.from(new Int32Array(bytes(b)), v => v / m);
export const G = 9.81;
/** How far a kerb reaches from the edge of the road, metres. */
export const KERB = 1.62;
/** Smooth random heights along a line, 1024 cells long. */
const HILLS = (() => { let q = 77; return Float32Array.from({ length: 1024 }, () => { q = q * 16807 % 2147483647; return q / 1073741824 - 1; }); })();
const wave = u => { const i = Math.floor(u), f = u - i, t = f * f * (3 - 2 * f), a = HILLS[i & 1023]; return a + (HILLS[(i + 1) & 1023] - a) * t; };

/** How fast the sideways load can change, in g per second. */
const FLIP = 9;
export class Track {
  /** data: one of the track-*.js files. */
  constructor(data) {
    this.data = data; const D = data.DATA, n0 = D.n, N = this.N = n0 * 2;
    // Double the sample density with a closed Catmull-Rom so kerbs and edges stay smooth in tight corners.
    const up = a => { const o = new Float32Array(N); for (let i = 0; i < n0; i++) { const p0 = a[(i + n0 - 1) % n0], p1 = a[i], p2 = a[(i + 1) % n0], p3 = a[(i + 2) % n0]; o[2 * i] = p1; o[2 * i + 1] = (-p0 + 9 * p1 + 9 * p2 - p3) / 16; } return o; };
    const lin = a => { const o = new Float32Array(N); for (let i = 0; i < n0; i++) { o[2 * i] = a[i]; o[2 * i + 1] = (a[i] + a[(i + 1) % n0]) / 2; } return o; };
    const flag = a => { const o = new Uint8Array(N); for (let i = 0; i < n0; i++) o[2 * i] = o[2 * i + 1] = a[i]; return o; };
    const pick = (a, k) => a.filter((_, i) => i % 2 === k);
    const c = i32(D.c, 1000), w = i16(D.w, 1000), bar = i16(D.bar, 100), kb = i16(D.kerb, 1);
    this.x = up(pick(c, 0)); this.z = up(pick(c, 1).map(v => -v)); this.y = up(i16(D.y, D.ym || 500));
    this.w = [up(pick(w, 0)), up(pick(w, 1))];              // half widths: 0 right, 1 left
    this.line = up(i16(D.line, 1000));                      // racing line, metres right of centre
    this.bar = [lin(pick(bar, 0)), lin(pick(bar, 1))];      // barrier distance from centre
    this.kerb = [flag(pick(kb, 0)), flag(pick(kb, 1))];
    this.pit = flag(i16(D.pit, 1));
    this.length = D.length; this.h = D.length / N;
    // Two carriageways of one avenue, surveyed closer together than they are: [from, to, metres to the right], eased over 90 m at both ends.
    for (const [a, b, d] of D.nudge || []) { const X = this.x.slice(), Z = this.z.slice(), S = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }; for (let i = 0; i < N; i++) { const s = i * this.h, e = d * S((s - a) / 90) * S((b - s) / 90); if (!e) continue; const p = (i + 1) % N, q = (i + N - 1) % N, dx = X[p] - X[q], dz = Z[p] - Z[q], l = Math.hypot(dx, dz); this.x[i] -= dz / l * e; this.z[i] += dx / l * e; } }
    this.tx = new Float32Array(N); this.tz = new Float32Array(N); this.k = new Float32Array(N);
    for (let i = 0; i < N; i++) { const a = (i + 1) % N, b = (i + N - 1) % N, dx = this.x[a] - this.x[b], dz = this.z[a] - this.z[b], l = Math.hypot(dx, dz); this.tx[i] = dx / l; this.tz[i] = dz / l; }
    for (let i = 0; i < N; i++) { const a = (i + 3) % N, b = (i + N - 3) % N; this.k[i] = -(this.tx[b] * this.tz[a] - this.tz[b] * this.tx[a]) / (6 * this.h); }
    const g = D.grid; this.grid = { ...g, h: i16(g.h, 200), x0: D.bounds[0], y0: D.bounds[1] };
    this.far = { ...D.far, h: i16(D.far.h, D.far.m || 100) }; this.bounds = D.bounds;
    this.trees = new Int16Array(bytes(D.trees));
    this.out = this.proj();
  }
  proj() { return { i: 0, f: 0, s: 0, lat: 0, y: 0, wR: 6, wL: 6, tx: 0, tz: 1 }; }

  /** The ground-type map is a small image; its pixels are read once for physics. */
  async load() {
    const im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = this.data.SPLAT; }); this.splatImage = im;
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
    this.sw = im.width; this.sh = im.height; const all = x.getImageData(0, 0, im.width, im.height); this.splat = all.data; this.even(); x.putImageData(all, 0, 0); this.splatImage = c;
  }

  /** The map holds distances measured from whole squares two metres wide, so every edge came out in steps. Averaged over its neighbours the edge runs true; no point moves more than about 70 cm. */
  even() {
    const S = this.splat, W = this.sw, H = this.sh, n = W * H, a = new Float32Array(n), b = new Float32Array(n);
    for (const c of [0, 1]) { for (let i = 0; i < n; i++) a[i] = S[i * 4 + c];
      for (let pass = 0; pass < 2; pass++) { for (let y = 0; y < H; y++) { const o = y * W; for (let x = 0; x < W; x++) { const i = o + x, l = x > 0 ? i - 1 : i, l2 = x > 1 ? i - 2 : l, r = x < W - 1 ? i + 1 : i, r2 = x < W - 2 ? i + 2 : r; b[i] = (a[l2] + a[r2] + 4 * (a[l] + a[r]) + 6 * a[i]) / 16; } }
        for (let y = 0; y < H; y++) { const o = y * W, u = y > 0 ? -W : 0, u2 = y > 1 ? -2 * W : u, d = y < H - 1 ? W : 0, d2 = y < H - 2 ? 2 * W : d; for (let i = o; i < o + W; i++) a[i] = (b[i + u2] + b[i + d2] + 4 * (b[i + u] + b[i + d]) + 6 * b[i]) / 16; } }
      for (let i = 0; i < n; i++) { const v = S[i * 4 + c]; S[i * 4 + c] = Math.round(Math.max(v - 6, Math.min(v + 6, a[i]))); } }
  }

  /** Projects a world point on the circuit. hint = last known sample, or -1 to search everywhere. */
  project(px, pz, hint, o = this.out) {
    const { x, z, N, tx, tz } = this; let i = hint;
    const d = j => (x[j] - px) ** 2 + (z[j] - pz) ** 2;
    if (i < 0) { let b = 1e12; for (let j = 0; j < N; j += 4) { const q = d(j); if (q < b) { b = q; i = j; } } }
    let best = d(i);
    for (let g = 0; g < 80; g++) { const a = (i + 1) % N, b = (i + N - 1) % N, da = d(a), db = d(b); if (da < best && da <= db) { best = da; i = a; } else if (db < best) { best = db; i = b; } else break; }
    if ((px - x[i]) * tx[i] + (pz - z[i]) * tz[i] < 0) i = (i + N - 1) % N;
    const j = (i + 1) % N, ex = x[j] - x[i], ez = z[j] - z[i];
    const f = Math.min(1, Math.max(0, ((px - x[i]) * ex + (pz - z[i]) * ez) / (ex * ex + ez * ez)));
    let ax = tx[i] + (tx[j] - tx[i]) * f, az = tz[i] + (tz[j] - tz[i]) * f; const l = Math.hypot(ax, az); ax /= l; az /= l;
    o.i = i; o.f = f; o.s = (i + f) * this.h; o.tx = ax; o.tz = az;
    o.lat = (px - x[i] - ex * f) * -az + (pz - z[i] - ez * f) * ax;
    o.y = this.y[i] + (this.y[j] - this.y[i]) * f;
    o.wR = this.w[0][i]; o.wL = this.w[1][i];
    return o;
  }
  /** World position at arc length s, lat metres to the right. */
  pos(s, lat, o = {}) {
    let u = s / this.h; u = (u % this.N + this.N) % this.N; const i = u | 0, f = u - i, j = (i + 1) % this.N, L = a => a[i] + (a[j] - a[i]) * f;
    const tx = L(this.tx), tz = L(this.tz); o.i = i; o.tx = tx; o.tz = tz;
    o.x = L(this.x) - tz * lat; o.z = L(this.z) + tx * lat; o.y = L(this.y); o.yaw = Math.atan2(-tx, -tz); return o;
  }
  at(a, s) { let u = s / this.h; u = (u % this.N + this.N) % this.N; const i = u | 0, f = u - i; return a[i] + (a[(i + 1) % this.N] - a[i]) * f; }

  gridY(px, pz) {
    const g = this.grid, u = Math.min(g.nx - 1.001, Math.max(0, (px - g.x0) / g.s)), v = Math.min(g.ny - 1.001, Math.max(0, (-pz - g.y0) / g.s));
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * g.nx + i, h = g.h;
    return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + g.nx] * (1 - a) + h[k + g.nx + 1] * a) * b;
  }
  /** Ground height, blending the smooth road profile into the terrain beside it. */
  ground(px, pz, p) {
    const over = Math.abs(p.lat) - (p.lat > 0 ? p.wR : p.wL);
    if (over < 1) return p.y;
    const t = Math.min(1, (over - 1) / 7), f = t * t * (3 - 2 * t);
    return p.y + (this.gridY(px, pz) - p.y) * f;
  }
  /** 0 asphalt, 1 kerb, 2 grass, 3 gravel */
  surface(px, pz, p) {
    if (this.paved) { const q = p.lat > 0 ? 0 : 1, o = Math.abs(p.lat) - (q ? p.wL : p.wR); return o > 0 && o < KERB && this.kerb[q][p.i] ? 1 : 0; }
    const side = p.lat > 0 ? 0 : 1, over = Math.abs(p.lat) - (side ? p.wL : p.wR);
    if (over < 0) return 0;
    if (over < KERB && this.kerb[side][p.i]) return 1;
    if (this.hard && over < this.hard[side][p.i]) return 0;   // painted run-off
    const b = this.bounds, u = (px - b[0]) / (b[2] - b[0]) * this.sw | 0, v = (b[3] + pz) / (b[3] - b[1]) * this.sh | 0;
    if (u < 0 || v < 0 || u >= this.sw || v >= this.sh) return 2;
    const k = (v * this.sw + u) * 4;
    return this.splat[k] > 128 ? 3 : this.splat[k + 1] > 128 ? 0 : 2;
  }

  /** Height of what the wheel feels under it, metres: the grain of the asphalt, the kerb and its ribs, ruts in the grass. */
  bumps(p, surf) {
    const s = p.s, l = p.lat * .37 + (p.lat > 0 ? 311 : 0), b = this.bumpy || 1; let h = wave(s / 6.1 + l) * .0042 * b + wave(s / .74 + l * 3) * .0011 * b;
    if (surf === 1) { const o = Math.abs(p.lat) - (p.lat > 0 ? p.wR : p.wL), t = Math.min(1, Math.max(0, o / .4)); h += .026 * t * (2 - t) + .006 * t * ((s / .95) % 1); } else if (surf === 2) h += wave(s / 1.9 + l) * .022; else if (surf === 3) h += wave(s / 1.2 + l) * .034 - .02;
    return h;
  }

  /** Fastest speed at each sample along the racing line for a given car and grip share. */
  speedProfile(car, grip = 1, brake = .9) {
    const { N, h } = this, v = new Float32Array(N), k = new Float32Array(N), X = new Float32Array(N), Z = new Float32Array(N);
    for (let i = 0; i < N; i++) { X[i] = this.x[i] - this.tz[i] * this.line[i]; Z[i] = this.z[i] + this.tx[i] * this.line[i]; }
    for (let i = 0; i < N; i++) {
      const a = (i + 6) % N, b = (i + N - 6) % N, ax = X[i] - X[b], az = Z[i] - Z[b], bx = X[a] - X[i], bz = Z[a] - Z[i];
      k[i] = 2 * (ax * bz - az * bx) / (Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(X[a] - X[b], Z[a] - Z[b]) || 1);
    }
    const mu0 = car.mu * grip, bite = car.bite || 0, soft = u => { const t = Math.min(1, Math.max(0, (u - 18) / 47)); return mu0 * (1 + bite * (1 - t * t * (3 - 2 * t))) * (1 - (car.sag || 0) * Math.max(0, Math.min(u, 95) - 33)); }, lift = car.lift / car.mass, drag = car.drag / car.mass;
    // The car goes light over a crest and heavy in a dip, and a hill helps or hinders the brakes and the engine.
    const L = new Float32Array(N), hill = new Float32Array(N), y = this.y, hh = (8 * h) ** 2; for (let i = 0; i < N; i++) { const a = y[(i + 8) % N], b = y[(i + N - 8) % N]; L[i] = Math.max(-.002, lift + .8 * (a + b - 2 * y[i]) / hh); hill[i] = G * (a - b) / (16 * h); }
    for (let i = 0; i < N; i++) { let mu = soft(130); for (let n = 0; n < 9; n++) { const q = Math.abs(k[i]) - mu * L[i]; v[i] = q > 1e-5 ? Math.min(130, Math.sqrt(mu * G / q)) : 130; mu = (mu + soft(v[i])) / 2; } }
    // Going from one side to the other takes time: the load has to cross the car before the tyres can hold the next bend.
    for (let i = 0; i < N; i++) { const d = Math.abs(k[(i + 7) % N] - k[(i + N - 7) % N]) / (14 * h); if (d > 1e-6) { let u = 60; for (let n = 0; n < 8; n++) u = (u + Math.cbrt((car.flip || FLIP) * (1 + Math.max(0, u - 42) / 24) * G * grip / d)) / 2; v[i] = Math.min(v[i], u); } }
    const left = (i, u) => { const cap = mu0 * Math.max(5, G + L[i] * u * u), lat = Math.abs(k[i]) * u * u / (soft(u) / mu0); return Math.sqrt(Math.max(0, cap * cap - lat * lat)); };   // the low-speed extra works sideways only
    for (let n = 2 * N; n-- > 0;) { const i = n % N, j = (i + 1) % N, u = v[j], a = Math.max(3, left(j, u) * brake + drag * u * u + hill[j]); v[i] = Math.min(v[i], Math.sqrt(u * u + 2 * a * h)); }
    const brakeLimited = v.slice(); for (let i = 0; i < N; i++) v[i] = Math.min(v[i], car.vmax);
    for (let n = 0; n < 2 * N; n++) { const i = n % N, j = (i + 1) % N, u = v[i], a = Math.min(left(i, u) * .55, car.power / (car.mass * Math.max(u, 12))) - drag * u * u - hill[i]; v[j] = Math.min(v[j], Math.sqrt(Math.max(1, u * u + 2 * a * h))); }
    let t = 0; for (let i = 0; i < N; i++) t += h / v[i];
    return { v, brakeLimited, k, time: t };
  }
}
