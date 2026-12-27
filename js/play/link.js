// Two devices that play together: a phone as the controller of a computer, or friends in one race. They find each other through a public message service, then talk to each other directly. Where a network does not let them, the same service passes the driving on.
// The picture on the computer, or the friends' code, stands for 16 secret bytes. They give both the place to meet and the key that locks every message, so the service in between sees neither.
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), raw = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const rnd = n => hex(crypto.getRandomValues(new Uint8Array(n)));
export const secret = () => b64(crypto.getRandomValues(new Uint8Array(16)));
export const whole = s => /^[\w-]{22}$/.test(s || '');
const hash = async (s, what) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(what + s)));
const hex = b => [...b].map(v => v.toString(16).padStart(2, '0')).join('');

/** A public message broker, spoken to in MQTT 3.1.1, and only the few words of it needed here: join, listen to one address, leave bytes at another. */
class Broker {
  constructor(url, hear, at, got) { this.url = url; this.hear = hear; this.at = at; this.got = got; this.ready = false; this.pend = []; this.wait = 1500; this.open(); }
  static text(t) { const b = new TextEncoder().encode(t); return [b.length >> 8, b.length & 255, ...b]; }
  put(head, ...parts) { const n = parts.reduce((s, p) => s + p.length, 0), len = []; let v = n; do { len.push((v & 127) | (v > 127 ? 128 : 0)); v >>= 7; } while (v); const b = new Uint8Array(1 + len.length + n); b[0] = head; b.set(len, 1); let o = 1 + len.length; for (const p of parts) { b.set(p, o); o += p.length; } this.ws.send(b); }
  open() {
    if (this.shut) return; let w, had = new Uint8Array(0); const T = Broker.text, again = () => { if (this.ws !== w) return; this.ws = null; this.ready = false; clearInterval(this.beat); if (!this.shut) setTimeout(() => this.open(), this.wait = Math.min(15000, this.wait * 1.6)); };
    try { w = this.ws = new WebSocket(this.url, 'mqtt'); } catch { return; } w.binaryType = 'arraybuffer'; w.onclose = w.onerror = again;
    w.onopen = () => { if (this.ws === w) this.put(0x10, T('MQTT'), [4, 2, 0, 40], T('v' + rnd(10))); };
    w.onmessage = e => {
      if (this.ws !== w) return; const n = new Uint8Array(e.data), b = new Uint8Array(had.length + n.length); b.set(had); b.set(n, had.length); let i = 0;
      for (;;) { let len = 0, k = 0, j = i + 1; while (j < b.length && b[j] & 128 && k < 21) { len |= (b[j++] & 127) << k; k += 7; } if (j >= b.length) break; len |= b[j++] << k; if (len > 20000) { w.close(); return; } if (j + len > b.length) break; this.take(b[i] >> 4, b[i], b.slice(j, j + len)); i = j + len; } had = b.slice(i);
    };
  }
  take(kind, head, b) {
    this.alive = true;
    if (kind === 2) { if (b[1]) { this.ws.close(); return; } this.put(0x82, [0, 1], Broker.text(this.hear), [0]); clearInterval(this.beat); this.beat = setInterval(() => { if (this.ws?.readyState === 1) this.put(0xC0); }, 15000); }
    else if (kind === 9) { if (b[2] > 2) { this.ws.close(); return; } this.ready = true; this.wait = 1500; for (const m of this.pend.splice(0)) this.send(...m); }
    else if (kind === 3) { const n = 2 + (b[0] << 8 | b[1]); this.got(b.slice(n + (head & 6 ? 2 : 0)), this); }
  }
  /** later: keep it until the broker listens. */
  send(m, later, at = this.at) { if (this.ready && this.ws?.readyState === 1) this.put(0x30, Broker.text(at), m); else if (later) { this.pend.push([m, later, at]); if (this.pend.length > 6) this.pend.shift(); } }
  /** After a sleep a line may look open and be dead: ask, and dial again if nothing comes back. */
  check() { const w = this.ws; if (!w || w.readyState !== 1 || !this.ready) return; this.alive = false; this.put(0xC0); setTimeout(() => { if (this.ws === w && !this.alive) { const f = w.onclose; w.onclose = w.onerror = null; try { w.close(); } catch { /* already gone */ } this.wait = 300; f(); } }, 2500); }
  close() { this.shut = true; this.ready = false; clearInterval(this.beat); const w = this.ws; this.ws = null; try { w?.close(); } catch { /* already gone */ } }
}

