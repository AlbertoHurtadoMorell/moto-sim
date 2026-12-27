// Ties the parts together: the clock steps the bike, the picture follows. Nothing in here knows how a bike behaves.
import * as THREE from '../lib/three.module.min.js';
import { View } from './show/view.js';
import { raise, warm } from './show/place.js';
import { Camera } from './show/camera.js';
import { Pose } from './show/pose.js';
import { Machine } from './show/machine.js';
import { Shade } from './show/shade.js';
import { Grit } from './show/grit.js';
import { Bike } from './bike/bike.js';
import { Clock } from './play/clock.js';
import { Pilot } from './play/pilot.js';

const $ = id => document.getElementById(id), stage = $('stage');
const G = { auto: false, paused: false, ready: false, k: 1 }, view = new View($('gl')), clock = new Clock(), was = new Pose(), is = new Pose(), now = new Pose(); let place, bike, cam, pilot, machine, shade, grit, prev = 0;
export const game = window.game = { G, view, clock, now, get bike() { return bike; }, get cam() { return cam; }, get place() { return place; }, get pilot() { return pilot; }, get machine() { return machine; }, step, draw, put, input: { steer: 0, throttle: 0, brake: 0 } };

function layout() { const w = innerWidth, h = innerHeight, t = h > w; stage.classList.toggle('turned', t); const W = t ? h : w, H = t ? w : h; stage.style.width = W + 'px'; stage.style.height = H + 'px'; view.resize(W, H); }
function put(s, lat, v = 0) { bike.place(s, lat, v); is.read(bike); was.copy(is); machine.reset(); cam.reset(bike.p.i || bike.hint); }
function step(dt) {
  was.copy(is); bike.step(dt, G.auto ? pilot.ride(bike, game.input) : game.input); is.read(bike); machine.doll.step(dt);
  for (const e of bike.events) { if (e === 'fall') { machine.let(bike, is); cam.hit(.9); } else if (e === 'wall') cam.hit(Math.min(1.2, bike.hit * .12)); } bike.events.length = 0;
}

/** G.film: a free camera, for looking at the model. */
function draw(dt) {
  const { world, day } = place; machine.inside(cam.kind === 'helmet'); machine.update(now, dt, G.k); grit.update(dt, now, machine, machine.doll.on ? machine.doll : null, view.h * view.px * .325 / Math.tan(cam.fov * Math.PI / 360)); shade.draw(view.r, machine.middle, machine.wide, machine.contact, bike.hint, machine.near); world.u.uTime.value += dt; world.assist.uAssist.value = 1; world.assist.uSpeed.value = now.v; world.assist.uCarS.value = bike.p.s; world.follow(now.x, now.y - .65, now.z, now.yaw);
  const own = cam.update(dt, now, machine.eyes, 1, machine.focus), shot = G.film || own; view.draw(shot, { v: now.v, yaw: now.yaw, dt, blur: true, own: shot.own, bike: cam.kind === 'chase' ? machine.hull : null, day: day(bike.p.s), roll: cam.roll, at: now });
}
function loop(t) { requestAnimationFrame(loop); const dt = Math.min(.1, (t - (prev || t)) / 1000); prev = t; if (!G.ready || G.paused) return; now.mix(was, is, G.k = clock.run(dt, step)); draw(dt || .016); }

async function boot() {
  layout(); addEventListener('resize', layout); view.set(new URLSearchParams(location.search).get('gfx') || 'high'); place = await raise('valles', view, k => { $('bar').style.transform = `scaleX(${k})`; });
  bike = new Bike(place.T); pilot = new Pilot(place.T, place.T.line, .86); cam = new Camera(place.T); machine = await new Machine().load(view, place.world.u, place.T, bike.ground); view.scene.add(machine.all); grit = new Grit(view.scene); shade = new Shade(place.world, place.T); shade.cast(machine.all); put(place.T.length - 40, 0);
  now.copy(is); await warm(view, () => draw(.016), k => { $('bar').style.transform = `scaleX(${.8 + k * .2})`; }); $('load').hidden = true; G.ready = true; requestAnimationFrame(loop);
}
boot().catch(e => { console.error(e); G.error = e; $('load').textContent = String(e.message || e); });
