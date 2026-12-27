// Spectators: thirty-two drawn figures in everyday poses, stood behind the fences, and the small movements that make a full grandstand look alive.
import * as THREE from '../../lib/three.module.min.js';
import { canvasTex, rand } from './geo.js';
import { NOW } from './look.js';

const SHIRT = [[196, 44, 36], [232, 229, 220], [38, 50, 86], [226, 176, 52], [52, 112, 150], [54, 54, 58], [214, 104, 44], [92, 62, 150], [128, 150, 168], [142, 46, 46], [240, 238, 232], [96, 106, 110], [76, 92, 70], [30, 30, 34], [170, 186, 196], [198, 150, 160]], SKIN = [[208, 162, 132], [182, 130, 98], [222, 184, 156], [126, 84, 60], [92, 62, 46], [198, 148, 114]], HAIR = [[36, 27, 22], [72, 52, 36], [22, 20, 20], [134, 104, 68], [104, 98, 92], [168, 140, 96], [120, 62, 34]], LEG = [[44, 56, 88], [34, 36, 42], [92, 98, 108], [150, 136, 112], [58, 72, 104], [196, 188, 170], [40, 40, 40]];
const css = (c, l = 1, a = 1) => `rgba(${c.map(v => Math.min(255, v * l) | 0)},${a})`, W = 160, H = 320, U = 134;

