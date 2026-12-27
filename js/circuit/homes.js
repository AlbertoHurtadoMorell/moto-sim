// What people live in, country by country. Each kind draws two houses (four bays each: door, ground window, upper window with something to step out on, upper window)
// into the two rows of the building sheet that are otherwise only used in Riviera and Caspian, and says how its roof is built.
// Colours are drawn as they are; the tint of a wall only makes one house a little lighter, warmer or older than the next.
const css = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`, W = '#efece4';

/** Courses of brick with their own shade each. */
function bricks(p, [r, g, b], joint, rows = 38, per = 15, y0 = 0, y1 = 1, vary = .22) {
  p.R(0, y0, 1, y1 - y0, -.03, joint); const h = (y1 - y0) / rows; for (let j = 0; j < rows; j++) for (let i = -1; i < per; i++) { const l = 1 - vary / 2 + p.r() * vary, k = p.r() < .06 ? .78 : 1; p.R((i + (j % 2) * .5 + .06) / per, y0 + (j + .1) * h, .88 / per, h * .80, 0, css(r * l * k, g * l * k, b * l * k)); }
}
/** Boards. up: standing ones. */
function boards(p, [r, g, b], n, { up = 0, y0 = 0, y1 = 1, vary = .08, lap = .05 } = {}) {
  for (let i = 0; i < n; i++) { const l = 1 - vary / 2 + p.r() * vary, c = css(r * l, g * l, b * l), d = css(r * .52, g * .52, b * .52); if (up) { p.R(i / n, y0, 1 / n, y1 - y0, lap, c); p.R(i / n, y0, .10 / n, y1 - y0, -.02, d); } else { const h = (y1 - y0) / n, y = y0 + i * h; p.R(0, y, 1, h, lap, c); p.R(0, y + h * .5, 1, h * .5, lap * .5, null); p.R(0, y, 1, h * .10, -.02, d); } }
}
/** Undressed field stone. */
function rubble(p, [r, g, b], joint, y0 = 0, y1 = 1, size = .085) {
  p.R(0, y0, 1, y1 - y0, -.05, joint); let y = y0; while (y < y1 - .01) { const h = Math.min(y1 - y, size * (.7 + p.r() * .7)); let x = -p.r() * .1; while (x < 1) { const w = size * (1 + p.r() * 1.9), l = .78 + p.r() * .40, e = .010, q = [[x + e, y + e + p.r() * .008], [x + w - e, y + e + p.r() * .008], [x + w - e - p.r() * .01, y + h - e], [x + e + p.r() * .01, y + h - e]]; p.P(q, .02 + p.r() * .10, css(r * l, g * l, b * l)); if (x < 0) p.P(q.map(([a, c]) => [a + 1, c]), .06, css(r * l, g * l, b * l)); x += w; } y += h; }
}
const lintel = (p, x, y, w, h = .055, c = '#d9d3c5', z = .10) => p.R(x - .03, y, w + .06, h, z, c), sill = (p, x, y, w, c = '#e2ddd0') => p.R(x - .025, y - .032, w + .05, .032, .26, c);
/** Louvred shutters, folded back beside a window. */
function shutter(p, x, y, w, h, c, d) { p.R(x, y, w, h, .12, c); for (let i = 0, n = Math.round(h / .035); i < n; i++) p.R(x + .012, y + .01 + i * h / n, w - .024, h / n * .45, .04, d); }
function door(p, x, w, h, c, { frame = W, light = 1, z = -.36 } = {}) { p.R(x, 0, w, h, z, frame); p.R(x + .022, 0, w - .044, h - .022, z - .04, c); const top = light ? h * .74 : h - .05; if (light) p.R(x + .05, top + .02, w - .1, h * .18, z - .08, '#222a31', 1); for (const [a, b] of [[.06, .42], [.52, .94]]) for (const s of [0, 1]) p.R(x + .05 + s * (w - .1) / 2 + .006, top * a, (w - .1) / 2 - .02, top * (b - a), z - .07, null); p.O(x + w - .06, top * .5, .010, z + .02, '#b9a46a'); }

const DRAWN = {
  /** Farmhouses and flats by the inner sea: render, shutters, iron. */
  med: b => p => { const S = b ? ['#5d6b58', '#46523f'] : ['#6b5a45', '#55452f'], wall = b ? null : W, base = k => { p.start(k, W); if (b) rubble(p, [214, 196, 162], '#b7a888', 0, 1, .075); };
    base(0); if (!b) p.R(0, 0, 1, .16, .06, '#c9c2b2'); p.R(.28, 0, .44, .80, .08, '#d8d0be'); door(p, .32, .36, .74, '#5b4330', { frame: '#cfc6b2' }); p.weather(30);
    base(1); if (!b) p.R(0, 0, 1, .16, .06, '#c9c2b2'); p.R(.30, .24, .40, .54, .07, '#e6dfcf'); p.win(.34, .27, .32, .47, { cross: .7 }); sill(p, .33, .26, .34); for (let i = 0; i < 6; i++) p.R(.355 + i * .055, .28, .009, .45, .10, '#2b2d30'); p.weather(30);
    base(2); p.R(.29, .02, .42, .80, .07, '#e6dfcf'); p.win(.33, .03, .34, .74, { cross: .76 }); shutter(p, .135, .04, .18, .73, ...S); shutter(p, .685, .04, .18, .73, ...S); p.R(.12, 0, .76, .04, .90, '#dedad0'); p.iron(.13, .04, .74, .25, .86); p.weather(24);
    base(3); p.R(.31, .20, .38, .58, .07, '#e6dfcf'); p.win(.35, .24, .30, .50, { cross: .66 }); sill(p, .34, .23, .32); shutter(p, .175, .24, .16, .50, ...S); shutter(p, .665, .24, .16, .50, ...S); p.weather(26); },
  /** Red brick under tile, white sashes. b: the same street in pale render over a brick foot. */
  brick: ([r, g, c], joint, door1 = '#23364d', wide = 1) => b => p => { const base = k => { p.start(k, '#e9e4d8'); if (b) { p.R(0, 0, 1, 1, 0, '#e8e2d3'); if (k < 2) bricks(p, [r, g, c], joint, 9, 15, 0, .24); } else bricks(p, [r, g, c], joint); }, st = '#dcd5c5', win = (x, y, w, h, bars) => { p.win(x, y, w, h, { bars, cross: wide ? .70 : .5, z: -.30, frame: '#f4f3ef' }); if (b) p.R(x - .02, y + h, w + .04, .03, .05, '#d9d2c2'); else { for (let i = 0, n = Math.round((w + .06) / .036); i < n; i++) { const l = .84 + p.r() * .2; p.R(x - .03 + i * .036 + .003, y + h, .030, .085, .03, css(r * l, g * l, c * l)); } } sill(p, x, y, w, st); };
    base(0); door(p, .33, .34, .76, door1); if (b) p.R(.28, .77, .44, .035, .5, '#5b5148'); else lintel(p, .33, .77, .34, .06, st); p.R(.30, 0, .40, .035, .5, '#a8a296'); p.weather(12);
    base(1); win(.16, .26, .68, .48, 2); p.weather(12);
    base(2); win(.22, .26, .56, .48, wide ? 2 : 1); p.weather(10);
    base(3); win(.27, .30, .46, .46, 1); p.weather(10); },
  /** The Ardennes: grey stone and slate, white windows, dark shutters. */
  ardennes: b => p => { const base = k => { p.start(k, W); if (b) rubble(p, [150, 144, 132], '#8d877a', 0, 1, .07); else { p.R(0, 0, 1, 1, 0, '#e9e5da'); if (k < 2) rubble(p, [146, 141, 130], '#8a8478', 0, .24, .07); } }, st = b ? '#c4beb0' : '#a39e92', around = (x, y, w, h) => { for (let i = 0, n = Math.round(h / .09); i < n; i++) for (const s of [0, 1]) { const q = i % 2 ? .075 : .045; p.R(s ? x + w : x - q, y + i * h / n + .004, q, h / n - .008, .06, st); } p.R(x - .07, y + h, w + .14, .07, .08, st); sill(p, x, y, w, st); };
    base(0); around(.32, 0, .36, .76); door(p, .32, .36, .76, '#4b3a2c', { frame: '#e9e6de' }); p.weather(26);
    base(1); around(.30, .28, .40, .46); p.win(.30, .28, .40, .46, { bars: 1, cross: .66, z: -.42, frame: '#f1efe9' }); p.weather(26);
    base(2); around(.33, .22, .34, .52); p.win(.33, .22, .34, .52, { bars: 1, cross: .66, z: -.42, frame: '#f1efe9' }); shutter(p, .10, .22, .17, .52, '#3f4a42', '#2e3731'); shutter(p, .73, .22, .17, .52, '#3f4a42', '#2e3731'); p.weather(22);
    base(3); around(.35, .28, .30, .44); p.win(.35, .28, .30, .44, { bars: 1, cross: .6, z: -.42, frame: '#f1efe9' }); p.weather(22); },
  /** Japan: grooved panels, sliding aluminium windows with the shutter box above, a balcony to dry the washing. */
  japan: b => p => { const base = k => { p.start(k, W); if (b && k > 1) boards(p, [122, 104, 88], 16, { up: 1, vary: .14 }); else { p.R(0, 0, 1, 1, .02, b ? '#d9d2c4' : '#e2dfd6'); for (let i = 1; i < 7; i++) p.R(0, i / 7, 1, .007, -.03, '#b3aea2'); p.R(.497, 0, .007, 1, -.02, '#c3beb2'); } if (k < 2) p.R(0, 0, 1, .10, .05, '#a7a49c'); }, al = '#8d9296', slide = (x, y, w, h, box = 1) => { p.win(x, y, w, h, { bars: 1, cross: 0, z: -.16, frame: al }); if (box) { p.R(x - .02, y + h, w + .04, .085, .34, '#c9c7c0'); p.R(x - .02, y + h, w + .04, .012, .30, '#8c8a84'); } p.R(x - .015, y - .02, w + .03, .02, .16, al); };
    base(0); p.R(.18, .84, .64, .045, 1, '#8b8e90'); p.R(.27, 0, .46, .80, -.12, '#77716a'); p.R(.30, 0, .28, .76, -.20, '#59483a'); for (let i = 0; i < 6; i++) p.R(.325 + i * .042, .04, .006, .68, -.23, '#3c3027'); p.R(.62, .06, .08, .66, -.22, '#aeb8ba', 1); p.R(.545, .30, .012, .18, -.05, '#c9ccce'); p.R(.24, 0, .52, .035, .55, '#b3b1aa'); p.R(.82, .42, .07, .09, .10, '#5a5c5e'); p.weather(16);
    base(1); slide(.10, .08, .80, .66); p.weather(16);
    base(2); slide(.12, .06, .76, .68, 0); p.R(0, 0, 1, .06, .95, '#d3d0c8'); p.R(0, .06, 1, .26, .88, b ? '#8b7a68' : '#d9d6cd'); p.R(0, .335, 1, .018, .94, al); for (let i = 0; i < 5; i++) p.R(i * .25 - .006, .30, .012, .05, .9, al); p.R(.02, .50, .96, .012, .7, '#cfd2d3'); p.weather(14);
    base(3); slide(.20, .28, .60, .44); p.R(.12, .27, .06, .47, .20, '#c9c7c0'); for (let i = 0; i < 3; i++) p.R(.20, .30 + i * .05, .60, .009, .18, '#b9bdbf'); if (p.r() < 2) { p.R(.86, .06, .035, .90, .16, '#a9a69e'); } p.weather(14); },
  /** The Alps: white walls below, dark timber above, a balcony full of flowers. */
  alpine: b => p => { const wood = b ? [118, 82, 54] : [150, 106, 66], base = k => { p.start(k, W); if (k > 1) boards(p, wood, 20, { up: 1, vary: .20 }); else { p.R(0, 0, 1, 1, 0, '#f0ede4'); p.R(0, 0, 1, .12, .05, '#a9a396'); } }, box = (x, y, w) => { p.R(x, y, w, .055, .60, '#6d4a2c'); for (let i = 0; i < 26; i++) { const c = ['#c23a34', '#d8566a', '#e8e0d8', '#b52a30', '#4f7a3c', '#3f6a34'][p.r() * 6 | 0]; p.O(x + p.r() * w, y + .055 + p.r() * .05, .014 + p.r() * .012, .75, c); } };
    base(0); p.R(.27, 0, .46, .82, .05, '#ddd2bd'); door(p, .32, .36, .74, '#6b4a2e', { frame: '#8a6440' }); p.weather(10);
    base(1); p.R(.27, .24, .46, .54, .04, '#ddd2bd'); p.win(.32, .28, .36, .44, { cross: .62, frame: '#8a6440' }); p.R(.16, .27, .13, .46, .12, '#5c7350'); p.R(.71, .27, .13, .46, .12, '#5c7350'); box(.30, .21, .40); p.weather(10);
    base(2); p.win(.30, .04, .40, .72, { cross: 0, frame: '#d8c7a8' }); p.R(0, 0, 1, .05, 1, '#5e4027'); for (let i = 0; i < 12; i++) p.R(i / 12 + .008, .05, .067, .27, .92, css(wood[0] * (.8 + p.r() * .2), wood[1] * (.8 + p.r() * .2), wood[2] * .85)); p.R(0, .32, 1, .035, 1, '#5e4027'); box(.02, .33, .96); p.weather(6);
    base(3); p.R(.27, .24, .46, .50, .10, '#5e4027'); p.win(.31, .28, .38, .42, { cross: .62, frame: '#e2d6bf' }); box(.28, .20, .44); p.weather(6); },
  /** The Gulf: sand coloured boxes, small deep windows, a pierced parapet. */
  gulf: b => p => { const c = b ? '#e6dcc6' : '#dccdb0', lite = b ? '#f1e9d8' : '#eaddc4', base = k => { p.start(k, c); for (let i = 0; i < 3; i++) p.R(0, .30 + i * .3, 1, .006, -.02, '#bfb092'); p.R(0, 0, 1, .14, .06, '#c2b291'); };
    base(0); p.A(.26, 0, .48, .56, .10, lite); p.A(.32, 0, .36, .54, -.5, '#4a3a2a', 0, 1); p.R(.34, 0, .32, .52, -.45, '#5e4a34'); p.R(.495, 0, .012, .52, -.40, '#3a2d20'); p.weather(30);
    base(1); for (const x of [.18, .58]) { p.R(x - .03, .28, .30, .50, .10, lite); p.win(x, .32, .24, .42, { bars: 1, cross: .7, frame: '#6b5a44' }); } p.weather(30);
    base(2); p.R(.24, .10, .52, .72, .55, lite); for (let i = 0; i < 9; i++) for (let j = 0; j < 12; j++) p.R(.265 + i * .054, .13 + j * .055, .028, .032, .10, '#4a3c2c'); p.weather(22);
    base(3); p.R(.30, .24, .40, .44, .08, lite); p.win(.35, .28, .30, .36, { bars: 1, cross: .7, frame: '#6b5a44' }); p.R(0, .80, 1, .20, .16, lite); for (let i = 0; i < 6; i++) p.P([[i / 6 + .03, .84], [i / 6 + .137, .84], [i / 6 + .083, .95]], -.4, '#a99878'); p.weather(20); },
  /** Painted concrete with sliding windows, grilles and cooling units: the ordinary street of a large warm city. */
  concrete: b => p => { const base = k => { p.start(k, b ? '#d9d5cb' : W); if (b) for (let j = 0; j < 12; j++) for (let i = 0; i < 7; i++) p.R((i + (j % 2) * .5) / 7 + .004, j / 12 + .006, 1 / 7 - .008, 1 / 12 - .012, .02, css(206 + p.r() * 18, 201 + p.r() * 18, 188 + p.r() * 18)); if (k < 2) p.R(0, 0, 1, .20, .05, '#a8a398'); }, al = '#b9bdbe', grille = (x, y, w, h) => { for (let i = 0; i <= 8; i++) p.R(x + i * w / 8 - .004, y, .008, h, .12, '#e4e4df'); for (let j = 0; j < 3; j++) p.R(x, y + (j + .5) * h / 3, w, .010, .12, '#e4e4df'); };
    base(0); p.R(.06, 0, .52, .74, -.12, '#8f9598'); for (let i = 0; i < 12; i++) p.R(.06, i * .061, .52, .010, -.05, '#747a7e'); door(p, .66, .26, .72, '#6f5644', { frame: al, light: 0, z: -.2 }); p.weather(44);
    base(1); p.win(.22, .30, .56, .42, { bars: 1, cross: 0, frame: al, z: -.28 }); grille(.22, .30, .56, .42); sill(p, .22, .30, .56, '#cfcabe'); p.weather(44);
    base(2); p.win(.18, .06, .64, .68, { bars: 1, cross: 0, frame: al, z: -.5 }); p.R(0, 0, 1, .07, .85, '#cfcabf'); p.R(0, .07, 1, .22, .78, b ? '#c3beb1' : '#dedacf'); p.R(0, .29, 1, .02, .84, al); p.weather(40);
    base(3); p.win(.26, .28, .48, .42, { bars: 1, cross: 0, frame: al, z: -.28 }); sill(p, .26, .28, .48, '#cfcabe'); p.R(.06, .10, .15, .11, .55, '#dfe0dc'); p.O(.12, .155, .038, .40, '#4a4d50'); p.R(0, .93, 1, .07, .30, '#c9c4b8'); p.weather(44); },
  /** Lapped boards and a veranda. */
  boards: b => p => { const c = b ? [176, 190, 188] : [232, 230, 220], base = k => { p.start(k, W); boards(p, c, 18, { vary: .05 }); if (k < 2) p.R(0, 0, 1, .08, .05, '#8f8b82'); }, trim = '#f6f5f0', win = (x, y, w, h, n) => { p.R(x - .035, y - .035, w + .07, h + .075, .12, trim); p.win(x, y, w, h, { bars: n, cross: .52, z: -.12, frame: trim }); sill(p, x - .02, y - .03, w + .04, trim); };
    base(0); p.R(.29, 0, .42, .80, .12, trim); door(p, .32, .36, .76, '#7a3f34', { z: -.1 }); p.R(0, .90, 1, .06, 1, trim); for (const x of [0, .97]) p.R(x, 0, .03, .92, .9, trim); p.weather(10);
    base(1); win(.20, .24, .60, .50, 2); p.R(0, .90, 1, .06, 1, trim); for (const x of [0, .97]) p.R(x, 0, .03, .92, .9, trim); for (let i = 0; i < 14; i++) p.R(i / 14 + .02, .06, .018, .22, .85, trim); p.R(0, .28, 1, .025, .92, trim); p.weather(10);
    base(2); win(.24, .24, .52, .50, 1); p.weather(8); base(3); win(.29, .28, .42, .44, 1); p.weather(8); }
};
const pale = [0xffffff, 0xf6efe2, 0xe9e6e0, 0xfff6e8, 0xdedad2], red = [0xffffff, 0xf2ddd0, 0xffeccf, 0xd9cbc6, 0xffe2d6, 0xc9beb8], gay = [0xe9d3a6, 0xe6c08a, 0xe8b99a, 0xf0e2c4, 0xdfa883, 0xefd9c0, 0xf2ead6];
/** a, b: the two houses; share: how many of the second. pitch: rise of the roof per metre; gable or hipped; eave: overhang in metres; flat: no roof to speak of; chimney; balcony: 'iron' or 'wood' built solid near the road. */
export const HOMES = {
  med: { a: DRAWN.med(0), b: DRAWN.med(1), share: .25, tints: gay, roofs: [0x9a5a42, 0xa3664c, 0x8c5240, 0x82503f], pitch: .36, eave: .45, chimney: .4, balcony: 'iron' },
  england: { a: DRAWN.brick([158, 88, 66], '#b3a596')(0), b: DRAWN.brick([158, 88, 66], '#b3a596')(1), share: .3, tints: red, roofs: [0x5c4840, 0x4c4a48, 0x66524a, 0x564642], pitch: .80, gable: 1, eave: .35, chimney: 1 },
  dutch: { a: DRAWN.brick([132, 70, 54], '#a89c90', '#1f4436', 0)(0), b: DRAWN.brick([132, 70, 54], '#a89c90', '#1f4436', 0)(1), share: .22, tints: red, roofs: [0x8a4632, 0x74443a, 0x504c4a, 0x7f4a3a], pitch: 1.05, gable: 1, eave: .30, chimney: .8 },
  quebec: { a: DRAWN.brick([150, 92, 74], '#a79b8f', '#4a2f2a', 0)(0), b: DRAWN.ardennes(1), share: .35, tints: red, roofs: [0x55585c, 0x6e7276, 0x4a4c52], pitch: .55, eave: .3, chimney: .5 },
  ardennes: { a: DRAWN.ardennes(0), b: DRAWN.ardennes(1), share: .42, tints: pale, roofs: [0x4a4c52, 0x3f4349, 0x565860, 0x5a5552], pitch: .88, gable: 1, eave: .28, chimney: 1 },
  japan: { a: DRAWN.japan(0), b: DRAWN.japan(1), share: .4, tints: [0xffffff, 0xf2ece0, 0xdfe2e2, 0xe9dcc8, 0xd2d0ca], roofs: [0x4a4f58, 0x3f4349, 0x5c5f66, 0x6a5348, 0x474c50], pitch: .46, eave: .60 },
  alpine: { a: DRAWN.alpine(0), b: DRAWN.alpine(1), share: .45, tints: pale, roofs: [0x54423a, 0x5f4a40, 0x44464b, 0x4d4038], pitch: .42, gable: 1, eave: 1.05, chimney: .8, balcony: 'wood' },
  gulf: { a: DRAWN.gulf(0), b: DRAWN.gulf(1), share: .45, tints: pale, roofs: [0xcbbd9e, 0xd9cdb4, 0xbfb092], flat: 1 },
  latin: { a: DRAWN.concrete(0), b: DRAWN.concrete(1), share: .3, tints: [0xdcb596, 0xe8d9bd, 0xd8ab98, 0xf0ece2, 0xc2ccce, 0xe6d6a8, 0xc89880, 0xf4efe4, 0xd2ddd4], roofs: [0x9a5a42, 0xa3664c, 0x8c5240, 0x8d8a84, 0xb0aba2], pitch: .30, eave: .4, some: .5 },
  east: { a: DRAWN.concrete(0), b: DRAWN.concrete(1), share: .4, tints: [0xf0ece2, 0xe4ddd0, 0xd8d6ce, 0xe9e0cc], roofs: [0x8d8a84, 0xa8a49a, 0x9a5a44], pitch: .34, eave: .4, some: .4 },
  hungary: { a: DRAWN.med(0), b: DRAWN.brick([168, 110, 80], '#c4b6a2', '#4d3a2a', 0)(1), share: .4, tints: [0xf0e2c0, 0xf2ead6, 0xe6d0a4, 0xefe8da], roofs: [0x7f4a38, 0x744636, 0x684640], pitch: .72, gable: 1, eave: .4, chimney: .8 },
  boards: { a: DRAWN.boards(0), b: DRAWN.brick([164, 98, 76], '#b9ac9c', '#3a4a40')(0), share: .4, tints: [0xffffff, 0xf4ead6, 0xdfe6e4, 0xf0dccb], roofs: [0x6e7276, 0x86523f, 0x8a8d90, 0x5f6468], pitch: .46, eave: .55, chimney: .4 },
  stucco: { a: DRAWN.concrete(0), b: DRAWN.boards(0), share: .3, tints: [0xf3ead6, 0xf0cdb4, 0xdfeae6, 0xf6e6b8, 0xf4efe6], roofs: [0xa06a52, 0xc0b39e, 0xcfcabf, 0x966656], pitch: .34, eave: .6 }
};
