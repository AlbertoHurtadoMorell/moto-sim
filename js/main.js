// Ties the parts together: the clock steps the ride, the picture follows. Nothing in here knows how a bike behaves.
import * as THREE from '../lib/three.module.min.js';
import { View } from './show/view.js';
import { raise, warm } from './show/place.js';
import { Camera } from './show/camera.js';
import { Pose } from './show/pose.js';
import { Machine } from './show/machine.js';
import { Shade } from './show/shade.js';
import { Grit } from './show/grit.js';
import { Screen } from './show/screen.js';
import { Sound } from './show/sound.js';
import { Pace } from './show/pace.js';
import { Bike } from './bike/bike.js';
import { Clock } from './play/clock.js';
import { Input } from './play/input.js';
import { Laps } from './play/laps.js';
import { Pilot } from './play/pilot.js';
import { Remote } from './play/remote.js';
import { Ride } from './play/ride.js';

const $ = id => document.getElementById(id), stage = $('stage'), touch = matchMedia('(pointer: coarse)').matches, KEEP = 'motosim';
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(`${KEEP}.${k}`)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(`${KEEP}.${k}`, JSON.stringify(v)); } catch { /* private mode */ } } };
const set = { steer: 'tilt', camera: 'chase', help: '1', sound: 'on', sens: '1', ...store.get('set', {}) };
const G = { auto: false, paused: false, ready: false, k: 1 }, view = new View($('gl')), clock = new Clock(), was = new Pose(), is = new Pose(), now = new Pose(), none = { steer: 0, throttle: 0, brake: 0 }, sound = new Sound(), input = new Input(stage), asked = new URLSearchParams(location.search).get('gfx');
let place, bike, cam, pilot, machine, shade, grit, laps, ride, screen, remote, prev = 0, work = 0, turn = 0;
export const game = window.game = { G, view, clock, now, set, store, sound, controls: input, get bike() { return bike; }, get cam() { return cam; }, get place() { return place; }, get pilot() { return pilot; }, get machine() { return machine; }, get laps() { return laps; }, get ride() { return ride; }, get screen() { return screen; }, get remote() { return remote; }, step, draw, put, go, input: { ...none } };

/** Keeps the pictures coming, see pace.js. */
const pace = new Pace({ phone: touch, set(k) { const [n, s] = pace.steps[k]; view.scale = s; if (view.name !== n) view.set(n); else view.resize(view.w, view.h); }, thin(n) { view.lazy = n; } });
function layout() { const w = innerWidth, h = innerHeight, t = h > w; stage.classList.toggle('turned', t); const W = t ? h : w, H = t ? w : h; stage.style.width = W + 'px'; stage.style.height = H + 'px'; view.resize(W, H); }

function put(s, lat, v = 0) { bike.place(s, lat, v); ride.clear(); fresh(); }
/** After a jump nothing may be blended with what came before it. */
function fresh() { is.read(bike); was.copy(is); now.copy(is); machine.reset(); cam.reset(bike.hint); }
function start() { put(place.T.length - 60, place.T.at(place.T.line, place.T.length - 60)); laps.reset(); }
function step(dt) { was.copy(is); ride.step(dt, G.auto ? pilot.ride(bike, game.input) : screen?.now === 'drive' || G.paused ? game.input : none); is.read(bike); }

/** G.film: a free camera, for looking at the model. */
function draw(dt) {
  const { world, day } = place, home = screen.now !== 'drive' && !G.paused && !G.film; machine.inside(cam.kind === 'helmet' && !home && !now.down && !G.film); machine.update(now, dt, G.k); const doll = machine.doll.on ? machine.doll : null;
  grit.update(dt, now, machine, doll, view.h * view.px * .325 / Math.tan(cam.fov * Math.PI / 360)); shade.draw(view.r, machine.middle, machine.wide, machine.contact, bike.hint, machine.near); world.u.uTime.value += dt; world.assist.uAssist.value = set.help === '0' ? 0 : 1; world.assist.uSpeed.value = now.v; world.assist.uCarS.value = bike.p.s; world.follow(now.x, now.y - .65, now.z, now.yaw);
  const own = cam.update(dt, now, machine.eyes, 1, machine.focus), shot = G.film || (home ? around(dt) : own); view.draw(shot, { v: now.v, yaw: now.yaw, dt, blur: true, own: shot.own, bike: cam.kind === 'chase' ? machine.hull : null, day: day(bike.p.s), roll: cam.roll, at: now });
}
/** While nobody rides, the camera walks slowly round the bike. */
const eye = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 30, near: .1, own: 0 }, look = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
function around(dt) { turn += dt * .10; const a = now.yaw + 2.45 + Math.sin(turn) * .55, r = 4.6; eye.p.set(now.x + Math.sin(a) * r, now.y + .22, now.z + Math.cos(a) * r); look.set(now.x + Math.sin(a - Math.PI / 2) * .75, now.y + .12, now.z + Math.cos(a - Math.PI / 2) * .75); eye.q.setFromRotationMatrix(M.lookAt(eye.p, look, UP)); return eye; }

