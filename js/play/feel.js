// How the hands reach the car. Kept apart from the touch code so the same numbers can be tested without a phone.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/** Phone angle (radians from straight ahead) to steering, -1..1. The middle has no dead spot, only a softer start, so there is no step to feel. */
export const tilt = (t, sens = 1) => { const x = t / .35 * sens, q = x * x; return clamp(x * (.45 + .55 * q / (q + .0016)), -1, 1); };

/** Steady hands are smoothed, moving hands are followed at once: no tremor on the straights, no delay into a corner. o keeps the state. */
export function smooth(o, steer, dt) {
  const d = (steer - (o.raw ?? steer)) / Math.max(dt, .001); o.raw = steer; o.pace = (o.pace || 0) + (Math.abs(d) - (o.pace || 0)) * (1 - Math.exp(-dt * 14));
  const f = 6.283 * (3 + 5 * Math.min(o.pace, 2.6)); return o.soft = (o.soft || 0) + (steer - (o.soft || 0)) * (1 - Math.exp(-dt * f));
}

/** Share of the response that is directly proportional; the rest grows with the square, so the edge of the travel has the real bite. */
export const shapeA = v => .74 - .32 * Math.min(1, v / 75);

/** What the car does for the driver in each style, see car.js. */
export const SPORT = { guide: .66, brake: .68, ease: true, bite: .34, tuck: 1, yaw: 1.25, trail: 1, save: 1, limit: .34, air: .6 };
export const PRO = { guide: .12, brake: .86, ease: false, bite: .2, tuck: .4, yaw: 1.05, trail: .6, save: .45, limit: .5, air: 1 };
