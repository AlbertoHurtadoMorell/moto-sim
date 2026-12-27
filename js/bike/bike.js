// The bike and its rider as one solid body on two tyres. Lean, wheelies, stoppies and falls are never set anywhere: they are what the forces do.
// World axes as in the picture: x east, y up, z south. Body axes: x right, y up, z back. Lean is positive to the left, like the turn it makes.
import { AIR, BRAKE, G, GROUND, HARD, HELP, SPEC, WHEEL } from './spec.js';
import { camber, load, push } from './tyre.js';
import { Drive } from './drive.js';
import { Hands } from './hands.js';
import { Ground } from './ground.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, { sqrt, abs, min, max, cos, sin, exp, atan2, hypot } = Math;

/** Steps of physics inside one step of the game. */
const FINE = 8;
const wheel = (n, z) => ({ n, S: WHEEL[n], z, spin: 0, a: 0, load: 0, s: 0, kappa: 0, alpha: 0, now: 0, surf: 0, slip: 0, on: true, room: 0, spare: 0, fx: 0, fy: 0, lean: 0, g: { p: null }, out: {} });

export class Bike {
  constructor(track) {
    this.T = track; this.ground = new Ground(track); this.drive = new Drive(); this.hands = new Hands(); this.p = track.proj(); this.far = track.proj(); this.events = [];
    this.w = [wheel('f', -SPEC.front), wheel('r', SPEC.rear)]; for (const w of this.w) w.g.p = track.proj();
    // Wheel centres with the springs fully out. Standing still they sink by the sag, and the centre of mass sits at its height.
    for (const w of this.w) { const S = w.S, N = SPEC.mass * G * (w.n === 'f' ? SPEC.rear : SPEC.front) / (SPEC.front + SPEC.rear), sag = (N - S.pre) / S.k; w.y = S.R - SPEC.height - sag; w.sag = sag; }
    this.R = new Float64Array(9); this.q = new Float64Array(4); this.place(0, 0, 0);
  }
  /** Upright on the road, s metres along the lap and lat metres right of the middle. */
  place(s, lat, speed = 0, gear = 0) {
    const o = this.T.pos(s, lat); o.yaw = this.heading(s, o.yaw); const a = o.yaw / 2; this.hint = o.i; const y = this.ground.height(o.x, o.z, o.i), i = o.i, N = this.T.N, slope = Math.atan((this.T.y[(i + 2) % N] - this.T.y[(i + N - 2) % N]) / (4 * this.T.h));
    Object.assign(this, { x: o.x, y: y + SPEC.height, z: o.z, vx: -sin(o.yaw) * speed, vy: slope * speed, vz: -cos(o.yaw) * speed, wx: 0, wy: 0, wz: 0, bar: 0, barRate: 0, ax: 0, ay: 0, az: 0, down: 0, why: '', over: 0, t: 0, scrape: 0, jolt: 0, wide: 0, throwV: 0, hit: 0 });
    const c = cos(slope / 2), d = sin(slope / 2); this.q.set([cos(a) * c, cos(a) * d, sin(a) * c, -sin(a) * d]);   // yaw, then the slope of the road
    for (const w of this.w) { w.spin = speed / w.S.R; w.kappa = w.alpha = w.slip = 0; w.s = w.sag; w.load = SPEC.mass * G / 2; w.on = true; }
    this.hands.reset(); this.events.length = 0; this.turn(); this.look(); let g = gear; if (!g) for (g = 6; g > 1 && this.drive.at(g, this.w[1].spin) < 11000; g--); this.drive.reset(g, this.w[1].spin);
  }
  /** The way the road and its best line run at this place. */
  heading(s, yaw) {
    const T = this.T; if (!T.line) return yaw; const d = 4, i = (s / T.h | 0) % T.N, dl = (T.at(T.line, s + d) - T.at(T.line, s)) / d, bend = 1 + T.at(T.line, s) * (T.k?.[i] || 0); return yaw - atan2(dl, max(.5, bend));
  }
  get speed() { return hypot(this.vx, this.vy, this.vz); }
  get kmh() { return abs(this.v) * 3.6; }
  get gear() { return this.drive.gear; }
  get rpm() { return this.drive.rpm; }

