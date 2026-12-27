# How it is built

Plain ES modules, three.js r169 on WebGL, no build step, no framework. Open the folder with any web server and it runs.

## The parts

| Folder | What | May know about |
|---|---|---|
| `js/bike/` | The motorbike: tyres, suspension, engine, the hands on the bars. `spec.js` holds every number. | the circuit's ground |
| `js/rider/` | Skeleton (`bones`), riding poses (`body`), the body after a fall (`doll`). | three.js vectors only |
| `js/play/` | Clock, laps, one outing (`ride`), computer rider (`pilot`), thumbs, tilt, keys, gamepad (`input`, `feel`, `roll`), phone link (`link`, `remote`). | bike, not the picture |
| `js/show/` | Picture and sound. `pose` is all it learns about the bike. | reads a pose, changes nothing |
| `js/circuit/` | Road, ground, trees, buildings, people. | nothing of the bike |
| `js/main.js` | Ties them together. | all |
| `js/pad.js`, `phone.html` | A phone as handlebars for a computer. | `play/` |
| `make/` | Blender scripts that make `model/bike.glb`. Not needed to play. | |

## One picture

1. `Input.read` gives steer, throttle, brake.
2. `Clock.run` performs as many steps of 1/120 s as have passed. Each step: `Ride.step`, then the bike's state is copied into a `Pose`.
3. The picture is drawn from a blend of the last two poses. A slow phone draws fewer pictures of the same ride.
4. Rider, camera, smoke, sound and screen all follow that blended pose. Nothing flows back.

Physics needs no page: `test/` runs it in Node.

## Taken over from the car game

| Part | How |
|---|---|
| Circuit, scenery, sky, light, dust | taken over, names invented, trimmed to one circuit |
| View (shaders, motion blur, tone), quality steps `pace.js` | taken over, own sharp shadow for the bike added (`shade.js`) |
| Tilt and thumbs, phone link | taken over and cut down; gears, boost and wing removed; other storage and message names, since both games may share one address |
| Racing line | taken over, speeds worked out anew for two wheels |
| Car physics, car models, race rules, menus | not used |

The car game itself was only read, never changed.

## Bike and rider model

`make/parts.py` shapes the parts, `make/paint.py` paints, `make/build.py` bakes and writes the GLB. The parts folder lies outside the repository.

    python make/parts.py /somewhere/parts
    python make/build.py /somewhere/parts model/bike.glb 2048

About 200,000 triangles, 5.4 MB. There is no simpler version for far away yet; rivals will need one.

## Later: several riders

The physics is a function of state and three inputs at a fixed step, so inputs can be sent and replayed. Phones and computers do not promise identical arithmetic to the last digit, so states must be corrected from one side. Nothing of this is built.
