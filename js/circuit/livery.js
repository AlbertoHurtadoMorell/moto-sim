// What makes each circuit look like itself at the edge of the road, matched against film of real laps there.
/** tone: colour of the asphalt. kerb: painted blocks in order, block: length of one in metres. rim: a line along the outer edge of the kerb.
    inn, out: painted strips behind the kerbs on the inside of a bend and on its exits, [colour, up to how many metres from the road]; several lists take turns from bend to bend.
    rail: a strip that runs along the whole lap. lanes: the markings of a public road. tyre: covers of the tyre walls. ads: which boards stand here, in order. logo: names painted on wide run-offs. leaf: tint of the trees. earth: how worn the grass edge is. */
import { KERB } from './track.js';
const RW = ['#b8231c', '#e4e1d8'], W = '#dcd9d0';
export const LIVERY = {
  southlake: { ads: [9, 6, 3, 9, 0], tone: [.065, .077, .084], kerb: RW, block: 1.6, inn: [[['#2a7a3a', 2.7]]], lanes: 1, leaf: [.90, .96, .84], earth: .2 },
  jiangnan: { ads: [3, 3, 4, 9], tone: [.052, .056, .058], kerb: RW, block: 1.7, inn: [[['#2f9f86', 3.6], [W, 3.9]]], leaf: [.96, .92, .80], earth: .8 },
  isebay: { ads: [9, 11, 6, 3], tone: [.046, .050, .055], kerb: ['#b8231c', '#e4e1d8', '#1f7a45', '#e4e1d8'], block: 1.5, rim: '#8fc3d6', out: [[['#2c7a45', 2.6]], []], inn: [[]], leaf: [1.06, .92, .70], earth: .9, tyre: ['#b3261e', '#e4e0d6', '#1f6f42', '#e4e0d6'] },
  palms: { ads: [11, 0, 6, 9], tone: [.080, .084, .087], kerb: ['#c8452a', '#ece8de'], block: 1.9, rim: '#ece8de', rail: ['#25a5a5', 1.3], inn: [[['#25a5a5', 3.0]]], out: [[['#25a5a5', 2.9], ['#4d1238', 9.4], ['#25a5a5', 11.6]]], logo: 1, leaf: [1, 1, .9], earth: .3 },
  ileverte: { ads: [2, 1, 9, 2], tone: [.080, .090, .111], kerb: RW, block: 1.5, inn: [[['#a8452c', 2.6]], []], leaf: [.88, .98, .82], earth: .3 },
  riviera: { ads: [8, 1, 2, 11], tone: [.060, .064, .069], kerb: RW, block: 1.1, lanes: .3, earth: .3 },
  valles: { ads: [3, 11, 9, 2], tone: [.102, .105, .113], kerb: RW, block: 1.5, inn: [[], [['#2a7a45', 2.6]]], out: [[['#20813f', 4.2], ['#a83226', 6.6]], [['#20813f', 3.4]]], leaf: [.94, .94, .82], earth: .8 },
  murtal: { ads: [11, 0, 9, 8], tone: [.117, .124, .135], kerb: ['#c21a2e', '#e8e5de'], block: 2.1, out: [[['#1a2350', 5.4], ['#8f1a38', 9.4]], [['#1a2350', 4.4]]], inn: [[]], leaf: [.80, .88, .78], earth: .3 },
  midlands: { ads: [8, 11, 9, 8], tone: [.081, .092, .107], kerb: ['#e6e4dd', '#e6e4dd', '#4a4c4e'], block: 1.5, out: [[['#23904a', 2.6]]], inn: [[['#23904a', 2.6]]], leaf: [.94, .94, .80], earth: .5 },
  ardennes: { ads: [9, 2, 3, 9], tone: [.051, .053, .058], kerb: ['#c8321f', '#e8b832'], block: 1.9, out: [[['#b8382a', 2], ['#d8b88a', 2], 9.6], [['#c9d4b4', 2.6], ['#3f8f6a', 3.6]]], inn: [[], [['#2c8a5c', 2.6]]], leaf: [.80, .86, .76], earth: .5 },
  danubia: { ads: [3, 9, 2, 11], tone: [.054, .062, .080], kerb: ['#c0221e', '#e6e3da'], block: 1.6, out: [[['#1f9447', 4.4]], [['#1f9447', 3.2], [W, 3.6]]], inn: [[['#1f9447', 3.0]], []], leaf: [.92, .94, .78], earth: .8 },
  dunes: { ads: [11, 9, 2, 0], tone: [.085, .094, .101], kerb: ['#dba24a', '#e8e5de', '#e8e5de'], block: 1.6, out: [[], [['#2a7a45', 2.6]]], leaf: [.98, 1, .80], earth: .6 },
  brianza: { ads: [2, 10, 9, 3], tone: [.061, .076, .100], kerb: RW, block: 1.6, inn: [[['#23967c', 5.4]]], out: [[['#23967c', 5.8]], [['#23967c', 3.2]]], leaf: [.86, .94, .76], earth: .4 },
  meseta: { ads: [8, 11, 8, 3], tone: [.055, .064, .076], kerb: ['#c8221e', '#e8c22e', '#e8e5de'], block: 1.5, lanes: .25, out: [[['#b01a4c', 5.6], ['#e0c81e', 8.6]], [['#e0c81e', 3], ['#c02a1e', 5.6]]], inn: [[['#c02a1e', 3.2]]], logo: 1, leaf: [.94, .94, .80], earth: .5 },
  caspian: { ads: [10, 1, 11, 10], tone: [.076, .080, .088], kerb: ['#c0221e', '#e8e5de'], block: 1.7, lanes: .7, inn: [[['#3a1f66', 6.4]], [['#c0221e', 2.6]]], out: [[['#c0221e', 2.4]]], zone: [[2360, 2880, [[['#2c7a60', 9]]]], [3340, 3700, [[['#2c7a60', 9]]]]], logo: 1, earth: .3 },
  straits: { ads: [11, 0, 9, 2], tone: [.090, .087, .084], kerb: ['#c0221e', '#e8e5de'], block: 1.6, rim: '#2b54a6', lanes: .25, inn: [[['#d9b21c', 3.0], ['#62b83c', 4.6], [W, 6.4]], [['#2b54a6', 3.4]], []], out: [[['#2b54a6', 3.2], [W, 4.2]], []], earth: .3 },
  redhill: { ads: [9, 3, 11, 2], tone: [.107, .114, .122], kerb: ['#b8231c', '#e4e1d8'], block: 1.6, rim: '#2f62b8', out: [[['#c02a1e', 2], ['#e4e1d8', 2], 8.4], [['#1f9450', 4.6]]], inn: [[['#1f9450', 3.4]]], leaf: [.98, .96, .78], earth: .7 },
  altiplano: { ads: [9, 1, 3, 2], tone: [.075, .080, .093], kerb: ['#c0221e', '#c0221e', '#e6e3da'], block: 1.9, rim: '#e6e3da', out: [[['#1d7a42', 3.6]]], inn: [[], [['#1d7a42', 3.0]]], leaf: [.94, .96, .80], earth: .3 },
  represa: { ads: [3, 9, 3, 4], tone: [.063, .069, .078], kerb: ['#e0c21e', '#2a8a45', '#e8e5de', '#2b54a6'], block: 1.2, inn: [[['#d9bf22', 3.0], ['#2a8a45', 4.4], ['#1f3f86', 9.0]], [['#d9bf22', 2.6]]], out: [[['#35a64c', 3.4]]], leaf: [.86, .96, .72], earth: .5 },
  mojave: { ads: [10, 3, 6, 11], tone: [.075, .083, .086], kerb: ['#c0221e', '#e8e5de'], block: 1.6, lanes: 1, earth: .3 },
  pearl: { ads: [8, 8, 9, 11], tone: [.058, .056, .054], kerb: ['#7d2342', '#e6e2dc'], block: 1.5, out: [[['#8e2c52', 7.4]], [['#c8701c', 6.6], ['#8e2c52', 8.2]], [['#24408e', 8.0]], [['#4a3f96', 5.2], ['#c8701c', 9.0]]], inn: [[['#c8701c', 3.4]], [['#24408e', 3.6]], [['#8e2c52', 3.4]]], earth: .2 },
  marsa: { ads: [11, 4, 8, 0], tone: [.092, .090, .094], kerb: ['#c42a38', '#eae6e2'], block: 1.6, inn: [[['#2f9a92', 3.6], [W, 3.9]], [['#1f6f9a', 4.4]]], out: [[['#2f9a92', 3.4], ['#1f6f9a', 5.6]]], earth: .2 },
  sahra: { ads: [3, 8, 9, 11], tone: [.082, .080, .082], kerb: ['#b8231c', '#e4e1d8'], block: 1.6, inn: [[['#c4c2bc', 4.2]]], out: [[[W, 2.8], ['#3b78c8', 7.4]], [['#c4c2bc', 3.6]]], earth: .2 } };

