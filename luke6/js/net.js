'use strict';
/* NET — play together on several devices on the same network, without a server of our own.
   Devices find each other with a four-digit room code. The short handshake (who is there, how to reach each other)
   goes through two public MQTT brokers at once (whichever answers first); after that the game talks directly from
   device to device over WebRTC data channels, so on a home network the game traffic stays inside it. The host is
   the hub: every guest connects to the host only. The handshake is scrambled with the room code, so others on the
   broker cannot read it. Messages are small JSON objects { t: type, ... }; types starting with '_' belong to the
   room itself (clock, goodbye).
   (The same file is in luke3/js, luke4/js and luke6/js: each game folder stands on its own.)

   const room = G.Net.host('luke3', { onPeer(id), onMsg(id, m), onLeave(id) });   room.code = '4721'
   const room = G.Net.join('luke3', '4721', { onOpen(), onMsg('host', m), onLost(), onFail(why) });
   room.send(id, m, fast) · room.broadcast(m, fast, exceptId) · room.toHost(m, fast) · room.now() (the host's clock,
   ms) · room.rtt · room.peerIds() · room.close().  fast = unordered, never resent (for snapshots). */
(function () {
  const G = (window.G = window.G || {});
  const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
  const PREFIX = 'jx7nisse/';
  const VERSION = 1;
  const now = () => performance.now();
  const enc = new TextEncoder(), dec = new TextDecoder();

  // ---------- a very small MQTT 3.1.1 client (QoS 0 only) over a WebSocket ----------
  const mstr = (s) => { const b = enc.encode(s), o = new Uint8Array(b.length + 2); o[0] = b.length >> 8; o[1] = b.length & 255; o.set(b, 2); return o; };
  function pkt(h, parts) {
    let n = 0;
    for (const p of parts) n += p.length;
    const L = [];
    let x = n;
    do { let d = x % 128; x = Math.floor(x / 128); if (x > 0) d |= 128; L.push(d); } while (x > 0);
    const o = new Uint8Array(1 + L.length + n);
    o[0] = h; o.set(L, 1);
    let k = 1 + L.length;
    for (const p of parts) { o.set(p, k); k += p.length; }
    return o;
  }
  class Mqtt {
    constructor(url, onMsg) {
      this.url = url; this.onMsg = onMsg; this.subs = new Set(); this.ok = false; this.dead = false; this.pid = 1; this.queue = [];
      this.open();
    }
    open() {
      if (this.dead) return;
      let ws;
      try { ws = new WebSocket(this.url, 'mqtt'); } catch (e) { this.retry(); return; }
      this.ws = ws; ws.binaryType = 'arraybuffer'; this.buf = new Uint8Array(0);
      ws.onopen = () => ws.send(pkt(0x10, [mstr('MQTT'), new Uint8Array([4, 2, 0, 40]), mstr('n' + Math.random().toString(36).slice(2, 12))]));
      ws.onmessage = (ev) => { if (typeof ev.data !== 'string') this.data(new Uint8Array(ev.data)); };
      ws.onclose = ws.onerror = () => {
        if (this.ws !== ws) return;
        this.ws = null; this.ok = false; clearInterval(this.ping);
        this.retry();
      };
    }
    retry() { if (this.dead) return; clearTimeout(this.rt); this.rt = setTimeout(() => this.open(), 2500); }
    // one WebSocket message may hold several packets, or only a part of one
    data(b) {
      const a = new Uint8Array(this.buf.length + b.length);
      a.set(this.buf); a.set(b, this.buf.length);
      let i = 0;
      while (i < a.length) {
        let mul = 1, n = 0, k = i + 1, d, whole = true;
        do { if (k >= a.length) { whole = false; break; } d = a[k++]; n += (d & 127) * mul; mul *= 128; } while (d & 128);
        if (!whole || k + n > a.length) break;
        this.packet(a[i] >> 4, a.subarray(k, k + n));
        i = k + n;
      }
      this.buf = a.slice(i);
    }
    packet(type, p) {
      if (type === 2) {                         // CONNACK
        if (p[1] !== 0) { try { this.ws.close(); } catch (e) { /* */ } return; }
        this.ok = true;
        for (const t of this.subs) this.sendSub(t);
        for (const q of this.queue) this.ws.send(q);
        this.queue.length = 0;
        clearInterval(this.ping);
        this.ping = setInterval(() => { if (this.ok) this.ws.send(new Uint8Array([0xc0, 0])); }, 25000);
      } else if (type === 3) {                  // PUBLISH (QoS 0: topic, then the payload)
        const tl = (p[0] << 8) | p[1];
        this.onMsg(dec.decode(p.subarray(2, 2 + tl)), dec.decode(p.subarray(2 + tl)));
      }
    }
    sendSub(t) { const id = (this.pid++ & 0xffff) || 1; this.ws.send(pkt(0x82, [new Uint8Array([id >> 8, id & 255]), mstr(t), new Uint8Array([0])])); }
    sub(t) { this.subs.add(t); if (this.ok) this.sendSub(t); }
    pub(t, s) {
      const q = pkt(0x30, [mstr(t), enc.encode(s)]);
      if (this.ok) this.ws.send(q);
      else { this.queue.push(q); if (this.queue.length > 30) this.queue.shift(); }
    }
    close() {
      this.dead = true; clearTimeout(this.rt); clearInterval(this.ping);
      const ws = this.ws;
      this.ws = null; this.ok = false;
      if (ws) { try { if (ws.readyState === 1) ws.send(new Uint8Array([0xe0, 0])); ws.close(); } catch (e) { /* */ } }
    }
  }

  // ---------- the scramble: a keystream from the room code (FNV hash + xorshift) ----------
  function h32(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function xorBytes(b, seed) {
    let x = seed || 1;
    for (let i = 0; i < b.length; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; b[i] ^= x & 255; }
    return b;
  }
  function b64(b) { let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode.apply(null, b.subarray(i, i + 4096)); return btoa(s); }
  function unb64(s) { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; }

  // ---------- a room ----------
  class Room {
    constructor(app, code, isHost, cb) {
      this.app = app; this.code = String(code); this.isHost = isHost; this.cb = cb || {};
      this.id = isHost ? 'host' : 'g' + Math.random().toString(36).slice(2, 10);
      this.peers = new Map();
      this.base = PREFIX + app + '/' + h32(app + ':' + this.code).toString(36);
      this.key = app + '#' + this.code;
      this.seen = []; this.seenSet = new Set();
      this.offset = 0; this.rtt = 0; this.samples = [];
      this.closed = false; this.max = cb.max || 3;
      this.t0 = now();
      this.mq = BROKERS.map((u) => new Mqtt(u, (t, s) => this.sig(s)));
      const me = this.base + (isHost ? '/h' : '/c/' + this.id);
      for (const m of this.mq) m.sub(me);
      this.tick = setInterval(() => this.heartbeat(), 400);
      if (!isHost) { this.hello(); this.helloT = setInterval(() => this.hello(), 1200); }
    }
    // ---- signalling through the brokers ----
    pubSig(to, obj) {
      if (this.closed) return;
      obj.v = VERSION;
      const n = (Math.random() * 4294967295) >>> 0, i = Math.random().toString(36).slice(2, 12);
      const d = b64(xorBytes(enc.encode(JSON.stringify(obj)), h32(this.key + ':' + n)));
      const s = JSON.stringify({ i, n, d });
      const topic = this.base + (to === 'host' ? '/h' : '/c/' + to);
      for (const m of this.mq || []) m.pub(topic, s);
    }
    sig(s) {
      if (this.closed) return;
      let env, o;
      try {
        env = JSON.parse(s);
        if (this.seenSet.has(env.i)) return;              // the same message through the other broker
        this.seenSet.add(env.i); this.seen.push(env.i);
        if (this.seen.length > 300) this.seenSet.delete(this.seen.shift());
        o = JSON.parse(dec.decode(xorBytes(unb64(env.d), h32(this.key + ':' + env.n))));
      } catch (e) { return; }
      if (!o || o.v !== VERSION) { if (o && o.t === 'hello' && this.isHost) this.pubSig(o.from, { t: 'old' }); return; }
      if (this.isHost) {
        if (o.t === 'hello') this.offerTo(o.from);
        else if (o.t === 'answer') { const P = this.peers.get(o.from); if (P && P.pc.signalingState === 'have-local-offer') P.pc.setRemoteDescription({ type: 'answer', sdp: o.sdp }).then(() => this.flushIce(P)).catch(() => this.drop(P, 'fail')); }
        else if (o.t === 'ice') { const P = this.peers.get(o.from); if (P) this.addIce(P, o.c); }
      } else {
        if (o.t === 'offer') this.answer(o.sdp);
        else if (o.t === 'ice') { const P = this.peers.get('host'); if (P) this.addIce(P, o.c); }
        else if (o.t === 'full' || o.t === 'busy' || o.t === 'old') { if (!this.peers.size) this.fail(o.t); }
      }
    }
    hello() {
      if (this.peers.has('host') && this.peers.get('host').open) return;
      const waited = now() - this.t0;
      if (!this.peers.size && waited > 14000) { this.fail('notfound'); return; }
      this.pubSig('host', { t: 'hello', from: this.id });
    }
    fail(why) { if (this.closed) return; const f = this.cb.onFail; this.close(); if (f) f(why); }
    // ---- the peer connection ----
    newPeer(id) {
      const pc = new RTCPeerConnection({ iceServers: ICE });
      const P = { id, pc, open: false, t0: now(), last: now(), sent: false, early: [], ready: false, iceQ: [] };
      // both sides make the same two channels (negotiated, so nobody waits for the other to announce them)
      P.rel = pc.createDataChannel('r', { negotiated: true, id: 0, ordered: true });
      P.fast = pc.createDataChannel('u', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
      const to = id === 'host' ? 'host' : id;
      pc.onicecandidate = (e) => { if (e.candidate && P.sent) this.pubSig(to, { t: 'ice', from: this.id, c: e.candidate.toJSON() }); };
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.drop(P, 'fail'); };
      for (const ch of [P.rel, P.fast]) {
        ch.onmessage = (e) => this.recv(P, e.data);
        ch.onclose = () => { if (ch === P.rel) this.drop(P, 'closed'); };
      }
      P.rel.onopen = () => {
        P.open = true; P.last = now();
        if (this.isHost) { if (this.cb.onPeer) this.cb.onPeer(P.id); }
        else { this.ping(); if (this.cb.onOpen) this.cb.onOpen(); }
      };
      this.peers.set(id, P);
      return P;
    }
    // wait until the candidates are gathered (or a second has gone), then send the description; later ones trickle
    sendDesc(P, type, to) {
      const pc = P.pc;
      return new Promise((res) => {
        let done = false;
        const go = () => { if (done) return; done = true; P.sent = true; this.pubSig(to, { t: type, from: this.id, sdp: pc.localDescription.sdp }); res(); };
        if (pc.iceGatheringState === 'complete') go();
        pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') go(); });
        setTimeout(go, 1000);
      });
    }
    offerTo(gid) {
      const old = this.peers.get(gid);
      if (old && (old.open || now() - old.t0 < 7000)) return;      // already connected or connecting
      if (old) this.drop(old, 'retry', true);
      let n = 0;
      for (const P of this.peers.values()) if (P.open) n++;
      if (this.locked) { this.pubSig(gid, { t: 'busy' }); return; }
      if (n >= this.max) { this.pubSig(gid, { t: 'full' }); return; }
      const P = this.newPeer(gid);
      P.pc.createOffer().then((d) => P.pc.setLocalDescription(d)).then(() => this.sendDesc(P, 'offer', gid)).catch(() => this.drop(P, 'fail'));
    }
    answer(sdp) {
      const old = this.peers.get('host');
      if (old && old.offer === sdp) return;
      if (old) { if (old.open) return; this.drop(old, 'retry', true); }
      const P = this.newPeer('host');
      P.offer = sdp;
      P.pc.setRemoteDescription({ type: 'offer', sdp }).then(() => { this.flushIce(P); return P.pc.createAnswer(); })
        .then((d) => P.pc.setLocalDescription(d)).then(() => this.sendDesc(P, 'answer', 'host')).catch(() => this.drop(P, 'fail'));
    }
    addIce(P, c) {
      if (!P.pc.remoteDescription) { P.iceQ.push(c); return; }
      P.pc.addIceCandidate(c).catch(() => {});
    }
    flushIce(P) { const q = P.iceQ; P.iceQ = []; for (const c of q) P.pc.addIceCandidate(c).catch(() => {}); }
    // ---- messages ----
    recv(P, data) {
      let m;
      try { m = JSON.parse(data); } catch (e) { return; }
      P.last = now();
      if (!m || typeof m.t !== 'string') return;
      if (m.t[0] === '_') {
        if (m.t === '_ping') this.raw(P, { t: '_pong', c: m.c, h: now() }, true);
        else if (m.t === '_pong' && !this.isHost) this.clock(m);
        else if (m.t === '_bye') this.drop(P, 'bye');
        return;
      }
      if (this.cb.onMsg) this.cb.onMsg(P.id, m);
    }
    raw(P, m, fast) {
      const ch = fast ? P.fast : P.rel;
      if (!P.open || !ch || ch.readyState !== 'open') return false;
      if (fast && ch.bufferedAmount > 65536) return false;     // a slow link: skip a snapshot rather than queue it
      try { ch.send(JSON.stringify(m)); return true; } catch (e) { return false; }
    }
    send(id, m, fast) { const P = this.peers.get(id); return P ? this.raw(P, m, fast) : false; }
    broadcast(m, fast, except) { const s = JSON.stringify(m); for (const P of this.peers.values()) { if (P.id === except || !P.open) continue; const ch = fast ? P.fast : P.rel; if (ch.readyState !== 'open' || (fast && ch.bufferedAmount > 65536)) continue; try { ch.send(s); } catch (e) { /* */ } } }
    toHost(m, fast) { return this.send('host', m, fast); }
    peerIds() { const o = []; for (const P of this.peers.values()) if (P.open) o.push(P.id); return o; }
    // ---- the host's clock, seen from a guest: the offset from the ping with the shortest round trip lately ----
    ping() { const P = this.peers.get('host'); if (P) this.raw(P, { t: '_ping', c: now() }, true); }
    clock(m) {
      const t = now(), rtt = t - m.c;
      if (rtt < 0 || rtt > 3000) return;
      this.samples.push({ rtt, off: m.h + rtt / 2 - t });
      if (this.samples.length > 12) this.samples.shift();
      let b = this.samples[0];
      for (const s of this.samples) if (s.rtt < b.rtt) b = s;
      this.offset = b.off; this.rtt = b.rtt; this.synced = true;
    }
    now() { return now() + (this.isHost ? 0 : this.offset); }
    heartbeat() {
      const t = now();
      if (!this.isHost) {
        const P = this.peers.get('host');
        // ping often at first (to learn the clock), then twice a second
        if (P && P.open && (this.samples.length < 6 || t - (this.lastPing || 0) > 500)) { this.lastPing = t; this.ping(); }
        if (P && !P.open && t - P.t0 > 12000) this.fail('noconnect');
      }
      for (const P of this.peers.values()) {
        if (P.open && t - P.last > 5000) this.drop(P, 'timeout');
        else if (!P.open && this.isHost && t - P.t0 > 15000) this.drop(P, 'fail', true);
      }
    }
    drop(P, why, quiet) {
      if (this.peers.get(P.id) !== P) return;
      this.peers.delete(P.id);
      const was = P.open;
      P.open = false;
      try { P.pc.close(); } catch (e) { /* */ }
      if (quiet || this.closed) return;
      if (this.isHost) { if (was && this.cb.onLeave) this.cb.onLeave(P.id, why); }
      else if (was) { const f = this.cb.onLost; this.close(); if (f) f(why); }     // a guest without its host is done
    }
    close() {
      if (this.closed) return;
      for (const P of this.peers.values()) this.raw(P, { t: '_bye' });
      this.closed = true;
      clearInterval(this.tick); clearInterval(this.helloT);
      for (const P of this.peers.values()) { try { P.pc.close(); } catch (e) { /* */ } }
      this.peers.clear();
      for (const m of this.mq || []) m.close();
      this.mq = null;
    }
  }

  G.Net = {
    supported: () => typeof RTCPeerConnection === 'function' && typeof WebSocket === 'function',
    host(app, cb) { const code = String(1000 + Math.floor(Math.random() * 9000)); return new Room(app, code, true, cb); },
    join(app, code, cb) { return new Room(app, code, false, cb); },
    // the host's message 'busy' during a race: set room.locked = true
  };
})();
