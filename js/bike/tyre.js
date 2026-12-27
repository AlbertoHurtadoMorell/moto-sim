// One tyre. Grip is a single amount shared between leaning, braking and driving; past the peak it falls away.
const C = 1.45, B = Math.tan(Math.PI / (2 * C));

/** Share of the most grip there is at a slip of x, where x = 1 is the peak. */
export const curve = x => Math.sin(C * Math.atan(B * x));

/** A leaning round tyre pushes sideways without slipping: this much slip's worth, by camber angle. */
export const camber = g => { const a = Math.min(Math.abs(g), 1.35); return Math.sign(g) * (.185 * a + .145 * a * a); };

/** Grip per newton falls a little as the load grows. */
export const load = N => Math.min(1.06, Math.max(.84, 1 - .045 * (N - 1200) / 1200));

/** kappa: slip along the road, alpha: slip across it (positive: sliding right). Returns force per newton of load: forward and to the left. */
export function push(w, kappa, alpha, lean, mu, out) {
  const sx = kappa / w.kp, sy = alpha / w.ap + camber(lean), p = Math.hypot(sx, sy) + 1e-6, f = mu * curve(p) / p;
  out.x = f * sx; out.y = f * sy; out.p = p; return out;
}

/** The slip across the road that gives a wanted sideways push, or as near as the tyre can get. room: how far past the peak to go. */
export function ask(w, want, kappa, lean, mu, room = 1.05) {
  const sx = kappa / w.kp, max = Math.sqrt(Math.max(.02, room * room - Math.min(sx * sx, .9 * room * room)));
  let sy = want / (mu * C * B); for (let i = 0; i < 5; i++) { const p = Math.hypot(sx, sy) + 1e-6; sy = Math.max(-max, Math.min(max, want / mu * p / curve(Math.min(p, 1)))); }
  return { alpha: (sy - camber(lean)) * w.ap, full: Math.abs(sy) >= max * .999 };
}
