// The one clock of the game: always 120 steps a second, however fast the pictures come.
export const STEP = 1 / 120;
export class Clock {
  constructor() { this.left = 0; this.time = 0; }
  /** Runs the steps that fit in dt. Returns how far the picture is between the last two steps, 0 to 1. */
  run(dt, step) { this.left += Math.min(dt, .1); let n = 0; while (this.left >= STEP - 1e-9 && n++ < 14) { this.left -= STEP; this.time += STEP; step(STEP); } this.left = Math.max(0, this.left); return Math.min(1, this.left / STEP); }
}