  /** The turning matrix from the quaternion (w, x, y, z). */
  turn() {
    const [w, x, y, z] = this.q, R = this.R; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y + w * z); R[2] = 2 * (x * z - w * y);   // right
    R[3] = 2 * (x * y - w * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z + w * x); R[6] = 2 * (x * z + w * y); R[7] = 2 * (y * z - w * x); R[8] = 1 - 2 * (x * x + y * y);   // up, back
  }
  /** Lean, heading, pitch and speed, measured against the ground under the bike. */
  look() {
    const R = this.R, g = this.w[1].g, nx = g.nx ?? 0, ny = g.ny ?? 1, nz = g.nz ?? 0; this.lean = atan2(R[0] * nx + R[1] * ny + R[2] * nz, R[3] * nx + R[4] * ny + R[5] * nz);
    // Forward along the ground: across the wheels' axle.
    let fx = ny * R[2] - nz * R[1], fy = nz * R[0] - nx * R[2], fz = nx * R[1] - ny * R[0]; const l = hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l; this.fx = fx; this.fy = fy; this.fz = fz;
    this.yaw = atan2(-fx, -fz); this.v = this.vx * fx + this.vy * fy + this.vz * fz; this.leanRate = -(this.wx * fx + this.wy * fy + this.wz * fz); this.turnRate = this.wx * nx + this.wy * ny + this.wz * nz;
    this.nose = -(R[6] * nx + R[7] * ny + R[8] * nz);   // sine of the pitch, nose up
  }

  /** One step of the game, a hundred and twentieth of a second. */
  step(dt, input) {
    this.t += dt; const [f, r] = this.w, D = this.drive; this.stop = r.on ? max(0, 1 - r.load / (260 + (HELP[this.help ?? 1].room ? 420 * min(1, abs(this.lean) * 1.6) : 0))) * (this.hands.brake > .1 ? .25 + .3 * min(1, abs(this.lean)) : 0) : max(0, -this.nose);
    if (!this.down) { this.edge = this.leaving(); this.hands.feel(dt, input, this); D.think(dt, r.spin, this.hands.gas, this.hands.brake, this.lean, r.kappa); } else { this.hands.gas = this.hands.front = this.hands.rear = 0; }
    const R = this.R, H = this.hands; for (const w of this.w) { const c = w.z - H.z, d = w.y - H.y; this.ground.under(this.x + R[6] * c + R[3] * d - R[0] * H.x, this.z + R[8] * c + R[5] * d - R[2] * H.x, this.fx, this.fz, this.hint, w.g); w.surf = w.g.surf; }
    this.T.project(this.x, this.z, this.hint, this.p); this.hint = this.p.i; const h = dt / FINE; this.scrape = 0; this.peakTurn = 0;
    for (let k = 0; k < FINE; k++) this.fine(h); this.walls(); this.look(); this.judge(dt);
  }

  fine(h) {
    const R = this.R, H = this.hands, S = SPEC, M = S.mass; this.turn(); this.look(); let Fx = 0, Fy = -M * G, Fz = 0, Tx = 0, Ty = 0, Tz = 0;
    const add = (fx, fy, fz, rx, ry, rz) => { Fx += fx; Fy += fy; Fz += fz; Tx += ry * fz - rz * fy; Ty += rz * fx - rx * fz; Tz += rx * fy - ry * fx; };
    let total = 0, over = 0, tall = 0, rearPush = 0; const [f, r] = this.w, drop = this.lift || 0;
    const engine = this.down ? 0 : this.drive.pull(h, H.gas, { wheel: r.spin, slip: r.kappa, room: r.room && r.spare, lean: this.lean, nose: this.nose, noseRate: this.noseRate || 0, front: f.load });
    for (const w of this.w) {
      const T = w.S, g = w.g, n0 = g.nx, n1 = g.ny, n2 = g.nz; w.fx = w.fy = 0;
      // The axle: the front one turns with the bars about the raked fork.
      let ax = R[0], ay = R[1], az = R[2]; if (w === f) { const cs = cos(S.caster), sn = sin(S.caster), kx = R[3] * cs + R[6] * sn, ky = R[4] * cs + R[7] * sn, kz = R[5] * cs + R[8] * sn, c = cos(this.bar), s = sin(this.bar); const X = ky * az - kz * ay, Y = kz * ax - kx * az, Z = kx * ay - ky * ax; ax = ax * c + X * s; ay = ay * c + Y * s; az = az * c + Z * s; }
      const lx = -H.x, ly = w.y - H.y, lz = w.z - H.z, cx = R[0] * lx + R[3] * ly + R[6] * lz, cy = R[1] * lx + R[4] * ly + R[7] * lz, cz = R[2] * lx + R[5] * ly + R[8] * lz;   // wheel centre from the centre of mass, springs out
      const an = ax * n0 + ay * n1 + az * n2; w.lean = Math.asin(clamp(an, -1, 1)); let dx = -n0 + an * ax, dy = -n1 + an * ay, dz = -n2 + an * az; const dl = hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
      const q = T.R - T.r, px = cx + dx * q - n0 * T.r, py = cy + dy * q - n1 * T.r, pz = cz + dz * q - n2 * T.r, gap = (this.x + px - g.x) * n0 + (this.y + py - g.y) * n1 + (this.z + pz - g.z) * n2, un = R[3] * n0 + R[4] * n1 + R[5] * n2;
      if (un < .28 || (this.down && gap / un < -.26)) { w.on = false; w.load = 0; w.s = 0; w.spin *= exp(-h * .5); continue; }
      let s = -gap / un; if (s <= 0) { w.on = false; w.load = 0; w.s = max(s, -.05); this.roll(w, h, w === r ? engine : 0, 0); w.kappa *= exp(-h * 20); w.alpha *= exp(-h * 20); if (w === f) this.air = (this.air || 0) + h; continue; }
      if (w === f) this.air = 0; w.on = true;
      // Contact point, now lifted by the spring's travel, and how fast it moves over the ground.
      const X = px + R[3] * s, Y = py + R[4] * s, Z = pz + R[5] * s; let ux = this.vx + this.wy * Z - this.wz * Y, uy = this.vy + this.wz * X - this.wx * Z, uz = this.vz + this.wx * Y - this.wy * X;
      const un0 = ux * n0 + uy * n1 + uz * n2, sv = -un0 / un; ux += R[3] * sv; uy += R[4] * sv; uz += R[5] * sv;
      let tx = n1 * az - n2 * ay, ty = n2 * ax - n0 * az, tz = n0 * ay - n1 * ax; const tl = hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl; const sx = ty * n2 - tz * n1, sy = tz * n0 - tx * n2, sz = tx * n1 - ty * n0;   // forward, right
      const vf = ux * tx + uy * ty + uz * tz, vs = ux * sx + uy * sy + uz * sz, sf = GROUND[w.surf], mu = T.mu * this.grip(sf) * load(w.load) * (w === r ? this.warm ?? 1 : 1), reach = q + T.r * cos(w.lean);
      w.now = atan2(vs, max(abs(vf), 1.2)); const fast = abs(vf) * h; w.alpha += (w.now - w.alpha) * (1 - exp(-max(fast, .004) / .13)); const kn = clamp((w.spin * reach - vf) / max(abs(vf), 4), -1.5, 1.5); w.kappa += (kn - w.kappa) * (1 - exp(-max(fast, .008) / .055));
      const o = push(T, w.kappa, w.alpha, w.lean, mu, w.out), k0 = T.k * s + T.pre * min(1, s / .006) + (sv > 0 ? T.bump : T.reb) * sv, stop = s > T.travel ? 1.8e5 * (s - T.travel) : 0, pull = w === r ? .30 * max(0, w.drive || 0) : 0;
      const spring = max(0, k0 + stop + pull), grow = un - o.y * (sx * R[3] + sy * R[4] + sz * R[5]) + o.x * (tx * R[3] + ty * R[4] + tz * R[5]), N = min(9000, spring / max(.45, grow));
      w.s = s; w.sv = sv; w.load = N; w.mu = mu; w.slip = o.p; w.room = this.room(w, T); w.vs = vs; const A = abs(vf) > .4 ? Math.sign(vf) : vf / .4, drag = N * sf.roll * A + sf.plough * vf * min(1, N / 800), long = o.x * N - drag, side = o.y * N; w.fx = long; w.fy = side; w.drive = o.x * N;
      add(n0 * N + tx * long - sx * side, n1 * N + ty * long - sy * side, n2 * N + tz * long - sz * side, X, Y, Z);
      this.roll(w, h, w === r ? engine : 0, o.x * N, reach); total += N; const rx = -this.fz, rz = this.fx; over -= N * -(X * rx + Z * rz); tall -= N * (X * n0 + Y * n1 + Z * n2); if (w === r) rearPush = side;
      if (w === f) { this.trail = side; }
    }
    // Air: drag on whoever sits up, and the wings.
    const v2 = this.v * abs(this.v), D = AIR.drag[1] + (AIR.drag[0] - AIR.drag[1]) * (this.down ? 0 : H.tuck), dn = AIR.down * v2, hy = AIR.height; add(-this.fx * D * v2, -this.fy * D * v2, -this.fz * D * v2, R[3] * hy, R[4] * hy, R[5] * hy);
    for (const [z, k] of [[-S.front, AIR.share], [S.rear, 1 - AIR.share]]) add(-R[3] * dn * k, -R[4] * dn * k, -R[5] * dn * k, R[6] * z, R[7] * z, R[8] * z);
    // The wheels are gyroscopes: turning them sideways tips the bike, and tipping it turns them.
    const L = f.S.I * f.spin + r.S.I * r.spin, gx = L * (this.wy * R[2] - this.wz * R[1]), gy = L * (this.wz * R[0] - this.wx * R[2]), gz = L * (this.wx * R[1] - this.wy * R[0]); Tx += gx; Ty += gy; Tz += gz;
    if (!this.down) {
      const gyro = -(gx * this.fx + gy * this.fy + gz * this.fz); if (total > 200) { over /= total; tall /= total; }
      const q = this.ask ??= {}; Object.assign(q, { v: this.v, lean: this.lean, leanRate: this.leanRate, load: total, over, tall: max(.2, tall), roll: S.inertia[2], mass: M, gyro, turn: this.turnRate, rearPush, frontLoad: f.load, frontSlip: f.kappa, frontLean: f.lean, frontGrip: f.S.mu * this.grip(GROUND[f.surf]) * load(f.load), frontAlpha: f.now, bar: this.bar });
      this.barRate = H.steer(q); this.bar = clamp(this.bar + this.barRate * h, -S.steerMax, S.steerMax);
      // With the front wheel in the air only the rider's hips can tip the bike.
      if (f.load < 200 && this.v > 5) { const k = (1 - f.load / 200) * clamp((H.goal - this.lean) * 420 - this.leanRate * 130, -170, 170); Tx -= this.fx * k; Ty -= this.fy * k; Tz -= this.fz * k; }
      // Feet: below a brisk run the rider holds the bike up, like anybody at a kerb.
      const feet = clamp((6.5 - abs(this.v)) / 4, 0, 1); if (feet > 0) { const want = H.goal * .5 * clamp(this.v / 5, 0, 1), k = feet * (-(this.lean - want) * 2600 - this.leanRate * 420); Tx -= this.fx * k; Ty -= this.fy * k; Tz -= this.fz * k; const yk = feet * -this.turnRate * (abs(this.v) < .6 ? 300 : 20); Ty += yk; }
    } else this.scratch(add);
    // Move and turn.
    const iv = h / M; this.ax = Fx / M; this.ay = Fy / M; this.az = Fz / M; this.vx += Fx * iv; this.vy += Fy * iv; this.vz += Fz * iv; this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h;
    const I = S.inertia, a = R[0] * this.wx + R[1] * this.wy + R[2] * this.wz, b = R[3] * this.wx + R[4] * this.wy + R[5] * this.wz, c = R[6] * this.wx + R[7] * this.wy + R[8] * this.wz;
    const ta = R[0] * Tx + R[1] * Ty + R[2] * Tz, tb = R[3] * Tx + R[4] * Ty + R[5] * Tz, tc = R[6] * Tx + R[7] * Ty + R[8] * Tz;
    const A = a + h * (ta - (I[2] - I[1]) * b * c) / I[0], B = b + h * (tb - (I[0] - I[2]) * c * a) / I[1], C = c + h * (tc - (I[1] - I[0]) * a * b) / I[2]; this.noseRate = A;
    this.wx = R[0] * A + R[3] * B + R[6] * C; this.wy = R[1] * A + R[4] * B + R[7] * C; this.wz = R[2] * A + R[5] * B + R[8] * C;
    const Q = this.q, [w, x, y, z] = Q, hx = this.wx * h / 2, hy2 = this.wy * h / 2, hz = this.wz * h / 2; Q[0] = w - hx * x - hy2 * y - hz * z; Q[1] = x + hx * w + hy2 * z - hz * y; Q[2] = y + hy2 * w + hz * x - hx * z; Q[3] = z + hz * w + hx * y - hy2 * x;
    const l = 1 / hypot(Q[0], Q[1], Q[2], Q[3]); for (let i = 0; i < 4; i++) Q[i] *= l;
  }

  /** Down on its side: every hard part that touches the ground pushes back and scrapes along. */
  scratch(add) {
    const R = this.R, g = this.w[1].g, rough = g.surf > 1, mu = [.42, .45, .62, .85][g.surf], K = rough ? 26000 : 60000, C = rough ? 2600 : 1500; let n = 0;
    for (const [a, b, c] of HARD) {
      const X = R[0] * a + R[3] * b + R[6] * c, Y = R[1] * a + R[4] * b + R[7] * c, Z = R[2] * a + R[5] * b + R[8] * c, gap = (this.x + X - g.x) * g.nx + (this.y + Y - g.y) * g.ny + (this.z + Z - g.z) * g.nz; if (gap > 0) continue;
      const ux = this.vx + this.wy * Z - this.wz * Y, uy = this.vy + this.wz * X - this.wx * Z, uz = this.vz + this.wx * Y - this.wy * X, un = ux * g.nx + uy * g.ny + uz * g.nz, N = clamp(-K * gap - C * un, 0, 9000), sx = ux - un * g.nx, sy = uy - un * g.ny, sz = uz - un * g.nz, v = hypot(sx, sy, sz), k = -mu * N * min(1, v / .5) / (v + 1e-6);
      add(g.nx * N + sx * k, g.ny * N + sy * k, g.nz * N + sz * k, X, Y, Z); n++; if (v > 3) this.scrape = min(1, this.scrape + v * N * 4e-7);
    }
    if (n) { const rise = max(0, -(this.vx * g.nx + this.vz * g.nz) / g.ny) + 1; if (this.vy > rise) this.vy += (rise - this.vy) * .2; const k = rough ? .996 : .9985; this.wx *= k; this.wy *= k; this.wz *= k; }
  }

  /** Does the road end soon, along the bend the bike is riding? Turning in too tight is seen early. Running wide, the rider keeps turning until the last moment. */
  leaving() {
    const see = HELP[this.help ?? 1].sees; if (!see || abs(this.lean) < .3) return false; const T = this.T, side = this.turnRate * hypot(this.vx, this.vz);   // sideways pull, to the left
    const at = t => { const k = side * t * t / 2, x = this.x + this.vx * t + this.fz * k, z = this.z + this.vz * t - this.fx * k, q = T.project(x, z, this.hint, this.far) || this.far; return T.surface(x, z, q) > 1 ? q.lat : 0; };
    const soon = at(see); return soon * this.lean < 0 ? true : at(.28) !== 0;
  }
  /** The ground's share of dry asphalt. */
  grip(ground) { return max(ground.grip, this.down ? 0 : HELP[this.help ?? 1].turf); }
  /** How much slip along the road this tyre has left, after what the lean already takes. 0: nobody is watching. */
  room(w, T) {
    const h = HELP[this.help ?? 1]; if (!h.room) return 0; const l = clamp((abs(this.lean) - .80) / .12, 0, 1), most = h.room + (h.wild * .55) * l * l, side = w.alpha / T.ap + camber(w.lean);
    w.spare = T.kp * sqrt(max(.012, h.room * h.room - side * side)); return T.kp * sqrt(max(.012, most * most - side * side));
  }
  /** Lets go of a brake that is about to lock its wheel. */
  bite(w) { return w.room && abs(this.v) > 3 ? clamp((w.kappa + w.room) / (w.room * .45), 0, 1) : 1; }

  /** Spins one wheel. push: what the road takes, N forward on the bike. */
  roll(w, h, engine, push, reach = w.S.R) {
    const H = this.hands, rear = w === this.w[1], I = w.S.I + (rear ? this.drive.drum : 0), brake = rear ? H.rear * BRAKE.rear : H.front * BRAKE.front;
    let n = w.spin + h * (engine - push * reach) / I; const b = h * brake * this.bite(w) / I; n = abs(n) <= b ? 0 : n - Math.sign(n) * b; w.spin = n; w.a += n * h; w.lock = brake > 60 && abs(n * w.S.R) < abs(this.v) * .5 && this.v > 5;
  }

  /** Has the rider still got it? */
  judge(dt) {
    if (this.down) { this.over += dt; return; } const l = abs(this.lean), out = -this.leanRate * Math.sign(this.lean), [f, r] = this.w;
    this.jolt += ((out > 3.2 && l > .2 ? out : 0) - this.jolt) * min(1, dt * 40);
    if (l > 1.26) this.fall(f.slip > r.slip ? 'front' : 'rear');                      // the fairing is on the road
    else if (this.jolt > 5.0) this.fall('high');                                      // the rear tyre bit again and threw them
    else if (this.nose > .82 || this.nose < -.72) this.fall('flip');
    else if (abs(this.slide()) > .95 && this.v > 7) this.fall('rear');
  }
  /** How far the bike points away from where it goes. */
  slide() { const v = hypot(this.vx, this.vz); if (v < 4) return 0; return Math.asin(clamp((this.vx * this.fz - this.vz * this.fx) / v, -1, 1)); }
  fall(why) { if (this.down) return; this.down = 1; this.why = why; this.over = 0; this.events.push('fall'); }

  /** Barriers. A brush at a shallow angle can be ridden away from; more than that cannot. */
  walls() {
    const T = this.T, p = this.p, side = p.lat > 0 ? 0 : 1, a = T.bar[side], lim = a[p.i] + (a[(p.i + 1) % T.N] - a[p.i]) * p.f - .55, over = abs(p.lat) - lim; if (over <= 0) return;
    const sg = p.lat > 0 ? 1 : -1, nx = p.tz * sg, nz = -p.tx * sg, vn = this.vx * nx + this.vz * nz; this.x += nx * min(over, .4); this.z += nz * min(over, .4); if (vn >= 0) return;
    const k = this.down ? 1.25 : 1.15; this.vx -= k * vn * nx; this.vz -= k * vn * nz; const v = exp(vn * .035); this.vx *= v; this.vz *= v; this.wy += clamp(vn * .15 * sg, -3, 3); this.hit = -vn; this.events.push('wall'); if (-vn > HELP[this.help ?? 1].wall) this.fall('wall');
  }
}
export { HARD };
