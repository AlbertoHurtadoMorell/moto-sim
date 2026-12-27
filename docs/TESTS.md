# Tests

`node test/all.mjs`, or one at a time:

| File | Asks |
|---|---|
| `names` | Is there a real name or private detail anywhere? |
| `ride` | Does lean match speed and radius? Do the bars go the other way first? Does full brake at full lean end in a fall, and light brake not? Speeds, distances. |
| `hold` | A person who holds the phone somewhere and keeps it there: no falls from light turns with any brake or gas, none right after being put back. Phone angle to lean. Sideways pull at full lean. |
| `doll` | Sixty falls of every kind: nobody flies, joints hold, backs do not twist, the slide has a sensible length. |
| `flow` | Stopwatch, sectors, fall, back on the road, pedals. |
| `human` | Does a careful rider with slow reactions, shaky hands and keys or thumbs get round without falling? `node test/human.mjs table` prints more. |
| `lap` | Ten laps by the computer rider without a fall; the same ride at 30, 60 and 120 pictures a second. |

Not covered by any test: how it looks, sounds and feels, and how fast it runs on a real phone.
