# How the bike behaves

Nobody tells the bike how far to lean. The player asks for a lean, simulated hands turn the bars, the tyres push, and the bike follows. To go right the bars go left first, as on a real bike.

## The model

- One rigid body with six freedoms, 242 kg with rider, plus two sprung wheels. 8 fine steps in each 1/120 s.
- **Tyres** (`tyre.js`): round, so the contact point wanders to the side as the bike leans. Side force from slip and from lean. Braking and cornering share one amount of grip. More load gives slightly less grip per kilo.
- **Suspension**: spring, separate damping in and out, end stops.
- **Engine and gears** (`drive.js`): torque curve, engine braking, six gears, automatic, short cut while shifting.
- **One brake**: the rider shares it between front and rear, with less at the front the more the bike leans.
- **Air**: drag that falls when the rider tucks in, a little downforce, a push above the centre of mass that lifts the front.
- **Rider**: hangs off by up to 7.5 cm of the shared centre of mass, sits back on the brakes.
- **Ground**: asphalt, kerb, grass, gravel, each with grip, resistance and drag.

## The hands (`hands.js`)

The stick means "lean this far". The hands know speed and lean and choose the bar angle. They limit the lean to what grip and speed allow. What brake and throttle do to a leaning tyre depends on the riding help.

## Riding help

All numbers are in `HELP` in `spec.js`.

| | None | A little (default) | More |
|---|---|---|---|
| Most lean | 60° | 57° | 53° |
| Brake and gas | nobody watches | held back when the tyre is busy leaning | held back earlier |
| Full brake at full lean | falls | falls | holds |
| Edge of the road | rider's problem | rider stands the bike up just before | the same, earlier |
| Grass and gravel | slippery | cost speed, rarely a fall | the same |
| Too fast for a corner | rider's problem | rider's problem | the bike brakes by itself |

## From phone to lean

`feel.js`: about 1° of calm in the middle, 5° of phone ask for 4° of lean, 10° for 11°, 20° for 30°, 32° for all. The bike is laid over at no more than 80° a second.
Straight ahead is how the phone was held when starting, but never more than 8° from level.

## Turning

At full lean the rider hangs off and shifts the common centre of mass 7.5 cm to the inside. That gives about 1.6 g sideways at 57°. The bend follows from speed: 33 m at 80 km/h, 80 m at 126 km/h, 200 m at 200 km/h. So a corner is made on the brakes, before it.

## Falls (`Bike.judge`)

- **front**: the front tyre slides away under brake or at too much lean.
- **rear**: the rear spins or slides out.
- **high**: the rear slides, grips again and throws the rider over.
- **wall**: a hard hit.

Bike and rider then part and slide as two bodies. The rider is put back on the road at the same place at 50 km/h. The clock does not stop. The first second and a half are gentle, whatever the hands still do.

The body (`doll.js`) can only bend as a person does, and nothing inside it can lift it: its common centre rises no faster than the fall itself threw it.

## What it does, measured

| | |
|---|---|
| 0 to 100 km/h | 3.3 s |
| Top speed | 338 km/h |
| 300 to 100 km/h | 209 m, 3.9 s |
| Most lean asked for, sideways pull | 57°, 1.6 g |
| From 48° on one side to 40° on the other, 144 km/h | 1.28 s |

## Left out on purpose

Tyre heat and wear, fuel, wind, rain, slipstream, a flexing frame, separate front and rear brakes, a twisting rider's own momentum.
