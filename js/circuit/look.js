// Light and weather. Every circuit names a look; rain turns any look into its wet version.
import * as THREE from '../../lib/three.module.min.js';

const dir = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; };
/** sun: where the key light stands. key: its colour and strength. env: strength of the light from the sky, which also fills every shadow. haze, fog: the air.
    dome: brightness of the sky picture. low: how white the air gets near the horizon. night: lit by floodlights. exp: exposure. shade: cloud shadows on the ground.
    clear: how much of the photographed cloud gives way to open blue sky. */
export const LOOKS = {
  coast: { pic: 'sky', sun: [-.5514, .7415, .3824], key: [0xfff0dc, 6.2], env: .92, clear: .80, haze: [.60, .72, .88], fog: .00056, dome: .96, low: .40, exp: 1.16, shade: .10, cock: 4.3 },
  ardennes: { pic: 'sky-ardennes', sun: dir(218, 40), key: [0xfff2de, 6.4], env: .92, clear: .80, haze: [.52, .66, .86], fog: .00082, dome: .96, low: .34, exp: 1.18, shade: .08, cock: 4.3 },
  brianza: { pic: 'sky-brianza', sun: dir(222, 41), key: [0xffecd0, 6.2], env: .90, clear: .82, haze: [.64, .73, .85], fog: .00084, dome: .96, low: .42, exp: 1.15, shade: .08, cock: 4.3 },
  paulista: { pic: 'sky-paulista', sun: dir(293, 44), key: [0xfff2dc, 6.2], env: .90, clear: .62, haze: [.58, .70, .85], fog: .00066, dome: .94, low: .36, exp: 1.15, shade: .16, cock: 4.3 },
  dusk: { pic: 'sky-dusk', sun: dir(205, 58), key: [0xeef3ff, 4.4], env: .55, haze: [.30, .225, .27], fog: .00052, dome: .95, low: 0, exp: 1.22, shade: 0, night: 1, floor: .10, glow: [.52, .30, .22], cock: 3.4, real: dir(247, 1.5) },
  desert: { pic: null, sun: dir(160, 60), key: [0xf4f7ff, 5.6], env: .62, haze: [.012, .013, .018], fog: .0009, dome: 1, low: 0, exp: 1.22, shade: 0, night: 1, floor: .015, glow: [.034, .031, .034], cock: 4.0, city: .3 },
  neon: { pic: null, sun: dir(120, 62), key: [0xfff6ea, 4.6], env: .66, haze: [.026, .021, .024], fog: .0008, dome: 1, low: 0, exp: 1.24, shade: 0, night: 1, floor: .06, glow: [.044, .037, .040], cock: 3.6, city: 1 } };
// The same skies under other air: softer over a delta, whiter over the sea, warmer over dry country.
const as = (from, name, o) => { LOOKS[name] = { ...LOOKS[from], ...o }; };
as('coast', 'lake', { haze: [.58, .70, .86], fog: .00062, clear: .86 }); as('coast', 'tropic', { key: [0xfff4e2, 6.6], haze: [.60, .76, .92], clear: .70, exp: 1.18 }); as('coast', 'caspian', { key: [0xfff0dc, 6.3], haze: [.70, .75, .82], fog: .00078, low: .5 }); as('coast', 'meseta', { key: [0xffe8c8, 6.5], haze: [.66, .72, .82], fog: .0006, clear: .9 }); as('coast', 'dunes', { key: [0xfff2e0, 6.0], haze: [.66, .75, .85], fog: .00088, low: .5, clear: .55 });
as('ardennes', 'alps', { haze: [.54, .68, .88], fog: .00046, clear: .86 }); as('ardennes', 'island', { haze: [.56, .69, .87], fog: .0006 }); as('ardennes', 'plains', { key: [0xfff0d6, 6.6], haze: [.62, .71, .84], fog: .0006 });
as('brianza', 'delta', { key: [0xffeed8, 5.2], haze: [.68, .73, .79], fog: .0015, low: .6, clear: .6, exp: 1.18 }); as('brianza', 'valley', { key: [0xffe8c6, 6.5], haze: [.67, .72, .80], fog: .0008 });
as('paulista', 'pines', { haze: [.58, .69, .83], fog: .0008 }); as('paulista', 'airfield', { key: [0xfff3e0, 5.9], haze: [.62, .72, .85], fog: .0006 }); as('paulista', 'altiplano', { key: [0xffefd2, 6.4], haze: [.66, .71, .80], fog: .00098, low: .5 });
as('neon', 'harbour', { haze: [.024, .024, .030], fog: .00095, glow: [.040, .040, .050], floor: .05, key: [0xf6f8ff, 5.0] }); as('desert', 'pearl', { haze: [.016, .015, .019], glow: [.045, .038, .036], key: [0xf4f7ff, 5.8] });
// Air has body: by day everything beyond a few hundred metres goes paler and cooler.
for (const l of Object.values(LOOKS)) if (!l.night) l.fog = l.fog * .9 + .00055;
/** a: how hard it rains, 0 a steady shower, 1 a cloudburst. */
export function wet(l, a = 0) {
  const mix = (p, q) => p + (q - p) * a;
  if (l.night) return { ...l, pic: null, rain: 1, key: [l.key[0], l.key[1] * .82], env: l.env * 1.05, haze: l.haze.map((v, i) => v * .6 + [.050, .052, .060][i] * mix(1, 1.35)), fog: mix(.0020, .0040), glow: l.glow.map((v, i) => v * .5 + [.055, .052, .058][i]), exp: l.exp * 1.02, cock: l.cock * .8, over: 1 };
  return { ...l, pic: 'sky-rain', clear: 0, rain: 1, key: [0xdfe6ee, mix(1.1, .8)], env: mix(1.42, 1.2), haze: [mix(.315, .255), mix(.345, .283), mix(.385, .32)], fog: mix(.0020, .0044), dome: mix(.80, .58), low: mix(.35, .8), exp: 1.30, shade: 0, cock: mix(.75, .55) };
}
/** A grey lid of cloud with no rain in it: soft shadows, even light. */
export function cloudy(l) {
  if (l.night) return { ...l, pic: null, over: 1, glow: l.glow.map((v, i) => v * .8 + [.020, .019, .021][i]), haze: l.haze.map((v, i) => v * .9 + [.008, .008, .009][i]) };
  return { ...l, pic: 'sky-rain', clear: 0, dull: 1, key: [0xeaeef2, 1.9], env: 1.72, haze: [.56, .60, .645], fog: l.fog * 1.5 + .0002, dome: 1.10, low: .34, exp: 1.20, shade: 0, cock: 1.35, soft: .62 };
}
const lerp = (a, b, k) => a + (b - a) * k;
/** The look in force. Set before a circuit is built; every module reads the same objects. wet: the most water this session can bring, 0 for a dry one.
    now: how wet the road looks this instant. fall: how hard it rains this instant. k: in changing weather, how far the sky has gone from its dry side a to its wet side b. */