function loop(t) {
  requestAnimationFrame(loop); const d = t - (prev || t), dt = Math.min(.1, d / 1000); prev = t; if (!G.ready || G.paused || document.hidden) return; const t0 = performance.now();
  const on = screen.now === 'drive', q = input.read(dt || .016); input.straight = Math.abs(now.lean) < .06 && now.v > 20; if (on) Object.assign(game.input, q); for (const k of input.taps.splice(0)) act(k); remote.tick();
  if (screen.now !== 'pause') { now.mix(was, is, G.k = clock.run(dt, step)); now.s = bike.p.s; } draw(screen.now === 'pause' ? 0 : dt || .016); sound.update(now, { inside: cam.kind === 'helmet', doll: machine.doll.on ? machine.doll : null }); if (on) screen.update(dt, now, laps, ride.stuck);
  work = performance.now() - t0; if (on && !asked) pace.tick(d, work);
}

// ---- what buttons and keys do
function go() { sound.wake(); sound.sleep(false); screen.page('drive'); input.clear(); clock.reset?.(); wake(); }
async function act(k) {
  const p = screen.now; if (k === 'pause') { if (p === 'drive') { screen.page('pause'); sound.sleep(true); } else if (p === 'pause') go(); }
  else if (k === 'ride' || k === 'go' || k === 'again') { if (touch) await hold(); if (k !== 'go') start(); go(); }
  else if (k === 'setup' || k === 'pair') { G.from = p; screen.page(k); if (k === 'pair') remote.show(); } else if (k === 'done') { screen.page(G.from || 'home'); }
  else if (k === 'back') { if (p === 'drive' && !ride.gone) { ride.gone = true; again(); } } else if (k === 'camera') { set.camera = set.camera === 'chase' ? 'helmet' : 'chase'; changed('camera'); screen.marks(); }
}
function again() { screen.blink(() => { ride.back(); fresh(); }); }
function changed(k) { store.set('set', set); if (k === 'camera') { cam.kind = set.camera; cam.reset(bike.hint); stage.classList.toggle('inside', set.camera === 'helmet'); } if (k === 'help') bike.help = +set.help; if (k === 'sens') input.sens = +set.sens; if (k === 'sound') { sound.wake(); sound.set(set.sound === 'on'); } if (k === 'steer') input.useTilt = set.steer === 'tilt' && input.tiltLive(); }
/** A phone in the hands: sideways, awake, and asked whether it lets us feel how it is held. */
async function hold() {
  sound.wake(); try { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.then(() => screen_()).catch(() => {}); } catch { /* not on this phone */ }
  screen.marks(); if (set.steer !== 'tilt') { input.useTilt = false; return; } const r = await input.enableTilt(); if (r === 'ok') { input.useTilt = true; input.recentre(); } else { input.useTilt = false; stage.classList.remove('tilt'); screen.say('This phone does not report its tilt. Steer with your left thumb.', 5000); }
}
const screen_ = () => window.screen.orientation?.lock?.('landscape').catch(() => {});
let lock = null; async function wake() { try { lock ??= await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } catch { /* the screen may dim */ } }

async function boot() {
  const bar = k => { $('bar').style.transform = `scaleX(${k})`; }; layout(); addEventListener('resize', layout); stage.classList.toggle('touch-on', touch); if (asked) view.set(asked); else pace.start(pace.k); place = await raise('valles', view, bar); const T = place.T;
  bike = new Bike(T); bike.help = +set.help; input.sens = +set.sens; pilot = new Pilot(T, T.line, .86); cam = new Camera(T); cam.kind = set.camera; stage.classList.toggle('inside', set.camera === 'helmet'); machine = await new Machine().load(view, place.world.u, T, bike.ground); view.scene.add(machine.all); grit = new Grit(view.scene); shade = new Shade(place.world, T); shade.cast(machine.all);
  laps = new Laps(T, store.get('best', null)); ride = new Ride(bike, machine.doll, laps, { fall() { machine.let(bike, is); cam.hit(.9); sound.hit('fall', .9); remote.buzz([60, 40, 90]); }, wall(v) { cam.hit(Math.min(1.2, v * .12)); sound.hit('wall', Math.min(1, v * .12)); }, back: again, line(w) { screen.line(w, laps); if (w === 'lap') store.set('best', laps.best); } }, new Pilot(T, T.line, .68));
  screen = new Screen(stage, T, set, { do: act, change: changed }); remote = new Remote({ stage, input, page: () => screen.now, act, say: (t, ms) => screen.say(t, ms), state: () => ({ v: screen.now === 'drive' ? 'drive' : 'menu', str: input.straight, sens: +set.sens }) }); $('padbtn').hidden = !remote.can; input.onCentre = () => remote.centre(); screen.best(laps);
  start(); sound.set(set.sound === 'on'); await warm(view, () => draw(.016), k => bar(.8 + k * .2)); $('load').hidden = true; screen.page('home'); G.ready = true; requestAnimationFrame(loop);
}
document.addEventListener('visibilitychange', () => { pace.skip = 1; if (document.hidden) { if (screen?.now === 'drive') act('pause'); sound.sleep(true); } else if (screen && screen.now !== 'pause') sound.sleep(false); });
boot().catch(e => { console.error(e); G.error = e; $('load').textContent = String(e.message || e); });
