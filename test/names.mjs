// Nothing that belongs to somebody else, and nothing private, may be in what gets published.
// The words themselves must not stand in this repository either, so only their fingerprints do. Add one with: node test/names.mjs add "word"
import { createHash } from 'node:crypto'; import { execSync } from 'node:child_process'; import { readFileSync, writeFileSync } from 'node:fs';
const LIST = new URL('./names.txt', import.meta.url), mark = w => createHash('sha256').update('moto ' + w.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '')).digest('hex').slice(0, 12);
if (process.argv[2] === 'add') { const old = new Set(readFileSync(LIST, 'utf8').split('\n').filter(Boolean)); for (const w of process.argv.slice(3)) old.add(mark(w)); writeFileSync(LIST, [...old].sort().join('\n') + '\n'); process.exit(); }
const bad = new Set(readFileSync(LIST, 'utf8').split('\n').filter(Boolean)), files = execSync('git ls-files -co --exclude-standard', { encoding: 'utf8' }).split('\n').filter(f => f && f !== 'LICENSES.txt' && !/\.(jpg|png|webp|woff2|glb|mp3)$|\.min\.js$/.test(f)); let n = 0;
for (const f of files) readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
  const t = line.replace(/https?:\S+/g, ' ').replace(/[A-Za-z0-9+/=]{200,}/g, ' '), w = t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  for (let k = 0; k < w.length; k++) for (const s of [w[k], w[k] + ' ' + w[k + 1]]) if (bad.has(mark(s))) { console.log(`  FAIL ${f}:${i + 1}: ${s}`); n++; }
  const mail = t.match(/[\w.]+@(gmail|hotmail|icloud|outlook)\.[a-z]+/); if (mail) { console.log(`  FAIL ${f}:${i + 1}: an e-mail address`); n++; }
});
if (!n) console.log('  ok   no real names, nothing private'); process.exit(n ? 1 : 0);