function figure(x, r, wet) {
  const of = a => a[r() * a.length | 0], h = 1.56 + r() * .27, wide = .94 + r() * .24, skin = of(SKIN), shirt = wet && r() < .6 ? [[232, 236, 238], [214, 196, 60], [60, 90, 150], [186, 48, 42]][r() * 4 | 0] : of(SHIRT), leg = of(LEG), hair = of(HAIR), bare = !wet && r() < .34, long = wet || r() < .22, pose = wet && r() < .55 ? 6 : [0, 0, 1, 1, 2, 3, 4, 5][r() * 8 | 0], turn = (r() - .5) * .05, female = r() < .45;
  const X = v => W / 2 + v * U, Y = v => H - 6 - v * U, to = (a, b) => [X(a), Y(b)], limb = (pts, w0, w1, col) => { // a tapering limb along a bent line
    x.fillStyle = col; const n = pts.length; for (let i = 0; i < n - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l, ny = (bx - ax) / l, a = w0 + (w1 - w0) * i / (n - 1), b = w0 + (w1 - w0) * (i + 1) / (n - 1); x.beginPath(); x.moveTo(...to(ax + nx * a, ay + ny * a)); x.lineTo(...to(bx + nx * b, by + ny * b)); x.lineTo(...to(bx - nx * b, by - ny * b)); x.lineTo(...to(ax - nx * a, ay - ny * a)); x.fill(); x.beginPath(); x.arc(X(bx), Y(by), b * U, 0, 7); x.fill(); x.beginPath(); x.arc(X(ax), Y(ay), a * U, 0, 7); x.fill(); } };
  const hip = h * .53, sh = h * .815, hw = (female ? .168 : .160) * wide, sw = (female ? .175 : .205) * wide, st = .075 + r() * .06, lean = (r() - .5) * .04;
  // Legs and shoes.
  for (const s of [-1, 1]) { const f = [s * st * 1.15 + turn, .035], k = [s * st * 1.05, h * .275], p = [s * hw * .52, hip]; limb([p, k], .085 * wide, .062 * wide, css(leg, s < 0 ? 1.08 : .86)); limb([k, f], bare ? .046 : .060 * wide, bare ? .034 : .048, bare ? css(skin, s < 0 ? 1 : .8) : css(leg, s < 0 ? 1 : .8)); x.fillStyle = css(of([[230, 228, 222], [40, 40, 44], [120, 90, 66]]), .9); x.beginPath(); x.ellipse(X(f[0] + s * .02), Y(.028), .068 * U, .036 * U, 0, 0, 7); x.fill(); }
  x.fillStyle = css(leg); x.beginPath(); x.moveTo(...to(-hw, hip + .06)); x.lineTo(...to(hw, hip + .06)); x.lineTo(...to(hw * .98, hip - .07)); x.lineTo(...to(0, hip - .11)); x.lineTo(...to(-hw * .98, hip - .07)); x.fill();
  // Shirt or jacket.
  const hem = hip - (long ? .10 : .02); x.fillStyle = css(shirt); x.beginPath(); x.moveTo(...to(lean - .058, sh + .045)); x.quadraticCurveTo(...to(lean - sw * .9, sh + .03), ...to(lean - sw, sh - .055)); x.quadraticCurveTo(...to(-sw * .84, (sh + hip) / 2), ...to(-hw * 1.07, hem)); x.quadraticCurveTo(...to(0, hem - .02), ...to(hw * 1.07, hem)); x.quadraticCurveTo(...to(sw * .84, (sh + hip) / 2), ...to(lean + sw, sh - .055)); x.quadraticCurveTo(...to(lean + sw * .9, sh + .03), ...to(lean + .058, sh + .045)); x.fill();
  if (r() < .28) { x.fillStyle = css(of(SHIRT), 1); x.save(); x.globalAlpha = .8; const b = sh - .12 - r() * .1; x.fillRect(X(-sw * .80), Y(b), sw * 1.6 * U, .05 * U); x.restore(); }
  // Head: neck, face, hair or cap.
  const hx = lean + turn, hy = h - .115; x.fillStyle = css(skin, .74); x.fillRect(X(hx * .8 - .045), Y(sh + .10), .09 * U, .12 * U); x.fillStyle = css(skin); x.beginPath(); x.ellipse(X(hx), Y(hy), .074 * U, .104 * U, 0, 0, 7); x.fill(); x.fillStyle = css(skin, .66, .55); x.beginPath(); x.ellipse(X(hx + .036), Y(hy - .02), .036 * U, .082 * U, 0, 0, 7); x.fill();
  if (r() < .42 && !wet) { const c = of(SHIRT); x.fillStyle = css(c); x.beginPath(); x.ellipse(X(hx), Y(hy + .028), .082 * U, .082 * U, 0, Math.PI, 0); x.fill(); x.fillStyle = css(c, .7); x.beginPath(); x.ellipse(X(hx - .02), Y(hy + .026), .088 * U, .018 * U, .08, 0, 7); x.fill(); }
  else if (wet && r() < .6) { x.fillStyle = css(shirt, .92); x.beginPath(); x.ellipse(X(hx), Y(hy + .01), .098 * U, .122 * U, 0, Math.PI * .86, Math.PI * .14); x.fill(); }
  else { x.fillStyle = css(hair); x.beginPath(); x.ellipse(X(hx), Y(hy + .022), .084 * U, .092 * U, 0, Math.PI, 0); x.fill(); if (female) { x.fillRect(X(hx - .084), Y(hy + .024), .026 * U, .17 * U); x.fillRect(X(hx + .058), Y(hy + .024), .026 * U, .17 * U); } }
  if (r() < .4) { x.fillStyle = 'rgba(14,14,18,.9)'; x.fillRect(X(hx - .06), Y(hy + .012), .12 * U, .028 * U); }
  // Arms last: they cross the body.
  const sl = long ? css(shirt, .92) : css(skin), A = (s, el, hd) => { const o = [lean + s * (sw - .035), sh - .035]; limb([o, el], .056 * wide, .044 * wide, css(shirt, s < 0 ? 1.06 : .82)); limb([el, hd], .038, .028, long ? css(shirt, s < 0 ? 1 : .8) : css(skin, s < 0 ? 1 : .84)); x.fillStyle = css(skin, s < 0 ? 1.02 : .86); x.beginPath(); x.arc(X(hd[0]), Y(hd[1]), .036 * U, 0, 7); x.fill(); };
  if (pose === 0) { A(-1, [-sw - .035, sh - .30], [-sw - .01, hip - .07]); A(1, [sw + .035, sh - .30], [sw + .01, hip - .07]); }
  if (pose === 1) { A(-1, [-sw - .07, sh - .21], [-.045, h - .05]); A(1, [sw + .07, sh - .21], [.045, h - .05]); x.fillStyle = '#15161a'; x.fillRect(X(-.075), Y(h + .005), .15 * U, .078 * U); }
  if (pose === 2) { const s = r() < .5 ? -1 : 1; A(s, [s * (sw + .10), sh + .15], [s * (sw + .03), sh + .44]); A(-s, [-s * (sw + .035), sh - .30], [-s * (sw + .01), hip - .06]); }
  if (pose === 3) { A(1, [sw + .03, sh - .26], [-.09, sh - .23]); A(-1, [-sw - .03, sh - .27], [.09, sh - .27]); }
  if (pose === 4) { A(-1, [-sw - .13, sh + .02], [-.05, h - .085]); A(1, [sw + .035, sh - .30], [sw + .01, hip - .07]); }
  if (pose === 5) { A(-1, [-sw - .04, sh - .25], [-.13, sh - .33]); A(1, [sw + .04, sh - .25], [.13, sh - .33]); x.fillStyle = '#e8e6df'; x.fillRect(X(.105), Y(sh - .27), .05 * U, .10 * U); }
  // The light comes from above and one side; cloth folds; the crowd shades its own feet.
  x.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 16; i++) { x.strokeStyle = `rgba(${r() < .6 ? '0,0,0' : '255,255,255'},${.05 + r() * .09})`; x.lineWidth = 1.5 + r() * 3; const a = (r() - .5) * .34, b = h * (.1 + r() * .7); x.beginPath(); x.moveTo(...to(a, b)); x.quadraticCurveTo(...to(a + (r() - .5) * .12, b - .06), ...to(a + (r() - .5) * .16, b - .12 - r() * .1)); x.stroke(); }
  let g = x.createLinearGradient(X(-.24), 0, X(.26), 0); g.addColorStop(0, 'rgba(255,248,232,.17)'); g.addColorStop(.42, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(4,8,20,.42)'); x.fillStyle = g; x.fillRect(0, 0, W, H); g = x.createLinearGradient(0, Y(h * .62), 0, Y(0)); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.42)'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over';
  if (pose === 6) { const c = of([[28, 30, 36], [170, 40, 36], [36, 60, 120], [226, 226, 222], [40, 92, 70], [226, 170, 40]]), ty = h + .30; A(1, [sw + .05, sh - .20], [.10, sh - .02]); x.strokeStyle = '#2a2b2e'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(...to(.10, sh - .06)); x.lineTo(...to(.06, ty + .16)); x.stroke(); g = x.createLinearGradient(X(-.5), 0, X(.55), 0); g.addColorStop(0, css(c, 1.25)); g.addColorStop(.5, css(c)); g.addColorStop(1, css(c, .55)); x.fillStyle = g; x.beginPath(); x.moveTo(...to(-.50, ty - .10)); x.bezierCurveTo(...to(-.38, ty + .23), ...to(.46, ty + .23), ...to(.58, ty - .10)); for (let k = 5; k >= 0; k--) x.quadraticCurveTo(...to(-.50 + (k + .5) * .18, ty - .045), ...to(-.50 + k * .18, ty - .10)); x.fill(); x.strokeStyle = 'rgba(0,0,0,.28)'; x.lineWidth = 1.4; for (const k of [-.2, .05, .3]) { x.beginPath(); x.moveTo(...to(.05, ty + .15)); x.quadraticCurveTo(...to(k * .9, ty + .08), ...to(k * 1.25, ty - .07)); x.stroke(); } }
}
/** 8 by 4 figures, each on 1.19 by 2.39 metres. */
export function peopleTex() {
  const r = rand(53), c = document.createElement('canvas'), wet = NOW.wet > 0; c.width = W; c.height = H; const q = c.getContext('2d');
  return canvasTex(W * 8, H * 4, x => { for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { q.clearRect(0, 0, W, H); figure(q, r, wet); x.drawImage(c, i * W, j * H); } }, { clamp: true, aniso: 8 });
}
/** Adds one person to a mesh. at: feet; u: unit vector along the fence, so they face the track. */
export function person(m, at, u, r, k = 1) { const i = r() * 8 | 0, j = r() * 4 | 0, flip = r() < .5, w = W / U / 2 * k, h = H / U * k, y = at[1] - .045 * k, a = [at[0] - u[0] * w, y, at[2] - u[1] * w], b = [at[0] + u[0] * w, y, at[2] + u[1] * w], e = .004, u0 = (i + e) / 8, u1 = (i + 1 - e) / 8, v0 = 1 - (j + 1 - e) / 4, v1 = 1 - (j + e) / 4; m.quad(a, b, [b[0], b[1] + h, b[2]], [a[0], a[1] + h, a[2]], flip ? [u1, v0, u0, v1] : [u0, v0, u1, v1]); }

