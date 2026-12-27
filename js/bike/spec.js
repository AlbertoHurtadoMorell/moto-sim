// Every number that describes the bike, in one place. SI units. Invented machine: a 1000 cc class prototype.
// Body axes: x right, y up, z back. The origin is the centre of mass of bike and rider sitting straight.

export const G = 9.81, RHO = 1.2;

export const SPEC = {
  mass: 242,                        // bike 162 with fuel, rider in leathers 80
  inertia: [41, 33, 18.5],          // about x (pitch), y (yaw), z (roll)
  height: .655,                     // centre of mass above the road, standing still on its springs
  front: .715, rear: .705,          // from the centre of mass to each axle, along the bike
  caster: 23.5 * Math.PI / 180,     // rake of the fork
  steerMax: .42,                    // how far the bars turn, rad
};

/** R: rolling radius. r: radius of the round tread, what makes a bike lean over its tyre. */
export const WHEEL = {
  f: { R: .300, r: .060, I: .52, mu: 1.84, ap: .150, kp: .095, k: 19500, pre: 470, bump: 1150, reb: 1750, travel: .130 },
  r: { R: .322, r: .092, I: .72, mu: 1.89, ap: .160, kp: .105, k: 25500, pre: 560, bump: 1350, reb: 2050, travel: .130 },
};

export const ENGINE = {
  idle: 3200, limit: 18300, shift: 17500,
  curve: [[2000, 38], [5000, 66], [8000, 92], [10500, 112], [13000, 122], [15500, 121], [17000, 114], [18300, 101], [19000, 0]],
  drag: [5.5, 13],                  // engine braking at the crank, N m: standing and at full revs
  ratios: [13.4, 11.05, 9.4, 8.2, 7.25, 6.45],
  inertia: .019, eff: .95, cut: .032, blip: .055,
};

export const BRAKE = {
  front: 860, rear: 190,            // most torque at each wheel, N m
  build: 7.5, release: 14,          // how fast a hand squeezes and lets go, 1/s
};

export const AIR = {
  drag: [.205, .275],               // half rho Cd A: tucked behind the screen, sitting up
  down: .062, share: .62,           // wings: downforce, and how much of it lands on the front
  height: .10,                      // the push of the air acts this far above the centre of mass
};

/** What the rider can do with a body and two arms. */
export const RIDER = {
  hang: .075, back: .045, fore: .035, drop: .022,   // how far the shared centre of mass moves, m: a third of what the rider's own body does
  move: 5.2,                        // how fast the body follows, 1/s
  save: .30,                        // how much a sliding bike is picked up
  bar: 7,                           // how fast the bars can be turned, rad/s
};

/** grip: share of dry asphalt. roll: resistance. plough: drag that grows with speed. */
export const GROUND = [
  { name: 'asphalt', grip: 1, roll: .013, plough: 0 },
  { name: 'kerb', grip: .93, roll: .016, plough: 0 },
  { name: 'grass', grip: .40, roll: .055, plough: 3 },
  { name: 'gravel', grip: .46, roll: .30, plough: 16 },
];

/** What a fallen bike lies on, in body axes: pegs, bar ends, fairing, tail, tank. */
export const HARD = [[.19, -.30, .22], [-.19, -.30, .22], [.33, .20, -.42], [-.33, .20, -.42], [.21, -.18, -.34], [-.21, -.18, -.34],
  [.12, .32, .82], [-.12, .32, .82], [.165, -.38, .02], [-.165, -.38, .02], [0, .36, -.62], [0, .40, -.10],
  [.055, -.635, -.715], [-.055, -.635, -.715], [.085, -.63, .705], [-.085, -.63, .705]];   // the last four: the edges of the tyres, once the bike lies on them

/** The help the electronics give. A racing bike has traction and wheelie control, and no anti-lock brakes. */
/** Riding help: none, a little, more. room: the share of a tyre's grip that lean, brake and gas together may use before the
    electronics hold back brake and gas (0: they never do). wild: how much of that is given up beyond 45 degrees, so that a fistful of brake
    at full lean still ends on the ground. lean: the most that is asked for. pace: how fast the bike is laid over, rad/s. soft: how it eases into it.
    grass: the most lean off the road. turf: the least grip grass and gravel have; they still cost speed.
    sees: how long before the edge of the road the rider begins to stand the bike up, s. save: how much a sliding bike is picked up.
    wall: how hard a barrier may be brushed, m/s. */
export const HELP = [
  { room: 0, wild: 0, lean: 60 * Math.PI / 180, pace: 2.3, soft: 6, grass: .60, turf: 0, sees: 0, save: 0, wall: 2.2 },
  { room: .86, wild: 1, lean: 57 * Math.PI / 180, pace: 1.5, soft: 4.4, grass: .34, turf: .92, sees: .5, save: 1, wall: 5 },
  { room: .74, wild: 0, lean: 53 * Math.PI / 180, pace: 1.35, soft: 4, grass: .30, turf: 1, sees: .65, save: 1.6, wall: 8 },
];
export const AIDS = { traction: 1, wheelie: 1 };
