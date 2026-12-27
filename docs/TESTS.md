# Tests

`node test/all.mjs`, or one at a time:

| File | Asks |
|---|---|
| `names` | Is there a real name or private detail anywhere? |
| `ride` | Does lean match speed and radius? Do the bars go the other way first? Does full brake at full lean end in a fall, and light brake not? Speeds, distances. |
| `doll` | After a fall: do bones hold, does the body come to rest at a sensible distance? |
| `flow` | Stopwatch, sectors, fall, back on the road, pedals. |
| `human` | Does a careful rider with slow reactions, shaky hands and keys or thumbs get round without falling? `node test/human.mjs table` prints more. |
| `lap` | Ten laps by the computer rider without a fall; the same ride at 30, 60 and 120 pictures a second. |

Not covered by any test: how it looks, sounds and feels, and how fast it runs on a real phone.