/** Messages between devices that share a secret, by two brokers at once, so one may be out of order. host: the computer, or the friend who opened the room. who: a guest's own letter box, where there are several. */
class Post {
  constructor(code, host, got, who = '') { this.host = host; this.got = got; this.who = who && '/' + who; this.all = []; this.out = this.in = Promise.resolve(); this.open = this.start(code); }
  async start(code) {
    this.key = await crypto.subtle.importKey('raw', raw(code), 'AES-GCM', false, ['encrypt', 'decrypt']); const room = 'motosim/' + hex((await hash(code, 'motosim place ')).slice(0, 14)); if (this.shut) return;
    this.all = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'].map(u => new Broker(u, room + (this.host ? '/pc' : '/ph' + this.who), room + (this.host ? '/ph' : '/pc'), (b, from) => { this.in = this.in.then(() => this.unlock(b, from)); }));
  }
  get way() { return this.all.find(b => b.ready); }
  async unlock(b, from) { try { if (b.length < 29 || b.length > 9000) return; const m = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, this.key, b.slice(12)))); if (this.shut || m.host === this.host || Math.abs(Date.now() - m.at) > 432e5) return; this.got(m, from); } catch { /* somebody else's message, or a damaged one */ } }
  /** via: by this one broker, now or never. Otherwise by both, and as soon as they listen. to: whose letter box. */
  send(m, via, to) { return this.out = this.out.then(() => this.lock(m, via, to)).catch(() => {}); }
  async lock(m, via, to) { await this.open; if (this.shut) return; const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, new TextEncoder().encode(JSON.stringify({ ...m, host: this.host, at: Date.now() })))), b = new Uint8Array(12 + c.length); b.set(iv); b.set(c, 12); for (const k of via ? [via] : this.all) k.send(b, !via, to ? `${k.at}/${to}` : undefined); }
  check() { for (const b of this.all) b.check(); }
  close() { this.shut = true; for (const b of this.all) b.close(); }
}

/** The PeerJS cloud server, used as its own library uses it: it hands over the plain offer and answer of a direct connection, and nothing else. */
class Switch {
  constructor(code, host, got) { this.host = host; this.got = got; this.pend = null; this.open(code); }
  async open(code) { this.room = 'm' + hex((await hash(code, 'motosim place ')).slice(0, 14)); this.me = this.host ? this.room : 'p' + rnd(10); this.token = this.host ? hex((await hash(code, 'motosim token ')).slice(0, 6)) : this.me; this.call(); }
  get ready() { return this.ws?.readyState === 1; }
  call() {
    if (this.shut) return; let w; const again = () => { if (this.ws !== w) return; this.ws = null; clearInterval(this.beat); if (!this.shut) setTimeout(() => this.call(), 3000); };
    try { w = this.ws = new WebSocket(`wss://0.peerjs.com/peerjs?key=peerjs&id=${this.me}&token=${this.token}&version=1.5.5`); } catch { return; } w.onclose = w.onerror = again;
    w.onopen = () => { if (this.ws !== w) return; clearInterval(this.beat); this.beat = setInterval(() => { if (w.readyState === 1) w.send('{"type":"HEARTBEAT"}'); }, 5000); const p = this.pend; this.pend = null; if (p) w.send(p); };   // it greets a name only the first time, so nothing waits for the greeting
    w.onmessage = e => { try { const m = JSON.parse(e.data); if (['OFFER', 'ANSWER'].includes(m.type) && typeof m.payload?.sdp?.sdp === 'string' && /^dc_[\w.-]{3,60}$/.test(m.payload.connectionId)) this.got(m.type, m.payload.connectionId.slice(3), m.payload.sdp.sdp, m.src); } catch { /* not for us */ } };
  }
  send(type, id, sdp, dst) { const k = 'dc_' + id, t = JSON.stringify({ type, dst: dst || this.room, payload: { sdp: { type: type.toLowerCase(), sdp }, type: 'data', connectionId: k, ...(type === 'OFFER' ? { label: k, reliable: false, serialization: 'json' } : {}) } }); if (this.ready) this.ws.send(t); else this.pend = t; }
  check() { const w = this.ws; this.ws = null; clearInterval(this.beat); if (w) { w.onclose = w.onerror = null; try { w.close(); } catch { /* already gone */ } } this.call(); }
  close() { this.shut = true; clearInterval(this.beat); const w = this.ws; this.ws = null; try { w?.close(); } catch { /* already gone */ } }
}

