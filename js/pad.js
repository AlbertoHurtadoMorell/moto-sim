// The phone's page when the game runs on a computer: handlebars, brake and throttle, nothing to load and nothing to draw.
import { Input } from './play/input.js';
import { Link, whole } from './play/link.js';
const $ = i => document.getElementById(i), stage = $('stage'), mark = new URLSearchParams(location.hash.slice(1)), code = mark.get('k'), PARTS = '1';
const layout = () => { const w = innerWidth, h = innerHeight, up = h > w; stage.classList.toggle('turned', up); stage.style.width = (up ? h : w) + 'px'; stage.style.height = (up ? w : h) + 'px'; }; layout(); addEventListener('resize', layout); addEventListener('orientationchange', () => setTimeout(layout, 350));
const input = new Input(stage), show = p => { if (stage.dataset.p !== p) { stage.dataset.p = p; input.clear(); } }, say = (t, p, b) => { $('t').textContent = t; $('p').textContent = p; $('go').hidden = !b; if (b) $('go').textContent = b; $('alt').hidden = true; show('hello'); }; input.active = false;
let link = null, is = { v: 'menu' }, waiting = 0, lock = null, on = false;
const buzz = p => { try { navigator.vibrate?.(p); } catch { /* not offered */ } }, wake = async () => { try { lock ??= await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } catch { /* the phone may dim */ } };

if (!whole(code)) say('This page is a controller', 'Open the game on a computer, choose “Phone as controller”, and point this phone’s camera at the picture there.');
else if (mark.get('v') !== PARTS) say('Scan the picture again', 'Reload the game on the computer, choose “Phone as controller” and scan the picture that appears.');
else say('Your handlebars', 'Hold the phone sideways with both hands. Turn it to lean, brake with the left thumb, open the throttle with the right.', 'Start');

async function start(thumb) {
  try { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); } catch { /* not offered on this phone */ }
  wake(); if (!thumb && await input.enableTilt() !== 'ok') { say('Tilt is switched off', 'This page was refused access to your phone’s movement. Close it, scan the picture again and allow it, or steer with your thumb.', 'Try again'); $('alt').hidden = false; return; }
  input.useTilt = !thumb; stage.classList.toggle('thumb', !!thumb); input.recentre(); on = true; if (link?.live) { told(); return; } look();
  link ??= new Link(code, false, { live() { clearTimeout(waiting); buzz(30); told(); }, lost() { say('The computer is gone', 'Leave this page open. It carries on by itself as soon as the game is back.'); }, say: hear });
}
function look() {
  say('Looking for the computer', 'Leave the game open there.'); clearTimeout(waiting); waiting = setTimeout(() => {
    if (link?.live) return; if (!link?.reach) say('No way through', 'This network blocks the services that bring the two together. Try another Wi-Fi, or mobile data on the phone.'); else if (link.heardof) say('Found, but not connected', 'The computer answers, but the network keeps the two apart. Put both on the same Wi-Fi and scan the picture again.'); else say('The computer does not answer', 'Reload the game on the computer, choose “Phone as controller” and scan the picture that appears.'); waiting = setTimeout(look, 12000);
  }, 14000);
}
$('go').addEventListener('click', () => start(false)); $('alt').addEventListener('click', () => start(true));
function hear(m) { if (m.e === 'centre') input.recentre(); else if (m.e === 'buzz') buzz(m.p); else if (m.e === 'is') { is = m; told(); } }
function told() { if (!on || !link?.live) return; show(is.v === 'drive' ? 'drive' : 'menu'); input.straight = !!is.str; input.sens = is.sens || 1; }
for (const [id, k] of [['pause', 'pause'], ['camera', 'camera'], ['back', 'back'], ['ok', 'go']]) $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); buzz(12); if (id === 'ok') input.recentre(); link?.say({ e: 'tap', k }); });
let was = performance.now(), beat = 0; const r3 = v => Math.round(v * 1000) / 1000;
requestAnimationFrame(function turn(now) { requestAnimationFrame(turn); const dt = Math.min(.05, Math.max(.001, (now - was) / 1000)); was = now; if (!link?.live) return; const s = input.read(dt); input.taps.length = 0; if (is.v === 'drive' || now - beat > 250) { beat = now; link.now([r3(s.steer), r3(s.throttle), r3(s.brake)]); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) link?.say({ e: 'away' }); else { wake(); input.recentre(); } }); addEventListener('pagehide', () => link?.say({ e: 'away' })); window.pad = { input, get link() { return link; }, start };
