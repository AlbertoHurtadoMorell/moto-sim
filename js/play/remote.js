// The computer's side of the phone controller: the picture to scan, and what the phone sends turned into riding.
import { Link, secret, whole } from './link.js';
const $ = i => document.getElementById(i), KEY = 'motosim-pad', PARTS = 1;   // PARTS: phone and computer must speak the same version

export class Remote {
  /** c: { stage, input, page(), act(what), say(text, ms), state() }. */
  constructor(c) { this.c = c; this.live = false; this.quiet = 0; this.told = ''; this.can = typeof RTCPeerConnection === 'function' && !matchMedia('(pointer: coarse)').matches && !!crypto.subtle; let k = null; try { k = sessionStorage.getItem(KEY); } catch { /* private mode */ } if (this.can && whole(k)) this.start(k); }
  start(k) { if (this.link) return; this.code = k; this.link = new Link(k, true, { live: () => this.came(), lost: () => this.went(), now: a => this.steer(a), say: m => this.heard(m) }); }
  async show() {
    if (!this.link) { const k = secret(); try { sessionStorage.setItem(KEY, k); } catch { /* then only for this page */ } this.start(k); }
    const url = `${new URL('phone.html', location.href).href.split(/[?#]/)[0]}#k=${this.code}&v=${PARTS}`; if (this.drawn !== url) { const { renderSVG } = await import('../../lib/uqr.js'); $('pr-pic').innerHTML = renderSVG(url, { border: 2, ecc: 'M', pixelSize: 8 }); this.drawn = url; } this.paint();
  }
  paint() { $('pr-say').textContent = this.live ? 'Your phone is the controller now' : 'Waiting for your phone'; this.c.stage.classList.toggle('far', this.live); }
  came() { this.live = true; this.told = ''; this.quiet = 0; this.paint(); if (this.c.page() === 'pair') setTimeout(() => { if (this.live && this.c.page() === 'pair') this.c.act('done'); }, 1300); else this.c.say('Your phone is the controller now', 2600); }
  went() { this.live = false; this.c.input.far = null; this.paint(); if (this.c.page() === 'drive') this.c.act('pause'); this.c.say('The phone is gone. Open its page again and it carries on.', 7000); }
  steer([, s, g, b]) { this.quiet = 0; const f = this.c.input.far, far = !this.link.direct; this.aim = +s || 0; this.c.input.far = { steer: far && f ? f.steer : this.aim, gas: +g || 0, brk: +b || 0, t: performance.now(), keep: far ? 1300 : 450 }; }
  heard(m) {
    this.quiet = 0; const p = this.c.page(); if (m.e === 'away') { this.c.input.far = null; if (p === 'drive') this.c.act('pause'); return; } if (m.e !== 'tap') return;
    if (m.k === 'go' && p !== 'drive') this.c.act(p === 'home' ? 'ride' : p === 'pause' ? 'go' : 'done'); else if (['pause', 'camera', 'back'].includes(m.k)) this.c.input.taps.push(m.k);
  }
  /** Once a picture: what the phone has to know, sent only when it changes. */
  tick() {
    if (!this.live) return; const now = performance.now(), d = Math.min(100, now - (this.was || now)); this.was = now; this.quiet += d; const f = this.c.input.far; if (f && !this.link.direct) f.steer += (this.aim - f.steer) * Math.min(1, d * .022);
    if (this.c.page() === 'drive' && this.quiet > (this.link.direct ? 1500 : 3000)) { this.quiet = 0; this.c.input.far = null; this.c.act('pause'); } if (now - (this.t || 0) < 90) return; this.t = now; const s = this.c.state(), k = JSON.stringify(s); if (k !== this.told) { this.told = k; this.link.say({ e: 'is', ...s }); }
  }
  centre() { if (this.live) this.link.say({ e: 'centre' }); }
  buzz(p) { if (this.live) this.link.say({ e: 'buzz', p }); }
}
