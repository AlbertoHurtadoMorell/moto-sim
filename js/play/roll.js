// A thumb or a key has no feeling for how hard it presses. So a press begins with a part and rolls on to all of it,
// the way a wrist opens a throttle; sliding the thumb down holds less, sliding it up gives everything at once.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const GAS = { from: .50, over: .75 }, BRAKE = { from: .38, over: .95 };

/** t: seconds since the press began. slide: thumb travel in lengths of the pedal, up is positive. */
export const roll = (kind, t, slide = 0) => clamp(kind.from + (1 - kind.from) * clamp(t / kind.over, 0, 1) + slide, .06, 1);
