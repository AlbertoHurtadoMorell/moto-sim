// Puts the circuit up around the bike: road, hills, stands, trees, light. The building itself is the car game's; this only asks for it in order.
import * as THREE from '../../lib/three.module.min.js';
import { Track } from '../circuit/track.js';
import { loadProps } from '../circuit/props.js';
import { dress } from '../circuit/livery.js';
import { choose, NOW } from '../circuit/look.js';
import { able } from '../play/pilot.js';

const FILES = { valles: { data: () => import('../circuit/track-valles.js'), kind: () => import('../circuit/venue.js').then(m => m.Valles), look: 'coast', bumpy: 1 } };
const breath = (ms = 12) => new Promise(r => setTimeout(r, ms));

/** tell(part done): moves the loading bar. */
export async function raise(id, view, tell = () => {}) {
  const F = FILES[id]; choose(F.look, { water: 0 }); const [data, Kind] = await Promise.all([F.data(), F.kind()]);
  const T = new Track(data); T.id = id; T.drs = []; T.bumpy = F.bumpy; await T.load(); await loadProps(); dress(T, id);
  view.scene = new THREE.Scene(); const world = new Kind(T, view.scene);
  view.onAim = (cam, at) => { world.carpet?.follow(cam, at.x, at.z); world.props?.follow(cam); };
  const plan = T.speedProfile(able(.92), 1, .6); world.brakePoints = braking(T, plan.v); tell(.1);
  await world.load(view.r); const steps = [...world.steps(view.r, plan), ['Shadows', () => world.farShade(view.r)]];
  for (let i = 0; i < steps.length; i++) { const had = view.scene.children.length; await steps[i][1](); for (const c of view.scene.children.slice(had)) c.name ||= steps[i][0]; tell(.15 + (i + 1) / steps.length * .6); await breath(); }
  view.noise = world.noise; view.halo = world.haloMat; view.sun = world.sun; world.ssr.value = 0; world.paintLine(plan);
  view.onTier = t => { world.grass?.forEach(m => { m.visible = t.grass; }); world.carpet?.set(t.grass, t.hdr ? 1 : .5); };
  return { T, world, plan, day: s => NOW.look.night ? world.day(s) : 1 };
}

/** Where riders look for the braking board: before each corner that needs real braking. */
function braking(T, v) {
  const N = T.N, out = []; for (let i = 0; i < N; i++) {
    if (!(v[i] < v[(i + N - 1) % N] && v[i] <= v[(i + 1) % N])) continue; let top = 0; for (let k = 0; k < 130; k++) top = Math.max(top, v[(i - k + N) % N]);
    if (top - v[i] > 20 && (!out.length || i * T.h - out.at(-1) > 120)) out.push(i * T.h - 90);
  } return out;
}

/** Shows everything once behind the loading screen, a few things at a time, so nothing has to be prepared in the middle of a lap. */
export async function warm(view, draw, tell = () => {}) {
  const back = []; view.scene.traverse(o => { if (o === view.sun || !(o.isMesh || o.isPoints || o.isGroup)) return; back.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
  const all = back.map(b => b[0]).filter(o => !o.isGroup), gl = view.r.getContext(), few = 26; view.warm = true;
  if (gl.getExtension('KHR_parallel_shader_compile')) { let left = 1; const until = performance.now() + 12000; try { view.r.compileAsync(view.scene, view.cam).catch(() => {}).then(() => left--); } catch { left = 0; } while (left && performance.now() < until) await breath(20); }
  for (const o of all) o.visible = false;
  for (let i = 0; i < all.length; i += few) { const part = all.slice(i, i + few); for (const o of part) o.visible = true; draw(); gl.finish(); for (const o of part) o.visible = false; tell(i / all.length); await breath(4); }
  view.warm = false; for (const [o, v, c] of back) { o.visible = v; o.frustumCulled = c; }
}
