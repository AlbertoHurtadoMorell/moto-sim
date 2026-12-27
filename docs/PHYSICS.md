# How the bike behaves

Nobody tells the bike how far to lean. The player asks for a lean, simulated hands turn the bars, the tyres push, and the bike follows. To go right the bars go left first, as on a real bike.

## The model

- One rigid body with six freedoms, 242 kg with rider, plus two sprung wheels. 8 fine steps in each 1/120 s.
- **Tyres** (`tyre.js`): round, so the contact point wanders to the side as the bike leans. Side force from slip and from lean. Braking and cornering share one amount of grip. More load gives slightly less grip per kilo.
- **Suspension**: spring, separate damping in and out, end stops.
- **Engine and gears** (`drive.js`): torque curve, engine braking, six gears, automatic, short cut while shifting.
- **One brake**: the rider shares it between front and rear, with less at the front the more the bike leans.
- **Air**: drag that falls when the rider tucks in, a little downforce, a push above the centre of mass that lifts the front.
- **Rider**: moves the shared centre of mass by a few centimetres.
- **Ground**: asphalt, kerb, grass, gravel, each with grip, resistance and drag.

## The hands (`hands.js`)

The stick means "lean this far". The hands know speed and lean and choose the bar angle. They limit the lean to what grip and speed allow. They do not limit what brake and throttle do to a leaning tyre. That is where falls come from.

## Riding help

| | Picks up a sliding bike | Holds back brake and gas at full lean |
|---|---|---|
| None | no | no |
| A little (default) | 60 % | up to 40 % |
| More | fully | up to 70 %, and slightly less lean |

Even with "A little", full brake at full lean ends in a fall.

## Falls (`Bike.judge`)

- **front**: the front tyre slides away under brake or at too much lean.
- **rear**: the rear spins or slides out.
- **high**: the rear slides, grips again and throws the rider over.
- **wall**: a hard hit.

Bike and rider then part and slide as two bodies. The rider is put back on the road at the same place at 50 km/h. The clock does not stop.

## What it does, measured

| | |
|---|---|
| 0 to 100 km/h | 3.4 s |
| Top speed | 338 km/h |
| 300 to 100 km/h | 211 m, 4.0 s |
| Most lean asked for | 60° |
| From 48° on one side to 40° on the other, 144 km/h | 0.88 s |

## Left out on purpose

Tyre heat and wear, fuel, wind, rain, slipstream, a flexing frame, separate front and rear brakes, a twisting rider's own momentum.
