// Runs every test. Each one is also a program of its own.
import { spawnSync } from 'node:child_process'; let bad = 0;
for (const t of ['names', 'ride', 'hold', 'doll', 'flow', 'human', 'lap']) { console.log(t); if (spawnSync('node', [new URL(`./${t}.mjs`, import.meta.url).pathname], { stdio: 'inherit' }).status) bad++; } process.exit(bad ? 1 : 0);