const hex = c => { const n = parseInt(c.slice(1), 16), f = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; const q = [f(n >> 16), f(n >> 8 & 255), f(n & 255)], l = q[0] * .3 + q[1] * .6 + q[2] * .1; return q.map(v => (l + (v - l) * .84) * .86); };   // paint out of doors is never as pure as on a screen

/** Lays the kerbs where cars really run wide, and the painted strips behind them. Call it once, before a car drives there. */
export function dress(T, id) {
  const L = T.skin = LIVERY[id] || LIVERY.cat, N = T.N, h = T.h, m = d => Math.round(d / h), at = i => (i % N + N) % N, room = (s, i) => T.bar[s][i] - T.w[s][i];
  const bend = new Float32Array(N); { const r = m(45); for (let i = 0; i < N; i++) for (let k = -r; k <= r; k += 2) bend[i] = Math.max(bend[i], Math.abs(T.k[at(i + k)])); }
  // As close to the edge as the racing line of this circuit ever goes, and half a metre more.
  const gap = []; for (const side of [0, 1]) for (let i = 0; i < N; i += 3) gap.push(T.w[side][i] - (side ? -1 : 1) * T.line[i]); gap.sort((a, b) => a - b); const reach = gap[gap.length * .02 | 0] + .5;
  T.band = [0, 1].map(() => new Float32Array(N * 12)); T.hard = [new Float32Array(N), new Float32Array(N)];
  for (const side of [0, 1]) { const sg = side ? -1 : 1, K = T.kerb[side], want = new Uint8Array(N), ok = i => room(side, i) > KERB + .5;
    for (let i = 0; i < N; i++) if (T.w[side][i] - sg * T.line[i] < reach && bend[i] > .0042) for (let k = -m(7); k <= m(14); k++) want[at(i + k)] = 1;
    for (let i = 0; i < N; i++) if (K[i]) want[i] = 1;
    // Stretches of one kind round the lap, as [start, length]. Short gaps close, short scraps go.
    const runs = v => { let z = 0; while (z < N && want[z] === v) z++; if (z === N) return []; const o = []; for (let n = 1; n <= N; n++) { const i = at(z + n); if (want[i] !== v) continue; if (want[at(i - 1)] === v) o.at(-1)[1]++; else o.push([i, 1]); } return o; };
    for (const [a, c] of runs(0)) if (c * h < 14) for (let k = 0; k < c; k++) want[at(a + k)] = 1; for (const [a, c] of runs(1)) if (c * h < 12) for (let k = 0; k < c; k++) want[at(a + k)] = 0;
    for (let i = 0; i < N; i++) K[i] = want[i] && (K[i] || ok(i)) ? 1 : 0; want.set(K);
    const B = T.band[side], H = T.hard[side], put = (i, q, c, w) => { const o = i * 12 + q * 4; B[o] = c[0]; B[o + 1] = c[1]; B[o + 2] = c[2]; B[o + 3] = w; };
    if (L.rail) { const c = hex(L.rail[0]); for (let i = 0; i < N; i++) { const w = Math.min(L.rail[1], room(side, i) - .4); if (w > .4) { put(i, 0, c, w); H[i] = w; } } }
    let nIn = 0, nOut = 0; for (const [a, c] of runs(1)) {
      let k = 0; for (let q = 0; q < c; q++) k += T.k[at(a + q)]; const inner = k * sg < 0, Z = L.zone?.find(z => a * h > z[0] && a * h < z[1]), sets = Z ? Z[2] : inner ? L.inn : L.out; if (!sets?.length) continue;
      const set = sets[(inner ? nIn++ : nOut++) % sets.length]; if (!set.length) continue; const stripes = typeof set[2] === 'number', far = stripes ? set[2] : set.at(-1)[1], cols = set.filter(Array.isArray).map(q => hex(q[0])), pad = m(Math.min(26, far * 3.2));
      for (let q = -pad; q < c + pad; q++) { const i = at(a + q); if (q < 0 || q >= c) { if (want[i] || H[i] > KERB) continue; } const e = Math.min(1, Math.max(0, (Math.min(q, c - 1 - q) + pad) / (pad * 1.6))), grow = e * e * (3 - 2 * e), lim = room(side, i) - .5, W2 = w => Math.max(0, Math.min(lim, w * grow));
        if (stripes) { put(i, 0, cols[0], W2(far)); put(i, 1, cols[1], W2(far)); put(i, 2, cols[0], -W2(far)); } else cols.forEach((col, n) => put(i, n, col, W2(set[n][1]))); for (let n = cols.length; n < 3 && !stripes; n++) put(i, n, cols.at(-1), 0); H[i] = Math.max(H[i], W2(far)); } } }
  return T;
}