const ICE = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }] };   // the second is what the PeerJS library gives to everybody
/** Everything the other side needs, in one go. Ways over TCP are left out, and more than eight of a kind: they only make it longer. */
const ready = pc => new Promise(done => { const end = () => { const n = {}; done(pc.localDescription.sdp.split('\r\n').filter(l => { if (!l.startsWith('a=candidate:')) return true; if (/ tcp /i.test(l)) return false; const k = l.split(' typ ')[1]?.split(' ')[0]; return (n[k] = (n[k] || 0) + 1) <= 8; }).join('\r\n')); }; if (pc.iceGatheringState === 'complete') return end(); const t = setTimeout(end, 1500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); end(); } }); });

/** One end of the line. Two ways are tried at once: straight from one to the other, introduced by the PeerJS server or by the brokers, and through a broker. The first that works carries the driving, a straight one is preferred, and one takes over when another breaks. on: { live(), lost(), now(array), say(object) }. */
export class Link {
  /** o: { who: the guest's name in a room of several, post, sw: lines shared by all of them }. */
  constructor(code, host, on, o = {}) {
    this.code = code; this.host = host; this.on = on; this.o = o; this.live = false; this.line = null; this.ways = new Set(); this.quiet = 0; this.look();
    let was = performance.now(); this.watch = setInterval(() => { const n = performance.now(), d = Math.min(700, n - was); was = n; if (!this.live) return; if (this.direct) { this.quiet = 0; return; } this.wire({ k: 'on' }); this.quiet += d; if (this.quiet > (this.host ? 6000 : 9000)) this.gone(); }, 500);   // time spent frozen, as while a circuit loads, does not count
  }
  get direct() { return !!this.line; }
  /** Can any of the services be reached? */
  get reach() { return !!(this.post?.way || this.sw?.ready); }
  /** The broker that carries the driving: the one that brought an answer first, as long as it lives. */
  get via() { return this.best?.ready ? this.best : this.post?.way; }
  look() {
    if (this.done) return; if (!this.post) this.post = this.o.post || new Post(this.code, this.host, (m, from) => this.got(m, from).catch(() => {}), this.o.who); if (!this.sw) this.sw = this.o.sw || new Switch(this.code, this.host, (...a) => this.met(...a).catch(() => {})); this.anew(null);
    if (!this.host) { this.me = this.o.who ? `${this.o.who}.${rnd(3)}` : 'p' + rnd(8); let n = 0; const ask = () => { if (this.live || this.done || !this.post) return; this.anew(`${this.me}-${n}`); this.post.send({ k: 'hi', id: this.id }); this.offer('OFFER').catch(() => {}); this.asked = setTimeout(ask, n++ < 1 && this.o.who ? 3000 : n < 11 ? this.o.who ? 6000 : 8000 : 15000); }; ask(); }
  }
  /** A session begins: what came before it no longer counts. */
  anew(id) { this.drop(); this.id = id; this.heardof = false; this.kinds = new Set(); this.last = this.heard = -1; this.seq = this.said = 0; }
  /** The computer hears of a phone. false: nothing to do. */
  guest(id, kind) {
    if (this.id !== id) { const who = id.split('-')[0]; if (this.id && this.live && this.id.split('-')[0] === who) return false; if (this.live) { this.up(false); this.on.lost?.(); } this.anew(id); }   // the phone's page began anew
    if (this.kinds.has(kind)) return false; this.kinds.add(kind); this.heardof = true; return true;
  }
  /** The phone hears the computer: from now on it gives this session time. */
  found() { if (this.heardof) return; this.heardof = true; if (this.live) return; clearTimeout(this.asked); this.asked = setTimeout(() => { if (!this.live) { this.shut(); this.look(); } }, 15000); }
  /** In the present session. both: must arrive, so by every broker. */
  wire(m, both) { if (!this.id || !this.post) return; const via = both ? null : this.via; if (both || via) this.post.send({ ...m, id: this.id }, via, this.host && this.o.who); }
  async offer(by) { const id = this.id, w = this.way(); this.hold(w, w.pc.createDataChannel('now', { ordered: false, maxRetransmits: 0 })); this.hold(w, w.pc.createDataChannel('say')); if (by === 'OFFER') this.OFFER = w; else this.byBroker = w; await w.pc.setLocalDescription(await w.pc.createOffer()); const sdp = await ready(w.pc); if (this.id !== id || !this.ways.has(w)) return; if (by === 'OFFER') this.sw?.send('OFFER', id, sdp); else this.wire({ k: 'offer', sdp }, true); }
  async answer(sdp) { const id = this.id, w = this.way(); w.pc.ondatachannel = e => this.hold(w, e.channel); await w.pc.setRemoteDescription({ type: 'offer', sdp }); await w.pc.setLocalDescription(await w.pc.createAnswer()); const own = await ready(w.pc); return this.id === id && this.ways.has(w) ? own : null; }
  /** Through the PeerJS server: here the phone offers. */
  async met(type, id, sdp, src) {
    if (this.host && type === 'OFFER') { if (!this.guest(id, 'switch')) return; const own = await this.answer(sdp); if (own) this.sw?.send('ANSWER', id, own, src); }
    else if (!this.host && type === 'ANSWER' && id === this.id && this.OFFER?.pc.signalingState === 'have-local-offer') { this.found(); await this.OFFER.pc.setRemoteDescription({ type: 'answer', sdp }); }
  }
  /** Through the brokers: here the computer offers. */
  async got(m, from) {
    if (typeof m.id !== 'string') return; if (this.host && m.k === 'hi') { if (!this.guest(m.id, 'broker')) return; this.best = from; this.wire({ k: 'yo' }, true); await this.offer('offer'); return; }
    if (m.id !== this.id) return; this.quiet = 0; if (!this.host) this.found();
    if (m.k === 'yo' && !this.host && !this.kinds.has('yo')) { this.kinds.add('yo'); this.best = from; this.wire({ k: 'go' }, true); this.up(true); }
    else if (m.k === 'go' && this.host) this.up(true); else if (m.k === 'now') this.take(m.d); else if (m.k === 'say') this.hear(m.n, m.d);
    else if (m.k === 'answer' && this.host && this.byBroker?.pc.signalingState === 'have-local-offer') await this.byBroker.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
    else if (m.k === 'offer' && !this.host && !this.kinds.has('offer')) { this.kinds.add('offer'); const own = await this.answer(m.sdp); if (own) this.wire({ k: 'answer', sdp: own }, true); }
  }
  up(v) { if (this.live === v) return; this.live = v; if (v) { this.quiet = 0; clearTimeout(this.asked); this.on.live?.(); } }
  way() { const pc = new RTCPeerConnection(ICE), w = { pc }; this.ways.add(w); pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) this.cut(w); else if (pc.connectionState === 'disconnected') setTimeout(() => { if (pc.connectionState === 'disconnected') this.cut(w); }, 2500); }; return w; }
  hold(w, c) {
    w[c.label] = c; c.onopen = () => { if (!this.ways.has(w) || w.now?.readyState !== 'open' || w.say?.readyState !== 'open') return; w.up = true; this.line ??= w; this.up(true); };
    c.onclose = () => this.cut(w); c.onmessage = e => { if (!this.ways.has(w)) return; try { const m = JSON.parse(e.data); if (c.label === 'say') this.hear(m.n, m.d); else this.take(m); } catch { /* damaged */ } };
  }
  take(a) { if (Array.isArray(a) && a[0] > this.last) { this.last = a[0]; this.on.now?.(a); } }
  hear(n, m) { if (n > this.heard && m) { this.heard = n; this.on.say?.(m); } }
  now(a) {
    if (!this.live) return; const c = this.line?.now; if (c) { if (c.readyState === 'open' && c.bufferedAmount < 4000) c.send(JSON.stringify([++this.seq, ...a])); return; }
    const t = performance.now(), k = a.join(); if (t - (this.sent || 0) < (k === this.same ? 200 : this.o.who ? 95 : 40) || !this.via || this.via.ws.bufferedAmount > 1500) return; this.sent = t; this.same = k; this.wire({ k: 'now', d: [++this.seq, ...a] });
  }
  say(m) { if (!this.live) return; const o = { n: ++this.said, d: m }, c = this.line?.say; if (c?.readyState === 'open') c.send(JSON.stringify(o)); else this.wire({ k: 'say', ...o }, true); }
  drop() { const all = [...this.ways]; this.ways.clear(); this.line = this.OFFER = this.byBroker = null; for (const w of all) try { w.pc.close(); } catch { /* already gone */ } }
  /** A straight way broke. Another carries on, or a broker, if the other side still answers there. */
  cut(w) { if (!this.ways.delete(w)) return; try { w.pc.close(); } catch { /* already gone */ } if (this.line !== w) return; this.line = [...this.ways].find(v => v.up) || null; if (this.line || !this.live) return; if (!this.via) this.gone(); else this.quiet = this.host ? 3000 : 4000; }
  shut() { clearTimeout(this.asked); this.drop(); if (!this.o.post) { this.post?.close(); this.sw?.close(); } this.post = this.sw = null; }
  /** The other side went away: say so, and wait for it at the old place. */
  gone() { const was = this.live; this.live = false; this.drop(); if (was) this.on.lost?.(); if (!this.host) this.shut(); this.look(); }
  end() { this.done = true; this.live = false; clearInterval(this.watch); this.shut(); }
}

