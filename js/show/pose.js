// What the picture needs to know about the bike. Two of these, a step apart, are blended so that the picture is smooth whatever the screen's rate.
const KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'v', 'lean', 'leanRate', 'turnRate', 'nose', 'bar', 'f', 'r', 'fa', 'ra', 'fload', 'rload', 'fslip', 'rslip', 'fkappa', 'rkappa', 'hx', 'hy', 'hz', 'tuck', 'gas', 'brake', 'rpm', 'ax', 'ay', 'az', 'slide', 'scrape', 'goal', 'save', 'nx', 'ny', 'nz'];
/** Which way the next corner goes: 1 left, -1 right, 0 none near. */
function next(T, s, v) { if (!T.k) return 0; const n = T.N, i = Math.floor(s / T.h), far = Math.max(12, v * 3.4 / T.h); for (let j = 2; j < far; j += 2) { const k = T.k[(i + j) % n]; if (Math.abs(k) > 1 / 170) return Math.sign(k); } return 0; }
export class Pose {
  constructor() { for (const k of KEYS) this[k] = 0; this.q = [1, 0, 0, 0]; this.yaw = 0; this.gear = 1; this.next = 0; this.down = 0; this.why = ''; }
  read(b) {
    const [f, r] = b.w, H = b.hands; this.x = b.x; this.y = b.y; this.z = b.z; this.vx = b.vx; this.vy = b.vy; this.vz = b.vz; this.v = b.v; this.lean = b.lean; this.leanRate = b.leanRate; this.turnRate = b.turnRate; this.nose = b.nose; this.bar = b.bar;
    this.f = f.s; this.r = r.s; this.fa = f.a; this.ra = r.a; this.fload = f.load; this.rload = r.load; this.fslip = f.on ? f.slip : 0; this.rslip = r.on ? r.slip : 0; this.fkappa = f.kappa; this.rkappa = r.kappa;
    this.hx = H.x; this.hy = H.y; this.hz = H.z; this.tuck = H.tuck; this.gas = H.gas; this.brake = H.brake; this.goal = H.goal; this.save = H.save; this.rpm = b.rpm; this.ax = b.ax; this.ay = b.ay; this.az = b.az; this.slide = b.slide(); this.scrape = b.scrape; this.nx = r.g.nx ?? 0; this.ny = r.g.ny ?? 1; this.nz = r.g.nz ?? 0;
    this.q[0] = b.q[0]; this.q[1] = b.q[1]; this.q[2] = b.q[2]; this.q[3] = b.q[3]; this.yaw = b.yaw; this.gear = b.gear; this.next = this.brake > .1 ? next(b.T, b.p.s, b.v) : 0; this.down = b.down; this.why = b.why; this.fsurf = f.on ? f.surf : -1; this.rsurf = r.on ? r.surf : -1; return this;
  }
  copy(o) { for (const k of KEYS) this[k] = o[k]; for (let i = 0; i < 4; i++) this.q[i] = o.q[i]; this.rest(o); return this; }
  rest(o) { this.yaw = o.yaw; this.gear = o.gear; this.next = o.next; this.down = o.down; this.why = o.why; this.fsurf = o.fsurf; this.rsurf = o.rsurf; }
  mix(a, b, k) {
    for (const n of KEYS) this[n] = a[n] + (b[n] - a[n]) * k; const s = a.q[0] * b.q[0] + a.q[1] * b.q[1] + a.q[2] * b.q[2] + a.q[3] * b.q[3] < 0 ? -1 : 1; let l = 0;
    for (let i = 0; i < 4; i++) { this.q[i] = a.q[i] * (1 - k) + b.q[i] * s * k; l += this.q[i] ** 2; } l = 1 / Math.sqrt(l); for (let i = 0; i < 4; i++) this.q[i] *= l;
    this.rest(b); let d = b.yaw - a.yaw; d -= Math.round(d / 6.2831853) * 6.2831853; this.yaw = a.yaw + d * k; return this;
  }
}