/** How wet everything is right now, shared by the paint, the tyres and the cockpit. x: water, y: how far the threads on the bodywork have run, z: how hard the air drives them back. */
export const WET = { value: new THREE.Vector3() };
export const NOW = { look: LOOKS.coast, wet: 0, now: 0, fall: 0, k: 0, live: null };
export const SUN = new THREE.Vector3(...LOOKS.coast.sun).normalize(), HAZE = new THREE.Color(...LOOKS.coast.haze), GLOW = new THREE.Vector3(...SUN);
/** How wet a road with this much water on it looks: the first film of rain already turns it dark. */
export const sheen = water => water <= 0 ? 0 : water < .5 ? .55 * Math.sqrt(water * 2) : .55 + .9 * (water - .5);
/** sky: one of season.js SKY: { water, dull, live }. */
export function choose(name, sky) {
  const l = LOOKS[name] || LOOKS.coast, w = sky.water, a = Math.min(1, Math.max(0, w * 2 - 1)); NOW.live = null; NOW.k = 0; NOW.storm = w > .75 ? 1 : 0; NOW.ring = w > .75 ? 'wet' : w > .2 ? 'inter' : null;
  if (sky.live) { const A = sky.live === 'turns' ? cloudy(l) : l.night ? cloudy(l) : { ...l, clear: Math.min(l.clear ?? 0, .5) }, B = wet(l, 0); NOW.live = { a: A, b: B, kind: sky.live }; NOW.look = { ...B, key: [new THREE.Color(), 1] }; NOW.wet = .62; blend(sky.live === 'dries' ? 1 : 0); }
  else { NOW.look = w ? wet(l, a) : sky.dull ? cloudy(l) : l; if (w && w < .5) NOW.look = { ...NOW.look, fog: NOW.look.fog * .55, env: l.night ? NOW.look.env : 1.6 }; NOW.wet = sheen(w); HAZE.setRGB(...NOW.look.haze); }
  NOW.now = sheen(w); NOW.fall = w ? .45 + w * .55 : 0; NOW.key = name + '-' + (sky.live || (w ? 'w' + w : sky.dull ? 'dull' : 'dry')); SUN.set(...NOW.look.sun).normalize(); GLOW.set(...(NOW.look.real || NOW.look.sun)).normalize(); return NOW.look;
}
/** Changing weather: k = 0 the dry side, 1 the rain. Everything that is a number moves together. */
export function blend(k) {
  const { a, b } = NOW.live, L = NOW.look; NOW.k = k; for (const n of ['exp', 'env', 'fog', 'dome', 'low', 'cock', 'shade']) L[n] = lerp(a[n], b[n], k);
  L.haze = a.haze.map((v, i) => lerp(v, b.haze[i], k)); if (L.glow) L.glow = a.glow.map((v, i) => lerp(v, b.glow[i], k)); L.key[0].set(a.key[0]).lerp(new THREE.Color(b.key[0]), k); L.key[1] = lerp(a.key[1], b.key[1], k); L.soft = lerp(a.soft ?? 1, .55, k); L.rain = k; HAZE.setRGB(...L.haze);
}
/** The drawing layer of the big closed pieces of the cockpit, which nothing outside can be seen through. */
export const VEIL = 5;