/** The code friends pass on, by voice if need be: eight signs that cannot be mistaken for each other. */
const SIGNS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map(v => SIGNS[v & 31]).join('');
/** Whatever was typed or came with a link, as a code, or null. */
export const readCode = t => { const c = String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/[1I]/g, 'L').replace(/0/g, 'Q'); return c.length === 8 && [...c].every(k => SIGNS.includes(k)) ? c : null; };
/** The key behind a code. Working it out takes a moment on purpose: guessing codes would take for ever. */
const lockOf = async code => b64((await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('motosim friends'), iterations: 150000 }, await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']), 128)));
/** Something only somebody with the code can say. */
const proof = async key => hex((await hash(key, 'motosim friend ')).slice(0, 12));

/** The room as the friend who opened it holds it: one line to everybody who comes. on: { came(who), lost(who), now(who, array), say(who, object) }. */
export class Room {
  constructor(code, on, most = 8) { this.on = on; this.most = most; this.links = new Map(); this.open = this.start(code); }
  async start(code) {
    const key = this.key = await lockOf(code); this.word = await proof(key); if (this.shut) return;
    this.post = new Post(key, true, (m, from) => { if (typeof m.id === 'string') this.with(m.id)?.got(m, from).catch(() => {}); }); this.sw = new Switch(key, true, (type, id, sdp, src) => this.with(id)?.met(type, id, sdp, src).catch(() => {}));
  }
  get reach() { return !!(this.post?.way || this.sw?.ready); }
  with(id) {
    const who = id.split('.')[0]; if (!/^[0-9a-f]{12}$/.test(who)) return null; let l = this.links.get(who); if (l) return l; if (this.links.size >= this.most * 2) { const old = [...this.links].find(([, q]) => !q.live); if (!old) return null; old[1].end(); this.links.delete(old[0]); }
    l = new Link(this.key, true, { live: () => { l.known = false; }, lost: () => { if (l.known) this.on.lost(who); l.known = false; }, now: a => l.known && this.on.now(who, a), say: m => { if (m.word !== undefined) { if (m.word !== this.word || l.known) return; l.known = true; this.on.came(who); return; } if (l.known) this.on.say(who, m); } }, { who, post: this.post, sw: this.sw }); this.links.set(who, l); return l;
  }
  to(who) { const l = this.links.get(who); return l?.live && l.known ? l : null; }
  check() { this.post?.check(); this.sw?.check(); }
  end() { this.shut = true; for (const l of this.links.values()) l.end(); this.links.clear(); this.post?.close(); this.sw?.close(); }
}
/** The room as a guest sees it. who: twelve signs that stay the same on this device. on: { live(), lost(), now(array), say(object) }. */
export class Visit {
  constructor(code, who, on) { this.on = on; this.open = this.start(code, who); }
  async start(code, who) { const key = await lockOf(code), word = await proof(key); if (this.shut) return; this.link = new Link(key, false, { live: () => { this.link.say({ word }); this.on.live(); }, lost: () => this.on.lost(), now: a => this.on.now(a), say: m => this.on.say(m) }, { who }); }
  get live() { return !!this.link?.live; } get direct() { return !!this.link?.direct; } get reach() { return !!this.link?.reach; } get found() { return !!this.link?.heardof; }
  now(a) { this.link?.now(a); } say(m) { this.link?.say(m); }
  check() { const l = this.link; if (!l) return; if (l.live) { l.post?.check(); l.sw?.check(); } else { l.shut(); l.look(); } }
  end() { this.shut = true; this.link?.end(); }
}