/** Everybody in the stand shifts about on their own, some jump up, and after dark phones and cameras flash. */
export function alive(mat, flash) {
  const was = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { was?.call(mat, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
      float hq(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5453); }
      vec2 cq(vec2 u){ vec2 id=floor(u*vec2(52.,16.)); float a=hq(id), b=hq(id+7.3), t=uTime; float up=pow(max(0.,sin(t*(.35+a*.5)+b*40.)),14.); return u+vec2(sin(t*(.9+a)+b*30.)*.00042,-(sin(t*(1.4+b*2.)+a*50.)*.0011+up*.0062)); }`)
      .replace('#include <map_fragment>', 'diffuseColor*=textureGrad(map,cq(vMapUv),dFdx(vMapUv),dFdy(vMapUv)); { vec2 dq=vMapUv*vec2(2048.,1024.); diffuseColor.a*=1.+.30*max(0.,.5*log2(max(dot(dFdx(dq),dFdx(dq)),dot(dFdy(dq),dFdy(dq))))); }')
      .replace('#include <emissivemap_fragment>', flash ? '{ totalEmissiveRadiance*=textureGrad(emissiveMap,cq(vMapUv),dFdx(vMapUv),dFdy(vMapUv)).rgb; vec2 id=floor(vMapUv*vec2(52.,16.)); float n=hq(id+floor(uTime*7.+hq(id)*7.)*.37); vec2 f=fract(vMapUv*vec2(52.,16.))-vec2(.5,.62); totalEmissiveRadiance+=vec3(1.,1.02,1.1)*step(.9988,n)*smoothstep(.34,.02,length(f*vec2(1.,.8)))*9.; }' : '#include <emissivemap_fragment>'); };
  const key = mat.customProgramCacheKey?.bind(mat); mat.customProgramCacheKey = () => (key ? key() : '') + 'alive' + !!flash; return mat;
}
