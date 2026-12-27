// How the hands reach the bike. Kept apart from the touch code so the same numbers can be tested without a phone.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/** Phone angle (radians from straight ahead) to steering, -1..1. Calm around the middle and gentle after it: 10 degrees of phone ask for a fifth, 20 for half, 32 for all. */
export const CALM = .022, FULL = .56;
export const tilt = (t, sens = 1) => { const x = clamp((Math.abs(t) - CALM) * sens / (FULL - CALM), 0, 1); return Math.sign(t) * x ** 1.3; };

/** Steady hands are smoothed, moving hands are followed at once: no tremor on the straights, no delay into a corner. o keeps the state. */
export function smooth(o, steer, dt) {
  const d = (steer - (o.raw ?? steer)) / Math.max(dt, .001); o.raw = steer; o.pace = (o.pace || 0) + (Math.abs(d) - (o.pace || 0)) * (1 - Math.exp(-dt * 14));
  const f = 6.283 * (1.8 + 3.2 * Math.min(o.pace, 2.6)); return o.soft = (o.soft || 0) + (steer - (o.soft || 0)) * (1 - Math.exp(-dt * f));
}
